// ===== VB OPTI V2 : barre du bas, Ctrl K, accueil simple, page Preuve =====
(() => { try {
const D = document.documentElement; D.classList.add('v2'); D.classList.remove('clair');
const sv = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const DOCK = [
  ['dash', 'Accueil', sv('<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>')],
  ['jouer', 'Jouer', sv('<path d="M7 4l13 8-13 8z"/>')],
  ['preuve', 'Preuve', sv('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>')], '|',
  ['lat', 'Latence', sv('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>')],
  ['opti', 'OPTI JEUX', sv('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>')],
  ['smart', 'Windows', sv('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>')],
  ['plus', 'Plus', sv('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>')]];
const CLES = DOCK.filter(x => x !== '|').map(x => x[0]);
const dock = document.createElement('div'); dock.id = 'dock';
dock.innerHTML = DOCK.map(x => x === '|' ? '<i class="sep"></i>' : `<a data-d="${x[0]}" data-tip="${x[1]}">${x[2]}<span>${x[1]}</span></a>`).join('');
document.body.appendChild(dock);
const marquer = p => { const k = CLES.includes(p) ? p : ({ fps: 'opti', analyse: 'preuve', jeux: 'jouer' }[p] || 'plus'); dock.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.d === k)); };
const ferme = () => { document.querySelectorAll('#kb,#pl').forEach(e => e.remove()); };

// ---- « Plus » : toutes les autres pages, rangées
const LIEN = () => { const G = []; NAV.forEach(n => { if (n[0] === 'H') G.push({ t: n[1], it: [] }); else if (!['dash', 'lat', 'opti', 'smart', 'fps', 'analyse', 'scan'].includes(n[0])) G[G.length - 1].it.push(n); }); return G.filter(g => g.it.length); };
function plus() {
  ferme(); const o = document.createElement('div'); o.id = 'pl';
  o.innerHTML = `<div><h3>ACTIONS</h3><div class="gr2"><a class="rst" data-x="rst">↺ Tout remettre comme avant</a><a data-p="dash2">Tableau de bord complet</a></div>` +
    LIEN().map(g => `<h3>${g.t}</h3><div class="gr2">${g.it.map(n => `<a data-p="${n[0]}">${n[1]}</a>`).join('')}</div>`).join('') + '</div>';
  o.onclick = async e => { if (e.target === o) return ferme(); const a = e.target.closest('a'); if (!a) return;
    if (a.dataset.x === 'rst') { ferme(); if (await modal('Tout remettre comme avant', '<p>Remet les réglages Windows, la carte réseau, les graphismes et FPS Boost comme avant VB OPTI.</p>', 'Remettre')) { const r = await api('toutRemettre'); ok('Tout est remis comme avant.'); go('dash'); } return; }
    ferme(); go(a.dataset.p === 'dash2' ? 'dashFull' : a.dataset.p); };
  document.body.appendChild(o);
}
dock.onclick = e => { const a = e.target.closest('a'); if (!a) return; ferme(); a.dataset.d === 'plus' ? plus() : go(a.dataset.d); };



// ---- Sous-titre court sous le titre de chaque page de « Plus »
const DESC = { reseau: 'Ping, perte de paquets et carte réseau.', bios: 'Les réglages à faire dans le BIOS, expliqués.', vent: 'Températures et ventilateurs en direct.', graph: 'Graphismes de chaque jeu en un clic, annulable.', jeux: 'Tes jeux détectés. Lance-les optimisés.', temp: 'Libère de la place sans rien casser.', histo: 'Tout ce que VB OPTI a changé, avec retour en arrière.', sauv: 'Garde ou partage tes réglages.', maj: 'Version installée et nouveautés.', infos: 'Compte, noyau natif et diagnostic.', radeon: 'Ton pilote graphique et ses réglages.', demarrage: 'Ce qui se lance avec Windows.', overlay: 'Compteur de FPS par-dessus le jeu.', freeze: 'Détecte les micro-blocages et leur cause.', sante: 'État et usure de tes disques.', scan: 'Vérifie tout le PC, point par point.', analyse: 'Résumé de ta dernière partie.', lat: 'Le moins de délai possible entre ton clic et l\'écran.', smart: 'Les réglages Windows qui comptent pour les jeux.', fps: 'FPS boost, pour aller plus loin.', admin: 'Gestion des accès.' };
const sousTitre = () => { const pg = document.getElementById('page'); if (!pg || typeof PAGE === 'undefined') return; const t = pg.querySelector(':scope > .top'); if (t && DESC[PAGE] && !pg.querySelector(':scope > .sub')) t.insertAdjacentHTML('afterend', '<p class="sub">' + DESC[PAGE] + '</p>'); };
// ---- Barre de recherche + état, sur TOUTES les pages
const barre = async () => { const pg = document.getElementById('page'); if (!pg) return; const ex = pg.querySelector(':scope > #gbar'); if (ex) { if (pg.firstElementChild !== ex) pg.prepend(ex); return; }
  pg.insertAdjacentHTML('afterbegin', '<div id="gbar"><span class="gsp"></span><a class="ojs"><span>Chercher un réglage ou une page…</span><kbd>Ctrl K</kbd></a><span class="ojst" id="gst"><i></i><b></b></span></div>');

  const b = document.getElementById('gbar'); b.querySelector('.ojs').onclick = () => recherche();
  try { const g = await api('gouvEtat'), st = document.getElementById('gst'); if (st) { st.className = 'ojst ' + (g.actif ? 'live' : g.on ? '' : 'off'); st.querySelector('b').textContent = g.actif ? 'En marche' : g.on ? 'Prêt' : 'Désactivé'; st.onclick = () => go('opti'); } } catch {} };
new MutationObserver(() => { const pg = document.getElementById('page'); if (pg && pg.children.length && !(pg.firstElementChild && pg.firstElementChild.id === 'gbar')) barre(); }).observe(document.getElementById('page'), { childList: true });
// ---- Ctrl K : chercher une page ou une action
const MOTS = { dash: 'accueil tableau de bord score', jouer: 'jouer lancer jeux démarrer', preuve: 'preuve parties avant après fps comparer gain', lat: 'ping minuteur latence souris délai input lag', opti: 'opti jeux gouverneur calmer programmes processeur strict chronologie', smart: 'windows réglages alimentation hags nagle plan ultime mode jeu', jeux: 'mes jeux ajouter fortnite fivem valorant gta', temp: 'nettoyage fichiers temporaires cache espace disque libérer', reseau: 'réseau ping dns wifi internet carte', vent: 'ventilateurs températures chaleur', radeon: 'pilote graphique gpu amd nvidia driver', demarrage: 'démarrage programmes lancement windows', fps: 'fps boost priorité avancé', analyse: 'après la partie bilan résumé', scan: 'analyse du PC diagnostic vérifier', bios: 'bios resizable bar xmp ram', graph: 'graphismes qualité preset réglages jeu', sante: 'santé disques ssd usure', freeze: 'micro freezes saccades blocages', overlay: 'overlay compteur fps affichage', histo: 'historique changements annuler', sauv: 'sauvegarde partage export code', maj: 'mises à jour version nouveautés', infos: 'paramètres compte noyau diagnostic' };
const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const RCT = () => { try { return JSON.parse(localStorage.getItem('vbRecent') || '[]'); } catch { return []; } };
const RCT_ADD = id => { try { localStorage.setItem('vbRecent', JSON.stringify([id, ...RCT().filter(x => x !== id)].slice(0, 5))); } catch {} };
const ICO = { page: sv('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'), act: sv('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'), jeu: sv('<path d="M7 4l13 8-13 8z"/>'), reg: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>') };
async function recherche() {
  ferme(); const o = document.createElement('div'); o.id = 'kb';
  const pages = [...DOCK.filter(x => x !== '|' && x[0] !== 'plus').map(x => [x[0], x[1]]), ['fps', 'FPS boost'], ['analyse', 'Après la partie'], ['scan', 'Analyse du PC'], ['jeux', 'Mes jeux (détails)'], ...LIEN().flatMap(g => g.it.map(n => [n[0], n[1]])), ['dashFull', 'Tableau de bord complet']];
  const vus = new Set(); let tout = pages.filter(x => !vus.has(x[0]) && vus.add(x[0])).map(x => ({ id: 'p:' + x[0], g: 'Pages', t: x[1], k: MOTS[x[0]] || '', ic: 'page', run: () => go(x[0]) }));
  const act = (id, t, k, run) => tout.push({ id: 'a:' + id, g: 'Actions', t, k, ic: 'act', run });
  act('opt', 'Optimiser mon PC', 'optimiser tout appliquer accélérer', () => { go('dash'); setTimeout(() => { const b = $('#v2opt'); if (b) b.click(); }, 450); });
  act('rst', 'Tout remettre comme avant', 'annuler restaurer reset défaut', () => { plus(); const a = document.querySelector('#pl [data-x=rst]'); if (a) a.click(); });
  act('rec', 'Appliquer le recommandé Windows', 'recommandé réglages windows', () => { go('smart'); });
  act('og', 'Activer / désactiver OPTI JEUX', 'opti jeux gouverneur interrupteur', async () => { const g = await api('gouvEtat'); await api('fpsSet', { gouv: !g.on }); ok('OPTI JEUX ' + (g.on ? 'désactivé' : 'activé')); if (PAGE === 'opti') go('opti'); });
  act('fm', 'Activer / désactiver la mesure de FPS', 'mesurer fps suivi parties preuve', async () => { const g = await api('gouvEtat'); await api('fpsSet', { suivi: !g.suivi }); ok('Mesure des FPS ' + (g.suivi ? 'désactivée' : 'activée')); if (PAGE === 'opti') go('opti'); });
  act('st', 'Activer / désactiver le mode strict', 'strict sévère calmer plus', async () => { const g = await api('gouvEtat'); await api('fpsSet', { strict: !g.strict }); ok('Mode strict ' + (g.strict ? 'désactivé' : 'activé') + ' (prochaine partie)'); if (PAGE === 'opti') go('opti'); });
  o.innerHTML = '<div><div class="kbi"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input placeholder="Chercher une page, un réglage, un jeu, une action…" spellcheck="false"><kbd>Échap</kbd></div><ul></ul><div class="kbf"><span>↑ ↓ naviguer</span><span>↵ ouvrir</span><span>Ctrl K</span></div></div>';
  const inp = o.querySelector('input'), ul = o.querySelector('ul'); let sel = 0, liste = [];
  const hl = (t, q) => { const i = q ? norm(t).indexOf(q) : -1; return i < 0 ? E(t) : E(t.slice(0, i)) + '<mark>' + E(t.slice(i, i + q.length)) + '</mark>' + E(t.slice(i + q.length)); };
  const score = (x, q) => { const T = norm(x.t), K = norm(x.k), W = q.split(/\s+/).filter(Boolean); let sc = 0; for (const w of W) { if (T.startsWith(w)) sc += 4; else if (T.includes(' ' + w)) sc += 3; else if (T.includes(w)) sc += 2; else if (K.includes(w)) sc += 1; else return 0; } return sc; };
  const maj = () => { const q = norm(inp.value.trim()); let r;
    if (!q) { const rc = RCT().map(id => tout.find(x => x.id === id)).filter(Boolean); r = [...rc.map(x => ({ ...x, g: 'Récent' })), ...tout.filter(x => !rc.includes(x) && ['p:opti', 'a:opt', 'p:preuve', 'p:lat', 'p:jouer'].includes(x.id)).map(x => ({ ...x, g: 'Suggestions' }))]; }
    else r = tout.map(x => [x, score(x, q)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 10);
    liste = r; sel = Math.min(sel, Math.max(r.length - 1, 0)); let last = '';
    ul.innerHTML = r.map((x, i) => { const h = q ? '' : (x.g !== last ? `<li class="gh">${x.g}</li>` : ''); last = x.g; return h + `<li class="${i === sel ? 's' : ''}" data-i="${i}"><i class="ki">${ICO[x.ic]}</i><span>${hl(x.t, q)}</span><small>${q ? x.g : ''}</small></li>`; }).join('') || `<li class="vide">Rien trouvé pour « ${E(inp.value)} »</li>`;
    const s = ul.querySelector('li.s'); if (s) s.scrollIntoView({ block: 'nearest' }); };
  const va = x => { ferme(); RCT_ADD(x.id); x.run(); };
  inp.oninput = () => { sel = 0; maj(); };
  inp.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, liste.length - 1); maj(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); maj(); e.preventDefault(); } else if (e.key === 'Enter' && liste[sel]) va(liste[sel]); else if (e.key === 'Escape') ferme(); };
  ul.onclick = e => { const l = e.target.closest('li[data-i]'); if (l) va(liste[Number(l.dataset.i)]); };
  ul.onmousemove = e => { const l = e.target.closest('li[data-i]'); if (l && Number(l.dataset.i) !== sel) { sel = Number(l.dataset.i); ul.querySelectorAll('li.s').forEach(z => z.classList.remove('s')); l.classList.add('s'); } };
  o.onclick = e => { if (e.target === o) ferme(); };
  document.body.appendChild(o); maj(); inp.focus();
  // jeux détectés + réglages Windows : ajoutés dès qu'ils sont lus (la recherche marche déjà sans eux)
  try { const [ji, et] = await Promise.all([api('jeuxInfo').catch(() => []), api('etat').catch(() => null)]);
    for (const j of ji || []) if (j.detecte && j.lancer) tout.push({ id: 'j:' + j.nom, g: 'Jeux', t: 'Lancer ' + j.nom + ' optimisé', k: 'jouer jeu ' + j.nom, ic: 'jeu', run: async () => { if (await modal('Lancer ' + j.nom + ' en mode optimisé', '<p>VB OPTI applique tes réglages de performance, puis lance le jeu. Tout est remis à la fermeture.</p>', 'Lancer')) { const r = await api('modePartie', j.nom); modal('Mode partie', `<p>${r ? 'Jeu lancé. Bonne partie !' : 'Lancement impossible (jeu introuvable).'}</p>`, 'OK', ''); } } });
    for (const c of (et && et.checks) || []) tout.push({ id: 'r:' + c.l, g: 'Réglages', t: c.l, k: 'réglage windows ' + (c.ok ? 'appliqué' : 'à régler'), ic: 'reg', run: () => go('smart') });
    maj(); } catch {}
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('kb') ? ferme() : recherche(); } else if (e.key === 'Escape') ferme(); });

// ---- La barre suit la page affichée
const go0 = window.go; window.go = function (p) { marquer(p === 'dashFull' ? 'plus' : p); const pg = document.getElementById('page'); if (pg) pg.className = 'p-' + p; return go0.apply(this, arguments); };
marquer('dash');

// ---- Accueil simple
P.dashFull = P.dash;
P.dash = async () => {
  const [s, g, pa] = await Promise.all([api('etat'), api('gouvEtat').catch(() => null), api('parties').catch(() => [])]);
  const mal = (s.checks || []).filter(c => !c.ok), n = mal.length, der = pa[pa.length - 1];
  const titre = n === 0 ? 'Ton PC est prêt.' : n === 1 ? '1 point à régler.' : n + ' points à régler.';
  const calmes = g ? (g.actif ? g.calmes.length : (g.dern ? g.dern.calmes.length : 0)) : 0;
  $('#page').innerHTML = `<div class="v2h"><small>SCORE ${s.score} / 100</small><h1>${titre}</h1><button class="b1 go" id="v2opt">Optimiser</button>
    <div class="st"><div>Calmés<b>${calmes}</b></div><div>Processeur<b id="v2c">…</b></div><div>Dernière partie<b>${der ? Math.max(1, Math.round((der.fin - der.debut) / 60000)) + ' min' : '—'}</b></div></div>
    ${(s.redem || []).length ? `<div class="al2">↻ Redémarre ton PC pour finir : ${s.redem.map(E).join(', ')}</div>` : ''}${n ? `<div class="al2">${E(mal[0].l)}</div>` : ''}</div>`;
  { const el = document.querySelectorAll('.v2h .st b'); // les chiffres montent en douceur
    el.forEach(b => { const m = String(b.textContent).match(/^(\d+)(.*)$/); if (!m) return; const to = Number(m[1]), suf = m[2], t0 = performance.now(); b.textContent = '0' + suf;
      const f = t => { const k = Math.min(1, (t - t0) / 800), e = 1 - Math.pow(1 - k, 3); b.textContent = Math.round(to * e) + suf; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); }
  $('#v2opt').onclick = async () => {
    const p = await api('plan'); if (!p.length) return modal('Déjà optimisé', '<p>Aucun changement nécessaire.</p>', 'OK', '');
    if (!await modal('Voici ce qui va être modifié', `<ul>${p.map(x => `<li>${OPT[x.k].t} : ${lib(x.k, x.de)} → <b>${lib(x.k, x.a)}</b></li>`).join('')}</ul><p class="mut">Réversible avec « Tout remettre comme avant » (menu Plus).</p>`, 'Appliquer')) return;
    const r = await api('optimiser'); await modal('Terminé', `<p>${r.simu ? 'Simulation : ' + r.n + ' réglage(s) auraient été appliqués.' : r.n + ' réglage(s) appliqué(s) et vérifié(s).'}</p>`, 'OK', ''); go('dash'); };
  let occ = false; const tick = async () => { if (occ || document.hidden) return; occ = true; try { const l = await api('live'); const e = $('#v2c'); if (e) e.textContent = l.cpu + ' %'; } catch {} occ = false; };
  tick(); timer = setInterval(tick, 2500);
};

// ---- Preuve : FPS mesurés pendant tes parties, avec / sans OPTI JEUX
P.preuve = async () => {
  const tout = (await api('parties').catch(() => [])).slice().reverse(), pa = tout.slice(0, 12), g = await api('gouvEtat').catch(() => null);
  const bprog = BE => `Passe en cours : <b>${E(BE.jeu)}</b>, ${BE.mode === 'avec' ? 'avec' : 'sans'} OPTI JEUX · reste <b>${dm(BE.reste)}</b> · ${BE.fps != null ? BE.fps + ' FPS' : 'en attente des images…'}`;
  const [BL, BT, BE] = await Promise.all([api('benchListe').catch(() => []), (window.__BT || (window.__BT = api('bootTemps').catch(() => []))), api('benchEtat').catch(() => ({ actif: false }))]); // le temps de démarrage ne change pas : lu une seule fois (la lecture est lente)
  const dur = x => { const m = Math.max(1, Math.round((x.fin - x.debut) / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'; };
  const moy = (a, k) => a.length ? a.reduce((t, x) => t + (x[k] || 0), 0) / a.length : 0;
  // on compare sur le même jeu : le jeu qui a des parties mesurées avec ET sans OPTI JEUX (le plus joué)
  const mes = tout.filter(x => x.fps > 0), jeux = [...new Set(mes.map(x => x.jeu))].map(n => ({ n, a: mes.filter(x => x.jeu === n && x.gouv), s: mes.filter(x => x.jeu === n && !x.gouv) })).filter(x => x.a.length && x.s.length).sort((p, q) => (q.a.length + q.s.length) - (p.a.length + p.s.length));
  const C = jeux[0]; let bloc;
  if (C) { const A = { f: moy(C.a, 'fps'), l: moy(C.a, 'low'), p: moy(C.a, 'pics') }, S = { f: moy(C.s, 'fps'), l: moy(C.s, 'low'), p: moy(C.s, 'pics') }, d = (x, y) => (x - y >= 0 ? '+' : '−') + Math.abs(Math.round(x - y));
    bloc = `<div class="pv"><div class="av"><small>SANS OPTI JEUX · ${C.s.length} PARTIE(S)</small><div class="bg">${Math.round(S.f)} FPS</div><div class="rw"><div>1 % LOW<b>${Math.round(S.l)}</b></div><div>PICS<b>${Math.round(S.p)}</b></div></div></div>
    <div class="ap"><small>AVEC OPTI JEUX · ${C.a.length} PARTIE(S)</small><div class="bg">${Math.round(A.f)} FPS</div><div class="rw"><div>1 % LOW<b>${Math.round(A.l)}</b></div><div>PICS<b>${Math.round(A.p)}</b></div></div></div></div>
    <p class="mut" style="margin:-6px 4px 18px">${E(C.n)} : ${d(A.f, S.f)} FPS, ${d(A.l, S.l)} en 1 % low, ${d(A.p, S.p)} micro-blocages en moyenne. Chaque partie est différente (scène, serveur) : plus tu as de parties, plus la comparaison est fiable.</p>`; }
  else { const avec = pa.filter(x => x.gouv), tot = avec.reduce((a, x) => a + (x.calmes || 0), 0);
    bloc = `<div class="pv"><div class="av"><small>PARTIES SUIVIES</small><div class="bg">${pa.length}</div><div class="rw"><div>AVEC OPTI JEUX<b>${avec.length}</b></div><div>SANS<b>${pa.length - avec.length}</b></div></div></div>
    <div class="ap"><small>OPTI JEUX A CALMÉ</small><div class="bg">${tot}</div><div class="rw"><div>PARTIES MESURÉES<b>${mes.length}</b></div></div></div></div>
    <p class="mut" style="margin:-6px 4px 18px">Aucune partie n\'a encore de FPS mesurés : joue une partie (au moins 2 min) avec « Mesurer mes FPS » activé dans OPTI JEUX. Pour le avant/après : joue une partie avec OPTI JEUX activé et une autre sans (désactive-le dans la page OPTI JEUX), avec le suivi des parties activé. Les FPS sont mesurés par VB OPTI pendant la partie.</p>`; }
  // ---- Test protocolé : même durée, mêmes mesures, plusieurs passes, résultat honnête
  const okB = (Array.isArray(BL) ? BL : []).filter(x => x.ok), sd = (a, m) => a.length > 1 ? Math.sqrt(a.reduce((t, x) => t + (x - m) ** 2, 0) / (a.length - 1)) : 0;
  const cmp = (A, S, k, u, hautMieux) => { const a = A.map(x => x[k]), s2 = S.map(x => x[k]), ma = moy(A, k), ms = moy(S, k), d = ma - ms, se = Math.sqrt(sd(a, ma) ** 2 / a.length + sd(s2, ms) ** 2 / s2.length);
    const bon = hautMieux ? d > 0 : d < 0, vrai = Math.abs(d) > 2 * se && Math.abs(d) >= 1; return { k, ma, ms, d, vrai, bon, u }; };
  const jb = [...new Set(okB.map(x => x.jeu))].map(n => ({ n, A: okB.filter(x => x.jeu === n && x.mode === 'avec'), S: okB.filter(x => x.jeu === n && x.mode === 'sans') })).filter(x => x.A.length && x.S.length);
  const verdict = jb.map(j => { if (j.A.length < 3 || j.S.length < 3) return `<p class="mut">${E(j.n)} : ${j.A.length} passe(s) avec, ${j.S.length} sans. Il en faut <b>3 de chaque</b> pour une comparaison fiable.</p>`;
    const r = [cmp(j.A, j.S, 'fps', ' FPS', true), cmp(j.A, j.S, 'low', ' en 1 % low', true), cmp(j.A, j.S, 'cpu', ' % CPU en fond', false)];
    return `<p><b>${E(j.n)}</b> : ` + r.map(x => `${x.vrai ? (x.bon ? '<span style="color:#6ee7a0">' : '<span style="color:#ff7a7a">') : '<span style="color:#98a0ad">'}${x.d >= 0 ? '+' : '−'}${Math.abs(x.d).toFixed(x.k === 'cpu' ? 1 : 0)}${x.u}${x.vrai ? (x.bon ? ' (gain démontré)' : ' (perte démontrée)') : ' (dans la marge de mesure : non démontré)'}</span>`).join(' · ') + '</p>'; }).join('');
  const dm = s => { const m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); };
  const proto = `<div class="card nofold"><b>Test protocolé</b>
    <p class="mut">Même scène à chaque fois (un entraînement, un coin de carte fixe). Une passe = 5 minutes. Fais <b>3 passes avec</b> OPTI JEUX, puis <b>3 passes sans</b> (désactivé dans OPTI JEUX), sur le même jeu. Les chiffres ne valent que si le protocole est le même.</p>
    ${BE && BE.actif ? `<p id="bprog">${bprog(BE)}</p><button class="b2" id="bstop">Arrêter la passe</button>`
      : `<p class="mut">Mode de la prochaine passe : <b>${g && g.on ? 'avec' : 'sans'} OPTI JEUX</b>. ${g && g.suivi ? '' : '« Mesurer mes FPS » est désactivé : la passe l\'utilise quand même.'}</p><button class="b1" id="bgo">Lancer une passe de 5 min</button> <span class="mut" id="bmsg"></span>`}
    ${verdict ? '<div style="margin-top:14px">' + verdict + '</div>' : ''}
    ${(BL || []).length ? '<div style="margin-top:12px">' + [...BL].reverse().slice(0, 12).map(x => `<div class="pj"><b>${E(x.jeu)}</b><span>${new Date(x.date).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })} · ${x.mode === 'avec' ? 'avec' : 'sans'} OPTI JEUX</span><span>${x.ok ? Math.round(x.fps) + ' FPS · low ' + x.low : 'invalide : ' + E(x.raison)}</span><span>${x.ok ? 'CPU ' + x.cpu + ' % · RAM ' + x.ram + ' %' + (x.ping != null ? ' · ping ' + x.ping + ' ms (gigue ' + x.jitter + ')' : '') : ''}</span></div>`).join('') + '</div>' : ''}</div>
    ${BT && BT.length ? `<div class="card nofold"><b>Démarrage de Windows</b><p class="mut">Mesuré par Windows lui-même : ${BT.map(x => x.s + ' s').join(' · ')} (le plus récent en premier). Compare avant/après avoir retiré des programmes du démarrage.</p></div>` : ''}`;
  $('#page').innerHTML = head('Preuve', 'Preuve', 'Ce que VB OPTI a vraiment fait pendant tes parties.') + bloc + proto + `
  <div class="card nofold"><b>Tes dernières parties</b>${pa.length ? pa.map(x => `<div class="pj"><b>${E(x.jeu)}</b><span>${new Date(x.debut).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })} · ${dur(x)}</span><span>${x.fps ? Math.round(x.fps) + ' FPS · low ' + Math.round(x.low) : (x.mi ? E(x.mi) : 'FPS non mesurés (ancienne version)')}</span><span>${x.gouv ? 'OPTI JEUX actif' + (x.calmes ? ' · ' + x.calmes + ' calmé(s)' : '') : 'sans OPTI JEUX'}</span></div>`).join('') : '<p class="mut">Pas encore de partie suivie. Active le suivi dans FPS boost puis lance un jeu.</p>'}</div>`;

  const bg = document.getElementById('bgo'); if (bg) bg.onclick = async () => { const r = await api('benchDebut', { minutes: 5 }); if (!r.ok) { const m = document.getElementById('bmsg'); if (m) m.textContent = r.t; return; } go('preuve'); };
  const bs = document.getElementById('bstop'); if (bs) bs.onclick = async () => { await api('benchStop'); go('preuve'); };
  if (BE && BE.actif) { const iv = setInterval(async () => { if (PAGE !== 'preuve' || !document.getElementById('bprog')) return clearInterval(iv); // le compteur se met à jour sur place, sans recharger la page
    const x = await api('benchEtat').catch(() => null); if (PAGE !== 'preuve') return clearInterval(iv); if (!x || !x.actif) { clearInterval(iv); go('preuve'); return; } const el = document.getElementById('bprog'); if (el) el.innerHTML = bprog(x); }, 1000); }
};


// ---- Conseils par jeu : réglages en jeu compatibles anti-cheat (VB OPTI ne touche jamais au processus du jeu)
const CONSEILS = {
  FiveM: ['Jeu limité par le processeur : la RAM en XMP/EXPO et un SSD comptent plus que les graphismes.', 'Extended Distance Scaling : bas (0 à 0,5). Densité de population : 50 % ou moins. Ombres : normales. MSAA et réflexions MSAA : désactivés.', 'DirectX 11. V-Sync désactivé, limite de FPS légèrement sous la fréquence de l\'écran.', 'Ne supprime pas le dossier cache de FiveM à chaque fois : seulement en cas de problème.', 'Anti-cheat : celui de FiveM n\'aime pas les outils qui injectent du code. VB OPTI ne fait que lire les FPS depuis Windows.'],
  'GTA V': ['DirectX 11. MSAA désactivé (FXAA possible). Distance et densité de population réduites, ombres normales, herbe normale.', 'Réglages avancés : ombres longues et ombres haute résolution désactivées.', 'V-Sync désactivé et limite de FPS sous la fréquence de l\'écran. GTA Online utilise BattlEye : VB OPTI ne touche pas au jeu.'],
  Fortnite: ['Mode de rendu « Performances » : le moins de saccades et de latence, c\'est le meilleur choix pour jouer.', 'Textures selon ta mémoire vidéo, ombres désactivées, détails des objets bas. NVIDIA : Reflex activé (Activé + Boost). Radeon : Radeon Anti-Lag (version classique du pilote).', 'Limite de FPS un peu sous la fréquence de l\'écran si tu as FreeSync/G-Sync, sinon illimité en mode Performances.', 'Easy Anti-Cheat : VB OPTI ne modifie jamais le processus du jeu.'],
  VALORANT: ['Rendu multithread activé, qualité des matériaux et des détails en Bas, V-Sync désactivé.', 'Limite de FPS : au moins 2 fois la fréquence de l\'écran, ou illimité si le jeu reste stable. NVIDIA : Reflex activé.', 'Ne désactive ni TPM ni Secure Boot sous Windows 11 (Vanguard les demande). Jamais AMD Anti-Lag+ (mode qui injecte du code et a causé des bannissements).', 'Vanguard : VB OPTI ne touche pas au jeu, il lit seulement les FPS.']
};
// ---- Jouer : une carte par jeu, un bouton pour lancer optimisé
const IMG_JEU = { FiveM: 'img/jeux/fivem.jpg', Fortnite: 'img/jeux/fortnite.jpg', VALORANT: 'img/jeux/valorant.jpg', Roblox: 'img/jeux/roblox.jpg' }; // images fournies avec l'appli (ces jeux n'ont pas d'image Steam)
P.jouer = async () => {
  const [L, pa] = await Promise.all([api('jeuxInfo').catch(() => []), api('parties').catch(() => [])]);
  const tri = L.filter(g => g.detecte || g.base).sort((a, b) => (b.enCours - a.enCours) || (b.detecte - a.detecte)), der = n => pa.filter(x => x.jeu === n).pop();
  const dur = x => { const m = Math.max(1, Math.round((x.fin - x.debut) / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'; };
  $('#page').innerHTML = head('Jouer', 'Jouer', 'Choisis ton jeu.') + `<div class="jg">` + tri.map(g => { const n = g.nom, d = der(n), [c1, c2] = (typeof GCOL !== 'undefined' && GCOL[n]) || ['#8c7dff', '#1c1740'];
    return `<div class="jc ${g.detecte ? '' : 'off'}" data-n="${E(n)}" style="--c1:${c1};--c2:${c2}"><div><h3>${E(n)}</h3><span>${g.enCours ? '● En cours de jeu' : g.detecte ? (d ? 'Dernière partie : ' + new Date(d.debut).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }) + ' · ' + dur(d) + (d.fps ? ' · ' + Math.round(d.fps) + ' FPS' : '') : 'Détecté sur ce PC') : 'Non détecté'}</span></div>
      <div class="jb">${g.detecte && g.lancer ? `<button class="b1" data-l="${E(n)}">▶ Lancer</button>` : ''}${g.detecte ? `<button class="b2" data-b="${E(n)}">Réglages</button>` : ''}${g.detecte && CONSEILS[n] ? `<button class="b2" data-c="${E(n)}">Conseils</button>` : ''}</div></div>`; }).join('') + `</div>
  <p class="mut" style="margin:18px 4px"><a class="lk" id="jt">Tous les jeux et ajouter un jeu</a></p>`;
  $('#jt').onclick = () => go('jeux');
  // vraies images des jeux (cache Steam / image Steam / icône du jeu) : elles arrivent après l'affichage, la page ne les attend pas
  Promise.all([api('jeuxArt').catch(() => ({})), icones().catch(() => ({}))]).then(([A, IC]) => { if (PAGE !== 'jouer') return;
    document.querySelectorAll('#page .jc[data-n]').forEach(c => { const n = c.dataset.n, a = (A && A[n]) || IMG_JEU[n], i = IC && IC[n];
      if (a) { c.classList.add('art'); c.style.setProperty('--img', 'url("' + a + '")'); }
      else if (i) { c.classList.add('ico'); const im = document.createElement('img'); im.className = 'jico'; im.src = i; im.alt = ''; c.prepend(im); } }); });
  document.querySelectorAll('#page [data-c]').forEach(b => b.onclick = () => modal('Conseils : ' + b.dataset.c, '<ul>' + CONSEILS[b.dataset.c].map(x => '<li>' + E(x) + '</li>').join('') + '</ul><p class="mut">Conseils généraux : teste avec le test protocolé de la page Preuve pour voir ce qui change vraiment chez toi.</p>', 'OK', ''));
  document.querySelectorAll('#page [data-b]').forEach(b => b.onclick = () => { JG = b.dataset.b; go('fps'); });
  document.querySelectorAll('#page [data-l]').forEach(b => b.onclick = async () => {
    const n = b.dataset.l;
    if (!await modal('Lancer ' + n + ' en mode optimisé', '<p>VB OPTI applique tes réglages de performance, puis lance le jeu. Tout est remis à la fermeture.</p>' + (n === 'FiveM' ? '<p><b>FiveM seulement :</b> il sera lancé sans mode administrateur (FiveM ne le supporte pas).</p>' : ''), 'Lancer')) return;
    const r = await api('modePartie', n); modal('Mode partie', `<p>${r ? 'Jeu lancé. Bonne partie !' : 'Lancement impossible (jeu introuvable).'}</p>`, 'OK', ''); });
};

// ---- OPTI JEUX : un état, la chronologie, trois interrupteurs
P.opti = async () => {
  const g = await api('gouvEtat'), E2 = E, liste = g.actif ? g.calmes : (g.dern ? g.dern.calmes : []), mx = Math.max(10, ...liste.map(x => x.r === 'disque' ? x.mb : x.cpu));
  const etat = g.actif ? 'En marche' : g.on ? 'Prêt' : 'Désactivé', sous = g.actif ? E2(g.jeu || 'Partie en cours') : g.on ? 'Se lance tout seul avec ton jeu' : 'Active-le ci-dessous';
  const nbSj = Object.values(g.strictJeu || {}).filter(Boolean).length;
  const t0 = g.actif ? g.debut : g.dern && g.dern.debut, t1 = g.actif ? Date.now() : g.dern && g.dern.fin, tl = !!(t0 && t1 && t1 > t0 && liste.length && liste.every(x => x.t));
  const jeuN = g.actif ? (g.jeu || 'ta partie') : (g.dern && g.dern.jeu) || '', dur = g.dern && g.dern.debut && g.dern.fin ? Math.max(1, Math.round((g.dern.fin - g.dern.debut) / 60000)) : 0;
  const sub = liste.length ? 'Ce qui a été calmé pendant ta partie' + (jeuN ? ' de ' + E2(jeuN) : '') + (tl ? ', au fil du temps.' : '.') : g.on ? 'Se lance tout seul avec ton jeu. Rien à régler.' : 'Active OPTI JEUX ci-dessous.';
  const fant = ['Navigateur', 'Synchronisation', 'Mise à jour Windows', 'Discord'];
  $('#page').innerHTML = `  <div class="ojhd"><h1>OPTI JEUX</h1><p>${sub}</p></div>
  <section class="ojc"><div class="ojl">${liste.length ? 'Calmé pendant la partie' + (dur ? ' · ' + dur + ' min' : '') : 'Aperçu'}${g.gain ? `<b>~${g.gain} % de CPU rendu au jeu</b>` : ''}</div>
    ${liste.length ? liste.map(x => { const bw = tl ? `margin-left:${Math.min(97, Math.max(0, (x.t - t0) / (t1 - t0) * 100)).toFixed(1)}%;width:${Math.max(3, Math.min(100, ((x.fin || t1) - x.t) / (t1 - t0) * 100)).toFixed(1)}%` : `width:${Math.max(6, Math.round((x.r === 'disque' ? x.mb : x.cpu) / mx * 100))}%`; return `<div class="lane"><span>${E2(x.n)}</span><div class="bar2"><i style="${bw}"></i></div><em>${x.r === 'disque' ? x.mb + ' Mo/s' : x.cpu + ' % CPU'}</em></div>`; }).join('')
    : fant.map(n => `<div class="lane ghost"><span>${n}</span><div class="bar2"></div><em></em></div>`).join('') + '<p class="mut" style="margin:14px 0 0">' + (g.dern ? 'Rien n\'a eu besoin d\'être calmé pendant la dernière partie.' : 'Après ta première partie, les programmes calmés apparaissent ici.') + '</p>'}</section>
  <div class="ojg2"><div class="card nofold"><small class="mut">RÉGLAGES</small>
    <label class="sw2"><span>OPTI JEUX</span><input type="checkbox" id="og" ${g.on ? 'checked' : ''}></label>
    <label class="sw2"><span>Mode strict</span><input type="checkbox" id="os" ${g.strict ? 'checked' : ''}></label>
    <label class="sw2"><span>Mesurer mes FPS</span><input type="checkbox" id="osv" ${g.suivi ? 'checked' : ''}></label>
    <div style="margin-top:12px"><button class="b2" id="otest">Tester OPTI JEUX (20 s)</button><p class="mut" id="otr" style="margin:8px 0 0;font-size:12px">Un programme de test charge ton processeur ; OPTI JEUX doit le calmer, puis tout est remis. À faire hors partie.</p></div></div>
  <div class="card nofold"><small class="mut">JAMAIS TOUCHÉS</small><div class="chs">${(g.garde || []).map(x => `<span class="ch2">${E2(x)} <a data-rm="${E2(x)}">✕</a></span>`).join('')}<input type="text" id="gnom" placeholder="+ ajouter (ex : Spotify)"></div></div></div>
  <details class="card nofold dt"><summary>Réglages avancés${nbSj ? ' · ' + nbSj + ' jeu(x) en strict' : ''}</summary>
    <small class="mut">STRICT SEULEMENT POUR</small>
    <div class="chs">${(g.jeux || []).map(n => `<label class="ch2 ${(g.strictJeu || {})[n] ? 'on' : ''}"><input type="checkbox" data-sj="${E2(n)}" ${(g.strictJeu || {})[n] ? 'checked' : ''} hidden>${E2(n)}</label>`).join('')}</div>
    <p class="mut" style="margin-top:16px">Normal : calme dès 7 % de CPU ou 20 Mo/s de disque. Strict : dès 3 % ou 8 Mo/s. Rien n'est fermé, tout est remis à la fin. Windows, VB OPTI, les anti-triche, OBS, Steam/Epic et le jeu ne sont jamais touchés.</p></details>`;
  const sv = async (o, m) => { await api('fpsSet', o); ok(m); go('opti'); };
  $('#otest').onclick = async () => { const bt = $('#otest'), r0 = $('#otr'); bt.disabled = true; bt.textContent = 'Test en cours…'; r0.textContent = 'Un programme de test charge le processeur, patiente environ 20 secondes…';
    const r = await api('testGouv').catch(e => ({ ok: false, t: String(e) })); bt.disabled = false; bt.textContent = 'Tester OPTI JEUX (20 s)'; r0.innerHTML = (r.ok ? '<b style="color:#8be28b">✓ Ça marche.</b> ' : '<b style="color:#ff8a8a">✗ Échec.</b> ') + E(r.t || ''); };
  $('#og').onchange = e => sv({ gouv: e.target.checked }, e.target.checked ? 'OPTI JEUX activé' : 'OPTI JEUX désactivé');
  $('#os').onchange = e => sv({ strict: e.target.checked }, 'Mode strict ' + (e.target.checked ? 'activé' : 'désactivé') + ' (prochaine partie)');
  $('#osv').onchange = e => sv({ suivi: e.target.checked }, 'Mesure des FPS ' + (e.target.checked ? 'activée' : 'désactivée'));
  document.querySelectorAll('#page [data-sj]').forEach(c => c.onchange = () => { const o = { ...(g.strictJeu || {}) }; o[c.dataset.sj] = c.checked; sv({ strictJeu: o }, 'Enregistré (prochaine partie)'); });
  $('#gnom').onkeydown = e => { if (e.key === 'Enter') { const v = e.target.value.replace(/\.exe$/i, '').trim(); if (v) sv({ garde: [...(g.garde || []), v] }, 'Ajouté'); } };
  document.querySelectorAll('#page [data-rm]').forEach(a => a.onclick = () => sv({ garde: (g.garde || []).filter(x => x !== a.dataset.rm) }, 'Retiré'));
};

// ---- Fusions : FPS boost dans OPTI JEUX, Après la partie dans Preuve, Analyse dans Santé
const GROUPES = { opti: [['opti', 'OPTI JEUX'], ['fps', 'Avancé · FPS boost']], preuve: [['preuve', 'Preuve'], ['analyse', 'Après la partie']], sante: [['sante', 'Santé du PC'], ['scan', 'Analyse du PC']] };
for (const tabs of Object.values(GROUPES)) for (const [k] of tabs) { const f = P[k]; if (!f) continue;
  P[k] = async function () { await f.apply(this, arguments); const pg = document.getElementById('page'); if (!pg || PAGE !== k) return;
    pg.insertAdjacentHTML('afterbegin', `<div class="tabsw"><div class="tabs2">${tabs.map(t => `<a data-t="${t[0]}" class="${t[0] === k ? 'on' : ''}">${t[1]}</a>`).join('')}</div></div>`);
    pg.querySelectorAll('.tabs2 a').forEach(a => a.onclick = () => { if (a.dataset.t !== k) go(a.dataset.t); }); }; }


// ---- Nettoyage : un gros chiffre « à libérer »
const temp1 = P.temp; P.temp = async function () { await temp1.apply(this, arguments); const pg = document.getElementById('page'); if (!pg || PAGE !== 'temp') return;
  const tp = pg.querySelector(':scope > .top'); if (!tp) return; tp.insertAdjacentHTML('afterend', '<div class="bigh"><small>À LIBÉRER</small><b id="hnet">…</b><span id="hnm">Calcul en cours</span></div>');
  const val = t => { const m = String(t).match(/([\d.,]+)\s*(Go|Mo|Ko)/i); if (!m) return 0; const v = parseFloat(m[1].replace(',', '.')) || 0, u = m[2].toLowerCase(); return u === 'go' ? v * 1024 : u === 'mo' ? v : v / 1024; };
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 300)); if (PAGE !== 'temp') return; const es = [...pg.querySelectorAll('[id^=n_]')]; if (es.length && es.every(e => e.textContent.trim() !== '…')) { const mo = es.reduce((a, e) => a + val(e.textContent), 0), h = document.getElementById('hnet'); if (!h) return;
      h.textContent = mo >= 1024 ? (mo / 1024).toFixed(1) + ' Go' : Math.round(mo) + ' Mo'; document.getElementById('hnm').textContent = mo < 50 ? 'Rien d\'important à nettoyer.' : 'Coche ce que tu veux garder, puis Nettoyer. Jamais tes documents.'; return; } } };

// ---- Réseau : le ping en grand, mesuré tout de suite
const res1 = P.reseau; P.reseau = async function () { await res1.apply(this, arguments); const pg = document.getElementById('page'); if (!pg || PAGE !== 'reseau') return;
  const tp = pg.querySelector(':scope > .top'); if (!tp) return; tp.insertAdjacentHTML('afterend', '<div class="bigh"><small>PING</small><b id="hpg">…</b><span id="hpv">Mesure en cours</span><button class="b2" id="hrt">Retester</button></div>');
  const mesure = async () => { const h = document.getElementById('hpg'), v = document.getElementById('hpv'); if (!h) return; h.textContent = '…'; v.textContent = 'Mesure en cours'; let m = null; try { m = await api('ping'); } catch {} if (!document.getElementById('hpg')) return;
    if (typeof m !== 'number') { h.textContent = '—'; v.textContent = 'Pas de réponse : vérifie ta connexion.'; return; } m = Math.round(m); h.textContent = m + ' ms'; h.style.color = m <= 40 ? '#6ee7a0' : m <= 80 ? '#ffb86b' : '#ff7a7a'; v.textContent = m <= 20 ? 'Excellent pour jouer.' : m <= 40 ? 'Très bon.' : m <= 80 ? 'Correct.' : 'Élevé : essaie un câble ou un autre DNS plus bas.'; };
  const bt = document.getElementById('hrt'); if (bt) bt.onclick = mesure; mesure(); };


// ---- Mise à jour : écran V2 avec vraie progression (téléchargement, installation, redémarrage)
window.majLance = async () => {
  const old = document.getElementById('majov'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'majov';
  d.innerHTML = `<div class="mjbg"></div><div class="mj"><div class="mjav"><img src="avatar.jpg" alt=""></div><h2>VB OPTI se met à jour</h2><p class="mjs" id="mjs">Préparation…</p>
    <div class="mjb"><i id="mjf" class="ind"></i></div><div class="mjp"><span id="mjt">—</span><span id="mjn"></span></div>
    <ol class="mjst"><li id="e1" class="on">Téléchargement</li><li id="e2">Installation</li><li id="e3">Redémarrage</li></ol>
    <p class="mjh">Ne ferme rien. VB OPTI se rouvre tout seul, tes réglages sont gardés.</p></div>`;
  document.body.appendChild(d);
  const set = (n, txt) => { ['e1', 'e2', 'e3'].forEach((id, i) => { const e = document.getElementById(id); if (e) { e.classList.toggle('on', i + 1 === n); e.classList.toggle('ok', i + 1 < n); } }); const s = document.getElementById('mjs'); if (s) s.textContent = txt; };
  try { window.vb.onDl && window.vb.onDl(m => { const f = document.getElementById('mjf'); if (!f) return;
    if (m.total > 0) { const p = Math.min(100, Math.round(m.recu / m.total * 100)); f.classList.remove('ind'); f.style.width = p + '%'; document.getElementById('mjt').textContent = p + ' %'; document.getElementById('mjn').textContent = (m.recu / 1048576).toFixed(0) + ' / ' + (m.total / 1048576).toFixed(0) + ' Mo';
      if (p >= 100) { set(2, 'Installation…'); f.classList.add('ind'); f.style.width = ''; document.getElementById('mjt').textContent = ''; document.getElementById('mjn').textContent = ''; setTimeout(() => set(3, 'Redémarrage…'), 9000); } else set(1, 'Téléchargement de la nouvelle version…'); } }); } catch {}
  set(1, 'Téléchargement de la nouvelle version…');
  const x = await window.vb.api('majInstaller'); if (!x.ok) d.remove(); return x;
};

// ---- Windows et Latence : explications repliées, seul l'essentiel reste visible
const lat0 = P.lat; P.lat = async function () { await lat0.apply(this, arguments); const pg = document.getElementById('page'); if (!pg || PAGE !== 'lat') return;
  pg.querySelectorAll('li').forEach(li => { const m = li.firstChild && li.firstChild.nodeType === 3 && li.firstChild.textContent.match(/^\s*([O○◯✔✓●])\s/); if (m) { li.firstChild.textContent = li.firstChild.textContent.replace(/^\s*[O○◯✔✓●]\s/, ''); li.classList.add('dl'); li.insertAdjacentHTML('afterbegin', '<i class="dot ' + ("O○◯".includes(m[1]) ? '' : 'ok') + '"></i>'); } else { const b = li.querySelector('b,strong'); } });
  const c = pg.querySelectorAll('.card'); if (c[0]) { const p0 = c[0].querySelector('p.mut'); if (p0) p0.style.display = 'none'; } if (c[1]) { const d = document.createElement('details'); d.className = 'card nofold dt'; d.innerHTML = '<summary>À régler une fois à la main (le plus gros gain restant)</summary>' + c[1].innerHTML.replace(/^\s*<b>[^<]*<\/b>/, ''); c[1].replaceWith(d); } };
const smart0 = P.smart; P.smart = async function () { await smart0.apply(this, arguments); const pg = document.getElementById('page'); if (!pg || PAGE !== 'smart') return;
  pg.querySelectorAll('.set').forEach(r => { const p = r.querySelector('p'); if (p) { r.title = p.textContent; } });
  const tp = pg.querySelector('.top'); (tp || pg).insertAdjacentHTML(tp ? 'afterend' : 'afterbegin', '<div class="reco"><div><b>Recommandé</b><span>Applique tous les bons réglages en un clic (réversible).</span></div><button class="b1" id="v2rec">Appliquer le recommandé</button></div>');
  document.getElementById('v2rec').onclick = () => { go('dash'); setTimeout(() => { const b = document.getElementById('v2opt'); if (b) b.click(); }, 500); }; };
if (typeof PAGE !== 'undefined' && PAGE === 'dash') go('dash'); // si l'ancien accueil s'est affiché avant le chargement de la V2
} catch (e) { try { window.vb.api('jsErreur', 'v2 : ' + ((e && e.stack) || e)); } catch {} } })();

// ---- Preuve : latence système (mesure avant/après) + MSI de la carte graphique
const preuve1 = P.preuve; P.preuve = async function () { await preuve1.apply(this, arguments); const pg = document.getElementById('page'); if (!pg || PAGE !== 'preuve') return;
  const carte = document.createElement('div'); carte.className = 'card nofold'; carte.id = 'latc'; pg.appendChild(carte);
  const ligne = x => `<div class="pj"><b>${new Date(x.t).toLocaleString('fr-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b><span>médiane ${x.p50} ms · 99 % ${x.p99} ms · pire ${x.max} ms · ${x.pics} pic${x.pics > 1 ? 's' : ''} &gt; 2 ms${x.jeu ? ' · pendant un jeu' : ''}</span></div>`;
  const dessiner = async () => { const [H, M, MP] = await Promise.all([api('latSysHist').catch(() => []), api('msiEtat').catch(() => []), api('mpoEtat').catch(() => null)]); if (PAGE !== 'preuve' || !document.getElementById('latc')) return;
    const a = H[H.length - 2], b = H[H.length - 1], dif = a && b ? (b.p99 - a.p99) : null;
    carte.innerHTML = `<b>Latence système</b><p class="mut">Mesure pendant 8 secondes de combien Windows réveille un programme en retard (gigue du planificateur). C'est un indicateur proche de ce que ressent un jeu, mais ce n'est <b>pas</b> la mesure DPC d'un pilote (qui demande un outil dédié comme LatencyMon). Mesure avant puis après un réglage : seule la différence compte. Ferme les jeux et applis lourdes pour comparer.</p>
      <div class="jb"><button class="b1" id="lmes">Mesurer maintenant (8 s)</button></div>
      ${dif !== null ? `<p class="mut" style="margin-top:10px">Dernière mesure vs précédente : <b>${dif > 0.05 ? 'plus de gigue (+' + dif.toFixed(2) + ' ms)' : dif < -0.05 ? 'moins de gigue (' + dif.toFixed(2) + ' ms)' : 'pas de différence nette (dans la marge de mesure)'}</b>.</p>` : ''}
      <div style="margin-top:8px">${H.slice(-6).reverse().map(ligne).join('') || '<p class="mut">Aucune mesure pour le moment.</p>'}</div>
      <hr style="border:0;border-top:1px solid #1c1c24;margin:16px 0"><b>Interruptions de la carte graphique (MSI)</b>
      <p class="mut">Le mode MSI laisse la carte prévenir le processeur par un message direct, avec moins de latence. Beaucoup de cartes AMD l'ont déjà : dans ce cas il n'y a rien à faire. Un redémarrage de Windows est nécessaire après un changement, et la valeur d'origine est sauvegardée pour pouvoir la remettre.</p>
      ${M.length ? M.map((g, i) => `<div class="pj"><b>${E(g.nom)}</b><span>${g.msi === 1 ? 'MSI déjà actif' : g.msi === 0 ? 'MSI désactivé' : 'Pas de réglage MSI (Windows décide)'} ${g.msi === 1 ? '' : `<button class="b2" data-msi="${i}" data-on="1">Activer MSI</button>`} <button class="b2" data-msi="${i}" data-on="0">Remettre l'origine</button></span></div>`).join('') : '<p class="mut">Carte graphique PCI non trouvée.</p>'}
      <hr style="border:0;border-top:1px solid #1c1c24;margin:16px 0"><b>Affichage : MPO (Multi-Plane Overlay)</b>
      <p class="mut">Le MPO est une fonction d'affichage de Windows qui, sur certains PC, cause des saccades ou des écrans noirs. Le couper est conseillé par AMD et NVIDIA dans ces cas-là. Si tu n'as pas ces soucis, tu peux le laisser comme il est : le gain n'est pas garanti, mesure avec la latence ci-dessus. Redémarrage de Windows nécessaire, et tu peux tout remettre ici.</p>
      ${MP ? `<div class="pj"><b>MPO</b><span>${MP.desactive ? 'Désactivé' : 'Activé (réglage Windows normal)'} ${MP.desactive ? '' : '<button class="b2" id="mpoOff">Désactiver le MPO</button>'} ${MP.desactive || MP.modifie ? '<button class="b2" id="mpoOn">Remettre l\'origine</button>' : ''}</span></div>` : ''}`;
    const mo = document.getElementById('mpoOff'), mn = document.getElementById('mpoOn');
    if (mo) mo.onclick = async () => { if (!await modal('Désactiver le MPO', '<p>Ça modifie une clé de registre de Windows (affichage). La valeur d\'origine est sauvegardée. Il faut redémarrer Windows ensuite. Si l\'écran pose problème, reviens ici et clique « Remettre l\'origine ».</p>', 'Désactiver')) return; const r = await api('mpoSet', { off: true }).catch(e => ({ ok: false, t: String(e) })); ok(r.t || 'Fait'); dessiner(); };
    if (mn) mn.onclick = async () => { const r = await api('mpoSet', { off: false }).catch(e => ({ ok: false, t: String(e) })); ok(r.t || 'Fait'); dessiner(); };
    const lm = document.getElementById('lmes'); if (lm) lm.onclick = async () => { lm.disabled = true; lm.textContent = 'Mesure en cours…'; const r = await api('latSys').catch(() => null); if (r && r.ok) ok('Mesure terminée : 99 % des réveils sous ' + r.r.p99 + ' ms'); else ok((r && r.t) || 'Mesure impossible'); dessiner(); };
    carte.querySelectorAll('[data-msi]').forEach(bt => bt.onclick = async () => { const g = M[+bt.dataset.msi], on = bt.dataset.on === '1';
      if (on && !await modal('Activer MSI', '<p>Ça modifie le registre de Windows pour <b>' + E(g.nom) + '</b>. La valeur d\'origine est sauvegardée. Après un redémarrage de Windows, tu peux mesurer la latence avant/après ici. Si l\'écran pose problème, « Remettre l\'origine » puis redémarre.</p>', 'Activer')) return;
      const r = await api('msiSet', { id: g.id, on }).catch(e => ({ ok: false, t: String(e) })); ok(r.t || (r.ok ? 'Fait' : 'Échec')); dessiner(); }); };
  dessiner(); };

// ---- Vitesse et mémoire : pages préchauffées en arrière-plan, contenu libéré quand la fenêtre reste cachée
{ const SIM = () => document.documentElement.classList.contains('enjeu');
  const chauffe = () => { if (document.hidden || SIM()) return; for (const n of ['etat', 'jeuxInfo', 'parties', 'gouvEtat', 'fpsGet', 'materiel', 'infos', 'programmes', 'demarrageListe', 'boite']) { try { api(n).catch(() => {}); } catch {} } };
  setTimeout(chauffe, 2500); setInterval(chauffe, 240000); // le cache vit 5 min : on le garde chaud, donc les pages s'ouvrent instantanément
  let t = null, vide = false;
  document.addEventListener('visibilitychange', () => { clearTimeout(t);
    if (document.hidden) t = setTimeout(() => { try { for (const k in CACHE) delete CACHE[k]; const pg = document.getElementById('page'); if (pg) pg.innerHTML = ''; vide = true; } catch {} }, 60000);
    else if (vide) { vide = false; try { go(PAGE); } catch {} setTimeout(chauffe, 800); } }); }
