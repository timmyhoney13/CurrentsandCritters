/* Food and effect sprites, drawn once at start into textures.
   They are gameplay objects (things to eat, bubbles, sparkles, chests, arrows), never scenery painted over the art.
   Outlines use the game's navy so food reads clearly on the bright water. The little cave (the way into the Deep
   Ocean) and the Deep Ocean's fade are cut from the Deep Ocean's own painting. */
(function () {
  'use strict';
  const NAVY = '#15325c';

  function canvasTex(scene, key, w, h, draw) {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h);
    const g = t.getContext();
    g.lineJoin = 'round'; g.lineCap = 'round';
    draw(g, w, h);
    t.refresh();
  }
  const css = n => '#' + n.toString(16).padStart(6, '0');

  function make(scene) {
    const F = window.GULP_CONFIG.FOOD;

    // soft round glow, tinted per use
    canvasTex(scene, 'glow', 64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    });

    // plankton: a glowing bead of food with a soft halo
    canvasTex(scene, 'food-plankton', 48, 48, (g) => {
      const halo = g.createRadialGradient(24, 24, 4, 24, 24, 24);
      halo.addColorStop(0, 'rgba(255,255,210,.95)'); halo.addColorStop(0.45, 'rgba(255,250,170,.45)'); halo.addColorStop(1, 'rgba(255,250,170,0)');
      g.fillStyle = halo; g.fillRect(0, 0, 48, 48);
      const body = g.createRadialGradient(21, 21, 1, 24, 24, 8);
      body.addColorStop(0, '#ffffff'); body.addColorStop(0.5, '#f4ffb8'); body.addColorStop(1, css(F.plankton.color));
      g.fillStyle = body; g.strokeStyle = 'rgba(21,50,92,.55)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(24, 24, 8, 7, 0.5, 0, Math.PI * 2); g.fill(); g.stroke();
    });

    // algae: three soft blades growing from a base (origin at the bottom)
    canvasTex(scene, 'food-algae', 64, 64, (g) => {
      const blades = [[-12, -40, -18], [0, -52, 4], [12, -38, 18]];
      for (const [dx, top, lean] of blades) {
        g.fillStyle = css(F.algae.color); g.strokeStyle = NAVY; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(32 + dx - 5, 62);
        g.quadraticCurveTo(32 + dx - 9 + lean * 0.3, 62 + top * 0.55, 32 + dx + lean * 0.6, 62 + top);
        g.quadraticCurveTo(32 + dx + 9 + lean * 0.3, 62 + top * 0.55, 32 + dx + 5, 62);
        g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(32 + dx, 58); g.quadraticCurveTo(32 + dx + lean * 0.2, 62 + top * 0.5, 32 + dx + lean * 0.45, 62 + top * 0.8); g.stroke();
      }
    });

    // seafloor bits: a few tan flakes
    canvasTex(scene, 'food-detritus', 48, 48, (g) => {
      const flakes = [[18, 22, 7, 0.4], [29, 18, 6, -0.6], [27, 30, 8, 0.9], [16, 32, 5, -0.2]];
      for (const [x, y, r, a] of flakes) {
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = css(F.detritus.color); g.strokeStyle = NAVY; g.lineWidth = 2;
        g.beginPath(); g.ellipse(0, 0, r, r * 0.62, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.restore();
      }
    });

    // small fish and squid are the game's own Sardine and Bobtail Squid paintings now (see pier.js)

    canvasTex(scene, 'bubble', 32, 32, (g) => {
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2.5; g.fillStyle = 'rgba(255,255,255,.18)';
      g.beginPath(); g.arc(16, 16, 12, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(11, 11, 3.2, 0, Math.PI * 2); g.fill();
    });

    // four-point sparkle in the game's gold
    canvasTex(scene, 'spark', 32, 32, (g) => {
      g.fillStyle = '#ffd25a'; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(16, 1); g.quadraticCurveTo(18, 14, 31, 16); g.quadraticCurveTo(18, 18, 16, 31); g.quadraticCurveTo(14, 18, 1, 16); g.quadraticCurveTo(14, 14, 16, 1); g.fill(); g.stroke();
    });

    // spray droplet for splashes
    canvasTex(scene, 'drop', 16, 16, (g) => {
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(8, 8, 6, 0, Math.PI * 2); g.fill();
    });

    // edge arrow pointing right, navy with a cream rim
    // a Ring Race ring, for the edge arrow that points to the next ring
    canvasTex(scene, 'ring', 64, 64, (g) => {
      g.lineWidth = 12; g.strokeStyle = '#15325c'; g.beginPath(); g.arc(32, 32, 22, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 7; g.strokeStyle = '#ffd25a'; g.beginPath(); g.arc(32, 32, 22, 0, Math.PI * 2); g.stroke();
    });
    canvasTex(scene, 'arrow', 64, 64, (g) => {
      g.fillStyle = '#15325c'; g.strokeStyle = '#fff6e0'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(58, 32); g.lineTo(16, 8); g.lineTo(24, 32); g.lineTo(16, 56); g.closePath(); g.stroke(); g.fill();
    });

    // the treasure chest (the daily chest at the hub, and the chest a boss leaves behind): a gameplay object
    // you swim into, so it is drawn like the food, in the game's navy line style with Critter Coin gold.
    // The game has no chest painting to use instead.
    const WOOD = '#d08a48', WOOD_DK = '#a8662f', GOLD = '#ffd25a', GOLD_DK = '#c89320';
    function chestBody(g) {
      g.lineWidth = 6; g.strokeStyle = NAVY;
      g.fillStyle = WOOD; rr(g, 22, 70, 156, 76, 14); g.fill(); g.stroke();
      g.strokeStyle = WOOD_DK; g.lineWidth = 3;
      for (const y of [95, 120]) { g.beginPath(); g.moveTo(30, y); g.lineTo(170, y); g.stroke(); }
      g.fillStyle = GOLD; g.strokeStyle = NAVY; g.lineWidth = 4;
      for (const x of [44, 140]) { g.fillRect(x, 70, 16, 76); g.strokeRect(x, 70, 16, 76); }
    }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    canvasTex(scene, 'chest-closed', 200, 160, (g) => {
      chestBody(g);
      // the domed lid
      g.fillStyle = WOOD; g.strokeStyle = NAVY; g.lineWidth = 6;
      g.beginPath(); g.moveTo(18, 74); g.lineTo(18, 46); g.quadraticCurveTo(100, 2, 182, 46); g.lineTo(182, 74); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = GOLD; g.lineWidth = 4;
      for (const x of [44, 140]) { g.beginPath(); g.moveTo(x, 74); g.lineTo(x, 32 - (x > 100 ? -2 : 0)); g.lineTo(x + 16, 29); g.lineTo(x + 16, 74); g.closePath(); g.fill(); g.stroke(); }
      // the lock
      g.fillStyle = GOLD; rr(g, 84, 60, 32, 36, 8); g.fill(); g.stroke();
      g.fillStyle = NAVY; g.beginPath(); g.arc(100, 74, 5, 0, Math.PI * 2); g.fill(); g.fillRect(98, 76, 4, 11);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(40, 44); g.quadraticCurveTo(70, 26, 96, 22); g.stroke();
    });
    canvasTex(scene, 'chest-open', 200, 160, (g) => {
      // the lid tipped back, then the coins inside, then the front of the chest
      g.fillStyle = WOOD_DK; g.strokeStyle = NAVY; g.lineWidth = 6;
      g.beginPath(); g.moveTo(24, 72); g.lineTo(34, 18); g.quadraticCurveTo(100, -4, 166, 18); g.lineTo(176, 72); g.closePath(); g.fill(); g.stroke();
      const shine = g.createRadialGradient(100, 70, 4, 100, 70, 70);
      shine.addColorStop(0, 'rgba(255,246,200,1)'); shine.addColorStop(1, 'rgba(255,210,90,0)');
      g.fillStyle = shine; g.fillRect(20, 10, 160, 80);
      g.lineWidth = 3;
      for (const [x, y] of [[64, 70], [86, 64], [108, 66], [130, 70], [76, 76], [118, 76], [97, 74]]) {
        g.fillStyle = GOLD; g.strokeStyle = GOLD_DK; g.beginPath(); g.ellipse(x, y, 13, 9, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      chestBody(g);
    });

    // The Deep Ocean is far deeper than its painting (owner, 2026-12-29: "make the deep ocean wayy farther down"):
    // pier.js repeats the plain open water from the middle of the painting's top down the abyss, and the painting
    // itself sits at the bottom. This is that painting with its top third fading in from clear, so the repeated
    // water runs into it without a seam. The same painting, nothing added.
    const deep = scene.textures.exists('deep-ocean') && scene.textures.get('deep-ocean').getSourceImage();
    if (!deep) return;
    canvasTex(scene, 'deep-ocean-fade', deep.width, deep.height, (g, w, h) => {
      g.drawImage(deep, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      const fade = g.createLinearGradient(0, 0, 0, h);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.32, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = fade; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });
    // The little cave in the Pier's bottom-left corner, the way down to the Deep Ocean (owner, 2026-12-29: "there
    // is a whole to go into the deep ocean at the bottom in the corner make there a little cave"). An arch-shaped
    // opening with the Deep Ocean's own painting seen through it (its corals and rocks), its mouth in shadow, and
    // a rim in the game's navy line like the chests and arrows. The game has no cave painting; the inside is the
    // real art. Its bottom edge sits on the bottom of the world, so the rim is an arch with no line along the floor.
    canvasTex(scene, 'cave', 440, 320, (g, w, h) => {
      const cx = w / 2, rx = w / 2 - 26, ry = h - 30, base = h;
      const arch = () => { g.beginPath(); g.moveTo(cx - rx, base); g.ellipse(cx, base, rx, ry, 0, Math.PI, Math.PI * 2); };
      g.save();
      arch(); g.closePath(); g.clip();
      // the bottom-left of the Deep Ocean painting fills the opening, keeping its shape
      const sx = 0, sy = deep.height * 0.4, sw = deep.width * 0.52, sh = deep.height * 0.6, k = Math.max(w / sw, h / sh);
      g.drawImage(deep, sx, sy, sw, sh, cx - sw * k / 2, h - sh * k, sw * k, sh * k);
      // the mouth is in shadow, darkest in the middle, so it reads as a way in
      const dark = g.createRadialGradient(cx, base - ry * 0.4, 10, cx, base - ry * 0.4, rx);
      dark.addColorStop(0, 'rgba(6,4,34,.78)'); dark.addColorStop(0.55, 'rgba(6,4,34,.42)'); dark.addColorStop(1, 'rgba(6,4,34,.05)');
      g.fillStyle = dark; g.fillRect(0, 0, w, h);
      g.restore();
      arch(); g.lineWidth = 24; g.strokeStyle = NAVY; g.stroke();
      arch(); g.lineWidth = 15; g.strokeStyle = '#4b55b8'; g.stroke();
      arch(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke();
    });
  }

  window.GULP_TEXTURES = { make };
})();
