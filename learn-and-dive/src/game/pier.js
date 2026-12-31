/* Learn and Dive (code name GULP): the Pier, the first habitat, played as the Mullet and the four Pier
   animals you grow into. World space is the pier painting scaled up 3 times across; its water band (from just
   under the foam to the bottom) is stretched down so the water is deep. It is still the one painting, with
   nothing painted over it. Every number that balances play comes from config.js.
   The hub runs down the middle, one above the other: Critter Cove at the top, the leaderboard below it and the
   daily chest below that. Below, the water is in five zones; each Pier animal has its own hunter, and the two
   biggest animals each have a boss. Passages at the Pier's two edges lead to places to explore (C.PLACES),
   each its own Currents and Critters painting with its own animals and hunters, and a little cave in the
   bottom-left corner leads down to the Deep Ocean. King crabs walk the bottom (C.CRAWLERS). */
(function () {
  'use strict';
  const C = window.GULP_CONFIG, ST = window.GULP_STATE, A = window.GULP_AUDIO;
  const E = C.ECONOMY, FOOD = C.FOOD;
  const IMG_W = 1672, IMG_H = 941, SCALE = 3.0;
  // the painting is cut just under the foam (row CUT): above, it keeps its shape; below, the water is
  // stretched DEEP_STRETCH times taller (3.84 from 2026-12-28; 5.6 since 2026-12-29, when the owner asked for
  // "the pier and all the other things" to "go father down": the water is about 40 percent deeper than before)
  const CUT = 705, DEEP_STRETCH = 5.6;
  const W = Math.round(IMG_W * SCALE), TOP_H = Math.round(CUT * SCALE);
  const H = TOP_H + Math.round((IMG_H - CUT) * SCALE * DEEP_STRETCH);
  // measured from the painting: foam runs 52 to 65 percent down, the centre piling 43 to 57.5 percent across
  const SURFACE = Math.round(0.575 * IMG_H * SCALE), CEIL = Math.round(0.615 * IMG_H * SCALE), FLOOR = H - 150;
  const PILING = [Math.round(0.43 * W), Math.round(0.575 * W)];
  const WATER = FLOOR - CEIL;
  const atDepth = f => CEIL + WATER * f; // a share of the way down, from the water's surface to the sand
  // The hub, down the middle of the Pier, one above the other (owner, 2026-12-28): the hermit crab's Critter
  // Cove on the big piling at the top, where you start, the leaderboard below it and the daily chest below that.
  // Hunters keep away from it.
  const MID = Math.round(W / 2);
  const COVE = { x: MID, y: CEIL + 215 };
  const BOARD = { x: MID, y: CEIL + 525, w: 380, h: 320 };
  const CHEST = { x: MID, y: CEIL + 800 };
  const HUB = { x: MID, y: Math.round((COVE.y + CHEST.y) / 2), y0: COVE.y - 100, y1: CHEST.y };
  const ROPE_POINTS = 14;
  // The Pier's drifting food is plankton only: drawn algae tufts and seafloor bits looked like grass and flowers
  // painted over the art, so they were taken out (owner, 2026-12-28).
  const ANIMAL_FOOD = { smallfish: 1, squid: 1, bigfish: 1, bigmullet: 1, bigbunker: 1 }; // living things: never faded
  const HUNTING = new Set(['chase', 'windup', 'dart', 'recover', 'lunge']); // a hunter in one of these is after you
  const sideX = side => side === 'left' ? [150, PILING[0] - 250] : side === 'right' ? [PILING[1] + 250, W - 150] : side === 'piling' ? [PILING[0] - 500, PILING[1] + 500] : [150, W - 150];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const hms = ms => { const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); };
  const PIER_LIM = { x0: 60, x1: W - 60, y0: CEIL + 30, y1: FLOOR - 40 };
  const mmss = secs => { const t = Math.ceil(secs); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  // The little cave in the Pier's bottom-left corner, the way down to the Deep Ocean (owner, 2026-12-29: "there is
  // a whole to go into the deep ocean at the bottom in the corner make there a little cave"). The opening is
  // textures.js 'cave', its bottom on the bottom of the world; swim into its mouth to go down.
  const CAVE = { x: 300, y: H - 200 };
  // the bottom, where the crabs walk: just under the lowest an animal can swim, so a fish on the bottom meets them
  const CRAWL_Y = FLOOR - 16;

  // Places to explore, beside the Pier (owner, 2026-12-28). Each is its own stretch of world to the right of the
  // Pier (x past W), never in view from it; a passage at the Pier's edge, at the place's depth, takes you there
  // with a quick fade. The painting is shown whole, scaled up; nothing is drawn over it but gameplay things.
  // Hidden chests sit in the rocks: spots are shares of the painting, measured from it.
  const PLACE_ART = { 'coral-reef': [1672, 941], 'kelp-garden': [1701, 925], 'artificial-reef': [1672, 941], 'deep-ocean': [1672, 941] };
  // hiding spots among the rocks of the Coral Reef, and among the dark shapes of the Deep Ocean (shares of the
  // painting; in the Deep Ocean they are near the sea floor, below its abyss: see paintY)
  const HIDE_SPOTS = {
    reef: [[0.05, 0.56], [0.13, 0.8], [0.07, 0.93], [0.2, 0.62], [0.87, 0.55], [0.95, 0.7], [0.84, 0.87], [0.96, 0.94]],
    deep: [[0.06, 0.55], [0.16, 0.88], [0.36, 0.93], [0.74, 0.76], [0.92, 0.62], [0.97, 0.9]]
  };
  // The Deep Ocean's abyss (C.PLACES abyss): this stretch of its painting, the plain open water in the middle of
  // its top (shares of the painting, measured from it), repeats down above the painting, every other copy upside
  // down so they meet without a seam; the painting's own top fades in over the last one (textures.js).
  const ABYSS = { x0: 0.22, x1: 0.78, y0: 0.02, y1: 0.4 };
  // each place's badge, for its mark on the mini map
  const MAP_BADGE = { reef: 'badge-coral-reef', kelp: 'badge-kelp', arena: 'badge-artificial-reef', deep: 'badge-deep' };
  const PLACES = [];
  {
    let px = W + 1600;
    for (const d of C.PLACES) {
      const [iw, ih] = PLACE_ART[d.art], w = Math.round(iw * d.scale), ph = Math.round(ih * d.scale), left = d.side === 'left';
      // abyss: d.abyss copies of the plain water, each `band` tall, above the painting (`extra` in all)
      const band = d.abyss ? Math.round((ABYSS.y1 - ABYSS.y0) * ih * d.scale) : 0, extra = band * (d.abyss || 0), h = ph + extra;
      const pl = { def: d, id: d.id, x0: px, y0: 0, w, h, x1: px + w, y1: h, band, extra, ph };
      // where a share of the painting's height is in the world (the painting sits below the abyss)
      pl.paintY = f => Math.round(pl.y0 + extra + f * ph);
      pl.lim = { x0: pl.x0 + 60, x1: pl.x1 - 60, y0: pl.y0 + 60, y1: pl.y1 - 50 };
      // the passage in the Pier: at its edge, or (side 'corner') the little cave in the bottom-left corner
      pl.cave = d.side === 'corner';
      pl.gate = pl.cave ? { x: CAVE.x, y: CAVE.y } : { x: left ? 70 : W - 70, y: Math.round(atDepth(d.depth)) };
      // the way back is in the open water on the Pier's side (you arrive beside it: see arrivePoint); from the
      // Deep Ocean it is up at the top. The race starts mid-water.
      pl.exit = pl.cave ? { x: Math.round(pl.x0 + 0.5 * w), y: pl.y0 + 230 } : { x: Math.round(left ? pl.x1 - 0.12 * w : pl.x0 + 0.12 * w), y: Math.round(0.3 * h) };
      pl.startRing = { x: Math.round(pl.x0 + 0.5 * w), y: Math.round(0.42 * h) };
      PLACES.push(pl); px += w + 1600;
    }
  }
  const txt = (scene, x, y, str, size, o) => scene.add.text(x, y, str, Object.assign({ fontFamily: 'Nunito, sans-serif', fontStyle: '900', fontSize: (size * 2) + 'px', color: '#15325c' }, o || {})).setScale(0.5);

  class PierScene extends Phaser.Scene {
    constructor() { super('pier'); }

    create() {
      this.G = window.Gulp; this.s = this.G.state;
      this.t = 0; this.mode = 'title'; // title | intro | play | cinematic
      const tex = this.textures.get('pier');
      // the file is the painting upscaled (2x, from the lossless original), so its frames are measured in the
      // file's own pixels: k file pixels for each pixel of the painting
      const k = tex.source[0].width / IMG_W;
      if (!tex.has('top')) { tex.add('top', 0, 0, 0, IMG_W * k, CUT * k); tex.add('deep', 0, 0, CUT * k, IMG_W * k, (IMG_H - CUT) * k); }
      this.add.image(0, 0, 'pier', 'top').setOrigin(0).setDisplaySize(W, TOP_H).setDepth(0);
      this.add.image(0, TOP_H - 2, 'pier', 'deep').setOrigin(0).setDisplaySize(W, H - TOP_H + 2).setDepth(0);
      for (const pl of PLACES) {
        if (!pl.extra) { this.add.image(pl.x0, pl.y0, pl.def.art).setOrigin(0).setDisplaySize(pl.w, pl.h).setDepth(0); continue; }
        // the Deep Ocean: the abyss (the plain water from the top of its painting, again and again), then the
        // painting at the bottom, its top fading in over the last copy (see ABYSS)
        const t = this.textures.get(pl.def.art), [iw, ih] = PLACE_ART[pl.def.art], k = t.source[0].width / iw;
        if (!t.has('abyss')) t.add('abyss', 0, Math.round(ABYSS.x0 * iw * k), Math.round(ABYSS.y0 * ih * k), Math.round((ABYSS.x1 - ABYSS.x0) * iw * k), Math.round((ABYSS.y1 - ABYSS.y0) * ih * k));
        const n = Math.ceil((pl.extra + 0.32 * pl.ph) / pl.band);
        for (let i = 0; i < n; i++) this.add.image(pl.x0, pl.y0 + i * pl.band, pl.def.art, 'abyss').setOrigin(0).setDisplaySize(pl.w, pl.band + 2).setFlipY(i % 2 === 1).setDepth(0);
        this.add.image(pl.x0, pl.y0 + pl.extra, this.textures.exists('deep-ocean-fade') ? 'deep-ocean-fade' : pl.def.art).setOrigin(0).setDisplaySize(pl.w, pl.ph).setDepth(0);
      }
      this.cameras.main.setBounds(0, 0, W, H);
      this.places = PLACES; this.area = null; this.pushT = 0; this.pod = [];
      // the places outlive a game (they are made once, with the page): start each game with a fresh arena
      for (const pl of PLACES) { pl.homes = []; pl.boss = null; pl.bossHits = {}; pl.nextBossAt = 0; }

      this.foods = [];
      this.spawnAcc = {};
      this.makeBubbles();
      this.makeCove();
      this.makeHub();
      this.makeGates();
      for (let i = 0; i < this.target(null); i++) this.spawnFood('plankton', true);
      this.schools = [];
      this.makeSchools();
      this.makeSquid();
      this.crawlers = []; this.deepChest = null;
      this.makeCrawlers(null); // king crabs on the Pier's bottom
      this.buddies = [];
      this.makePlayer(this.s.animal, COVE.x + 170, COVE.y + 40); // you start at Critter Cove
      this.bigs = []; this.bigRespawn = 0; this.shield = 0; this.rising = 0; this.seenT = 0;
      this.hiding = null; this.hideHold = 0; this.frozen = false;
      this.treasures = []; this.zoneIdx = -1; this.boss = null; this.atCove = false;
      // where the big fish live is picked again every game (owner, 2026-12-28)
      this.homes = this.planHomes();
      this.syncBigFish(true);
      // the title is a still picture: your fish waits on the title card, and leaps in when you press Play
      this.setPlayerShown(false);
      this.titleView();

      this.hintRing = this.add.graphics().setDepth(28);
      this.whistleRing = this.add.graphics().setDepth(27);
      this.ringGfx = this.add.graphics().setDepth(26);
      this.bossMark = this.add.graphics().setDepth(29);
      this.bird = null; this.gift = null;
      this.birdT = E.birdFirstAfter; this.birdCount = 0;
      this.autoGulpT = 0; this.autoSellT = 0; this.ability = { cd: 0, dash: 0, ball: 0 }; this.ball = [];
      this.youGlow.setDepth(29);
      this.fullNoticed = false;

      // input: with a mouse the fish swims toward the pointer, and a click in the water uses the animal's special
      // ability (owner, 2026-12-28). On a touch screen only the joystick moves you (owner, 2026-12-30: "make it so
      // you can only move the joystick to move around you can't move around by touching the screen"): a finger on
      // the water neither steers nor uses the ability (the round buttons do that); a tap on the leaderboard sign in
      // the water still opens the leaderboard (its own handler, below).
      this.aim = null; this.tap = null;
      // The MOUSE steers from the window, not from the canvas. The HUD's cards (the fun fact, the tasks, the Ocean
      // Cycle card, the banner, the round buttons) sit on top of the canvas, so the canvas stops hearing the mouse
      // over them, and Phaser's 'gameout' used to clear the aim: the critter stopped dead whenever the pointer
      // crossed a card (owner, 2026-12-29: "make sure when your mouse goes over the overlay it does not stop moving
      // your critter"). Now it keeps swimming toward the mouse over every card and button. One exception: the
      // crab's "Buy or sell?" bubble sits just outside the cove's ring, so following the mouse onto it would carry
      // the critter out of the ring and close the bubble before Sell could be pressed; over the bubble the critter
      // settles in the cove instead. A menu that pauses the game (the Market, the journal, settings, a new animal's
      // card) and the title screen do not steer either: the pointer is busy there, and following it to the Market's
      // close button carried the critter straight out of the cove the moment the Market closed (found by the test,
      // 2026-12-29). After a menu closes the critter waits until the mouse moves again. The aim also clears when
      // the mouse leaves the window or the window loses focus. Clicks are unchanged: windowEvents stays off, so a
      // click on a card never reaches the water.
      let box = null;
      const newBox = () => { box = null; };
      const toGame = e => {
        const r = box || (box = this.game.canvas.getBoundingClientRect());
        return { sx: (e.clientX - r.left) * this.scale.width / (r.width || 1), sy: (e.clientY - r.top) * this.scale.height / (r.height || 1) };
      };
      const mouseSteer = e => {
        if (e.pointerType !== 'mouse') return;
        const t = e.target, busy = this.G.paused || !!(t && t.closest && t.closest('#crab, #title, #veil, #panel-root'));
        this.aim = busy ? null : toGame(e);
      };
      const mouseGone = e => { if (!e.relatedTarget) this.aim = null; };
      const blurred = () => { this.aim = null; };
      window.addEventListener('pointermove', mouseSteer, { capture: true, passive: true });
      document.addEventListener('mouseout', mouseGone);
      window.addEventListener('blur', blurred);
      window.addEventListener('resize', newBox);
      this.events.once('shutdown', () => {
        window.removeEventListener('pointermove', mouseSteer, { capture: true });
        document.removeEventListener('mouseout', mouseGone);
        window.removeEventListener('blur', blurred);
        window.removeEventListener('resize', newBox);
      });
      this.input.on('pointerdown', (p, over) => {
        A.unlock();
        if (p.wasTouch) return; // a finger on the water does nothing (only the joystick moves you)
        this.aim = { sx: p.x, sy: p.y };
        if (!(over && over.length)) this.clickAbility();
      });
      this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE');
      this.input.keyboard.on('keydown-SPACE', () => this.useAbility());

      this.G.bus.emit('scene-ready', this);
    }

    // ---------------- world ----------------
    makeBubbles() {
      this.bubbles = this.add.particles(0, 0, 'bubble', {
        x: { min: 0, max: W }, y: FLOOR + 10, lifespan: { min: 7000, max: 12000 },
        speedY: { min: -70, max: -130 }, speedX: { min: -8, max: 8 }, scale: { start: 0.35, end: 0.75 },
        alpha: { start: 0.85, end: 0 }, frequency: 90, quantity: 1
      }).setDepth(40);
      this.trail = this.add.particles(0, 0, 'bubble', {
        lifespan: 900, speedY: { min: -60, max: -20 }, speedX: { min: -20, max: 20 },
        scale: { start: 0.35, end: 0.05 }, alpha: { start: 0.9, end: 0 }, emitting: false
      }).setDepth(31);
      this.sparks = this.add.particles(0, 0, 'spark', {
        lifespan: 800, speed: { min: 80, max: 260 }, scale: { start: 0.9, end: 0 }, rotate: { min: 0, max: 360 },
        alpha: { start: 1, end: 0 }, emitting: false
      }).setDepth(45);
      this.spray = this.add.particles(0, 0, 'drop', {
        lifespan: 700, speed: { min: 160, max: 420 }, angle: { min: 210, max: 330 }, gravityY: 1300,
        scale: { start: 1.1, end: 0.3 }, alpha: { start: 1, end: 0.2 }, emitting: false
      }).setDepth(46);
    }

    makeCove() {
      // everything about the Cove sits in one circle: the crab on the big piling, its name and a coin just above
      const c = this.cove = { x: COVE.x, y: COVE.y, cy: COVE.y - 30, bounce: 0, pulse: 0 };
      c.ring = this.add.graphics().setDepth(19);
      c.crab = this.add.image(c.x, c.y, 'a-hermit-crab').setDepth(21).setFlipX(true); // painted facing left; face the water
      c.base = 104 / c.crab.width; // about the size of the Mullet, so it reads as a small crab next to the fish
      c.crab.setScale(c.base);
      c.label = txt(this, c.x + 14, c.y - 98, 'Critter Cove', 26, { stroke: '#fff6e0', strokeThickness: 12 }).setOrigin(0.5).setDepth(21);
      c.coin = this.add.image(c.label.x - c.label.displayWidth / 2 - 22, c.y - 98, 'coin').setDepth(21);
      c.coinBase = 34 / c.coin.width;
      c.coin.setScale(c.coinBase);
    }
    updateCove(dt) {
      const c = this.cove;
      // the crab's little hop when you trade: computed from one fixed size every frame, so it can never grow
      c.bounce = Math.max(0, c.bounce - dt * 2.5);
      const k = Math.sin((1 - c.bounce) * Math.PI * 3) * c.bounce;
      c.crab.setScale(c.base * (1 - 0.06 * k), c.base * (1 + 0.14 * k));
      c.crab.y = c.y + Math.sin(this.t * 2.1) * 3 - 10 * Math.max(0, k);
      c.crab.rotation = Math.sin(this.t * 1.3) * 0.04;
      c.coin.scaleX = c.coinBase * Math.cos(this.t * 2.4);
      const has = this.s.used > 0, full = ST.full(this.s);
      c.pulse = lerp(c.pulse, full ? 1 : has ? 0.55 : 0.2, Math.min(1, dt * 3));
      const r = E.sellRadius, w = (Math.sin(this.t * (full ? 5 : 2.5)) + 1) / 2;
      c.ring.clear();
      c.ring.fillStyle(0xffd25a, 0.10 * c.pulse + 0.05);
      c.ring.fillCircle(c.x, c.cy, r);
      c.ring.lineStyle(6, 0xffd25a, 0.4 + 0.5 * c.pulse * w);
      c.ring.strokeCircle(c.x, c.cy, r + w * 8 * c.pulse);
    }
    inCove(extra) { const p = this.player, c = this.cove; return !this.area && Math.hypot(p.x - c.x, p.y - c.cy) < E.sellRadius + p.mv.size * 0.3 + (extra || 0); }
    // where the cove is on the screen (CSS pixels), for the crab's "Buy or sell?" bubble: its middle, and the
    // right and bottom edges of its ring
    crabPoint() {
      const c = this.cove, d = this.G.dpr || 1, sp = this.worldToScreen(c.x, c.cy), r = (E.sellRadius + 24) * this.cameras.main.zoom / d;
      return { x: sp.x / d, cy: sp.y / d, rx: sp.x / d + r, by: sp.y / d + r };
    }
    // the hub, the line down the middle from Critter Cove, past the leaderboard, to the daily chest, is the one safe
    // place in the Pier (owner, 2026-12-30: "you should not be safe in the entire pier just the section of the pier
    // that you spawn it at the top to the bottom on the daily chest"). Hunters keep E.hub.safe away from that line
    // and never feed near it; you are safe within E.hub.safe - 150 of it (inHub), with the margin between so a
    // hunter is never right at its edge. Everywhere else in the Pier a hunter can catch you.
    hubDist(x, y) { return Math.hypot(x - MID, y - clamp(y, HUB.y0, HUB.y1)); }
    nearHub(x, y, pad) { return !this.area && x <= W && this.hubDist(x, y) < E.hub.safe + (pad || 0); }
    inHub() { const p = this.player; return !!p && this.nearHub(p.x, p.y, -150); }
    awayFromHub(x) { return x < MID ? MID - E.hub.safe - 300 : MID + E.hub.safe + 300; }
    today() { return this.G.today ? this.G.today() : ST.today(); }
    now() { return this.G.now ? this.G.now() : Date.now(); }

    // ---------------- the hub: the leaderboard and the daily chest ----------------
    // The leaderboard is a cream sign in the water below Critter Cove, showing the top five (or, while it cannot
    // be read, your own coins). Tap it to open the full board. The daily chest sits below it, with a 24-hour timer.
    // Both copies have a leaderboard (src/core/board.js): the website's since 2026-12-29, where the sign used to be
    // My Records (owner: "replace my records with leaderboards").
    makeHub() {
      const b = BOARD, t = (x, y, str, size, o) => txt(this, x, y, str, size, o).setDepth(22);
      const g = this.add.graphics().setDepth(21);
      g.fillStyle(0x15325c, 1).fillRoundedRect(b.x - b.w / 2 + 6, b.y - b.h / 2 + 10, b.w, b.h, 30); // its shadow, like every panel
      g.fillStyle(0xfef5e6, 1).fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 30);
      g.lineStyle(7, 0x15325c, 1).strokeRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 30);
      g.fillStyle(0xffd25a, 1).fillRoundedRect(b.x - b.w / 2 + 12, b.y - b.h / 2 + 12, b.w - 24, 58, 20);
      t(b.x, b.y - b.h / 2 + 41, 'Leaderboard', 30).setOrigin(0.5);
      const rows = [];
      for (let i = 0; i < 5; i++) {
        const y = b.y - b.h / 2 + 100 + i * 40;
        rows.push({ rank: t(b.x - b.w / 2 + 26, y, '', 22).setOrigin(0, 0.5), name: t(b.x - b.w / 2 + 62, y, '', 22).setOrigin(0, 0.5), coins: t(b.x + b.w / 2 - 26, y, '', 22).setOrigin(1, 0.5) });
      }
      const foot = t(b.x, b.y + b.h / 2 - 24, 'Tap to see it all', 17, { color: '#4a6f94' }).setOrigin(0.5);
      this.board = { g, rows, foot, t: 0 };
      this.add.zone(b.x, b.y, b.w, b.h).setDepth(22).setInteractive({ useHandCursor: true })
        .on('pointerdown', () => { if (this.mode === 'play' && this.G.hud) this.G.hud.openJournal('board'); });
      // the daily chest: shut and glowing when it is ready, open with a countdown until it is ready again
      const c = this.chest = { x: CHEST.x, y: CHEST.y, ready: false };
      c.glow = this.add.image(c.x, c.y, 'glow').setDepth(20).setTint(0xffd25a).setAlpha(0);
      c.img = this.add.image(c.x, c.y, 'chest-closed').setDepth(22);
      c.base = 120 / c.img.width; c.img.setScale(c.base);
      c.label = t(c.x, c.y + 74, 'Daily chest', 22, { stroke: '#fff6e0', strokeThickness: 10 }).setOrigin(0.5);
      c.timer = t(c.x, c.y + 104, '', 19, { color: '#2c5a8a', stroke: '#fff6e0', strokeThickness: 9 }).setOrigin(0.5);
      this.refreshBoard(true);
    }
    refreshBoard(force) {
      const bd = this.board, B = window.GULP_BOARD, s = this.s;
      const fmt = n => Math.floor(n).toLocaleString('en-US');
      const set = (i, rank, name, coins, mine) => { const r = bd.rows[i]; r.rank.setText(rank); r.name.setText(name); r.coins.setText(coins); for (const t of [r.rank, r.name, r.coins]) t.setColor(mine ? '#a8321f' : '#15325c'); };
      if (B && (B.status === 'ready' || B.status === 'slow') && B.rows.length) {
        for (let i = 0; i < 5; i++) {
          const r = B.rows[i];
          if (r) set(i, String(i + 1), r.nick.length > 12 ? r.nick.slice(0, 11) + '.' : r.nick, fmt(r.coins), r.id === B.me); else set(i, '', '', '', false);
        }
        bd.foot.setText(s.board.on ? 'Tap to see it all' : 'Tap to join with a nickname');
      } else {
        // 'slow' with no rows yet is the first look at the board still on its way (a game server waking up), not an empty board
        const on = B && B.status === 'ready', waiting = B && (B.status === 'idle' || B.status === 'loading' || B.status === 'slow');
        set(0, '', 'Coins you earned', fmt(s.life.coins), true);
        set(1, '', on ? 'Nobody is on it yet' : waiting ? 'Loading...' : B && B.kind === 'site' ? 'Could not load it' : 'Works on claude.ai', '', false);
        for (let i = 2; i < 5; i++) set(i, '', '', '', false);
        bd.foot.setText(on ? 'Tap to join' : 'Tap to read more');
      }
    }
    updateHub(dt) {
      const bd = this.board;
      bd.t -= dt; if (bd.t <= 0) { bd.t = 1.5; this.refreshBoard(); }
      // the daily chest opens again 24 hours after you last opened it; the timer on it counts down
      const c = this.chest, left = ST.dailyLeft(this.s, this.now()), ready = left <= 0;
      if (ready !== c.ready) { c.ready = ready; c.img.setTexture(ready ? 'chest-closed' : 'chest-open'); }
      const say = ready ? 'Ready! Swim into it' : 'Opens in ' + hms(left);
      if (c.timer.text !== say) c.timer.setText(say);
      c.img.y = c.y + Math.sin(this.t * 2) * (ready ? 6 : 2);
      c.img.rotation = ready ? Math.sin(this.t * 7) * 0.05 * Math.max(0, Math.sin(this.t * 1.3)) : 0; // a little wiggle: open me
      c.glow.setPosition(c.x, c.img.y).setScale(3 + Math.sin(this.t * 3) * 0.3).setAlpha(ready ? 0.75 : 0);
      if (ready && this.mode === 'play' && !this.area) {
        const p = this.player;
        if (Math.hypot(p.x - c.x, p.y - c.y) < 70 + p.mv.size * 0.35) this.openChest();
      }
      // treasure chests a boss left behind
      for (const t of this.treasures) {
        t.img.y = t.y + Math.sin(this.t * 2.2 + t.ph) * 8; t.glow.setPosition(t.x, t.img.y).setScale(2.8 + Math.sin(this.t * 4) * 0.3);
        const p = this.player;
        if (!t.taken && this.t - t.born > 1 && this.mode === 'play' && t.area === (this.area ? this.area.id : null) && Math.hypot(p.x - t.x, p.y - t.img.y) < 70 + p.mv.size * 0.35) this.takeTreasure(t);
      }
    }
    openChest() {
      const res = ST.openDaily(this.s, this.now(), this.today());
      if (!res) return;
      const c = this.chest;
      c.ready = false; c.img.setTexture('chest-open');
      this.tweens.add({ targets: c.img, scale: c.base * 1.25, yoyo: true, duration: 220, ease: 'Back.Out' });
      this.sparks.explode(36, c.x, c.y - 30);
      A.sfx.gift();
      const sp = this.worldToScreen(c.x, c.y - 40);
      this.G.bus.emit('chest', { coins: res.coins, boost: res.boost, sx: sp.x, sy: sp.y });
    }
    takeTreasure(t) {
      t.taken = true;
      ST.addCoins(this.s, t.coins); ST.addGrowth(this.s, t.grow || 0);
      t.img.setTexture('chest-open');
      this.sparks.explode(40, t.x, t.y - 30);
      A.sfx.gift();
      const sp = this.worldToScreen(t.x, t.y - 40);
      this.tweens.add({ targets: [t.img, t.glow], alpha: 0, delay: 900, duration: 700, onComplete: () => { t.img.destroy(); t.glow.destroy(); } });
      this.treasures = this.treasures.filter(x => x !== t);
      this.G.bus.emit('treasure', { by: t.by, coins: t.coins, grow: t.grow || 0, sx: sp.x, sy: sp.y });
    }
    dropTreasure(by, x, y, coins, grow) {
      // it rests where the animal that earned it can reach. It waits a second before it can be taken: the last
      // hit on a boss's tail leaves you right beside it, and the chest used to open in the same moment it appeared
      const pl = this.area, ty = pl ? Math.min(y, pl.lim.y1 - 60) : Math.min(y, this.reachY(x) - 40), img = this.add.image(x, ty, 'chest-closed').setDepth(24);
      img.setScale(110 / img.width);
      const glow = this.add.image(x, ty, 'glow').setDepth(23).setTint(0xffd25a).setAlpha(0.85);
      this.treasures.push({ by, x, y: ty, img, glow, coins, grow: grow || 0, ph: rnd(0, 6), born: this.t, area: pl ? pl.id : null });
    }

    // ---------------- passages to the places ----------------
    // A glowing passage at the Pier's edge, at the place's depth, with its name and an arrow out.
    makeGates() {
      for (const pl of PLACES) {
        if (pl.cave) { this.makeCave(pl); continue; }
        const g = pl.gate, left = pl.def.side === 'left';
        // the passage glows at the very edge; its name and arrow sit further in, clear of the HUD's task list
        const glow = this.add.image(g.x, g.y, 'glow').setDepth(18).setTint(0xfff6e0).setAlpha(0.6);
        const ax = g.x + (left ? 300 : -300);
        const arrow = this.add.image(ax, g.y, 'arrow').setDepth(22).setFlipX(left);
        const label = txt(this, ax + (left ? 46 : -46), g.y - 6, pl.def.name, 28, { stroke: '#fff6e0', strokeThickness: 12 }).setOrigin(left ? 0 : 1, 0.5).setDepth(22);
        const who = C.ECONOMY.pierOrder.find(id => ST.placeOpen(this.s, pl.id, id));
        const sub = who && who !== C.ECONOMY.pierOrder[0] ? (window.GULP_FACTS[who] || {}).name + ' and bigger' : 'For every animal';
        const note = txt(this, ax + (left ? 46 : -46), g.y + 34, sub, 18, { color: '#2c5a8a', stroke: '#fff6e0', strokeThickness: 9 }).setOrigin(left ? 0 : 1, 0.5).setDepth(22);
        pl.gateArt = { glow, arrow, label, note, left, ax };
      }
    }
    // the way down to the Deep Ocean: the little cave in the bottom-left corner (textures.js 'cave'), a soft
    // light in its mouth, and an arrow pointing in with the name beside it, to the right: above the cave they sat
    // under the task list, which covers the top left of the screen
    makeCave(pl) {
      const g = pl.gate;
      const cave = this.add.image(g.x, H, 'cave').setOrigin(0.5, 1).setDepth(16);
      const glow = this.add.image(g.x, g.y + 50, 'glow').setDepth(17).setTint(0xd7c8ff).setAlpha(0.5);
      const ax = g.x + cave.width / 2 + 70, y = g.y + 40;
      const arrow = this.add.image(ax, y, 'arrow').setDepth(22).setFlipX(true);
      const label = txt(this, ax + 46, y - 18, pl.def.name, 28, { stroke: '#fff6e0', strokeThickness: 12 }).setOrigin(0, 0.5).setDepth(22);
      const who = C.ECONOMY.pierOrder.find(id => ST.placeOpen(this.s, pl.id, id));
      const note = txt(this, ax + 46, y + 20, who ? (window.GULP_FACTS[who] || {}).name + ' and bigger' : 'Deep Dive boost', 18, { color: '#2c5a8a', stroke: '#fff6e0', strokeThickness: 9 }).setOrigin(0, 0.5).setDepth(22);
      pl.gateArt = { glow, arrow, label, note, cave, left: true, ax };
    }
    updateGates() {
      for (const pl of PLACES) {
        const a = pl.gateArt, g = pl.gate, w = Math.sin(this.t * 3 + (a.left ? 0 : 1));
        a.glow.setScale(4.2 + w * 0.4).setAlpha(0.45 + 0.15 * w);
        if (a.bottom) { a.arrow.y = a.ay + 4 + 8 * w; continue; }
        a.arrow.x = a.ax + (a.left ? -1 : 1) * (4 + 8 * w);
      }
    }
    // swim into a passage and you go there; swim into the way back and you are at the Pier again
    updatePlaces(dt) {
      if (this.mode !== 'play' || this.player.airborne) return;
      const p = this.player;
      if (!this.area) {
        this.closedT = Math.max(0, (this.closedT || 0) - dt);
        for (const pl of PLACES) {
          const g = pl.gate, at = pl.cave ? Math.abs(p.x - g.x) < 150 && Math.abs(p.y - g.y) < 110 : Math.abs(p.x - g.x) < 90 && Math.abs(p.y - g.y) < 150;
          if (!at) continue;
          if (ST.placeOpen(this.s, pl.id, p.id, true)) { this.goPlace(pl); return; }
          // the Boss Arena: only the Bottlenose Dolphin and bigger go in; say so, not too often
          if (this.closedT <= 0 && ST.placeRefusal(this.s, pl.id, p.id) === 'small') { this.closedT = 5; this.G.bus.emit('place-closed', { id: pl.id, from: pl.def.from }); }
        }
      } else {
        const pl = this.area, ex = pl.exit;
        if (pl.def.arena && !pl.boss && this.t >= (pl.nextBossAt || 0)) {
          this.arenaHomes(pl);
          for (const h of pl.homes) if (h.arena) for (let i = this.bigs.filter(b => b.home === h).length; i < h.count; i++) this.addBig(h, false);
          this.G.bus.emit('boss-next', { id: pl.boss });
        }
        if (Math.hypot(p.x - ex.x, p.y - ex.y) < 110) this.goPier();
        else this.updateExitArt();
      }
    }
    goPlace(pl) {
      const cam = this.cameras.main, p = this.player;
      this.mode = 'cinematic'; A.sfx.whoosh();
      cam.fadeOut(260, 188, 221, 230);
      cam.once('camerafadeoutcomplete', () => {
        // you arrive first, then the place fills, so its hunters start well away from you
        const at = this.arrivePoint(pl);
        this.moveTo(at.x, at.y, pl.def.side === 'left' ? -1 : 1);
        this.enterPlace(pl);
        cam.setBounds(pl.x0, pl.y0, pl.w, pl.h); cam.centerOn(p.x, p.y);
        cam.fadeIn(320, 188, 221, 230);
        this.mode = 'play';
        // a short bubble as you swim in, so no hunter is waiting at the door
        this.shield = Math.max(this.shield, pl.def.arena ? 1.5 : E.placeShield);
        const first = ST.visitPlace(this.s, pl.id);
        this.G.bus.emit('place', { id: pl.id, on: true, first });
      });
    }
    goPier() {
      const cam = this.cameras.main, p = this.player, pl = this.area;
      this.mode = 'cinematic'; A.sfx.whoosh();
      cam.fadeOut(260, 188, 221, 230);
      cam.once('camerafadeoutcomplete', () => {
        this.leavePlace(pl);
        const left = pl.def.side === 'left';
        if (pl.cave) this.moveTo(pl.gate.x + 330, pl.gate.y - 260, 1); // out of the cave's mouth, up and to the right
        else this.moveTo(pl.gate.x + (left ? 260 : -260), pl.gate.y, left ? 1 : -1);
        cam.setBounds(0, 0, W, H); cam.centerOn(p.x, p.y);
        cam.fadeIn(320, 188, 221, 230);
        this.mode = 'play';
        this.shield = Math.max(this.shield, 1.5);
        this.G.bus.emit('place', { id: pl.id, on: false });
      });
    }
    // You arrive a little further in than the way back and a little above it, so it shows low on the screen,
    // clear of the task list (top left) and the next animal banner (top middle). The distance is a share of
    // what the camera shows, so a narrow phone sees it too; never inside the exit's own 110 px.
    arrivePoint(pl) {
      const v = this.cameras.main.worldView, left = pl.def.side === 'left';
      const ox = Math.min(220, 0.2 * v.width), oy = Math.min(150, 0.2 * v.height);
      if (pl.cave) return { x: pl.exit.x - ox, y: pl.exit.y + oy + 60 }; // below the way back up, to its left: it shows up right, clear of the task list
      return { x: pl.exit.x + (left ? -ox : ox), y: pl.exit.y - oy };
    }
    moveTo(x, y, dir) {
      const p = this.player;
      this.clearPod(); this.herding = 0; // a pod does not follow you through a passage
      this.clearBall(); this.ability.ball = 0; // nor does a school ball
      p.x = x; p.y = y; p.vx = dir * 140; p.vy = 0; p.dir = dir; p.flip = dir; this.rising = 0;
      p.rope.setPosition(x, y); this.youGlow.setPosition(x, y);
      for (const b of this.buddies) { b.x = x - dir * 60; b.y = y; }
    }
    // a place's own food, schools, fish, race and chests are made when you swim in and cleared when you leave,
    // so they are new (and in new spots) every visit
    enterPlace(pl) {
      this.area = pl;
      for (let i = 0; i < this.target(pl); i++) this.spawnFood('plankton', true, null, null, pl);
      const box = { x0: pl.x0 + 300, x1: pl.x1 - 300, y0: pl.y0 + 0.22 * pl.h, y1: pl.y0 + 0.72 * pl.h };
      for (let i = 0; i < pl.def.schools; i++) this.makeSchool(box, pl.lim, pl);
      pl.homes = Object.entries(pl.def.prey || {}).map(([id, count], i) => ({ key: pl.id + i, id, count, area: pl, lim: pl.lim,
        box: { x0: pl.x0 + 300, x1: pl.x1 - 300, y0: pl.y0 + 0.4 * pl.h, y1: pl.y0 + 0.8 * pl.h } }));
      // the place's own hunters, all through its water, and harmless visitors, picked again every visit
      for (const [id, count] of Object.entries(pl.def.hunters || {})) pl.homes.push({ key: pl.id + '-' + id, id, count, area: pl, lim: pl.lim,
        box: { x0: pl.x0 + 250, x1: pl.x1 - 250, y0: pl.y0 + (pl.extra ? 0.1 : 0.2) * pl.h, y1: pl.y1 - 260 } });
      const V = pl.def.visitors;
      if (V) shuffle(V.from).slice(0, V.pick).forEach((id, i) => pl.homes.push({ key: pl.id + '-v' + i, id, count: 1, area: pl, lim: pl.lim,
        box: { x0: pl.x0 + 250, x1: pl.x1 - 250, y0: pl.y0 + 0.2 * pl.h, y1: pl.y0 + 0.8 * pl.h }, spec: { role: 'visitor', art: id, size: C.VISITOR_SIZE[id] || 120, speed: 60 } }));
      if (pl.def.deep) this.deepHomes(pl);
      if (pl.def.arena && this.t >= (pl.nextBossAt || 0)) this.arenaHomes(pl);
      this.syncBigFish(true);
      this.makeCrawlers(pl);
      if (pl.def.treasure) this.makeDeepChest(pl);
      const exitLeft = pl.def.side !== 'left';
      pl.art = {
        exitGlow: this.add.image(pl.exit.x, pl.exit.y, 'glow').setDepth(18).setTint(0xfff6e0).setAlpha(0.6),
        exitArrow: this.add.image(pl.exit.x + (pl.cave ? 0 : exitLeft ? -30 : 30), pl.exit.y, 'arrow').setDepth(22).setFlipX(exitLeft).setRotation(pl.cave ? -Math.PI / 2 : 0),
        exitLabel: txt(this, pl.exit.x, pl.exit.y + 90, 'Back to the Pier', 24, { stroke: '#fff6e0', strokeThickness: 11 }).setOrigin(0.5).setDepth(22)
      };
      if (pl.def.race) {
        pl.art.raceLabel = txt(this, pl.startRing.x, pl.startRing.y - E.race.ringR * 1.15 - 34, 'Ring Race', 28, { stroke: '#fff6e0', strokeThickness: 12 }).setOrigin(0.5).setDepth(27);
        pl.art.raceNote = txt(this, pl.startRing.x, pl.startRing.y + E.race.ringR * 1.15 + 30, 'Swim through to start', 18, { color: '#2c5a8a', stroke: '#fff6e0', strokeThickness: 9 }).setOrigin(0.5).setDepth(27);
        this.raceState(pl);
      }
      this.makeHidden(pl);
    }
    // The Deep Ocean's harmless visitors: who swims here depends on the Ocean Cycle (C.DEEP_LIFE), two of each, all
    // the way down; one sits still on the bottom. (Its hunters are the same every cycle: C.PLACES hunters.)
    deepHomes(pl) {
      const life = ST.deepLife(this.s), open = { x0: pl.x0 + 0.15 * pl.w, x1: pl.x1 - 0.15 * pl.w, y0: pl.y0 + 0.08 * pl.h, y1: pl.y1 - 420 };
      life.swim.forEach((id, i) => pl.homes.push({ key: 'deep' + i, id, count: 2, area: pl, lim: pl.lim, box: open,
        spec: { role: 'visitor', art: id, size: C.VISITOR_SIZE[id] || 240, speed: 55 } }));
      if (life.still) { const x = pl.x0 + 0.66 * pl.w, y = pl.paintY(0.86);
        pl.homes.push({ key: 'deepstill', id: life.still, count: 1, area: pl, lim: pl.lim, box: { x0: x, x1: x, y0: y, y1: y },
          spec: { role: 'visitor', art: life.still, size: C.VISITOR_SIZE[life.still] || 240, speed: 0 } }); }
    }
    // The Boss Arena holds one boss at a time, with its own fish to hunt: the one beaten fewest times (the
    // grouper first). Its hits stay on it if you have to leave (or are caught), so a fight is never lost.
    arenaHomes(pl) {
      const id = ST.nextBoss(this.s), spec = C.BIGFISH[id];
      const box = { x0: pl.x0 + 0.16 * pl.w, x1: pl.x1 - 0.16 * pl.w, y0: pl.y0 + 0.3 * pl.h, y1: pl.y0 + 0.8 * pl.h };
      pl.boss = id; pl.bossHits = pl.bossHits || {};
      const old = pl.homes.filter(h => h.arena);
      pl.homes = pl.homes.filter(h => !h.arena);
      for (const b of this.bigs.filter(q => old.includes(q.home))) this.removeBig(b);
      pl.homes.push({ key: 'arena-boss', id, count: 1, area: pl, lim: pl.lim, box, arena: true });
      pl.homes.push({ key: 'arena-prey', id: spec.prey, count: 4, area: pl, lim: pl.lim, box, lair: id, arena: true });
    }
    leavePlace(pl) {
      const r = pl.race;
      if (r && r.state === 'run') this.endRace(pl, false);
      for (const f of this.foods) if (f.area === pl.id) this.killFood(f);
      this.foods = this.foods.filter(f => f.area !== pl.id);
      this.schools = this.schools.filter(sc => sc.area !== pl);
      this.bigs = this.bigs.filter(b => { if (b.area !== pl) return true; if (b.glow) b.glow.destroy(); if (b.spec.role !== 'prey') b.o.destroy(); return false; });
      pl.homes = []; pl.boss = null;
      if (this.boss && this.boss.area === pl) { this.bossEmit(this.boss, false); this.boss = null; }
      for (const k of Object.keys(pl.art || {})) pl.art[k].destroy();
      pl.art = null;
      for (const c of pl.hidden || []) { if (c.img) { c.img.destroy(); c.glow.destroy(); c.img = null; } }
      this.crawlers = this.crawlers.filter(c => { if (c.area !== pl.id) return true; c.o.destroy(); return false; });
      const dc = this.deepChest;
      if (dc && dc.pl === pl) { for (const k of ['glow', 'img', 'label', 'timer']) dc[k].destroy(); this.deepChest = null; }
      this.ringGfx.clear();
      this.area = null;
    }
    updateExitArt() {
      const a = this.area.art; if (!a) return;
      const w = Math.sin(this.t * 3);
      a.exitGlow.setScale(4 + w * 0.4).setAlpha(0.45 + 0.15 * w);
      a.exitArrow.x = this.area.exit.x + (a.exitArrow.flipX ? -30 : 30) + (a.exitArrow.flipX ? -1 : 1) * (4 + 6 * w);
    }

    // ---------------- the Ring Race, the mini game in each place ----------------
    // Swim through the start ring and a line of rings appears one at a time: the gold one is next, the faint one
    // after it. Reach each before the clock runs out. There is no failing: you are paid for every ring you made.
    raceState(pl) { return pl.race || (pl.race = { state: 'ready', cool: 0, rings: [], i: 0, of: 0, left: 0, total: 0 }); }
    raceInfo() { const r = this.area && this.area.race; return r && r.state === 'run' ? { i: r.i, of: r.of, left: r.left, total: r.total, place: this.area.id } : null; }
    updateRace(dt) {
      const pl = this.area, g = this.ringGfx;
      g.clear();
      if (!pl || !pl.art || !pl.def.race) return;
      const R = E.race, r = this.raceState(pl), p = this.player, a = pl.art;
      if (r.state === 'cool') { r.cool -= dt; if (r.cool <= 0) r.state = 'ready'; }
      a.raceLabel.setVisible(r.state !== 'run'); a.raceNote.setVisible(r.state !== 'run');
      if (r.state === 'ready') {
        this.drawRing(pl.startRing.x, pl.startRing.y, R.ringR * 1.15, 1);
        if (a.raceNote.text !== 'Swim through to start') a.raceNote.setText('Swim through to start');
        if (this.mode === 'play' && Math.hypot(p.x - pl.startRing.x, p.y - pl.startRing.y) < R.ringR) this.startRace(pl);
      } else if (r.state === 'cool') {
        this.drawRing(pl.startRing.x, pl.startRing.y, R.ringR * 1.15, 0.3);
        const say = 'Next race in ' + Math.ceil(r.cool) + ' s';
        if (a.raceNote.text !== say) a.raceNote.setText(say);
      } else if (r.state === 'run') {
        if (this.mode === 'play') r.left -= dt;
        const ring = r.rings[r.i], next = r.rings[r.i + 1];
        if (next) this.drawRing(next.x, next.y, R.ringR, 0.3);
        this.drawRing(ring.x, ring.y, R.ringR, 1, true);
        if (this.mode === 'play' && Math.hypot(p.x - ring.x, p.y - ring.y) < R.ringR) {
          r.i++;
          this.sparks.explode(16, ring.x, ring.y); A.sfx.coin(r.i);
          if (r.i >= r.of) this.endRace(pl, true);
          else this.G.bus.emit('race-ring', { i: r.i, of: r.of });
        } else if (r.left <= 0) this.endRace(pl, false);
      }
    }
    drawRing(x, y, r, alpha, live) {
      const g = this.ringGfx, w = live ? (Math.sin(this.t * 6) + 1) / 2 : 0, rr = r + w * 6;
      g.lineStyle(18, 0x15325c, 0.35 * alpha).strokeCircle(x, y, rr);
      g.lineStyle(11, 0xffd25a, alpha).strokeCircle(x, y, rr);
      g.lineStyle(3, 0xffffff, 0.8 * alpha).strokeCircle(x, y, rr - 4);
    }
    startRace(pl) {
      const R = E.race, r = this.raceState(pl), n = pl.def.rings;
      const box = { x0: pl.x0 + 280, x1: pl.x1 - 280, y0: pl.y0 + 280, y1: pl.y1 - 340 };
      r.rings = [];
      let x = pl.startRing.x, y = pl.startRing.y, dist = 0;
      // keep the course clear of the way out: a ring by the exit, or a straight swim between two rings across it,
      // took a racing child back to the Pier mid-race (seen 2026-12-29 once the Kelp Garden moved to the left)
      const ex = pl.exit, room = (ax, ay, bx, by) => { // > 0: clear of the exit
        const dx = bx - ax, dy = by - ay, t = clamp(((ex.x - ax) * dx + (ex.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return Math.min(Math.hypot(bx - ex.x, by - ex.y) - 480, Math.hypot(ax + dx * t - ex.x, ay + dy * t - ex.y) - 300);
      };
      for (let i = 0; i < n; i++) {
        // a spot a good swim away, inside the place, apart from the other rings and clear of the exit; if none
        // turns up, the try with the most room
        let nx = x, ny = y, best = -1e9;
        for (let k = 0; k < 80; k++) {
          const ang = rnd(0, Math.PI * 2), d = rnd(R.gap[0], R.gap[1]);
          const cx = clamp(x + Math.cos(ang) * d, box.x0, box.x1), cy = clamp(y + Math.sin(ang) * d * 0.75, box.y0, box.y1);
          const apart = !r.rings.some(q => Math.hypot(q.x - cx, q.y - cy) < 320) && Math.hypot(pl.startRing.x - cx, pl.startRing.y - cy) > 260 && Math.hypot(cx - x, cy - y) > 300;
          const score = room(x, y, cx, cy) + (apart ? 2000 : 0);
          if (score > best) { best = score; nx = cx; ny = cy; }
          if (apart && score > 2000) break;
        }
        dist += Math.hypot(nx - x, ny - y); r.rings.push({ x: nx, y: ny }); x = nx; y = ny;
      }
      // the clock: the course at half your top speed, and a few seconds spare
      const top = this.player.mv.speed * ST.stats.speed(this.s);
      r.of = n; r.i = 0; r.left = r.total = Math.round(dist / (top * R.pace) + R.spare); r.state = 'run';
      A.sfx.open();
      this.G.bus.emit('race', { on: true, of: n, secs: r.total, place: pl.id });
    }
    endRace(pl, done) {
      const r = this.raceState(pl), res = ST.raceReward(this.s, r.i, r.of), p = this.player;
      r.state = 'cool'; r.cool = E.race.again;
      if (done) { A.sfx.achieve(); this.sparks.explode(36, p.x, p.y); }
      const sp = this.worldToScreen(p.x, p.y - 60);
      this.G.bus.emit('race-end', { rings: r.i, of: r.of, coins: res.coins, grow: res.grow, done: res.done, place: pl.id, sx: sp.x, sy: sp.y });
    }

    // ---------------- chests hidden in the rocks (the Coral Reef and the Deep Ocean) ----------------
    // Faint until you swim close; each comes back somewhere else E.hidden.again seconds of play after you find it.
    makeHidden(pl) {
      const spots = HIDE_SPOTS[pl.id], n = pl.def.chests || 0;
      if (!spots || !n) return;
      pl.hidden = pl.hidden || [];
      while (pl.hidden.length < n) pl.hidden.push({ spot: this.freeSpot(pl), at: 0 });
    }
    freeSpot(pl) {
      const spots = HIDE_SPOTS[pl.id], used = (pl.hidden || []).map(c => c.spot);
      const free = spots.filter(s => !used.includes(s));
      return pick(free.length ? free : spots);
    }
    updateHidden(dt) {
      const pl = this.area;
      if (!pl || !pl.hidden) return;
      const p = this.player;
      for (const c of pl.hidden) {
        const ready = this.t >= c.at;
        if (!ready) { if (c.img) { c.img.destroy(); c.glow.destroy(); c.img = null; } continue; }
        const x = pl.x0 + c.spot[0] * pl.w, y = pl.paintY(c.spot[1]);
        if (!c.img) {
          c.img = this.add.image(x, y, 'chest-closed').setDepth(11).setAlpha(0);
          c.img.setScale(78 / c.img.width).setRotation(rnd(-0.2, 0.2));
          c.glow = this.add.image(x, y, 'glow').setDepth(10).setTint(0xffd25a).setAlpha(0);
        }
        const d = Math.hypot(p.x - x, p.y - y), near = clamp(1 - (d - 160) / 340, 0, 1);
        c.img.setAlpha(0.4 + 0.6 * near);
        c.glow.setAlpha(near * (0.55 + 0.2 * Math.sin(this.t * 4))).setScale(2.2);
        if (this.mode === 'play' && d < 64 + p.mv.size * 0.35) this.takeHidden(pl, c, x, y);
      }
    }
    takeHidden(pl, c, x, y) {
      const res = ST.hiddenReward(this.s);
      this.sparks.explode(30, x, y - 20); A.sfx.gift();
      const img = c.img, glow = c.glow;
      img.setTexture('chest-open'); c.img = null;
      this.tweens.add({ targets: [img, glow], alpha: 0, delay: 700, duration: 600, onComplete: () => { img.destroy(); glow.destroy(); } });
      c.at = this.t + E.hidden.again; c.spot = this.freeSpot(pl);
      const sp = this.worldToScreen(x, y - 30);
      this.G.bus.emit('hidden', { coins: res.coins, grow: res.grow, place: pl.id, sx: sp.x, sy: sp.y });
    }

    // Every animal that is not the player swims the same way: the painting on a bending Rope that turns
    // edge-on when it changes direction, tilts with its path, and waves its tail faster as it speeds up.
    makeSwimmer(key, size, faces, depth, points) {
      const w = this.textures.get(key).getSourceImage().width, n = points || 8;
      let o;
      if (this.renderer.type === Phaser.WEBGL) {
        const pts = [];
        for (let i = 0; i < n; i++) pts.push({ x: -w / 2 + (w * i) / (n - 1), y: 0 });
        o = this.add.rope(0, 0, key, null, pts, true);
      } else o = this.add.image(0, 0, key);
      o.setDepth(depth);
      o.sw = { base: size / w, art: faces === 'right' ? 1 : -1, flip: 1, dir: 1, ph: rnd(0, 6.28), w, grow: 1, squish: 0 };
      o.setScale(o.sw.base * o.sw.art, o.sw.base);
      return o;
    }
    // backwards: squid jet tail first, so they face away from where they are going
    swim(o, dt, vx, vy, top, wave, backwards) {
      const w = o.sw;
      if (Math.abs(vx) > 12) w.dir = (vx > 0 ? 1 : -1) * (backwards ? -1 : 1);
      w.flip = lerp(w.flip, w.dir, Math.min(1, dt * 7));
      if (Math.abs(w.flip) < 0.08) w.flip = 0.08 * w.dir;
      const sf = clamp(Math.hypot(vx, vy) / top, 0, 1);
      const tilt = backwards ? 0 : clamp(Math.atan2(vy, Math.abs(vx) + 40), -0.5, 0.5);
      o.rotation = lerp(o.rotation, tilt * Math.sign(w.flip), Math.min(1, dt * 6));
      w.squish = Math.max(0, w.squish - dt * 3);
      o.setScale(w.base * w.grow * w.flip * w.art * (1 - 0.22 * w.squish), w.base * w.grow * (1 + 0.12 * w.squish));
      if (o.points) {
        w.ph += dt * (3 + 10 * sf) * (0.6 + wave * 0.5);
        const amp = w.w * (0.025 + 0.05 * sf) * wave, pts = o.points, n = pts.length;
        for (let i = 0; i < n; i++) { const u = w.art === -1 ? i / (n - 1) : 1 - i / (n - 1); pts[i].y = Math.sin(w.ph - u * 3.1) * amp * (0.12 + Math.pow(u, 1.7)); }
        o.setDirty();
      }
    }

    // ---------------- food ----------------
    // how much plankton drifts in the Pier (pl null) or in a place
    target(pl) { return Math.round((pl ? pl.def.plankton : E.plankton.base) * ST.stats.bloom(this.s)); }
    areaBox(pl) { return pl ? { x0: pl.x0 + 40, x1: pl.x1 - 40, y0: pl.y0 + 50, y1: pl.y1 - 60 } : { x0: 40, x1: W - 40, y0: CEIL + 30, y1: FLOOR - 50 }; }
    spawnFood(kind, initial, x, y, pl) {
      let fx = x, fy = y;
      const p = this.player, b = this.areaBox(pl);
      if (fx == null) {
        const near = !initial && Math.random() < 0.5 && p && this.area === (pl || null);
        if (pl) { // a place: plankton all through its water, half of the new plankton near you
          if (near) { fx = clamp(p.x + rnd(-900, 900), b.x0, b.x1); fy = clamp(p.y + rnd(-500, 500), b.y0, b.y1); }
          else { fx = rnd(b.x0, b.x1); fy = rnd(b.y0, b.y1); }
        } else {
          // plankton lives mostly in the upper water (the Sunny Shallows and Sardine Shoals); half of new plankton
          // appears near the player, no deeper than the player can swim, so there is always something to chase
          const r = Math.random();
          if (near) { fx = clamp(p.x + rnd(-900, 900), 40, W - 40); fy = rnd(CEIL + 30, Math.max(CEIL + 70, Math.min(atDepth(0.62), this.reachY(fx) - 20))); }
          else { fx = rnd(40, W - 40); fy = r < 0.72 ? rnd(CEIL + 30, atDepth(0.3)) : r < 0.95 ? rnd(atDepth(0.3), atDepth(0.62)) : rnd(CEIL + 30, FLOOR - 50); }
        }
      }
      const img = this.add.image(fx, fy, 'food-' + kind).setDepth(12);
      img.kind = kind; img.base = rnd(0.8, 1.15); img.ph = rnd(0, 6.28);
      img.r = FOOD[kind].size; img.vy = 0; img.area = pl ? pl.id : null; img.wx = [b.x0 - 20, b.x1 + 20];
      img.setScale(initial ? img.base : 0.01);
      if (!initial) this.tweens.add({ targets: img, scale: img.base, duration: 700, ease: 'Back.Out' });
      this.maybeGolden(img);
      this.foods.push(img);
      return img;
    }
    // Better Fish: some food comes out golden, worth E.golden times the coins and more growth. It shines.
    maybeGolden(f) {
      if (!(Math.random() < ST.stats.betterFish(this.s))) return;
      f.golden = true;
      if (f.kind === 'plankton') f.setTint(0xffd25a);
      const size = f.kind === 'plankton' ? 26 : (f.sw ? f.sw.w * f.sw.base : 80) * 1.3;
      f.gl = this.add.image(f.x, f.y, 'glow').setDepth(f.depth - 0.5).setTint(0xffd25a).setAlpha(0.85);
      f.gl.base = size / 64 * 1.6; f.gl.setScale(f.gl.base);
    }
    killFood(f) { f.eaten = true; if (f.gl) { f.gl.destroy(); f.gl = null; } f.destroy(); }
    updateGlows() {
      for (const f of this.foods) if (f.gl && !f.eaten) f.gl.setPosition(f.x, f.y).setAlpha(Math.min(f.alpha, 1) * (0.65 + 0.25 * Math.sin(this.t * 5 + (f.ph || 0))));
    }
    updateFood(dt) {
      const cur = 16, edible = this.edible;
      for (const f of this.foods) {
        if (f.eaten) continue;
        if (f.kind === 'plankton') {
          f.x += (cur + Math.sin(this.t * 0.6 + f.ph) * 12) * dt;
          f.y += Math.sin(this.t * 0.9 + f.ph * 1.7) * 9 * dt;
          if (f.x > f.wx[1]) f.x = f.wx[0];
          f.rotation += dt * 0.4;
        }
        // specks you cannot eat fade back a little, so food you can eat stands out
        // (living fish and squid never fade: they are animals, not scenery)
        const want = edible[f.kind] || ANIMAL_FOOD[f.kind] ? 1 : 0.42;
        if (f.alpha !== want && !f.sw) f.alpha = lerp(f.alpha, want, Math.min(1, dt * 4));
      }
      // plankton refills in the Pier, and in the place you are in
      const bloom = ST.stats.bloom(this.s);
      for (const pl of this.area ? [null, this.area] : [null]) {
        const key = pl ? pl.id : 'pier', want = this.target(pl), id = pl ? pl.id : null;
        const have = this.foods.reduce((n, f) => n + (f.kind === 'plankton' && !f.eaten && f.area === id ? 1 : 0), 0);
        this.spawnAcc[key] = (this.spawnAcc[key] || 0) + E.plankton.perSecond * bloom * (want / Math.max(1, this.target(null))) * dt;
        let made = 0;
        while (this.spawnAcc[key] >= 1) { this.spawnAcc[key] -= 1; if (have + made < want) { this.spawnFood('plankton', false, null, null, pl); made++; } }
      }
    }

    // ---------------- sardine schools and bobtail squid (the game's own paintings) ----------------
    perSchool() { return Math.round(E.smallfish.perSchool * ST.stats.moreFish(this.s)); }
    makeSchools() {
      // sardine schools keep to the Sardine Shoals, and never crowd the hub
      const band = E.smallfish.band, box = { x0: 150, x1: W - 150, y0: atDepth(band[0]), y1: atDepth(band[1]) };
      for (let i = 0; i < E.smallfish.schools; i++) this.makeSchool(box, { y0: CEIL + 10, y1: FLOOR - 20 }, null);
    }
    makeSchool(box, lim, area) {
      const sc = { x: rnd(box.x0, box.x1), y: rnd(box.y0, box.y1), box, lim, area: area || null, tx: 0, ty: 0, fish: [], refill: 0, spd: 70 };
      this.pickSchoolTarget(sc);
      for (let j = 0; j < this.perSchool(); j++) this.addSchoolFish(sc, true);
      this.schools.push(sc);
      return sc;
    }
    pickSchoolTarget(sc, awayX, awayY) {
      const b = sc.box;
      if (awayX != null) {
        const a = Math.atan2(sc.y - awayY, sc.x - awayX) + rnd(-0.6, 0.6);
        sc.tx = clamp(sc.x + Math.cos(a) * 600, b.x0, b.x1); sc.ty = clamp(sc.y + Math.sin(a) * 300, b.y0, b.y1);
      } else { sc.tx = rnd(b.x0, b.x1); sc.ty = rnd(b.y0, b.y1); }
    }
    addSchoolFish(sc, initial) {
      const f = this.makeSwimmer('a-sardine', E.smallfish.size, 'right', 14, 6);
      f.x = sc.x + rnd(-60, 60); f.y = sc.y + rnd(-40, 40);
      f.kind = 'smallfish'; f.r = FOOD.smallfish.size; f.ph = rnd(0, 6.28); f.area = sc.area ? sc.area.id : null;
      f.ox = rnd(-90, 90); f.oy = rnd(-55, 55); f.vx = 0; f.vy = 0; f.school = sc;
      if (!initial) { f.alpha = 0; this.tweens.add({ targets: f, alpha: 1, duration: 900 }); }
      this.maybeGolden(f);
      sc.fish.push(f); this.foods.push(f);
    }
    updateSchools(dt) {
      const p = this.player, hunter = this.edible.smallfish, want = this.perSchool();
      for (const sc of this.schools) {
        const dP = Math.hypot(sc.x - p.x, sc.y - p.y);
        sc.fleeT = (sc.fleeT || 0) - dt;
        if (hunter && dP < 300 && !this.herding && sc.fleeT <= 0) { this.pickSchoolTarget(sc, p.x, p.y); sc.spd = 150; sc.fleeT = 0.8; }
        // sardine schools swerve away from a barracuda or tarpon too
        const h = sc.area ? null : this.nearestHunter(sc.x, sc.y, 340);
        if (h && !this.herding && sc.fleeT <= 0) { this.pickSchoolTarget(sc, h.o.x, h.o.y); sc.spd = 160; sc.fleeT = 1; }
        const herd = (this.herding && dP < 1400) || (this.ability.ball > 0 && dP < E.school.reach && (sc.area || null) === (this.area || null));
        if (herd) { sc.tx = p.x; sc.ty = p.y; sc.spd = 120; }
        const dx = sc.tx - sc.x, dy = sc.ty - sc.y, d = Math.hypot(dx, dy);
        if (d < 40 && !herd) { this.pickSchoolTarget(sc); sc.spd = 70; }
        else if (d > 0) { sc.x += dx / d * sc.spd * dt; sc.y += dy / d * sc.spd * dt; }
        // with a hunter near, the school closes ranks (real schools tighten when threatened) and flees as one;
        // only a fish right in front of the hunter darts aside. A small animal that swims along is hidden in it.
        sc.tight = lerp(sc.tight || 1, h ? 0.45 : 1, Math.min(1, dt * 2));
        for (const f of sc.fish) {
          if (f.eaten) continue;
          let ax = (sc.x + f.ox * sc.tight + Math.sin(this.t * 1.3 + f.ph) * 18 * sc.tight - f.x) * 2.2;
          let ay = (sc.y + f.oy * sc.tight + Math.cos(this.t * 1.1 + f.ph) * 12 * sc.tight - f.y) * 2.2;
          const fx = f.x - p.x, fy = f.y - p.y, fd = Math.hypot(fx, fy);
          if (hunter && fd < 170 && fd > 0 && !this.herding) { ax += fx / fd * 900; ay += fy / fd * 900; }
          if (h) { const hx = f.x - h.o.x, hy = f.y - h.o.y, hd = Math.hypot(hx, hy); if (hd < 90 && hd > 0) { ax += hx / hd * 700; ay += hy / hd * 700; } }
          f.vx = lerp(f.vx, ax, Math.min(1, dt * 3)); f.vy = lerp(f.vy, ay, Math.min(1, dt * 3));
          const sp = Math.hypot(f.vx, f.vy), max = 210;
          if (sp > max) { f.vx *= max / sp; f.vy *= max / sp; }
          f.x += f.vx * dt; f.y = clamp(f.y + f.vy * dt, sc.lim.y0, sc.lim.y1);
          this.swim(f, dt, f.vx, f.vy, 210, 0.9);
        }
        sc.fish = sc.fish.filter(f => !f.eaten);
        if (sc.fish.length < want) {
          sc.refill += dt;
          if (sc.refill > E.smallfish.respawn) { sc.refill = 0; this.addSchoolFish(sc, false); }
        }
      }
    }
    squidCount() { return Math.round(E.squid.count * ST.stats.moreFish(this.s)); }
    makeSquid() {
      this.squids = [];
      for (let i = 0; i < this.squidCount(); i++) this.addSquid();
    }
    addSquid() {
      const q = this.makeSwimmer('a-bobtail-squid', E.squid.size, 'right', 13, 5);
      const band = E.squid.band;
      q.x = rnd(200, W - 200); q.y = rnd(atDepth(band[0]), atDepth(band[1])); // bobtail squid jet over the sand
      q.kind = 'squid'; q.r = FOOD.squid.size; q.ph = rnd(0, 6.28); q.vx = 0; q.vy = 0; q.cd = rnd(0, 3); q.area = null;
      q.alpha = 0; this.tweens.add({ targets: q, alpha: 1, duration: 900 });
      this.maybeGolden(q);
      this.squids.push(q); this.foods.push(q);
    }
    updateSquid(dt) {
      const p = this.player, hunter = this.edible.squid && !this.area;
      for (const q of this.squids) {
        if (q.eaten) continue;
        q.cd -= dt;
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (this.herding && d < E.pod.reach + E.pod.r) { q.vx = lerp(q.vx, -dx / d * 160, dt * 3); q.vy = lerp(q.vy, -dy / d * 160, dt * 3); }
        else if (q.cd <= 0) {
          // squid swim by jet propulsion: a quick squirt, then a glide
          let a = rnd(0, 6.28);
          if (hunter && d < 230) a = Math.atan2(dy, dx) + rnd(-0.5, 0.5);
          const pow = hunter && d < 230 ? 330 : 120;
          q.vx = Math.cos(a) * pow; q.vy = Math.sin(a) * pow; q.cd = hunter && d < 230 ? 1.4 : rnd(1.5, 3.5);
          q.sw.squish = 1; // the mantle squeezes as it squirts
        }
        q.vx *= Math.pow(0.35, dt); q.vy *= Math.pow(0.35, dt);
        q.x = clamp(q.x + q.vx * dt, 60, W - 60);
        q.y = clamp(q.y + q.vy * dt + Math.sin(this.t * 1.5 + q.ph) * 6 * dt, atDepth(E.squid.band[0] - 0.04), FLOOR - 40);
        this.swim(q, dt, q.vx, q.vy, 330, 0.25, true); // squid jet tail first, arms trailing
      }
      this.squids = this.squids.filter(q => !q.eaten);
      if (this.squids.length < this.squidCount()) { this.squidRefill = (this.squidRefill || 0) + dt; if (this.squidRefill > 8) { this.squidRefill = 0; this.addSquid(); } }
    }

    // ---------------- the player ----------------
    makePlayer(id, x, y) {
      const a = ST.animal(this.s, id), mv = C.MOVES[a.move];
      const old = this.player;
      const tex = this.textures.get('a-' + id).getSourceImage();
      const w = tex.width;
      const pts = [];
      for (let i = 0; i < ROPE_POINTS; i++) pts.push({ x: -w / 2 + (w * i) / (ROPE_POINTS - 1), y: 0 });
      let rope;
      if (this.renderer.type === Phaser.WEBGL) rope = this.add.rope(x, y, 'a-' + id, null, pts, true);
      else rope = this.add.image(x, y, 'a-' + id); // canvas fallback: no tail bend, but still swims and turns
      rope.setDepth(30);
      // a soft light behind the player, so a young child can always find their own fish
      if (!this.youGlow) this.youGlow = this.add.image(x, y, 'glow').setDepth(29).setAlpha(0.55);
      const p = this.player = {
        rope, id, a, mv, x, y, vx: old ? old.vx : 0, vy: old ? old.vy : 0, dir: old ? old.dir : 1,
        flip: old ? old.flip : 1, phase: 0, squash: 0, airborne: false, art: a.faces === 'right' ? 1 : -1,
        texW: w, base: mv.size / w, grow: 1, canLeap: true, moved: 0
      };
      p.origY = pts.map(q => q.y);
      // what this animal can eat: its own food, and everything the smaller Pier animals eat (worth less)
      this.edible = {};
      for (const k of Object.keys(FOOD)) this.edible[k] = ST.canEat(this.s, k, id);
      this.setBuddies(id === 'sardine' ? 5 : 0);
      if (this.pod) this.clearPod();
      if (this.ball) { this.clearBall(); this.ability.ball = 0; }
      if (old) old.rope.destroy();
      this.G.bus.emit('animal', id);
      return p;
    }
    setBuddies(n) {
      for (const b of this.buddies) b.destroy();
      this.buddies = [];
      for (let i = 0; i < n; i++) {
        const b = this.add.image(this.player.x - 60 * (i + 1), this.player.y + rnd(-40, 40), 'a-sardine').setDepth(29);
        b.base = 40 / b.width; b.setScale(b.base); b.ph = rnd(0, 6.28); b.alpha = 0.92;
        b.slot = { x: -70 - (i % 3) * 45, y: (i % 2 ? 1 : -1) * (30 + Math.floor(i / 2) * 22) };
        b.vx = 0; b.vy = 0;
        this.buddies.push(b);
      }
    }
    maxSpeed() { return this.player.mv.speed * ST.stats.speed(this.s) * (this.ability.dash > 0 ? 2.3 : 1); }
    mouthReach() {
      const p = this.player;
      let r = p.mv.size * 0.34 * ST.stats.mouth(this.s);
      if (p.id === 'bunker') r *= 1 + 1.1 * clamp(Math.hypot(p.vx, p.vy) / (p.mv.speed * 0.9), 0, 1); // filter feeding
      return r;
    }
    mouthPos() {
      const p = this.player, f = Math.sign(p.flip) || 1, ang = p.rope.rotation;
      const fwd = p.mv.size * 0.42;
      return { x: p.x + Math.cos(ang) * fwd * f, y: p.y + Math.sin(ang) * fwd * f };
    }

    updatePlayer(dt) {
      const p = this.player, cam = this.cameras.main, max = this.maxSpeed(), pl = this.area;
      let dx = 0, dy = 0, want = 0;
      const k = this.keys;
      const kx = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
      const ky = (k.DOWN.isDown || k.S.isDown ? 1 : 0) - (k.UP.isDown || k.W.isDown ? 1 : 0);
      if (this.mode !== 'play') { /* drift (the title, the leap in, and short scenes) */ }
      else if (this.rising > 0 && !p.airborne && !pl) { dx = p.dir * 0.25; dy = -1; want = max * 1.4; } // Jump: race up and out
      else if (kx || ky) { const l = Math.hypot(kx, ky); dx = kx / l; dy = ky / l; want = max; }
      else if (this.G.stick) {
        // the joystick on a touch screen: push it further for more speed; held in the middle, you stop
        const st = this.G.stick, l = Math.hypot(st.x, st.y);
        if (l > 0.15) { dx = st.x / l; dy = st.y / l; want = max * clamp((l - 0.15) / 0.7, 0.25, 1); }
      }
      else if (this.aim) {
        const wp = cam.getWorldPoint(this.aim.sx, this.aim.sy);
        const ax = wp.x - p.x, ay = wp.y - p.y, d = Math.hypot(ax, ay);
        if (d > 6) { dx = ax / d; dy = ay / d; want = max * clamp((d - 12) / 140, 0, 1); }
      }
      if (this.ability.dash > 0 && !want) { dx = Math.sign(p.flip) || 1; dy = 0; want = max; }
      if (!p.airborne) {
        if (this.pushT > 0) this.pushT -= dt;
        const acc = Math.min(1, p.mv.accel * dt) * (this.pushT > 0 ? 0.2 : 1);
        p.vx = lerp(p.vx, dx * want, acc); p.vy = lerp(p.vy, dy * want, acc);
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (pl) {
          // a place has no surface to leap from and no depth limit: its whole painting is open water
          p.x = clamp(p.x, pl.lim.x0, pl.lim.x1); p.y = clamp(p.y, pl.lim.y0, pl.lim.y1);
        } else {
          // a leap: swim up fast into the surface and you fly out
          if (p.canLeap && p.y <= CEIL && p.vy < -max * 0.4) { this.leap(); }
          p.x = clamp(p.x, 50, W - 50);
          if (!p.airborne) {
            // each animal can only swim so deep: the water pushes it gently back up from its depth limit
            const ry = this.reachY(p.x);
            if (p.y > ry) { p.y = Math.min(lerp(p.y, ry, Math.min(1, dt * 10)), ry + 18); if (p.vy > 0) p.vy *= 0.4; }
            p.y = clamp(p.y, CEIL, FLOOR - 24); // at the limit, the HUD says which animal can go deeper (depthInfo().at)
          }
        }
      } else {
        p.vy += 1500 * dt; p.x = clamp(p.x + p.vx * dt, 50, W - 50); p.y += p.vy * dt;
        if (p.vy > 0 && p.y >= CEIL - 10) {
          p.airborne = false; p.vy *= 0.35;
          if (this.mode === 'intro') this.endIntro(); else this.splash(p.x, SURFACE + 30, 1);
        }
      }
      const spd = Math.hypot(p.vx, p.vy), sf = clamp(spd / (p.mv.speed * 1.2), 0, 1);
      p.moved += spd * dt;
      if (Math.abs(p.vx) > 25) p.dir = p.vx > 0 ? 1 : -1;
      p.flip = lerp(p.flip, p.dir, Math.min(1, dt * 9)); // turning passes through edge-on, like a real turn
      if (Math.abs(p.flip) < 0.08) p.flip = 0.08 * (p.dir || 1);
      p.squash = Math.max(0, p.squash - dt * 5);
      const fill = clamp(this.s.used / ST.stats.capacity(this.s), 0, 1);
      const sx = p.base * p.grow * (1 - 0.1 * p.squash), sy = p.base * p.grow * (1 + 0.16 * p.squash + 0.1 * fill);
      p.rope.setScale(sx * p.flip * p.art, sy); // art = the way the painting faces; flip = the way we swim
      const tilt = p.airborne ? Math.atan2(p.vy, Math.abs(p.vx) + 1) : clamp(Math.atan2(p.vy, Math.abs(p.vx) + 60), -0.55, 0.55);
      p.rope.rotation = lerp(p.rope.rotation, tilt * Math.sign(p.flip), Math.min(1, dt * 8));
      p.rope.x = p.x; p.rope.y = p.y + Math.sin(this.t * 1.6) * 3 * (1 - sf);
      this.youGlow.setPosition(p.x, p.rope.y).setScale(p.mv.size * p.grow * (2.1 + Math.sin(this.t * 2.2) * 0.12) / 64);
      // after a hunter catches you, a bubble keeps you safe for a few seconds
      // hiding from a hunter in a school or by the post glows the same way: you are safe here
      const safeGlow = this.shield > 0 || ST.boostOn(this.s, 'shield') || this.ability.ball > 0 || (this.hiding && this.bigs.some(b => b.state === 'chase'));
      if (safeGlow) this.youGlow.setTint(0x8fe8ff).setAlpha(0.7 + Math.sin(this.t * 9) * 0.25);
      else if (this.mode === 'play' && this.inHub()) this.youGlow.setTint(0x9ff5d4).setAlpha(0.75); // the safe hub
      else this.youGlow.clearTint().setAlpha(0.55);
      // swimming: the tail sweeps more, and faster, the faster you go
      if (p.rope.points) {
        p.phase += dt * (4 + 10 * sf) * (0.6 + p.mv.wave * 0.5);
        const amp = p.texW * (0.035 + 0.05 * sf) * p.mv.wave;
        const pts = p.rope.points, n = pts.length;
        for (let i = 0; i < n; i++) {
          const u = p.art === -1 ? i / (n - 1) : 1 - i / (n - 1); // 0 at the head, 1 at the tail
          const wgt = 0.12 + Math.pow(u, 1.7);
          pts[i].y = p.origY[i] + Math.sin(p.phase - u * 3.1) * amp * wgt;
        }
        p.rope.setDirty();
      }
      if (spd > p.mv.speed * 0.8 && Math.random() < dt * 14) this.trail.emitParticleAt(p.x - p.dir * p.mv.size * 0.4, p.y, 1);
      // buddies (Sardine school)
      const lim = pl ? pl.lim : { y0: CEIL, y1: FLOOR - 24 };
      for (const b of this.buddies) {
        const tx = p.x + b.slot.x * p.dir, ty = p.y + b.slot.y + Math.sin(this.t * 2 + b.ph) * 10;
        b.vx = lerp(b.vx, (tx - b.x) * 3.2, Math.min(1, dt * 4)); b.vy = lerp(b.vy, (ty - b.y) * 3.2, Math.min(1, dt * 4));
        b.x += b.vx * dt; b.y = clamp(b.y + b.vy * dt, lim.y0, lim.y1);
        if (Math.abs(b.vx) > 15) b.flipX = b.vx < 0; // sardine art faces right
        b.rotation = clamp(b.vy / 500, -0.35, 0.35) * (b.flipX ? -1 : 1);
        b.scaleY = b.base * (1 + Math.sin(this.t * 12 + b.ph) * 0.05);
      }
    }
    jump() {
      if (this.mode !== 'play' || this.player.airborne || this.area) return; // a place has no surface to leap from
      this.rising = 2.2;
    }
    // how far down your animal can swim in the Pier: its depth limit (a zone deeper while Deep Dive runs).
    // Critter Cove is at the top, so every animal reaches it. (x is kept for callers; the limit is the same
    // all along the Pier.)
    reachY(x) {
      return Math.min(FLOOR - 24, atDepth(ST.depthLimit(this.s, this.player ? this.player.id : this.s.animal, true)));
    }
    // for the depth gauge: where you are and how deep you can go, as shares of the water column. In a place
    // there is no gauge: it says the place's name instead.
    depthInfo() {
      const p = this.player;
      if (this.area) return { place: this.area.def.name, you: 0, here: 1, limit: 1, zone: null };
      const you = clamp((p.y - CEIL) / WATER, 0, 1), limit = ST.depthLimit(this.s, p.id, true), ry = this.reachY(p.x);
      // at: pressed up against your depth limit (the HUD then says which animal can go deeper, at the bottom)
      const at = this.mode === 'play' && !p.airborne && ry < FLOOR - 30 && p.y > ry - 40;
      return { you, here: limit, limit, zone: ST.zoneAt(you), at, safe: this.mode === 'play' && this.inHub() };
    }
    // a new zone: the game names it (and says what lives there, the first time)
    updateZone() {
      if (this.mode !== 'play' || this.player.airborne || this.area) return;
      const d = clamp((this.player.y - CEIL) / WATER, 0, 1), L = this.s.life;
      if (d > (L.deepest || 0)) L.deepest = d;
      const z = ST.zoneAt(d), i = C.ZONES.indexOf(z);
      if (i !== this.zoneIdx) {
        const first = !L.zones.includes(z.id);
        if (first) L.zones.push(z.id);
        const before = this.zoneIdx; this.zoneIdx = i;
        if (before >= 0 || first) this.G.bus.emit('zone', { id: z.id, idx: i, first });
      }
    }

    // ---------------- the title, and the leap in ----------------
    setPlayerShown(on) {
      this.player.rope.setVisible(on); this.youGlow.setVisible(on);
      for (const b of this.buddies) b.setVisible(on);
    }
    // the title is a still picture of the Pier's top middle, with the water line low on the screen
    titleView() {
      const cam = this.cameras.main;
      cam.stopFollow();
      cam.centerOn(COVE.x - 380, SURFACE - (cam.height / cam.zoom) * 0.12); // the cove at the right
    }
    // Play: your fish leaps out of the title card, arcs through the air and dives into the water.
    // rect is the picture on the title card (screen pixels), so the leap starts exactly where it was.
    startIntro(rect) {
      const p = this.player, cam = this.cameras.main, d = this.G.dpr || 1;
      let wx = cam.worldView.centerX, wy = SURFACE - 240, shown = p.mv.size;
      if (rect && rect.width > 0) {
        const w = cam.getWorldPoint((rect.left + rect.width / 2) * d, (rect.top + rect.height / 2) * d);
        wx = w.x; wy = w.y; shown = rect.width * d / cam.zoom;
      }
      p.x = clamp(wx, 80, W - 600); p.y = Math.min(wy, CEIL - 150);
      // the arc lands right by Critter Cove, where every game starts (gravity is 1500, see updatePlayer)
      const fall = (CEIL - 10) - p.y, air = (640 + Math.sqrt(640 * 640 + 4 * 750 * Math.max(0, fall))) / 1500;
      p.vx = clamp((COVE.x + 170 - p.x) / air, -520, 520); p.vy = -640;
      p.dir = p.vx < 0 ? -1 : 1; p.flip = p.dir; p.airborne = true; this.rising = 0;
      p.rope.rotation = -0.45 * p.dir;
      p.grow = clamp(shown / p.mv.size, 0.5, 2.5);
      this.tweens.add({ targets: p, grow: 1, duration: 900, ease: 'Sine.easeInOut' });
      for (const b of this.buddies) { b.x = p.x - 40; b.y = p.y; }
      this.setPlayerShown(true);
      this.mode = 'intro';
      if (!this.s.settings.calm) this.sparks.explode(14, p.x, p.y);
      A.sfx.jump();
      cam.startFollow(p.rope, false, 0.07, 0.07);
    }
    endIntro() {
      const p = this.player;
      this.splash(p.x, SURFACE + 30, 1.8);
      this.trail.explode(26, p.x, CEIL + 50);
      if (!this.s.settings.calm) this.cameras.main.shake(140, 0.002);
      p.vy = 300; // dive in, then glide to a stop
      this.time.delayedCall(260, () => { if (this.mode === 'intro') { this.mode = 'play'; this.G.bus.emit('entered'); } });
    }

    // ---------------- safety in numbers ----------------
    // A hunter misses a small fish inside a sardine school (it cannot pick one fish out of the crowd)
    // or right beside the pier's centre piling (small fish shelter among pier posts). Only a small fish can hide:
    // a Roosterfish or a Dolphin is too big to vanish in a school or behind a post, and the goliath grouper that
    // hunts the Roosterfish lives among those very pilings.
    shelterAt(x, y) {
      if (this.area || !E.shelter.who.includes(this.player.id)) return null;
      const S = E.shelter;
      if (y > CEIL && x > PILING[0] - S.postMargin && x < PILING[1] + S.postMargin) return 'posts';
      for (const sc of this.schools) {
        if (sc.area) continue;
        let n = 0;
        for (const f of sc.fish) if (!f.eaten && Math.abs(f.x - x) < S.schoolRadius && Math.hypot(f.x - x, f.y - y) < S.schoolRadius && ++n >= S.schoolFish) return 'school';
      }
      return null;
    }
    updateShelter(dt) {
      const p = this.player, now = this.mode === 'play' && !p.airborne ? (this.ability.ball > 0 ? 'school' : this.shelterAt(p.x, p.y)) : null;
      if (now) { this.hiding = now; this.hideHold = E.shelter.hold; } // a moment's grace when the school swirls
      else { this.hideHold = Math.max(0, this.hideHold - dt); if (this.hideHold <= 0) this.hiding = null; }
    }
    leap() {
      const p = this.player;
      p.airborne = true; p.vy = Math.min(p.vy * 1.35, -640); this.rising = 0;
      this.splash(p.x, SURFACE + 30, 1.3); A.sfx.jump();
      this.s.life.leaps = (this.s.life.leaps || 0) + 1;
      this.G.bus.emit('leap');
    }
    splash(x, y, big) {
      if (!this.s.settings.calm) this.spray.explode(Math.round(14 * big), x, y);
      this.trail.explode(8, x, y + 40);
      A.sfx.splash();
    }

    // ---------------- eating ----------------
    updateEating(dt) {
      if (this.mode !== 'play' || this.player.airborne) return;
      const p = this.player, m = this.mouthPos(), reach = this.mouthReach();
      const magnet = ST.stats.magnet(this.s) + reach * 1.6;
      const full = ST.full(this.s);
      if (full && !this.fullNoticed) { this.fullNoticed = true; A.sfx.full(); this.G.bus.emit('full'); }
      if (!full) this.fullNoticed = false;
      for (const f of this.foods) {
        if (f.eaten || f.noEat || !this.edible[f.kind]) continue;
        const dx = m.x - f.x, dy = m.y - f.y, d = Math.hypot(dx, dy);
        if (d > magnet + f.r) continue;
        if (!ST.fits(this.s, f.kind)) continue;
        if (d < reach + f.r) { this.gulp(f, true); continue; }
        // food near the mouth is drawn in, like suction
        const pull = (1 - d / (magnet + f.r)) * 340 * dt;
        f.x += dx / d * pull; f.y += dy / d * pull;
      }
      for (const b of this.buddies) {
        for (const f of this.foods) {
          if (f.eaten || f.kind !== 'plankton' || !ST.fits(this.s, f.kind)) continue;
          if (Math.abs(f.x - b.x) < 34 && Math.abs(f.y - b.y) < 30) this.gulp(f, false, b);
        }
      }
      // Auto Gulp
      const ag = ST.stats.autogulp(this.s);
      if (ag) {
        this.autoGulpT += dt;
        if (this.autoGulpT >= ag.every) {
          this.autoGulpT = 0;
          const near = this.foods.filter(f => !f.eaten && !f.noEat && this.edible[f.kind] && Math.hypot(f.x - p.x, f.y - p.y) < ag.range)
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, ag.count);
          for (const f of near) if (ST.fits(this.s, f.kind)) this.gulp(f, false);
        }
      }
    }
    gulp(f, byMouth, buddy) {
      const grew = ST.eat(this.s, f.kind, !!f.golden);
      if (!grew) return false;
      f.eaten = true;
      if (f.gl) { f.gl.destroy(); f.gl = null; }
      const p = this.player, to = buddy || p;
      this.tweens.add({ targets: f, x: to.x, y: to.y, scale: 0, alpha: 0.2, duration: 140, onComplete: () => f.destroy() });
      if (!buddy) p.squash = 1;
      A.sfx.gulp();
      if (f.golden) this.sparks.explode(8, f.x, f.y);
      this.foods = this.foods.filter(o => o !== f);
      this.G.bus.emit('ate', f.kind, { golden: !!f.golden, grew });
      // Gulp Power: each bite also grabs a few more close by
      if (byMouth) {
        const extra = ST.stats.power(this.s);
        if (extra) {
          const m = this.mouthPos(), r = this.mouthReach() * 2.4;
          const more = this.foods.filter(o => !o.eaten && !o.noEat && this.edible[o.kind] && Math.hypot(o.x - m.x, o.y - m.y) < r).slice(0, extra);
          for (const o of more) this.gulp(o, false);
        }
      }
      return true;
    }

    // ---------------- trading ----------------
    // At Critter Cove the hermit crab asks "Buy or sell?" (the HUD shows its bubble while you are in the cove):
    // Sell trades all your food, Buy opens the Market. Nothing is sold by itself any more, except with Auto Sell.
    updateTrade(dt) {
      if (this.mode !== 'play') return;
      const near = this.inCove();
      if (near !== this.atCove) { this.atCove = near; this.G.bus.emit('cove', near); }
      const as = ST.stats.autosell(this.s);
      if (as && ST.full(this.s) && !near) {
        this.autoSellT += dt;
        if (this.autoSellT > 1.2) { this.autoSellT = 0; this.trade(as, false); }
      } else this.autoSellT = 0;
    }
    // the crab's Sell button
    sellAtCove() { return this.mode === 'play' && this.inCove(30) && this.s.used > 0 ? this.trade(1, true) : 0; }
    trade(eff, atCove) {
      const p = this.player, tokens = Object.entries(this.s.belly), spec = ST.special(this.today());
      const hadSpecial = !!this.s.belly[spec];
      const res = ST.sell(this.s, eff, spec); // today's special food pays more
      if (!res.coins) return 0;
      A.sfx.sell();
      const from = atCove ? this.cove : p;
      // the food tokens leave the belly and pop into the cove
      if (atCove) {
        let i = 0;
        for (const [kind, n] of tokens) for (let j = 0; j < Math.min(n, 12); j++, i++) {
          const t = this.token(kind, p.x, p.y).setDepth(32);
          this.tweens.add({ targets: t, x: this.cove.x + rnd(-30, 30), y: this.cove.cy, scale: t.scale * 0.35, delay: i * 30, duration: 420, ease: 'Quad.In', onComplete: () => t.destroy() });
        }
        this.cove.bounce = 1;
      }
      this.sparks.explode(18, from.x, from.y - 40);
      const sp = this.worldToScreen(from.x, from.y - 80);
      this.G.bus.emit('sold', { coins: res.coins, tokens: res.tokens, sx: sp.x, sy: sp.y, auto: !atCove, special: hadSpecial ? (C.FOOD[spec].pier || C.FOOD[spec].name) : null });
      return res.coins;
    }
    // a food token for the trade animation: the real painting for animals, the food sprite otherwise
    token(kind, x, y) {
      const art = { smallfish: 'a-sardine', squid: 'a-bobtail-squid', bigfish: 'a-mullet', bigmullet: 'a-mullet', bigbunker: 'a-bunker' }[kind];
      const t = this.add.image(x, y, art || 'food-' + kind);
      return t.setScale(art ? 46 / t.width : 0.6);
    }
    worldToScreen(x, y) {
      const cam = this.cameras.main;
      return { x: (x - cam.worldView.x) * cam.zoom, y: (y - cam.worldView.y) * cam.zoom };
    }

    // ---------------- the mini map (hud.js drawMini) ----------------
    // What the mini map in the corner shows: the stretch of world you are in (the Pier's water, or the whole place),
    // how its painting covers it (shares of each picture file, placed in world pixels, the same way create() lays
    // them out), you, and the marks on it: Critter Cove and the ways to the places (faded while your animal cannot
    // go in), or in a place the way back to the Pier.
    mapInfo() {
      const p = this.player, pl = this.area; if (!p) return null;
      const a = ST.animal(this.s, p.id), art = a && a.faces === 'left' ? -1 : 1;
      let rect, paint, marks;
      if (pl) {
        rect = { x0: pl.x0, y0: pl.y0, w: pl.w, h: pl.h };
        const src = 'art/world/' + pl.def.art + '.webp';
        paint = pl.extra
          ? [{ src, sx: ABYSS.x0, sy: ABYSS.y0, sw: ABYSS.x1 - ABYSS.x0, sh: ABYSS.y1 - ABYSS.y0, x: pl.x0, y: pl.y0, w: pl.w, h: pl.extra + 2 },
            { src, sx: 0, sy: 0, sw: 1, sh: 1, x: pl.x0, y: pl.y0 + pl.extra, w: pl.w, h: pl.ph }]
          : [{ src, sx: 0, sy: 0, sw: 1, sh: 1, x: pl.x0, y: pl.y0, w: pl.w, h: pl.h }];
        marks = [{ img: 'art/world/badge-pier.webp', x: pl.exit.x, y: pl.exit.y, size: 22, what: 'back' }];
      } else {
        rect = { x0: 0, y0: CEIL - 80, w: W, h: FLOOR + 80 - (CEIL - 80) };
        const src = 'art/world/pier.webp', cut = CUT / IMG_H;
        paint = [{ src, sx: 0, sy: 0, sw: 1, sh: cut, x: 0, y: 0, w: W, h: TOP_H }, { src, sx: 0, sy: cut, sw: 1, sh: 1 - cut, x: 0, y: TOP_H, w: W, h: H - TOP_H }];
        marks = [{ img: 'art/animals/hermit-crab.webp', x: COVE.x, y: COVE.y, size: 20, what: 'cove' }];
        for (const q of PLACES) {
          const x = q.cave ? q.gate.x + 120 : q.gate.x < MID ? q.gate.x + 230 : q.gate.x - 230; // a little in from the edge
          marks.push({ img: 'art/world/' + MAP_BADGE[q.id] + '.webp', x, y: q.gate.y, size: 22, open: ST.placeOpen(this.s, q.id, null, true), what: q.id });
        }
      }
      const you = { x: clamp(p.x, rect.x0, rect.x0 + rect.w), y: clamp(p.y, rect.y0, rect.y0 + rect.h), img: 'art/animals/' + p.id + '.webp', flip: (Math.sign(p.flip) || 1) !== art };
      return { key: pl ? pl.id : 'pier', rect, paint, marks, you };
    }

    // ---------------- abilities ----------------
    // The Special Ability upgrade (ST.stats.ability, x1 to x1.8) divides the wait by its power and makes the
    // ability last longer by half as much again.
    abilityInfo() {
      const id = this.player.id, k = ST.stats.ability(this.s);
      const base = { sardine: ['School', E.school.cooldown], roosterfish: ['Dash', 3], 'bottlenose-dolphin': ['Whistle', 6] }[id];
      return base ? { name: base[0], cooldown: +(base[1] / k).toFixed(2), last: 1 + (k - 1) / 2 } : null;
    }
    // a click or a quick tap: only an animal with a special ability uses it (the Sardine, the Roosterfish and the
    // Dolphin). For the Mullet and the Bunker a tap stays a "swim here" (a jump on every tap would fling a young
    // child's fish out of the water); they jump with the Jump button or the space bar.
    clickAbility() { if (this.mode === 'play' && this.abilityInfo()) this.useAbility(); }
    useAbility() {
      if (this.mode !== 'play') return;
      const info = this.abilityInfo();
      if (!info) { this.jump(); return; }
      if (this.ability.cd > 0) return;
      this.ability.cd = info.cooldown;
      const p = this.player;
      if (p.id === 'sardine') {
        this.ability.ball = E.school.secs * info.last; A.sfx.whoosh();
        this.callSchool();
      } else if (p.id === 'roosterfish') {
        this.ability.dash = 0.55 * info.last; A.sfx.whoosh();
        this.trail.explode(10, p.x, p.y);
        if (!this.s.settings.calm) this.cameras.main.shake(120, 0.002);
      } else if (p.id === 'bottlenose-dolphin') {
        A.sfx.whistle();
        this.whistle = { r: 0, life: 1.1 };
        this.herding = E.pod.time * info.last;
        this.callPod();
      }
      this.G.bus.emit('ability', info.name);
    }
    // The Sardine calls the school (E.school): sardines swim in from all around (from just off the screen) and
    // pack into a ball around you. While the ball lasts you are hidden in it (updateShelter), so no hunter can
    // catch you and one after you gives up (safeNow); the Pier's own schools nearby swim over too (updateSchools).
    // Then the ball breaks up and its fish swim off and fade. They are the Sardine painting, and nobody's food.
    callSchool() {
      const p = this.player, S = E.school, v = this.cameras.main.worldView, pl = this.area;
      this.clearBall();
      const lim = pl ? pl.lim : PIER_LIM, from = Math.max(v.width, v.height) * 0.55;
      for (let i = 0; i < S.fish; i++) {
        const a = (i / S.fish) * Math.PI * 2 + rnd(-0.2, 0.2), d = from + rnd(0, 220);
        const f = this.makeSwimmer('a-sardine', S.size * rnd(0.85, 1.1), 'right', 14, 6);
        f.x = clamp(p.x + Math.cos(a) * d, lim.x0, lim.x1); f.y = clamp(p.y + Math.sin(a) * d * 0.7, lim.y0, lim.y1);
        f.alpha = 0; f.setDepth(31); // in front of you: you are inside the ball
        this.tweens.add({ targets: f, alpha: 1, duration: 300 });
        this.ball.push({ o: f, ang: a, r: rnd(S.r[0], S.r[1]), vx: 0, vy: 0, ph: rnd(0, 6.28), gone: false });
      }
    }
    clearBall() { for (const b of this.ball || []) b.o.destroy(); this.ball = []; }
    updateBall(dt) {
      if (!this.ball || !this.ball.length) return;
      const p = this.player, S = E.school, on = this.ability.ball > 0;
      for (const b of this.ball) {
        let tx, ty;
        if (on) {
          b.ang += dt * S.spin * (b.r < 85 ? 1.3 : 1);
          tx = p.x + Math.cos(b.ang) * b.r + Math.sin(this.t * 3 + b.ph) * 10; ty = p.y + Math.sin(b.ang) * b.r * 0.7;
        } else {
          // the ball breaks up: each fish swims straight out from you and fades
          tx = b.o.x + Math.cos(b.ang) * 900; ty = b.o.y + Math.sin(b.ang) * 500;
          if (!b.gone) { b.gone = true; this.tweens.add({ targets: b.o, alpha: 0, delay: 250, duration: 700 }); }
        }
        const dx = tx - b.o.x, dy = ty - b.o.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(d * 6, on ? 1500 : 420);
        b.vx = lerp(b.vx, dx / d * sp, Math.min(1, dt * 7)); b.vy = lerp(b.vy, dy / d * sp, Math.min(1, dt * 7));
        b.o.x += b.vx * dt; b.o.y += b.vy * dt;
        this.swim(b.o, dt, b.vx, b.vy, 600, 0.9);
      }
      if (!on && this.ball.every(b => b.o.alpha <= 0.01)) this.clearBall();
    }
    // The pod: dolphins swim in from both sides, circle you, and the fish inside the circle are herded to you
    // (updateBigFish, updateSchools and updateSquid pull them in while this.herding lasts); then they swim off.
    callPod() {
      const p = this.player, P = E.pod, v = this.cameras.main.worldView;
      this.clearPod();
      for (let i = 0; i < P.count; i++) {
        const side = i % 2 ? 1 : -1, a = ST.animal(this.s, 'bottlenose-dolphin');
        const o = this.makeSwimmer('a-bottlenose-dolphin', p.mv.size * P.size, a.faces, 28, 10);
        o.x = p.x + side * (v.width * 0.55 + i * 60); o.y = p.y + rnd(-220, 220); o.alpha = 0;
        this.tweens.add({ targets: o, alpha: 0.95, duration: 350 });
        this.pod.push({ o, ang: (i / P.count) * Math.PI * 2 + (side > 0 ? 0 : Math.PI), t: P.time, side, vx: 0, vy: 0, gone: false });
      }
    }
    clearPod() { for (const d of this.pod || []) d.o.destroy(); this.pod = []; }
    updatePod(dt) {
      if (!this.pod || !this.pod.length) return;
      const p = this.player, P = E.pod;
      for (const d of this.pod) {
        d.t -= dt;
        let tx, ty;
        if (d.t > 0) { d.ang += dt * P.spin; tx = p.x + Math.cos(d.ang) * P.r; ty = p.y + Math.sin(d.ang) * P.r * 0.65; }
        else { tx = d.o.x + d.side * 1200; ty = d.o.y - 150; if (!d.gone) { d.gone = true; this.tweens.add({ targets: d.o, alpha: 0, delay: 500, duration: 600 }); } }
        const dx = tx - d.o.x, dy = ty - d.o.y, dd = Math.hypot(dx, dy) || 1, sp = Math.min(dd * 5, P.speed);
        d.vx = lerp(d.vx, dx / dd * sp, Math.min(1, dt * 6)); d.vy = lerp(d.vy, dy / dd * sp, Math.min(1, dt * 6));
        d.o.x += d.vx * dt; d.o.y += d.vy * dt;
        this.swim(d.o, dt, d.vx, d.vy, P.speed, 0.8);
        // the fish right beside a pod dolphin are pushed in, toward you
        if (d.t > 0) for (const sc of this.schools) for (const f of sc.fish) {
          const fx = f.x - d.o.x, fy = f.y - d.o.y;
          if (Math.abs(fx) < 220 && Math.abs(fy) < 220) { const k = Math.hypot(p.x - f.x, p.y - f.y) || 1; f.vx += (p.x - f.x) / k * 300 * dt * 6; f.vy += (p.y - f.y) / k * 300 * dt * 6; }
        }
      }
      if (this.pod.every(d => d.t < -1.2)) this.clearPod();
    }
    updateAbility(dt) {
      this.ability.cd = Math.max(0, this.ability.cd - dt);
      this.ability.ball = Math.max(0, (this.ability.ball || 0) - dt);
      this.updatePod(dt);
      this.updateBall(dt);
      this.ability.dash = Math.max(0, this.ability.dash - dt);
      if (this.herding) { this.herding -= dt; if (this.herding <= 0) this.herding = 0; }
      this.rising = Math.max(0, this.rising - dt);
      this.shield = Math.max(0, this.shield - dt);
      this.whistleRing.clear();
      if (this.whistle) {
        const w = this.whistle; w.life -= dt; w.r += dt * 900;
        const a = clamp(w.life, 0, 1);
        for (let i = 0; i < 3; i++) {
          const r = w.r - i * 70; if (r <= 0) continue;
          this.whistleRing.lineStyle(6 - i * 1.5, 0xffffff, a * (0.8 - i * 0.22));
          this.whistleRing.strokeCircle(this.player.x, this.player.y, r);
        }
        if (w.life <= 0) this.whistle = null;
      }
    }

    // ---------------- the Pier's food chain: big baitfish, hunters and bosses ----------------
    // Each Pier animal has one hunter, always bigger than it: barracuda hunt the Mullet, bonito the Sardine,
    // tarpon the Bunker. The two biggest animals each have a boss: the goliath grouper hunts the Roosterfish, the
    // great white shark the Dolphin, each in its own lair with fish of its own to hunt. Adult mullet (on one side
    // of the big piling) and adult bunker (on the other) are food for the fish eaters. Who lives where is
    // C.PIER_FISH, and every game picks the sides and lairs again.
    planHomes() {
      const lairs = {}, homes = [];
      let side = null;
      for (const d of C.PIER_FISH) if (d.side === 'lair' && !d.lair) { const half = 750, cx = rnd(150 + half, W - 150 - half); lairs[d.id] = [cx - half, cx + half]; }
      C.PIER_FISH.forEach((d, i) => {
        let xs;
        if (d.side === 'random') { side = Math.random() < 0.5 ? 'left' : 'right'; xs = sideX(side); }
        else if (d.side === 'other') { side = side === 'left' ? 'right' : 'left'; xs = sideX(side); }
        else if (d.side === 'lair') xs = lairs[d.lair || d.id];
        else xs = sideX(d.side);
        homes.push({ key: 'pier' + i, id: d.id, count: d.count, area: null, lim: PIER_LIM, lair: d.lair || null, side: d.side === 'random' || d.side === 'other' ? side : d.side,
          box: { x0: xs[0], x1: xs[1], y0: atDepth(d.band[0]), y1: Math.min(FLOOR - 60, atDepth(d.band[1])) } });
      });
      return homes;
    }
    allHomes() { return this.area && this.area.homes ? this.homes.concat(this.area.homes) : this.homes; }
    // prey fish grow in number with More Fish; hunters and bosses never do
    homeCount(h) { return (h.spec || C.BIGFISH[h.id]).role === 'prey' ? Math.round(h.count * ST.stats.moreFish(this.s)) : h.count; }
    // all: fill every home at once (the start, a new place, a More Fish level); otherwise one fish at a time
    syncBigFish(all) {
      for (const h of this.allHomes()) {
        const have = this.bigs.filter(b => b.home === h).length;
        for (let i = have; i < this.homeCount(h); i++) { this.addBig(h, all); if (!all) return; }
      }
    }
    missingBig() { return this.allHomes().reduce((n, h) => n + Math.max(0, this.homeCount(h) - this.bigs.filter(b => b.home === h).length), 0); }
    addBig(home, initial) {
      // spec.art: the painting (the Pier's own grouper and shark, the Deep Ocean's animals); home.spec: a fish
      // made for one place (the Deep Ocean's visitors)
      const id = home.id, spec = home.spec || C.BIGFISH[id], art = spec.art || id, a = ST.animal(this.s, art), box = home.box;
      const o = this.makeSwimmer('a-' + art, spec.size, a.faces, spec.role === 'prey' || spec.role === 'visitor' ? 15 : 17, 10);
      // a replacement swims in out of sight, away from you, and a hunter never starts close to you
      const p = this.player, far = !initial || spec.role === 'hunter';
      let x = rnd(box.x0, box.x1), y = rnd(box.y0, box.y1);
      if (far && p) for (let k = 0; k < 12 && Math.hypot(x - p.x, (y - p.y) * 1.5) < 1100; k++) { x = rnd(box.x0, box.x1); y = rnd(box.y0, box.y1); }
      o.x = x; o.y = y; o.area = home.area ? home.area.id : null;
      o.alpha = 0; this.tweens.add({ targets: o, alpha: 1, duration: initial ? 400 : 1200 });
      const b = { id, spec, home, box, lim: home.lim, area: home.area, o, vx: 0, vy: 0, tx: o.x, ty: o.y, state: 'patrol', t: 0, cd: 2, fleeT: 0, payCd: 0, speedNow: spec.speed, danger: 0 };
      b.art = art;
      // a hunter's own numbers (BIGFISH hunt: the Deep Ocean's hunters dart again sooner), over ECONOMY.hunt
      if (spec.hunt && !spec.H) spec.H = Object.assign({}, E.hunt, spec.hunt);
      b.H = spec.H || E.hunt;
      if (spec.role === 'prey') {
        o.kind = spec.food; o.r = FOOD[spec.food].size + spec.size * 0.12; this.foods.push(o);
        // a boss's own fish are its food, not yours: while it is busy with one you must never swallow it
        // (owner, 2026-12-29), and they never come golden
        if (home.lair) o.noEat = true; else this.maybeGolden(o);
      }
      else if (spec.role !== 'visitor') b.glow = this.add.image(o.x, o.y, 'glow').setDepth(16).setTint(0xff6f61).setAlpha(0);
      // a boss stays by its lair: a strike or lunge that misses, or the glide after it, stops near the edge
      // instead of carrying the shark up off the sand (it once ended a strike in the middle water)
      if (spec.role === 'boss') b.lim = { x0: Math.max(home.lim.x0, box.x0 - 150), x1: Math.min(home.lim.x1, box.x1 + 150), y0: Math.max(home.lim.y0, box.y0 - 80), y1: home.lim.y1 };
      if (spec.role === 'boss') { b.hits = (home.area && home.area.bossHits && home.area.bossHits[id]) || 0; b.tailCd = 0; b.alert = 0; b.feel = 0; b.lair = box; b.huntT = rnd(spec.huntEvery[0], spec.huntEvery[1]); b.attackT = rnd(E.boss.attackEvery[0], E.boss.attackEvery[1]); }
      this.pickBigTarget(b);
      this.bigs.push(b);
      return b;
    }
    pickBigTarget(b, awayX, awayY) {
      const { x0, x1, y0, y1 } = b.box;
      if (awayX != null) {
        const ang = Math.atan2(b.o.y - awayY, b.o.x - awayX) + rnd(-0.5, 0.5);
        b.tx = clamp(b.o.x + Math.cos(ang) * 700, x0, x1); b.ty = clamp(b.o.y + Math.sin(ang) * 260 + 120, y0, y1);
      } else if (b.id === 'bonito' && Math.random() < 0.3 && this.schools.some(sc => !sc.area)) {
        const sc = pick(this.schools.filter(q => !q.area)); // bonito chase the sardine schools
        b.tx = clamp(sc.x + rnd(-200, 200), x0, x1); b.ty = clamp(sc.y + rnd(40, 140), y0, y1);
      } else if (b.home && b.home.lair) {
        // a boss's own fish mill about near it, so it gets a fish to strike at every few seconds (and the child
        // waiting behind it gets a chance at its back); without a boss they wander their home
        const boss = this.bigs.find(q => q.id === b.home.lair && !q.away);
        if (boss) { b.tx = clamp(boss.o.x + rnd(-480, 480), x0, x1); b.ty = clamp(boss.o.y + rnd(-220, 220), y0, y1); }
        else { b.tx = rnd(x0, x1); b.ty = rnd(y0, y1); }
      } else if (b.spec.style === 'ambush') {
        // the grouper keeps to one stretch by the deep pilings and waits for fish to come by
        const cx = (x0 + x1) / 2; b.tx = clamp(cx + rnd(-350, 350), x0, x1); b.ty = rnd(y0, y1);
      } else { b.tx = rnd(x0, x1); b.ty = rnd(y0, y1); }
      // Pier hunters keep away from the hub: they go round it, to the side
      if (b.spec.role === 'hunter' && !b.area && this.nearHub(b.tx, b.ty, 120)) b.tx = clamp(this.awayFromHub(b.tx), x0, x1);
    }
    nearestHunter(x, y, within) {
      let best = null, bd = within;
      for (const b of this.bigs) { if (b.spec.role === 'prey' || b.spec.role === 'visitor' || b.away) continue; const d = Math.hypot(b.o.x - x, b.o.y - y); if (d < bd) { bd = d; best = b; } }
      return best;
    }
    // is this hunter after you right now? Only its own prey, in its own water (the Pier's hunters in the Pier, a
    // place's in that place: owner, 2026-12-29, "make more things hostile"), with Hunting fish on, after the first trade
    hunting(b) {
      const p = this.player;
      if (this.s.settings.hunters === false) return false;
      if (b.spec.role === 'boss') return !!this.area && b.area === this.area && !!this.area.def.arena && ST.bossRank(p.id);
      return (b.area || null) === (this.area || null) && b.spec.hunts.includes(p.id) && this.s.life.sales >= E.huntersAfterSales;
    }
    safeNow() {
      const p = this.player;
      // the hub down the middle of the Pier, a bubble, a leap or the Sardine's school ball keeps you safe
      return this.mode !== 'play' || p.airborne || this.shield > 0 || ST.boostOn(this.s, 'shield') || this.ability.ball > 0 || this.inHub();
    }
    updateBigFish(dt) {
      const p = this.player;
      this.bigs = this.bigs.filter(b => !b.o.eaten);
      this.breathT = Math.max(0, (this.breathT || 0) - dt); this.payGapT = Math.max(0, (this.payGapT || 0) - dt);
      if (this.missingBig() > 0) { this.bigRespawn += dt; if (this.bigRespawn > E.bigfishRespawn) { this.bigRespawn = 0; this.syncBigFish(false); } }
      else this.bigRespawn = 0;
      for (const b of this.bigs) {
        const o = b.o, sp = b.spec, dP = Math.hypot(p.x - o.x, p.y - o.y);
        let speed = sp.speed;
        if (b.turnT > 0) { this.turnToBite(b, dt); continue; }
        if (b.bumpCd > 0) b.bumpCd -= dt;
        // Swim into a hunter that is not after you (patrolling, eating, resting, waiting in ambush) and it turns
        // round and takes you, hiding or not (owner, 2026-12-30: "make sure they reset you when you run into them
        // even if they don't see you make them turn around"). One already after you keeps its own rules (below):
        // it shakes first, then darts, and touching it from behind during a chase does not skip that warning,
        // nor does brushing it while it recovers from a miss.
        if (sp.role === 'hunter' && !HUNTING.has(b.state) && !(b.bumpCd > 0) && dP < sp.size && this.mode === 'play' && this.bumped(b) && this.hunting(b) && !this.safeNow()) {
          b.turnT = 0.5; b.turnTo = p.x; this.caughtBy(b); continue;
        }
        if (sp.role === 'prey') {
          b.fleeT -= dt;
          if (this.edible[o.kind] && !o.noEat && dP < 340 && b.fleeT <= 0 && !this.herding) { this.pickBigTarget(b, p.x, p.y); b.fleeT = 1.1; }
          if (this.herding && dP < E.pod.reach + E.pod.r && !o.noEat) { b.tx = p.x; b.ty = p.y; }
          if (b.fleeT > 0) speed = sp.speed * 1.6;
        } else if (sp.role === 'visitor') { speed = sp.speed; if (!speed) { this.swim(o, dt, 0, 0, 60, 0.2); continue; } }
        else if (sp.role === 'boss') { if (this.updateBoss(b, dt, dP)) continue; speed = b.speedNow; }
        else if (sp.style === 'ambush') { if (this.updateLurker(b, dt, dP)) continue; speed = b.speedNow; }
        else { if (this.updateHunter(b, dt, dP)) continue; speed = b.speedNow; }
        const dx = b.tx - o.x, dy = b.ty - o.y, d = Math.hypot(dx, dy);
        const steer = b.state === 'chase' || b.state === 'stalk' || b.state === 'hunt' || b.state === 'feed';
        if (d < 50 && !steer) this.pickBigTarget(b);
        const k = Math.min(1, dt * (steer ? 3.2 : 1.4));
        b.vx = lerp(b.vx, d ? dx / d * speed : 0, k); b.vy = lerp(b.vy, d ? dy / d * speed : 0, k);
        o.x = clamp(o.x + b.vx * dt, b.lim.x0, b.lim.x1); o.y = clamp(o.y + b.vy * dt, b.lim.y0, b.lim.y1);
        this.swim(o, dt, b.vx, b.vy, (sp.chase || sp.speed * 1.6), 0.7);
        this.hunterGlow(b, dt);
      }
      this.drawBossMarks();
    }
    // Swimming into a hunter's body (not only its mouth) gets you caught (owner, 2026-12-30: "make sure they reset
    // you when you run into them even if they don't see you make them turn around"): one that is resting, eating
    // or swimming the other way turns round to face you as it catches you. Hiding in a school or by the post does
    // not help when you swim right into it; the hub, a bubble, a leap and the Sardine's School still keep you safe.
    // The body is an ellipse a little smaller than the painting, so brushing past its fins does not count.
    bumped(b) {
      const p = this.player, o = b.o, r = p.mv.size * p.grow * 0.28;
      const ax = b.spec.size * 0.42 + r, ay = b.spec.size * 0.16 + r, dx = p.x - o.x, dy = p.y - o.y;
      return (dx * dx) / (ax * ax) + (dy * dy) / (ay * ay) < 1;
    }
    // the half second after it caught you that way: it stops and turns to face where you were
    turnToBite(b, dt) {
      const o = b.o;
      b.turnT -= dt; b.vx *= Math.pow(0.05, dt); b.vy *= Math.pow(0.05, dt);
      o.x = clamp(o.x + b.vx * dt, b.lim.x0, b.lim.x1); o.y = clamp(o.y + b.vy * dt, b.lim.y0, b.lim.y1);
      this.swim(o, dt, (b.turnTo >= o.x ? 1 : -1) * 60, 0, b.spec.chase || b.spec.speed, 0.6);
      this.hunterGlow(b, dt);
      if (b.turnT <= 0) { b.turnT = 0; this.pickBigTarget(b, b.turnTo, o.y); }
    }
    // a red glow behind a hunter that can catch the animal you are right now; brighter while it chases
    hunterGlow(b, dt) {
      if (!b.glow) return;
      const chasing = b.state === 'chase' || b.state === 'stalk' || b.state === 'lunge' || b.state === 'dart', winding = b.state === 'windup';
      const want = b.away || b.gone ? 0 : b.danger ? (winding ? 0.7 + Math.sin(this.t * 30) * 0.3 : chasing ? 0.8 + Math.sin(this.t * 12) * 0.15 : 0.42 + Math.sin(this.t * 3) * 0.12) : 0;
      b.glow.setPosition(b.o.x, b.o.y).setScale(b.spec.size * 1.9 / 64).setAlpha(lerp(b.glow.alpha, want, Math.min(1, dt * (winding ? 20 : 5))));
    }
    // A hunter can really catch you now (owner, 2026-12-29). It chases a little slower than you; once close it
    // stops and shakes (the tell), then darts at where you are heading. Swim the other way when it shakes, hide
    // in a school or by the piling, or Dash, and it misses. Its mouth catches you whenever it is after you.
    // Between chases it now and then eats one of the other fish (spec.feeds). Returns true when it has moved
    // the hunter itself this frame.
    updateHunter(b, dt, dP) {
      const p = this.player, sp = b.spec, o = b.o, H = b.H || E.hunt, chaseFor = sp.chaseFor || E.hunterChaseSeconds;
      const hunts = this.hunting(b), safe = this.safeNow(), live = hunts && !safe && this.mode === 'play';
      b.danger = hunts ? 1 : 0;
      b.cd = Math.max(0, b.cd - dt);
      b.payCd = Math.max(0, b.payCd - dt);
      b.dartCd = Math.max(0, (b.dartCd || 0) - dt);
      if (b.feedT == null) b.feedT = rnd(H.feedEvery[0], H.feedEvery[1]) * 0.5;
      const face = () => (b.state === 'dart' ? b.face : 0) || Math.sign(o.sw.flip) || 1;
      const head = () => ({ x: o.x + face() * sp.size * 0.38, y: o.y });
      const touching = () => { const h = head(); return Math.hypot(h.x - p.x, h.y - p.y) < p.mv.size * 0.35 + H.mouthPad; };
      const bite = () => { if (this.hiding) this.missed(b, this.hiding); else this.caughtBy(b); }; // safety in numbers: it misses
      const endChase = () => {
        const chased = chaseFor - b.t;
        b.state = 'rest'; b.cd = H.rest || E.hunt.rest; b.speedNow = sp.speed * 1.4; this.pickBigTarget(b, p.x, p.y); // it swims off
        b.bumpCd = 1.5; // and gives you a moment: bumping into it as it turns away does not count yet
        if (hunts && this.mode === 'play' && chased > 1) { this.breathT = E.hunt.breather; this.escape(b, this.hiding || 'swim'); } // you got away
      };
      const move = () => { o.x = clamp(o.x + b.vx * dt, b.lim.x0, b.lim.x1); o.y = clamp(o.y + b.vy * dt, b.lim.y0, b.lim.y1); };
      if (b.state === 'windup') {
        // the tell: it slows, faces you and shakes; it has already picked where it will dart
        b.t -= dt; b.t2 -= dt;
        if (!live) { endChase(); return false; } // you reached the hub, leapt out of the water or have a bubble
        b.vx *= Math.pow(0.03, dt); b.vy *= Math.pow(0.03, dt); move();
        this.swim(o, dt, (b.lock.x > o.x ? 1 : -1) * 30, 0, sp.chase, 0.5);
        o.x += Math.sin(this.t * 70) * 1.6;
        this.hunterGlow(b, dt);
        if (b.t2 <= 0) {
          // it darts so that its MOUTH reaches the spot, and keeps facing that way all through the dart (turning
          // round mid-dart once swapped its mouth to the other end and it missed)
          const f = Math.sign(b.lock.x - o.x) || Math.sign(o.sw.flip) || 1, tx = b.lock.x - f * sp.size * 0.38, dx = tx - o.x, dy = b.lock.y - o.y, d = Math.hypot(dx, dy) || 1;
          b.dir = { x: dx / d, y: dy / d }; b.face = f; b.state = 'dart'; b.t2 = H.dartTime;
          A.sfx.whoosh();
        }
        return true;
      }
      if (b.state === 'dart') {
        b.t -= dt; b.t2 -= dt;
        b.vx = b.dir.x * b.dartV; b.vy = b.dir.y * b.dartV; move();
        this.swim(o, dt, b.face * Math.max(Math.abs(b.vx), 30), b.vy, b.dartV, 0.9);
        this.hunterGlow(b, dt);
        if (Math.random() < dt * 30) this.trail.emitParticleAt(o.x - b.dir.x * sp.size * 0.4, o.y, 1);
        if (live && touching()) { bite(); return true; }
        if (b.t2 <= 0) {
          // it missed: it overshoots and needs a moment to turn round, which is your chance to get away
          b.vx *= 0.35; b.vy *= 0.35; b.dartCd = H.dartCd;
          if (b.t > 0 && live) { b.state = 'recover'; b.t2 = H.recover; } else endChase();
        }
        return true;
      }
      if (b.state === 'recover') {
        b.t -= dt; b.t2 -= dt;
        if (!live) { endChase(); return false; }
        b.tx = o.x + b.dir.x * 300; b.ty = o.y + b.dir.y * 300; b.speedNow = sp.speed * 0.6;
        if (touching()) { bite(); return false; }
        if (b.t2 <= 0) { if (b.t > 0) b.state = 'chase'; else endChase(); }
        return false;
      }
      if (b.state === 'chase') {
        b.t -= dt;
        if (!hunts || safe || b.t <= 0) { endChase(); return false; }
        b.tx = p.x + p.vx * 0.35; b.ty = p.y + p.vy * 0.35; // aims a little ahead of you
        b.speedNow = Math.min(sp.chase, this.maxSpeed() * H.chaseShare); // a little slower than you
        if (this.mode !== 'play') return false;
        if (touching()) { bite(); return false; }
        const h = head(), d = Math.hypot(h.x - p.x, h.y - p.y);
        if (d < H.dartRange && b.dartCd <= 0) {
          // close enough: it picks the spot you are heading for, shakes for a moment, then darts there
          const spd = Math.max(sp.chase * 1.6, this.maxSpeed() * H.dartSpeed);
          const lead = H.tell + d / spd, lx = p.vx * lead, ly = p.vy * lead, ll = Math.hypot(lx, ly), cap = ll > 420 ? 420 / ll : 1;
          b.lock = { x: p.x + lx * cap, y: p.y + ly * cap }; b.dartV = spd;
          b.state = 'windup'; b.t2 = H.tell;
        }
        return false;
      }
      if (b.state === 'rest') { b.speedNow = sp.speed * 1.2; if (b.cd <= 0) b.state = 'patrol'; }
      else {
        // patrolling, or after a fish of its own. You come first: it leaves its meal to chase you.
        if (live && touching() && !this.hiding) { this.caughtBy(b); return false; } // you swam into its mouth
        if (hunts && !safe && b.cd <= 0 && dP < (sp.sense || E.hunterSense) * ST.stats.sneaky(this.s) && this.mayHunt(b)) {
          b.state = 'chase'; b.t = chaseFor; b.feed = null;
          A.sfx.warn();
          this.G.bus.emit('hunted', b.art || b.id);
        } else if (b.state === 'feed') this.feedHunter(b, dt);
        else {
          b.speedNow = sp.speed;
          b.feedT -= dt;
          if (b.feedT <= 0) {
            const f = this.pickFeed(b);
            if (f) { b.state = 'feed'; b.feed = f; b.feedBig = this.bigs.find(q => q.o === f) || null; b.t = H.feedTime; }
            else b.feedT = 3;
          }
        }
      }
      // hunters never swim into the hub: it runs down the middle, so they leave it sideways
      if (!b.area && this.nearHub(b.o.x, b.o.y)) { b.tx = clamp(this.awayFromHub(b.o.x), b.box.x0, b.box.x1); b.ty = b.o.y; b.speedNow = Math.max(b.speedNow, sp.speed * 1.8); }
      return false;
    }
    // may this hunter start after you? At most E.hunt.together hunters are after you at once, and after one gives
    // up (or misses) the rest wait E.hunt.breather seconds, so a chase ends and you get a moment before the next
    mayHunt(b) {
      if ((this.breathT || 0) > 0) return false;
      let n = 0;
      for (const q of this.bigs) if (q !== b && q.spec.role === 'hunter' && q.danger && HUNTING.has(q.state)) n++;
      return n < E.hunt.together;
    }
    // The goliath grouper never chases you (owner, 2026-12-29: "vs the goliath grouper does the charge thing"). It
    // waits by the pilings, drifting slowly. Swim within lurk.sense of it and it stops, faces you and shakes for
    // lurk.tell seconds, aimed at where you are heading; then it charges in a straight line and stops a little past
    // that spot. Swim to the side while it shakes and it misses, and you got away; then it rests lurk.rest seconds.
    // Its mouth catches you during the charge, or if you swim into it. Returns true when it moved itself this frame.
    updateLurker(b, dt, dP) {
      const p = this.player, sp = b.spec, o = b.o, L = sp.lurk, H = E.hunt;
      const hunts = this.hunting(b), safe = this.safeNow(), live = hunts && !safe && this.mode === 'play';
      b.danger = hunts ? 1 : 0;
      b.cd = Math.max(0, b.cd - dt);
      b.payCd = Math.max(0, b.payCd - dt);
      if (b.feedT == null) b.feedT = rnd(H.feedEvery[0], H.feedEvery[1]) * 0.5;
      const face = () => (b.state === 'lunge' ? b.face : 0) || Math.sign(o.sw.flip) || 1;
      const touching = () => { const m = { x: o.x + face() * sp.size * 0.38, y: o.y }; return Math.hypot(m.x - p.x, m.y - p.y) < p.mv.size * 0.35 + H.mouthPad; };
      const bite = () => { if (this.hiding) this.missed(b, this.hiding); else this.caughtBy(b); };
      const move = () => { o.x = clamp(o.x + b.vx * dt, b.lim.x0, b.lim.x1); o.y = clamp(o.y + b.vy * dt, b.lim.y0, b.lim.y1); };
      const rest = missed => {
        b.state = 'rest'; b.cd = L.rest; b.speedNow = sp.speed * 0.5; this.pickBigTarget(b); b.bumpCd = 1.5; // a moment to swim off
        if (missed && hunts && this.mode === 'play') { this.breathT = H.breather; this.escape(b, this.hiding || 'swim'); } // you got away
      };
      if (b.state === 'windup') {
        // the tell: it stops, faces where it will charge, and shakes
        b.t -= dt;
        if (!live) { rest(false); return false; } // you reached the hub, leapt out of the water or have a bubble
        b.vx *= Math.pow(0.02, dt); b.vy *= Math.pow(0.02, dt); move();
        this.swim(o, dt, (b.lock.x > o.x ? 1 : -1) * 30, 0, sp.chase, 0.4);
        o.x += Math.sin(this.t * 70) * 2; o.y += Math.cos(this.t * 55) * 1;
        this.hunterGlow(b, dt);
        if (touching()) { bite(); return true; }
        if (b.t <= 0) {
          // it charges so that its MOUTH reaches the spot, facing that way all through, and stops a little past it
          const f = Math.sign(b.lock.x - o.x) || Math.sign(o.sw.flip) || 1, tx = b.lock.x - f * sp.size * 0.38, dx = tx - o.x, dy = b.lock.y - o.y, d = Math.hypot(dx, dy) || 1;
          b.dir = { x: dx / d, y: dy / d }; b.face = f; b.state = 'lunge'; b.t = Math.min(L.time, (d + L.overshoot) / L.speed);
          A.sfx.whoosh();
        }
        return true;
      }
      if (b.state === 'lunge') {
        b.t -= dt;
        b.vx = b.dir.x * L.speed; b.vy = b.dir.y * L.speed; move();
        this.swim(o, dt, b.face * Math.max(Math.abs(b.vx), 30), b.vy, L.speed, 0.9);
        this.hunterGlow(b, dt);
        if (Math.random() < dt * 30) this.trail.emitParticleAt(o.x - b.dir.x * sp.size * 0.4, o.y, 1);
        if (live && touching()) { bite(); return true; }
        if (b.t <= 0) { b.vx *= 0.3; b.vy *= 0.3; rest(true); } // it missed: it stops, and you got away
        return true;
      }
      if (b.state === 'rest') { b.speedNow = sp.speed * 0.5; if (b.cd <= 0) b.state = 'patrol'; return false; }
      if (b.state === 'feed') { this.feedHunter(b, dt); if (b.state !== 'feed') return false; }
      else {
        b.speedNow = sp.speed * 0.5; // it lurks: a slow drift by the pilings
        b.feedT -= dt;
        if (b.feedT <= 0) {
          const f = this.pickFeed(b);
          if (f) { b.state = 'feed'; b.feed = f; b.feedBig = this.bigs.find(q => q.o === f) || null; b.t = H.feedTime; }
          else b.feedT = 3;
        }
      }
      // you come first: it leaves its meal for you
      if (live && touching() && !this.hiding) { this.caughtBy(b); return false; } // you swam into its mouth
      if (live && b.cd <= 0 && dP < L.sense * ST.stats.sneaky(this.s) && this.mayHunt(b)) {
        // it picks the spot you are heading for, and the tell begins
        const lead = L.tell + dP / L.speed, lx = p.vx * lead, ly = p.vy * lead, ll = Math.hypot(lx, ly), cap = ll > 420 ? 420 / ll : 1;
        b.lock = { x: p.x + lx * cap, y: p.y + ly * cap };
        b.state = 'windup'; b.t = L.tell; b.feed = null; b.feedBig = null;
        A.sfx.warn();
        this.G.bus.emit('hunted', b.art || b.id, 'ambush');
        return true;
      }
      if (!b.area && this.nearHub(b.o.x, b.o.y)) { b.tx = clamp(this.awayFromHub(b.o.x), b.box.x0, b.box.x1); b.ty = b.o.y; b.speedNow = Math.max(b.speedNow, sp.speed * 1.8); }
      return false;
    }
    // one of the hunter's own foods nearby: never a golden one, one by the hub, one in a boss's lair, or one of
    // the last few of its kind, so the fish you need are never all eaten
    pickFeed(b) {
      const sp = b.spec, H = E.hunt, o = b.o;
      if (!sp.feeds || this.area) return null;
      const lair = new Set(this.bigs.filter(q => q.home && q.home.lair).map(q => q.o)), n = {}, can = [];
      for (const f of this.foods) {
        if (f.eaten || f.area || !sp.feeds.includes(f.kind) || lair.has(f)) continue;
        n[f.kind] = (n[f.kind] || 0) + 1;
        if (!f.golden && f.alpha > 0.9 && !this.nearHub(f.x, f.y, 150)) can.push(f);
      }
      let best = null, bd = H.feedRange;
      for (const f of can) {
        if (n[f.kind] <= H.feedKeep) continue;
        const d = Math.hypot(f.x - o.x, f.y - o.y);
        if (d < bd) { bd = d; best = f; }
      }
      return best;
    }
    feedHunter(b, dt) {
      const sp = b.spec, o = b.o, H = E.hunt, f = b.feed;
      b.t -= dt;
      if (!f || f.eaten || !f.active || b.t <= 0) { b.feed = null; b.feedBig = null; b.state = 'patrol'; b.feedT = rnd(H.feedEvery[0], H.feedEvery[1]); this.pickBigTarget(b); return; }
      const hx = o.x + (Math.sign(o.sw.flip) || 1) * sp.size * 0.38, d = Math.hypot(f.x - hx, f.y - o.y);
      b.tx = f.x; b.ty = f.y;
      b.speedNow = d < H.feedBurst ? sp.chase * 1.7 : sp.chase * 0.85; // a burst at the end
      // an adult fish swims for its life
      const q = b.feedBig;
      if (q && q.fleeT <= 0 && d < 320) { this.pickBigTarget(q, o.x, o.y); q.fleeT = 1.1; }
      if (d < (f.r || 20) + sp.size * 0.2) {
        this.hunterEats(b, f);
        b.feed = null; b.feedBig = null; b.state = 'rest'; b.cd = Math.max(b.cd, 1.5); b.feedT = rnd(H.feedEvery[0], H.feedEvery[1]);
      }
    }
    hunterEats(b, f) {
      f.eaten = true;
      if (f.gl) { f.gl.destroy(); f.gl = null; }
      this.foods = this.foods.filter(x => x !== f);
      const m = { x: b.o.x + (Math.sign(b.o.sw.flip) || 1) * b.spec.size * 0.38, y: b.o.y };
      this.tweens.add({ targets: f, x: m.x, y: m.y, alpha: 0, duration: 180, onComplete: () => f.destroy() });
      this.trail.explode(10, m.x, m.y);
      const seen = this.cameras.main.worldView.contains(m.x, m.y);
      if (seen) A.sfx.chomp();
      this.G.bus.emit('fed', { by: b.id, animal: b.art || b.id, kind: f.kind, seen });
    }

    // ---------------- boss fights ----------------
    // A boss lives in the Boss Arena (owner, 2026-12-28 and 12-29) and hunts the fish that live there with it.
    // While it strikes at one of them, and while it is busy swallowing after, its tail glows gold: swim in from
    // behind and bump the tail to hit it. After each hit the tail rests for E.boss.tailCd seconds (a ring fills up
    // round it), then glows again. spec.hp hits and it swims off beaten, leaving a treasure chest.
    // Each boss is different (spec.style), and each difference comes from its fun fact:
    //   ambush (the goliath grouper): waits, rushes a passing fish in a short gulp, then stays still swallowing.
    //           It comes for you every few seconds. Hit its tail and it BOOMS (goliath groupers make a booming
    //           sound with their swim bladders): the boom pushes you away, and it carries on swallowing.
    //   charge (the great white shark): circles, charges a fish from far off and glides on. It feels movement
    //           (ampullae of Lorenzini): swim fast near it and it turns on you, so creep up slowly. Hit its tail
    //           and it thrashes forward, and for a while it feels even slow swimming.
    // When it comes for you it stalks, stops and shakes, and its red ring follows you; lockAt seconds before it
    // lunges the ring stops and goes solid: change direction then and it misses. Its mouth catches you: your
    // belly empties and you pop out at Critter Cove, coins safe. Returns true when it has moved itself this frame.
    updateBoss(b, dt, dP) {
      const p = this.player, sp = b.spec, o = b.o, L = b.lair, B = E.boss, ambush = sp.style === 'ambush', S = sp.sense;
      if (b.gone) { this.hunterGlow(b, dt); return true; } // beaten: it fades away
      const hunts = this.hunting(b), safe = this.safeNow();
      const fight = hunts && this.mode === 'play';
      b.danger = hunts ? 1 : 0;
      if (fight && this.boss !== b) { this.boss = b; this.bossEmit(b, true); }
      if (!fight && this.boss === b && b.state !== 'windup' && b.state !== 'lunge') { this.boss = null; this.bossEmit(b, false); if (b.state === 'stalk') b.state = 'patrol'; }
      b.huntT -= dt; b.cd = Math.max(0, b.cd - dt); b.alert = Math.max(0, b.alert - dt); b.boomT = Math.max(0, (b.boomT || 0) - dt);
      b.tailCd = Math.max(0, b.tailCd - dt);
      const calm = b.state === 'patrol' || b.state === 'hunt';
      if (fight && !safe && calm && !S) b.attackT -= dt;
      // the shark: swimming fast close by builds up its feeling of you, and a moment of it turns it on you
      if (S) {
        const share = Math.hypot(p.vx, p.vy) / this.maxSpeed(), over = share > (b.alert > 0 ? S.alertShare : S.share);
        if (fight && !safe && calm && b.cd <= 0 && dP < S.r && over) b.feel += dt;
        else b.feel = Math.max(0, b.feel - dt * 0.7);
      }
      const open = (b.state === 'strike' || b.state === 'busy') && b.tailCd <= 0;
      if (open !== !!b.open) { b.open = open; if (this.boss === b) this.G.bus.emit('boss-open', { id: b.id, open }); }
      if (open && fight && this.tailHit(b)) return true;
      // during a strike or a lunge it faces the way it set off (b.face): a steep rush used to flip it round,
      // so its mouth swapped ends and missed a fish (or you) sitting still
      const f = () => ((b.state === 'lunge' || b.state === 'strike') && b.face) || o.sw.dir || 1, mouth = () => ({ x: o.x + f() * sp.size * 0.4, y: o.y });
      const move = () => { o.x = clamp(o.x + b.vx * dt, b.lim.x0, b.lim.x1); o.y = clamp(o.y + b.vy * dt, b.lim.y0, b.lim.y1); };
      const goStalk = () => { b.state = 'stalk'; b.feel = 0; b.attackT = rnd(B.attackEvery[0], B.attackEvery[1]); };
      const notices = () => {
        if (!fight || safe || b.cd > 0) return false;
        if (!S) return b.attackT <= 0;
        if (b.feel < S.notice) return false;
        this.G.bus.emit('boss-felt', { id: b.id });
        return true;
      };
      if (fight && !safe && (b.state === 'patrol' || b.state === 'hunt' || b.state === 'stalk' || b.state === 'windup' || b.state === 'strike' || b.state === 'lunge')) {
        const m = mouth();
        if (Math.hypot(m.x - p.x, m.y - p.y) < p.mv.size * 0.35 + B.hitPad) { this.bossCatch(b); return true; }
      }
      switch (b.state) {
        case 'patrol': {
          b.speedNow = sp.speed * (ambush ? 0.6 : 1);
          if (notices()) { goStalk(); return false; }
          if (b.huntT <= 0) { const q = this.lairPrey(b); if (q) { b.prey = q; b.state = 'hunt'; b.t = 9; } else b.huntT = 1; }
          return false;
        }
        case 'hunt': {
          // it goes after one of its fish (the grouper creeps up slowly; the shark swims fast and wide)
          const q = b.prey; b.t -= dt;
          if (!q || q.o.eaten || b.t <= 0) { b.state = 'patrol'; b.huntT = rnd(sp.huntEvery[0], sp.huntEvery[1]); this.pickBigTarget(b); return false; }
          if (notices()) { goStalk(); return false; }
          b.tx = q.o.x; b.ty = q.o.y; b.speedNow = sp.speed * (ambush ? 1.3 : 1.6);
          const m = mouth();
          if (Math.hypot(q.o.x - m.x, q.o.y - m.y) < sp.strike.range) this.startStrike(b);
          return false;
        }
        case 'strike': {
          b.t -= dt; move();
          this.swim(o, dt, b.face * Math.max(Math.abs(b.vx), 30), b.vy, sp.strike.speed, 0.9); this.hunterGlow(b, dt);
          if (Math.random() < dt * 40) this.trail.emitParticleAt(o.x - f() * sp.size * 0.4, o.y, 1);
          const q = b.prey, m = mouth();
          if (q && !q.o.eaten && Math.hypot(q.o.x - m.x, q.o.y - m.y) < q.o.r + sp.size * 0.18) { this.bossEats(b, q); b.state = 'busy'; b.t = sp.busy; }
          else if (b.t <= 0) { b.state = 'busy'; b.t = sp.busy * 0.6; } // it missed, and gets its breath back
          return true;
        }
        case 'busy': {
          // swallowing: the grouper stays still; the shark glides on, slowing down. Its tail is open.
          b.t -= dt;
          const k = Math.pow(ambush ? 0.004 : 0.15, dt); b.vx *= k; b.vy *= k; move();
          this.swim(o, dt, f() * Math.max(Math.abs(b.vx), 14), b.vy, sp.speed * 1.6, ambush ? 0.25 : 0.5);
          this.hunterGlow(b, dt);
          if (b.t <= 0) { b.state = 'patrol'; b.huntT = rnd(sp.huntEvery[0], sp.huntEvery[1]); this.pickBigTarget(b); }
          return true;
        }
        case 'stalk': {
          b.tx = clamp(p.x, L.x0, L.x1); b.ty = clamp(p.y, L.y0, L.y1);
          b.speedNow = Math.min(sp.speed * 2.4, this.maxSpeed() * 0.8);
          if (safe || !fight) { b.state = 'patrol'; b.cd = 1.5; return false; }
          if (dP < (ambush ? 400 : 560) && b.cd <= 0) { b.state = 'windup'; b.t = sp.windup || B.windup; b.locked = false; b.lock = { x: p.x, y: p.y }; A.sfx.warn(); this.G.bus.emit('boss-windup', b.id); }
          return false;
        }
        case 'windup': {
          // it stops, faces you and shakes: get ready to swim away
          b.t -= dt;
          b.vx *= Math.pow(0.02, dt); b.vy *= Math.pow(0.02, dt);
          const face = p.x > o.x ? 1 : -1;
          this.swim(o, dt, face * 30, 0, sp.speed * 1.6, 0.4);
          o.x += Math.sin(this.t * 70) * 2.2; o.y += Math.cos(this.t * 55) * 1.2;
          this.hunterGlow(b, dt);
          // its ring follows you, aimed where you will be when it gets there; lockAt seconds before the lunge it
          // stops and turns solid: that is the moment to change direction
          if (!b.locked) {
            const m = mouth(), lead = Math.max(0, b.t) + Math.hypot(p.x - m.x, p.y - m.y) / sp.lunge;
            const lx = p.vx * lead, ly = p.vy * lead, ll = Math.hypot(lx, ly), cap = ll > 420 ? 420 / ll : 1;
            b.lock = { x: clamp(p.x + lx * cap, b.lim.x0, b.lim.x1), y: clamp(p.y + ly * cap, b.lim.y0, b.lim.y1) };
            if (b.t <= B.lockAt) { b.locked = true; this.G.bus.emit('boss-lock', b.id); }
          }
          if (b.t <= 0) {
            // it turns to the ring and rushes so that its MOUTH reaches it, then stops a little past it
            const fx = Math.sign(b.lock.x - o.x) || o.sw.dir || 1, ax = b.lock.x - fx * sp.size * 0.4;
            const dx = ax - o.x, dy = b.lock.y - o.y, d = Math.hypot(dx, dy) || 1;
            b.face = fx; b.dir = { x: dx / d, y: dy / d }; b.state = 'lunge'; b.t = Math.min(B.lunge * (ambush ? 1 : 1.4), (d + B.overshoot) / sp.lunge);
            if (!this.s.settings.calm) this.cameras.main.shake(120, 0.0025);
            A.sfx.whoosh();
          }
          return true;
        }
        case 'lunge': {
          b.t -= dt;
          b.vx = b.dir.x * sp.lunge; b.vy = b.dir.y * sp.lunge; move();
          this.swim(o, dt, b.face * Math.max(Math.abs(b.vx), 30), b.vy, sp.lunge, 0.9);
          this.hunterGlow(b, dt);
          if (Math.random() < dt * 40) this.trail.emitParticleAt(o.x - b.face * sp.size * 0.4, o.y, 1);
          if (b.t <= 0) { b.state = 'dizzy'; b.t = B.dizzy; A.sfx.escape(); this.G.bus.emit('boss-miss', { id: b.id }); }
          return true;
        }
        case 'dizzy': {
          // it missed you: a moment of spinning stars, then it gets hungry and goes for one of its fish (a chance
          // at its tail). The shark stops feeling you for a few seconds.
          b.t -= dt;
          b.speedNow = sp.speed * 0.3;
          if (Math.random() < dt * 8) this.sparks.emitParticleAt(o.x + rnd(-40, 40), o.y - sp.size * 0.3, 1);
          if (b.t <= 0) { b.state = 'patrol'; b.cd = S ? 3 : 0.6; b.huntT = Math.min(b.huntT, 0.6); }
          return false;
        }
        case 'hurt': {
          // the shark, hit on the tail: it thrashes forward and spins stars; soon after, it comes for you
          b.t -= dt;
          const k = Math.pow(0.05, dt); b.vx *= k; b.vy *= k; move();
          this.swim(o, dt, f() * Math.max(Math.abs(b.vx), 14), b.vy, sp.speed * 1.6, 0.6);
          this.hunterGlow(b, dt);
          if (Math.random() < dt * 10) this.sparks.emitParticleAt(o.x + rnd(-40, 40), o.y - sp.size * 0.3, 1);
          if (b.t <= 0) { b.state = 'patrol'; b.attackT = Math.min(b.attackT, 2.5); b.huntT = rnd(sp.huntEvery[0], sp.huntEvery[1]); }
          return true;
        }
        default: b.state = 'patrol'; return false;
      }
    }
    bossCatch(b) {
      b.state = 'patrol'; b.cd = 5; b.feel = 0; this.boss = null;
      this.bossEmit(b, false);
      this.caughtBy(b);
    }
    // the nearest of the boss's own fish
    lairPrey(b) {
      let best = null, bd = Infinity;
      for (const q of this.bigs) {
        if (q.home.lair !== b.id || q.o.eaten || q.o.alpha < 0.6) continue;
        const d = Math.hypot(q.o.x - b.o.x, q.o.y - b.o.y);
        if (d < bd) { bd = d; best = q; }
      }
      return best;
    }
    startStrike(b) {
      const q = b.prey, sp = b.spec, o = b.o, f = Math.sign(q.o.x - o.x) || o.sw.dir || 1;
      const tx = q.o.x + (q.vx || 0) * 0.25, ty = q.o.y + (q.vy || 0) * 0.25;
      const mx = o.x + f * sp.size * 0.4, dx = tx - mx, dy = ty - o.y, d = Math.hypot(dx, dy) || 1;
      b.vx = dx / d * sp.strike.speed; b.vy = dy / d * sp.strike.speed;
      b.face = f; b.state = 'strike'; b.t = sp.strike.time;
      if (this.boss === b) A.sfx.whoosh();
    }
    bossEats(b, q) {
      const o = q.o;
      o.eaten = true;
      if (o.gl) { o.gl.destroy(); o.gl = null; }
      this.foods = this.foods.filter(f => f !== o);
      const m = { x: b.o.x + (b.o.sw.dir || 1) * b.spec.size * 0.4, y: b.o.y };
      this.tweens.add({ targets: o, x: m.x, y: m.y, alpha: 0, duration: 200, onComplete: () => o.destroy() });
      this.trail.explode(12, m.x, m.y);
      if (this.boss === b) A.sfx.chomp();
    }
    // where its tail is: the back end of its body
    tailPoint(b) { const o = b.o, f = o.sw.dir || 1; return { x: o.x - f * b.spec.size * 0.42, y: o.y }; }
    backPoint(b) { return this.tailPoint(b); } // its old name (the test suite still asks for it)
    tailHit(b) {
      const p = this.player, o = b.o, sp = b.spec, f = o.sw.dir || 1, tp = this.tailPoint(b);
      if ((p.x - o.x) * f > -sp.size * 0.12) return false; // only from behind
      if (Math.hypot(p.x - tp.x, p.y - tp.y) > p.mv.size * 0.35 + E.boss.tailPad) return false;
      b.hits++; b.tailCd = E.boss.tailCd; b.open = false;
      const pl = b.area; if (pl) { pl.bossHits = pl.bossHits || {}; pl.bossHits[b.id] = b.hits; }
      this.s.life.bossHits = (this.s.life.bossHits || 0) + 1;
      this.sparks.explode(26, tp.x, tp.y); A.sfx.chomp();
      if (sp.boom) {
        // the grouper booms: the sound pushes you away, and it carries on swallowing
        b.boomT = sp.boom.time; b.boomAt = { x: o.x, y: o.y };
        const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1;
        if (d < sp.boom.r) { p.vx = dx / d * sp.boom.push; p.vy = dy / d * sp.boom.push * 0.6; p.squash = 1; this.pushT = sp.boom.time; }
        A.sfx.boom();
        if (!this.s.settings.calm) this.cameras.main.shake(220, 0.005);
      } else {
        // the shark thrashes: it is knocked forward, and stays alert to your movement for a while
        b.state = 'hurt'; b.t = E.boss.hurt; b.vx = f * E.boss.knock * 3; b.vy = 0;
        if (sp.sense) b.alert = sp.sense.alert;
        p.vx = -f * 280; p.vy = -60; p.squash = 1;
        if (!this.s.settings.calm) this.cameras.main.shake(140, 0.003);
      }
      const at = this.worldToScreen(tp.x, tp.y);
      this.G.bus.emit('boss-hit', { id: b.id, hits: b.hits, hp: sp.hp, boom: !!sp.boom, cd: E.boss.tailCd, sx: at.x, sy: at.y });
      if (b.hits >= sp.hp) this.bossBeaten(b);
      else this.bossEmit(b, true);
      return true;
    }
    bossEmit(b, on) { this.G.bus.emit('boss', { id: b.id, hits: b.hits || 0, hp: b.spec.hp, on, open: !!b.open, style: b.spec.style }); }
    // the spot a boss is about to lunge at (a ring that follows you while it shakes, solid once it stops; the
    // shark also shows its line); its tail: gold while you can hit it, a ring filling up while it rests; the
    // grouper's boom spreading out; and ripples round you while the shark feels you moving
    drawBossMarks() {
      const g = this.bossMark;
      g.clear();
      const b = this.boss;
      if (!b || b.gone) return;
      const o = b.o, sp = b.spec, p = this.player;
      if (b.state === 'windup' && b.lock) {
        const k = 1 - b.t / (sp.windup || E.boss.windup), r = 120 - 50 * k, at = b.lock;
        if (sp.style === 'charge') { const mx = o.x + (o.sw.dir || 1) * sp.size * 0.4; g.lineStyle(10, 0xe0553a, 0.2 + 0.4 * k).lineBetween(mx, o.y, at.x, at.y); }
        if (b.locked) g.fillStyle(0xe0553a, 0.22).fillCircle(at.x, at.y, r);
        g.lineStyle(10, 0xffffff, 0.55).strokeCircle(at.x, at.y, r);
        g.lineStyle(b.locked ? 9 : 6, 0xe0553a, b.locked ? 0.95 : 0.45 + 0.3 * k).strokeCircle(at.x, at.y, r);
      }
      const tp = this.tailPoint(b);
      if (b.open) {
        const w = (Math.sin(this.t * 10) + 1) / 2, r = 40 + w * 8;
        g.fillStyle(0xffd25a, 0.2 + 0.2 * w).fillCircle(tp.x, tp.y, r);
        g.lineStyle(12, 0x15325c, 0.4).strokeCircle(tp.x, tp.y, r);
        g.lineStyle(7, 0xffd25a, 0.95).strokeCircle(tp.x, tp.y, r);
      } else if (b.tailCd > 0) {
        const k = 1 - b.tailCd / E.boss.tailCd, r = 40;
        g.fillStyle(0x15325c, 0.16).fillCircle(tp.x, tp.y, r);
        g.lineStyle(7, 0xffffff, 0.55).strokeCircle(tp.x, tp.y, r);
        g.lineStyle(7, 0xffd25a, 0.95).beginPath().arc(tp.x, tp.y, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2, false).strokePath();
      }
      if (b.boomT > 0 && b.boomAt && sp.boom) {
        const k = 1 - b.boomT / sp.boom.time;
        g.lineStyle(4 + 14 * (1 - k), 0xfff6e0, 0.85 * (1 - k)).strokeCircle(b.boomAt.x, b.boomAt.y, 80 + (sp.boom.r - 80) * k);
      }
      if (sp.sense && b.feel > 0) {
        const k = Math.min(1, b.feel / sp.sense.notice), w = (this.t * 2) % 1;
        g.lineStyle(5, 0xe0553a, 0.7 * k * (1 - w)).strokeCircle(p.x, p.y, p.mv.size * 0.5 + 30 + 70 * w);
      }
    }
    // beaten: it leaves a treasure chest and swims away; the next boss comes into the arena E.boss.next seconds on
    bossBeaten(b) {
      const res = ST.bossBeaten(this.s, b.id), o = b.o, pl = b.area;
      b.gone = true; b.state = 'gone'; b.open = false; b.danger = 0; this.boss = null;
      if (pl) {
        pl.bossHits = pl.bossHits || {}; pl.bossHits[b.id] = 0; pl.boss = null; pl.nextBossAt = this.t + E.boss.next;
        pl.homes = pl.homes.filter(h => h !== b.home);
      }
      this.dropTreasure(b.id, o.x, o.y, res.coins, res.grow);
      this.sparks.explode(30, o.x, o.y);
      A.sfx.achieve();
      this.tweens.add({ targets: o, alpha: 0, duration: 1400, onComplete: () => this.removeBig(b) });
      const sp = this.worldToScreen(o.x, o.y);
      this.G.bus.emit('boss-beaten', { id: b.id, coins: res.coins, grow: res.grow, next: E.boss.next, sx: sp.x, sy: sp.y });
      this.G.bus.emit('boss', { id: b.id, hits: b.spec.hp, hp: b.spec.hp, on: false, beaten: true });
    }
    removeBig(b) {
      if (!this.bigs.includes(b)) return;
      this.bigs = this.bigs.filter(q => q !== b);
      if (b.glow) b.glow.destroy();
      if (b.spec.role === 'prey') this.killFood(b.o); else b.o.destroy();
    }
    // the hunter lunges and misses: it shoots on past you, and the school flashes apart around you
    missed(b, how) {
      const p = this.player, o = b.o, a = Math.atan2(p.y - o.y, p.x - o.x);
      b.state = 'rest'; b.cd = 5; this.breathT = E.hunt.breather; b.bumpCd = 1.5; // it overshoots you: a moment to swim off
      b.vx = Math.cos(a) * b.spec.chase * 1.3; b.vy = Math.sin(a) * b.spec.chase * 0.5;
      b.tx = clamp(o.x + Math.cos(a) * 900, b.box.x0, b.box.x1); b.ty = clamp(o.y + 220, b.box.y0, b.box.y1);
      if (how === 'school') for (const sc of this.schools) for (const f of sc.fish) {
        const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
        if (d > 1 && d < 260) { f.vx += dx / d * 520; f.vy += dy / d * 520; }
      }
      this.trail.explode(14, p.x, p.y);
      this.escape(b, how);
    }
    caughtBy(b) {
      const p = this.player, s = this.s;
      this.mode = 'cinematic';
      b.state = 'rest'; b.cd = 7; this.pickBigTarget(b, p.x, p.y);
      const lost = ST.caught(s); // the food in your belly; never coins, upgrades or animals
      A.sfx.chomp();
      if (!s.settings.calm) this.cameras.main.shake(160, 0.003);
      this.trail.explode(18, p.x, p.y);
      p.vx = 0; p.vy = 0; this.rising = 0;
      this.tweens.add({
        targets: p, grow: 0.01, duration: 220, ease: 'Back.In',
        onComplete: () => {
          const pl = this.area;
          if (pl) { this.leavePlace(pl); this.cameras.main.setBounds(0, 0, W, H); this.G.bus.emit('place', { id: pl.id, on: false, caught: true }); }
          p.x = this.cove.x + 170; p.y = this.cove.cy - 110; p.airborne = false;
          if (pl) { this.moveTo(p.x, p.y, 1); this.cameras.main.centerOn(p.x, p.y); }
          this.shield = E.shieldSeconds;
          this.tweens.add({ targets: p, grow: 1, duration: 520, ease: 'Back.Out' });
          this.trail.explode(12, p.x, p.y);
          this.time.delayedCall(350, () => { if (this.mode === 'cinematic') this.mode = 'play'; });
        }
      });
      this.G.bus.emit('caught', { by: b.id, animal: b.art || b.id, boss: b.spec.role === 'boss', lost });
    }
    // how: 'swim' (outswam it or jumped), 'school' or 'posts' (it missed you there). The same hunter pays
    // coins at most every escapePayEvery seconds, and any escape at most every escapePayGap seconds, so hiding in
    // one spot cannot be farmed now that many hunters go after each animal.
    escape(b, how) {
      const coins = b.payCd > 0 || (this.payGapT || 0) > 0 ? 0 : (b.spec.escape || 0);
      if (coins) { b.payCd = E.escapePayEvery; this.payGapT = E.escapePayGap; }
      ST.escaped(this.s, coins, how);
      A.sfx.escape();
      const sp = this.worldToScreen(this.player.x, this.player.y - 60);
      this.G.bus.emit('escaped', { by: b.id, animal: b.art || b.id, coins, how, sx: sp.x, sy: sp.y });
    }
    // animals you have seen go into the journal, with their fun fact
    checkSeen(dt) {
      this.seenT -= dt; if (this.seenT > 0) return; this.seenT = 0.5;
      const v = this.cameras.main.worldView, s = this.s;
      const look = this.squids.map(q => ['bobtail-squid', q]).concat(this.bigs.filter(b => !b.away).map(b => [b.art || b.id, b.o]), this.crawlers.map(c => [c.id, c.o]));
      for (const [id, o] of look) {
        if (!o.eaten && o.alpha > 0.5 && v.contains(o.x, o.y) && !s.found.includes(id) && !s.seen.includes(id)) { s.seen.push(id); this.G.bus.emit('seen', id); }
      }
    }

    // ---------------- animals on the bottom: they pinch (C.CRAWLERS) ----------------
    // King crabs walk the Pier's bottom and the floor of the Deep Ocean; lobsters walk the floor of the Kelp
    // Garden and sea urchins sit on it (owner, 2026-12-29: "make like the crabs at the bottom"). Each walks to and
    // fro along its own stretch of the bottom, stopping now and then. Swim into one and it pinches (E.pinch): you
    // are knocked back and drop some food, never coins. The Pier's are made once; a place's when you swim in.
    makeCrawlers(pl) {
      for (const d of C.CRAWLERS[pl ? pl.id : 'pier'] || []) for (let i = 0; i < d.count; i++) this.addCrawler(d, pl, i);
    }
    addCrawler(d, pl, i) {
      // the Pier's bottom, from past the cave and its sign to the far edge; a place's floor, clear of its corners
      const a = pl ? pl.x0 + 0.18 * pl.w : 1050, b = pl ? pl.x1 - 0.18 * pl.w : W - 160, n = d.count, span = (b - a) / n;
      const x0 = a + span * i, x1 = x0 + span, y = pl ? pl.lim.y1 - 40 : CRAWL_Y;
      const faces = (ST.animal(this.s, d.id) || {}).faces || 'left';
      const o = this.add.image(rnd(x0, x1), y, 'a-' + d.id).setDepth(14).setAlpha(0);
      o.setScale(d.size / o.width);
      this.tweens.add({ targets: o, alpha: 1, duration: 600 });
      const c = { id: d.id, o, x: o.x, y, x0: d.speed ? x0 : o.x, x1: d.speed ? x1 : o.x, speed: d.speed, dir: Math.random() < 0.5 ? -1 : 1, faces,
        r: d.size * 0.32, cd: 0, snap: 0, wait: 0, next: rnd(2, 6), ph: rnd(0, 6.28), area: pl ? pl.id : null };
      this.crawlers.push(c);
      return c;
    }
    updateCrawlers(dt) {
      const p = this.player, here = this.area ? this.area.id : null;
      const live = this.mode === 'play' && !this.safeNow() && this.s.settings.hunters !== false && this.s.life.sales >= E.huntersAfterSales;
      for (const c of this.crawlers) {
        c.cd = Math.max(0, c.cd - dt); c.snap = Math.max(0, c.snap - dt * 2.5);
        let walking = false;
        if (c.speed) {
          c.next -= dt;
          if (c.next <= 0) { c.next = rnd(3, 7); if (Math.random() < 0.4) c.dir = -c.dir; else c.wait = rnd(0.6, 1.4); }
          if (c.wait > 0) c.wait -= dt;
          else {
            walking = true;
            c.x += c.dir * c.speed * dt;
            if (c.x < c.x0) { c.x = c.x0; c.dir = 1; } else if (c.x > c.x1) { c.x = c.x1; c.dir = -1; }
          }
        }
        // a little bob as it steps, and a jerk forward as it pinches
        const step = Math.sin(this.t * 10 + c.ph);
        c.o.x = c.x; c.o.y = c.y - (walking ? Math.abs(step) * 4 : 0) - c.snap * 10;
        c.o.rotation = (walking ? step * 0.05 : c.speed ? 0 : Math.sin(this.t * 0.7 + c.ph) * 0.04) - c.snap * 0.18 * c.dir;
        if (c.faces !== 'front') c.o.setFlipX(c.faces === 'left' ? c.dir > 0 : c.dir < 0);
        if (live && c.cd <= 0 && c.area === here && Math.hypot(p.x - c.x, p.y - c.y) < c.r + p.mv.size * 0.3 + E.pinch.pad) this.pinch(c);
      }
    }
    // the pinch: knocked back, up off the bottom, with only a little control for a moment, and some food dropped
    pinch(c) {
      const p = this.player, P = E.pinch;
      let ux = p.x - c.x, uy = Math.min(-Math.abs(p.y - c.y), -40);
      const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
      p.vx = ux * P.push; p.vy = uy * P.push; this.pushT = P.stun;
      c.cd = P.cd; c.snap = 1; c.dir = ux < 0 ? -1 : 1; // it turns to face you as it pinches
      this.shield = Math.max(this.shield, P.shield);
      const lost = ST.pinched(this.s, P.lose);
      A.sfx.chomp();
      if (!this.s.settings.calm) this.cameras.main.shake(120, 0.002);
      this.trail.explode(10, p.x, p.y);
      this.G.bus.emit('pinched', { by: c.id, lost });
    }

    // ---------------- the Deep Treasure, on the floor of the Deep Ocean ----------------
    // A big chest at the very bottom (owner, 2026-12-29: "at the bottom there is a big chest at the bottom"), past
    // all the Deep Ocean's hunters. Shut and glowing when it is full; open, with a countdown, until it fills again
    // (E.deepChest, in seconds of play). Swim into it to open it.
    makeDeepChest(pl) {
      const x = Math.round(pl.x0 + 0.5 * pl.w), y = Math.round(pl.lim.y1 - 190);
      const t = (yy, str, size, o) => txt(this, x, yy, str, size, o).setOrigin(0.5).setDepth(22);
      const dc = this.deepChest = { pl, x, y, ready: null };
      dc.glow = this.add.image(x, y, 'glow').setDepth(20).setTint(0xffd25a).setAlpha(0);
      dc.img = this.add.image(x, y, 'chest-closed').setDepth(22);
      dc.base = 260 / dc.img.width; dc.img.setScale(dc.base);
      dc.label = t(y - 186, 'Deep Treasure', 32, { stroke: '#fff6e0', strokeThickness: 12 });
      dc.timer = t(y - 144, '', 20, { color: '#2c5a8a', stroke: '#fff6e0', strokeThickness: 9 });
    }
    updateDeepChest(dt) {
      const dc = this.deepChest;
      if (!dc || this.area !== dc.pl) return;
      const left = ST.deepChestLeft(this.s), ready = left <= 0, w = Math.sin(this.t * 3);
      if (ready !== dc.ready) { dc.ready = ready; dc.img.setTexture(ready ? 'chest-closed' : 'chest-open'); }
      dc.glow.setScale(ready ? 8 + w * 0.7 : 4.5).setAlpha(ready ? 0.75 + 0.2 * w : 0.25);
      if (ready) dc.img.setScale(dc.base * (1 + 0.035 * w));
      dc.timer.setText(ready ? 'Swim in to open it' : 'Fills again in ' + mmss(left));
      const p = this.player;
      if (ready && this.mode === 'play' && Math.hypot(p.x - dc.x, p.y - dc.y) < 110 + p.mv.size * 0.3) this.openDeepChest();
    }
    openDeepChest() {
      const dc = this.deepChest, res = ST.openDeepChest(this.s);
      if (!res) return;
      dc.ready = false; dc.img.setTexture('chest-open');
      this.tweens.add({ targets: dc.img, scale: dc.base * 1.3, yoyo: true, duration: 260, ease: 'Back.Out' });
      this.sparks.explode(70, dc.x, dc.y - 40);
      A.sfx.achieve();
      const sp = this.worldToScreen(dc.x, dc.y - 60);
      this.G.bus.emit('deep-chest', { coins: res.coins, grow: res.grow, sx: sp.x, sy: sp.y });
    }

    // ---------------- birds and gifts ----------------
    nextBirdIn() { return this.birdT; }
    updateBirds(dt) {
      if (this.mode !== 'play') return;
      // birds fly over the Pier only, so the clock waits while you explore a place
      if (!this.bird && !this.gift && !this.area) {
        this.birdT -= dt;
        if (this.birdT <= 0) this.sendBird();
      }
      const b = this.bird;
      if (b) {
        b.x += b.vx * dt;
        b.img.x = b.x; b.img.y = b.y + Math.sin(this.t * 3) * 14;
        b.img.scaleY = b.base * (1 + Math.sin(this.t * 11) * 0.07); // wingbeat
        b.img.rotation = Math.sin(this.t * 3 + 1) * 0.06;
        if (!b.dropped && Math.abs(b.x - b.dropX) < 20) { b.dropped = true; this.dropGift(b); }
        if (b.x > b.endX) { b.img.destroy(); this.bird = null; }
      }
      const g = this.gift;
      if (g) {
        if (g.state === 'fall') {
          g.vy += 900 * dt; g.img.y += g.vy * dt; g.img.rotation += dt * 4;
          if (g.img.y >= SURFACE + 20) { g.state = 'sink'; this.splash(g.img.x, SURFACE + 30, 1); }
        } else if (g.state === 'sink') {
          g.img.y += 55 * dt; g.img.x += Math.sin(this.t * 1.5) * 20 * dt; g.img.rotation = Math.sin(this.t * 2) * 0.25;
          if (g.img.y >= Math.min(FLOOR - 40, this.reachY(g.img.x) - 30)) { g.state = 'rest'; g.rest = 0; } // stops where you can reach it
        } else {
          g.rest += dt; g.img.rotation = Math.sin(this.t * 2) * 0.12; g.img.y += Math.sin(this.t * 1.6) * 6 * dt;
          if (g.rest > E.giftSinkSeconds) { this.tweens.add({ targets: [g.img, g.glow], alpha: 0, duration: 800, onComplete: () => { g.img.destroy(); g.glow.destroy(); } }); this.gift = null; this.birdT = ST.stats.bird(this.s).every; return; }
        }
        g.glow.setPosition(g.img.x, g.img.y).setScale(2.6 + Math.sin(this.t * 4) * 0.3);
        const p = this.player;
        if (g.state !== 'fall' && !this.area && Math.hypot(p.x - g.img.x, p.y - g.img.y) < p.mv.size * 0.55 + 40) this.collectGift();
      }
    }
    sendBird() {
      const p = this.player, cam = this.cameras.main.worldView;
      const id = this.birdCount % 3 === 2 ? 'peruvian-pelican' : 'california-gull';
      const img = this.add.image(cam.x - 200, SURFACE - 200, 'a-' + id).setDepth(50);
      const base = (id === 'california-gull' ? 170 : 210) / img.width;
      img.setScale(base); // both Pier birds are painted facing right, the way they fly
      const dropX = clamp(p.x + p.dir * 260, 200, W - 200);
      this.bird = { img, id, x: cam.x - 200, y: SURFACE - 190, vx: 330, base, dropX: Math.max(dropX, cam.x + 60), dropped: false, endX: cam.x + cam.width + 400 };
      this.birdCount++;
      A.sfx.bird();
      this.G.bus.emit('bird', id);
    }
    dropGift(b) {
      const img = this.add.image(b.x, b.y + 40, 'coin').setDepth(24);
      img.setScale(64 / img.width);
      const glow = this.add.image(b.x, b.y, 'glow').setDepth(23).setTint(0xffd25a).setAlpha(0.8);
      this.gift = { img, glow, vy: 0, state: 'fall', from: b.id };
    }
    collectGift() {
      const g = this.gift; this.gift = null;
      const bonus = ST.stats.bird(this.s).coins;
      ST.addCoins(this.s, bonus);
      this.s.life.gifts++;
      A.sfx.gift();
      this.sparks.explode(24, g.img.x, g.img.y);
      const sp = this.worldToScreen(g.img.x, g.img.y);
      g.img.destroy(); g.glow.destroy();
      this.birdT = ST.stats.bird(this.s).every;
      this.G.bus.emit('gift', { coins: bonus, from: g.from, sx: sp.x, sy: sp.y });
    }

    // ---------------- discovering a new animal ----------------
    // growth points (not pieces of food) since 2026-12-28: see ECONOMY.discover
    checkDiscovery() {
      if (this.mode !== 'play') return;
      const nd = ST.nextDiscovery(this.s);
      if (nd && nd.left <= 0) this.becomeAnimal(nd.id, true);
    }
    becomeAnimal(id, isNew) {
      const p = this.player, again = isNew && this.s.found.includes(id); // met on an earlier Ocean Cycle
      if (isNew) ST.discover(this.s, id); else if (!ST.switchTo(this.s, id)) return;
      this.mode = 'cinematic';
      const cam = this.cameras.main, z = this.baseZoom || cam.zoom;
      if (!this.s.settings.calm) cam.zoomTo(z * 1.3, 700, 'Sine.easeInOut', true);
      if (isNew) A.sfx.discover(); else A.sfx.open();
      this.sparks.explode(isNew ? 40 : 16, p.x, p.y);
      this.tweens.add({
        targets: p.rope, scaleY: 0.01, duration: 320, ease: 'Back.In',
        onComplete: () => {
          const np = this.makePlayer(id, p.x, p.y);
          np.grow = 0.01;
          this.cameras.main.startFollow(np.rope, false, 0.085, 0.085);
          this.tweens.add({ targets: np, grow: 1, duration: 650, ease: 'Back.Out' });
          this.sparks.explode(isNew ? 30 : 12, np.x, np.y);
          this.time.delayedCall(isNew ? 750 : 350, () => {
            // force: Phaser ignores a new zoom while one is still running, and the zoom in (700 ms) is still
            // running when a switch gets here (670 ms), so the new animal used to stay zoomed in
            if (!this.s.settings.calm) cam.zoomTo(this.baseZoom || z, 600, 'Sine.easeInOut', true, (c, k) => { if (k === 1) c.setZoom(this.baseZoom || z); });
            // play resumes when the new-animal card is closed, so two discoveries can never overlap
            if (isNew) this.G.bus.emit('discovered', id, () => { this.mode = 'play'; }, again);
            else { this.mode = 'play'; this.G.bus.emit('switched', id); }
          });
        }
      });
    }

    // A new Ocean Cycle has started (ST.startCycle): you are a Mullet again, back at Critter Cove
    newCycle() {
      if (this.area) { this.leavePlace(this.area); this.cameras.main.setBounds(0, 0, W, H); }
      this.mode = 'cinematic';
      const np = this.makePlayer(this.s.animal, this.cove.x + 170, this.cove.cy - 110);
      this.moveTo(np.x, np.y, 1);
      const cam = this.cameras.main;
      cam.startFollow(np.rope, false, 0.085, 0.085); cam.centerOn(np.x, np.y);
      np.grow = 0.01; this.tweens.add({ targets: np, grow: 1, duration: 700, ease: 'Back.Out' });
      this.sparks.explode(50, np.x, np.y); A.sfx.discover();
      this.shield = E.shieldSeconds;
      this.time.delayedCall(800, () => { if (this.mode === 'cinematic') this.mode = 'play'; });
    }

    // ---------------- hints ----------------
    updateHint() {
      this.hintRing.clear();
      if (this.mode !== 'play' || this.s.life.food > 0) return;
      // until the first gulp, ring the closest food this animal can eat
      const p = this.player;
      let best = null, bd = 1e9;
      for (const f of this.foods) { if (f.eaten || f.noEat || !this.edible[f.kind]) continue; const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < bd) { bd = d; best = f; } }
      if (!best) return;
      const k = (Math.sin(this.t * 5) + 1) / 2;
      this.hintRing.lineStyle(5, 0xffd25a, 0.5 + 0.5 * k).strokeCircle(best.x, best.y, 26 + k * 10);
    }

    // ---------------- loop ----------------
    setZoom(z) { this.baseZoom = z; if (this.mode !== 'cinematic') this.cameras.main.setZoom(z); if (this.mode === 'title') this.titleView(); }
    update(time, deltaMs) {
      const dt = Math.min(deltaMs / 1000, 0.05);
      this.t += dt;
      if (this.mode === 'play') this.s.life.played += dt;
      if (this.mode === 'play') ST.tickBoosts(this.s, dt); // boosts run in play time only
      this.updatePlayer(dt);
      this.updateZone();
      this.updateFood(dt);
      this.updateSchools(dt);
      this.updateSquid(dt);
      this.updateShelter(dt);
      this.updateBigFish(dt);
      this.updateCrawlers(dt);
      this.updateGlows();
      this.updateEating(dt);
      this.updateTrade(dt);
      this.updateAbility(dt);
      this.updateBirds(dt);
      this.updateCove(dt);
      this.updateHub(dt);
      this.updateGates();
      this.updateRace(dt);
      this.updateHidden(dt);
      this.updateDeepChest(dt);
      this.updatePlaces(dt);
      this.updateHint();
      this.checkSeen(dt);
      this.checkDiscovery();
      // the title stays a still picture: one frame to set everything in place, then the world waits for Play
      if (this.mode === 'title' && !this.frozen) { this.frozen = true; this.scene.pause(); }
    }

    // for the edge arrows and the test suite
    targets() {
      const out = {};
      if (this.area) {
        out.cove = { x: this.area.exit.x, y: this.area.exit.y }; // in a place, the way back to the Pier and its cove
        const r = this.area.race, t = this.treasures.find(q => q.area === this.area.id);
        if (r && r.state === 'run') out.ring = r.rings[r.i];
        const dc = this.deepChest;
        if (t) out.treasure = { x: t.x, y: t.y };
        else if (dc && dc.pl === this.area && dc.ready) out.treasure = { x: dc.x, y: dc.y }; // the Deep Treasure, far below
        return out;
      }
      out.cove = { x: this.cove.x, y: this.cove.cy };
      if (this.gift && this.gift.state !== 'fall') out.gift = { x: this.gift.img.x, y: this.gift.img.y };
      if (this.chest.ready) out.chest = { x: this.chest.x, y: this.chest.y };
      const t = this.treasures.find(q => !q.area);
      if (t) out.treasure = { x: t.x, y: t.y };
      // the place one of the crab's tasks asks you to swim to
      const tk = (this.s.tasks || []).find(k => k.id === 'explore');
      const pl = tk && PLACES.find(q => q.id === tk.place);
      if (pl && ST.placeOpen(this.s, pl.id, this.player.id, true)) out.place = { x: pl.gate.x, y: pl.gate.y, art: pl.def.art };
      return out;
    }
  }

  window.GULP_PIER = { PierScene, W, H, SURFACE, CEIL, FLOOR, COVE, BOARD, CHEST, HUB, PILING, WATER, PLACES, CAVE, CRAWL_Y, atDepth };
})();
