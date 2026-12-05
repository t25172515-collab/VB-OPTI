// Accès « PRO + » : réservé aux membres de ton serveur Discord qui ont un rôle précis.
// La personne se connecte avec Discord (page officielle de Discord dans une fenêtre) ; VB OPTI lit UNIQUEMENT son pseudo et la liste de ses rôles sur TON serveur
// (autorisations « identify » et « guilds.members.read »). Le mot de passe Discord n'est jamais vu par VB OPTI. Rien n'est envoyé ailleurs.
const { BrowserWindow, safeStorage, shell, net, session } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto');

module.exports = ({ store, journal, getWin, API }) => {
  let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'acces-config.json'), 'utf8')); } catch {}
  const id = (x) => /^\d{15,25}$/.test(String(x || ''));
  const configure = () => id(CFG.clientId) && id(CFG.guildId) && id(CFG.roleId);
  const REDIRECT = CFG.redirect || 'http://localhost/vb-opti', GRACE = 72 * 3600 * 1000;
  const enc = (t) => { try { if (safeStorage.isEncryptionAvailable()) return 'e:' + safeStorage.encryptString(t).toString('base64'); } catch {} return 'p:' + Buffer.from(t).toString('base64'); };
  const dec = (s) => { try { if (!s) return ''; if (s.startsWith('e:')) return safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')); return Buffer.from(s.slice(2), 'base64').toString(); } catch { return ''; } };
  const lire = () => store.get('acces') || {};
  const valide = () => { if (!configure()) return true; const e = lire(); return !!(e.ok && e.tok && Date.now() < (e.exp || 0) && Date.now() - (e.verif || 0) < GRACE); };
  API.proOk = valide;
  const ADMINS = (Array.isArray(CFG.adminIds) ? CFG.adminIds : []).map(String).filter(id);
  const estAdmin = () => { const e = lire(); return !!(e.tok && Date.now() < (e.exp || 0) && e.user && ADMINS.includes(String(e.user.id))); };
  API.estAdmin = estAdmin;

  async function verifier(token) { // lit le profil + les rôles de la personne sur TON serveur
    try {
      const r = await net.fetch(`https://discord.com/api/v10/users/@me/guilds/${CFG.guildId}/member`, { headers: { Authorization: 'Bearer ' + token, 'User-Agent': 'VB-OPTI' }, signal: AbortSignal.timeout(10000) });
      if (r.status === 401) return { invalide: true };
      if (r.status === 404 || r.status === 403) return { ok: false, membre: false };
      if (!r.ok) return { reseau: true };
      const j = await r.json(), u = j.user || {};
      return { ok: Array.isArray(j.roles) && j.roles.includes(String(CFG.roleId)), membre: true, user: { id: u.id, nom: u.global_name || u.username || '?', avatar: u.avatar && u.id ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : null } };
    } catch { return { reseau: true }; }
  }
  async function rafraichir() { // appelé au démarrage puis toutes les 6 h : un rôle retiré fait perdre l'accès
    if (!configure()) return; const e = lire(), t = dec(e.tok); if (!t || Date.now() >= (e.exp || 0)) return;
    const v = await verifier(t); if (v.reseau) return; // hors ligne : on garde l'accès pendant 72 h
    if (v.invalide) { store.set('acces', { ...e, ok: false }); return; }
    store.set('acces', { ...e, ok: !!v.ok, membre: !!v.membre, user: v.user || e.user, verif: Date.now() }); journal.ecrire('PRO + : rôle ' + (v.ok ? 'confirmé' : 'absent'));
  }
  setTimeout(() => rafraichir().catch(() => {}), 8000); setInterval(() => rafraichir().catch(() => {}), 6 * 3600 * 1000);

  const M = {
    accesEtat() {
      const e = lire(), cf = configure(), t = !!e.tok && Date.now() < (e.exp || 0);
      return { configure: cf, ok: valide(), connecte: t, expire: !!e.tok && !t, membre: !!e.membre, user: e.user || null, admin: estAdmin(), nomRole: CFG.nomRole || 'PRO', invite: /^https:\/\/(discord\.gg|discord\.com\/invite)\//i.test(CFG.invite || '') ? 'oui' : '', jours: t ? Math.max(0, Math.ceil((e.exp - Date.now()) / 864e5)) : 0 };
    },
    async accesConnecter() {
      if (!configure()) return { ok: false, t: "L'accès Discord n'est pas encore configuré (fichier acces-config.json)." };
      const state = crypto.randomBytes(16).toString('hex');
      const url = 'https://discord.com/oauth2/authorize?response_type=token&client_id=' + CFG.clientId + '&scope=' + encodeURIComponent('identify guilds.members.read') + '&state=' + state + '&redirect_uri=' + encodeURIComponent(REDIRECT);
      const rep = await new Promise((resolve) => {
        const w = new BrowserWindow({ parent: getWin() || undefined, modal: !!getWin(), width: 520, height: 760, autoHideMenuBar: true, title: 'Connexion Discord', backgroundColor: '#1e1f22', webPreferences: { partition: 'persist:vbopti-discord', contextIsolation: true, nodeIntegration: false, sandbox: true } });
        let fini = false; const fin = (x) => { if (fini) return; fini = true; try { if (!w.isDestroyed()) w.destroy(); } catch {} resolve(x); };
        const check = (u) => { if (!String(u).startsWith(REDIRECT)) return false; const h = new URLSearchParams(String(u).split('#')[1] || String(u).split('?')[1] || '');
          if (h.get('error')) fin({ erreur: h.get('error_description') || h.get('error') }); else if (h.get('state') !== state) fin({ erreur: 'Réponse inattendue (état invalide).' }); else if (h.get('access_token')) fin({ token: h.get('access_token'), exp: Number(h.get('expires_in')) || 604800 }); else return false; return true; };
        w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        const garde = (e, u) => { if (check(u)) { e.preventDefault(); return; } let h = ''; try { h = new URL(u).hostname; } catch {} if (!/(^|\.)discord(app)?\.com$|(^|\.)discord\.gg$|(^|\.)hcaptcha\.com$|(^|\.)discordapp\.net$/i.test(h)) e.preventDefault(); };
        w.webContents.on('will-redirect', garde); w.webContents.on('will-navigate', garde);
        w.webContents.on('did-navigate', (e, u) => { check(u); }); w.webContents.on('did-fail-load', (e, c, d, u) => { check(u); });
        w.on('closed', () => fin({ annule: true })); w.loadURL(url).catch(() => {});
      });
      if (rep.annule) return { ok: false, annule: true };
      if (rep.erreur) return { ok: false, t: 'Discord a refusé : ' + rep.erreur };
      const v = await verifier(rep.token);
      if (v.reseau) return { ok: false, t: 'Pas de connexion à Discord. Réessaie.' };
      if (v.invalide) return { ok: false, t: 'Discord a refusé la connexion.' };
      store.set('acces', { tok: enc(rep.token), exp: Date.now() + rep.exp * 1000, ok: !!v.ok, membre: !!v.membre, user: v.user || null, verif: Date.now() });
      journal.ecrire('PRO + : connexion Discord, rôle ' + (v.ok ? 'présent' : 'absent')); return { ok: true, acces: !!v.ok, membre: !!v.membre, nom: v.user && v.user.nom };
    },
    async accesDeconnecter() { store.set('acces', null); try { await session.fromPartition('persist:vbopti-discord').clearStorageData(); } catch {} return true; },
    async accesRafraichir() { await rafraichir(); return M.accesEtat(); },
    accesInviter() { if (/^https:\/\/(discord\.gg|discord\.com\/invite)\//i.test(CFG.invite || '')) { shell.openExternal(CFG.invite); return true; } return false; },
  };
  return M;
};
