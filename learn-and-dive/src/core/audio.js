/* Learn and Dive (code name GULP) sound: synthesized sound effects and the Currents and Critters theme song.
   Sound effects are made in the browser with Web Audio, so there are no effect files to license.
   Music and sound effects each have their own on/off and volume. There is no spoken voice. */
(function () {
  'use strict';
  let ctx = null, master, musicBus, sfxBus, comp, started = false;
  const opts = { music: true, sfx: true, musicVol: 0.7, sfxVol: 0.8 };

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = 0.9;
    musicBus = ctx.createGain(); sfxBus = ctx.createGain();
    musicBus.connect(comp); sfxBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    apply();
    return ctx;
  }
  // Must be called from a tap or click: browsers only allow sound after one.
  function unlock() {
    init();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    started = true;
    playMusic();
  }
  function apply() {
    if (!ctx) return;
    const t = ctx.currentTime;
    musicBus.gain.setTargetAtTime(opts.music ? opts.musicVol * MUSIC_GAIN : 0, t, 0.25);
    sfxBus.gain.setTargetAtTime(opts.sfx ? opts.sfxVol : 0, t, 0.05);
  }
  function set(o) {
    Object.assign(opts, o); apply();
    if (musicEl) { if (opts.music) playMusic(); else musicEl.pause(); }
  }

  // ---------- sound effects ----------
  function tone(freq, dur, type, vol, when, slideTo, bus) {
    if (!ctx || !started) return;
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, when, filterFrom, filterTo, q) {
    if (!ctx || !started) return;
    const t = ctx.currentTime + (when || 0), n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1.2;
    f.frequency.setValueAtTime(filterFrom, t); f.frequency.exponentialRampToValueAtTime(filterTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + 0.02);
  }
  let gulpStep = 0, lastGulp = 0;
  const sfx = {
    // a bubbly "gulp" that climbs a little with each bite in a row
    gulp() {
      const now = performance.now();
      gulpStep = now - lastGulp < 900 ? Math.min(gulpStep + 1, 7) : 0; lastGulp = now;
      const f = 330 * Math.pow(1.06, gulpStep);
      tone(f, 0.11, 'sine', 0.22, 0, f * 1.9); tone(f * 0.5, 0.09, 'triangle', 0.12, 0.01, f * 0.8);
    },
    full() { tone(392, 0.16, 'triangle', 0.18); tone(330, 0.22, 'triangle', 0.16, 0.14); },
    coin(i) { const f = 988 * Math.pow(1.0595, (i || 0) % 8); tone(f, 0.12, 'square', 0.05); tone(f * 1.5, 0.18, 'sine', 0.09, 0.03); },
    sell() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, i * 0.07)); },
    buy() { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.16, 'square', 0.06, i * 0.05)); tone(1175, 0.4, 'sine', 0.12, 0.2); },
    nope() { tone(220, 0.14, 'triangle', 0.14); tone(196, 0.18, 'triangle', 0.12, 0.1); },
    tap() { tone(660, 0.06, 'sine', 0.12); },
    open() { tone(523, 0.08, 'sine', 0.12); tone(784, 0.1, 'sine', 0.1, 0.05); },
    close() { tone(784, 0.08, 'sine', 0.1); tone(523, 0.1, 'sine', 0.1, 0.05); },
    splash() { noise(0.45, 0.35, 0, 2400, 500, 0.8); tone(180, 0.2, 'sine', 0.1, 0, 90); },
    whoosh() { noise(0.35, 0.18, 0, 600, 2200, 1.5); },
    whistle() { tone(1400, 0.18, 'sine', 0.12, 0, 2600); tone(2600, 0.22, 'sine', 0.1, 0.18, 1500); tone(1500, 0.16, 'sine', 0.08, 0.42, 2400); },
    bird() { tone(1800, 0.09, 'sine', 0.08, 0, 1300); tone(1900, 0.11, 'sine', 0.08, 0.14, 1250); tone(1700, 0.1, 'sine', 0.06, 0.3, 1200); },
    gift() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, i * 0.09)); },
    discover() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'triangle', 0.13, i * 0.12));
      [262, 330, 392].forEach(f => tone(f, 1.6, 'sine', 0.09, 0.5));
    },
    achieve() { [659, 880, 1318].forEach((f, i) => tone(f, 0.28, 'triangle', 0.12, i * 0.1)); },
    bubble() { tone(500 + Math.random() * 500, 0.07, 'sine', 0.05, 0, 1400); },
    // a hunter starts chasing: two low notes, a warning, not a scare
    warn() { tone(196, 0.22, 'triangle', 0.16); tone(165, 0.3, 'triangle', 0.14, 0.2); },
    // caught: a soft cartoon chomp, then a bubbly pop as you pop out at Critter Cove
    chomp() { noise(0.12, 0.3, 0, 900, 300, 1); tone(140, 0.12, 'square', 0.08, 0.02, 80); [400, 600, 800].forEach((f, i) => tone(f, 0.08, 'sine', 0.08, 0.35 + i * 0.06, f * 1.6)); },
    // the goliath grouper's boom when you hit its tail: a deep, round thump, low but soft
    boom() { tone(70, 0.5, 'sine', 0.3, 0, 42); tone(110, 0.32, 'triangle', 0.12, 0.02, 60); noise(0.3, 0.12, 0, 260, 90, 0.9); },
    escape() { [523, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.13, i * 0.08)); },
    jump() { noise(0.18, 0.12, 0, 800, 2600, 1.2); }
  };

  // ---------- music: the Currents and Critters theme song ----------
  // art/audio/theme-song.mp4 is multiplayer/client/theme-song.m4a from the card game, with its silent last second
  // trimmed so the loop does not pause, levelled to a -6 dB peak, and 30 ms fades at both ends so the loop
  // point never clicks (tools/make-music.py rebuilds it). It streams from an <audio>
  // element instead of being decoded whole: ten minutes decoded is about 220 MB of memory on a phone.
  const MUSIC_URL = 'art/audio/theme-song.mp4', MUSIC_GAIN = 0.55;
  let musicEl = null, musicWanted = false, musicHeld = false;
  function startMusic() {
    musicWanted = true;
    if (!musicEl) {
      musicEl = new Audio();
      musicEl.src = MUSIC_URL; musicEl.loop = true; musicEl.preload = 'auto';
      musicEl.setAttribute('playsinline', '');
      // through Web Audio, so the music slider works on iPhones too (they ignore an <audio> element's volume)
      if (ctx) try { ctx.createMediaElementSource(musicEl).connect(musicBus); } catch (e) { musicEl.volume = MUSIC_GAIN; }
      else musicEl.volume = MUSIC_GAIN;
    }
    playMusic();
  }
  function playMusic() {
    if (!musicEl || !musicWanted || musicHeld || !opts.music) return;
    const p = musicEl.play();
    if (p && p.catch) p.catch(() => { /* blocked until the next tap; unlock() tries again */ });
  }
  function stopMusic() { musicWanted = false; if (musicEl) musicEl.pause(); }
  // hold(true) while the page is hidden, so the song stops in a background tab and picks up where it was
  function hold(on) { musicHeld = on; if (on) { if (musicEl) musicEl.pause(); } else playMusic(); }
  function musicPlaying() { return !!musicEl && !musicEl.paused && musicEl.currentTime > 0; }

  window.GULP_AUDIO = { unlock, set, opts, sfx, startMusic, stopMusic, hold, musicPlaying, get ctx() { return ctx; }, get music() { return musicEl; } };
})();
