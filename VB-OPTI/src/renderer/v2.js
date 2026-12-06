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
const MOTS = { lat: 'ping minuteur latence souris', opti: 'gouverneur calmer programmes processeur strict', smart: 'windows réglages alimentation hags nagle', jeux: 'jouer jeux fortnite fivem valorant gta', preuve: 'preuve parties avant après fps', temp: 'nettoyage fichiers temporaires', reseau: 'réseau ping dns', vent: 'ventilateurs températures', radeon: 'pilote graphique gpu amd', demarrage: 'démarrage programmes' };
function recherche() {
  ferme(); const o = document.createElement('div'); o.id = 'kb';
  const tout = [...DOCK.filter(x => x !== '|' && x[0] !== 'plus').map(x => [x[0], x[1]]), ['fps', 'FPS boost'], ['analyse', 'Après la partie'], ['scan', 'Analyse du PC'], ['jeux', 'Mes jeux (détails)'], ...LIEN().flatMap(g => g.it.map(n => [n[0], n[1]])), ['dashFull', 'Tableau de bord complet'], ['__rst', 'Tout remettre comme avant'], ['__opt', 'Optimiser mon PC']];
  o.innerHTML = '<div><input placeholder="Chercher un réglage, une page…" autofocus><ul></ul></div>';
  const inp = o.querySelector('input'), ul = o.querySelector('ul'); let sel = 0, liste = [];
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const maj = () => { const q = norm(inp.value.trim()); liste = tout.filter(x => !q || norm(x[1] + ' ' + (MOTS[x[0]] || '')).includes(q)).slice(0, 9); sel = Math.min(sel, Math.max(liste.length - 1, 0));
    ul.innerHTML = liste.map((x, i) => `<li class="${i === sel ? 's' : ''}" data-i="${i}">${E(x[1])}<small>${x[0].startsWith('__') ? 'action' : 'page'}</small></li>`).join('') || '<li><small>Rien trouvé</small></li>'; };
  const va = x => { ferme(); if (x[0] === '__rst') { plus(); const a = document.querySelector('#pl [data-x=rst]'); if (a) a.click(); } else if (x[0] === '__opt') { go('dash'); setTimeout(() => { const b = $('#v2opt'); if (b) b.click(); }, 400); } else go(x[0]); };
  inp.oninput = () => { sel = 0; maj(); };
  inp.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, liste.length - 1); maj(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); maj(); e.preventDefault(); } else if (e.key === 'Enter' && liste[sel]) va(liste[sel]); else if (e.key === 'Escape') ferme(); };
  ul.onclick = e => { const l = e.target.closest('li[data-i]'); if (l) va(liste[Number(l.dataset.i)]); };
  o.onclick = e => { if (e.target === o) ferme(); };
  document.body.appendChild(o); maj(); inp.focus();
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
    <p class="mut" style="margin:-6px 4px 18px">Pour voir le avant/après : joue une partie avec OPTI JEUX activé et une autre sans (désactive-le dans la page OPTI JEUX), avec le suivi des parties activé. Les FPS sont mesurés par VB OPTI pendant la partie.</p>`; }
  $('#page').innerHTML = head('Preuve', 'Preuve', 'Ce que VB OPTI a vraiment fait pendant tes parties.') + bloc + `
  <div class="card nofold"><b>Tes dernières parties</b>${pa.length ? pa.map(x => `<div class="pj"><b>${E(x.jeu)}</b><span>${new Date(x.debut).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })} · ${dur(x)}</span><span>${x.fps ? Math.round(x.fps) + ' FPS · low ' + Math.round(x.low) : 'FPS non mesurés'}</span><span>${x.gouv ? 'OPTI JEUX actif' + (x.calmes ? ' · ' + x.calmes + ' calmé(s)' : '') : 'sans OPTI JEUX'}</span></div>`).join('') : '<p class="mut">Pas encore de partie suivie. Active le suivi dans FPS boost puis lance un jeu.</p>'}</div>`;
};

// ---- Jouer : une carte par jeu, un bouton pour lancer optimisé
P.jouer = async () => {
  const [L, pa] = await Promise.all([api('jeuxInfo').catch(() => []), api('parties').catch(() => [])]);
  const tri = L.filter(g => g.detecte || g.base).sort((a, b) => (b.enCours - a.enCours) || (b.detecte - a.detecte)), der = n => pa.filter(x => x.jeu === n).pop();
  const dur = x => { const m = Math.max(1, Math.round((x.fin - x.debut) / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'; };
  $('#page').innerHTML = head('Jouer', 'Jouer', 'Choisis ton jeu.') + `<div class="jg">` + tri.map(g => { const n = g.nom, d = der(n), [c1, c2] = (typeof GCOL !== 'undefined' && GCOL[n]) || ['#8c7dff', '#1c1740'];
    return `<div class="jc ${g.detecte ? '' : 'off'}" style="--c1:${c1};--c2:${c2}"><div><h3>${E(n)}</h3><span>${g.enCours ? '● En cours de jeu' : g.detecte ? (d ? 'Dernière partie : ' + new Date(d.debut).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }) + ' · ' + dur(d) + (d.fps ? ' · ' + Math.round(d.fps) + ' FPS' : '') : 'Détecté sur ce PC') : 'Non détecté'}</span></div>
      <div class="jb">${g.detecte && g.lancer ? `<button class="b1" data-l="${E(n)}">▶ Lancer</button>` : ''}${g.detecte ? `<button class="b2" data-b="${E(n)}">Réglages</button>` : ''}</div></div>`; }).join('') + `</div>
  <p class="mut" style="margin:18px 4px"><a class="lk" id="jt">Tous les jeux et ajouter un jeu</a></p>`;
  $('#jt').onclick = () => go('jeux');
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
  const jeuN = g.actif ? (g.jeu || 'ta partie') : (g.dern && g.dern.jeu) || '', dur = g.dern && g.dern.debut && g.dern.fin ? Math.max(1, Math.round((g.dern.fin - g.dern.debut) / 60000)) : 0;
  const sub = liste.length ? 'Ce qui a été calmé pendant ta partie' + (jeuN ? ' de ' + E2(jeuN) : '') + '.' : g.on ? 'Se lance tout seul avec ton jeu. Rien à régler.' : 'Active OPTI JEUX ci-dessous.';
  const fant = ['Navigateur', 'Synchronisation', 'Mise à jour Windows', 'Discord'];
  $('#page').innerHTML = `  <div class="ojhd"><h1>OPTI JEUX</h1><p>${sub}</p></div>
  <section class="ojc"><div class="ojl">${liste.length ? 'Calmé pendant la partie' + (dur ? ' · ' + dur + ' min' : '') : 'Aperçu'}${g.gain ? `<b>~${g.gain} % de CPU rendu au jeu</b>` : ''}</div>
    ${liste.length ? liste.map(x => `<div class="lane"><span>${E2(x.n)}</span><div class="bar2"><i style="width:${Math.max(6, Math.round((x.r === 'disque' ? x.mb : x.cpu) / mx * 100))}%"></i></div><em>${x.r === 'disque' ? x.mb + ' Mo/s' : x.cpu + ' % CPU'}</em></div>`).join('')
    : fant.map(n => `<div class="lane ghost"><span>${n}</span><div class="bar2"></div><em></em></div>`).join('') + '<p class="mut" style="margin:14px 0 0">' + (g.dern ? 'Rien n\'a eu besoin d\'être calmé pendant la dernière partie.' : 'Après ta première partie, les programmes calmés apparaissent ici.') + '</p>'}</section>
  <div class="ojg2"><div class="card nofold"><small class="mut">RÉGLAGES</small>
    <label class="sw2"><span>OPTI JEUX</span><input type="checkbox" id="og" ${g.on ? 'checked' : ''}></label>
    <label class="sw2"><span>Mode strict</span><input type="checkbox" id="os" ${g.strict ? 'checked' : ''}></label>
    <label class="sw2"><span>Mesurer mes FPS</span><input type="checkbox" id="osv" ${g.suivi ? 'checked' : ''}></label></div>
  <div class="card nofold"><small class="mut">JAMAIS TOUCHÉS</small><div class="chs">${(g.garde || []).map(x => `<span class="ch2">${E2(x)} <a data-rm="${E2(x)}">✕</a></span>`).join('')}<input type="text" id="gnom" placeholder="+ ajouter (ex : Spotify)"></div></div></div>
  <details class="card nofold dt"><summary>Réglages avancés${nbSj ? ' · ' + nbSj + ' jeu(x) en strict' : ''}</summary>
    <small class="mut">STRICT SEULEMENT POUR</small>
    <div class="chs">${(g.jeux || []).map(n => `<label class="ch2 ${(g.strictJeu || {})[n] ? 'on' : ''}"><input type="checkbox" data-sj="${E2(n)}" ${(g.strictJeu || {})[n] ? 'checked' : ''} hidden>${E2(n)}</label>`).join('')}</div>
    <p class="mut" style="margin-top:16px">Normal : calme dès 7 % de CPU ou 20 Mo/s de disque. Strict : dès 3 % ou 8 Mo/s. Rien n'est fermé, tout est remis à la fin. Windows, VB OPTI, les anti-triche, OBS, Steam/Epic et le jeu ne sont jamais touchés.</p></details>`;
  const sv = async (o, m) => { await api('fpsSet', o); ok(m); go('opti'); };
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
