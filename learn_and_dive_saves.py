"""Learn and Dive: a signed-in player's saved game, for the website copy (currentsandcritters.com/learn-and-dive).

WHAT IT IS
The owner, 2026-12-31: "make it so you can sign in with google and stuff or
just play as guest but your info will not save". So a guest's game is not
kept, and a signed-in player's game is kept HERE, under their Currents and
Critters account (the card game's: a username and password, or Google), so it
is the same game on every device they sign in on. The game also keeps a copy
on the device, so it opens at once and plays on when the server is asleep.

WHO MAY READ OR WRITE ONE
Only the account itself. Every request carries the player's Firebase ID token,
verified here (multiplayer_server's _verify_firebase_id_token); the uid comes
from the token, never from the body. There is no way to ask for anyone else's.

ONE RULE FOR TWO DEVICES
Most Critter Coins ever earned wins. A save with fewer lifetime coins than the
one kept is refused (409) and the reply carries the kept one, which the game
then plays on from. So a phone that sat in a drawer for a week cannot write
over a week of play on the laptop. Starting over is the one exception: the
game says so ("fresh": true), and the fresh game is kept.

WHAT IS KEPT
learnAndDiveSaves/{uid}: the save as compressed JSON ("s"), its lifetime coins
("c"), when ("t"). The game's save holds no name but the leaderboard nickname,
and nothing typed but that. At most SAVE_MAX_BYTES. A save is written to
Firestore at most every WRITE_EVERY_SEC per account (the free quota is shared
with the card game): a newer one in between waits in memory and the flush loop
writes it; SIGTERM writes everything still waiting, then hands the signal on.

    POST /api/learn-and-dive/save/get  {idToken}                    {save: {...} or null, coins}
    POST /api/learn-and-dive/save/put  {idToken, save[, fresh]}     {kept: true} or 409 {save, coins}
"""

from __future__ import annotations

import atexit
import json
import os
import signal
import threading
import time
import zlib
from collections import OrderedDict
from typing import Any, Callable, Dict, Optional, Tuple

PREFIX = "/api/learn-and-dive/save/"
COLLECTION = "learnAndDiveSaves"
SAVE_MAX_BYTES = 60_000      # a long game's save is a few KB; under 64 KB so a save sent as the page closes arrives
WRITE_EVERY_SEC = 20         # the most often one account's save is written to Firestore
CACHE_MAX = 1000             # saves kept in memory (this server is the only writer, so they stay right)
GETS_PER_MINUTE = 30         # per account
PUTS_PER_MINUTE = 20         # per account (the game sends one every two minutes, and when the page closes)

_get_firestore: Callable[[], Any] = lambda: None
_verify_token: Callable[[str], Optional[dict]] = lambda token: None
_clock: Callable[[], float] = time.time

_LOCK = threading.RLock()
_FLUSH_LOCK = threading.RLock()
_cache: "OrderedDict[str, Optional[Dict[str, Any]]]" = OrderedDict()   # uid -> {"s": save, "c": coins, "t": time} or None
_waiting: Dict[str, Dict[str, Any]] = {}                      # uid -> a newer save not written yet
_written_at: Dict[str, float] = {}
_flusher: Optional[threading.Thread] = None
_RL: Dict[str, Tuple[int, int]] = {}


def init(*, get_firestore, verify_token, start_flusher: bool = True) -> None:
    global _get_firestore, _verify_token, _flusher
    _get_firestore, _verify_token = get_firestore, verify_token
    if start_flusher and _flusher is None:
        _flusher = threading.Thread(target=_flush_loop, name="learn-and-dive-saves", daemon=True)
        _flusher.start()
        atexit.register(flush, True)
        _save_on_stop_signal()


def _save_on_stop_signal() -> None:
    try:
        previous = signal.getsignal(signal.SIGTERM)
    except (AttributeError, ValueError):
        return

    def on_stop(signum, frame):
        try:
            flush(True)
        except Exception as exc:  # noqa: BLE001 - the stop must go on whatever happens here
            print(f"[dive] saved games could not be written on stop: {exc}")
        if callable(previous):
            previous(signum, frame)
        elif previous != signal.SIG_IGN:
            signal.signal(signal.SIGTERM, signal.SIG_DFL)
            os.kill(os.getpid(), signal.SIGTERM)

    try:
        signal.signal(signal.SIGTERM, on_stop)
    except ValueError:
        pass


def _reset_for_tests(get_firestore=lambda: None, verify_token=lambda token: None, clock=time.time) -> None:
    global _get_firestore, _verify_token, _clock
    with _LOCK:
        _get_firestore, _verify_token, _clock = get_firestore, verify_token, clock
        _cache.clear()
        _waiting.clear()
        _written_at.clear()
        _RL.clear()


def _uid(body: Dict[str, Any]) -> Optional[str]:
    token = body.get("idToken")
    if not isinstance(token, str) or not token or len(token) > 4096:
        return None
    try:
        claims = _verify_token(token)
    except Exception:  # noqa: BLE001
        claims = None
    uid = claims.get("uid") if isinstance(claims, dict) else None
    return uid if isinstance(uid, str) and 0 < len(uid) <= 128 and "/" not in uid else None


def _rate_ok(bucket: str, uid: str, limit: int) -> bool:
    minute = int(_clock() // 60)
    key = bucket + "|" + uid
    with _LOCK:
        count, at = _RL.get(key, (0, minute))
        if at != minute:
            count = 0
        if len(_RL) > 5000:
            for k in [k for k, v in _RL.items() if v[1] < minute - 1]:
                _RL.pop(k, None)
        _RL[key] = (count + 1, minute)
        return count + 1 <= limit


def coins_of(save: Any) -> Optional[int]:
    """Lifetime Critter Coins in a save (state.js: life.coins), or None if it is not a save."""
    if not isinstance(save, dict) or not isinstance(save.get("life"), dict):
        return None
    c = save["life"].get("coins")
    if isinstance(c, bool) or not isinstance(c, (int, float)) or c != c or c < 0 or c > 10 ** 13:
        return None
    return int(c)


def _doc(db, uid: str):
    return db.collection(COLLECTION).document(uid)


def _read(uid: str) -> Tuple[bool, Optional[Dict[str, Any]]]:
    """(it could be read, the kept save or None). Memory first: this server is the only writer."""
    with _LOCK:
        if uid in _cache:
            _cache.move_to_end(uid)
            return True, _cache[uid]
    db = _get_firestore()
    if db is None:
        return True, None
    try:
        snap = _doc(db, uid).get()
    except Exception as exc:  # noqa: BLE001
        print(f"[dive] a saved game could not be read ({type(exc).__name__}: {exc})")
        return False, None
    kept = None
    if snap.exists:
        data = snap.to_dict() or {}
        try:
            save = json.loads(zlib.decompress(bytes(data.get("s") or b"")).decode("utf-8"))
        except Exception:  # noqa: BLE001
            save = None
        if coins_of(save) is not None:
            kept = {"s": save, "c": coins_of(save), "t": float(data.get("t") or 0)}
    with _LOCK:
        if uid not in _cache:
            _remember(uid, kept)      # "no save yet" too, so a new player is read once
        return True, _cache[uid]


def _remember(uid: str, kept: Optional[Dict[str, Any]]) -> None:
    _cache[uid] = kept
    _cache.move_to_end(uid)
    while len(_cache) > CACHE_MAX:
        old, _ = _cache.popitem(last=False)
        if old in _waiting:      # never forget one that is not written yet
            _cache[old] = _waiting[old]
            break


def get_save(body: Dict[str, Any]) -> Tuple[int, Dict[str, Any]]:
    uid = _uid(body)
    if uid is None:
        return 401, {"ok": False, "error": "signin"}
    if not _rate_ok("get", uid, GETS_PER_MINUTE):
        return 429, {"ok": False, "error": "too_many_requests"}
    ok, kept = _read(uid)
    if not ok:
        return 503, {"ok": False, "error": "unavailable"}
    return 200, {"ok": True, "save": kept["s"] if kept else None, "coins": kept["c"] if kept else 0}


def put_save(body: Dict[str, Any]) -> Tuple[int, Dict[str, Any]]:
    uid = _uid(body)
    if uid is None:
        return 401, {"ok": False, "error": "signin"}
    if not _rate_ok("put", uid, PUTS_PER_MINUTE):
        return 429, {"ok": False, "error": "too_many_requests"}
    save = body.get("save")
    coins = coins_of(save)
    if coins is None:
        return 400, {"ok": False, "error": "bad_save"}
    if len(json.dumps(save, separators=(",", ":"))) > SAVE_MAX_BYTES:
        return 413, {"ok": False, "error": "too_big"}
    ok, kept = _read(uid)
    if not ok:
        return 503, {"ok": False, "error": "unavailable"}
    with _LOCK:
        kept = _cache.get(uid, kept)
        if kept is not None and coins < kept["c"] and body.get("fresh") is not True:
            return 409, {"ok": False, "error": "older", "save": kept["s"], "coins": kept["c"]}
        new = {"s": save, "c": coins, "t": _clock()}
        _remember(uid, new)
        _waiting[uid] = new
    flush_one(uid)
    return 200, {"ok": True, "kept": True, "coins": coins}


def flush_one(uid: str, force: bool = False) -> bool:
    """Write this account's waiting save, unless it was written less than WRITE_EVERY_SEC ago."""
    with _FLUSH_LOCK:
        with _LOCK:
            new = _waiting.get(uid)
            if new is None:
                return False
            if not force and _clock() - _written_at.get(uid, 0.0) < WRITE_EVERY_SEC:
                return False
        db = _get_firestore()
        if db is None:
            with _LOCK:
                _waiting.pop(uid, None)   # nowhere to write it: memory is all there is (a local run)
            return False
        blob = zlib.compress(json.dumps(new["s"], separators=(",", ":")).encode("utf-8"), 9)
        try:
            _doc(db, uid).set({"s": blob, "c": new["c"], "t": new["t"], "v": 1})
        except Exception as exc:  # noqa: BLE001
            print(f"[dive] a saved game could not be written ({type(exc).__name__}: {exc}); will try again")
            return False
        with _LOCK:
            _written_at[uid] = _clock()
            if _waiting.get(uid) is new:
                del _waiting[uid]
        return True


def flush(force: bool = False) -> int:
    with _LOCK:
        uids = list(_waiting)
    return sum(1 for uid in uids if flush_one(uid, force))


def _flush_loop() -> None:
    while True:
        time.sleep(10)
        try:
            flush()
        except Exception as exc:  # noqa: BLE001
            print(f"[dive] saved games flush failed: {exc}")


def handle_post(handler, parsed, body: Dict[str, Any]) -> bool:
    path = parsed.path.rstrip("/")
    if not path.startswith(PREFIX.rstrip("/")):
        return False
    action = path[len(PREFIX):]
    body = body if isinstance(body, dict) else {}
    if action == "get":
        status, out = get_save(body)
    elif action == "put":
        status, out = put_save(body)
    else:
        status, out = 404, {"ok": False, "error": "not_found"}
    handler._send_json(out, status=status)
    return True
