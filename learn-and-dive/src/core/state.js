/* Learn and Dive (code name GULP) game rules and save data. No drawing and no browser APIs except the
   optional storage object, so tools/simulate-economy.js can run it in Node. */
(function (root) {
  'use strict';
  const C = root.GULP_CONFIG || require('../data/config.js');
  const N = root.GULP_NAMES || (typeof require === 'function' ? require('./names.js') : null);
  const ROSTER = () => root.GULP_ROSTER || [];
  // version 2 (2026-12-28): no voice setting, hunters setting, leaderboard choice, escapes and catches
  // version 3 (2026-12-28): daily chest, Critter Cove tasks, boosts, boss fights, zones
  // version 4 (2026-12-28): growth points (life.grow), what the belly's food is worth (bellyW), a 24-hour daily
  //   chest (daily.at), places, Ring Races, hidden chests and boss hits
  // version 5 (2026-12-29): Ocean Cycles. `have` = the animals grown into this cycle (the ones you can play);
  //   `found` stays every animal ever met (the journal). `grow` = growth this cycle; life.grow is all time.
  const SAVE_KEY = 'gulp.save', BAK_KEY = 'gulp.save.bak', VERSION = 5;
  const HOUR = 3600e3;
  const E = C.ECONOMY;
  const UP = Object.fromEntries(C.UPGRADES.map(u => [u.id, u]));

  function fresh() {
    return {
      v: VERSION, t: Date.now(),
      habitat: 'pier', animal: 'mullet', prestige: 0, unlocked: ['pier'],
      coins: 0, pearls: 0,
      belly: {}, used: 0,                 // stored food tokens, by food id, and the space they take
      bellyW: {},                         // what those tokens are worth, in whole-food units (smaller food and golden food differ)
      up: {},                             // upgrade levels
      found: ['mullet'],                  // every animal ever met: the journal (kept through Ocean Cycles)
      have: ['mullet'],                   // the animals grown into this Ocean Cycle: the ones you can play
      grow: 0,                            // growth points this Ocean Cycle
      heard: [],                          // facts listened to
      seen: [],                           // animals seen but not played: visiting birds and Pier visitors
      tips: {},                           // which first-time voice tips have played
      exp: { food: 0 },                   // this expedition
      life: { food: 0, coins: 0, sales: 0, upgrades: 0, gifts: 0, byFood: {}, maxCap: 8, played: 0, escapes: 0, caught: 0, hidSchool: 0, hidPosts: 0,
              tasksDone: 0, chests: 0, boosts: 0, deepest: 0, bosses: {}, zones: [],
              grow: 0, places: [], races: 0, bestRace: 0, hidden: 0, bossHits: 0, deepChests: 0, pinched: 0 },
      daily: { at: 0 },                   // when the daily chest was last opened (ms); it opens again 24 hours later
      deepChestAt: 0,                     // the Deep Treasure fills again when life.played passes this (seconds of play)
      tasks: [],                          // Critter Cove tasks: { id, n, have, reward, zone?, boss? }
      boostT: {},                         // boosts running: seconds of play left, by boost id
      ach: [],
      settings: { music: true, sfx: true, calm: false, hunters: true },
      board: { on: false, nick: '' }       // leaderboard: off until the player types a nickname or joins
    };
  }

  // Bring any older or damaged save back to a valid shape without losing what is good in it.
  function repair(s) {
    const f = fresh();
    if (!s || typeof s !== 'object') return f;
    const out = Object.assign({}, f, s);
    out.v = VERSION;
    out.life = Object.assign({}, f.life, s.life || {});
    out.life.byFood = Object.assign({}, (s.life && s.life.byFood) || {});
    const sl = s.life || {};
    out.life.bosses = {};
    for (const [k, n] of Object.entries(sl.bosses && typeof sl.bosses === 'object' ? sl.bosses : {})) if (C.BIGFISH[k] && C.BIGFISH[k].role === 'boss') out.life.bosses[k] = Math.floor(clampNum(n));
    out.life.zones = Array.isArray(sl.zones) ? sl.zones.filter(z => C.ZONES.some(x => x.id === z)) : [];
    out.life.deepest = Math.min(1, clampNum(sl.deepest));
    // growth points arrived in version 4: an older save had only eaten plankton-sized food, one point each
    out.life.grow = sl.grow != null ? clampNum(sl.grow) : clampNum(sl.food);
    out.life.places = Array.isArray(sl.places) ? sl.places.filter(id => C.PLACES.some(p => p.id === id)) : [];
    for (const k of ['races', 'bestRace', 'hidden', 'bossHits', 'deepChests', 'pinched']) out.life[k] = Math.floor(clampNum(sl[k]));
    out.life.played = clampNum(out.life.played);
    out.deepChestAt = Math.min(clampNum(s.deepChestAt), out.life.played + E.deepChest.again);
    // the daily chest: version 3 kept the calendar day it was opened, which counts as opened at that midnight
    const d = s.daily || {};
    let at = clampNum(d.at);
    if (!at && typeof d.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.last)) { const [y, m, dd] = d.last.split('-').map(Number); at = new Date(y, m - 1, dd).getTime() || 0; }
    out.daily = { at: Math.min(at, Date.now()) };
    out.boostT = {};
    for (const b of C.BOOSTS) { const v = clampNum((s.boostT || {})[b.id]); if (v > 0) out.boostT[b.id] = Math.min(v, 600); }
    out.tasks = (Array.isArray(s.tasks) ? s.tasks : []).filter(t => t && C.TASKS.some(x => x.id === t.id) && (t.id !== 'explore' || C.PLACES.some(p => p.id === t.place))).slice(0, E.tasks.active)
      .map(t => ({ id: t.id, n: Math.max(1, Math.floor(clampNum(t.n)) || 1), have: Math.floor(clampNum(t.have)), reward: Math.floor(clampNum(t.reward)), zone: Math.floor(clampNum(t.zone)), boss: typeof t.boss === 'string' && C.BIGFISH[t.boss] ? t.boss : undefined, place: typeof t.place === 'string' ? t.place : undefined }));
    out.exp = Object.assign({}, f.exp, s.exp || {});
    out.settings = Object.assign({}, f.settings, s.settings || {});
    delete out.settings.voice; delete out.settings.voiceVol; // the spoken voice was removed in version 2
    const b = s.board && typeof s.board === 'object' ? s.board : {};
    out.board = { on: b.on === true, nick: N && N.allowed(b.nick) ? b.nick : '' };
    if (!out.board.nick) out.board.on = false;
    out.up = {};
    for (const u of C.UPGRADES) { const l = Math.floor(+((s.up || {})[u.id]) || 0); if (l > 0) out.up[u.id] = Math.min(l, u.max); }
    // The Big Fish upgrade was taken out of the shop on 2026-12-28 (big fish now simply live in the deep):
    // whatever a player spent on it comes back as Critter Coins.
    const oldBig = Math.min(3, Math.floor(+((s.up || {}).bigfish) || 0));
    const refund = [0, 45, 162, 466][oldBig] || 0;
    const known = new Set(ROSTER().map(a => a.id));
    out.found = Array.from(new Set((Array.isArray(s.found) ? s.found : []).filter(id => !known.size || known.has(id)).concat('mullet')));
    // Ocean Cycles (version 5): an older save keeps every Pier animal it had met, as this cycle's animals
    out.prestige = Math.min(999, Math.floor(clampNum(s.prestige)));
    out.have = (Array.isArray(s.have) ? s.have : out.found).filter(id => out.found.includes(id) && E.pierOrder.includes(id));
    if (!out.have.includes('mullet')) out.have.unshift('mullet');
    out.grow = s.grow != null ? clampNum(s.grow) : out.life.grow;
    if (!out.have.includes(out.animal)) out.animal = 'mullet';
    out.coins = clampNum(clampNum(s.coins) + refund); out.pearls = clampNum(s.pearls);
    out.belly = {}; out.used = 0; out.bellyW = {};
    for (const [k, n] of Object.entries(s.belly || {})) if (C.FOOD[k]) {
      const c = Math.floor(clampNum(n)); if (!c) continue;
      out.belly[k] = c; out.used += c * C.FOOD[k].cap;
      const w = clampNum((s.bellyW || {})[k]); out.bellyW[k] = w ? Math.min(w, c * E.golden.coins) : c;
    }
    out.ach = Array.isArray(s.ach) ? s.ach.filter(a => typeof a === 'string') : [];
    out.heard = Array.isArray(s.heard) ? s.heard.filter(a => typeof a === 'string') : [];
    out.seen = Array.isArray(s.seen) ? Array.from(new Set(s.seen.filter(id => typeof id === 'string' && (!ROSTER().length || ROSTER().some(r => r.id === id))))) : [];
    out.tips = s.tips && typeof s.tips === 'object' ? Object.assign({}, s.tips) : {};
    return out;
  }
  function clampNum(n) { n = +n; return isFinite(n) && n > 0 ? Math.min(n, C.ECONOMY.maxCoins) : 0; }

  // ---------- derived stats: every upgrade changes one of these ----------
  const lvl = (s, id) => s.up[id] || 0;
  const eff = (s, id) => UP[id].effect(lvl(s, id));
  function capacity(s) { return eff(s, 'capacity') + (C.ECONOMY.animalBelly[s.animal] || 0); }
  const stats = {
    capacity, speed: s => eff(s, 'speed') * (boostOn(s, 'speed') ? 1.4 : 1), mouth: s => eff(s, 'mouth'), coinMul: s => eff(s, 'golden'),
    bloom: s => eff(s, 'bloom'), magnet: s => eff(s, 'magnet'), power: s => eff(s, 'power'),
    autogulp: s => eff(s, 'autogulp'), autosell: s => eff(s, 'autosell'), bird: s => eff(s, 'birdbuddy'),
    betterFish: s => eff(s, 'betterfish'), moreFish: s => eff(s, 'morefish'),
    // the upgrades added on 2026-12-30 (owner: "way more upgrades")
    growth: s => eff(s, 'growth'), sneaky: s => eff(s, 'sneaky'), treasure: s => eff(s, 'treasure'), shell: s => eff(s, 'shell'),
    racer: s => eff(s, 'racer'), boostKeep: s => eff(s, 'boostkeep'), ability: s => eff(s, 'ability')
  };

  const animal = (s, id) => ROSTER().find(a => a.id === (id || s.animal));
  // What an animal can eat: its own diet, and everything the smaller Pier animals eat (worth less: see worth).
  // Animals outside the Pier's five eat only their own diet.
  function menu(s, id) {
    id = id || s.animal;
    const a = animal(s, id); if (!a) return [];
    const i = E.pierOrder.indexOf(id);
    if (i < 0) return a.diet.slice();
    const out = new Set(a.diet);
    for (let j = 0; j < i; j++) for (const k of (animal(s, E.pierOrder[j]) || { diet: [] }).diet) if (C.FOOD[k] && C.FOOD[k].grow) out.add(k);
    return [...out];
  }
  // what a food is worth to this animal: 1 for its own food; for a smaller animal's food, E.smallerFood for each
  // size step between you and the biggest smaller animal that eats it
  function worth(s, foodId, id) {
    id = id || s.animal;
    const a = animal(s, id); if (!a) return 0;
    if (a.diet.includes(foodId)) return 1;
    const i = E.pierOrder.indexOf(id);
    for (let j = i - 1; j >= 0; j--) if ((animal(s, E.pierOrder[j]) || { diet: [] }).diet.includes(foodId)) return Math.pow(E.smallerFood, i - j);
    return 0;
  }
  function canEat(s, foodId, id) { return menu(s, id).includes(foodId); }
  // Full = the smallest of this animal's own foods no longer fits. Smaller animals' food (plankton for a
  // Roosterfish) may still squeeze in, but the belly is full of what this animal hunts, so it is time to trade.
  function full(s) {
    const a = animal(s), own = (a ? a.diet : []).filter(d => C.FOOD[d]), m = own.length ? own : menu(s);
    const min = m.length ? Math.min.apply(null, m.map(d => C.FOOD[d].cap)) : 1;
    return s.used + min > capacity(s);
  }
  function fits(s, foodId) { return s.used + C.FOOD[foodId].cap <= capacity(s); }

  // eat one piece of food: golden = it came out golden (Better Fish). Returns the growth it gave, or 0.
  function eat(s, foodId, golden) {
    if (!C.FOOD[foodId] || !canEat(s, foodId) || !fits(s, foodId)) return 0;
    const w = worth(s, foodId), f = C.FOOD[foodId];
    s.belly[foodId] = (s.belly[foodId] || 0) + 1;
    s.bellyW = s.bellyW || {};
    s.bellyW[foodId] = (s.bellyW[foodId] || 0) + w * (golden ? E.golden.coins : 1);
    s.used += f.cap;
    s.exp.food++; s.life.food++;
    s.life.byFood[foodId] = (s.life.byFood[foodId] || 0) + 1;
    const g = (f.grow || f.cap) * w * (golden ? E.golden.grow : 1) * foodMul(s) * stats.growth(s); // Super Growth
    s.life.grow = (s.life.grow || 0) + g; s.grow = (s.grow || 0) + g;
    return g;
  }
  function addGrowth(s, g) { g = Math.max(0, +g || 0); s.life.grow = (s.life.grow || 0) + g; s.grow = (s.grow || 0) + g; }
  // the belly's food in whole-food units: smaller food and golden food count less or more
  const held = (s, k) => (s.bellyW && s.bellyW[k] != null ? s.bellyW[k] : s.belly[k] || 0);

  function bellyValue(s) {
    let v = 0;
    for (const k of Object.keys(s.belly)) v += C.FOOD[k].value * held(s, k);
    return v;
  }
  // Sell everything stored. efficiency < 1 is Auto Sell's remote fee. special = today's special food at the
  // market (it pays more); the Busy Market boost doubles the lot.
  // what selling now would pay (the crab's Sell button shows it)
  function saleValue(s, efficiency, special) {
    let v = 0;
    for (const k of Object.keys(s.belly)) v += C.FOOD[k].value * held(s, k) * (k === special ? 1 + E.special.extra : 1);
    return v > 0 ? Math.max(1, Math.round(v * stats.coinMul(s) * foodMul(s) * (efficiency == null ? 1 : efficiency) * (boostOn(s, 'market') ? 2 : 1))) : 0;
  }
  function sell(s, efficiency, special) {
    const tokens = Object.values(s.belly).reduce((a, b) => a + b, 0);
    if (!tokens) return { coins: 0, tokens: 0 };
    const coins = saleValue(s, efficiency, special);
    addCoins(s, coins);
    s.belly = {}; s.bellyW = {}; s.used = 0;
    s.life.sales++;
    return { coins, tokens };
  }
  // A hunter caught you: the food in your belly is gone. Coins, upgrades and animals are never taken.
  // Caught by a hunter: the belly empties (never coins). With Tough Shell you keep its share of the food, the
  // rest is lost (dropped the way a pinch drops it). Returns the pieces lost.
  function caught(s) {
    const tokens = Object.values(s.belly).reduce((a, b) => a + b, 0), keep = stats.shell(s);
    s.life.caught = (s.life.caught || 0) + 1;
    if (keep > 0 && tokens > 0) return dropFood(s, Math.round(tokens * (1 - keep)));
    s.belly = {}; s.bellyW = {}; s.used = 0;
    return tokens;
  }
  // drop n pieces of food from the belly, from what you hold most of. Returns the pieces dropped.
  function dropFood(s, n) {
    let drop = Math.max(0, Math.min(n, Object.values(s.belly).reduce((a, b) => a + b, 0)));
    const lost = drop;
    for (; drop > 0; drop--) {
      const k = Object.keys(s.belly).reduce((a, b) => s.belly[a] >= s.belly[b] ? a : b), m = s.belly[k], w = s.bellyW[k] || m;
      s.belly[k] = m - 1; s.bellyW[k] = Math.max(0, w - w / m); s.used = Math.max(0, s.used - C.FOOD[k].cap);
      if (!s.belly[k]) { delete s.belly[k]; delete s.bellyW[k]; }
    }
    return lost;
  }
  // A crawler pinched you (C.CRAWLERS): you drop `share` of the food in your belly, at least one piece if you had
  // any, taken from what you hold most of. Coins, upgrades and animals are never taken. Returns the pieces dropped.
  function pinched(s, share) {
    const all = Object.values(s.belly).reduce((a, b) => a + b, 0);
    const lost = dropFood(s, all ? Math.max(1, Math.round(all * share)) : 0);
    s.life.pinched = (s.life.pinched || 0) + 1;
    return lost;
  }
  // You got away from a hunter: how is 'swim' (outswam it or jumped), 'school' or 'posts' (it missed you there)
  function escaped(s, coins, how) {
    addCoins(s, coins); s.life.escapes = (s.life.escapes || 0) + 1;
    if (how === 'school') s.life.hidSchool = (s.life.hidSchool || 0) + 1;
    if (how === 'posts') s.life.hidPosts = (s.life.hidPosts || 0) + 1;
  }
  // how deep this animal can swim: a share of the water column (1 = all the way to the sand).
  // withBoost: the Deep Dive boost, if it is running, takes you a zone deeper.
  function depthLimit(s, id, withBoost) {
    const base = (C.ECONOMY.depth || {})[id || s.animal] || 1;
    return withBoost && boostOn(s, 'dive') ? Math.min(1, base + E.diveBoost) : base;
  }
  // the zone at a share of the water column
  function zoneAt(f) { return C.ZONES.find(z => f >= z.from && f < z.to) || C.ZONES[C.ZONES.length - 1]; }

  // ---------- calendar: the daily chest (a 24-hour timer) and today's market special ----------
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayNumber(day) { const [y, m, dd] = day.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, dd) / 864e5); }
  function special(day) { const f = E.special.foods; return f[((dayNumber(day) % f.length) + f.length) % f.length]; }
  function dailyBoost(day) { const b = C.BOOSTS; return b[((dayNumber(day) * 7 + 3) % b.length + b.length) % b.length]; }
  // milliseconds until the chest opens again (0 = ready). now = the time in ms (the game passes its own clock).
  function dailyLeft(s, now) { return Math.max(0, (s.daily.at || 0) + E.daily.hours * HOUR - (now == null ? Date.now() : now)); }
  function dailyReady(s, now) { return dailyLeft(s, now) <= 0; }
  function dailyCoins(s) { return Math.round((E.daily.base + E.daily.perAnimal * Math.max(0, s.found.filter(id => E.pierOrder.includes(id)).length - 1)) * stats.treasure(s)); }
  // open the chest: coins, and the day's boost starts at once; it opens again 24 hours from now. Nothing is lost
  // by missing a day. day = the calendar day (which boost it holds).
  function openDaily(s, now, day) {
    if (!dailyReady(s, now)) return null;
    const coins = dailyCoins(s), boost = dailyBoost(day || today(new Date(now)));
    s.daily.at = now == null ? Date.now() : now;
    addCoins(s, coins);
    s.boostT[boost.id] = Math.min(600, (s.boostT[boost.id] || 0) + Math.round(E.daily.boostSecs * stats.boostKeep(s)));
    s.life.chests = (s.life.chests || 0) + 1;
    return { coins, boost };
  }

  // ---------- boosts ----------
  const BOOST = Object.fromEntries(C.BOOSTS.map(b => [b.id, b]));
  function boostOn(s, id) { return !!(s.boostT && s.boostT[id] > 0); }
  function tier(s) { const i = Math.max(0, E.pierOrder.indexOf(s.animal)); return E.boostTier[i] || 1; }
  function boostCost(s, id) { return BOOST[id].price * tier(s); }
  // how long a boost lasts: its seconds, longer with Boost Keeper
  function boostSecs(s, id) { return Math.round(BOOST[id].secs * stats.boostKeep(s)); }
  function buyBoost(s, id) {
    const b = BOOST[id], c = b && boostCost(s, id);
    if (!b || s.coins < c) return false;
    s.coins -= c;
    s.boostT[id] = Math.min(600, (s.boostT[id] || 0) + boostSecs(s, id)); // buying again while it runs adds more time
    s.life.boosts = (s.life.boosts || 0) + 1;
    return true;
  }
  function tickBoosts(s, dt) { for (const k of Object.keys(s.boostT)) { s.boostT[k] -= dt; if (s.boostT[k] <= 0) delete s.boostT[k]; } }

  // ---------- boss fights ----------
  // the boss you would face next in the Boss Arena: the one beaten fewest times (the grouper comes first)
  function nextBoss(s) { let best = null; for (const id of C.BOSS_ORDER) if (!best || (s.life.bosses[id] || 0) < (s.life.bosses[best] || 0)) best = id; return best; }
  // the boss a crab task asks this animal to beat: only an animal let into the Boss Arena fights one
  function bossFor(s, id) { return bossRank(id || s.animal) ? nextBoss(s) : null; }
  const rank = id => C.ECONOMY.pierOrder.indexOf(id);
  function bossRank(id) { return rank(id) >= 0 && rank(id) >= rank(PLACE.arena.from); }
  // you hit a boss's tail enough times: count it, and say what its treasure chest holds. Growth only helps an
  // animal that still has a next animal to grow into.
  function bossBeaten(s, id) {
    const n = (s.life.bosses[id] || 0) + 1, k = n > 1 ? E.boss.rematchPay : 1;
    s.life.bosses[id] = n;
    return { coins: Math.round(C.BIGFISH[id].reward * k * stats.treasure(s)), grow: nextDiscovery(s) ? Math.round((C.BIGFISH[id].growth || 0) * k) : 0 };
  }

  // ---------- places, the Ring Race and hidden chests ----------
  const PLACE = Object.fromEntries(C.PLACES.map(p => [p.id, p]));
  // an animal can go to a place if it can swim down to the place's passage, and is at least the place's `from`
  // animal (the Boss Arena lets in only the Bottlenose Dolphin and bigger). The little cave on the bottom
  // (depth 1, the way to the Deep Ocean) needs an animal that reaches the bottom.
  function placeOpen(s, placeId, id, withBoost) { const p = PLACE[placeId]; return !!p && placeDepthOk(s, p, id, withBoost) && placeBigEnough(p, id || s.animal); }
  function placeDepthOk(s, p, id, withBoost) { return p.depth >= 1 ? depthLimit(s, id, withBoost) >= 1 : depthLimit(s, id, withBoost) >= p.depth + 0.02; }
  function placeBigEnough(p, id) { return !p.from || (rank(id) >= 0 && rank(id) >= rank(p.from)); }
  // why an animal at a passage cannot go in: 'small' (the place wants a bigger animal) or null
  function placeRefusal(s, placeId, id) { const p = PLACE[placeId]; return p && placeDepthOk(s, p, id, true) && !placeBigEnough(p, id || s.animal) ? 'small' : null; }
  // the animals of the Deep Ocean this Ocean Cycle
  function deepLife(s) { return C.DEEP_LIFE[Math.max(0, Math.floor(s.prestige || 0)) % C.DEEP_LIFE.length]; }
  function visitPlace(s, placeId) { const L = s.life; L.places = L.places || []; const first = !L.places.includes(placeId); if (first) L.places.push(placeId); return first; }
  // what a Ring Race pays: rings = how many you swam through, of `of`
  function raceReward(s, rings, of) {
    const R = E.race, done = rings >= of, k = (done ? 1 + R.finish : 1) * stats.racer(s); // Ring Racer
    const coins = Math.round((R.perRing.coins[s.animal] || 2) * rings * k);
    const grow = nextDiscovery(s) ? Math.round((R.perRing.grow[s.animal] || 0) * rings * k) : 0;
    addCoins(s, coins); addGrowth(s, grow);
    if (done) s.life.races = (s.life.races || 0) + 1;
    s.life.bestRace = Math.max(s.life.bestRace || 0, rings);
    return { coins, grow, done };
  }
  // the Deep Treasure (ECONOMY.deepChest): seconds of play until it is full again, and opening it
  function deepChestLeft(s) { return Math.max(0, (s.deepChestAt || 0) - (s.life.played || 0)); }
  function openDeepChest(s) {
    if (deepChestLeft(s) > 0) return null;
    const D = E.deepChest, coins = Math.round((D.coins[s.animal] || D.coins.roosterfish) * stats.treasure(s)), grow = nextDiscovery(s) ? (D.grow[s.animal] || 0) : 0;
    addCoins(s, coins); addGrowth(s, grow);
    s.deepChestAt = (s.life.played || 0) + D.again;
    s.life.deepChests = (s.life.deepChests || 0) + 1;
    return { coins, grow };
  }
  function hiddenReward(s) {
    const H = E.hidden, coins = Math.round((H.coins[s.animal] || 15) * stats.treasure(s)), grow = nextDiscovery(s) ? (H.grow[s.animal] || 0) : 0;
    addCoins(s, coins); addGrowth(s, grow);
    s.life.hidden = (s.life.hidden || 0) + 1;
    return { coins, grow };
  }

  // ---------- Critter Cove tasks ----------
  const TASK = Object.fromEntries(C.TASKS.map(t => [t.id, t]));
  function deepestZone(s) { const lim = depthLimit(s); let i = 0; C.ZONES.forEach((z, k) => { if (z.from < lim - 0.02) i = k; }); return i; }
  function taskFits(s, def) {
    if (def.for && !def.for.includes(s.animal)) return false;
    if (def.after && s.life.sales < def.after) return false;
    if (def.id === 'boss' && !bossFor(s, s.animal)) return false;
    if (def.id === 'dive' && deepestZone(s) < 1) return false;
    if (def.id === 'buy' && !shop(s).length) return false;
    if (def.id === 'explore' && !C.PLACES.some(p => placeOpen(s, p.id))) return false;
    return true;
  }
  function makeTask(s, def, rnd) {
    const n = def.n[Math.floor(rnd() * def.n.length)];
    const t = { id: def.id, n, have: 0, reward: Math.max(5, Math.round((E.tasks.reward[s.animal] || 12) * def.weight * (def.n.length > 1 ? 0.8 + 0.4 * def.n.indexOf(n) / (def.n.length - 1) : 1))) };
    if (def.id === 'dive') t.zone = deepestZone(s);
    if (def.id === 'boss') t.boss = bossFor(s, s.animal);
    if (def.id === 'explore') { const open = C.PLACES.filter(p => placeOpen(s, p.id)); t.place = open[Math.floor(rnd() * open.length)].id; }
    return t;
  }
  // keep three tasks that this animal can do (a new animal can swap out tasks it cannot do)
  function fillTasks(s, rnd) {
    rnd = rnd || Math.random;
    s.tasks = s.tasks.filter(t => TASK[t.id] && taskFits(s, TASK[t.id]) && !(t.id === 'dive' && t.zone !== deepestZone(s)) && !(t.id === 'explore' && !placeOpen(s, t.place)));
    let guard = 0;
    while (s.tasks.length < E.tasks.active && guard++ < 60) {
      const pool = C.TASKS.filter(d => taskFits(s, d) && !s.tasks.some(t => t.id === d.id));
      if (!pool.length) break;
      s.tasks.push(makeTask(s, pool[Math.floor(rnd() * pool.length)], rnd));
    }
    return s.tasks;
  }
  // something happened in the game: ev is 'ate:plankton', 'sold', 'leap', 'escaped:school', 'gift', 'bought',
  // 'zone:2' (reached zone 2) or 'boss:goliath-grouper'. Finished tasks pay their coins and are replaced.
  function taskEvent(s, ev, rnd) {
    const done = [];
    for (const t of s.tasks) {
      const c = TASK[t.id].counts;
      let hit = ev === c || (c === 'escaped' && ev.startsWith('escaped:'));
      if (c === 'zone') hit = ev.startsWith('zone:') && +ev.slice(5) >= t.zone;
      if (c === 'boss') hit = ev === 'boss:' + t.boss;
      if (c === 'place') hit = ev === 'place:' + t.place;
      if (!hit) continue;
      t.have = c === 'zone' ? t.n : t.have + 1;
      if (t.have >= t.n) done.push(t);
    }
    for (const t of done) { addCoins(s, t.reward); s.life.tasksDone = (s.life.tasksDone || 0) + 1; }
    if (done.length) { s.tasks = s.tasks.filter(t => !done.includes(t)); fillTasks(s, rnd); }
    return done;
  }
  function taskText(t) {
    const d = TASK[t.id]; if (!d) return '';
    const zone = C.ZONES[t.zone || 0], boss = t.boss && (root.GULP_FACTS && root.GULP_FACTS[t.boss] || {}).name;
    return d.say.replace('{n}', t.n).replace('{zone}', zone ? zone.name : '').replace('{boss}', boss || (t.boss || '').replace(/-/g, ' ')).replace('{place}', (PLACE[t.place] || {}).name || '');
  }
  function addCoins(s, n) {
    n = Math.max(0, Math.floor(n));
    s.coins = Math.min(C.ECONOMY.maxCoins, s.coins + n);
    s.life.coins = Math.min(C.ECONOMY.maxCoins, s.life.coins + n);
  }

  function cost(s, id) { const u = UP[id], l = lvl(s, id); return l >= u.max ? null : Math.round(u.base * Math.pow(u.growth, l)); }
  // the upgrades the Market sells: those open by now (C.UPGRADES opensAt: Critter Coins earned in all)
  function shop(s) { return C.UPGRADES.filter(u => u.live && (s.life.coins || 0) >= u.opensAt); }
  // the next upgrade to open: { id, coins: Critter Coins still to earn before it opens, after: how many open after it }
  function nextUpgrade(s) {
    const have = s.life.coins || 0, soon = C.UPGRADES.filter(u => u.live && have < u.opensAt).sort((a, b) => a.opensAt - b.opensAt);
    return soon.length ? { id: soon[0].id, coins: soon[0].opensAt - have, after: soon.length - 1 } : null;
  }
  function buy(s, id) {
    const c = cost(s, id);
    if (c == null || s.coins < c || !UP[id].live) return false;
    s.coins -= c; s.up[id] = lvl(s, id) + 1; s.life.upgrades++;
    s.life.maxCap = Math.max(s.life.maxCap, capacity(s));
    return true;
  }

  // ---------- Ocean Cycles (prestige): see C.OCEAN_CYCLES ----------
  const OC = C.OCEAN_CYCLES;
  const cycle = s => Math.max(0, Math.floor(s.prestige || 0));
  const cycleRow = (list, c) => list[Math.min(c, list.length - 1)];
  // the animals you can grow into on this cycle, smallest first; the last is the cycle's biggest
  function cycleAnimals(s) { return cycleRow(OC.animals, cycle(s)); }
  function topAnimal(s) { const a = cycleAnimals(s); return a[a.length - 1]; }
  // how many times food counts (growth and coins) on this cycle
  function foodMul(s) { return cycleRow(OC.food, cycle(s)); }
  // the Critter Coins it takes to start the next cycle
  function cycleCoins(s) { const c = cycle(s), L = OC.coins; return c < L.length ? L[c] : L[L.length - 1] + (c - L.length + 1) * OC.coinsAfter; }
  // the growth points an animal needs this cycle: the cycle's biggest animal, and an animal new on this cycle,
  // need foodMul times as many, so they take as long as ever while the others come faster
  function needFor(s, id) {
    const c = cycle(s), isNew = c > 0 && !cycleRow(OC.animals, c - 1).includes(id);
    return Math.round((E.discover[id] || 0) * (id === topAnimal(s) || isNew ? foodMul(s) : 1));
  }
  function cycleState(s) {
    const top = topAnimal(s), need = cycleCoins(s), haveTop = s.have.includes(top), coinsOk = s.coins >= need;
    return { cycle: cycle(s), next: cycle(s) + 1, top, haveTop, need, coins: s.coins, coinsOk, ready: haveTop && coinsOk, food: foodMul(s),
      nextFood: cycleRow(OC.food, cycle(s) + 1), newNext: cycleRow(OC.animals, cycle(s) + 1).filter(a => !cycleAnimals(s).includes(a)) };
  }
  // start the next cycle: its coins are spent, you begin again as a Mullet with an empty belly; coins left over,
  // upgrades, the journal, badges and boss wins are kept
  function startCycle(s) {
    const st = cycleState(s);
    if (!st.ready) return null;
    s.coins -= st.need;
    s.prestige = st.next;
    s.have = ['mullet']; s.animal = 'mullet'; s.grow = 0;
    s.belly = {}; s.bellyW = {}; s.used = 0;
    s.tasks = []; fillTasks(s);
    return { cycle: s.prestige, paid: st.need, food: foodMul(s), newAnimals: st.newNext };
  }

  // The next Pier animal to meet this cycle, and how close the player is to meeting it, in growth points.
  function nextDiscovery(s) {
    const order = cycleAnimals(s);
    const id = order.find(a => !s.have.includes(a));
    if (!id) return null;
    const prev = order[order.indexOf(id) - 1];
    const from = prev ? needFor(s, prev) : 0, need = needFor(s, id), have = s.grow || 0;
    return { id, need, have, left: Math.max(0, need - have), progress: Math.max(0, Math.min(1, (have - from) / (need - from))), again: s.found.includes(id) };
  }
  function discover(s, id) {
    if (s.have.includes(id)) return false;
    s.have.push(id); if (!s.found.includes(id)) s.found.push(id);
    s.animal = id;
    s.life.maxCap = Math.max(s.life.maxCap, capacity(s));
    return true;
  }
  function switchTo(s, id) {
    if (!s.have.includes(id) || !animal(s, id) || animal(s, id).kind !== 'playable') return false;
    s.animal = id; // a smaller animal keeps what it already holds; full() then sends it to trade
    return true;
  }

  function checkAchievements(s) {
    const got = [];
    for (const a of C.ACHIEVEMENTS) if (!s.ach.includes(a.id) && a.test(s)) { s.ach.push(a.id); got.push(a); }
    return got;
  }

  // ---------- saving: a versioned save plus one backup, never a half-written one ----------
  function load(storage) {
    for (const key of [SAVE_KEY, BAK_KEY]) {
      try { const raw = storage && storage.getItem(key); if (raw) return repair(JSON.parse(raw)); } catch (e) { /* try the backup */ }
    }
    return fresh();
  }
  function save(storage, s) {
    if (!storage) return false;
    try {
      s.t = Date.now();
      const json = JSON.stringify(s);
      JSON.parse(json); // never store something that will not read back
      const prev = storage.getItem(SAVE_KEY);
      if (prev) storage.setItem(BAK_KEY, prev);
      storage.setItem(SAVE_KEY, json);
      return true;
    } catch (e) { return false; }
  }

  const api = { fresh, repair, stats, animal, menu, worth, canEat, eat, addGrowth, fits, full, sell, caught, escaped, depthLimit, zoneAt, addCoins, bellyValue, saleValue, cost, shop, nextUpgrade, buy, lvl, boostSecs, dropFood, nextDiscovery, discover, switchTo, checkAchievements, load, save, SAVE_KEY, BAK_KEY,
    today, special, dailyBoost, dailyLeft, dailyReady, dailyCoins, openDaily, boostOn, boostCost, buyBoost, tickBoosts, bossFor, nextBoss, bossRank, bossBeaten, fillTasks, taskEvent, taskText, deepestZone,
    placeOpen, placeRefusal, deepLife, visitPlace, raceReward, hiddenReward, deepChestLeft, openDeepChest, pinched, cycleAnimals, topAnimal, foodMul, cycleCoins, needFor, cycleState, startCycle, VERSION };
  root.GULP_STATE = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
