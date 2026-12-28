#!/usr/bin/env node
/* Inspect only ever INSPECTS.
 *
 * "when you click inspect on a card then click on it have it zoom in on the
 * card like you are clicking on it in your hand. do not have it pick it up
 * for you if you click the card in the inspect screen." (2026-12-27, and the
 * same ask on 2026-11-13, whose fix was never shipped.)
 *
 * Inspect used to be two windows wearing one name. Off your turn it was a
 * reader: click a card, read it at full size. On your turn, with a pool draw
 * available, the very same click waited 200ms (to tell it from a double-click)
 * and then SUBMITTED the draw, took that card into your hand and closed the
 * window. So the one place in the game built for looking before you choose was
 * the one place where looking WAS choosing, and only on the turn where the
 * choice could not be taken back. The button says "Inspect", its tooltip says
 * "Browse all pool cards", and the in-game help says it "browses every card
 * sitting in the Pool at full size": the code was the only thing that
 * disagreed.
 *
 * It is one window now. A click opens the card big, whoever you are and
 * whenever you open it, with ‹ › to page through the rest of the Pool, the way
 * a card opened from your hand pages through your hand. Drawing is still a
 * click on the pool strip itself, or on the deck, where a click has always
 * meant "take this". With the draw gone, the 200ms timer goes too: the card
 * opens the moment it is clicked.
 *
 * What survives from an older bug, because it is still the thing that makes
 * Inspect feel broken: the grid must not be torn down under the pointer. A
 * browser fires `click` only on the element that saw both the press and the
 * release, so a rebuild in that gap sends the click to #pv-pm-grid, where
 * nothing is listening, and the card the player pressed does nothing at all.
 * renderPoolModal() therefore rebuilds only when the pool really changed.
 *
 * Run:  node test_pool_inspect_draw.js      (render half needs Google Chrome)
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT   = __dirname;
const CLIENT = path.join(ROOT, "multiplayer/client");
const read   = (p) => fs.readFileSync(path.join(CLIENT, p), "utf8");

const APP    = read("js/preview-app.js");
const HTML   = read("preview.html");
const CSS    = read("css/preview.css");
const ENGINE = fs.readFileSync(path.join(ROOT, "fish_game_all_in_one.py"), "utf8");

let pass = 0, fail = 0;
function check(cond, name, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ FAIL: " + name + (extra ? "  → " + extra : "")); }
}

// ── the slice of preview-app.js under test ──────────────────────────────────
function slice(from, to) {
  const a = APP.indexOf(from);
  const b = APP.indexOf(to, a < 0 ? 0 : a);
  if (a < 0 || b < 0) return "";
  return APP.slice(a, b);
}
const FN_MODAL = slice("  // \u2500\u2500 Pool overview modal", '  document.getElementById("pv-pool-expand-btn")');
const FN_DRAW  = slice("  function _drawFromPool(drawActions, faceUid) {", "  function renderPool(pool, actions)");
const FN_ZOOM  = slice("  function openZoom(uid, name, text, species, handEntries, handIdx) {", "  function closeZoom()");
const FN_ZOOMBG = slice("  function closeZoom()", "  // Arrow key navigation when zoom is open");
// Code without its comments: the comments above quote the old behaviour.
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
const MODAL = code(FN_MODAL);

// ── 1. Source guards ────────────────────────────────────────────────────────
console.log("\nInspect cannot play a move");

check(/function openPoolModal\(\)/.test(MODAL) && /function renderPoolModal\(\)/.test(MODAL),
      "openPoolModal/renderPoolModal were found in preview-app.js");
check(FN_DRAW.length > 100, "_drawFromPool() was found in preview-app.js");

// The point of the whole change: no path out of this window submits anything.
check(!/_drawFromPool\s*\(/.test(MODAL), "renderPoolModal() never calls _drawFromPool()");
check(!/submitAction\s*\(/.test(MODAL), "renderPoolModal() never calls submitAction()");
check(!/closePoolModal\s*\(\s*\)/.test(MODAL.replace(/function closePoolModal\(\)[\s\S]*?\n  }/, "")),
      "nothing in a card's click closes Inspect out from under the player");
// The timer existed only to separate "draw" from "zoom". Both are zoom now.
check(!/setTimeout\s*\(/.test(MODAL) && !/dblclick/.test(MODAL),
      "no 200ms click/double-click timer: the card opens the moment it is clicked");
check(/openZoom\(faceUid, face\.name, face\.text, face\.species, pages, i\)/.test(MODAL),
      "a card click opens it big with the whole Pool to page through, as the hand does");
check(/const pages = pool\.slice\(\);/.test(MODAL),
      "the pages are a copy, so a pool that changes under the big card does not reshuffle them");
check(/_zoomHandEntries = Array\.isArray\(handEntries\)/.test(FN_ZOOM) && /_zoomUpdateNav\(\);/.test(FN_ZOOM),
      "openZoom() still takes the list it pages through");
// A mouse double-click on a Pool card: the first click opens the big card,
// the second lands on the backdrop that just appeared under the pointer and
// would shut it again in the same breath (seen in Firefox and Edge).
check(/_zoomOpenedAt = Date\.now\(\);/.test(code(FN_ZOOM)) &&
      /if \(Date\.now\(\) - _zoomOpenedAt < 400\) return;\s*closeZoom\(\);/.test(code(FN_ZOOMBG)),
      "a double-click cannot shut the big card it just opened (400ms guard on the backdrop)");

// The grid still must not be rebuilt out from under the pointer.
check(/dataset\.poolSig/.test(MODAL), "renderPoolModal() keeps a signature of what the grid is already showing");
check(/gridEl\.innerHTML\s*=\s*""/.test(MODAL), "renderPoolModal() still has a rebuild path for a changed pool");
check(!/canDrawPool && canInteract,?\s*\]/.test(MODAL),
      "whether a draw is available is no longer part of the signature (it changes nothing in the grid)");

// Drawing still lives on the pool strip and the deck, untouched.
const FN_POOL = slice("  function renderPool(pool, actions) {", "  // ── Hand");
check(/_drawFromPool\(/.test(FN_POOL) || /_drawFromPool\(_poolDrawActions, faceUid\)/.test(APP),
      "the pool strip still draws from the pool");
const engineDraws = [...new Set(
  (ENGINE.match(/Action\(kind="draw", draw_from_pool=(\d+)\)/g) || [])
    .map(s => s.match(/draw_from_pool=(\d+)/)[1])
)].sort();
check(engineDraws.join(",") === "0,1",
      "the engine offers exactly draw_from_pool 0 and 1", "saw " + engineDraws.join(","));

// The window's own words must match what it does.
check(/Browses every card sitting in the Pool/.test(APP), "the in-game help still calls Inspect a browser");
check(!/to draw it"/.test(MODAL) && !/click any pool card to draw/i.test(MODAL),
      "Inspect no longer tells the player that clicking a card in it draws");
const hint = (MODAL.match(/hintEl\.textContent = "([^"]*)"/) || [])[1] || "";
check(/close this and pick it from the Pool/.test(hint), "on a turn with a pool draw it says where the draw is", hint);
check(!/\u2014/.test(hint), "and says it without an em dash", hint);

// ── 2. The real render, real CSS, real mouse events ─────────────────────────
const CHROME = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find(p => fs.existsSync(p));

function modalMarkup() {
  const i = HTML.indexOf('<div id="pv-pool-modal"');
  const e = HTML.indexOf('<div id="pv-pm-empty"');
  if (i < 0 || e < 0) return "";
  const close = HTML.indexOf("</div>", HTML.indexOf("</div>", e) + 6) + 6;
  return HTML.slice(i, close) + "</div></div>";
}

function page() {
  const MARKUP = modalMarkup();
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head>
<body><div id="pv-pool-modal"></div><pre id="out"></pre>
<script>
document.getElementById("pv-pool-modal").outerHTML = ${JSON.stringify(MARKUP)};
const seen = [], res = [];
function note(c, m, x) { res.push((c ? "PASS " : "FAIL ") + m + (c ? "" : "  -> " + (x||""))); }
let canInteract = false, _latestPool = [], _latestPoolActions = [];
let _poolDrawActions = null;
function setActions(a) { _latestPoolActions = a; _poolDrawActions = a.filter(x => x.kind === "draw"); }
const _pvAnim = { isBusy: () => false };
function imagePathForUid(u) { return "data:image/gif;base64,R0lGODlhAQABAAAAACw="; }
// The real openZoom pages through what it is handed: record what that is.
function openZoom(uid, name, text, species, entries, idx) {
  seen.push("ZOOM:" + uid + (Array.isArray(entries) ? "@" + idx + "/" + entries.length + ":" +
    entries.map(e => (e.faces && e.faces[0] ? e.faces[0].uid : e.uid)).join(",") : ""));
}
function showToast(m) { seen.push("TOAST:" + m); }
function submitAction(a) { seen.push("DRAW:" + JSON.stringify(a.pool_pick_uids)); }
${FN_MODAL}
${FN_DRAW}

// The engine's real first-draw action set (fish_game_all_in_one.py legal_actions)
const ACTIONS = [
  { kind: "draw", draw_from_pool: 0, index: 0 },
  { kind: "draw", draw_from_pool: 1, index: 1 },
  { kind: "play_to_ocean", card_uid: 501, index: 2 },
];
// Real pool entries: paired faces, as last_live_game_state.json has them.
const POOL = [
  { entry_uid: 79, faces: [{ uid: 79, name: "Flying Fish", species: "Baitfish", text: "" },
                           { uid: 80, name: "Mandarin Goby", species: "N/A", text: "" }] },
  { entry_uid: 9,  faces: [{ uid: 9,  name: "Horned Puffin", species: "Bird", text: "" }] },
  { entry_uid: 33, faces: [{ uid: 33, name: "Sea Star", species: "Invertebrate", text: "" }] },
  { entry_uid: 44, faces: [{ uid: 44, name: "Kelp", species: "N/A", text: "" }] },
];
const cards = () => document.querySelectorAll("#pv-pm-grid .pv-pm-card");
const first = () => cards()[0];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function at(el) {
  const r = el.getBoundingClientRect();
  return { bubbles: true, cancelable: true, view: window,
           clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
}
function press(el, o) { el.dispatchEvent(new MouseEvent("mousedown", o)); }
function release(el, o) { el.dispatchEvent(new MouseEvent("mouseup", o)); }
function fullClick(el) { const o = at(el); press(el, o); release(el, o); el.dispatchEvent(new MouseEvent("click", o)); }
function drew() { return seen.filter(s => s.startsWith("DRAW:")); }
function zoomed() { return seen.filter(s => s.startsWith("ZOOM:")); }
function open_() { return document.getElementById("pv-pool-modal").classList.contains("open"); }
function hint() { const h = document.getElementById("pv-pm-hint"); return h.style.display === "none" ? "" : h.textContent; }

(async () => {
  // A. ON YOUR TURN, with a pool draw sitting right there, a click READS the
  //    card, at once, with the whole Pool to page through. This is the bug.
  canInteract = true; _latestPool = POOL; setActions(ACTIONS);
  openPoolModal();
  const a = first();
  note(!!a, "the Inspect grid renders the pool");
  note(a && getComputedStyle(a).cursor === "pointer", "an Inspect card still looks clickable");
  seen.length = 0;
  if (a) fullClick(a);
  note(zoomed().length === 1, "the card opens the moment it is clicked, with no wait", JSON.stringify(seen));
  await sleep(320);
  note(drew().length === 0, "on your turn, a click in Inspect draws NOTHING", JSON.stringify(seen));
  note(zoomed().length === 1 && zoomed()[0] === "ZOOM:79@0/4:79,9,33,44",
       "it opens THAT card, as card 1 of the 4 in the Pool", JSON.stringify(seen));
  note(open_(), "and Inspect stays open behind the card", JSON.stringify(seen));
  note(/close this and pick it from the Pool/.test(hint()), "the window says where the draw is", hint());

  // A2. any card, not just the first
  seen.length = 0;
  fullClick(cards()[2]);
  note(zoomed().length === 1 && zoomed()[0] === "ZOOM:33@2/4:79,9,33,44", "the third card opens as card 3 of 4", JSON.stringify(seen));

  // B. the same off your turn, which always worked and must keep working
  seen.length = 0;
  canInteract = false; setActions(ACTIONS.filter(x => x.kind !== "draw"));
  renderPoolModal();
  fullClick(first());
  await sleep(320);
  note(drew().length === 0 && zoomed().length === 1,
       "off your turn, a click still opens the card", JSON.stringify(seen));
  note(hint() === "", "and there is no draw to point at", hint());

  // C. a click that straddles a 1s poll re-render still reaches its card
  seen.length = 0;
  canInteract = true; setActions(ACTIONS);
  renderPoolModal();
  const b = first();
  const ob = at(b);
  press(b, ob);
  renderPoolModal();                      // the poll lands mid-click
  const b2 = first();
  note(b2 === b, "a poll re-render with an unchanged pool keeps the very card being pressed");
  const target = (b2 === b) ? b : document.getElementById("pv-pm-grid");
  release(target, ob);
  target.dispatchEvent(new MouseEvent("click", ob));
  await sleep(320);
  note(zoomed().length === 1 && drew().length === 0,
       "a click across a poll re-render still opens the card, and draws nothing",
       JSON.stringify(seen));

  // D. losing or gaining the right to draw changes nothing in here, and does
  //    not rebuild the cards under the pointer
  seen.length = 0;
  const d0 = first();
  setActions(ACTIONS.filter(x => x.kind !== "draw"));
  renderPoolModal();
  const d1 = cards().length, same1 = first() === d0;
  setActions(ACTIONS);
  renderPoolModal();
  const d2 = cards().length, same2 = first() === d0;
  note(d1 === 4 && d2 === 4, "the grid is the same window whether or not a draw is available");
  note(same1 && same2, "and a change in whether you can draw does not rebuild it");

  // E. a DOUBLE click: still nothing drawn, and only the card that was clicked
  seen.length = 0;
  renderPoolModal();
  const e1 = first(); const oe = at(e1);
  e1.dispatchEvent(new MouseEvent("click", oe));
  e1.dispatchEvent(new MouseEvent("click", oe));
  e1.dispatchEvent(new MouseEvent("dblclick", oe));
  await sleep(320);
  note(drew().length === 0 && zoomed().every(z => z.startsWith("ZOOM:79@")),
       "a double-click draws nothing and opens nothing else", JSON.stringify(seen));

  // F. the pool really changing does rebuild the grid, and the pages with it
  seen.length = 0;
  _latestPool = POOL.slice(0, 3);
  renderPoolModal();
  note(cards().length === 3, "a pool that actually changed is redrawn");
  fullClick(cards()[2]);
  note(zoomed()[0] === "ZOOM:33@2/3:79,9,33", "and its cards page through the new Pool", JSON.stringify(seen));
  _latestPool = POOL;
  renderPoolModal();
  note(cards().length === 4, "and redrawn again when it changes back");

  // G. an empty pool says so, and refills cleanly
  seen.length = 0;
  _latestPool = [];
  openPoolModal();
  note(cards().length === 0 && document.getElementById("pv-pm-empty").style.display === "",
       "an empty pool shows the empty note");
  note(hint() === "", "with no card hint over an empty window", hint());
  _latestPool = POOL;
  renderPoolModal();
  note(cards().length === 4 && document.getElementById("pv-pm-empty").style.display === "none",
       "and the grid comes back when the pool refills");

  // H. reopening the window after a close still reads, still never draws
  seen.length = 0;
  closePoolModal();
  openPoolModal();
  fullClick(first());
  await sleep(320);
  note(zoomed().length === 1 && drew().length === 0,
       "reopening Inspect still opens cards and still draws nothing", JSON.stringify(seen));

  document.getElementById("out").textContent = res.join("\\n");
})().catch(e => {
  document.getElementById("out").textContent = "FAIL harness threw: " + (e && e.message);
});
</script></body></html>`;
}

if (!CHROME) {
  console.log("\n(skipping the render half: Google Chrome not found)");
} else if (!modalMarkup()) {
  check(false, "the pool modal markup was found in preview.html");
} else {
  console.log("\nthe real Inspect modal, real CSS, real mouse events");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-inspect-"));
  const file = path.join(tmp, "inspect.html");
  fs.writeFileSync(file, page());
  let dom = "";
  try {
    dom = execFileSync(CHROME, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
      `--user-data-dir=${path.join(tmp, "profile")}`,
      "--window-size=1200,900", "--virtual-time-budget=12000",
      "--dump-dom", "file://" + file,
    ], { encoding: "utf8", maxBuffer: 64e6, timeout: 90000, stdio: ["ignore", "pipe", "ignore"] });
  } catch (e) {
    check(false, "Chrome ran the Inspect modal", e.message);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(dom);
  const report = m ? m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim() : "";
  if (!report) check(false, "the Inspect modal reported back");
  else report.split("\n").forEach((line) => {
    const okLine = line.startsWith("PASS ");
    check(okLine, "  " + line.replace(/^(PASS|FAIL) /, ""));
  });
}

console.log(`\n${fail === 0 ? "All " + pass + " checks passed." : pass + " passed, " + fail + " FAILED."}`);
process.exit(fail === 0 ? 0 : 1);
