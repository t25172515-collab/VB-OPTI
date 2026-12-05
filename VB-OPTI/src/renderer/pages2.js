// Pages ajoutées : Graphismes des jeux, Guide Radeon, Mises à jour et nouveautés + options (concentration, surchauffe, rapport)
const LB = { ShadowQuality: 'Ombres', ReflectionQuality: 'Reflets', TextureQuality: 'Textures', ParticleQuality: 'Particules', WaterQuality: 'Eau', GrassQuality: 'Herbe', ShaderQuality: 'Shaders', Tessellation: 'Tesselation', SSAO: 'Occlusion ambiante (SSAO)', MSAA: 'Anti-aliasing MSAA', MSAAFragments: 'MSAA (détail)', MSAAQuality: 'MSAA (qualité)', ReflectionMSAA: 'MSAA des reflets', AnisotropicFiltering: 'Filtrage anisotrope', PostFX: 'Post-traitement', DoF: 'Profondeur de champ', MotionBlurStrength: 'Flou de mouvement', VSync: 'V-Sync', Shadow_SoftShadows: 'Ombres douces', Shadow_ParticleShadows: 'Ombres des particules', Shadow_LongShadows: 'Ombres longues', UltraShadows_Enabled: 'Ombres ultra', FXAA_Enabled: 'FXAA', TXAA_Enabled: 'TXAA', Lighting_FogVolumes: 'Brouillard volumétrique',
  'sg.ViewDistanceQuality': "Distance d'affichage", 'sg.ShadowQuality': 'Ombres', 'sg.AntiAliasingQuality': 'Anti-aliasing', 'sg.TextureQuality': 'Textures', 'sg.EffectsQuality': 'Effets', 'sg.PostProcessQuality': 'Post-traitement', 'sg.FoliageQuality': 'Feuillage', 'sg.ShadingQuality': 'Ombrage', bUseVSync: 'V-Sync' };
const lbl = k => LB[k] || k;

P.graph = async () => {
  const [L, IC] = await Promise.all([api('grInfo'), icones()]);
  const ed = L.filter(g => g.edit), gd = L.filter(g => g.guide);
  $('#page').innerHTML = head('ESSENTIEL', 'Graphismes des jeux', 'Gagne des FPS en un clic. Tu vois ce qui change avant, et tu peux tout annuler.') +
    `<div class="card"><b>Tous mes jeux d'un coup</b><p class="mut">Ferme tes jeux avant d'appliquer.</p>
    <div class="row" style="justify-content:flex-start"><button class="b1" data-all="eq">Équilibré pour tous</button><button class="b2" data-all="fps">FPS max pour tous</button><button class="b2" data-all="rest">↺ Tout restaurer</button></div></div>
    <div class="gj">${ed.map(g => `<div class="card ${g.detecte ? '' : 'off'}">${gBan(g.nom, IC[g.nom], g.existe ? '● Fichier de réglages trouvé' : '○ Fichier introuvable (lance le jeu une fois)')}<div class="gc">
      ${g.applique ? `<div class="al">Préréglage <b>${g.applique.preset === 'fps' ? 'FPS max' : 'Équilibré'}</b> appliqué le ${new Date(g.applique.date).toLocaleDateString('fr-BE')} (${g.applique.n} réglages).</div>` : ''}
      <div class="row">${g.presets.map(p => `<button class="${p.k === 'eq' ? 'b1' : 'b2'}" data-g="${E(g.nom)}" data-p="${p.k}" ${g.existe ? '' : 'disabled'} title="${E(p.d)}">${E(p.l)}${p.n ? ` <small>(${p.n})</small>` : ' ✓'}</button>`).join('')}${g.applique ? `<button class="b2" data-r="${E(g.nom)}">↺ Restaurer</button>` : ''}</div></div></div>`).join('')}
    ${gd.map(g => `<div class="card ${g.detecte ? '' : 'off'}">${gBan(g.nom, IC[g.nom], 'Guide : réglages à faire dans le jeu')}<div class="gc"><ul>${g.guide.map(x => `<li>${E(x)}</li>`).join('')}</ul></div></div>`).join('')}</div>`;
  const montrer = (nom, p, pre) => `<b>${E(nom)}</b> — ${pre === 'fps' ? 'FPS max' : 'Équilibré'} :<ul>${p.chg.slice(0, 12).map(x => `<li>${E(lbl(x.k))} : ${E(x.de)} → <b>${E(x.a)}</b></li>`).join('')}${p.chg.length > 12 ? `<li class="mut">… et ${p.chg.length - 12} autres</li>` : ''}</ul>`;
  const lancer = async (nom, pre) => {
    const p = await api('grPlan', { jeu: nom, preset: pre });
    if (!p || p.absent) return modal(nom, '<p>Fichier de réglages introuvable. Lance le jeu une fois, ferme-le, puis réessaie.</p>', 'OK', '');
    if (!p.chg.length) return modal(nom, '<p>Déjà réglé comme ça : rien à changer.</p>', 'OK', '');
    if (!await modal('Voici ce qui va changer', montrer(nom, p, pre) + '<p class="mut">Le jeu doit être fermé. Une copie de ton fichier est gardée, et « Restaurer » remet tes valeurs.</p>', 'Appliquer')) return;
    const r = await api('grAppliquer', { jeu: nom, preset: pre });
    await modal(nom, `<p>${r.ok ? (r.simu ? 'Simulation : ' + r.n + ' réglage(s) auraient été changés.' : '✔ ' + r.n + ' réglage(s) appliqué(s) et vérifié(s).') : '⚠ ' + E(r.t)}</p>`, 'OK', ''); go('graph');
  };
  document.querySelectorAll('#page [data-g]').forEach(b => b.onclick = () => lancer(b.dataset.g, b.dataset.p));
  document.querySelectorAll('#page [data-r]').forEach(b => b.onclick = async () => {
    if (!await modal('Restaurer ' + b.dataset.r, '<p>Remet les réglages graphiques que tu avais avant VB OPTI (uniquement ceux qu\'il a changés).</p>', 'Restaurer')) return;
    const r = await api('grRestaurer', b.dataset.r); await modal('Restauration', `<p>${r.ok ? '✔ Réglages remis.' : '⚠ ' + E(r.t)}</p>`, 'OK', ''); go('graph'); });
  document.querySelectorAll('#page [data-all]').forEach(b => b.onclick = async () => {
    const pre = b.dataset.all, ci = ed.filter(g => g.existe && (pre === 'rest' ? g.applique : true));
    if (!ci.length) return modal('Mes jeux', '<p>Aucun jeu concerné (fichier introuvable ou rien à restaurer).</p>', 'OK', '');
    if (pre === 'rest') { if (!await modal('Tout restaurer', `<p>Remet les réglages d'origine de : <b>${ci.map(g => E(g.nom)).join(', ')}</b>.</p>`, 'Restaurer')) return;
      const R2 = []; for (const g of ci) R2.push(g.nom + ' : ' + ((await api('grRestaurer', g.nom)).ok ? 'remis' : '⚠ échec')); await modal('Restauration', '<ul>' + R2.map(x => `<li>${x}</li>`).join('') + '</ul>', 'OK', ''); return go('graph'); }
    const ps = []; for (const g of ci) ps.push([g.nom, await api('grPlan', { jeu: g.nom, preset: pre })]);
    const todo = ps.filter(x => x[1] && x[1].chg.length);
    if (!todo.length) return modal('Mes jeux', '<p>Tout est déjà réglé comme ça.</p>', 'OK', '');
    if (!await modal('Voici ce qui va changer', todo.map(x => montrer(x[0], x[1], pre)).join('') + '<p class="mut">Les jeux doivent être fermés. « Restaurer » remet tes valeurs.</p>', 'Tout appliquer')) return;
    const R2 = []; for (const x of todo) { const r = await api('grAppliquer', { jeu: x[0], preset: pre }); R2.push(`${E(x[0])} : ${r.ok ? '✔ ' + r.n + ' réglage(s)' : '⚠ ' + E(r.t)}`); }
    await modal('Terminé', '<ul>' + R2.map(x => `<li>${x}</li>`).join('') + '</ul>', 'OK', ''); go('graph'); });
};

// ---- Guide Radeon : cases à cocher mémorisées sur ce PC
const RADEON = [
  ['Dans AMD Software : Adrenalin', [
    ['Radeon Anti-Lag', 'Activé', "Réduit le délai entre ton clic et l'image. Prends « Anti-Lag » (pas « Anti-Lag+ »)."],
    ['Radeon Chill', 'Désactivé', 'Il bride volontairement tes FPS pour économiser de l\'énergie.'],
    ['Radeon Boost', 'Désactivé', 'Il baisse la résolution quand tu bouges la souris : image floue.'],
    ['Enhanced Sync', 'Désactivé', 'Peut causer des saccades dans certains jeux.'],
    ['Attendre l\'actualisation verticale (V-Sync)', 'Désactivé (ou « Amélioré si l\'appli le précise »)', 'Ajoute de la latence. Active FreeSync à la place si ton écran le gère.'],
    ['Radeon FreeSync', 'Activé (si ton écran le gère)', "Supprime le déchirement d'image sans la latence du V-Sync."],
    ['Qualité du filtrage de texture', 'Performances', 'Petit gain de FPS, différence visuelle quasi invisible.'],
    ['Optimisation du format de surface', 'Activé', 'Gain de FPS gratuit.'],
    ['Mode de tessellation', 'Optimisé AMD', 'Évite que les jeux abusent de la tesselation.'],
    ['Cache de shaders', 'Optimisé AMD', "Ne le réinitialise que si le jeu plante après une mise à jour du pilote."],
    ['Fluid Motion Frames (AFMF)', 'Désactivé en jeu compétitif', 'Il invente des images : plus fluide à l\'œil mais plus de latence. À éviter sur VALORANT et en tir.'],
    ['Image Sharpening', 'Au goût', 'Rend l\'image plus nette pour un coût d\'environ 1 % de FPS.']]],
  ['Smart Access Memory (gros gain sur ta RX 6650 XT + Ryzen 5000)', [
    ['Smart Access Memory activée', 'Activé', "Dans le BIOS de ta carte mère : « Above 4G Decoding » et « Re-Size BAR Support » activés. VB OPTI ne touche jamais au BIOS : fais-le toi-même. Adrenalin t'indique ensuite si SAM est actif."]]],
  ['Dans Windows (VB OPTI s\'en occupe dans « Smart Optimisation »)', [
    ['Mode Jeu Windows', 'Activé', 'Géré par VB OPTI.'], ['Game DVR / enregistrement en arrière-plan', 'Désactivé', 'Géré par VB OPTI.'],
    ['Planification GPU accélérée (HAGS)', 'Activée', 'Géré par VB OPTI (redémarrage nécessaire).'], ['Plan d\'alimentation', 'Performances ultimes', 'Géré par VB OPTI.']]],
  ['Selon le jeu', [
    ['FiveM / GTA V', 'DirectX 11 · fenêtré sans bordure', 'Plus stable et compatible avec l\'overlay de VB OPTI.'],
    ['VALORANT', 'Mode plein écran, pas de V-Sync', 'Jeu surtout limité par le processeur : active « Rendu multithread » dans le jeu.'],
    ['Fortnite', 'DirectX 11 (ou 12 si stable)', 'Le mode « Performances » du jeu donne le plus de FPS.']]]];
const rg = () => { try { return JSON.parse(localStorage.getItem('vbRadeon') || '{}'); } catch { return {}; } };
P.radeon = async () => {
  const st = rg(), tot = RADEON.reduce((a, s) => a + s[1].length, 0);
  $('#page').innerHTML = head('OPTIMISATION', 'Guide Radeon (RX 6650 XT)', "VB OPTI ne peut pas changer les réglages du logiciel AMD à ta place. Voici quoi mettre, avec une case à cocher pour suivre ce que tu as déjà fait.") +
    `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><b id="rp">${Object.values(st).filter(Boolean).length} / ${tot} faits</b><span><button class="b2" id="rd">Ouvrir le site des pilotes AMD</button></span></div></div>` +
    RADEON.map((s, i) => `<div class="card"><b>${E(s[0])}</b>${s[1].map((x, j) => `<label class="ck" style="align-items:flex-start;gap:12px"><span><input type="checkbox" data-k="${i}-${j}" ${st[i + '-' + j] ? 'checked' : ''}> <b>${E(x[0])}</b> → <span class="ok">${E(x[1])}</span><br><small class="mut" style="margin-left:24px">${E(x[2])}</small></span></label>`).join('')}</div>`).join('');
  document.querySelectorAll('#page [data-k]').forEach(c => c.onchange = () => { const o = rg(); o[c.dataset.k] = c.checked; try { localStorage.setItem('vbRadeon', JSON.stringify(o)); } catch {} $('#rp').textContent = Object.values(o).filter(Boolean).length + ' / ' + tot + ' faits'; });
  $('#rd').onclick = () => api('ouvrir', 'pilotes');
};

// ---- Mises à jour et nouveautés
const NOUV = [['2.13.2', ['Menu : le nom de ton PC et la photo de ton compte Microsoft, seulement dans le coin du menu. Le reste de l\'appli garde son image.']], ['2.13.1', ['Le score du tableau de bord compte maintenant le BIOS (mode UEFI, Secure Boot, TPM, XMP, double canal, HVCI, âge du BIOS). Chaque point à régler apparaît dans « À améliorer ».']], ['2.13.0', ['Tableau de bord en premier dans le menu. Analyse du PC : niveau de performance de ton PC et ce que ça donne dans tes jeux.', 'Appli plus rapide : lecture du matériel en parallèle et en cache, animations en pause en arrière-plan.']], ['2.12.0', ['Icônes à côté de chaque page du menu.']], ['2.11.0', ['Nouvelle page BIOS : bouton « Redémarrer dans le BIOS » (10 s, annulable) et diagnostic en lecture seule : UEFI, Secure Boot, TPM, XMP, double canal, HVCI, âge du BIOS.']], ['2.10.2', ['Analyse du PC : déco en orbite autour du bouton (cercles, icônes, sphère de points).']], ['2.10.1', ['« Analyse du PC » en haut du menu. Rien ne se lance tout seul : il faut cliquer sur « Lancer l\'analyse ».']], ['2.10.0', ['Mise à jour en un clic : « Installer maintenant » télécharge et lance le nouvel installeur (avec ton accord), et tu peux être prévenu au démarrage.', 'Erreurs claires : quand une action échoue, une fenêtre explique pourquoi avec « Copier l\'erreur ».', 'FPS : si le jeu n\'est pas reconnu en 12 s, détection automatique du jeu.']], ['2.9.1', ['Overlay FPS : VB OPTI choisit maintenant le vrai processus du jeu (et plus le lanceur anti-triche de Fortnite ou FiveM.exe), lit PresentMon plus solidement, et la page Overlay affiche l\'état du compteur en direct.']], ['2.9.0', ['Interrupteur « Je joue » : Normal, Performance ou Stream en un clic (accueil et Boost FPS), réglages détaillés repliés.', 'Mes jeux : un seul bouton « Lancer optimisé », le reste dans le menu ⋯.', 'Textes plus courts (le détail s\'affiche au survol).', 'Vérifier que tout marche : le résultat copié contient aussi la version, Windows et l\'état des options.', 'Installeur en français avec icône, lancement de l\'appli à la fin.']], ['2.8.1', ['Ventilateurs : une carte par ventilateur avec hélice qui tourne selon la vitesse, noms en français, températures colorées, mise à jour automatique toutes les 6 secondes.']], ['2.8.0', ['Menu simplifié : 7 pages visibles, le reste rangé dans « Plus ». Pages inutiles retirées du menu. Titres seuls (la description s\'affiche au survol) et le détail du mode sans délai est replié.']], ['2.7.0', ['Après la partie : VB OPTI explique pourquoi ton jeu a ramé (processeur, mémoire, chauffe, micro-blocages). Mode stream / enregistrement (Medal, OBS). Conseils de ventilation. Sauvegarde et partage de tes réglages par fichier ou par code.']], ['2.6.2', ['Fiabilité : si une page ne peut pas se charger, un message clair avec « Réessayer » s\'affiche au lieu d\'une page vide, et l\'erreur est notée dans le journal. Les 32 pages ont été ouvertes une par une sans erreur.']], ['2.6.1', ['Moins de chutes de FPS : pendant un jeu, la fenêtre de VB OPTI se réduit et coupe toutes ses animations, les commandes PowerShell passent en priorité basse, le ping de l\'overlay ne lance plus de programme, et les vérifications sont deux fois moins fréquentes.']], ['2.6.0', ['Boost FPS / mode sans délai : minuteur système à 0,5 ms pendant la partie, vidage du cache mémoire de Windows quand la mémoire libre devient faible, SysMain en pause. Notifications avec l\'icône de l\'appli.']], ['2.4.1', ['Mes parties : la page montre si un jeu est détecté en ce moment, une partie est sauvegardée pendant le jeu (même si VB OPTI est fermé), et la case recharge la page.']], ['2.4.0', ['Ventilateurs et températures : bouton pour installer LibreHardwareMonitor (téléchargé seulement quand tu cliques) afin de lire les vitesses des ventilateurs et les températures de la carte mère. Page « Packs graphiques » retirée.']], ['2.3.0', ['Chargement plus rapide : les réglages et les icônes sont lus pendant l\'ouverture de la fenêtre, et les pages déjà vues s\'affichent instantanément (elles se mettent à jour toutes seules si Windows a changé).']], ['2.2.0', ['Le vert menthe est de retour (boutons, cercle du score, menu) sur le fond gris et noir. Démarrage : la case Activé/Désactivé est plus fiable et explique l\'erreur si Windows refuse.']], ['2.1.0', ['Retour au noir avec fond gris et accent blanc. Animations plus riches : changement de page en fondu, reflet sur les boutons, cartes qui se soulèvent, menu qui glisse, fenêtres qui rebondissent.']], ['2.0.0', ['Mode sans délai / boost FPS au maximum : Wi-Fi, PCIe et USB sans économie d\'énergie, boost processeur agressif, réseau sans fusion de paquets, carte graphique puissante forcée pour le jeu. Tout est remis à la fermeture du jeu (et au prochain lancement si l\'appli a planté).']], ['1.9.0', ['Boost FPS et mode sans délai : les applications en fond (navigateur, Spotify, Discord…) passent en priorité basse et rendent leur mémoire au jeu, Recherche Windows et télémétrie en pause. Tout est remis ensuite.']], ['1.8.0', ['4 nouveaux réglages Windows : applications jamais bridées, priorité du jeu au premier plan, minuteur système précis, transparence. Ils font partie de « Optimiser mon PC », du score et de la page Réglages Windows, et sont tous annulables.']], ['1.7.0', ['Mode sans délai et boost FPS renforcés : priorité des jeux pour Windows, réseau non bridé, processeur à 100 %, Wi-Fi sans économie d\'énergie. Tout est remis à la fermeture du jeu.']], ['1.6.1', ['Correction : un clic dans le menu ouvrait par erreur le message « Fichier de réglages introuvable ».']], ['1.6.0', ['Accueil encore plus épuré : score, bouton et liste « À améliorer ».', 'Redémarrage : si un réglage (HAGS, effets visuels) a besoin d\'un redémarrage, l\'accueil te le dit avec un bouton Redémarrer.', 'Pendant un jeu, VB OPTI se fait discret : priorité basse, caches vidés, une seule lecture des capteurs toutes les 5 à 10 secondes.', 'RedM retiré, image FiveM ajoutée, police grasse remise.']],['1.5.0', ['Interface simplifiée : tableau de bord épuré, menu avec l\'essentiel en haut et le reste replié, texte plus léger et plus lisible, réglages expliqués en français simple.']], ['1.4.0', ['Nouvelle palette : fond ardoise moins noir, accent menthe, boutons et anneau du score en dégradé.']], ['1.3.0', ['Bannières colorées pour chaque jeu, avec la vraie icône du jeu lue sur ton PC.', 'Couleurs de statut (vert, orange, rouge), anneau du score coloré, courbes colorées.', '8 couleurs au choix dans Infos PC.', 'Défilement amélioré : apparition des blocs, barre de progression, bouton retour en haut.', 'Mesure des FPS de l\'interface et option de déblocage pour les écrans 120/144 Hz.']], ['1.2.0', ['Vérifier que tout marche : test réel de chaque réglage.', 'Historique et restauration au même endroit.', 'Nouveau score PC avec boutons « Corriger ».', 'Installation du compteur FPS en 1 clic.', 'Lancement en administrateur automatique.', 'Plan Performances ultimes reconnu en français.']], ['1.1.0', ['Page « Mes jeux » avec temps de jeu et lancement optimisé.', 'Graphismes des jeux : FiveM, GTA V et Fortnite en un clic, avec restauration.', 'Guide Radeon pour la RX 6650 XT.', 'Alerte de surchauffe et mode concentration pendant les jeux.', 'Mises à jour et rapport à copier pour demander de l\'aide.', 'Interface noir et blanc plus fluide, avec animations et police Montserrat.', 'Menu réorganisé par thèmes.']], ['1.0.0', ['Première version : optimisation en 1 clic, restauration, nettoyage, FPS boost, overlay, analyse du PC.']]];
P.maj = async () => {
  const m = await api('majInfo');
  $('#page').innerHTML = head('SYSTÈME', 'Mises à jour et nouveautés', 'VB OPTI ne se connecte à Internet que quand tu cliques sur « Vérifier ».') +
    `<div class="card"><b>Version installée : ${E(m.version)}</b>
    <p class="mut">Pour recevoir les mises à jour, indique le dépôt GitHub où tu publies VB OPTI (format <b>pseudo/depot</b>).</p>
    <div class="row" style="justify-content:flex-start"><input id="dp" placeholder="pseudo/depot" value="${E(m.depot)}" style="background:#12151a;border:1px solid #2b303a;color:#eee;border-radius:8px;padding:8px;min-width:240px"><button class="b2" id="ds">Enregistrer</button><button class="b1" id="vv">Vérifier les mises à jour</button></div><p><label><input type="checkbox" id="ma"> Me prévenir au démarrage s'il y a une nouvelle version <small class="mut">(une seule vérification, rien n'est installé sans ton accord)</small></label></p><p id="mr"></p></div>
    ${NOUV.map(n => `<div class="card"><b>Version ${n[0]}</b><ul>${n[1].map(x => `<li>${E(x)}</li>`).join('')}</ul></div>`).join('')}`;
  api('majAutoGet').then(v => { if ($('#ma')) $('#ma').checked = v; }); $('#ma').onchange = e => api('majAutoSet', e.target.checked);
  $('#ds').onclick = async () => ok(await api('majDepot', $('#dp').value) ? 'Enregistré.' : 'Format invalide : écris pseudo/depot.');
  $('#vv').onclick = async () => {
    $('#mr').innerHTML = '<span class="mut">Vérification…</span>';
    const r = await api('majVerif'), M = { depot: 'Indique d\'abord ton dépôt GitHub ci-dessus.', aucune: 'Aucune version publiée sur ce dépôt pour le moment.', reseau: 'Pas de connexion à Internet.' };
    if (r.err) return $('#mr').innerHTML = `<span class="warn">${E(M[r.err] || 'Vérification impossible (' + r.err + ').')}</span>`;
    $('#mr').innerHTML = r.neuf ? `<span class="ok">● Version ${E(r.v)} disponible.</span><br><span class="mut">${E(r.notes).replace(/\n/g, '<br>')}</span><div class="row" style="justify-content:flex-start">${r.setup ? '<button class="b1" id="mi">Installer maintenant</button>' : ''}<button class="b2" id="mo">Ouvrir la page de téléchargement</button></div>` : `<span class="ok">✔ Tu as la dernière version (${E(r.v)}).</span>`;
    if (r.neuf) $('#mo').onclick = () => api('majOuvrir', r.url);
    if (r.neuf && r.setup) $('#mi').onclick = async () => {
      if (!await modal('Installer la version ' + E(r.v), '<p>VB OPTI télécharge l\'installeur depuis GitHub (' + Math.round(r.taille / 1048576) + ' Mo), le lance, puis se ferme. Tes réglages sont gardés.</p>', 'Installer')) return;
      $('#mi').disabled = true; $('#mr').insertAdjacentHTML('beforeend', '<br><span class="mut">Téléchargement…</span>');
      const x = await api('majInstaller', r.setup); if (!x.ok) { $('#mi').disabled = false; erreur('Mise à jour impossible', x.t); }
    };
  };
};

// ---- Options supplémentaires sur des pages existantes
const fpsAvant = P.fps;
P.fps = async () => {
  await fpsAvant(); const c = await api('fpsGet');
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><label><input type="checkbox" id="cc" ${c.conc ? 'checked' : ''}> <b>🔕 Mode concentration</b> <small class="mut">— uniquement quand un jeu est lancé</small></label>
    <p class="mut">Coupe les notifications Windows pendant ta partie (plus de pop-ups qui te sortent du jeu), puis les remet à la fermeture du jeu. Si VB OPTI plante, elles sont remises au prochain lancement.</p></div>
  <div class="card"><label><input type="checkbox" id="al" ${c.alerte ? 'checked' : ''}> <b>🌡 Alerte de surchauffe</b> <small class="mut">— uniquement quand un jeu est lancé</small></label>
    <p class="mut">Mesure la température toutes les 15 secondes pendant un jeu et te prévient (notification + bip) si elle dépasse le seuil. Windows ne permet pas toujours de lire la température d'un processeur ou d'une carte AMD : si elle est « n/d » sur la page Santé du PC, l'alerte ne peut pas se déclencher.</p>
    <p>Seuil : <input type="number" id="se" min="60" max="100" value="${c.seuil || 85}" style="width:70px;background:#12151a;border:1px solid #2b303a;color:#eee;border-radius:8px;padding:6px"> °C</p></div>`);
  $('#cc').onchange = e => api('fpsSet', { conc: e.target.checked });
  $('#al').onchange = e => api('fpsSet', { alerte: e.target.checked });
  $('#se').onchange = e => api('fpsSet', { seuil: Number(e.target.value) });
};
const santeAvant = P.sante;
P.sante = async () => {
  await santeAvant();
  $('#page').insertAdjacentHTML('beforeend', `<div class="card" id="tp"><b>Températures</b><p class="mut" id="tt">Mesure en cours…</p><div id="tg"></div></div>`);
  const h = { cpu: [], gpu: [] }, f = a => { while (a.length < 30) a.unshift(0); return a.slice(-30); };
  const t = setInterval(async () => {
    if (!$('#tp')) return clearInterval(t); const x = await api('temps'); if (!$('#tp')) return;
    if (x.cpu != null) h.cpu.push(x.cpu); if (x.gpu != null) h.gpu.push(x.gpu); h.cpu = h.cpu.slice(-30); h.gpu = h.gpu.slice(-30);
    $('#tt').innerHTML = `CPU : <b>${x.cpu != null ? x.cpu + ' °C' : 'n/d'}</b> · GPU : <b>${x.gpu != null ? x.gpu + ' °C' : 'n/d'}</b>` + (x.cpu == null && x.gpu == null ? '<br><small>Windows ne donne pas ces températures sur ce PC (fréquent avec AMD). Utilise HWiNFO ou Adrenalin pour les voir.</small>' : '');
    $('#tg').innerHTML = (h.cpu.length ? '<small class="mut">CPU</small>' + spark(f([...h.cpu]).map(v => v ? v : 0), '#ff8a5c') : '') + (h.gpu.length ? '<small class="mut">GPU</small>' + spark(f([...h.gpu]).map(v => v ? v : 0), '#b388ff') : '');
  }, 3000);
};
const infosAvant = P.infos;
P.infos = async () => {
  await infosAvant();
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><b>Demander de l'aide</b><p class="mut">Copie un résumé de ton PC, de tes réglages et des dernières erreurs. Colle-le dans un salon d'aide (rien n'est envoyé tout seul).</p><button class="b1" id="rap">📋 Copier le rapport</button></div>`);
  $('#rap').onclick = async () => { await api('rapport'); ok('Rapport copié : tu peux le coller (Ctrl+V).'); };
};


// ---- Historique unique et « Tout remettre comme avant »
P.histo = async () => {
  const h = await api('histo');
  const vide = !h.win.length && !h.graph.length && !h.actions.length;
  $('#page').innerHTML = head('SYSTÈME', 'Historique et restauration', "Tout ce que VB OPTI a modifié sur ce PC, au même endroit. Chaque ligne peut être annulée.") +
    `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><div><b>Tout remettre comme avant</b><p class="mut" style="margin:4px 0 0">Annule les réglages Windows, les graphismes des jeux, le DNS et les programmes de démarrage modifiés. Ferme tes jeux avant.</p></div><button class="b1" id="ta" ${vide ? 'disabled' : ''}>↺ Tout remettre</button></div></div>
    <div class="card"><b>Réglages Windows</b><ul>${h.win.slice().reverse().map(x => `<li>${new Date(x.t).toLocaleString('fr-BE')} — ${E(OPT[x.k] ? OPT[x.k].t.split(' — ')[0] : x.k)} : ${E(lib(x.k, x.avant))} → <b>${E(lib(x.k, x.apres))}</b></li>`).join('') || '<li class="mut">Aucune modification</li>'}</ul></div>
    <div class="card"><b>Graphismes des jeux</b><ul>${h.graph.map(x => `<li>${E(x.jeu)} — ${x.preset === 'fps' ? 'FPS max' : 'Équilibré'} (${x.n} réglages) — ${new Date(x.date).toLocaleDateString('fr-BE')} <button class="b2 mini" onclick="go('graph')">Gérer</button></li>`).join('') || '<li class="mut">Aucune modification</li>'}</ul></div>
    <div class="card"><b>DNS et démarrage</b><ul>${h.actions.map((x, i) => `<li>${new Date(x.t).toLocaleString('fr-BE')} — ${E(x.txt)} <button class="b2 mini" data-u="${i}">Annuler</button></li>`).join('') || '<li class="mut">Aucune modification</li>'}</ul></div>
    ${h.conc ? '<div class="card"><b class="warn">Mode concentration en cours</b><p class="mut">Les notifications Windows sont coupées : elles reviennent à la fermeture du jeu.</p></div>' : ''}`;
  document.querySelectorAll('#page [data-u]').forEach(b => b.onclick = async () => { const r = await api('annulerAction', Number(b.dataset.u)); if (!r) await modal('Annuler', "<p>Windows n'a pas pris l'annulation (lance VB OPTI en administrateur).</p>", 'OK', ''); go('histo'); });
  $('#ta').onclick = async () => {
    if (!await modal('Tout remettre comme avant', '<p>VB OPTI va annuler toutes ses modifications (réglages Windows, graphismes, DNS, démarrage). Tes jeux doivent être fermés.</p>', 'Tout remettre')) return;
    const r = await api('toutRemettre');
    await modal('Terminé', `<ul><li>Réglages Windows remis : <b>${r.win}</b></li><li>Jeux remis : <b>${r.graph.join(', ') || 'aucun'}</b></li><li>DNS / démarrage remis : <b>${r.actions}</b></li></ul>${r.echecs.length ? '<p class="warn">⚠ Non remis : ' + r.echecs.map(E).join(' · ') + '</p>' : ''}`, 'OK', ''); go('histo'); };
};

// ---- Overlay : installation du compteur FPS en 1 clic
const ovAvant = P.overlay;
P.overlay = async () => {
  await ovAvant(); const pm = await api('pmEtat'), b = $('#pd'); if (!b) return;
  b.insertAdjacentHTML('beforebegin', `<button class="b1" id="pi">${pm.present ? '↻ Mettre à jour' : '⬇ Installer'} le compteur FPS</button>`);
  $('#pi').onclick = async () => {
    if (!await modal('Installer le compteur FPS', '<p>VB OPTI va télécharger <b>PresentMon</b> (outil gratuit et open source) depuis sa page officielle GitHub, puis le ranger dans son dossier. C\'est la seule connexion Internet de cette action.</p>', 'Télécharger')) return;
    $('#pi').disabled = true; $('#pi').textContent = 'Téléchargement…';
    const r = await window.vb.api('pmInstaller');
    await modal('Compteur FPS', `<p>${r.ok ? '✔ PresentMon ' + E(r.v) + ' installé. Lance un jeu en fenêtré sans bordure : les FPS s\'affichent.' : '⚠ ' + E(r.t) + ' Tu peux aussi utiliser le bouton « Ouvrir la page de téléchargement ».'}</p>`, 'OK', ''); go('overlay'); };
};

const infosAvant2 = P.infos;
P.infos = async () => {
  await infosAvant2(); const pr = await api('prefsGet');
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><b>Fluidité de l'interface</b><p class="mut">VB OPTI affiche autant d'images par seconde que ton écran en est capable (120 ou 144 Hz si ton écran les gère). Il ne peut pas dépasser la fréquence de ton écran.</p>
    <p>Mesure en direct : <b id="fm" style="font-size:20px">…</b> <button class="b2 mini" id="fr">Mesurer</button></p>
    <p><label><input type="checkbox" id="fl" ${pr.fluide ? 'checked' : ''}> <b>Débloquer la limite d'images</b> <small class="mut">— expérimental : coupe la synchronisation d'écran. Redémarre l'app pour l'appliquer.</small></label></p></div>`);
  const mes = async () => { $('#fm').textContent = '…'; const v = await window.vbFluidite(); if ($('#fm')) $('#fm').innerHTML = v + ' FPS'; };
  mes(); $('#fr').onclick = mes;
  $('#fl').onchange = async e => { await api('prefsSet', { fluide: e.target.checked }); ok('Enregistré : redémarre VB OPTI pour appliquer.'); };
};


// ---- Après la partie : pourquoi ça a ramé
P.analyse = async () => {
  const l = [...await api('analyses')].reverse();
  const carte = (a, grand) => `<div class="card"><b>${E(a.jeu)}</b> <small class="mut">${new Date(a.debut).toLocaleString('fr-BE')} · ${dur(a.fin - a.debut)}</small>
    <div class="row" style="justify-content:flex-start;flex-wrap:wrap;margin:10px 0"><span class="pill pw">CPU moyen ${a.cpuMoy} %</span><span class="pill pw">CPU max ${a.cpuMax} %</span><span class="pill pw">RAM max ${a.ramMax} %</span>${a.tmax ? `<span class="pill pw">Chauffe max ${a.tmax} °C</span>` : ''}<span class="pill pw">${a.freezes} micro-blocage(s)</span></div>
    <ul>${a.causes.map(x => `<li>${E(x)}</li>`).join('')}</ul></div>`;
  $('#page').innerHTML = head('SURVEILLANCE', 'Après la partie', "Pourquoi ton jeu a ramé : VB OPTI mesure ton PC pendant la partie et te l'explique à la fin. Tout reste sur ton PC.") +
    (l.length ? carte(l[0], true) + (l.length > 1 ? `<b class="mut">PARTIES PRÉCÉDENTES</b><div style="margin-top:8px"></div>` + l.slice(1, 6).map(a => carte(a)).join('') : '')
      : `<div class="card"><p>Aucune analyse pour l'instant. Laisse VB OPTI ouvert, joue au moins 2 minutes, puis ferme le jeu : le résultat apparaît ici (et dans une notification).</p><p class="mut">Pour une analyse complète, active « Suivi des parties » (Mes parties), « Micro-freezes » et l'alerte de température (FPS boost).</p></div>`);
};

// ---- Sauvegarde et partage des réglages
const importer = async (r) => { if (!r) return; if (r.err) return ok(r.err);
  if (!r.diff.length) return ok('Réglages importés. Les réglages Windows sont déjà identiques.');
  if (await modal('Importer', `<p>Profils et préférences importés. Réglages Windows différents :</p><ul>${r.diff.map(x => `<li>${OPT[x.k].t} : ${lib(x.k, x.de)} → <b>${lib(x.k, x.a)}</b></li>`).join('')}</ul><p>Les appliquer ?</p>`, 'Appliquer')) { const a = await api('importAppliquer', r.diff); ok(a ? 'Appliqué.' : 'Non appliqué.'); } };
P.sauv = async () => {
  $('#page').innerHTML = head('SYSTÈME', 'Sauvegarde et partage', "Garde tes réglages VB OPTI (réglages Windows, profils, FPS boost, overlay) pour les remettre après une réinstallation, ou donne-les à un ami. Rien n'est envoyé sur Internet.") +
    `<div class="card"><b>Dans un fichier</b><p class="mut">Pour garder une copie sur ton PC.</p><div class="row" style="justify-content:flex-start"><button class="b1" id="sx">Enregistrer un fichier</button><button class="b2" id="si">Importer un fichier</button></div></div>
    <div class="card"><b>Avec un code à partager</b><p class="mut">Copie un code, colle-le dans Discord ; ton ami le copie puis clique sur « Coller un code ». Tu vois ce qui va changer avant d'appliquer.</p><div class="row" style="justify-content:flex-start"><button class="b1" id="sc">Copier mon code</button><button class="b2" id="sv">Coller un code</button></div></div>`;
  $('#sx').onclick = async () => { if (await api('exporterReglages')) ok('Réglages enregistrés.'); };
  $('#si').onclick = async () => importer(await api('importerReglages'));
  $('#sc').onclick = async () => { await api('partageCopier'); ok('Code copié : colle-le où tu veux (Ctrl+V).'); };
  $('#sv').onclick = async () => importer(await api('partageColler'));
};

// ---- Interrupteur « Je joue » : 3 profils en un clic
const PROF = {
  normal: { l: 'Normal', d: 'Rien de spécial pendant les jeux', v: { actif: false, lat: false, stream: false, conc: false } },
  perf: { l: 'Performance', d: 'Boost FPS + sans délai + silence', v: { actif: true, lat: true, stream: false, conc: true } },
  stream: { l: 'Stream', d: 'Boost, en gardant OBS fluide', v: { actif: true, lat: true, stream: true, conc: true } }
};
const profilDe = c => c.stream && c.actif ? 'stream' : c.actif ? 'perf' : 'normal';
const profilHtml = c => `<div class="card" id="jp"><b>Je joue</b><div class="seg">${Object.entries(PROF).map(([k, p]) => `<button class="${profilDe(c) === k ? 'b1' : 'b2'}" data-pf="${k}" title="${E(p.d)}">${p.l}</button>`).join('')}</div><p class="mut" id="jpd">${PROF[profilDe(c)].d}</p></div>`;
const profilLier = root => root.querySelectorAll('[data-pf]').forEach(b => b.onclick = async () => {
  await api('fpsSet', PROF[b.dataset.pf].v); ok('Profil « ' + PROF[b.dataset.pf].l + ' » activé.');
  root.querySelectorAll('[data-pf]').forEach(x => x.className = x === b ? 'b1' : 'b2'); const d = root.querySelector('#jpd'); if (d) d.textContent = PROF[b.dataset.pf].d;
});
const fpsAvant2 = P.fps;
P.fps = async () => {
  await fpsAvant2(); const c = await api('fpsGet'), pg = $('#page'), kids = [...pg.children], h = kids.shift();
  const det = document.createElement('details'); det.className = 'plus'; det.innerHTML = '<summary>Réglages détaillés</summary>'; kids.forEach(k => det.appendChild(k));
  pg.appendChild(det); h.insertAdjacentHTML('afterend', profilHtml(c)); profilLier(pg);
};
const dashAvant = P.dash;
P.dash = async () => {
  await dashAvant(); const c = await api('fpsGet'), pg = $('#page'), h = pg.firstElementChild;
  if (h && !$('#jp')) { h.insertAdjacentHTML('afterend', profilHtml(c)); profilLier(pg); }
};


// ---- Analyse du PC : déco orbitale autour du bouton (le clic reste nécessaire)
const ORB = [
  ['power', '17%;top:18%', '<path d="M12 3v8"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>'],
  ['timer', '46%;top:6%', '<circle cx="12" cy="13" r="7"/><path d="M12 13l3-3M10 3h4"/>'],
  ['chip', '80%;top:16%', '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>'],
  ['doc', '21%;top:72%', '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M9.5 12h6M9.5 16h6"/>'],
  ['fus', '46%;top:78%', '<path d="M12 3c3 2 5 5 5 9l-2 3H9l-2-3c0-4 2-7 5-9z"/><circle cx="12" cy="10" r="1.5"/><path d="M9 18l-1 3M15 18l1 3"/>'],
  ['wifi', '78%;top:72%', '<path d="M3 9a14 14 0 0 1 18 0M6 12.5a9.5 9.5 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1"/>']
];
const scanAvant2 = P.scan;
P.scan = async () => {
  await scanAvant2();
  const h = $('#page').firstElementChild;
  h.insertAdjacentHTML('afterend', `<div class="orb"><i class="rg r1"></i><i class="rg r2"></i><i class="sph"></i>${ORB.map(([, pos, d]) => `<span class="ic" style="left:calc(${pos.split(';')[0]} - 7.5%);top:calc(${pos.split('top:')[1]} - 7.5%)"><svg viewBox="0 0 24 24">${d}</svg></span>`).join('')}<button class="go" id="sgo">🔍 Lancer l'analyse</button></div>`);
  const s1 = $('#s1'); $('#sgo').onclick = () => { if (s1 && !s1.disabled) s1.click(); };
  new MutationObserver(() => { const g = $('#sgo'); if (g) { g.disabled = s1.disabled; g.textContent = s1.disabled ? 'Analyse en cours…' : '🔍 Lancer l\'analyse'; } }).observe(s1, { attributes: true, attributeFilter: ['disabled'] });
  s1.style.display = 'none';
};

// ---- Page BIOS : redémarrer dans le BIOS + diagnostic (lecture seule)
P.bios = async () => {
  $('#page').innerHTML = head('DIAGNOSTIC', 'BIOS', "Lecture seule : VB OPTI ne modifie jamais le BIOS.") + `<div class="card"><b>Redémarrer dans le BIOS</b><p class="mut">Le PC redémarre directement dans le menu du BIOS (UEFI), sans toucher à Suppr ou F2.</p><button class="b1" id="bg">↻ Redémarrer dans le BIOS</button></div><div class="card mut" id="bd">Diagnostic en cours…</div>`;
  $('#bg').onclick = async () => {
    if (!await modal('Redémarrer dans le BIOS ?', '<p>Enregistre ton travail et ferme tes jeux. Le PC redémarre dans <b>10 secondes</b> directement dans le BIOS. Tu pourras annuler pendant ces 10 secondes.</p>', 'Redémarrer')) return;
    const r = await api('biosRedemarrer'); if (!r.ok) return erreur('Redémarrage impossible', r.t);
    if (!await modal('Redémarrage dans 10 secondes…', '<p>Le PC va ouvrir le BIOS. Clique sur « Annuler » pour rester sous Windows.</p>', 'Laisser faire', 'Annuler')) { await api('biosAnnuler'); ok('Redémarrage annulé.'); }
  };
  const d = await api('biosDiag'); if (!$('#bd')) return;
  const I = { ok: ['✔', 'ok'], warn: ['⚠', 'warn'], info: ['ℹ', 'mut'] }, n = d.items.filter(x => x.etat === 'warn').length;
  $('#bd').outerHTML = `<div class="card"><b>Diagnostic du BIOS</b> <span class="${n ? 'warn' : 'ok'}">${n ? n + ' point(s) à voir' : 'Tout est bon'}</span><p class="mut">${E(d.carte)} · BIOS ${E(d.ver)}${d.date ? ' (' + E(d.date) + ')' : ''}</p>
    <ul class="dg">${d.items.map(x => `<li><span class="${I[x.etat][1]}">${I[x.etat][0]}</span> <b>${E(x.t)}</b><br><small class="mut">${E(x.d)}</small></li>`).join('')}</ul>
    <div class="row" style="justify-content:flex-start"><button class="b2" id="bc">📋 Copier le diagnostic</button><button class="b2" id="bm">Page BIOS MSI (B550 Gaming Plus)</button></div></div>
    <div class="card"><b>À vérifier dans le BIOS</b><ul class="dg"><li><b>XMP / DOCP</b> : RAM à sa vitesse annoncée.</li><li><b>Resizable BAR + Above 4G Decoding</b> : FPS en plus sur ta RX 6650 XT.</li><li><b>fTPM + Secure Boot</b> : requis par VALORANT.</li><li><b>Pompe de ton watercooling</b> : branche-la sur le header PUMP_FAN ou en 100 % fixe, jamais en vitesse automatique.</li></ul></div>`;
  $('#bc').onclick = () => { navigator.clipboard.writeText(['VB OPTI — BIOS', d.carte + ' · ' + d.ver + ' ' + d.date, ...d.items.map(x => `[${x.etat}] ${x.t} : ${x.d}`)].join('\n')); ok('Diagnostic copié.'); };
  $('#bm').onclick = () => api('ouvrir', 'biosMsi');
};

// ---- Analyse du PC : niveau de performance de ton PC (affiché après un clic sur « Lancer l'analyse »)
const scanAvant3 = P.scan;
P.scan = async () => {
  await scanAvant3();
  const s1 = $('#s1'), rs = $('#rs'); if (!s1 || !rs) return;
  rs.insertAdjacentHTML('beforebegin', '<div id="pf"></div>');
  const col = v => v >= 70 ? 'var(--ok)' : v >= 40 ? 'var(--warn)' : 'var(--bad)';
  s1.addEventListener('click', async () => {
    $('#pf').innerHTML = '<div class="card mut">Mesure du niveau de ton PC…</div>';
    const r = await api('perfNiveau'); if (!$('#pf')) return;
    $('#pf').innerHTML = `<div class="card"><b>Niveau de ton PC</b> <span style="color:${col(r.global)}"><b>${r.global}/100 · ${E(r.label)}</b></span><small class="mut"> (estimation d'après tes composants)</small>
      ${r.parts.map(p => `<div style="margin:10px 0"><div class="row" style="justify-content:space-between"><span><b>${E(p[0])}</b> <small class="mut">${E(p[1])}</small></span><span style="color:${col(p[2])}">${E(p[3])}</span></div><div class="bar"><i style="width:${p[2]}%;background:${col(p[2])}"></i></div></div>`).join('')}
      <b>Dans les jeux</b><ul>${r.jeux.map(j => `<li>${E(j.nom)} : <b>${E(j.e)}</b></li>`).join('')}</ul>${r.remarques.length ? `<ul class="warn">${r.remarques.map(t => `<li>${E(t)}</li>`).join('')}</ul>` : ''}</div>`;
  });
};

document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('cache', document.hidden));
window.addEventListener('blur', () => document.documentElement.classList.add('cache')); window.addEventListener('focus', () => document.documentElement.classList.remove('cache'));

const dashAvant3 = P.dash;
P.dash = async () => { await dashAvant3(); if (typeof appliquerCompte === 'function') appliquerCompte(); };
