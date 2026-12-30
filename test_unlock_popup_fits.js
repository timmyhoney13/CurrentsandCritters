#!/usr/bin/env node
/* A new animal's popup ("New Animal Unlocked!", Equip Now / Not Now) on 21
 * screens, in all three browser engines: is the whole card on the glass, can
 * a finger reach every part of both buttons, and does the fade under the
 * words show exactly when there are more words below?
 *
 * WHY (2026-12-29): "when you get an avatar in the game when you are on
 * mobile the option to equip it or just acknowledge it goes off the screen".
 * The popup was a 540px column centred in a screen it could not scroll: on a
 * phone held sideways (304 to 356px tall) both buttons sat 57 to 92px below
 * the glass. Now the buttons are pinned to the card's foot, the words scroll
 * between, the picture shrinks with the height, and a short screen wider
 * than it is tall puts the picture beside the words.
 *
 * The page is served from this checkout with its API pointed at a closed
 * local port, so nothing here can reach the live game. The popup is opened
 * the way the game opens it (window.__fishQueueAnimalUnlock) with the three
 * animals that stretch it most: the Mantis Shrimp (the most words), the
 * Summer Skin Mandarin Goby (the longest name) and the Emperor Penguin (the
 * fewest words).
 *
 * Run:  node test_unlock_popup_fits.js          (~2 min)
 *       node test_unlock_popup_fits.js webkit   (only that engine)
 *       SHOTS=/some/folder node test_unlock_popup_fits.js
 */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = process.env.CC_ROOT || __dirname, CLIENT = path.join(ROOT, "multiplayer/client");
const ONLY = process.argv.slice(2).filter(a => /^(webkit|chromium|firefox)$/.test(a));
const SHOTS = process.env.SHOTS || "";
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

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const APP = fs.readFileSync(path.join(CLIENT, "js/preview-app.js"), "utf8").replace(/window\.__FISH_API_BASE__\s*=\s*"[^"]*";/, 'window.__FISH_API_BASE__ = "http://127.0.0.1:9";');
if (!/__FISH_API_BASE__ = "http:\/\/127\.0\.0\.1:9"/.test(APP)) { console.log("FAIL: could not point the page away from the live API"); process.exit(1); }
const HTML = fs.readFileSync(path.join(CLIENT, "preview.html"), "utf8").replace(/\/js\/preview-app\.js\?[^"]*/g, "/_t_app.js");
const web = http.createServer((q, s) => {
  const rel = decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "");
  if (rel === "_t_app.js") { s.writeHead(200, { "Content-Type": "text/javascript" }); s.end(APP); return; }
  if (rel === "_t_page.html") { s.writeHead(200, { "Content-Type": "text/html" }); s.end(HTML); return; }
  const f = path.join(CLIENT, rel);
  if (!f.startsWith(CLIENT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { "Content-Type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream" }); fs.createReadStream(f).pipe(s);
});
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const UA_ANDROID = "Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const UA_FF_ANDROID = "Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0";
// [engine, name, width, height, user agent, touch]: the page's own size, so
// a phone's is the screen less its browser's bars.
const S = [
  ["webkit", "iPhone SE upright, Safari", 375, 548, UA_IPHONE, true],
  ["webkit", "iPhone 16 Pro Max upright, Safari", 440, 810, UA_IPHONE, true],
  ["webkit", "iPhone 16 Pro Max sideways, Chrome iOS", 832, 310, UA_IPHONE, true],
  ["webkit", "iPhone SE sideways, Safari", 667, 323, UA_IPHONE, true],
  ["webkit", "old iPhone upright", 320, 460, UA_IPHONE, true],
  ["webkit", "old iPhone sideways", 480, 268, UA_IPHONE, true],
  ["webkit", "iPad upright", 820, 1106, null, true],
  ["webkit", "iPad sideways", 1180, 746, null, true],
  ["webkit", "Mac Safari", 1440, 789, null, false],
  ["chromium", "Android upright", 360, 560, UA_ANDROID, true],
  ["chromium", "Android small sideways", 640, 296, UA_ANDROID, true],
  ["chromium", "Android sideways", 780, 304, UA_ANDROID, true],
  ["chromium", "Galaxy Fold inner", 673, 841, UA_ANDROID, true],
  ["chromium", "laptop", 1280, 720, null, false],
  ["chromium", "laptop, low window", 1366, 540, null, false],
  ["chromium", "very low window", 1024, 420, null, false],
  ["chromium", "narrow desktop window", 500, 700, null, false],
  ["firefox", "Android upright, Firefox", 360, 560, UA_FF_ANDROID, true],
  ["firefox", "Android sideways, Firefox", 780, 304, UA_FF_ANDROID, true],
  ["firefox", "Windows, Firefox", 1280, 720, null, false],
  ["firefox", "Windows low window, Firefox", 1280, 500, null, false],
];
const ANIMALS = ["mantis-shrimp", "summer-skin-goby", "emperor-penguin"];
// The page reaching for the API it was pointed away from is expected noise.
const NOISE = /127\.0\.0\.1:9|Failed to fetch|NetworkError|Load failed|firebase|gstatic|access control|CORS|theme-song/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log("\n  ✗ FAIL: the whole run took over 10 minutes"); process.exit(1); }, 10 * 60 * 1000).unref();

(async () => {
  const found = findEngines();
  const engines = ["webkit", "chromium", "firefox"].filter(e => !ONLY.length || ONLY.includes(e));
  const ready = engines.filter(e => found[e]), missing = engines.filter(e => !found[e]);
  missing.forEach(e => console.log(`SKIP ${e}: no playwright-core with its browser installed (npx playwright install ${e})`));
  if (!ready.length) { console.log("\nSKIP: no browser engine to test with here."); process.exit(0); }
  await new Promise(r => web.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${web.address().port}/_t_page.html`;
  let pass = 0, fail = 0;
  await Promise.all(ready.map(async eng => {
    const pw = require(found[eng].dir);
    const browser = await pw[eng].launch(found[eng].launch);
    const lines = [];
    try {
      for (const [, name, w, h, ua, touch] of S.filter(s => s[0] === eng)) {
        const opts = { viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: touch };
        if (ua) opts.userAgent = ua;
        if (eng !== "firefox" && touch) opts.isMobile = true;   // Firefox has no mobile mode to ask for
        const ctx = await browser.newContext(opts);
        const page = await ctx.newPage();
        const errs = []; page.on("pageerror", e => errs.push(String(e && e.message || e)));
        await page.goto(url, { waitUntil: "load", timeout: 60000 }).catch(e => errs.push("goto " + e.message));
        const up = await page.waitForFunction(() => typeof window.__fishQueueAnimalUnlock === "function", null, { timeout: 30000 }).then(() => true, () => false);
        await sleep(800);
        lines.push(`\n${name}  (${eng}, ${w}x${h})`);
        if (!up) { fail++; lines.push("  ✗ FAIL: the page never got as far as the popup's code: " + errs.slice(0, 3).join(" | ")); await ctx.close(); continue; }
        for (const id of ANIMALS) {
          await page.evaluate(() => { const sp = document.getElementById("cc-fs-splash"); if (sp) sp.style.display = "none"; });
          await page.evaluate(id => window.__fishQueueAnimalUnlock(id), id);
          const open = await page.waitForFunction(() => document.getElementById("animal-unlock-overlay").classList.contains("open"), null, { timeout: 4000 }).then(() => true, () => false);
          await sleep(800);   // the card's pop-in
          const m = await page.evaluate(() => {
            const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
            // 21 points over each button, away from its rounded corners: what does a finger there reach?
            const hit = s => { const e = document.querySelector(s), b = e.getBoundingClientRect(); let ok = 0, n = 0;
              for (let i = 1; i < 8; i++) for (let j = 1; j < 4; j++) { const x = b.left + b.width * i / 8, y = b.top + b.height * j / 4; n++; const t = document.elementFromPoint(x, y); if (t && (t === e || e.contains(t))) ok++; } return ok + "/" + n; };
            const bd = document.querySelector(".au-body"), cs = getComputedStyle(document.querySelector(".au-card"));
            return { vw: innerWidth, vh: innerHeight, card: r(".au-card"), yes: r("#au-btn-yes"), no: r("#au-btn-no"), name: r("#au-animal-name"), img: r("#au-animal-img"),
              body: [bd.scrollHeight, bd.clientHeight, bd.classList.contains("au-more")], row: cs.flexDirection, hitYes: hit("#au-btn-yes"), hitNo: hit("#au-btn-no"),
              dash: /\u2014/.test(document.getElementById("animal-unlock-overlay").textContent) };
          });
          const inside = b => !!b && b[0] >= 0 && b[1] >= 0 && b[2] <= m.vw && b[3] <= m.vh;
          const over = m.body[0] - m.body[1] > 4;
          const checks = [
            ["it opens", open], ["the whole card is on the screen", inside(m.card)],
            ["Equip Now is whole on the screen", inside(m.yes)], ["Not Now is whole on the screen", inside(m.no)],
            ["a finger anywhere on either button reaches it", m.hitYes === "21/21" && m.hitNo === "21/21"],
            ["both buttons are at least 40px tall", !!m.yes && m.yes[3] - m.yes[1] >= 40 && !!m.no && m.no[3] - m.no[1] >= 40],
            ["the name is on the screen", inside(m.name)], ["the picture is on the screen", inside(m.img)],
            ["at least 60px of the words show", m.body[1] >= 60],
            ["the fade shows exactly when more words are below", m.body[2] === over],
            ["no em dash in the popup", !m.dash],
          ];
          if (over) {
            // Scrolled to the end, the fade goes (it says there is more, and there isn't).
            const after = await page.evaluate(() => { const b = document.querySelector(".au-body"); b.scrollTop = b.scrollHeight; b.dispatchEvent(new Event("scroll")); return b.classList.contains("au-more"); });
            checks.push(["scrolled to the end, the fade goes", after === false]);
          }
          const bad = checks.filter(c => !c[1]);
          pass += checks.length - bad.length; fail += bad.length;
          lines.push(`  ${bad.length ? "✗" : "✓"} ${id}: ${m.row === "row" ? "picture beside the words" : "picture over the words"}, words ${m.body[1]} of ${m.body[0]}px shown` +
            (bad.length ? "  FAIL: " + bad.map(c => c[0]).join(", ") + "  → " + JSON.stringify(m) : ""));
          if (SHOTS && id === ANIMALS[0]) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${eng}_${name.replace(/[^a-z0-9]+/gi, "_")}.png`) }).catch(() => {}); }
          await page.evaluate(() => document.getElementById("au-btn-no").click());
          const shut = await page.waitForFunction(() => !document.getElementById("animal-unlock-overlay").classList.contains("open"), null, { timeout: 3000 }).then(() => true, () => false);
          if (shut) pass++; else { fail++; lines.push("  ✗ FAIL: Not Now did not close it"); }
          await sleep(450);
        }
        const real = errs.filter(e => !NOISE.test(e));
        if (real.length) { fail++; lines.push("  ✗ FAIL: errors on the page: " + real.slice(0, 3).join(" | ")); }
        await ctx.close();
      }
    } catch (e) { fail++; lines.push("  ✗ FAIL: " + (e && e.stack || e)); }
    finally { await browser.close().catch(() => {}); console.log(lines.join("\n")); }
  }));
  web.close();
  console.log(`\n${"=".repeat(42)}\nRESULT: ${pass} passed, ${fail} failed` + (missing.length ? ` (skipped: ${missing.join(", ")})` : ""));
  process.exit(fail ? 1 : 0);
})();
