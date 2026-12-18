/* =====================================================================
   pm-cloud.js — peppigminze-Konto & gemeinsame Datenbank für alle Apps
   ---------------------------------------------------------------------
   Ein Script für jede App (wie pm-kit.js). Lädt das Firebase-SDK erst,
   wenn es gebraucht wird, direkt vom Google-CDN – kein Build nötig.

     <script src="pm-cloud.js"></script>
     const cloud = await PMCloud.init({ app: 'nexus' });
     cloud.onUser(u => …);                       // u = { uid, email, emailVerified } | null
     await cloud.signUp(email, pw, { handle, displayName });
     await cloud.signIn(email, pw);
     const p = await cloud.profile();            // { handle, displayName } | null
     await cloud.data.set('nets', id, obj);      // apps/nexus/users/{uid}/nets/{id}
     const all = await cloud.data.list('nets');
     await cloud.board.submit({ score: 1234 });  // apps/nexus/public/{uid}, nur Bestwerte
     const top = await cloud.board.top('score', 20);

   Datenmodell und Regeln: firebase/firestore.rules.
   Bestehende Apps (GAINFORGE, SILVAN.OS) nutzen dasselbe Projekt und
   dieselben Konten – ein Konto gilt für alle peppigminze-Apps.
   ===================================================================== */
(function () {
'use strict';
const SDK = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CONFIG = {
  apiKey: 'AIzaSyDPzEUZjs_5UqXGjJIXFvivdk-Tqydp28A',
  authDomain: 'silvanos-1e7a0.firebaseapp.com',
  projectId: 'silvanos-1e7a0',
  storageBucket: 'silvanos-1e7a0.firebasestorage.app',
  messagingSenderId: '755310344822',
  appId: '1:755310344822:web:1c53ab90bcb3ab4e4f7d57'
};
const HANDLE_RE = /^[a-z0-9._-]{3,24}$/;

/* Fehlermeldungen auf Deutsch (Schweiz) */
const MSG = {
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/missing-email': 'Bitte gib deine E-Mail-Adresse ein.',
  'auth/missing-password': 'Bitte gib dein Passwort ein.',
  'auth/weak-password': 'Das Passwort braucht mindestens 6 Zeichen.',
  'auth/email-already-in-use': 'Mit dieser E-Mail gibt es schon ein peppigminze-Konto – melde dich an.',
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
  'auth/user-not-found': 'E-Mail oder Passwort stimmt nicht.',
  'auth/user-disabled': 'Dieses Konto ist gesperrt.',
  'auth/too-many-requests': 'Zu viele Versuche. Warte kurz und versuch es nochmals.',
  'auth/network-request-failed': 'Keine Verbindung. Prüfe dein Internet.',
  'auth/requires-recent-login': 'Melde dich zur Sicherheit nochmals an und wiederhole den Schritt.',
  'auth/unauthorized-domain': 'Diese Adresse ist in Firebase nicht freigeschaltet (Authentication → Einstellungen → Autorisierte Domains).',
  'auth/operation-not-allowed': 'Diese Anmeldemethode ist in Firebase nicht eingeschaltet.',
  'permission-denied': 'Keine Berechtigung – die Datenbank-Regeln lassen das nicht zu.',
  'unavailable': 'Die Datenbank ist gerade nicht erreichbar.',
  'handle-taken': 'Dieser Benutzername ist schon vergeben.',
  'handle-invalid': 'Benutzername: 3–24 Zeichen, nur a–z, 0–9, Punkt, Strich, Unterstrich.',
  'not-signed-in': 'Du bist nicht angemeldet.',
  'no-profile': 'Wähl zuerst einen Benutzernamen.'
};
const err = (code, raw) => { const e = new Error(MSG[code] || (raw && raw.message) || code); e.code = code; return e; };
const wrap = e => { if (e && e.code && MSG[e.code]) return err(e.code, e); const c = e && e.code ? String(e.code).replace(/^firestore\//, '') : ''; return MSG[c] ? err(c, e) : e; };

let loading = null;
function load(opts) {
  if (loading) return loading;
  loading = (async () => {
    const [appM, authM, fsM] = await Promise.all([
      import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')
    ]);
    const cfg = Object.assign({}, CONFIG, opts.config || {});
    const existing = appM.getApps().find(a => a.name === 'pm-cloud');
    const app = existing || appM.initializeApp(cfg, 'pm-cloud');
    const auth = authM.initializeAuth(app, { persistence: [authM.indexedDBLocalPersistence, authM.browserLocalPersistence] });
    auth.languageCode = 'de';
    let db;
    try { db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }), ignoreUndefinedProperties: true }); }
    catch (e) { db = fsM.initializeFirestore(app, { localCache: fsM.memoryLocalCache(), ignoreUndefinedProperties: true }); }
    if (opts.emulator) {   // nur für lokale Tests
      authM.connectAuthEmulator(auth, opts.emulator.auth, { disableWarnings: true });
      fsM.connectFirestoreEmulator(db, opts.emulator.host, opts.emulator.port);
    }
    return { appM, A: authM, F: fsM, app, auth, db };
  })();
  return loading;
}

async function init(opts = {}) {
  if (!opts.app || !/^[a-z0-9-]{2,32}$/.test(opts.app)) throw new Error('PMCloud.init: app-ID fehlt oder ist ungültig');
  const { A, F, auth, db } = await load(opts);
  const APP = opts.app;
  const me = () => auth.currentUser;
  const need = () => { if (!me()) throw err('not-signed-in'); return me().uid; };
  const pub = u => u ? { uid: u.uid, email: u.email, emailVerified: u.emailVerified } : null;
  const ready = new Promise(r => { const off = A.onAuthStateChanged(auth, () => { off(); r(); }); });
  const userCol = (c) => F.collection(db, 'apps', APP, 'users', need(), c);
  const userDoc = (c, id) => F.doc(db, 'apps', APP, 'users', need(), c, id);
  const plain = o => JSON.parse(JSON.stringify(o));   // undefined/Funktionen raus, reines JSON
  const BOARD_GAP = 6000;                              // Regeln: höchstens alle 5 s ein Eintrag
  let boardQueue = {}, boardFlush = null, boardLast = 0;

  const api = {
    app: APP,
    ready,
    get user() { return pub(me()); },
    onUser(cb) { return A.onAuthStateChanged(auth, u => cb(pub(u))); },

    async handleFree(handle) {
      const h = String(handle || '').trim().toLowerCase();
      if (!HANDLE_RE.test(h)) throw err('handle-invalid');
      const s = await F.getDoc(F.doc(db, 'handles', h));
      return !s.exists();
    },
    async signUp(email, pw, { handle, displayName } = {}) {
      const h = String(handle || '').trim().toLowerCase();
      if (!HANDLE_RE.test(h)) throw err('handle-invalid');
      try {
        if (!(await api.handleFree(h))) throw err('handle-taken');
        const cred = await A.createUserWithEmailAndPassword(auth, String(email).trim(), pw);
        try { await api.claimHandle(h, displayName || h); }
        catch (e) { await cred.user.delete().catch(() => {}); throw e; }   // kein halbes Konto zurücklassen
        A.sendEmailVerification(cred.user).catch(() => {});
        return pub(cred.user);
      } catch (e) { throw wrap(e); }
    },
    async signIn(email, pw) {
      try { return pub((await A.signInWithEmailAndPassword(auth, String(email).trim(), pw)).user); }
      catch (e) { throw wrap(e); }
    },
    signOut() { return A.signOut(auth); },
    async resetPassword(email) {
      try { await A.sendPasswordResetEmail(auth, String(email).trim()); } catch (e) { throw wrap(e); }
    },
    async changePassword(oldPw, newPw) {
      const u = me(); if (!u) throw err('not-signed-in');
      try { await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, oldPw)); await A.updatePassword(u, newPw); }
      catch (e) { throw wrap(e); }
    },

    /* Profil (für alle Apps gleich). Konten aus GAINFORGE haben noch keins → claimHandle */
    async profile() {
      const s = await F.getDoc(F.doc(db, 'profiles', need())).catch(e => { throw wrap(e); });
      return s.exists() ? s.data() : null;
    },
    async claimHandle(handle, displayName) {
      const uid = need(), h = String(handle || '').trim().toLowerCase();
      if (!HANDLE_RE.test(h)) throw err('handle-invalid');
      const b = F.writeBatch(db);
      b.set(F.doc(db, 'handles', h), { uid });
      b.set(F.doc(db, 'profiles', uid), { handle: h, displayName: String(displayName || h).slice(0, 40), createdAt: Date.now() });
      try { await b.commit(); } catch (e) { if (e.code === 'permission-denied') throw err('handle-taken'); throw wrap(e); }
      return { handle: h, displayName: String(displayName || h).slice(0, 40) };
    },
    async setDisplayName(name) {
      try { await F.updateDoc(F.doc(db, 'profiles', need()), { displayName: String(name || '').slice(0, 40), updatedAt: Date.now() }); }
      catch (e) { throw wrap(e); }
    },
    async isAdmin() {
      try { return (await F.getDoc(F.doc(db, 'admins', need()))).exists(); } catch (e) { return false; }
    },

    /* Private Daten dieser App: apps/{app}/users/{uid}/{collection}/{id} */
    data: {
      async list(c) { try { const qs = await F.getDocs(userCol(c)); return qs.docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { throw wrap(e); } },
      async get(c, id) { try { const s = await F.getDoc(userDoc(c, id)); return s.exists() ? s.data() : null; } catch (e) { throw wrap(e); } },
      async set(c, id, obj) { try { await F.setDoc(userDoc(c, id), plain(obj)); } catch (e) { throw wrap(e); } },
      async del(c, id) { try { await F.deleteDoc(userDoc(c, id)); } catch (e) { throw wrap(e); } },
      watch(c, cb) { return F.onSnapshot(userCol(c), qs => cb(qs.docs.map(d => ({ id: d.id, ...d.data() })))); }
    },

    /* Bestenliste dieser App: apps/{app}/public/{uid} = { uid, name, updatedAt, <Punkte> }
       name ist immer der Benutzername. Es zählen nur Bestwerte (ganze Zahlen ≥ 0).
       Welche Punkte-Felder erlaubt sind, steht in firestore.rules (scoreKeys). */
    board: {
      async submit(scores) {
        const uid = need();
        const clean = {};
        for (const k in (scores || {})) { const v = Math.floor(Number(scores[k])); if (Number.isFinite(v) && v > 0) clean[k] = v; }
        if (!Object.keys(clean).length) return false;
        for (const k in clean) boardQueue[k] = Math.max(boardQueue[k] || 0, clean[k]);
        if (!boardFlush) boardFlush = new Promise(r => setTimeout(r, Math.max(0, boardLast + BOARD_GAP - Date.now())))
          .then(async () => {
            const want = boardQueue; boardQueue = {}; boardFlush = null;
            try {
              const p = await api.profile(); if (!p) throw err('no-profile');
              const ref = F.doc(db, 'apps', APP, 'public', uid);
              const cur = (await F.getDoc(ref)).data() || {};
              const next = {};
              for (const k in want) if (want[k] > (cur[k] || 0)) next[k] = want[k];
              if (!Object.keys(next).length && cur.name === p.handle) return false;
              await F.setDoc(ref, { uid, name: p.handle, updatedAt: F.serverTimestamp(), ...next }, { merge: true });
              boardLast = Date.now();
              return true;
            } catch (e) { throw wrap(e); }
          });
        return boardFlush;
      },
      async top(field, n = 20) {
        try {
          const q = F.query(F.collection(db, 'apps', APP, 'public'), F.orderBy(String(field), 'desc'), F.limit(Math.min(Math.max(1, n | 0), 100)));
          return (await F.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e) { throw wrap(e); }
      },
      async mine() {
        try { const s = await F.getDoc(F.doc(db, 'apps', APP, 'public', need())); return s.exists() ? s.data() : null; }
        catch (e) { throw wrap(e); }
      }
    },

    /* Konto ganz löschen: Daten dieser App, Bestenlisten-Eintrag, Profil, Benutzername, Anmeldung.
       Daten anderer Apps (z. B. GAINFORGE unter users/{uid}) bleiben liegen. */
    async deleteAccount(pw, collections = []) {
      const u = me(); if (!u) throw err('not-signed-in');
      try {
        await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, pw));
        for (const c of collections) { const list = await api.data.list(c); await Promise.all(list.map(x => api.data.del(c, x.id))); }
        await F.deleteDoc(F.doc(db, 'apps', APP, 'public', u.uid)).catch(() => {});   // Bestenlisten-Eintrag
        const p = await api.profile();
        if (p) { const b = F.writeBatch(db); b.delete(F.doc(db, 'profiles', u.uid)); b.delete(F.doc(db, 'handles', p.handle)); await b.commit(); }
        await A.deleteUser(u);
      } catch (e) { throw wrap(e); }
    },
    errorText(e) { return (wrap(e) || {}).message || String(e); }
  };
  await ready;
  return api;
}

window.PMCloud = { init, version: '1.1.0', config: CONFIG };
})();
