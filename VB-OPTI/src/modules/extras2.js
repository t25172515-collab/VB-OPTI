// Réparation d'un jeu, état du pilote graphique, test de vitesse Internet, santé des disques.
// Tout est lu sur ton PC ; seul le test de vitesse se connecte à Internet (Cloudflare + sites de jeux), uniquement quand tu cliques.
const { net, shell } = require('electron');

module.exports = ({ ps, store, API, GAMES, N, notify, journal }) => {
  const json = (t) => { try { return JSON.parse(t); } catch { return null; } };
  const tab = (x) => x == null ? [] : Array.isArray(x) ? x : [x];
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

  // ---------- 1) Réparation d'un jeu ----------
  async function jeuReparer(nom) {
    const g = GAMES.find(x => x.nom === nom); if (!g) return { ok: false, t: 'Jeu inconnu.' };
    const pl = await require('./core').procs(); const r = pl ? { out: pl.map(x => x.toLowerCase()).join('\n') } : { out: '' };
    if (r.out.split(/\r?\n/).some(n => GAMES.match(g, n))) return { ok: false, t: nom + ' est ouvert : ferme-le complètement (et son lanceur si besoin), puis réessaie.' };
    const faits = [], conseils = [];
    for (const [k, l] of g.caches || []) { try { await N.vider(k); faits.push(l + ' : vidé (il se reconstruit au prochain lancement)'); } catch {} }
    if (g.id) { try { shell.openExternal('steam://validate/' + g.id); faits.push('Steam vérifie et répare les fichiers du jeu (fenêtre Steam)'); } catch {} }
    else if (g.epic) conseils.push("Epic Games Launcher : Bibliothèque → les trois points du jeu → Gérer → Vérifier.");
    if (/valorant|league/i.test(g.nom)) conseils.push('Riot Client : ⚙ à côté du bouton Jouer → Lancer la réparation.');
    if (/fivem/i.test(g.nom)) conseils.push('Si ça plante encore : relance FiveM, puis vérifie que ton GTA V est à jour.');
    if (!faits.length) conseils.unshift('Rien à vider automatiquement pour ce jeu.');
    conseils.push("Si le jeu plante toujours : mets à jour le pilote graphique (page « Pilote graphique ») et redémarre le PC.");
    journal.ecrire('Réparation ' + nom + ' : ' + faits.join(' | '));
    return { ok: true, faits, conseils };
  }

  // ---------- 4) Pilote graphique ----------
  let PC = null;
  async function piloteEtat() {
    if (PC && Date.now() - PC.t < 60000) return PC.v;
    const vc = await require('./core').wmi('ROOT\\CIMV2', 'SELECT Name,DriverVersion,DriverDate FROM Win32_VideoController'); const dfm = (x) => /^\d{8}/.test(x || '') ? x.slice(0, 4) + '-' + x.slice(4, 6) + '-' + x.slice(6, 8) : '';
    const r = { out: JSON.stringify((vc || []).map(x => ({ n: x.Name, v: x.DriverVersion, d: dfm(x.DriverDate) }))) };
    const l = tab(json(r.out)).filter(x => x && x.n && !/basic|remote|virtual|parsec|meta|microsoft/i.test(x.n)).map(x => {
      const t = Date.parse(x.d), j = isNaN(t) ? null : Math.floor((Date.now() - t) / 864e5), v = /nvidia|geforce|rtx|gtx|quadro/i.test(x.n) ? 'nvidia' : /radeon|amd/i.test(x.n) ? 'amd' : /intel|uhd|iris|arc/i.test(x.n) ? 'intel' : 'autre';
      return { nom: x.n, version: x.v, date: x.d, jours: j, vieux: j != null && j > 180, vendeur: v, lien: v === 'nvidia' ? 'pilotesNvidia' : v === 'intel' ? 'pilotesIntel' : 'pilotes' };
    });
    PC = { t: Date.now(), v: l }; return l;
  }
  // Une notification au maximum tous les 30 jours si le pilote de ta carte a plus de 6 mois (lecture locale, rien n'est installé)
  setTimeout(async () => { try { if (global.VB_JEU) return; const l = (await piloteEtat()).filter(x => x.vieux && x.vendeur !== 'intel')[0]; const d = store.get('piloteNotif') || 0;
    if (l && Date.now() - d > 30 * 864e5) { store.set('piloteNotif', Date.now()); notify('Pilote graphique ancien', l.nom + ' : pilote du ' + l.date + '. Regarde la page « Pilote graphique » pour la mise à jour officielle.'); } } catch {} }, 90000);

  // ---------- 5) Test de vitesse Internet ----------
  const chrono = async (u, ms) => { const t = Date.now(); try { const r = await net.fetch(u, { headers: { 'User-Agent': 'VB-OPTI', 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(ms || 4000) }); await r.arrayBuffer(); return Date.now() - t; } catch { return null; } };
  async function vitesseTest() {
    const HOTES = [['Cloudflare', 'https://1.1.1.1/cdn-cgi/trace'], ['Google', 'https://www.google.com/generate_204'], ['Epic Games', 'https://www.epicgames.com/favicon.ico'], ['Steam', 'https://store.steampowered.com/favicon.ico'], ['Riot Games', 'https://www.riotgames.com/favicon.ico'], ['FiveM', 'https://fivem.net/favicon.ico']];
    const out = { ping: [], dl: null, ul: null, perte: null, gigue: null, avis: [] };
    for (const [n, u] of HOTES) { await chrono(u); const m = []; let rate = 0; for (let i = 0; i < 4; i++) { const t = await chrono(u); if (t == null) rate++; else m.push(t); } out.ping.push({ nom: n, ms: med(m), echecs: rate }); }
    const pn = await require('./core').ping('1.1.1.1', 15, 1500);
    const p = pn ? { out: pn.length + '|' + pn.join(',') } : { out: '0|' };
    { const [c, l] = p.out.split('|'), v = (l || '').split(',').filter(Boolean).map(Number); out.perte = Math.max(0, Math.round((15 - Number(c || 0)) / 15 * 100)); if (v.length > 1) out.gigue = Math.round(v.slice(1).reduce((a, x, i) => a + Math.abs(x - v[i]), 0) / (v.length - 1)); }
    try { const t = Date.now(); const r = await net.fetch('https://speed.cloudflare.com/__down?bytes=20000000', { headers: { 'User-Agent': 'VB-OPTI' }, signal: AbortSignal.timeout(12000) }); const b = await r.arrayBuffer(); out.dl = Math.round(b.byteLength * 8 / ((Date.now() - t) / 1000) / 1e6); } catch {}
    try { const buf = Buffer.alloc(6e6, 1), t = Date.now(); const r = await net.fetch('https://speed.cloudflare.com/__up', { method: 'POST', body: buf, headers: { 'User-Agent': 'VB-OPTI', 'Content-Type': 'application/octet-stream' }, signal: AbortSignal.timeout(12000) }); await r.arrayBuffer(); out.ul = Math.round(buf.length * 8 / ((Date.now() - t) / 1000) / 1e6); } catch {}
    const pm = med(out.ping.map(x => x.ms).filter(x => x != null));
    if (out.dl == null && pm == null) out.avis.push('Pas de connexion à Internet détectée.');
    else {
      if (out.perte > 0) out.avis.push('Perte de paquets (' + out.perte + ' %) : c\'est la cause classique des lags et des rubber-bandings. Vérifie ton Wi-Fi (passe en câble si possible) et redémarre ta box.');
      if (out.gigue != null && out.gigue > 15) out.avis.push('Connexion instable (gigue ' + out.gigue + ' ms) : les pings varient beaucoup, ça fait ramer en ligne. Un câble Ethernet règle souvent ça.');
      if (pm != null && pm > 80) out.avis.push('Latence élevée (~' + pm + ' ms vers les sites) : essaie un autre DNS (page Réseau) et ferme les téléchargements en cours.');
      if (out.dl != null && out.dl < 15) out.avis.push('Débit faible (' + out.dl + ' Mb/s) : suffisant pour jouer, mais pas si quelqu\'un streame ou télécharge en même temps.');
      if (!out.avis.length) out.avis.push('Ta connexion est bonne : si un jeu lag, le problème vient probablement du serveur du jeu.');
    }
    journal.ecrire('Test de vitesse : ' + out.dl + ' / ' + out.ul + ' Mb/s, ping ' + pm + ' ms, perte ' + out.perte + ' %'); out.pm = pm; return out;
  }

  // ---------- 6) Santé des disques ----------
  async function disquesEtat() {
    const core = require('./core'), ST = 'ROOT\\Microsoft\\Windows\\Storage';
    const [pd, rc, lg] = await Promise.all([core.wmi(ST, 'SELECT DeviceId,FriendlyName,MediaType,Size,HealthStatus FROM MSFT_PhysicalDisk'), core.wmi(ST, 'SELECT DeviceId,Wear,Temperature,PowerOnHours,ReadErrorsTotal FROM MSFT_StorageReliabilityCounter'), core.wmi('ROOT\\CIMV2', 'SELECT DeviceID,Size,FreeSpace FROM Win32_LogicalDisk WHERE DriveType=3')]);
    const MT = { 3: 'HDD', 4: 'SSD', 5: 'SCM' }, HS = { 0: 'Healthy', 1: 'Warning', 2: 'Unhealthy' };
    const r = { out: JSON.stringify({ d: (pd || []).map(x => { const c = (rc || []).find(y => String(y.DeviceId) === String(x.DeviceId)) || {}; return { n: String(x.FriendlyName || ''), t: MT[x.MediaType] || 'Unspecified', s: Number(x.Size) || 0, h: HS[x.HealthStatus] || '', w: c.Wear, tp: c.Temperature, ph: c.PowerOnHours, e: c.ReadErrorsTotal }; }), v: (lg || []).map(x => ({ l: String(x.DeviceID || '').replace(':', ''), s: Number(x.Size) || 0, f: Number(x.FreeSpace) || 0 })) }) };
    const j = json(r.out); if (!j) return { ok: false, t: 'Windows n\'a pas donné l\'état des disques (lance VB OPTI en administrateur).' };
    const d = tab(j.d).map(x => { const ssd = /ssd|nvme|solid/i.test(x.t), pb = []; if (x.h && x.h !== 'Healthy') pb.push('Windows signale un problème (' + x.h + ') : sauvegarde tes fichiers importants.');
      if (x.w != null && x.w >= 80) pb.push('Usure élevée (' + x.w + ' %) : pense à le remplacer bientôt.'); if (x.tp && x.tp >= (ssd ? 70 : 55)) pb.push('Température élevée (' + x.tp + ' °C) : vérifie la ventilation du boîtier.'); if (x.e > 0) pb.push(x.e + ' erreurs de lecture.');
      return { nom: x.n, type: /ssd|nvme/i.test(x.t) ? 'SSD' : /hdd/i.test(x.t) ? 'Disque dur' : (x.t || 'Disque'), go: Math.round(x.s / 1e9), sante: x.h || '?', usure: x.w, temp: x.tp || null, heures: x.ph, pb }; });
    const v = tab(j.v).map(x => { const lib = x.s ? Math.round(x.f / x.s * 100) : 0; return { l: x.l, go: Math.round(x.s / 1e9), libre: Math.round(x.f / 1e9), pc: lib, pb: lib < 10 ? 'Presque plein : un disque trop rempli ralentit Windows et les jeux (garde au moins 10-15 % libre).' : '' }; });
    return { ok: true, d, v };
  }
  return { jeuReparer, piloteEtat, vitesseTest, disquesEtat };
};
