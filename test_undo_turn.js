#!/usr/bin/env node
/* Undo Turn, in every browser engine, on a real game against bots on a real
 * multiplayer_server.py: Safari's WebKit (every browser on an iPhone),
 * Chrome's Chromium, and Firefox's Gecko.
 *
 * WHY (2026-12-27): "make the undo turn less ominous make it a popup that
 * feels more like the game ... when i clicked undo turn on mobile the pool
 * dissapeared for the enitire game fix that 100%".
 *
 * 1. Undo asks in the game's own popup (#undo-pop), never the browser's grey
 *    confirm() box, which stopped the whole page to ask. It is whole on the
 *    screen, beside the rail on the thumb dock and over the Undo button on a
 *    computer, in the game's words (a question, "Keep playing", no em dash).
 *    Keep playing and Escape leave the turn exactly as it was; Take it back
 *    takes it back.
 * 2. The Pool stays. On the dock, a card picked up stands its panel where the
 *    Pool and the Deck go. Undo put the turn back with that card still
 *    playable, so the pick survived, and the Pool stayed hidden behind it
 *    for the rest of the game. A pick now lasts only as long as the turn it
 *    was made in, and Undo lets go of it.
 *
 * Run:  node test_undo_turn.js                  (all three engines side by side, ~5 min)
 *       node test_undo_turn.js webkit           (only that one)
 *       node test_undo_turn.js --one-at-a-time  (one engine after another)
 *
 * Needs python3 and Playwright's browsers, found the way
 * test_dock_every_browser.js finds them; an engine that is not installed is
 * named and SKIPPED.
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
  { engine: "webkit", name: "iPhone 16 Pro Max, Safari", viewport: { width: 832, height: 356 }, screen: { width: 956, height: 440 }, dpr: 3, ua: UA.iPhoneSafari, mobile: true, touch: true, ios: true, bots: 3, scen: "pick" },
  { engine: "webkit", name: "Mac, Safari, with a mouse", viewport: { width: 1440, height: 820 }, screen: { width: 1440, height: 900 }, dpr: 2, ua: UA.macSafari, bots: 3, scen: "keep" },
  { engine: "chromium", name: "Android phone, Chrome", viewport: { width: 780, height: 304 }, screen: { width: 780, height: 360 }, dpr: 3, ua: UA.androidPhoneChrome, mobile: true, touch: true, bots: 3, scen: "pick" },
  { engine: "chromium", name: "Windows, Edge (Chrome inside), with a mouse", viewport: { width: 1440, height: 810 }, screen: { width: 1440, height: 900 }, dpr: 1, ua: UA.windowsEdge, bots: 3, scen: "keep" },
  { engine: "firefox", name: "Android phone, Firefox", viewport: { width: 780, height: 304 }, screen: { width: 780, height: 360 }, dpr: 3, ua: UA.androidFirefox, touch: true, bots: 3, scen: "pick" },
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
    // ── Undo Turn: asked in the game's own voice, and the Pool stays ──
    const SHOTS = process.env.SHOTS || "";
    if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (_) {}
    const tag = D.name.replace(/[^a-z0-9]+/gi, "_");
    const shot = async (n) => { if (!SHOTS) return; try { await page.screenshot({ path: path.join(SHOTS, `${tag}__${n}.png`), scale: "css" }); } catch (_) {} };
    const calm0 = await ev("window.__t.calm()");
    if (D.touch) await press(calm0);
    if (D.touch) check("held sideways on touch, the table is the dock", !!(await waitFor(() => ev(`document.documentElement.classList.contains("cc-td")`), 5000)));
    await sleep(800);
    // Any browser box (alert, confirm) is a failure here: it is accepted so the run goes on, and counted.
    const dialogs = [];
    page.on("dialog", async d => { dialogs.push(d.type() + ": " + d.message()); await d.accept().catch(() => {}); });
    const POOL = `(function(){
      var g = function(e){ if(!e) return null; var s=getComputedStyle(e), r=e.getBoundingClientRect(); return { d:s.display, v:s.visibility, r:[r.left,r.top,r.width,r.height].map(Math.round) }; };
      var w = document.getElementById("pv-pool-wrap");
      var cards = w ? Array.from(w.querySelectorAll(".pv-pool-card")).map(function(c){ return getComputedStyle(c).opacity; }) : null;
      var p = window.__ccGetPayload && window.__ccGetPayload(), st = p && p.state;
      return { strip: g(document.getElementById("pv-center-strip")), wrap: g(w), cards: cards,
        held: document.documentElement.className.split(/\\s+/).filter(function(c){ return /^td-st-/.test(c); }),
        srvPool: st && Array.isArray(st.pool) ? st.pool.length : null };
    })()`;
    const pool = async () => { await T(); return ev(POOL); };
    // The Pool is on screen: its tray is visible and holds every card the server says it has.
    const poolOk = (s) => !!s && !!s.strip && s.strip.v === "visible" && s.strip.d !== "none" && !!s.wrap && s.wrap.r[2] > 0 && s.wrap.r[3] > 0
      && (s.srvPool === 0 || (!!s.cards && s.cards.length === s.srvPool && s.cards.every(o => o !== "0")));
    const turnKey = () => ev(`(function(){ var p=window.__ccGetPayload&&window.__ccGetPayload(), st=(p&&p.state)||{}, lw=(p&&p.legal_actions)||{}; return String(st.round_count) + ":" + String(lw.turn_index != null ? lw.turn_index : st.turn_index) + ":" + String(st.deck_count != null ? st.deck_count : (st.deck || []).length); })()`);
    const popNow = () => ev(`(function(){ var p=document.getElementById("undo-pop"), c=document.getElementById("undo-pop-card"); if(!p||!c) return null; var r=c.getBoundingClientRect();
      return { open: p.classList.contains("open") && !p.hidden, cls: p.className, title: document.getElementById("undo-pop-title").textContent, msg: document.getElementById("undo-pop-msg").textContent,
        go: document.getElementById("undo-pop-go").textContent, keep: document.getElementById("undo-pop-keep").textContent, r: [r.left, r.top, r.right, r.bottom].map(Math.round), W: innerWidth, H: innerHeight }; })()`);
    const drawTwo = async () => { for (let k = 0; k < 2; k++) { await press(await ev("window.__t.mid('#pv-draw-deck')"), 900); await over10(); await sleep(500); } };
    const askUndo = async (label) => {
      const u = await ev("window.__t.mid('#pv-undo-btn')");
      if (!u) { check(label + ": Undo is on the table", false, await ev(`(function(){ var b=document.getElementById("pv-undo-btn"); return b ? { dis: b.disabled, d: getComputedStyle(b).display } : null; })()`)); return null; }
      const seen = dialogs.length;
      await press(u, 300);
      const p = await waitFor(async () => { const x = await popNow(); return x && x.open ? x : null; }, 3000, 100);
      check(label + ": Undo asks in the game's own popup, not the browser's", !!p && dialogs.length === seen, { p, dialogs });
      if (p) {
        check(label + ": the popup is whole on the screen", p.r[0] >= 0 && p.r[1] >= 0 && p.r[2] <= p.W && p.r[3] <= p.H, p);
        check(label + ": in the game's words, a question, no em dash", /\?$/.test(p.title) && p.keep === "Keep playing" && !/\u2014/.test(p.title + p.msg + p.go + p.keep), p);
        check(label + (D.touch ? ": beside the rail on the dock" : ": over the Undo button on the table"), D.touch ? /\bat-left\b/.test(p.cls) : /\bat-top\b/.test(p.cls), p.cls);
      }
      await shot(label.replace(/\W+/g, "_") + "_asked");
      return p;
    };
    const answer = async (which) => {
      const at = await ev(`window.__t.mid('#undo-pop-${which}')`);
      if (!at) return false;
      await press(at, 400);
      return !!(await waitFor(async () => { const x = await popNow(); return x && !x.open; }, 3000, 100));
    };
    const s0 = await pool();
    check("the Pool shows before anything", poolOk(s0), s0);
    if (D.scen === "keep") {
      // A computer: a turn played, then Undo asked and answered every way.
      await drawTwo(); await settle();
      await myTurn(); await sleep(1500);
      const before = await turnKey();
      if (await askUndo("Keep playing")) {
        check("Keep playing closes it", await answer("keep"));
        await sleep(1200);
        check("…and leaves the turn as it was", (await turnKey()) === before, { before, now: await turnKey() });
      }
      if (await askUndo("Escape")) {
        await page.keyboard.press("Escape");
        check("Escape closes it too", !!(await waitFor(async () => { const x = await popNow(); return x && !x.open; }, 2000, 100)));
        await sleep(800);
        check("…and leaves the turn as it was", (await turnKey()) === before, { before, now: await turnKey() });
      }
      if (await askUndo("Take it back")) {
        check("Take it back closes it", await answer("go"));
        const moved = await waitFor(async () => ((await turnKey()) !== before ? true : null), 8000, 250);
        check("…and the turn is taken back", !!moved, { before, now: await turnKey() });
        await sleep(1500);
        const s1 = await pool();
        check("the Pool shows after it", poolOk(s1), s1);
      }
    } else {
      // A touch screen: a card picked up (its panel stands where the Pool and
      // the Deck go), then Undo. The Pool was gone for the rest of the game.
      await drawTwo(); await settle();
      await myTurn(); await sleep(1500);
      const pick = await ev(`(function(){ var a=window.__t.acts(), best=null; for (var i=0;i<a.length;i++){ var x=a[i]; if (!/play/.test(x.kind)) continue; var c=Number(x.cost_to_pay||0); if (!best || c < best.cost) best={ kind:x.kind, card:x.card_uid, cost:c }; } return best; })()`);
      check("a card in hand can be played", !!pick, pick);
      if (pick) {
        await press(await ev(`window.__t.mid('#pv-hand .pv-hand-card[data-entry-uid="${pick.card}"]')`), 700);
        const held = await pool();
        check("picked up, its panel stands where the Pool was", held.held.includes("td-st-card"), held);
        await shot("picked");
      }
      if (await askUndo("Take it back")) {
        check("Take it back closes it", await answer("go"));
        await sleep(2500);
        const sa = await pool();
        check("the Pool is back right after Undo, and the pick is let go", poolOk(sa) && !sa.held.includes("td-st-card"), sa);
        let bad = 0;
        for (let k = 0; k < 4; k++) { await sleep(1000); if (!poolOk(await pool())) bad++; }
        check("…and stays for the seconds after it", bad === 0, bad + " bad seconds");
        await shot("after_undo");
        // Play on: the turn Undo gave back, then the next one.
        await myTurn(); await drawTwo(); await settle();
        await myTurn(); await sleep(1500);
        const s2 = await pool();
        check("the Pool shows on my next turn", poolOk(s2), s2);
      }
    }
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
