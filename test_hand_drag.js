#!/usr/bin/env node
/* Cards moved by a finger on the thumb dock, and the Pool that must never go,
 * in a real game against bots on a real multiplayer_server.py, in every
 * browser engine: Safari's WebKit (every browser on an iPhone or an iPad),
 * Chrome's Chromium, and Firefox's Gecko.
 *
 * WHY (2026-12-29): "make sure you can move all the cards in your hand for
 * the mobile version it does work but there is a line so you gotta pull it
 * up make sure you can just drag it to a spot and it will click in also the
 * pool still turns invisible ... make sure this never happens ... also make
 * when you get an avatar in the game when you are on mobile the option to
 * equip it or just acknowledge it goes off the screen".
 *
 * 1. In the hand, a card goes to the place under the finger, any place from
 *    first to last, the others sliding apart to show it (R1 to R4). A touch
 *    no longer lifts the card under the finger the way a mouse's hover does,
 *    which floated it up and away from where a drop counted ("the line").
 *    And a finger drags the CARD now: every <img> is draggable by default,
 *    so the drag used to begin on the card's picture and the hand's own
 *    handling never saw it.
 * 2. On the reef, a card let go anywhere over an Ocean it may go on is
 *    played on the nearest spot there the rules allow (D1), not only on the
 *    small + spot itself (D2); one let go on an Ocean it can't go on says why
 *    (W1, W2, and W3 for an Ocean card let go on an Ocean); on open water
 *    nothing happens and it goes home. An Ocean card goes onto the open
 *    water (O1, O2). Off the hand and off the reef, what is under the finger
 *    still hears the drag, so the Pool lights up for a discard (P1).
 * 3. The Pool is on screen and uncovered after every one of those: with a
 *    card picked up (its panel stands beside the rail now, not where the Pool
 *    goes), while paying, after a payment the turn moved on without (S1),
 *    and after Undo.
 * 4. A new animal's popup is whole on the dock with both answers in reach
 *    (U1); test_unlock_popup_fits.js tries it on 21 screens.
 *
 * Run:  node test_hand_drag.js                  (all three engines side by side, ~7 min)
 *       node test_hand_drag.js webkit           (only that one)
 *       node test_hand_drag.js --one-at-a-time  (one engine after another)
 *       SHOTS=/some/folder node test_hand_drag.js  (and keep screenshots)
 *
 * Needs python3 and Playwright's browsers, found the way
 * test_dock_every_browser.js finds them; an engine that is not installed is
 * named and SKIPPED.
 */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net");
const { spawn } = require("child_process");
const ROOT = process.env.CC_ROOT || "/Users/timmyhoney1/cc-touch-inspect", CLIENT = path.join(ROOT, "multiplayer/client");
const ARGS = process.argv.slice(2);
const ONLY = ARGS.filter(a => /^(webkit|chromium|firefox)$/.test(a));
const SERIAL = ARGS.includes("--one-at-a-time");

// ── Find Playwright and its browsers ──────────────────────────────────────
const CACHE = process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== "0"
  ? process.env.PLAYWRIGHT_BROWSERS_PATH
  : path.join(os.homedir(), process.platform === "darwin" ? "Library/Caches/ms-playwright" : ".cache/ms-playwright");
function findEngines() {
  const cands = [];
  if (process.env.PLAYWRIGHT_CORE) cands.push(process.env.PLAYWRIGHT_CORE);
  try { cands.push(path.dirname(require.resolve("playwright-core/package.json", { paths: [ROOT] }))); } catch (_) {}
  const npx = path.join(os.homedir(), ".npm", "_npx");
  try { fs.readdirSync(npx).forEach(d => cands.push(path.join(npx, d, "node_modules", "playwright-core"))); } catch (_) {}
  const has = d => fs.existsSync(path.join(CACHE, d, "INSTALLATION_COMPLETE"));
  const best = {}, newer = (a, b) => a.localeCompare(b, undefined, { numeric: true }) > 0;
  for (const dir of cands) {
    let version, rev;
    try {
      version = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
      const list = JSON.parse(fs.readFileSync(path.join(dir, "browsers.json"), "utf8")).browsers;
      rev = name => (list.find(b => b.name === name) || {}).revision;
    } catch (_) { continue; }
    const found = {
      webkit: has("webkit-" + rev("webkit")) ? {} : null,
      // Headless Chromium is the headless shell; the full build will do too.
      chromium: has("chromium_headless_shell-" + rev("chromium-headless-shell")) ? {} : has("chromium-" + rev("chromium")) ? { channel: "chromium" } : null,
      firefox: has("firefox-" + rev("firefox")) ? {} : null,
    };
    for (const e of Object.keys(found)) {
      if (found[e] && (!best[e] || newer(version, best[e].version))) best[e] = { dir, version, launch: found[e] };
    }
  }
  return best;
}

// ── The devices ───────────────────────────────────────────────────────────
// An iPhone 16 Pro Max is 956x440pt sideways; Safari keeps the page between
// the two 62pt notch margins (832 wide) and under its bar, and Chrome on an
// iPhone keeps it shorter still (IMG_5921: about 832x310). An iPad's Safari
// asks for the desktop site, so it says Macintosh and only its touch points
// give it away.
const UA = {
  iPhoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  iPhoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.108 Mobile/15E148 Safari/604.1",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
  androidPhoneChrome: "Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
  androidTabletChrome: "Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
  androidFirefox: "Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0",
  windowsFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0",
};
const DEVICES = [
  { engine: "webkit", name: "iPhone 16 Pro Max, Safari", viewport: { width: 832, height: 356 }, screen: { width: 956, height: 440 }, dpr: 3, ua: UA.iPhoneSafari, mobile: true, touch: true, ios: true, bots: 3 },
  { engine: "webkit", name: "iPad Air, Safari", viewport: { width: 1180, height: 770 }, screen: { width: 1180, height: 820 }, dpr: 2, ua: UA.macSafari, touch: true, touchPoints: 5, ios: true, bots: 3 },
  { engine: "chromium", name: "Android phone, Chrome", viewport: { width: 780, height: 304 }, screen: { width: 780, height: 360 }, dpr: 3, ua: UA.androidPhoneChrome, mobile: true, touch: true, bots: 3 },
  { engine: "firefox", name: "Android phone, Firefox", viewport: { width: 780, height: 304 }, screen: { width: 780, height: 360 }, dpr: 3, ua: UA.androidFirefox, touch: true, bots: 3 },
];
// Not the page's fault: the local game server sends the theme song without
// the header a second port needs, and the browser says so.
const NOISE = /access control checks|theme-song|CORS/i;

// ── Plumbing ──────────────────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms, every = 250) { const t = Date.now() + ms; while (Date.now() < t) { try { const v = await fn(); if (v) return v; } catch (_) {} await sleep(every); } return null; }
const get = u => new Promise((ok, no) => { const q = http.get(u, s => { let b = ""; s.on("data", d => b += d); s.on("end", () => ok(b)); }); q.on("error", no); q.setTimeout(4000, () => q.destroy(new Error("timeout"))); });
const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.on("error", no); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".woff2": "font/woff2" };
const APP = fs.readFileSync(path.join(CLIENT, "js/preview-app.js"), "utf8");
const SHOTS = process.env.SHOTS || "";
const HTML = fs.readFileSync(path.join(CLIENT, "preview.html"), "utf8");
const live = new Set();   // servers to stop however the run ends
process.on("exit", () => live.forEach(f => { try { f(); } catch (_) {} }));
["SIGINT", "SIGTERM", "SIGALRM"].forEach(g => process.on(g, () => process.exit(1)));
setTimeout(() => { console.log("\n  ✗ FAIL: the whole run took over 40 minutes"); process.exit(1); }, 40 * 60 * 1000).unref();

// A real game server with its own empty state, and the client served from
// this checkout, pointed at it.
async function servers() {
  const GAME = await freePort();
  const state = fs.mkdtempSync(path.join(os.tmpdir(), "cc-hand-drag-"));
  const server = spawn("python3", [path.join(ROOT, "multiplayer_server.py"), "--port", String(GAME)], { cwd: ROOT, stdio: "ignore",
    env: Object.assign({}, process.env, { FISH_ROOM_STATE_DIR: state, FISH_GAMES_HISTORY_DIR: state, FISH_COMPETITIVE_GAMES_DIR: state, FISH_STATS_PATH: path.join(state, "s.json") }) });
  const MEM = {
    // Pointed at the local server, and with the animation tracker in reach,
    // so a press that went nowhere can say whether an animation swallowed it.
    "_t_app.js": APP.replace(/window\.__FISH_API_BASE__\s*=\s*"[^"]*";/, `window.__FISH_API_BASE__ = "http://127.0.0.1:${GAME}";`)
      .replace("const _pvAnim = (function () {", "const _pvAnim = window.__ccAnimForTests = (function () {"),
    "_t_page.html": HTML.replace(/\/js\/preview-app\.js\?[^"]*/g, "/_t_app.js"),
  };
  const web = http.createServer((q, s) => {
    const rel = decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "");
    if (MEM[rel]) { s.writeHead(200, { "Content-Type": MIME[path.extname(rel)] }); s.end(MEM[rel]); return; }
    const base = /^(horizontal|vertical|oceans)_cards\//.test(rel) ? ROOT : CLIENT, f = path.join(base, rel);
    if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
    s.writeHead(200, { "Content-Type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream" }); fs.createReadStream(f).pipe(s);
  });
  await new Promise(r => web.listen(0, "127.0.0.1", r));
  const stop = () => { try { server.kill("SIGTERM"); } catch (_) {} try { web.close(); } catch (_) {} try { fs.rmSync(state, { recursive: true, force: true }); } catch (_) {} };
  live.add(stop);
  const up = await waitFor(async () => /"ok"\s*:\s*true/.test(await get(`http://127.0.0.1:${GAME}/api/health`)), 60000);
  return { up: !!up, url: `http://127.0.0.1:${web.address().port}/_t_page.html?game_window=1`, stop: () => { live.delete(stop); stop(); } };
}

// Read off the page. grid() taps every point of a control, as far as the
// page can tell: what does a finger there reach? It keeps to the part of the
// control its scrolling parents show, and away from its rounded corners.
const HELP = `window.__t = {
  pay(){ return window.__ccGetPayload && window.__ccGetPayload(); },
  me(){ var p=this.pay(); return p && p.state && (p.state.players||[]).find(function(x){ return x.index===p.viewer.seat_index; }); },
  myTurn(){ var p=this.pay(); return !!(p && p.viewer && p.viewer.can_act) && !(window.__ccPendingPay && window.__ccPendingPay()); },
  acts(){ return (window.__ccLegalActions && window.__ccLegalActions()) || []; },
  hand(){ return ((this.me()||{}).hand||[]).map(function(e){ return Number(e.entry_uid); }); },
  pool(){ return document.querySelectorAll("#pv-pool-wrap .pv-pool-card").length; },
  away(){ var b=document.getElementById("pv-surf-btn"); return !!b && /back/i.test(b.textContent||""); },
  why(){ var a=window.__ccAnimForTests; return { busy: a ? a.isBusy() : null, toasts: Array.from(document.querySelectorAll("#pv-toasts .pv-toast")).map(function(t){ return t.textContent; }), myTurn: this.myTurn(), acts: this.acts().map(function(x){ return x.kind + (x.draw_from_pool ? ":pool" : ""); }).slice(0, 6) }; },
  vis(e){ if(!e) return false; var cs=getComputedStyle(e), b=e.getBoundingClientRect(); return cs.display!=="none" && cs.visibility!=="hidden" && +cs.opacity>0 && b.width>0 && b.height>0; },
  mid(sel){ var e=document.querySelector(sel); if(!this.vis(e)) return null; var b=e.getBoundingClientRect(); return [Math.round(b.left+b.width/2), Math.round(b.top+b.height/2)]; },
  box(sel){ var e=document.querySelector(sel); if(!this.vis(e)) return null; var b=e.getBoundingClientRect(); return [b.left,b.top,b.width,b.height]; },
  calm(){ var b=document.getElementById("pv-turn-banner"), r=b&&b.getBoundingClientRect(); return r&&r.width ? [Math.round(r.left+r.width/2), Math.round(r.top+r.height/2)] : [Math.round(innerWidth/2), 12]; },
  grid(sel){ var out=[], self=this; document.querySelectorAll(sel).forEach(function(e){ if(!self.vis(e)) return;
      var b0=e.getBoundingClientRect(), L=b0.left, T=b0.top, R=b0.right, B=b0.bottom;
      for (var a=e.parentElement; a && a!==document.documentElement; a=a.parentElement){ var cs=getComputedStyle(a); if (cs.overflowX!=="visible"||cs.overflowY!=="visible"){ var ar=a.getBoundingClientRect(); L=Math.max(L,ar.left); T=Math.max(T,ar.top); R=Math.min(R,ar.right); B=Math.min(B,ar.bottom); } }
      var w=R-L, h=B-T; if(w<8||h<8) return;
      var nx=9, ny=5, ok=0, n=0, bad={}, rad=Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius)||0, h/2), ix=Math.max(4, Math.min(rad*0.35, w/4));
      for (var i=0;i<nx;i++) for (var j=0;j<ny;j++){ if ((i===0||i===nx-1)&&(j===0||j===ny-1)) continue;
        var x=L+ix+(w-2*ix)*i/(nx-1), y=T+4+(h-8)*j/(ny-1); if (x<0||y<0||x>=innerWidth||y>=innerHeight) continue; n++;
        var hit=document.elementFromPoint(x,y); if(hit&&(hit===e||e.contains(hit))) ok++; else { var k=hit?(hit.id?"#"+hit.id:(typeof hit.className==="string"&&hit.className?"."+hit.className.split(" ")[0]:hit.tagName)):"null"; bad[k]=(bad[k]||0)+1; } }
      out.push({ el: e.id ? "#"+e.id : (typeof e.className==="string" && e.className ? "."+e.className.trim().split(/\\s+/).join(".") : e.tagName), r:[L,T,R,B].map(Math.round), pct: n ? Math.round(100*ok/n) : -1, bad: bad }); });
    return out; },
};`;

// ── One device, one game ──────────────────────────────────────────────────
async function play(browser, D) {
  const out = { lines: [], pass: 0, fail: 0 };
  const check = (name, ok, detail) => { if (ok) { out.pass++; out.lines.push("  ✓ " + name); } else { out.fail++; out.lines.push("  ✗ FAIL: " + name + (detail !== undefined ? "  → " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600) : "")); } };
  const note = s => out.lines.push("  · " + s);
  out.lines.push(`\n${D.name}  (${D.engine}, ${D.viewport.width}x${D.viewport.height}, ${D.touch ? "touch" : "mouse"}, ${D.bots} bots)`);
  const srv = await servers();
  check("the game server came up", srv.up);
  if (!srv.up) { srv.stop(); return out; }
  const opts = { viewport: D.viewport, screen: D.screen, deviceScaleFactor: D.dpr, hasTouch: !!D.touch, userAgent: D.ua };
  if (D.engine !== "firefox") opts.isMobile = !!D.mobile;   // Firefox has no mobile mode to ask for
  const ctx = await browser.newContext(opts);
  if (D.touchPoints) await ctx.addInitScript(n => { try { Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get() { return n; } }); } catch (_) {} }, D.touchPoints);
  // Every value the viewport meta takes, and whether the dock was on then.
  await ctx.addInitScript(() => {
    window.__metaLog = [];
    const log = () => { const m = document.querySelector('meta[name="viewport"]'), c = m && m.getAttribute("content");
      if (c !== window.__metaLast) { window.__metaLast = c; window.__metaLog.push([c, document.documentElement.classList.contains("cc-td")]); } };
    new MutationObserver(log).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["content", "class"] });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", e => { const m = String(e && e.message || e); if (!NOISE.test(m)) errs.push(m); });
  const ev = x => page.evaluate(x);
  const T = async () => { await ev(HELP); };
  // A press the way this device makes one. One on something not on screen
  // is skipped (the check that needed it fails on its own), so one broken
  // step does not hide the rest.
  const press = async (xy, wait = 420) => {
    if (!xy) return false;
    if (D.touch) await page.touchscreen.tap(xy[0], xy[1]);
    else { await page.mouse.move(xy[0], xy[1], { steps: 3 }); await page.mouse.click(xy[0], xy[1]); }
    await sleep(wait); return true;
  };
  const myTurn = () => waitFor(async () => { await T(); return ev("window.__t.myTurn()"); }, 180000);
  // The end-of-turn discard down to ten, if the draws went over: through the
  // game's own moves, one card at a time, as a bot would.
  const settle = async () => {
    for (let k = 0; k < 14; k++) {
      await T();
      const i = await ev(`window.__t.acts().findIndex(function(a){ return a.kind==="discard_to_pool"; })`);
      if (i < 0) return k;
      await ev(`window.__ccApplyAction(${i})`); await sleep(700);
    }
    return 14;
  };
  // The first screens, pressed by hand the way a player gets to a table:
  // scrolled to (as a player would), then the button pressed where it is
  // drawn. Whether the press landed on the button itself is checked; if it
  // did not take, the step is done for the player so the rest still runs.
  const spot = sel => ev(`(function(){ var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null;
    try { e.scrollIntoView({ block: "center", inline: "nearest" }); } catch (_) {}
    var b=e.getBoundingClientRect(), cs=getComputedStyle(e); if (cs.display==="none"||cs.visibility==="hidden"||b.width<1||b.height<1) return null;
    var x=Math.round(b.left+b.width/2), y=Math.round(b.top+b.height/2), h=document.elementFromPoint(x,y);
    return { x: x, y: y, on: !!h && (h===e || e.contains(h)), hit: h ? (h.id ? "#"+h.id : h.tagName+"."+String(h.className).split(" ")[0]) : null }; })()`);
  const byHand = async (sel, label, done, fallback, ms = 8000) => {
    const s = await spot(sel); await sleep(250);
    const s2 = await spot(sel);   // where it settled after scrolling
    if (s2) await press([s2.x, s2.y], 300);
    const ok = s2 ? await waitFor(done, ms, 200) : null;
    check(label, !!ok && !!s2 && s2.on, { at: s2 || s, took: !!ok });
    if (!ok && fallback) { await ev(fallback); return !!(await waitFor(done, ms, 200)); }
    return !!ok;
  };
  const shown = sel => ev(`(function(){ var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; var b=e.getBoundingClientRect(), cs=getComputedStyle(e); return b.width>0 && b.height>0 && cs.display!=="none" && cs.visibility!=="hidden" && !e.disabled; })()`);
  const inLobby = () => ev(`(function(){ var l=document.querySelector("#auth-stats-lobby"); return !!l && l.classList.contains("visible"); })()`);
  // A draw that would take the hand over ten asks first (Hand Over 10).
  // Answered by hand, the way a player would: Draw Anyway.
  const over10 = async () => {
    const asked = await waitFor(() => ev(`document.getElementById("draw-warn-modal").classList.contains("open")`), 1200, 100);
    if (!asked) return false;
    await byHand("#draw-warn-confirm", "Hand Over 10 asks first, and its Draw Anyway answers the first press",
      () => ev(`!document.getElementById("draw-warn-modal").classList.contains("open")`), `document.getElementById("draw-warn-confirm").click()`, 4000);
    return true;
  };
  try {
    // A guest, a table of bots, my turn.
    let ready = false;
    for (let i = 0; i < 2 && !ready; i++) {
      // A load that runs past a minute (four games at once on one machine)
      // is tried again, not counted against the page.
      await page.goto(srv.url, { waitUntil: "load", timeout: 60000 }).catch(e => note("a load ran past a minute: " + String(e && e.message || e).split("\n")[0]));
      await sleep(2500);
      ready = await waitFor(async () => { await ev(`(function(){ var sp=document.querySelector("#cc-fs-splash"); if(sp) sp.style.display="none"; })()`); return (await inLobby()) || (await shown("#auth-guest-btn")) || (await shown("#auth-guest-go-btn")); }, 45000, 1000);
    }
    check("the page loads to its sign-in", !!ready);
    if (!ready) return out;
    if (!(await inLobby())) {
      if (await shown("#auth-guest-btn")) await byHand("#auth-guest-btn", "Play as a guest answers the first press", () => shown("#auth-guest-go-btn"), `document.getElementById("auth-guest-btn").click()`);
      const nick = await spot("#auth-guest-nick");
      if (nick) { await press([nick.x, nick.y], 300); await page.keyboard.type("Tester", { delay: 30 }); await sleep(300); }
      const typed = await ev(`(document.getElementById("auth-guest-nick")||{}).value`);
      check("the name box takes typing", typed === "Tester", typed);
      if (typed !== "Tester") await ev(`(function(){ var n=document.getElementById("auth-guest-nick"); n.value="Tester"; n.dispatchEvent(new Event("input",{bubbles:true})); })()`);
      await byHand("#auth-guest-go-btn", "Dive In answers the first press", inLobby, `document.getElementById("auth-guest-go-btn").click()`, 20000);
    }
    const lobby = await waitFor(inLobby, 20000, 500);
    check("reached the lobby as a guest", !!lobby);
    if (!lobby) return out;
    await sleep(1200);
    const set = (id, v) => ev(`(function(){var e=document.getElementById("${id}"); e.value="${v}"; e.dispatchEvent(new Event("input",{bubbles:true})); e.dispatchEvent(new Event("change",{bubbles:true}));})()`);
    await byHand("#stats-create-btn", "Create Game answers the first press", () => shown("#nc-create-btn"), `document.getElementById("stats-create-btn").click()`);
    await sleep(500);
    await set("nc-total", 1); await set("nc-ai", D.bots);
    await byHand("#nc-create-btn", "the new game's Create answers the first press", () => shown("#wr-start-btn"), `document.getElementById("nc-create-btn").click()`, 20000);
    await sleep(800);
    await byHand("#wr-start-btn", "Start Game answers the first press", () => ev(`(function(){ var g=document.getElementById("pv-game"), w=document.getElementById("pv-waiting-room");
      return !!g && getComputedStyle(g).display!=="none" && !(w && w.classList.contains("open")); })()`), `document.getElementById("wr-start-btn").click()`, 20000);
    await sleep(1500);
    await T(); await ev(`(function(){ var b=document.querySelector('.ai-speed-btn[data-speed="fast"]'); if(b) b.click(); })()`);
    const first = await myTurn();
    check("the game starts and my turn comes", !!first);
    if (!first) return out;
    await sleep(1500);
    const dialogs = []; page.on("dialog", async d => { dialogs.push(d.type() + ": " + d.message()); await d.accept().catch(() => {}); });
    await (async () => {
      const tag = D.name.replace(/[^a-z0-9]+/gi, "_");
      const shot = async (n) => { if (!SHOTS) return; try { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${tag}__${n}.png`), scale: "css" }); } catch (_) {} };
      const calm0 = await ev("window.__t.calm()");
      if (D.touch) await press(calm0);
      check("held sideways on touch, the table is the dock", !!(await waitFor(() => ev(`document.documentElement.classList.contains("cc-td")`), 5000)));
      await sleep(800);

      // ── A finger ──
      // Chromium: real touches, through the browser's own input (CDP). Safari's
      // WebKit and Firefox: touch events made in the page and sent where a
      // finger would land (WebKit only has the old document.createTouch).
      const cdp = D.engine === "chromium" ? await page.context().newCDPSession(page) : null;
      await ev(`(function(){ window.__synT = null; window.__syn = function(type, x, y){
        var tgt = type === "touchstart" ? document.elementFromPoint(x, y) : window.__synT;
        if (type === "touchstart") window.__synT = tgt;
        if (!tgt) return "no target";
        var t, changed, live;
        try {
          t = new Touch({ identifier: 7, target: tgt, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY, screenX: x, screenY: y, radiusX: 6, radiusY: 6, force: 1 });
          changed = [t]; live = type === "touchend" ? [] : [t];
        } catch (_) {
          t = document.createTouch(window, tgt, 7, x + scrollX, y + scrollY, x, y);
          changed = document.createTouchList(t); live = type === "touchend" ? document.createTouchList() : document.createTouchList(t);
        }
        var e = new TouchEvent(type, { touches: live, targetTouches: live, changedTouches: changed, bubbles: true, cancelable: true });
        tgt.dispatchEvent(e);
        return e.defaultPrevented ? "prevented" : "ok";
      }; })()`);
      const touch = async (type, x, y) => {
        if (cdp) { await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }] }); return "cdp"; }
        return ev(`window.__syn(${JSON.stringify(type.toLowerCase())}, ${x}, ${y})`);
      };
      // What the page shows with the finger still down, just before it lifts.
      const MID = `(function(){
        var lit = document.querySelector(".pv-lane-slot.drag-over"), hub = document.querySelector(".cc-drop-here");
        var cards = Array.from(document.querySelectorAll("#pv-hand .pv-hand-card")), moved = cards.filter(function(c){ return /translateX\\((?!0px)/.test(c.style.transform || ""); }).length;
        return { ghost: !!document.querySelector(".cc-touch-ghost"), glow: document.querySelectorAll(".cc-drop-ok").length, dim: document.querySelectorAll(".cc-drop-dim").length,
          lit: !!lit, here: hub ? (hub.dataset.oceanUid || hub.id) : null, shifted: moved, lifted: !!document.querySelector(".cc-hand-lift") };
      })()`;
      // Down at `from`, along (through `via`, if given) to `to`, and up.
      const drag = async (from, to, opts = {}) => {
        const steps = opts.steps || 18, via = opts.via || null, pts = [];
        for (let i = 1; i <= steps; i++) {
          const f = i / steps;
          if (via) {
            const a = f < 0.5 ? from : via, b = f < 0.5 ? via : to, g = f < 0.5 ? f * 2 : (f - 0.5) * 2;
            pts.push([Math.round(a[0] + (b[0] - a[0]) * g), Math.round(a[1] + (b[1] - a[1]) * g)]);
          } else pts.push([Math.round(from[0] + (to[0] - from[0]) * f), Math.round(from[1] + (to[1] - from[1]) * f)]);
        }
        await touch("touchStart", from[0], from[1]);
        await sleep(60);
        let mid = null;
        for (let i = 0; i < pts.length; i++) {
          await touch("touchMove", pts[i][0], pts[i][1]);
          await sleep(16);
          if (i === pts.length - 1) { await sleep(120); mid = await ev(MID); if (opts.midShot) await shot(opts.midShot); }
        }
        await touch("touchEnd", to[0], to[1]);
        await sleep(900);
        return mid;
      };

      // ── What is on the table ──
      // A hand card's x is the middle of the part of it a finger can reach
      // (the fan overlaps them); cx is the middle of its box.
      const HAND = `(function(){
        return Array.from(document.querySelectorAll("#pv-hand .pv-hand-card")).map(function(c){
          var r = c.getBoundingClientRect(), y = Math.round(r.top + r.height * 0.55), xs = [];
          for (var x = Math.ceil(r.left); x < r.right; x += 2) { var h = document.elementFromPoint(x, y); if (h && h.closest && h.closest(".pv-hand-card") === c) xs.push(x); }
          return { uid: Number(c.dataset.entryUid), x: xs.length ? xs[Math.floor(xs.length / 2)] : null, y: y, cx: Math.round(r.left + r.width / 2), r: [r.left, r.top, r.right, r.bottom].map(Math.round) };
        });
      })()`;
      const BOARD = `(function(){ return Array.from(document.querySelectorAll("#pv-my-board .pv-ocean-hub")).map(function(h){ var r=h.getBoundingClientRect();
        var slots = Array.from(h.querySelectorAll(":scope > [class^='pv-lane-'] > .pv-lane-slot")).map(function(s){ var b=s.getBoundingClientRect(); return { pl: s.classList.contains("playable"), dir: s.parentElement.className.replace("pv-lane-","").split(" ")[0], r:[b.left,b.top,b.width,b.height].map(Math.round) }; });
        var f=h.querySelector(".pv-ocean-face"), fr=f&&f.getBoundingClientRect();
        return { uid: Number(h.dataset.oceanUid), r:[r.left,r.top,r.width,r.height].map(Math.round), face: fr ? [fr.left,fr.top,fr.width,fr.height].map(Math.round) : null, slots: slots }; }); })()`;
      // The Pool: shown, every card the server says it has in it showing,
      // the middle of it answering a finger (nothing stands over it), and
      // neither the picked card's panel nor the pay band on top of it.
      const POOL = `(function(){
        var g = function(e){ if(!e) return null; var s=getComputedStyle(e), r=e.getBoundingClientRect(); return { d:s.display, v:s.visibility, o:s.opacity, r:[r.left,r.top,r.width,r.height].map(Math.round) }; };
        var strip = document.getElementById("pv-center-strip"), w = document.getElementById("pv-pool-wrap");
        var cards = w ? Array.from(w.querySelectorAll(".pv-pool-card")).map(function(c){ return getComputedStyle(c).opacity; }) : null;
        var p = window.__ccGetPayload && window.__ccGetPayload(), st = p && p.state;
        var hit = null;
        if (strip) { var b = strip.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, 60); var e = document.elementFromPoint(x, y); hit = !!e && strip.contains(e); }
        var bar = document.getElementById("td-cardbar"), band = document.getElementById("pv-payment-mode-bar");
        return { strip: g(strip), wrap: g(w), cards: cards, hit: hit, srvPool: st && Array.isArray(st.pool) ? st.pool.length : null,
          held: document.documentElement.className.split(/\\s+/).filter(function(c){ return /^td-st-|^td-side$/.test(c); }),
          bar: g(bar), band: g(band), pend: !!(window.__ccPendingPay && window.__ccPendingPay()), st: window.__ccThumb ? window.__ccThumb.state().kind : null };
      })()`;
      const pool = async () => { await T(); return ev(POOL); };
      const overlap = (a, b) => !!a && !!b && a[2] > 0 && b[2] > 0 && Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])) > 4;
      const poolOk = (s) => !!s && !!s.strip && s.strip.v === "visible" && s.strip.d !== "none" && s.strip.o !== "0" && s.hit === true && !!s.wrap && s.wrap.r[2] > 0 && s.wrap.r[3] > 0
        && (s.srvPool === 0 || (!!s.cards && s.cards.length === s.srvPool && s.cards.every(o => o !== "0")))
        && !overlap(s.strip.r, s.bar && s.bar.d !== "none" && s.bar.v !== "hidden" ? s.bar.r : null)
        && !overlap(s.strip.r, s.band && s.band.d !== "none" ? s.band.r : null);
      // A card on its way into the Pool fades in over a moment: give it that.
      const POOLCHECK = async (label) => { let s = await pool(); for (let k = 0; k < 16 && !poolOk(s); k++) { await sleep(250); s = await pool(); } check("the Pool is on screen and uncovered: " + label, poolOk(s), s); return s; };
      const toasts = () => ev(`Array.from(document.querySelectorAll("#pv-toasts .pv-toast")).map(function(t){ return t.textContent.trim(); }).slice(-3)`);
      const order = async () => (await ev(HAND)).map(c => c.uid);
      const handCount = async () => { await T(); return ev("(window.__t.me()||{}).hand_count"); };
      const paying = () => ev("!!(window.__ccPendingPay && window.__ccPendingPay())");
      const stray = () => ev(`[document.querySelectorAll(".cc-drop-ok,.cc-drop-dim,.cc-drop-here").length, document.querySelectorAll(".cc-hand-lift").length, document.querySelectorAll(".cc-touch-ghost").length, document.querySelectorAll(".pv-lane-slot.drag-over").length]`);
      const clean = async (label) => { await sleep(300); const s = await stray(); check("nothing left lit, lifted or flying after " + label, s.every(n => n === 0), s); };
      const cheapest = (pred) => ev(`(function(){ var a=window.__t.acts(), best=null; for (var i=0;i<a.length;i++){ var x=a[i]; if (!(${pred})(x)) continue; var c=Number(x.cost_to_pay||0); if (!best || c < best.cost) best={ i:i, kind:x.kind, card:Number(x.card_uid), face:Number(x.face_uid!=null?x.face_uid:x.card_uid), ocean: x.ocean_uid!=null?Number(x.ocean_uid):null, dir: String(x.face_direction||"").toLowerCase(), cost:c }; } return best; })()`);
      // Pay the way a player does on the dock: tap cards until the big button
      // can pay. Each tap aims at the middle of the part of a card a finger can
      // reach (a tilted card's box takes in its neighbour's corner), and never
      // at the card being played: a tap on that one opens it to read.
      const zoomOpen = () => ev(`document.getElementById("pv-zoom-modal").classList.contains("open")`);
      const payUp = async (skip) => {
        for (let k = 0; k < 10 && (await paying()); k++) {
          const ready = await ev(`(function(){ var b=document.getElementById("pv-payment-confirm-btn"); return !!b && !b.disabled; })()`);
          if (ready) { await press(await ev("window.__t.mid('#td-big')"), 1200); continue; }
          const c = await ev(`(function(){ var cs=document.querySelectorAll('#pv-hand .pv-hand-card');
            for (var i=0;i<cs.length;i++){ var c=cs[i]; if (Number(c.dataset.entryUid)===${skip} || c.classList.contains('pay-selected')) continue;
              var r=c.getBoundingClientRect(), y=Math.round(r.top+r.height*0.55), xs=[];
              for (var x=Math.ceil(r.left); x<r.right; x+=2) { var h=document.elementFromPoint(x,y); if (h && h.closest && h.closest(".pv-hand-card")===c) xs.push(x); }
              if (xs.length) return [xs[Math.floor(xs.length/2)], y]; }
            return null; })()`);
          if (c) await press(c, 500); else break;
          if (await zoomOpen()) {
            check("paying, a tap on a card pays with it rather than opening a card", false, { at: c });
            await ev(`(function(){ var b=window.__ccTDBridge; if (b && b.closeZoom) b.closeZoom(); })()`); await sleep(400);
          }
        }
        await sleep(1000);
      };
      const drawTwo = async () => { for (let k = 0; k < 2; k++) { await press(await ev("window.__t.mid('#pv-draw-deck')"), 900); await over10(); await sleep(500); } };
      const nextTurn = async () => { const ok = await myTurn(); await sleep(1500); await T(); return ok; };
      const faceMid = (hub) => hub && hub.face ? [hub.face[0] + hub.face[2] / 2, hub.face[1] + hub.face[3] / 2].map(Math.round) : null;
      const slotMid = (s) => [s.r[0] + s.r[2] / 2, s.r[1] + s.r[3] / 2].map(Math.round);
      const openWater = () => ev(`(function(){ var z=document.getElementById("pv-ocean-drop-zone"); if(!z) return null; var r=z.getBoundingClientRect(); return r.width ? [Math.round(r.left+r.width/2), Math.round(r.top+r.height/2)] : null; })()`);
      // An Ocean card dragged out onto the open water ("Add another Ocean").
      const oceanByDrag = async (label) => {
        const oc = await cheapest("function(x){ return x.kind==='play_ocean'; }");
        if (!oc) return false;
        const card = (await ev(HAND)).find(c => c.uid === oc.card), zone = await openWater();
        if (!card || !card.x || !zone) { note(label + " skipped: " + JSON.stringify({ card, zone })); return false; }
        const n0 = (await ev(BOARD)).length;
        const m = await drag([card.x, card.y], zone, { midShot: label.replace(/\W+/g, "_") + "_mid" });
        check(label + ": dragging an Ocean, the open water glows to take it", !!m && m.glow >= 1 && m.ghost, m);
        if (await paying()) await POOLCHECK(label + " while paying");
        await payUp(oc.card);
        const more = await waitFor(async () => ((await ev(BOARD)).length > n0 ? true : null), 6000, 250);
        check(label + ": an Ocean let go over the open water is played there", !!more, { before: n0, now: (await ev(BOARD)).length, toasts: await toasts() });
        await clean(label);
        return !!more;
      };
      // An animal let go on its + spot, the way it always worked.
      let plusDone = false;
      const plusSpot = async (label) => {
        const an = await cheapest("function(x){ return x.kind==='play_to_ocean'; }");
        if (!an) return false;
        const card = (await ev(HAND)).find(c => c.uid === an.card), hub = (await ev(BOARD)).find(b => b.uid === an.ocean);
        const slot = hub && (hub.slots.find(s => s.dir === an.dir && s.pl) || hub.slots.find(s => s.pl));
        if (!card || !card.x || !slot) { note(label + " skipped " + JSON.stringify({ card, slot })); return false; }
        const n0 = await handCount();
        const m = await drag([card.x, card.y], slotMid(slot), { midShot: label.replace(/\W+/g, "_") + "_mid" });
        check(label + ": on the + spot, the spot lights", !!m && m.lit, m);
        await payUp(an.card);
        const played = await waitFor(async () => { const n = await handCount(); return n != null && n < n0 ? n : null; }, 8000, 250);
        check(label + ": let go on the + spot, the card is played", !!played, { n0, now: await handCount(), toasts: await toasts() });
        await clean(label);
        await POOLCHECK("after " + label);
        plusDone = true;
        return !!played;
      };

      // ═══ Turn 1: an Ocean, dragged onto the open water ═══
      await POOLCHECK("at the start");
      await T();
      if (!(await oceanByDrag("O1"))) { note("O1: no Ocean to play on turn 1; drawing"); await drawTwo(); await settle(); }
      await POOLCHECK("after turn 1");

      // ═══ Turn 2: cards moved about the hand; one let go over an Ocean ═══
      let keep = null;
      if (await nextTurn()) {
        await POOLCHECK("at the start of turn 2");
        await shot("t2_start");
        const h0 = await ev(HAND);
        if (h0.length >= 4) {
          const n0 = await handCount();
          // R1: the first card to the second place, one to the right. (Before,
          // a card dropped only in front of the card it was let go on, so one
          // place to the right put it back where it was.)
          let o = await order(), h = await ev(HAND);
          let m = await drag([h[0].x, h[0].y], [h[1].cx, h[1].y], { midShot: "t2_r1_mid" });
          const o1 = await order();
          check("R1: dragged one place right, the card drops into that place", o1[1] === o[0] && o1.length === o.length, { o, o1, m });
          check("R1: while it moves, the other cards slide apart to show the place", !!m && m.ghost && m.shifted >= 1 && m.lifted, m);
          await POOLCHECK("R1"); await clean("R1");
          // R2: past the last card: it goes last (out of reach before).
          o = o1; h = await ev(HAND);
          m = await drag([h[0].x, h[0].y], [Math.min(h[h.length - 1].r[2] + 16, await ev("innerWidth") - 4), h[0].y]);
          const o2 = await order();
          check("R2: dragged past the last card, it goes last", o2[o2.length - 1] === o[0], { o, o2, m });
          await POOLCHECK("R2"); await clean("R2");
          // R3: the last card to before the first.
          o = o2; h = await ev(HAND);
          m = await drag([h[h.length - 1].x, h[h.length - 1].y], [Math.max(h[0].r[0] - 6, 4), h[0].y]);
          const o3 = await order();
          check("R3: dragged before the first card, it goes first", o3[0] === o[o.length - 1], { o, o3, m });
          await POOLCHECK("R3"); await clean("R3");
          // R4: up off the hand a little and back down to the fourth place.
          // There is no line to pull a card up to any more ("there is a line so
          // you gotta pull it up", 2026-12-29), and a wobble does no harm.
          o = o3; h = await ev(HAND);
          m = await drag([h[1].x, h[1].y], [h[3].cx, h[3].y], { via: [Math.round((h[1].x + h[3].cx) / 2), h[1].y - 30], steps: 24 });
          const o4 = await order();
          check("R4: a wobble up and back down still drops it in the place under the finger", o4[3] === o[1], { o, o4, m });
          check("no card was played or lost by moving cards about", (await handCount()) === n0 && o4.length === o.length, { n0, now: await handCount() });
          await POOLCHECK("R4"); await clean("R4");
          // P1: across the Pool and back. Off the hand and off the reef, the
          // finger's drag reaches what is under it, as it always has: the Pool
          // lights up there when it may take the card as a discard. Back over
          // the hand the Pool is left, and the card goes back in its place.
          o = o4; h = await ev(HAND);
          const pa = await ev(`(function(){ var p=document.getElementById("pv-pool-area"); if(!p) return null; var r=p.getBoundingClientRect(); if(!(r.width>0)) return null;
            window.__p1 = { enter:0, over:0, leave:0 };
            if (!p.__p1) { p.__p1 = true; ["dragenter","dragover","dragleave"].forEach(function(k){ p.addEventListener(k, function(){ if (window.__p1) window.__p1[k.slice(4)]++; }); }); }
            var x = Math.round(r.left + r.width / 2), y = Math.round(r.top + Math.min(r.height / 2, 80)), e = document.elementFromPoint(x, y);
            return e && p.contains(e) ? [x, y] : null; })()`);
          if (pa && h.length >= 3) {
            m = await drag([h[2].x, h[2].y], [h[2].cx, h[2].y], { via: pa, steps: 24 });
            const p1 = await ev("window.__p1"), o5 = await order();
            check("P1: a hand card carried over the Pool: the Pool hears it come and go", !!p1 && p1.enter >= 1 && p1.over >= 1 && p1.leave >= 1, p1);
            check("P1: …carried back to its place, it stays there and nothing is played", JSON.stringify(o5) === JSON.stringify(o) && (await handCount()) === n0 && !(await paying()), { o, o5, m });
            check("P1: nothing on the Pool is left lit", !(await ev(`document.getElementById("pv-pool-area").classList.contains("drag-over")`)), null);
            await POOLCHECK("P1"); await clean("P1");
          } else note("P1 skipped: " + JSON.stringify({ pool: pa, cards: h.length }));
          await shot("t2_after_moves");
          keep = await order();
        } else note("fewer than 4 cards in hand: the moves are skipped");
        // A tap still picks a card up. Its panel stands beside the rail, the
        // reef makes room, and the Pool stays where it is.
        const ht = await ev(HAND);
        if (ht.length) {
          await press([ht[0].x, ht[0].y], 700);
          const s = await pool();
          check("a tapped card is picked up, with its panel beside the rail", s.st === "card" && s.held.includes("td-side") && !!s.bar && s.bar.d !== "none", s);
          check("the Pool is on screen and uncovered: with a card picked up", poolOk(s), s);
          const tbl = await ev(`(function(){ var t=document.getElementById("pv-table"), b=document.getElementById("td-cardbar"); if(!t||!b) return null; var a=t.getBoundingClientRect(), c=b.getBoundingClientRect(); return [Math.round(a.right), Math.round(c.left)]; })()`);
          check("the reef narrows to make room for the panel", !!tbl && tbl[0] <= tbl[1] + 2, tbl);
          await shot("t2_picked");
          const again = (await ev(HAND)).find(c => c.uid === ht[0].uid);   // the hand has narrowed too
          if (again && again.x) await press([again.x, again.y], 700);
          const s2 = await pool();
          check("tapped again, the card is put down and the panel goes", s2.st === "turn" && !s2.held.includes("td-side"), s2);
        }
        // D1: let go over the MIDDLE of an Ocean, not its + spot: the nearest
        // spot there the rules allow takes it. (Before: nothing happened.)
        const an = await cheapest("function(x){ return x.kind==='play_to_ocean'; }");
        if (an) {
          const card = (await ev(HAND)).find(c => c.uid === an.card), hub = (await ev(BOARD)).find(b => b.uid === an.ocean), face = faceMid(hub);
          const n0 = await handCount();
          if (card && card.x && face) {
            const m = await drag([card.x, card.y], face, { midShot: "t2_d1_mid" });
            check("D1: over the Ocean, it glows and a spot on it lights up", !!m && m.glow >= 1 && m.lit && String(m.here) === String(an.ocean), m);
            if (await paying()) {
              const s = await POOLCHECK("while paying");
              check("the pay band stands beside the rail, not on the Pool", !!s.band && s.band.d !== "none" && !overlap(s.strip.r, s.band.r), s);
              await shot("t2_d1_paying");
            }
            await payUp(an.card);
            const played = await waitFor(async () => { const n = await handCount(); return n != null && n < n0 ? n : null; }, 8000, 250);
            check("D1: let go over the middle of the Ocean, the card is played", !!played, { n0, now: await handCount(), toasts: await toasts() });
            await clean("D1");
            await POOLCHECK("after D1");
          } else note("D1 skipped: " + JSON.stringify({ card, face }));
        } else { note("D1: no animal to play on turn 2; drawing"); await drawTwo(); await settle(); }
      }

      // ═══ Turn 3: the order kept; a payment the turn moved on without ═══
      if (await nextTurn()) {
        await POOLCHECK("at the start of turn 3");
        if (keep) {
          const now = await order(), kept = keep.filter(u => now.includes(u)), seen = now.filter(u => kept.includes(u));
          check("the hand keeps the order it was put in, across turns", JSON.stringify(kept) === JSON.stringify(seen), { keep, now });
        }
        // A payment begun, then the turn goes on without it (the turn clock,
        // Surf's Up, a move the server refused). Its band and its pick went on
        // standing where the Pool goes, every turn after ("the pool still
        // turns invisible", 2026-12-29).
        const costly = await cheapest("function(x){ return x.kind==='play_to_ocean' && Number(x.cost_to_pay||0) > 0; }");
        const card = costly && (await ev(HAND)).find(c => c.uid === costly.card), hub = costly && (await ev(BOARD)).find(b => b.uid === costly.ocean);
        const slot = hub && (hub.slots.find(s => s.dir === costly.dir && s.pl) || hub.slots.find(s => s.pl));
        if (card && card.x && slot) {
          await drag([card.x, card.y], slotMid(slot));
          const p = await paying();
          check("S1: a card that costs, let go on its + spot, asks to be paid for", p, await pool());
          if (p) {
            await POOLCHECK("S1 while paying");
            await T();
            const i = await ev(`window.__t.acts().findIndex(function(a){ return a.kind==="draw" && !Number(a.draw_from_pool||0); })`);
            if (i >= 0) {
              await ev(`window.__ccApplyAction(${i})`); await over10(); await sleep(1800);
              const s = await pool();
              check("S1: the turn moved on without the payment, so the payment is dropped", !s.pend && s.st !== "pay" && !s.held.includes("td-st-pay"), s);
              check("S1: …and its band is gone", !s.band || s.band.d === "none", s.band);
              check("the Pool is on screen and uncovered: after a payment the turn outlived", poolOk(s), s);
              await shot("t3_s1_after");
              if (await ev("window.__t.myTurn()")) { await press(await ev("window.__t.mid('#pv-draw-deck')"), 900); await over10(); }
              await settle();
            } else {
              // No draw on offer to move the turn on with: put the payment down
              // with Back, which must take its band away just the same.
              note("S1: no draw offered while paying; Back instead");
              await press(await ev("window.__t.mid('#td-back')"), 800);
              const s = await pool();
              check("S1: Back puts the payment down and its band goes", !s.pend && (!s.band || s.band.d === "none"), s);
              check("the Pool is on screen and uncovered: after Back", poolOk(s), s);
              await drawTwo(); await settle();
            }
          }
        } else { note("S1 skipped: nothing that costs, on a spot on screen"); if (!(await plusSpot("D2"))) { await drawTwo(); await settle(); } }
      }

      // ═══ Turn 4: a second Ocean, so a card can be let go on the wrong one ═══
      if (await nextTurn()) {
        await POOLCHECK("at the start of turn 4");
        if (!(await oceanByDrag("O2")) && !(plusDone || (await plusSpot("D2")))) { await drawTwo(); await settle(); }
      }

      // ═══ Turn 5: the wrong Ocean, nowhere to go, open water, the + spot, Undo ═══
      if (await nextTurn()) {
        await POOLCHECK("at the start of turn 5");
        // W3: a new Ocean card let go on an Ocean already down (an easy slip):
        // it says where Oceans go, and nothing is played.
        {
          const oc = await cheapest("function(x){ return x.kind==='play_ocean'; }");
          const card = oc && (await ev(HAND)).find(c => c.uid === oc.card), hub = (await ev(BOARD)).find(b => b.face);
          if (card && card.x && hub) {
            const n0 = await handCount(), hubs0 = (await ev(BOARD)).length;
            const m = await drag([card.x, card.y], faceMid(hub), { midShot: "t5_ocean_on_ocean_mid" });
            await sleep(300);
            const t = await toasts();
            check("W3: an Ocean card over an Ocean already down: the open water glows, not that Ocean", !!m && m.glow >= 1 && !m.lit && String(m.here) !== String(hub.uid), m);
            check("W3: let go there, it says Oceans go in the Ocean drop zone", t.some(x => /This Ocean goes in the Ocean drop zone/.test(x)), t);
            check("W3: …and nothing is played", (await handCount()) === n0 && (await ev(BOARD)).length === hubs0 && !(await paying()), { n0, now: await handCount() });
            await clean("W3");
          } else note("W3 skipped: " + JSON.stringify({ ocean: !!oc, card: !!card, hub: !!hub }));
        }
        const board = await ev(BOARD), acts = await ev("window.__t.acts()"), hand = await ev(HAND);
        let wrong = null;
        for (const c of hand) {
          const where = new Set(acts.filter(a => a.kind === "play_to_ocean" && Number(a.card_uid) === c.uid).map(a => Number(a.ocean_uid)));
          const not = board.find(b => !where.has(b.uid) && b.face);
          if (where.size && not && c.x) { wrong = { c, not }; break; }
        }
        if (wrong) {
          const n0 = await handCount();
          const m = await drag([wrong.c.x, wrong.c.y], faceMid(wrong.not), { midShot: "t5_wrong_mid" });
          await sleep(300);
          const t = await toasts();
          check("W1: over an Ocean it can't go on, no spot there lights", !!m && !m.lit, m);
          check("W1: let go there, it says so instead of springing back in silence", t.some(x => /can't go on this Ocean/.test(x)), t);
          check("W1: …and nothing is played", (await handCount()) === n0, { n0, now: await handCount() });
          await clean("W1");
        } else note("W1 skipped: no card with a wrong Ocean among " + JSON.stringify(board.map(b => b.uid)));
        // A card with nowhere to go at all, let go on an Ocean: it says why.
        {
          const hand1 = await ev(HAND), acts1 = await ev("window.__t.acts()"), board1 = await ev(BOARD);
          const none = hand1.find(c => c.x && !acts1.some(a => (a.kind === "play_to_ocean" || a.kind === "play_ocean") && Number(a.card_uid) === c.uid));
          const anyHub = board1.find(b => b.face);
          if (none && anyHub) {
            const n0 = await handCount(), t0 = await toasts();
            const m = await drag([none.x, none.y], faceMid(anyHub));
            await sleep(300);
            const t1 = await toasts(), fresh = t1.filter(x => !t0.includes(x));
            check("W2: a card with nowhere to go, let go on an Ocean, says why", fresh.length > 0, { t0, t1, m });
            check("W2: …and nothing is played", (await handCount()) === n0 && !(await paying()), { n0, now: await handCount() });
            await clean("W2");
          } else note("W2 skipped: " + JSON.stringify({ none: !!none, hub: !!anyHub }));
        }
        // Open water, away from every Ocean: the card goes home, nothing happens.
        const hand2 = await ev(HAND);
        const water = await ev(`(function(){ var t=document.getElementById("pv-table"); if(!t) return null; var r=t.getBoundingClientRect();
          for (var y=r.top+8; y<r.bottom-8; y+=12) for (var x=r.left+8; x<r.right-8; x+=12) { var e=document.elementFromPoint(x,y); if (e && t.contains(e) && !e.closest(".pv-ocean-hub,#pv-ocean-drop-zone,.pv-lane-slot")) {
            var near=false; document.querySelectorAll("#pv-my-board .pv-ocean-hub,#pv-ocean-drop-zone").forEach(function(h){ var b=h.getBoundingClientRect(); if (x>b.left-30&&x<b.right+30&&y>b.top-30&&y<b.bottom+30) near=true; }); if(!near) return [Math.round(x),Math.round(y)]; } }
          return null; })()`);
        if (water && hand2.length && hand2[0].x) {
          const n0 = await handCount(), o0 = await order();
          await drag([hand2[0].x, hand2[0].y], water);
          check("open water: let go away from every Ocean, nothing is played", (await handCount()) === n0 && !(await paying()), { n0, now: await handCount() });
          check("open water: …and the card is back in its place", JSON.stringify(await order()) === JSON.stringify(o0), { o0, now: await order() });
          await clean("open water");
        } else note("open water skipped: " + JSON.stringify(water));
        if (!(await plusSpot(plusDone ? "D3" : "D2"))) { await drawTwo(); await settle(); }
        // Undo of the turn just played: the Pool stays.
        await sleep(600);
        const u = await ev("window.__t.mid('#pv-undo-btn')");
        if (u) {
          await press(u, 500);
          const asked = await waitFor(() => ev(`document.getElementById("undo-pop").classList.contains("open")`), 3000, 100);
          if (asked) { await press(await ev("window.__t.mid('#undo-pop-go')"), 1800); await POOLCHECK("after Undo"); }
          else note("Undo did not ask");
        } else note("Undo not on the table now");
      }
      await POOLCHECK("at the end");

      // ═══ A new avatar during the game: both answers on the glass ═══
      // ("when you get an avatar in the game when you are on mobile the option
      // to equip it or just acknowledge it goes off the screen", 2026-12-29.)
      await ev(`window.__fishQueueAnimalUnlock("mantis-shrimp")`);   // the most words of any animal
      const open = await waitFor(() => ev(`document.getElementById("animal-unlock-overlay").classList.contains("open")`), 4000, 100);
      check("U1: a new animal's popup opens over the dock", !!open);
      if (open) {
        await sleep(900);
        const m = await ev(`(function(){ var r=function(s){ var e=document.querySelector(s); if(!e) return null; var b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]; };
          return { W: innerWidth, H: innerHeight, card: r(".au-card"), yes: r("#au-btn-yes"), no: r("#au-btn-no") }; })()`);
        const inside = b => !!b && b[0] >= 0 && b[1] >= 0 && b[2] <= m.W && b[3] <= m.H;
        check("U1: the whole popup is on the screen", inside(m.card), m);
        check("U1: Equip Now and Not Now are both whole on the screen", inside(m.yes) && inside(m.no), m);
        await T();
        const g = await ev(`window.__t.grid("#au-btn-yes, #au-btn-no")`);
        check("U1: a finger anywhere on either button reaches it", g.length === 2 && g.every(x => x.pct === 100), g);
        await shot("u1_unlock");
        await press(await ev("window.__t.mid('#au-btn-no')"), 700);
        check("U1: Not Now closes it with one press", !!(await waitFor(() => ev(`!document.getElementById("animal-unlock-overlay").classList.contains("open")`), 3000, 100)));
      }
    })();
    check("no browser dialog the whole way", dialogs.length === 0, dialogs);
    check("no JavaScript error the whole way", errs.length === 0, errs.slice(0, 4));
  } catch (e) {
    check("the run reached its end", false, e && e.stack || e);
  } finally {
    await ctx.close().catch(() => {});
    srv.stop();
  }
  return out;
}

(async () => {
  const found = findEngines();
  const engines = ["webkit", "chromium", "firefox"].filter(e => !ONLY.length || ONLY.includes(e));
  const ready = engines.filter(e => found[e]), missing = engines.filter(e => !found[e]);
  missing.forEach(e => console.log(`SKIP ${e}: no playwright-core with its browser installed (npx playwright install ${e})`));
  if (!ready.length) { console.log("\nSKIP: no browser engine to test with here."); process.exit(0); }
  ready.forEach(e => console.log(`${e}: playwright-core ${found[e].version} (${found[e].dir})`));
  let pass = 0, fail = 0;
  const runEngine = async e => {
    const pw = require(found[e].dir);
    const browser = await pw[e].launch(found[e].launch);
    try {
      for (const D of DEVICES.filter(d => d.engine === e && (!process.env.DEV || process.env.DEV.split(",").some(s => d.name.includes(s))))) {
        const r = await play(browser, D);
        console.log(r.lines.join("\n"));
        pass += r.pass; fail += r.fail;
      }
    } finally { await browser.close().catch(() => {}); }
  };
  if (SERIAL) { for (const e of ready) await runEngine(e); }
  else await Promise.all(ready.map(runEngine));
  console.log(`\n${"=".repeat(42)}\nRESULT: ${pass} passed, ${fail} failed` + (missing.length ? ` (skipped: ${missing.join(", ")})` : ""));
  process.exit(fail ? 1 : 0);
})();
