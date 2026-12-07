// Interface : navigation, tableau de bord, réglages, nettoyage, confidentialité
const $ = s => document.querySelector(s);
// Navigation : si on change de page pendant un chargement, les lectures en retard sont ignorées (pas d'écrasement de la page affichée)
const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let NAVID = 0;
const LECT = new Set(['gouvEtat', 'benchListe', 'latSysHist', 'msiEtat', 'mpoEtat', 'grInfo', 'grPlan', 'majInfo', 'etat', 'jeux', 'jeuxInfo', 'scan', 'scanEtape', 'scanEtapes', 'diagnostic', 'sante', 'materiel', 'programmes', 'processus', 'boite', 'demarrageListe', 'dnsEtat', 'dnsBench', 'disqueTaille', 'disqueDossiers', 'dlListe', 'parties', 'freezes', 'fpsGet', 'ovGet', 'freezesEtat', 'inputlag', 'infos', 'ventilateurs', 'ventEtat', 'suiviEtat', 'analyses']);
// Pages instantanées : pour les lectures qui changent rarement, on affiche tout de suite la dernière valeur connue
// et on relit en arrière-plan ; si Windows donne autre chose, la page se met à jour toute seule. Toute modification vide ce cache.
const SWR = new Set(['etat', 'jeux', 'jeuxInfo', 'grInfo', 'parties', 'fpsGet', 'ovGet', 'demarrageListe', 'materiel', 'infos', 'programmes', 'boite', 'gouvEtat', 'dnsEtat', 'benchListe', 'latSysHist', 'msiEtat', 'mpoEtat']), CACHE = {}, NOCLEAR = new Set(['benchEtat', 'accesEtat', 'accesConnecter', 'accesDeconnecter', 'accesRafraichir', 'accesInviter', 'verifEtat', 'verifLancer', 'gardeEtat', 'fivemAdminEtat', 'piloteEtat', 'disquesEtat', 'vitesseTest', 'machine', 'compte', 'live', 'win', 'ping', 'temps', 'latence', 'prenom', 'jeuxIcones', 'jeuxArt', 'consent', 'init', 'prefsGet', 'autotest', 'jsErreur', 'vbFluidite']); let PAGE = 'dash';
const erreur = (titre, detail) => { const d = String(detail || 'Erreur inconnue').replace(/^Error invoking remote method 'api': (Error: )?/, '');
  const pr = modal('⚠ ' + E(titre), `<p>${E(d).replace(/\n/g, '<br>')}</p><p class="mut">Rien n'a été cassé : les réglages déjà appliqués restent annulables dans « Historique ».</p><p><button class="b2" id="ce">📋 Copier l'erreur</button></p>`, 'OK', '');
  setTimeout(() => { const b = document.getElementById('ce'); if (b) b.onclick = () => { try { navigator.clipboard.writeText('VB OPTI ' + titre + ' : ' + d); b.textContent = '✔ Copié'; } catch {} }; }, 0); return pr; };
const MUET = new Set(['live', 'temps', 'latence', 'ping', 'win', 'jsErreur', 'prenom', 'jeuxIcones', 'jeuxArt', 'consent', 'init', 'prefsGet', 'autotest', 'vbFluidite', 'pmEtat']);
const api = (n, a) => {
  if (!LECT.has(n)) { if (!NOCLEAR.has(n)) for (const k in CACHE) delete CACHE[k]; const p = window.vb.api(n, a); try { if (window.apresApi) p.then(r => window.apresApi(n, a, r)).catch(() => {}); } catch {} return MUET.has(n) ? p : p.catch(e => { try { window.vb.api('jsErreur', 'action ' + n + ' : ' + e); } catch {} erreur('Action impossible (' + n + ')', e && e.message || e); throw e; }); }
  const g = NAVID, key = n + JSON.stringify(a === undefined ? '' : a), old = CACHE[key];
  const fresh = window.vb.api(n, a).then(r => { CACHE[key] = { r, t: Date.now() }; return r; });
  if (SWR.has(n) && old && Date.now() - old.t < 300000) {
    fresh.then(r => { if (g === NAVID && JSON.stringify(r) !== JSON.stringify(old.r)) go(PAGE); }).catch(() => {});
    return Promise.resolve(old.r);
  }
  return fresh.then(r => g === NAVID ? r : new Promise(() => {}));
};
const SKEL = '<div class="sk" style="width:35%;height:28px"></div><div class="sk" style="width:60%"></div><div class="sk" style="width:100%;height:120px;border-radius:16px"></div><div class="sk" style="width:100%;height:120px;border-radius:16px"></div>';
const NAV = [['H', 'ESSENTIEL'], ['dash', 'Tableau de bord'], ['scan', 'Analyse du PC'], ['bios', 'BIOS'], ['jeux', 'Mes jeux'], ['graph', 'Graphismes des jeux'], ['smart', 'Réglages Windows'], ['temp', 'Nettoyage'], ['sante', 'Santé du PC'],
  ['H', 'PRO +'], ['opti', 'OPTI JEUX'], ['lat', 'Latence minimale'], ['fps', 'FPS boost'], ['analyse', 'Après la partie'], ['vent', 'Ventilateurs'], ['radeon', 'Pilote graphique'], ['demarrage', 'Démarrage'], ['reseau', 'Réseau'], ['overlay', 'Overlay FPS'], ['freeze', 'Micro-freezes'],
  ['H', 'SYSTÈME'], ['sauv', 'Sauvegarde et partage'], ['histo', 'Historique'], ['maj', 'Mises à jour'], ['infos', 'Paramètres']];
const OPT = {
  power: { t: "Plan d'alimentation", o: [['eco', "Économie d'énergie"], ['equilibre', 'Équilibré'], ['perf', 'Performances élevées'], ['ultime', 'Performances ultimes']] },
  gamemode: { t: 'Mode Jeu Windows', o: [['on', 'Activé'], ['off', 'Désactivé']] },
  dvr: { t: 'Game DVR / enregistrement en arrière-plan', o: [['on', 'Activé'], ['off', 'Désactivé']] },
  ptherm: { t: 'Économie d\'énergie des applications', o: [['on', 'Par défaut (Windows bride)'], ['off', 'Jamais bridé']] },
  prio: { t: 'Priorité du programme au premier plan', o: [['defaut', 'Par défaut'], ['jeu', 'Jeux (priorité renforcée)']] },
  timer: { t: 'Minuteur système', o: [['off', 'Par défaut'], ['on', 'Précis (Windows 11)']] },
  souris: { t: 'Accélération de la souris', o: [['absent', 'Par défaut'], ['pose', 'Désactivée (visée précise)']] },
  nagle: { t: 'Réactivité du réseau', o: [['absent', 'Par défaut'], ['pose', 'Optimisée']] },
  cpumin: { t: 'Processeur toujours à fond', o: [['defaut', 'Par défaut'], ['max', 'Toujours à 100 %']] },
  hags: { t: 'Carte graphique plus rapide (HAGS)', o: [['auto', 'Choix de Windows'], ['on', 'Activé'], ['off', 'Désactivé']] },
  transp: { t: 'Transparence de Windows', o: [['on', 'Activée'], ['off', 'Désactivée']] },
  visual: { t: 'Effets visuels Windows (effet complet après reconnexion)', o: [['apparence', 'Meilleure apparence'], ['perf', 'Meilleures performances'], ['perso', 'Personnalisé'], ['auto', 'Choix de Windows']] } };
const lib = (k, v) => ((OPT[k].o.find(x => x[0] === v) || [])[1]) || v;
OPT.cpumin = { t: 'Processeur : état minimal à 100 % (plan actuel)', o: [['max', '100 % (toujours à fond)'], ['defaut', 'Par défaut Windows']] };
OPT.hags = { t: 'Planification GPU accélérée (HAGS) — redémarrage requis', o: [['on', 'Activée'], ['off', 'Désactivée'], ['auto', 'Choix de Windows']] };
OPT.souris = { t: 'Accélération de la souris', o: [['pose', 'Désactivée (posé)'], ['absent', 'Activée (Windows)']] };
OPT.nagle = { t: 'Algorithme de Nagle', o: [['pose', 'Désactivé (posé)'], ['absent', 'Activé (Windows)']] };
let JG = 'FiveM';
// Couleurs propres à chaque jeu + icônes lues sur le PC (cache) + bannière illustrée (motifs originaux, pas de logos)
const GCOL = { FiveM: ['#ff8a2a', '#7a2200'], 'GTA V': ['#3ddc84', '#0a3d22'], VALORANT: ['#ff4655', '#4a0d16'], Fortnite: ['#9b7bff', '#1c3a8a'], 'Counter-Strike 2': ['#f5a623', '#3a2a0a'], 'Apex Legends': ['#e5322d', '#3a0b0a'], 'Call of Duty': ['#8aa05a', '#1c2410'], 'League of Legends': ['#c8aa6e', '#0a1e3a'], 'Rocket League': ['#2a8cff', '#0a1f4a'], 'Overwatch 2': ['#f99e1a', '#2a2f3a'], 'Rainbow Six Siege': ['#9aa3b0', '#1a1f28'], Rust: ['#c0502d', '#2a120a'], PUBG: ['#f2a900', '#2a2200'], 'Marvel Rivals': ['#ee3b3b', '#2a0a3a'], 'Dota 2': ['#d33b2c', '#2a0a0a'], 'Destiny 2': ['#7aa6d6', '#1a2330'], Roblox: ['#e2231a', '#222'], 'Escape from Tarkov': ['#b0a070', '#222'], 'Elden Ring': ['#d4af37', '#2a2210'], 'Cyberpunk 2077': ['#fcee0a', '#2a1a3a'], 'Red Dead Redemption 2': ['#b22222', '#2a1010'], 'Helldivers 2': ['#f2c200', '#1a1a1a'], 'Genshin Impact': ['#5fb6d6', '#1a2a4a'] };
let ICO = null; const icones = () => ICO || (ICO = window.vb.api('jeuxIcones').catch(() => ({})).then(o => Object.assign(o || {}, { FiveM: 'fivem.png' })));
const iconesVite = () => Promise.race([icones(), new Promise(r => setTimeout(() => r({}), 300))]); // la page n'attend jamais plus de 0,3 s les icônes
const gBan = (nom, ico, sous) => { const [c1, c2] = GCOL[nom] || ['#777', '#222'];
  return `<div class="gb" style="--g1:${c1};--g2:${c2}" data-l="${E(nom[0])}"><i></i><div class="gn">${ico ? `<img class="gi" src="${ico}" alt="">` : `<div class="gi l">${E(nom[0])}</div>`}<div><b>${E(nom)}</b><small>${sous}</small></div></div></div>`; };
let H = { cpu: [], gpu: [], ram: [] }, timer, I = {};

function modal(t, body, ok = 'Confirmer', no = 'Annuler') {
  return new Promise(r => { const m = document.createElement('div'); m.className = 'ov';
    m.innerHTML = `<div class="box"><h2>${t}</h2>${body}<div class="row">${no ? `<button class="b2" id="n">${no}</button>` : ''}<button class="b1" id="o">${ok}</button></div></div>`;
    document.body.appendChild(m); m.querySelector('#o').onclick = () => { m.remove(); r(true); }; if (no) m.querySelector('#n').onclick = () => { m.remove(); r(false); }; });
}
const spark = (a, c = 'var(--ac)') => { const p = a.map((v, i) => `${i * 200 / 29},${40 - (v || 0) * .38}`).join(' '); return `<svg viewBox="0 0 200 40" preserveAspectRatio="none"><polygon points="0,40 ${p} 200,40" style="fill:${c}" opacity=".16"/><polyline points="${p}" fill="none" style="stroke:${c}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`; };
const mo = n => (n / 1048576).toFixed(0) + ' Mo';

const MIC = {
  admin: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  scan: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', bios: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  dash: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/>',
  jeux: '<rect x="3" y="8" width="18" height="10" rx="5"/><path d="M8 11v4M6 13h4M15 12h.01M17.5 14h.01"/>', graph: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  smart: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', fps: '<path d="M12 3c3 2 5 5 5 9l-2 3H9l-2-3c0-4 2-7 5-9z"/><circle cx="12" cy="10" r="1.5"/><path d="M9 18l-1 3M15 18l1 3"/>',
  temp: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>', sante: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  analyse: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', vent: '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C12 6 14 3.5 16.5 5S15 9.5 13.4 11M13.6 12.6c4.2 1.3 6.5 3.7 4.8 5.8S13 17 12 13.8M10.4 12.6C6 12 3.5 10 5 7.5M10.6 11.4C7.2 14.4 6.9 17.9 9 19"/>',
  demarrage: '<path d="M12 3v8"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>', reseau: '<path d="M3 9a14 14 0 0 1 18 0M6 12.5a9.5 9.5 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1"/>',
  overlay: '<circle cx="12" cy="13" r="7"/><path d="M12 13l3-3M10 3h4"/>', freeze: '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/>', opti: '<path d="M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6L12 16.7 6.7 19.6l1.1-6L3.4 9.4l6-.8z"/>', lat: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', sauv: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
  histo: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4M12 8v4l3 2"/>', verif: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', maj: '<path d="M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4"/>',
  radeon: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  infos: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};
const icone = k => MIC[k] ? `<i class="mi"><svg viewBox="0 0 24 24">${MIC[k]}</svg></i>` : '';
let CPT = null;
let DC = null; // compte Discord connecté (nom + photo) : remplace le compte Windows dans le menu et le tableau de bord
const appliquerCompte = () => { const nom = DC ? DC.nom : CPT && CPT.pc, photo = DC ? DC.avatar : CPT && CPT.photo; const n = $('#ppn'); if (n && nom) n.textContent = nom; if (DC || CPT) document.querySelectorAll('.ppm img, img.pp').forEach(i => { i.onerror = () => { i.onerror = null; i.src = 'avatar.jpg'; }; i.src = photo || 'avatar.jpg'; }); const pn = $('#pn'); if (pn && DC) { pn.textContent = DC.nom; pn.removeAttribute('contenteditable'); pn.removeAttribute('title'); } };
const navEtat = () => { try { return JSON.parse(localStorage.getItem('vbNav') || '[0]'); } catch { return [0]; } };
function menu() {
  const G = []; NAV.forEach(n => { if (n[0] === 'H') G.push({ t: n[1], it: [] }); else G[G.length - 1].it.push(n); });
  const ouv = navEtat();
  $('#nav').innerHTML = `<a onclick="this.parentNode.classList.toggle('c')">◧ <span class="l">Réduire</span></a><div class="ppm"><img src="avatar.jpg" alt=""><b id="ppn"></b></div>` +
    G.map((g, i) => `<h4 class="sec ${i === 0 ? 'fix' : ''}" data-s="${i}" onclick="navSec(${i})"><span>${g.t}</span>${i === 0 ? '' : '<em>›</em>'}</h4><div class="grp ${i === 0 || ouv.includes(i) ? 'open' : ''}" data-g="${i}"><div>${g.it.map(n => `<a data-p="${n[0]}" onclick="go('${n[0]}')">${icone(n[0])}<span class="l">${n[1]}</span>${n[2] ? `<span class="bd">${n[2]}</span>` : ''}</a>`).join('')}</div></div>`).join('');
}
function navSec(i, force) {
  const g = document.querySelector(`.grp[data-g="${i}"]`); if (!g || i === 0) return; const o = force === undefined ? !g.classList.contains('open') : force;
  g.classList.toggle('open', o); document.querySelector(`h4[data-s="${i}"]`).classList.toggle('open', o);
  const l = [...document.querySelectorAll('.grp.open')].map(x => Number(x.dataset.g)); try { localStorage.setItem('vbNav', JSON.stringify(l)); } catch {}
}
async function go(p) {
  PAGE = p; NAVID++; clearInterval(timer); document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.p === p)); { const n = document.querySelector(`#nav a[data-p="${p}"]`); if (n) { const g = n.closest('.grp'); if (g && !g.classList.contains('open')) navSec(Number(g.dataset.g), true); } }
  const f = P[p] || P.bientot; $('#page').innerHTML = SKEL; const id = NAVID;
  try { await f(p); } // la page s'affiche tout de suite, le contenu arrive ensuite
  catch (e) { if (id !== NAVID) return; console.error(p, e); try { window.vb.api('jsErreur', p + ' : ' + ((e && e.stack) || e)); } catch {}
    $('#page').innerHTML = `<div class="card"><h2>Cette page n'a pas pu se charger</h2><p class="mut">Rien n'a été modifié sur ton PC. Réessaie ; si ça recommence, l'erreur est notée dans le journal (page Infos PC).</p><div class="row" style="justify-content:flex-start"><button class="b1" onclick="go('${p}')">Réessayer</button><button class="b2" onclick="go('dash')">Retour au tableau de bord</button></div></div>`; }
}
const bad = r => r && r.echecs && r.echecs.length ? ' ⚠ Non pris en compte par Windows : ' + r.echecs.map(k => OPT[k].t).join(', ') + '.' + (I.admin ? '' : " Lance VB OPTI en administrateur (bouton en haut) puis réessaie.") : '';
const echec = () => ok("Windows n'a pas pris ce réglage en compte : il n'a pas été modifié." + (I.admin ? '' : " Cause probable : VB OPTI n'est pas lancé en administrateur (bouton en haut).") + ' Détails dans le journal (page Infos PC).');
const P = {
  bientot: () => $('#page').innerHTML = `<div class="card"><h2>Bientôt disponible</h2><p class="mut">Cette page sera ajoutée dans une prochaine version de VB OPTI.</p></div>`,
  async dash() {
    const [s, j, IC] = await Promise.all([api('etat'), api('jeux'), iconesVite()]), d = new Date().toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }), h = new Date().getHours();
    const mal = s.checks.map((c, i) => ({ c, i })).filter(x => !x.c.ok), n = mal.length;
    const titre = s.score >= 90 ? 'Ton PC est au top' : s.score >= 75 ? 'Ton PC est bien réglé' : s.score >= 60 ? 'Ton PC peut mieux faire' : "Ton PC a besoin d'être optimisé";
    $('#page').innerHTML = `<div class="top"><div style="display:flex;align-items:center;gap:14px"><img class="pp" src="avatar.jpg" alt=""><div><small>${d}</small><h1>${h < 18 ? 'Bonjour' : 'Bonsoir'}, <span id="pn" contenteditable title="Cliquer pour modifier">${I.prenom}</span></h1></div></div>${I.admin ? '<span class="adm">● Administrateur</span>' : ''}</div>
    <div class="card hero"><div class="sc">${s.score}<small>SCORE</small></div><div class="hh"><h2>${titre}</h2><p class="mut">${n ? n + ' chose' + (n > 1 ? 's' : '') + ' à améliorer.' : 'Rien à corriger, bravo !'}</p>
      <div class="row" style="justify-content:flex-start;margin:14px 0 0"><button class="b1 big" id="opt">⚡ Optimiser mon PC</button></div></div></div>
    ${(s.redem || []).length ? `<div class="al">↻ Redémarre ton PC pour finir : ${s.redem.map(E).join(', ')}. <button class="b2" id="rb">Redémarrer</button></div>` : ''}
    ${s.der.length ? `<div class="al">⚠ Windows a repris un réglage. <button class="b2" id="re">Réappliquer</button></div>` : ''}
    ${n ? `<div class="card"><b>À améliorer</b>${mal.map(x => `<div class="todo"><span>${E(x.c.l)}</span>${x.c.k || x.c.page ? `<button class="b2 mini" data-fix="${x.i}">${x.c.k ? 'Corriger' : 'Voir'}</button>` : ''}</div>`).join('')}</div>` : ''}
    <div class="g2b"><div class="card"><b>En direct</b>${[['c', 'Processeur'], ['g', 'Carte graphique'], ['r', 'Mémoire']].map(([k, t]) => `<div class="mt"><span>${t}</span><b id="v${k}">…</b></div><div class="bar"><i id="b${k}"></i></div>`).join('')}</div>
    <div class="card"><b>Tes jeux</b><p>${j.map(x => `<span class="jeu">${IC && IC[x] ? `<img class="gci" src="${IC[x]}" alt="">` : ''}${x}</span>`).join('') || '<span class="mut">Aucun jeu détecté</span>'}</p><p class="mut" id="lp"></p></div></div>
    `;
    $('#pn').onblur = e => { I.prenom = e.target.textContent.trim() || I.prenom; api('prenom', I.prenom); appliquerCompte(); };
    api('parties').then(p => { const x = p[p.length - 1]; if (x && $('#lp')) { const m = Math.round((x.fin - x.debut) / 60000); $('#lp').innerHTML = `Dernière partie : <b>${E(x.jeu)}</b> · ${new Date(x.fin).toLocaleDateString('fr-BE')}, ${Math.floor(m / 60)}h ${m % 60}min`; } });
    if ((s.redem || []).length) $('#rb').onclick = async () => { if (await modal('Redémarrer maintenant ?', '<p>Ton PC redémarre dans 30 secondes. Enregistre ton travail avant.</p>', 'Redémarrer')) api('redemarrer'); };
    if (s.der.length) $('#re').onclick = async () => { await api('reappliquer', s.der); go('dash'); };
    document.querySelectorAll('#page [data-fix]').forEach(b => b.onclick = async () => {
      const c = s.checks[Number(b.dataset.fix)]; if (!c.k) return go(c.page);
      if (!await modal('Voici ce qui va être modifié', `<ul><li>${OPT[c.k].t} : ${lib(c.k, s.e[c.k])} → <b>${lib(c.k, c.v)}</b></li></ul><p class="mut">Réversible via « Historique et restauration ».</p>`, 'Corriger')) return;
      const r = await api('appliquer', { k: c.k, v: c.v }); if (!r) await echec(); else if (c.k === 'hags') await modal('Redémarrage nécessaire', '<p>Réglage appliqué. Il ne sera actif qu\'après un redémarrage de Windows.</p>', 'OK', ''); go('dash'); });
    $('#opt').onclick = async () => {
      const p = await api('plan'); if (!p.length) return modal('Déjà optimisé', '<p>Aucun changement nécessaire.</p>', 'OK', '');
      const ok = await modal('Voici ce qui va être modifié', `<ul>${p.map(x => `<li>${OPT[x.k].t} : ${lib(x.k, x.de)} → <b>${lib(x.k, x.a)}</b></li>`).join('')}</ul><p class="mut">Un point de restauration Windows sera créé. Tout est réversible via « Restaurer ».</p>`, 'Appliquer');
      if (!ok) return; const r = await api('optimiser'); await modal('Terminé', `<p>${r.simu ? 'Simulation : ' + r.n + ' réglage(s) auraient été appliqués (rien modifié).' : r.n + ' réglage(s) appliqué(s) et vérifié(s).'}${bad(r)}${r.pr ? '' : ' ⚠ Point de restauration non créé (protection système désactivée ou déjà créé aujourd\'hui).'}</p>`, 'OK', ''); go('dash'); };
    let occ = false; const tick = async () => { if (occ || document.hidden) return; occ = true; try { const l = await api('live'); if (!$('#vc')) return;
      const m = { c: l.cpu, g: l.gpu, r: l.ram }, col = v => v >= 90 ? 'var(--bad)' : v >= 70 ? 'var(--warn)' : 'var(--ok)';
      for (const k in m) { $('#v' + k).textContent = m[k] == null ? 'n/d' : m[k] + ' %'; const b = $('#b' + k); b.style.width = (m[k] || 0) + '%'; b.style.background = col(m[k] || 0); } } catch {} occ = false; };
    tick(); timer = setInterval(tick, 2000);
  },
  async smart() {
    const s = await api('etat');
    const T = { power: ["Plan d'alimentation", 'Mets « Performances ultimes » pour jouer. Le PC consomme un peu plus.'], gamemode: ['Mode Jeu Windows', 'Donne la priorité au jeu. À laisser activé.'], dvr: ['Enregistrement vidéo en arrière-plan', 'Coupe-le pour gagner un peu de FPS.'], visual: ['Effets visuels de Windows', 'Moins d\'effets : Windows est plus léger (effet complet après reconnexion).'], ptherm: ['Ne pas brider les applications', 'Windows réduit parfois la puissance d\'un programme. Coupé = ton jeu garde toute la puissance.'], prio: ['Priorité du jeu au premier plan', 'Donne plus de temps processeur à ce que tu utilises. Gain de fluidité.'], timer: ['Minuteur système précis', 'Moins de saccades (Windows 11, nécessite un redémarrage).'], transp: ['Transparence de Windows', 'Coupée = un peu moins de charge graphique.'], souris: ["Accélération de la souris", 'Coupée = visée plus précise.'], nagle: ['Réactivité du réseau', 'Réduit un peu la latence sur certains jeux.'], cpumin: ['Processeur toujours à fond', 'Plus réactif, mais chauffe et consomme plus.'], hags: ['Carte graphique plus rapide (HAGS)', 'Peut aider les FPS. Nécessite un redémarrage.'] };
    $('#page').innerHTML = head('ESSENTIEL', 'Réglages Windows', 'Choisis pour chaque réglage. Chaque changement est vérifié et peut être annulé.') + Object.keys(OPT).map(k => `<div class="card set"><div><b>${T[k][0]}</b><p class="mut">${T[k][1]}</p></div>
      <div class="row" style="margin:0"><select data-k="${k}">${OPT[k].o.map(o => `<option value="${o[0]}" ${o[0] === s.e[k] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select><button class="b2 mini" data-r="${k}" title="Remettre le réglage par défaut de Windows">↺ Défaut</button></div></div>`).join('') +
      `<div class="row" style="justify-content:flex-start"><button class="b2" onclick="go('demarrage')">Programmes au démarrage</button><button class="b2" onclick="go('histo')">Historique et restauration</button></div>`;
    document.querySelectorAll('#page select[data-k]').forEach(e => e.onchange = async () => { const r = await api('appliquer', { k: e.dataset.k, v: e.value }); if (!r) await echec(); go('smart'); });
    document.querySelectorAll('#page [data-r]').forEach(b => b.onclick = async () => { const r = await api('appliquer', { k: b.dataset.r, v: s.defauts[b.dataset.r] }); if (!r) await echec(); go('smart'); });
  },
  conf() {
    $('#page').innerHTML = `<div class="card"><h2>Confidentialité</h2><p><b>Données lues :</b> CPU/GPU/RAM, infos du BIOS (lecture seule), réglages Windows (plan d'alimentation, Mode Jeu, Game DVR, effets visuels), taille des dossiers temporaires, liste des jeux installés.</p>
    <p><b>Stockage :</b> un seul fichier local (AppData de VB OPTI) : consentement, prénom, historique des modifications. Aucune donnée n'est envoyée ; l'app ne se connecte à Internet que si tu lances toi-même un téléchargement, un ping, une comparaison de DNS, un test de vitesse Internet (Cloudflare et sites de jeux), la connexion Discord de PRO + (seulement quand tu cliques : lecture de ton pseudo et de tes rôles sur le serveur), une vérification de mise à jour (aussi au démarrage, désactivable dans « Mises à jour »), l'installation du compteur FPS (PresentMon) ou un lien VirusTotal (seule l'empreinte du fichier est envoyée, via ton navigateur).</p><button class="b2" id="ef">Tout effacer</button></div>`;
    $('#ef').onclick = async () => { if (await modal('Tout effacer', '<p>Supprime consentement, prénom et historique. L\'app redémarre.</p>')) api('effacer'); };
  },
  async infos() { const i = await api('infos'); $('#page').innerHTML = `<div class="card"><h2>Infos PC</h2><ul><li>Processeur : ${i.cpu} (${i.coeurs})</li><li>Carte graphique : ${i.gpu}</li><li>Mémoire : ${i.ram}</li><li>Système : ${i.os}</li></ul></div>`; },
};
window.addEventListener('unhandledrejection', e => { try { window.vb.api('jsErreur', 'promesse : ' + ((e.reason && e.reason.stack) || e.reason)); } catch {} });
window.addEventListener('error', e => { try { window.vb.api('jsErreur', 'erreur : ' + e.message + ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')'); } catch {} });
(async () => {
  try { window.vb.onMaj && window.vb.onMaj(async m => { // une nouvelle version existe : une seule question, puis tout est automatique
    if (!await modal('Nouvelle version ' + E(m.v), '<p>Une mise à jour de VB OPTI est disponible. VB OPTI la télécharge, l\'installe et se relance tout seul. Tes réglages sont gardés.</p>' + (m.notes ? '<p class="mut">' + E(m.notes).slice(0, 300).replace(/\n/g, '<br>') + '</p>' : ''), 'Mettre à jour', 'Plus tard')) return;
    const r = await window.majLance(); if (!r.ok) erreur('Mise à jour impossible', r.t); }); } catch {}
  try { window.vb.onJeu && window.vb.onJeu(on => document.documentElement.classList.toggle('enjeu', !!on)); } catch {}
  setTimeout(async () => { try { const b = await window.vb.api('majBilan'); if (!b) return; const n = (typeof NOUV !== 'undefined' && NOUV.find(x => x[0] === b.v)) || null;
    if (b.type === 'ok') modal('Mise à jour réussie ✔', '<p>VB OPTI est maintenant en version <b>' + E(b.v) + '</b>' + (b.de ? ' (avant : ' + E(b.de) + ')' : '') + '. Tes réglages sont gardés.</p>' + (n ? '<p><b>Nouveautés :</b></p><ul>' + n[1].map(x => '<li>' + E(x) + '</li>').join('') + '</ul>' : ''), 'Super', '');
    else modal('La mise à jour n\'a pas fonctionné', '<p>VB OPTI est toujours en version <b>' + E(b.cur) + '</b> (la version ' + E(b.v) + ' n\'a pas pu s\'installer). Ça arrive si un antivirus ou Windows a bloqué l\'installeur.</p><p>Tu peux réessayer depuis « Mises à jour », ou lancer à la main le fichier VB-OPTI-Setup.exe dans Téléchargements\\VB OPTI Downloads.</p>', 'OK', ''); } catch {} }, 4000);
  menu(); I = await api('init'); if ($('#ppn')) $('#ppn').textContent = I.prenom; api('compte').then(c => { CPT = c; appliquerCompte(); }).catch(() => {});
  if (!I.admin) { const d = document.createElement('div'); d.id = 'adm';
    d.innerHTML = `<span>⚠ VB OPTI n'est pas lancé en administrateur : Windows va refuser plusieurs réglages (plan d'alimentation, HAGS, Nagle, point de restauration).</span><button class="b1" id="ra">Relancer en administrateur</button>`;
    $('#tb').after(d); $('#ra').onclick = async () => { if (!await api('relancerAdmin')) ok("Relance annulée (confirmation Windows refusée)."); }; }
  while (!I.consent) {
    const ok = await modal('Autorisation requise', `<p>VB OPTI va <b>lire</b> les infos matériel (CPU/GPU/RAM), <b>modifier</b> certains réglages Windows (plan d'alimentation, Mode Jeu, Game DVR, effets visuels) et <b>nettoyer</b> des fichiers temporaires — uniquement quand VOUS le déclenchez ou que vous activez une option automatique (FPS boost, mode sans délai).</p>
    <p><b>VB OPTI lit en lecture seule quelques infos du BIOS/UEFI via Windows (version, date, mode UEFI, Secure Boot) pour te conseiller. Il ne modifie JAMAIS le BIOS et ne conserve aucune donnée du BIOS.</b></p>
    <p>Toutes les données restent <b>100% locales</b> sur votre ordinateur : rien n'est envoyé, stocké à distance ou transmis au développeur. Les droits Administrateur sont nécessaires pour appliquer vos choix ; aucune action cachée en arrière-plan.</p>`, "J'accepte et je continue", 'Refuser');
    if (!ok) return api('refuser'); await api('consent'); I.consent = true;
  }
  go('dash'); if (typeof autoTest === 'function') autoTest(true);
})();
