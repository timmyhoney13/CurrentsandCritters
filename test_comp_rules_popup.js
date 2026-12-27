#!/usr/bin/env node
/* The Competitive rules popup: every way into a Competitive game asks first.
 *
 * Run:  node test_comp_rules_popup.js      (needs Google Chrome for the second half)
 *
 * The brief, 2026-12-26: the moment someone picks Competitive to CREATE a
 * game, or goes to JOIN someone else's, a cute popup says Competitive has
 * different rules: how Ocean Points (OP) are won, that winning unlocks icons,
 * that losing high up the ladder costs OP, who is King of the Critters, people
 * only, 15 seconds per card. A green Accept, a red Decline, both animated on
 * hover.
 *
 * First half (no browser): every entry point really is behind the popup, in
 * the right place, and every fact it states is read from the rule it states.
 * Second half: the real code and the real css/preview.css in headless Chrome,
 * at a laptop, a phone, and a phone held sideways: it opens, says the right
 * things, Accept answers yes, Decline and Escape answer no, and the buttons
 * are always on screen.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = __dirname;
const APP = fs.readFileSync(path.join(ROOT, "multiplayer/client/js/preview-app.js"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "multiplayer/client/css/preview.css"), "utf8");
const SRV = fs.readFileSync(path.join(ROOT, "multiplayer_server.py"), "utf8");

let failures = 0, checks = 0;
function check(cond, label) {
  checks++;
  if (cond) console.log("  PASS " + label);
  else { failures++; console.log("  FAIL " + label); }
}

// ── Lift real code out of preview-app.js ────────────────────────────────────
function balanced(src, start, open, close) {
  let i = src.indexOf(open, start), depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c; i++;
      while (i < src.length && src[i] !== q) { if (src[i] === "\\") i++; i++; }
      i++; continue;
    }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i); if (i < 0) return null; i += 2; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return src.slice(start, i + 1); }
    i++;
  }
  return null;
}
function sliceFn(src, name) {
  const start = src.search(new RegExp("\\bfunction\\s+" + name + "\\s*\\("));
  return start < 0 ? null : balanced(src, start, "{", "}");
}
function sliceConst(src, name) {
  const m = src.match(new RegExp("^\\s*const\\s+" + name + "\\s*=.*$", "m"));
  return m ? m[0].trim() : null;
}
function sliceConstArr(src, name) {
  const start = src.search(new RegExp("\\bconst\\s+" + name + "\\s*=\\s*\\["));
  if (start < 0) return null;
  const body = balanced(src, start, "[", "]");
  return body ? body + ";" : null;
}
// The body of the handler wired to one element's event.
function handlerBody(src, id, ev) {
  const at = src.indexOf(`document.getElementById("${id}").addEventListener("${ev}"`);
  return at < 0 ? "" : (balanced(src, src.indexOf("=>", at), "{", "}") || "");
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. EVERY WAY IN ASKS, AND EVERY FACT IS THE LIVE RULE
// ═══════════════════════════════════════════════════════════════════════════
console.log("\nEvery way into a Competitive game asks first");

const gateCall = /await ccCompRulesGate\(\{[^}]*\}\)/;
const fn = (n) => sliceFn(APP, n) || "";

const modeChange = handlerBody(APP, "nc-mode", "change");
check(/want === "competitive" \|\| want === "ranked"/.test(modeChange) && gateCall.test(modeChange),
      "picking Competitive or Competitive 1v1 in the Create Game modal asks");
check(/if \(!ok\) \{ applyNcMode\(before\); return; \}/.test(modeChange),
      "Decline puts the Mode back to what it was");
check(modeChange.indexOf("ccCompRulesGate") < modeChange.lastIndexOf("applyNcMode(want)"),
      "the mode only changes once the rules are accepted");

const create = handlerBody(APP, "nc-create-btn", "click");
check(/_ncIsCompetitive \|\| _ncIsRanked\) && !_ncCompRulesAccepted/.test(create) && gateCall.test(create),
      "Generate Current asks if the Mode never did");
check(create.indexOf("ccCompRulesGate") < create.indexOf('apiPost("/api/rooms"'),
      "and it asks before the room is made");
check(/function openNewCurrentModal\(opts\) \{\s*_ncCompRulesAccepted = false;/.test(APP),
      "every opening of the Create Game modal asks afresh");

const cc = fn("createCompMatch");
check(gateCall.test(cc) && cc.indexOf("ccCompRulesGate") < cc.indexOf("apiPost"),
      "the 1v1 Create Match button asks before it makes the room");

const jc = fn("joinCompMatch");
check(gateCall.test(jc) && jc.indexOf("ccCompRulesGate") < jc.indexOf("apiPost"),
      "the 1v1 Join as Player 2 button asks before it takes a seat");
check(jc.indexOf("savedP2") < jc.indexOf("ccCompRulesGate"),
      "a reconnect to your own match is not asked again");

const lb = fn("lbDoJoinRoom");
check(/room\.mode === "competitive" \|\| room\.mode === "ranked"/.test(lb) && gateCall.test(lb),
      "joining a Competitive table from Open Currents asks, both kinds");
check(lb.indexOf("ccCompRulesGate") < lb.indexOf("closeLobbyBrowser()"),
      "it asks before the browser closes, so Decline leaves you where you were");

const inv = fn("loadInvitedSeats");
check(/data\.ranked && !\(await ccCompRulesGate\(\{ mode: "ranked", action: "join" \}\)\)/.test(inv)
      && inv.indexOf("ccCompRulesGate") < inv.indexOf("autoJoinOpenSeat"),
      "an invite link to a Competitive table asks before it sits you down");
check(/_openCompJoinOverlay\(rid\)/.test(inv),
      "an invite to a 1v1 goes to the Join screen, whose button asks");
const fs_ = fn("fetchSeats");
check(/ranked: isRanked/.test(fs_) && /mode: isComp \? "competitive" : ""/.test(fs_),
      "the seat lookup says when a room is the free-for-all Competitive, without changing mode");

console.log("\nEvery fact it states is read from the rule itself");

// The rank table, as the game holds it.
const divsSrc = sliceConstArr(APP, "_COMP_RANK_DIVS");
check(!!divsSrc, "the rank table is where the popup reads it from");
const DIVS = divsSrc ? new Function(divsSrc.replace(/^const\s+_COMP_RANK_DIVS\s*=/, "return ")
  .replace(/Infinity/g, "1e9"))() : [];
const firstLoss = DIVS.find(d => d.loss < 0) || {};
const firstFfaLoss = DIVS.find(d => d.ffaBottom < 0) || {};
const king = DIVS.find(d => d.tier === "king") || {};
check(firstLoss.name === firstFfaLoss.name,
      "a 1v1 loss and a low free-for-all finish start to cost OP at the same rank (" + firstLoss.name + ")");
check(/window\.__ccCompRankDivs = \(\) => _COMP_RANK_DIVS;/.test(APP),
      "the table is published for the popup");
const facts = fn("_ccrFacts");
check(facts.indexOf(`name: "${firstLoss.name}", minCp: ${firstLoss.minCp}`) >= 0,
      `the fallback loss line is the table's: ${firstLoss.name}, ${firstLoss.minCp} OP`);
check(facts.indexOf(`let kingCp = ${king.minCp};`) >= 0,
      `the fallback crown is the table's: ${king.minCp} OP`);
const srvComp = Number((SRV.match(/^TURN_LIMIT_COMP\s*=\s*(\d+)/m) || [])[1]);
const appComp = Number((sliceConst(APP, "TURN_LIMIT_COMP_DEFAULT") || "").replace(/[^0-9]/g, ""));
check(srvComp === 15 && appComp === 15,
      "the popup's clock is the clock the server gives a Competitive room: 15 seconds");
check(/_rearm_turn_clock_after_play_locked/.test(SRV) && /if chosen\.kind in _CLOCK_PER_CARD_PLAY_KINDS:/.test(SRV),
      "and the server really does start it over after every card");

console.log("\nIt reads the way a player sees it");
const rulesSrc = fn("_ccrRules") + fn("_ccrBuild") + fn("ccCompRulesGate");
const strings = rulesSrc.match(/"[^"\n]*"|`[^`]*`/g) || [];
check(strings.every(x => x.indexOf("\u2014") < 0), "no em dash anywhere on it");
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
check(strings.every(x => !EMOJI.test(x)), "no emoji anywhere on it");
check(!/season/i.test(rulesSrc.replace(/\/\/.*$/gm, "")),
      "it never promises a season: Competitive has none");
check(/Competitive has different rules/.test(rulesSrc), "the title says Competitive has different rules");
check(/<span>Accept<\/span>/.test(rulesSrc) && /<span>Decline<\/span>/.test(rulesSrc),
      "the two buttons say Accept and Decline");
check(rulesSrc.indexOf("ccr-accept") < rulesSrc.indexOf("ccr-decline"), "Accept comes first, then Decline");

// ═══════════════════════════════════════════════════════════════════════════
//  2. ON SCREEN (a real browser, the real CSS, the real code)
// ═══════════════════════════════════════════════════════════════════════════
const CHROME = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find(p => fs.existsSync(p));

console.log("\nThe popup on screen");

const ART = ["hermit-crab", "king-of-the-critters", "barracuda", "spiny-lobster", "goliath-grouper",
             "bottlenose-dolphin", "emperor-penguin"];

function buildPage(tmp) {
  const parts = ["_ccrFacts", "_ccrRules", "_ccrBuild", "_ccrMoreHint", "_ccrKey", "ccCompRulesGate"].map(n => {
    const c = sliceFn(APP, n);
    if (!c) { console.error("FAIL: could not find function " + n + "() in preview-app.js"); process.exit(1); }
    return c;
  });
  const consts = [sliceConstArr(APP, "CCR_RANK_ICONS"), sliceConst(APP, "TURN_LIMIT_COMP_DEFAULT"),
                  sliceConst(APP, "COMP_FFA_MIN_PLAYERS"), divsSrc];
  if (consts.some(c => !c)) { console.error("FAIL: a constant the popup needs is missing"); process.exit(1); }
  fs.writeFileSync(path.join(tmp, "preview.css"), CSS);
  fs.mkdirSync(path.join(tmp, "avatars"), { recursive: true });
  for (const a of ART) {
    fs.copyFileSync(path.join(ROOT, "multiplayer/client/avatars", a + ".png"), path.join(tmp, "avatars", a + ".png"));
  }
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="preview.css">
<style>html,body{margin:0;background:#9fd3e6;min-height:100vh}
  /* Headless Chrome's virtual clock never advances a CSS animation, so the
     pop-in would be measured frozen on its first frame (84% scale). Measure
     the resting popup; the animations themselves are checked in the CSS. */
  #ccr-modal, #ccr-modal * { animation: none !important; }</style>
</head><body>
<button id="opener">Competitive</button>
<div id="out">RUNNING</div>
<script>
var _ccrOpen = null;
function _avSrc(u) { return String(u).split("/avatars/").join("avatars/"); }
// escHtml is not sliced: the brace counter cannot read the regex inside it.
function escHtml(s) { var d = document.createElement("div"); d.textContent = String(s == null ? "" : s); return d.innerHTML; }
${consts.join("\n")}
window.__ccCompRankDivs = function () { return _COMP_RANK_DIVS; };
${parts.join("\n")}

var R = { fail: [], info: {} };
function want(c, m) { if (!c) R.fail.push(m); }
function rgb(s) { var m = String(s).match(new RegExp("rgba?\\\\(([0-9]+), ([0-9]+), ([0-9]+)")); return m ? [+m[1], +m[2], +m[3]] : null; }
function inView(el) {
  var r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.top >= -1 && r.left >= -1
    && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
}
function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
// A real key goes to whatever has focus, which is not always the popup.
function key(k, target) {
  (target || document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
}
// The room lobby's invite panel stops Escape on document, in the capture
// phase, before any popup-level listener could hear it (found 2026-12-26 in
// the real app). Stand in for it, and for a game hotkey on Enter.
var LOBBY_ESC = 0, HOTKEYS = 0;
document.addEventListener("keydown", function (e) { if (e.key === "Escape") { LOBBY_ESC++; e.stopPropagation(); } }, true);
document.addEventListener("keydown", function () { HOTKEYS++; });

function run() {
  var shot = location.hash === "#shot-ranked" ? "ranked" : (location.hash === "#shot" ? "competitive" : "");
  if (shot) {
    ccCompRulesGate({ mode: shot, action: shot === "ranked" ? "join" : "create" });
    return sleep(1500).then(function () { document.getElementById("out").textContent = "SHOT"; });
  }
  document.getElementById("opener").focus();
  var p1 = ccCompRulesGate({ mode: "competitive", action: "create" });
  var p1b = ccCompRulesGate({ mode: "ranked", action: "join" });
  want(p1 === p1b, "a second call while it is up opened a second popup");
  var modal = document.getElementById("ccr-modal");
  return sleep(900).then(function () {
    want(getComputedStyle(modal).display === "flex", "the popup did not open");
    want(Number(getComputedStyle(modal).zIndex) > 9500, "it opens UNDER the Competitive overlay: z " + getComputedStyle(modal).zIndex);
    want(document.querySelectorAll("#ccr-modal").length === 1, "more than one popup in the page");
    want(modal.getAttribute("role") === "dialog" && modal.getAttribute("aria-modal") === "true", "it is not marked as a dialog");
    want(document.activeElement === document.getElementById("ccr-accept"), "Accept does not have the focus");
    var text = modal.textContent;
    R.info.text = text.replace(/\\s+/g, " ").trim();
    var rules = modal.querySelectorAll(".ccr-rule");
    want(rules.length === 6, "there are " + rules.length + " rules, not 6");
    [["op", "Ocean Points"], ["op", "OP"], ["icons", "unlock"], ["icons", "icon"],
     ["loss", "${firstLoss.name}"], ["loss", "${firstLoss.minCp} OP"], ["loss", "takes OP away"],
     ["king", "${Number(king.minCp).toLocaleString("en-US")} OP"], ["king", "King of the Critters"],
     ["people", "No bots"], ["people", "real"],
     ["clock", "15 seconds per card"], ["clock", "starts over"]].forEach(function (p) {
      var el = modal.querySelector('.ccr-rule[data-rule="' + p[0] + '"]');
      want(el && el.textContent.indexOf(p[1]) >= 0, "the " + p[0] + " rule does not say: " + p[1]);
    });
    want(text.indexOf("Competitive has different rules") >= 0, "the title is missing");
    want(text.indexOf("1v1") >= 0, "a 1v1 popup does not say it is the 1v1");
    want(text.indexOf("make your table") >= 0, "a create popup does not say so");
    want(text.indexOf("\\u2014") < 0, "an em dash reached the screen");
    var icons = modal.querySelectorAll(".ccr-icons img");
    want(icons.length === 6, "the icon row shows " + icons.length + " icons, not 6");
    var tops = [].map.call(icons, function (i) { return Math.round(i.getBoundingClientRect().top); });
    want(tops.every(function (t) { return t === tops[0]; }), "the six icons do not sit on one line: " + tops.join(","));
    var shelfLabel = document.getElementById("ccr-shelf-label");
    want(shelfLabel && /unlock/i.test(shelfLabel.textContent), "the icon row does not say what it is");
    var broken = [].filter.call(modal.querySelectorAll("img"), function (i) { return !(i.complete && i.naturalWidth > 0); });
    want(broken.length === 0, broken.length + " pictures did not load");
    var acc = document.getElementById("ccr-accept"), dec = document.getElementById("ccr-decline");
    var ga = rgb(getComputedStyle(acc).backgroundImage), gd = rgb(getComputedStyle(dec).backgroundImage);
    R.info.accept = ga; R.info.decline = gd;
    want(ga && ga[1] > ga[0] + 60 && ga[1] > ga[2] + 40, "Accept is not green: " + ga);
    want(gd && gd[0] > gd[1] + 80 && gd[0] > gd[2] + 60, "Decline is not red: " + gd);
    want(acc.getBoundingClientRect().left < dec.getBoundingClientRect().left
         || acc.getBoundingClientRect().top < dec.getBoundingClientRect().top, "Decline comes before Accept");
    want(inView(acc) && inView(dec), "a button is off screen at " + innerWidth + "x" + innerHeight);
    want(inView(document.getElementById("ccr-box")), "the popup runs off the screen at " + innerWidth + "x" + innerHeight);
    want(acc.getBoundingClientRect().height >= 40 && dec.getBoundingClientRect().height >= 40,
         "a button is too small to tap: " + acc.getBoundingClientRect().height);
    var body = document.getElementById("ccr-body");
    R.info.vp = [innerWidth, innerHeight];
    R.info.scrolls = body.scrollHeight > body.clientHeight + 1;
    want(body.classList.contains("ccr-more") === R.info.scrolls,
         "the fade that says there is more to read is " + (R.info.scrolls ? "missing" : "showing with nothing below"));
    if (R.info.scrolls) {
      body.scrollTop = body.scrollHeight;
      body.dispatchEvent(new Event("scroll"));
      want(!body.classList.contains("ccr-more"), "the fade stays after scrolling to the end");
      body.scrollTop = 0; body.dispatchEvent(new Event("scroll"));
    }
    R.info.box = [Math.round(document.getElementById("ccr-box").getBoundingClientRect().width),
                  Math.round(document.getElementById("ccr-box").getBoundingClientRect().height)];
    var title = document.getElementById("ccr-title");
    want(title.scrollWidth <= title.clientWidth + 1, "the title is cut off");
    // Keyboard: Tab only ever moves between the two buttons.
    key("Tab");
    want(document.activeElement === dec, "Tab from Accept did not go to Decline");
    key("Tab");
    want(document.activeElement === acc, "Tab from Decline did not come back to Accept");
    document.body.focus(); document.activeElement.blur();
    key("Tab", document.body);
    want(document.activeElement === acc, "Tab with focus outside the popup did not land on Accept");
    HOTKEYS = 0;
    key("x", document.body);
    want(HOTKEYS === 0, "a key leaked through the popup to the screen underneath");
    acc.click();
    return p1;
  }).then(function (v) {
    want(v === true, "Accept did not answer yes: " + v);
    return sleep(300);
  }).then(function () {
    var modal = document.getElementById("ccr-modal");
    want(getComputedStyle(modal).display === "none", "the popup stayed up after Accept");
    want(document.activeElement === document.getElementById("opener"), "focus did not go back where it was");
    var p2 = ccCompRulesGate({ mode: "ranked", action: "join" });
    return sleep(700).then(function () {
      var t = modal.textContent;
      want(t.indexOf("take your seat") >= 0, "a join popup does not say so");
      want(t.indexOf("3 to 8") >= 0, "the free-for-all popup does not say 3 to 8 players");
      want(t.indexOf("Finish near the top") >= 0, "the free-for-all popup talks about winning a 1v1");
      want(t.indexOf("finishing near the bottom") >= 0, "the free-for-all popup's loss line is the 1v1's");
      document.getElementById("ccr-decline").click();
      return p2;
    });
  }).then(function (v) {
    want(v === false, "Decline did not answer no: " + v);
    var p3 = ccCompRulesGate({ mode: "competitive", action: "join" });
    return sleep(500).then(function () {
      // Focus on <body> (a click on the backdrop does this), and the lobby's
      // own Escape handler armed: Escape must still answer.
      document.activeElement.blur();
      LOBBY_ESC = 0;
      key("Escape", document.body);
      want(LOBBY_ESC === 0, "Escape reached the screen underneath as well as the popup");
      return Promise.race([p3, sleep(1000).then(function () { return "no answer"; })]);
    });
  }).then(function (v) {
    want(v === false, "Escape with focus outside the popup did not answer no: " + v);
    want(LOBBY_ESC === 0, "the closed popup left Escape swallowed");
    key("Escape", document.body);
    want(LOBBY_ESC === 1, "after the popup closed, Escape no longer reaches the page");
    return sleep(300);
  }).then(function () {
    want(getComputedStyle(document.getElementById("ccr-modal")).display === "none", "the popup stayed up after Escape");
  });
}
run().catch(function (e) { R.fail.push("threw: " + (e && e.message || e)); }).then(function () {
  if (document.getElementById("out").textContent !== "SHOT") document.getElementById("out").textContent = JSON.stringify(R);
  // Run inside frame.html's exact-size iframe: hand the answer up.
  if (window.parent !== window) window.parent.postMessage(document.getElementById("out").textContent, "*");
});
<\/script></body></html>`;
}

// The hover animation lives in the stylesheet; Chrome's --dump-dom cannot
// hover, so read the rules themselves.
function cssRule(sel) {
  const at = CSS.search(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{"));
  return at < 0 ? "" : CSS.slice(at, CSS.indexOf("}", at));
}
check(/transform:\s*translateY\(-3px\) scale\(1\.05\)/.test(cssRule(".ccr-accept:hover"))
      && /transform:\s*translateY\(-3px\) scale\(1\.05\)/.test(cssRule(".ccr-decline:hover")),
      "both buttons lift when hovered");
check(/animation:\s*ccr-jelly/.test(cssRule(".ccr-accept:hover > span"))
      && /animation:\s*ccr-shake/.test(cssRule(".ccr-decline:hover > span"))
      && /animation:\s*ccr-shine/.test(cssRule(".ccr-btn:hover::after")),
      "Accept bounces, Decline shakes its head, and a shine sweeps both");
check(/@keyframes ccr-jelly/.test(CSS) && /@keyframes ccr-shake/.test(CSS) && /@keyframes ccr-shine/.test(CSS),
      "the hover keyframes exist");
check(/prefers-reduced-motion: reduce\)\s*\{\s*#ccr-modal, #ccr-modal \*/.test(CSS),
      "none of it moves for someone who asked for less motion");

if (!CHROME) {
  console.log("  (skipped: no Chrome/Chromium found)");
} else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-comprules-"));
  fs.writeFileSync(path.join(tmp, "page.html"), buildPage(tmp));
  // Headless Chrome will not make a window narrower than 500px, and loses
  // ~140px of its height to window chrome, so a phone is measured in an
  // iframe of exactly the phone's size, which is a real viewport of its own:
  // media queries, innerWidth and 100% all answer to the frame.
  fs.writeFileSync(path.join(tmp, "frame.html"), `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0}iframe{border:0;display:block}</style></head><body>
<div id="out">RUNNING</div>
<script>
var q = new URLSearchParams(location.search);
var f = document.createElement("iframe");
f.width = q.get("w"); f.height = q.get("h"); f.src = "page.html";
document.body.insertBefore(f, document.body.firstChild);
addEventListener("message", function (e) { document.getElementById("out").textContent = String(e.data); });
<\/script></body></html>`);
  const SIZES = [["laptop", 1280, 800], ["phone", 390, 844], ["phone sideways", 844, 390], ["small phone", 320, 568]];
  for (const [label, w, h] of SIZES) {
    let dom = "";
    try {
      dom = execFileSync(CHROME, [
        "--headless", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
        "--user-data-dir=" + path.join(tmp, "profile-" + w),
        "--window-size=1400,1100", "--virtual-time-budget=12000", "--dump-dom",
        "file://" + path.join(tmp, "frame.html") + "?w=" + w + "&h=" + h,
      ], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"], timeout: 90000 });
    } catch (e) {
      check(false, label + ": could not run Chrome: " + (e && e.message));
      continue;
    }
    const m = dom.match(/<div id="out">([\s\S]*?)<\/div>/);
    if (!m || m[1].trim() === "RUNNING") { check(false, label + ": the page produced no measurements"); continue; }
    const R = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
    for (const f of R.fail) check(false, label + " (" + w + "x" + h + "): " + f);
    if (!R.info.vp || R.info.vp[0] !== w || R.info.vp[1] !== h) {
      check(false, label + ": measured at " + (R.info.vp || []).join("x") + ", not " + w + "x" + h);
      continue;
    }
    if (!R.fail.length) {
      check(true, `${label} (${w}x${h}): opens, says all six rules, Accept is yes, Decline and Escape are no; `
        + `box ${R.info.box.join("x")}${R.info.scrolls ? ", rules scroll" : ""}`);
    }
  }
  if (!process.env.CC_KEEP_TMP) { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {} }
  else console.log("  (page kept at " + tmp + ")");
}

console.log(`\n${checks - failures} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
