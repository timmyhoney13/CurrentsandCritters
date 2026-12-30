/* ════════════════════════════════════════════════════════════════
 * THE THUMB DOCK: the table for a touch screen held sideways.
 *
 * device-select.js decides WHEN (a real touch, in a match, held the long
 * way) and puts .cc-td on <html>. preview.css ("THE THUMB DOCK") lays the
 * table out. This file is the part a stylesheet cannot do:
 *
 *   ┌ Menu ─ what to do now ──────────────── players, scrolling ┐
 *   │ Pool │   your Oceans, one row, paged ‹ ›       │ Messages  │
 *   │  ↕   │                                         │ Strategy  │
 *   │      │                                         │ Surf's Up │
 *   │ Deck │   your hand                             │ Undo      │
 *   │      │                                         │ [  BIG  ] │
 *   └──────┴─────────────────────────────────────────┴───────────┘
 *
 *   1. FIT. Every size is measured from the screen it is on, so the Oceans
 *      are exactly one row tall. The reef scrolls sideways, the Pool up and
 *      down and the players sideways; nothing else moves.
 *   2. TAP A CARD, TAP AN OCEAN. Tapping a card in your hand picks it up: the
 *      card bar shows it (and which half, for a two-sided card) and every
 *      Ocean it can go on glows. Tap one and you pay for it from your hand;
 *      the gold button plays it. The same for moving an animal.
 *   3. ONE BIG BUTTON. It is always in the same place under the right thumb
 *      and always says what it will do: End Turn, Play Card, Pay 2,
 *      Discard 1. It is gold only when it is the thing this turn waits on.
 *   4. A TAP IS A PRESS. Every button is pressed the moment the finger
 *      lifts (fastTaps, at the bottom), because a phone's own tap can be
 *      thrown away on the way to becoming a click.
 *
 * It decides NOTHING about the rules. Every glow is a legal action the server
 * sent, and every play goes through the game's own functions
 * (window.__ccTDBridge, in preview-app.js), the same ones the computer table
 * uses.
 * ════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var root = document.documentElement;
  function B() { return window.__ccTDBridge || null; }
  function on() { return root.classList.contains("cc-td"); }
  function $(id) { return document.getElementById(id); }
  function num(v) { return Number(v); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  var SIDE_WORD = { top: "top", bottom: "bottom", left: "left", right: "right", center: "" };
  var DIR_OF = { top: "up", bottom: "down", left: "left", right: "right" };

  // ── State ─────────────────────────────────────────────────────────
  var sel = null;      // the hand card picked up: {entryUid, faceUid}
  var mov = null;      // the animal picked up to move: {faceUid, oceanUid, name}
  var staged = null;   // a free play or a move, waiting for the big button
  var starOff = false; // "skip the ★ this time", from the star box
  // The turn a pick was made in: round and seat, as the server numbers them.
  // A pick belongs to that turn only. Undo Turn takes the game back to the
  // start of the player's last turn, which is the player's turn again with
  // the same card still in hand and still playable, so nothing else here
  // would drop it: the card panel stayed where the Pool and the Deck went
  // then, and with the Deck hidden there was no way on to the next turn
  // (2026-12-27: "the pool disappeared for the entire game"). The panel no
  // longer covers them at all, but a pick still ends with its turn.
  var pickTurn = "";
  var ui = null;       // the elements this file adds, built once

  // ── What the server allows ────────────────────────────────────────
  function acts() { var b = B(); return (b && b.actions()) || []; }
  function faceOf(a) { return num(a.face_uid != null ? a.face_uid : a.card_uid); }
  function isPlay(a) { return a && (a.kind === "play_ocean" || a.kind === "play_to_ocean"); }
  function playsOfEntry(entryUid) { return acts().filter(function (a) { return isPlay(a) && num(a.card_uid) === num(entryUid); }); }
  function entryFaces(entryUid) {
    var b = B(), e = b && b.entry(entryUid);
    if (!e) return [];
    return (Array.isArray(e.faces) && e.faces.length) ? e.faces : [e];
  }
  // The places the picked-up card can go, one per Ocean (or one for "start
  // a new Ocean"), each with its plain play and, when the server offers one,
  // the same play with the ★.
  function targets() {
    var out = [], by = {};
    function add(key, a, oceanUid) {
      var t = by[key];
      if (!t) { t = by[key] = { key: key, oceanUid: oceanUid, plain: null, star: null, any: a }; out.push(t); }
      if (a.kind === "move_between_oceans" || !a.use_star) { if (!t.plain) t.plain = a; }
      else if (!t.star) t.star = a;
    }
    if (sel) {
      acts().forEach(function (a) {
        if (!isPlay(a) || num(a.card_uid) !== sel.entryUid || faceOf(a) !== sel.faceUid) return;
        if (a.kind === "play_ocean") add("new", a, null);
        else add("o" + num(a.ocean_uid), a, num(a.ocean_uid));
      });
    } else if (mov) {
      acts().forEach(function (a) {
        if (a.kind !== "move_between_oceans" || faceOf(a) !== mov.faceUid || num(a.source_ocean_uid) !== mov.oceanUid) return;
        add("o" + num(a.ocean_uid), a, num(a.ocean_uid));
      });
    }
    return out;
  }
  function stagedKey() {
    var a = staged || (B() && B().paying());
    if (!a) return "";
    return a.kind === "play_ocean" ? "new" : "o" + num(a.ocean_uid);
  }

  // ── 1. FIT ────────────────────────────────────────────────────────
  // One set of numbers from the screen's own height. A phone on its side is
  // 280 to 430 CSS px tall, a tablet 650 to 1000: the same layout, scaled.
  var lastFit = "", fitH = 0, fitScroll = false;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // The box the dock is really drawn in, measured. Its panels are fixed to
  // the screen, so this is a fixed box over the whole screen, with the safe
  // areas read off its padding. innerWidth and innerHeight can disagree with
  // it (some browsers, a pinch-zoom), and a phone once kept a table sized for
  // the keyboard-high sliver it had while a message was typed: small cards, a
  // narrow Pool, INSPECT cut off (IMG_5921, 2026-12-26). A ResizeObserver on
  // this box re-fits whenever it changes, whether or not the browser says so.
  var vp = null;
  function screenBox() {
    if (!vp && document.body) {
      vp = el("div"); vp.id = "td-vp"; vp.setAttribute("aria-hidden", "true");
      vp.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;box-sizing:border-box;" +
        "visibility:hidden;pointer-events:none;z-index:-1;" +
        "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
      document.body.appendChild(vp);
      if (window.ResizeObserver) new ResizeObserver(function () { refit(); }).observe(vp);
    }
    var r = vp ? vp.getBoundingClientRect() : null, cs = vp ? getComputedStyle(vp) : null;
    function inset(k) { return cs ? Math.round(parseFloat(cs[k]) || 0) : 0; }
    return {
      w: (r && Math.round(r.width)) || window.innerWidth || 0,
      h: (r && Math.round(r.height)) || window.innerHeight || 0,
      st: inset("paddingTop"), sr: inset("paddingRight"), sb: inset("paddingBottom"), sl: inset("paddingLeft")
    };
  }
  // A box being typed in brings up a keyboard, and in some browsers the
  // keyboard makes the page shorter. The table is not re-fitted to the sliver
  // that is left; it is re-fitted when the keyboard has gone.
  function typing() {
    var f = document.activeElement;
    if (!f || f === document.body || f === root) return false;
    if (f.isContentEditable || f.tagName === "TEXTAREA") return true;
    return f.tagName === "INPUT" && !/^(button|checkbox|radio|range|color|file|submit|reset|image|hidden)$/i.test(f.type || "");
  }
  // Every way the screen can change size ends here.
  function refit() {
    if (!on() || root.classList.contains("td-kb")) return;
    unscroll(); fit(); sync();
  }
  // The page under the dock never scrolls (the body is clipped and every
  // panel is fixed to the screen), so a scroll offset found here is one the
  // browser left behind, most often an iPhone's keyboard that pushed the page
  // up and did not put it back. Safari can then draw the fixed panels where
  // they belong but answer a touch as if the page were still pushed (the
  // kind of thing WebKit bug 254861 reports): a button that only works a
  // little to one side of itself. Put the page back where it lives. Never
  // while a box is being typed in (the keyboard is placing it) or while the
  // player has pinched in to read something (scrolling then is their
  // panning, not a leftover).
  function unscroll() {
    if (!on() || typing()) return;
    var vv = window.visualViewport;
    if (vv && Math.abs((vv.scale || 1) - 1) > 0.01) return;
    var se = document.scrollingElement || document.documentElement;
    if (!(window.scrollX || window.scrollY || (se && (se.scrollTop || se.scrollLeft)))) return;
    try { window.scrollTo(0, 0); } catch (_) {}
    if (se) { se.scrollTop = 0; se.scrollLeft = 0; }
  }
  function fit(force) {
    var g = $("pv-game");
    if (!g) return;
    if (!on()) {
      if (lastFit) { lastFit = ""; fitH = 0; fitScroll = false; FIT_VARS.forEach(function (k) { g.style.removeProperty(k); root.style.removeProperty(k); }); root.classList.remove("td-tight", "td-rail-scroll"); }
      return;
    }
    var s = screenBox(), W = s.w, H = s.h;
    if (!W || !H) return;
    if (!force && fitH && typing() && H < fitH - 80) return;
    // A browser that keeps the page off the sides of the screen (a notch
    // letterboxed, its own buttons down one side) can lay those buttons a few
    // points over the page and not say so: the iPhone in IMG_5921 had its
    // toolbar 6pt over the dock. On such a screen the dock keeps twice as far
    // in from both edges. iOS gives the screen upright, so take its long side.
    var longSide = Math.max(screen.width || 0, screen.height || 0);
    var boxed = W > H && longSide > 0 && longSide - W >= 40;
    var key = W + "x" + H + ":" + [s.st, s.sr, s.sb, s.sl].join(",") + (boxed ? ":b" : "");
    if (!force && key === lastFit) return;
    lastFit = key; fitH = H;
    var top  = Math.round(clamp(H * 0.12, 40, 54));
    var cardH = Math.round(clamp(H * 0.24, 64, 138));
    var cardW = Math.round(cardH / 1.4);
    var handH = cardH + Math.round(clamp(H * 0.05, 14, 30));
    var poolW = Math.round(clamp(H * 0.17, 48, 92));
    // A narrow phone gives the reef the room: the Pool is two columns of
    // cards as wide as the screen can spare, never under a fingertip.
    if (W < 700) poolW = Math.min(poolW, Math.round(clamp(W * 0.085, 46, 92)));
    var tray = poolW * 2 + 18;
    var dock = Math.round(clamp(H * 0.25, 84, 124));
    var btn  = Math.round(clamp(H * 0.115, 38, 52));
    var big  = Math.round(clamp(H * 0.2, 62, 104));
    var fs   = Math.round(clamp(H * 0.036, 12, 16) * 10) / 10;
    // The rail: four buttons, a spring, the big button, a gap between each,
    // inside 6px of padding and a 1px edge, 6px clear of the top bar and of
    // the bottom. Under 310px of screen that did not fit and the big button
    // went off the bottom. On a short screen everything comes down together
    // (gaps and padding first, then the buttons, to what a thumb still hits);
    // past that the rail scrolls with the big button held in sight.
    var railIn = H - s.st - top - 6 - s.sb - 6 - 2;
    var gap = 6, pad = 6, tight = false, scroll = false;
    if (4 * btn + big + 5 * gap + 2 * pad > railIn) {
      tight = true; gap = 4; pad = 4;
      var room = railIn - 5 * gap - 2 * pad;
      if (4 * btn + big > room) {
        var k = room / (4 * btn + big);
        btn = Math.max(30, Math.floor(btn * k));
        big = Math.max(48, Math.floor(big * k));
        scroll = 4 * btn + big > room;
      }
    }
    root.classList.toggle("td-tight", tight);
    fitScroll = scroll;
    var reefH = H - top - handH - 14;
    var hubH = clamp(reefH - 6, 110, 305);
    // A hub is half an animal, the Ocean, half an animal, and 14px of frame.
    var oceanH = Math.floor((hubH - 14) / (1 + 118 / 175));
    var miniH = Math.floor(oceanH * 118 / 175);
    var vars = {
      "--td-top": top + "px", "--td-tray": tray + "px", "--td-dock": dock + "px",
      "--td-btn": btn + "px", "--td-big": big + "px", "--td-pool-w": poolW + "px",
      "--td-rail-gap": gap + "px", "--td-rail-pad": pad + "px", "--td-edge": (boxed ? 12 : 6) + "px",
      "--td-pool-h": Math.round(poolW * 1.4) + "px", "--td-hand-h": handH + "px",
      "--td-fs": fs + "px", "--td-fs-s": Math.max(11, fs - 1.5) + "px", "--td-fs-l": (fs + 2) + "px",
      "--hand-card-w": cardW + "px", "--hand-card-h": cardH + "px",
      "--ocean-w": Math.round(oceanH / 1.4) + "px", "--ocean-h": oceanH + "px",
      "--mini-w": Math.round(miniH / 1.405) + "px", "--mini-h": miniH + "px",
    };
    // The dock's own sizes go on the root, where Messages, toasts and the
    // draw notice (all outside #pv-game) can see them; the game's card sizes
    // go on #pv-game, over the desktop values the root may still carry.
    Object.keys(vars).forEach(function (k) { (k.indexOf("--td-") === 0 ? root : g).style.setProperty(k, vars[k]); });
    try { if (window.__ccApplyHandLayout) window.__ccApplyHandLayout(); } catch (_) {}
    requestAnimationFrame(paintPager);
    railCheck();
  }
  var FIT_VARS = ["--td-top", "--td-tray", "--td-dock", "--td-btn", "--td-big", "--td-pool-w", "--td-pool-h",
    "--td-rail-gap", "--td-rail-pad", "--td-edge",
    "--td-hand-h", "--td-fs", "--td-fs-s", "--td-fs-l", "--hand-card-w", "--hand-card-h",
    "--ocean-w", "--ocean-h", "--mini-w", "--mini-h"];

  // ── The pieces this file adds (built once, shown only in .cc-td) ──
  function build() {
    if (ui || !$("pv-game")) return ui;
    ui = {};
    var game = $("pv-game");

    // The top bar: Menu, what to do now, the players. The menu, the turn
    // banner and the two seat clusters MOVE in here while the thumb dock is
    // on (they are found by id everywhere, so nothing else notices) and go
    // back where they were when it is off.
    ui.top = el("div", "td-top"); ui.top.id = "td-top";
    ui.seats = el("div", "td-seats"); ui.seats.id = "td-seats";
    ui.seats.addEventListener("scroll", seatEdges, { passive: true });
    ui.top.appendChild(ui.seats);
    // While the Menu is open, a tap anywhere else only closes it. This clear
    // layer, above everything on the table and below the Menu, takes that
    // tap, so the same finger never also picks a card, opens a player's
    // board or scrolls the reef. (The game's own "click outside closes the
    // Menu" sees a click outside, and closes it.)
    ui.scrim = el("div", "td-scrim"); ui.scrim.id = "td-scrim"; ui.scrim.setAttribute("aria-hidden", "true");
    ui.top.appendChild(ui.scrim);
    var drop = $("pv-menu-drop");
    if (drop && window.MutationObserver) {
      new MutationObserver(function () { root.classList.toggle("td-menu-open", drop.classList.contains("open")); })
        .observe(drop, { attributes: true, attributeFilter: ["class"] });
    }
    game.appendChild(ui.top);

    // The card panel: the card you picked up, which half of it, where it
    // goes, and Cancel. It stands beside the rail, next to the big button
    // that plays the card, and the reef and the hand make room for it (.td-side
    // in preview.css). It stood in the Pool's place until 2026-12-29, and a
    // tapped card then hid the Pool ("the pool still turns invisible"): the
    // Pool and the Deck now never leave the screen.
    ui.bar = el("div", "td-cardbar"); ui.bar.id = "td-cardbar";
    ui.bar.setAttribute("role", "region"); ui.bar.setAttribute("aria-label", "The card you picked up");
    ui.barHead = el("div", "tdc-head", "Playing");
    ui.barRow = el("div", "tdc-row");
    ui.barCard = el("button", "tdc-card"); ui.barCard.type = "button"; ui.barCard.setAttribute("aria-label", "Read this card");
    ui.barImg = el("img"); ui.barImg.alt = ""; ui.barCard.appendChild(ui.barImg);
    ui.barHalf = el("span", "tdc-half"); ui.barCard.appendChild(ui.barHalf);
    ui.barText = el("div", "tdc-text");
    ui.barName = el("div", "tdc-name"); ui.barCost = el("div", "tdc-cost");
    // The name is the panel's title, the whole width of it: beside the
    // picture a name like "Bottlenose Dolphin" had 63px and broke mid-word.
    ui.barText.appendChild(ui.barCost);
    ui.barRow.appendChild(ui.barCard); ui.barRow.appendChild(ui.barText);
    ui.barRule = el("div", "tdc-rule");
    ui.barFaces = el("div", "tdc-faces");
    ui.barCancel = el("button", "tdc-cancel", "Cancel"); ui.barCancel.type = "button";
    [ui.barHead, ui.barName, ui.barRow, ui.barRule, ui.barFaces, ui.barCancel].forEach(function (n) { ui.bar.appendChild(n); });
    game.appendChild(ui.bar);
    ui.barCancel.addEventListener("click", function (e) { e.stopPropagation(); clear(); });
    ui.barCard.addEventListener("click", function (e) {
      e.stopPropagation();
      var b = B(); if (!b) return;
      if (sel) { var f = faceById(sel.entryUid, sel.faceUid); if (f) b.openZoom(sel.faceUid, f.name, f.text, f.species); }
      else if (mov) b.openZoom(mov.faceUid, mov.name, mov.text, mov.species);
    });

    // The reef's pager: ‹ and ›, each with a gold count of the glowing
    // Oceans that way when you are placing a card.
    ui.prev = el("button", "td-pager td-prev"); ui.prev.type = "button"; ui.prev.setAttribute("aria-label", "Earlier Oceans");
    ui.next = el("button", "td-pager td-next"); ui.next.type = "button"; ui.next.setAttribute("aria-label", "More Oceans");
    ui.prev.innerHTML = '<span class="tdp-arrow" aria-hidden="true">\u2039</span><span class="tdp-n"></span>';
    ui.next.innerHTML = '<span class="tdp-arrow" aria-hidden="true">\u203a</span><span class="tdp-n"></span>';
    game.appendChild(ui.prev); game.appendChild(ui.next);
    ui.prev.addEventListener("click", function (e) { e.stopPropagation(); page(-1); });
    ui.next.addEventListener("click", function (e) { e.stopPropagation(); page(1); });
    var table = $("pv-table");
    if (table) table.addEventListener("scroll", function () { if (on()) requestAnimationFrame(paintPager); }, { passive: true });

    // The dock's own two: the big button and Back (while paying).
    var dockBar = $("pv-action-bar");
    ui.big = el("button", "td-big"); ui.big.id = "td-big"; ui.big.type = "button";
    ui.bigT1 = el("span", "tdb-t1"); ui.bigT2 = el("span", "tdb-t2");
    ui.big.appendChild(ui.bigT1); ui.big.appendChild(ui.bigT2);
    ui.back = el("button", "pv-btn pv-btn-tool td-back", "\u2039 Back"); ui.back.id = "td-back"; ui.back.type = "button";
    if (dockBar) { dockBar.appendChild(ui.back); dockBar.appendChild(ui.big); }
    ui.big.addEventListener("click", function (e) { e.stopPropagation(); pressBig(); });
    ui.back.addEventListener("click", function (e) {
      e.stopPropagation();
      var c = $("pv-payment-cancel-btn"); if (c) c.click();   // exitPaymentMode()
      var b = B(); if (b) b.clearPreview();
      starOff = false;
      sync();
    });

    // The pay panel's own pieces, inside the payment band (which the
    // thumb dock stands beside the rail, where the card panel was).
    var band = $("pv-payment-mode-bar");
    if (band) {
      ui.payHead = el("div", "tdpay-head", "Paying for");
      ui.payRow = el("div", "tdpay-row");
      ui.payCard = el("div", "tdpay-card"); ui.payImg = el("img"); ui.payImg.alt = ""; ui.payCard.appendChild(ui.payImg);
      ui.payHalf = el("span", "tdc-half"); ui.payCard.appendChild(ui.payHalf);
      ui.payText = el("div", "tdpay-text");
      ui.payName = el("b", "tdpay-name"); ui.payWhere = el("span", "tdpay-where");
      ui.payText.appendChild(ui.payWhere);
      ui.payRow.appendChild(ui.payCard); ui.payRow.appendChild(ui.payText);
      ui.payCoins = el("div", "tdpay-coins"); ui.payCoins.setAttribute("aria-hidden", "true");
      ui.payN = el("div", "tdpay-n"); ui.payN.setAttribute("aria-live", "polite");
      ui.payStar = el("button", "tdpay-star"); ui.payStar.type = "button";
      ui.payStarT1 = el("span", "tds-t1"); ui.payStarT2 = el("span", "tds-t2");
      ui.payStar.appendChild(ui.payStarT1); ui.payStar.appendChild(ui.payStarT2);
      ui.payBox = el("div", "tdpay"); ui.payBox.id = "td-pay";
      [ui.payHead, ui.payName, ui.payRow, ui.payCoins, ui.payN, ui.payStar].forEach(function (n) { ui.payBox.appendChild(n); });
      band.insertBefore(ui.payBox, band.firstChild);
      ui.payStar.addEventListener("click", function (e) {
        e.stopPropagation();
        if (ui.payStar.getAttribute("aria-disabled") === "true") return;
        starOff = !starOff; sync();
      });
    }

    // The card zoom's one button (Draw this card, from the Pool), or the
    // reason a card cannot be played right now.
    var info = $("pv-zoom-info");
    if (info && info.parentNode) {
      ui.zoomGo = el("div", "td-zoom-go"); ui.zoomGo.id = "td-zoom-go";
      info.parentNode.insertBefore(ui.zoomGo, info.nextSibling);
    }

    // Full Screen moves from the dock into the Menu. Surf's Up stays in the
    // dock, under Strategy: in the Menu a player on a phone never found it.
    // The Menu item presses the real button, so nothing about Full Screen
    // changes but where it is.
    var drop = $("pv-menu-drop"), after = $("pv-menu-settings-btn");
    if (drop) {
      ui.mFull = el("button", "pv-menu-item td-menu-item"); ui.mFull.id = "td-menu-full"; ui.mFull.type = "button";
      var at = after && after.parentNode === drop ? after.nextSibling : null;
      drop.insertBefore(ui.mFull, at);
      ui.mFull.addEventListener("click", function (e) {
        e.stopPropagation();
        var real = $("pv-fullscreen-btn"); if (real && !real.disabled) real.click();
        var d = $("pv-menu-drop"), mb = $("pv-menu-btn");
        if (d && d.classList.contains("open") && mb) mb.click();
        setTimeout(paintMenu, 400);
      });
      var mb = $("pv-menu-btn"); if (mb) mb.addEventListener("click", function () { setTimeout(paintMenu, 0); });
    }

    // Settings is the longest box in the game and a phone on its side gives
    // it about 360px, so its Close button was a long scroll below the
    // screen. On the dock it also gets a round close button that stays in
    // its top corner while the box scrolls, and a tap on the dimmed screen
    // around it closes it, as the Score Breakdown and a player's board do.
    var sm = $("settings-modal"), sBox = sm && sm.querySelector(".modal-box");
    if (sBox) {
      var shut = function () {
        var c = $("settings-close-btn");
        if (c) c.click(); else sm.classList.remove("open");
      };
      ui.setX = el("button", "td-set-x", "\u2715"); ui.setX.id = "td-settings-x"; ui.setX.type = "button";
      ui.setX.setAttribute("aria-label", "Close settings");
      sBox.insertBefore(ui.setX, sBox.firstChild);
      ui.setX.addEventListener("click", function (e) { e.stopPropagation(); shut(); });
      sm.addEventListener("click", function (e) { if (on() && e.target === sm) shut(); });
      document.addEventListener("keydown", function (e) {
        if (on() && e.key === "Escape" && sm.classList.contains("open")) { e.preventDefault(); shut(); }
      });
    }

    // ── The two message panels ────────────────────────────────────────
    // The game's chat (Messages) and the Friend Messages drawer each lie over
    // the table. A tap anywhere off one closes it, on the same kind of clear
    // layer the Menu uses, so a panel can never be left covering the dock
    // with no way out but a small corner button.
    ui.chatScrim = el("div", "td-panel-scrim"); ui.chatScrim.id = "td-chat-scrim";
    ui.drawerScrim = el("div", "td-panel-scrim"); ui.drawerScrim.id = "td-drawer-scrim";
    [ui.chatScrim, ui.drawerScrim].forEach(function (s) { s.setAttribute("aria-hidden", "true"); document.body.appendChild(s); });
    ui.chatScrim.addEventListener("click", function (e) {
      e.stopPropagation();
      var x = $("pv-chat-close"); if (x) x.click();
    });
    ui.drawerScrim.addEventListener("click", function (e) {
      e.stopPropagation();
      var x = $("ccm-close"), d = $("cc-msg-drawer");
      if (x) x.click(); else if (d) d.classList.remove("open");
    });
    var watchOpen = function (id, cls) {
      var p = $(id); if (!p || !window.MutationObserver) return;
      // The drawer mounted as the home screen's Messages page is not over
      // the table, so it does not count.
      var paint = function () { root.classList.toggle(cls, p.classList.contains("open") && !p.classList.contains("ccm-page")); };
      new MutationObserver(paint).observe(p, { attributes: true, attributeFilter: ["class"] });
      paint();
    };
    watchOpen("pv-chat-panel", "td-chat-open");
    watchOpen("cc-msg-drawer", "td-drawer-open");

    // The ResizeObserver in screenBox() sees every change of the screen's box;
    // these are for browsers without one, and for a phone turned round, which
    // can report its new size a moment after it says it has turned.
    window.addEventListener("resize", refit);
    window.addEventListener("orientationchange", function () { [0, 150, 450, 1000].forEach(function (t) { setTimeout(refit, t); }); });
    window.addEventListener("pageshow", refit);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refit(); });
    // The chip's words and the players' chips are measured in Cinzel and
    // Nunito: measure again once they have loaded.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { seatKey = ""; if (on()) sync(); });
    return ui;
  }

  // Where the moved pieces live when the thumb dock is off.
  var home = null;
  function dockPieces(td) {
    build();
    if (!ui) return;
    var menu = document.querySelector(".pv-menu-wrap"), banner = $("pv-turn-banner");
    var left = $("pv-seats-left"), right = $("pv-seats-right");
    if (!home && menu && banner && left && right) {
      home = {
        menu: [menu.parentNode, menu.nextSibling], banner: [banner.parentNode, banner.nextSibling],
        left: [left.parentNode, left.nextSibling], right: [right.parentNode, right.nextSibling],
      };
    }
    if (!home) return;
    if (td) {
      if (menu.parentNode !== ui.top) ui.top.insertBefore(menu, ui.top.firstChild);
      if (banner.parentNode !== ui.top) ui.top.insertBefore(banner, ui.seats);
      if (left.parentNode !== ui.seats) ui.seats.appendChild(left);
      if (right.parentNode !== ui.seats) ui.seats.appendChild(right);
    } else {
      [["menu", menu], ["banner", banner], ["left", left], ["right", right]].forEach(function (p) {
        var h = home[p[0]], n = p[1];
        if (n.parentNode === h[0]) return;
        if (h[1] && h[1].parentNode === h[0]) h[0].insertBefore(n, h[1]); else h[0].appendChild(n);
      });
    }
  }

  // ── 2. TAP A CARD, TAP AN OCEAN ──────────────────────────────────
  function faceById(entryUid, faceUid) {
    var fs = entryFaces(entryUid);
    for (var i = 0; i < fs.length; i++) if (num(fs[i] && fs[i].uid) === num(faceUid)) return fs[i];
    return fs[0] || null;
  }
  function select(entryUid, faceUid) {
    var b = B(); if (!b) return;
    sel = { entryUid: num(entryUid), faceUid: num(faceUid) };
    mov = null; staged = null; starOff = false;
    b.clearPreview();
    sync();
    revealFirstTarget();
  }
  function clear() {
    var b = B();
    sel = null; mov = null; staged = null; starOff = false;
    if (b) { b.clearPreview(); if (b.paying()) { var c = $("pv-payment-cancel-btn"); if (c) c.click(); } }
    sync();
  }
  function pickTarget(t) {
    var b = B(); if (!b || !t) return;
    var base = t.plain || t.star;
    var cost = num(base && base.cost_to_pay || 0);
    starOff = false;
    if (base.kind === "move_between_oceans" || cost <= 0) {
      staged = base;
      b.preview(base);
      sync();
      return;
    }
    // Paid: stage the ★ version when there is one. Whether the ★ fires is
    // then simply what you pay with (and the star box), never a tickbox.
    staged = null;
    b.stage(t.star || t.plain);
    sync();
  }
  // The ★ twin of a staged play, or its plain twin.
  function twin(a, wantStar) {
    return acts().filter(function (x) {
      return x.kind === a.kind && num(x.card_uid) === num(a.card_uid) && faceOf(x) === faceOf(a)
        && num(x.ocean_uid != null ? x.ocean_uid : -1) === num(a.ocean_uid != null ? a.ocean_uid : -1)
        && String(x.face_direction || "") === String(a.face_direction || "") && Boolean(x.use_star) === wantStar;
    })[0] || null;
  }

  function pressBig() {
    var b = B(); if (!b) return;
    var st = stateNow();
    if (st.big.off) {
      if (st.big.why) b.toast(st.big.why, "info");
      return;
    }
    if (st.kind === "pay") {
      var p = b.paying();
      // The ★ is what you paid with: no matching card (or "skip it") and the
      // plain play goes instead of a prompt asking about it.
      if (p && p.use_star && (starOff || !b.paysForStar(p))) {
        var plain = twin(p, false);
        if (plain) b.setPending(plain);
      }
      sel = null; starOff = false;
      var go = $("pv-payment-confirm-btn"); if (go) go.click();
      sync();
      return;
    }
    if (st.kind === "staged") {
      var a = staged; sel = null; mov = null; staged = null;
      b.play(a);
      sync();
      return;
    }
    if (st.kind === "discard" || st.kind === "tarpon") { var d = $("pv-confirm-discard-btn"); if (d) d.click(); return; }
    if (st.kind === "turn") { var e = $("pv-end-turn-inline"); if (e && !e.disabled) e.click(); }
  }

  // ── Called by preview-app.js ──────────────────────────────────────
  // A card in my hand was tapped (not while paying or discarding). true =
  // handled here; false = do what the computer table does (open it).
  function handTap(entryUid, faceUid) {
    if (!on()) return false;
    var b = B(); if (!b || !b.myTurn() || b.paying()) return false;
    var plays = playsOfEntry(entryUid);
    if (!plays.length) { zoomWhy(entryUid, faceUid); return false; }
    var want = num(faceUid);
    // The face that was showing, if it can go somewhere; else the one that can.
    if (!plays.some(function (a) { return faceOf(a) === want; })) want = faceOf(plays[0]);
    if (sel && sel.entryUid === num(entryUid) && sel.faceUid === want) { clear(); return true; }
    select(entryUid, want);
    return true;
  }
  // An animal on my own board was tapped.
  function boardTap(faceUid, oceanUid, card) {
    if (!on()) return false;
    var b = B(); if (!b || !b.myTurn() || b.paying()) return false;
    var can = acts().some(function (a) { return a.kind === "move_between_oceans" && faceOf(a) === num(faceUid) && num(a.source_ocean_uid) === num(oceanUid); });
    if (!can) return false;
    if (mov && mov.faceUid === num(faceUid)) { clear(); return true; }
    sel = null; staged = null; starOff = false;
    mov = { faceUid: num(faceUid), oceanUid: num(oceanUid), name: (card && card.name) || "", text: (card && card.text) || "", species: (card && card.species) || "" };
    b.clearPreview();
    sync();
    revealFirstTarget();
    return true;
  }
  // A Pool card was tapped: open it, with Draw this card on it when that is
  // a move you have. On a touch screen a Pool card is read before it is taken.
  function poolTap(faceUid, face) {
    if (!on()) return false;
    var b = B(); if (!b) return false;
    b.openZoom(faceUid, face && face.name, face && face.text, face && face.species);
    var canDraw = b.myTurn() && !b.paying() && acts().some(function (a) { return a.kind === "draw" && num(a.draw_from_pool) === 1; });
    if (canDraw) zoomButton("Draw this card", "It goes into your hand", function () { b.closeZoom(); b.drawPool(faceUid); });
    return true;
  }
  function zoomReset() { if (ui && ui.zoomGo) { ui.zoomGo.textContent = ""; ui.zoomGo.classList.remove("on"); } }
  function zoomButton(label, sub, run) {
    build(); if (!ui || !ui.zoomGo) return;
    zoomReset();
    var bt = el("button", "td-zoom-btn"); bt.type = "button";
    bt.appendChild(el("span", "", label)); if (sub) bt.appendChild(el("small", "", sub));
    bt.addEventListener("click", function (e) { e.stopPropagation(); run(); });
    ui.zoomGo.appendChild(bt); ui.zoomGo.classList.add("on");
  }
  // Why this card has nowhere to go, in words, under the card itself.
  function zoomWhy(entryUid, faceUid) {
    var b = B(); if (!b) return;
    var why = b.whyNot(entryUid, faceUid);
    setTimeout(function () {
      build(); if (!ui || !ui.zoomGo || !why) return;
      zoomReset();
      ui.zoomGo.appendChild(el("div", "td-zoom-why", why)); ui.zoomGo.classList.add("on");
    }, 0);
  }

  // ── What the table is waiting for, and what the big button says ──
  function stateNow() {
    var b = B();
    var st = { kind: "wait", title: "", hint: "", big: { t1: "", t2: "", off: true, gold: false, why: "" } };
    if (!b) return st;
    var lw = b.lw() || {};
    var my = b.myTurn();
    var p = b.paying();
    if (lw.must_discard_to_ten && my) {
      var need = num(lw.discard_excess || 0), got = b.discardPicked();
      st.kind = "discard";
      st.title = "Discard " + need;
      st.hint = got >= need ? "Press Discard " + need : "Tap " + plural(need - got, "more card") + " to put in the Pool";
      st.hintS = got >= need ? "" : "Tap " + (need - got) + " more";
      st.big = { t1: "Discard " + need, t2: got >= need ? "to the Pool" : "pick " + (need - got) + " more", off: got !== need, gold: got === need, why: "Tap " + plural(need, "card") + " in your hand first." };
      return st;
    }
    if (lw.tarpon_discard_active && my) {
      var n = b.discardPicked();
      st.kind = "tarpon";
      st.title = "Swap cards";
      st.hint = n ? "Press Swap " + n + ", or tap more" : "Tap the cards to swap for new ones";
      st.hintS = n ? "Press Swap " + n : "Tap cards to swap";
      var dbtn = $("pv-confirm-discard-btn");
      var ready = !!(dbtn && !dbtn.disabled);
      st.big = { t1: n ? "Swap " + n : "Swap", t2: ready ? "for new cards" : "tap cards first", off: !ready, gold: ready, why: "Tap the cards you want to swap first." };
      return st;
    }
    if (p && my) {
      var cost = num(p.cost_to_pay || 0), have = b.payPicked();
      st.kind = "pay";
      st.title = "Pay " + cost;
      st.hint = have >= cost ? (have + " of " + cost + " picked: press Pay " + cost) : "Tap " + plural(cost - have, "card") + " in your hand to pay";
      st.hintS = have >= cost ? "Press Pay " + cost : "Tap " + plural(cost - have, "card") + " to pay";
      st.big = { t1: "Pay " + cost, t2: have >= cost ? (p.face_name || "Play Card") : "pick " + (cost - have) + " more", off: have !== cost, gold: have === cost, why: "Tap " + plural(cost - have, "more card") + " in your hand to pay with." };
      return st;
    }
    if (staged && my) {
      st.kind = "staged";
      var isMove = staged.kind === "move_between_oceans";
      st.title = (isMove ? "Move " : "Play ") + (isMove ? (mov && mov.name) : staged.face_name || "it");
      st.titleS = isMove ? (mov && mov.name) || "" : staged.face_name || "";
      st.hint = "Press " + (isMove ? "Move" : "Play Card") + ", or tap another Ocean";
      st.hintS = "Press " + (isMove ? "Move" : "Play Card");
      st.big = { t1: isMove ? "Move" : "Play Card", t2: isMove ? "here" : (num(staged.cost_to_pay || 0) ? "" : "free"), off: false, gold: true };
      return st;
    }
    if ((sel || mov) && my) {
      var ts = targets();
      st.kind = sel ? "card" : "move";
      var face = sel ? faceById(sel.entryUid, sel.faceUid) : null;
      st.title = sel ? ((face && face.name) || "Your card") : ("Move " + (mov.name || "the animal"));
      var newOcean = ts.length === 1 && ts[0].key === "new";
      st.hint = !ts.length ? "No spot for this half: switch halves or Cancel"
        : newOcean ? "Tap the glowing spot" : "Tap a glowing Ocean";
      if (!ts.length) st.hintS = "No spot: switch halves";
      if (!sel) st.titleS = mov.name || "";
      st.big = { t1: sel ? "Play Card" : "Move", t2: "pick an Ocean", off: true, gold: false, why: "Tap a glowing Ocean first." };
      return st;
    }
    if (my) {
      st.kind = "turn";
      st.title = b.bannerTitle() || "Your turn";
      st.titleS = firstClause(st.title);
      var th = turnHint();
      st.hint = th.l; st.hintS = th.s;
      var e = $("pv-end-turn-inline");
      var can = !!(e && !e.disabled && e.style.display !== "none");
      var waits = can && b.endTurnWaits();
      st.big = { t1: "End Turn", t2: waits ? "when you're done" : can ? "or keep playing" : "ends by itself", off: !can, gold: waits, why: "Your turn ends by itself when you draw 2, play a card or move an animal." };
      return st;
    }
    st.kind = "wait";
    st.title = b.bannerTitle() || "Waiting";
    // "Bougainville's turn…" can outrun a phone's chip; the glowing seat and
    // the big button both still say who it is.
    st.titleS = firstClause(st.title) || (/'s turn/.test(st.title) ? "Their turn" : "");
    st.hint = "";
    st.big = { t1: "Waiting", t2: b.whoseTurn() ? "for " + b.whoseTurn() : "", off: true, gold: false, why: "" };
    return st;
  }
  // What you can do right now, in words, from the legal moves (so it never
  // names one you do not have). Two lengths: l for a chip with room, s for
  // a narrow phone, where the long one would be cut off mid-word.
  function turnHint() {
    var draw = false, play = false, move = false, end = false, drawOnly = true;
    acts().forEach(function (a) {
      if (a.kind === "draw") draw = true;
      else if (isPlay(a)) { play = true; drawOnly = false; }
      else if (a.kind === "move_between_oceans") { move = true; drawOnly = false; }
      else if (a.kind === "end_turn") end = true;
    });
    var b = B();
    if (draw && drawOnly && b && b.drawsTaken() > 0) return { l: "Take your second card: the Deck or the Pool", s: "Take 1 more card" };
    var parts = [], short = [];
    if (draw) { parts.push("draw 2"); short.push("draw 2"); }
    if (play) { parts.push("play a card"); short.push("play"); }
    if (move) { parts.push("move an animal"); short.push("move"); }
    if (!parts.length) return end ? { l: "Press End Turn when you're done", s: "Press End Turn" } : { l: "", s: "" };
    var join = function (a) { return cap(a.length === 1 ? a[0] : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]); };
    return { l: join(parts), s: join(short) };
  }
  // "PLAY AGAIN, take another turn!" -> "PLAY AGAIN": what a title keeps
  // when the chip is too narrow for all of it.
  function firstClause(t) {
    var m = /^([^,\u00b7]+)[,\u00b7]/.exec(t || "");
    return m ? m[1].trim() : "";
  }

  // ── Painting ──────────────────────────────────────────────────────
  function sync() {
    if (!on()) return;
    build(); if (!ui) return;
    var b = B(); if (!b) return;
    // The screen's size is checked again on every move: a change that every
    // listener for one missed is put right by the next thing that happens at
    // the table. (Cheap: one fixed box is measured, and fit() stops at once
    // when the size is the one it already has.)
    if (!root.classList.contains("td-kb")) fit();
    // A pick that the server no longer allows (the turn moved on, the card
    // left the hand) is dropped rather than left glowing.
    if (!b.myTurn()) { sel = null; mov = null; staged = null; }
    var lw0 = b.lw() || {}, turnNow = String(lw0.round_count) + ":" + String(lw0.turn_index);
    if (sel || mov || staged) {
      if (!pickTurn) pickTurn = turnNow;
      else if (pickTurn !== turnNow) { sel = null; mov = null; staged = null; starOff = false; b.clearPreview(); }
    }
    if (!(sel || mov || staged)) pickTurn = "";
    if (sel && !playsOfEntry(sel.entryUid).length && !b.paying()) sel = null;
    if (mov && !targets().length) mov = null;
    if (staged && !acts().some(function (a) { return sameAct(a, staged); })) staged = null;
    var st = stateNow();
    root.classList.toggle("td-st-card", st.kind === "card" || st.kind === "move" || st.kind === "staged");
    root.classList.toggle("td-st-pay", st.kind === "pay");
    root.classList.toggle("td-st-mine", st.kind !== "wait");
    // The card's panel (or the payment's) stands beside the rail and the reef
    // and the hand step aside for it; the fan is fitted again to the room it
    // has now. The Pool does not move.
    var side = st.kind === "card" || st.kind === "move" || st.kind === "staged" || st.kind === "pay";
    if (side !== root.classList.contains("td-side")) {
      root.classList.toggle("td-side", side);
      try { if (window.__ccApplyHandLayout) window.__ccApplyHandLayout(); } catch (_) {}
    }
    fitSeats();
    paintChip(st);
    paintBig(st);
    paintBar(st);
    paintTargets(st);
    paintPay(st);
    // The card you picked up stands up out of the fan.
    document.querySelectorAll("#pv-hand .pv-hand-card").forEach(function (c) {
      c.classList.toggle("td-picked", !!sel && num(c.dataset.entryUid) === sel.entryUid && st.kind !== "pay");
    });
    requestAnimationFrame(paintPager);
    // The Deck turns gold when the second card is what the turn waits on.
    root.classList.toggle("td-draw-now", st.kind === "turn" && b.drawsTaken() > 0
      && acts().some(function (a) { return a.kind === "draw"; }));
    paintMenu();
    railCheck();
  }
  // Whatever the rail's words come to (the big button's change every turn,
  // and a browser's fonts are not ours), nothing is pushed off its foot: if
  // its buttons overflow it, it scrolls, with the big button kept in sight.
  function railCheck() {
    var bar = $("pv-action-bar"); if (!bar || !on()) return;
    root.classList.toggle("td-rail-scroll", fitScroll || bar.scrollHeight > bar.clientHeight + 1);
  }
  // The players' chips: every one keeps its face, its name and its score.
  // While they fit, names run to 84px; past that they are cut shorter; and
  // past THAT the strip scrolls sideways under a thumb, with a fade on the
  // side there is more of. (It used to drop the names, then the scores, and
  // a table of eight was a row of faces nobody could tell apart.) The turn
  // chip beside them keeps CHIP_MIN, room for its short words ("Tap 2 cards
  // to pay"): 176 px is the widest short line measured in the chip's fonts
  // ("YOUR FINAL TURN", 128 px) plus its 46 px of padding and border. The
  // stylesheet holds it there (the chip's min-width), and that is the number
  // read here; CHIP_MIN is only the fallback.
  var seatKey = "", CHIP_MIN = 176, lastActive = "";
  function fitSeats() {
    var s = ui.seats; if (!s || !ui.top) return;
    var seats = s.querySelectorAll(".pv-seat:not(.pv-seat-empty)");
    var key = ui.top.clientWidth + ":" + [].map.call(seats, function (x) { return x.textContent.length; }).join(",");
    if (key !== seatKey) {
      seatKey = key;
      s.classList.remove("td-short");
      var menu = ui.top.querySelector(".pv-menu-wrap"), chip = $("pv-turn-banner");
      var cs = getComputedStyle(ui.top);
      var room = ui.top.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
        - 2 * (parseFloat(cs.columnGap) || 0) - (menu ? menu.offsetWidth : 0)
        - ((chip && parseFloat(getComputedStyle(chip).minWidth)) || CHIP_MIN);
      if (s.scrollWidth > room) s.classList.add("td-short");
    }
    // Whose turn it is comes into view when the turn moves, and only then,
    // so a player scrolling the strip is never pulled back.
    var act = s.querySelector(".pv-seat.active-turn");
    var who = act ? String(act.dataset.seatIndex || act.id || act.textContent) : "";
    if (who !== lastActive) {
      lastActive = who;
      if (act && s.scrollWidth > s.clientWidth + 1) {
        var r = act.getBoundingClientRect(), sr = s.getBoundingClientRect();
        if (r.left < sr.left + 4 || r.right > sr.right - 4) {
          var x = s.scrollLeft + (r.left - sr.left) - (sr.width - r.width) / 2;
          try { s.scrollTo({ left: Math.max(0, x), behavior: "smooth" }); } catch (_) { s.scrollLeft = x; }
        }
      }
    }
    seatEdges();
  }
  // The fade on whichever end of the strip has more players past it.
  function seatEdges() {
    var s = ui && ui.seats; if (!s) return;
    var max = s.scrollWidth - s.clientWidth;
    s.classList.toggle("td-more-l", max > 1 && s.scrollLeft > 2);
    s.classList.toggle("td-more-r", max > 1 && s.scrollLeft < max - 2);
  }
  function sameAct(a, s) {
    return a.kind === s.kind && num(a.card_uid) === num(s.card_uid) && faceOf(a) === faceOf(s)
      && num(a.ocean_uid != null ? a.ocean_uid : -1) === num(s.ocean_uid != null ? s.ocean_uid : -1)
      && num(a.source_ocean_uid != null ? a.source_ocean_uid : -1) === num(s.source_ocean_uid != null ? s.source_ocean_uid : -1)
      && Boolean(a.use_star) === Boolean(s.use_star);
  }
  // How wide a line of the chip would be, in the font its ::before (title)
  // or ::after (hint) is drawn in.
  var meter = null;
  function lineW(el, pseudo, text) {
    if (!text) return 0;
    try {
      var cs = getComputedStyle(el, pseudo);
      meter = meter || document.createElement("canvas").getContext("2d");
      meter.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      return meter.measureText(text).width + (parseFloat(cs.letterSpacing) || 0) * text.length;
    } catch (_) { return 0; }
  }
  function paintChip(st) {
    var banner = $("pv-turn-banner"); if (!banner) return;
    var title = st.title, hint = st.hint;
    var cs = getComputedStyle(banner);
    var room = banner.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 2;
    if (room > 0) {
      if (st.titleS && lineW(banner, "::before", title) > room) title = st.titleS;
      if (st.hintS && lineW(banner, "::after", hint) > room) hint = st.hintS;
    }
    if (banner.dataset.tdTitle !== title) banner.dataset.tdTitle = title;
    if (banner.dataset.tdHint !== hint) banner.dataset.tdHint = hint;
    banner.classList.toggle("td-hint-on", !!hint);
  }
  function paintBig(st) {
    var bg = st.big;
    if (ui.bigT1.textContent !== bg.t1) ui.bigT1.textContent = bg.t1;
    if (ui.bigT2.textContent !== bg.t2) ui.bigT2.textContent = bg.t2;
    ui.big.classList.toggle("off", !!bg.off);
    ui.big.classList.toggle("gold", !!bg.gold);
    ui.big.classList.toggle("ready", !bg.off && !bg.gold);
    ui.big.setAttribute("aria-disabled", bg.off ? "true" : "false");
    ui.big.setAttribute("aria-label", (bg.t1 + " " + bg.t2).trim());
    var paying = st.kind === "pay";
    ui.back.style.display = paying ? "" : "none";
    root.classList.toggle("td-back-on", paying);
  }
  // A card name never breaks inside a word ("CALIFORN / IA GULL"): it gets
  // a little smaller until its longest word fits on a line and the whole
  // name fits in three, never under 10px. Refit only when the words or the
  // room change.
  function fitName(e) {
    if (!e || !e.clientWidth) return;
    var key = e.textContent + "|" + e.clientWidth;
    if (e.dataset.fit === key) return;
    e.style.fontSize = "";
    var fs = parseFloat(getComputedStyle(e).fontSize) || 13, n = 0;
    while ((e.scrollWidth > e.clientWidth + 0.5 || e.scrollHeight > e.clientHeight + 1) && fs > 10 && n++ < 16) {
      fs -= 0.5; e.style.fontSize = fs + "px";
    }
    e.dataset.fit = key;
  }
  function paintBar(st) {
    var show = st.kind === "card" || st.kind === "move" || st.kind === "staged";
    ui.bar.classList.toggle("on", show);
    if (!show) return;
    var b = B();
    var faceUid, name, text, species;
    if (sel) {
      var f = faceById(sel.entryUid, sel.faceUid) || {};
      faceUid = sel.faceUid; name = f.name || ""; text = f.text || ""; species = f.species || "";
    } else if (mov) { faceUid = mov.faceUid; name = mov.name; text = mov.text; species = mov.species; }
    else return;
    var src = b.imageFor(faceUid);
    if (ui.barImg.getAttribute("src") !== src) ui.barImg.setAttribute("src", src);
    var half = b.halfPos(faceUid);
    ui.barHalf.className = "tdc-half h-" + half;
    ui.barName.textContent = name;
    fitName(ui.barName);
    ui.barHead.textContent = mov ? "Moving" : "Playing";
    var rule = b.mainText(text), star = b.starText(text);
    ui.barRule.textContent = rule || species || "";
    if (sel) {
      var a = playsOfEntry(sel.entryUid).filter(function (x) { return faceOf(x) === sel.faceUid; })[0];
      var cost = num((a && a.cost_to_pay) || (faceById(sel.entryUid, sel.faceUid) || {}).cost || 0);
      var costTxt = cost > 0 ? "Pay " + plural(cost, "card") : "Free to play";
      ui.barCost.textContent = costTxt + (star ? " \u00b7 \u2605 " + star : "");
    } else {
      ui.barCost.textContent = "Moving it uses your turn";
    }
    // The two halves of a two-sided card, each saying where it goes.
    var faces = sel ? entryFaces(sel.entryUid) : [];
    var fkey = sel ? sel.entryUid + ":" + sel.faceUid + ":" + acts().length : "";
    if (ui.barFaces.dataset.key !== fkey) {
      ui.barFaces.dataset.key = fkey;
      ui.barFaces.textContent = "";
      if (faces.length > 1) {
        faces.forEach(function (f) {
          var fu = num(f.uid), side = SIDE_WORD[b.halfPos(fu)] || "";
          var can = playsOfEntry(sel.entryUid).some(function (x) { return faceOf(x) === fu; });
          var bt = el("button", "tdc-face"); bt.type = "button";
          bt.appendChild(el("span", "tdf-name", f.name || "?"));
          bt.appendChild(el("small", "tdf-side", can ? (side ? side + " half" : "") : "no spot now"));
          bt.setAttribute("aria-pressed", fu === sel.faceUid ? "true" : "false");
          if (!can) { bt.disabled = true; bt.setAttribute("aria-disabled", "true"); }
          bt.addEventListener("click", function (e) {
            e.stopPropagation();
            if (!can || fu === sel.faceUid) return;
            if (B().paying()) { var c = $("pv-payment-cancel-btn"); if (c) c.click(); }
            select(sel.entryUid, fu);
          });
          ui.barFaces.appendChild(bt);
        });
      }
    }
    ui.bar.classList.toggle("td-two", faces.length > 1);
  }
  // Light every Ocean the picked-up card can go on, dim the rest, and lay a
  // tap target over each lit one: the whole Ocean is the button, because the
  // card already says which side it goes on.
  function paintTargets(st) {
    var picking = st.kind === "card" || st.kind === "move" || st.kind === "staged" || st.kind === "pay";
    var ts = picking ? targets() : [];
    var byKey = {}; ts.forEach(function (t) { byKey[t.key] = t; });
    var chosen = stagedKey();
    var b = B();
    var face = sel && b ? b.halfPos(sel.faceUid) : (mov ? "" : "");
    var dir = DIR_OF[face] || "";
    document.querySelectorAll("#pv-my-board .pv-ocean-hub, #pv-ocean-drop-zone").forEach(function (h) {
      var key = h.id === "pv-ocean-drop-zone" ? "new" : "o" + num(h.dataset.oceanUid);
      var t = byKey[key];
      var lit = !!t && picking;
      h.classList.toggle("td-target", lit && st.kind !== "pay");
      h.classList.toggle("td-chosen", picking && key === chosen);
      h.classList.toggle("td-veil", picking && !lit && st.kind !== "pay");
      var tap = h.querySelector(":scope > .td-tap");
      if (lit && st.kind !== "pay") {
        if (!tap) {
          tap = el("button", "td-tap"); tap.type = "button";
          tap.addEventListener("click", function (e) {
            e.stopPropagation(); e.preventDefault();
            var tt = targets().filter(function (x) { return x.key === tap.dataset.key; })[0];
            if (tt) pickTarget(tt);
          });
          h.appendChild(tap);
        }
        tap.dataset.key = key;
        var where = key === "new" ? "Start a new Ocean" : (b.oceanName(t.oceanUid) || "this Ocean");
        tap.setAttribute("aria-label", (mov ? "Move to " : "Play on ") + where);
      } else if (tap) tap.remove();
      // The exact spot, on the side the card's half fits.
      h.querySelectorAll(".td-slot").forEach(function (s) { s.classList.remove("td-slot"); });
      if (lit && sel && dir && key !== "new" && st.kind !== "pay") {
        var slot = h.querySelector(".pv-lane-" + dir + " .pv-lane-slot");
        if (slot) slot.classList.add("td-slot");
      }
    });
  }
  function paintPay(st) {
    if (!ui.payBox) return;
    var b = B(), p = st.kind === "pay" ? b.paying() : null;
    ui.payBox.classList.toggle("on", !!p);
    if (!p) return;
    var fu = faceOf(p);
    var src = b.imageFor(fu);
    if (ui.payImg.getAttribute("src") !== src) ui.payImg.setAttribute("src", src);
    ui.payHalf.className = "tdc-half h-" + b.halfPos(fu);
    var cost = num(p.cost_to_pay || 0), have = b.payPicked();
    ui.payName.textContent = p.face_name || "Card";
    fitName(ui.payName);
    ui.payWhere.textContent = p.kind === "play_ocean" ? "A new Ocean" : (b.oceanName(p.ocean_uid) || "your Ocean");
    var ck = cost + ":" + have;
    if (ui.payCoins.dataset.k !== ck) {
      ui.payCoins.dataset.k = ck; ui.payCoins.textContent = "";
      for (var i = 0; i < cost; i++) ui.payCoins.appendChild(el("i", i < have ? "on" : "", i < have ? "\u2713" : String(i + 1)));
    }
    ui.payN.textContent = have + " of " + cost + " picked";
    // The star box. Whether the ★ fires is what you pay with.
    var ability = b.starTextOf(p) || "";
    var sym = String(p.required_symbol || p.star_symbol || "");
    var symName = sym ? cap(sym) : "";
    var t1 = "", t2 = "", mode = "none";
    if (p.use_star) {
      var match = b.paysForStar(p);
      if (starOff) { mode = "skip"; t1 = "\u2605 " + (ability || "Star") + ": skipped"; t2 = "Tap to use it"; }
      else if (match) { mode = "on"; t1 = "\u2605 " + (ability || "Star") + " is on"; t2 = "Tap to skip it"; }
      else { mode = "off"; t1 = "\u2605 " + (ability || "Star") + " is off"; t2 = "Pay with a " + symName + " card to turn it on"; }
    } else if (p.star_symbol || ability) {
      mode = "none"; t1 = "\u2605 " + (ability || "Star") + " is off"; t2 = symName ? "No other " + symName + " card in your hand" : "Not on this play";
    } else {
      mode = "none"; t1 = "No \u2605 on this card"; t2 = "";
    }
    ui.payStar.className = "tdpay-star m-" + mode;
    ui.payStar.setAttribute("aria-disabled", (mode === "on" || mode === "skip") ? "false" : "true");
    ui.payStar.setAttribute("aria-pressed", mode === "on" ? "true" : "false");
    ui.payStarT1.textContent = t1; ui.payStarT2.textContent = t2;
  }

  // The Menu's copy of Full Screen says what the real one says, and is only
  // offered where the browser can do it (an iPhone cannot: it would only ever
  // answer "blocked").
  function paintMenu() {
    if (!ui || !ui.mFull) return;
    var full = $("pv-fullscreen-btn");
    var fsOk = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    ui.mFull.textContent = full ? (full.textContent || "").replace(/^\W+/, "").trim() : "";
    ui.mFull.style.display = full && full.style.display !== "none" && fsOk ? "" : "none";
  }

  // ── The reef's pager ──────────────────────────────────────────────
  function reefBox() { var t = $("pv-table"); return t ? t.getBoundingClientRect() : null; }
  function page(dir) {
    var t = $("pv-table"); if (!t) return;
    var step = Math.max(120, t.clientWidth * 0.8);
    try { t.scrollBy({ left: dir * step, behavior: "smooth" }); } catch (_) { t.scrollLeft += dir * step; }
  }
  function paintPager() {
    if (!ui || !on()) return;
    var t = $("pv-table"); if (!t) return;
    var max = t.scrollWidth - t.clientWidth;
    var canL = t.scrollLeft > 4, canR = t.scrollLeft < max - 4;
    var r = t.getBoundingClientRect();
    var nl = 0, nr = 0;
    document.querySelectorAll("#pv-my-board .td-target").forEach(function (h) {
      var b = h.getBoundingClientRect();
      if (b.right <= r.left + 24) nl++;
      else if (b.left >= r.right - 24) nr++;
    });
    ui.prev.classList.toggle("on", canL); ui.next.classList.toggle("on", canR);
    ui.prev.querySelector(".tdp-n").textContent = nl ? "+" + nl : "";
    ui.next.querySelector(".tdp-n").textContent = nr ? "+" + nr : "";
    ui.prev.classList.toggle("has-n", !!nl); ui.next.classList.toggle("has-n", !!nr);
  }
  // Bring the first glowing Ocean into view when a card is picked up.
  function revealFirstTarget() {
    requestAnimationFrame(function () {
      var t = $("pv-table"), h = document.querySelector("#pv-my-board .td-target");
      if (!t || !h) return;
      var r = t.getBoundingClientRect(), b = h.getBoundingClientRect();
      if (b.left >= r.left && b.right <= r.right) return;
      var x = t.scrollLeft + (b.left - r.left) - 12;
      try { t.scrollTo({ left: Math.max(0, x), behavior: "smooth" }); } catch (_) { t.scrollLeft = x; }
    });
  }

  // ── On and off ────────────────────────────────────────────────────
  function setOn(td) {
    if (!td) { sel = null; mov = null; staged = null; starOff = false; }
    dockPieces(td);
    fit(true);
    if (td) {
      sync();
      // Messages on the dock is this game's chat and nothing else.
      try { if (window.__ccChatGameOnly) window.__ccChatGameOnly(); } catch (_) {}
    } else {
      ["td-st-card", "td-st-pay", "td-st-mine", "td-back-on", "td-draw-now", "td-side"].forEach(function (c) { root.classList.remove(c); });
      document.querySelectorAll(".td-target,.td-veil,.td-chosen").forEach(function (h) { h.classList.remove("td-target", "td-veil", "td-chosen"); });
      document.querySelectorAll(".td-tap").forEach(function (x) { x.remove(); });
      document.querySelectorAll(".td-slot").forEach(function (x) { x.classList.remove("td-slot"); });
      if (ui) { ui.bar.classList.remove("on"); if (ui.payBox) ui.payBox.classList.remove("on"); }
      var b = B(); if (b) b.clearPreview();
    }
    try { var b2 = B(); if (b2) b2.rerender(); } catch (_) {}
  }
  window.ccOnThumbDockChange = setOn;

  // ── The keyboard ──────────────────────────────────────────────────
  // An iPhone lays its keyboard over the bottom half of the screen without
  // making the page any shorter, and that is where the message box is. While
  // the box in Messages has focus, the panel is laid out in what can still be
  // seen above the keyboard (window.visualViewport), with the box at its foot;
  // and the table is not re-fitted to the sliver that is left. This runs on
  // any touch screen, at the table and in the room before it, so it is set up
  // here and not with the dock.
  (function watchKeyboard() {
    var vv = window.visualViewport;
    if (!vv) return;
    var full = vv.height, wasUp = false;
    var kb = function () {
      var f = document.activeElement;
      var box = !!(f && f.closest && /^(INPUT|TEXTAREA)$/.test(f.tagName) && f.closest("#pv-chat-panel"));
      if (!box) full = vv.height;
      var lost = Math.max(full - vv.height, (window.innerHeight || 0) - vv.height);
      var up = box && lost > 80 && (on() || !!window.CC_IS_MOBILE);
      root.classList.toggle("td-kb", up);
      root.classList.toggle("td-kb-text", up && f.tagName === "TEXTAREA");
      if (up) {
        root.style.setProperty("--td-kb-top", Math.round(vv.offsetTop) + "px");
        root.style.setProperty("--td-kb-h", Math.round(vv.height) + "px");
      }
      // The keyboard has gone: the table is fitted again to the screen it is
      // on now. Re-fitting waited while it was up, and the screen's last
      // change of size may have come and gone in that time.
      if (wasUp && !up) settle();
      wasUp = up;
    };
    // Now, and once the keyboard has finished sliding away.
    var settle = function () { refit(); setTimeout(refit, 450); };
    vv.addEventListener("resize", kb);
    vv.addEventListener("scroll", kb);
    document.addEventListener("focusin", kb);
    document.addEventListener("focusout", function () { setTimeout(function () { kb(); if (!typing()) settle(); }, 60); });
  })();

  // ── A tap is a press ──────────────────────────────────────────────
  // On an iPhone a tap is not a click yet when the finger lifts. Safari
  // first rules out a double tap, a hover and a long press, then looks again
  // at what is under the finger, and if that is not the very element it saw
  // when the finger landed (the table repaints on every move the server
  // sends) it drops the tap without a word. Players felt that as Play Card,
  // Surf's Up and the Menu "rarely responding". So on the dock a clean tap
  // on a button is pressed the moment the finger lifts, and the browser's
  // own click, which would only come after, is cancelled (and dropped, if a
  // browser sends it anyway). Cards are not buttons: picking one up,
  // dragging it, and a swipe on the Pool or the reef stay with the game's
  // own touch handling (setupTouchDrag in preview-app.js).
  (function fastTaps() {
    var SLOP = 12;        // px a finger may wander and still be a tap
    var LONG_MS = 650;    // held longer than this is a hold, not a tap
    var LATE_MS = 700;    // how long the browser's own late click is dropped
    var PRESS = "button, [role='button'], .td-panel-scrim, #td-scrim, #pv-draw-deck";
    var NOT = "input, textarea, select, label, [contenteditable='true'], [draggable='true'], .pv-hand-card";
    var down = null, made = null, glide = null, glideUntil = 0;
    function finger(list, id) {
      for (var i = 0; list && i < list.length; i++) if (list[i].identifier === id) return list[i];
      return null;
    }
    function pressable(t) {
      var p = t && t.closest ? t.closest(PRESS) : null;
      return p && !p.closest(NOT) ? p : null;
    }
    // A press shows the instant the finger lands, not when the server's
    // answer comes back: a move is a round trip, about 0.2 s from a phone,
    // and the dock turns the browser's own tap flash off. It stays a moment
    // past the lift so a quick tap is seen at all. A dim, never a squeeze
    // (css: .td-pressed): nothing moves under the finger.
    var lit = null, fading = null, fadeT = 0;
    function light(el) {
      if (fading) { clearTimeout(fadeT); fading.classList.remove("td-pressed"); fading = null; }
      if (lit && lit !== el) lit.classList.remove("td-pressed");
      lit = el; el.classList.add("td-pressed");
    }
    function unlight(linger) {
      var el = lit; lit = null;
      if (!el) return;
      if (!linger) { el.classList.remove("td-pressed"); return; }
      fading = el;
      fadeT = setTimeout(function () { if (fading === el) { el.classList.remove("td-pressed"); fading = null; } }, 140);
    }
    // A finger that lands on a list while it glides is stopping the list,
    // not pressing whatever button the list carried under it.
    document.addEventListener("scroll", function (e) {
      glide = e.target; glideUntil = Date.now() + 120;
    }, { capture: true, passive: true });
    document.addEventListener("touchstart", function (e) {
      down = null; unlight(false);   // a second finger (a pinch) is no press
      if (!on() || !e.touches || e.touches.length !== 1) return;
      var f = e.touches[0], p = pressable(e.target);
      if (!p) return;
      if (Date.now() < glideUntil && glide && glide.contains && glide.contains(p)) return;
      down = { el: p, id: f.identifier, x: f.clientX, y: f.clientY, at: Date.now() };
      // Not a disabled button, and not the clear tap-off layers.
      if (!p.disabled && !p.classList.contains("off") && !p.matches(".td-panel-scrim, #td-scrim")) light(p);
    }, { capture: true, passive: true });
    document.addEventListener("touchmove", function (e) {
      if (!down) return;
      var f = finger(e.changedTouches, down.id);
      if (f && (Math.abs(f.clientX - down.x) > SLOP || Math.abs(f.clientY - down.y) > SLOP)) { down = null; unlight(false); }
    }, { capture: true, passive: true });
    document.addEventListener("touchcancel", function () { down = null; unlight(false); }, { capture: true, passive: true });
    document.addEventListener("touchend", function (e) {
      var d = down; down = null;
      if (!d || !on() || !e.cancelable) { unlight(false); return; }
      var f = finger(e.changedTouches, d.id), p = d.el;
      if (!f || Date.now() - d.at > LONG_MS || p.disabled || !p.isConnected) { unlight(false); return; }
      if (Math.abs(f.clientX - d.x) > SLOP || Math.abs(f.clientY - d.y) > SLOP) { unlight(false); return; }
      var r = p.getBoundingClientRect();
      if (f.clientX < r.left - SLOP || f.clientX > r.right + SLOP || f.clientY < r.top - SLOP || f.clientY > r.bottom + SLOP) { unlight(false); return; }
      e.preventDefault();
      made = { el: p, x: f.clientX, y: f.clientY, at: Date.now() };
      unlight(true);
      p.click();
    }, { capture: true, passive: false });
    document.addEventListener("click", function (e) {
      if (!made || !e.isTrusted) return;
      if (Date.now() - made.at > LATE_MS) { made = null; return; }
      var near = Math.abs(e.clientX - made.x) <= 24 && Math.abs(e.clientY - made.y) <= 24;
      if (near || made.el === e.target || made.el.contains(e.target)) {
        e.preventDefault(); e.stopImmediatePropagation(); made = null;
      }
    }, true);
  })();

  window.__ccThumb = {
    on: on, sync: sync, fit: fit, handTap: handTap, boardTap: boardTap, poolTap: poolTap,
    zoomReset: zoomReset, clear: clear,
    // For tests: what the table is waiting on, in the words it shows.
    state: function () { var s = stateNow(); return { kind: s.kind, title: s.title, hint: s.hint, big: s.big, sel: sel, mov: mov, staged: staged, starOff: starOff }; },
  };
  // The class may already be on (a reload in a match): catch up.
  if (on()) { try { setOn(true); } catch (_) {} }
})();
