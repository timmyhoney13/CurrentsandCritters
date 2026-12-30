/* Learn and Dive (code name GULP) leaderboard, kept in the artifact's shared database (claude.ai's `db` capability).

   Child safety, by design:
   - Joining is a choice: typing a nickname on the title screen (or Join in Journal > Leaderboard).
     Nothing is sent before that, and Play works with the name left empty.
   - Nicknames are checked by src/core/names.js: letters only, 2 to 16 of them, no rude words, and the
     screen asks for a nickname, not a real name. A made-up critter name ("Splashy Sardine") is one tap away.
   - Each row holds that nickname, the animal being played, lifetime Critter Coins, animals met and a time.
   - Every row read back is checked again, so a bad name from another copy of the game is never shown.
   - Database rules (declared with the artifact): everyone who can open Learn and Dive reads the board, each player
     writes only their own row, and the artifact's owner can remove any row.
   - Scores come from each player's own game, so the board says it is for fun, not an official ranking.
   Off claude.ai (a local copy, or signed out) the board says it is unavailable and the game plays as normal.
   On currentsandcritters.com the page sets window.GULP_SITE before the game loads. There is no shared database
   there, so the website copy has no leaderboard at all: no nickname box on the title, a My Records sign in the
   water instead, no Leaderboard tab, and nothing is ever sent. `enabled` says which copy this is. */
(function () {
  'use strict';
  const SITE = !!window.GULP_SITE;
  const N = window.GULP_NAMES;
  const LIMIT = 20, EVERY_MS = 20000;
  let db = null, me = null, canWrite = null, status = 'idle', rows = [], started = false, note = '';
  let last = '', lastAt = 0, writing = false;
  const listeners = new Set();
  const notify = () => { for (const f of Array.from(listeners)) try { f(); } catch (e) { /* a closed panel */ } };

  // a row from the database is somebody else's data: check every field before it is shown
  function clean(id, d) {
    if (!d || typeof d !== 'object') return null;
    const R = window.GULP_ROSTER || [];
    const coins = Math.floor(+d.coins);
    return {
      id,
      nick: N.allowed(d.nick) ? d.nick : 'A critter',
      animal: typeof d.animal === 'string' && R.some(a => a.id === d.animal && a.kind === 'playable') ? d.animal : 'mullet',
      coins: isFinite(coins) && coins > 0 ? Math.min(coins, 1e12) : 0
    };
  }

  async function start() {
    if (started) return;
    started = true;
    if (SITE) { status = 'off'; notify(); return; }
    const c = window.claude;
    if (!c || typeof c.use !== 'function') { status = 'unavailable'; notify(); return; }
    status = 'loading'; notify();
    const slow = setTimeout(() => { if (status === 'loading') { status = 'slow'; notify(); } }, 10000);
    try {
      const [d, user] = await Promise.all([c.use('db'), c.use('user')]);
      if (!d || !user) { clearTimeout(slow); status = 'unavailable'; notify(); return; }
      db = d;
      me = await user.id();
      try { canWrite = await user.can('data.write'); } catch (e) { canWrite = null; }
      if (!me) canWrite = false;
      db.collection('leaderboard').orderBy('coins', 'desc').limit(LIMIT).onSnapshot(snap => {
        rows = snap.docs.map(x => clean(x.id, x.data())).filter(Boolean);
        if (!snap.metadata.fromCache) clearTimeout(slow);
        status = 'ready'; notify();
        if (window.Gulp && window.Gulp.state) push(window.Gulp.state);
      }, () => { clearTimeout(slow); status = 'error'; notify(); });
    } catch (e) { clearTimeout(slow); status = 'unavailable'; notify(); }
  }

  // Called on every save. Writes only when joined, only when the numbers changed, one write at a time,
  // and at most every 20 seconds unless the player just pressed a button (force).
  function push(s, force) {
    if (!s || !s.board || !s.board.on || !db || !me || canWrite === false || writing) return;
    if (!N.allowed(s.board.nick)) s.board.nick = N.made();
    const row = { nick: s.board.nick, animal: s.animal, coins: Math.floor(s.life.coins), met: s.found.length + (s.seen || []).length };
    const key = JSON.stringify(row);
    if (key === last || (!force && Date.now() - lastAt < EVERY_MS)) return;
    writing = true;
    queue(() => db.doc('leaderboard/' + me).set(Object.assign({ t: Date.now() }, row)))
      .then(() => { last = key; lastAt = Date.now(); note = ''; })
      .catch(e => {
        if (e && e.code === 'invalid_argument') { canWrite = false; s.board.on = false; note = 'This copy of Learn and Dive only lets you look at the leaderboard.'; }
        else if (e && e.code === 'quota_exceeded') note = 'The leaderboard is full right now.';
        else note = 'Your score could not be sent just now. It will try again.';
        notify();
      })
      .then(() => { writing = false; });
  }
  // one write at a time to your row: a Leave right after a score update waits for it, so the row stays gone
  let chain = Promise.resolve();
  function queue(fn) { const p = chain.then(fn); chain = p.catch(() => {}); return p; }
  function newNick() { return N.made(); }
  // nick: a name the player typed, already checked with GULP_NAMES.check; left out, a made-up one
  function join(s, nick) { s.board.on = true; if (N.allowed(nick)) s.board.nick = nick; if (!N.allowed(s.board.nick)) s.board.nick = newNick(); last = ''; push(s, true); }
  function rename(s, nick) { s.board.nick = N.allowed(nick) ? nick : newNick(); last = ''; push(s, true); }
  function leave(s) {
    s.board.on = false; last = '';
    if (db && me) queue(() => db.doc('leaderboard/' + me).delete()).catch(() => { note = 'Could not leave just now. Try again in a moment.'; notify(); });
  }

  window.GULP_BOARD = {
    enabled: !SITE,
    get status() { return status; }, get rows() { return rows; }, get me() { return me; },
    get canWrite() { return canWrite; }, get note() { return note; },
    on: f => listeners.add(f), off: f => listeners.delete(f),
    start, push, join, leave, rename, newNick, LIMIT
  };
})();
