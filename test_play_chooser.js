#!/usr/bin/env node
/* /play: the screen split between the two games, and the video game it opens.
 *
 * Run:  node test_play_chooser.js        (the browser half needs Google Chrome; without it that half is skipped)
 *
 * play.html is one page with two doors. The left half is Learn and Dive, the Currents and Critters video game
 * (ages 6+), played from learn-and-dive/ on this site. The right half is the card game (ages 10+) at
 * play.currentsandcritters.com. A line runs between them and lights up in the colour of the game the mouse, the
 * keyboard focus or a finger is on: sea cyan for Learn and Dive, card gold for the card game.
 *
 * What goes wrong quietly, and so is checked here:
 *
 *   1. THE CLEAN URL. /play reaches play.html only through a rewrite in vercel.json, and the deny-all at the top
 *      of .gitignore keeps any new root page, and the whole learn-and-dive folder, out of every deploy unless they
 *      are allowlisted. Either one missing and the link is a 404 while the files look finished here.
 *   2. THE WRONG DOOR, or the wrong age on it.
 *   3. A HALF THAT DOES NOT FIT: a title running out of its panel ("Currents and Critters" in Cinzel is twelve times
 *      its font size wide), a panel below the bottom of a laptop screen, a page scrolling sideways on a phone.
 *   4. THE LINE NOT LIGHTING, or lighting the wrong colour, or staying lit after the mouse has gone.
 *   5. THE GAME NOT STARTING from the website copy. learn-and-dive/ is written by tools/copy-to-site.js in the
 *      Learn and Dive project: it must boot on its own copy of Phaser (a hung cdnjs request has held the page
 *      blank before), with no leaderboard (there is no shared database on the website, so no nickname box), and
 *      fetch nothing from claude.ai or cdnjs.
 *   6. Player-facing text with an em dash or an emoji in it (the site has neither).
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

const ROOT = __dirname;
const PAGE = fs.readFileSync(path.join(ROOT, "play.html"), "utf8");
const GAME_DIR = path.join(ROOT, "learn-and-dive");
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
const GITIGNORE = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
const VERCELIGNORE = fs.readFileSync(path.join(ROOT, ".vercelignore"), "utf8");

let pass = 0;
const failures = [];
function ok(cond, msg) { if (cond) pass++; else failures.push(msg); console.log((cond ? "PASS " : "FAIL ") + msg); }
function section(t) { console.log("\n" + t); }

/* ══════════════════════════════════════════════════════════════════════
   1. FILES, ROUTES AND THE TEXT (no browser)
   ══════════════════════════════════════════════════════════════════════ */
section("Routes and files");
const rw = VERCEL.rewrites || [], rd = VERCEL.redirects || [];
ok(rw.some(r => r.source === "/play" && r.destination === "/play.html"), "vercel.json rewrites /play to /play.html");
ok(rw.some(r => r.source === "/learn-and-dive" && r.destination === "/learn-and-dive/index.html"),
  "vercel.json serves /learn-and-dive without its last slash too");
// redirects run before rewrites: nothing may catch the bare /play first (the room links are /play/<room>)
ok(!rd.some(r => r.source === "/play" || r.source === "/play/" || r.source === "/play/:path*" || r.source === "/learn-and-dive"),
  "no redirect takes /play or /learn-and-dive somewhere else first");
const allow = l => GITIGNORE.split("\n").map(s => s.trim()).includes(l);
ok(allow("!play.html"), ".gitignore allowlists play.html");
ok(allow("!learn-and-dive/") && allow("!learn-and-dive/**"), ".gitignore allowlists the learn-and-dive folder and everything in it");
ok(allow("!test_play_chooser.js"), ".gitignore allowlists this test");
// .vercelignore drops *.json, *.md, *.txt: the game must not need any of those to run
const gameFiles = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else gameFiles.push(path.relative(GAME_DIR, f)); } })(GAME_DIR);
ok(gameFiles.length > 50, `learn-and-dive holds the game (${gameFiles.length} files)`);
ok(!gameFiles.some(f => /\.(json|md|txt|py)$/.test(f)), "no file of the game is one that .vercelignore leaves out of the deploy");
ok(!/^learn-and-dive/m.test(VERCELIGNORE), ".vercelignore does not leave the game out");

const GAME_HTML = fs.readFileSync(path.join(GAME_DIR, "index.html"), "utf8");
ok(/<base href="\/learn-and-dive\/">/.test(GAME_HTML), "the game page resolves its files from /learn-and-dive/ (base href)");
ok(/window\.GULP_SITE = true/.test(GAME_HTML), "the game page says it is the website copy (window.GULP_SITE)");
ok(/<script src="vendor\/phaser\.min\.js"><\/script>/.test(GAME_HTML) && !/cdnjs/.test(GAME_HTML), "the game loads its own Phaser, not cdnjs");
ok(!/claude:search/.test(GAME_HTML), "the claude.ai search note is not on the website copy");
ok(/^\/\*! Phaser 3\.80\.1[\s\S]{0,400}MIT License/.test(fs.readFileSync(path.join(GAME_DIR, "vendor/phaser.min.js"), "utf8").slice(0, 600)),
  "the website's phaser.min.js carries Phaser's MIT notice");
for (const src of (GAME_HTML.match(/<script src="([^"]+)"/g) || []).map(s => s.slice(13, -1)))
  ok(fs.existsSync(path.join(GAME_DIR, src)), "the game page's script is there: " + src);

section("The two doors");
const door = side => (PAGE.match(new RegExp(`<a class="door ${side}"[\\s\\S]*?</a>`)) || [""])[0];
const dive = door("dive"), cards = door("cards");
ok(/href="\/learn-and-dive\/"/.test(dive), "the left door opens Learn and Dive at /learn-and-dive/");
ok(/href="https:\/\/play\.currentsandcritters\.com\/"/.test(cards), "the right door opens the card game at play.currentsandcritters.com");
ok(PAGE.indexOf('class="door dive"') < PAGE.indexOf('class="door cards"'), "Learn and Dive comes first (left on a wide screen, on top on a phone)");
ok(/>Ages 6\+</.test(dive) && /ages 6 and up/.test(dive), "Learn and Dive says ages 6+");
ok(/>Ages 10\+</.test(cards) && /ages 10 and up/.test(cards), "the card game says ages 10+");
ok(/Learn <span>and<\/span> Dive/.test(dive) && /The Currents and Critters video game/.test(dive), "the left half is named Learn and Dive, the Currents and Critters video game");
ok(/Currents <span>and<\/span> Critters/.test(cards) && /The card game/.test(cards), "the right half is named Currents and Critters, the card game");
for (const [name, html] of [["Learn and Dive", dive], ["the card game", cards]]) {
  const pitch = ((html.match(/<p class="pitch"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "").trim();
  ok(pitch.length > 60 && pitch.length < 200, `${name} has a short description under it (${pitch.length} characters)`);
}
// every local picture the page shows is in the repo (and so in the deploy)
const locals = [...PAGE.matchAll(/(?:src|href)="(\/[^"#?]+)"/g)].map(m => m[1]).filter(u => /\.(webp|png|svg|jpg)$/.test(u));
ok(locals.length >= 9, `the page shows ${locals.length} pictures from the site`);
for (const u of locals) ok(fs.existsSync(path.join(ROOT, decodeURIComponent(u))), "on disk: " + u);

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

// The site as Vercel serves it, for the parts this page uses: files from the repo, /play and /learn-and-dive by
// the same rewrites, a folder answered by its index.html. Read-only, and nothing outside the repo.
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".m4a": "audio/mp4" };
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const hit = rw.find(r => r.source === p && !r.source.includes(":"));
    if (hit) p = hit.destination;
    let file = path.join(ROOT, p);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r(server)));
}

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); this.events = []; }
  static async open(url) {
    const ws = new WebSocket(url), c = new Cdp(ws);
    ws.addEventListener("message", ev => {
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
      if (m.id && c.waiting.has(m.id)) { const w = c.waiting.get(m.id); c.waiting.delete(m.id); w(m); }
      else if (m.method) c.events.push(m);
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
  async go(url, ready) {
    try { await this.eval("window.__leaving = true"); } catch (_) {}
    await this.send("Page.navigate", { url });
    return waitFor(() => this.eval(`!window.__leaving && document.readyState === "complete" && (${ready || "true"})`), 30000);
  }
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
      art: r(d.querySelector(".art > *")), label: d.getAttribute("aria-label"),
      glow: getComputedStyle(d, "::before").opacity };
  }
  out.images = [...document.images].map(i => ({ src: i.currentSrc.replace(location.origin, ""), ok: i.complete && i.naturalWidth > 0 }));
  out.home = r(q(".home"));
  return out;
})()`;

async function browserChecks() {
  section("In Chrome");
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const port = 9611 + (process.pid % 50) * 7;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ccplay-"));
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--no-first-run",
    "--no-default-browser-check", "--disable-extensions", "--autoplay-policy=no-user-gesture-required", `--user-data-dir=${profile}`,
    "--window-size=1440,900", `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let cdp = null;
  try {
    const target = await waitFor(async () => (JSON.parse(await get(`http://127.0.0.1:${port}/json/list`)).find(t => t.type === "page" && t.webSocketDebuggerUrl)), 25000);
    if (!target) return ok(false, "Chrome came up");
    cdp = await Cdp.open(target.webSocketDebuggerUrl);
    for (const d of ["Page", "Runtime", "Network", "Log"]) await cdp.send(d + ".enable");

    const SIZES = [["wide screen", 1440, 900, false], ["laptop", 1280, 720, false], ["phone", 390, 844, true], ["small phone", 375, 667, true]];
    for (const [label, w, h, mobile] of SIZES) {
      const sized = await cdp.size(w, h, mobile);
      ok(sized, `${label}: the window is ${w} wide`);
      cdp.events.length = 0;
      const loaded = await cdp.go(base + "/play", "document.fonts.status === 'loaded' && [...document.images].every(i => i.complete)");
      ok(!!loaded, `${label}: /play loads`);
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
      ok(/ages 6 and up/.test(D.label) && /ages 10 and up/.test(C.label), `${label}: each half's name says who it is for (read aloud)`);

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
    await cdp.go(base + "/play");
    await sleep(300);
    const calm = await cdp.eval(`(() => { const busy = document.getAnimations().filter(a => a.playState === 'running'); return busy.length; })()`);
    ok(calm === 0, "with reduced motion asked for, nothing on the page moves");
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });

    // ---------- the left door: Learn and Dive, from the website copy ----------
    section("Learn and Dive, from the website copy");
    for (const url of ["/learn-and-dive/", "/learn-and-dive"]) {
      cdp.events.length = 0;
      await cdp.size(1280, 800, false);
      await cdp.eval(`try { localStorage.clear() } catch (e) {}`);
      const up = await cdp.go(base + url, "!!window.Gulp && !!document.getElementById('play') && !document.getElementById('loading')");
      ok(!!up, `${url} boots to the title screen`);
      const t = await cdp.eval(`({ phaser: window.Phaser && Phaser.VERSION, board: window.GULP_BOARD && window.GULP_BOARD.enabled,
        nick: !!document.getElementById('nick'), nameBox: !!document.querySelector('.name-box'), canvas: !!document.querySelector('#game canvas') })`);
      ok(t.phaser === "3.80.1" && t.canvas, `${url}: Phaser ${t.phaser} from the site's own copy draws the game`);
      ok(t.board === false && !t.nick && !t.nameBox, `${url}: no leaderboard and no nickname box on the website`);
      const reqs = cdp.events.filter(e => e.method === "Network.requestWillBeSent").map(e => e.params.request.url);
      const away = reqs.filter(u => !u.startsWith(base) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u) && !u.startsWith("data:") && !u.startsWith("blob:"));
      ok(!away.length, `${url}: nothing is fetched from anywhere but this site and its fonts` + (away.length ? ": " + away.slice(0, 3).join(", ") : ""));
      const missing = cdp.events.filter(e => e.method === "Network.responseReceived" && e.params.response.status >= 400).map(e => e.params.response.url);
      ok(!missing.length, `${url}: every file it asks for is there` + (missing.length ? ": " + missing.slice(0, 3).join(", ") : ""));
    }
    // play: the sign in the water is the player's own records, and the journal has no Leaderboard tab
    await cdp.eval(`document.getElementById('play').click()`);
    const playing = await waitFor(() => cdp.eval(`!!(window.Gulp.pier() && window.Gulp.pier().board && window.Gulp.pier().mode === 'play')`), 15000);
    ok(!!playing, "Play starts the game");
    await sleep(1800);
    const sign = await cdp.eval(`(() => { const b = window.Gulp.pier().board; return { foot: b.foot.text, rows: b.rows.map(r => r.name.text + '=' + r.coins.text) }; })()`);
    ok(sign && sign.foot === "Tap to see them all" && sign.rows[0].startsWith("Coins earned=") && sign.rows.some(r => r.startsWith("Animals met=")),
      "the sign under Critter Cove shows My Records: " + (sign && sign.rows.join(", ")));
    await cdp.eval(`window.GULP_HUD.openJournal('board')`); await sleep(400);
    const j = await cdp.eval(`({ tabs: [...document.querySelectorAll('.tabs [data-t]')].map(b => b.dataset.t), on: (document.querySelector('.tabs [aria-selected="true"]') || { dataset: {} }).dataset.t || '' })`);
    ok(j && !j.tabs.includes("board") && j.on === "records", `the journal has no Leaderboard tab (${j && j.tabs.join(", ")}), and asking for it opens My Records (${j && j.on})`);
    const leaked = await cdp.eval(`/claude\\.ai|Leaderboard/.test(document.body.innerText)`);
    ok(leaked === false, "no word of claude.ai or a leaderboard anywhere on screen");
  } catch (err) {
    ok(false, "the browser run finished: " + (err && err.message));
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill("SIGKILL"); } catch (_) {}
    server.close();
    await sleep(150);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  }
}

(async () => {
  if (CHROME) await browserChecks();
  else console.log("\nSKIP the browser half: no Chrome or Chromium found.");
  console.log(`\n${pass} passed, ${failures.length} failed`);
  if (failures.length) { for (const f of failures) console.log("  FAIL " + f); process.exit(1); }
})();
