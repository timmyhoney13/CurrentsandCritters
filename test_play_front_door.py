#!/usr/bin/env python3
"""The game server's front door: play.currentsandcritters.com/ picks a game.

Run:  python3 -m unittest test_play_front_door -v

A bare "/" serves the game chooser (multiplayer/client/play.html, the same
page the website serves at /play): Learn and Dive on one side, the card game
on the other. The card game itself is "/" WITH a query, so the one thing
that must never happen is a card game link landing on the chooser. Every
address the card game makes for itself carries a query (a room, a seat, a
tournament, Discord or a sign-in coming back, the game window), and the
chooser's own card link is /?game=cards. The tags ad and mail links add on
the way in (utm_* and the like) are the only query that still means "a
visitor at the door".

The card game's old addresses, /game and /preview, go to the card game too
(preview.html would otherwise rewrite them to the bare "/").

Everything goes through a real HTTP request to the real handler, as in
test_security_surface.py: the routing is what is under test, so reading the
code would check the wrong thing.
"""

import http.client
import os
import re
import shutil
import tempfile
import threading
import unittest

import multiplayer_server as mp


_SANDBOX = {}


def setUpModule():
    """Nothing here creates a room, but a checkpoint must never land in the
    shipped state directory if one ever does."""
    tmp = tempfile.mkdtemp(prefix="cc-front-door-test-")
    _SANDBOX["dir"] = tmp
    _SANDBOX["saved"] = {"ROOM_STATE_DIR": mp.ROOM_STATE_DIR}
    mp.ROOM_STATE_DIR = os.path.join(tmp, "state")
    os.makedirs(mp.ROOM_STATE_DIR, exist_ok=True)


def tearDownModule():
    for key, value in _SANDBOX.get("saved", {}).items():
        setattr(mp, key, value)
    shutil.rmtree(_SANDBOX.get("dir", ""), ignore_errors=True)


def _read(path):
    with open(path, "rb") as fh:
        return fh.read()


CHOOSER = _read(mp.CHOOSER_HTML_PATH)
CARD_GAME = _read(mp.CLIENT_PREVIEW_PATH)


class FrontDoor(unittest.TestCase):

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

    def get(self, path, host=None):
        """(status, headers, body) for a GET sent exactly as written, redirects
        NOT followed, so a 302 is seen as a 302."""
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        try:
            headers = {"Host": host} if host else {}
            conn.request("GET", path, headers=headers)
            resp = conn.getresponse()
            return resp.status, {k.lower(): v for k, v in resp.getheaders()}, resp.read()
        finally:
            conn.close()

    def which(self, path):
        status, headers, body = self.get(path)
        self.assertEqual(status, 200, f"{path} answered {status}")
        if body == CHOOSER:
            return "chooser"
        if body == CARD_GAME:
            return "card game"
        return "something else"

    # ── the door itself ─────────────────────────────────────────────────

    def test_a_bare_front_door_is_the_game_chooser(self):
        for path in ("/", "/?"):
            self.assertEqual(self.which(path), "chooser", path)

    def test_the_chooser_goes_out_like_every_other_page(self):
        """No caching (a deploy must reach the door at once) and the same
        security headers as the card game's own page."""
        _, chooser, _ = self.get("/")
        _, card, _ = self.get("/?game=cards")
        self.assertIn("text/html", chooser.get("content-type", ""))
        self.assertIn("no-store", chooser.get("cache-control", ""))
        for header in ("x-frame-options", "x-content-type-options", "referrer-policy",
                       "content-security-policy", "cross-origin-opener-policy"):
            self.assertEqual(chooser.get(header), card.get(header), header)

    def test_tracking_tags_alone_still_get_the_chooser(self):
        for query in ("utm_source=instagram", "utm_source=x&utm_medium=social&utm_campaign=launch",
                      "UTM_Source=Mail", "fbclid=abc123", "gclid=x", "msclkid=1", "ttclid=1",
                      "igshid=abc", "mc_cid=1&mc_eid=2", "ref=producthunt", "source=newsletter"):
            self.assertEqual(self.which("/?" + query), "chooser", query)

    # ── the card game, never the chooser ────────────────────────────────

    def test_the_choosers_own_card_link_opens_the_card_game(self):
        """Read from the page, so the link and the server can never disagree."""
        hrefs = re.findall(rb'class="door cards"[^>]*href="https://play\.currentsandcritters\.com(/[^"]*)"', CHOOSER)
        self.assertEqual(hrefs, [b"/?game=cards"])
        self.assertEqual(self.which(hrefs[0].decode()), "card game")

    def test_every_card_game_link_still_opens_the_card_game(self):
        for query in ("game=cards", "game=cards&game_window=1", "game_window=1",
                      "game_window=1&auth=google", "discord=ok", "discord=error",
                      "room=ABCDE", "roomId=ABCDE&seat_token=tok", "host_token=x",
                      "spectate=1&room=ABCDE", "t=T123&spectate=1", "tournament=T1",
                      "join_tournament=T1", "tournaments=1", "clans=1", "prestige=1",
                      "api_base=http%3A%2F%2F127.0.0.1%3A8000", "v=2026-12-29.1", "x"):
            self.assertEqual(self.which("/?" + query), "card game", query)

    def test_a_tracking_tag_does_not_hide_a_card_game_link(self):
        for query in ("utm_source=mail&room=ABCDE", "room=ABCDE&fbclid=1", "ref=x&game_window=1"):
            self.assertEqual(self.which("/?" + query), "card game", query)

    def test_room_links_are_untouched(self):
        self.assertEqual(self.which("/play/ABCDE"), "card game")
        self.assertEqual(self.which("/preview/ABCDE"), "card game")

    def test_the_old_card_game_addresses_go_to_the_card_game(self):
        for path, where in (("/game", "/?game=cards"), ("/preview", "/?game=cards"),
                            ("/game?game_window=1", "/?game=cards&game_window=1"),
                            ("/preview?room=ABCDE", "/?game=cards&room=ABCDE")):
            status, headers, _ = self.get(path)
            self.assertEqual(status, 302, path)
            self.assertEqual(headers.get("location"), where, path)
            self.assertEqual(self.which(where), "card game", where)

    def test_the_score_host_keeps_its_own_front_door(self):
        status, _, body = self.get("/", host="score.currentsandcritters.com")
        self.assertEqual(status, 200)
        self.assertEqual(body, _read(mp.SCORE_APP_HTML_PATH))

    # ── the rule itself ─────────────────────────────────────────────────

    def test_the_rule(self):
        door = mp._front_door_wants_chooser
        self.assertTrue(door(""))
        self.assertTrue(door("utm_source=a&gclid=b"))
        self.assertFalse(door("game=cards"))
        self.assertFalse(door("room"))           # a bare key still means something
        self.assertFalse(door("utm_source=a&t=1"))


class TheChooserPage(unittest.TestCase):
    """The page is served from two hosts, so nothing in it may be a path that
    only one of them has."""

    def test_every_address_in_the_page_is_written_out_in_full(self):
        text = CHOOSER.decode("utf-8")
        relative = re.findall(r'(?:src|href)="(/[^"]*)"', text)
        self.assertEqual(relative, [], "these only work on one of the two hosts")

    def test_the_server_ships_the_page(self):
        """The Dockerfile copies multiplayer/client whole; the page must be in it."""
        self.assertTrue(mp.CHOOSER_HTML_PATH.endswith(os.path.join("multiplayer", "client", "play.html")))
        with open(os.path.join(mp.BASE_DIR, "Dockerfile"), encoding="utf-8") as fh:
            self.assertRegex(fh.read(), r"COPY\s+multiplayer/client\b")


if __name__ == "__main__":
    unittest.main()
