// Espace administrateur (réservé à ton compte Discord, listé dans acces-config.json → adminIds).
// - Compter / lister les membres qui ont le rôle PRO sur ton serveur, leur retirer ou leur donner l'accès.
// - Voir le nombre de téléchargements de l'installeur (compteur public de GitHub).
// Le « jeton du bot » Discord est saisi UNE FOIS sur ton PC, chiffré par Windows, et n'est jamais dans le code ni envoyé ailleurs qu'à Discord.
// Aucune donnée n'est collectée sur les utilisateurs : on ne voit que les membres de TON serveur.
const { safeStorage, net } = require('electron');
const fs = require('fs'), path = require('path');
const DEPOT = 't25172515-collab/VB-OPTI';

module.exports = ({ store, journal, API }) => {
  let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'acces-config.json'), 'utf8')); } catch {}
  const id = (x) => /^\d{15,25}$/.test(String(x || ''));
  const enc = (t) => { try { if (safeStorage.isEncryptionAvailable()) return 'e:' + safeStorage.encryptString(t).toString('base64'); } catch {} return 'p:' + Buffer.from(t).toString('base64'); };
  const dec = (s) => { try { if (!s) return ''; if (s.startsWith('e:')) return safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')); return Buffer.from(s.slice(2), 'base64').toString(); } catch { return ''; } };
  const garde = () => API.estAdmin && API.estAdmin();
  const REFUS = { ok: false, t: "Réservé à l'administrateur (connecte-toi avec le compte Discord admin)." };
  const jeton = () => dec(store.get('adminJeton'));
  const D = 'https://discord.com/api/v10';
  const appel = async (methode, chemin, raison) => {
    const t = jeton(); if (!t) return { status: 0, nojeton: true };
    const h = { Authorization: 'Bot ' + t, 'User-Agent': 'VB-OPTI (admin)' }; if (raison) h['X-Audit-Log-Reason'] = encodeURIComponent(raison);
    try { const r = await net.fetch(D + chemin, { method: methode, headers: h, signal: AbortSignal.timeout(15000) }); let j = null; try { j = r.status === 204 ? null : await r.json(); } catch {} return { status: r.status, j }; }
    catch { return { status: -1 }; }
  };
  const texteErreur = (r, quoi) => {
    if (r.nojeton) return 'Aucun jeton de bot enregistré.';
    if (r.status === -1) return 'Pas de connexion à Discord. Réessaie.';
    if (r.status === 401) return 'Jeton refusé par Discord : il est faux ou a été réinitialisé.';
    if (r.status === 403) return quoi === 'membres' ? "Discord refuse la liste des membres : active « Server Members Intent » dans le portail développeur (onglet Bot), puis réessaie." : "Discord refuse : le bot doit avoir la permission « Gérer les rôles » et son rôle doit être AU-DESSUS du rôle PRO dans Paramètres du serveur → Rôles.";
    if (r.status === 404) return 'Introuvable : le bot est-il bien invité sur ton serveur ? (ou cet identifiant est faux)';
    if (r.status === 429) return 'Discord demande de ralentir. Réessaie dans une minute.';
    return 'Erreur Discord (' + r.status + ').';
  };

  return {
    adminEtat() { if (!garde()) return REFUS; return { ok: true, jeton: !!jeton(), nomRole: CFG.nomRole || 'PRO' }; },
    async adminJeton(t) {
      if (!garde()) return REFUS;
      t = String(t || '').trim();
      if (!/^[A-Za-z0-9._-]{40,120}$/.test(t)) return { ok: false, t: "Ce jeton n'a pas la bonne forme (copie-le en entier depuis le portail Discord, onglet Bot)." };
      const avant = store.get('adminJeton'); store.set('adminJeton', enc(t));
      const r = await appel('GET', '/guilds/' + CFG.guildId);
      if (r.status !== 200) { store.set('adminJeton', avant || null); return { ok: false, t: texteErreur(r, 'jeton') }; }
      journal.ecrire('Admin : jeton du bot enregistré'); return { ok: true, serveur: r.j && r.j.name };
    },
    adminJetonRetirer() { if (!garde()) return REFUS; store.set('adminJeton', null); journal.ecrire('Admin : jeton du bot retiré'); return { ok: true }; },
    async adminMembres() {
      if (!garde()) return REFUS;
      if (!id(CFG.guildId) || !id(CFG.roleId)) return { ok: false, t: 'Serveur ou rôle non configuré (acces-config.json).' };
      const g = await appel('GET', '/guilds/' + CFG.guildId + '?with_counts=true');
      if (g.status !== 200) return { ok: false, t: texteErreur(g, 'serveur') };
      const liste = []; let apres = '0';
      for (let i = 0; i < 20; i++) { // jusqu'à 20 000 membres
        const r = await appel('GET', '/guilds/' + CFG.guildId + '/members?limit=1000&after=' + apres);
        if (r.status !== 200) return { ok: false, t: texteErreur(r, 'membres') };
        const l = Array.isArray(r.j) ? r.j : []; liste.push(...l);
        if (l.length < 1000) break; apres = l[l.length - 1].user.id;
      }
      const R = String(CFG.roleId);
      const tous = liste.filter(m => m.user && !m.user.bot).map(m => { const u = m.user;
        return { id: u.id, nom: m.nick || u.global_name || u.username || '?', pseudo: u.username || '', avatar: u.avatar && u.id ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128` : null, depuis: m.joined_at || null, pro: (m.roles || []).includes(R) }; })
        .sort((a, b) => (b.pro - a.pro) || a.nom.localeCompare(b.nom));
      const pro = tous.filter(m => m.pro);
      return { ok: true, serveur: g.j.name, total: g.j.approximate_member_count || liste.length, pro, membres: tous.slice(0, 300) };
    },
    async adminRetirer(uid) {
      if (!garde()) return REFUS; if (!id(uid)) return { ok: false, t: 'Identifiant invalide.' };
      if (String(uid) === String((store.get('acces') || {}).user && store.get('acces').user.id)) return { ok: false, t: 'Tu ne peux pas te retirer toi-même ici.' };
      const r = await appel('DELETE', '/guilds/' + CFG.guildId + '/members/' + uid + '/roles/' + CFG.roleId, 'Retrait acces VB OPTI (admin)');
      if (r.status !== 204 && r.status !== 200) return { ok: false, t: texteErreur(r, 'role') };
      journal.ecrire('Admin : accès PRO + retiré à ' + uid); return { ok: true };
    },
    async adminAjouter(uid) {
      if (!garde()) return REFUS; uid = String(uid || '').trim(); if (!id(uid)) return { ok: false, t: "Identifiant Discord invalide (18 à 19 chiffres : clic droit sur la personne → Copier l'identifiant)." };
      const r = await appel('PUT', '/guilds/' + CFG.guildId + '/members/' + uid + '/roles/' + CFG.roleId, 'Ajout acces VB OPTI (admin)');
      if (r.status !== 204 && r.status !== 200) return { ok: false, t: texteErreur(r, 'role') };
      journal.ecrire('Admin : accès PRO + donné à ' + uid); return { ok: true };
    },
    async adminTelechargements() { // compteur public de GitHub : nombre de fois où l'installeur a été téléchargé
      if (!garde()) return REFUS;
      try {
        const r = await net.fetch(`https://api.github.com/repos/${DEPOT}/releases?per_page=30`, { headers: { 'User-Agent': 'VB-OPTI', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(12000) });
        if (!r.ok) return { ok: false, t: 'GitHub ne répond pas (' + r.status + ').' };
        const l = (await r.json()).map(x => ({ v: x.tag_name, n: (x.assets || []).filter(a => /\.exe$/i.test(a.name)).reduce((s, a) => s + (a.download_count || 0), 0), date: x.published_at }));
        return { ok: true, total: l.reduce((s, x) => s + x.n, 0), versions: l.slice(0, 8) };
      } catch { return { ok: false, t: 'Pas de connexion.' }; }
    },
  };
};
