#!/usr/bin/env python3
"""Learn and Dive's leaderboard for the website copy (learn_and_dive_board.py).

Run:  python3 -m unittest test_learn_and_dive_board -v

What has to hold:
  * the nickname rules and the list of playable animals are the game's own
    (learn-and-dive/src/core/names.js and src/data/roster.js), so a name the
    game accepts is a name the server accepts, and the other way round;
  * a signed-in player (a verified Firebase ID token) is ONE row, whatever
    device sends it; a bad token is refused, and the stored board holds no uid;
  * a device's row from before accounts becomes the account's the first time
    that device signs in (or goes, if the account already has a row);
  * a device's key guards its row: another device cannot change or remove it;
  * names are unique, ignoring case and spaces;
  * scores are checked: a new row starts at no more than START_MAX and a row
    grows no faster than RATE_PER_SEC, and the reply says when it is behind;
  * the stored board is read once, written back as one document, and never
    written over after a read that failed;
  * the routes really are wired into the game server, with CORS, because the
    website (another origin) is what calls them.
"""

import codecs
import copy
import http.client
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import unittest
import zlib

import learn_and_dive_board as board
import multiplayer_server as mp

ROOT = os.path.dirname(os.path.abspath(__file__))
NAMES_JS = os.path.join(ROOT, "learn-and-dive", "src", "core", "names.js")
ROSTER_JS = os.path.join(ROOT, "learn-and-dive", "src", "data", "roster.js")


def _device(n):
    return ("dev%02d" % n) + "A" * 18


def _key(n):
    return ("key%02d" % n) + "b" * 26


class Clock:
    def __init__(self, t=1_800_000_000.0):
        self.t = t

    def __call__(self):
        return self.t


class FakeSnap:
    def __init__(self, data):
        self._data = data

    @property
    def exists(self):
        return self._data is not None

    def to_dict(self):
        return copy.deepcopy(self._data)


class FakeDoc:
    def __init__(self, db, path):
        self.db, self.path = db, path

    def get(self):
        self.db.reads += 1
        if self.db.fail_reads:
            raise RuntimeError("firestore is down")
        return FakeSnap(self.db.docs.get(self.path))

    def set(self, data):
        self.db.writes += 1
        if self.db.fail_writes:
            raise RuntimeError("firestore is down")
        self.db.docs[self.path] = copy.deepcopy(data)


class FakeCollection:
    def __init__(self, db, name):
        self.db, self.name = db, name

    def document(self, doc_id):
        return FakeDoc(self.db, self.name + "/" + doc_id)


class FakeDB:
    def __init__(self):
        self.docs, self.reads, self.writes = {}, 0, 0
        self.fail_reads = self.fail_writes = False

    def collection(self, name):
        return FakeCollection(self, name)


def _verify(token):
    """The tests' stand-in for Firebase: "tok:<uid>" is that account, anything else is not signed in."""
    return {"uid": token[4:]} if isinstance(token, str) and token.startswith("tok:") and len(token) > 4 else None


def acct(uid, nick, coins=0, animal="mullet", met=1, device=None, addr="10.1.0.1"):
    body = {"idToken": "tok:" + uid, "nick": nick, "animal": animal, "coins": coins, "met": met}
    if device is not None:
        body.update({"device": _device(device), "key": _key(device)})
    return board.post_score(body, addr)


def score(n, nick, coins=0, animal="mullet", met=1, key=None):
    return board.post_score({"device": _device(n), "key": key or _key(n), "nick": nick, "animal": animal,
                             "coins": coins, "met": met}, "10.0.0.%d" % n)


class GameFilesAgree(unittest.TestCase):
    """The server's copy of the rules is the game's own."""

    def test_the_word_lists_are_the_games(self):
        src = open(NAMES_JS, encoding="utf-8").read()
        parts = re.search(r"const PARTS = '([^']+)'", src).group(1)
        words = re.search(r"const WORDS = '([^']+)'", src).group(1)
        self.assertEqual(board._PARTS_ROT13, parts)
        self.assertEqual(board._WORDS_ROT13, words)
        self.assertIn(r"const MAX = 16, SHOWN = /^[A-Za-z][A-Za-z ]{1,23}$/", src)

    def test_the_playable_animals_are_the_rosters(self):
        src = open(ROSTER_JS, encoding="utf-8").read()
        ids = set(re.findall(r"\{ id: '([a-z-]+)',[^\n]*kind: 'playable'", src))
        self.assertEqual(set(board.PLAYABLE), ids)
        self.assertGreaterEqual(board.MET_MAX, len(re.findall(r"^\s*\{ id: '", src, re.M)))

    def test_every_made_up_name_is_allowed(self):
        """'Make one up' names come from two lists in names.js; every pair must pass here too."""
        src = open(NAMES_JS, encoding="utf-8").read()
        adj = re.findall(r"'([A-Za-z ]+)'", re.search(r"const ADJ = \[([^\]]+)\]", src).group(1))
        who = re.findall(r"'([A-Za-z ]+)'", re.search(r"const WHO = \[([^\]]+)\]", src).group(1))
        self.assertGreater(len(adj) * len(who), 100)
        for a in adj:
            for w in who:
                self.assertTrue(board.allowed(a + " " + w), a + " " + w)


class Names(unittest.TestCase):

    def test_good_names(self):
        for n in ("Sam", "Splashy Sardine", "Jo", "Bass", "Grape", "Peacock", "Scallop", "Thorny", "Wiggly Whale Shark"):
            self.assertTrue(board.allowed(n), n)

    def test_bad_names(self):
        for n in ("", "J", "Sam2", "Sam!", "Sam  Two", " Sam", "Sam ", "Sam\n", "a" * 25, None, 5, "x@y.com", "555 1234"):
            self.assertFalse(board.allowed(n), repr(n))

    def test_rude_names(self):
        # written rot13 here too, so this file does not spell them out either
        for n in ("shpx Lbh", "Fuuuvg", "Ohgg Snpr", "S h p x"):
            name = codecs.decode(n, "rot13")
            self.assertTrue(board.rude(name), n)
            self.assertFalse(board.allowed(name), n)


class Board(unittest.TestCase):

    def setUp(self):
        self.clock = Clock()
        board._reset_for_tests(clock=self.clock)

    def test_a_new_device_joins_and_reads_back_its_row(self):
        status, out = score(1, "Sunny Sardine", coins=120, animal="sardine", met=4)
        self.assertEqual(status, 200)
        me = out["me"]
        self.assertTrue(re.fullmatch(r"[0-9a-f]{12}", me["id"]))
        self.assertEqual((me["rank"], me["coins"], me["behind"]), (1, 120, False))
        self.assertEqual(out["rows"], [{"id": me["id"], "nick": "Sunny Sardine", "animal": "sardine", "coins": 120, "met": 4}])
        self.assertEqual(out["total"], 1)
        self.assertFalse(out["kept"])
        status, again = board.read_board(me["id"])
        self.assertEqual(status, 200)
        self.assertEqual(again["me"], {"id": me["id"], "rank": 1, "coins": 120})

    def test_the_row_says_nothing_but_the_nickname_and_game_numbers(self):
        score(1, "Sunny Sardine", coins=50)
        _, out = board.read_board()
        self.assertEqual(set(out["rows"][0]), {"id", "nick", "animal", "coins", "met"})
        text = json.dumps(out)
        self.assertNotIn(_device(1), text)
        self.assertNotIn(_key(1), text)

    def test_the_same_device_updates_its_own_row(self):
        score(1, "Sunny Sardine", coins=10)
        self.clock.t += 30
        status, out = score(1, "Sunny Sardine", coins=400, animal="bunker", met=9)
        self.assertEqual(status, 200)
        self.assertEqual(out["total"], 1)
        self.assertEqual(out["rows"][0]["coins"], 400)
        self.assertEqual(out["rows"][0]["animal"], "bunker")

    def test_a_device_can_change_its_name(self):
        score(1, "Sunny Sardine", coins=10)
        status, out = score(1, "Brave Bunker", coins=10)
        self.assertEqual(status, 200)
        self.assertEqual([r["nick"] for r in out["rows"]], ["Brave Bunker"])

    def test_another_device_cannot_change_or_remove_a_row(self):
        _, first = score(1, "Sunny Sardine", coins=10)
        status, out = board.post_score({"device": _device(1), "key": _key(2), "nick": "Mean Name", "animal": "mullet",
                                        "coins": 999, "met": 1}, "10.0.0.9")
        self.assertEqual((status, out["error"]), (403, "key"))
        status, out = board.leave({"device": _device(1), "key": _key(2)}, "10.0.0.9")
        self.assertEqual((status, out["error"]), (403, "key"))
        _, now = board.read_board()
        self.assertEqual(now["rows"], first["rows"])

    def test_two_devices_are_two_rows(self):
        score(1, "Sunny Sardine", coins=10)
        score(2, "Brave Bunker", coins=20)
        _, out = board.read_board()
        self.assertEqual([r["nick"] for r in out["rows"]], ["Brave Bunker", "Sunny Sardine"])
        self.assertEqual(out["total"], 2)

    def test_names_are_unique_ignoring_case_and_spaces(self):
        score(1, "Sunny Sardine", coins=10)
        for taken in ("Sunny Sardine", "sunny sardine", "SunnySardine", "SUNNY SARDINE"):
            status, out = score(2, taken, coins=10)
            self.assertEqual((status, out.get("why")), (409, "taken"), taken)
        status, _ = score(2, "Sunny Bunker", coins=10)
        self.assertEqual(status, 200)

    def test_bad_requests_are_refused(self):
        cases = [
            ({"device": "short", "key": _key(1)}, "bad_device"),
            ({"device": _device(1), "key": "short"}, "bad_device"),
            ({"device": _device(1) + "!", "key": _key(1)}, "bad_device"),
            ({"device": _device(1), "key": _key(1), "nick": "Sam2", "animal": "mullet", "coins": 1, "met": 1}, "name"),
            ({"device": _device(1), "key": _key(1), "nick": "Sam", "animal": "kraken", "coins": 1, "met": 1}, "bad_animal"),
            ({"device": _device(1), "key": _key(1), "nick": "Sam", "animal": "mullet", "coins": "9", "met": 1}, "bad_numbers"),
            ({"device": _device(1), "key": _key(1), "nick": "Sam", "animal": "mullet", "coins": True, "met": 1}, "bad_numbers"),
            ({"device": _device(1), "key": _key(1), "nick": "Sam", "animal": "mullet", "coins": float("nan"), "met": 1}, "bad_numbers"),
            ({"device": _device(1), "key": _key(1), "nick": "Sam", "animal": "mullet", "coins": 1}, "bad_numbers"),
        ]
        for body, error in cases:
            status, out = board.post_score(body, "10.0.0.1")
            self.assertEqual((status, out.get("error")), (400, error), body)
        _, out = board.read_board()
        self.assertEqual(out["total"], 0)

    def test_a_new_row_starts_no_higher_than_start_max(self):
        status, out = score(1, "Sunny Sardine", coins=10 ** 12)
        self.assertEqual(status, 200)
        self.assertEqual(out["me"]["coins"], board.START_MAX)
        self.assertTrue(out["me"]["behind"])

    def test_a_row_grows_no_faster_than_the_rate(self):
        score(1, "Sunny Sardine", coins=1000)
        self.clock.t += 20
        _, out = score(1, "Sunny Sardine", coins=10 ** 9)
        most = 1000 + 20 * board.RATE_PER_SEC + board.BURST
        self.assertEqual(out["me"]["coins"], most)
        self.assertTrue(out["me"]["behind"])
        # an honest player who was away all day catches up at once
        self.clock.t += 86400
        _, out = score(1, "Sunny Sardine", coins=250_000)
        self.assertEqual((out["me"]["coins"], out["me"]["behind"]), (250_000, False))

    def test_numbers_are_capped(self):
        score(1, "Sunny Sardine", coins=10, met=10 ** 6)
        _, out = board.read_board()
        self.assertEqual(out["rows"][0]["met"], board.MET_MAX)
        status, out = score(2, "Brave Bunker", coins=-50)
        self.assertEqual((status, out["me"]["coins"]), (200, 0))

    def test_the_board_shows_the_top_twenty_and_your_rank_below_them(self):
        for n in range(25):
            score(n + 1, "Player " + "abcdefghijklmnopqrstuvwxyz"[n], coins=(n + 1) * 10)
        _, out = board.read_board()
        self.assertEqual(len(out["rows"]), board.TOP)
        self.assertEqual(out["total"], 25)
        self.assertEqual(out["rows"][0]["coins"], 250)
        self.assertEqual([r["coins"] for r in out["rows"]], sorted([r["coins"] for r in out["rows"]], reverse=True))
        _, low = score(1, "Player a", coins=10)
        self.assertEqual(low["me"]["rank"], 25)
        self.assertNotIn(low["me"]["id"], [r["id"] for r in low["rows"]])

    def test_leaving_removes_the_row(self):
        _, out = score(1, "Sunny Sardine", coins=10)
        status, left = board.leave({"device": _device(1), "key": _key(1)}, "10.0.0.1")
        self.assertEqual((status, left), (200, {"ok": True, "left": True}))
        _, now = board.read_board(out["me"]["id"])
        self.assertEqual((now["total"], now.get("me")), (0, None))
        # leaving twice is fine, and the name is free again
        self.assertEqual(board.leave({"device": _device(1), "key": _key(1)}, "10.0.0.1")[0], 200)
        self.assertEqual(score(2, "Sunny Sardine", coins=1)[0], 200)

    def test_new_devices_are_rate_limited_per_address(self):
        letters = "abcdefghijklmnopqrstuvwxyz"
        name = lambda n: "Player " + letters[n // 26] + letters[n % 26]
        for n in range(board.NEW_PER_HOUR):
            status, _ = board.post_score({"device": _device(n), "key": _key(n), "nick": name(n),
                                          "animal": "mullet", "coins": 1, "met": 1}, "10.9.9.9")
            self.assertEqual(status, 200, n)
        status, out = board.post_score({"device": _device(50), "key": _key(50), "nick": "One Too Many",
                                        "animal": "mullet", "coins": 1, "met": 1}, "10.9.9.9")
        self.assertEqual((status, out["error"]), (429, "too_many_requests"))
        # a device already on the board may still update itself from that address
        status, _ = board.post_score({"device": _device(0), "key": _key(0), "nick": name(0),
                                      "animal": "mullet", "coins": 5, "met": 1}, "10.9.9.9")
        self.assertEqual(status, 200)

    def test_a_full_board_makes_room_with_the_oldest_low_score(self):
        saved = board.MAX_ROWS
        board.MAX_ROWS = 3
        try:
            score(1, "Old Low", coins=5)
            self.clock.t += board.STALE_SEC + 10
            score(2, "New Low", coins=1)
            score(3, "High", coins=900)
            status, _ = score(4, "Newcomer", coins=50)
            self.assertEqual(status, 200)
            _, out = board.read_board()
            self.assertEqual(sorted(r["nick"] for r in out["rows"]), ["High", "New Low", "Newcomer"])
        finally:
            board.MAX_ROWS = saved


class Accounts(unittest.TestCase):
    """A signed-in game sends its ID token: the row is the account's, on every device."""

    def setUp(self):
        self.clock = Clock()
        board._reset_for_tests(clock=self.clock, verify_token=_verify)

    def test_one_account_is_one_row_on_every_device(self):
        status, first = acct("alice-uid", "Sunny Sardine", coins=100, addr="10.1.0.1")
        self.assertEqual(status, 200)
        self.clock.t += 60
        status, second = acct("alice-uid", "Sunny Sardine", coins=900, animal="bunker", addr="10.2.0.2")  # her phone
        self.assertEqual(status, 200)
        self.assertEqual(second["total"], 1)
        self.assertEqual(second["me"]["id"], first["me"]["id"])
        self.assertEqual((second["rows"][0]["coins"], second["rows"][0]["animal"]), (900, "bunker"))

    def test_two_accounts_are_two_rows_and_names_stay_unique(self):
        acct("alice-uid", "Sunny Sardine", coins=10)
        status, out = acct("bob-uid", "sunny sardine", coins=10)
        self.assertEqual((status, out.get("why")), (409, "taken"))
        status, out = acct("bob-uid", "Brave Bunker", coins=20)
        self.assertEqual((status, out["total"]), (200, 2))

    def test_a_token_that_does_not_check_out_is_refused(self):
        for token in ("", "nope", "tok:", 7, "tok:" + "x" * 5000):
            status, out = board.post_score({"idToken": token, "nick": "Sunny Sardine", "animal": "mullet",
                                            "coins": 1, "met": 1}, "10.1.0.1")
            self.assertEqual((status, out["error"]), (401, "signin"), token if isinstance(token, int) else token[:10])
        self.assertEqual(board.read_board()[1]["total"], 0)

    def test_the_board_never_holds_the_uid(self):
        db = FakeDB()
        board._reset_for_tests(get_firestore=lambda: db, clock=self.clock, verify_token=_verify)
        acct("alice-uid-1234567890", "Sunny Sardine", coins=10)
        board.flush(True)
        raw = zlib.decompress(db.docs[board.DOC_COLLECTION + "/" + board.DOC_ID]["rows"]).decode()
        self.assertNotIn("alice-uid-1234567890", raw)
        self.assertNotIn("alice-uid-1234567890", json.dumps(board.read_board()[1]))

    def test_a_row_from_before_accounts_becomes_the_accounts(self):
        _, before = score(1, "Timmy", coins=199, animal="sardine", met=8)
        self.clock.t += 30
        status, out = acct("tim-uid", "Timmy", coins=10 ** 9, animal="sardine", met=8, device=1)
        self.assertEqual(status, 200)
        self.assertEqual(out["total"], 1)
        self.assertEqual(out["me"]["id"], before["me"]["id"], "the same place on the board, with the same public id")
        # its coins keep growing at the rate from where they were, not from a new row's start
        self.assertEqual(out["me"]["coins"], 199 + 30 * board.RATE_PER_SEC + board.BURST)
        # the device's own id and key no longer reach the row: it is the account's now
        status, refused = score(1, "Timmy", coins=5)
        self.assertEqual((status, refused.get("why")), (409, "taken"))
        self.assertEqual(board.read_board()[1]["total"], 1)

    def test_another_devices_row_goes_when_the_account_already_has_one(self):
        score(1, "Timmy", coins=199)
        score(2, "Timmey", coins=108)
        score(3, "Tim", coins=70)
        acct("tim-uid", "Timmy", coins=199, device=1)
        status, out = acct("tim-uid", "Timmy", coins=199, device=2)
        self.assertEqual((status, sorted(r["nick"] for r in out["rows"])), (200, ["Tim", "Timmy"]))
        _, out = acct("tim-uid", "Timmy", coins=199, device=3)
        self.assertEqual([r["nick"] for r in out["rows"]], ["Timmy"])
        self.assertEqual(score(9, "Timmey", coins=1)[0], 200, "and the names those rows had are free again")

    def test_a_device_id_without_its_key_claims_nothing(self):
        score(1, "Timmy", coins=199)
        status, out = board.post_score({"idToken": "tok:mallory", "device": _device(1), "key": _key(2),
                                        "nick": "Mallory Manta", "animal": "mullet", "coins": 1, "met": 1}, "10.1.0.9")
        self.assertEqual(status, 200)
        self.assertEqual(sorted(r["nick"] for r in out["rows"]), ["Mallory Manta", "Timmy"])

    def test_a_signed_in_player_can_leave(self):
        acct("alice-uid", "Sunny Sardine", coins=10)
        status, out = board.leave({"idToken": "tok:alice-uid"}, "10.1.0.1")
        self.assertEqual((status, out), (200, {"ok": True, "left": True}))
        self.assertEqual(board.read_board()[1]["total"], 0)
        self.assertEqual(board.leave({"idToken": "bad"}, "10.1.0.1")[0], 401)


class Stored(unittest.TestCase):
    """One Firestore document, read once, written back at most every FLUSH_EVERY_SEC."""

    def setUp(self):
        self.clock = Clock()
        self.db = FakeDB()
        board._reset_for_tests(get_firestore=lambda: self.db, clock=self.clock)

    def doc(self):
        return self.db.docs.get(board.DOC_COLLECTION + "/" + board.DOC_ID)

    def test_rows_survive_a_restart(self):
        score(1, "Sunny Sardine", coins=70, animal="sardine", met=3)
        score(2, "Brave Bunker", coins=90, animal="bunker", met=6)
        self.assertTrue(board.flush(True))
        stored = self.doc()
        self.assertEqual(stored["n"], 2)
        raw = json.loads(zlib.decompress(stored["rows"]).decode())
        self.assertNotIn(_device(1), json.dumps(raw))
        self.assertNotIn(_key(1), json.dumps(raw))
        _, before = board.read_board()
        board._reset_for_tests(get_firestore=lambda: self.db, clock=self.clock)  # the server restarts
        _, after = board.read_board()
        self.assertEqual(after["rows"], before["rows"])
        self.assertTrue(after["kept"])
        # and the device still owns its row
        self.clock.t += 10
        status, out = score(1, "Sunny Sardine", coins=80, animal="sardine", met=3)
        self.assertEqual((status, out["total"]), (200, 2))

    def test_it_is_read_once_and_written_at_most_every_interval(self):
        for n in range(5):
            score(n + 1, "Player " + "abcde"[n], coins=n)
            board.read_board()
        self.assertEqual(self.db.reads, 1)
        self.assertTrue(board.flush())
        self.assertFalse(board.flush())          # nothing changed
        score(1, "Player a", coins=9)
        self.assertFalse(board.flush())          # changed, but too soon
        self.clock.t += board.FLUSH_EVERY_SEC
        self.assertTrue(board.flush())
        self.assertEqual(self.db.writes, 2)

    def test_a_failed_read_never_lets_an_empty_board_overwrite_the_real_one(self):
        score(1, "Sunny Sardine", coins=70)
        board.flush(True)
        real = self.doc()
        board._reset_for_tests(get_firestore=lambda: self.db, clock=self.clock)
        self.db.fail_reads = True
        status, out = score(2, "Brave Bunker", coins=5)
        self.assertEqual((status, out["error"]), (503, "unavailable"))
        self.assertEqual(board.read_board()[0], 503)
        self.assertFalse(board.flush(True))
        self.assertEqual(self.doc(), real)
        # once Firestore answers again, the real board is back
        self.db.fail_reads = False
        self.clock.t += board.RETRY_LOAD_SEC
        status, out = board.read_board()
        self.assertEqual((status, [r["nick"] for r in out["rows"]]), (200, ["Sunny Sardine"]))

    def test_a_failed_write_is_tried_again(self):
        score(1, "Sunny Sardine", coins=70)
        self.db.fail_writes = True
        self.assertFalse(board.flush(True))
        self.db.fail_writes = False
        self.assertTrue(board.flush(True))
        self.assertEqual(self.doc()["n"], 1)

    def test_a_bad_stored_row_is_dropped_not_shown(self):
        score(1, "Sunny Sardine", coins=70)
        board.flush(True)
        raw = json.loads(zlib.decompress(self.doc()["rows"]).decode())
        h = next(iter(raw))
        raw["f" * 64] = dict(raw[h], n="Sam2", p="aaaaaaaaaaaa")
        self.db.docs[board.DOC_COLLECTION + "/" + board.DOC_ID]["rows"] = zlib.compress(json.dumps(raw).encode())
        board._reset_for_tests(get_firestore=lambda: self.db, clock=self.clock)
        _, out = board.read_board()
        self.assertEqual([r["nick"] for r in out["rows"]], ["Sunny Sardine"])


# A server of its own, in a process of its own, so the test can stop it the way a deploy does.
_STOPPED_SERVER = r'''
import os, signal, sys, time
sys.path.insert(0, sys.argv[1])
import learn_and_dive_board as board

class Snap:
    exists = False
    def to_dict(self):
        return {}

class Doc:
    def get(self):
        return Snap()
    def set(self, data):
        print("saved %d rows" % data["n"], flush=True)

class Collection:
    def document(self, doc_id):
        return Doc()

class DB:
    def collection(self, name):
        return Collection()

if sys.argv[2] == "theirs":
    def theirs(signum, frame):
        print("their handler ran", flush=True)
        os._exit(3)
    signal.signal(signal.SIGTERM, theirs)
db = DB()
board.init(get_firestore=lambda: db)
status, _ = board.post_score({"device": "d" * 20, "key": "k" * 30, "nick": "Sunny Sardine", "animal": "sardine",
                              "coins": 5, "met": 1})
print("ready", status, flush=True)
time.sleep(30)
print("still running", flush=True)
'''


@unittest.skipUnless(hasattr(signal, "SIGTERM") and os.name == "posix", "needs POSIX signals")
class StopSignal(unittest.TestCase):
    """A deploy stops the server with SIGTERM, and Python skips atexit then: the board is saved first."""

    def stop(self, mode):
        proc = subprocess.Popen([sys.executable, "-c", _STOPPED_SERVER, ROOT, mode], stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, text=True)
        try:
            seen = []
            while True:
                line = proc.stdout.readline()
                self.assertTrue(line, "the server ended before it was ready: " + "".join(seen))
                seen.append(line)
                if line.startswith("ready"):
                    break
            self.assertEqual(line.strip(), "ready 200")
            proc.send_signal(signal.SIGTERM)
            rest, _ = proc.communicate(timeout=20)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
        return proc.returncode, [l for l in rest.splitlines() if not l.startswith("[dive]")]

    def test_the_board_is_saved_and_the_server_still_stops(self):
        code, lines = self.stop("default")
        self.assertEqual(lines, ["saved 1 rows"])
        self.assertEqual(code, -signal.SIGTERM, "it stops the way SIGTERM stopped it before")

    def test_a_handler_that_was_there_before_still_runs_after_the_save(self):
        code, lines = self.stop("theirs")
        self.assertEqual(lines, ["saved 1 rows", "their handler ran"])
        self.assertEqual(code, 3)


_SANDBOX = {}


def setUpModule():
    tmp = tempfile.mkdtemp(prefix="cc-dive-board-test-")
    _SANDBOX["dir"] = tmp
    _SANDBOX["saved"] = {"ROOM_STATE_DIR": mp.ROOM_STATE_DIR}
    mp.ROOM_STATE_DIR = os.path.join(tmp, "state")
    os.makedirs(mp.ROOM_STATE_DIR, exist_ok=True)


def tearDownModule():
    for key, value in _SANDBOX.get("saved", {}).items():
        setattr(mp, key, value)
    shutil.rmtree(_SANDBOX.get("dir", ""), ignore_errors=True)
    board._reset_for_tests()


class OverHttp(unittest.TestCase):
    """The real game server, a real socket: the routes, the status codes and CORS."""

    @classmethod
    def setUpClass(cls):
        cls.server = mp.StableThreadingHTTPServer(("127.0.0.1", 0), mp.MultiplayerHandler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def setUp(self):
        board._reset_for_tests()

    def call(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        try:
            h = {"Origin": "https://currentsandcritters.com"}
            h.update(headers or {})
            data = None
            if body is not None:
                data = json.dumps(body).encode()
                h["Content-Type"] = "application/json"
            conn.request(method, path, body=data, headers=h)
            resp = conn.getresponse()
            raw = resp.read()
            hdrs = {k.lower(): v for k, v in resp.getheaders()}
            if hdrs.get("content-encoding") == "gzip":
                import gzip
                raw = gzip.decompress(raw)
            return resp.status, hdrs, (json.loads(raw) if raw and "json" in hdrs.get("content-type", "") else raw)
        finally:
            conn.close()

    def test_join_read_update_and_leave(self):
        me = {"device": _device(7), "key": _key(7)}
        status, hdrs, out = self.call("POST", "/api/learn-and-dive/score",
                                      dict(me, nick="Jolly Manta", animal="roosterfish", coins=300, met=12))
        self.assertEqual(status, 200)
        self.assertTrue(hdrs.get("access-control-allow-origin"))
        self.assertIn("no-store", hdrs.get("cache-control", ""))
        pid = out["me"]["id"]
        status, _, read = self.call("GET", "/api/learn-and-dive/board?me=" + pid)
        self.assertEqual(status, 200)
        self.assertEqual(read["rows"][0]["nick"], "Jolly Manta")
        self.assertEqual(read["me"]["rank"], 1)
        status, _, out = self.call("POST", "/api/learn-and-dive/score",
                                   dict(me, key=_key(8), nick="Jolly Manta", animal="roosterfish", coins=301, met=12))
        self.assertEqual((status, out["error"]), (403, "key"))
        status, _, out = self.call("POST", "/api/learn-and-dive/leave", me)
        self.assertEqual((status, out["left"]), (200, True))
        status, _, read = self.call("GET", "/api/learn-and-dive/board")
        self.assertEqual((status, read["total"]), (200, 0))

    def test_a_signed_in_game_over_http(self):
        board._reset_for_tests(verify_token=_verify)
        status, _, out = self.call("POST", "/api/learn-and-dive/score",
                                   {"idToken": "tok:jolly", "nick": "Jolly Manta", "animal": "manta-ray", "coins": 50, "met": 3})
        self.assertEqual((status, out["total"]), (200, 1))
        status, _, out = self.call("POST", "/api/learn-and-dive/score",
                                   {"idToken": "tok:", "nick": "Jolly Manta", "animal": "manta-ray", "coins": 50, "met": 3})
        self.assertEqual((status, out["error"]), (401, "signin"))
        status, _, out = self.call("POST", "/api/learn-and-dive/leave", {"idToken": "tok:jolly"})
        self.assertEqual((status, out["left"]), (200, True))

    def test_the_status_codes(self):
        self.call("POST", "/api/learn-and-dive/score", {"device": _device(1), "key": _key(1), "nick": "Sunny Sardine",
                                                        "animal": "mullet", "coins": 1, "met": 1})
        cases = [
            ({"device": _device(2), "key": _key(2), "nick": "sunny sardine", "animal": "mullet", "coins": 1, "met": 1}, 409),
            ({"device": _device(2), "key": _key(2), "nick": "Sam 2", "animal": "mullet", "coins": 1, "met": 1}, 400),
            ({"device": "x", "key": _key(2)}, 400),
        ]
        for body, want in cases:
            status, _, _ = self.call("POST", "/api/learn-and-dive/score", body)
            self.assertEqual(status, want, body)
        status, _, _ = self.call("POST", "/api/learn-and-dive/nothing", {})
        self.assertEqual(status, 404)

    def test_the_website_may_ask_first(self):
        status, hdrs, _ = self.call("OPTIONS", "/api/learn-and-dive/score",
                                    headers={"Access-Control-Request-Method": "POST",
                                             "Access-Control-Request-Headers": "content-type"})
        self.assertIn(status, (200, 204))
        self.assertTrue(hdrs.get("access-control-allow-origin"))
        self.assertIn("POST", hdrs.get("access-control-allow-methods", ""))


if __name__ == "__main__":
    unittest.main()
