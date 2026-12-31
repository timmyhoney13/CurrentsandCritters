/* Learn and Dive (code name GULP) on-screen interface: the HUD over the game (belly, coins, the next animal
   banner, Critter Cove tasks, boosts, the hermit crab's "Buy or sell?" bubble, the boss and race bars, the depth
   gauge and zone), and every panel (title, Market, journal, records, badges, settings, new-animal card). Plain DOM so text stays sharp at any size, buttons are real buttons for
   keyboards and screen readers, and nothing here is gameplay. */
(function () {
  'use strict';
  const C = window.GULP_CONFIG, ST = window.GULP_STATE, A = window.GULP_AUDIO;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const h = (tag, attrs, html) => { const e = document.createElement(tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; };
  const fmt = n => { n = Math.floor(n); if (n < 10000) return n.toLocaleString('en-US'); const u = ['K', 'M', 'B', 'T']; let i = -1; while (n >= 1000 && i < 3) { n /= 1000; i++; } return (n < 100 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)) + u[i]; };
  const art = id => 'art/animals/' + id + '.webp';
  const factOf = id => (window.GULP_FACTS[id] || {});
  const nameOf = id => factOf(id).name || (ST.animal(window.Gulp.state, id) || {}).name || id;
  const E = C.ECONOMY;
  const GAME = 'Learn and Dive';
  const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  // where each Pier food lives, from top (0) to the sand (1): the same bands the game spawns them in
  const mid = b => (b[0] + b[1]) / 2, band = id => (C.PIER_FISH.find(f => f.id === id) || { band: [0.5, 0.5] }).band;
  const FOOD_AT = { plankton: 0.1, smallfish: mid(E.smallfish.band), bigmullet: mid(band('mullet')), bigbunker: mid(band('bunker')), squid: mid(E.squid.band) };
  const foodName = k => C.FOOD[k].pier || C.FOOD[k].name; // the Pier's own name for a food: its small fish are sardines
  const FOOD_ART = { smallfish: 'sardine', squid: 'bobtail-squid', bigmullet: 'mullet', bigbunker: 'bunker', bigfish: 'mullet' };
  // a food's picture: the real painting for animals, the game's own plankton sprite for plankton
  let planktonSrc = null;
  function foodSrc(k) {
    if (FOOD_ART[k]) return art(FOOD_ART[k]);
    if (!planktonSrc) { try { planktonSrc = G.game.textures.getBase64('food-' + k); } catch (e) { planktonSrc = ''; } }
    return planktonSrc || 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="#d8ffa0" stroke="#1a2d5a" stroke-width="2"/></svg>');
  }

  // simple line icons, navy, drawn in a 24-unit box
  const I = {
    shop: '<path d="M4 10h16l-1.5-5h-13z"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/>',
    book: '<path d="M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1z"/><path d="M20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/>',
    dash: '<path d="M4 12h12M12 7l5 5-5 5"/><path d="M2 8h5M2 16h5"/>',
    jump: '<path d="M3 19c2-1 4-1 6 0s4 1 6 0 4-1 6 0"/><path d="M6 15c1-6 5-9 10-9"/><path d="M13 3l3 3-3 3"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 20h8M10 17h4"/>',
    whistle: '<circle cx="12" cy="12" r="2"/><path d="M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    chest: '<path d="M4 10a8 5 0 0 1 16 0v9H4z"/><path d="M4 12h16M11 11h2v4h-2z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    ring: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="4" stroke-dasharray="2 3"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2.5h6"/>'
  };
  const icon = (k, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${I[k] || ''}</svg>`;

  const hud = {};
  let G, ui, els = {}, shownCoins = 0, bump = 0, panel = null, onPanelClose = null;

  hud.init = function (game) {
    G = game; ui = $('#ui');
    ui.innerHTML = `
      <div class="hud" id="hud" hidden>
        <div class="hud-top">
          <div class="left">
          <button class="who" id="hud-who" aria-label="Open the journal">
            <svg class="grow" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" class="grow-bg"/><circle cx="50" cy="50" r="45" class="grow-fg" id="grow-fg"/></svg>
            <img id="hud-face" alt="">
          </button>
          <div class="meters">
            <div class="name" id="hud-name"></div>
            <div class="belly" id="hud-belly" role="img" aria-label="Belly">
              <div class="belly-fill" id="belly-fill"></div><span id="belly-text"></span>
            </div>
          </div>
          </div>
          <div class="coins" id="hud-coins" aria-live="polite"><img src="art/world/critter-coin.webp" alt="" id="coin-icon"><span id="coin-n">0</span><span class="sr">Critter Coins</span></div>
          <div class="btns">
            <button class="round" id="btn-journal" aria-label="Journal">${icon('book')}</button>
            <button class="round" id="btn-settings" aria-label="Settings">${icon('gear')}</button>
          </div>
        </div>
        <button class="next" id="next" aria-controls="side-fact">
          <img id="next-img" alt="">
          <span class="next-txt"><b id="next-name"></b><span id="next-time"></span></span>
          <i class="next-bar"><i id="next-fill"></i></i>
        </button>
        <aside class="side-fact" id="side-fact" aria-label="Fun fact">
          <button class="sf-head" id="sf-head" aria-expanded="true" aria-controls="fact-text"><img id="sf-img" alt=""><span><small id="sf-kind">Fun fact</small><b id="sf-name"></b></span>${icon('down', 'tw')}</button>
          <p class="fact-text" id="fact-text"></p>
        </aside>
        <div class="birdclock" id="birdclock" aria-hidden="true">
          <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="grow-bg"/><circle cx="50" cy="50" r="44" class="bird-fg" id="bird-fg"/></svg>
          <img id="bird-face" src="art/animals/california-gull.webp" alt="">
        </div>
        <div class="boosts" id="boosts" aria-label="Boosts running"></div>
        <div class="tasks" id="tasks">
          <button class="tasks-head" id="tasks-head" aria-expanded="true" aria-controls="tasks-list"><img src="art/animals/hermit-crab.webp" alt=""><span>Crab's tasks</span><b class="tasks-n" id="tasks-n"></b>${icon('down', 'tw')}</button>
          <ol class="tasks-list" id="tasks-list"></ol>
          <div class="cycle" id="cycle" aria-live="polite">
            <p class="cy-head"><b id="cy-title"></b><span id="cy-food"></span></p>
            <div class="cy-row" id="cy-animal"><img id="cy-animal-img" alt=""><span id="cy-animal-txt"></span><i class="cy-ok">${icon('check')}</i></div>
            <div class="cy-row" id="cy-coins"><img src="art/world/critter-coin.webp" alt=""><span id="cy-coins-txt"></span><i class="cy-ok">${icon('check')}</i></div>
            <button class="pill gold" id="cy-go" hidden></button>
          </div>
        </div>
        <div class="depth" id="depth" aria-hidden="true">
          <b class="depth-head">Depth</b>
          <div class="depth-bar"><i class="depth-ok" id="depth-ok"></i></div>
          <i class="depth-lim" id="depth-lim"></i>
          <img class="depth-next" id="depth-next" alt="">
          <div class="depth-food" id="depth-food"></div>
          <img class="depth-you" id="depth-you" alt="">
          <div class="zone-tag" id="zone-tag"></div>
        </div>
        <button class="minimap" id="minimap" aria-label="Map: open the Ocean Map"><canvas id="mm-canvas" aria-hidden="true"></canvas></button>
        <div class="stick" id="stick" hidden aria-hidden="true"><i class="stick-knob" id="stick-knob"></i></div>
        <div class="actions">
          <button class="jump" id="btn-jump" aria-label="Jump out of the water (space bar)">${icon('jump')}<span>Jump</span></button>
          <button class="ability" id="btn-ability" hidden></button>
        </div>
        <div class="bossbar" id="bossbar" hidden aria-live="polite">
          <img id="boss-face" alt=""><div><b id="boss-name"></b><span id="boss-say"></span></div><div class="boss-pips" id="boss-pips"></div>
        </div>
        <div class="racebar" id="racebar" hidden aria-live="polite">
          ${icon('ring', 'big')}<div><b>Ring Race</b><span id="race-n"></span></div><div class="race-clock">${icon('clock')}<b id="race-t"></b></div><i class="race-left"><i id="race-fill"></i></i>
        </div>
        <div class="crab-say" id="crab" hidden>
          <p>Buy or sell?</p>
          <div class="crab-row">
            <button class="pill gold" id="crab-sell"><span>Sell</span><img src="art/world/critter-coin.webp" alt=""><b id="crab-v"></b></button>
            <button class="pill" id="crab-buy">${icon('shop')}<span>Buy</span><span class="dot" id="shop-dot" hidden></span></button>
          </div>
        </div>
        <div class="depth-warn" id="depth-warn" hidden aria-live="polite"><img id="dw-img" alt=""><div><b id="dw-text"></b><span id="dw-sub"></span></div></div>
        <div class="hint" id="hint" hidden></div>
        <div class="toasts" id="toasts" aria-live="polite"></div>
      </div>
      <div class="veil" id="veil" hidden></div>
      <div class="panel-root" id="panel-root"></div>`;
    for (const id of ['hud', 'hud-face', 'hud-name', 'hud-belly', 'belly-fill', 'belly-text', 'coin-n', 'coin-icon', 'hud-coins', 'grow-fg', 'bird-fg', 'birdclock', 'bird-face', 'btn-ability', 'btn-jump', 'hint', 'toasts', 'veil', 'panel-root', 'shop-dot', 'depth', 'next', 'next-img', 'next-name', 'next-time', 'next-fill', 'racebar', 'race-n', 'race-t', 'race-fill', 'crab', 'crab-sell', 'crab-buy', 'crab-v', 'depth-ok', 'depth-lim', 'depth-next', 'depth-you', 'depth-food', 'zone-tag', 'boosts', 'tasks', 'tasks-head', 'tasks-list', 'tasks-n', 'bossbar', 'boss-face', 'boss-name', 'boss-say', 'boss-pips', 'side-fact', 'sf-head', 'sf-img', 'sf-kind', 'sf-name', 'fact-text', 'cycle', 'cy-title', 'cy-food', 'cy-animal', 'cy-animal-img', 'cy-animal-txt', 'cy-coins', 'cy-coins-txt', 'cy-go', 'minimap', 'mm-canvas', 'stick', 'stick-knob', 'btn-journal', 'depth-warn', 'dw-img', 'dw-text', 'dw-sub']) els[id] = document.getElementById(id);
    els['crab-sell'].onclick = () => { if (!G.sell()) { A.sfx.nope(); hud.hint('Your belly is empty. Gulp some food first', 2500); } };
    els['crab-buy'].onclick = () => hud.openShop();
    // the fun fact card on the right side: open on a big screen, folded to its title on a phone (a tap opens it;
    // so does a tap on the next animal banner)
    const factFold = on => { els['side-fact'].classList.toggle('folded', on); els['sf-head'].setAttribute('aria-expanded', String(!on)); };
    factFold(window.matchMedia('(max-width: 640px), (max-height: 600px)').matches);
    els['sf-head'].onclick = () => { A.sfx.tap(); factFold(!els['side-fact'].classList.contains('folded')); };
    els.next.onclick = () => { A.sfx.tap(); factFold(!els['side-fact'].classList.contains('folded')); };
    els['cy-go'].onclick = () => hud.offerCycle(true);
    $('#btn-journal').onclick = () => hud.openJournal('animals');
    els.minimap.onclick = () => { A.sfx.tap(); hud.openJournal('map'); };
    setupStick();
    $('#hud-who').onclick = () => hud.openJournal('animals');
    $('#btn-settings').onclick = () => hud.openSettings();
    els['btn-ability'].onclick = () => G.pier().useAbility();
    els['btn-jump'].onclick = () => G.pier().jump();
    els.veil.onclick = () => hud.closePanel();
    // the task list folds away; on a phone it starts folded so it never covers the water
    const folded = (G.state.tips || {}).tasksFolded != null ? G.state.tips.tasksFolded : window.matchMedia('(max-width: 640px), (max-height: 480px)').matches;
    foldTasks(folded);
    els['tasks-head'].onclick = () => { A.sfx.tap(); G.state.tips.tasksFolded = !els.tasks.classList.contains('folded'); foldTasks(G.state.tips.tasksFolded); };
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (panel) hud.closePanel(); else if (G.playing) hud.openSettings(); }
      if (panel || !G.playing) return;
      if ((e.key === 'b' || e.key === 'B') && hud.atCove) hud.openShop(); // upgrades are bought from the hermit crab only
      if (e.key === 'j' || e.key === 'J') hud.openJournal('animals');
    });
    document.addEventListener('focusin', e => { if (isTyping(e.target)) keyCapture(false); });
    document.addEventListener('focusout', e => { if (isTyping(e.target)) keyCapture(true); });
    shownCoins = G.state.coins;
    hud.refreshAnimal();
    hud.refreshTasks();
  };
  function foldTasks(on) {
    els.tasks.classList.toggle('folded', on);
    els['tasks-head'].setAttribute('aria-expanded', String(!on));
  }

  // ---------- Critter Cove tasks: three at a time, from the hermit crab ----------
  hud.refreshTasks = function () {
    if (!els['tasks-list']) return;
    const s = G.state, list = els['tasks-list'];
    const myHunter = (k => k ? C.BIGFISH[k].art || k : 'barracuda')(Object.keys(C.BIGFISH).find(id => C.BIGFISH[id].role === 'hunter' && C.BIGFISH[id].hunts.includes(s.animal)));
    list.replaceChildren();
    for (const t of s.tasks || []) {
      const d = C.TASKS.find(x => x.id === t.id) || {};
      const li = h('li', { class: 'task' });
      // a picture for each task: a line icon for leaps and buying, a painting for everything else
      const place = C.PLACES.find(q => q.id === t.place);
      const pic = { food: foodSrc('plankton'), hunter: art(myHunter), zone: art(C.ZONES[t.zone || 0].icon), boss: art(t.boss || 'goliath-grouper'), place: place && 'art/world/' + place.art + '.webp' }[d.icon] || (['jump', 'shop', 'ring', 'chest'].includes(d.icon) ? null : art(d.icon));
      li.innerHTML = `${pic ? `<img src="${pic}" alt=""${d.icon === 'place' ? ' class="scene"' : ''}>` : icon(d.icon)}<div><span></span><i class="task-bar"><i style="width:${Math.round(100 * t.have / t.n)}%"></i></i></div><b><img src="art/world/critter-coin.webp" alt="">${t.reward}</b>`;
      li.querySelector('span').textContent = ST.taskText(t) + (t.n > 1 ? ` (${t.have} of ${t.n})` : '');
      li.setAttribute('aria-label', `${ST.taskText(t)}, ${t.have} of ${t.n} done, pays ${t.reward} Critter Coins`);
      list.appendChild(li);
    }
    els['tasks-n'].textContent = (s.tasks || []).length;
  };

  // ---------- boss fights: the bar shows who it is, how many hits it has taken, and its fun fact ----------
  // You bump a boss's tail while it attacks one of its own fish. The bar says when its tail is open, and each
  // boss's way of fighting comes from its fact (the grouper booms; the shark feels movement), shown under it.
  let bossShown = null, sayTimer = 0;
  const bossState = { hits: 0, hp: 3, open: false, style: 'ambush' };
  hud.bossBar = function (e) {
    const bar = els.bossbar;
    const flash = (cls, say, ms) => {
      bar.classList.remove('windup', 'missed', 'open', 'hit'); void bar.offsetWidth; bar.classList.add(cls);
      els['boss-say'].textContent = say;
      clearTimeout(sayTimer); sayTimer = setTimeout(() => { bar.classList.remove(cls); els['boss-say'].textContent = sayBoss(); }, ms);
    };
    if (e.windup) { if (!bar.hidden) flash('windup', 'It is aiming at you! Watch the red ring', 1400); return; }
    if (e.lock) { if (!bar.hidden) flash('windup', 'The ring stopped! Turn now!', 1000); return; }
    if (e.missed) { if (!bar.hidden) flash('missed', 'It missed you! Now watch for its tail', 1600); return; }
    if (e.felt) { if (!bar.hidden) flash('windup', 'It felt you moving! Get ready to turn', 1200); return; }
    if (e.open != null && e.id == null) {
      bossState.open = e.open;
      if (bar.hidden) return;
      bar.classList.toggle('open', e.open);
      if (e.open) { clearTimeout(sayTimer); bar.classList.remove('windup', 'missed'); }
      els['boss-say'].textContent = sayBoss();
      return;
    }
    if (!e.on) { bar.hidden = true; bossShown = null; bar.classList.remove('open', 'windup', 'missed', 'hit'); bossFactId = null; showFact(); return; }
    bossState.hits = e.hits || 0; bossState.hp = e.hp || 3; bossState.open = !!e.open;
    if (e.style) bossState.style = e.style;
    if (bossShown !== e.id) {
      bossShown = e.id;
      els['boss-face'].src = art(e.id);
      els['boss-name'].textContent = 'Boss: ' + nameOf(e.id);
      bossFactId = e.id; showFact(); // its fun fact, word for word, in the side card
    }
    bar.dataset.hits = bossState.hits;
    els['boss-pips'].innerHTML = Array.from({ length: bossState.hp }, (_, i) => `<i class="${i < bossState.hits ? 'on' : ''}">${i < bossState.hits ? icon('check') : ''}</i>`).join('');
    els['boss-pips'].setAttribute('aria-label', `${bossState.hits} of ${bossState.hp} hits`);
    bar.hidden = false;
    bar.classList.toggle('open', bossState.open);
    if (e.hit) flash('hit', e.boom ? 'BOOM! Wait for its tail to glow again' : 'Hit! Wait for its tail to glow again', Math.round((e.cd || 1.4) * 1000)); else els['boss-say'].textContent = sayBoss();
  };
  function sayBoss() {
    if (bossState.open) return 'Its tail is glowing! Bump it from behind!';
    const left = bossState.hp - bossState.hits, shark = bossState.style === 'charge';
    if (left === bossState.hp) return shark ? 'Swim slowly near it: it feels fast swimming' : 'Bump its tail while it gulps a fish';
    const more = left > 1 ? `${left} more hits on its tail` : 'One more hit on its tail!';
    return shark ? more + ' Swim slowly' : more;
  }

  // ---------- the Ring Race bar: which ring, and the seconds left ----------
  hud.raceBar = function (on) { els.racebar.hidden = !on; els.hud.classList.toggle('racing', on); };
  function drawRace(pier) {
    const r = pier && pier.raceInfo && pier.raceInfo();
    if (!r) { if (!els.racebar.hidden) hud.raceBar(false); return; }
    if (els.racebar.hidden) hud.raceBar(true);
    const n = `Ring ${Math.min(r.i + 1, r.of)} of ${r.of}`, t = Math.max(0, Math.ceil(r.left)) + ' s';
    if (els['race-n'].textContent !== n) els['race-n'].textContent = n;
    if (els['race-t'].textContent !== t) els['race-t'].textContent = t;
    els['race-fill'].style.width = (100 * Math.max(0, r.left) / r.total).toFixed(1) + '%';
    els.racebar.classList.toggle('late', r.left <= 5);
  }

  // ---------- the hermit crab's "Buy or sell?" bubble, while you are at Critter Cove ----------
  // Upgrades are bought here and nowhere else (owner, 2026-12-28). Sell trades all your food; Buy opens the Market.
  hud.atCove = false;
  hud.crab = function (on) { hud.atCove = on; els.crab.hidden = !on; if (on) placeCrab(); };
  // the bubble sits beside the cove's ring, on its right, pointing at the crab; on a narrow screen, below the ring.
  // Never at the top, where the next animal banner and the notes are.
  function placeCrab() {
    const pier = G.pier(); if (!pier || !pier.crabPoint) return;
    const c = pier.crabPoint(), el = els.crab, w = el.offsetWidth || 260, hgt = el.offsetHeight || 120, vw = window.innerWidth, vh = window.innerHeight;
    let x = c.rx + 18, y = c.cy - hgt / 2;
    const side = x + w <= vw - 84;
    if (!side) { x = c.x - w / 2; y = c.by + 16; }
    x = Math.max(10, Math.min(vw - w - 10, x)); y = Math.max(hud.safeTop() + 8, Math.min(vh - hgt - 116, y));
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
    el.classList.toggle('below', !side);
  }
  // in a place: the zone tag shows its name instead of the depth gauge, and there is no surface to jump from
  hud.place = function (id) { els.hud.classList.toggle('in-place', !!id); if (!id) hud.raceBar(false); };

  // ---------- the next animal: who, how far (a bar, and how much of the way), and its fun fact ----------
  // No time to get there (owner, 2026-12-29: "dont say how many minutes it will take ... you can show a progress
  // bar but no timer to get there").
  // the side card's fact: the boss's while a boss fight is on, otherwise the next animal's
  let factId = null, bossFactId = null;
  function showFact() {
    const id = bossFactId || factId; if (!id) return;
    const key = (bossFactId ? 'boss:' : '') + id;
    if (els['side-fact'].dataset.id === key) return;
    els['side-fact'].dataset.id = key;
    els['sf-img'].src = art(id);
    els['sf-kind'].textContent = bossFactId ? 'Boss fun fact' : 'Fun fact';
    els['sf-name'].textContent = nameOf(id);
    els['fact-text'].textContent = factOf(id).fact || '';
    els['side-fact'].classList.toggle('boss', !!bossFactId);
  }
  // ---------- Ocean Cycles: what the next one needs, on the left under the tasks ----------
  function drawCycle(s) {
    const st = ST.cycleState(s), key = [st.cycle, st.haveTop, st.coinsOk, Math.floor(Math.min(st.coins, st.need) / 10)].join();
    // the first time both are done on this cycle, ask (once; the button stays)
    if (st.ready && !s.tips['cycle-' + st.next] && G.playing && G.pier().mode === 'play' && !panel) { s.tips['cycle-' + st.next] = true; setTimeout(() => hud.offerCycle(false), 600); }
    if (els.cycle.dataset.k === key) return;
    els.cycle.dataset.k = key;
    els['cy-title'].textContent = 'Next: Ocean Cycle ' + st.next;
    els['cy-food'].textContent = `food x${st.nextFood}`;
    els['cy-animal-img'].src = art(st.top);
    els['cy-animal-txt'].textContent = `Grow into the ${nameOf(st.top)}`;
    els['cy-coins-txt'].textContent = `${fmt(st.need)} Critter Coins` + (st.coinsOk ? '' : ` (${fmt(Math.min(st.coins, st.need))} now)`);
    els['cy-animal'].classList.toggle('ok', st.haveTop); els['cy-coins'].classList.toggle('ok', st.coinsOk);
    els['cy-go'].hidden = !st.ready; els['cy-go'].textContent = 'Start Ocean Cycle ' + st.next;
    els.cycle.classList.toggle('ready', st.ready);
    els.tasks.classList.toggle('cycle-ready', st.ready);
    els.cycle.setAttribute('aria-label', `Next Ocean Cycle ${st.next}: grow into the ${nameOf(st.top)}${st.haveTop ? ', done' : ''}, and ${st.need} Critter Coins${st.coinsOk ? ', done' : `, you have ${Math.floor(st.coins)}`}`);
  }
  // the pop-up that starts the next cycle: what changes, and what is kept
  hud.offerCycle = function (asked) {
    const s = G.state, st = ST.cycleState(s);
    if (!st.ready || panel) return;
    const kept = 'You keep the rest of your coins, your upgrades, your journal and your badges.';
    const p = open('cycle', `<p class="kicker">${asked ? 'Ready when you are' : 'You did it!'}</p>
      <div class="hero-art pop"><img src="art/world/badge-pier.webp" alt=""></div>
      <h2>Start Ocean Cycle ${st.next}?</h2>
      <ul class="cy-list">
        <li>You start again as a little Mullet at Critter Cove, and grow up again.</li>
        <li>Food counts <b>${st.nextFood} times</b>: you grow faster and trades pay more.</li>
        ${st.newNext.length ? `<li>New: you can grow into the <b>${andList(st.newNext.map(nameOf))}</b>.</li>` : ''}
        <li>Different animals swim in the Deep Ocean.</li>
        <li>It costs <b>${fmt(st.need)} Critter Coins</b>. ${kept}</li>
      </ul>
      <div class="row"><button class="pill" id="no">Not yet</button><button class="pill gold big" id="yes" data-focus>Start</button></div>`);
    $('#no', p).onclick = () => hud.closePanel();
    $('#yes', p).onclick = () => { hud.closePanel(); G.startCycle(); };
  };
  function drawNext(s) {
    const nd = ST.nextDiscovery(s), id = nd ? nd.id : s.animal, cy = nd ? null : ST.cycleState(s);
    if (els.next.dataset.id !== id + (nd ? '' : '-all' + cy.next)) {
      els.next.dataset.id = id + (nd ? '' : '-all' + cy.next);
      els['next-img'].src = art(id);
      els['next-img'].style.scale = (ST.animal(s, id) || {}).faces === 'left' ? '-1 1' : '';
      // every animal of this cycle met: the next thing is the next Ocean Cycle (its card is on the left)
      els['next-name'].textContent = nd ? 'Next: ' + nameOf(id) : 'Next: Ocean Cycle ' + cy.next;
      els.next.classList.toggle('done', !nd);
      factId = id; showFact();
    }
    els['next-fill'].style.width = ((nd ? nd.progress : 1) * 100).toFixed(1) + '%';
    const pct = nd ? Math.floor(nd.progress * 100) : 100;
    const when = nd ? (pct < 1 ? 'Keep eating to grow' : `${pct}% of the way`) : cy.coinsOk ? 'Ready to start!' : `${fmt(cy.need - cy.coins)} more coins`;
    if (els['next-time'].textContent !== when) els['next-time'].textContent = when;
    els.next.setAttribute('aria-label', nd ? `Next animal: ${nameOf(id)}. ${pct} percent of the way there` : `You are the biggest animal of this Ocean Cycle. Next: Ocean Cycle ${cy.next}. ${when}`);
  }

  const isTyping = el => el && el.tagName === 'INPUT' && (['text', 'password', 'email'].includes(el.type) || el.type === '' || !el.getAttribute('type'));
  function keyCapture(on) { const k = G && G.game && G.game.input && G.game.input.keyboard; if (k) k.preventDefault = on; }

  // ---------- nicknames (title screen and leaderboard tab) ----------
  const NAME_NOTE = 'Use a nickname, not your real name. Letters A to Z.';
  function wireName(inp, note) {
    inp.addEventListener('input', () => {
      const v = window.GULP_NAMES.tidy(inp.value);
      if (v !== inp.value) inp.value = v;
      note.classList.remove('bad'); note.textContent = NAME_NOTE;
    });
  }
  // the checked nickname, or null after saying what is wrong with it
  function checkName(inp, note) {
    const c = window.GULP_NAMES.check(inp.value);
    if (c.ok) { inp.value = c.name; return c.name; }
    note.textContent = c.why === 'rude' ? 'Please pick a different name.' : c.why === 'empty' ? 'Type a nickname, or tap Make one up.' : 'Use at least 2 letters.';
    note.classList.add('bad'); inp.focus();
    return null;
  }
  function nameInput() {
    const inp = h('input', { type: 'text', maxlength: '16', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'go', placeholder: 'Type a nickname', 'aria-label': 'Nickname' });
    return inp;
  }

  // ---------- signing in: the website copy only (src/core/account.js) ----------
  // Sign in, create an account (a username, a password and, if wanted, a grown-up's recovery email), or Google where
  // the website may use it. On the title card, and in the Account panel during a game. Signed in, the page starts
  // again, so the account's game is the one that plays.
  const ACC = () => window.GULP_ACCOUNT;
  // Google's own G, as Google asks a sign-in button to show it (the card game's button uses the same one)
  const GOOGLE_G = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  const site = () => !!(ACC() && ACC().enabled);
  function busy(btn, text) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.dataset.was = btn.textContent; btn.textContent = text; }
  function unbusy(btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); if (btn.dataset.was) btn.textContent = btn.dataset.was; }
  function startAgain() { G.resetting = true; location.reload(); }
  function authBox(root, opts) {
    const AC = ACC();
    opts = opts || {};
    const TITLE = { signin: 'Sign in', create: 'Create an account', forgot: 'Forgot your password?' };
    const GO = { signin: 'Sign in', create: 'Create account', forgot: 'Email me a link' };
    const WAIT = { signin: 'Signing in...', create: 'Making your account...', forgot: 'Sending...' };
    const link = (text, fn, id) => { const b = h('button', { class: 'link', type: 'button' }, text); if (id) b.id = id; b.onclick = () => { A.sfx.tap(); fn(); }; return b; };
    const line = (cls, text) => { const p = h('p', { class: cls }); p.textContent = text; return p; };
    function draw(pane) {
      if (!root.isConnected && root.parentNode) return;
      root.replaceChildren();
      root.dataset.pane = pane;
      if (opts.onPane) opts.onPane(pane);
      if (pane === 'pick') pick(); else form(pane);
    }
    function pick() {
      const L = AC.legacy;
      if (L && opts.title) root.appendChild(line('auth-lead', `This device has a game saved: the ${nameOf(L.animal)} with ${fmt(L.coins)} Critter Coins. Sign in or create an account to keep it.`));
      const msg = h('p', { class: 'name-note', role: 'status', 'aria-live': 'polite' });
      const g = h('button', { class: 'pill google', type: 'button', id: 'a-google' }, GOOGLE_G + 'Continue with Google');
      g.hidden = !AC.googleOk;
      // straight from the click: the Google window it opens is one the player asked for, so it is not blocked
      g.onclick = () => { A.sfx.tap(); if (G.playing) G.save(); busy(g, 'Opening Google...'); AC.google().then(r => done(r, msg, g)); };
      const row = h('div', { class: 'auth-row' });
      const si = h('button', { class: 'pill gold', type: 'button', id: 'a-signin' }, 'Sign in');
      const cr = h('button', { class: 'pill gold', type: 'button', id: 'a-create' }, 'Create account');
      si.onclick = () => { A.sfx.tap(); draw('signin'); };
      cr.onclick = () => { A.sfx.tap(); draw('create'); };
      row.append(si, cr);
      root.append(row, g, msg);
      if (AC.status === 'broken') { msg.textContent = 'Signing in is not working right now. You can still play as a guest.'; msg.classList.add('bad'); }
      // the Google button shows once the website is known to be allowed to use it
      const watch = () => { if (!g.isConnected) { AC.off(watch); return; } g.hidden = !AC.googleOk; };
      AC.on(watch);
    }
    function field(f, id, label, type, auto, hint) {
      const wrap = h('div', { class: 'auth-field' });
      const inp = h('input', { id, type, autocomplete: auto, autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: type === 'email' ? '190' : type === 'password' ? '64' : '15' });
      const row = h('div', { class: 'auth-line' });
      row.appendChild(inp);
      if (type === 'password') {
        const eye = h('button', { class: 'pill eye', type: 'button', 'aria-label': 'Show the password' }, 'Show');
        eye.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; eye.textContent = show ? 'Hide' : 'Show'; eye.setAttribute('aria-label', show ? 'Hide the password' : 'Show the password'); inp.focus(); };
        row.appendChild(eye);
      }
      wrap.append(h('label', { for: id }, label), row);
      if (hint) wrap.appendChild(line('auth-hint', hint));
      f.appendChild(wrap);
      return inp;
    }
    function form(pane) {
      const f = h('form', { class: 'auth-form', novalidate: '' });
      f.appendChild(line('auth-title', TITLE[pane]));
      const user = field(f, 'a-user', 'Username', 'text', 'username', pane === 'create' ? 'Letters only. It is your name on the leaderboard too, so make one up: not your real name.' : '');
      const pass = pane === 'forgot' ? null : field(f, 'a-pass', 'Password', 'password', pane === 'create' ? 'new-password' : 'current-password', pane === 'create' ? 'At least 8 letters and numbers. Keep it secret.' : '');
      const mail = pane === 'create' ? field(f, 'a-mail', 'Recovery email <em>(you can skip this)</em>', 'email', 'email', 'A grown-up\'s email, in case you forget your password.') : null;
      if (pane === 'forgot') f.appendChild(line('auth-hint', 'If your account has a confirmed recovery email, we email it a link to pick a new password.'));
      if (opts.name && pane !== 'create') user.value = opts.name;
      const msg = h('p', { class: 'name-note', id: 'a-msg', role: 'status', 'aria-live': 'polite' });
      const go = h('button', { class: 'pill gold', type: 'submit', id: 'a-go' }, GO[pane]);
      const links = h('div', { class: 'auth-links' });
      if (pane === 'signin') links.append(link('Forgot your password?', () => { opts.name = user.value; draw('forgot'); }, 'a-forgot'), link('Make a new account', () => draw('create')));
      if (pane === 'create') links.appendChild(link('I already have an account', () => draw('signin')));
      links.appendChild(link('Back', () => draw(pane === 'forgot' ? 'signin' : 'pick'), 'a-back'));
      f.append(msg, go, links);
      // what the server or Firebase says is shown under the form, never in a popup
      f.onsubmit = async e => {
        e.preventDefault();
        if (go.disabled) return;
        msg.classList.remove('bad'); msg.textContent = '';
        if (G.playing) G.save(); // a guest's game so far goes into the new account
        busy(go, WAIT[pane]);
        let r;
        if (pane === 'signin') r = await AC.signIn(user.value, pass.value);
        else if (pane === 'create') r = await AC.create(user.value, pass.value, mail.value);
        else r = await AC.forgot(user.value);
        if (pane === 'forgot') { unbusy(go); msg.textContent = r.why; msg.classList.toggle('bad', !r.ok); return; }
        done(r, msg, go);
      };
      root.appendChild(f);
      setTimeout(() => { if (user.isConnected) user.focus(); }, 30);
    }
    function done(r, msg, btn) {
      if (r && r.ok) { btn.textContent = 'Getting your game...'; startAgain(); return; }
      unbusy(btn);
      if (r && r.why) { msg.textContent = r.why; msg.classList.add('bad'); }
    }
    draw(opts.start || 'pick');
    return { draw };
  }
  // during a game: sign in, or create an account, without losing the game so far
  hud.openAccount = function (start) {
    const p = open('account', `<h2>Your account</h2><p class="sub">Sign in or create an account to keep your game and be on the leaderboard, on every device you play on.</p><div class="auth" id="auth-box"></div>`);
    authBox($('#auth-box', p), { start: start || 'pick' });
  };
  hud.openRecoveryEmail = function () {
    const p = open('account', `<h2>Recovery email</h2><p class="sub">A grown-up's email, in case you forget your password. We send it a link, and it counts once that link is opened.</p>
      <form class="auth-form" id="mail-form" novalidate><div class="auth-field"><label for="a-mail">Email</label><div class="auth-line"><input id="a-mail" type="email" autocomplete="email" maxlength="190" spellcheck="false" autocapitalize="none"></div></div>
      <p class="name-note" id="a-msg" role="status" aria-live="polite"></p><button class="pill gold" id="a-go" type="submit">Send the link</button></form>`);
    const f = $('#mail-form', p), msg = $('#a-msg', p), go = $('#a-go', p), inp = $('#a-mail', p);
    setTimeout(() => inp.focus(), 30);
    f.onsubmit = async e => {
      e.preventDefault();
      const bad = ACC().emailProblem(inp.value) || (inp.value.trim() ? '' : 'Type an email.');
      if (bad) { msg.textContent = bad; msg.classList.add('bad'); return; }
      busy(go, 'Sending...');
      const said = await ACC().addEmail(inp.value);
      unbusy(go);
      msg.classList.toggle('bad', !/^We sent|already confirmed/.test(said));
      msg.textContent = said;
    };
  };

  hud.coinTarget = () => { const r = els['coin-icon'].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  hud.safeTop = () => { const t = $('.hud-top'); return t && !els.hud.hidden ? t.getBoundingClientRect().bottom : 0; };
  hud.bumpCoins = () => { bump = 1; };

  hud.refreshAnimal = function () {
    const s = G.state;
    els['hud-face'].src = art(s.animal);
    els['hud-face'].style.transform = (ST.animal(s) || {}).faces === 'left' ? 'scaleX(-1)' : ''; // face into the screen
    els['hud-name'].textContent = nameOf(s.animal);
    const ab = { sardine: [null, 'School', 'sardine'], roosterfish: ['dash', 'Dash'], 'bottlenose-dolphin': ['whistle', 'Whistle'] }[s.animal];
    const b = els['btn-ability'];
    b.hidden = !ab;
    if (ab) { b.innerHTML = `${ab[2] ? `<img src="${art(ab[2])}" alt="">` : icon(ab[0])}<span>${ab[1]}</span><i class="cool"></i>`; b.setAttribute('aria-label', ab[1] + ' (space bar, or click the water)'); }
    els['btn-jump'].setAttribute('aria-label', ab ? 'Jump out of the water' : 'Jump out of the water (space bar)');
    // depth gauge: your face shows where you are; the next bigger animal shows how deep it can go
    els['depth-you'].src = art(s.animal);
    els['depth-you'].style.scale = (ST.animal(s) || {}).faces === 'left' ? '-1 1' : '';
    const mine = ST.depthLimit(s), next = C.ECONOMY.pierOrder.find(id => ST.depthLimit(s, id) > mine);
    // where your food lives, marked beside the gauge
    const marks = els['depth-food'];
    marks.replaceChildren();
    let last = -1, shift = 0;
    for (const k of ST.menu(s).filter(k => FOOD_AT[k] != null).sort((a, b) => FOOD_AT[a] - FOOD_AT[b])) {
      shift = FOOD_AT[k] - last < 0.08 ? shift + 1 : 0; last = FOOD_AT[k];
      const m = h('img', { alt: '', class: 'food-mark' });
      m.src = foodSrc(k); m.style.top = (FOOD_AT[k] * 100).toFixed(1) + '%'; m.style.right = (60 + shift * 26) + 'px';
      if (ST.worth(s, k) < 1) m.classList.add('small'); // a smaller animal's food: worth less to you
      marks.appendChild(m);
    }
    els['depth-next'].hidden = !next;
    if (next) {
      els['depth-next'].src = art(next);
      els['depth-next'].style.top = (ST.depthLimit(s, next) * 100).toFixed(1) + '%';
      els['depth-next'].classList.toggle('unknown', !s.found.includes(next));
    }
  };

  // ---------- the joystick (owner, 2026-12-30: a stick "in the bottom left for the mobile version") ----------
  // Only on a touch screen: shown when the main pointer is a finger, or after the first touch anywhere. Hold it and
  // push: the critter swims that way, faster the further you push; let go and it glides to a stop. It sets
  // Gulp.stick (x and y from -1 to 1) for the game to read (pier updatePlayer). It is the only way to swim on a
  // touch screen (owner, 2026-12-30: "you can only move the joystick to move around you can't move around by
  // touching the screen"): a finger on the water does nothing. The Jump and ability buttons work with the other
  // thumb at the same time.
  function setupStick() {
    const st = els.stick, knob = els['stick-knob'];
    let id = null;
    const show = () => { if (!st.hidden) return; st.hidden = false; els.hud.classList.add('touch'); G.touch = true; };
    if (window.matchMedia('(pointer: coarse)').matches) show();
    window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') show(); }, { capture: true, passive: true });
    const move = e => {
      const r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width / 2 - knob.offsetWidth / 4;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy), k = d > max ? max / d : 1;
      dx *= k; dy *= k;
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      G.stick = { x: dx / max, y: dy / max };
    };
    const end = e => {
      if (e.pointerId !== id) return;
      id = null; G.stick = null; knob.style.transform = ''; st.classList.remove('on');
    };
    st.addEventListener('pointerdown', e => {
      if (id != null) return;
      id = e.pointerId; e.preventDefault();
      try { st.setPointerCapture(id); } catch (err) { /* the pointer is already gone */ }
      st.classList.add('on'); A.unlock(); move(e);
    });
    st.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);
    st.addEventListener('lostpointercapture', end);
    window.addEventListener('blur', () => end({ pointerId: id }));
  }

  // ---------- the mini map (owner, 2026-12-30: "make a mini map in the top right conrern") ----------
  // Where you are, in the top right corner: the water you are in, drawn small from its own painting (the Pier's
  // water, or the whole place you swam into), with you on it (your animal's picture in a cream circle), Critter
  // Cove (the hermit crab) and the ways out to the other places (each place's badge; faded while your animal
  // cannot go in yet). The game says what is where (pier mapInfo); the painting is drawn once for each place,
  // and the marks a few times a second. A click or tap on it opens the Ocean Map in the journal.
  const mini = { key: null, bg: null, w: 0, h: 0, imgs: {}, t: 1, fit: null };
  hud.mini = mini;
  function miniImg(src) { let i = mini.imgs[src]; if (!i) { i = mini.imgs[src] = new Image(); i.src = src; } return i; }
  const ready = i => i.complete && i.naturalWidth > 0;
  function drawMini(pier, dt) {
    mini.t += dt;
    if (mini.t < 0.12 || !pier || !pier.mapInfo || els.minimap.offsetWidth === 0) return;
    mini.t = 0;
    const info = pier.mapInfo(); if (!info) return;
    const cv = els['mm-canvas'], dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; mini.key = null; }
    const R = info.rect, k = Math.min(W / R.w, H / R.h), mw = R.w * k, mh = R.h * k, ox = (W - mw) / 2, oy = (H - mh) / 2;
    const at = (x, y) => [ox + (x - R.x0) * k, oy + (y - R.y0) * k];
    if (mini.key !== info.key) {
      // the painting, once per place (again if its pictures were still loading)
      const pieces = info.paint.map(q => Object.assign({ img: miniImg(q.src) }, q));
      if (pieces.every(q => ready(q.img))) {
        const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
        const g = bg.getContext('2d');
        g.save(); g.beginPath(); g.rect(ox, oy, mw, mh); g.clip();
        for (const q of pieces) {
          const iw = q.img.naturalWidth, ih = q.img.naturalHeight, [x, y] = at(q.x, q.y);
          g.drawImage(q.img, q.sx * iw, q.sy * ih, q.sw * iw, q.sh * ih, x, y, q.w * k, q.h * k);
        }
        g.restore();
        mini.bg = bg; mini.key = info.key;
      } else mini.bg = null;
    }
    const c = cv.getContext('2d');
    c.clearRect(0, 0, W, H);
    if (mini.bg) c.drawImage(mini.bg, 0, 0);
    const mark = (src, x, y, size, alpha) => {
      const i = miniImg(src); if (!ready(i)) return;
      const s = size * dpr, f = Math.min(s / i.naturalWidth, s / i.naturalHeight), w = i.naturalWidth * f, hh = i.naturalHeight * f, [px, py] = at(x, y);
      c.globalAlpha = alpha == null ? 1 : alpha; c.drawImage(i, px - w / 2, py - hh / 2, w, hh); c.globalAlpha = 1;
    };
    const small = hud.phone() ? 0.8 : 1;
    for (const m of info.marks) mark(m.img, m.x, m.y, (m.size || 20) * small, m.open === false ? 0.45 : 1);
    // you: your animal in a cream circle with a navy ring, like your picture at the top left
    const [yx, yy] = at(info.you.x, info.you.y), rr = 12 * small * dpr;
    c.beginPath(); c.arc(yx, yy, rr, 0, Math.PI * 2); c.fillStyle = '#fffaf1'; c.fill(); c.lineWidth = 2.5 * dpr; c.strokeStyle = '#15325c'; c.stroke();
    const yi = miniImg(info.you.img);
    if (ready(yi)) {
      const f = (rr * 1.75) / Math.max(yi.naturalWidth, yi.naturalHeight), w = yi.naturalWidth * f, hh = yi.naturalHeight * f;
      c.save(); c.translate(yx, yy); if (info.you.flip) c.scale(-1, 1); c.drawImage(yi, -w / 2, -hh / 2, w, hh); c.restore();
    }
    mini.fit = { ox: ox / dpr, oy: oy / dpr, k: k / dpr, R, you: [yx / dpr, yy / dpr] }; // for tests: where you are drawn, in CSS pixels
  }

  // called every frame
  hud.update = function (dt) {
    const s = G.state, pier = G.pier();
    const target = Math.max(0, s.coins - G.pendingCoins);
    shownCoins += (target - shownCoins) * Math.min(1, dt * 10);
    if (Math.abs(target - shownCoins) < 0.5) shownCoins = target;
    els['coin-n'].textContent = fmt(shownCoins);
    bump = Math.max(0, bump - dt * 5);
    els['hud-coins'].style.transform = `scale(${1 + bump * 0.12})`;
    const cap = ST.stats.capacity(s), fill = Math.min(1, s.used / cap), full = ST.full(s);
    els['belly-fill'].style.width = (fill * 100).toFixed(1) + '%';
    els['belly-text'].textContent = full ? 'Full!' : `${s.used} / ${cap}`;
    els['hud-belly'].classList.toggle('full', full);
    els['hud-belly'].setAttribute('aria-label', `Belly ${s.used} of ${cap}${full ? ', full' : ''}`);
    const nd = ST.nextDiscovery(s), C2 = 2 * Math.PI * 45;
    els['grow-fg'].style.strokeDasharray = `${(nd ? nd.progress : 1) * C2} ${C2}`;
    // bird clock: fills as the next visit gets closer
    if (pier) {
      const every = ST.stats.bird(s).every, left = pier.bird || pier.gift ? 0 : Math.max(0, pier.birdT);
      const first = s.life.gifts === 0 && (pier.birdCount || 0) === 0;
      const total = first ? C.ECONOMY.birdFirstAfter : every, C3 = 2 * Math.PI * 44;
      els['bird-fg'].style.strokeDasharray = `${(1 - left / total) * C3} ${C3}`;
      els.birdclock.classList.toggle('here', !!(pier.bird || pier.gift));
      const info = pier.abilityInfo && pier.abilityInfo();
      const cool = els['btn-ability'].querySelector('.cool');
      if (info && cool) { const cd = pier.ability.cd / info.cooldown; cool.style.transform = `scaleY(${cd})`; els['btn-ability'].classList.toggle('ready', cd <= 0); }
    }
    if (pier && pier.player && pier.depthInfo && pier.mode !== 'title') {
      const d = pier.depthInfo(), lim = d.limit, tag = d.safe ? 'Safe zone' : d.place || (d.zone && d.zone.name);
      if (tag && els['zone-tag'].textContent !== tag) els['zone-tag'].textContent = tag;
      els['depth-ok'].style.height = (lim * 100).toFixed(1) + '%';
      els['depth-lim'].style.top = (lim * 100).toFixed(1) + '%';
      els['depth-lim'].hidden = lim > 0.995;
      els['depth-you'].style.top = (d.you * 100).toFixed(1) + '%';
      els['zone-tag'].classList.toggle('safe', !!d.safe); // the hub, from Critter Cove down to the daily chest
      drawDepthWarn(s, d, dt);
    } else drawDepthWarn(s, null, dt);
    drawMini(pier, dt);
    drawBoosts(s);
    drawNext(s);
    drawCycle(s);
    drawRace(pier);
    if (hud.atCove) {
      placeCrab();
      const vt = s.used ? fmt(ST.saleValue(s, 1, ST.special(G.today()))) : '0';
      if (els['crab-v'].textContent !== vt) els['crab-v'].textContent = vt;
      els['crab-sell'].setAttribute('aria-disabled', String(!s.used));
      els['crab-sell'].setAttribute('aria-label', s.used ? `Sell all your food for about ${vt} Critter Coins` : 'Sell: your belly is empty');
      const affordable = ST.shop(s).some(u => { const c = ST.cost(s, u.id); return c != null && s.coins >= c; });
      els['shop-dot'].hidden = !affordable;
      els['crab-buy'].classList.toggle('glow', affordable && !(s.tips || {}).shopOpened);
    }
  };

  // At your depth limit, a banner at the bottom of the screen says which animal can go deeper (owner,
  // 2026-12-30: "make a thing pop up at the bottom of the screen saying you have to be a *** animal or above to
  // swim at this depth"). It stays a moment after you swim up, so it does not flicker as you bob at the limit.
  let warnT = 0, warnFor = '', warnH = 0;
  const aOrAn = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
  function deeperAnimal(s) {
    const mine = ST.depthLimit(s, null, true);
    return C.ECONOMY.pierOrder.find(id => ST.depthLimit(s, id) > mine) || null;
  }
  function drawDepthWarn(s, d, dt) {
    const next = d && d.at && !d.place ? deeperAnimal(s) : null;
    if (next) { warnT = 1.2; if (next !== warnFor) {
      warnFor = next;
      const n = nameOf(next);
      els['dw-img'].src = art(next);
      els['dw-text'].textContent = `You have to be ${aOrAn(n)} or above to swim at this depth`;
      els['dw-sub'].textContent = s.have.includes(next) ? `Swim as your ${n} to go deeper` : 'Keep eating and growing to swim deeper';
      warnH = 0;
    } } else warnT = Math.max(0, warnT - (dt || 0));
    const on = warnT > 0 && !!warnFor;
    if (els['depth-warn'].hidden === on) { els['depth-warn'].hidden = !on; els.hud.classList.toggle('deep-warn', on); els.depth.classList.toggle('at', on); warnH = 0; }
    // the tip or note it would cover waits just above it (style.css reads --warn-h)
    if (on && !warnH) { warnH = els['depth-warn'].offsetHeight; els.hud.style.setProperty('--warn-h', warnH + 'px'); }
    if (!on) warnFor = '';
  }

  // the boosts running now, with the seconds left (rebuilt only when the set of boosts changes)
  let boostKey = '';
  function drawBoosts(s) {
    const on = C.BOOSTS.filter(b => ST.boostOn(s, b.id)), key = on.map(b => b.id).join();
    if (key !== boostKey) {
      boostKey = key;
      els.boosts.innerHTML = on.map(b => `<div class="boost-chip" data-b="${b.id}" title="${b.name}"><img src="${art(b.icon)}" alt="${b.name}"><b></b></div>`).join('');
    }
    for (const el of els.boosts.children) {
      const left = Math.ceil(s.boostT[el.dataset.b] || 0), b = el.querySelector('b');
      if (b.textContent !== left + 's') b.textContent = left + 's';
      el.classList.toggle('ending', left <= 5);
    }
  }

  hud.show = function (on) { els.hud.hidden = !on; };
  // a dot on the journal button: new animals to read about (on a phone there is no note for them)
  hud.journalDot = on => { if (els['btn-journal']) els['btn-journal'].classList.toggle('has-new', !!on); };

  // ---------- hints and toasts ----------
  // On a phone (the narrow layout, or a phone held sideways) the notes keep out of the way (owner, 2026-12-30:
  // "make sure there aren't to many pop ups on the mobile version because u can barely see"): one note at a time,
  // smaller, in one spot under the top bar, never over the middle of the water. Every note has a kind:
  //   alert  danger now (a hunter after you, a boss, a catch): shown at once, in place of whatever is up
  //   teach  how to play, mostly the first time: shown once the note before it has had its moment
  //   note   something good or worth a glance (coins, a badge, a finished task): its title only, briefly
  //   info   nice to know (new animals in the journal, a bird flying by, a place's description, Auto Sell's coins):
  //          not shown on a phone at all; the journal button gets a dot for new animals instead
  // A note that has to wait waits for the one before it; only the most important one waits, and not for long.
  // On a bigger screen nothing changes: hints along the bottom, and up to two notes in the middle.
  const PHONE = window.matchMedia('(max-width: 640px), (max-height: 480px)');
  hud.phone = () => PHONE.matches;
  const RANK = { info: 0, note: 1, teach: 2, alert: 3 };
  let slot = null, waiting = null;
  hud.noteLog = []; // what a phone showed, oldest first (for tests)
  function phoneNote(n) {
    if (!(n.kind in RANK)) n.kind = 'note';
    if (n.kind === 'info') return;
    const now = performance.now(), up = slot && slot.el.isConnected && !slot.gone;
    if (up && RANK[n.kind] < 3 && (now - slot.at < 1200 || RANK[n.kind] < slot.rank)) {
      if (!waiting || RANK[n.kind] >= RANK[waiting.kind] || now - waiting.at > 6000) waiting = Object.assign(n, { at: now });
      return;
    }
    showPhoneNote(n);
  }
  function showPhoneNote(n) {
    if (slot) dropSlot(slot, true);
    // a note still fading out would push this one down, over the middle of the screen: it goes at once
    for (const old of els.toasts.querySelectorAll('.toast.out')) old.remove();
    const r = RANK[n.kind], title = n.title, sub = r >= 2 ? n.sub : ''; // a plain note shows its title only
    const el = h('div', { class: 'toast slim k-' + n.kind }, `${n.img ? `<img src="${n.img}" alt="">` : ''}<div><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>`);
    els.toasts.appendChild(el);
    const ms = r === 1 ? 2200 : Math.min(r === 3 ? 4500 : 6000, n.ms || 4000);
    const me = slot = { el, rank: r, at: performance.now(), hint: !!n.hint, gone: false };
    me.timer = setTimeout(() => endSlot(me), ms);
    hud.noteLog.push(n.kind + ': ' + title); if (hud.noteLog.length > 40) hud.noteLog.shift();
  }
  function dropSlot(me, now) {
    if (me.gone) return;
    me.gone = true; clearTimeout(me.timer);
    if (now) me.el.remove(); else { me.el.classList.add('out'); setTimeout(() => me.el.remove(), 450); }
  }
  function endSlot(me) {
    dropSlot(me, false);
    if (slot !== me) return;
    slot = null;
    const w = waiting; waiting = null;
    if (w && performance.now() - w.at < 6000) setTimeout(() => { if (!slot) showPhoneNote(w); else phoneNote(w); }, 200);
  }
  let hintTimer = 0;
  hud.hint = function (text, ms, kind) {
    if (hud.phone()) { els.hint.textContent = text; phoneNote({ kind: kind || 'teach', title: text, ms, hint: true }); return; }
    clearTimeout(hintTimer);
    els.hint.textContent = text; els.hint.hidden = false;
    els.hint.classList.remove('in'); void els.hint.offsetWidth; els.hint.classList.add('in');
    if (ms) hintTimer = setTimeout(() => hud.clearHint(), ms);
  };
  hud.clearHint = () => {
    els.hint.hidden = true;
    if (slot && slot.hint) { const me = slot; dropSlot(me, true); slot = null; if (waiting) { const w = waiting; waiting = null; showPhoneNote(w); } }
  };
  hud.toastLog = [];
  hud.toast = function (title, sub, img, kind) {
    if (hud.phone()) { hud.toastLog.push(title + (sub ? ': ' + sub : '')); if (hud.toastLog.length > 30) hud.toastLog.shift(); phoneNote({ kind: kind || 'note', title, sub, img }); return; }
    const t = h('div', { class: 'toast' }, `${img ? `<img src="${img}" alt="">` : icon('star', 'big')}<div><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>`);
    els.toasts.appendChild(t);
    hud.toastLog.push(title + (sub ? ': ' + sub : '')); if (hud.toastLog.length > 30) hud.toastLog.shift(); // the last few notes, for tests
    // never more than two notes at once, so they never pile up over your animal: the oldest goes first
    const live = [...els.toasts.children].filter(x => !x.classList.contains('out'));
    for (const old of live.slice(0, Math.max(0, live.length - 2))) { old.classList.add('out'); setTimeout(() => old.remove(), 500); }
    setTimeout(() => t.classList.add('out'), 3600);
    setTimeout(() => t.remove(), 4200);
  };

  // ---------- panels ----------
  function open(cls, html, onClose) {
    hud.closePanel(true);
    hud.clearHint();
    A.sfx.open();
    G.pause(true);
    els.veil.hidden = false;
    panel = h('div', { class: 'panel ' + cls, role: 'dialog', 'aria-modal': 'true' }, html);
    const x = h('button', { class: 'round close', 'aria-label': 'Close' }, icon('close'));
    x.onclick = () => hud.closePanel();
    panel.prepend(x);
    els['panel-root'].appendChild(panel);
    onPanelClose = onClose || null;
    setTimeout(() => { const f = panel && panel.querySelector('[data-focus]') || x; f.focus(); }, 30);
    return panel;
  }
  hud.closePanel = function (quiet) {
    if (!panel) return;
    panel.remove(); panel = null; els.veil.hidden = true;
    if (!quiet) { A.sfx.close(); G.pause(false); }
    const cb = onPanelClose; onPanelClose = null; if (cb && !quiet) cb();
  };
  hud.isOpen = () => !!panel;

  // ---------- the Critter Cove Market: upgrades, boosts, and today's prices ----------
  // what an upgrade does now, and what the next level does: [now, next (null at the top level), unit]
  function upPreview(s, u) {
    const l = ST.lvl(s, u.id), top = l >= u.max, e0 = u.effect(l), e1 = top ? null : u.effect(l + 1);
    const x = v => 'x' + (+v.toFixed(2));
    switch (u.id) {
      case 'capacity': { const now = ST.stats.capacity(s); return [now, top ? null : now + e1 - e0, 'belly space']; }
      case 'speed': case 'mouth': case 'golden': case 'bloom':
        return [x(e0), top ? null : x(e1), { speed: 'speed', mouth: 'mouth size', golden: 'coins', bloom: 'plankton' }[u.id]];
      case 'magnet': return [e0 || 'none', e1, 'pull range'];
      case 'power': return [e0, e1, 'extra food per gulp'];
      case 'autogulp': { const f = v => v ? `${v.count} every ${+v.every.toFixed(1)} s` : 'off'; return [f(e0), top ? null : f(e1), '']; }
      case 'autosell': { const f = v => v ? Math.round(v * 100) + '% of the price' : 'off'; return [f(e0), top ? null : f(e1), '']; }
      case 'birdbuddy': { const f = v => `${v.coins} coins every ${v.every} s`; return [f(e0), top ? null : f(e1), '']; }
      case 'betterfish': { const f = v => Math.round(v * 100) + '%'; return [f(e0), top ? null : f(e1), 'of food golden']; }
      case 'morefish': return [x(e0), top ? null : x(e1), 'fish'];
      case 'growth': return [x(e0), top ? null : x(e1), 'growth'];
      case 'sneaky': { const f = v => Math.round(v * 100) + '%'; return [f(e0), top ? null : f(e1), 'hunter sight']; }
      case 'treasure': return [x(e0), top ? null : x(e1), 'chest coins'];
      case 'shell': { const f = v => Math.round(v * 100) + '%'; return [f(e0), top ? null : f(e1), 'of your food kept']; }
      case 'racer': return [x(e0), top ? null : x(e1), 'race rewards'];
      case 'boostkeep': return [x(e0), top ? null : x(e1), 'boost time'];
      case 'ability': return [x(e0), top ? null : x(e1), 'ability'];
    }
    return null;
  }
  function needMore(row, sel, cost, say) {
    A.sfx.nope(); row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake');
    const t = $(sel, row); t.textContent = `You need ${fmt(cost - G.state.coins)} more Critter Coins.`; t.classList.add('need');
    setTimeout(() => { if (t.isConnected) { t.textContent = say; t.classList.remove('need'); } }, 2600);
  }
  hud.openShop = function (tab) {
    const s = G.state;
    s.tips = s.tips || {}; s.tips.shopOpened = true;
    const p = open('shop', `<h2>Critter Cove Market</h2><p class="sub">The hermit crab sells upgrades here, at Critter Cove only. Critter Coins are play money.</p>
      <div class="mk-top"><div class="wallet"><img src="art/world/critter-coin.webp" alt=""><b id="wallet-n"></b></div>
      <div class="tabs mk-tabs" role="tablist"><button role="tab" data-t="ups">Upgrades</button><button role="tab" data-t="boosts">Boosts</button><button role="tab" data-t="prices">Prices</button></div></div>
      <div id="mk-body"></div>`);
    const body = $('#mk-body', p);
    let cur = tab || 'ups';
    p.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { A.sfx.tap(); cur = b.dataset.t; draw(); });
    function draw() {
      $('#wallet-n', p).textContent = fmt(s.coins);
      p.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur));
      body.replaceChildren();
      ({ ups: drawUps, boosts: drawBoostShop, prices: drawPrices })[cur](body);
    }
    function drawUps(box) {
      const list = h('div', { class: 'ups', id: 'ups' });
      box.appendChild(list);
      for (const u of ST.shop(s)) {
        const lvl = ST.lvl(s, u.id), cost = ST.cost(s, u.id), maxed = cost == null, pv = upPreview(s, u);
        const row = h('div', { class: 'up' + (maxed ? ' maxed' : '') });
        const pvHtml = pv ? `<span class="pv" aria-label="${maxed ? `Now ${pv[0]} ${pv[2]}, the most` : `Now ${pv[0]} ${pv[2]}, next ${pv[1]} ${pv[2]}`}"><b>${pv[0]}</b>${maxed ? '' : `<i aria-hidden="true">&rarr;</i><b class="nx">${pv[1]}</b>`} ${pv[2]}${maxed ? ', the most' : ''}</span>` : '';
        row.innerHTML = `<div class="up-ic"><img src="${art(u.icon)}" alt="" title="${u.iconWhy ? nameOf(u.icon) + ': ' + u.iconWhy : ''}"></div>
          <div class="up-name"><b>${u.name}</b><span class="say">${u.say}</span>${pvHtml}</div>
          <div class="lv" aria-label="Level ${lvl} of ${u.max}"><span>Lv ${lvl} of ${u.max}</span><i><i style="width:${(100 * lvl / u.max).toFixed(1)}%"></i></i></div>
          <button class="buy" ${maxed || s.coins < cost ? 'aria-disabled="true"' : ''} ${list.children.length ? '' : 'data-focus'}>${maxed ? 'Max' : `<img src="art/world/critter-coin.webp" alt="">${fmt(cost)}`}</button>`;
        $('.buy', row).onclick = () => {
          if (maxed) return;
          if (!ST.buy(s, u.id)) return needMore(row, '.up-name .say', cost, u.say);
          A.sfx.buy(); shownCoins = s.coins; G.onBought(u);
          draw();
          const again = $('#ups', box) && [...$('#ups', box).children][ST.shop(s).findIndex(x => x.id === u.id)];
          if (again) again.classList.add('bought');
        };
        list.appendChild(row);
      }
      // the next upgrade opens after more Critter Coins earned in all (C.UPGRADES opensAt), never by itself
      const nx = ST.nextUpgrade(s);
      if (!list.children.length) list.appendChild(h('p', { class: 'empty' }, 'Fill your belly, then trade your food at Critter Cove. Upgrades open after your first trade. Boosts are ready now.'));
      else if (nx) list.appendChild(h('p', { class: 'soon' }, `Earn ${fmt(nx.coins)} more Critter Coins and the next upgrade opens.${nx.after ? ` ${nx.after} more after that.` : ''}`));
    }
    function drawBoostShop(box) {
      box.appendChild(h('p', { class: 'mk-note' }, 'Short power-ups. Buying one while it runs adds more time. Prices grow as your animal grows.'));
      const g = h('div', { class: 'boost-shop' });
      C.BOOSTS.forEach((b, i) => {
        const cost = ST.boostCost(s, b.id), on = ST.boostOn(s, b.id);
        const card = h('div', { class: 'bcard' + (on ? ' on' : '') });
        card.innerHTML = `<img src="${art(b.icon)}" alt="" title="${nameOf(b.icon)}: ${b.iconWhy}"><b>${b.name}</b><span class="say">${b.say}</span>
          <span class="why">${nameOf(b.icon)}: ${b.iconWhy}.</span>${on ? `<span class="left">Running: ${Math.ceil(s.boostT[b.id])} seconds left</span>` : ''}
          <button class="buy" ${s.coins < cost ? 'aria-disabled="true"' : ''} ${i ? '' : 'data-focus'}><img src="art/world/critter-coin.webp" alt="">${fmt(cost)}</button>`;
        $('.buy', card).onclick = () => {
          if (!ST.buyBoost(s, b.id)) return needMore(card, '.say', cost, b.say);
          A.sfx.buy(); shownCoins = s.coins; G.onBoost(b);
          draw();
        };
        g.appendChild(card);
      });
      box.appendChild(g);
      const day = G.today(), free = ST.dailyBoost(day), left = ST.dailyLeft(s, G.now());
      const hrs = Math.floor(left / 3600e3), mins = Math.ceil((left % 3600e3) / 60e3);
      box.appendChild(h('p', { class: 'note' }, !left
        ? `The daily chest, below the leaderboard under Critter Cove, has ${fmt(ST.dailyCoins(s))} Critter Coins and a free ${free.name} waiting.`
        : `The daily chest fills again in ${hrs ? `${hrs} h ${mins} min` : `${mins} min`}: ${E.daily.hours} hours after you open it. Missing a day is fine: nothing is lost.`));
    }
    function drawPrices(box) {
      const day = G.today(), spec = ST.special(day), mul = ST.stats.coinMul(s) * (ST.boostOn(s, 'market') ? 2 : 1);
      box.appendChild(h('p', { class: 'mk-note' }, `What the hermit crab pays for each piece of food. Today's special, <b>${foodName(spec).toLowerCase()}</b>, pays ${Math.round(E.special.extra * 100)} percent more. The special changes every day.`));
      const t = h('div', { class: 'prices' });
      for (const k of E.special.foods) {
        const f = C.FOOD[k], each = f.value * (k === spec ? 1 + E.special.extra : 1) * mul;
        const eaters = E.pierOrder.filter(id => (ST.animal(s, id) || { diet: [] }).diet.includes(k));
        const w = ST.worth(s, k), mine = w > 0, zone = ST.zoneAt(FOOD_AT[k] || 0);
        const row = h('div', { class: 'price' + (k === spec ? ' special' : '') + (mine ? ' mine' : '') });
        const you = w >= 1 ? 'You eat this.' : w > 0 ? `You eat this too, at ${w === 0.5 ? 'half' : 'a quarter'} the worth.` : `For the ${andList(eaters.map(nameOf))}.`;
        row.innerHTML = `<img src="${foodSrc(k)}" alt=""><div><b>${foodName(k)}</b><span>Lives in the ${zone.name}. ${you}</span></div>
          ${k === spec ? '<em>Special</em>' : '<span></span>'}<b class="each"><img src="art/world/critter-coin.webp" alt="">${+each.toFixed(1)}</b>`;
        t.appendChild(row);
      }
      box.appendChild(t);
      const v = Object.keys(s.belly).reduce((a, k) => a + C.FOOD[k].value * (s.bellyW && s.bellyW[k] != null ? s.bellyW[k] : s.belly[k]) * (k === spec ? 1 + E.special.extra : 1), 0);
      const extra = [];
      if (ST.lvl(s, 'golden')) extra.push(`Golden Gulp adds ${Math.round((ST.stats.coinMul(s) - 1) * 100)} percent`);
      if (ST.boostOn(s, 'market')) extra.push(`Busy Market doubles everything for ${Math.ceil(s.boostT.market)} more seconds`);
      if (ST.lvl(s, 'betterfish')) extra.push(`Golden food sells for ${E.golden.coins} times as much`);
      box.appendChild(h('p', { class: 'note' }, `${s.used ? `The food in your belly now is worth ${fmt(Math.round(v * mul))} Critter Coins.` : 'Your belly is empty.'}${extra.length ? ' ' + extra.join('. ') + '.' : ''}`));
    }
    draw();
  };

  // ---------- journal ----------
  hud.openJournal = function (tab) {
    hud.journalDot(false);
    const board = window.GULP_BOARD.enabled; // both copies have a leaderboard now (src/core/board.js)
    if (tab === 'board' && !board) tab = 'records';
    const p = open('journal', `<div class="tabs" role="tablist">
        <button role="tab" data-t="animals">Animals</button><button role="tab" data-t="records">My Records</button><button role="tab" data-t="badges">Badges</button>${board ? '<button role="tab" data-t="board">Leaderboard</button>' : ''}<button role="tab" data-t="map">Ocean Map</button></div>
      <div class="tab-body" id="tab-body"></div>`);
    p.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { A.sfx.tap(); show(b.dataset.t); });
    function show(t) {
      p.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t));
      const body = $('#tab-body', p);
      body.innerHTML = '';
      ({ animals: drawAnimals, records: drawRecords, badges: drawBadges, board: drawBoard, map: drawMap })[t](body);
    }
    show(tab || 'animals');
  };
  function drawAnimals(body) {
    const s = G.state, R = window.GULP_ROSTER;
    const met = s.found.length + (s.seen || []).length;
    body.innerHTML = `<h2>Discovery Journal</h2><p class="sub">${met} of ${R.length} Currents and Critters animals met. Tap one you have met to read about it.</p><p class="msg" id="j-msg" hidden></p>`;
    const msg = $('#j-msg', body);
    for (const hab of C.HABITATS) {
      const list = R.filter(a => a.habitat === hab.id);
      const sec = h('section', { class: 'hab' + (hab.built ? '' : ' locked') });
      sec.innerHTML = `<h3><img src="art/world/${hab.badge}.webp" alt="">${hab.name}${hab.built ? '' : ` <small>${icon('lock')} Coming later</small>`}</h3>`;
      const grid = h('div', { class: 'grid' });
      for (const a of list) {
        const known = s.found.includes(a.id) || (s.seen || []).includes(a.id);
        const b = h('button', { class: 'cell' + (known ? '' : ' unknown') + (s.animal === a.id ? ' me' : ''), 'aria-label': known ? nameOf(a.id) : 'Not met yet' },
          `<img src="${art(a.id)}" alt=""><span>${known ? nameOf(a.id) : '?'}</span>`);
        b.onclick = () => {
          if (known) return hud.openAnimal(a.id);
          A.sfx.nope();
          msg.textContent = hab.built ? 'Keep exploring the Pier to meet this animal.' : `This animal lives in the ${hab.name}. You will get there on a later Ocean Cycle, or you may spot it visiting the Pier.`;
          msg.hidden = false;
        };
        grid.appendChild(b);
      }
      sec.appendChild(grid); body.appendChild(sec);
    }
    const p = R.find(a => a.id === 'emperor-penguin');
    if (p) body.appendChild(h('p', { class: 'note' }, 'Emperor Penguins live in Antarctica, at the other end of the world from the Arctic, so they have their own page later.'));
  }
  hud.openAnimal = function (id) {
    const s = G.state, a = ST.animal(s, id), F = factOf(id);
    const playable = a.kind === 'playable' && s.have.includes(id); // grown into on this Ocean Cycle
    const p = open('animal', `<div class="hero-art"><img src="${art(id)}" alt="${nameOf(id)}"></div>
      <h2>${nameOf(id)}</h2><p class="fam">${F.family || a.family}${a.kind === 'bird' ? ', a visitor that brings gifts' : ''}</p>
      <p class="fact">${F.fact || ''}</p>
      ${a.feed ? `<p class="feed"><b>How it eats in ${GAME}:</b> ${a.feed}.</p>` : ''}
      ${abilityBox(id)}
      ${visitorNote(id)}
      <div class="row">
        ${playable && s.animal !== id ? `<button class="pill gold" id="swim" data-focus>Swim as ${nameOf(id)}</button>` : ''}
        <button class="pill" id="back" ${playable && s.animal !== id ? '' : 'data-focus'}>Back to the journal</button>
      </div>`);
    $('#back', p).onclick = () => hud.openJournal('animals');
    const sw = $('#swim', p);
    if (sw) sw.onclick = () => { hud.closePanel(); G.switchAnimal(id); };
  };
  // an animal's special ability: what it does in the game, and what the real animal does, with the source
  function abilityBox(id, isNew) {
    const B = C.ABILITIES[id];
    if (!B) return '';
    return `<div class="ab-box"><p class="ab-name">${icon('star')}<span><small>${isNew ? 'New ability' : 'Special ability'}</small><b>${B.name}</b></span></p>
      <p><b>In the game:</b> ${B.game}</p><p><b>In the wild:</b> ${B.wild}</p><p class="ab-src">From: ${B.source}</p></div>`;
  }
  // Animals that are not yours to play say what they do in the game: where each hunts, walks or swims, worked out
  // from the config so it always matches the game, then what is real about it (owner, 2026-12-29: more hunters,
  // different in each place, and animals on the bottom). Real-world lines name only what is documented; who
  // hunts which of your animals is the game's own idea, and says so.
  const WILD = {
    sailfish: 'Real sailfish hunt schooling fish like sardines, slashing through the school with their long bills.',
    barracuda: 'Real great barracuda often live around coral reefs.',
    'giant-squid': "Real giant squid live in the deep, dark ocean and catch fish and other squid with their two long tentacles. Which of your animals it hunts is this game's idea.",
    'king-crab': "Real king crabs live in cold northern seas, some kinds far down in the deep. Meeting one under this pier is this game's idea.",
    'sea-urchin': 'Real sea urchins graze on kelp, and their sharp spines protect them.',
    'great-white-shark': 'Real great white sharks also hunt along kelp forests, and they can dive very deep.'
  };
  const FLOOR_AT = { pier: 'the bottom of the Pier', kelp: 'the floor of the Kelp Garden', deep: 'the floor of the Deep Ocean' };
  function visitorNote(id) {
    const s = G.state, B = C.BIGFISH[id], out = [], para = t => `<p class="feed">${t}</p>`;
    if (id === 'bobtail-squid') return para('<b>At the Pier:</b> lives over the sand in the Sandy Deep, food for the Bottlenose Dolphin. Squid jet backward, arms trailing.');
    if (s.found.includes(id)) return '';
    const preyOf = k => andList(C.BIGFISH[k].hunts.map(nameOf)), orList = k => andList(C.BIGFISH[k].hunts.map(nameOf)).replace(/ and ([^,]+)$/, ' or $1');
    const hide = 'Hide in a sardine school or by the pier post: hunters have a hard time picking one fish out of a crowd, and small fish shelter among pier posts.';
    if (id === 'goliath-grouper') out.push(`<b>At the Pier:</b> goliath groupers wait among the Deep Pilings. One never chases you: when a ${orList('pier-grouper')} swims close, it shakes, then charges in a straight line and stops. Swim to the side when it shakes! Real goliath groupers do live around pier pilings, bridges and wrecks, and mostly eat slow prey like crabs, and fish too. Charging at your animals is this game's idea.`,
      `<b>In the Boss Arena:</b> the boss gulps adult mullet, then stays still while it swallows: bump its tail then, ${B.hp} times. Each hit makes it boom, and the boom pushes you back. When its red ring stops, swim to the side.`);
    if (id === 'great-white-shark') out.push(`<b>At the Pier:</b> great white sharks hunt the ${preyOf('pier-shark')} over the Sandy Deep. Great white sharks sometimes attack dolphins in the wild, but it is uncommon, and many dolphins get away with only scars.`,
      `<b>In the Boss Arena:</b> the boss feels fast swimming near it, so creep up slowly. It charges at adult bunker and glides on after: bump its tail then, ${B.hp} times. When its red ring stops, swim to the side.`);
    // where it hunts: the Pier, and each place it lives in
    for (const [k, b] of Object.entries(C.BIGFISH)) {
      if (b.role !== 'hunter' || (b.art || k) !== id) continue;
      if (C.PIER_FISH.some(f => f.id === k) && k !== 'pier-grouper' && k !== 'pier-shark') {
        const small = b.hunts.some(a => E.shelter.who.includes(a));
        out.push(`<b>At the Pier:</b> a hunter that goes after the ${preyOf(k)}. It chases you for a few seconds, then gives up and swims away.${small ? ' ' + hide : ''}`);
      }
      for (const P of C.PLACES) if ((P.hunters || {})[k]) out.push(`<b>In the ${P.name}:</b> ${P.hunters[k] > 1 ? 'they hunt' : 'it hunts'} the ${preyOf(k)}. When one shakes, turn away!`);
    }
    // on the bottom
    const floors = Object.keys(C.CRAWLERS).filter(k => C.CRAWLERS[k].some(d => d.id === id));
    if (floors.length) {
      const d = C.CRAWLERS[floors[0]].find(q => q.id === id);
      out.push(`<b>On the bottom:</b> ${d.speed ? 'it walks' : 'it sits on'} ${andList(floors.map(k => FLOOR_AT[k]))}. ${d.speed ? 'It pinches' : 'Its spines prick'} whatever swims into it, and you drop some food.`);
    }
    // harmless visitors
    for (const P of C.PLACES) if (P.visitors && P.visitors.from.includes(id)) out.push(`<b>In the ${P.name}:</b> one of the animals that swim there. It does not hunt you.`);
    const deep = ST.deepLife(s);
    if (deep.swim.includes(id) || deep.still === id) out.push(`<b>In the Deep Ocean:</b> it ${deep.still === id ? 'grows on the bottom' : 'swims there'} on this Ocean Cycle, and it does not hunt you. The way down is the little cave in the Pier's bottom-left corner.`);
    // grown-up mullet and bunker, the big meals
    if (B && B.role === 'prey') {
      const zone = ST.zoneAt(FOOD_AT[B.food] || 0.5).name;
      const eaters = E.pierOrder.filter(a => (ST.animal(s, a) || { diet: [] }).diet.includes(B.food)).map(nameOf);
      out.push(`<b>At the Pier:</b> grown-up ${nameOf(id).toLowerCase()} swim in the ${zone}, where ${andList(eaters)} catch them.`);
    }
    if (out.length && WILD[id]) out.push(WILD[id]);
    return out.map(para).join('');
  }
  function drawRecords(body) {
    const s = G.state, L = s.life;
    const mins = Math.floor(L.played / 60);
    const rows = [
      ['Food gulped', fmt(L.food)], ['Critter Coins earned', fmt(L.coins)], ['Trades at Critter Cove', fmt(L.sales)],
      ['Upgrades bought', fmt(L.upgrades)], ['Bird gifts caught', fmt(L.gifts)], ['Leaps out of the water', fmt(L.leaps || 0)],
      ['Sardines caught', fmt(L.byFood.smallfish || 0)], ['Big fish caught', fmt((L.byFood.bigfish || 0) + (L.byFood.bigmullet || 0) + (L.byFood.bigbunker || 0))],
      ['Squid caught', fmt(L.byFood.squid || 0)], ['Got away from hunters', fmt(L.escapes || 0)],
      ['Hid in a sardine school', fmt(L.hidSchool || 0)], ['Hid by the pier post', fmt(L.hidPosts || 0)],
      ['Crab\'s tasks done', fmt(L.tasksDone || 0)], ['Daily chests opened', fmt(L.chests || 0)], ['Boosts used', fmt(L.boosts || 0)],
      ['Bosses beaten', fmt(Object.values(L.bosses || {}).reduce((a, b) => a + b, 0))], ['Hits on a boss\'s tail', fmt(L.bossHits || 0)], ['Deepest zone', ST.zoneAt(L.deepest || 0).name],
      ['Places explored', `${(L.places || []).length} of ${C.PLACES.length}`], ['Ring Races finished', fmt(L.races || 0)], ['Most rings in a race', fmt(L.bestRace || 0)], ['Hidden chests found', fmt(L.hidden || 0)],
      ['Deep Treasures opened', fmt(L.deepChests || 0)],
      ['Growth points', fmt(L.grow || 0)],
      ['Animals met', `${s.found.length + (s.seen || []).length} of ${window.GULP_ROSTER.length}`], ['Biggest belly', fmt(L.maxCap)],
      ['Time played', mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`]
    ];
    body.innerHTML = `<h2>My Records</h2><p class="sub">Your own best numbers, saved on this device.</p>
      <div class="stats">${rows.map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('')}</div>
      ${window.GULP_BOARD.enabled ? '<p class="note">To compare Critter Coins with other players, open the Leaderboard tab.</p>' : ''}`;
  }
  function drawBadges(body) {
    const s = G.state;
    body.innerHTML = `<h2>Badges</h2><p class="sub">${s.ach.length} of ${C.ACHIEVEMENTS.length} earned.</p>`;
    const g = h('div', { class: 'badges' });
    for (const a of C.ACHIEVEMENTS) {
      const got = s.ach.includes(a.id);
      g.appendChild(h('div', { class: 'badge' + (got ? ' got' : '') }, `${icon(got ? 'star' : 'lock')}<b>${a.name}</b><span>${a.hint || ''}</span>`));
    }
    body.appendChild(g);
  }
  // ---------- leaderboard (src/core/board.js keeps it in the artifact's shared database) ----------
  function drawBoard(body) {
    const B = window.GULP_BOARD, s = G.state, site = B.kind === 'site';
    body.innerHTML = `<h2>Leaderboard</h2><p class="sub">${site ? `Critter Coins earned by everyone who plays ${GAME} on the Currents and Critters website: one row for each player, on every device they sign in on.` : `Critter Coins earned by everyone who plays this copy of ${GAME}.`} The same board stands in the water next to Critter Cove.</p><div id="lb"><div id="lb-list"></div><div class="join" id="lb-me"></div></div>`;
    const box = $('#lb-list', body), me = $('#lb-me', body);
    const line = (cls, text) => { const e = h('p', { class: cls }); e.textContent = text; return e; };
    let meKey = null;
    // your own row: join with a nickname, change it, or leave
    function drawMe() {
      me.replaceChildren();
      const editor = (label, onSave) => {
        const row = h('div', { class: 'name-row' }), inp = nameInput(), note = h('p', { class: 'name-note' });
        inp.value = window.GULP_NAMES.allowed(s.board.nick) ? s.board.nick : '';
        note.textContent = NAME_NOTE;
        wireName(inp, note);
        const dice = h('button', { class: 'pill', type: 'button' }, 'Make one up');
        dice.onclick = () => { A.sfx.tap(); inp.value = window.GULP_NAMES.made(); note.classList.remove('bad'); note.textContent = NAME_NOTE; };
        const ok = h('button', { class: 'pill gold', type: 'button' }, label);
        const commit = () => { const n = checkName(inp, note); if (n) onSave(n); };
        ok.onclick = commit;
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
        row.append(inp, dice, ok);
        me.append(row, note);
      };
      if (site && !ACC().signedIn) {
        // a guest is not on the board: signing in is the way on
        me.appendChild(line('', 'Sign in or create an account to put your name on the leaderboard. Guests can look at it.'));
        const row = h('div', { class: 'row' });
        const go = h('button', { class: 'pill gold', type: 'button', id: 'lb-signin' }, 'Sign in or create an account');
        go.onclick = () => { A.sfx.tap(); hud.openAccount('pick'); };
        row.append(go); me.appendChild(row);
      } else if (s.board.on) {
        me.appendChild(line('', `You are on the leaderboard as ${s.board.nick}.`));
        editor('Change name', n => { A.sfx.buy(); B.rename(s, n); G.save(); drawMe(); });
        const row = h('div', { class: 'row' });
        const lv = h('button', { class: 'pill' }, 'Leave the leaderboard'); lv.onclick = () => { A.sfx.tap(); B.leave(s); G.save(); drawMe(); };
        row.append(lv); me.appendChild(row);
      } else if (B.canWrite === false) {
        if (!site) me.appendChild(line('', `You can look at the leaderboard. To join it, the person who shared ${GAME} with you needs to make you a Contributor.`));
      } else {
        me.appendChild(line('', 'Type a nickname, or tap Make one up, to join the leaderboard.'));
        editor('Join', n => { A.sfx.buy(); B.join(s, n); G.save(); drawMe(); });
      }
      if (B.note) me.appendChild(line('soon', B.note));
      me.appendChild(line('note', site
        ? `Only your nickname and your game numbers are shared. Use a nickname, not a real name. Your account keeps your place on the board, the same on every device you sign in on. Each player's game sends its own score and the server checks it, but this board is for fun, not an official ranking. You can leave it any time.`
        : `Only your nickname and your game numbers are shared. Use a nickname, not a real name. Each player's own game sends its score, so this board is for fun among the people ${GAME} is shared with, not an official ranking. You can leave it any time.`));
      meKey = [s.board.on, s.board.nick, B.canWrite, B.note, site && ACC().signedIn].join('|');
    }
    function render() {
      if (!box.isConnected) { B.off(render); return; }
      box.replaceChildren();
      // 'slow' with no rows yet is the first look at the board still on its way (a game server waking up), not an empty board
      const first = B.status === 'loading' || (site && B.status === 'idle') || (B.status === 'slow' && !B.rows.length);
      if (first || B.status === 'unavailable' || B.status === 'idle' || B.status === 'error') {
        me.replaceChildren(); meKey = null;
        if (first) box.appendChild(line('soon', B.status === 'slow' ? 'Still loading the leaderboard...' : 'Loading the leaderboard...'));
        else if (B.status === 'error' || site) box.appendChild(line('empty', 'The leaderboard could not be reached just now. Your progress is saved on this device either way.'));
        else box.appendChild(line('empty', `The leaderboard works when ${GAME} is opened on claude.ai by someone who is signed in. Your own numbers are on the My Records tab.`));
        return;
      }
      if (B.status === 'slow') box.appendChild(line('soon', 'The leaderboard is taking a while to load, so it may be out of date.'));
      const list = h('ol', { class: 'board' });
      B.rows.forEach((r, i) => {
        const li = h('li', { class: r.id === B.me ? 'mine' : '' });
        li.innerHTML = `<span class="rank">${i + 1}</span><img alt=""><span class="nick"></span><span class="score"><img src="art/world/critter-coin.webp" alt=""><b></b></span>`;
        li.querySelector('img').src = art(r.animal);
        li.querySelector('.nick').textContent = r.nick + (r.id === B.me ? ' (you)' : '');
        li.querySelector('.score b').textContent = fmt(r.coins);
        list.appendChild(li);
      });
      if (!B.rows.length) box.appendChild(line('empty', 'Nobody is on the leaderboard yet.'));
      else box.appendChild(list);
      // on the website the board can be long: where you are when you are not in the top rows
      if (site && s.board.on && B.rank > B.rows.length) box.appendChild(line('rank-line', `You are number ${fmt(B.rank)} of ${fmt(B.total)} players.`));
      if (site && !B.kept) box.appendChild(line('soon', 'This leaderboard starts fresh when the game server restarts.'));
      // the name box is rebuilt only when something about it changed, and never under a player's fingers
      const key = [s.board.on, s.board.nick, B.canWrite, B.note, site && ACC().signedIn].join('|');
      if (key !== meKey && !me.contains(document.activeElement)) drawMe();
    }
    B.on(render); B.start(); render();
  }
  function drawMap(body) {
    const s = G.state;
    body.innerHTML = `<h2>Ocean Map</h2><p class="sub">The Pier has five zones, from the sunny water at the top down to the sand. Bigger animals can swim deeper.</p>`;
    drawZones(body, s);
    body.appendChild(h('h3', { class: 'zones-h' }, 'Places to explore'));
    const pm = h('ol', { class: 'map zones places' });
    for (const P of C.PLACES) {
      const can = ST.placeOpen(s, P.id, null, true), been = (s.life.places || []).includes(P.id);
      const zone = ST.zoneAt(Math.min(P.depth, 0.99)).name;
      const li = h('li', { class: (can ? 'open' : 'locked') + (been ? '' : ' new') });
      li.innerHTML = `<img src="art/world/${P.art}.webp" alt="" class="scene"><div><b></b><span></span></div>${can ? (been ? icon('check') : '') : icon('lock')}`;
      li.querySelector('b').textContent = P.name;
      li.querySelector('span').textContent = `${P.lives} ${P.side === 'corner' ? "The way down is the little cave in the Pier's bottom-left corner." : `The passage is on the Pier's ${P.side} edge, in the ${zone}.`}` + (can ? (been ? '' : ' Not explored yet.') : ` Grow into the ${nameOf(P.from)} to go in.`);
      pm.appendChild(li);
    }
    body.appendChild(pm);
    // Ocean Cycles: what this one gives, what the next one needs, and who swims in the Deep Ocean on each
    const st = ST.cycleState(s), deepNow = ST.deepLife(s), deepNext = C.DEEP_LIFE[st.next % C.DEEP_LIFE.length];
    const deepNames = d => andList(d.swim.map(nameOf));
    body.appendChild(h('h3', { class: 'zones-h' }, 'Ocean Cycles'));
    const oc = h('ol', { class: 'map cycles' });
    oc.appendChild(h('li', { class: 'open here' }, `<img src="${art(st.top)}" alt=""><div><b>${st.cycle ? 'Ocean Cycle ' + st.cycle : 'Your first time through'}</b><span>Food counts ${st.food} times. Animals this time: ${andList(ST.cycleAnimals(s).map(nameOf))}. In the Deep Ocean: ${deepNames(deepNow)}.</span></div>`));
    oc.appendChild(h('li', { class: st.ready ? 'open' : 'locked' }, `<img src="art/world/critter-coin.webp" alt=""><div><b>Next: Ocean Cycle ${st.next}</b><span>Grow into the ${nameOf(st.top)} and save ${fmt(st.need)} Critter Coins (they are spent). You start again as a Mullet, food counts ${st.nextFood} times${st.newNext.length ? `, the ${andList(st.newNext.map(nameOf))} can be grown into` : ''}, and ${deepNames(deepNext)} swim in the Deep Ocean. The biggest animal of a cycle, and an animal new to it, take as long to grow into as before.</span></div>${st.ready ? '' : icon('lock')}`));
    body.appendChild(oc);
    body.appendChild(h('h3', { class: 'zones-h' }, 'More habitats, in a later version'));
    const m = h('ol', { class: 'map' });
    for (const hab of C.HABITATS) {
      const here = hab.id === s.habitat;
      m.appendChild(h('li', { class: (hab.built ? 'open' : 'locked') + (here ? ' here' : '') },
        `<img src="art/world/${hab.badge}.webp" alt=""><div><b>${hab.name}</b><span>${here ? 'You are here' : hab.built ? 'Open' : 'Not built yet'}</span></div>${hab.built ? '' : icon('lock')}`));
    }
    body.appendChild(m);
  }
  function drawZones(body, s) {
    const lim = ST.depthLimit(s, null, true), been = s.life.zones || [];
    const z = h('ol', { class: 'map zones' });
    for (const zone of C.ZONES) {
      const reach = zone.from < lim - 0.02, here = been.includes(zone.id);
      const li = h('li', { class: (reach ? 'open' : 'locked') + (here ? '' : ' new') });
      li.innerHTML = `<img src="${art(zone.icon)}" alt=""><div><b></b><span></span></div>${reach ? (here ? icon('check') : '') : icon('lock')}`;
      li.querySelector('b').textContent = zone.name;
      li.querySelector('span').textContent = zone.lives + (reach ? (here ? '' : ' Not explored yet.') : ' Too deep for your animal for now.');
      li.querySelector('div').appendChild(h('em', { class: 'zone-special' }, 'Only here: ' + zone.special));
      z.appendChild(li);
    }
    body.appendChild(z);
  }

  // ---------- settings ----------
  // Full screen (owner, 2026-12-30: "it needs to fill out the entire screen"). Where the browser lets a page go
  // full screen (Android, tablets, computers), Settings has a button for it. An iPhone does not let a page hide
  // its browser's bars (and Chrome on an iPhone also keeps gray strips over the notch and the home bar), so there
  // Settings says how to add the game to the Home Screen: opened from there it has no browser bars at all
  // (manifest.webmanifest and the apple-mobile-web-app tags in index.html). Inside the claude.ai page (a frame)
  // neither applies, so neither shows.
  const d0 = document;
  const fullScreenOn = () => !!(d0.fullscreenElement || d0.webkitFullscreenElement);
  const installed = () => navigator.standalone === true || window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  function fullScreenRow() {
    let framed = true;
    try { framed = window.self !== window.top; } catch (err) { /* a frame we cannot look out of */ }
    if (installed()) return '';
    if (d0.fullscreenEnabled || d0.webkitFullscreenEnabled) return `<div class="set two"><span>Full screen<small>Hide the browser's bars while you play</small></span><button class="pill" id="fullscreen">${fullScreenOn() ? 'Leave full screen' : 'Full screen'}</button></div>`;
    if (!framed && G.touch) return `<p class="note" id="home-screen-tip">To fill the whole screen, add ${GAME} to your Home Screen: open your browser's Share menu and choose Add to Home Screen. Opened from there, it has no browser bars.</p>`;
    return '';
  }
  hud.openSettings = function () {
    const s = G.state, o = s.settings;
    const p = open('settings', `<h2>Settings</h2>
      ${row('music', 'Music', 'musicVol')}${row('sfx', 'Sound effects', 'sfxVol')}
      <label class="set"><span>Hunters and bosses<small>Barracuda, bonito, sailfish and tarpon chase every animal but the dolphin for a few seconds, then give up. Goliath groupers wait by the pilings and charge, great white sharks hunt the roosterfish and the dolphin, and the Boss Arena has two bosses. Being caught only empties your belly</small></span><input type="checkbox" id="hunters" ${o.hunters !== false ? 'checked' : ''}></label>
      <label class="set"><span>Calm mode<small>Fewer splashes and no screen shake</small></span><input type="checkbox" id="calm" ${o.calm ? 'checked' : ''}></label>
      ${fullScreenRow()}
      ${site() ? '<div class="set two acct" id="acct-row"></div>' : ''}
      <p class="note">The music is the Currents and Critters theme song. ${!site() ? GAME + ' saves on this device.' : ACC().signedIn ? 'Your game is saved to your account.' : 'Guest games are not saved.'} There is no chat, no ads, and nothing to buy with real money. Critter Coins are play money.</p>
      <div class="row"><button class="pill gold" id="resume" data-focus>Keep playing</button><button class="pill" id="reset">Start over</button></div>`);
    function row(k, label, vol) {
      return `<div class="set"><span>${label}</span><input type="range" min="0" max="100" value="${Math.round((o[vol] == null ? A.opts[vol] : o[vol]) * 100)}" id="${k}-vol" aria-label="${label} volume"><input type="checkbox" id="${k}" ${o[k] ? 'checked' : ''} aria-label="${label} on"></div>`;
    }
    for (const k of ['music', 'sfx']) {
      $('#' + k, p).onchange = e => { o[k] = e.target.checked; G.applySettings(); };
      $('#' + k + '-vol', p).oninput = e => { o[k + 'Vol'] = e.target.value / 100; G.applySettings(); };
    }
    $('#calm', p).onchange = e => { o.calm = e.target.checked; G.applySettings(); };
    const fs = $('#fullscreen', p);
    if (fs) {
      const label = () => { fs.textContent = fullScreenOn() ? 'Leave full screen' : 'Full screen'; };
      fs.onclick = () => {
        const d = document, el = d.documentElement;
        const go = fullScreenOn() ? (d.exitFullscreen || d.webkitExitFullscreen) : (el.requestFullscreen || el.webkitRequestFullscreen);
        try { const r = go && go.call(fullScreenOn() ? d : el); if (r && r.catch) r.catch(() => {}); } catch (err) { /* the browser said no: nothing changes */ }
      };
      d0.addEventListener('fullscreenchange', label); d0.addEventListener('webkitfullscreenchange', label);
    }
    $('#hunters', p).onchange = e => { o.hunters = e.target.checked; G.applySettings(); };
    // the website: who is signed in, or a way to sign in
    const acct = $('#acct-row', p);
    if (acct) {
      const AC = ACC(), who = h('span'), small = h('small'), btns = h('span', { class: 'acct-btns' });
      who.textContent = AC.signedIn ? (AC.how === 'google' ? 'Signed in with Google' : 'Signed in as ' + AC.name) : 'Playing as a guest';
      small.textContent = AC.signedIn ? 'Your game and your place on the leaderboard are the same on every device you sign in on.' : 'Guest games are not saved. Sign in or create an account to keep this one.';
      who.appendChild(small);
      if (AC.signedIn) {
        if (AC.how === 'password') { const m = h('button', { class: 'pill', type: 'button', id: 'addmail' }, 'Recovery email'); m.onclick = () => { A.sfx.tap(); hud.openRecoveryEmail(); }; btns.appendChild(m); }
        const so = h('button', { class: 'pill', type: 'button', id: 'signout' }, 'Sign out');
        so.onclick = async () => { A.sfx.tap(); G.save(); busy(so, 'Signing out...'); await AC.signOut(); startAgain(); };
        btns.appendChild(so);
      } else {
        const si = h('button', { class: 'pill gold', type: 'button', id: 'signin' }, 'Sign in');
        si.onclick = () => { A.sfx.tap(); hud.openAccount('pick'); };
        btns.appendChild(si);
      }
      acct.append(who, btns);
    }
    $('#resume', p).onclick = () => hud.closePanel();
    $('#reset', p).onclick = () => hud.confirm('Start over from the beginning?', 'All your coins, upgrades and animals will be gone.', 'Start over', () => G.reset());
  };
  hud.confirm = function (title, body, yes, onYes) {
    const p = open('confirm', `<h2>${title}</h2><p>${body}</p><div class="row"><button class="pill" id="no" data-focus>Cancel</button><button class="pill danger" id="yes">${yes}</button></div>`);
    $('#no', p).onclick = () => hud.closePanel();
    $('#yes', p).onclick = () => { hud.closePanel(true); onYes(); };
  };

  // ---------- new animal ----------
  hud.showDiscovery = function (id, again, onClose) {
    const F = factOf(id), a = ST.animal(G.state, id);
    const more = [];
    const lim = ST.depthLimit(G.state, id);
    if (id !== 'mullet') more.push(lim >= 1 ? 'Swims all the way down to the Sandy Deep' : `Swims down to the ${ST.zoneAt(lim - 0.03).name}`);
    const foods = a.diet.filter(k => FOOD_AT[k] != null && k !== 'plankton');
    if (foods.length) more.push('eats ' + andList(foods.map(k => `${foodName(k).toLowerCase()} in the ${ST.zoneAt(FOOD_AT[k]).name}`)));
    const small = ST.menu(G.state, id).filter(k => FOOD_AT[k] != null && ST.worth(G.state, k, id) < 1);
    if (small.length) more.push(`can still eat ${andList(small.map(k => foodName(k).toLowerCase()))}, which is worth less to a bigger animal`);
    // the Pier's hunters of this animal, each painting named once (2026-12-29: most of them hunt most animals)
    const pierHunters = [...new Set(C.PIER_FISH.map(f => f.id).filter(k => C.BIGFISH[k].role === 'hunter' && C.BIGFISH[k].hunts.includes(id)).map(k => C.BIGFISH[k].art || k))];
    if (pierHunters.length) more.push(`watch out for the ${andList(pierHunters.map(nameOf))}: ${pierHunters.length > 1 ? 'they hunt' : 'it hunts'} the ${nameOf(id)}`);
    if (ST.bossRank(id)) more.push('it can swim into the Boss Arena, where the bosses live');
    const p = open('discover', `<p class="kicker">${again ? `You grew into the ${nameOf(id)} again!` : 'You grew into a new animal!'}</p>
      <div class="hero-art pop"><img src="${art(id)}" alt="${nameOf(id)}"></div>
      <h2>${nameOf(id)}</h2>
      <p class="fact">${F.fact}</p>
      <p class="feed"><b>New way to eat:</b> ${a.feed}.</p>
      ${more.length ? `<p class="feed">${more.join(', and ')}.</p>` : ''}
      ${abilityBox(id, true)}
      <div class="row"><button class="pill gold big" id="go" data-focus>Swim!</button></div>`, onClose);
    $('#go', p).onclick = () => hud.closePanel();
  };

  // ---------- title ----------
  // The animal you are playing waits under the title; the Pier behind is a still picture until Play,
  // then the fish leaps from here into the water. The nickname is for the leaderboard: never required.
  // The recovery email typed on Create account is sent after the page comes back signed in: the title says it is
  // on its way, and the game server's answer replaces that line, or shows as a hint once the game has started
  let mailWatched = false;
  function watchMail(AC) {
    if (mailWatched) return;
    mailWatched = true;
    let shown = AC.mailNote;
    const look = () => {
      if (AC.mailSending || !AC.mailNote || AC.mailNote === shown) return;
      shown = AC.mailNote; AC.off(look);
      const line = document.getElementById('mail-note');
      if (line) line.textContent = shown; else hud.hint(shown, 9000);
    };
    AC.on(look);
    look();
  }
  hud.showTitle = function (hasSave, onPlay, hello) {
    const s = G.state, a = ST.animal(s) || {}, board = window.GULP_BOARD.enabled, AC = ACC(), web = site();
    // the website: 'choose' (the ways in), 'guest' (this tab plays as a guest), 'account' (signed in)
    const mode = web ? AC.mode : 'device';
    const named = board && (mode === 'device' || mode === 'account'); // a guest is not on the leaderboard
    const playLabel = hasSave ? 'Keep playing' : mode === 'choose' || mode === 'guest' ? 'Play as a guest' : 'Play';
    const small = mode === 'device' ? 'Sound on for the music. Saves on this device.'
      : mode === 'account' ? 'Sound on for the music. Your game is saved to your account.' : 'Sound on for the music. Guest games are not saved.';
    const t = h('div', { class: 'title' + (web ? ' web ' + mode : ''), id: 'title' }, `
      <header class="title-head">
        <p class="brand">Currents and Critters</p>
        <h1>Learn <span>and</span> Dive</h1>
        <p class="tagline">Eat, grow and become bigger sea animals. Every one comes with a real fun fact.</p>
      </header>
      <section class="title-card" aria-label="Your animal">
        ${hello ? '<p class="auth-hello" id="hello" role="status"></p>' : ''}
        ${web && AC.mailNote ? '<p class="auth-hello" id="mail-note" role="status"></p>' : ''}
        <div class="title-animal">
          <img class="title-fish" id="title-fish" alt="">
          <div class="title-who"><small>${hasSave ? 'You swim as the' : 'You start as a'}</small><p class="you-are" id="you-are"></p><p class="title-stats" id="title-stats"></p></div>
        </div>
        ${web ? '<div class="auth" id="auth-title"></div>' : ''}
        ${named ? `<div class="name-box">
          <label for="nick">Your name on the leaderboard <em>(you can skip this)</em></label>
          <div class="name-row" id="name-row"><button class="pill dice" id="dice" type="button">Make one up</button></div>
          <p class="name-note" id="name-note">${NAME_NOTE}</p>
        </div>` : ''}
        <button class="pill ${mode === 'choose' ? 'guest' : 'gold'} big" id="play" data-focus>${playLabel}</button>
        ${mode === 'choose' ? '<p class="name-note guest-note" id="guest-note">Guest games are not saved.</p>' : ''}
      </section>
      <p class="small">${small}</p>`);
    document.body.appendChild(t);
    const fish = $('#title-fish', t), note = named ? $('#name-note', t) : null, inp = named ? nameInput() : null;
    if (hello) $('#hello', t).textContent = hello;
    if (web && AC.mailNote) { $('#mail-note', t).textContent = AC.mailNote; if (AC.mailSending) watchMail(AC); }
    fish.src = art(s.animal); fish.alt = nameOf(s.animal);
    if (a.faces === 'left') fish.style.scale = '-1 1'; // face the way it is about to leap
    $('#you-are', t).textContent = nameOf(s.animal);
    // a returning player sees how far they are; a new one sees nothing here
    const met = (s.found || []).length, cy = s.prestige || 0;
    if (hasSave) $('#title-stats', t).innerHTML = [cy ? 'Ocean Cycle ' + cy : '', fmt(s.coins) + ' Critter Coins', met + (met === 1 ? ' animal' : ' animals') + ' met'].filter(Boolean).map(x => `<span>${x}</span>`).join('');
    if (inp) {
      inp.id = 'nick';
      $('#name-row', t).prepend(inp);
      if (window.GULP_NAMES.allowed(s.board.nick)) inp.value = s.board.nick;
      wireName(inp, note);
      $('#dice', t).onclick = () => { inp.value = window.GULP_NAMES.made(); note.classList.remove('bad'); note.textContent = NAME_NOTE; };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    }
    if (web) {
      const box = $('#auth-title', t), play = $('#play', t), gnote = $('#guest-note', t);
      const ways = start => authBox(box, { title: true, start, onPane: pane => { play.hidden = pane !== 'pick'; if (gnote) gnote.hidden = pane !== 'pick'; t.classList.toggle('form', pane !== 'pick'); } });
      if (mode === 'choose') ways('pick');
      else {
        const who = h('p', { class: 'auth-who' }), out = h('button', { class: 'link', type: 'button', id: mode === 'account' ? 'a-signout' : 'a-open' });
        who.textContent = mode === 'account' ? (AC.how === 'google' ? 'Signed in with Google.' : `Signed in as ${AC.name}.`) : 'Playing as a guest: this game is not saved.';
        out.textContent = mode === 'account' ? 'Sign out' : 'Sign in or create an account';
        out.onclick = async () => {
          A.sfx.tap();
          if (mode === 'guest') { box.replaceChildren(); ways('pick'); return; }
          busy(out, 'Signing out...'); await AC.signOut(); startAgain();
        };
        box.append(who, out);
      }
    }
    setTimeout(() => $('#play', t).focus(), 50);
    const go = () => {
      let nick = null;
      if (inp && inp.value.trim()) { nick = checkName(inp, note); if (!nick) return; }
      if (mode === 'choose') G.playAsGuest();
      const rect = fish.getBoundingClientRect();
      fish.style.visibility = 'hidden'; // the game's own fish takes its place and leaps
      t.classList.add('out'); setTimeout(() => t.remove(), 450);
      onPlay({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }, nick);
    };
    $('#play', t).onclick = go;
  };

  window.GULP_HUD = hud;
})();
