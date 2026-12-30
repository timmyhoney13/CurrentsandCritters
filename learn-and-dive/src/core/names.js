/* Learn and Dive (code name GULP) nicknames for the leaderboard.
   On the title screen a player types a nickname, so they can find themselves on the leaderboard
   (the owner's choice, 2026-12-28; the brief allowed made-up names only). To keep it safe for children:
   - letters and single spaces only, 2 to 16 letters (no numbers, links or symbols);
   - a filter for rude words, checked with spaces taken out and repeated letters squeezed;
   - the title screen asks for a nickname, not a real name, and typing one is never required;
   - every row read back from the leaderboard is checked again, so a name that got past one copy
     of the game is never shown by another.
   The word lists are stored rot13 so the source does not spell them out. Runs in Node too. */
(function (root) {
  'use strict';
  const ADJ = ['Brave', 'Bubbly', 'Clever', 'Gentle', 'Giggly', 'Happy', 'Jolly', 'Lucky', 'Mighty', 'Shiny', 'Sleepy', 'Splashy', 'Sunny', 'Speedy', 'Swift', 'Wiggly'];
  const WHO = ['Mullet', 'Sardine', 'Bunker', 'Roosterfish', 'Dolphin', 'Octopus', 'Sea Star', 'Tarpon', 'Manta', 'Sea Turtle', 'Clownfish', 'Narwhal', 'Hermit Crab', 'Lobster', 'Cuttlefish', 'Sailfish', 'Whale Shark', 'Blue Tang', 'Puffin', 'Pelican'];
  const rot = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
  // anywhere in the name, spaces ignored
  const PARTS = 'shpx shx spx fuvg phag avtt ovgpu ovngpu juber fyhg cbea uvgyre cravf intva qvyqb ergneq snttbg gjng chffl onfgneq nffubyr nefrubyr wnpxnff cvff frkl gvgf xxx phzfubg oybjwbo unaqwbo zbyrfg pbpxfhpx zbgures qhzonff obyybpx ahgfnpx fpebghz grfgvpyr ohggubyr jrgonpx cbbc'.split(' ').map(rot);
  // whole words only, so Bass, Grape, Peacock, Thorny and Scallop stay fine
  const WORDS = 'nff nefr frk pbpx qvpx snt sntf gvg encr encvfg cevpx obbo obbof nany nahf phz wvmm crqb anmv anmvf ubeal jnax jnaxre obare penc qnza uryy gubg arteb fcvp puvax xvxr tbbx qlxr genaal ubzb avt pbba jbc ubr ohgg ohggf ohggurnq ohggsnpr cbb cbbf crr sneg snegf snegl snegvat gheq gheqf'.split(' ').map(rot);
  const MAX = 16, SHOWN = /^[A-Za-z][A-Za-z ]{1,23}$/;

  // letters and single spaces, each word starting with a capital
  function tidy(raw) {
    return String(raw == null ? '' : raw).replace(/[^A-Za-z ]+/g, '').replace(/ +/g, ' ').replace(/^ /, '').slice(0, MAX)
      .split(' ').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
  }
  const squeeze = (s, n) => s.replace(n === 1 ? /(.)\1+/g : /(.)\1{2,}/g, n === 1 ? '$1' : '$1$1');
  function rude(name) {
    const low = String(name).toLowerCase(), flat = low.replace(/[^a-z]/g, '');
    const forms = [flat, squeeze(flat, 1), squeeze(flat, 2)];
    if (PARTS.some(p => forms.some(f => f.includes(p)))) return true;
    return low.split(/[^a-z]+/).filter(Boolean).some(w => [w, squeeze(w, 1), squeeze(w, 2)].some(f => WORDS.includes(f)));
  }
  // what the player typed: { ok, name, why } where why is '', 'empty', 'short' or 'rude'
  function check(raw) {
    const name = tidy(raw).trim();
    if (!name) return { ok: false, name, why: 'empty' };
    if (name.replace(/ /g, '').length < 2) return { ok: false, name, why: 'short' };
    if (rude(name)) return { ok: false, name, why: 'rude' };
    return { ok: true, name, why: '' };
  }
  // a name from the save file or from somebody else's leaderboard row
  const allowed = n => typeof n === 'string' && SHOWN.test(n) && !/  /.test(n) && !rude(n);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // only pairs that fit in MAX letters: a longer one ("Speedy Hermit Crab") was cut short by tidy() when it was
  // checked on Play, and joined as "Speedy Hermit Cr" (found 2026-12-29)
  const made = () => { let n; do n = pick(ADJ) + ' ' + pick(WHO); while (n.length > MAX); return n; };

  const api = { tidy, check, allowed, rude, made, MAX };
  root.GULP_NAMES = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
