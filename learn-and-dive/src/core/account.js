/* Learn and Dive (code name GULP): signing in, on the website copy only (currentsandcritters.com/learn-and-dive).

   The owner, 2026-12-31: "make it so you can sign in with google and stuff or just play as guest but your info will
   not save when you click create account just have it so you create a username and password and recovery email if
   needed". Before that: "make it so everytime you sign in on a device you do not create a new person on the
   leaderboard after you make your name that is your name".

   So, on the title screen, three ways in:
   - SIGN IN or CREATE AN ACCOUNT: the Currents and Critters account, the very one the card game uses (Firebase
     Authentication). A username and a password: Firebase only knows email and password, so `coral` signs in as
     coral@players.currentsandcritters.com, an address that receives nothing (CC_LOGIN_DOMAIN in the card game's
     preview-app.js, and account_email.py on the game server). A recovery email is optional, and the form asks for a
     grown-up's: the game server mails it a link to confirm it, and only a confirmed one can reset a password.
     Google too, where Firebase allows this website to use it (its authorized domains; checked, so the button only
     shows when it can work).
   - PLAY AS A GUEST: nothing is saved. The game lasts as long as this browser tab (sessionStorage), and a guest
     is not on the leaderboard.
   Signed in, the game is saved under the account on the game server (learn_and_dive_saves.py), so it is the same
   game on every device, and the leaderboard row is the account's: one person, one row (learn_and_dive_board.py).
   A copy is kept on the device too, so the game opens at once and plays on while the server wakes up.

   Two devices: the save with the most Critter Coins ever earned wins, on the server and here. A game saved on this
   device before accounts existed (localStorage gulp.save) moves into the first account that signs in here, if it is
   further along than that account's game; it is kept as gulp.save.before-account either way, and the leaderboard
   row it made goes to the account too (board.js sends the device's id and key with the first signed-in score).

   Nothing here runs in the claude.ai copy (no window.GULP_SITE): there the game saves on the device and the
   leaderboard is the artifact's own database. */
(function () {
  'use strict';
  const SITE = !!window.GULP_SITE;
  const CFG = (SITE && typeof window.GULP_SITE === 'object' && window.GULP_SITE) || {};
  const SERVER = String(CFG.server || 'https://play.currentsandcritters.com').replace(/\/+$/, '');
  const CONFIG_JS = CFG.firebaseConfig || '/firebase-config.js';
  const FB = 'https://www.gstatic.com/firebasejs/10.12.0/';
  const LOGIN_DOMAIN = 'players.currentsandcritters.com';
  const MARK = 'gulp.account';       // localStorage: the account signed in on this device {uid, name, how}
  const GUEST = 'gulp.guest';         // sessionStorage: this tab plays as a guest
  const NOTE = 'gulp.note';           // sessionStorage: a line to show after a reload
  const MAIL = 'gulp.mail';           // sessionStorage: the recovery email typed on Create account, sent after the reload
  const LEGACY = 'gulp.save', LEGACY_BAK = 'gulp.save.bak', BEFORE = 'gulp.save.before-account';
  const PUSH_MS = 120000, WAIT_MS = 30000;
  const probe = st => { try { const k = '__gulp_a'; st.setItem(k, '1'); st.removeItem(k); return st; } catch (e) { return null; } };
  const ls = probe(window.localStorage), ss = probe(window.sessionStorage);

  const listeners = new Set();
  const notify = () => { for (const f of Array.from(listeners)) try { f(); } catch (e) { /* a closed panel */ } };

  // ---------- where the game's save lives: a Storage-like box for GULP_STATE.load and .save ----------
  function box(storage, prefix, onSet) {
    return {
      getItem: k => { try { return storage ? storage.getItem(prefix + k) : null; } catch (e) { return null; } },
      setItem: (k, v) => { if (storage) storage.setItem(prefix + k, v); if (onSet) onSet(k, v); },
      removeItem: k => { try { if (storage) storage.removeItem(prefix + k); } catch (e) { /* blocked */ } }
    };
  }
  const memory = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const acctPrefix = uid => 'gulp.acct.' + uid + '.';
  function readMark() {
    try { const m = JSON.parse((ls && ls.getItem(MARK)) || 'null'); if (m && typeof m.uid === 'string' && m.uid && m.uid.length < 129) return { uid: m.uid, name: String(m.name || ''), how: m.how === 'google' ? 'google' : 'password' }; } catch (e) { /* none */ }
    return null;
  }
  function writeMark(m) { try { if (m) ls.setItem(MARK, JSON.stringify(m)); else ls.removeItem(MARK); } catch (e) { /* blocked */ } }
  const coinsOf = raw => { try { const s = typeof raw === 'string' ? JSON.parse(raw) : raw; const c = s && s.life && +s.life.coins; return isFinite(c) && c >= 0 ? c : -1; } catch (e) { return -1; } };

  let mode = 'off', mark = null, store = null, legacy = null, saveKey = 'gulp.save';
  let mailNote = '', mailSending = false;   // the recovery email typed on Create account: what the title says about it
  // Decide where this visit's game is, before the game reads it (main.js asks first thing).
  // mode: 'account' (signed in on this device), 'guest' (this tab chose to play as a guest), 'choose' (the title asks)
  function boot(ST) {
    saveKey = ST.SAVE_KEY;
    if (!SITE) return null;
    mark = readMark();
    if (mark && ls) {
      mode = 'account'; store = accountBox(mark.uid);
      const mail = ss && ss.getItem(MAIL);
      if (mail) { mailNote = `Sending a link to ${mail.toLowerCase()} for a grown-up to confirm.`; mailSending = true; }
    }
    else if (ss && ss.getItem(GUEST)) { mode = 'guest'; store = box(ss, 'gulp.guest.'); }
    else { mode = 'choose'; store = memory(); }
    // a game saved on this device before accounts: offered to the first account that signs in here
    const raw = ls && ls.getItem(LEGACY);
    if (raw && mode !== 'account') {
      try { const s = ST.repair(JSON.parse(raw)); legacy = { raw, animal: s.animal, coins: Math.floor(s.coins), met: (s.found || []).length, cycle: s.prestige || 0 }; } catch (e) { legacy = null; }
    }
    load();
    return { mode, store };
  }

  // ---------- Firebase, loaded only on the website ----------
  let loading = null, auth = null, user = null, status = SITE ? 'idle' : 'off', googleOk = false, lastToken = '', tokenAt = 0;
  let lost = false;   // this device remembered an account that Firebase no longer has signed in here
  function script(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = () => res(); s.onerror = () => rej(new Error('could not load ' + src));
      document.head.appendChild(s);
    });
  }
  function load() {
    if (!SITE) return Promise.resolve(false);
    if (loading) return loading;
    status = 'loading'; notify();
    loading = (async () => {
      if (!window.__FISH_FIREBASE_CONFIG) await script(CONFIG_JS);
      const cfg = window.__FISH_FIREBASE_CONFIG;
      if (!cfg || !cfg.apiKey || /^REPLACE/.test(cfg.apiKey)) throw new Error('sign-in is not set up');
      if (!window.firebase || !window.firebase.auth) { await script(FB + 'firebase-app-compat.js'); await script(FB + 'firebase-auth-compat.js'); }
      const fb = window.firebase;
      const app = fb.apps && fb.apps.length ? fb.app() : fb.initializeApp(cfg);
      auth = app.auth();
      await new Promise(res => { const off = auth.onAuthStateChanged(u => { user = u || null; off(); res(); }); });
      auth.onAuthStateChanged(u => { const was = user; user = u || null; if (!!was !== !!user) notify(); });
      checkGoogle(cfg.apiKey);
      status = 'ready';
      settle();
      notify();
      return true;
    })().catch(e => {
      status = 'broken'; console.warn('[account] ' + (e && e.message));
      if (mailSending) mailSaid('The recovery email could not be added just now. Add it later in Settings.');
      notify(); return false;
    });
    return loading;
  }
  // Google works only on the domains Firebase lists; ask, so the button is shown only where it can work
  function checkGoogle(key) {
    fetch('https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=' + encodeURIComponent(key), { credentials: 'omit', cache: 'no-store' })
      .then(r => r.json()).then(d => { googleOk = Array.isArray(d && d.authorizedDomains) && d.authorizedDomains.includes(location.hostname); notify(); })
      .catch(() => { googleOk = false; });
  }
  // the account this device remembered is the one Firebase has, or this device is signed out now
  function settle() {
    if (mode !== 'account') return;
    if (!user || user.uid !== mark.uid) {
      writeMark(null); lost = true;
      try { if (ss) ss.removeItem(MAIL); } catch (e) { /* fine */ }
      // its copy of the game stays on this device, and comes back the next time that account signs in here
      if (!window.Gulp || !window.Gulp.playing) { say('You were signed out on this device. Sign in again to keep playing your game.'); location.reload(); }
      else if (window.GULP_HUD) window.GULP_HUD.hint('You were signed out on this device. Your game is not being saved. Sign in again from Settings.', 8000);
      notify();
      return;
    }
    syncOnStart();
    sendMail();
  }
  // The recovery email typed on Create account goes to the game server from the page that came back signed in,
  // so making the account never waits for the server (a free Render server can take a minute to wake up)
  async function sendMail() {
    const email = ss && ss.getItem(MAIL);
    if (!email) return;
    const said = await addEmail(email);
    try { ss.removeItem(MAIL); } catch (e) { /* sent once either way */ }
    mailSaid(said);
  }
  function mailSaid(text) { mailNote = text; mailSending = false; notify(); }

  async function token() {
    if (!(await load()) || !auth || !auth.currentUser) return '';
    try { lastToken = await auth.currentUser.getIdToken(); tokenAt = Date.now(); return lastToken; } catch (e) { return ''; }
  }
  async function post(url, body, keepalive) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), WAIT_MS);
    try {
      // plain text, which the server reads as JSON all the same: no extra CORS question first
      const r = await fetch(url, { method: 'POST', cache: 'no-store', credentials: 'omit', keepalive: !!keepalive, signal: ctl ? ctl.signal : undefined, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body) });
      let out = null; try { out = await r.json(); } catch (e) { out = null; }
      return { code: r.status, out: out && typeof out === 'object' ? out : {} };
    } catch (e) { return { code: 0, out: {} }; } finally { clearTimeout(t); }
  }

  // ---------- checking what is typed ----------
  const loginEmail = name => String(name || '').trim().toLowerCase() + '@' + LOGIN_DOMAIN;
  // a new username is also the name on the leaderboard, so it follows the leaderboard's rules: letters only
  function usernameProblem(name, making) {
    const n = String(name || '').trim();
    if (!n) return 'Type a username.';
    if (making) {
      if (!/^[A-Za-z]+$/.test(n)) return 'Use letters A to Z only, with no spaces.';
      if (n.length < 3 || n.length > 15) return 'Use 3 to 15 letters.';
      if (window.GULP_NAMES && window.GULP_NAMES.rude(n)) return 'Please pick a different username.';
      return '';
    }
    return /^[A-Za-z0-9._-]{3,15}$/.test(n) ? '' : 'Check your username: 3 to 15 letters or numbers.';
  }
  const EASY = ['password', '12345678', '123456789', 'qwertyui', 'abcd1234', 'iloveyou', 'abc12345', '11111111', 'password1'];
  function passwordProblem(pass, name) {
    const p = String(pass || '');
    if (p.length < 8) return 'Use at least 8 letters and numbers.';
    if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Use letters and numbers together.';
    if (name && p.toLowerCase().includes(String(name).trim().toLowerCase())) return 'Pick a password that is not your username.';
    if (EASY.includes(p.toLowerCase()) || /^(.)\1+$/.test(p)) return 'That password is too easy to guess.';
    return '';
  }
  const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
  function emailProblem(email) {
    const e = String(email || '').trim();
    if (!e) return '';
    return e.length >= 6 && e.length <= 190 && EMAIL_RE.test(e) ? '' : 'That email does not look right. Check it, or leave it empty.';
  }
  function authProblem(code) {
    return ({
      'auth/invalid-credential': 'That username and password do not match. Check both and try again.',
      'auth/invalid-login-credentials': 'That username and password do not match. Check both and try again.',
      'auth/wrong-password': 'That username and password do not match. Check both and try again.',
      'auth/user-not-found': 'There is no account with that username. You can create one.',
      'auth/invalid-email': 'Check your username: 3 to 15 letters or numbers.',
      'auth/email-already-in-use': 'That username is taken. Try another one.',
      'auth/weak-password': 'That password is too easy to guess. Make it longer.',
      'auth/user-disabled': 'That account has been turned off.',
      'auth/network-request-failed': 'Could not reach the internet. Check it and try again.',
      'auth/too-many-requests': 'Too many tries in a row. Wait a few minutes, then try again.',
      'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this page and try again.',
      'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',
      'auth/unauthorized-domain': 'Google sign-in is not set up for this website yet. Use a username instead.',
      'auth/operation-not-allowed': 'This way of signing in is not switched on yet.'
    })[code] ?? 'Could not sign you in just now. Try again in a moment.';
  }
  const NOT_READY = 'Signing in is not working right now. You can still play as a guest.';

  // ---------- the three ways in ----------
  async function signIn(name, pass) {
    const bad = usernameProblem(name, false) || (pass ? '' : 'Type your password.');
    if (bad) return { ok: false, why: bad };
    if (!(await load())) return { ok: false, why: NOT_READY };
    try {
      if (auth.currentUser) await auth.signOut();
      const cred = await auth.signInWithEmailAndPassword(loginEmail(name), pass);
      return finish(cred.user, (cred.user && cred.user.displayName) || String(name).trim(), 'password', false);
    } catch (e) { return { ok: false, why: authProblem(e && e.code) }; }
  }
  async function create(name, pass, email) {
    name = String(name || '').trim(); email = String(email || '').trim();
    const bad = usernameProblem(name, true) || passwordProblem(pass, name) || emailProblem(email);
    if (bad) return { ok: false, why: bad };
    if (!(await load())) return { ok: false, why: NOT_READY };
    let cred;
    try {
      if (auth.currentUser) await auth.signOut();
      cred = await auth.createUserWithEmailAndPassword(loginEmail(name), pass);
    } catch (e) { return { ok: false, why: authProblem(e && e.code) }; }
    // the card game fills in its own profile from this the first time the account opens it
    try { await cred.user.updateProfile({ displayName: name }); } catch (e) { /* only a backstop */ }
    // the recovery email is sent from the page that comes back signed in (sendMail), not waited for here
    let emailNote = '', carried = false;
    if (email && ss) { try { ss.setItem(MAIL, email); carried = true; } catch (e) { carried = false; } }
    if (email && !carried) emailNote = await addEmail(email, cred.user);  // no sessionStorage to carry it across
    return finish(cred.user, name, 'password', true, emailNote);
  }
  // Google: called straight from the button's click, so the window it opens counts as one the player asked for
  function google() {
    if (!auth || !googleOk) return Promise.resolve({ ok: false, why: auth ? authProblem('auth/unauthorized-domain') : NOT_READY });
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return auth.signInWithPopup(provider)
      .then(r => finish(r.user, '', 'google', !!(r.additionalUserInfo && r.additionalUserInfo.isNewUser)))
      .catch(e => ({ ok: false, why: authProblem(e && e.code) }));
  }
  // A recovery email: the game server keeps it beside the account and mails it a link to confirm it
  async function addEmail(email, u) {
    const bad = emailProblem(email);
    if (bad || !email) return bad || 'Type an email.';
    let tok = '';
    try { tok = await (u || (auth && auth.currentUser)).getIdToken(); } catch (e) { tok = ''; }
    if (!tok) return 'Sign in first.';
    const { code, out } = await post(SERVER + '/api/account/link-email', { idToken: tok, email: String(email).trim() });
    if (code === 200 && out.ok) return out.verified ? 'That email is already confirmed on your account.' : `We sent a link to ${String(email).trim().toLowerCase()}. Ask a grown-up to open it to confirm the email.`;
    return (out && out.message) || 'The recovery email could not be added just now. Try again later in Settings.';
  }
  async function forgot(name) {
    const bad = usernameProblem(name, false);
    if (bad) return { ok: false, why: bad };
    const { code } = await post(SERVER + '/api/account/forgot-password', { username: String(name).trim() });
    if (!code) return { ok: false, why: 'Could not reach the internet. Check it and try again.' };
    // the server answers the same way whatever it finds, so this cannot be used to ask which usernames exist
    return { ok: true, why: 'If that account has a confirmed recovery email, a link to pick a new password is on its way there.' };
  }

  // ---------- after signing in: which game to play ----------
  // The cloud's game, this tab's guest game, this device's game from before accounts, or this account's copy on this
  // device: the one with the most coins ever earned. Then the page starts again, signed in.
  async function finish(u, name, how, isNew, emailNote) {
    if (!u || !u.uid) return { ok: false, why: 'Could not sign you in just now. Try again in a moment.' };
    const uid = u.uid, mine = accountBox(uid, true);
    let cloud = null, reached = false;
    // An account made a moment ago has no game on the server, so the server is not asked: it may be asleep, and
    // a free Render server takes 16 s or more to wake (Create account used to wait for it)
    if (!isNew) {
      try {
        const tok = await u.getIdToken();
        const { code, out } = await post(SERVER + '/api/learn-and-dive/save/get', { idToken: tok });
        if (code === 200) { reached = true; cloud = out.save && typeof out.save === 'object' ? JSON.stringify(out.save) : null; }
      } catch (e) { /* the game decides from what is here, and the server's rule sorts it out on the next save */ }
    }
    const guestRaw = ss && ss.getItem('gulp.guest.' + saveKey);
    const options = [cloud, mine.getItem(saveKey), guestRaw, legacy && legacy.raw].filter(Boolean);
    let best = null;
    for (const raw of options) if (!best || coinsOf(raw) > coinsOf(best)) best = raw;
    if (best) {
      let s = null; try { s = JSON.parse(best); } catch (e) { s = null; }
      if (s) {
        // a new account's username is its name on the leaderboard ("after you make your name that is your name")
        if (isNew && how === 'password' && window.GULP_NAMES && window.GULP_NAMES.allowed(name)) s.board = { on: true, nick: name };
        mine.setItem(saveKey, JSON.stringify(s));
      }
    } else if (isNew && how === 'password') {
      mine.setItem('newname', name);  // nothing played yet: main.js puts the name on the board when the game starts
    }
    if (best && best !== cloud) mine.setItem('push', '1'); // the cloud has an older game (or none): send this one
    if (legacy && ls) { try { ls.setItem(BEFORE, legacy.raw); ls.removeItem(LEGACY); ls.removeItem(LEGACY_BAK); } catch (e) { /* kept where it was */ } }
    if (ss) { try { ss.removeItem(GUEST); ss.removeItem('gulp.guest.' + saveKey); ss.removeItem('gulp.guest.' + saveKey + '.bak'); } catch (e) { /* fine */ } }
    writeMark({ uid, name: how === 'google' ? '' : name, how });
    const hello = how === 'google' ? 'You are signed in with Google.' : `You are signed in as ${name}.`;
    say(isNew ? `${hello} Your game is saved to your account now.${emailNote ? ' ' + emailNote : ''}` : `${hello}${reached ? '' : ' Your game will be saved to your account as soon as the game server answers.'}`);
    return { ok: true, uid, name, how, isNew, emailNote };
  }
  function say(text) { try { if (ss) ss.setItem(NOTE, text); } catch (e) { /* fine */ } }
  function takeNote() { try { const n = ss && ss.getItem(NOTE); if (n) ss.removeItem(NOTE); return n || ''; } catch (e) { return ''; } }

  function playAsGuest() {
    if (!SITE) return null;
    try { if (ss) ss.setItem(GUEST, '1'); } catch (e) { /* this visit only, then */ }
    mode = 'guest';
    store = ss ? box(ss, 'gulp.guest.') : memory();
    notify();
    return store;
  }
  // The account's copy on this device stays: if the last save had not reached the server yet, signing in here
  // again brings it back (the most coins wins), and nobody else's account can read it.
  async function signOut() {
    await pushNow(false);
    try { if (auth) await auth.signOut(); } catch (e) { /* signed out here either way */ }
    writeMark(null);
    say('You are signed out. Sign in again to keep playing your game.');
  }

  // ---------- keeping a signed-in game on the server ----------
  let pending = null, pushing = false, lastPushAt = 0;
  function accountBox(uid, quiet) {
    return box(ls, acctPrefix(uid), quiet ? null : (k, v) => { if (k === saveKey) pending = v; });
  }
  // what a save says, without the time it was saved (the game saves every few seconds, mostly unchanged)
  function sig(raw) {
    let s; try { s = JSON.parse(raw); } catch (e) { return ''; }
    if (s && typeof s === 'object') delete s.t;
    const j = JSON.stringify(s);
    let h = 5381; for (let i = 0; i < j.length; i++) h = ((h * 33) ^ j.charCodeAt(i)) >>> 0;
    return h.toString(36) + '.' + j.length;
  }
  const sent = () => { try { return ls.getItem(acctPrefix(mark.uid) + 'pushed') || ''; } catch (e) { return ''; } };
  // keepalive: the page is closing, so there is no time to ask Firebase for a token: the one from the last
  // few minutes is used, if there is one
  async function pushNow(keepalive) {
    if (mode !== 'account' || lost || !mark || pushing) return false;
    const raw = pending || (store && store.getItem(saveKey));
    if (!raw) return false;
    const mine = sig(raw);
    if (mine === sent() && !store.getItem('push')) { pending = null; return true; }
    const tok = keepalive ? (Date.now() - tokenAt < 50 * 60000 ? lastToken : '') : await token();
    if (!tok) return false;
    let save; try { save = JSON.parse(raw); } catch (e) { return false; }
    pushing = true;
    const { code, out } = await post(SERVER + '/api/learn-and-dive/save/put', { idToken: tok, save }, keepalive);
    pushing = false; lastPushAt = Date.now();
    if (code === 200) {
      try { ls.setItem(acctPrefix(mark.uid) + 'pushed', mine); ls.removeItem(acctPrefix(mark.uid) + 'push'); } catch (e) { /* sent anyway */ }
      if (pending === raw) pending = null;
      return true;
    }
    if (code === 409 && out.save && !keepalive) newerElsewhere(out.save);
    return false;
  }
  // another device is further along: carry on from its game
  function newerElsewhere(save) {
    if (!mark || !window.Gulp) return;
    try { const raw = JSON.stringify(save); accountBox(mark.uid, true).setItem(saveKey, raw); ls.setItem(acctPrefix(mark.uid) + 'pushed', sig(raw)); } catch (e) { return; }
    say('Your game was further along on another device, so it carries on from there.');
    window.Gulp.resetting = true;   // the game must not save this device's older game over it on the way out
    location.reload();
  }
  // at the start of a signed-in visit: is the server's game newer than this device's copy?
  async function syncOnStart() {
    const tok = await token();
    if (!tok) return;
    const { code, out } = await post(SERVER + '/api/learn-and-dive/save/get', { idToken: tok });
    if (code !== 200) return;
    const here = store.getItem(saveKey);
    if (out.save && coinsOf(out.save) > coinsOf(here)) {
      if (window.Gulp && !window.Gulp.playing) newerElsewhere(out.save);
      else pending = here;  // already playing: the next save meets the server's rule and carries on from the newer game
    } else if (here && (!out.save || coinsOf(here) > coinsOf(out.save) || store.getItem('push'))) {
      pending = here; pushNow(false);
    }
  }
  if (SITE) {
    setInterval(() => { if (pending && Date.now() - lastPushAt >= PUSH_MS) pushNow(false); }, 15000);
    // a fresh token always at hand, for the save sent as the page closes (main.js calls pushNow(true) then)
    setInterval(() => { if (auth && auth.currentUser && Date.now() - tokenAt > 30 * 60000) token(); }, 60000);
  }
  // Starting over, signed in: the server's game starts over too, or the next visit would bring the old one back
  async function startOver(freshSave) {
    if (mode !== 'account' || lost) return true;
    const tok = await token();
    if (!tok) return false;
    const { code } = await post(SERVER + '/api/learn-and-dive/save/put', { idToken: tok, save: freshSave, fresh: true });
    if (code !== 200) return false;
    try { for (const k of [saveKey, saveKey + '.bak', 'push', 'pushed']) ls.removeItem(acctPrefix(mark.uid) + k); } catch (e) { /* fine */ }
    return true;
  }
  // a little per-account memory on this device (the leaderboard row's public id)
  function keep(k, v) { if (mode === 'account' && mark && ls) { try { if (v == null) ls.removeItem(acctPrefix(mark.uid) + k); else ls.setItem(acctPrefix(mark.uid) + k, String(v)); } catch (e) { /* fine */ } } }
  function kept(k) { try { return mode === 'account' && mark && ls ? ls.getItem(acctPrefix(mark.uid) + k) : null; } catch (e) { return null; } }

  window.GULP_ACCOUNT = {
    enabled: SITE,
    get mode() { return mode; }, get status() { return status; }, get googleOk() { return googleOk; },
    get signedIn() { return mode === 'account' && !lost; }, get lost() { return lost; },
    get name() { return mark ? mark.name : ''; }, get how() { return mark ? mark.how : ''; }, get legacy() { return legacy; },
    get mailNote() { return mailNote; }, get mailSending() { return mailSending; },
    on: f => listeners.add(f), off: f => listeners.delete(f),
    boot, load, signIn, create, google, forgot, addEmail, playAsGuest, signOut, startOver, token, pushNow, takeNote, keep, kept,
    // the token from the last few minutes, for a request sent as the page goes away (no time to ask Firebase)
    tokenNow: () => (Date.now() - tokenAt < 50 * 60000 ? lastToken : ''),
    usernameProblem, passwordProblem, emailProblem
  };
})();
