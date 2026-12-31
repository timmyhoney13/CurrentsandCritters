/* Learn and Dive (code name GULP) start-up: loads the save, starts Phaser, and connects game events to the
   HUD, the music, the leaderboard, the Critter Cove tasks and the save file. The first-time tips live here, in
   one place. There is no spoken voice: every tip is short text on screen. */
(function () {
  'use strict';
  const C = window.GULP_CONFIG, ST = window.GULP_STATE, A = window.GULP_AUDIO, hud = window.GULP_HUD;
  const local = (() => { try { const k = '__gulp_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } })();
  // Where the game is saved. The claude.ai copy: this device. The website copy (src/core/account.js): the signed-in
  // account (kept on the game server, with a copy here), this tab only for a guest, or nowhere yet while the title
  // asks which.
  const ACC = window.GULP_ACCOUNT && window.GULP_ACCOUNT.enabled ? window.GULP_ACCOUNT : null;
  const where = ACC ? ACC.boot(ST) : null;
  let store = where ? where.store : local;

  const bus = new Phaser.Events.EventEmitter();
  const G = window.Gulp = {
    bus, hud, state: ST.load(store), pendingCoins: 0, playing: false, paused: false, dpr: 1, game: null,
    pier: () => G.game && G.game.scene.getScene('pier'),
    fx: () => G.game && G.game.scene.getScene('fx'),
    save() { const ok = ST.save(store, G.state); if (window.GULP_BOARD) window.GULP_BOARD.push(G.state); return ok; },
    // the game's clock: the daily chest's 24-hour timer reads it. timeShift (ms) moves it on, for the tests.
    timeShift: 0,
    now: () => Date.now() + (G.timeShift || 0),
    today: () => G.dayOverride || ST.today(new Date(G.now())) // the calendar day: today's market special and the chest's boost
  };
  const hadSave = !!(store && store.getItem(ST.SAVE_KEY));
  // a new account with nothing played yet: its username is its name on the leaderboard
  if (ACC && ACC.mode === 'account' && ACC.kept('newname') && !G.state.board.nick) {
    const n = ACC.kept('newname');
    if (window.GULP_NAMES.allowed(n)) G.state.board = { on: true, nick: n };
    ACC.keep('newname', null);
  }
  G.playAsGuest = () => { if (ACC) { const st = ACC.playAsGuest(); if (st) store = st; } };
  const name = id => (window.GULP_FACTS[id] || {}).name || id;

  // ---------- settings ----------
  G.applySettings = function () {
    const o = G.state.settings;
    A.set({ music: o.music, sfx: o.sfx, musicVol: o.musicVol == null ? 0.7 : o.musicVol, sfxVol: o.sfxVol == null ? 0.8 : o.sfxVol });
    document.documentElement.classList.toggle('calm', !!o.calm);
    G.save();
  };
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches && !hadSave) G.state.settings.calm = true;

  G.pause = function (on) {
    G.paused = on;
    const g = G.game; if (!g) return;
    if (on) g.scene.pause('pier'); else if (G.playing) g.scene.resume('pier');
  };

  // ---------- tips: each shows once per save ----------
  function tip(id, hint, ms, kind) {
    const t = G.state.tips;
    if (t[id]) return false;
    t[id] = true;
    if (hint) hud.hint(hint, ms || 7000, kind);
    return true;
  }
  // {use}: how to use the ability, which on a touch screen is the round button (a tap on the water does nothing)
  const ABILITY_HINT = {
    sardine: ['School', '{use} to call the School: hidden in it, no hunter can catch you for a few seconds'],
    bunker: [null, 'Swim fast and straight to filter more plankton'],
    roosterfish: ['Dash', 'Catch sardines and adult mullet. {use} to Dash'],
    'bottlenose-dolphin': ['Whistle', 'Catch squid, adult mullet and adult bunker down deep. {use} to Whistle']
  };
  const abilityHint = id => { const a = ABILITY_HINT[id]; return a && a[1].replace('{use}', G.touch ? `Tap the ${a[0]} button` : 'Click or press the space bar'); };

  function checkBadges() {
    for (const a of ST.checkAchievements(G.state)) { A.sfx.achieve(); hud.toast('Badge earned: ' + a.name, a.hint); }
  }

  // ---------- Critter Cove tasks: every game event can move a task on ----------
  function task(ev) {
    const done = ST.taskEvent(G.state, ev);
    for (const t of done) {
      A.sfx.achieve();
      const c = hud.coinTarget();
      G.fx().flyCoins(c.x * G.dpr, (c.y + 140) * G.dpr, t.reward);
      hud.toast('Task done! +' + t.reward + ' Critter Coins', ST.taskText(t), 'art/animals/hermit-crab.webp');
    }
    if (done.length) { checkBadges(); G.save(); }
    hud.refreshTasks();
  }
  G.task = task;

  // ---------- game events ----------
  bus.on('ate', (kind, info) => {
    if (G.state.life.food === 1) tip('ate', 'Yum! Keep going and fill your belly', 5000);
    if (info && info.golden) tip('golden', 'Golden food! It sells for three times the coins and helps you grow twice as much', 6000);
    // a bigger animal eating a smaller animal's food: say once that it is worth less now
    else if (ST.worth(G.state, kind) < 1 && !G.state.tips['small-' + G.state.animal]) {
      G.state.tips['small-' + G.state.animal] = true;
      hud.hint(`${C.FOOD[kind].pier || C.FOOD[kind].name} is a small meal for a ${name(G.state.animal)}: worth ${ST.worth(G.state, kind) === 0.5 ? 'half' : 'a quarter'} as much now`, 5000, 'info');
    }
    if (G.state.life.food % 5 === 0) checkBadges();
    task('ate:' + kind);
  });
  bus.on('full', () => {
    if (!tip('full', 'Belly full! Follow the arrow to Critter Cove and press Sell', 9000)) {
      if (!ST.stats.autosell(G.state)) hud.hint(`${name(G.state.animal)} is full! Sell at Critter Cove`, 3500, 'note');
    }
  });
  bus.on('sold', e => {
    G.fx().flyCoins(e.sx, e.sy, e.coins);
    hud.clearHint();
    if (!tip('sold', 'You got Critter Coins! Press Buy to spend them on upgrades', 8000)) {
      if (e.auto) hud.hint(`Auto Sell: +${e.coins} coins${e.special ? `. Today's special, ${e.special.toLowerCase()}, paid extra` : ''}`, 2200, 'info');
      else if (e.special) hud.hint(`Today's special, ${e.special.toLowerCase()}, paid extra!`, 2500, 'info');
      else if (!(G.state.life.leaps > 0)) tip('jump', 'Press Jump, or swim up fast, to leap out of the water!', 6000);
    }
    task('sold');
    checkBadges(); G.save();
  });
  G.onBought = function (u) {
    tip('bought', 'Keep eating to grow. Watch the ring around your picture fill up', 7000);
    const p = G.pier();
    if (u.id === 'bloom') for (let i = 0; i < 12; i++) p.spawnFood('plankton', false);
    if (u.id === 'birdbuddy') p.birdT = Math.min(p.birdT, ST.stats.bird(G.state).every);
    if (u.id === 'morefish') p.syncBigFish(true); // the new adult fish swim in now; schools and squid fill up as they refill
    task('bought');
    checkBadges(); G.save();
  };
  G.onBoost = function (b) {
    hud.toast(b.name + '!', b.say, 'art/animals/' + b.icon + '.webp', 'info');
    task('bought');
    G.save();
  };
  bus.on('bird', id => {
    if (!G.state.seen.includes(id)) G.state.seen.push(id);
    hud.toast(`A ${name(id)} is flying by!`, 'Watch for its gift', 'art/animals/' + id + '.webp', 'info');
    document.getElementById('bird-face').src = 'art/animals/' + id + '.webp';
  });
  bus.on('gift', e => {
    G.fx().flyCoins(e.sx, e.sy, e.coins);
    const first = !G.state.tips['gift-' + e.from];
    G.state.tips['gift-' + e.from] = true;
    hud.toast(`+${e.coins} Critter Coins`, first ? `A gift from a ${name(e.from)}! Read about it in your journal` : `A gift from a ${name(e.from)}`, 'art/animals/' + e.from + '.webp');
    document.getElementById('bird-face').src = 'art/animals/california-gull.webp';
    task('gift');
    checkBadges(); G.save();
  });
  bus.on('leap', () => { if (!G.state.tips.leap) { G.state.tips.leap = true; hud.toast('What a leap!', 'Every animal can jump out of the water'); } task('leap'); });
  // the daily chest at the hub, and the treasure chest a boss leaves behind
  bus.on('chest', e => {
    G.fx().flyCoins(e.sx, e.sy, e.coins);
    hud.toast(`Daily chest! +${e.coins} Critter Coins`, `And a free ${e.boost.name}: ${e.boost.say.replace(/\.$/, '')}. It fills again in ${C.ECONOMY.daily.hours} hours`, 'art/animals/' + e.boost.icon + '.webp');
    checkBadges(); G.save();
  });
  bus.on('treasure', e => {
    G.fx().flyCoins(e.sx, e.sy, e.coins);
    hud.toast(`Treasure! +${e.coins} Critter Coins`, `The ${name(e.by)} left it behind${e.grow ? `. It helps you grow too` : ''}`, 'art/animals/' + e.by + '.webp');
    checkBadges(); G.save();
  });
  // a new zone of the water: the first time, say what lives there
  bus.on('zone', e => {
    const z = C.ZONES[e.idx];
    if (e.first && e.idx > 0) hud.toast(z.name, z.lives, 'art/animals/' + z.icon + '.webp', 'info');
    task('zone:' + e.idx);
    if (e.idx >= C.ZONES.length - 1) checkBadges();
  });
  // boss fights, in the Boss Arena: the bar at the top shows how many hits it has taken and its fun fact. You
  // bump a boss's tail while it attacks one of its own fish (a gold ring marks the spot).
  bus.on('boss', e => {
    hud.bossBar(e);
    if (e.on && !G.state.tips['boss-' + e.id]) {
      G.state.tips['boss-' + e.id] = true;
      const how = e.style === 'charge' ? 'It feels fast swimming, so creep up slowly. Bump its tail while it eats a fish' : 'Bump its tail from behind while it gulps a fish. Each hit makes it boom and push you back';
      hud.toast(`Boss: ${name(e.id)}!`, `${how}. When its red ring stops, turn away`, 'art/animals/' + e.id + '.webp', 'alert');
    }
  });
  bus.on('boss-open', e => hud.bossBar({ open: e.open }));
  bus.on('boss-windup', () => hud.bossBar({ windup: true }));
  bus.on('boss-lock', () => hud.bossBar({ lock: true }));
  bus.on('boss-miss', () => hud.bossBar({ missed: true }));
  bus.on('boss-felt', () => hud.bossBar({ felt: true }));
  bus.on('boss-hit', e => {
    hud.bossBar({ id: e.id, hits: e.hits, hp: e.hp, on: e.hits < e.hp, hit: true, boom: e.boom, cd: e.cd });
    if (e.hits < e.hp) hud.hint(e.hp - e.hits > 1 ? `Hit! ${e.hp - e.hits} more hits` : 'Hit! One more hit!', 1800, 'note');
    checkBadges();
  });
  bus.on('boss-next', e => { if (e.id) hud.toast(`Here comes the ${name(e.id)}!`, 'The next boss swims into the Boss Arena', 'art/animals/' + e.id + '.webp', 'alert'); });
  bus.on('place-closed', e => {
    const P = C.PLACES.find(p => p.id === e.id);
    hud.hint(`Only the ${name(e.from)} and bigger can go into the ${P ? P.name : 'place'}`, 3500);
  });
  bus.on('boss-beaten', e => {
    hud.toast(`You beat the ${name(e.id)}!`, `It swam away and left a treasure chest of ${e.coins} Critter Coins${e.grow ? ' that helps you grow' : ''}. The next boss comes in ${e.next || 15} seconds`, 'art/animals/' + e.id + '.webp');
    task('boss:' + e.id);
    checkBadges(); G.save();
  });
  // the hermit crab asks "Buy or sell?" while you are at Critter Cove
  bus.on('cove', on => {
    hud.crab(on);
    if (on && G.state.used > 0 && !G.state.tips.sellBtn) { G.state.tips.sellBtn = true; hud.hint('Press Sell to trade your food for Critter Coins', 6000); }
  });
  G.sell = () => G.pier().sellAtCove();
  // places to explore, their Ring Race and their hidden chests
  bus.on('place', e => {
    hud.place(e.on ? e.id : null);
    if (!e.on) return;
    const P = C.PLACES.find(p => p.id === e.id);
    if (e.first) hud.toast(P.name, P.lives, 'art/world/' + P.art + '.webp', 'info');
    task('place:' + e.id);
    checkBadges(); G.save();
  });
  bus.on('race', e => { hud.raceBar(true); hud.hint(`Ring Race! Swim through the gold rings`, 2500); });
  bus.on('race-end', e => {
    hud.raceBar(false);
    if (e.coins) G.fx().flyCoins(e.sx, e.sy, e.coins);
    const paid = [e.coins ? `+${e.coins} Critter Coins` : '', e.grow ? `+${e.grow} growth` : ''].filter(Boolean).join(' and ');
    if (e.done) hud.toast('Ring Race finished!', `All ${e.of} rings. ${paid}`, null);
    else hud.toast(`Time! You swam through ${e.rings} of ${e.of} rings`, paid ? paid + '. A new race starts soon' : 'A new race starts soon', null);
    if (e.done) task('race');
    checkBadges(); G.save();
  });
  // the Deep Treasure, at the very bottom of the Deep Ocean
  bus.on('deep-chest', e => {
    G.fx().flyCoins(e.sx, e.sy, e.coins);
    hud.toast(`The Deep Treasure! +${e.coins} Critter Coins`, `${e.grow ? `And +${e.grow} growth. ` : ''}It fills again in ${Math.round(C.ECONOMY.deepChest.again / 60)} minutes of play`, null);
    checkBadges(); G.save();
  });
  // a crab, lobster or sea urchin on the bottom pinched you: the first time says why, after that a short note
  const PINCH = { 'king-crab': 'A king crab pinched you', lobster: 'A lobster pinched you', 'sea-urchin': "A sea urchin's spines pricked you" };
  bus.on('pinched', e => {
    const what = PINCH[e.by] || `The ${name(e.by)} pinched you`, lost = e.lost ? ' and you dropped some food' : '';
    if (!G.state.tips.pinched) { G.state.tips.pinched = true; hud.toast('Ouch!', `${what}${lost}. Animals on the bottom pinch whatever swims into them, so keep clear of them.`, 'art/animals/' + e.by + '.webp', 'teach'); }
    else hud.hint(`Ouch! ${what}${lost}`, 2200, 'info');
    G.save();
  });
  bus.on('hidden', e => {
    G.fx().flyCoins(e.sx, e.sy, e.coins);
    hud.toast(`A hidden chest! +${e.coins} Critter Coins`, e.grow ? `And +${e.grow} growth. More are tucked in the rocks` : 'More are tucked in the rocks', null);
    task('hidden');
    checkBadges(); G.save();
  });
  // a fish you had not met swam into view: it joins the journal
  // several at once (a Big Fish level brings four) make one note, not a stack of them
  let seenBatch = [];
  bus.on('seen', id => {
    if (!seenBatch.length) setTimeout(() => {
      const ids = seenBatch; seenBatch = [];
      hud.toast('New in your journal', ids.map(name).join(', ').replace(/, ([^,]*)$/, ' and $1'), 'art/animals/' + ids[0] + '.webp', 'info');
      hud.journalDot(true);
      G.save();
    }, 700);
    seenBatch.push(id);
  });
  // only the three small animals can hide (pier.shelterAt); the bigger ones are told to turn away or Dash
  // the goliath grouper does not chase: it shakes, then charges in a straight line (style 'ambush')
  bus.on('hunted', (id, style) => {
    const small = C.ECONOMY.shelter.who.includes(G.state.animal);
    if (style === 'ambush') tip('hunted-' + id, `Watch out! A ${name(id)} is about to charge. When it shakes, swim to the side!`, 6500, 'alert');
    else if (G.state.animal === 'sardine') tip('hunted-' + id, `Watch out! A ${name(id)} is hunting you. Press School to hide in a ball of sardines, or turn away when it shakes! It gives up after a few seconds.`, 6500, 'alert');
    else tip('hunted-' + id, `Watch out! A ${name(id)} is hunting you. When it shakes, turn away${small ? ', or hide in a sardine school or by the pier post' : ''}! It gives up after a few seconds.`, 6500, 'alert');
  });
  // a hunter eats one of the other fish: the first time you see it happen, say so
  const MEAL = { smallfish: 'a sardine', squid: 'a bobtail squid', bigmullet: 'an adult mullet', bigbunker: 'an adult bunker' };
  bus.on('fed', e => {
    if (!e.seen || !MEAL[e.kind] || G.pier().mode !== 'play') return;
    const who = e.animal || e.by;
    if (!G.state.tips.fed) { G.state.tips.fed = true; hud.toast(`The ${name(who)} ate ${MEAL[e.kind]}`, 'Big fish eat smaller fish. Stay away from the mouths of the big ones!', 'art/animals/' + who + '.webp', 'teach'); }
  });
  // pushing against your depth limit: say which animal can go deeper
  // at your depth limit the HUD's own banner, at the bottom of the screen, says which animal can go deeper
  bus.on('caught', e => {
    const boss = e.boss != null ? e.boss : (C.BIGFISH[e.by] || {}).role === 'boss';
    hud.hint(`Chomp! The ${name(e.animal || e.by)} caught you. Back to Critter Cove, and your coins are safe. ${boss ? 'When its red ring stops, turn away!' : 'When it shakes, turn away!'}`, 4500, 'alert');
    hud.bossBar({ on: false });
    G.save();
  });
  // getting away: by swimming, or by hiding where a hunter misses (safety in numbers), which teaches why
  const HID = {
    school: ['Safe in the school!', 'Hunters have a hard time picking one fish out of a crowd', 'sardine'],
    posts: ['Safe by the pier post!', 'Small fish hide among pier posts', null]
  };
  bus.on('escaped', e => {
    if (e.coins) G.fx().flyCoins(e.sx, e.sy, e.coins);
    const H = HID[e.how], coins = e.coins ? `+${e.coins} Critter Coins` : '';
    if (H) {
      const first = !G.state.tips['hid-' + e.how];
      G.state.tips['hid-' + e.how] = true;
      if (first || e.coins) hud.toast(H[0], first ? H[1] + (coins ? '. ' + coins : '') : coins, 'art/animals/' + (H[2] || e.animal || e.by) + '.webp', first ? 'teach' : 'note');
      else hud.hint(H[0], 1800, 'note');
    } else hud.toast('You got away!', coins ? coins + ' for a brave escape' : `The ${name(e.animal || e.by)} gave up`, 'art/animals/' + (e.animal || e.by) + '.webp');
    task('escaped:' + e.how);
    checkBadges(); G.save();
  });
  bus.on('discovered', (id, done, again) => {
    G.save();
    hud.refreshAnimal();
    hud.showDiscovery(id, again, () => {
      done();
      if (ABILITY_HINT[id]) hud.hint(abilityHint(id), 7000);
      checkBadges();
    });
  });
  bus.on('switched', () => { G.save(); });
  bus.on('animal', () => { ST.fillTasks(G.state); if (G.hudReady) { hud.refreshAnimal(); hud.refreshTasks(); } });
  G.switchAnimal = id => G.pier().becomeAnimal(id, false);
  // the next Ocean Cycle (the game's prestige): pay its coins, start again as a Mullet, food counts more
  G.startCycle = function () {
    const r = ST.startCycle(G.state);
    if (!r) return false;
    G.pier().newCycle();
    hud.toast(`Ocean Cycle ${r.cycle}!`, `Food counts ${r.food} times now. ${r.newAnimals.length ? 'You can grow into the ' + r.newAnimals.map(name).join(' and ') + ' this time.' : 'Grow up again!'}`, 'art/animals/mullet.webp');
    hud.refreshAnimal(); hud.refreshTasks();
    checkBadges(); G.save();
    return true;
  };

  G.reset = async function () {
    // signed in, the account's game on the game server starts over too, or the next visit would bring it back
    if (ACC && ACC.signedIn && !(await ACC.startOver(ST.fresh()))) {
      hud.hint('Starting over needs the game server for a moment. Try again soon.', 6000);
      return;
    }
    A.stopMusic();
    if (window.GULP_BOARD && G.state.board.on) window.GULP_BOARD.leave(G.state); // starting over takes you off the board
    try { store && store.removeItem(ST.SAVE_KEY); store && store.removeItem(ST.BAK_KEY); } catch (e) { /* storage blocked */ }
    G.resetting = true;
    location.reload();
  };

  // ---------- start playing (from the title's button: browsers allow sound only after a tap) ----------
  // rect: where the fish picture was on the title card, so the game's fish leaps in from that spot.
  // nick: the nickname typed on the title (already checked), which puts you on the leaderboard.
  function play(rect, nick) {
    A.unlock();
    if (nick && window.GULP_BOARD) window.GULP_BOARD.join(G.state, nick);
    G.applySettings(); // also saves
    A.startMusic();
    hud.show(true);
    G.playing = true;
    G.game.scene.resume('pier');
    G.pier().startIntro(rect);
  }
  // the fish has splashed in: now it is yours to steer
  bus.on('entered', () => {
    const s = G.state, nick = s.board.on && s.board.nick;
    if (s.life.food === 0) hud.hint(G.touch ? 'Move the round stick in the corner to swim, and gulp the glowing food' : 'Point the mouse where you want to swim, or use the arrow keys, and gulp the glowing food', 8000);
    else if (ST.dailyReady(s, G.now())) hud.hint(`Welcome back${nick ? ', ' + nick : ''}! The daily chest below Critter Cove is ready`, 4000, 'note');
    else hud.hint(`Welcome back${nick ? ', ' + nick : ''}! Keep gulping`, 3000, 'note');
  });

  // ---------- saving ----------
  setInterval(() => { if (G.playing && !G.resetting) G.save(); }, 5000);
  // and, signed in on the website, to the game server as the page is put away (with the token already at hand)
  document.addEventListener('visibilitychange', () => { A.hold(document.hidden); if (document.hidden && !G.resetting) { G.save(); if (ACC) ACC.pushNow(true); } });
  window.addEventListener('pagehide', () => { if (!G.resetting) { G.save(); if (ACC) ACC.pushNow(true); } });

  // ---------- Phaser ----------
  class Boot extends Phaser.Scene {
    constructor() { super('boot'); }
    preload() {
      // every animal painting the world uses: the Pier animals and visitors, every hunter and boss, the animals on
      // the bottom, the Coral Reef's visitors, and the Deep Ocean's animals for every Ocean Cycle
      const ids = new Set(['mullet', 'sardine', 'bunker', 'roosterfish', 'bottlenose-dolphin', 'california-gull', 'peruvian-pelican', 'hermit-crab', 'bobtail-squid']);
      for (const [id, b] of Object.entries(C.BIGFISH)) ids.add(b.art || id);
      for (const list of Object.values(C.CRAWLERS)) for (const d of list) ids.add(d.id);
      for (const P of C.PLACES) for (const id of (P.visitors || { from: [] }).from) ids.add(id);
      for (const r of C.DEEP_LIFE) for (const id of r.swim.concat(r.still ? [r.still] : [])) ids.add(id);
      for (const id of ids) this.load.image('a-' + id, 'art/animals/' + id + '.webp');
      this.load.image('pier', 'art/world/pier.webp');
      for (const p of C.PLACES) this.load.image(p.art, 'art/world/' + p.art + '.webp'); // the places to explore
      this.load.image('coin', 'art/world/critter-coin.webp');
      const bar = document.getElementById('load-fill');
      this.load.on('progress', v => { if (bar) bar.style.width = Math.round(v * 100) + '%'; });
      this.load.on('loaderror', f => { console.error('Could not load ' + f.src); });
    }
    create() {
      window.GULP_TEXTURES.make(this);
      this.scene.start('pier');
      this.scene.launch('fx');
    }
  }

  function viewSize() { return { w: Math.max(1, window.innerWidth), h: Math.max(1, window.innerHeight) }; }
  function fit() {
    const g = G.game; if (!g) return;
    const { w, h } = viewSize(), d = Math.min(window.devicePixelRatio || 1, 2);
    if (d !== G.dpr) { G.dpr = d; g.scale.setZoom(1 / d); }
    g.scale.resize(Math.round(w * d), Math.round(h * d));
    const p = G.pier();
    // show at least 440 x 720 world pixels (600 high on a short, sideways phone): about three quarters
    // of the water on a laptop (deeper water is below), and a fish big enough for small fingers on a phone
    if (p && p.cameras) p.setZoom(d * Math.max(0.5, Math.min(1.8, Math.min(w / 440, h / (h < 500 ? 600 : 720)))));
  }

  // If the page is reloaded for a new version while someone plays, pick up where they were.
  const hot = window.claude && window.claude.hot;
  function boot(data) {
    const prev = data && data.state;
    if (prev && typeof prev === 'object' && (+prev.t || 0) > (+G.state.t || 0)) G.state = ST.repair(prev);
    if (hot && hot.snapshot) hot.snapshot(() => ({ state: G.state }));
    start();
  }

  function start() {
    const { w, h } = viewSize(), d = G.dpr = Math.min(window.devicePixelRatio || 1, 2);
    G.game = new Phaser.Game({
      type: Phaser.AUTO, parent: 'game', backgroundColor: '#bcdde6',
      scale: { mode: Phaser.Scale.NONE, width: Math.round(w * d), height: Math.round(h * d), zoom: 1 / d },
      // pixelArt false, said out loud: Phaser turns pixel-art mode ON by itself whenever the zoom is not 1, and
      // on a retina screen the zoom is 1/2 (the canvas is drawn at full resolution and shown at half size). Pixel
      // art means nearest-pixel sampling, so every painting showed blocky steps on retina screens and phones
      // (owner, 2026-12-29: "make all the backgrounds less pixely"). Smooth sampling, smooth movement.
      render: { antialias: true, antialiasGL: true, pixelArt: false, roundPixels: false, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', powerPreference: 'high-performance' },
      audio: { noAudio: true },
      // windowEvents off: the game hears only presses that start on its own canvas. With it on,
      // Phaser also takes a tap on a HUD button as a tap on whatever sits in the water behind it
      // (the leaderboard sign opened under the Market button, and its veil then ate the click)
      input: { activePointers: 2, windowEvents: false },
      banner: false,
      scene: [Boot, window.GULP_PIER.PierScene, window.GULP_FX.FxScene]
    });
    bus.once('scene-ready', () => {
      fit();
      ST.fillTasks(G.state);
      hud.init(G);
      G.hudReady = true;
      G.applySettings();
      document.getElementById('loading').remove();
      hud.showTitle(hadSave, play, ACC ? ACC.takeNote() : '');
      checkBadges();
      if (window.GULP_BOARD) window.GULP_BOARD.start();
    });
    G.game.events.on('poststep', (t, dms) => { if (G.hudReady) hud.update(Math.min(dms / 1000, 0.05)); });
    window.addEventListener('resize', () => { clearTimeout(G._rz); G._rz = setTimeout(fit, 60); });
  }

  // wait (briefly) for the game's fonts so the first frame never shows a fallback font
  const fonts = document.fonts ? Promise.race([
    Promise.all(['900 32px Nunito', '700 16px Nunito', '800 48px Cinzel'].map(f => document.fonts.load(f))),
    new Promise(r => setTimeout(r, 2500))
  ]) : Promise.resolve();
  const go = () => (hot && hot.ready ? hot.ready(boot) : boot((hot && hot.data) || {}));
  fonts.then(go, go);
})();
