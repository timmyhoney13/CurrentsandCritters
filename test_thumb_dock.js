#!/usr/bin/env node
/* The thumb dock: a touch screen held sideways plays the whole game with two
 * thumbs, and a mouse brings the computer table straight back.
 *
 * Run:  node test_thumb_dock.js            (needs Google Chrome + python3)
 *       node test_thumb_dock.js source     (no browser, no server)
 *
 * 1. SOURCE. What the dock may and may not do, read off the files: it never
 *    submits a move itself, every rule is scoped to it, and nothing it puts
 *    on screen has an em dash or an emoji.
 * 2. PLAY.   A real multiplayer_server.py and a real Chrome emulating an
 *    iPhone (with its notch and home bar) and an iPad, held sideways, played
 *    by touch: pick up a card, tap the glowing Ocean, pay, press the big
 *    button. Then the Menu, Messages, the Pool, turning the phone upright,
 *    and a mouse.
 *
 * WHY. Every one of these broke while it was being built, each time with
 * every other test passing: the big button never turned gold (a stronger
 * rule), Messages opened below the screen (a size the panel could not see),
 * a long name broke mid-word, and the whole page slid 20px sideways. Then a
 * real iPhone found what no emulator shows: buttons that "rarely" answered a
 * tap, and a friends' chat over the table that only a far-right tap closed.
 * And a screenshot from another browser (IMG_5921) found a table sized for a
 * keyboard that had long gone, words a browser had grown, and a big button
 * that a shorter screen pushed off the bottom.
 */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { spawn } = require("child_process");
const ROOT = __dirname, CLIENT = path.join(ROOT, "multiplayer/client");
const read = f => fs.readFileSync(path.join(CLIENT, f), "utf8");
const DOCK = read("js/thumb-dock.js"), APP = read("js/preview-app.js"), HTML = read("preview.html"), CSS = read("css/preview.css"), DEV = read("js/device-select.js");
let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name + (detail !== undefined ? "  → " + String(detail).slice(0, 400) : "")); } }
function done() { console.log(`\n${"=".repeat(42)}\nRESULT: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
const code = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
const strings = s => (code(s).match(/"(?:[^"\\\n]|\\.)*"/g) || []).join("\n");

// ── 1. SOURCE ─────────────────────────────────────────────────────────────
console.log("\nsource");
const at = HTML.indexOf("/js/thumb-dock.js?v="), app = HTML.lastIndexOf("/js/preview-app.js?v=");
check("the page loads the dock before the app", at > 0 && at < app);
check("the dock never submits a move itself", !/submitAction|fetch\s*\(|XMLHttpRequest|\.send\s*\(/.test(code(DOCK)));
const bridge = APP.slice(APP.indexOf("window.__ccTDBridge = {"), APP.indexOf("window.__ccTDBridge = {") + 9000);
check("a play goes through the game's own submitAction", /submitAction\(/.test(bridge));
check("and only if the server still offers that move", /play[\s\S]{0,900}?if \(!live\)/.test(bridge), bridge.slice(0, 120));
check("no em dash on screen", !/\u2014/.test(strings(DOCK)));
check("no emoji on screen", !/[\u{1F000}-\u{1FAFF}]/u.test(strings(DOCK)));
const scopeBad = (() => {
  const from = CSS.indexOf("/* ══ THE THUMB DOCK"), to = CSS.indexOf("/* ── THE ROTATE GATE");
  if (from < 0 || to < from) return "the THUMB DOCK / ROTATE GATE markers are missing";
  const blk = CSS.slice(from, to).replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
  const bad = [];
  blk.replace(/@media[^{]*\{/g, "").split("}").map(r => r.split("{")[0].trim()).filter(Boolean).forEach(sel => sel.split(/,(?![^(]*\))/).forEach(x => {
    x = x.trim();
    // Scoped, or one of the pieces only the dock adds (#td-*, .td-*), which
    // are display:none without it.
    if (!/^html\.cc-td\b/.test(x) && !/(#td-|\.td-)[\w-]+(\s*[:\w-]*)?$/.test(x)) bad.push(x);
  }));
  return bad.slice(0, 6).join(" | ");
})();
check("every dock rule is scoped to the dock", scopeBad === "", scopeBad);
check("the sizes live on <html>, where Messages and the toasts can see them",
  /^html\.cc-td \{[^}]*--td-Y0:/m.test(CSS) && /\(k\.indexOf\("--td-"\) === 0 \? root : g\)\.style\.setProperty/.test(DOCK));
check("the dock is only a match, only touch, only sideways", /var td = mobile && !up;/.test(DEV) && /var mobile = inGame && !!window\.CC_IS_MOBILE && tableUp\(\);/.test(DEV));
check("the four dialogs above #pv-game > * float again",
  /#pv-game > #move-confirm-modal, #pv-game > #end-turn-modal \{ position: fixed;/.test(CSS) && /#pv-game > #pv-afk-modal \{ position: fixed;/.test(CSS));
check("the page cannot slide sideways", /html\.cc-td #pv-game \{[^}]*overflow: clip;/.test(CSS));
check("a sideways swipe on the reef scrolls it", /const canPanX = \(box\) => thumbDock\(\) && box\.scrollWidth > box\.clientWidth \+ 2;/.test(APP));
// What an iPhone did on 2026-12-26 that a computer never shows.
check("a swipe on the Pool scrolls it, on the dock", /if \(thumbDock\(\)\) \{\s*const pool = el\.closest\("#pv-pool-wrap"\);\s*if \(pool\) return canPanY\(pool\) \? pool : null;/.test(APP));
check("an iPhone does not zoom in on a tapped box (maximum-scale=1, iOS only)",
  /var IOS = \/iP\(hone\|ad\|od\)\//.test(DEV) && /if \(IOS\) \{\s*NORMAL \+= ", maximum-scale=1\.0";/.test(DEV));
check("the invite sheet opens no keyboard on a touch screen", /if \(_wriCompose && !window\.CC_IS_MOBILE\) _wriCompose\.focus\(\);/.test(APP));
check("the chat left open in the room stays behind on a touch screen", /if \(window\.CC_IS_MOBILE && _chatPanelOpen\) pvcClosePanel\(\);/.test(APP));
check("the room's Start is pinned on screen on a touch or short screen",
  /@media \(max-height: 560px\), \(pointer: coarse\) \{[\s\S]{0,400}#pv-waiting-room \.wr-start-row \{\s*position: fixed;/.test(CSS));
check("Surf's Up is on the dock, not in the Menu", /html\.cc-td #pv-action-bar > #pv-surf-btn \{/.test(CSS) && !/td-menu-surf/.test(DOCK));
check("the turn chip keeps its words beside a full table", /html\.cc-td #td-top #pv-turn-banner \{[^}]*min-width: 176px;/.test(CSS));
// The second iPhone report (2026-12-26): buttons "rarely responding", and a
// friends' chat over the right of the table that only a far-right tap closed.
check("a button is pressed when the finger lifts, and the browser's own click is cancelled",
  /\(function fastTaps\(\) \{/.test(DOCK) && /e\.preventDefault\(\);\s*made = \{[^}]*\};\s*(unlight\(true\);\s*)?p\.click\(\);\s*\}, \{ capture: true, passive: false \}\);/.test(DOCK)
  && /var NOT = "input, textarea, select, label, \[contenteditable='true'\], \[draggable='true'\], \.pv-hand-card";/.test(DOCK));
check("no double-tap zoom anywhere on the dock", /html\.cc-td body \{ touch-action: manipulation; \}/.test(CSS));
check("Messages on the dock is this game's chat, with no list of other chats",
  /if \(pvcGameOnly\(\)\) \{ _pvcStashDraft\(\); pvcOpenRoom\(\); \}/.test(APP) && /html\.cc-td #pv-chat-back \{ display: none !important; \}/.test(CSS)
  && /const otherUnread = \(_chatMuted\("dm"\) \|\| pvcGameOnly\(\)\) \? 0 : pvcOtherUnread\(\);/.test(APP));
// The scrim stops at the rail itself (--td-rail-x), not at the reef's edge
// (--td-C1): with a card or payment panel standing beside the rail the reef
// ends further left, and the panel must be under the scrim too (2026-12-29).
check("an open Messages leaves the dock's buttons pressable", /html\.cc-td\.td-chat-open #td-chat-scrim \{ top: var\(--td-Y0\); right: var\(--td-rail-x\); \}/.test(CSS));
check("Surf's Up is never a dead button on the dock", /const _dock = document\.documentElement\.classList\.contains\("cc-td"\);\s*if \(btn && left > 0 && !_dock\) \{/.test(APP));
// The third iPhone report (IMG_5921, 2026-12-26): "some of the screen is cut
// off". The table was sized for the sliver left while a message was typed,
// a browser grew the rail's words, and under 310px the big button went off
// the bottom.
check("the dock measures the box it is drawn in, and re-fits whenever that box changes",
  /var s = screenBox\(\), W = s\.w, H = s\.h;/.test(DOCK) && /new ResizeObserver\(function \(\) \{ refit\(\); \}\)\.observe\(vp\);/.test(DOCK)
  && /addEventListener\("orientationchange"/.test(DOCK) && /addEventListener\("pageshow", refit\)/.test(DOCK) && /addEventListener\("visibilitychange"/.test(DOCK));
check("a keyboard never leaves the table at the sliver's size",
  /if \(!force && fitH && typing\(\) && H < fitH - 80\) return;/.test(DOCK) && /if \(wasUp && !up\) settle\(\);/.test(DOCK)
  && /if \(!root\.classList\.contains\("td-kb"\)\) fit\(\);\s*\/\/ A pick that the server no longer allows/.test(DOCK));
check("a browser's own text size cannot grow the table's words",
  /html\.cc-td, html\.cc-td body \{ -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; \}/.test(CSS));
check("INSPECT takes its own line on a narrow tray, never cut to fit",
  /html\.cc-td #pv-pool-area > \.pv-section-label \{[^}]*flex-wrap: wrap;[^}]*white-space: nowrap;/.test(CSS));
check("the Messages count stays inside the rail", /\.pv-btn-chat \.chat-badge \{ top: -11px; right: calc\(-1 \* var\(--td-rail-pad, 6px\)\);/.test(CSS));
check("the rail packs tighter on a short screen, then scrolls with the big button in sight",
  /var railIn = H - s\.st - top - 6 - s\.sb - 6 - 2;/.test(DOCK) && /function railCheck\(\)/.test(DOCK)
  && /html\.cc-td\.td-rail-scroll #pv-action-bar > #td-big \{ position: sticky; bottom: 0;/.test(CSS));
check("where the browser keeps the page off the screen's sides, the dock keeps further in",
  /var boxed = W > H && longSide > 0 && longSide - W >= 40;/.test(DOCK) && /--td-L: calc\(var\(--td-sl\) \+ var\(--td-edge\)\);/.test(CSS) && /--td-R: calc\(var\(--td-sr\) \+ var\(--td-edge\)\);/.test(CSS));
// The fourth report, in Safari (2026-12-27): "the buttons do not activate
// where they are, you have to click on the right side of it". Iphone.com.PNG
// shows why: after the switch to viewport-fit=cover the dock was drawn 956pt
// wide while a panel fixed to the right edge still sat where the 832pt page
// had put it, 124pt (both notch margins) out of place.
check("on an iPhone or iPad the viewport is never rewritten for the dock, and never viewport-fit=cover",
  /var THUMB = IOS \? NORMAL : "[^"]*viewport-fit=cover";/.test(DEV) && !/NORMAL \+= "[^"]*viewport-fit/.test(DEV));
check("the shut Friend Messages drawer is hidden, so it can never be seen or touched where a browser misplaces it",
  /#cc-msg-drawer \{[^}]*visibility: hidden;[^}]*transition: transform \.28s cubic-bezier\(\.4,0,\.2,1\), visibility 0s linear \.28s;/.test(CSS)
  && /#cc-msg-drawer\.open \{\s*transform: translateX\(0\); visibility: visible;/.test(CSS)
  && /#cc-msg-drawer\.ccm-page \{[^}]*visibility: visible;/.test(CSS));
check("a scroll the keyboard left behind is undone, so a touch lands where the panel is drawn (WebKit 254861)",
  /function refit\(\) \{\s*if \(!on\(\) \|\| root\.classList\.contains\("td-kb"\)\) return;\s*unscroll\(\); fit\(\); sync\(\);/.test(DOCK)
  && /function unscroll\(\) \{\s*if \(!on\(\) \|\| typing\(\)\) return;/.test(DOCK) && /Math\.abs\(\(vv\.scale \|\| 1\) - 1\) > 0\.01\) return;/.test(DOCK));
// "The touch response is very slow": a move is a round trip away (about
// 0.2 s from a phone) and the dock turns the browser's own tap flash off, so
// the press itself has to show, from the instant the finger lands.
check("every dock button shows a press the instant a finger lands, and it only dims: nothing moves under the finger",
  /down = \{ el: p, id: f\.identifier[^\n]*\n[^\n]*\n\s*if \(!p\.disabled[^\n]*light\(p\);/.test(DOCK)
  && /unlight\(true\);\s*p\.click\(\);/.test(DOCK)
  && /html\.cc-td \.td-pressed \{ filter: brightness\(\.\d+\); \}/.test(CSS));
// On an iPhone or iPad a tap is a hover first, and a tap whose hover makes
// something appear is taken by Safari as "show me": the click never comes,
// and the button needs a second tap. Anything shown on hover alone belongs
// inside @media (hover: hover).
function hoverReveals() {
  // The pay coin exists only while paying, and is always shown then.
  const OK = [/^\.pv-hand-card:hover \.pv-pay-discard-btn$/];
  const srcs = [];
  fs.readdirSync(path.join(CLIENT, "css")).filter(f => f.endsWith(".css")).forEach(f => srcs.push(["css/" + f, fs.readFileSync(path.join(CLIENT, "css", f), "utf8")]));
  fs.readdirSync(CLIENT).filter(f => f.endsWith(".html")).forEach(f => { const h = fs.readFileSync(path.join(CLIENT, f), "utf8"), re = /<style[^>]*>([\s\S]*?)<\/style>/g; let m; while ((m = re.exec(h))) srcs.push([f, m[1]]); });
  const bad = [];
  srcs.forEach(([name, raw]) => {
    const css = raw.replace(/\/\*[\s\S]*?\*\//g, ""), stack = [];
    let buf = "";
    for (let i = 0; i < css.length; i++) {
      const c = css[i];
      if (c === "{") {
        const pre = buf.trim(); buf = "";
        if (pre.startsWith("@")) { stack.push(pre); continue; }
        const j = css.indexOf("}", i), body = css.slice(i + 1, j); i = j;
        if (stack.some(p => /\(\s*(any-)?hover\s*:\s*hover\s*\)/.test(p))) continue;
        if (!/opacity\s*:\s*(1|0?\.[1-9])|visibility\s*:\s*visible|display\s*:\s*(?!none)[a-z]/.test(body)) continue;
        pre.split(/,(?![^(]*\))/).map(x => x.trim()).forEach(sel => {
          const m = /:hover(.*)$/.exec(sel);
          if (m && /\S/.test(m[1].replace(/::?[\w-]+(\([^)]*\))?/g, "")) && !OK.some(r => r.test(sel))) bad.push(name + ": " + sel);
        });
      } else if (c === "}") { stack.pop(); buf = ""; }
      else if (c === ";" && !stack.length) buf = "";
      else buf += c;
    }
  });
  return bad;
}
const reveals = hoverReveals();
check("nothing appears on hover alone where there is no real hover, so no first tap is swallowed", reveals.length === 0, reveals.join(" | "));

// 2026-12-27. Undo put the turn back with a card still picked up, so the
// card's panel stood where the Pool goes for the rest of the game; Undo asked
// in the browser's grey confirm() box; and after a match the match layout
// came back over Player Home, as the turn-sideways screen over every menu.
// The live checks are in test_undo_turn.js and test_menus_upright.js.
const block = (src, from) => {
  const i = src.indexOf("{", from); if (from < 0 || i < 0) return "";
  for (let k = i, d = 0; k < src.length; k++) { if (src[k] === "{") d++; else if (src[k] === "}" && --d === 0) return src.slice(from, k + 1); }
  return "";
};
const RESET = block(APP, APP.indexOf("function resetTurnStaging()"));
check("Undo lets go of the dock's pick", /window\.__ccThumb\.clear\(\)/.test(RESET), RESET.slice(0, 160));
check("a pick lasts only as long as the turn it was made in",
  /var pickTurn = "";/.test(DOCK) && /else if \(pickTurn !== turnNow\) \{ sel = null; mov = null; staged = null;/.test(DOCK));
const UNDO = block(APP, APP.indexOf('document.getElementById("pv-undo-btn").addEventListener("click"'));
check("Undo asks in the game's own popup, never the browser's confirm()",
  UNDO.length > 400 && /await _askUndo\(/.test(UNDO) && !/\bconfirm\(/.test(code(UNDO)), UNDO.length);
check("the popup is on the table, in the game's words",
  /<div id="undo-pop" hidden>/.test(HTML) && /id="undo-pop-keep">Keep playing</.test(HTML) && /#pv-game > #undo-pop \{ position: fixed; z-index: 9250; \}/.test(CSS));
check("the match layout is only for a table that is on screen",
  /function tableUp\(\)/.test(DEV) && /else if \(r\.mobile && !r\.gate\) setGame\(\);/.test(DEV));
check("a state that arrives after the room was left is dropped",
  /function applyServerPayload\(d\) \{\s*if \(!d \|\| d\.ok === false\) return false;[\s\S]{0,420}?if \(!roomId\) return false;/.test(APP));
check("the dock's redraw never redraws a game that was left", /rerender: \(\) => \{\s*if \(!roomId\) return;/.test(APP));
check("a lost room leaves the table the way Leave does",
  /_roomLostShown = false;\s*roomId = null;[\s\S]{0,320}?window\._bsSetVisible\?\.\(false\)/.test(APP));
// The sign-in chooser keeps its last pane after the screen goes away, so a
// guest's chooser says "guest" all game, and its Escape (document, capture)
// stopped the key before the Undo popup ever heard it.
check("the sign-in screen's Escape answers only while that screen is up",
  /AO_ESCAPES_TO = [\s\S]{0,1400}?addEventListener\("keydown", \(e\) => \{\s*if \(e\.key !== "Escape"\) return;[\s\S]{0,600}?const scr = \$a\("auth-screen"\);\s*if \(!scr \|\| scr\.classList\.contains\("hidden"\)\) return;/.test(APP));
check("the Undo popup hears Escape first and keeps it",
  /window\.addEventListener\("keydown", \(e\) => \{\s*if \(!_undoAsk \|\| e\.key !== "Escape"\) return;\s*e\.preventDefault\(\); e\.stopPropagation\(\);\s*_undoAsk\.done\(false\);\s*\}, true\);/.test(APP));
if (process.argv[2] === "source") done();

// ── 2. PLAY ───────────────────────────────────────────────────────────────
const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => fs.existsSync(p));
if (!CHROME) { console.log("\nSKIP: no Chrome found, the game was not played."); done(); }
const GAME = 8661 + (process.pid % 30), STATIC = 8621 + (process.pid % 30), DBG = 9621 + (process.pid % 40) * 4;
const sleep = ms => new Promise(x => setTimeout(x, ms));
const get = u => new Promise((ok, no) => { const q = http.get(u, s => { let b = ""; s.on("data", d => b += d); s.on("end", () => ok(b)); }); q.on("error", no); q.setTimeout(4000, () => q.destroy(new Error("timeout"))); });
async function waitFor(fn, ms, every = 250) { const t = Date.now() + ms; while (Date.now() < t) { try { const v = await fn(); if (v) return v; } catch (_) {} await sleep(every); } return null; }
class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.w = new Map(); this.errors = []; }
  static async open(u) { const ws = new WebSocket(u), c = new Cdp(ws);
    ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.method === "Runtime.exceptionThrown") c.errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text); const f = c.w.get(m.id); if (f) { c.w.delete(m.id); f(m); } });
    await new Promise((a, b) => { ws.addEventListener("open", a, { once: true }); ws.addEventListener("error", b, { once: true }); }); return c; }
  send(method, params) { const id = ++this.id; return new Promise(a => { const t = setTimeout(() => { this.w.delete(id); a(null); }, 20000); this.w.set(id, m => { clearTimeout(t); a(m); }); this.ws.send(JSON.stringify({ id, method, params: params || {} })); }); }
  async eval(x) { const v = await this.send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); return v && v.result && v.result.result ? v.result.result.value : undefined; }
  async json(x) { const v = await this.eval(`JSON.stringify(${x})`); return typeof v === "string" ? JSON.parse(v) : null; }
}
const state = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-state-"));
const HELP = `window.__t = {
  pay(){ return window.__ccGetPayload && window.__ccGetPayload(); },
  me(){ var p=this.pay(); return p && p.state && (p.state.players||[]).find(x=>x.index===p.viewer.seat_index); },
  myTurn(){ var p=this.pay(); return !!(p && p.viewer && p.viewer.can_act) && !(window.__ccPendingPay && window.__ccPendingPay()); },
  acts(){ return window.__ccLegalActions() || []; },
  hand(){ return (this.me()||{hand:[]}).hand.map(function(e){ return Number(e.entry_uid); }); },
  card(u){ return document.querySelector('#pv-hand .pv-hand-card[data-entry-uid="'+u+'"]'); },
  vis(e){ if(!e) return false; var cs=getComputedStyle(e), b=e.getBoundingClientRect(); return cs.display!=="none" && cs.visibility!=="hidden" && +cs.opacity>0 && b.width>0 && b.height>0; },
  pt(q){ var e = typeof q==="string" ? document.querySelector(q) : q; if(!e) return null; var b=e.getBoundingClientRect(); if(!b.width) return null;
    for (var fy of [.5,.35,.65,.2,.8]) for (var fx of [.5,.3,.7,.15,.85]) { var x=b.left+b.width*fx,y=b.top+b.height*fy,h=document.elementFromPoint(x,y); if(h&&(h===e||e.contains(h))) return [x,y]; } return null; },
  box(q){ var e=document.querySelector(q); if(!this.vis(e)) return null; var b=e.getBoundingClientRect(); return { w:Math.round(b.width), h:Math.round(b.height), on:b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1, hit:!!this.pt(e) }; },
  st(){ return window.__ccThumb && window.__ccThumb.state(); },
  /* Somewhere a finger can land that does nothing: the turn chip takes no taps
     (a seat would open that player's board). */
  calm(){ var b=document.getElementById("pv-turn-banner"), r=b&&b.getBoundingClientRect(); return r&&r.width ? [Math.round(r.left+r.width/2), Math.round(r.top+r.height/2)] : [Math.round(innerWidth/2), 12]; } };`;
// Everything on screen in its place: nothing off the glass or under another
// panel, buttons a thumb can hit, words that can be read, cards apart.
const LAYOUT = `(function(){ var o=[], t=window.__t, W=innerWidth, H=innerHeight; function q(s){return document.querySelector(s);} function R(e){ return e.getBoundingClientRect(); }
  ["#td-top","#pv-menu-btn","#pv-turn-banner","#pv-action-bar","#td-big","#pv-hand-zone","#pv-table"].forEach(function(s){ if(!t.vis(q(s))) o.push("missing "+s); });
  ["#td-top","#pv-center-strip","#td-cardbar","#pv-payment-mode-bar","#pv-action-bar","#td-big","#pv-chat-btn","#pv-help-btn","#pv-surf-btn","#pv-undo-btn"].forEach(function(s){ var e=q(s); if(!t.vis(e)) return; var b=R(e); if(b.left<-1||b.top<-1||b.right>W+1||b.bottom>H+1) o.push("off screen "+s); });
  var ps=["#td-top","#pv-center-strip","#td-cardbar","#pv-payment-mode-bar","#pv-action-bar"].map(q).filter(t.vis.bind(t));
  for (var i=0;i<ps.length;i++) for (var j=i+1;j<ps.length;j++){ var a=R(ps[i]), b=R(ps[j]); if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1) o.push("overlap "+ps[i].id+" "+ps[j].id); }
  /* The Pool stands left of the reef; a picked card's panel and the pay band stand beside the rail, right of it (2026-12-29). Under any of them is wrong. */
  var tb=R(q("#pv-table")); ["#pv-center-strip","#td-cardbar","#pv-payment-mode-bar"].map(q).filter(t.vis.bind(t)).forEach(function(s){ var b=R(s); if(tb.left<b.right-2&&b.left<tb.right-2&&tb.top<b.bottom-2&&b.top<tb.bottom-2) o.push("reef under "+s.id); });
  if (tb.right > R(q("#pv-action-bar")).left+2) o.push("reef under the dock");
  if (!t.vis(q("#pv-surf-btn"))) o.push("no Surf's Up on the dock");
  ["#pv-menu-btn","#pv-chat-btn","#pv-help-btn","#pv-surf-btn","#pv-undo-btn","#td-back","#td-big","#pv-draw-deck"].forEach(function(s){ var b=t.box(s); if(b&&(b.w<40||b.h<34||!b.hit)) o.push("small or covered "+s+" "+b.w+"x"+b.h); });
  document.querySelectorAll("#td-top *, #pv-action-bar *, #pv-center-strip *, #td-cardbar *, #pv-payment-mode-bar *").forEach(function(e){ if(e.id==="pv-turn-banner"||!t.vis(e)) return;
    if(![].some.call(e.childNodes,function(n){return n.nodeType===3&&n.textContent.trim();})) return; var f=parseFloat(getComputedStyle(e).fontSize); if(f<10.5) o.push("tiny "+f+"px "+(e.id||e.className)); });
  var xs=[].map.call(document.querySelectorAll("#pv-hand .pv-hand-card[data-entry-uid]"),function(e){var b=e.getBoundingClientRect(); return (b.left+b.right)/2;}); /* centres: a tilted card's box edge jumps at the middle of the fan */ for(var k=1;k<xs.length;k++) if(xs[k]-xs[k-1]<30){ o.push("hand cards "+Math.round(xs[k]-xs[k-1])+"px apart"); break; }
  // Can the page slide sideways? Asked by trying it, not read off scrollWidth:
  // the reef art behind the table is drawn 2.5% past every edge on purpose
  // and clipped, so #pv-game measures 20px wider than a phone without ever
  // being able to move. (It slid once, when it was overflow: hidden.)
  var slid = [document.scrollingElement, document.body, document.getElementById("pv-game")].some(function (e) {
    if (!e) return false; var x = e.scrollLeft; e.scrollLeft = x + 40; var moved = e.scrollLeft !== x; e.scrollLeft = x; return moved; });
  if (slid || document.documentElement.scrollWidth > W+1) o.push("the page slides sideways");
  /* The turn chip draws its two lines in ::before/::after with an ellipsis: measure them. */
  var bn=q("#pv-turn-banner"), cv=document.createElement("canvas").getContext("2d"), bcs=getComputedStyle(bn), room=bn.clientWidth-parseFloat(bcs.paddingLeft)-parseFloat(bcs.paddingRight);
  [["::before",bn.dataset.tdTitle],["::after",bn.classList.contains("td-hint-on")?bn.dataset.tdHint:""]].forEach(function(p){ if(!p[1]) return; var cs=getComputedStyle(bn,p[0]); cv.font=cs.fontStyle+" "+cs.fontWeight+" "+cs.fontSize+" "+cs.fontFamily;
    var w=cv.measureText(p[1]).width+(parseFloat(cs.letterSpacing)||0)*p[1].length; if(w>room+1) o.push("chip line cut: "+p[1]); });
  /* More players than fit: the strip scrolls, says so with a fade on the side
     there is more of, and every chip keeps its name. */
  var sts=q("#td-seats"); if (t.vis(sts) && sts.scrollWidth > sts.clientWidth+1) {
    if (getComputedStyle(sts).overflowX !== "auto") o.push("players cut off, and the strip does not scroll");
    if (!sts.classList.contains("td-more-r") && !sts.classList.contains("td-more-l")) o.push("players past the edge with no fade to say so");
  }
  if (t.vis(sts)) [].forEach.call(sts.querySelectorAll(".pv-seat:not(.pv-seat-empty)"), function(c){ if(!t.vis(c.querySelector(".pv-seat-name"))) o.push("a player chip with no name"); });
  document.querySelectorAll("#td-seats .pv-seat-me-badge").forEach(function(e){ if(!t.vis(e)) return; var r=R(e), nm=e.parentElement.querySelector(".pv-seat-name");
    if (t.vis(nm) && r.right > R(nm).left+0.5) o.push("YOU covers the name");
    for (var a=e.parentElement; a && a!==document.body; a=a.parentElement){ var cs=getComputedStyle(a); if(cs.overflowX!=="visible"||cs.overflowY!=="visible"){ var ar=R(a); if(r.top<ar.top-0.5||r.left<ar.left-0.5||r.right>ar.right+0.5) o.push("YOU clipped"); break; } } });
  var fl=[q("#draw-notif")].concat([].slice.call(document.querySelectorAll("#pv-toasts .pv-toast.show"))).filter(function(e){ return t.vis(e) && +getComputedStyle(e).opacity > 0; });
  for (var m=0;m<fl.length;m++) for (var n=m+1;n<fl.length;n++){ var A=R(fl[m]), B=R(fl[n]); if(A.left<B.right-1&&B.left<A.right-1&&A.top<B.bottom-1&&B.top<A.bottom-1) o.push("two notices on top of each other"); }
  if (t.vis(q("#pv-play-again-callout"))) o.push("the still-your-turn bubble is showing");
  return o.join("; "); })()`;

async function play(name, dev, bots) {
  console.log(`\n${name}, ${dev.w}x${dev.h}, ${bots + 1} players`);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-")); const port = DBG + (play.n = (play.n || 0) + 1);
  // --use-mock-keychain: a fresh profile otherwise asks the macOS keychain for
  // its cookie key, and while the Mac is locked every request waits forever.
  const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--mute-audio", "--use-mock-keychain", "--password-store=basic", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let c = null;
  const metrics = (w, h, land) => c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true,
    screenWidth: land ? dev.sw : dev.sh, screenHeight: land ? dev.sh : dev.sw, screenOrientation: { type: land ? "landscapePrimary" : "portraitPrimary", angle: land ? 90 : 0 } });
  const touch = async (x, y) => { await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, radiusX: 6, radiusY: 6, id: 1 }] }); await sleep(60); await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(420); };
  const tapOn = async q => { const p = await c.json(`window.__t.pt(${q})`); if (!p) return false; await touch(p[0], p[1]); return true; };
  const calm = async () => { const p = await c.json("window.__t.calm()"); await touch(p[0], p[1]); };
  try {
    const t = await waitFor(async () => JSON.parse(await get(`http://127.0.0.1:${port}/json/list`)).find(x => x.type === "page"), 20000);
    c = await Cdp.open(t.webSocketDebuggerUrl);
    await c.send("Runtime.enable"); await c.send("Page.enable");
    await metrics(dev.w, dev.h, true);
    await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    if (dev.insets) { try { await c.send("Emulation.setSafeAreaInsetsOverride", { insets: Object.assign({ top: 0, left: 0, right: 0, bottom: 0 }, dev.insets) }); } catch (_) {} }
    let lobby = null;
    for (let i = 0; i < 2 && !lobby; i++) {
      await c.send("Page.navigate", { url: `http://127.0.0.1:${STATIC}/_thumb_page.html?game_window=1` }); await sleep(2500);
      lobby = await waitFor(() => c.eval(`(function(){ function q(s){return document.querySelector(s);} function vis(e){ return e && e.getBoundingClientRect().width>0 && getComputedStyle(e).display!=="none"; }
        var sp=q("#cc-fs-splash"); if(sp) sp.style.display="none";
        var l=q("#auth-stats-lobby"); if(l&&l.classList.contains("visible")) return true; var go=q("#auth-guest-go-btn"), nk=q("#auth-guest-nick"); if(vis(go)){ nk.value="Thumb"; nk.dispatchEvent(new Event("input",{bubbles:true})); go.click(); return false; }
        var g=q("#auth-guest-btn"); if(vis(g)) g.click(); return false; })()`), 45000, 1500);
    }
    check("reached the lobby as a guest", !!lobby); if (!lobby) return;
    await sleep(1000);
    const set = (id, v) => c.eval(`(function(){var e=document.getElementById("${id}"); e.value="${v}"; e.dispatchEvent(new Event("input",{bubbles:true})); e.dispatchEvent(new Event("change",{bubbles:true}));})()`);
    await c.eval(`document.getElementById("stats-create-btn").click()`); await sleep(900); await set("nc-total", 1); await set("nc-ai", bots);
    await c.eval(`document.getElementById("nc-create-btn").click()`);
    await waitFor(() => c.eval(`!!document.getElementById("wr-start-btn") && document.getElementById("wr-start-btn").getBoundingClientRect().width>0`), 20000);
    await sleep(800); await c.eval(`document.getElementById("wr-start-btn").click()`); await sleep(1500);
    await c.eval(HELP); await c.eval(`(function(){ var b=document.querySelector('.ai-speed-btn[data-speed="fast"]'); if(b) b.click(); })()`);
    const turn = () => waitFor(async () => { await c.eval(HELP); return c.eval("window.__t.myTurn()"); }, 180000);
    check("the game starts and my turn comes", !!(await turn())); await sleep(1500);
    await calm();   // a real finger on the glass
    check("a touch puts the thumb dock on", !!(await waitFor(() => c.eval(`document.documentElement.classList.contains("cc-td")`), 4000)));
    // This Chrome reports a Mac with touch points, which is how an iPad
    // reports itself, so it gets what an iPhone and an iPad get: the page's
    // own viewport, at the screen's own size, never rewritten for the dock.
    { const vpm = await c.eval(`document.querySelector('meta[name=viewport]').content`);
      check("at the screen's own size, and the viewport Safari started with (no viewport-fit=cover)",
        vpm === "width=device-width, initial-scale=1.0, maximum-scale=1.0", vpm); }
    const lay = await c.eval(LAYOUT); check("everything in its place, a thumb wide and readable", lay === "", lay);
    let st = await c.json("window.__t.st()");
    check("the turn says what to do, and the big button says why it waits", st && st.kind === "turn" && /draw 2/i.test(st.hint) && st.big.off, JSON.stringify(st));

    // ── Play a card by touch ──
    const A = await c.json("window.__t.acts()");
    const a = A.filter(x => x.kind === "play_ocean" && x.cost_to_pay > 0)[0] || A.filter(x => x.kind === "play_ocean")[0] || A.filter(x => x.kind === "play_to_ocean")[0];
    if (a) {
      const before = await c.json("window.__t.hand()"), boardBefore = await c.eval("(window.__t.me().board||[]).length");
      await tapOn(`window.__t.card(${a.card_uid})`); await sleep(700);
      st = await c.json("window.__t.st()");
      check(`picking up ${a.face_name} lights where it can go`, st && st.kind === "card" && await c.eval(`!!document.querySelector(".td-tap")`), JSON.stringify(st));
      check("the card panel stands beside the rail, the Pool stays, and the name fits", await c.eval(`(function(){ var n=document.querySelector("#td-cardbar .tdc-name"), p=document.getElementById("pv-center-strip");
        return window.__t.vis(document.getElementById("td-cardbar")) && window.__t.vis(p) && n.scrollWidth<=n.clientWidth+1; })()`));
      const tgt = a.kind === "play_ocean" ? `document.querySelector("#pv-ocean-drop-zone .td-tap")` : `document.querySelector('.pv-ocean-hub[data-ocean-uid="${a.ocean_uid}"] .td-tap')`;
      await c.eval(`(function(){ var e=${tgt}, t=document.getElementById("pv-table"); if(!e) return; var r=e.getBoundingClientRect(), b=t.getBoundingClientRect(); t.scrollLeft += (r.left+r.width/2)-(b.left+b.width/2); })()`); await sleep(400);
      check("tapping the glowing spot takes it", await tapOn(tgt)); await sleep(900);
      st = await c.json("window.__t.st()");
      if (st && st.kind === "pay") {
        check("paying: the big button waits until enough are picked", st.big.off && !st.big.gold, JSON.stringify(st.big));
        const need = await c.eval("Number(window.__ccPendingPay().cost_to_pay)");
        for (const u of before.filter(u => u !== a.card_uid).slice(0, need)) { await tapOn(`window.__t.card(${u})`); await sleep(380); }
        await sleep(400); st = await c.json("window.__t.st()");
        check("then it turns gold", st && st.big.gold, JSON.stringify(st && st.big));
        const lay2 = await c.eval(LAYOUT); check("paying, everything still in its place", lay2 === "", lay2);
      } else check("a free card is ready to play with a gold button", st && st.kind === "staged" && st.big.gold, JSON.stringify(st));
      await tapOn(`"#td-big"`);
      const landed = await waitFor(async () => !(await c.json("window.__t.hand()")).includes(a.card_uid) && (await c.eval("(window.__t.me().board||[]).length")) >= boardBefore, 8000);
      check("the big button plays it", !!landed);
    } else console.log("  (no card to play this deal: the play checks did not apply)");

    // ── The Menu, Messages, the Pool ──
    await turn(); await sleep(1500);
    // Every click, and who made it: the dock (on the touch itself) or the
    // browser (its own click, which on the dock should never also come).
    await c.eval(`(function(){ window.__tdClicks=[]; if (window.__tdClickWatch) return; window.__tdClickWatch=1; window.addEventListener("click", function(e){ window.__tdClicks.push((e.target.id||e.target.className||e.target.tagName)+":"+(e.isTrusted?"browser":"dock")); }, true); })()`);
    const clicks = () => c.json(`(function(){ var k=window.__tdClicks||[]; window.__tdClicks=[]; return k; })()`);
    await tapOn(`"#pv-menu-btn"`); await sleep(500);
    { const k = await clicks(); check("one tap on a button is one press, made when the finger lifts", k.length === 1 && k[0] === "pv-menu-btn:dock", JSON.stringify(k)); }
    const m = await c.json(`(function(){ var d=document.getElementById("pv-menu-drop"), r=d.getBoundingClientRect(); function shown(id){ var e=document.getElementById(id); return e && getComputedStyle(e).display!=="none" ? e.textContent.trim() : ""; }
      return { open: d.classList.contains("open"), fits: r.bottom<=innerHeight+1 && r.right<=innerWidth+1 && r.left>=-1, surf: shown("td-menu-surf"), full: shown("td-menu-full"), fsOk: !!(document.fullscreenEnabled||document.webkitFullscreenEnabled), bg: getComputedStyle(d).backgroundImage }; })()`);
    check("the Menu opens on screen, solid", m && m.open && m.fits && /gradient/.test(m.bg), JSON.stringify(m));
    check("with Full Screen in it (Surf's Up is on the dock)", m && !m.surf && (m.full || !m.fsOk), JSON.stringify(m));
    await calm();
    check("a tap outside closes it", !(await c.eval(`document.getElementById("pv-menu-drop").classList.contains("open")`)));
    await tapOn(`"#pv-chat-btn"`); await sleep(800);
    const ch = await c.json(`(function(){ var p=document.getElementById("pv-chat-panel"), r=p.getBoundingClientRect(); return { open: p.classList.contains("open") && r.width>0, fits: r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1, r:[r.left,r.top,r.right,r.bottom].map(Math.round) }; })()`);
    check("Messages opens on the screen", ch && ch.open && ch.fits, JSON.stringify(ch));
    check("it is this game's chat, with no list of friends' chats to wander into",
      !!(await c.eval(`(function(){ var v=document.querySelector("#pv-chat-panel .pvc-view.active"); return !!v && v.id==="pv-chat-view-room" && getComputedStyle(document.getElementById("pv-chat-back")).display==="none"; })()`)));
    check("its close is a thumb wide", !!(await c.eval(`(function(){ var b=window.__t.box("#pv-chat-close"); return b && b.w>=44 && b.h>=44 && b.on && b.hit; })()`)));
    await tapOn(`"#pv-chat-close"`); await sleep(500);
    check("the close closes it", !(await c.eval(`document.getElementById("pv-chat-panel").classList.contains("open")`)));
    await tapOn(`"#pv-chat-btn"`); await sleep(700);
    { const r = await c.json(`(function(){ var p=document.getElementById("pv-chat-panel").getBoundingClientRect(), t=document.getElementById("pv-table").getBoundingClientRect(); return [Math.round(t.left+20), Math.round(t.top+t.height/2)]; })()`);
      await touch(r[0], r[1]); await sleep(500); }
    check("and so does a tap off it", !(await c.eval(`document.getElementById("pv-chat-panel").classList.contains("open")`)));
    if (await c.eval(`(function(){ var p=document.getElementById("pv-pool-wrap"); return !!p && p.scrollHeight > p.clientHeight + 4 && !!p.querySelector(".pv-pool-card"); })()`)) {
      await c.eval(`(function(){ window.__tdDrags=0; document.addEventListener("dragstart", function(){ window.__tdDrags++; }, true); document.getElementById("pv-pool-wrap").scrollTop = 0; })()`);
      const p0 = await c.json(`(function(){ var b=document.getElementById("pv-pool-wrap").getBoundingClientRect(); return [Math.round(b.left+b.width/2), Math.round(b.top+b.height*0.75), Math.round(b.top+b.height*0.15)]; })()`);
      await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p0[0], y: p0[1], radiusX: 6, radiusY: 6, id: 1 }] });
      for (let i = 1; i <= 10; i++) { await sleep(22); await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p0[0], y: p0[1] + (p0[2] - p0[1]) * i / 10, radiusX: 6, radiusY: 6, id: 1 }] }); }
      await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(900);
      const sw = await c.json(`({ top: document.getElementById("pv-pool-wrap").scrollTop, drags: window.__tdDrags })`);
      check("a swipe up the Pool scrolls it, and picks nothing up", sw && sw.top > 0 && sw.drags === 0, JSON.stringify(sw));
      // Back to the top, so the card read next is one a player can see.
      await c.eval(`document.getElementById("pv-pool-wrap").scrollTop = 0`); await sleep(1500);
    }
    if (await c.eval(`!!document.querySelector("#pv-pool-wrap .pv-pool-card")`)) {
      const h0 = (await c.json("window.__t.hand()")).length;
      const tapped = await tapOn(`"#pv-pool-wrap .pv-pool-card"`); await sleep(900);
      const z = await c.json(`({ open: document.getElementById("pv-zoom-modal").classList.contains("open"), go: window.__t.box("#td-zoom-go") })`);
      check("tapping a Pool card reads it, with Draw this card to press", tapped && z && z.open && z.go && z.go.on && z.go.hit && z.go.h >= 40 && (await c.json("window.__t.hand()")).length === h0, JSON.stringify(Object.assign({ tapped }, z)));
      await tapOn(`"#pv-zoom-close"`); await sleep(500);
    }
    // Messages open, then the dock's own buttons: they still press, and the
    // chat stays where it is (a first tap that only closed it read as a
    // button that did not work).
    {
      const chatOpen = () => c.eval(`document.getElementById("pv-chat-panel").classList.contains("open")`);
      const surf = () => c.eval(`document.getElementById("pv-surf-btn").textContent.trim()`);
      await tapOn(`"#pv-chat-btn"`); await sleep(700); await clicks();
      const s0 = await surf();
      await tapOn(`"#pv-surf-btn"`);
      const s1 = await waitFor(async () => { const s = await surf(); return s !== s0 ? s : null; }, 6000);
      check("with Messages open, Surf's Up still presses, and Messages stays open", !!s1 && await chatOpen(), JSON.stringify({ s0, s1 }));
      await tapOn(`"#pv-surf-btn"`);
      check("and pressed again it comes back", !!(await waitFor(async () => (await surf()) === s0, 6000)));
      // A chat left on the list of every chat (the room's All chat can leave
      // it there) opens on this game's chat at the table.
      await c.eval(`document.getElementById("pv-chat-back").click()`); await sleep(300);
      await tapOn(`"#pv-chat-btn"`); await sleep(500);
      await tapOn(`"#pv-chat-btn"`); await sleep(700);
      check("a chat left on the list of chats opens on this game's chat", !!(await c.eval(`(function(){ var v=document.querySelector("#pv-chat-panel .pvc-view.active"); return document.getElementById("pv-chat-panel").classList.contains("open") && !!v && v.id==="pv-chat-view-room"; })()`)));
      await tapOn(`"#pv-chat-btn"`); await sleep(500);
      check("and Messages closes it again", !(await chatOpen()));
      // A swipe that starts on a button is a swipe: nothing is pressed.
      const hb = await c.json(`window.__t.pt("#pv-help-btn")`); await clicks();
      await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: hb[0], y: hb[1], radiusX: 6, radiusY: 6, id: 1 }] });
      for (let i = 1; i <= 6; i++) { await sleep(20); await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: hb[0] - i * 7, y: hb[1] + i * 3, radiusX: 6, radiusY: 6, id: 1 }] }); }
      await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(600);
      const k = await clicks();
      check("a swipe that starts on a button presses nothing", !k.some(x => /^pv-help-btn/.test(x)), JSON.stringify(k));
    }
    const dlg = await c.json(`[["move-confirm-modal","open"],["end-turn-modal","open"],["pv-afk-modal","open"]].map(function(p){ var e=document.getElementById(p[0]); e.classList.add(p[1]); var r=e.getBoundingClientRect(), f=getComputedStyle(e).position; e.classList.remove(p[1]); return f==="fixed" && r.width>=innerWidth-1 && r.height>=innerHeight-1 ? "" : p[0]+" "+f; }).filter(Boolean).join(", ")`);
    check("a dialog covers the table, not squeezed into it", dlg === "", dlg);

    // ── The screen it is on (IMG_5921) ──
    {
      const sizes = () => c.json(`(function(){ var s=getComputedStyle(document.documentElement); return [s.getPropertyValue("--td-tray").trim(), s.getPropertyValue("--td-btn").trim(), s.getPropertyValue("--td-edge").trim()]; })()`);
      const short = Math.round(dev.h * 0.45);
      const full = JSON.stringify(await sizes());
      // A message typed while the keyboard makes the page short.
      await tapOn(`"#pv-chat-btn"`); await sleep(700);
      await c.eval(`(function(){ var t=document.querySelector("#pv-chat-panel textarea"); if (t) t.focus(); })()`);
      await metrics(dev.w, short, true); await sleep(800);
      const typed = JSON.stringify(await sizes());
      await metrics(dev.w, dev.h, true); await sleep(300);
      await c.eval(`document.activeElement && document.activeElement.blur()`); await sleep(1000);
      const after = JSON.stringify(await sizes());
      check("typing under a keyboard leaves the table its size, and the keyboard gone, it is all there", typed === full && after === full, JSON.stringify({ full, typed, after }));
      await tapOn(`"#pv-chat-btn"`); await sleep(500);
      // Short screens: the rail's buttons inside it, the big button on the
      // glass, INSPECT whole, the unread count inside the rail.
      const FITS = `(function(){ var o=[], bar=document.getElementById("pv-action-bar"), bb=bar.getBoundingClientRect(), H=innerHeight, cl=document.documentElement.classList;
        var big=document.getElementById("td-big").getBoundingClientRect(); if (big.top < bb.top - 1 || big.bottom > Math.min(bb.bottom, H) + 1) o.push("the big button is off the rail or the screen");
        if (!cl.contains("td-rail-scroll")) [].forEach.call(bar.children, function(e){ var r=e.getBoundingClientRect(); if (r.height && r.bottom > bb.bottom + 1) o.push("past the rail's foot: "+(e.id||e.className)); });
        var ib=document.getElementById("pv-pool-expand-btn"), tr=document.getElementById("pv-center-strip").getBoundingClientRect(), r=ib.getBoundingClientRect();
        if (ib.scrollWidth > ib.clientWidth + 1) o.push("INSPECT is wider than its pill"); if (r.left < tr.left + 1 || r.right > tr.right - 1) o.push("INSPECT is past the tray");
        var bd=document.getElementById("pv-chat-badge"), was=bd.getAttribute("style"), txt=bd.textContent; bd.style.display="block"; bd.textContent="3";
        var q=bd.getBoundingClientRect(); if (q.right > bb.right + 0.5) o.push("the unread count hangs past the rail"); if (was === null) bd.removeAttribute("style"); else bd.setAttribute("style", was); bd.textContent=txt;
        return o.join("; "); })()`;
      for (const h of [290, 250]) {
        await metrics(dev.w, h, true); await sleep(900);
        const f = await c.eval(FITS);
        check(`${h}px tall: every button on the rail and on the screen, INSPECT whole`, f === "", f);
      }
      // A browser with its own buttons down the side of the screen (the page
      // narrower than the screen): the dock keeps 12px in, not 6. Safari on a
      // notched iPhone is one now (it keeps the notch margins itself), so a
      // device that starts that way is shown the other kind of screen: a page
      // as wide as its screen, 6px in.
      const edgeNow = () => c.json(`(function(){ var b=document.getElementById("pv-action-bar").getBoundingClientRect(), t=document.getElementById("pv-center-strip").getBoundingClientRect(); return { edge: getComputedStyle(document.documentElement).getPropertyValue("--td-edge").trim(), right: Math.round(innerWidth - b.right), left: Math.round(t.left) }; })()`);
      const sl = (dev.insets && dev.insets.left) || 0, sr = (dev.insets && dev.insets.right) || 0;
      const boxedDev = dev.sw - dev.w >= 40;
      if (boxedDev) {
        const e0 = await edgeNow();
        check("Safari keeping the notch margins, the dock keeps 12px in from them", e0 && e0.edge === "12px" && e0.right === sr + 12 && e0.left === sl + 12, JSON.stringify(e0));
      }
      await c.send("Emulation.setDeviceMetricsOverride", { width: dev.w, height: dev.h, deviceScaleFactor: 2, mobile: true, screenWidth: boxedDev ? dev.w : dev.w + 124, screenHeight: dev.sh, screenOrientation: { type: "landscapePrimary", angle: 90 } });
      await sleep(900);
      const edge = await edgeNow();
      if (boxedDev) check("a page as wide as its screen keeps 6px in", edge && edge.edge === "6px" && edge.right === sr + 6 && edge.left === sl + 6, JSON.stringify(edge));
      else check("where the browser keeps the page off the screen's sides, the dock keeps 12px in", edge && edge.edge === "12px" && edge.right === sr + 12 && edge.left === sl + 12, JSON.stringify(edge));
      // The device's own screen back, at the same page size: no event says
      // so, and the dock is left fitted to a screen it is no longer on (as in
      // IMG_5921, where a table stayed sized for a keyboard). The next thing
      // that happens at the table puts it right.
      await metrics(dev.w, dev.h, true); await sleep(900);
      const stale = JSON.stringify(await sizes());
      await c.eval(`window.__ccThumb.sync()`); await sleep(300);
      const healed = JSON.stringify(await sizes());
      check("a change no event reported is put right by the next repaint, everything where it was", stale !== full && healed === full, JSON.stringify({ full, stale, healed }));
    }
    check("no JavaScript error the whole way", c.errors.length === 0, c.errors[0]);

    if (dev.phone) {
      // Upright: the table is covered and asks to be turned. Back: it returns.
      await metrics(dev.h + 50, dev.w, false);
      check("held upright, it asks to be turned", !!(await waitFor(() => c.eval(`(function(){ var g=document.getElementById("cc-rotate-gate"); return !!g && getComputedStyle(g).display!=="none"; })()`), 5000)));
      await metrics(dev.w, dev.h, true);
      check("turned back, the dock returns", !!(await waitFor(() => c.eval(`document.documentElement.classList.contains("cc-td") && getComputedStyle(document.getElementById("cc-rotate-gate")).display==="none"`), 5000)));
      // A mouse: the computer table, at once. A finger again: the dock.
      await sleep(1500);   // past the synthetic mouse events a touch leaves behind
      await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 300, y: 150 }); await sleep(40);
      await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 314, y: 158 });
      check("a mouse that moves brings the computer table back", !!(await waitFor(() => c.eval(`!document.documentElement.classList.contains("cc-td") && window.CC_DEVICE==="computer"`), 4000)));
      await calm();
      check("and a touch brings the dock back", !!(await waitFor(() => c.eval(`document.documentElement.classList.contains("cc-td")`), 4000)));
      const lay3 = await c.eval(LAYOUT); check("everything back in its place", lay3 === "", lay3);
    }
  } finally { try { chrome.kill("SIGKILL"); } catch (_) {} await sleep(400); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {} }
}
const server = spawn("python3", [path.join(ROOT, "multiplayer_server.py"), "--port", String(GAME)], { cwd: ROOT, stdio: "ignore",
  env: Object.assign({}, process.env, { FISH_ROOM_STATE_DIR: state, FISH_GAMES_HISTORY_DIR: state, FISH_COMPETITIVE_GAMES_DIR: state, FISH_STATS_PATH: path.join(state, "s.json") }) });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".woff2": "font/woff2" };
const MEM = {};   // the page and the app pointed at the local server, never written to disk
const web = http.createServer((q, s) => { const rel = decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "");
  if (MEM[rel]) { s.writeHead(200, { "Content-Type": MIME[path.extname(rel)] }); s.end(MEM[rel]); return; }
  const base = /^(horizontal|vertical|oceans)_cards\//.test(rel) ? ROOT : CLIENT; const f = path.join(base, rel);
  if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { "Content-Type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream" }); fs.createReadStream(f).pipe(s); }).listen(STATIC);
function cleanup() { try { server.kill("SIGTERM"); } catch (_) {} try { web.close(); } catch (_) {} try { fs.rmSync(state, { recursive: true, force: true }); } catch (_) {} }
process.on("exit", cleanup); ["SIGINT", "SIGTERM", "SIGALRM"].forEach(g => process.on(g, () => process.exit(1)));
(async () => {
  const patched = APP.replace(/window\.__FISH_API_BASE__\s*=\s*"[^"]*";/, `window.__FISH_API_BASE__ = "http://127.0.0.1:${GAME}";`);
  check("the app could be pointed at a local server", patched !== APP);
  MEM["_thumb_app.js"] = patched;
  MEM["_thumb_page.html"] = HTML.replace(/\/js\/preview-app\.js\?[^"]*/g, "/_thumb_app.js");
  check("the game server came up", !!(await waitFor(async () => /"ok"\s*:\s*true/.test(await get(`http://127.0.0.1:${GAME}/api/health`)), 60000)));
  // Safari keeps the notch margins itself now (no viewport-fit=cover), so
  // the page is the 852pt screen less 59pt each side, as in Chrome on an iPhone.
  await play("iPhone 15 in Safari, sideways", { w: 734, h: 342, sw: 852, sh: 393, phone: true, insets: { bottom: 21 } }, 3);
  await play("iPad Air in Safari, sideways", { w: 1180, h: 770, sw: 1180, sh: 820, insets: { bottom: 20 } }, 5);
  await play("iPhone SE in Safari, sideways, a full table", { w: 667, h: 320, sw: 667, sh: 375 }, 7);
  done();
})().catch(e => { console.error(e); process.exit(1); });
