// Pages supplémentaires (chargé après app.js)
const head = (s, t, d) => `<div class="top"><div><h1 title="${String(d || '').replace(/"/g, '&quot;')}">${t}</h1></div></div>`; // titre seul : la description s'affiche au survol
const ok = (t) => modal('Information', `<p>${t}</p>`, 'OK', '');
const dur = ms => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}h ${m % 60}min`; };
const POWER = [['', 'Ne pas changer'], ['perf', 'Performances élevées'], ['ultime', 'Performances ultimes']];

P.demarrage = async () => {
  const l = await api('demarrageListe');
  $('#page').innerHTML = head('OPTIMISATION', 'Démarrage', "Programmes lancés avec Windows. Désactiver n'est pas désinstaller : tu peux réactiver à tout moment.") +
    (l.map((x, i) => `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><b>${E(x.n)} <small class="mut">${x.h === 'HKLM' ? 'tous les utilisateurs' : 'utilisateur'}</small></b><label><input type="checkbox" data-i="${i}" ${x.on ? 'checked' : ''}> Activé</label></div></div>`).join('') || '<div class="card mut">Aucun programme trouvé.</div>');
  document.querySelectorAll('#page [data-i]').forEach(c => c.onchange = async () => { const x = l[c.dataset.i]; const r = await api('demarrageSet', { h: x.h, n: x.n, on: c.checked }); if (r !== true) { c.checked = !c.checked; ok(typeof r === 'string' ? r : 'Modification impossible.'); } });
};
P.cpu = async () => {
  const l = await api('processus');
  $('#page').innerHTML = head('OPTIMISATION', 'CPU — priorité des processus', "Les 30 programmes les plus gourmands en RAM. La priorité revient à la normale quand le programme se ferme.") +
    `<div class="card"><table style="width:100%;text-align:left">${l.map((x, i) => `<tr><td>${E(x.n)}</td><td class="mut">${x.mb} Mo</td><td><select data-i="${i}">${['Normal', 'High', 'RealTime'].map(v => `<option value="${v}" ${x.p === v ? 'selected' : ''}>${{ Normal: 'Normale', High: 'Haute', RealTime: 'Temps réel' }[v]}</option>`).join('')}${['Normal', 'High', 'RealTime'].includes(x.p) ? '' : `<option selected disabled>${E(x.p || 'protégé')}</option>`}</select></td></tr>`).join('')}</table></div>`;
  document.querySelectorAll('select[data-i]').forEach(s => s.onchange = async () => {
    const x = l[s.dataset.i];
    if (s.value === 'RealTime' && !await modal('Attention', '<p>« Temps réel » peut figer ton PC. À éviter sauf si tu sais ce que tu fais.</p>', 'Continuer')) return go('cpu');
    if (!await api('priorite_proc', { id: x.id, niveau: s.value })) { ok('Refusé par Windows (processus protégé).'); go('cpu'); }
  });
};
P.fps = async () => {
  const c = await api('fpsGet');
  $('#page').innerHTML = head('OPTIMISATION', 'FPS boost', "Quand un jeu démarre : fermeture des applis choisies, priorité haute, profil du jeu. À sa fermeture : applis relancées et plan d'alimentation remis.") +
    `<div class="card"><label><input type="checkbox" id="fa" ${c.actif ? 'checked' : ''}> <b>Activer le FPS boost automatique</b></label><p class="mut">VB OPTI doit rester ouvert. Désactivé = aucune action en arrière-plan.</p><div class="al">⚠ Les applis cochées sont fermées de force : le travail non enregistré dedans sera perdu.</div>
    <b>Applications à fermer</b><p>${c.apps.map(a => `<label class="ck" style="display:inline-flex;margin:3px"><span><input type="checkbox" data-a="${a}" ${c.ferme.includes(a) ? 'checked' : ''}> ${a}</span></label>`).join('')}</p><button class="b1" id="sv">Enregistrer</button></div>`;
  $('#sv').onclick = async () => { await api('fpsSet', { actif: $('#fa').checked, ferme: [...document.querySelectorAll('#page [data-a]:checked')].map(e => e.dataset.a) }); ok('Enregistré.'); };
};
P.profils = async () => {
  const [c, IC] = await Promise.all([api('fpsGet'), iconesVite()]);
  $('#page').innerHTML = head('OPTIMISATION', 'Profils par jeu', "Réglages appliqués automatiquement au lancement du jeu (nécessite « FPS boost automatique » activé).") +
    c.jeux.map(j => { const p = c.profils[j] || { power: '', fermer: true }; return `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><b>${IC[j] ? `<img class="gci" src="${IC[j]}" alt="">` : ''}${j}</b><span><select data-p="${j}">${POWER.map(o => `<option value="${o[0]}" ${p.power === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select> <label><input type="checkbox" data-f="${j}" ${p.fermer !== false ? 'checked' : ''}> Fermer les applis</label></span></div></div>`; }).join('') + `<button class="b1" id="sv">Enregistrer</button>`;
  $('#sv').onclick = async () => { const o = {}; c.jeux.forEach(j => o[j] = { power: document.querySelector(`[data-p="${j}"]`).value, fermer: document.querySelector(`[data-f="${j}"]`).checked }); await api('fpsSet', { profils: o }); ok('Profils enregistrés.'); };
};
P.parties = async () => {
  const [c, p, se] = await Promise.all([api('fpsGet'), api('parties'), api('suiviEtat')]);
  $('#page').innerHTML = head('SURVEILLANCE', 'Mes parties', 'Durée de tes sessions de jeu. Enregistré uniquement sur ce PC.') +
    `<div class="card"><b>${se.cur ? '● En cours : ' + E(se.cur.jeu) + ' depuis ' + dur(Date.now() - se.cur.debut) : '○ Aucun jeu détecté en ce moment'}</b><p class="mut">Jeux surveillés : ${se.surveilles.map(E).join(', ')}.${se.actif ? '' : ' Coche la case ci-dessous pour enregistrer tes parties.'} La partie est enregistrée à la fermeture du jeu (ou automatiquement si VB OPTI est fermé).</p></div>` +
    `<div class="card"><label><input type="checkbox" id="su" ${c.suivi ? 'checked' : ''}> <b>Activer le suivi des parties</b></label><p class="mut">VB OPTI doit rester ouvert pour détecter les jeux.</p></div>
    <div class="card"><ul>${[...p].reverse().map(x => `<li>${E(x.jeu)} — ${new Date(x.debut).toLocaleString('fr-BE')} — <b>${dur(x.fin - x.debut)}</b></li>`).join('') || '<li class="mut">Aucune partie enregistrée.</li>'}</ul></div>`;
  $('#su').onchange = e => api('fpsSet', { suivi: e.target.checked }).then(() => go('parties'));
};
P.sante = async () => {
  const draw = async () => { if (document.hidden && $('#sa') && $('#sa').innerHTML) return; const h = await api('sante'); if (!$('#sa')) return;
    $('#sa').innerHTML = `<div class="g2b"><div class="card"><b>CPU</b><h1>${h.cpu} %</h1></div><div class="card"><b>RAM</b><h1>${h.ram} %</h1></div><div class="card"><b>Température CPU</b><h1>${h.temp ? h.temp + ' °C' : 'n/d'}</h1>${h.temp ? '' : '<p class="mut">Non lisible sur ce PC (limite de Windows pour beaucoup de CPU AMD). Utilise HWiNFO ou le BIOS.</p>'}</div><div class="card"><b>Allumé depuis</b><h1>${Math.floor(h.uptime / 3600)} h</h1></div></div>
    <div class="card"><b>Disques</b>${h.disques.map(d => `<p>${E(d.n)} — ${d.libre} % libre sur ${(d.tot / 1e9).toFixed(0)} Go</p>`).join('')}</div>`; };
  $('#page').innerHTML = head('SURVEILLANCE', 'Santé du PC', 'Mise à jour toutes les 3 secondes.') + '<div id="sa"></div>'; await draw(); timer = setInterval(draw, 3000);
};
P.freeze = async () => {
  const [c, f, et] = await Promise.all([api('fpsGet'), api('freezes'), api('freezesEtat').catch(() => ({}))]);
  const h = f.filter(x => x.t > Date.now() - 3600e3), max = h.reduce((a, x) => Math.max(a, x.ms), 0);
  const sus = {}; h.forEach(x => { if (x.top) { const o = sus[x.top] || (sus[x.top] = { n: 0, cpu: 0 }); o.n++; o.cpu += x.cpu || 0; } });
  const top = Object.entries(sus).sort((a, b) => b[1].n - a[1].n).slice(0, 3);
  const cpuM = h.length ? Math.round(h.reduce((a, x) => a + (x.cpu || 0), 0) / h.length) : 0, ramM = h.length ? Math.round(h.reduce((a, x) => a + (x.ram || 0), 0) / h.length) : 0;
  // cause probable de chaque blocage (même ordre de priorité que ce qu'un PC fait réellement : disque et mémoire d'abord, puis processeur et carte graphique)
  const cause = x => x.disk >= 90 ? 'disque' : x.ram >= 92 ? 'memoire' : x.cpu >= 90 ? 'processeur' : x.gpu >= 97 ? 'gpu' : (x.disk != null || x.gpu != null || x.cpu != null) ? 'pilote' : '';
  const NC = { disque: 'Disque saturé', memoire: 'Mémoire pleine', processeur: 'Processeur saturé', gpu: 'Carte graphique saturée', pilote: 'Rien de saturé (pilote, BIOS, économie d\'énergie)' };
  const cc = {}; h.forEach(x => { const k = cause(x); if (k) cc[k] = (cc[k] || 0) + 1; });
  const causes = Object.entries(cc).sort((a, b) => b[1] - a[1]);
  const dsk = {}; h.forEach(x => { if (x.disk >= 90 && x.dtop) dsk[x.dtop] = (dsk[x.dtop] || 0) + 1; });
  const dtop = Object.entries(dsk).sort((a, b) => b[1] - a[1])[0];
  const CONS = {
    disque: 'Le disque est saturé pendant des blocages' + (dtop ? ' (surtout à cause de ' + dtop[0] + ')' : '') + ' : mets le jeu sur un SSD, ferme les téléchargements et mises à jour en fond, et vérifie la page Santé du PC.',
    memoire: 'La mémoire est presque pleine : ferme des programmes, baisse les textures du jeu ou augmente le fichier d\'échange Windows.',
    processeur: 'Le processeur est saturé pendant les blocages : ferme les applications en fond (navigateur, Discord, lanceurs) ou active FPS Boost.',
    gpu: 'La carte graphique est à fond pendant les blocages : baisse les graphismes du jeu (ombres, résolution) et vérifie ses températures.',
    pilote: "Rien n'est saturé pendant ces blocages : la cause est plutôt un pilote (carte graphique, réseau), un réglage du BIOS (fTPM) ou l'économie d'énergie. Vérifie la page BIOS, le mode d'alimentation Windows et mets les pilotes à jour."};
  const conseils = !h.length ? [] : causes.slice(0, 2).map(([k]) => CONS[k]).filter(Boolean);
  $('#page').innerHTML = head('SURVEILLANCE', 'Micro-freezes', "Repère les blocages de tout le PC de plus de 40 ms (disque, mémoire, processeur, carte graphique ou pilote), même pendant un jeu, et indique la cause probable et qui travaillait à ce moment-là. Indicatif : ça ne mesure pas les FPS.") +
    `<div class="card"><label><input type="checkbox" id="fz" ${c.freeze ? 'checked' : ''}> <b>Activer la détection</b></label>
      <p class="mut">${!c.freeze ? 'Désactivée.' : et && et.natif ? '✔ Détecteur actif (noyau natif) : surveille en continu, sans toucher à tes jeux.' : 'Détecteur de base (blocages de plus de 0,7 s). Le noyau natif n\'est pas actif : mise à jour ou réinstallation de VB OPTI recommandée.'}</p></div>
    ${h.length ? `<div class="card"><b>Dernière heure : ${h.length} blocage${h.length > 1 ? 's' : ''}, le plus long ${Math.round(max)} ms</b>
      ${top.length ? `<ul>${top.map(([n, o]) => `<li><b>${E(n)}</b> travaillait lors de ${o.n} blocage${o.n > 1 ? 's' : ''} <small class="mut">(processeur à ${Math.round(o.cpu / o.n)} % en moyenne)</small></li>`).join('')}</ul>` : ''}
      ${causes.length ? `<p><b>Causes probables :</b> ${causes.map(([k, n]) => `${E(NC[k])} <small class="mut">(${n})</small>`).join(' · ')}</p>` : ''}
      ${conseils.map(t => `<p class="mut">→ ${E(t)}</p>`).join('')}</div>` : ''}
    <div class="card"><b>Tout optimiser en un clic</b><p class="mut">Applique tous les réglages Windows recommandés pour le jeu (mode jeu, priorité, minuteur, effets visuels…). Un point de restauration est créé et tout reste réversible via l'Historique.</p><div class="row" style="justify-content:flex-start"><button class="b1" id="fo">Tout optimiser</button></div></div>
    <div class="card"><ul>${[...f].reverse().slice(0, 60).map(x => `<li>${new Date(x.t).toLocaleTimeString('fr-BE')} — blocage de <b>${Math.round(x.ms)} ms</b>${x.cpu != null ? ` <small class="mut">· processeur ${x.cpu} % · mémoire ${x.ram} %${x.disk >= 0 ? ' · disque ' + x.disk + ' %' : ''}${x.gpu >= 0 ? ' · carte graphique ' + x.gpu + ' %' : ''}${x.top ? ' · ' + E(x.top) : ''}${cause(x) ? ' · <b>' + E(NC[cause(x)].split(' (')[0]) + '</b>' : ''}${x.jeu ? ' · en jeu : ' + E(x.jeu) : ''}</small>` : ''}</li>`).join('') || '<li class="mut">Aucun blocage détecté.</li>'}</ul></div>`;
  $('#fz').onchange = async e => { await api('fpsSet', { freeze: e.target.checked }); setTimeout(() => go('freeze'), 600); };
  $('#fo').onclick = async () => {
    const pl = await api('plan'); if (!pl.length) return modal('Déjà optimisé', '<p>Aucun changement nécessaire côté Windows. Si ça freeze encore, regarde les conseils ci-dessus ou la page BIOS.</p>', 'OK', '');
    if (!await modal('Voici ce qui va être modifié', `<ul>${pl.map(x => `<li>${OPT[x.k].t} : ${lib(x.k, x.de)} → <b>${lib(x.k, x.a)}</b></li>`).join('')}</ul><p class="mut">Un point de restauration Windows sera créé. Tout est réversible via « Historique ».</p>`, 'Appliquer')) return;
    const r = await api('optimiser'); await modal('Terminé', `<p>${r.simu ? 'Simulation : ' + r.n + ' réglage(s) auraient été appliqués.' : r.n + ' réglage(s) appliqué(s) et vérifié(s).'}${bad(r)}</p><p class="mut">Redémarre ton PC pour que tout soit pris en compte, puis rejoue et reviens voir cette page.</p>`, 'OK', ''); go('freeze'); };
};
P.reseau = async () => {
  const d = await api('dnsEtat');
  $('#page').innerHTML = head('OPTIMISATION', 'Réseau', "DNS plus rapide (réversible) et test de ping. Réglages TCP non proposés : gain négligeable.") +
    `<div class="card"><button class="b1" id="pg">Tester le ping (1.1.1.1)</button> <b id="pr"></b></div>
    <div class="card"><b>DNS actuel</b><ul>${d.map(x => `<li>${E(x.a)} : ${E(x.d) || 'automatique'}</li>`).join('')}</ul><button class="b2" id="bn">Comparer les DNS</button> <span id="bo"></span>
    <div class="row" style="justify-content:flex-start;flex-wrap:wrap"><button class="b2" data-d="cloudflare">Cloudflare</button><button class="b2" data-d="google">Google</button><button class="b2" data-d="quad9">Quad9</button><button class="b2" data-d="defaut">Remettre automatique</button></div></div>`;
  $('#pg').onclick = async () => { $('#pr').textContent = '…'; const m = await api('ping'); $('#pr').textContent = m == null ? 'Échec' : Math.round(m) + ' ms'; };
  $('#bn').onclick = async () => { $('#bo').textContent = 'Test en cours…'; const r = await api('dnsBench'); $('#bo').textContent = Object.entries(r).map(([k, v]) => `${k} : ${v == null ? 'n/d' : v + ' ms'}`).join(' · '); };
  document.querySelectorAll('#page [data-d]').forEach(b => b.onclick = async () => { if (await modal('Changer de DNS', '<p>Le DNS de tes cartes réseau actives sera modifié (réversible avec « Remettre automatique »).</p>')) { await api('dnsSet', b.dataset.d); go('reseau'); } });
  $('#page').insertAdjacentHTML('beforeend', '<div class="card" id="cd"><b>Carte réseau</b><p class="mut">Vérification de l\'économie d\'énergie de ta carte (cause fréquente de coupures de quelques secondes, surtout avec les puces Realtek)…</p></div>');
  const cd = await api('carteEtat'); if (!$('#cd')) return;
  const cp = cd.problemes || [];
  $('#cd').innerHTML = '<b>Carte réseau</b>' + (!cd.cartes || !cd.cartes.length ? '<p class="mut">Aucune carte réseau physique active détectée.</p>' : !cp.length ? `<p>✔ ${cd.cartes.map(c => E(c.d)).join(', ')} : aucune économie d\'énergie qui risque de la faire décrocher.</p>` : `<p><b>${cp.map(c => E(c.d)).join(', ')}</b> peut se couper pour économiser l\'énergie${cp.some(c => c.adv.length) ? ' (' + E(cp.flatMap(c => c.adv).join(', ')) + ')' : ''}. C\'est une cause fréquente de coupures de quelques secondes en jeu.</p><div class="row" style="justify-content:flex-start"><button class="b1" id="cf">Corriger</button></div>`) + (cd.sauvegarde ? '<div class="row" style="justify-content:flex-start;margin-top:8px"><button class="b2" id="cr">Remettre comme avant</button></div>' : '');
  $('#page').insertAdjacentHTML('beforeend', '<div class="card" id="cj"><b>Latence en jeu (UDP)</b><p class="mut">Chargement…</p></div>');
  const rj = await api('reseauJeuEtat'); if (!$('#cj')) return;
  $('#cj').innerHTML = `<b>Latence en jeu (UDP)</b><p class="mut">Les jeux comme Fortnite, Valorant ou FiveM envoient leurs données en UDP. Ces deux réglages visent la régularité du ping, pas le débit. Gain modeste, réversible.</p>
    <label class="ck"><span><input type="checkbox" id="cl" ${rj.lat ? 'checked' : ''}> <b>Carte réseau en mode faible latence</b><small class="mut"> : modération des interruptions et contrôle de flux coupés. Un peu plus de travail pour le processeur. La connexion coupe 2 à 3 secondes.</small></span></label>
    <label class="ck"><span><input type="checkbox" id="cq" ${rj.qos ? 'checked' : ''}> <b>Trafic des jeux marqué prioritaire (QoS)</b><small class="mut"> : ne sert que si ta box en tient compte. Se remet à zéro au redémarrage du PC.</small></span></label>
    <p class="mut">Le plus gros gain de ping dans Fortnite : choisir la bonne région dans le jeu (Paramètres → Jeu → Région de matchmaking : Europe).</p>`;
  $('#cl').onchange = async e => { if (!await modal('Carte réseau', '<p>' + (e.target.checked ? 'La carte réseau va redémarrer (2 à 3 secondes sans connexion) avec la faible latence.' : 'Les réglages de la carte reviennent comme avant (2 à 3 secondes sans connexion).') + '</p>', 'OK')) { e.target.checked = !e.target.checked; return; } ok((await api('carteLatence', e.target.checked)) ? 'Fait.' : 'Rien n\'a pu être modifié.'); };
  $('#cq').onchange = async e => { await api('qosJeux', e.target.checked); ok(e.target.checked ? 'Priorité réseau activée pour tes jeux.' : 'Priorité réseau retirée.'); };
  if ($('#cf')) $('#cf').onclick = async () => { if (!await modal('Carte réseau', '<p>Désactive l\'économie d\'énergie de ta carte réseau. <b>La connexion coupe 2 à 3 secondes</b> le temps de la redémarrer. Réversible avec « Remettre comme avant ».</p>', 'Corriger')) return; ok((await api('carteCorriger')) ? 'Carte réseau corrigée.' : 'Rien n\'a pu être modifié.'); go('reseau'); };
  if ($('#cr')) $('#cr').onclick = async () => { ok((await api('carteRestaurer')) ? 'Réglages remis comme avant.' : 'Rien à remettre.'); go('reseau'); };
};
P.disque = async () => {
  $('#page').innerHTML = head('NETTOYAGE', 'Analyse disque', 'Taille de tes dossiers principaux (peut prendre un moment).') + '<div class="card" id="dl"></div>';
  const ks = await api('disqueDossiers'), R2 = []; let max = 1;
  for (const k of ks) { R2.push([k, await api('disqueTaille', k)]); max = Math.max(max, ...R2.map(x => x[1])); if (!$('#dl')) return;
    $('#dl').innerHTML = R2.map(([n, t]) => `<p>${E(n)} — <b>${t > 1e9 ? (t / 1e9).toFixed(1) + ' Go' : mo(t)}</b></p><div style="background:var(--ac);height:6px;border-radius:4px;width:${Math.max(2, t / max * 100)}%"></div>`).join(''); }
};
P.desinst = async () => {
  $('#page').innerHTML = head('NETTOYAGE', 'Désinstalleur', 'Lance le désinstalleur officiel du programme choisi.') + '<div class="card mut">Chargement…</div>';
  const l = await api('programmes');
  $('#page').innerHTML = head('NETTOYAGE', 'Désinstalleur', 'Lance le désinstalleur officiel du programme choisi.') + `<input id="q" placeholder="Rechercher…" style="width:100%;margin-bottom:12px;background:#12151a;border:1px solid #2b303a;color:#eee;border-radius:8px;padding:10px"><div id="ls"></div>`;
  const draw = () => { const q = $('#q').value.toLowerCase(); $('#ls').innerHTML = l.filter(x => x.n.toLowerCase().includes(q)).map(x => `<div class="card" style="padding:12px"><div class="row" style="margin:0;justify-content:space-between"><span>${E(x.n)} <small class="mut">${E(x.e)} ${x.mb ? x.mb + ' Mo' : ''}</small></span><button class="b2" data-n="${E(x.n)}">Désinstaller</button></div></div>`).join('');
    document.querySelectorAll('#page [data-n]').forEach(b => b.onclick = async () => { const n = b.dataset.n; if (await modal('Désinstaller', `<p>Lancer le désinstalleur de <b>${E(n)}</b> ?</p>`)) api('desinstaller', n); }); };
  $('#q').oninput = draw; draw();
};
P.diag = async () => {
  $('#page').innerHTML = head('DIAGNOSTIC', 'Diagnostic', 'Analyse de ton PC…'); const l = await api('diagnostic');
  $('#page').innerHTML = head('DIAGNOSTIC', 'Diagnostic', 'Analyse locale de ton PC.') + l.map(x => `<div class="card" style="padding:12px"><span class="${x.bad ? 'warn' : 'ok'}">${x.bad ? '●' : '✔'}</span> ${E(x.t)} ${x.bad && x.page ? `<button class="b2" onclick="go('${x.page}')">Corriger</button>` : ''}</div>`).join('');
};
const TIPS = {
  rame: null,
  fivem: ["Purge les caches dans FiveM > Boost à fond.", "Mets le plan d'alimentation en Performances élevées/ultimes.", "Désactive Game DVR et les overlays (Discord, Steam, GeForce).", "Baisse l'ombre, la distance d'affichage et la population dans les options graphiques.", "Un seul ENB/ReShade à la fois : ils coûtent des FPS."],
  lag: ["Désactive l'accélération de la souris (page Réglages Windows).", "Mets ton écran à sa fréquence maximale dans les paramètres Windows.", "Branche-toi en Ethernet plutôt qu'en Wi-Fi.", "Teste un DNS plus rapide (page Réseau)."],
  fps: ["Active le FPS boost automatique et choisis les applis à fermer.", "Désactive les programmes inutiles au démarrage.", "Garde les pilotes graphiques à jour.", "Ferme le navigateur pendant que tu joues."],
};
P.assist = () => {
  $('#page').innerHTML = head('ACCUEIL', 'Assistant', "Conseils locaux basés sur les réglages de ton PC (pas d'IA en ligne : rien ne quitte ton ordinateur).") +
    `<div class="card"><div class="row" style="justify-content:flex-start;flex-wrap:wrap;margin:0"><button class="b2" data-q="rame">Mon PC rame</button><button class="b2" data-q="fivem">Gagner des FPS sur FiveM</button><button class="b2" data-q="lag">Réduire l'input lag</button><button class="b2" data-q="fps">Plus de FPS en général</button></div><div id="an" style="margin-top:14px"></div></div>`;
  document.querySelectorAll('#page [data-q]').forEach(b => b.onclick = async () => { $('#an').textContent = '…'; const q = b.dataset.q;
    const t = q === 'rame' ? (await api('diagnostic')).filter(x => x.bad).map(x => x.t) : TIPS[q]; $('#an').innerHTML = '<ul>' + (t.length ? t : ['Rien d\'anormal détecté.']).map(x => `<li>${E(x)}</li>`).join('') + '</ul>'; });
};
P.boite = async () => {
  $('#page').innerHTML = head('SURVEILLANCE', 'Boîte noire', 'Erreurs et événements critiques Windows des 3 derniers jours (plantages, redémarrages inattendus...).') + '<div class="card mut">Chargement…</div>';
  const l = await api('boite');
  $('#page').innerHTML = head('SURVEILLANCE', 'Boîte noire', 'Erreurs et événements critiques Windows des 3 derniers jours.') + `<div class="card"><table style="width:100%;text-align:left;font-size:12px">${l.map(x => `<tr><td class="mut">${E(x.t)}</td><td>${E(x.s)} (${x.i})</td><td class="mut">${E(x.m)}</td></tr>`).join('') || '<tr><td class="ok">Aucune erreur critique récente.</td></tr>'}</table></div>`;
};
P.vent = async () => {
  const [l0, ve] = await Promise.all([api('ventilateurs'), api('ventEtat')]);
  const nomF = n => { const x = n.replace(/^.* - /, ''); let m; if (/pump/i.test(x)) return 'Pompe du watercooling'; if (/cpu fan/i.test(x)) return 'Ventilateur du processeur'; if (/gpu fan/i.test(x)) return 'Ventilateur de la carte graphique'; if ((m = /system fan #?(\d+)/i.exec(x))) return 'Ventilateur du boîtier ' + m[1]; return x; };
  const nomT = n => { const x = n.replace(/^.* - /, ''); return ({ 'CPU': 'Processeur (carte mère)', 'System': 'Boîtier', 'VRM MOS': 'Alimentation du processeur (VRM)', 'PCH': 'Chipset', 'CPU Socket': 'Socket du processeur', 'GPU Core': 'Carte graphique', 'GPU Hot Spot': 'Carte graphique (point chaud)', 'Core (Tctl/Tdie)': 'Processeur (Tctl)' })[x] || x.replace(/^CCD(\d)\b.*/, 'Cœurs CCD$1'); };
  const col = v => v >= 85 ? 'var(--bad)' : v >= 75 ? 'var(--warn)' : 'var(--ok)';
  const dessiner = (l) => {
    const F = l.filter(x => x.t === 'Fan'), T = l.filter(x => x.t === 'Temperature' && x.v > 1), on = F.filter(x => x.v > 0), off = F.filter(x => !x.v);
    return `<div class="g2b">${on.map(x => `<div class="card vf"><div class="row" style="margin:0;justify-content:flex-start;gap:14px"><span class="fan" style="--d:${Math.max(0.3, Math.min(6, 1200 / x.v)).toFixed(2)}s">✣</span><div><b>${E(nomF(x.n))}</b><div class="mut">${x.v} tr/min</div></div></div><div class="bar"><i style="width:${Math.min(100, x.v / 30)}%;background:var(--ok)"></i></div></div>`).join('')}</div>
    ${off.length ? `<details class="plus"><summary>${off.length} ventilateur${off.length > 1 ? 's' : ''} à l'arrêt ou non branché${off.length > 1 ? 's' : ''}</summary>${off.map(x => `<div class="mut">${E(nomF(x.n))}${/gpu/i.test(x.n) ? ' — normal : la carte graphique arrête ses ventilateurs quand elle est fraîche' : ''}</div>`).join('')}</details>` : ''}
    <b class="mut">TEMPÉRATURES</b><div style="margin-top:8px"></div><div class="g2b">${T.map(x => `<div class="card"><div class="mt"><span>${E(nomT(x.n))}</span><b style="color:${col(x.v)}">${x.v} °C</b></div><div class="bar"><i style="width:${Math.min(100, x.v)}%;background:${col(x.v)}"></i></div></div>`).join('')}</div>`;
  };
  $('#page').innerHTML = head('SURVEILLANCE', 'Ventilateurs et températures', ve.lib ? 'Lus avec LibreHardwareMonitor (lecture seule).' : 'Un petit composant gratuit lit les ventilateurs pour toi.') +
    (l0.length ? `<div id="vz">${dessiner(l0)}</div><div id="vc3"></div>` : `<div class="card">${ve.lib ? "<p>Aucun capteur lu. Lance VB OPTI en administrateur.</p>" : "<p>Aucun ventilateur n'est visible pour l'instant.</p>"}
    ${ve.lib ? '' : '<div class="row" style="justify-content:flex-start"><button class="b1" id="vi">Installer le lecteur de capteurs</button></div><p class="mut">Télécharge LibreHardwareMonitor (gratuit) depuis GitHub, seulement quand tu cliques. Lecture seule.</p>'}</div>`);
  if (ve.lib && l0.length) {
    const T = l0.filter(x => x.t === 'Temperature'), F = l0.filter(x => x.t === 'Fan'), cpu = Math.max(0, ...T.filter(x => /ryzen|core|ccd|tctl|package/i.test(x.n)).map(x => x.v)), gpu = Math.max(0, ...T.filter(x => /gpu|radeon|nvidia|geforce/i.test(x.n)).map(x => x.v)), cs = [];
    if (cpu >= 85) cs.push(`Processeur à ${cpu} °C : trop chaud. Vérifie le ventilateur (et la pompe si tu as un watercooling), et la courbe « Smart Fan » du BIOS.`); else if (cpu >= 80) cs.push(`Processeur à ${cpu} °C : chaud. Monte un peu la courbe des ventilateurs dans le BIOS.`);
    if (gpu >= 85) cs.push(`Carte graphique à ${gpu} °C : trop chaude. Courbe de ventilateur plus agressive dans le logiciel de ta carte (Adrenalin, GeForce Experience ou MSI Afterburner).`);
    $('#vc3').innerHTML = `<div class="card"><b>Conseils</b><ul>${cs.length ? cs.map(t => `<li class="warn">${E(t)}</li>`).join('') : '<li class="ok">Tout est normal : températures et ventilateurs corrects.</li>'}</ul></div>`;
    let enCours = false; const maj = async () => { if (enCours || document.hidden || !$('#vz')) return; enCours = true; try { const n = await window.vb.api('ventilateurs'); if ($('#vz') && n.length) $('#vz').innerHTML = dessiner(n); } catch {} enCours = false; };
    clearInterval(timer); timer = setInterval(maj, 6000); // se rafraîchit tout seul tant que la page est ouverte
  }
  if ($('#vi')) $('#vi').onclick = async () => { if (!await modal('Installer le lecteur de capteurs ?', '<p>VB OPTI va télécharger <b>LibreHardwareMonitor</b> (programme libre) depuis GitHub, dans son propre dossier, uniquement pour lire les ventilateurs et les températures.</p>', 'Installer')) return;
    $('#vi').disabled = true; $('#vi').textContent = 'Téléchargement…'; const r = await api('ventInstaller'); if (r.ok) go('vent'); else { $('#vi').disabled = false; $('#vi').textContent = 'Installer le lecteur de capteurs'; ok(r.t); } };
};
P.overlay = () => $('#page').innerHTML = head('SURVEILLANCE', 'Overlay FPS', 'Les overlays coûtent un peu de FPS et peuvent causer des bugs.') + `<div class="card"><ul><li>Xbox Game Bar : coupée avec Game DVR (Smart Optimisation).</li><li>Discord : Paramètres > Superposition en jeu > désactiver.</li><li>Steam : clic droit sur le jeu > Propriétés > désactiver l'overlay.</li><li>GeForce Experience / Adrenalin : désactive les overlays de performance si tu n'en as pas besoin.</li></ul></div>`;
P.packs = () => $('#page').innerHTML = head('OPTIMISATION', 'Packs graphiques', 'Conseils pour les packs graphiques (ENB, ReShade, packs de textures).') + `<div class="card"><ul><li>Un seul pack/ENB actif à la fois ; supprime proprement l'ancien avant d'en installer un autre.</li><li>Les effets lourds : bloom, occlusion ambiante, réflexions. Les baisser redonne des FPS.</li><li>Rendu trop clair/blanc : regarde d'abord l'exposition et le bloom dans le fichier de réglages du pack.</li><li>Sauvegarde le dossier du jeu avant toute installation.</li></ul></div>`;

// --- Nettoyage poussé
const NET = [['temp', 'Fichiers temporaires'], ['navigateurs', 'Cache navigateurs (Chrome, Edge) — ferme-les avant'], ['winupdate', 'Cache Windows Update'], ['shaders', 'Cache shaders GPU (AMD/NVIDIA) — se reconstruit au prochain lancement des jeux, premières minutes un peu moins fluides'], ['dumps', 'Rapports de plantage Windows'], ['corbeille', 'Corbeille']];
const temp0 = async () => {
  $('#page').innerHTML = head('NETTOYAGE', 'Fichiers temporaires', 'Coche ce que tu veux nettoyer. Jamais tes documents.') +
    `<div class="card">${NET.map(([k, t]) => `<label class="ck"><span><input type="checkbox" data-n="${k}" ${k === 'shaders' ? '' : 'checked'}> ${t}</span><span class="mut" id="n_${k}">…</span></label>`).join('')}<button class="b1" id="cl">Nettoyer</button></div>`;
  (async () => { for (const [k] of NET) { const t = await api('scan', k), e = $('#n_' + k); if (!e) return; e.textContent = t > 1e9 ? (t / 1e9).toFixed(1) + ' Go' : mo(t); } })();
  $('#cl').onclick = async () => { const ks = [...document.querySelectorAll('#page [data-n]:checked')].map(e => e.dataset.n);
    if (ks.length && await modal('Nettoyage', '<p>Les éléments cochés seront supprimés définitivement.</p>')) { for (const k of ks) await api('vider', k); P.temp(); } };
};
// --- Paramètres de l'app + outils (dans Infos PC)
const infos0 = P.infos;
P.infos = async () => {
  await infos0(); const p = await api('prefsGet');
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><b>Paramètres de l'application</b>
  <p><label><input type="checkbox" data-pf="tray" ${p.tray ? 'checked' : ''}> Réduire dans la zone de notification à la fermeture (l'app reste ouverte)</label></p>
  <p><label><input type="checkbox" data-pf="autostart" ${p.autostart ? 'checked' : ''}> Lancer VB OPTI avec Windows (app installée uniquement)</label></p>
  <p><label><input type="checkbox" data-pf="notif" ${p.notif ? 'checked' : ''}> Notifications (FPS boost)</label></p>
  <div class="row" style="justify-content:flex-start"><button class="b2" id="xd">Exporter le diagnostic (.txt)</button><button class="b2" id="dr">Pilotes AMD (site officiel)</button></div></div>`);
  document.querySelectorAll('#page [data-pf]').forEach(c => c.onchange = async () => { const r = await api('prefsSet', { [c.dataset.pf]: c.checked }); if (r.err) { ok(r.err); c.checked = !c.checked; } });
  $('#xd').onclick = async () => { if (await api('exporterDiag')) ok('Rapport enregistré.'); };
  $('#dr').onclick = () => api('ouvrir', 'pilotes');
};

// --- Téléchargements depuis un lien (dossier « VB OPTI Downloads »)
window.vb.onDl(d => { const e = $('#dp'); if (!e) return; const p = d.total > 0 ? Math.round(d.recu / d.total * 100) + ' % — ' : '';
  e.textContent = `${d.nom} : ${p}${d.etat}`; if (d.etat !== 'en cours') P.dl().then(() => { if ($('#dp')) $('#dp').textContent = `${d.nom} : ${d.etat}`; }); });
P.dl = async () => {
  const l = await api('dlListe');
  $('#page').innerHTML = head('SYSTÈME', 'Téléchargements', 'Colle un lien : VB OPTI le télécharge dans le dossier « VB OPTI Downloads » (dans tes Téléchargements).') +
    `<div class="card"><input id="lk" placeholder="https://..." style="width:100%;background:#12151a;border:1px solid #2b303a;color:#eee;border-radius:8px;padding:10px">
    <div class="row" style="justify-content:flex-start"><button class="b1" id="g1">Télécharger</button><button class="b2" id="g2">Ouvrir dans le navigateur</button><button class="b2" id="g3">📁 Ouvrir le dossier</button></div>
    <p id="dp" class="mut"></p><div class="al">⚠ Ne lance jamais un fichier téléchargé dont tu ne connais pas la source. VB OPTI n'exécute rien automatiquement.</div></div>
    <div class="card"><b>Historique</b><ul>${[...l].reverse().map(x => `<li>${E(x.nom)} — ${mo(x.taille)} — ${new Date(x.date).toLocaleString('fr-BE')} ${x.etat === 'completed' ? '' : '(échoué)'}</li>`).join('') || '<li class="mut">Aucun téléchargement.</li>'}</ul></div>`;
  $('#g1').onclick = async () => { const r = await api('telecharger', $('#lk').value); if (r.err) ok(r.err); else $('#dp').textContent = 'Démarrage…'; };
  $('#g2').onclick = async () => { if (!await api('navigateur', $('#lk').value)) ok('Lien invalide (http ou https uniquement).'); };
  $('#g3').onclick = () => api('dossier');
};

// --- Fiabilité : erreurs de l'interface notées au journal + bandeau
const toast = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 5000); };
window.addEventListener('error', e => { api('log', `${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`); toast('Une erreur est survenue (notée dans le journal).'); });
window.addEventListener('unhandledrejection', e => { api('log', 'promesse : ' + ((e.reason && e.reason.message) || e.reason)); toast('Une erreur est survenue (notée dans le journal).'); });
const applyPrefs = p => { document.documentElement.style.setProperty('--ac', p.theme || '#4fd99a'); $('#sim').style.display = p.simu ? 'inline' : 'none'; };
api('prefsGet').then(applyPrefs);
async function autoTest(first) {
  if (first && (await api('prefsGet')).test) return;
  const t = await api('autotest');
  await modal(first ? 'Vérification de ton PC' : 'Vérification du PC', `<ul style="list-style:none;padding:0">${t.map(x => `<li class="${x.ok ? 'ok' : 'warn'}">${x.ok ? '✔' : '●'} <b>${E(x.n)}</b>${x.ok ? '' : `<br><small class="mut">${E(x.d)}</small>`}</li>`).join('')}</ul><p class="mut">Les fonctions marquées ● peuvent ne pas marcher sur ce PC. Tu peux relancer cette vérification dans « Infos PC ».</p>`, 'OK', '');
  if (first) api('prefsSet', { test: true });
}
// --- Outils et fiabilité (dans Infos PC)
const infos1 = P.infos;
P.infos = async () => {
  await infos1(); const p = await api('prefsGet'), TH = ['#4fd99a', '#ffffff', '#d4d4d4', '#9a9a9a', '#6ea8ff', '#b388ff', '#3ddc84', '#ff8a5c', '#ff5c8a'];
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><b>Outils et fiabilité</b>
  <p><label><input type="checkbox" data-p2="simu" ${p.simu ? 'checked' : ''}> Mode simulation (montre ce qui changerait, sans rien modifier)</label></p>
  <p><label><input type="checkbox" data-p2="raccourci" ${p.raccourci ? 'checked' : ''}> Raccourcis globaux : Ctrl+Alt+V afficher/masquer VB OPTI · Ctrl+Alt+O afficher/retirer l'overlay</label></p>
  <p>Couleur : ${TH.map(c => `<button class="sw" data-th="${c}" style="background:${c}"></button>`).join('')}</p>
  <div class="row" style="justify-content:flex-start;flex-wrap:wrap"><button class="b2" onclick="go('overlay')">Réglages de l'overlay</button><button class="b2" onclick="go('fivem')">Boost à fond (jeux)</button><button class="b2" id="at">Vérifier ce PC</button><button class="b2" id="ex">Exporter mes réglages</button><button class="b2" id="im">Importer des réglages</button><button class="b2" id="rx">Rapport de diagnostic</button><button class="b2" id="jx">Exporter le journal d'erreurs</button><button class="b2" id="je">Effacer le journal</button></div></div>`);
  document.querySelectorAll('#page [data-p2]').forEach(c => c.onchange = async () => { const r = await api('prefsSet', { [c.dataset.p2]: c.checked }); if (r.err) { ok(r.err); c.checked = !c.checked; } else applyPrefs(r); });
  document.querySelectorAll('#page [data-th]').forEach(b => b.onclick = async () => applyPrefs(await api('prefsSet', { theme: b.dataset.th })));
  $('#at').onclick = () => autoTest(false);
  $('#ex').onclick = async () => { if (await api('exporterReglages')) ok('Réglages enregistrés.'); };
  $('#im').onclick = async () => { const r = await api('importerReglages'); if (!r) return; if (r.err) return ok(r.err);
    if (!r.diff.length) return ok('Réglages importés. Les réglages Windows sont déjà identiques.');
    if (await modal('Importer', `<p>Profils et préférences importés. Réglages Windows différents :</p><ul>${r.diff.map(x => `<li>${OPT[x.k].t} : ${lib(x.k, x.de)} → <b>${lib(x.k, x.a)}</b></li>`).join('')}</ul><p>Les appliquer ?</p>`, 'Appliquer')) { await api('importAppliquer', r.diff); ok('Appliqué.'); } };
  $('#jx').onclick = async () => { if (await api('journalExporter')) ok("Journal enregistré. Relis-le avant de l'envoyer : il peut contenir des chemins de ton PC."); };
  if ($('#rx')) $('#rx').onclick = async () => { if (await api('rapportExporter')) ok("Rapport enregistré. Relis-le avant de l'envoyer : il peut contenir des chemins de ton PC."); };
  $('#je').onclick = async () => { await api('journalEffacer'); ok('Journal effacé.'); };
};

// --- Mode sans délai (dans la page FPS boost)
const fps0 = P.fps;
P.fps = async () => {
  await fps0(); const c = await api('fpsGet');
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><label><input type="checkbox" id="lt" ${c.lat ? 'checked' : ''}> <b>⚡ Mode sans délai</b> <small class="mut">— uniquement quand un jeu est lancé</small></label>
  <details class="plus"><summary>Voir ce que ça fait</summary>  <p class="mut">Quand VB OPTI détecte un jeu (FiveM, GTA V, VALORANT, Fortnite), il applique ceci, puis remet tout à la fermeture du jeu :</p>
  <ul><li>Plan d'alimentation <b>Performances ultimes</b> : moins de micro-latences processeur (effet réel).</li>
  <li><b>Windows Update, Optimisation de la distribution et BITS en pause</b> : évite le trafic réseau en arrière-plan qui cause des pics de ping (effet réel si ça téléchargeait).</li>
  <li><b>Navigateur, Spotify, Discord… en retrait</b> : leur priorité baisse et leur mémoire est rendue au jeu (rien n'est fermé, tout est remis ensuite).</li>
  <li><b>Recherche Windows et télémétrie en pause</b> : moins d'activité disque et processeur en arrière-plan.</li>
  <li><b>Minuteur système à 0,5 ms</b> et <b>mémoire de cache vidée</b> quand elle manque : moins de saccades. Un petit processus invisible tourne seulement pendant la partie.</li>
  <li><b>Windows donne la priorité aux jeux</b> : réseau non bridé, tâches « Jeux » en priorité haute, processeur à 100 % sans mise en veille des cœurs (effet réel sur les saccades).</li>
  <li><b>Plus aucune économie d'énergie qui coupe</b> : Wi-Fi, lien carte graphique/SSD (PCIe) et USB restent à fond, boost du processeur agressif (moins de micro-coupures et de pics de ping).</li>
  <li><b>Carte graphique puissante forcée pour ton jeu</b> (utile si ton PC a deux cartes graphiques).</li>
  <li><b>Game DVR coupé</b> et <b>Mode Jeu activé</b> (petit effet).</li>
  <li><b>VB OPTI passe en priorité basse</b> pour ne pas te gêner.</li></ul>
  <div class="al">VB OPTI doit rester ouvert (tu peux le réduire dans la zone de notification). La détection prend jusqu'à 5 secondes. Le ping vers le serveur ne peut pas être à zéro : VB OPTI supprime les retards de ton PC, pas ceux d'Internet. Pour le meilleur ping, utilise un câble réseau. Tout est remis à la fermeture du jeu (même après un plantage, au prochain lancement).</details></div></div>`);
  $('#lt').onchange = e => api('fpsSet', { lat: e.target.checked });
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><label><input type="checkbox" id="stm" ${c.stream ? 'checked' : ''}> <b>🎥 Mode stream / enregistrement</b> <small class="mut">— uniquement quand un jeu est lancé</small></label><p class="mut">Medal, OBS et Streamlabs passent en priorité renforcée et ne sont plus mis en retrait : tes vidéos sont plus fluides pendant que tu joues.</p></div>`);
  $('#stm').onchange = e => api('fpsSet', { stream: e.target.checked });
};

// --- Matériel et BIOS (LECTURE SEULE)
P.bios = async () => {
  $('#page').innerHTML = head('DIAGNOSTIC', 'Matériel et BIOS', 'Lecture seule : VB OPTI lit ces infos via Windows et ne modifie jamais le BIOS.') + '<div class="card mut">Lecture…</div>';
  const m = await api('materiel'), b = m.bios, c = m.cpu, li = (k, v) => `<li><span class="mut">${k}</span> ${E(v == null || v === '' ? 'n/d' : v)}</li>`;
  $('#page').innerHTML = head('DIAGNOSTIC', 'Matériel et BIOS', 'Lecture seule : VB OPTI lit ces infos via Windows et ne modifie jamais le BIOS.') +
    `<div class="g2b"><div class="card"><b>Carte mère et BIOS</b><ul>${li('Carte', b.carte)}${li('BIOS', (b.fab || '') + ' ' + (b.ver || ''))}${li('Date', b.date)}${li('Mode', b.mode)}${li('Secure Boot', m.sb)}${li('TPM présent', m.tpm)}</ul></div>
    <div class="card"><b>Processeur</b><ul>${li('Modèle', c.nom)}${li('Cœurs / threads', c.coeurs + ' / ' + c.threads)}${li('Fréquence', c.act + ' MHz (max ' + c.max + ')')}${li('Virtualisation (BIOS)', c.virt)}</ul></div></div>
    <div class="g2b"><div class="card"><b>Mémoire</b><ul>${m.ram.map(r => li(E(r.ref || 'Barrette') + ' · ' + r.go + ' Go', (r.conf || r.rate || '?') + ' MHz')).join('') || li('', 'n/d')}</ul></div>
    <div class="card"><b>Carte graphique</b>${m.gpu.map(g => `<ul>${li('Modèle', g.nom)}${li('Pilote', g.pilote + (g.date ? ' (' + g.date + ')' : ''))}${li('Écran', g.res + ' @ ' + g.hz + ' Hz')}${li('VRAM', m.vram ? (m.vram / 1073741824).toFixed(0) + ' Go' : 'n/d')}</ul>`).join('')}</div></div>
    <div class="card"><b>Conseils BIOS</b> <small class="mut">à faire toi-même au démarrage du PC (touche Suppr ou F2)</small><ul>${m.conseils.map(t => `<li>${E(t)}</li>`).join('')}</ul></div>
    <div class="card"><b>Réglages Windows liés au CPU et au GPU</b><p class="mut">« État minimal du processeur » et « Planification GPU accélérée (HAGS) » se règlent dans Smart Optimisation (réversibles).</p><button class="b2" onclick="go('smart')">Ouvrir Smart Optimisation</button></div>`;
};

// --- Analyse du PC (lecture seule)
P.scan = async () => {
  $('#page').innerHTML = head('DIAGNOSTIC', 'Analyse du PC', "Repère des fichiers et des réglages à vérifier. Lecture seule : rien n'est supprimé ni modifié.") +
    `<div class="card"><div class="al">Ce n'est pas un antivirus. Un élément signalé n'est pas forcément dangereux : vérifie-le avant d'agir. En cas de doute, lance l'analyse Windows Defender.</div>
    <div class="row" style="justify-content:flex-start;flex-wrap:wrap"><button class="b1" id="s1">🔍 Lancer l'analyse</button><button class="b2" id="s2">Analyse rapide Windows Defender</button><button class="b2" id="s3" disabled>Exporter le rapport</button></div><div id="pg"></div></div><div id="rs"></div>`;
  $('#s2').onclick = async () => { await api('defenderScan'); ok('Analyse rapide lancée en arrière-plan. Suis-la dans « Sécurité Windows ».'); };
  $('#s1').onclick = async () => {
    $('#s1').disabled = true; const et = await api('scanEtapes'), all = [], propres = [];
    const ev = (t, d) => { try { document.dispatchEvent(new CustomEvent(t, { detail: d })); } catch {} }; ev('scanstart', { etapes: et });
    for (let i = 0; i < et.length; i++) {
      ev('scanstep', { i, n: et.length, nom: et[i][1], etat: 'cours' });
      if (!$('#pg')) return; $('#pg').innerHTML = `<p>${i + 1}/${et.length} — ${E(et[i][1])}…</p><div style="background:var(--ac);height:6px;border-radius:4px;width:${i / et.length * 100}%"></div>`;
      const r = await api('scanEtape', et[i][0]); if (!r.length) propres.push(et[i][1]); r.forEach(x => all.push({ ...x, e: et[i][1] }));
      ev('scanstep', { i, n: et.length, nom: et[i][1], etat: r.some(x => x.niv === 'crit') ? 'crit' : r.some(x => x.niv === 'warn') ? 'warn' : r.length ? 'info' : 'ok', nb: r.length });
    }
    if (!$('#pg')) return; $('#pg').innerHTML = ''; $('#s1').disabled = false; ev('scanend', { crit: all.filter(x => x.niv === 'crit').length, warn: all.filter(x => x.niv === 'warn').length, propres: propres.length, n: et.length });
    const G = [['crit', 'À traiter en priorité', 'crit'], ['warn', 'À vérifier', 'warn'], ['info', 'Pour information', 'mut']];
    $('#rs').innerHTML = G.map(([n, t, c]) => { const l = all.map((x, i) => [x, i]).filter(([x]) => x.niv === n); return l.length ? `<h3 class="${c}">${t} (${l.length})</h3>` + l.map(([x, i]) => `<div class="card" style="padding:12px"><b class="${c}">${E(x.t)}</b><br><small class="mut" style="white-space:pre-wrap">${E(x.d)}</small>${x.f ? `<div class="row" style="justify-content:flex-start;margin-top:8px"><button class="b2" data-m="${i}">Ouvrir l'emplacement</button><button class="b2" data-v="${i}">VirusTotal</button></div>` : ''}${x.pg && /^[a-z]+$/.test(x.pg) ? `<div class="row" style="justify-content:flex-start;margin-top:8px"><button class="b2" onclick="go('${x.pg}')">Corriger</button></div>` : ''}</div>`).join('') : ''; }).join('') +
      (all.length ? '' : '<div class="card ok">✔ Rien de suspect détecté.</div>') + (propres.length ? `<div class="card"><b class="ok">✔ Rien à signaler</b><br><small class="mut">${propres.map(E).join(' · ')}</small></div>` : '');
    document.querySelectorAll('#page [data-m]').forEach(b => b.onclick = () => api('montrer', all[b.dataset.m].f));
    document.querySelectorAll('#page [data-v]').forEach(b => b.onclick = async () => { if (!await api('virustotal', all[b.dataset.v].f)) ok("Impossible de calculer l'empreinte de ce fichier."); });
    $('#s3').disabled = false; $('#s3').onclick = async () => { const t = ['VB OPTI — Analyse du PC ' + new Date().toLocaleString('fr-BE'), '', ...all.map(x => `[${x.niv.toUpperCase()}] ${x.t}\r\n   ${x.d}`), '', 'Rien à signaler : ' + propres.join(', ')].join('\r\n'); if (await api('sauverTexte', { nom: 'analyse-pc.txt', texte: t })) ok('Rapport enregistré.'); };
  };
};

// --- Réparation Windows
const REP = [
  ['point', 'Créer un point de restauration', 'À faire avant de toucher à quoi que ce soit. Quelques secondes.', 'Créer'],
  ['restauration', 'Ouvrir la restauration du système', 'Pour revenir à un point précédent si quelque chose ne va plus.', 'Ouvrir'],
  ['sfc', 'Vérifier et réparer les fichiers système (SFC)', 'Peut prendre 5 à 15 minutes. Ne ferme pas VB OPTI pendant ce temps.', 'Lancer'],
  ['dism', 'Réparer l\'image Windows (DISM)', 'À lancer si SFC trouve des fichiers qu\'il ne peut pas réparer. 10 à 30 minutes, connexion Internet nécessaire.', 'Lancer'],
  ['reseau', 'Réparer le réseau (cache DNS, Winsock, IP)', 'Utile en cas de pings anormaux ou de déconnexions. Redémarrage du PC nécessaire ensuite.', 'Réparer'],
  ['trim', 'Optimiser le SSD (TRIM)', 'Maintenance du disque C: (SSD uniquement).', 'Lancer']];
P.repar = () => {
  $('#page').innerHTML = head('NETTOYAGE', 'Réparation Windows', 'Outils de maintenance officiels de Windows. Lance-les seulement si tu as un problème, sauf le point de restauration.') +
    REP.map(([k, t, d, b]) => `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><div><b>${t}</b><br><small class="mut">${d}</small></div><button class="b2" data-r="${k}">${b}</button></div><div id="r_${k}" class="mut" style="white-space:pre-wrap;margin-top:8px"></div></div>`).join('');
  document.querySelectorAll('#page [data-r]').forEach(bt => bt.onclick = async () => {
    const k = bt.dataset.r; if (!await modal('Confirmer', `<p>${E(REP.find(x => x[0] === k)[1])} ?</p>`)) return;
    bt.disabled = true; const z = $('#r_' + k); z.textContent = 'En cours… (ne ferme pas VB OPTI)';
    const r = await api('reparer', k); if ($('#r_' + k)) { $('#r_' + k).innerHTML = `<span class="${r.ok ? 'ok' : 'warn'}">${r.ok ? '✔' : '●'}</span> ${E(r.t)}`; bt.disabled = false; }
  });
};

// --- Overlay en jeu
P.overlay = async () => {
  const [c, pm] = await Promise.all([api('ovGet'), api('pmEtat')]);
  const CH = [['fps', 'FPS'], ['cpu', 'CPU'], ['gpu', 'GPU'], ['ram', 'RAM'], ['ping', 'Ping'], ['heure', 'Heure']];
  $('#page').innerHTML = head('SURVEILLANCE', 'Overlay FPS', "Petite fenêtre transparente affichée par-dessus ton jeu. Elle n'est pas injectée dans le jeu : elle ne le modifie pas.") +
    `<div class="card"><label><input type="checkbox" id="oa" ${c.actif ? 'checked' : ''}> <b>Activer l'overlay</b></label> <small class="mut">(ou Ctrl+Alt+O si le raccourci global est activé dans Infos PC)</small>
    <p><label><input type="checkbox" id="ou" ${c.auto ? 'checked' : ''}> Afficher seulement quand un jeu tourne</label></p>
    <p>Infos affichées : ${CH.map(([k, t]) => `<label style="margin-right:12px"><input type="checkbox" data-c="${k}" ${c.champs[k] ? 'checked' : ''}> ${t}</label>`).join('')}</p>
    <p>Position : <select id="op">${[['hg', 'Haut gauche'], ['hd', 'Haut droite'], ['bg', 'Bas gauche'], ['bd', 'Bas droite']].map(([v, t]) => `<option value="${v}" ${c.pos === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    Opacité : <select id="oo">${[[1, '100 %'], [0.8, '80 %'], [0.6, '60 %'], [0.3, '30 %'], [0, '0 % (texte seul)']].map(([v, t]) => `<option value="${v}" ${c.opacite === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    Ping vers : <input id="oh" value="${E(c.hote)}" style="width:140px;background:#12151a;border:1px solid #2b303a;color:#eee;border-radius:8px;padding:6px"></p></div>
    <div class="card"><b>Pour que ça marche dans ton jeu</b><ul><li>Mets le jeu en <b>fenêtré sans bordure</b> (ou « plein écran fenêtré »). Les modes plein écran exclusif cachent l'overlay.</li><li>Le CPU, GPU, RAM et le ping fonctionnent tout de suite. Le GPU peut afficher « n/d » sur certains PC.</li></ul></div>
    <div class="card"><b>FPS</b> <span class="${pm.present ? 'ok' : 'warn'}">${pm.present ? '● PresentMon détecté' : '● PresentMon absent : les FPS affichent « — »'}</span>
    <p class="mut">Windows ne donne pas les FPS d'un jeu sans outil dédié. VB OPTI utilise <b>PresentMon</b> (outil gratuit open source) s'il est présent : télécharge l'exe sur sa page GitHub (Releases), puis dépose-le dans le dossier ci-dessous. Il lit le rythme d'affichage Windows, sans rien injecter dans le jeu.</p>
    <div class="row" style="justify-content:flex-start"><button class="b2" id="pf">Ouvrir le dossier PresentMon</button></div><p class="mut" id="pmi"></p></div>`;
  const save = (p) => api('ovSet', p);
  $('#oa').onchange = e => save({ actif: e.target.checked }); $('#ou').onchange = e => save({ auto: e.target.checked });
  document.querySelectorAll('#page [data-c]').forEach(b => b.onchange = () => save({ champs: { [b.dataset.c]: b.checked } }));
  $('#op').onchange = e => save({ pos: e.target.value }); $('#oo').onchange = e => save({ opacite: Number(e.target.value) });
  $('#oh').onchange = e => save({ hote: e.target.value.trim() });
  const maj = async () => { if (!$('#pmi')) return; const x = await api('pmEtat'); $('#pmi').textContent = 'État : ' + x.info + (x.fps ? ' · ' + x.fps + ' FPS' : ''); setTimeout(maj, 2000); }; maj();
  $('#pf').onclick = () => api('pmDossier');
};

// ===== Page « Mes jeux » : tes jeux, ton temps de jeu, lancement optimisé en un clic =====
P.jeux = async () => {
  const [L, pa, IC] = await Promise.all([api('jeuxInfo'), api('parties'), iconesVite()]);
  const stat = n => { const x = pa.filter(q => q.jeu === n), t = x.reduce((a, q) => a + (q.fin - q.debut), 0), l = x[x.length - 1]; return { n: x.length, t, l }; };
  const tri = L.filter(g => g.detecte || g.base).sort((a, b) => (b.enCours - a.enCours) || (b.detecte - a.detecte));
  $('#page').innerHTML = head('ESSENTIEL', 'Mes jeux', 'Lance un jeu avec ton PC déjà optimisé.') + '<div class="row" style="justify-content:flex-start"><button class="b1" id="ja">＋ Ajouter un jeu</button><small style="opacity:.7">Ton jeu n\'est pas dans la liste ? Choisis son .exe.</small></div>' +
    `<div class="gj">${tri.map(g => { const s = stat(g.nom); return `<div class="card ${g.detecte ? '' : 'off'}">${gBan(g.nom, IC[g.nom], g.enCours ? '● En cours de jeu' : g.detecte ? '● Détecté sur ce PC' : '○ Non détecté')}<div class="gc">
      ${s.n ? `<div class="gs"><div><small>PARTIES</small><b>${s.n}</b></div><div><small>TEMPS</small><b>${s.t ? dur(s.t) : '—'}</b></div><div><small>DERNIÈRE</small><b>${s.l ? new Date(s.l.fin).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }) : '—'}</b></div></div>` : ''}
      ${g.detecte ? `<div class="row">${g.lancer ? `<button class="b1" data-l="${E(g.nom)}">▶ Lancer optimisé</button>` : '<small style="opacity:.7">Lance-le comme d\'habitude : VB OPTI l\'optimise dès qu\'il démarre.</small>'}<details class="mn"><summary class="b2" title="Plus d'options">⋯</summary><div><a onclick="go('graph')">Graphismes</a><a onclick="go('fps')">Réglages du boost</a><a onclick="go('profils')">Profil du jeu</a><a data-rp="${E(g.nom)}">Réparer le jeu</a>${g.perso ? `<a data-r="${E(g.nom)}">Retirer de la liste</a>` : ''}</div></details></div>` : ''}</div></div>`; }).join('')}</div>`;
  $('#ja').onclick = async () => { const r = await api('jeuAjouter'); if (r.annule) return; if (!r.ok) return modal('Ajouter un jeu', '<p>' + E(r.t) + '</p>', 'OK', ''); ICO = null; ok(r.nom + ' ajouté.'); go('jeux'); };
  document.querySelectorAll('#page [data-rp]').forEach(a => a.onclick = async () => { const n = a.dataset.rp;
    if (!await modal('Réparer ' + n, '<p>VB OPTI vide les caches du jeu (ils se reconstruisent tout seul) et, sur Steam, lance la vérification des fichiers. Tes sauvegardes et réglages ne sont pas touchés. Ferme le jeu avant.</p>', 'Réparer')) return;
    const r = await api('jeuReparer', n); if (!r.ok) return modal('Réparer ' + n, '<p>' + E(r.t) + '</p>', 'OK', '');
    modal('Réparation de ' + n, (r.faits.length ? '<p><b>Fait :</b></p><ul>' + r.faits.map(x => '<li>' + E(x) + '</li>').join('') + '</ul>' : '') + (r.conseils.length ? '<p><b>À savoir :</b></p><ul>' + r.conseils.map(x => '<li>' + E(x) + '</li>').join('') + '</ul>' : ''), 'OK', ''); });
  document.querySelectorAll('#page [data-r]').forEach(a => a.onclick = async () => { if (await modal('Retirer ' + a.dataset.r, '<p>Le jeu n\'est plus suivi par VB OPTI. Rien n\'est supprimé sur ton PC.</p>', 'Retirer')) { await api('jeuRetirer', a.dataset.r); ICO = null; go('jeux'); } });
  document.querySelectorAll('#page [data-l]').forEach(b => b.onclick = async () => {
    const n = b.dataset.l, ok = await modal('Lancer ' + n + ' en mode optimisé', '<p>VB OPTI applique tes réglages de performance, puis lance le jeu. Tout est remis à la fermeture. Réversible via « Historique ».</p>' + (n === 'FiveM' ? '<p><b>FiveM seulement :</b> il sera lancé <b>sans mode administrateur</b> (les autres applications ne changent pas).</p>' : ''), 'Lancer');
    if (!ok) return; const r = await api('modePartie', n); modal('Mode partie', `<p>${r ? 'Jeu lancé. Bonne partie !' : 'Lancement impossible (jeu introuvable).'}</p>`, 'OK', ''); });
  document.querySelectorAll('#page [data-b]').forEach(b => b.onclick = () => { JG = b.dataset.b; go('fps'); });
};

// --- Nettoyage automatique (désactivé par défaut)
P.temp = async () => { await temp0(); const c = await api('nettoAutoGet');
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><label><input type="checkbox" id="na" ${c.actif ? 'checked' : ''}> <b>Nettoyage automatique</b></label>
    <p class="mut">VB OPTI supprime lui-même les fichiers temporaires et le cache des navigateurs, jamais pendant un jeu, puis te montre combien il a libéré. Désactivé tant que tu ne coches pas.</p>
    <div class="row" style="justify-content:flex-start">Tous les <select id="nj">${[7, 14, 30].map(j => `<option value="${j}" ${c.jours === j ? 'selected' : ''}>${j} jours</option>`).join('')}</select></div></div>`);
  $('#na').onchange = e => api('nettoAutoSet', { actif: e.target.checked }); $('#nj').onchange = e => api('nettoAutoSet', { jours: Number(e.target.value) }); };
