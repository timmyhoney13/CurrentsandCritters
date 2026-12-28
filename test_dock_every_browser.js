#!/usr/bin/env node
/* Touch and mouse in every browser engine there is, each playing a real game
 * against bots on a real multiplayer_server.py:
 *
 *   Safari's engine, WebKit: Safari on a Mac, and EVERY browser on an iPhone
 *     or iPad (Chrome, Firefox and Edge there are WebKit inside).
 *   Chrome's engine, Chromium: Chrome, Edge, Samsung Internet, Opera, Brave,
 *     on Android and on computers.
 *   Firefox's engine, Gecko: Firefox on Android and on computers.
 *
 * Phones and tablets are held sideways and played by touch, on the thumb
 * dock; computers are played with a mouse, on the full table.
 *
 * Run:  node test_dock_every_browser.js                 (all three engines side by side, ~6 min)
 *       node test_dock_every_browser.js webkit firefox  (only those)
 *       node test_dock_every_browser.js --one-at-a-time (one engine after another)
 *
 * It needs python3 and Playwright's browsers. For each engine it looks for a
 * playwright-core with that browser installed: PLAYWRIGHT_CORE, this
 * folder's node_modules, then npx's cache (~/.npm/_npx). An engine it cannot
 * find is named and SKIPPED; with none at all it passes, saying so. To get
 * them:  npx playwright install webkit chromium firefox
 *
 * WHY. test_thumb_dock.js plays the dock in Chrome. A real iPhone in Safari
 * then found what Chrome never shows: a button answered only a tap to its
 * right (~/Desktop/Iphone.com.PNG, 2026-12-26). When the dock came on, the
 * page had rewritten the viewport to viewport-fit=cover, and iOS 26 Safari
 * left its fixed layers where the old page width put them: the closed Friend
 * Messages drawer, meant to sit off the screen's right edge, showed at x=832
 * on a 956pt screen, 124pt out of place (WebKit bug 301108). And INSPECT,
 * which is for reading, drew the card you tapped.
 *
 * No engine on a computer draws and touches a page in two different places
 * the way that iPhone did, so this holds the page to its own part of it. On
 * an iPhone or iPad nothing rewrites the viewport; nothing the page is made
 * of can scroll under its fixed panels; the closed drawer can be neither seen
 * nor touched; every point of every control reaches that control. Then, the
 * way each browser delivers a press, it presses every rail button at its
 * left, middle and right, plays whole turns by hand (the Deck, the Pool,
 * Draw this card) and reads Pool cards in INSPECT, which opens them big,
 * pages like the hand, and never draws one, on a turn where a draw from the
 * Pool is legal. And while the table sits still, nothing under a finger is
 * rebuilt (iOS drops a tap whose element was replaced), nor while the bots
 * play.
 */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net");
const { spawn } = require("child_process");
const ROOT = __dirname, CLIENT = path.join(ROOT, "multiplayer/client");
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
  { engine: "webkit", name: "iPhone 16 Pro Max, Chrome for iPhone", viewport: { width: 832, height: 310 }, screen: { width: 956, height: 440 }, dpr: 3, ua: UA.iPhoneChrome, mobile: true, touch: true, ios: true, bots: 4 },
  { engine: "webkit", name: "iPhone SE, Safari", viewport: { width: 667, height: 325 }, screen: { width: 667, height: 375 }, dpr: 2, ua: UA.iPhoneSafari, mobile: true, touch: true, ios: true, bots: 2 },
  { engine: "webkit", name: "iPad Air, Safari", viewport: { width: 1180, height: 770 }, screen: { width: 1180, height: 820 }, dpr: 2, ua: UA.macSafari, touch: true, touchPoints: 5, ios: true, bots: 5 },
  { engine: "webkit", name: "Mac, Safari, with a mouse", viewport: { width: 1440, height: 820 }, screen: { width: 1440, height: 900 }, dpr: 2, ua: UA.macSafari, bots: 3 },
  { engine: "chromium", name: "Android phone, Chrome", viewport: { width: 780, height: 304 }, screen: { width: 780, height: 360 }, dpr: 3, ua: UA.androidPhoneChrome, mobile: true, touch: true, bots: 3 },
  { engine: "chromium", name: "Android tablet, Chrome", viewport: { width: 1280, height: 700 }, screen: { width: 1280, height: 800 }, dpr: 2, ua: UA.androidTabletChrome, mobile: true, touch: true, bots: 4 },
  { engine: "chromium", name: "Windows, Edge (Chrome inside), with a mouse", viewport: { width: 1440, height: 810 }, screen: { width: 1440, height: 900 }, dpr: 1, ua: UA.windowsEdge, bots: 3 },
  { engine: "firefox", name: "Android phone, Firefox", viewport: { width: 780, height: 304 }, screen: { width: 780, height: 360 }, dpr: 3, ua: UA.androidFirefox, touch: true, bots: 3 },
  { engine: "firefox", name: "Windows, Firefox, with a mouse", viewport: { width: 1440, height: 810 }, screen: { width: 1440, height: 900 }, dpr: 1, ua: UA.windowsFirefox, bots: 3 },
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
const APP = fs.readFileSync(path.join(CLIENT, "js/preview-app.js"), "utf8"), HTML = fs.readFileSync(path.join(CLIENT, "preview.html"), "utf8");
const live = new Set();   // servers to stop however the run ends
process.on("exit", () => live.forEach(f => { try { f(); } catch (_) {} }));
["SIGINT", "SIGTERM", "SIGALRM"].forEach(g => process.on(g, () => process.exit(1)));
setTimeout(() => { console.log("\n  ✗ FAIL: the whole run took over 40 minutes"); process.exit(1); }, 40 * 60 * 1000).unref();

// A real game server with its own empty state, and the client served from
// this checkout, pointed at it.
async function servers() {
  const GAME = await freePort();
  const state = fs.mkdtempSync(path.join(os.tmpdir(), "cc-dock-browsers-"));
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
const CONTROLS = "#td-top button, #pv-action-bar button, #pv-action-bar [role=button], #pv-center-strip button, #pv-menu-btn, #pv-help-btn, #pv-chat-btn, #pv-surf-btn, #pv-end-turn-inline, #pv-pool-expand-btn, #pv-draw-deck, #pv-pool-wrap .pv-pool-card, #td-seats .pv-seat";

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
  const hand = async () => { await T(); return ev("window.__t.hand()"); };
  const myTurn = () => waitFor(async () => { await T(); return ev("window.__t.myTurn()"); }, 180000);
  const zoom = () => ev(`(function(){ var z=document.getElementById("pv-zoom-modal"), g=document.getElementById("td-zoom-go"); return { open: z.classList.contains("open"), name: document.getElementById("pv-zm-name").textContent,
    prev: getComputedStyle(document.getElementById("pv-zoom-prev")).display, next: getComputedStyle(document.getElementById("pv-zoom-next")).display,
    count: document.getElementById("pv-zoom-counter").textContent, inspect: document.getElementById("pv-pool-modal").classList.contains("open"), go: g ? g.textContent : "" }; })()`);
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
      await page.goto(srv.url, { waitUntil: "load", timeout: 60000 }); await sleep(2500);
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

    // ── The layout this input gets ──
    const calm = await ev("window.__t.calm()");
    if (D.touch) await press(calm);
    else { await page.mouse.move(calm[0] - 60, calm[1] + 30); await page.mouse.move(calm[0], calm[1], { steps: 5 }); await sleep(500); }
    const dock = await waitFor(() => ev(`document.documentElement.classList.contains("cc-td")`), D.touch ? 5000 : 1500);
    if (D.touch) check("a touch puts the thumb dock on", !!dock);
    else check("a mouse keeps the computer table, no thumb dock", !dock);
    await sleep(800);
    const meta = await ev("window.__metaLog");
    if (D.ios) {
      const before = meta.filter(m => !m[1]).pop(), after = meta.filter(m => m[1]);
      check("the dock coming on rewrote nothing in the viewport, and it never asks for viewport-fit",
        !after.length && !!before && !/viewport-fit/.test(before[0]), meta.map(m => (m[1] ? "dock: " : "") + m[0]));
    } else if (D.touch) {
      note("viewport meta: " + JSON.stringify(meta.map(m => (m[1] ? "dock: " : "") + m[0])));
    } else {
      check("a computer is never asked for viewport-fit", !meta.some(m => /viewport-fit/.test(m[0] || "")), meta.map(m => m[0]));
    }
    const slid = await ev(`(function(){ var r=[]; [document.scrollingElement, document.body, document.getElementById("pv-game")].forEach(function(e){ if(!e) return; var x=e.scrollLeft, y=e.scrollTop; e.scrollLeft=x+60; e.scrollTop=y+60; if(e.scrollLeft!==x||e.scrollTop!==y) r.push((e.id||e.tagName)+":"+e.scrollLeft+","+e.scrollTop); e.scrollLeft=x; e.scrollTop=y; });
      window.scrollTo(80, 40); if (window.scrollX||window.scrollY) r.push("window:"+window.scrollX+","+window.scrollY); window.scrollTo(0,0); return r; })()`);
    check("nothing the page is made of can slide sideways or down under the fixed panels", slid.length === 0, slid);
    const drawer = await ev(`(function(){ var d=document.getElementById("cc-msg-drawer"); if(!d) return null; var cs=getComputedStyle(d), r=d.getBoundingClientRect();
      return { open: d.classList.contains("open"), page: d.classList.contains("ccm-page"), vis: cs.visibility, disp: cs.display, r: [r.left, r.top, r.right, r.bottom].map(Math.round) }; })()`);
    check("the closed Friend Messages drawer can be neither seen nor touched", !drawer || (!drawer.open && !drawer.page && (drawer.vis === "hidden" || drawer.disp === "none")), drawer);
    const grid = await ev(`window.__t.grid(${JSON.stringify(CONTROLS)})`);
    const part = grid.filter(x => x.pct < 100);
    check(`every point of every control reaches that control (${grid.length} controls)`, grid.length >= 6 && part.length === 0,
      grid.length < 6 ? "only " + grid.length + " controls on screen" : part.map(x => `${x.el} ${x.pct}% ${JSON.stringify(x.bad)} at ${JSON.stringify(x.r)}`).join("; "));

    // ── Each rail button, pressed at its left, middle and right ──
    await ev(`(function(){ window.__clicks=[]; window.addEventListener("click", function(e){ var b=e.target.closest && e.target.closest("button, [role=button], #pv-draw-deck"); window.__clicks.push((b&&b.id)||e.target.id||String(e.target.className)||e.target.tagName); }, true); })()`);
    let menuMs = null;
    for (const sel of ["#pv-menu-btn", "#pv-chat-btn", "#pv-help-btn", "#pv-surf-btn"]) {
      const r = await ev(`window.__t.box(${JSON.stringify(sel)})`);
      if (!r) {
        if (D.touch || sel === "#pv-menu-btn" || sel === "#pv-help-btn") check(`${sel} is on the screen`, false);
        else note(`${sel} is not on the computer table right now`);
        continue;
      }
      const res = [];
      for (const fx of [0.1, 0.5, 0.9]) {
        await ev("window.__clicks=[]");
        // Surf's Up is disabled while its own request is out, by design: a
        // press then is not one this test should count.
        await waitFor(() => ev(`!document.querySelector(${JSON.stringify(sel)}).disabled`), 4000, 100);
        // How long from the finger lifting (or the button let go) to the Menu
        // being open: a browser's own click delay would show here.
        if (sel === "#pv-menu-btn" && fx === 0.5) await ev(`(function(){ window.__lat=null; var t0=0, m=document.getElementById("pv-menu-drop"); if(!m) return;
          function up(){ if(!t0) t0=performance.now(); } window.addEventListener("touchend", up, true); window.addEventListener("mouseup", up, true);
          var mo=new MutationObserver(function(){ if(m.classList.contains("open")){ window.__lat = t0 ? Math.round(performance.now()-t0) : -1; mo.disconnect(); window.removeEventListener("touchend", up, true); window.removeEventListener("mouseup", up, true); } });
          mo.observe(m,{attributes:true, attributeFilter:["class"]}); })()`);
        await press([Math.round(r[0] + r[2] * fx), Math.round(r[1] + r[3] / 2)]);
        if (sel === "#pv-menu-btn" && fx === 0.5) menuMs = await ev("window.__lat");
        res.push(fx + ":" + ((await ev("window.__clicks.slice()")).join("|") || "nothing"));
        // Shut whatever the press opened.
        await ev(`(function(){ var m=document.getElementById("pv-menu-drop"); if(m&&m.classList.contains("open")){ var b=document.getElementById("pv-menu-btn"); b && b.click(); }
          var c=document.getElementById("pv-chat-panel"); if(c&&c.classList.contains("open")){ var x=document.getElementById("pv-chat-close"); x && x.click(); }
          document.querySelectorAll(".open").forEach(function(e){ if (/help|rules|modal/i.test(e.id) && e.id!=="pv-zoom-modal") e.classList.remove("open"); }); })()`);
        await sleep(250);
      }
      check(`${sel} presses wherever it is ${D.touch ? "touched" : "clicked"}: left, middle, right`, res.every(x => x.split(":")[1].split("|").includes(sel.slice(1))), res);
    }
    check(`the Menu is open ${menuMs} ms after the ${D.touch ? "finger lifts" : "button is let go"} (no browser delay)`, typeof menuMs === "number" && menuMs >= 0 && menuMs < 200, menuMs);
    if (D.touch) {
      // The press shows from the instant the finger lands (not when the
      // server answers), and is let go of when the finger leaves.
      const lit = await ev(`(function(){ var b=document.getElementById("pv-help-btn"); if(!b) return null; var r=b.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
        function mk(type, list){ var e=new Event(type,{bubbles:true,cancelable:true}); Object.defineProperty(e,"touches",{value: type==="touchstart"?list:[]}); Object.defineProperty(e,"changedTouches",{value:list}); return e; }
        var t=[{ identifier: 41, clientX: x, clientY: y }];
        b.dispatchEvent(mk("touchstart", t)); var during=b.classList.contains("td-pressed"), dim=getComputedStyle(b).filter;
        b.dispatchEvent(mk("touchcancel", t)); return { during: during, dim: dim, after: b.classList.contains("td-pressed") }; })()`);
      check("a dock button shows the press the instant a finger lands, and lets go with the finger", !!lit && lit.during && /brightness/.test(lit.dim) && !lit.after, lit);
      await sleep(400);
      check("and no button is left looking pressed after a tap", (await ev(`document.querySelectorAll(".td-pressed").length`)) === 0);
    }
    // Surf's Up was pressed three times: make sure I am at the table, not Away.
    await T();
    if (await ev("window.__t.away()")) { await ev(`document.getElementById("pv-surf-btn").click()`); await sleep(1000); }
    await T();
    check("and I am back at the table after Surf's Up", !(await ev("window.__t.away()")));

    // ── A turn by hand: the Deck, twice ──
    await myTurn(); await sleep(600);
    const deck = () => ev(`window.__t.mid("#pv-draw-deck")`);
    const h0 = (await hand()).length;
    await press(await deck(), 200); await over10();
    const one = await waitFor(async () => (await hand()).length === h0 + 1, 5000, 100);
    check(`a ${D.touch ? "tap" : "click"} on the Deck draws a card`, !!one, { before: h0, after: (await hand()).length, why: await ev("window.__t.why()") });
    if (D.touch) {
      const tip = await ev(`(function(){ var t=document.getElementById("pv-deck-tip"); return t ? getComputedStyle(t).opacity : null; })()`);
      check("and no mouse tip comes up under the finger", tip === null || tip === "0", tip);
    } else {
      const at = await deck();
      if (at) { await page.mouse.move(at[0] + 3, at[1] + 2, { steps: 2 }); await sleep(450); }
      const tip = await ev(`(function(){ var t=document.getElementById("pv-deck-tip"); return t ? getComputedStyle(t).opacity : null; })()`);
      check("the Deck's tip still shows to a mouse resting on it", tip === "1", tip);
    }
    await sleep(500);
    await press(await deck(), 200); await over10();
    const two = await waitFor(async () => (await hand()).length === h0 + 2, 5000, 100);
    check("a second one draws a second card", !!two, { before: h0, after: (await hand()).length, why: await ev("window.__t.why()") });
    const dropped = await settle();
    if (dropped) note(`the hand was over ten: ${dropped} discarded to the Pool through the game's own moves`);
    const passed = await waitFor(async () => { await T(); return !(await ev("window.__t.myTurn()")); }, 6000, 100);
    check("and with two cards drawn, the turn passes on", !!passed);

    // ── INSPECT ──
    // The Pool fills as players pay for cards and discard, so take quick
    // turns (through the game's own moves) until it holds two, then read them
    // at the start of a turn, when a draw from the Pool is legal: a tap that
    // drew would show.
    const quickTurn = async () => {
      for (let step = 0; step < 16; step++) {
        await T();
        const acts = await ev(`window.__t.acts().map(function(a){ return a.kind + ":" + (a.draw_from_pool|0); })`);
        let i = acts.indexOf("draw:0");
        if (i < 0) i = acts.findIndex(a => a.startsWith("discard_to_pool"));
        if (i < 0) i = acts.indexOf("end_turn:0");
        if (i < 0) { await ev(`(function(){ var e=document.getElementById("pv-end-turn-inline"); if(e && !e.disabled) e.click(); })()`); await sleep(1200); return; }
        await ev(`window.__ccApplyAction(${i})`); await sleep(900);
        // A full hand asks first (Hand Over 10): these quick turns just draw.
        await ev(`(function(){ var m=document.getElementById("draw-warn-modal"); if (m && m.classList.contains("open")) document.getElementById("draw-warn-confirm").click(); })()`);
        await sleep(300);
        await T();
        if (!(await ev("window.__t.myTurn()"))) return;
      }
    };
    await myTurn(); await sleep(1000);
    for (let k = 0; k < 12 && (await ev("window.__t.pool()")) < 2; k++) {
      await quickTurn();
      if (!(await myTurn())) break;
      await sleep(1200);
    }
    await myTurn(); await sleep(800);
    const n = await ev("window.__t.pool()");
    const canDraw = await ev(`window.__t.acts().some(function(a){ return a.kind==="draw" && Number(a.draw_from_pool)===1; })`);
    check(`the Pool holds cards to inspect (${n}), and drawing one is legal right now`, n >= 2 && canDraw, { pool: n, canDraw });
    if (n >= 1) {
      const before = await hand();
      await press(await ev(`window.__t.mid("#pv-pool-expand-btn")`), 600);
      check("INSPECT opens the Pool window", await ev(`document.getElementById("pv-pool-modal").classList.contains("open")`));
      // The Pool in INSPECT's order. A Pool can hold two of the same card
      // (two Coral Reefs, side by side), so a page is told by its place in
      // this list and the counter, not by its name changing.
      const names = await ev(`Array.from(document.querySelectorAll("#pv-pm-grid .pv-pm-card .pv-pm-card-name")).map(function(e){ return e.textContent; })`);
      const card0 = await ev(`window.__t.mid("#pv-pm-grid .pv-pm-card")`);
      await press(card0, 900);
      const z = await zoom();
      await sleep(1200);   // anything that drew would have reached the server by now
      const after = await hand();
      check(`a card ${D.touch ? "tapped" : "clicked"} in INSPECT opens that card big`, z.open && !!z.name && z.name === names[0], { zoom: z, pool: names });
      check("and is not taken into the hand", after.length === before.length && after.every(u => before.includes(u)), { before, after });
      check("with no Draw button on it: INSPECT only reads", !/draw/i.test(z.go || ""), z.go);
      check("INSPECT stays open behind it", z.inspect, z);
      if (n > 1 && z.open) {
        check("the big card pages through the Pool, as through the hand", z.prev !== "none" && z.next !== "none" && /^1 \/ \d+/.test(z.count), z);
        await press(await ev(`window.__t.mid("#pv-zoom-next")`), 500);
        const z2 = await zoom();
        check("› shows the next Pool card", z2.name === names[1] && /^2 \//.test(z2.count), { before: z, after: z2, pool: names });
        if (D.touch) {
          // A swipe to the right pages back, as it does through the hand.
          const at = await ev(`window.__t.mid("#pv-zoom-img")`);
          await page.evaluate(([x, y]) => { const m = document.getElementById("pv-zoom-img");
            const mk = (type, touches, changed) => { const e = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(e, "touches", { value: touches }); Object.defineProperty(e, "changedTouches", { value: changed }); return e; };
            const pt = x2 => [{ identifier: 7, clientX: x2, clientY: y, pageX: x2, pageY: y }];
            m.dispatchEvent(mk("touchstart", pt(x), pt(x)));
            m.dispatchEvent(mk("touchend", [], pt(x + 120))); }, at);
        } else {
          await page.keyboard.press("ArrowLeft");
        }
        await sleep(400);
        const z3 = await zoom();
        check(D.touch ? "a swipe pages back to the first" : "the left arrow key pages back to the first", z3.name === names[0] && /^1 \//.test(z3.count), { first: z, now: z3, pool: names });
      }
      await press(await ev(`window.__t.mid("#pv-zoom-close")`), 500);
      check("closing the big card leaves INSPECT open", await ev(`document.getElementById("pv-pool-modal").classList.contains("open") && !document.getElementById("pv-zoom-modal").classList.contains("open")`));
      if (!D.touch && card0) {
        // The old INSPECT told a click from a double-click with a timer and
        // drew on the click: a double-click must read, and nothing more.
        await page.mouse.dblclick(card0[0], card0[1]); await sleep(1300);
        const dbl = await hand();
        check("a double-click on an INSPECT card reads it too, and draws nothing", (await zoom()).open && dbl.length === before.length, { before: before.length, after: dbl.length });
        await press(await ev(`window.__t.mid("#pv-zoom-close")`), 500);
      }
      await press(await ev(`window.__t.mid("#pv-pm-close")`), 500);
      check("and INSPECT closes", !(await ev(`document.getElementById("pv-pool-modal").classList.contains("open")`)));
      const still = await hand();
      check("the hand is the hand it was, after all of it", still.length === before.length && still.every(u => before.includes(u)), { before, after: still });

      // ── The same turn by hand: a card from the Pool, then the Deck ──
      const p0 = (await hand()).length, pool0 = await ev("window.__t.pool()");
      await press(await ev(`window.__t.mid("#pv-pool-wrap .pv-pool-card")`), 700);
      if (D.touch) {
        const zp = await zoom();
        check("a tap on a Pool card opens it big, with Draw this card on it", zp.open && /Draw this card/.test(zp.go), zp);
        await press(await ev(`window.__t.mid("#td-zoom-go button")`), 200);
      }
      await over10();
      const took = await waitFor(async () => (await hand()).length === p0 + 1, 5000, 100);
      check(D.touch ? "Draw this card takes it into the hand" : "a click on a Pool card draws it", !!took, { before: p0, after: (await hand()).length, poolBefore: pool0, pool: await ev("window.__t.pool()"), why: await ev("window.__t.why()") });
      await sleep(600);
      await press(await deck(), 200); await over10();
      const took2 = await waitFor(async () => (await hand()).length === p0 + 2, 5000, 100);
      check("then the Deck draws the second", !!took2, { before: p0, after: (await hand()).length, why: await ev("window.__t.why()") });
      const d2 = await settle();
      if (d2) note(`the hand was over ten: ${d2} discarded to the Pool through the game's own moves`);
      const passed2 = await waitFor(async () => { await T(); return !(await ev("window.__t.myTurn()")); }, 6000, 100);
      check("and the turn passes on", !!passed2);
    }

    // ── Still tables ──
    // While the bots play, the buttons a finger may reach for stay the same
    // buttons: a press whose button is swapped out under it goes nowhere.
    await ev(`(function(){ window.__bots = { n: 0, what: [] }; window.__botMOs = [];
      ["#pv-action-bar", "#td-top", "#pv-center-strip", "#pv-deck-area", "#pv-draw-deck"].forEach(function(z){ var el=document.querySelector(z); if(!el) return;
        var mo=new MutationObserver(function(list){ list.forEach(function(m){ m.removedNodes.forEach(function(x){ if (x.nodeType!==1) return;
          var hit = (x.matches && x.matches("button, [role=button], #pv-draw-deck")) || (x.querySelector && x.querySelector("button, [role=button], #pv-draw-deck"));
          if (hit) { window.__bots.n++; if (window.__bots.what.length < 6) window.__bots.what.push(z + " > " + (x.id ? "#" + x.id : (typeof x.className === "string" && x.className ? "." + x.className.split(" ")[0] : x.tagName))); } }); }); });
        mo.observe(el, { childList: true, subtree: true }); window.__botMOs.push(mo); });
      // The seat pills are the same two clusters on both layouts (the dock
      // only moves them into its top strip). They are not buttons for a
      // player, only a spectator taps one, so this is a reading, not a check.
      window.__seatsSwapped = -1;
      ["pv-seats-left", "pv-seats-right"].forEach(function(id){ var c = document.getElementById(id); if (!c) return;
        if (window.__seatsSwapped < 0) window.__seatsSwapped = 0;
        var ms = new MutationObserver(function(list){ list.forEach(function(m){ m.removedNodes.forEach(function(x){ if (x.nodeType===1 && x.matches && x.matches(".pv-seat:not(.pv-seat-empty)")) window.__seatsSwapped++; }); }); }); ms.observe(c, { childList: true }); window.__botMOs.push(ms); });
      return true; })()`);
    await T();
    const botsPlay = !(await ev("window.__t.myTurn()"));
    const back = await myTurn();
    const bots = await ev(`(function(){ (window.__botMOs||[]).forEach(function(m){ m.disconnect(); }); return { n: window.__bots.n, what: window.__bots.what, seats: window.__seatsSwapped }; })()`);
    if (botsPlay) {
      check("while the bots play, no button is swapped out from under a finger", !!back && bots.n === 0, bots);
      note(bots.seats < 0 ? "the seat pills were not found"
        : `seat pills redrawn while the bots played (scores, hands and whose turn change; a player never taps them): ${bots.seats}`);
    } else check("the bots got a turn to play (so the check above could watch them)", false, "my turn never passed");
    // My turn, the table still: is anything under a finger rebuilt?
    await sleep(1500);
    const churn = await ev(`new Promise(function(done){ var zones={ hand:"#pv-hand", rail:"#pv-action-bar", top:"#td-top", pool:"#pv-pool-wrap", reef:"#pv-table" }, n={}, mos=[];
      Object.keys(zones).forEach(function(k){ var el=document.querySelector(zones[k]); n[k]=0; if(!el) return; var mo=new MutationObserver(function(list){ list.forEach(function(m){ if(m.type==="childList") n[k]+=m.removedNodes.length; }); }); mo.observe(el,{childList:true,subtree:true}); mos.push(mo); });
      setTimeout(function(){ mos.forEach(function(m){ m.disconnect(); }); done(n); }, 10000); })`);
    check("in 10 still seconds of my turn, nothing a finger could be on is rebuilt", Object.values(churn).every(v => v === 0), churn);
    const frames = await ev(`new Promise(function(done){ var last=performance.now(), t0=last, gaps=[]; function f(t){ gaps.push(t-last); last=t; if (t-t0<6000) requestAnimationFrame(f); else { gaps.sort(function(a,b){return b-a;}); done({ frames: gaps.length, worst: gaps.slice(0,3).map(Math.round), over50: gaps.filter(function(g){return g>50;}).length }); } } requestAnimationFrame(f); })`);
    note("6 s of frames (a reading, not a check: it moves with the machine's load): " + JSON.stringify(frames));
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
      for (const D of DEVICES.filter(d => d.engine === e)) {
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
