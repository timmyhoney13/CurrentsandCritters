#!/usr/bin/env python3
"""A signed-in Learn and Dive player's saved game (learn_and_dive_saves.py).

Run:  python3 -m unittest test_learn_and_dive_saves -v

What has to hold:
  * only a verified ID token reads or writes a save, and only its own account's;
  * the save with the most lifetime Critter Coins wins: an older device cannot
    write over newer play, and is handed the kept save instead; starting over
    ("fresh") is the one exception;
  * a save is checked (a real save, not too big) before it is kept;
  * Firestore is written at most every WRITE_EVERY_SEC per account, what waits
    is written by the flush, a restart reads it back, and a failed read never
    lets a save be written over;
  * the routes are wired into the game server.
"""

import copy
import http.client
import json
import threading
import unittest
import zlib

import learn_and_dive_saves as saves
import multiplayer_server as mp


def _verify(token):
    return {"uid": token[4:]} if isinstance(token, str) and token.startswith("tok:") and len(token) > 4 else None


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


def game(coins, animal="mullet", **more):
    s = {"v": 5, "animal": animal, "coins": coins, "life": {"coins": coins, "food": 3}, "found": ["mullet"],
         "board": {"on": True, "nick": "Sunny Sardine"}}
    s.update(more)
    return s


def put(uid, save, **more):
    return saves.put_save(dict({"idToken": "tok:" + uid, "save": save}, **more))


def get(uid):
    return saves.get_save({"idToken": "tok:" + uid})


class Saves(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        saves._reset_for_tests(verify_token=_verify, clock=self.clock)

    def test_a_new_account_has_no_save_yet(self):
        self.assertEqual(get("alice"), (200, {"ok": True, "save": None, "coins": 0}))

    def test_a_save_comes_back_on_another_device(self):
        status, out = put("alice", game(120, "sardine"))
        self.assertEqual((status, out["kept"]), (200, True))
        status, out = get("alice")
        self.assertEqual((status, out["save"], out["coins"]), (200, game(120, "sardine"), 120))

    def test_only_the_accounts_own_token(self):
        put("alice", game(120))
        self.assertEqual(get("bob")[1]["save"], None)
        for token in ("", "nope", "tok:", None, 5, "tok:a/b"):
            self.assertEqual(saves.get_save({"idToken": token})[0], 401, token)
            self.assertEqual(saves.put_save({"idToken": token, "save": game(1)})[0], 401, token)
        self.assertEqual(get("alice")[1]["coins"], 120)

    def test_the_most_coins_wins(self):
        put("alice", game(500, "bunker"))
        status, out = put("alice", game(200, "sardine"))     # the phone that sat in a drawer
        self.assertEqual((status, out["error"], out["coins"]), (409, "older", 500))
        self.assertEqual(out["save"], game(500, "bunker"), "the older device is handed the kept game to play on")
        self.assertEqual(put("alice", game(500, "bunker", found=["mullet", "sardine"]))[0], 200, "the same lifetime coins is fine")
        self.assertEqual(put("alice", game(800, "roosterfish"))[0], 200)
        self.assertEqual(get("alice")[1]["coins"], 800)

    def test_starting_over_is_kept(self):
        put("alice", game(500))
        status, out = put("alice", game(0), fresh=True)
        self.assertEqual((status, out["coins"]), (200, 0))
        self.assertEqual(get("alice")[1]["save"], game(0))

    def test_only_a_real_save_is_kept(self):
        for bad in (None, [], "x", {"life": {}}, {"life": {"coins": -1}}, {"life": {"coins": True}},
                    {"life": {"coins": float("nan")}}, {"life": "x"}):
            self.assertEqual(put("alice", bad), (400, {"ok": False, "error": "bad_save"}), bad)
        status, out = put("alice", game(10, junk="x" * saves.SAVE_MAX_BYTES))
        self.assertEqual((status, out["error"]), (413, "too_big"))
        self.assertEqual(get("alice")[1]["save"], None)

    def test_one_account_is_rate_limited(self):
        for n in range(saves.PUTS_PER_MINUTE):
            self.assertEqual(put("alice", game(n))[0], 200, n)
        self.assertEqual(put("alice", game(99))[0], 429)
        self.assertEqual(put("bob", game(1))[0], 200, "another account is not")
        self.clock.t += 60
        self.assertEqual(put("alice", game(99))[0], 200)


class Stored(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.db = FakeDB()
        saves._reset_for_tests(get_firestore=lambda: self.db, verify_token=_verify, clock=self.clock)

    def doc(self, uid):
        return self.db.docs.get(saves.COLLECTION + "/" + uid)

    def test_a_save_survives_a_restart(self):
        put("alice", game(120, "sardine"))
        stored = self.doc("alice")
        self.assertEqual((stored["c"], stored["v"]), (120, 1))
        self.assertEqual(json.loads(zlib.decompress(stored["s"]).decode()), game(120, "sardine"))
        saves._reset_for_tests(get_firestore=lambda: self.db, verify_token=_verify, clock=self.clock)
        self.assertEqual(get("alice")[1]["save"], game(120, "sardine"))
        # and the rule still holds across the restart
        self.assertEqual(put("alice", game(50))[0], 409)

    def test_written_at_most_every_interval_and_the_rest_by_the_flush(self):
        put("alice", game(1))
        put("alice", game(2))
        put("alice", game(3))
        self.assertEqual(self.db.writes, 1)
        self.assertEqual(get("alice")[1]["coins"], 3, "the newest is what the game gets back meanwhile")
        self.assertEqual(saves.flush(), 0, "too soon")
        self.clock.t += saves.WRITE_EVERY_SEC
        self.assertEqual(saves.flush(), 1)
        self.assertEqual((self.db.writes, self.doc("alice")["c"]), (2, 3))
        self.assertEqual(saves.flush(), 0, "nothing waiting")

    def test_the_stop_signal_save_writes_what_waits(self):
        put("alice", game(1))
        put("alice", game(9))
        self.assertEqual(saves.flush(True), 1)
        self.assertEqual(self.doc("alice")["c"], 9)

    def test_it_is_read_once(self):
        get("alice")
        put("alice", game(4))
        get("alice")
        get("alice")
        self.assertEqual(self.db.reads, 1)

    def test_a_failed_read_never_lets_a_save_be_written_over(self):
        put("alice", game(500))
        saves._reset_for_tests(get_firestore=lambda: self.db, verify_token=_verify, clock=self.clock)
        self.db.fail_reads = True
        self.assertEqual(get("alice")[0], 503)
        self.assertEqual(put("alice", game(5))[0], 503)
        self.assertEqual(self.doc("alice")["c"], 500)

    def test_a_failed_write_is_tried_again(self):
        self.db.fail_writes = True
        self.assertEqual(put("alice", game(7))[0], 200)
        self.assertIsNone(self.doc("alice"))
        self.db.fail_writes = False
        self.clock.t += saves.WRITE_EVERY_SEC
        self.assertEqual(saves.flush(), 1)
        self.assertEqual(self.doc("alice")["c"], 7)


class OverHttp(unittest.TestCase):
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
        saves._reset_for_tests()

    def setUp(self):
        saves._reset_for_tests(verify_token=_verify)

    def call(self, path, body):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        try:
            # sent as plain text, the way the game sends it (no CORS question first)
            conn.request("POST", path, body=json.dumps(body).encode(),
                         headers={"Origin": "https://currentsandcritters.com", "Content-Type": "text/plain;charset=UTF-8"})
            resp = conn.getresponse()
            raw = resp.read()
            hdrs = {k.lower(): v for k, v in resp.getheaders()}
            if hdrs.get("content-encoding") == "gzip":
                import gzip
                raw = gzip.decompress(raw)
            return resp.status, hdrs, json.loads(raw)
        finally:
            conn.close()

    def test_put_and_get(self):
        status, hdrs, out = self.call("/api/learn-and-dive/save/put", {"idToken": "tok:jolly", "save": game(42)})
        self.assertEqual((status, out["kept"]), (200, True))
        self.assertTrue(hdrs.get("access-control-allow-origin"))
        self.assertIn("no-store", hdrs.get("cache-control", ""))
        status, _, out = self.call("/api/learn-and-dive/save/get", {"idToken": "tok:jolly"})
        self.assertEqual((status, out["save"]), (200, game(42)))
        status, _, out = self.call("/api/learn-and-dive/save/get", {"idToken": "nope"})
        self.assertEqual((status, out["error"]), (401, "signin"))
        status, _, _ = self.call("/api/learn-and-dive/save/nothing", {})
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
