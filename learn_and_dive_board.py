"""Learn and Dive: the leaderboard of the website copy (currentsandcritters.com/learn-and-dive).

WHAT IT IS
The kids' ocean game keeps its whole save on the player's own device. This
module adds the one shared thing: a leaderboard of Critter Coins earned, with
a nickname, the animal being played and the number of animals met. The owner
asked for it on 2026-12-29: "make it so you can create a name or use a random
one and whatever device you are playing with you will stick to and it will
save device per device but you can see others names on the game".

ONE ROW PER ACCOUNT (2026-12-31)
The owner, 2026-12-31: "make it so everytime you sign in on a device you do
not create a new person on the leaderboard after you make your name that is
your name", then "make it so you can sign in with google and stuff or just
play as guest". So the website copy signs in with the Currents and Critters
account (the card game's: a username and password, or Google), and a signed-in
game sends its Firebase ID token. The token is verified here and the row is the
account's, whatever device sent it: one person, one row. Guests are not on the
board. The row is keyed by a hash of the account's uid, so the stored board
holds no uid either.

THE ROWS FROM BEFORE: ONE PER DEVICE
Until then there were no accounts. The first time a device joined, the game
made two random strings for itself and kept them in localStorage: a device id
and a key. The id named the row; the key proved the row was this device's. The
server keeps only hashes of both. Those rows stay on the board, and a game
from before can still update its own. The first time that device signs in, it
sends its id and key with the token: if the account has no row yet, the device's
row becomes the account's (same place, same coins, same public id); if it has
one, the device's row goes, so the person is on the board once.

CHILD SAFETY (the game is for ages 8 and up)
  * Joining is a choice. Nothing is sent until the player types a nickname or
    taps "Make one up"; the game plays the same with the name left empty.
  * A nickname is letters and single spaces only (the game lets a player
    type 16; the server takes the game's own check, 2 to 24), run through the
    same rude-word filter as the game (names.js, ported below and checked
    against it by test_learn_and_dive_board.py). No numbers, links or
    symbols, so no phone numbers or addresses.
  * Nothing else a player types is stored or shown. There is no chat and no
    way to send anything to another player.
  * Names are unique, ignoring case and spaces, so nobody can pose as someone
    already on the board.

SCORES ARE CHECKED, NOT TRUSTED
The game sends its own numbers, so the server decides what it will believe.
Coins earned can only grow so fast: a new row starts at no more than
START_MAX, and after that a row may gain RATE_PER_SEC coins a second since its
last update, plus BURST (a boss chest or the Deep Treasure pays a lot at
once). A claim above that is cut down to it, and the reply says so ("behind"),
so a big old save joining for the first time catches up over a few minutes of
play instead of jumping to the top. Typing a huge number into the browser does
not put anyone at the top. It is still a board for fun, and the game says so.

WHERE THE ROWS LIVE
Firestore, as ONE document (learnAndDive/board) holding every row as
compressed JSON. Not a file on disk: the Render service is the free tier and
its disk does not survive a restart. One document because the free Firestore
quota (20,000 writes and 50,000 reads a day) is shared with the card game's
accounts: the board is read once when the server wakes, kept in memory, and
written back at most every FLUSH_EVERY_SEC seconds while something changed.
If that first read fails, the board refuses changes until a read works, so an
empty board is never written over the real one. Without Firestore at all (a
local run) it works in memory and says "kept": false.

A deploy stops the server with SIGTERM, and Python skips atexit when SIGTERM
ends it, so init() also writes the board when SIGTERM arrives and then hands
the signal on to whatever handled it before: the server stops exactly as it
did without this module, only with the last changes saved.

    GET  /api/learn-and-dive/board[?me=<public id>]   the top rows, the total, your rank
    POST /api/learn-and-dive/score  {idToken, nick, animal, coins, met[, device, key]}   a signed-in game
    POST /api/learn-and-dive/leave  {idToken}
    POST /api/learn-and-dive/score  {device, key, nick, animal, coins, met}   a game from before accounts
    POST /api/learn-and-dive/leave  {device, key}

The game's save itself (a signed-in player's progress) is learn_and_dive_saves.py.
"""

from __future__ import annotations

import atexit
import hashlib
import hmac
import json
import os
import re
import signal
import threading
import time
import zlib
from typing import Any, Callable, Dict, List, Optional, Tuple
from urllib.parse import parse_qs

PREFIX = "/api/learn-and-dive/"
TOP = 20                 # rows the board shows (the game's LIMIT)
MAX_ROWS = 5000          # the most rows kept; past it the oldest low score makes room
STALE_SEC = 7 * 86400    # a row not updated for this long is the first to make room
FLUSH_EVERY_SEC = 45     # the most often the board is written to Firestore
RETRY_LOAD_SEC = 30      # after a failed read, how long before trying again

# What one address may do (best effort: the address is only a rate-limit key). Generous, because a whole
# classroom of children can share one school address: 30 players send about 90 updates and 40 reads a minute.
NEW_PER_HOUR = 40        # new devices joining
NEW_PER_HOUR_ALL = 400   # new devices joining, from everyone together
POSTS_PER_MINUTE = 240   # score updates and leaves (one game sends at most 3 a minute)
READS_PER_MINUTE = 600

# plausibility: coins earned can only grow so fast
START_MAX = 5000         # the most a new row starts with
RATE_PER_SEC = 150       # about ten times a skilled player's average over two hours of play
BURST = 3000             # what a row may gain at once on top (boss chests, the Deep Treasure)
COINS_MAX = 10 ** 12     # the game's own cap (ECONOMY.maxCoins)
MET_MAX = 200            # animals met; the roster has 53

DOC_COLLECTION = "learnAndDive"
DOC_ID = "board"
DOC_MAX_BYTES = 900_000  # Firestore's document limit is 1 MiB

# The animals a player can be (kind 'playable' in learn-and-dive/src/data/roster.js).
# test_learn_and_dive_board.py reads roster.js and checks this list matches it.
PLAYABLE = frozenset((
    "mullet", "sardine", "bunker", "roosterfish", "bottlenose-dolphin", "hermit-crab", "sea-star",
    "common-octopus", "mantis-shrimp", "tarpon", "spiny-lobster", "barracuda", "goliath-grouper", "bonito",
    "lobster", "sea-urchin", "great-white-shark", "clownfish", "blue-tang", "reef-triggerfish",
    "cleaner-wrasse", "mandarin-goby", "sea-cucumber", "bobtail-squid", "cuttlefish", "spinner-dolphin",
    "manta-ray", "loggerhead-sea-turtle", "whale-shark", "mahi-mahi", "yellowfin-tuna", "blue-marlin",
    "sailfish", "flying-fish", "narwhal", "king-crab", "king-salmon", "giant-squid", "big-eye-tuna",
))

DEVICE_RE = re.compile(r"[A-Za-z0-9_-]{16,48}")
KEY_RE = re.compile(r"[A-Za-z0-9_-]{24,64}")
PID_RE = re.compile(r"[0-9a-f]{12}")

# ═══════════════════════════════════════════════════════════════════════════
#  NICKNAMES: the game's own rules (learn-and-dive/src/core/names.js), ported
# ═══════════════════════════════════════════════════════════════════════════
# The word lists are stored rot13, exactly as in names.js, so neither file
# spells them out. The test compares these strings with names.js.
_PARTS_ROT13 = ("shpx shx spx fuvg phag avtt ovgpu ovngpu juber fyhg cbea uvgyre cravf intva qvyqb ergneq snttbg "
                "gjng chffl onfgneq nffubyr nefrubyr wnpxnff cvff frkl gvgf xxx phzfubg oybjwbo unaqwbo zbyrfg "
                "pbpxfhpx zbgures qhzonff obyybpx ahgfnpx fpebghz grfgvpyr ohggubyr jrgonpx cbbc")
_WORDS_ROT13 = ("nff nefr frk pbpx qvpx snt sntf gvg encr encvfg cevpx obbo obbof nany nahf phz wvmm crqb anmv "
                "anmvf ubeal jnax jnaxre obare penc qnza uryy gubg arteb fcvp puvax xvxr tbbx qlxr genaal ubzb "
                "avt pbba jbc ubr ohgg ohggf ohggurnq ohggsnpr cbb cbbf crr sneg snegf snegl snegvat gheq gheqf")
_ROT13 = str.maketrans("abcdefghijklmnopqrstuvwxyz", "nopqrstuvwxyzabcdefghijklm")
_PARTS = tuple(w.translate(_ROT13) for w in _PARTS_ROT13.split())
_WORDS = frozenset(w.translate(_ROT13) for w in _WORDS_ROT13.split())
_SHOWN = re.compile(r"[A-Za-z][A-Za-z ]{1,23}")


def _squeeze(s: str, n: int) -> str:
    return re.sub(r"(.)\1+", r"\1", s) if n == 1 else re.sub(r"(.)\1{2,}", r"\1\1", s)


def rude(name: str) -> bool:
    low = str(name).lower()
    flat = re.sub(r"[^a-z]", "", low)
    forms = (flat, _squeeze(flat, 1), _squeeze(flat, 2))
    if any(p in f for p in _PARTS for f in forms):
        return True
    words = [w for w in re.split(r"[^a-z]+", low) if w]
    return any(f in _WORDS for w in words for f in (w, _squeeze(w, 1), _squeeze(w, 2)))


def allowed(nick: Any) -> bool:
    """The game's GULP_NAMES.allowed, and no space at either end."""
    return (isinstance(nick, str) and _SHOWN.fullmatch(nick) is not None and "  " not in nick
            and nick == nick.strip() and not rude(nick))


def _same_name(nick: str) -> str:
    return re.sub(r"\s+", "", nick).lower()


# ═══════════════════════════════════════════════════════════════════════════
#  WIRING
# ═══════════════════════════════════════════════════════════════════════════
_get_firestore: Callable[[], Any] = lambda: None
_verify_token: Callable[[str], Optional[dict]] = lambda token: None   # multiplayer_server's Firebase check
_clock: Callable[[], float] = time.time   # the tests set their own clock

_LOCK = threading.RLock()
# One write at a time: without it the 15-second loop and the stop-signal save could both be writing, and the
# older snapshot could land last. Re-entrant, because the stop signal can arrive during the exit save.
_FLUSH_LOCK = threading.RLock()
_rows: Dict[str, Dict[str, Any]] = {}     # device hash -> row
_loaded = False          # the stored board has been read (or there is no Firestore)
_persist = False         # rows are kept in Firestore
_load_failed_at = 0.0
_dirty = False
_version = 0
_last_flush = 0.0
_sorted: Optional[List[Tuple[str, Dict[str, Any]]]] = None
_flusher: Optional[threading.Thread] = None

_RL: Dict[str, Tuple[int, float]] = {}
_RL_LOCK = threading.Lock()


def init(*, get_firestore, verify_token=None, start_flusher: bool = True) -> None:
    """Wire up Firestore and the ID token check. Nothing is read until the first request asks."""
    global _get_firestore, _verify_token, _flusher
    _get_firestore = get_firestore
    if verify_token is not None:
        _verify_token = verify_token
    if start_flusher and _flusher is None:
        _flusher = threading.Thread(target=_flush_loop, name="learn-and-dive-board", daemon=True)
        _flusher.start()
        atexit.register(flush, True)
        _save_on_stop_signal()


def _save_on_stop_signal() -> None:
    """On SIGTERM, write the board, then do what SIGTERM did before (by default: stop the process)."""
    try:
        previous = signal.getsignal(signal.SIGTERM)
    except (AttributeError, ValueError):
        return

    def on_stop(signum, frame):
        try:
            flush(True)
        except Exception as exc:  # noqa: BLE001 - the stop must go on whatever happens here
            print(f"[dive] leaderboard could not be saved on stop: {exc}")
        if callable(previous):
            previous(signum, frame)
        elif previous != signal.SIG_IGN:
            signal.signal(signal.SIGTERM, signal.SIG_DFL)
            os.kill(os.getpid(), signal.SIGTERM)

    try:
        signal.signal(signal.SIGTERM, on_stop)
    except ValueError:
        pass  # not the main thread: the loop and the atexit save still run


def _reset_for_tests(get_firestore=lambda: None, clock=time.time, verify_token=lambda token: None) -> None:
    global _get_firestore, _verify_token, _clock, _rows, _loaded, _persist, _load_failed_at, _dirty, _version
    global _last_flush, _sorted
    with _LOCK:
        _get_firestore = get_firestore
        _verify_token = verify_token
        _clock = clock
        _rows = {}
        _loaded = False
        _persist = False
        _load_failed_at = 0.0
        _dirty = False
        _version = 0
        _last_flush = 0.0
        _sorted = None
    with _RL_LOCK:
        _RL.clear()


def enabled() -> bool:
    return True


def kept() -> bool:
    """Whether rows are kept in Firestore (False: memory only, gone on restart)."""
    try:
        return _get_firestore() is not None
    except Exception:  # noqa: BLE001 - a startup line must never stop the server booting
        return False


# ═══════════════════════════════════════════════════════════════════════════
#  STORAGE
# ═══════════════════════════════════════════════════════════════════════════
def _hash(kind: str, value: str) -> str:
    return hashlib.sha256(("learn-and-dive|" + kind + "|" + value).encode("utf-8")).hexdigest()


def _clean_row(r: Any) -> Optional[Dict[str, Any]]:
    """A row read back from Firestore is checked like a new one."""
    if not isinstance(r, dict):
        return None
    try:
        row = {"p": str(r["p"]), "k": str(r["k"]), "n": r["n"], "a": r["a"], "c": int(r["c"]), "m": int(r["m"]),
               "t": float(r["t"]), "s": float(r["s"])}
    except (KeyError, TypeError, ValueError):
        return None
    if not PID_RE.fullmatch(row["p"]) or not re.fullmatch(r"[0-9a-f]{32}", row["k"]):
        return None
    if not allowed(row["n"]) or row["a"] not in PLAYABLE:
        return None
    row["c"] = max(0, min(COINS_MAX, row["c"]))
    row["m"] = max(0, min(MET_MAX, row["m"]))
    return row


def _ensure_loaded() -> bool:
    """Read the stored board once. False while it cannot be read (then nothing may change)."""
    global _loaded, _persist, _load_failed_at, _rows, _sorted
    if _loaded:
        return True
    now = _clock()
    if _load_failed_at and now - _load_failed_at < RETRY_LOAD_SEC:
        return False
    db = _get_firestore()
    if db is None:
        _loaded, _persist = True, False
        return True
    try:
        snap = db.collection(DOC_COLLECTION).document(DOC_ID).get()
        rows: Dict[str, Dict[str, Any]] = {}
        if snap.exists:
            data = snap.to_dict() or {}
            blob = data.get("rows")
            if blob:
                raw = json.loads(zlib.decompress(bytes(blob)).decode("utf-8"))
                for h, r in (raw.items() if isinstance(raw, dict) else []):
                    row = _clean_row(r)
                    if row and re.fullmatch(r"[0-9a-f]{64}", str(h)):
                        rows[str(h)] = row
        _rows, _sorted = rows, None
        _loaded, _persist, _load_failed_at = True, True, 0.0
        print(f"[dive] leaderboard read from Firestore: {len(rows)} rows")
        return True
    except Exception as exc:  # noqa: BLE001
        _load_failed_at = now
        print(f"[dive] leaderboard could not be read ({type(exc).__name__}: {exc}); changes wait until it can")
        return False


def _changed() -> None:
    global _dirty, _version, _sorted
    _dirty = True
    _version += 1
    _sorted = None


def flush(force: bool = False) -> bool:
    """Write the board to Firestore if it changed (at most every FLUSH_EVERY_SEC unless forced)."""
    with _FLUSH_LOCK:
        return _flush_locked(force)


def _flush_locked(force: bool) -> bool:
    global _dirty, _last_flush
    with _LOCK:
        if not (_dirty and _loaded and _persist):
            return False
        now = _clock()
        if not force and now - _last_flush < FLUSH_EVERY_SEC:
            return False
        rows = {h: dict(r) for h, r in _rows.items()}   # a copy of every row: a score can land while this writes
        version = _version
        _last_flush = now
    payload = zlib.compress(json.dumps(rows, separators=(",", ":")).encode("utf-8"), 6)
    if len(payload) > DOC_MAX_BYTES:
        # should not happen at MAX_ROWS (about 150 KB), but never let the write fail on size
        with _LOCK:
            _make_room(len(_rows) // 10)
            _changed()
        print(f"[dive] leaderboard too big to save ({len(payload)} bytes); trimmed the lowest rows")
        return False
    try:
        db = _get_firestore()
        if db is None:
            return False
        db.collection(DOC_COLLECTION).document(DOC_ID).set({"rows": payload, "n": len(rows), "t": now, "v": 1})
    except Exception as exc:  # noqa: BLE001
        print(f"[dive] leaderboard could not be saved ({type(exc).__name__}: {exc}); will try again")
        return False
    with _LOCK:
        if _version == version:
            _dirty = False
    return True


def _flush_loop() -> None:
    while True:
        time.sleep(15)
        try:
            flush()
        except Exception as exc:  # noqa: BLE001
            print(f"[dive] leaderboard flush failed: {exc}")


def _ranked() -> List[Tuple[str, Dict[str, Any]]]:
    global _sorted
    if _sorted is None:
        _sorted = sorted(_rows.items(), key=lambda kv: (-kv[1]["c"], kv[1]["s"], kv[1]["p"]))
    return _sorted


def _public(row: Dict[str, Any]) -> Dict[str, Any]:
    return {"id": row["p"], "nick": row["n"], "animal": row["a"], "coins": row["c"], "met": row["m"]}


def _rank_of(pid: str) -> int:
    for i, (_, row) in enumerate(_ranked()):
        if row["p"] == pid:
            return i + 1
    return 0


def _make_room(n: int = 1) -> None:
    """Drop n rows: the lowest scores among rows not touched for a week, else the lowest scores."""
    now = _clock()
    order = sorted(_rows.items(), key=lambda kv: (now - kv[1]["t"] < STALE_SEC, kv[1]["c"], kv[1]["t"]))
    for h, _ in order[:max(1, n)]:
        _rows.pop(h, None)


def _board(me: Optional[str] = None) -> Dict[str, Any]:
    ranked = _ranked()
    out: Dict[str, Any] = {"ok": True, "rows": [_public(r) for _, r in ranked[:TOP]], "total": len(ranked),
                           "kept": _persist}
    if me:
        rank = _rank_of(me)
        if rank:
            out["me"] = {"id": me, "rank": rank, "coins": ranked[rank - 1][1]["c"]}
    return out


# ═══════════════════════════════════════════════════════════════════════════
#  RATE LIMITS
# ═══════════════════════════════════════════════════════════════════════════
def _rate_ok(bucket: str, client: str, limit: int, window: int) -> bool:
    now = time.time()
    key = "%s|%s|%d" % (bucket, client, int(now // window))
    with _RL_LOCK:
        if len(_RL) > 4000:
            for k in [k for k, v in _RL.items() if v[1] < now - 2 * window]:
                _RL.pop(k, None)
        count, _ = _RL.get(key, (0, now))
        count += 1
        _RL[key] = (count, now)
        return count <= limit


def _client_key(handler) -> str:
    """Best-effort caller identity, for rate limits only (Render is behind a proxy)."""
    try:
        xff = handler.headers.get("X-Forwarded-For", "") if handler.headers else ""
        if xff:
            return xff.split(",")[0].strip()[:64]
        return str(handler.client_address[0])[:64]
    except Exception:  # noqa: BLE001
        return "unknown"


# ═══════════════════════════════════════════════════════════════════════════
#  ACTIONS
# ═══════════════════════════════════════════════════════════════════════════
def _whole(value: Any, low: int, high: int) -> Optional[int]:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if value != value or value in (float("inf"), float("-inf")):
        return None
    return max(low, min(high, int(value)))


def _account(body: Dict[str, Any]) -> Optional[str]:
    """The uid of a verified Firebase ID token in the body, or None."""
    token = body.get("idToken")
    if not isinstance(token, str) or not token or len(token) > 4096:
        return None
    try:
        claims = _verify_token(token)
    except Exception:  # noqa: BLE001 - a bad token is just not signed in
        claims = None
    uid = claims.get("uid") if isinstance(claims, dict) else None
    return uid if isinstance(uid, str) and 0 < len(uid) <= 128 else None


def _place(body: Dict[str, Any]) -> Tuple[Optional[Tuple[str, str, str]], Optional[Tuple[int, Dict[str, Any]]]]:
    """Where a request's row lives: (row key, key hash, public id for a new row), or the refusal.
    A request with an idToken is an account's, and only a token that checks out will do; one without is a
    device's (a game from before accounts)."""
    if "idToken" in body:
        uid = _account(body)
        if uid is None:
            return None, (401, {"ok": False, "error": "signin"})
        return (_hash("account", uid), _hash("account-key", uid)[:32], _hash("pid", "account|" + uid)[:12]), None
    ident = _identity(body)
    if not ident:
        return None, (400, {"ok": False, "error": "bad_device"})
    device, key = ident
    return (_hash("device", device), _hash("key", key)[:32], _hash("pid", device)[:12]), None


def _identity(body: Dict[str, Any]) -> Optional[Tuple[str, str]]:
    device, key = body.get("device"), body.get("key")
    if not isinstance(device, str) or not isinstance(key, str):
        return None
    if not DEVICE_RE.fullmatch(device) or not KEY_RE.fullmatch(key):
        return None
    return device, key


def read_board(me: Any = None, client: str = "") -> Tuple[int, Dict[str, Any]]:
    if client and not _rate_ok("read", client, READS_PER_MINUTE, 60):
        return 429, {"ok": False, "error": "too_many_requests"}
    pid = me if isinstance(me, str) and PID_RE.fullmatch(me) else None
    with _LOCK:
        if not _ensure_loaded():
            return 503, {"ok": False, "error": "unavailable"}
        return 200, _board(pid)


def post_score(body: Dict[str, Any], client: str = "") -> Tuple[int, Dict[str, Any]]:
    if client and not _rate_ok("post", client, POSTS_PER_MINUTE, 60):
        return 429, {"ok": False, "error": "too_many_requests"}
    place, refused = _place(body)
    if refused:
        return refused
    h, kh, new_pid = place
    nick = body.get("nick")
    if not allowed(nick):
        why = "rude" if isinstance(nick, str) and rude(nick) else "bad"
        return 400, {"ok": False, "error": "name", "why": why}
    animal = body.get("animal")
    if animal not in PLAYABLE:
        return 400, {"ok": False, "error": "bad_animal"}
    claim = _whole(body.get("coins"), 0, COINS_MAX)
    met = _whole(body.get("met"), 0, MET_MAX)
    if claim is None or met is None:
        return 400, {"ok": False, "error": "bad_numbers"}
    with _LOCK:
        if not _ensure_loaded():
            return 503, {"ok": False, "error": "unavailable"}
        row = _rows.get(h)
        if row is not None and not hmac.compare_digest(row["k"], kh):
            return 403, {"ok": False, "error": "key"}
        old = _old_device_row(body) if "idToken" in body else None
        if old is not None and old != h:
            # this device's row from before accounts: it becomes the account's row, or goes if there is one
            moved = _rows.pop(old)
            if row is None:
                moved["k"] = kh
                _rows[h] = row = moved
            _changed()
        same = _same_name(nick)
        for other_h, other in _rows.items():
            if other_h != h and _same_name(other["n"]) == same:
                return 409, {"ok": False, "error": "name", "why": "taken"}
        now = _clock()
        if row is None:
            if client and not _rate_ok("new", client, NEW_PER_HOUR, 3600):
                return 429, {"ok": False, "error": "too_many_requests"}
            if not _rate_ok("new-all", "*", NEW_PER_HOUR_ALL, 3600):
                return 429, {"ok": False, "error": "too_many_requests"}
            if len(_rows) >= MAX_ROWS:
                _make_room(len(_rows) - MAX_ROWS + 1)
            coins = min(claim, START_MAX)
            row = {"p": new_pid, "k": kh, "s": now}
            _rows[h] = row
        else:
            most = row["c"] + max(0.0, now - row["t"]) * RATE_PER_SEC + BURST
            coins = int(min(claim, most))
        row.update({"n": nick, "a": animal, "c": coins, "m": met, "t": now})
        _changed()
        out = _board(row["p"])
        out["me"]["behind"] = coins < claim
        return 200, out


def _old_device_row(body: Dict[str, Any]) -> Optional[str]:
    """The key of the row this device made before accounts, if the body proves it is this device's."""
    ident = _identity(body)
    if not ident:
        return None
    h = _hash("device", ident[0])
    row = _rows.get(h)
    if row is None or not hmac.compare_digest(row["k"], _hash("key", ident[1])[:32]):
        return None
    return h


def leave(body: Dict[str, Any], client: str = "") -> Tuple[int, Dict[str, Any]]:
    if client and not _rate_ok("post", client, POSTS_PER_MINUTE, 60):
        return 429, {"ok": False, "error": "too_many_requests"}
    place, refused = _place(body)
    if refused:
        return refused
    h, kh, _ = place
    with _LOCK:
        if not _ensure_loaded():
            return 503, {"ok": False, "error": "unavailable"}
        row = _rows.get(h)
        if row is not None:
            if not hmac.compare_digest(row["k"], kh):
                return 403, {"ok": False, "error": "key"}
            _rows.pop(h, None)
            _changed()
        return 200, {"ok": True, "left": row is not None}


# ═══════════════════════════════════════════════════════════════════════════
#  HTTP
# ═══════════════════════════════════════════════════════════════════════════
def handle_get(handler, parsed) -> bool:
    if parsed.path.rstrip("/") != PREFIX + "board":
        return False
    me = (parse_qs(parsed.query or "").get("me") or [None])[0]
    status, out = read_board(me, _client_key(handler))
    handler._send_json(out, status=status)
    return True


def handle_post(handler, parsed, body: Dict[str, Any]) -> bool:
    path = parsed.path.rstrip("/")
    if not path.startswith(PREFIX.rstrip("/")):
        return False
    action = path[len(PREFIX):]
    body = body if isinstance(body, dict) else {}
    if action == "score":
        status, out = post_score(body, _client_key(handler))
    elif action == "leave":
        status, out = leave(body, _client_key(handler))
    elif action == "board":
        status, out = read_board(body.get("me"), _client_key(handler))
    else:
        status, out = 404, {"ok": False, "error": "not_found"}
    handler._send_json(out, status=status)
    return True
