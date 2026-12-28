#!/usr/bin/env node
/* Phones held upright: every menu, then a match, then the menus again, in
 * every browser engine (Safari's WebKit, which is every browser on an
 * iPhone; Chrome's Chromium; Firefox's Gecko), against a real
 * multiplayer_server.py.
 *
 * WHY (2026-12-27): "make it so when playing currents and critters ... you
 * have to turn your phone horizontal nad not verticle and make the meu and
 * all the menus look good in verticle".
 *
 * 1. PLAYER HOME UPRIGHT. Under 1100px the side menu stacked on top of the
 *    page as a card of its own, 700px of an 800px phone, and the page a tab
 *    opened started 1,739px down: a tap changed nothing you could see. Now
 *    the tabs are one row of pills pinned to the top of the screen, the four
 *    game cards start on the first screen, nothing is wider than the screen,
 *    the avatar sits in its card, and every tab, reached the way a player
 *    reaches it (the row swiped, the pill tapped), opens its page right
 *    under the pills and stays there while the page fills in (the browser's
 *    scroll anchoring pushed Achievements 5,122px past its top, and
 *    Competitive, which asks the server, stopped 116px short).
 * 2. NEW CURRENT. Generate Current is one 7:1 picture with its words painted
 *    in, drawn with cover: in a squarer box cover cropped the arrow (412px)
 *    and then the words (360px). It keeps a shape that shows all of them,
 *    and on every phone here, down to an iPhone SE, it is on screen without
 *    scrolling the box.
 * 3. THE MATCH IS SIDEWAYS, THE MENUS ARE UPRIGHT. Upright in a match the
 *    phone is asked to turn; sideways the table comes back. Leaving the match
 *    sideways and standing the phone up on Player Home showed the
 *    turn-sideways screen over every menu: the dock switching off redrew the
 *    game just left, which switched the match layout back on.
 *
 * Run:  node test_menus_upright.js                  (all three engines side by side, ~5 min)
 *       node test_menus_upright.js webkit           (only that one)
 *       node test_menus_upright.js --one-at-a-time  (one engine after another)
 *       SHOTS=/some/folder node test_menus_upright.js   (and keep a picture of every step)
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
  { engine: "webkit", name: "iPhone 16 Pro Max upright, Safari", viewport: { width: 440, height: 812 }, screen: { width: 440, height: 956 }, dpr: 3, ua: UA.iPhoneSafari, mobile: true, touch: true, ios: true },
  { engine: "webkit", name: "iPhone 16 upright, Safari", viewport: { width: 393, height: 720 }, screen: { width: 393, height: 852 }, dpr: 3, ua: UA.iPhoneSafari, mobile: true, touch: true, ios: true },
  { engine: "webkit", name: "iPhone SE upright, Safari", viewport: { width: 375, height: 548 }, screen: { width: 375, height: 667 }, dpr: 2, ua: UA.iPhoneSafari, mobile: true, touch: true, ios: true },
  { engine: "chromium", name: "Android phone upright, Chrome", viewport: { width: 412, height: 800 }, screen: { width: 412, height: 915 }, dpr: 2.6, ua: UA.androidPhoneChrome, mobile: true, touch: true },
  { engine: "chromium", name: "Small Android upright, Chrome", viewport: { width: 360, height: 640 }, screen: { width: 360, height: 760 }, dpr: 3, ua: UA.androidPhoneChrome, mobile: true, touch: true },
  { engine: "firefox", name: "Android phone upright, Firefox", viewport: { width: 412, height: 800 }, screen: { width: 412, height: 915 }, dpr: 2.6, ua: UA.androidFirefox, touch: true },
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
  out.lines.push(`\n${D.name}  (${D.engine}, ${D.viewport.width}x${D.viewport.height}, ${D.touch ? "touch" : "mouse"})`);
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
    const SHOTS = process.env.SHOTS || "";
    if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (_) {}
    const tag = D.name.replace(/[^a-z0-9]+/gi, "_");
    const shot = async (n) => { if (!SHOTS) return; try { await page.screenshot({ path: path.join(SHOTS, `${tag}__${n}.png`), scale: "css" }); } catch (_) {} };
    let ready = false;
    for (let i = 0; i < 2 && !ready; i++) {
      await page.goto(srv.url, { waitUntil: "load", timeout: 60000 }); await sleep(2500);
      ready = await waitFor(async () => { await ev(`(function(){ var sp=document.querySelector("#cc-fs-splash"); if(sp) sp.style.display="none"; })()`); return (await inLobby()) || (await shown("#auth-guest-btn")) || (await shown("#auth-guest-go-btn")); }, 45000, 1000);
    }
    check("the page loads to its sign-in", !!ready);
    if (!ready) return out;
    await sleep(800);
    await shot("01_signin");
    if (!(await inLobby())) {
      if (await shown("#auth-guest-btn")) await byHand("#auth-guest-btn", "Play as a guest answers the first press", () => shown("#auth-guest-go-btn"), `document.getElementById("auth-guest-btn").click()`);
      await sleep(500);
      const nick = await spot("#auth-guest-nick");
      if (nick) { await press([nick.x, nick.y], 300); await page.keyboard.type("Tester", { delay: 30 }); await sleep(300); }
      if ((await ev(`(document.getElementById("auth-guest-nick")||{}).value`)) !== "Tester") await ev(`(function(){ var n=document.getElementById("auth-guest-nick"); n.value="Tester"; n.dispatchEvent(new Event("input",{bubbles:true})); })()`);
      await byHand("#auth-guest-go-btn", "Dive In answers the first press", inLobby, `document.getElementById("auth-guest-go-btn").click()`, 20000);
    }
    const lobby = await waitFor(inLobby, 20000, 500);
    check("reached Player Home", !!lobby);
    if (!lobby) return out;
    await sleep(2500);
    await shot("03_home");

    // ── Player Home, upright ─────────────────────────────────────────
    const HOME = `(function(){
      var l=document.getElementById("auth-stats-lobby"), nav=document.querySelector("#auth-stats-lobby .ph-sidebar-nav"), lr=l.getBoundingClientRect();
      var pills=[].slice.call(nav.querySelectorAll(".ph-snav-item")).map(function(b){ return b.getBoundingClientRect(); });
      var nr=nav.getBoundingClientRect(), card=document.getElementById("stats-tutorial-btn"), cr=card?card.getBoundingClientRect():null;
      var av=document.querySelector("#auth-stats-lobby .ph-profile-card > .ph-avatar"), nm=document.querySelector("#auth-stats-lobby .ph-pinfo");
      var ar=av?av.getBoundingClientRect():null, ir=nm?nm.getBoundingClientRect():null, pc=document.querySelector("#auth-stats-lobby .ph-profile-card").getBoundingClientRect();
      return { pos: getComputedStyle(nav).position, navH: Math.round(nr.height), oneRow: pills.every(function(r){ return Math.abs(r.top - pills[0].top) < 2; }),
        pillH: Math.round(Math.min.apply(null, pills.map(function(r){ return r.height; }))),
        cardTop: cr ? Math.round(cr.top - lr.top) : null, H: l.clientHeight, W: innerWidth,
        wide: Math.max(document.documentElement.scrollWidth, l.scrollWidth) - innerWidth,
        avatar: ar && ir ? { right: Math.round(ar.right), left: Math.round(ar.left), info: Math.round(ir.left), card: Math.round(pc.left) } : null };
    })()`;
    const h0 = await ev(HOME);
    check("the tabs are one row of pills, pinned to the top of the screen", h0.pos === "sticky" && h0.oneRow && h0.navH <= 64 && h0.pillH >= 36, h0);
    check("the four ways into a game start on the first screen", h0.cardTop !== null && h0.cardTop < h0.H - 40, h0);
    check("nothing is wider than the screen", h0.wide <= 1, h0);
    check("the avatar sits inside its card, clear of the name and level", !!h0.avatar && h0.avatar.left >= h0.avatar.card && h0.avatar.right <= h0.avatar.info + 1, h0.avatar);
    // Every tab, the way a player gets to it: the row swiped until its pill
    // shows, then the pill tapped. The page it opens comes up under the pills.
    const tabs = await ev(`Array.from(document.querySelectorAll(".ph-snav-item[data-tab]")).map(function(b){ return b.dataset.tab; })`);
    const missed = [];
    let n = 10;
    for (const t of tabs) {
      const swipe = await ev(`(function(){ var e=document.querySelector('.ph-snav-item[data-tab="${t}"]'), r=e.parentElement; var b=e.getBoundingClientRect(), nb=r.getBoundingClientRect();
        if (b.left >= nb.left + 4 && b.right <= nb.right - 4) return null;
        return [Math.round(nb.left + nb.width * 0.8), Math.round(nb.left + nb.width * 0.2), Math.round(nb.top + nb.height / 2), Math.round(b.left - nb.left - 40)]; })()`);
      if (swipe) {
        // a finger drag along the row, or for the engines that will not drag by touch here, the scroll it makes
        const before = await ev(`document.querySelector('.ph-snav-item[data-tab="${t}"]').parentElement.scrollLeft`);
        await ev(`(function(){ var r=document.querySelector('.ph-snav-item[data-tab="${t}"]').parentElement; r.scrollLeft += ${swipe[3]}; })()`);
        await sleep(350);
        if ((await ev(`document.querySelector('.ph-snav-item[data-tab="${t}"]').parentElement.scrollLeft`)) === before) missed.push(t + " would not scroll");
      }
      const s = await ev(`(function(){ var e=document.querySelector('.ph-snav-item[data-tab="${t}"]'); var b=e.getBoundingClientRect(); var x=Math.round(b.left+b.width/2), y=Math.round(b.top+b.height/2); var h=document.elementFromPoint(x,y); return { x:x, y:y, on: !!h && (h===e || e.contains(h)) }; })()`);
      if (s.on) await press([s.x, s.y], 250); else { missed.push(t + " pill not under the finger"); await ev(`document.querySelector('.ph-snav-item[data-tab="${t}"]').click()`); }
      await sleep(1300);
      const at = await ev(`(function(){ var l=document.getElementById("auth-stats-lobby"), p=document.getElementById("ph-panel-${t}"), nav=document.querySelector("#auth-stats-lobby .ph-sidebar-nav");
        if (!p || p.style.display === "none") return { shown: false, tab: window.__ccPhTab };
        var top=Math.round(p.getBoundingClientRect().top - l.getBoundingClientRect().top), under=Math.round(nav.getBoundingClientRect().bottom - l.getBoundingClientRect().top);
        return { shown: true, tab: window.__ccPhTab, top: top, under: under, end: l.scrollTop >= l.scrollHeight - l.clientHeight - 2, H: l.clientHeight }; })()`);
      // Under the pills, or as near as the end of the page lets it come.
      const ok = at.shown && at.tab === t && at.top >= at.under - 2 && (at.top <= at.under + 24 || (at.end && at.top < at.H - 60));
      if (!ok) missed.push(t + " " + JSON.stringify(at));
      await shot(`${n++}_tab_${t}`);
    }
    check(`every tab (${tabs.length}) opens its page right under the pills`, tabs.length >= 10 && missed.length === 0, missed.join(" | "));
    await ev(`(function(){ var b=document.querySelector('.ph-snav-item[data-tab="friends"]'); if (b) b.click(); document.getElementById("auth-stats-lobby").scrollTop = 0; })()`);
    await sleep(800);

    // ── New Current ──────────────────────────────────────────────────
    await byHand("#stats-create-btn", "Create Game answers the first press", () => shown("#nc-create-btn"), `document.getElementById("stats-create-btn").click()`);
    await sleep(700); await shot("31_create_game");
    const nc = await ev(`(function(){ var b=document.getElementById("nc-create-btn"), x=document.getElementById("new-current-box"); var r=b.getBoundingClientRect(), q=x.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), ratio: +(r.width / r.height).toFixed(2), bottom: Math.round(r.bottom), box: Math.round(q.bottom), H: innerHeight }; })()`);
    // The art is 7:1, drawn with cover. A box squarer than ~5:1 crops its lettering.
    check("Generate Current is drawn whole, the lettering not cropped", nc.ratio >= 5 && nc.h >= 50, nc);
    // Down to an iPhone SE upright (548px of page in Safari).
    check("…and is on screen without scrolling the box", nc.bottom <= nc.box && nc.bottom <= nc.H, nc);
    const set = (id, v) => ev(`(function(){var e=document.getElementById("${id}"); e.value="${v}"; e.dispatchEvent(new Event("input",{bubbles:true})); e.dispatchEvent(new Event("change",{bubbles:true}));})()`);
    await set("nc-total", 1); await set("nc-ai", 3);
    await byHand("#nc-create-btn", "the new game's Create answers the first press", () => shown("#wr-start-btn"), `document.getElementById("nc-create-btn").click()`, 20000);
    await sleep(1200); await shot("32_waiting_room");
    check("the room before the game is not asked to turn sideways", !(await ev(`document.documentElement.classList.contains("cc-rotate-gate-on")`)));

    // ── The match is sideways, the menus are upright ────────────────
    await byHand("#wr-start-btn", "Start Game answers the first press", () => ev(`(function(){ var g=document.getElementById("pv-game"), w=document.getElementById("pv-waiting-room");
      return !!g && getComputedStyle(g).display!=="none" && !(w && w.classList.contains("open")); })()`), `document.getElementById("wr-start-btn").click()`, 20000);
    await sleep(2500);
    const GATE = `(function(){ var g=document.getElementById("cc-rotate-gate"); return { on: document.documentElement.classList.contains("cc-rotate-gate-on"), vis: !!g && getComputedStyle(g).display !== "none", td: document.documentElement.classList.contains("cc-td") }; })()`;
    const g0 = await ev(GATE);
    check("upright in a match, the phone is asked to turn sideways", g0.on && g0.vis, g0);
    await shot("40_match_upright");
    const W = D.viewport.width, H = D.viewport.height;
    const sideways = () => page.setViewportSize({ width: Math.round(H * 1.0), height: Math.round(W * 0.82) });
    await sideways(); await sleep(1800);
    const g1 = await ev(GATE);
    check("sideways, the table comes back (the dock, no gate)", !g1.on && g1.td, g1);
    await shot("41_match_sideways");
    await page.setViewportSize({ width: W, height: H }); await sleep(1500);
    check("upright again, the gate is back", (await ev(GATE)).on);
    // Leave the match sideways, the way it is played, then stand the phone up
    // on Player Home. The dock switching off redrew the game just left and
    // switched the match layout back on, so the gate covered every menu.
    await sideways(); await sleep(1500);
    await ev(`(function(){ window.confirm = function(){ return true; }; var b=document.getElementById("pv-back-btn"); if (b) b.click(); })()`);
    const home = await waitFor(inLobby, 15000, 500);
    check("leaving the match goes back to Player Home", !!home);
    await page.setViewportSize({ width: W, height: H }); await sleep(1500);
    const g2 = await ev(GATE);
    check("upright on Player Home after a match: no gate, no dock", !g2.on && !g2.vis && !g2.td, g2);
    const h2 = await ev(HOME);
    check("…and Player Home is laid out as before the match", h2.pos === "sticky" && h2.oneRow && h2.wide <= 1, h2);
    await shot("42_home_after_match");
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
      for (const D of DEVICES.filter(d => d.engine === e && (!process.env.DEV || process.env.DEV.split("|").some(s => d.name.includes(s))))) {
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
