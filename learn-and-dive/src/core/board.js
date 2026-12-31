/* Learn and Dive (code name GULP) leaderboard.

   Two copies of the game, and the board lives in a different place for each:
   - claude.ai (the artifact): the artifact's shared database (claude.ai's `db` capability), one row per signed-in
     person. Database rules (declared with the artifact): everyone who can open Learn and Dive reads the board, each
     player writes only their own row, and the artifact's owner can remove any row. Off claude.ai (a local copy,
     or signed out) the board says it is unavailable and the game plays as normal.
   - currentsandcritters.com (the website copy: the page sets window.GULP_SITE before the game loads, with the
     board's address in GULP_SITE.board): the game server at play.currentsandcritters.com
     (learn_and_dive_board.py in the website's repository), one row per ACCOUNT since 2026-12-31 (owner: "make it
     so everytime you sign in on a device you do not create a new person on the leaderboard after you make your
     name that is your name", then "sign in with google and stuff or just play as guest"). A signed-in game sends
     its Firebase ID token (src/core/account.js) and the server checks it, so the row is the account's on every
     device. A guest is not on the board. Before accounts, each device made a random id and key for itself
     (localStorage gulp.device) and had a row of its own; the first signed-in score from that device sends them
     too, and the server gives that row to the account (or drops it, if the account has a row already).
     Names are unique there, and the server checks how fast a score can grow before it believes it.

   Child safety, by design, in both copies:
   - Joining is a choice: typing a nickname on the title screen, tapping Make one up, or Join in Journal >
     Leaderboard. Nothing about you is sent before that, and Play works with the name left empty.
   - Nicknames are checked by src/core/names.js: letters only, 2 to 16 of them, no rude words, and the screen asks
     for a nickname, not a real name. A made-up critter name ("Splashy Sardine") is one tap away. The website's
     server checks again with the same rules.
   - Each row holds that nickname, the animal being played, lifetime Critter Coins and the animals met.
   - Every row read back is checked again, so a bad name from anywhere is never shown.
   - There is no chat and no way to send anything to another player.
   - Scores come from each player's own game, so the board says it is for fun, not an official ranking. */
(function () {
  'use strict';
  const SITE = !!window.GULP_SITE;
  const N = window.GULP_NAMES;
  const LIMIT = 20, EVERY_MS = 20000, POLL_MS = 45000, SLOW_MS = 10000, WAIT_MS = 30000;
  const API = String((SITE && typeof window.GULP_SITE === 'object' && window.GULP_SITE.board) || 'https://play.currentsandcritters.com/api/learn-and-dive').replace(/\/+$/, '');
  let me = null, canWrite = null, status = 'idle', rows = [], started = false, note = '', total = 0, rank = 0, kept = true;
  let last = '', lastAt = 0, writing = false, again = false;
  const listeners = new Set();
  const notify = () => { for (const f of Array.from(listeners)) try { f(); } catch (e) { /* a closed panel */ } };

  // a row from the database is somebody else's data: check every field before it is shown
  function clean(id, d) {
    if (!d || typeof d !== 'object') return null;
    const R = window.GULP_ROSTER || [];
    const coins = Math.floor(+d.coins);
    return {
      id: String(id),
      nick: N.allowed(d.nick) ? d.nick : 'A critter',
      animal: typeof d.animal === 'string' && R.some(a => a.id === d.animal && a.kind === 'playable') ? d.animal : 'mullet',
      coins: isFinite(coins) && coins > 0 ? Math.min(coins, 1e12) : 0
    };
  }
  // one write at a time to your row: a Leave right after a score update waits for it, so the row stays gone
  let chain = Promise.resolve();
  function queue(fn) { const p = chain.then(fn); chain = p.catch(() => {}); return p; }

  // ---------- claude.ai: the artifact's shared database ----------
  let db = null;
  async function startClaude() {
    const c = window.claude;
    if (!c || typeof c.use !== 'function') { status = 'unavailable'; notify(); return; }
    status = 'loading'; notify();
    const slow = setTimeout(() => { if (status === 'loading') { status = 'slow'; notify(); } }, SLOW_MS);
    try {
      const [d, user] = await Promise.all([c.use('db'), c.use('user')]);
      if (!d || !user) { clearTimeout(slow); status = 'unavailable'; notify(); return; }
      db = d;
      me = await user.id();
      try { canWrite = await user.can('data.write'); } catch (e) { canWrite = null; }
      if (!me) canWrite = false;
      db.collection('leaderboard').orderBy('coins', 'desc').limit(LIMIT).onSnapshot(snap => {
        rows = snap.docs.map(x => clean(x.id, x.data())).filter(Boolean);
        total = rows.length;
        if (!snap.metadata.fromCache) clearTimeout(slow);
        status = 'ready'; notify();
        if (window.Gulp && window.Gulp.state) push(window.Gulp.state);
      }, () => { clearTimeout(slow); status = 'error'; notify(); });
    } catch (e) { clearTimeout(slow); status = 'unavailable'; notify(); }
  }
  function sendClaude(s, row, key) {
    writing = true;
    queue(() => db.doc('leaderboard/' + me).set(Object.assign({ t: Date.now() }, row)))
      .then(() => { last = key; lastAt = Date.now(); note = ''; })
      .catch(e => {
        if (e && e.code === 'invalid_argument') { canWrite = false; s.board.on = false; note = 'This copy of Learn and Dive only lets you look at the leaderboard.'; }
        else if (e && e.code === 'quota_exceeded') note = 'The leaderboard is full right now.';
        else note = 'Your score could not be sent just now. It will try again.';
        notify();
      })
      .then(sent);
  }
  function leaveClaude() {
    if (db && me) queue(() => db.doc('leaderboard/' + me).delete()).catch(() => { note = 'Could not leave just now. Try again in a moment.'; notify(); });
  }

  // ---------- the website: the game server, one row per account (a device row from before accounts moves into it) ----------
  const DEVICE = 'gulp.device';
  const ID_OK = /^[A-Za-z0-9_-]{16,48}$/, KEY_OK = /^[A-Za-z0-9_-]{24,64}$/, PID_OK = /^[0-9a-f]{12}$/;
  // this device's id and key: made the first time it joins, then kept (make: create them if there are none)
  function device(make) {
    try {
      const d = JSON.parse(localStorage.getItem(DEVICE) || 'null');
      if (d && ID_OK.test(d.id) && KEY_OK.test(d.key)) { if (!PID_OK.test(d.pid || '')) d.pid = null; return d; }
    } catch (e) { /* no storage, or a broken record: made again below */ }
    if (!make) return null;
    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, b => ABC[b & 63]).join(''); };
    const d = { id: rnd(22), key: rnd(32), pid: null };
    try { localStorage.setItem(DEVICE, JSON.stringify(d)); if (!device(false)) return null; } catch (e) { return null; }
    return d;
  }
  const ACC = () => (window.GULP_ACCOUNT && window.GULP_ACCOUNT.enabled ? window.GULP_ACCOUNT : null);
  const signedIn = () => !!(ACC() && ACC().signedIn);
  function keepPid(pid) {
    if (signedIn()) { if (PID_OK.test(pid)) ACC().keep('pid', pid); return; }
    const d = device(false);
    if (d && PID_OK.test(pid) && d.pid !== pid) { d.pid = pid; try { localStorage.setItem(DEVICE, JSON.stringify(d)); } catch (e) { /* kept for this visit */ } }
  }
  async function call(path, body) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), WAIT_MS);
    try {
      const opt = { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined };
      // Sent as plain text, which the server reads as JSON all the same: a plain-text POST needs no extra CORS
      // question first, one round trip less to a server that may be waking up. keepalive: a Leave sent just
      // before the page reloads (starting over) still arrives.
      if (body) Object.assign(opt, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body), keepalive: path === '/leave' });
      const r = await fetch(API + path, opt);
      let out = null;
      try { out = await r.json(); } catch (e) { out = null; }
      return { code: r.status, out: out && typeof out === 'object' ? out : {} };
    } finally { clearTimeout(t); }
  }
  // the board in a reply from the server
  function took(out) {
    if (!out || !Array.isArray(out.rows)) return false;
    rows = out.rows.map(r => r && clean(r.id, r)).filter(Boolean).slice(0, LIMIT);
    total = Math.max(rows.length, Math.floor(+out.total) || 0);
    kept = out.kept !== false;
    if (out.me && PID_OK.test(String(out.me.id))) { me = String(out.me.id); rank = Math.floor(+out.me.rank) || 0; keepPid(me); }
    else rank = 0;
    status = 'ready';
    return true;
  }
  let reading = false;
  async function readSite() {
    if (reading) return;
    reading = true;
    if (status === 'idle' || status === 'error') { status = 'loading'; notify(); }
    const slow = setTimeout(() => { if (status === 'loading') { status = 'slow'; notify(); } }, SLOW_MS); // the server may be waking up
    try {
      const d = device(false), pid = signedIn() ? ACC().kept('pid') : d && d.pid, q = pid && PID_OK.test(pid) ? '?me=' + pid : '';
      const { code, out } = await call('/board' + q);
      if (!(code === 200 && took(out))) status = rows.length ? 'slow' : 'error';
    } catch (e) { status = rows.length ? 'slow' : 'error'; }
    clearTimeout(slow);
    reading = false;
    notify();
  }
  function startSite() {
    const d = device(false);
    me = signedIn() ? ACC().kept('pid') : null;
    if (!PID_OK.test(me || '')) me = null;
    // a guest looks at the board; signing in is the way onto it
    if (ACC() && !signedIn()) { canWrite = false; if (window.Gulp && window.Gulp.state) window.Gulp.state.board.on = false; }
    else { try { localStorage.setItem('gulp.probe', '1'); localStorage.removeItem('gulp.probe'); canWrite = true; } catch (e) { canWrite = false; note = 'This browser cannot keep your place on the leaderboard, so you can only look at it.'; } }
    void d;
    readSite().then(() => { if (window.Gulp && window.Gulp.state) push(window.Gulp.state, true); });
    // look again now and then while the game is on screen, so other players' names and scores move
    setInterval(() => { if (document.visibilityState !== 'hidden') readSite(); }, POLL_MS);
  }
  const NAME_NOTE = {
    taken: n => `Someone already has the name ${n}. Pick another name, or make one up.`,
    rude: n => `The leaderboard cannot use the name ${n}. Pick another name, or make one up.`,
    bad: n => `The leaderboard cannot use the name ${n}. Pick another name, or make one up.`
  };
  let renaming = null; // the name you had before a change of name the server has not answered yet
  function sendSite(s, row, key) {
    if (!signedIn()) return;
    writing = true;
    const prev = renaming; renaming = null;
    // this device's row from before accounts, if it made one: the server gives it to the account
    const old = device(false);
    queue(() => ACC().token().then(tok => {
      if (!tok) return { code: 401, out: {} };
      const body = { idToken: tok, nick: row.nick, animal: row.animal, coins: row.coins, met: row.met };
      if (old) Object.assign(body, { device: old.id, key: old.key });
      return call('/score', body);
    }))
      .then(({ code, out }) => {
        if (code === 200 && took(out)) {
          if (old) { try { localStorage.removeItem(DEVICE); } catch (e) { /* sent again next time, which changes nothing */ } }
          last = key; lastAt = Date.now();
          note = out.me && out.me.behind ? 'Your coins on the leaderboard are catching up with your game. They count up while you play.' : '';
          return;
        }
        if (out.error === 'name' && (code === 409 || code === 400)) {
          // the name was refused: keep the name you had, or stay off the board
          const want = row.nick;
          if (prev && s.board.nick === want) s.board.nick = prev; else if (!prev) s.board.on = false;
          note = (NAME_NOTE[out.why] || NAME_NOTE.bad)(want);
          last = '';
          if (window.GULP_HUD && window.GULP_HUD.hint) window.GULP_HUD.hint(note, 6000);
          if (window.Gulp && window.Gulp.save) window.Gulp.save();
          return;
        }
        if (code === 401) { note = 'Sign in again to keep your place on the leaderboard.'; return; }
        note = code === 429 ? 'Lots of players are joining right now. Your score will be sent again in a moment.' : 'Your score could not be sent just now. It will try again.';
      })
      .catch(() => { note = 'Your score could not be sent just now. It will try again.'; })
      .then(() => { sent(); notify(); });
  }
  function leaveSite() {
    rows = rows.filter(r => r.id !== me); rank = 0; notify();
    if (!signedIn()) return;
    // the token at hand, so a Leave sent as the page starts over still goes (keepalive)
    const now = ACC().tokenNow();
    queue(() => (now ? Promise.resolve(now) : ACC().token()).then(tok => call('/leave', { idToken: tok })))
      .then(({ code }) => { if (code !== 200) { note = 'Could not leave just now. Try again in a moment.'; notify(); } else readSite(); })
      .catch(() => { note = 'Could not leave just now. Try again in a moment.'; notify(); });
  }

  // ---------- both ----------
  function start() {
    if (started) return;
    started = true;
    if (SITE) startSite(); else startClaude();
  }
  // a send finished: a button pressed while it was on its way (join, a new name) is sent now
  function sent() {
    writing = false;
    if (again) { again = false; if (window.Gulp && window.Gulp.state) push(window.Gulp.state, true); }
  }
  // Called on every save. Sends only when joined, only when the numbers changed, one at a time, and at most every
  // 20 seconds unless the player just pressed a button (force).
  function push(s, force) {
    if (writing && force) again = true;
    if (!s || !s.board || !s.board.on || writing || canWrite === false) return;
    if (!SITE && (!db || !me)) return;
    if (!N.allowed(s.board.nick)) s.board.nick = N.made();
    const row = { nick: s.board.nick, animal: s.animal, coins: Math.floor(s.life.coins), met: s.found.length + (s.seen || []).length };
    const key = JSON.stringify(row);
    if (key === last || (!force && Date.now() - lastAt < EVERY_MS)) return;
    if (SITE) sendSite(s, row, key); else sendClaude(s, row, key);
  }
  function newNick() { return N.made(); }
  // nick: a name the player typed, already checked with GULP_NAMES.check; left out, a made-up one
  function join(s, nick) { s.board.on = true; renaming = null; if (N.allowed(nick)) s.board.nick = nick; if (!N.allowed(s.board.nick)) s.board.nick = newNick(); last = ''; note = ''; push(s, true); }
  function rename(s, nick) { renaming = s.board.nick; s.board.nick = N.allowed(nick) ? nick : newNick(); last = ''; note = ''; push(s, true); }
  function leave(s) { s.board.on = false; last = ''; renaming = null; if (SITE) leaveSite(); else leaveClaude(); }

  window.GULP_BOARD = {
    enabled: true, kind: SITE ? 'site' : 'claude',
    get status() { return status; }, get rows() { return rows; }, get me() { return me; },
    get canWrite() { return canWrite; }, get note() { return note; },
    get total() { return total; }, get rank() { return rank; }, get kept() { return kept; },
    on: f => listeners.add(f), off: f => listeners.delete(f),
    start, push, join, leave, rename, newNick, LIMIT
  };
})();
