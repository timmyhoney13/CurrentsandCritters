/* Screen-space effects drawn above the world: coins flying into the coin counter, and arrows at the screen
   edge that point to Critter Cove (or, in a place, the way back), a bird's gift, the chests, the place a crab's
   task asks for, and the next ring in a Ring Race. */
(function () {
  'use strict';
  const A = window.GULP_AUDIO;

  class FxScene extends Phaser.Scene {
    constructor() { super('fx'); }
    create() {
      this.G = window.Gulp;
      this.arrows = {};
      // while a bird flies by above the screen, its picture glides along the top edge
      this.birdPeek = this.add.container(0, 0).setVisible(false);
      this.birdPeekImg = this.add.image(0, 0, 'a-california-gull');
      this.birdPeek.add([this.add.image(0, 0, 'glow').setAlpha(0.9), this.birdPeekImg]);
      const ICON = { cove: 'a-hermit-crab', gift: 'coin', chest: 'chest-closed', treasure: 'chest-closed', place: 'coral-reef', ring: 'ring' };
      for (const key of Object.keys(ICON)) {
        const c = this.add.container(0, 0).setVisible(false);
        const ring = this.add.image(0, 0, 'glow').setTint(key === 'cove' ? 0xffffff : 0xffd25a).setAlpha(0.9);
        const icon = this.add.image(0, 0, ICON[key]);
        const arrow = this.add.image(0, 0, 'arrow');
        c.add([ring, icon, arrow]);
        this.arrows[key] = { c, ring, icon, arrow };
      }
    }
    dpr() { return this.G.dpr; }

    // Coins pop out at (sx, sy) in game pixels and fly to the counter, which counts up as each lands.
    flyCoins(sx, sy, total) {
      const G = this.G, d = this.dpr();
      const n = Math.max(1, Math.min(14, Math.round(Math.sqrt(total) * 2)));
      let landed = 0, left = total;
      const per = Math.floor(total / n);
      G.pendingCoins += total;
      for (let i = 0; i < n; i++) {
        const coin = this.add.image(sx, sy, 'coin').setScale((34 * d) / 256).setDepth(10);
        const ang = Math.random() * Math.PI * 2, r = (40 + Math.random() * 50) * d;
        this.tweens.add({
          targets: coin, x: sx + Math.cos(ang) * r, y: sy + Math.sin(ang) * r * 0.7, duration: 260, ease: 'Quad.Out', delay: i * 40,
          onComplete: () => {
            const to = G.hud.coinTarget();
            this.tweens.add({
              targets: coin, x: to.x * d, y: to.y * d, scale: (22 * d) / 256, duration: 520 + i * 25, ease: 'Cubic.In',
              onComplete: () => {
                coin.destroy();
                landed++;
                const share = landed === n ? left : per; left -= share;
                G.pendingCoins = Math.max(0, G.pendingCoins - share);
                A.sfx.coin(landed);
                G.hud.bumpCoins();
              }
            });
          }
        });
      }
    }

    update() {
      const pier = this.scene.get('pier');
      if (!pier || !pier.player || !pier.cameras) return;
      const cam = pier.cameras.main, d = this.dpr(), s = this.G.state;
      const t = pier.targets();
      const show = {
        cove: pier.mode === 'play' && (window.GULP_STATE.full(s) || (s.used > 0 && s.life.sales === 0)) ? t.cove : null,
        gift: pier.mode === 'play' ? t.gift : null,
        // today's chest, once the player has made a first trade (the first minute is about gulping)
        chest: pier.mode === 'play' && s.life.sales > 0 && !window.GULP_STATE.full(s) ? t.chest : null,
        treasure: pier.mode === 'play' ? t.treasure : null,
        place: pier.mode === 'play' && !window.GULP_STATE.full(s) ? t.place : null,
        ring: pier.mode === 'play' ? t.ring : null
      };
      const W = this.scale.width, H = this.scale.height;
      const top = this.G.hud.safeTop() * d, pad = 46 * d;
      const b = pier.bird;
      if (b) {
        const bx = (b.img.x - cam.worldView.x) * cam.zoom, by = (b.img.y - cam.worldView.y) * cam.zoom;
        const off = by < top + 40 * d;
        this.birdPeek.setVisible(off && bx > -60 * d && bx < W + 60 * d);
        if (off) {
          if (this.birdPeekImg.texture.key !== 'a-' + b.id) this.birdPeekImg.setTexture('a-' + b.id);
          this.birdPeekImg.setScale(92 * d / this.birdPeekImg.width, 92 * d / this.birdPeekImg.width * (1 + Math.sin(pier.t * 11) * 0.07));
          this.birdPeek.list[0].setScale(2.6 * d);
          // below the HUD row and the toasts, so nothing on screen covers it
          this.birdPeek.setPosition(bx, top + 130 * d + Math.sin(pier.t * 3) * 8 * d);
        }
      } else this.birdPeek.setVisible(false);
      for (const key of Object.keys(this.arrows)) {
        const a = this.arrows[key], target = show[key];
        if (!target) { a.c.setVisible(false); continue; }
        const sx = (target.x - cam.worldView.x) * cam.zoom, sy = (target.y - cam.worldView.y) * cam.zoom;
        const inside = sx > pad && sx < W - pad && sy > top + pad && sy < H - pad;
        if (inside) { a.c.setVisible(false); continue; }
        const cx = W / 2, cy = H / 2, ang = Math.atan2(sy - cy, sx - cx);
        // put the marker where the line to the target leaves the screen
        const ex = Math.cos(ang), ey = Math.sin(ang);
        const kx = ex ? ((ex > 0 ? W - pad : pad) - cx) / ex : Infinity;
        const ky = ey ? ((ey > 0 ? H - pad : top + pad) - cy) / ey : Infinity;
        const k = Math.min(kx, ky);
        const bob = Math.sin(pier.t * 6) * 5 * d;
        a.c.setVisible(true).setPosition(cx + ex * (k - bob), cy + ey * (k - bob));
        a.ring.setScale(1.7 * d);
        if (key === 'place' && target.art && a.icon.texture.key !== target.art) a.icon.setTexture(target.art);
        if (key === 'place') a.icon.setScale(64 * d / a.icon.width, 40 * d / a.icon.height); // a little picture of the place
        else a.icon.setScale((key === 'gift' ? 40 : key === 'cove' ? 52 : key === 'ring' ? 46 : 58) * d / a.icon.width);
        a.arrow.setScale(0.62 * d).setRotation(ang).setPosition(Math.cos(ang) * 34 * d, Math.sin(ang) * 34 * d);
      }
    }
  }
  window.GULP_FX = { FxScene };
})();
