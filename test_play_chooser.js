#!/usr/bin/env node
/* The page that picks a game, at both of its addresses, and the video game it opens.
 *
 * Run:  node test_play_chooser.js        (the browser half needs Google Chrome and python3; without Chrome it is skipped)
 *
 * multiplayer/client/play.html is one page with two doors. The left half is Learn and Dive, the Currents and Critters
 * video game (ages 8+), played from learn-and-dive/ on the website. The right half is the card game (ages 14+),
 * play.currentsandcritters.com/?game=cards. A line runs between them and lights up in the colour of the game the
 * mouse, the keyboard focus or a finger is on: sea cyan for Learn and Dive, card gold for the card game.
 *
 * The page has two addresses. The website serves it at currentsandcritters.com/play (a rewrite in vercel.json), and
 * the game server serves it as its front door, play.currentsandcritters.com/ (a bare "/" only: any query is the card
 * game, see _front_door_wants_chooser in multiplayer_server.py and test_play_front_door.py). Every Play button on the
 * website goes to /play.
 *
 * What goes wrong quietly, and so is checked here:
 *
 *   1. THE ROUTES. /play reaches the page only through a rewrite in vercel.json, and the deny-all at the top of
 *      .gitignore keeps the learn-and-dive folder out of every deploy unless it is allowlisted. Either one missing and
 *      the link is a 404 while the files look finished here.
 *   2. THE WRONG DOOR, or the wrong age on it, or a Play button on the website that skips the chooser.
 *   3. A CARD GAME PLAYER LEFT AT THE DOOR. The card game clears a finished game from its address back to a bare
 *      "/", which is the chooser now: a refresh there, Back onto it, the installed card game app (its manifest starts
 *      at "/"), an old #link and a Google sign-in coming back must all still land in the card game. A visitor, and a
 *      refresh of the chooser itself, must still get the chooser.
 *   4. A HALF THAT DOES NOT FIT: a title running out of its panel ("Currents and Critters" in Cinzel is twelve times
 *      its font size wide), a panel below the bottom of a laptop screen, a page scrolling sideways on a phone.
 *   5. THE LINE NOT LIGHTING, or lighting the wrong colour, or staying lit after the mouse has gone.
 *   6. THE GAME NOT STARTING from the website copy. learn-and-dive/ is written by tools/copy-to-site.js in the
 *      Learn and Dive project: it must boot on its own copy of Phaser (a hung cdnjs request has held the page
 *      blank before), and fetch nothing from claude.ai or cdnjs: only the website, its fonts, and its leaderboard.
 *   7. SIGNING IN, AND THE LEADERBOARD (owner, 2026-12-31: "make it so everytime you sign in on a device you do
 *      not create a new person on the leaderboard after you make your name that is your name", then "make it so
 *      you can sign in with google and stuff or just play as guest but your info will not save when you click
 *      create account just have it so you create a username and password and recovery email if needed"). The
 *      leaderboard and the signed-in player's saved game live on the game server (learn_and_dive_board.py,
 *      learn_and_dive_saves.py), so here they run against the real one. Firebase is the one stand-in: its SDK is
 *      answered with a small fake whose users live in this test, and the game server is told to read the fake's
 *      tokens ("tok:<uid>"), so no real account is ever touched. Checked: a guest plays, is not on the board, and
 *      the game is gone with the tab; a game saved on the device before accounts moves into a new account, and so
 *      does that device's old row on the board; the username is the name on the board; another device signs in to
 *      the same game and the same row; the game that is further along wins between two devices; a wrong password
 *      and a bad new username are told plainly; Google shows only where Firebase allows this website; signing
 *      out; leaving takes the row away.
 *   8. Player-facing text with an em dash or an emoji in it (the site has neither).
 *
 * In Chrome, nothing reaches the live sites. Every request is answered here: currentsandcritters.com from this
 * repository, the way vercel.json serves it; play.currentsandcritters.com by the real game server
 * (multiplayer_server.py, started for the test), except the card game's own scripts and styles, which are answered
 * empty so the card game never starts and never talks to anything; Google Fonts from Google. Anything else is refused.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

const ROOT = __dirname;
const PAGE_FILE = "multiplayer/client/play.html";
const PAGE = fs.readFileSync(path.join(ROOT, PAGE_FILE), "utf8");
const GAME_DIR = path.join(ROOT, "learn-and-dive");
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
const GITIGNORE = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
const VERCELIGNORE = fs.readFileSync(path.join(ROOT, ".vercelignore"), "utf8");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

const SITE = "https://currentsandcritters.com";
const DOOR = "https://play.currentsandcritters.com";
const CARD_LINK = DOOR + "/?game=cards";

let pass = 0;
const failures = [];
function ok(cond, msg) { if (cond) pass++; else failures.push(msg); console.log((cond ? "PASS " : "FAIL ") + msg); }
function section(t) { console.log("\n" + t); }

/* ══════════════════════════════════════════════════════════════════════
   1. FILES, ROUTES AND THE TEXT (no browser)
   ══════════════════════════════════════════════════════════════════════ */
section("Routes and files");
const rw = VERCEL.rewrites || [], rd = VERCEL.redirects || [];
ok(rw.some(r => r.source === "/play" && r.destination === "/" + PAGE_FILE), "vercel.json rewrites /play to " + PAGE_FILE);
ok(rw.some(r => r.source === "/learn-and-dive" && r.destination === "/learn-and-dive/index.html"),
  "vercel.json serves /learn-and-dive without its last slash too");
// redirects run before rewrites: nothing may catch the bare /play first (the room links are /play/<room>)
ok(!rd.some(r => r.source === "/play" || r.source === "/play/" || r.source === "/play/:path*" || r.source === "/learn-and-dive"),
  "no redirect takes /play or /learn-and-dive somewhere else first");
for (const old of ["/game", "/preview"])
  ok(rd.some(r => r.source === old && r.destination === CARD_LINK), `the card game's old address ${old} still goes to the card game`);
const allow = l => GITIGNORE.split("\n").map(s => s.trim()).includes(l);
ok(allow("!multiplayer/client/**"), ".gitignore allows the folder the page lives in");
ok(!allow("!play.html"), "the old copy at the top of the site is no longer allowed, so only one page can ship");
ok(allow("!learn-and-dive/") && allow("!learn-and-dive/**"), ".gitignore allowlists the learn-and-dive folder and everything in it");
ok(allow("!test_play_chooser.js") && allow("!test_play_front_door.py"), ".gitignore allowlists this test and the server's");
// .vercelignore drops *.json, *.md, *.txt: the game must not need any of those to run
const gameFiles = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else gameFiles.push(path.relative(GAME_DIR, f)); } })(GAME_DIR);
ok(gameFiles.length > 50, `learn-and-dive holds the game (${gameFiles.length} files)`);
ok(!gameFiles.some(f => /\.(json|md|txt|py)$/.test(f)), "no file of the game is one that .vercelignore leaves out of the deploy");
ok(!/^learn-and-dive/m.test(VERCELIGNORE) && !/^multiplayer/m.test(VERCELIGNORE), ".vercelignore leaves out neither the game nor the page");

const GAME_HTML = fs.readFileSync(path.join(GAME_DIR, "index.html"), "utf8");
ok(/<base href="\/learn-and-dive\/">/.test(GAME_HTML), "the game page resolves its files from /learn-and-dive/ (base href)");
ok(/window\.GULP_SITE = \{ board: 'https:\/\/play\.currentsandcritters\.com\/api\/learn-and-dive' \}/.test(GAME_HTML),
  "the game page says it is the website copy (window.GULP_SITE), with its leaderboard on the game server");
ok(/<script src="vendor\/phaser\.min\.js"><\/script>/.test(GAME_HTML) && !/cdnjs/.test(GAME_HTML), "the game loads its own Phaser, not cdnjs");
ok(!/claude:search/.test(GAME_HTML), "the claude.ai search note is not on the website copy");
ok(/kids 8 and up/.test(GAME_HTML), "the game's own description says 8 and up");
ok(/^\/\*! Phaser 3\.80\.1[\s\S]{0,400}MIT License/.test(fs.readFileSync(path.join(GAME_DIR, "vendor/phaser.min.js"), "utf8").slice(0, 600)),
  "the website's phaser.min.js carries Phaser's MIT notice");
for (const src of (GAME_HTML.match(/<script src="([^"]+)"/g) || []).map(s => s.slice(13, -1)))
  ok(fs.existsSync(path.join(GAME_DIR, src)), "the game page's script is there: " + src);

section("The two doors");
const door = side => (PAGE.match(new RegExp(`<a class="door ${side}"[\\s\\S]*?</a>`)) || [""])[0];
const dive = door("dive"), cards = door("cards");
ok(dive.includes(`href="${SITE}/learn-and-dive/"`), "the left door opens Learn and Dive at currentsandcritters.com/learn-and-dive/");
ok(cards.includes(`href="${CARD_LINK}"`), "the right door opens the card game at play.currentsandcritters.com/?game=cards");
ok(PAGE.indexOf('class="door dive"') < PAGE.indexOf('class="door cards"'), "Learn and Dive comes first (left on a wide screen, on top on a phone)");
ok(/>Ages 8\+</.test(dive) && /ages 8 and up/.test(dive), "Learn and Dive says ages 8+");
ok(/>Ages 14\+</.test(cards) && /ages 14 and up/.test(cards), "the card game says ages 14+");
ok(!/\b(6|10) and up\b|Ages (6|10)\+/.test(PAGE), "no old age is left anywhere on the page, its descriptions included");
ok(/Learn <span>and<\/span> Dive/.test(dive) && /The Currents and Critters video game/.test(dive), "the left half is named Learn and Dive, the Currents and Critters video game");
ok(/Currents <span>and<\/span> Critters/.test(cards) && /The card game/.test(cards), "the right half is named Currents and Critters, the card game");
for (const [name, html] of [["Learn and Dive", dive], ["the card game", cards]]) {
  const pitch = ((html.match(/<p class="pitch"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "").trim();
  ok(pitch.length > 60 && pitch.length < 200, `${name} has a short description under it (${pitch.length} characters)`);
}
// the page is served from two hosts, so every address in it is written out in full
ok(![...PAGE.matchAll(/(?:src|href)="(\/[^"]*)"/g)].length, "every address in the page is written out in full (it is served from two hosts)");
// every picture the page shows is in the repo (and so in the website's deploy)
const pictures = [...PAGE.matchAll(/(?:src|href)="https:\/\/currentsandcritters\.com(\/[^"#?]+)"/g)].map(m => m[1]).filter(u => /\.(webp|png|svg|jpg)$/.test(u));
ok(pictures.length >= 10, `the page shows ${pictures.length} pictures from the website`);
for (const u of pictures) ok(fs.existsSync(path.join(ROOT, decodeURIComponent(u))), "on disk: " + u);

section("Every Play button on the website opens the chooser");
for (const f of ["index.html", "launch.html", "preorder.html"]) {
  const html = read(f);
  ok(!html.includes('href="https://play.currentsandcritters.com/"'), `${f}: no link skips the chooser for the bare game server`);
  const plays = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>\s*(?:▶\s*)?(Play[^<]*)</g)].map(m => [m[1], m[2].trim()]);
  ok(plays.length > 0 && plays.every(([href]) => href === "/play"), `${f}: its Play buttons go to /play (${plays.map(p => p[1] + " -> " + p[0]).join("; ")})`);
}
// every page of both sites: a link to the bare game server is a Play button that skips the website's own chooser
// (and waits for a game server that may be asleep, when Learn and Dive needs no game server at all)
let tracked = null;   // only what the repository holds: a stray local file is not part of either site
try { tracked = new Set(require("child_process").execFileSync("git", ["ls-files", "*.html"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean)); } catch (_) {}
const sitePages = fs.readdirSync(ROOT).filter(f => f.endsWith(".html")).concat(
  fs.readdirSync(path.join(ROOT, "multiplayer/client")).filter(f => f.endsWith(".html") && !f.startsWith("_")).map(f => "multiplayer/client/" + f))
  .filter(f => !tracked || tracked.has(f));
const bare = sitePages.filter(f => read(f).includes('href="https://play.currentsandcritters.com/"'));
ok(!bare.length, `no page of the site links the bare game server (${sitePages.length} pages)` + (bare.length ? ": " + bare.join(", ") : ""));
const legalPlays = ["legal", "cookies", "accessibility", "copyright", "refunds", "terms", "community-guidelines", "privacy", "rules", "about", "leaderboard"]
  .map(n => [n, (read(`multiplayer/client/${n}.html`).match(/href="https:\/\/currentsandcritters\.com\/play"/g) || []).length]);
ok(legalPlays.every(([, n]) => n >= 1), "the Play buttons of the legal, rules, about and leaderboard pages open the website's chooser (" + legalPlays.map(([p, n]) => p + " " + n).join(", ") + ")");
const home = read("index.html");
ok((home.match(/href="https:\/\/play\.currentsandcritters\.com\/\?game=cards"/g) || []).length === 2,
  "index.html: the two code redemption links go straight to the card game, where codes are redeemed");
ok(read("launch.html").includes(`<a href="${CARD_LINK}">Open the game →</a>`), "launch.html: Open the game, under the card game's own panel, opens the card game");
ok(!/Ages 12\+/.test(home) && /Ages 14\+/.test(home), "index.html: the card game is 14+ everywhere on the home page");
ok(!/Ages 12\+/.test(read("multiplayer/client/rules.html")), "rules.html: the card game is not 12+ any more");
for (const f of ["multiplayer/client/claim-rewards.html", "multiplayer/client/supporter-wall.html"])
  ok(read(f).includes('<a href="/?game=cards">← Back to the game</a>'), `${path.basename(f)}: Back to the game goes to the card game, not the chooser`);

section("Text on screen");
const visible = html => html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ")
  .replace(/<[^>]+>/g, " ") + " " + [...html.matchAll(/(?:aria-label|alt|content|title)="([^"]*)"/g)].map(m => m[1]).join(" ");
const text = visible(PAGE);
ok(!/[\u2014\u2013]/.test(text), "no em dash or en dash in anything a reader sees or hears");
ok(!/\p{Extended_Pictographic}/u.test(text), "no emoji");

/* ══════════════════════════════════════════════════════════════════════
   2. IN A REAL BROWSER
   ══════════════════════════════════════════════════════════════════════ */
const CHROME = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find(p => fs.existsSync(p));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms, every = 150) {
  const until = Date.now() + ms;
  while (Date.now() < until) { try { const v = await fn(); if (v) return v; } catch (_) {} await sleep(every); }
  return null;
}
function get(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, res => { let b = ""; res.on("data", d => (b += d)); res.on("end", () => resolve(b)); });
    req.on("error", reject); req.setTimeout(4000, () => req.destroy(new Error("timeout")));
  });
}

// The real game server, on a free port, with its room checkpoints in a folder of its own.
function startGameServer(stateDir) {
  const py = spawn("python3", ["-c", [
    "import os, multiplayer_server as mp",
    "mp.ROOM_STATE_DIR = os.environ['CC_TEST_STATE_DIR']",
    // the fake Firebase below hands out "tok:<uid>"; the real server is told to read those (in this process only)
    "import learn_and_dive_board as board, learn_and_dive_saves as saves",
    "fake = lambda t: {'uid': t[4:]} if isinstance(t, str) and t.startswith('tok:') and len(t) > 4 else None",
    "board._verify_token = fake",
    "saves._verify_token = fake",
    "s = mp.StableThreadingHTTPServer(('127.0.0.1', 0), mp.MultiplayerHandler)",
    "print(s.server_address[1], flush=True)",
    "s.serve_forever()",
  ].join("\n")], { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"], env: Object.assign({}, process.env, { CC_TEST_STATE_DIR: stateDir }) });
  return new Promise(resolve => {
    let out = "";
    const t = setTimeout(() => resolve({ py, port: 0 }), 30000);
    py.stdout.on("data", d => { out += d; const m = out.match(/^(\d+)\n/); if (m) { clearTimeout(t); resolve({ py, port: Number(m[1]) }); } });
    py.on("exit", () => { clearTimeout(t); resolve({ py, port: 0 }); });
  });
}
function askGameServer(port, url, headers, method, body) {
  return new Promise(resolve => {
    const u = new URL(url), h = { Host: u.host, "User-Agent": (headers && headers["User-Agent"]) || "test" };
    for (const k of ["Content-Type", "Origin"]) if (headers && headers[k]) h[k] = headers[k];
    if (body) h["Content-Length"] = Buffer.byteLength(body);
    const req = http.request({ host: "127.0.0.1", port, path: u.pathname + u.search, method: method || "GET", headers: h }, res => {
      const chunks = []; res.on("data", d => chunks.push(d));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", e => resolve({ status: 502, headers: { "content-type": "text/plain" }, body: Buffer.from(String(e)) }));
    req.setTimeout(15000, () => req.destroy(new Error("timeout")));
    req.end(body || undefined);
  });
}
// the leaderboard, straight from the game server (as another device would see it, or post to it)
async function boardCall(port, pathname, body) {
  const r = await askGameServer(port, "https://play.currentsandcritters.com/api/learn-and-dive/" + pathname,
    { "Content-Type": "text/plain;charset=UTF-8", Origin: "https://currentsandcritters.com" }, body ? "POST" : "GET", body ? JSON.stringify(body) : null);
  let out = null; try { out = JSON.parse(r.body.toString("utf8")); } catch (_) {}
  return { status: r.status, out: out || {}, headers: r.headers };
}

// The website as Vercel serves it, for the parts these pages use: files from the repo, the exact rewrites and
// redirects in vercel.json, a folder answered by its index.html. Read-only, and nothing outside the repo.
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".m4a": "audio/mp4" };
function website(url) {
  let p = decodeURIComponent(new URL(url).pathname);
  const moved = rd.find(r => r.source === p && !r.source.includes(":"));
  if (moved) return { status: 307, headers: { location: moved.destination }, body: Buffer.alloc(0) };
  const hit = rw.find(r => r.source === p && !r.source.includes(":"));
  if (hit) p = hit.destination;
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT + path.sep)) return { status: 403, headers: {}, body: Buffer.alloc(0) };
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) return { status: 404, headers: { "content-type": "text/plain" }, body: Buffer.from("not found") };
  return { status: 200, headers: { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }, body: fs.readFileSync(file) };
}

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); this.events = []; this.on = {}; }
  static async open(url) {
    const ws = new WebSocket(url), c = new Cdp(ws);
    ws.addEventListener("message", ev => {
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
      if (m.id && c.waiting.has(m.id)) { const w = c.waiting.get(m.id); c.waiting.delete(m.id); w(m); }
      else if (m.method) { if (c.on[m.method]) c.on[m.method](m.params); else c.events.push(m); }
    });
    await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); setTimeout(() => rej(new Error("CDP connect timed out")), 15000); });
    return c;
  }
  send(method, params, timeoutMs = 20000) {
    const id = ++this.id;
    return new Promise(resolve => {
      const t = setTimeout(() => { this.waiting.delete(id); resolve(null); }, timeoutMs);
      this.waiting.set(id, m => { clearTimeout(t); resolve(m); });
      try { this.ws.send(JSON.stringify({ id, method, params: params || {} })); } catch (_) { clearTimeout(t); resolve(null); }
    });
  }
  async eval(expr) {
    const r = await this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, 60000);
    if (!r || !r.result) return null;
    if (r.result.exceptionDetails) throw new Error("page exception: " + JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 300));
    return r.result.result ? r.result.result.value : null;
  }
  // The page being left is marked first: until the new one has replaced it, the old one would answer
  // "complete" to every question and the checks would measure the wrong page.
  async act(step, ready) {
    try { await this.eval("window.__leaving = true"); } catch (_) {}
    await step();
    return waitFor(() => this.eval(`!window.__leaving && document.readyState === "complete" && (${ready || "true"})`), 30000);
  }
  go(url, ready) { return this.act(() => this.send("Page.navigate", { url }), ready); }
  reload(ready) { return this.act(() => this.send("Page.reload", {}), ready); }
  inPage(expr, ready) { return this.act(() => this.eval(`setTimeout(() => { ${expr} }, 0)`), ready); }
  async size(width, height, mobile) {
    for (let i = 0; i < 12; i++) {
      await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile: !!mobile });
      await this.send("Emulation.setTouchEmulationEnabled", { enabled: !!mobile, maxTouchPoints: mobile ? 5 : 0 });
      if ((await this.eval("innerWidth")) === width) return true;
      await sleep(150);
    }
    return false;
  }
  mouse(x, y) { return this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, pointerType: "mouse" }); }
  close() { try { this.ws.close(); } catch (_) {} }
}

// what the page looks like right now, measured in it
const MEASURE = `(() => {
  const r = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
  const q = s => document.querySelector(s);
  const out = { vw: innerWidth, vh: innerHeight, sw: document.scrollingElement.scrollWidth, sh: document.scrollingElement.scrollHeight,
    lit: q(".split").getAttribute("data-lit"), line: r(q(".line")), lineBg: getComputedStyle(q(".line")).backgroundImage + " " + getComputedStyle(q(".line")).backgroundColor,
    lineAnim: getComputedStyle(q(".line")).animationName, doors: {} };
  for (const side of ["dive", "cards"]) {
    const d = q(".door." + side), info = d.querySelector(".info"), name = d.querySelector(".name");
    out.doors[side] = { door: r(d), info: r(info), name: r(name), nameFits: name.scrollWidth <= name.clientWidth + 1,
      inside: [...info.querySelectorAll("*")].every(e => { const b = e.getBoundingClientRect(), p = info.getBoundingClientRect(); return !b.width || (b.left >= p.left - 1 && b.right <= p.right + 1); }),
      art: r(d.querySelector(".art > *")), label: d.getAttribute("aria-label"), href: d.href,
      glow: getComputedStyle(d, "::before").opacity };
  }
  out.images = [...document.images].map(i => ({ src: i.currentSrc, ok: i.complete && i.naturalWidth > 0 }));
  out.home = r(q(".home"));
  return out;
})()`;
const IS_CHOOSER = "!!document.querySelector('.door.cards') && !document.getElementById('pv-game')";
const IS_CARDS = "!!document.getElementById('pv-game') && !document.querySelector('.door.cards')";
const LOADED = "document.fonts.status === 'loaded' && [...document.images].every(i => i.complete)";
const HERE = `({ url: location.href, chooser: ${IS_CHOOSER}, cards: ${IS_CARDS}, state: history.state })`;

// ---------- a stand-in for Firebase Authentication ----------
// The website's /firebase-config.js, Firebase's two compat scripts from gstatic, the project's list of domains Google
// sign-in may be used on, and the accounts themselves (fake-auth.test, which only this test answers). The game only
// ever uses this much of Firebase.
const FAKE_CONFIG = 'window.__FISH_FIREBASE_CONFIG = {"apiKey":"test-key","authDomain":"test.firebaseapp.com","projectId":"test"};';
const FAKE_APP = `(function () {
  const apps = [];
  window.firebase = { apps, initializeApp(cfg) { const app = { options: cfg, auth: () => window.firebase.__auth() }; apps.push(app); return app; }, app() { return apps[0]; } };
})();`;
const FAKE_AUTH = `(function () {
  const F = window.firebase, KEY = 'fakeauth.user', listeners = [];
  let current = JSON.parse(localStorage.getItem(KEY) || 'null');
  const api = (path, body) => fetch('https://fake-auth.test/' + path, { method: 'POST', body: JSON.stringify(body) }).then(r => r.json());
  const keep = () => localStorage.setItem(KEY, JSON.stringify(current));
  const mk = u => u && { uid: u.uid, email: u.email, get displayName() { return u.displayName || null; },
    getIdToken: async () => 'tok:' + u.uid,
    updateProfile: async p => { u.displayName = p.displayName; keep(); await api('profile', { uid: u.uid, displayName: p.displayName }); } };
  const set = u => { current = u; keep(); for (const f of listeners.slice()) f(mk(current)); };
  const auth = {
    get currentUser() { return mk(current); },
    onAuthStateChanged(f) { listeners.push(f); setTimeout(() => f(mk(current)), 0); return () => { const i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); }; },
    async signInWithEmailAndPassword(email, pass) { const r = await api('signin', { email, pass }); if (r.error) throw { code: r.error }; set(r.user); return { user: mk(current) }; },
    async createUserWithEmailAndPassword(email, pass) { const r = await api('create', { email, pass }); if (r.error) throw { code: r.error }; set(r.user); return { user: mk(current) }; },
    async signOut() { set(null); },
    signInWithPopup() { window.__googleTried = (window.__googleTried || 0) + 1; return Promise.reject({ code: 'auth/popup-blocked' }); }
  };
  function GoogleAuthProvider() {}
  GoogleAuthProvider.prototype.setCustomParameters = function () {};
  F.__auth = () => auth;
  F.auth = Object.assign(() => auth, { GoogleAuthProvider });
})();`;
const FAKE_USERS = new Map();   // login email -> { uid, pass, displayName }
const fakeAuth = { googleDomains: ["localhost", "play.currentsandcritters.com"], calls: [] };
function fakeAuthAnswer(pathname, body) {
  let b = {}; try { b = JSON.parse(body || "{}"); } catch (_) {}
  fakeAuth.calls.push(pathname);
  const email = String(b.email || "").toLowerCase(), u = FAKE_USERS.get(email);
  if (pathname === "/create") {
    if (u) return { error: "auth/email-already-in-use" };
    const nu = { uid: "uid" + (FAKE_USERS.size + 1) + "x" + Math.random().toString(36).slice(2, 8), email, pass: b.pass, displayName: null };
    FAKE_USERS.set(email, nu);
    return { user: { uid: nu.uid, email, displayName: null } };
  }
  if (pathname === "/signin") {
    if (!u) return { error: "auth/user-not-found" };
    if (u.pass !== b.pass) return { error: "auth/invalid-credential" };
    return { user: { uid: u.uid, email, displayName: u.displayName } };
  }
  if (pathname === "/profile") { for (const x of FAKE_USERS.values()) if (x.uid === b.uid) x.displayName = b.displayName; return { ok: true }; }
  return { error: "auth/internal-error" };
}

async function browserChecks() {
  section("In Chrome");
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "ccplay-state-"));
  const { py, port: gamePort } = await startGameServer(stateDir);
  const port = 9611 + (process.pid % 50) * 7;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ccplay-"));
  // the two live hosts do not resolve at all, so nothing this test misses can reach them (a WebSocket, say)
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--no-first-run",
    "--no-default-browser-check", "--disable-extensions", "--autoplay-policy=no-user-gesture-required", `--user-data-dir=${profile}`,
    "--disable-features=BackForwardCache", "--host-resolver-rules=MAP currentsandcritters.com ~NOTFOUND, MAP *.currentsandcritters.com ~NOTFOUND",
    "--window-size=1440,900", `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let cdp = null;
  const asked = [];          // every request this test answered or refused, for the checks below
  let wakesAt = 0;           // until then the game server is "asleep": its leaderboard and account answers wait (see below)
  const linkMails = [];      // every recovery email the page asked the game server to confirm
  try {
    ok(gamePort > 0, "the game server started for the test");
    if (!gamePort) return;
    const target = await waitFor(async () => (JSON.parse(await get(`http://127.0.0.1:${port}/json/list`)).find(t => t.type === "page" && t.webSocketDebuggerUrl)), 25000);
    if (!target) return ok(false, "Chrome came up");
    cdp = await Cdp.open(target.webSocketDebuggerUrl);
    cdp.on["Fetch.requestPaused"] = async p => {
      const u = new URL(p.request.url), kind = p.resourceType;
      const answer = (res) => {
        const headers = [];
        for (const [k, v] of Object.entries(res.headers || {}))
          if (!/^(content-length|content-encoding|transfer-encoding|connection|keep-alive)$/i.test(k))
            for (const one of [].concat(v)) headers.push({ name: k, value: String(one) });
        return cdp.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: res.status, responseHeaders: headers, body: res.body.toString("base64") });
      };
      const js = t => answer({ status: 200, headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" }, body: Buffer.from(t) });
      const json = o => answer({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: Buffer.from(JSON.stringify(o)) });
      if (u.hostname === "currentsandcritters.com" && u.pathname === "/firebase-config.js") { asked.push({ url: u.href, kind, to: "firebase" }); return js(FAKE_CONFIG); }
      if (u.hostname === "www.gstatic.com" && u.pathname === "/firebasejs/10.12.0/firebase-app-compat.js") { asked.push({ url: u.href, kind, to: "firebase" }); return js(FAKE_APP); }
      if (u.hostname === "www.gstatic.com" && u.pathname === "/firebasejs/10.12.0/firebase-auth-compat.js") { asked.push({ url: u.href, kind, to: "firebase" }); return js(FAKE_AUTH); }
      if (u.hostname === "www.googleapis.com" && u.pathname === "/identitytoolkit/v3/relyingparty/getProjectConfig") { asked.push({ url: u.href, kind, to: "firebase" }); return json({ projectId: "test", authorizedDomains: fakeAuth.googleDomains }); }
      if (u.hostname === "fake-auth.test") {
        if (p.request.method === "OPTIONS") return answer({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST" }, body: Buffer.alloc(0) });
        asked.push({ url: u.href, kind, to: "firebase" });
        const body = p.request.postData != null ? p.request.postData : (p.request.postDataEntries || []).map(e => Buffer.from(e.bytes || "", "base64").toString("utf8")).join("");
        return json(fakeAuthAnswer(u.pathname, body));
      }
      if (u.hostname === "currentsandcritters.com") { asked.push({ url: u.href, kind, to: "site" }); return answer(website(u.href)); }
      if (u.hostname === "play.currentsandcritters.com") {
        if (kind === "Document" || u.pathname.startsWith("/api/")) {
          asked.push({ url: u.href, kind, to: "game server", method: p.request.method });
          const body = p.request.postData != null ? p.request.postData
            : (p.request.postDataEntries || []).map(e => Buffer.from(e.bytes || "", "base64").toString("utf8")).join("") || null;
          if (/^\/api\/(learn-and-dive|account)\//.test(u.pathname) && Date.now() < wakesAt) await sleep(wakesAt - Date.now());
          // a recovery email: this game server has no mail service, so the answer of one that sent the link is given here
          if (u.pathname === "/api/account/link-email") {
            let b = {}; try { b = JSON.parse(body || "{}"); } catch (_) {}
            linkMails.push({ idToken: b.idToken, email: b.email, at: Date.now() });
            return json({ ok: true, verified: false, email: String(b.email || "").toLowerCase() });
          }
          return answer(await askGameServer(gamePort, u.href, p.request.headers, p.request.method, body));
        }
        asked.push({ url: u.href, kind, to: "empty" });
        return answer({ status: 204, headers: {}, body: Buffer.alloc(0) });  // the card game's own files: it is not under test
      }
      if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return cdp.send("Fetch.continueRequest", { requestId: p.requestId });
      asked.push({ url: u.href, kind, to: "refused" });
      return cdp.send("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" });
    };
    for (const d of ["Page", "Runtime", "Network", "Log"]) await cdp.send(d + ".enable");
    await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });

    // ---------- the layout, at the website's address ----------
    const SIZES = [["wide screen", 1440, 900, false], ["laptop", 1280, 720, false], ["phone", 390, 844, true], ["small phone", 375, 667, true]];
    for (const [label, w, h, mobile] of SIZES) {
      const sized = await cdp.size(w, h, mobile);
      ok(sized, `${label}: the window is ${w} wide`);
      cdp.events.length = 0;
      const loaded = await cdp.go(SITE + "/play", LOADED);
      ok(!!loaded, `${label}: currentsandcritters.com/play loads`);
      await sleep(1300); // the line draws in, the animals swim in
      const m = await cdp.eval(MEASURE);
      const D = m.doors.dive, C = m.doors.cards;
      const bad = m.images.filter(i => !i.ok).map(i => i.src);
      ok(!bad.length, `${label}: every picture loaded (${m.images.length})` + (bad.length ? ": missing " + bad.join(", ") : ""));
      const errors = cdp.events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error"));
      ok(!errors.length, `${label}: no errors in the console` + (errors.length ? ": " + JSON.stringify(errors[0].params).slice(0, 200) : ""));
      ok(m.sw <= m.vw, `${label}: nothing runs off the side (page ${m.sw} wide in a ${m.vw} window)`);
      ok(D.nameFits && C.nameFits, `${label}: both titles fit in their panels (Learn and Dive ${Math.round(D.name.w)}px, Currents and Critters ${Math.round(C.name.w)}px)`);
      ok(D.inside && C.inside, `${label}: everything in each panel stays inside it`);
      ok(D.info.x >= D.door.x && D.info.r <= D.door.r + 0.5 && C.info.x >= C.door.x - 0.5 && C.info.r <= C.door.r + 0.5, `${label}: each panel sits inside its own half`);
      ok(D.art.y >= D.door.y && D.art.b <= D.info.y + 4 && C.art.b <= C.info.y + 8, `${label}: the art sits above its panel, not on it`);
      if (!mobile) {
        ok(Math.abs(D.door.w - C.door.w) < 1 && Math.abs(D.door.r - C.door.x) < 1, `${label}: two equal halves side by side`);
        ok(Math.abs(m.line.x + m.line.w / 2 - m.vw / 2) <= 2 && m.line.h >= m.vh - 1, `${label}: the line runs down the middle, top to bottom`);
        ok(m.sh <= m.vh + 1 && D.info.b <= m.vh && C.info.b <= m.vh, `${label}: both games fit on one screen, no scrolling (panels end at ${Math.round(Math.max(D.info.b, C.info.b))} of ${m.vh})`);
        ok(Math.abs(D.name.h - C.name.h) < 2, `${label}: the two titles are the same size`);
        ok(m.home.x + m.home.w / 2 - m.vw / 2 < 2 && m.home.y < 40, `${label}: the Currents and Critters badge caps the line, at the top`);
      } else {
        ok(D.door.b <= C.door.y + 1 && Math.abs(D.door.w - m.vw) < 1, `${label}: stacked, Learn and Dive on top, both full width`);
        ok(Math.abs(m.line.y + m.line.h / 2 - D.door.b) <= 3 && m.line.w >= m.vw - 1, `${label}: the line runs across between them`);
        ok(D.info.b <= m.vh, `${label}: Learn and Dive's panel and button fit on the first screen`);
        ok(C.door.y < m.vh - 40, `${label}: the card game starts on the first screen too, so you can see there are two`);
        ok(m.home.x < 30 && m.home.y < 30, `${label}: the home badge is at the top left`);
      }
      ok(/ages 8 and up/.test(D.label) && /ages 14 and up/.test(C.label), `${label}: each half's name says who it is for (read aloud)`);

      // the line lights up
      ok(m.lit === null && m.doors.dive.glow === "0" && m.doors.cards.glow === "0", `${label}: nothing is lit to begin with`);
      if (!mobile) {
        await cdp.mouse(w * 0.25, h * 0.4); await sleep(450);
        let n = await cdp.eval(MEASURE);
        ok(n.lit === "dive" && /47, 200, 240|189, 241, 255/.test(n.lineBg) && n.doors.dive.glow === "1" && n.doors.cards.glow === "0",
          `${label}: mouse over Learn and Dive lights the line sea cyan, toward that side`);
        await cdp.mouse(w * 0.75, h * 0.4); await sleep(450);
        n = await cdp.eval(MEASURE);
        ok(n.lit === "cards" && /255, 194, 61|255, 240, 184/.test(n.lineBg) && n.doors.cards.glow === "1" && n.doors.dive.glow === "0",
          `${label}: mouse over the card game lights it card gold, toward that side`);
        await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: -10, y: -10 });
        await cdp.eval(`document.querySelector('.door.cards').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))`);
        await sleep(300);
        ok((await cdp.eval(MEASURE)).lit === null, `${label}: and goes out when the mouse leaves`);
      } else {
        // a finger: the line lights as the tap lands (the tap itself is kept from leaving the page)
        await cdp.eval(`addEventListener('click', e => e.preventDefault(), true)`);
        const y = Math.round(Math.min(C.door.y + 40, h - 5)); // the top of the card game, on the first screen
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: Math.round(w / 2), y }] });
        await sleep(200);
        const n = await cdp.eval(MEASURE);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
        ok(n.lit === "cards", `${label}: a finger on the card game lights the line gold`);
      }
      // the keyboard: Tab to each door
      await cdp.eval(`document.querySelector('.door.dive').focus()`); await sleep(250);
      ok((await cdp.eval(MEASURE)).lit === "dive", `${label}: keyboard focus on Learn and Dive lights the line`);
      await cdp.eval(`document.querySelector('.door.cards').focus()`); await sleep(250);
      ok((await cdp.eval(MEASURE)).lit === "cards", `${label}: and on the card game`);
      await cdp.eval(`document.activeElement.blur()`);
    }

    // calm: no motion at all for anyone who asked their system for less
    await cdp.size(1440, 900, false);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await cdp.go(SITE + "/play");
    await sleep(300);
    const calm = await cdp.eval(`(() => { const busy = document.getAnimations().filter(a => a.playState === 'running'); return busy.length; })()`);
    ok(calm === 0, "with reduced motion asked for, nothing on the page moves");
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });

    // ---------- the website's copy: never the card game's door ----------
    section("currentsandcritters.com/play, the website's copy");
    await cdp.size(1280, 800, false);
    asked.length = 0;
    await cdp.go(SITE + "/play", LOADED);
    let here = await cdp.eval(HERE), m = await cdp.eval(MEASURE);
    ok(m.doors.cards.href === CARD_LINK && m.doors.dive.href === SITE + "/learn-and-dive/", "its doors open the card game at /?game=cards and Learn and Dive on the website");
    ok(here.state === null, "it leaves the history alone (the card game never lived at this address)");
    const woke = await waitFor(() => asked.some(a => a.url === DOOR + "/api/public-links" && a.to === "game server"), 5000);
    ok(!!woke, "it wakes the card game server as it opens, so a card game player does not wait for it" + (woke ? "" : ": asked " + asked.map(a => a.kind + " " + a.url).join(", ")));
    ok(!asked.some(a => a.to === "refused"), "it asks nothing of anywhere but the two sites and Google Fonts" + (asked.some(a => a.to === "refused") ? ": " + asked.filter(a => a.to === "refused").map(a => a.url).join(", ") : ""));
    await cdp.go(SITE + "/play#cards", IS_CHOOSER);
    await sleep(400);
    ok((await cdp.eval(HERE)).chooser, "a #part in the address does not send it anywhere");
    await cdp.reload(IS_CHOOSER);
    await sleep(400);
    ok((await cdp.eval(HERE)).chooser, "a refresh keeps the chooser");
    await cdp.go(SITE + "/play", LOADED);
    await cdp.inPage("document.querySelector('.door.cards').click()", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "its card door lands in the card game (" + here.url + ")");
    await cdp.go(SITE + "/game", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "the website's old /game still lands in the card game (" + here.url + ")");

    // ---------- the game server's front door ----------
    section("play.currentsandcritters.com/, the game server's front door (the real server)");
    cdp.events.length = 0; asked.length = 0;
    ok(!!(await cdp.go(DOOR + "/", IS_CHOOSER + " && " + LOADED)), "a visitor gets the chooser");
    await sleep(600);
    here = await cdp.eval(HERE); m = await cdp.eval(MEASURE);
    ok(here.url === DOOR + "/" && here.state && here.state.ccChooser === 1, "it marks its own history entry");
    ok(m.images.length >= 10 && m.images.every(i => i.ok && i.src.startsWith(SITE + "/")), `every picture comes from the website and loads (${m.images.length})`);
    ok(m.doors.cards.href === CARD_LINK, "its card door stays on this server: " + m.doors.cards.href);
    ok(m.doors.dive.href === SITE + "/learn-and-dive/", "its Learn and Dive door goes to the website");
    ok(!asked.some(a => a.url.includes("/api/public-links")), "it does not wake a server that is already serving it");
    ok(!asked.some(a => a.to === "refused" || a.to === "empty"), "it asks nothing of anywhere but the two sites and Google Fonts" + (asked.some(a => a.to === "refused" || a.to === "empty") ? ": " + asked.filter(a => a.to === "refused" || a.to === "empty").map(a => a.url).join(", ") : ""));
    const doorErrors = cdp.events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error"));
    ok(!doorErrors.length, "no errors in the console" + (doorErrors.length ? ": " + JSON.stringify(doorErrors[0].params).slice(0, 200) : ""));
    await cdp.reload(IS_CHOOSER); await sleep(500);
    ok((await cdp.eval(HERE)).chooser, "a refresh of the chooser keeps the chooser");
    await cdp.go(DOOR + "/?utm_source=newsletter&utm_medium=email", IS_CHOOSER); await sleep(300);
    ok((await cdp.eval(HERE)).chooser, "a link with only tracking tags gets the chooser");

    await cdp.go(DOOR + "/", IS_CHOOSER);
    await cdp.inPage("document.querySelector('.door.cards').click()", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "the card door opens the card game (" + here.url + ")");
    await cdp.inPage("history.back()", IS_CHOOSER); await sleep(400);
    here = await cdp.eval(HERE);
    ok(here.chooser && here.url === DOOR + "/", "Back from the card game returns to the chooser (" + JSON.stringify(here) + ")");
    await cdp.inPage("history.forward()", IS_CARDS);
    ok((await cdp.eval(HERE)).cards, "and Forward to the card game again");

    // what the card game does when a game ends (_leaveGameCleanup): the address goes back to a bare "/"
    await cdp.eval("history.replaceState({}, '', '/')");
    await cdp.reload(IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "a refresh after a finished game stays in the card game (" + here.url + ")");
    await cdp.eval("history.replaceState({}, '', '/')");
    await cdp.go(SITE + "/play", IS_CHOOSER);
    await cdp.inPage("history.back()", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "Back onto a finished game's bare address lands in the card game (" + here.url + ")");

    // the installed card game app: its manifest opens "/"
    for (const [how, script] of [
      ["installed app (display-mode standalone)", "const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\\s*standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q);"],
      ["iPhone home screen app (navigator.standalone)", "Object.defineProperty(navigator, 'standalone', { get: () => true });"],
    ]) {
      const added = await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: `if (location.hostname === "play.currentsandcritters.com") { ${script} }` });
      await cdp.go(DOOR + "/", IS_CARDS);
      here = await cdp.eval(HERE);
      ok(here.cards && here.url === CARD_LINK, `the ${how} opens straight into the card game (${here.url})`);
      if (added && added.result) await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: added.result.identifier });
    }
    await cdp.go(DOOR + "/#rules", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK + "#rules", "an old link with a #part goes on to the card game, keeping it (" + here.url + ")");
    await cdp.eval(`sessionStorage.setItem("firebase:pendingRedirect:AIzaTest:[DEFAULT]", '"true"')`);
    await cdp.go(DOOR + "/", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "a Google sign-in coming back to the card game lands in the card game");
    await cdp.eval("sessionStorage.clear()");
    await cdp.go(DOOR + "/", IS_CHOOSER); await sleep(300);
    ok((await cdp.eval(HERE)).chooser, "after all of that, a visitor in the same tab still gets the chooser");
    await cdp.go(DOOR + "/game", IS_CARDS);
    here = await cdp.eval(HERE);
    ok(here.cards && here.url === CARD_LINK, "the server's old /game goes to the card game (" + here.url + ")");
    await cdp.go(DOOR + "/", IS_CHOOSER + " && " + LOADED);
    await cdp.inPage("document.querySelector('.door.dive').click()", "!!window.Gulp && !!document.getElementById('play')");
    here = await cdp.eval("location.href");
    ok(here === SITE + "/learn-and-dive/", "its Learn and Dive door opens the game on the website (" + here + ")");

    // ---------- the left door: Learn and Dive, from the website copy ----------
    section("Learn and Dive, from the website copy");
    const BOARD_API = DOOR + "/api/learn-and-dive/";
    for (const url of ["/learn-and-dive/", "/learn-and-dive"]) {
      cdp.events.length = 0;
      await cdp.size(1280, 800, false);
      await cdp.eval(`try { localStorage.clear() } catch (e) {}`);
      const up = await cdp.go(SITE + url, "!!window.Gulp && !!document.getElementById('play') && !document.getElementById('loading')");
      ok(!!up, `${url} boots to the title screen`);
      await waitFor(() => cdp.eval(`window.GULP_ACCOUNT.status === 'ready'`), 10000);
      const t = await cdp.eval(`({ phaser: window.Phaser && Phaser.VERSION, board: window.GULP_BOARD && window.GULP_BOARD.enabled, kind: window.GULP_BOARD && window.GULP_BOARD.kind,
        mode: window.GULP_ACCOUNT.mode, nick: !!document.getElementById('nick'), canvas: !!document.querySelector('#game canvas'),
        signin: (document.getElementById('a-signin') || {}).textContent || '', create: (document.getElementById('a-create') || {}).textContent || '',
        google: !!document.getElementById('a-google') && !document.getElementById('a-google').hidden,
        play: document.getElementById('play').textContent, guest: (document.getElementById('guest-note') || {}).textContent || '',
        device: localStorage.getItem('gulp.device'), saved: Object.keys(localStorage).filter(k => /^gulp\.(save|acct)/.test(k)) })`);
      ok(t.phaser === "3.80.1" && t.canvas, `${url}: Phaser ${t.phaser} from the site's own copy draws the game`);
      ok(t.board === true && t.kind === "site" && t.mode === "choose" && t.signin === "Sign in" && t.create === "Create account" && t.play === "Play as a guest" && /not saved/.test(t.guest) && !t.nick,
        `${url}: the title offers Sign in, Create account and Play as a guest, and says a guest game is not saved (${t.play}; ${t.guest})`);
      ok(!t.google, `${url}: no Google button while Firebase does not list currentsandcritters.com for Google sign-in`);
      ok(t.device === null && !t.saved.length, `${url}: nothing about this device is made or kept before anyone chooses (${t.saved.join(", ")})`);
      const reqs = cdp.events.filter(e => e.method === "Network.requestWillBeSent").map(e => ({ url: e.params.request.url, method: e.params.request.method }));
      const FIREBASE = /^https:\/\/(www\.gstatic\.com\/firebasejs\/10\.12\.0\/firebase-(app|auth)-compat\.js|www\.googleapis\.com\/identitytoolkit\/v3\/relyingparty\/getProjectConfig\?)/;
      const away = reqs.filter(r => !r.url.startsWith(SITE + "/") && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(r.url) && !r.url.startsWith("data:") && !r.url.startsWith("blob:") && !r.url.startsWith(BOARD_API + "board") && !FIREBASE.test(r.url));
      ok(!away.length, `${url}: nothing is fetched but the website, its fonts, its leaderboard and Firebase's sign-in scripts` + (away.length ? ": " + away.slice(0, 3).map(r => r.url).join(", ") : ""));
      ok(!reqs.some(r => r.url.startsWith(BOARD_API) && r.method !== "GET"), `${url}: before anyone joins, the leaderboard is only read, never written`);
      const missing = cdp.events.filter(e => e.method === "Network.responseReceived" && e.params.response.status >= 400).map(e => e.params.response.url);
      ok(!missing.length, `${url}: every file it asks for is there` + (missing.length ? ": " + missing.slice(0, 3).join(", ") : ""));
    }
    // ---- the other players: one from before accounts (a device's row), one signed in ----
    const OTHER = { device: "otherdevice0123456789", key: "otherkey0123456789abcdefghij" };
    let seeded = await boardCall(gamePort, "score", Object.assign({ nick: "Brave Bunker", animal: "bunker", coins: 900, met: 7 }, OTHER));
    ok(seeded.status === 200 && seeded.out.total === 1, "a player from before accounts is on the game server's leaderboard (" + seeded.status + ")");
    seeded = await boardCall(gamePort, "score", { idToken: "tok:someone-else", nick: "Kelp Kid", animal: "mullet", coins: 40, met: 2 });
    ok(seeded.status === 200 && seeded.out.total === 2, "and a signed-in player (" + seeded.status + ")");
    const NAMES = "window.GULP_BOARD.rows.map(r => r.nick + ':' + r.coins).join()";
    const TITLE_UP = "!!window.Gulp && !!document.getElementById('play') && !document.getElementById('loading') && window.GULP_ACCOUNT.status !== 'loading'";
    const startPlay = async () => { await cdp.eval(`document.getElementById('play').click()`); return waitFor(() => cdp.eval(`!!(window.Gulp.pier() && window.Gulp.pier().mode === 'play')`), 15000); };
    const fill = (id, v) => cdp.eval(`(() => { const i = document.getElementById(${JSON.stringify(id)}); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const submit = () => cdp.eval(`document.getElementById('a-go').click()`);
    const msg = () => cdp.eval(`(document.getElementById('a-msg') || {}).textContent || ''`);
    // a new device: nothing kept (the open page is told not to save on its way out, as a tab on another device would not)
    const newDevice = async () => { await cdp.eval(`(() => { if (window.Gulp) window.Gulp.resetting = true; localStorage.clear(); sessionStorage.clear(); })()`); return cdp.reload(TITLE_UP); };

    // ---- 1. a guest plays, is not on the board, and the game goes with the tab ----
    await newDevice();
    ok(!!(await startPlay()), "Play as a guest starts the game");
    let g = await cdp.eval(`({ mode: window.GULP_ACCOUNT.mode, on: window.Gulp.state.board.on, canWrite: window.GULP_BOARD.canWrite })`);
    ok(g.mode === "guest" && g.on === false && g.canWrite === false, "a guest is playing, and is not on the leaderboard: " + JSON.stringify(g));
    await cdp.eval(`(() => { const s = window.Gulp.state; s.life.coins += 75; s.coins += 75; window.Gulp.save(); window.GULP_BOARD.push(s, true); })()`);
    await sleep(800);
    ok(!asked.some(a => a.url.startsWith(BOARD_API + "score")), "a guest's game sends nothing to the leaderboard");
    await cdp.eval(`window.GULP_HUD.openJournal('board')`); await sleep(400);
    let jt = await cdp.eval(`(document.querySelector('#lb-me') || {}).innerText || ''`);
    ok(/Sign in or create an account to put your name on the leaderboard/.test(jt) && !!(await cdp.eval(`!!document.getElementById('lb-signin')`)), "the journal's Leaderboard tab tells a guest how to get on it: " + JSON.stringify(jt.slice(0, 90)));
    await cdp.eval(`window.GULP_HUD.closePanel()`);
    await cdp.eval(`window.GULP_HUD.openSettings()`); await sleep(300);
    jt = await cdp.eval(`(document.getElementById('acct-row') || {}).innerText || ''`);
    ok(/Playing as a guest/.test(jt) && /not saved/.test(jt) && !!(await cdp.eval(`!!document.getElementById('signin')`)), "Settings says it is a guest game, not saved, with Sign in");
    await cdp.eval(`window.GULP_HUD.closePanel()`);
    ok((await cdp.eval(`Object.keys(localStorage).filter(k => /^gulp\.(save|acct)/.test(k)).join()`)) === "", "nothing of a guest's game is kept on the device");
    await cdp.reload(TITLE_UP);
    g = await cdp.eval(`({ mode: window.GULP_ACCOUNT.mode, coins: window.Gulp.state.life.coins, who: (document.querySelector('.auth-who') || {}).textContent || '', play: document.getElementById('play').textContent })`);
    ok(g.mode === "guest" && g.coins === 75 && /guest/.test(g.who) && g.play === "Keep playing", "a reload in the same tab keeps the guest game: " + JSON.stringify(g));
    await cdp.eval(`sessionStorage.clear()`);   // the tab is closed
    await cdp.reload(TITLE_UP);
    g = await cdp.eval(`({ mode: window.GULP_ACCOUNT.mode, coins: window.Gulp.state.life.coins })`);
    ok(g.mode === "choose" && g.coins === 0, "with the tab gone, so is the guest game: the title asks again, from the start: " + JSON.stringify(g));

    // ---- 2. a game saved on this device before accounts, and its old row, move into a new account ----
    const MINE = { device: "mydevice0123456789abcd", key: "mykey0123456789abcdefghijklmnop" };
    seeded = await boardCall(gamePort, "score", Object.assign({ nick: "Jolly Manta", animal: "sardine", coins: 300, met: 8 }, MINE));
    ok(seeded.status === 200 && seeded.out.total === 3, "this device's own row from before accounts is on the board: Jolly Manta");
    const oldPid = seeded.out.me.id;
    await cdp.eval(`(() => {
      const s = window.GULP_STATE.fresh();
      s.animal = 'sardine'; s.have = ['mullet', 'sardine']; s.found = ['mullet', 'sardine']; s.coins = 300; s.life.coins = 300; s.board = { on: true, nick: 'Jolly Manta' };
      localStorage.setItem('gulp.save', JSON.stringify(s));
      localStorage.setItem('gulp.device', JSON.stringify({ id: ${JSON.stringify(MINE.device)}, key: ${JSON.stringify(MINE.key)}, pid: ${JSON.stringify(oldPid)} }));
    })()`);
    await cdp.reload(TITLE_UP);
    g = await cdp.eval(`({ lead: (document.querySelector('.auth-lead') || {}).textContent || '', coins: window.Gulp.state.life.coins })`);
    ok(/This device has a game saved: the Sardine with 300 Critter Coins/.test(g.lead) && g.coins === 0, "the title says this device has a saved game, and to sign in or make an account to keep it: " + JSON.stringify(g.lead));
    await cdp.eval(`document.getElementById('a-create').click()`); await sleep(200);
    g = await cdp.eval(`({ fields: [...document.querySelectorAll('.auth-form input')].map(i => i.id + ':' + i.type), play: document.getElementById('play').hidden, hints: [...document.querySelectorAll('.auth-form .auth-hint')].map(p => p.textContent).join(' | '), label: [...document.querySelectorAll('.auth-form label')].map(l => l.textContent).join(' | ') })`);
    ok(g.fields.join() === "a-user:text,a-pass:password,a-mail:email" && g.play, "Create account asks for a username, a password and a recovery email, and nothing else: " + g.fields.join());
    ok(/skip this/.test(g.label) && /grown-up/.test(g.hints) && /not your real name/.test(g.hints), "the recovery email can be skipped and is a grown-up's, and the username is not a real name: " + g.hints);
    const tries = [["Jo", "reef2026ok", "", /3 to 15 letters/], ["Coral 2", "reef2026ok", "", /letters A to Z only/], ["Coral", "short1", "", /at least 8/],
      ["Coral", "reefreef", "", /letters and numbers together/], ["Coral", "coral2026x", "", /not your username/], ["Coral", "reef2026ok", "not-an-email", /does not look right/]];
    for (const [u, pw, em, want] of tries) {
      await fill("a-user", u); await fill("a-pass", pw); await fill("a-mail", em); await submit();
      const said = await waitFor(async () => { const m = await msg(); return m ? m : null; }, 4000);
      ok(want.test(said || ""), `a new account with ${JSON.stringify(u)} / ${JSON.stringify(pw)} / ${JSON.stringify(em)} is refused, and says why: ${said}`);
    }
    ok(!fakeAuth.calls.includes("/create"), "none of those even reached Firebase");
    FAKE_USERS.set("coral@players.currentsandcritters.com", { uid: "taken-uid", email: "coral@players.currentsandcritters.com", pass: "x", displayName: "Coral" });
    await fill("a-user", "Coral"); await fill("a-pass", "reef2026ok"); await fill("a-mail", ""); await submit();
    let said = await waitFor(async () => { const m = await msg(); return /taken/.test(m) ? m : null; }, 6000);
    ok(!!said, "a username somebody has is refused: " + said);
    FAKE_USERS.delete("coral@players.currentsandcritters.com");
    cdp.events.length = 0;
    await cdp.act(async () => { await fill("a-user", "Coral"); await fill("a-pass", "reef2026ok"); await submit(); }, TITLE_UP + " && window.GULP_ACCOUNT.mode === 'account'");
    g = await cdp.eval(`({ mode: window.GULP_ACCOUNT.mode, name: window.GULP_ACCOUNT.name, hello: (document.getElementById('hello') || {}).textContent || '', who: (document.querySelector('.auth-who') || {}).textContent || '',
      nick: (document.getElementById('nick') || {}).value, coins: window.Gulp.state.life.coins, animal: window.Gulp.state.animal, play: document.getElementById('play').textContent,
      legacy: localStorage.getItem('gulp.save'), before: !!localStorage.getItem('gulp.save.before-account'), small: document.querySelector('.title .small').textContent })`);
    ok(g.mode === "account" && g.name === "Coral" && /signed in as Coral/.test(g.hello) && /Signed in as Coral/.test(g.who), "the account is made, and the page starts again signed in: " + JSON.stringify([g.hello, g.who]));
    ok(g.coins === 300 && g.animal === "sardine" && g.play === "Keep playing", "the game this device had saved is the account's game now: the Sardine with 300 coins");
    ok(g.legacy === null && g.before, "the device's old save is put aside (kept as gulp.save.before-account), so it is not offered again");
    ok(g.nick === "Coral", "the username is the name on the leaderboard: the title's name box says Coral");
    ok(/saved to your account/.test(g.small), "the title says the game is saved to the account: " + g.small);
    const uid = [...FAKE_USERS.values()].find(u => u.email === "coral@players.currentsandcritters.com").uid;
    let cloud = await waitFor(async () => { const r = await boardCall(gamePort, "save/get", { idToken: "tok:" + uid }); return r.out.save ? r : null; }, 15000);
    ok(!!cloud && cloud.out.coins === 300 && cloud.out.save.animal === "sardine", "the game server has the account's game: 300 coins, the Sardine (" + (cloud && cloud.out.coins) + ")");
    ok([...FAKE_USERS.values()].find(u => u.uid === uid).displayName === "Coral", "Firebase's display name is the username, so the card game knows what to call the account");
    ok(!!(await startPlay()), "Keep playing starts the game, signed in");
    let joined = await waitFor(() => cdp.eval(`window.GULP_BOARD.me && /Coral/.test(${NAMES}) ? { names: ${NAMES}, me: window.GULP_BOARD.me, device: localStorage.getItem('gulp.device') } : null`), 15000);
    ok(!!joined && joined.names === "Brave Bunker:900,Coral:300,Kelp Kid:40" && joined.me === oldPid,
      "the device's old row is the account's now, under its username, in the same place: " + (joined && joined.names));
    ok(!!joined && joined.device === null, "and the device's old id and key are gone: the account is what holds the row");
    let server = await boardCall(gamePort, "board");
    ok(server.out.total === 3 && !server.out.rows.some(r => r.nick === "Jolly Manta"), "the game server has three rows, and no Jolly Manta: one person, one row");
    const posts = asked.filter(a => a.url.startsWith(BOARD_API + "score"));
    ok(posts.length >= 1 && posts.every(a => a.method === "POST"), `the game sent its score to the game server (${posts.length} sent)`);
    // the sign in the water and the journal
    await sleep(1800);
    const sign = await cdp.eval(`(() => { const p = window.Gulp.pier(), b = p.board; return { title: p.children.list.some(o => o.text === 'Leaderboard'), rows: b.rows.map(r => r.rank.text + ' ' + r.name.text + ' ' + r.coins.text), foot: b.foot.text }; })()`);
    ok(sign && sign.title && sign.rows[0] === "1 Brave Bunker 900" && sign.rows[1] === "2 Coral 300" && sign.foot === "Tap to see it all",
      "the sign under Critter Cove shows the board: " + (sign && sign.rows.slice(0, 3).join(", ")));
    await cdp.eval(`window.GULP_HUD.openJournal('board')`); await sleep(500);
    const j = await cdp.eval(`({ rows: [...document.querySelectorAll('#lb-list .board li')].map(li => li.innerText.replace(/\\s+/g, ' ').trim()), me: (document.querySelector('#lb-me') || {}).innerText || '', sub: (document.querySelector('.tab-body .sub') || {}).textContent || '' })`);
    ok(j.rows.join(" | ") === "1 Brave Bunker 900 | 2 Coral (you) 300 | 3 Kelp Kid 40", "the journal lists everyone, you marked (you): " + j.rows.join(" | "));
    ok(/You are on the leaderboard as Coral/.test(j.me) && /Leave the leaderboard/.test(j.me) && /same on every device you sign in on/.test(j.me) && /for fun, not an official ranking/.test(j.me) && /every device they sign in on/.test(j.sub),
      "it says you are on it, how to leave, that the account keeps your place on every device, and that it is for fun");
    ok((await cdp.eval(`/claude\\.ai|Contributor/.test(document.body.innerText)`)) === false, "no word of claude.ai anywhere on screen");
    await cdp.eval(`window.GULP_HUD.closePanel()`);
    await cdp.eval(`window.GULP_HUD.openSettings()`); await sleep(300);
    jt = await cdp.eval(`(document.getElementById('acct-row') || {}).innerText || ''`);
    ok(/Signed in as Coral/.test(jt) && !!(await cdp.eval(`!!document.getElementById('signout') && !!document.getElementById('addmail')`)), "Settings says who is signed in, with Sign out and Recovery email");
    await cdp.eval(`document.getElementById('addmail').click()`); await sleep(300);
    await fill("a-mail", "nope"); await submit();
    said = await waitFor(async () => { const m = await msg(); return m ? m : null; }, 4000);
    ok(/does not look right/.test(said || ""), "a recovery email that is not one is refused before it is sent: " + said);
    await cdp.eval(`window.GULP_HUD.closePanel()`);
    // more play is kept on the server
    await cdp.eval(`(() => { const s = window.Gulp.state; s.life.coins += 200; s.coins += 200; window.Gulp.save(); return window.GULP_ACCOUNT.pushNow(false); })()`);
    cloud = await waitFor(async () => { const r = await boardCall(gamePort, "save/get", { idToken: "tok:" + uid }); return r.out.coins === 500 ? r : null; }, 10000);
    ok(!!cloud, "more play is saved to the account on the game server: 500 coins");

    // ---- 3. another device: sign in, and it is the same game and the same row ----
    await newDevice();
    await cdp.eval(`document.getElementById('a-signin').click()`); await sleep(200);
    await fill("a-user", "coral"); await fill("a-pass", "wrongpass1"); await submit();
    said = await waitFor(async () => { const m = await msg(); return m ? m : null; }, 6000);
    ok(/do not match/.test(said || ""), "a wrong password is told plainly: " + said);
    await fill("a-user", "nobodyhere"); await fill("a-pass", "reef2026ok"); await submit();
    said = await waitFor(async () => { const m = await msg(); return /no account/.test(m) ? m : null; }, 6000);
    ok(!!said, "so is a username with no account: " + said);
    await cdp.eval(`document.getElementById('a-forgot').click()`); await sleep(200);
    await fill("a-user", "coral"); await submit();
    said = await waitFor(async () => { const m = await msg(); return m ? m : null; }, 10000);
    ok(/If that account has a confirmed recovery email/.test(said || ""), "Forgot your password asks the game server, which answers the same way whatever it finds: " + said);
    await cdp.eval(`document.getElementById('a-back').click()`); await sleep(150);
    await cdp.act(async () => { await fill("a-user", "coral"); await fill("a-pass", "reef2026ok"); await submit(); }, TITLE_UP + " && window.GULP_ACCOUNT.mode === 'account'");
    g = await cdp.eval(`({ name: window.GULP_ACCOUNT.name, coins: window.Gulp.state.life.coins, animal: window.Gulp.state.animal, nick: (document.getElementById('nick') || {}).value })`);
    ok(g.coins === 500 && g.animal === "sardine" && g.nick === "Coral", "signed in on another device (the username in small letters), it is the same game, 500 coins, and the same name: " + JSON.stringify(g));
    ok(!!(await startPlay()), "and it plays");
    joined = await waitFor(() => cdp.eval(`window.GULP_BOARD.me === ${JSON.stringify(oldPid)} && /Coral:500/.test(${NAMES}) ? ${NAMES} : null`), 15000);
    server = await boardCall(gamePort, "board");
    ok(!!joined && server.out.total === 3, "the same row, not a new person: still three rows (" + joined + ")");

    // ---- 4. two devices out of step: the game that is further along wins ----
    await cdp.eval(`(() => { const s = window.Gulp.state; s.life.coins += 400; s.coins += 400; window.Gulp.save(); return window.GULP_ACCOUNT.pushNow(false); })()`);
    cloud = await waitFor(async () => { const r = await boardCall(gamePort, "save/get", { idToken: "tok:" + uid }); return r.out.coins === 900 ? r : null; }, 10000);
    ok(!!cloud, "this device played on: 900 coins on the game server");
    // the first device, still holding its copy from 500 coins, comes back (this tab stands in for it, so it must not save its 900 on the way)
    await cdp.eval(`(() => { window.Gulp.resetting = true; const k = 'gulp.acct.' + ${JSON.stringify(uid)} + '.gulp.save'; const s = JSON.parse(localStorage.getItem(k)); s.life.coins = 500; s.coins = 500; localStorage.setItem(k, JSON.stringify(s)); localStorage.removeItem('gulp.acct.' + ${JSON.stringify(uid)} + '.pushed'); })()`);
    await cdp.reload(TITLE_UP);
    g = await waitFor(() => cdp.eval(`(document.getElementById('hello') || {}).textContent && window.Gulp.state.life.coins === 900 ? { hello: document.getElementById('hello').textContent, coins: window.Gulp.state.life.coins } : null`), 15000);
    ok(!!g && /further along on another device/.test(g.hello), "a device with an older copy carries on from the newer game, and says so: " + JSON.stringify(g));
    cloud = await boardCall(gamePort, "save/get", { idToken: "tok:" + uid });
    ok(cloud.out.coins === 900, "and never writes its older game over it (" + cloud.out.coins + ")");
    const older = await boardCall(gamePort, "save/put", { idToken: "tok:" + uid, save: Object.assign({}, cloud.out.save, { life: Object.assign({}, cloud.out.save.life, { coins: 10 }) }) });
    ok(older.status === 409 && older.out.coins === 900, "the game server refuses an older game outright (" + older.status + ")");
    const theirs = await boardCall(gamePort, "save/get", { idToken: "tok:someone-else" });
    ok(theirs.status === 200 && theirs.out.save === null, "and another account's token reads only its own game, never this one");
    const nobody = await boardCall(gamePort, "save/get", { idToken: "not a token" });
    ok(nobody.status === 401, "and no token, no game (" + nobody.status + ")");

    // ---- 5. a sleeping game server: the board says it is loading, never that nobody is on it ----
    wakesAt = Date.now() + 17000;
    await cdp.reload(TITLE_UP);
    await startPlay();
    const LOOK = `(() => { const b = window.Gulp.pier().board; return { status: window.GULP_BOARD.status, rows: window.GULP_BOARD.rows.length,
      sign: b.rows.map(r => r.name.text).filter(Boolean), foot: b.foot.text, list: (document.querySelector('#lb-list') || {}).innerText || '' }; })()`;
    const slow = await waitFor(async () => { const l = await cdp.eval(LOOK); return l && l.status === 'slow' ? l : null; }, 14000);
    await sleep(1600);
    const sleepy = await cdp.eval(LOOK);
    ok(!!slow && sleepy.status === 'slow' && !sleepy.rows && sleepy.sign.includes("Loading...") && !sleepy.sign.some(t => /Nobody/.test(t)),
      "while a sleeping game server wakes up, the sign says Loading..., not that nobody is on it: " + JSON.stringify(sleepy && sleepy.sign));
    const awake = await waitFor(async () => { const l = await cdp.eval(LOOK); return l && l.status === 'ready' && l.rows === 3 ? l : null; }, 20000);
    ok(!!awake, "once it answers, everyone is there");

    // ---- 6. Google, where Firebase allows this website ----
    fakeAuth.googleDomains = ["localhost", "play.currentsandcritters.com", "currentsandcritters.com"];
    await cdp.eval(`(() => { window.Gulp.resetting = true; localStorage.removeItem('gulp.account'); localStorage.removeItem('fakeauth.user'); sessionStorage.clear(); })()`);
    await cdp.reload(TITLE_UP);
    const shown = await waitFor(() => cdp.eval(`!!document.getElementById('a-google') && !document.getElementById('a-google').hidden ? document.getElementById('a-google').textContent : null`), 8000);
    ok(shown === "Continue with Google", "once Firebase lists currentsandcritters.com, the title shows Continue with Google");
    await cdp.eval(`document.getElementById('a-google').click()`);
    said = await waitFor(() => cdp.eval(`window.__googleTried === 1 && /blocked the Google window/.test(document.querySelector('.auth .name-note').textContent) ? document.querySelector('.auth .name-note').textContent : null`), 6000);
    ok(!!said, "the button opens Google's window straight from the click, and says plainly when the browser blocks it: " + said);
    fakeAuth.googleDomains = ["localhost", "play.currentsandcritters.com"];

    // ---- 7. sign out, and leaving the board ----
    await newDevice();
    await cdp.eval(`document.getElementById('a-signin').click()`); await sleep(200);
    await cdp.act(async () => { await fill("a-user", "Coral"); await fill("a-pass", "reef2026ok"); await submit(); }, TITLE_UP + " && window.GULP_ACCOUNT.mode === 'account'");
    await startPlay();
    await waitFor(() => cdp.eval(`window.GULP_BOARD.me === ${JSON.stringify(oldPid)}`), 15000);
    await cdp.eval(`window.GULP_BOARD.leave(window.Gulp.state)`);
    const gone = await waitFor(async () => { const r = await boardCall(gamePort, "board"); return r.out.total === 2 ? r : null; }, 10000);
    ok(!!gone && gone.out.rows.map(r => r.nick).join() === "Brave Bunker,Kelp Kid", "leaving the leaderboard takes the account's row away");
    await cdp.eval(`window.GULP_HUD.openSettings()`); await sleep(300);
    await cdp.act(() => cdp.eval(`document.getElementById('signout').click()`), TITLE_UP + " && window.GULP_ACCOUNT.mode === 'choose'");
    g = await cdp.eval(`({ mode: window.GULP_ACCOUNT.mode, hello: (document.getElementById('hello') || {}).textContent || '', mark: localStorage.getItem('gulp.account'), coins: window.Gulp.state.life.coins })`);
    ok(g.mode === "choose" && /signed out/.test(g.hello) && g.mark === null && g.coins === 0, "Sign out: the title asks again, and the account's game is not on screen: " + JSON.stringify(g));
    // what the server allows, from outside the game
    const forged = await boardCall(gamePort, "score", { device: OTHER.device, key: "wrongkey0123456789abcdefghij", nick: "Brave Bunker", animal: "bottlenose-dolphin", coins: 999999, met: 40 });
    ok(forged.status === 403, "a device that does not hold the key cannot change someone's row (" + forged.status + ")");
    const fake = await boardCall(gamePort, "score", { idToken: "made up", nick: "Mean Name", animal: "mullet", coins: 999999, met: 40 });
    ok(fake.status === 401, "and a score with a token that does not check out is refused (" + fake.status + ")");

    // ---- 8. a new account while the game server sleeps (owner, 2026-12-31: "when you create a new account it takes
    // WAYYY To long to create"). Making the account is Firebase's work alone: the page comes back signed in at once,
    // and the recovery email goes to the game server from there, its answer shown when it comes. Before, the button
    // waited on the game server twice (the email, then a saved game a new account cannot have): up to a minute
    // while a free Render server wakes up. ----
    await newDevice();
    wakesAt = Date.now() + 17000;  // a cold start measured 16.4 s
    await cdp.eval(`document.getElementById('a-create').click()`); await sleep(200);
    await fill("a-user", "Seastar"); await fill("a-pass", "reef2026ok"); await fill("a-mail", "Grownup@Example.com");
    const madeAt = Date.now();
    const made = await cdp.act(() => submit(), TITLE_UP + " && window.GULP_ACCOUNT.mode === 'account'");
    const took = (Date.now() - madeAt) / 1000;
    ok(!!made && took < 5, `a new account is made, and the page is back signed in, ${took.toFixed(1)} s after Create account, with the game server asleep`);
    const MAILNOTE = `(document.getElementById('mail-note') || {}).textContent || ''`;
    g = await cdp.eval(`({ hello: (document.getElementById('hello') || {}).textContent || '', mail: ${MAILNOTE}, name: window.GULP_ACCOUNT.name })`);
    ok(g.name === "Seastar" && /signed in as Seastar/.test(g.hello), "it is the new account, and the title says so: " + g.hello);
    ok(/Sending a link to grownup@example\.com/.test(g.mail), "the title says the recovery email's link is on its way: " + JSON.stringify(g.mail));
    const answered = await waitFor(async () => { const m = await cdp.eval(MAILNOTE); return /We sent a link to grownup@example\.com/.test(m) ? m : null; }, 25000);
    ok(!!answered && Date.now() >= wakesAt, "once the game server wakes, the title gives its answer: " + JSON.stringify(answered));
    const seastar = [...FAKE_USERS.values()].find(u => u.email === "seastar@players.currentsandcritters.com");
    ok(linkMails.length === 1 && !!seastar && linkMails[0].idToken === "tok:" + seastar.uid && linkMails[0].email === "Grownup@Example.com",
      "the recovery email went to the game server once, with the new account's token: " + JSON.stringify(linkMails.map(m => m.email)));
    await cdp.reload(TITLE_UP);
    await sleep(1500);
    ok(linkMails.length === 1 && !(await cdp.eval(MAILNOTE)), "a reload after that sends nothing again, and says nothing about it");
  } catch (err) {
    ok(false, "the browser run finished: " + (err && err.message));
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill("SIGKILL"); } catch (_) {}
    try { py.kill("SIGKILL"); } catch (_) {}
    await sleep(200);
    for (const d of [profile, stateDir]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {} }
  }
}

(async () => {
  if (CHROME) await browserChecks();
  else console.log("\nSKIP the browser half: no Chrome or Chromium found.");
  console.log(`\n${pass} passed, ${failures.length} failed`);
  if (failures.length) { for (const f of failures) console.log("  FAIL " + f); process.exit(1); }
})();
