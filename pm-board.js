/* =====================================================================
   pm-board.js 1.0.0 — Online-Bestenliste für peppigminze-Spiele
   ---------------------------------------------------------------------
   Baut auf pm-cloud.js (1.1, cloud.board) auf und wird wie pm-kit.js
   byte-gleich in jedes Spiel kopiert. Quelle: peppigminze.com/shared/.

     <script src="pm-cloud.js"></script>
     <script src="pm-board.js"></script>
     const board = PMBoard.create({
       app: 'railbreaker',                    // App-ID = apps/{app}/public/{uid}
       lang: 'de',                            // 'de' | 'en'
       title: 'Bestenliste',
       color: '#ff3df0',                      // Akzentfarbe der App (hell, auf dunklem Grund)
       fields: [{ key: 'score', label: 'Punkte' }, { key: 'wave', label: 'Welle' }],
       scores: () => ({ score: best.score, wave: best.wave })   // lokale Bestwerte
     });
     board.open();     // Fenster öffnen (Anmeldung + Top 20)
     board.submit();   // nach jedem Lauf: lokale Bestwerte hochladen (nur wenn angemeldet)

   Spielen geht ohne Konto. Wer sich anmeldet, dessen lokale Bestwerte gehen
   automatisch mit. Welche Felder erlaubt sind, steht in firestore.rules (scoreKeys).
   Lokal mit Emulator testen: ?emu an die Adresse hängen (nur localhost).
   ===================================================================== */
(function () {
'use strict';

const TEXT = {
  de: {
    title: 'Bestenliste', close: 'Schliessen', connecting: 'Verbinde…', loading: 'Lädt…',
    offline: 'Die Bestenliste ist gerade nicht erreichbar. Spielen geht trotzdem, deine Bestwerte bleiben gespeichert.',
    unreachable: 'Die Bestenliste ist gerade nicht erreichbar.',
    empty: 'Noch keine Einträge. Sei die erste Person!',
    signedIn: 'Angemeldet als', counts: 'deine Bestwerte zählen automatisch.', signOut: 'Abmelden',
    pickHandle: 'Wähl einmal einen Benutzernamen. Er erscheint in der Bestenliste und gilt für alle peppigminze-Apps.',
    handle: 'Benutzername (a–z, 0–9, . _ -)', claim: 'Benutzername wählen', saving: 'Speichere…',
    loginIntro: 'Melde dich mit deinem peppigminze-Konto an, damit deine Bestwerte in die Liste kommen. Spielen geht auch ohne.',
    signupIntro: 'Erstell ein peppigminze-Konto. Es gilt für alle Apps auf peppigminze.com.',
    email: 'E-Mail', password: 'Passwort', login: 'Anmelden', signup: 'Konto erstellen',
    haveAccount: 'Ich habe schon ein Konto', newAccount: 'Neues Konto erstellen', forgot: 'Passwort vergessen',
    needEmail: 'Gib zuerst deine E-Mail-Adresse ein.', resetSent: 'Wir haben dir eine E-Mail zum Zurücksetzen geschickt.',
    creating: 'Erstelle Konto…', signingIn: 'Melde an…', mine: 'Dein Bestwert (ausserhalb der Top {n}):',
    rank: 'Rang', name: 'Name', locale: 'de-CH'
  },
  en: {
    title: 'Leaderboard', close: 'Close', connecting: 'Connecting…', loading: 'Loading…',
    offline: 'The leaderboard is offline right now. You can still play, your best scores stay saved.',
    unreachable: 'The leaderboard is offline right now.',
    empty: 'No entries yet. Be the first!',
    signedIn: 'Signed in as', counts: 'your best scores count automatically.', signOut: 'Sign out',
    pickHandle: 'Pick a username once. It shows on the leaderboard and works for all peppigminze apps.',
    handle: 'Username (a–z, 0–9, . _ -)', claim: 'Save username', saving: 'Saving…',
    loginIntro: 'Sign in with your peppigminze account to put your best scores on the board. You can play without one.',
    signupIntro: 'Create a peppigminze account. It works for every app on peppigminze.com.',
    email: 'Email', password: 'Password', login: 'Sign in', signup: 'Create account',
    haveAccount: 'I already have an account', newAccount: 'Create a new account', forgot: 'Forgot password',
    needEmail: 'Enter your email address first.', resetSent: 'We sent you an email to reset your password.',
    creating: 'Creating account…', signingIn: 'Signing in…', mine: 'Your best (outside the top {n}):',
    rank: 'Rank', name: 'Name', locale: 'en-GB'
  }
};

const CSS = `
.pmb-back{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;
  background:rgba(4,5,10,.78);font-family:inherit;color:#eef0f6;animation:pmb-in .16s ease-out}
.pmb-back[hidden]{display:none}
.pmb{width:min(480px,100%);max-height:min(720px,calc(100vh - 32px));overflow:auto;background:#10131c;border:1px solid #2a3142;
  border-radius:16px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.6);font-size:15px;line-height:1.45;text-align:left}
.pmb h2{margin:0;font-size:20px;font-weight:700;letter-spacing:.02em;color:var(--pmb-accent)}
.pmb-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.pmb .pmb-x{width:40px;height:40px;border-radius:50%;border:1px solid #2a3142;background:#171b27;color:#eef0f6;font-size:22px;line-height:1;cursor:pointer;flex:none}
.pmb button,.pmb input{font:inherit}
.pmb h2,.pmb button,.pmb input,.pmb p,.pmb li,.pmb div{letter-spacing:normal;text-transform:none;font-style:normal;text-shadow:none}
.pmb button{box-shadow:none;margin:0;min-width:0;width:auto;height:auto}
.pmb-tabs[hidden]{display:none}
.pmb-x:hover,.pmb-x:focus-visible{border-color:var(--pmb-accent)}
.pmb :focus-visible{outline:2px solid var(--pmb-accent);outline-offset:2px}
.pmb-acc{background:#151927;border:1px solid #2a3142;border-radius:12px;padding:14px;margin-bottom:14px}
.pmb-sub{color:#aab2c3;font-size:14px;margin:0 0 10px}
.pmb-msg{min-height:1.2em;color:#aab2c3;font-size:13px;margin:6px 0}
.pmb-msg.err{color:#ff8a9a}
.pmb-in{display:block;width:100%;box-sizing:border-box;margin:0 0 8px;padding:10px 12px;border-radius:10px;border:1px solid #2f3749;
  background:#0b0e15;color:#eef0f6;font:inherit;font-size:15px}
.pmb-in:focus{border-color:var(--pmb-accent);outline:none}
.pmb-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pmb-who{flex:1;min-width:160px;font-size:14px;color:#aab2c3}
.pmb-who b{color:var(--pmb-accent)}
.pmb-btn{padding:9px 16px;border-radius:999px;border:1px solid #3a4358;background:#1a1f2d;color:#eef0f6;cursor:pointer;font-weight:600;font-size:14px}
.pmb-btn:hover{border-color:var(--pmb-accent)}
.pmb-btn.pri{background:var(--pmb-accent);border-color:var(--pmb-accent);color:#0b0d14}
.pmb-link{background:none;border:0;padding:6px 4px;color:#cfd5e2;text-decoration:underline;cursor:pointer;font-size:13px}
.pmb-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.pmb-tab{padding:6px 14px;border-radius:999px;border:1px solid #3a4358;background:#1a1f2d;color:#eef0f6;cursor:pointer;font-size:13px;font-weight:600}
.pmb-tab[aria-selected="true"]{background:var(--pmb-accent);border-color:var(--pmb-accent);color:#0b0d14}
.pmb-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.pmb-list li,.pmb-mine{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:10px;background:#151927;border:1px solid #232a3a}
.pmb-list li.me,.pmb-mine{border-color:var(--pmb-accent)}
.pmb-r{width:34px;color:#aab2c3;font-variant-numeric:tabular-nums}
.pmb-n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.me .pmb-n,.pmb-mine .pmb-n{color:var(--pmb-accent);font-weight:700}
.pmb-v{font-variant-numeric:tabular-nums;font-weight:600}
.pmb-note{color:#aab2c3;font-size:14px;padding:10px 0}
.pmb-mineh{color:#aab2c3;font-size:13px;margin:12px 0 6px}
@keyframes pmb-in{from{background-color:rgba(4,5,10,0)}}
@media (prefers-reduced-motion:reduce){.pmb-back{animation:none}}
`;

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function create(opts) {
  const o = Object.assign({ lang: 'de', limit: 20, color: '#7dd3fc', fields: [{ key: 'score', label: 'Punkte' }], scores: () => ({}) }, opts || {});
  const t = TEXT[o.lang] || TEXT.de;
  const title = o.title || t.title;
  const fmt = v => (Number(v) || 0).toLocaleString(t.locale);
  let cloud = null, profile = null, state = 'loading', seq = 0, mode = 'login', field = o.fields[0].key, back = null, lastFocus = null;
  const listeners = [];
  const changed = () => { listeners.forEach(f => { try { f(state); } catch (e) { /* egal */ } }); if (isOpen()) render(); };

  const emu = /[?&]emu\b/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? { auth: 'http://127.0.0.1:9099', host: '127.0.0.1', port: 8089 } : undefined;
  const ready = (typeof PMCloud === 'undefined' ? Promise.reject(new Error('pm-cloud.js fehlt')) : PMCloud.init({ app: o.app, emulator: emu }))
    .then(c => { cloud = c; c.onUser(() => refresh()); })
    .catch(() => { state = 'offline'; changed(); });

  async function refresh() {
    const my = ++seq, u = cloud && cloud.user;
    let p = null;
    if (u) { try { p = await cloud.profile(); } catch (e) { p = null; } }
    if (my !== seq) return;
    profile = p;
    state = !u ? 'out' : (p ? 'in' : 'noprofile');
    changed();
    if (state === 'in') submit();
  }
  function localScores() {
    let s = {};
    try { s = o.scores() || {}; } catch (e) { s = {}; }
    const out = {};
    for (const f of o.fields) { const v = Math.floor(Number(s[f.key])); if (Number.isFinite(v) && v > 0) out[f.key] = v; }
    return out;
  }
  function submit() {
    if (state !== 'in') return Promise.resolve(false);
    return cloud.board.submit(localScores()).then(r => { if (r && isOpen()) renderList(); return r; }).catch(() => false);
  }
  const errText = e => cloud ? cloud.errorText(e) : String(e && e.message || e);

  /* ---------- Fenster ---------- */
  function build() {
    if (!document.getElementById('pmb-style')) {
      const st = document.createElement('style'); st.id = 'pmb-style'; st.textContent = CSS; document.head.appendChild(st);
    }
    back = document.createElement('div');
    back.className = 'pmb-back'; back.hidden = true;
    back.style.setProperty('--pmb-accent', o.color);
    back.innerHTML = `<div class="pmb" role="dialog" aria-modal="true" aria-labelledby="pmb-title-${o.app}">
      <div class="pmb-head"><h2 id="pmb-title-${o.app}"></h2><button class="pmb-x" type="button" aria-label="${t.close}">×</button></div>
      <div class="pmb-acc" aria-live="polite"></div>
      <div class="pmb-tabs" role="tablist"></div>
      <ol class="pmb-list"></ol><div class="pmb-mineslot"></div></div>`;
    back.querySelector('h2').textContent = title;
    back.querySelector('.pmb-x').onclick = close;
    back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
    // Tasten bleiben im Fenster: sonst steuert das Tippen im Formular das Spiel
    for (const ev of ['keydown', 'keyup', 'keypress']) back.addEventListener(ev, e => {
      e.stopPropagation();
      if (ev === 'keydown' && e.key === 'Escape') { e.preventDefault(); close(); }
      if (ev === 'keydown' && e.key === 'Tab') trap(e);
    });
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'wheel', 'contextmenu']) back.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    // Fenster ist modal: Tasten ausserhalb (Fokus verloren) erreichen das Spiel nicht, Escape schliesst
    for (const ev of ['keydown', 'keyup', 'keypress']) window.addEventListener(ev, e => {
      if (!isOpen() || back.contains(e.target)) return;
      e.stopPropagation();
      if (ev === 'keydown' && e.key === 'Escape') { e.preventDefault(); close(); }
      else if (ev === 'keydown' && e.key === 'Tab') { e.preventDefault(); back.querySelector('.pmb-x').focus(); }
    }, true);
    document.body.appendChild(back);
  }
  function trap(e) {
    const f = [...back.querySelectorAll('button,input,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function isOpen() { return !!back && !back.hidden; }
  function open(key) {
    if (!back) build();
    if (key && o.fields.some(f => f.key === key)) field = key;
    lastFocus = document.activeElement;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    back.hidden = false;
    render();
    back.querySelector('.pmb-x').focus();
    if (o.onOpen) o.onOpen();
  }
  function close() {
    if (!isOpen()) return;
    back.hidden = true;
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* egal */ }
    if (o.onClose) o.onClose();
  }
  function render() {
    renderAccount(); renderTabs(); renderList();
    if (!back.contains(document.activeElement)) back.querySelector('.pmb-x').focus();   // Fokus bleibt im Fenster
  }

  function renderAccount() {
    const el = back.querySelector('.pmb-acc');
    if (state === 'loading') { el.innerHTML = `<div class="pmb-msg">${t.connecting}</div>`; return; }
    if (state === 'offline') { el.innerHTML = `<div class="pmb-msg">${t.offline}</div>`; return; }
    if (state === 'in') {
      el.innerHTML = `<div class="pmb-row"><div class="pmb-who">${t.signedIn} <b></b> · ${t.counts}</div>
        <button class="pmb-btn" type="button" data-a="out">${t.signOut}</button></div>`;
      el.querySelector('.pmb-who b').textContent = profile.handle;
      el.querySelector('[data-a=out]').onclick = () => cloud.signOut();
      return;
    }
    if (state === 'noprofile') {
      el.innerHTML = `<p class="pmb-sub">${t.pickHandle}</p>
        <input class="pmb-in" data-f="handle" maxlength="24" autocomplete="username" placeholder="${t.handle}" aria-label="${t.handle}">
        <div class="pmb-msg" role="status"></div>
        <div class="pmb-row"><button class="pmb-btn pri" type="button" data-a="claim">${t.claim}</button>
        <button class="pmb-btn" type="button" data-a="out">${t.signOut}</button></div>`;
      const msg = el.querySelector('.pmb-msg');
      el.querySelector('[data-a=out]').onclick = () => cloud.signOut();
      el.querySelector('[data-a=claim]').onclick = async () => {
        msg.className = 'pmb-msg'; msg.textContent = t.saving;
        try {
          const h = el.querySelector('[data-f=handle]').value.trim().toLowerCase();
          profile = await cloud.claimHandle(h, h); state = 'in'; changed(); submit();
        } catch (e) { msg.className = 'pmb-msg err'; msg.textContent = errText(e); }
      };
      return;
    }
    const signup = mode === 'signup';
    el.innerHTML = `<p class="pmb-sub">${signup ? t.signupIntro : t.loginIntro}</p>
      <form novalidate>
        <input class="pmb-in" data-f="email" type="email" autocomplete="email" placeholder="${t.email}" aria-label="${t.email}">
        <input class="pmb-in" data-f="pw" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${t.password}" aria-label="${t.password}">
        ${signup ? `<input class="pmb-in" data-f="handle" maxlength="24" autocomplete="username" placeholder="${t.handle}" aria-label="${t.handle}">` : ''}
        <div class="pmb-msg" role="status"></div>
        <div class="pmb-row">
          <button class="pmb-btn pri" type="submit">${signup ? t.signup : t.login}</button>
          <button class="pmb-link" type="button" data-a="switch">${signup ? t.haveAccount : t.newAccount}</button>
          ${signup ? '' : `<button class="pmb-link" type="button" data-a="reset">${t.forgot}</button>`}
        </div>
      </form>`;
    const msg = el.querySelector('.pmb-msg');
    const say = (s, bad) => { msg.className = 'pmb-msg' + (bad ? ' err' : ''); msg.textContent = s; };
    const val = k => { const i = el.querySelector(`[data-f=${k}]`); return i ? i.value : ''; };
    el.querySelector('[data-a=switch]').onclick = () => { mode = signup ? 'login' : 'signup'; renderAccount(); el.querySelector('[data-f=email]').focus(); };
    if (!signup) el.querySelector('[data-a=reset]').onclick = async () => {
      if (!val('email').trim()) { say(t.needEmail, true); return; }
      try { await cloud.resetPassword(val('email')); say(t.resetSent); } catch (e) { say(errText(e), true); }
    };
    el.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      say(signup ? t.creating : t.signingIn);
      try {
        if (signup) { const h = val('handle').trim().toLowerCase(); await cloud.signUp(val('email'), val('pw'), { handle: h, displayName: h }); await refresh(); }
        else await cloud.signIn(val('email'), val('pw'));
      } catch (e) { say(errText(e), true); }
    };
  }

  function renderTabs() {
    const el = back.querySelector('.pmb-tabs');
    el.hidden = o.fields.length < 2;
    el.innerHTML = '';
    for (const f of o.fields) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pmb-tab'; b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(f.key === field));
      b.textContent = f.label;
      b.onclick = () => { field = f.key; renderTabs(); renderList(); el.querySelector('[aria-selected=true]').focus(); };
      el.appendChild(b);
    }
  }

  let listSeq = 0;
  function renderList() {
    const list = back.querySelector('.pmb-list'), slot = back.querySelector('.pmb-mineslot'), my = ++listSeq, key = field;
    const note = s => { list.innerHTML = ''; slot.innerHTML = `<div class="pmb-note">${s}</div>`; };
    if (state === 'offline') { note(t.unreachable); return; }
    note(t.loading);
    ready.then(() => cloud ? cloud.board.top(key, o.limit).catch(() => null) : null).then(rows => {
      if (my !== listSeq || !isOpen()) return;
      if (rows === null) { note(t.unreachable); return; }
      rows = rows.filter(r => Number(r[key]) > 0);
      slot.innerHTML = '';
      list.innerHTML = '';
      if (!rows.length) { note(t.empty); return; }
      const uid = cloud.user && cloud.user.uid;
      let mineIn = false;
      rows.forEach((r, i) => {
        const li = document.createElement('li');
        const me = !!uid && r.id === uid; if (me) { mineIn = true; li.className = 'me'; }
        li.innerHTML = `<span class="pmb-r">#${i + 1}</span><span class="pmb-n">${esc(r.name || '???')}</span><span class="pmb-v">${fmt(r[key])}</span>`;
        list.appendChild(li);
      });
      const mine = localScores()[key] || 0;
      if (state === 'in' && !mineIn && mine > 0) {
        slot.innerHTML = `<div class="pmb-mineh">${t.mine.replace('{n}', o.limit)}</div>
          <div class="pmb-mine"><span class="pmb-n">${esc(profile.handle)}</span><span class="pmb-v">${fmt(mine)}</span></div>`;
      }
    });
  }

  return {
    ready, open, close, submit, refresh,
    isOpen, state: () => state, profile: () => profile, cloud: () => cloud,
    onChange: f => listeners.push(f)
  };
}

window.PMBoard = { create, version: '1.0.0' };
})();
