/* Battery: the game's always-on motion, held to what it costs.
 *
 * Measured 2026-12-26/27 in Chrome on a 120 Hz MacBook screen:
 *
 *   1. THE MATCH GLOWS. The turn banner, a playable lane, the Ocean drop
 *      zone, End Turn and the active seat pulse with box-shadow for the whole
 *      match. A box-shadow repaints on every frame its value changes, which is
 *      every display refresh (120 a second there). Each pulse now holds its
 *      ease-in-out value for 1/30 s (a linear() staircase under its
 *      `animation:` line): paints per 6 s went 3665 -> 920 in a real match,
 *      and every frame shown is a frame the smooth curve shows. This holds the
 *      staircase to the curve, so a later edit to a pulse's length or easing
 *      cannot leave a stale staircase that moves differently.
 *   2. THE PLAYER HOME BANNERS. Game Night and the clan prize play their
 *      sheen twice and rest. Their minute timer rebuilt an unchanged banner
 *      every minute, and a rebuilt banner plays the sheen again, so it ran 18 s
 *      of every minute (about half a CPU core while it ran). They now rebuild
 *      only when they would read differently. Checked here in a vm.
 *
 * Run:  node test_battery_frames.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const CLIENT = path.join(__dirname, "multiplayer/client");
const read = (f) => fs.readFileSync(path.join(CLIENT, f), "utf8");

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ FAIL: " + name + (extra !== undefined ? "  (" + extra + ")" : "")); }
}

// ── 1. The match glows ──────────────────────────────────────────────────────
// CSS ease-in-out is cubic-bezier(.42, 0, .58, 1).
function bezier(x1, y1, x2, y2) {
  const cx = (t) => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
  const cy = (t) => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  return (x) => { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (cx(m) < x) lo = m; else hi = m; } return cy((lo + hi) / 2); };
}
const easeInOut = bezier(.42, 0, .58, 1);
const CSS = read("css/preview.css");

console.log("\nthe match glows hold the same curve, 30 values a second");
const GLOWS = [["btn-pulse", 2.8, 1], ["banner-glow", 3.2, 1], ["slot-pulse", 2.8, 2], ["seat-glow", 2.8, 1]];
for (const [name, dur, uses] of GLOWS) {
  // The keyframes go there and back (0%,100% / 50%), so each half is one
  // timing-function segment: dur/2 seconds, 30 steps a second.
  const kf = CSS.match(new RegExp("@keyframes " + name + " \\{([\\s\\S]*?)\\n    \\}"));
  check(`${name}: keyframes go there and back (0%,100% then 50%)`, !!kf && /0%,\s*100%/.test(kf[1]) && /\b50%/.test(kf[1]));
  const N = Math.round(dur / 2 * 30);
  const decl = new RegExp("animation: " + name + " " + dur + "s ease-in-out infinite;\\n((?:\\s*/\\*[\\s\\S]*?\\*/\\n)?)\\s*animation-timing-function: linear\\(([^)]*)\\);", "g");
  const found = [...CSS.matchAll(decl)];
  const all = CSS.split("animation: " + name + " ").length - 1;
  check(`${name}: every use (${uses}) carries the staircase right under its animation line`, found.length === uses && all === uses, `${found.length} of ${all}`);
  for (const m of found) {
    const stops = [...m[2].matchAll(/(-?[\d.]+) ([\d.]+)% ([\d.]+)%/g)].map((s) => [+s[1], +s[2], +s[3]]);
    let worstV = 0, worstP = 0, joined = true;
    stops.forEach(([v, a, b], k) => {
      worstV = Math.max(worstV, Math.abs(v - easeInOut(k / N)));
      worstP = Math.max(worstP, Math.abs(a - k * 100 / N), Math.abs(b - (k + 1) * 100 / N));
      if (k && stops[k - 1][2] !== a) joined = false;
    });
    check(`${name}: ${N} steps, step k holds ease-in-out at k/${N} (worst ${worstV.toExponential(1)})`, stops.length === N && worstV < 2e-5 && worstP < 1e-3 && joined, `${stops.length} steps, value off ${worstV}, position off ${worstP}`);
    check(`${name}: ends on 1 at 100%`, /,\s*1 100%\s*$/.test(m[2]));
  }
}
// A browser without linear() must fall back to the curve itself, so the
// staircase may never sit in a custom property: an unsupported value there
// falls back to `ease`, not ease-in-out.
check("no staircase is routed through var()", !/animation-timing-function:\s*var\(/.test(CSS));

// ── 2. The Player Home banners ──────────────────────────────────────────────
// A host whose innerHTML writes are counted. Each write gives it a new first
// child, the way a real rebuild does.
function host() {
  let html = "", first = null;
  const h = { writes: 0, className: "", classList: { add() {} }, style: {} };
  Object.defineProperty(h, "innerHTML", { get: () => html, set: (v) => { html = v; h.writes++; first = { n: h.writes }; } });
  Object.defineProperty(h, "firstElementChild", { get: () => first });
  return h;
}
// The real clock, moved on by SHIFT so a countdown can change.
let SHIFT = 0;
const RealDate = Date;
class ShiftedDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + SHIFT); }
  static now() { return RealDate.now() + SHIFT; }
}

function load(file, ids, extra) {
  const made = [];
  const doc = {
    readyState: "complete", hidden: false,
    addEventListener() {},
    getElementById: (id) => ids[id] || null,
    querySelector: () => null,
    createElement: () => { const h = host(); made.push(h); return h; },
    body: { contains: () => true },
  };
  const ticks = [];
  const win = { document: doc };
  const ctx = vm.createContext(Object.assign({
    window: win, document: doc, console, Date: ShiftedDate,
    setInterval: (f) => { ticks.push(f); return ticks.length; }, clearInterval: () => {},
    setTimeout: () => 0, clearTimeout: () => {},
    fetch: () => Promise.reject(new Error("offline")), AbortController: class { abort() {} },
  }, extra || {}));
  vm.runInContext(read(file), ctx);
  return { win, ticks, made };
}

console.log("\nGame Night rebuilds only when it would read differently");
{
  SHIFT = 0;
  const gn = host();
  const { win, ticks } = load("js/game-night.js", { "cc-game-night": gn, "ph-panel-overview": {} });
  check("painted once at load", gn.writes === 1, gn.writes);
  win.__ccGameNightRender();
  check("opening Player Home again with nothing changed: no rebuild (the sheen stays at rest)", gn.writes === 1, gn.writes);
  ticks[ticks.length - 1]();
  check("the minute timer with nothing changed: no rebuild", gn.writes === 1, gn.writes);
  SHIFT = 2 * 86400000 + 3 * 3600000;
  ticks[ticks.length - 1]();
  check("the countdown moved on: rebuilt, so it never shows a stale time", gn.writes === 2, gn.writes);
  gn.innerHTML = "<div>something else wrote here</div>";
  const w = gn.writes;
  win.__ccGameNightRender();
  check("something else rewrote the host: painted back", gn.writes === w + 1 && /ccGN/.test(gn.innerHTML), gn.writes);
  SHIFT = 0;
}

console.log("\nthe clan prize rebuilds only when it would read differently");
{
  SHIFT = 0;
  const cp = host();
  const { win, ticks, made } = load("js/clan-prize.js", { "cc-clan-prize": cp, "ph-panel-overview": {} });
  check("painted once at load", cp.writes === 1, cp.writes);
  win.__ccClanPrizeRender();
  check("opening Player Home again with nothing changed: no rebuild", cp.writes === 1, cp.writes);
  ticks[ticks.length - 1]();
  check("the minute timer with nothing changed: no rebuild", cp.writes === 1, cp.writes);
  cp.innerHTML = "<div>something else wrote here</div>";
  const w = cp.writes;
  win.__ccClanPrizeRender();
  check("something else rewrote the host: painted back", cp.writes === w + 1 && /ccPrize/.test(cp.innerHTML), cp.writes);

  // The Clans tab's own copy (prizeNode) has its own minute timer.
  const season = { ends_ts: Math.floor(RealDate.now() / 1000) + 5 * 86400 };
  const before = ticks.length;
  const node = win.__ccClanPrize.node(season, [], { cta: "clans" });
  const tick = ticks[before];
  check("the Clans tab copy paints once when built", node.writes === 1 && typeof tick === "function", node.writes);
  tick();
  check("its minute timer with nothing changed: no rebuild", node.writes === 1, node.writes);
  SHIFT = 2 * 3600000;
  tick();
  check("its countdown moved on: rebuilt", node.writes === 2, node.writes);
  SHIFT = 0;
  void made;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
