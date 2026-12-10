// Pages ajoutées : Graphismes des jeux, Guide Radeon, Mises à jour et nouveautés + options (concentration, surchauffe, rapport)
const LB = { ShadowQuality: 'Ombres', ReflectionQuality: 'Reflets', TextureQuality: 'Textures', ParticleQuality: 'Particules', WaterQuality: 'Eau', GrassQuality: 'Herbe', ShaderQuality: 'Shaders', Tessellation: 'Tesselation', SSAO: 'Occlusion ambiante (SSAO)', MSAA: 'Anti-aliasing MSAA', MSAAFragments: 'MSAA (détail)', MSAAQuality: 'MSAA (qualité)', ReflectionMSAA: 'MSAA des reflets', AnisotropicFiltering: 'Filtrage anisotrope', PostFX: 'Post-traitement', DoF: 'Profondeur de champ', MotionBlurStrength: 'Flou de mouvement', VSync: 'V-Sync', Shadow_SoftShadows: 'Ombres douces', Shadow_ParticleShadows: 'Ombres des particules', Shadow_LongShadows: 'Ombres longues', UltraShadows_Enabled: 'Ombres ultra', FXAA_Enabled: 'FXAA', TXAA_Enabled: 'TXAA', Lighting_FogVolumes: 'Brouillard volumétrique',
  'sg.ViewDistanceQuality': "Distance d'affichage", 'sg.ShadowQuality': 'Ombres', 'sg.AntiAliasingQuality': 'Anti-aliasing', 'sg.TextureQuality': 'Textures', 'sg.EffectsQuality': 'Effets', 'sg.PostProcessQuality': 'Post-traitement', 'sg.FoliageQuality': 'Feuillage', 'sg.ShadingQuality': 'Ombrage', bUseVSync: 'V-Sync' };
const lbl = k => LB[k] || k;

P.graph = async () => {
  const [L, IC] = await Promise.all([api('grInfo'), iconesVite()]);
  const ed = L.filter(g => g.edit), gd = L.filter(g => g.guide);
  $('#page').innerHTML = head('ESSENTIEL', 'Graphismes des jeux', 'Gagne des FPS en un clic. Tu vois ce qui change avant, et tu peux tout annuler.') +
    `<div class="card"><b>Tous mes jeux d'un coup</b><p class="mut">Ferme tes jeux avant d'appliquer.</p>
    <div class="row" style="justify-content:flex-start"><button class="b1" data-all="eq">Équilibré pour tous</button><button class="b2" data-all="fps">FPS max pour tous</button><button class="b2" data-all="rest">↺ Tout restaurer</button></div></div>
    <div class="gj">${ed.map(g => `<div class="card ${g.detecte ? '' : 'off'}">${gBan(g.nom, IC[g.nom], g.existe ? '● Fichier de réglages trouvé' : '○ Fichier introuvable (lance le jeu une fois)')}<div class="gc">
      ${g.applique ? `<div class="al">Préréglage <b>${({ fps: 'FPS max', lat: 'Latence minimale' }[g.applique.preset] || 'Équilibré')}</b> appliqué le ${new Date(g.applique.date).toLocaleDateString('fr-BE')} (${g.applique.n} réglages).</div>` : ''}
      <div class="row">${g.presets.map(p => `<button class="${p.k === 'eq' ? 'b1' : 'b2'}" data-g="${E(g.nom)}" data-p="${p.k}" ${g.existe ? '' : 'disabled'} title="${E(p.d)}">${E(p.l)}${p.n ? ` <small>(${p.n})</small>` : ' ✓'}</button>`).join('')}${g.applique ? `<button class="b2" data-r="${E(g.nom)}">↺ Restaurer</button>` : ''}</div></div></div>`).join('')}
    ${gd.map(g => `<div class="card ${g.detecte ? '' : 'off'}">${gBan(g.nom, IC[g.nom], 'Guide : réglages à faire dans le jeu')}<div class="gc"><ul>${g.guide.map(x => `<li>${E(x)}</li>`).join('')}</ul></div></div>`).join('')}</div>`;
  const montrer = (nom, p, pre) => `<b>${E(nom)}</b> — ${({ fps: 'FPS max', lat: 'Latence minimale' }[pre] || 'Équilibré')} :<ul>${p.chg.slice(0, 12).map(x => `<li>${E(lbl(x.k))} : ${E(x.de)} → <b>${E(x.a)}</b></li>`).join('')}${p.chg.length > 12 ? `<li class="mut">… et ${p.chg.length - 12} autres</li>` : ''}</ul>`;
  const lancer = async (nom, pre) => {
    const p = await api('grPlan', { jeu: nom, preset: pre });
    if (!p || p.absent) return modal(nom, '<p>Fichier de réglages introuvable. Lance le jeu une fois, ferme-le, puis réessaie.</p>', 'OK', '');
    if (!p.chg.length) return modal(nom, '<p>Déjà réglé comme ça : rien à changer.</p>', 'OK', '');
    if (!await modal('Voici ce qui va changer', montrer(nom, p, pre) + '<p class="mut">Le jeu doit être fermé. Une copie de ton fichier est gardée, et « Restaurer » remet tes valeurs.</p>', 'Appliquer')) return;
    const r = await api('grAppliquer', { jeu: nom, preset: pre });
    await modal(nom, `<p>${r.ok ? (r.simu ? 'Simulation : ' + r.n + ' réglage(s) auraient été changés.' : '✔ ' + r.n + ' réglage(s) appliqué(s) et vérifié(s).') : '⚠ ' + E(r.t)}</p>`, 'OK', ''); go('graph');
  };
  document.querySelectorAll('#page [data-g][data-p]').forEach(b => b.onclick = () => lancer(b.dataset.g, b.dataset.p));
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
  ['Smart Access Memory (gros gain avec un Ryzen récent)', [
    ['Smart Access Memory activée', 'Activé', "Dans le BIOS de ta carte mère : « Above 4G Decoding » et « Re-Size BAR Support » activés. VB OPTI ne touche jamais au BIOS : fais-le toi-même. Adrenalin t'indique ensuite si SAM est actif."]]],
  ['Dans Windows (VB OPTI s\'en occupe dans « Smart Optimisation »)', [
    ['Mode Jeu Windows', 'Activé', 'Géré par VB OPTI.'], ['Game DVR / enregistrement en arrière-plan', 'Désactivé', 'Géré par VB OPTI.'],
    ['Planification GPU accélérée (HAGS)', 'Activée', 'Géré par VB OPTI (redémarrage nécessaire).'], ['Plan d\'alimentation', 'Performances ultimes', 'Géré par VB OPTI.']]],
  ['Selon le jeu', [
    ['FiveM / GTA V', 'DirectX 11 · fenêtré sans bordure', 'Plus stable et compatible avec l\'overlay de VB OPTI.'],
    ['VALORANT', 'Mode plein écran, pas de V-Sync', 'Jeu surtout limité par le processeur : active « Rendu multithread » dans le jeu.'],
    ['Fortnite', 'DirectX 11 (ou 12 si stable)', 'Le mode « Performances » du jeu donne le plus de FPS.']]]];
const rg = () => { try { return JSON.parse(localStorage.getItem('vbRadeon') || '{}'); } catch { return {}; } };
const NVIDIA = [
  ['Dans le Panneau de configuration NVIDIA', [
    ['Mode de faible latence', 'Activé ou Ultra', 'Réduit le délai entre ton clic et l\'image (aussi appelé Reflex dans les jeux compatibles).'],
    ['Mode de gestion de l\'alimentation', 'Préférer les performances maximales', 'Empêche la carte de baisser sa fréquence pendant le jeu.'],
    ['Synchronisation verticale', 'Désactivée (G-SYNC si ton écran le gère)', 'Le V-Sync ajoute de la latence.'],
    ['Filtrage de texture - Qualité', 'Hautes performances', 'Petit gain de FPS, différence quasi invisible.'],
    ['Cache de shaders', 'Illimité ou Par défaut du pilote', 'Évite les saccades au chargement des effets.'],
    ['NVIDIA Reflex dans le jeu', 'Activé (+ Boost si dispo)', 'Disponible dans Fortnite et VALORANT : latence plus basse.']]],
  ['Dans Windows (VB OPTI s\'en occupe dans « Réglages Windows »)', [
    ['Mode Jeu Windows', 'Activé', 'Géré par VB OPTI.'], ['Game DVR / enregistrement en arrière-plan', 'Désactivé', 'Géré par VB OPTI.'],
    ['Planification GPU accélérée (HAGS)', 'Activée', 'Géré par VB OPTI (redémarrage nécessaire).']]],
  ['Selon le jeu', [
    ['FiveM / GTA V', 'DirectX 11 · fenêtré sans bordure', 'Plus stable et compatible avec l\'overlay de VB OPTI.'],
    ['VALORANT', 'Plein écran, Reflex activé', 'Jeu surtout limité par le processeur : active « Rendu multithread ».'],
    ['Fortnite', 'DirectX 11 (ou 12 si stable)', 'Le mode « Performances » du jeu donne le plus de FPS.']]]];
const INTEL = [
  ['Carte graphique intégrée Intel', [
    ['Pilote à jour', 'Dernière version', 'Intel Driver & Support Assistant installe le bon pilote.'],
    ['Mémoire vive en double canal', '2 barrettes', 'Une carte intégrée utilise la RAM : 2 barrettes doublent sa vitesse.'],
    ['Graphismes dans les jeux', 'Bas / Moyen, 1080p ou moins', 'Une carte intégrée ne peut pas faire tourner les jeux en haut.'],
    ['Plan d\'alimentation', 'Performances élevées', 'Géré par VB OPTI.']]]];
const GUIDES = { amd: ['Guide Radeon', RADEON, 'Ouvrir le site des pilotes AMD', 'pilotes'], nvidia: ['Guide NVIDIA', NVIDIA, 'Ouvrir le site des pilotes NVIDIA', 'pilotesNvidia'], intel: ['Guide carte graphique Intel', INTEL, 'Ouvrir le site des pilotes Intel', 'pilotesIntel'] };
P.radeon = async () => {
  const M = await api('machine'), G = GUIDES[M.gpuV] || GUIDES.amd, L = G[1], st = rg(), tot = L.reduce((a, s) => a + s[1].length, 0);
  $('#page').innerHTML = head('OPTIMISATION', G[0] + (M.gpu ? ' (' + M.gpu.replace(/AMD |NVIDIA /g, '') + ')' : ''), "VB OPTI ne peut pas changer les réglages du logiciel de ta carte à ta place. Voici quoi mettre, avec une case à cocher pour suivre ce que tu as déjà fait.") +
    `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><b id="rp">${Object.values(st).filter(Boolean).length} / ${tot} faits</b><span><button class="b2" id="rd">${G[2]}</button></span></div></div>` +
    L.map((s, i) => `<div class="card"><b>${E(s[0])}</b>${s[1].map((x, j) => `<label class="ck" style="align-items:flex-start;gap:12px"><span><input type="checkbox" data-k="${i}-${j}" ${st[i + '-' + j] ? 'checked' : ''}> <b>${E(x[0])}</b> → <span class="ok">${E(x[1])}</span><br><small class="mut">${E(x[2])}</small></span></label>`).join('')}</div>`).join('');
  document.querySelectorAll('#page [data-k]').forEach(c => c.onchange = () => { const o = rg(); o[c.dataset.k] = c.checked; try { localStorage.setItem('vbRadeon', JSON.stringify(o)); } catch {} $('#rp').textContent = Object.values(o).filter(Boolean).length + ' / ' + tot + ' faits'; });
  $('#rd').onclick = () => api('ouvrir', G[3]);
};

// ---- Mises à jour et nouveautés
const NOUV = [['2.1.3', ["PowerShell presque retiré : il ne reste que 2 usages (températures précises, signatures numériques). Le reste passe par le noyau C++ vbcore 22 : carte réseau, DNS, priorité réseau des jeux, matériel, sécurité, journaux, processus, corbeille, mémoire, redémarrage BIOS.", "Nouveau dans le noyau : journal des valeurs d'origine, « Tout annuler » (Windows → Réparation), détection du matériel, point de restauration natif.", "Plus de barre violette qui balaie la page ni de lueur blanche sous la souris."]], ['2.1.2', ["Noyau C++ vbcore 19 : journal des valeurs d'origine écrit sur le disque avant chaque réglage du nouveau moteur, bouton « Tout annuler » (Windows → Réparation), détection du matériel (processeur, portable, Windows, carte graphique).", "Point de restauration créé par l'API native de Windows (PowerShell seulement en secours)."]], ['2.1.1', ["Couleur d'accent violette à la place du bleu, partout dans l'appli.", "Écran de mise à jour refait dans le nouveau thème : fenêtre grise sobre, barre violette, trois étapes (téléchargement, installation, redémarrage).", "Noyau C++ vbcore 18 : ping, fréquence de l'écran, liste des processus, mode concentration et optimisation des jeux en fenêtré passent par le noyau natif. Services, lancement de programmes, empreintes de fichiers, archives et TRIM n'utilisent plus PowerShell (il reste en secours)."]],
  ['2.1.0', ["Nouveau look sobre, aux gris de Discord : titres plus petits, onglets et boutons plus carrés, bleu Discord pour l'accent.", "Accueil : six chiffres (processeur, mémoire, carte graphique, réglages en place, calmés, dernière partie). Les pages Latence, OPTI JEUX, Jouer et Windows affichent aussi leurs chiffres importants en haut.", "Notification administrateur : en bleu, toujours au même endroit (en bas à droite), elle ne décale plus la page.", "Page Latence minimale : le bouton « Appliquer le maximum » affiche l'erreur s'il échoue ; les lignes réseau retirées du bouton ne sont plus listées ; un jeu ouvert est signalé.", "Plus de blocage au démarrage de Windows : la mémoire des apps en fond n'est plus vidée et rien ne s'active pendant les 90 premières secondes.", "Compteur FPS de la barre du haut retiré.", "Noyau C++ vbcore 17 : lecture et écriture natives de la souris, de la carte réseau (Nagle), des effets visuels, du MSI, du MPO et de powercfg, avec l'ancienne méthode en secours."]],
  ['2.0.9', ["Bouton Optimiser réparé : l'anneau décalé est retiré, le bouton répond tout de suite (« Analyse… ») et affiche l'erreur s'il y en a une.", "Interface plus sobre : plus de halos violets flottants, d'anneau qui pulse ni de reflet qui balaie le bouton.", "Correction d'une erreur d'interface sur la page FPS (PresentMon).", "Page Preuve retirée, avec la mesure des FPS et le test protocolé. La mesure de latence, le MSI et le MPO sont maintenant sur la page Latence.", "Inutile retiré : le détecteur de gels de secours (il mesurait VB OPTI lui-même, pas le jeu) et le ping lancé pendant la partie (deux programmes toutes les 10 s).", "Overlay FPS retiré : plus de fenêtre par-dessus le jeu, plus de page ni de raccourci Ctrl+Alt+O. Les FPS restent mesurés pour la page Preuve.", "Noyau C++ vbcore 15 : le CPU, la RAM et le GPU sont maintenant mesurés par le noyau natif (une lecture partagée), sans PowerShell ni systeminformation pendant le jeu.", "Fenêtre fermée pendant le jeu : quand un jeu démarre (et que VB OPTI n'est pas au premier plan), la fenêtre est détruite, donc plus aucun processus d'affichage ne tourne. Elle se rouvre depuis l'icône près de l'horloge.", "Moins de poids en jeu : toutes les parties de VB OPTI (fenêtre, graphique) passent derrière le jeu, le ping se mesure toutes les 10 s au lieu de 3.", "FPS natifs réparés : les messages du noyau n'étaient jamais lus (pas de retour à la ligne entre eux), d'où aucun FPS ni bilan de partie.", "FPS natifs : une mesure qui s'arrête est relancée toute seule, et le journal dit pourquoi elle s'est arrêtée."]], ['2.0.8', ["Regroupe les correctifs de la 2.0.7 : FPS (sessions de suivi nettoyées), barre de mise à jour qui avance, écran sans tremblement, page Jouer sans décalage."]], ['2.0.7', ["Test protocolé corrigé : le compteur avance en direct, sans recharger la page ni clignoter.", "Moins de travail en arrière-plan : la liste des processus n'est lue qu'une fois par tick (overlay + FPS partageaient deux lectures), la page Santé s'arrête quand la fenêtre est cachée.", "Le détecteur de gels ne tourne plus hors partie.", "FPS : les sessions de suivi Windows oubliées sont nettoyées au démarrage et PresentMon prend un nom de session neuf à chaque lancement (corrige « les FPS ne s'affichent plus »).", "Mise à jour : la barre de téléchargement avance pour de vrai, et l'écran ne tremble plus.", "Le temps de démarrage n'est plus relu à chaque ouverture de la page Preuve."]], ['2.0.6', ["Page Jouer : la vraie image de chaque jeu à la place des couleurs (cache Steam de ton PC, sinon image officielle Steam téléchargée une seule fois, sinon icône du jeu).", "Mode sans délai : souris sans accélération pendant la partie et cœurs du processeur jamais mis en veille (valeurs remises à la fin).", "Preuve : nouvelle carte « Latence système » (mesure de 8 s à refaire avant/après un réglage, avec comparaison) et état MSI de la carte graphique avec activation et retour à l'origine (redémarrage de Windows nécessaire).", "OPTI JEUX : bouton « Tester OPTI JEUX » qui lance un programme de test gourmand et vérifie que le gouverneur le calme vraiment, puis remet tout.", "FPS natifs : le journal dit maintenant pourquoi aucune image n'arrive (erreur, nombre d'événements, programme le plus actif) ; PresentMon utilise sa propre session pour ne plus entrer en conflit.", "Nouvel écran de mise à jour style cinéma : ta photo en carte, grande barre violette, étapes Téléchargement / Installation / Redémarrage.", "Pages plus rapides : les données des pages (infos PC, programmes, démarrage, OPTI JEUX…) sont préchargées en arrière-plan, donc les pages s'ouvrent tout de suite avec les dernières valeurs puis se mettent à jour.", "Moins de mémoire : l'overlay n'existe plus quand il n'est pas affiché, la fenêtre cachée se met en veille et libère son contenu après 1 minute, plafond de mémoire du moteur et fonctions Chromium inutiles coupées.", "Fluidité : barre du bas sans flou coûteux, apparition des cartes plus rapide (plus d'attente sur les longues pages), bouton « Optimiser » animé sans repeindre la page, défilement plus léger.", "Roblox, FiveM, Fortnite et VALORANT ont leur image sur la page Jouer.", "Volontairement absents car sans effet prouvé ou risqués en pleine partie : minuteur 0,5 ms, réglages de la carte réseau.", "MPO : bouton pour désactiver le Multi-Plane Overlay (anti-saccades sur certains PC) et le remettre, dans la page Preuve."]], ['2.0.5', ["Nouvel écran de mise à jour : ta photo, vraie barre de progression en Mo et étapes Téléchargement, Installation, Redémarrage.", "Correction : l'appli ne démarrait plus après la mise à jour 2.0.4 (erreur d'ordre de chargement au démarrage).", "FPS natifs en direct dans l'overlay (sans PresentMon) avec un vrai 1 % low image par image ; PresentMon seulement en secours.", "OPTI JEUX : la chronologie montre maintenant quand chaque programme a été calmé et rendu.", "Nouvelle recherche (Ctrl K ou la barre du haut) : pages, actions, jeux à lancer et réglages Windows, avec récents et touches fléchées.", "Nettoyage : gros chiffre « à libérer ». Réseau : ping mesuré tout de suite, en grand.", "Preuve : les FPS sont mesurés pendant chaque partie même sans overlay, avec PresentMon en secours, et la page dit pourquoi une partie n'a pas de FPS.", "Preuve : test protocolé (passes de 5 min, 3 avec puis 3 sans OPTI JEUX) avec CPU/RAM en fond, ping, gigue et verdict honnête (gain démontré, perte ou dans la marge de mesure). Temps de démarrage de Windows affiché.", "Plus sûr : plus de vidage de la mémoire en attente, plus de vidage DNS, plus de QoS ni de réglage de la carte réseau dans « Appliquer le maximum », Windows Update n'est jamais arrêté, le processus du jeu n'est plus modifié (anti-cheat), minuteur et cache shaders ne sont plus appliqués par défaut. Portable sur batterie : plan d'alimentation intact. Point de restauration renouvelé tous les 7 jours.", "Nouveau bouton « Conseils » par jeu (FiveM, GTA V, Fortnite, Valorant) avec réglages en jeu compatibles anti-cheat."]], ['2.0.3', ["Barre de recherche (Ctrl K) et état d'OPTI JEUX sur toutes les pages.", "OPTI JEUX refait comme la maquette : programmes calmés en lignes, réglages et « Jamais touchés » côte à côte.", "Pages de « Plus » harmonisées : grands titres, sous-titres, cartes plus nettes, listes de Latence en points."]], ['2.0.2', ["Page Jouer corrigée : chaque jeu a ses boutons « Lancer » (mode optimisé) et « Réglages » au lieu d'ouvrir une liste.", "Nouveau OPTI JEUX et nouvel accueil inclus dans ce dossier complet."]], ['2.0.1', ["Interface plus fluide et plus belle : entrée des pages en douceur, barre du bas animée, chiffres qui montent, lueur d'ambiance.", "OPTI JEUX simplifié : un grand état, la chronologie, trois interrupteurs ; le reste dans « Réglages avancés ».", "Accueil sans couleur d'alerte, compteur de FPS en violet, nouvelle photo de profil par défaut."]],
  ['2.0.0', ["Nouveau design V2 : thème sombre, police Archivo Black, barre de pages flottante en bas et recherche Ctrl K.", "Nouvel accueil très simple : un titre, un bouton Optimiser, trois chiffres.", "Nouvelle page Preuve : VB OPTI mesure tes FPS, ton 1 % low et tes micro-blocages pendant la partie et compare avec / sans OPTI JEUX (suivi des parties à activer dans OPTI JEUX).", "OPTI JEUX : mode strict réglable jeu par jeu, chronologie des programmes calmés, FPS boost rangé dans un onglet « Avancé ».", "Pages fusionnées en onglets : Preuve + Après la partie, Santé du PC + Analyse du PC. Nouvelle page Jouer (une carte par jeu). Windows : bouton « Appliquer le recommandé ».", "Menu « Plus » : toutes les autres pages rangées, avec « Tout remettre comme avant » en un clic.", "Nouvelle icône de l'application et des notifications."]],
  ['1.2.9', ["OPTI JEUX : mode strict en option (calme dès 3 % du processeur ou 8 Mo/s) et estimation du processeur rendu au jeu, affichée pendant et après la partie.", "Animations d'avant de retour, en plus fluide : les blocs se révèlent en rideau de gauche à droite pendant qu'une ligne de lumière balaie la page, l'indicateur du menu glisse d'une page à l'autre, le menu arrive en cascade, une lueur suit la souris sur les cartes, les fenêtres rebondissent doucement.", "OPTI JEUX : surveille maintenant chaque seconde (au lieu de toutes les 2 s) et fonctionne aussi tout seul, sans FPS boost. Noyau natif vbcore 10."]], ['1.2.7', ["OPTI JEUX plus réactif : si un micro-blocage a pour coupable un programme (15 % du processeur ou plus), il est calmé tout de suite, sans attendre la prochaine mesure, puis rendu à la fin de la partie. Tu peux aussi lister des programmes à ne jamais toucher, et la page affiche le total des programmes calmés depuis le début.", "OPTI JEUX touche maintenant à Windows en profondeur pendant la partie (noyau vbcore 9) : il calme aussi les programmes de Windows qui chargent le PC (TiWorker, indexation, CompatTelRunner, WebView2, SmartScreen), met en pause plus de services de fond (Update Orchestrator, rapports d'erreurs, Cartes) et arrête les tâches de maintenance en cours (diagnostic, défragmentation, nettoyage). Tout est remis ou repart seul après la partie, rien n'est fermé et Windows Defender n'est jamais touché.", "Le moteur en direct s'appelle maintenant « OPTI JEUX » et a sa propre page dans PRO +, avec un interrupteur, la liste des programmes calmés pendant la partie en cours et pendant la dernière partie, et ce qu'il ne touche jamais.", "OPTI JEUX amélioré (vbcore 8) : il calme aussi les programmes qui saturent le disque (≥ 20 Mo/s : mise à jour, synchronisation, téléchargement), libère leur mémoire quand la RAM est presque pleine, et rend tout de suite la main à un programme dès que tu passes dessus.", "OPTI JEUX (noyau natif vbcore 7) : pendant le jeu, VB OPTI surveille tous les programmes en direct. Un programme qui prend trop de processeur (navigateur, mise à jour, scan…) est calmé tout de suite (priorité basse, mode économie, mémoire et disque derrière le jeu) puis rendu dès qu'il se calme ou à la fin de la partie. Aucun programme n'est fermé et les programmes Windows, anti-triche et d'enregistrement ne sont jamais touchés. Le résumé « Après la partie » indique combien ont été calmés.", "FPS Boost et Latence minimale : en plus des réglages, le noyau natif (vbcore 6) agit maintenant sur les programmes pendant la partie. Navigateur, Discord, Spotify… passent derrière le jeu pour la mémoire et le disque et sont limités aux 2 derniers cœurs du processeur ; le jeu passe en priorité disque haute. Tout est remis à la fin de la partie.", "Latence minimale : active aussi l'affichage direct des jeux en fenêtré de Windows 11 (valeur d'origine gardée) et vide le cache DNS.", "Latence minimale : « Appliquer le maximum » coupe aussi l'accélération de la souris, et la carte réseau désactive le « Large Send Offload » (réglages d'origine sauvegardés et restaurés par « Tout remettre comme avant »).", "Nouvelle carte « À régler une fois à la main » : Radeon Anti-Lag, Chill, Enhanced Sync, Boost, fréquence de l'écran et limite de FPS, les réglages du pilote qui baissent le plus le délai.", "Nouveau design complet, même thème sombre : cartes avec relief, boutons plus nets, interrupteurs animés, fenêtres arrondies, animations plus douces et légères, textes plus petits et barres de défilement discrètes.", "Design plus sombre : fond noir et gris fondu, barres de défilement noires, et presque plus de couleur (barres, interrupteurs et pastilles en blanc et gris). Seuls les états restent légèrement colorés.", "Nouveau panel clair et arrondi (fond gris clair, grandes cartes blanches, boutons noirs). Un bouton ☾ / ☀ dans la barre du haut permet de revenir au thème sombre ; le choix est gardé.", "Panel plus calme : textes plus petits et moins gras, cartes plus compactes, boutons et interrupteurs plus discrets, descriptions longues réduites à deux lignes (tu survoles pour tout lire).", "Les longues listes d'explications (par exemple « Ce que VB OPTI change, et pourquoi ») sont repliées avec un bouton « Voir le détail ».", "Page BIOS : nouvelle vérification de la fréquence de l'écran (Windows laisse souvent 60 Hz alors que l'écran sait faire plus) avec la marche à suivre, et un rappel pour Resizable BAR. Lecture seule, rien n'est modifié.", "Micro-freezes réparé : l'ancienne détection mesurait VB OPTI lui-même (donc ne voyait presque rien). Le noyau natif surveille maintenant tout le PC en continu, repère les blocages de plus de 40 ms, même en jeu, et indique le processus suspect, l'usage du processeur et de la mémoire, avec des conseils. Bouton « Tout optimiser » sur la page.", "Changement de page : nouvelle animation — les blocs se révèlent en rideau de gauche à droite pendant qu'une ligne de lumière balaie la page.", "Mises à jour automatiques fiabilisées : recherche au démarrage puis toutes les 3 h, nouvel essai rapide si Internet n'est pas encore prêt au démarrage de Windows, pas de question pendant un jeu.", "Menu : nouveau survol (l'icône s'allume et le nom se souligne, plus de fond gris ni de glissement).", "Onglet « Admin » (réservé à ton compte Discord administrateur) : nombre de membres du serveur, liste des membres PRO avec retrait ou ajout d'accès en un clic, téléchargements de l'installeur.", "Analyse du PC : nouveau design « ligne de contrôle ». Un parcours en serpentin dont chaque station est une vérification ; un point lumineux la parcourt et chaque station prend la couleur de son résultat.", "Interface plus claire et plus lisible (fond gris foncé, textes plus nets), animations refaites : menu en cascade avec indicateur qui glisse, interrupteurs animés, lueur qui suit la souris, fenêtres en ressort. Plus léger : animations en pause quand l'appli est réduite ou pendant un jeu, mesure de fluidité 3 fois moins fréquente, plus de flou coûteux.", "Compte Discord : une fois connecté à PRO +, ton pseudo et ta photo Discord remplacent le compte Windows dans le menu et le tableau de bord.", "Noyau natif en C++ : la détection des jeux en cours, la lecture et l'écriture des réglages Windows, le nettoyage des dossiers et les actions de FPS Boost (priorité du jeu, applications en fond mises en retrait ou fermées) sont maintenant faits par un petit programme natif (vbcore.exe), plus rapide et plus léger que PowerShell. S'il ne répond pas, VB OPTI revient tout seul à l'ancienne méthode. État visible dans Paramètres → Noyau natif.", "Nouvelle catégorie « PRO + » (FPS Boost, Après la partie, Ventilateurs, Pilote graphique, Démarrage, Réseau, Overlay, Micro-freezes) : accès avec un rôle Discord. Historique, Mises à jour, Paramètres et Sauvegarde restent libres, dans « SYSTÈME »."]],
  ['1.1.9', ["Correction : les boutons de préréglage de la page « Graphismes des jeux » (Équilibré, FPS max, Latence minimale) ne répondaient plus au clic. Ils ouvrent à nouveau la fenêtre qui montre ce qui va changer."]], ['1.1.8', ["Nouvelle page « Latence minimale » (menu PRO +) : un seul bouton applique le maximum de performance et le minimum de latence (réglages Windows, graphismes du jeu, FPS Boost + Sans délai, carte réseau, priorité réseau), et un seul bouton remet tout comme avant.", "Graphismes : le préréglage « Latence minimale » est maintenant bien nommé dans l'historique et le message d'application."]], ['1.1.7', ["Latence : pendant une partie, tous les processus de VB OPTI passent en priorité basse et en mode économie de Windows (fait par le noyau natif C++), pour qu'ils ne volent jamais de temps au jeu.", "Noyau natif en version 5 : minuteur précis, fin de la mise en économie du jeu (EcoQoS) et mode discret de VB OPTI."]], ['1.1.6', ["Réactivité : les pages et les fenêtres apparaissent presque instantanément (animations de 0,2 s au lieu de 0,7 s, décalage réduit), le score se remplit deux fois plus vite, et le rapport de diagnostic liste maintenant les appels lents pour qu'on sache quoi accélérer ensuite.", "Latence en C++ : le minuteur système précis (0,5 ms) est maintenant fait par le noyau natif au lieu d'un processus PowerShell (plus léger, plus fiable), et le jeu perd la « mise en économie » (EcoQoS) de Windows 11 qui peut ralentir ses fils d'exécution.", "Graphismes des jeux : nouveau préréglage Fortnite « Latence minimale » (le moins de délai entre ton clic et l'écran pour construire et éditer) : mode performance, DirectX 11, souris sans accélération, sans V-Sync (ton mode d'affichage n'est pas touché). Seules les lignes déjà présentes dans ton fichier sont modifiées, et c'est annulable.", "Connexion en jeu : pendant une partie, VB OPTI mesure le ping vers ta box et vers Internet (toutes les 3 secondes), compte les pics et la perte de paquets, puis te dit à la fin si le problème vient de ton réseau local (câble, box) ou d'Internet (fournisseur, serveur du jeu). Visible dans « Après la partie »."]], ['1.1.5', ["Réseau : nouvelle carte « Latence en jeu (UDP) » : carte réseau en mode faible latence (modération des interruptions et contrôle de flux coupés) et trafic des jeux marqué prioritaire (QoS). Gain modeste, réversible, désactivé par défaut.", "Sans délai plus sûr : Nagle et la fusion des paquets (RSC) ne sont plus modifiés (aucun gain sur Fortnite et risque de coupures). Graphismes Fortnite : flou de mouvement coupé, herbe coupée en préréglage FPS max.", "Tableau de bord : l'anneau du score se remplit à nouveau (correction d'une optimisation d'affichage trop agressive).", "Admin : l'onglet affiche maintenant les profils Discord (photo, nom, pseudo, date d'arrivée) des membres du serveur, PRO en premier, avec recherche, et un bouton pour retirer ou donner l'accès.", "Menu : au survol, plus d'icône blanche ni de soulignement."]], ['1.1.3', ["Réseau : nouvelle carte « Carte réseau » qui repère l'économie d'énergie de ta carte (cause fréquente de coupures de quelques secondes, surtout avec les puces Realtek), la désactive en un clic et peut tout remettre comme avant.", "Paramètres : bouton « Rapport de diagnostic » qui regroupe version, réglages, micro-freezes récents, carte réseau et journal dans un seul fichier à m'envoyer en cas de bug.", "Micro-freezes : en plus du processeur, le détecteur mesure maintenant le disque, la mémoire et la carte graphique à chaque blocage, dit quelle est la cause probable (disque saturé, mémoire pleine, processeur saturé, carte graphique saturée, ou rien de saturé = pilote ou BIOS) et quel programme chargeait le disque.", "Interface plus légère et plus compacte : boutons, champs, cartes et textes plus petits, marges réduites, animations plus courtes et moins nombreuses, plus de lueurs permanentes.", "Nouveau style : cartes à filet lumineux, titres avec trait d'accent, boutons en pilule."]], ['1.0.6', ["Mise à jour : le lien de téléchargement n'est plus jamais envoyé à l'interface ni affiché (il reste caché dans l'application, même après redémarrage). Plus de fenêtre de commande pendant l'installation.", "FiveM seulement : lancement en mode administrateur désactivé (Mes jeux → Optimisation FiveM, ou automatiquement avec « Lancer optimisé »). Annulable.", "Réglages gardés durablement : vérification et restauration au démarrage, reprise si le PC s'éteint pendant une partie, proposition de lancer VB OPTI avec Windows quand tu actives FPS Boost / Sans délai.", "FPS Boost / Sans délai : réglage MMCSS plus prudent (SystemResponsiveness 10) et page qui explique chaque changement.", "Plein écran (F11) supprimé.", "Mises à jour : plus rien à régler, VB OPTI sait déjà où chercher. Il suffit de cliquer sur « Vérifier les mises à jour ».", "BIOS : le redémarrage dans le BIOS essaie 3 méthodes (directe, demande au firmware UEFI, menu bleu de Windows) et affiche la vraie cause si Windows refuse tout.", "Tes réglages restent : appliqués appli fermée et PC éteint. Nouveau « gardien » : si Windows en change un (mise à jour…), VB OPTI le remet et te prévient. Enregistrement de l'appli protégé contre les coupures de courant.", "Option « Lancer avec Windows » : VB OPTI démarre discrètement dans la barre des tâches.", "Réparer le jeu (menu ⋯ de Mes jeux) : vide les caches du jeu et lance la vérification des fichiers sur Steam.", "Pilote graphique : version installée et alerte si elle a plus de 6 mois (lien vers la page officielle, rien n'est installé tout seul).", "Réseau : test de vitesse et de stabilité (débit, ping vers les sites de jeux, perte de paquets) avec un avis clair.", "Santé du PC : état, usure, température et espace libre de tes disques.", "Appli plus réactive : pages et fenêtres s'affichent presque instantanément (animations plus courtes), les icônes des jeux ne ralentissent plus l'ouverture, démarrage allégé.", "Après une mise à jour, un message te dit que ça a réussi (ou pas) avec les nouveautés.", "Nettoyage automatique (page Fichiers temporaires) : désactivé par défaut ; une fois coché, VB OPTI nettoie tous les 7, 14 ou 30 jours, jamais pendant un jeu, et te montre le résultat.", "Bouton FR / EN en haut à droite : le menu, les titres et les boutons principaux passent en anglais.", "Mise à jour propre : l'ancienne version est remplacée par la nouvelle (pas de doublon) et l'installeur téléchargé est supprimé tout seul après l'installation.", "Nouveau : « Ajouter un jeu » dans Mes jeux. Tu choisis le .exe de n'importe quel jeu : il est détecté, optimisé et peut être lancé en un clic comme les autres.", "Historique : si l'historique a été perdu (réinstallation), la page montre maintenant les réglages actuellement modifiés et « Remettre par défaut » les annule.", "Mode concentration : s'il reste bloqué sans jeu en cours, les notifications sont remises automatiquement.", "Détection des jeux améliorée : 22 jeux reconnus (CS2, Apex, Call of Duty, League of Legends, Rocket League, Rust, Elden Ring…), même installés sur un autre disque (Steam, Epic).", "Mise à jour en un clic : écran « Mise à jour en cours », installation sans question, puis VB OPTI se rouvre tout seul sur la nouvelle version. Tes réglages sont gardés.", "Bouton « Ouvrir la page de téléchargement » retiré."]],
  ['1.0.2', ["Mise à jour automatique : au démarrage, VB OPTI regarde s'il y a une nouvelle version. Si oui, une seule question (Mettre à jour / Plus tard), puis il télécharge, installe et se relance tout seul.", "Mode sans délai plus doux : les réglages s'appliquent 45 secondes après le lancement du jeu (plus de saccades pendant le chargement), le service SysMain n\'est plus mis en pause, et la lecture du GPU dans l'overlay est moins fréquente en jeu."]], ['1.0.1', ['Mises à jour : plus rien à régler, il suffit de cliquer sur « Vérifier les mises à jour ».', "Réinstallation : l'historique est gardé quand tu désinstalles l'appli, et le désinstalleur te demande si tu veux remettre tes réglages Windows comme avant.", 'Historique vide : le bouton « Remettre par défaut » remet les réglages Windows aux valeurs par défaut et remet les notifications.']], ['1.0.0', ['Première version publique de VB OPTI.', 'Score du PC, optimisation en un clic, réglages Windows réversibles, boost FPS et mode sans délai avec profils Normal / Performance / Stream.', 'Mes jeux (FiveM, GTA V, VALORANT, Fortnite), graphismes, overlay FPS, après la partie, ventilateurs, BIOS, analyse du PC.', "S'adapte à ton PC : Intel ou AMD, NVIDIA, AMD ou Intel, portable ou fixe.", 'Mises à jour en un clic.']]];
P.maj = async () => {
  const m = await api('majInfo');
  $('#page').innerHTML = head('SYSTÈME', 'Mises à jour et nouveautés', 'VB OPTI ne se connecte à Internet que quand tu cliques sur « Vérifier ».') +
    `<div class="card"><b>Version installée : ${E(m.version)}</b>
    <p class="mut">Rien à régler : clique sur « Vérifier les mises à jour ».</p>
    <div class="row" style="justify-content:flex-start"><button class="b1" id="vv">Vérifier les mises à jour</button></div><p><label><input type="checkbox" id="ma"> Chercher les mises à jour automatiquement <small class="mut">(au démarrage puis toutes les 3 h ; une question s'affiche, rien n'est installé sans ton accord)</small></label></p><p id="mr"></p></div>
    ${NOUV.map(n => `<div class="card"><b>Version ${n[0]}</b><ul>${n[1].map(x => `<li>${E(x)}</li>`).join('')}</ul></div>`).join('')}`;
  api('majAutoGet').then(v => { if ($('#ma')) $('#ma').checked = v; }); $('#ma').onchange = e => api('majAutoSet', e.target.checked);
  $('#vv').onclick = async () => {
    $('#mr').innerHTML = '<span class="mut">Vérification…</span>';
    const r = await api('majVerif'), M = { aucune: 'Aucune version publiée sur ce dépôt pour le moment.', reseau: 'Pas de connexion à Internet.' };
    if (r.err) return $('#mr').innerHTML = `<span class="warn">${E(M[r.err] || 'Vérification impossible (' + r.err + ').')}</span>`;
    $('#mr').innerHTML = r.neuf ? `<span class="ok">● Version ${E(r.v)} disponible.</span><br><span class="mut">${E(r.notes).replace(/\n/g, '<br>')}</span><div class="row" style="justify-content:flex-start">${r.pret ? '<button class="b1" id="mi">Installer maintenant</button>' : ''}</div>` : `<span class="ok">✔ Tu as la dernière version (${E(r.v)}).</span>`;
    if (r.neuf && r.pret) $('#mi').onclick = async () => {
      if (!await modal('Installer la version ' + E(r.v), '<p>VB OPTI télécharge la mise à jour (' + Math.round(r.taille / 1048576) + ' Mo), l\'installe tout seul, puis se rouvre sur la nouvelle version. Tes réglages sont gardés.</p>', 'Installer')) return;
      $('#mi').disabled = true; const x = await majLance(); if (!x.ok) { $('#mi').disabled = false; erreur('Mise à jour impossible', x.t); }
    };
  };
};

// Mise à jour en un clic : écran « Mise à jour… », téléchargement, installation sans question, l'appli se rouvre toute seule
window.majLance = async () => {
  const d = document.createElement('div'); d.id = 'majov'; d.innerHTML = '<div><div class="sp"></div><h2>Mise à jour en cours…</h2><p>VB OPTI se télécharge, s\'installe, puis se rouvre tout seul.<br>Ne ferme rien, ça prend environ une minute.</p></div>'; document.body.appendChild(d);
  const x = await window.vb.api('majInstaller'); if (!x.ok) d.remove(); return x;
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
  const note = h.perdu ? '<p class="mut" style="margin:0 0 8px">Historique perdu (appli réinstallée) : voici les réglages actuellement différents de ceux de Windows.</p>' : '';
  $('#page').innerHTML = head('SYSTÈME', 'Historique et restauration', "Tout ce que VB OPTI a modifié sur ce PC, au même endroit. Chaque ligne peut être annulée.") +
    `<div class="card"><div class="row" style="margin:0;justify-content:space-between"><div><b>Tout remettre comme avant</b><p class="mut" style="margin:4px 0 0">${vide || h.perdu ? 'Ce bouton remet les réglages Windows aux valeurs par défaut de Windows.' : 'Annule les réglages Windows, les graphismes des jeux, le DNS et les programmes de démarrage modifiés. Ferme tes jeux avant.'}</p></div><button class="b1" id="ta">${vide || h.perdu ? '↺ Remettre par défaut' : '↺ Tout remettre'}</button></div></div>
    <div class="card"><b>Réglages Windows</b>${note}<ul>${h.win.slice().reverse().map(x => `<li>${x.t ? new Date(x.t).toLocaleString('fr-BE') : 'Actuellement'} — ${E(OPT[x.k] ? OPT[x.k].t.split(' — ')[0] : x.k)} : ${E(lib(x.k, x.avant))} → <b>${E(lib(x.k, x.apres))}</b></li>`).join('') || '<li class="mut">Aucune modification</li>'}</ul></div>
    <div class="card"><b>Graphismes des jeux</b><ul>${h.graph.map(x => `<li>${E(x.jeu)} — ${({ fps: 'FPS max', lat: 'Latence minimale' }[x.preset] || 'Équilibré')} (${x.n} réglages) — ${new Date(x.date).toLocaleDateString('fr-BE')} <button class="b2 mini" onclick="go('graph')">Gérer</button></li>`).join('') || '<li class="mut">Aucune modification</li>'}</ul></div>
    <div class="card"><b>DNS et démarrage</b><ul>${h.actions.map((x, i) => `<li>${new Date(x.t).toLocaleString('fr-BE')} — ${E(x.txt)} <button class="b2 mini" data-u="${i}">Annuler</button></li>`).join('') || '<li class="mut">Aucune modification</li>'}</ul></div>
    ${h.conc ? '<div class="card"><b class="warn">Mode concentration en cours</b><p class="mut" style="margin:6px 0 12px">Les notifications Windows sont coupées : elles reviennent à la fermeture du jeu.</p><button class="b2" id="cn">🔔 Remettre les notifications</button></div>' : ''}`;
  if ($('#cn')) $('#cn').onclick = async () => { await api('concStop'); ok('Notifications remises.'); go('histo'); };
  document.querySelectorAll('#page [data-u]').forEach(b => b.onclick = async () => { const r = await api('annulerAction', Number(b.dataset.u)); if (!r) await modal('Annuler', "<p>Windows n'a pas pris l'annulation (lance VB OPTI en administrateur).</p>", 'OK', ''); go('histo'); });
  $('#ta').onclick = async () => {
    if (!await modal('Tout remettre comme avant', '<p>' + (vide ? 'VB OPTI va remettre les réglages Windows aux valeurs par défaut de Windows (elles peuvent différer de tes anciennes valeurs).' : 'VB OPTI va annuler toutes ses modifications (réglages Windows, graphismes, DNS, démarrage).') + ' Tes jeux doivent être fermés.</p>', 'Tout remettre')) return;
    const r = await api('toutRemettre');
    await modal('Terminé', `<ul><li>Réglages Windows remis : <b>${r.win}</b></li><li>Jeux remis : <b>${r.graph.join(', ') || 'aucun'}</b></li><li>DNS / démarrage remis : <b>${r.actions}</b></li></ul>${r.echecs.length ? '<p class="warn">⚠ Non remis : ' + r.echecs.map(E).join(' · ') + '</p>' : ''}`, 'OK', ''); go('histo'); };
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
    <div class="row" style="justify-content:flex-start;flex-wrap:wrap;margin:10px 0"><span class="pill pw">CPU moyen ${a.cpuMoy} %</span><span class="pill pw">CPU max ${a.cpuMax} %</span><span class="pill pw">RAM max ${a.ramMax} %</span>${a.tmax ? `<span class="pill pw">Chauffe max ${a.tmax} °C</span>` : ''}<span class="pill pw">${a.freezes} micro-blocage(s)</span>${(a.calmes || []).length ? `<span class="pill pw" title="${(a.calmes || []).map(x => E(x.n) + (x.r === 'disque' ? ' ' + x.mb + ' Mo/s disque' : x.r === 'blocage' ? ' (micro-blocage)' : ' ' + x.cpu + ' % CPU')).join(' · ')}">${a.calmes.length} programme(s) calmé(s)</span>` : ''}${a.ping ? `<span class="pill pw">Ping moyen ${a.ping.moy == null ? 'n/d' : a.ping.moy + ' ms'}</span><span class="pill pw">Perte ${a.ping.perte} %</span><span class="pill pw">${a.ping.pics} pic(s) de ping</span>` : ''}</div>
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


// ---- Analyse du PC : « ligne de contrôle » — un parcours en serpentin dont chaque station est une vérification.
// Un point lumineux la parcourt pendant l'analyse ; chaque station prend la couleur de son résultat.
const SCAN_COURT = { 'Windows Defender': 'Defender', 'Paramètres de sécurité': 'Sécurité', 'Mises à jour Windows': 'Mises à jour', 'Santé des disques': 'Disques', 'Fichiers à double extension': 'Doubles ext.', 'Exécutables dans les dossiers temporaires': 'Dossiers temp', 'Programmes non signés (AppData, ProgramData)': 'Non signés', 'Démarrage et tâches planifiées': 'Démarrage', 'Fichier hosts et proxy': 'Hosts / proxy', 'Programmes lancés depuis Temp ou Téléchargements': 'Processus', 'Réglages du PC': 'Réglages' };
const scanAvant2 = P.scan;
P.scan = async () => {
  await scanAvant2();
  const h = $('#page').firstElementChild, s1 = $('#s1'); if (!h || !s1) return;
  const N = 11, D = 'M70,52 H830 A49,49 0 0 1 830,150 H70 A49,49 0 0 0 70,248 H830';
  h.insertAdjacentHTML('afterend', `<div class="mtr" id="mtr">
    <div class="mtr-t"><div><small class="mut">LIGNE DE CONTRÔLE</small><h2 id="mtt">${N} vérifications, une seule ligne</h2><p class="mut" id="mts">Lecture seule : rien n'est supprimé ni modifié.</p></div><button class="go" id="sgo">Lancer l'analyse</button></div>
    <svg viewBox="0 0 900 300" class="mtr-s"><path d="${D}" class="mtr-b" fill="none"/><path d="${D}" class="mtr-f" id="mtf" fill="none"/><path d="${D}" class="mtr-g" id="mtg" fill="none"/><g id="mtst"></g><circle r="9" class="mtr-d" id="mtd"/><circle r="17" class="mtr-h" id="mth"/></svg>
    <div class="mtr-r" id="mtr2"></div></div>`);
  const path = $('#mtg'), L = path.getTotalLength(), st = [], noms = [];
  const pos = k => path.getPointAtLength(L * (0.025 + 0.95 * k / (N - 1)));
  const place = (len) => { const p = path.getPointAtLength(Math.max(0, Math.min(L, len))); for (const id of ['mtd', 'mth']) { const c = $('#' + id); if (c) { c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); } } $('#mtf').style.strokeDashoffset = L - Math.max(0, Math.min(L, len)); };
  $('#mtf').style.strokeDasharray = L; place(L * 0.025);
  for (let k = 0; k < N; k++) { const p = pos(k); $('#mtst').insertAdjacentHTML('beforeend', `<g class="sta" id="sta${k}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><title></title><circle r="15"/><text class="n" y="4.5">${k + 1}</text><text class="l" y="${k % 2 ? -24 : 32}"></text></g>`); st.push($('#sta' + k)); }
  let cur = L * 0.025, tween = 0;
  const vers = (cible, ms) => { cancelAnimationFrame(tween); const a = cur, t0 = performance.now(); const f = n => { const k = Math.min(1, (n - t0) / ms); cur = a + (cible - a) * (1 - Math.pow(1 - k, 3)); place(cur); if (k < 1) tween = requestAnimationFrame(f); }; tween = requestAnimationFrame(f); };
  const COL = { ok: '✓', warn: '!', crit: '!', info: 'i' };
  document.addEventListener('scanstart', function dem(e) { if (!$('#mtr')) { document.removeEventListener('scanstart', dem); return; }
    (e.detail.etapes || []).forEach((x, k) => { noms[k] = x[1]; const g = st[k]; if (!g) return; g.setAttribute('class', 'sta'); g.querySelector('text.n').textContent = k + 1; g.querySelector('text.l').textContent = SCAN_COURT[x[1]] || x[1]; g.querySelector('title').textContent = x[1]; });
    $('#mtr').classList.add('run'); $('#mtr').classList.remove('fin'); $('#mtr2').innerHTML = ''; cur = L * 0.025; place(cur); $('#mtt').textContent = 'Analyse en cours…'; });
  document.addEventListener('scanstep', function pas(e) { if (!$('#mtr')) { document.removeEventListener('scanstep', pas); return; }
    const d = e.detail, g = st[d.i]; if (!g) return;
    if (d.etat === 'cours') { g.setAttribute('class', 'sta now'); $('#mts').textContent = `${d.i + 1}/${d.n} — ${d.nom}`; vers(L * (0.025 + 0.95 * d.i / (N - 1)), 700); }
    else { g.setAttribute('class', 'sta ' + d.etat); g.querySelector('text.n').textContent = COL[d.etat]; g.querySelector('title').textContent = d.nom + (d.nb ? ' — ' + d.nb + ' point' + (d.nb > 1 ? 's' : '') : ' — rien à signaler'); } });
  document.addEventListener('scanend', function fin(e) { if (!$('#mtr')) { document.removeEventListener('scanend', fin); return; }
    const d = e.detail; vers(L, 500); $('#mtr').classList.remove('run'); $('#mtr').classList.add('fin');
    $('#mtt').textContent = d.crit ? 'À traiter en priorité' : d.warn ? 'Quelques points à vérifier' : 'Rien de suspect';
    $('#mts').textContent = 'Détail ci-dessous. Survole une station pour voir son résultat.';
    $('#mtr2').innerHTML = `<span class="pill ${d.crit ? 'mb' : 'mx'}">${d.crit} à traiter</span><span class="pill ${d.warn ? 'mw' : 'mx'}">${d.warn} à vérifier</span><span class="pill mo">${d.propres}/${d.n} propres</span>`; });
  $('#sgo').onclick = () => { if (!s1.disabled) s1.click(); };
  new MutationObserver(() => { const g = $('#sgo'); if (g) { g.disabled = s1.disabled; g.textContent = s1.disabled ? 'Analyse en cours…' : 'Relancer l\'analyse'; } }).observe(s1, { attributes: true, attributeFilter: ['disabled'] });
  s1.style.display = 'none'; const pg = $('#pg'); if (pg) pg.style.display = 'none';
};

// ---- Page BIOS : redémarrer dans le BIOS + diagnostic (lecture seule)
P.bios = async () => {
  $('#page').innerHTML = head('DIAGNOSTIC', 'BIOS', "Lecture seule : VB OPTI ne modifie jamais le BIOS.") + `<div class="card"><b>Redémarrer dans le BIOS</b><p class="mut">Le PC redémarre directement dans le menu du BIOS (UEFI), sans toucher à Suppr ou F2.</p><button class="b1" id="bg">↻ Redémarrer dans le BIOS</button></div><div class="card mut" id="bd">Diagnostic en cours…</div>`;
  $('#bg').onclick = async () => {
    if (!await modal('Redémarrer dans le BIOS ?', '<p>Enregistre ton travail et ferme tes jeux. Le PC redémarre dans <b>10 secondes</b> directement dans le BIOS. Tu pourras annuler pendant ces 10 secondes.</p>', 'Redémarrer')) return;
    const r = await api('biosRedemarrer'); if (!r.ok) return erreur('Redémarrage impossible', r.t);
    if (!await modal('Redémarrage dans 10 secondes…', r.mode === 'menu' ? '<p>Le PC va redémarrer sur un <b>écran bleu de Windows</b> : clique sur <b>Dépanner → Options avancées → Paramètres du micrologiciel UEFI → Redémarrer</b> pour arriver dans le BIOS. Clique sur « Annuler » pour rester sous Windows.</p>' : '<p>Le PC va ouvrir le BIOS. Clique sur « Annuler » pour rester sous Windows.</p>', 'Laisser faire', 'Annuler')) { await api('biosAnnuler'); ok('Redémarrage annulé.'); }
  };
  const [d, M] = await Promise.all([api('biosDiag'), api('machine')]); if (!$('#bd')) return;
  const I = { ok: ['✔', 'ok'], warn: ['⚠', 'warn'], info: ['ℹ', 'mut'] }, n = d.items.filter(x => x.etat === 'warn').length;
  $('#bd').outerHTML = `<div class="card"><b>Diagnostic du BIOS</b> <span class="${n ? 'warn' : 'ok'}">${n ? n + ' point(s) à voir' : 'Tout est bon'}</span><p class="mut">${E(d.carte)} · BIOS ${E(d.ver)}${d.date ? ' (' + E(d.date) + ')' : ''}</p>
    <ul class="dg">${d.items.map(x => `<li><span class="${I[x.etat][1]}">${I[x.etat][0]}</span> <b>${E(x.t)}</b><br><small class="mut">${E(x.d)}</small></li>`).join('')}</ul>
    <div class="row" style="justify-content:flex-start"><button class="b2" id="bc">📋 Copier le diagnostic</button><button class="b2" id="bm">Page BIOS de ta carte mère</button></div></div>
    <div class="card"><b>À vérifier dans le BIOS</b> <small class="mut">adapté à ${E(M.cpu || 'ton processeur')}${M.gpu ? ' + ' + E(M.gpu) : ''}</small><ul class="dg">${M.portable ? '<li><b>Portable détecté</b> : le BIOS offre peu de réglages. Mets-le à jour avec l\'outil du constructeur (MyASUS, Lenovo Vantage, HP Support…).</li>' : `<li><b>${M.cpuV === 'amd' ? 'XMP / DOCP / EXPO' : 'XMP'}</b> : RAM à sa vitesse annoncée.</li><li><b>Resizable BAR + Above 4G Decoding</b> : ${M.gpuV === 'amd' ? 'active « Smart Access Memory » : FPS en plus sur ta carte Radeon.' : M.gpuV === 'nvidia' ? 'utile sur les RTX 30 et plus récentes.' : 'peut aider ta carte graphique.'}</li><li><b>${M.cpuV === 'intel' ? 'PTT' : 'fTPM'} + Secure Boot</b> : requis par VALORANT.</li><li><b>Watercooling</b> : si tu en as un, branche la pompe sur le header PUMP_FAN ou en 100 % fixe, jamais en vitesse automatique.</li>`}</ul></div>`;
  $('#bc').onclick = () => { navigator.clipboard.writeText(['VB OPTI — BIOS', d.carte + ' · ' + d.ver + ' ' + d.date, ...d.items.map(x => `[${x.etat}] ${x.t} : ${x.d}`)].join('\n')); ok('Diagnostic copié.'); };
  $('#bm').onclick = () => api('biosSupport');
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

const dashAvant4 = P.dash;
P.dash = async () => {
  await dashAvant4(); const t = document.querySelector('#page .top'); if (!t || $('#mc')) return;
  api('machine').then(M => { if (!$('#page') || $('#mc') || !M) return; const tt = document.querySelector('#page .top'); if (!tt) return;
    tt.insertAdjacentHTML('afterend', `<p class="mut" id="mc">🖥 ${E(M.cpu || 'Processeur')}${M.gpu ? ' · ' + E(M.gpu) : ''} · ${M.ramGo} Go · ${M.portable ? 'Portable' : 'PC fixe'} · Windows ${M.win11 ? '11' : '10'}${M.portable ? ' — plan « Performances élevées » utilisé pour ménager la batterie' : ''}</p>`); }).catch(() => {});
};

// ---- Pilote graphique : version installée + ancienneté (lecture locale)
const radAvant2 = P.radeon;
P.radeon = async () => { await radAvant2(); const l = await api('piloteEtat'), c = document.querySelector('#page .card'); if (!c || !l || !l.length) return;
  c.insertAdjacentHTML('beforebegin', '<div class="card"><b>Pilote installé</b><ul>' + l.map(x => `<li>${E(x.nom)} — version ${E(x.version)}${x.date ? ', du ' + new Date(x.date).toLocaleDateString('fr-BE') : ''} ${x.jours == null ? '' : x.vieux ? '<b class="warn">⚠ ancien (' + Math.round(x.jours / 30) + ' mois)</b>' : '<span class="ok">✔ récent</span>'} <button class="b2 mini" data-pl="${x.lien}">Page officielle du pilote</button></li>`).join('') + '</ul><p class="mut">VB OPTI ne télécharge ni n\'installe jamais de pilote : il t\'ouvre la page officielle du fabricant.</p></div>');
  document.querySelectorAll('#page [data-pl]').forEach(b => b.onclick = () => api('ouvrir', b.dataset.pl)); };

// ---- Réseau : test de vitesse et de stabilité
const resAvant = P.reseau;
P.reseau = async () => { await resAvant(); $('#page').insertAdjacentHTML('beforeend', '<div class="card"><b>Test de vitesse et de stabilité</b><p class="mut">Débit, ping vers les sites de jeux, perte de paquets. Dure environ 30 secondes et se connecte à Internet (Cloudflare et sites de jeux) uniquement quand tu cliques.</p><button class="b1" id="vt">Lancer le test</button><div id="vr"></div></div>');
  $('#vt').onclick = async () => { $('#vt').disabled = true; $('#vr').innerHTML = '<p class="mut">Test en cours… ne lance rien d\'autre sur Internet pendant ce temps.</p>';
    const r = await api('vitesseTest'); $('#vt').disabled = false; if (!$('#vr')) return;
    $('#vr').innerHTML = `<div class="gs"><div><small>DESCENTE</small><b>${r.dl == null ? '—' : r.dl + ' Mb/s'}</b></div><div><small>MONTÉE</small><b>${r.ul == null ? '—' : r.ul + ' Mb/s'}</b></div><div><small>PING</small><b>${r.pm == null ? '—' : r.pm + ' ms'}</b></div><div><small>PERTE</small><b>${r.perte == null ? '—' : r.perte + ' %'}</b></div><div><small>GIGUE</small><b>${r.gigue == null ? '—' : r.gigue + ' ms'}</b></div></div>
      <ul>${r.ping.map(x => `<li>${E(x.nom)} : ${x.ms == null ? '<span class="warn">injoignable</span>' : x.ms + ' ms'}</li>`).join('')}</ul><ul>${r.avis.map(x => '<li><b>' + E(x) + '</b></li>').join('')}</ul>`; }; };

// ---- Santé du PC : disques
const sante2 = P.sante;
P.sante = async () => { await sante2(); $('#page').insertAdjacentHTML('beforeend', '<div class="card" id="dk"><b>Santé des disques</b><p class="mut" id="dkm">Lecture en cours…</p></div>');
  const r = await api('disquesEtat'), c = $('#dk'); if (!c) return;
  if (!r.ok) return c.querySelector('#dkm').textContent = r.t;
  c.innerHTML = '<b>Santé des disques</b><ul>' + r.d.map(x => `<li>${E(x.nom)} — ${E(x.type)} ${x.go} Go · ${x.sante === 'Healthy' ? '<span class="ok">✔ bon état</span>' : '<b class="warn">' + E(x.sante) + '</b>'}${x.usure != null ? ' · usure ' + x.usure + ' %' : ''}${x.temp ? ' · ' + x.temp + ' °C' : ''}${x.heures ? ' · ' + x.heures + ' h d\'utilisation' : ''}${x.pb.map(p => '<br><span class="warn">⚠ ' + E(p) + '</span>').join('')}</li>`).join('') + '</ul><ul>' + r.v.map(x => `<li>Disque ${E(x.l)}: — ${x.libre} Go libres sur ${x.go} Go (${x.pc} %)${x.pb ? '<br><span class="warn">⚠ ' + E(x.pb) + '</span>' : ''}</li>`).join('') + '</ul>'; };

// ---- Gardien des réglages (page Réglages Windows et page Historique)
const carteGarde = async () => { if ($('#gd')) return; const g = await api('gardeEtat'); if (!$('#page')) return;
  $('#page').insertAdjacentHTML('beforeend', `<div class="card" id="gd"><b>Garder mes réglages en permanence</b>
    <p class="mut">Tes réglages Windows (plan d'alimentation, Mode Jeu, souris…) sont de vrais réglages Windows : ils restent appliqués même quand VB OPTI est fermé et après avoir éteint ou redémarré le PC. Si Windows en change un (une mise à jour, par exemple), VB OPTI le remet comme tu l'avais choisi et te prévient. ${g.n ? 'Réglages gardés en ce moment : <b>' + g.n + '</b>.' : 'Aucun réglage à garder pour l\'instant : applique-en un.'}</p>
    <p><label><input type="checkbox" id="gg" ${g.garde ? 'checked' : ''}> Remettre automatiquement mes réglages si Windows les change</label></p>
    <div id="vb" class="mut"></div><p><label><input type="checkbox" id="ga" ${g.autostart ? 'checked' : ''}> Lancer VB OPTI avec Windows, discrètement dans la barre des tâches <small class="mut">(pour que le gardien veille dès l'ouverture de session)</small></label></p></div>`);
  const bilan = (v) => { const e = $('#vb'); if (!e) return; e.innerHTML = v ? `<p><b>Dernière vérification</b> (${new Date(v.t).toLocaleString('fr-BE')}) : ${v.actifs} / ${v.voulus} réglage(s) Windows actif(s)${v.remis ? ', ' + v.remis + ' remis' : ''} · FPS Boost ${v.boost ? '✔ activé' : 'désactivé'} · Sans délai ${v.sansDelai ? '✔ activé' : 'désactivé'} · Lancement avec Windows ${v.tache ? '✔ actif' : 'inactif'}${v.fivem ? ' · FiveM sans administrateur ✔' : ''} <button class="b2 mini" id="vl">Vérifier maintenant</button></p>` : '<p>Pas encore de vérification : elle se fait automatiquement 20 secondes après le démarrage de VB OPTI. <button class="b2 mini" id="vl">Vérifier maintenant</button></p>';
    $('#vl').onclick = async () => { $('#vl').disabled = true; bilan(await api('verifLancer')); }; };
  api('verifEtat').then(bilan);
  $('#gg').onchange = e => api('prefsSet', { garde: e.target.checked });
  $('#ga').onchange = async e => { const r = await api('prefsSet', e.target.checked ? { autostart: true, tray: true } : { autostart: false }); if (r && r.err) { ok(r.err); e.target.checked = !e.target.checked; } }; };
const smartG = P.smart; P.smart = async (a) => { await smartG(a); carteGarde(); };
const histoG = P.histo; P.histo = async (a) => { await histoG(a); carteGarde(); };

// ---- Après le FPS Boost / Sans délai : proposer de lancer VB OPTI avec Windows (sinon rien ne s'applique après redémarrage)
let autoDemande = false;
window.apresApi = async (n, a, r) => { if (n === 'fpsSet' && r && r.refuse) { ok('PRO + : connecte-toi avec Discord pour activer ça.'); go('fps'); return; } if (n !== 'fpsSet' || !a || !(a.actif === true || a.lat === true) || autoDemande) return; autoDemande = true;
  try { const g = await api('gardeEtat'); if (g.autostart) return;
    if (await modal('Garder ça après un redémarrage ?', '<p>FPS Boost et Sans délai agissent <b>pendant la partie</b> : VB OPTI doit donc tourner. Pour que ça marche même après avoir éteint le PC, il peut <b>démarrer avec Windows, discrètement dans la barre des tâches</b> (aucune fenêtre ne s\'ouvre). Tu peux l\'arrêter à tout moment avec clic droit → Quitter.</p>', 'Activer', 'Plus tard')) { const r = await api('prefsSet', { autostart: true, tray: true }); ok(r && r.err ? r.err : 'VB OPTI démarrera avec Windows.'); } } catch {} };

// ---- Explications claires de chaque réglage (page FPS Boost)
const fpsExp = P.fps;
P.fps = async () => { await fpsExp(); if (!$('#page') || $('#fx')) return;
  const L = (t, l) => `<p><b>${t}</b></p><ul>${l.map(x => `<li><b>${E(x[0])}</b> — ${E(x[1])}</li>`).join('')}</ul>`;
  $('#page').insertAdjacentHTML('beforeend', `<div class="card" id="fx"><h2>Ce que VB OPTI change, et pourquoi</h2>
  <p class="mut">Rien n'est magique : sur un PC déjà bien réglé, attends-toi à des images plus régulières et moins de micro-saccades, pas à des centaines de FPS en plus. Tout est remis à la fermeture du jeu.</p>
  ${L('FPS Boost (dès que le jeu démarre)', [
    ['Priorité du jeu « Haute »', 'Windows donne le processeur au jeu avant le reste. Pas « Temps réel » : ça peut bloquer Windows.'],
    ['Apps en fond en retrait', 'Navigateur, Spotify, Discord… passent en priorité basse et rendent leur mémoire. Elles ne sont pas fermées (sauf celles de ta liste).'],
    ['Carte graphique puissante pour le jeu', 'Utile surtout sur les PC avec deux cartes graphiques.'],
    ['Plan d\'alimentation performance', 'Le processeur ne ralentit pas en pleine partie (plan « élevées » sur portable pour la batterie).'],
    ['Applications en fond vraiment discrètes', "Navigateur, Discord, Spotify… : leur mémoire est reprise en premier, leur accès au disque passe en dernier et elles sont limitées aux 2 derniers cœurs du processeur. Le jeu garde les autres cœurs et le disque. Tout est remis après la partie."],
    ['OPTI JEUX : le moteur en direct', "Pendant le jeu, un programme qui prend trop de processeur (≥ 7 % pendant 2 s) ou trop de disque (≥ 20 Mo/s) est calmé tout de suite : priorité basse, mode économie, et sa mémoire est rendue au jeu si elle est presque pleine. Il est rendu dès qu'il se calme, dès que tu passes dessus, ou à la fin de la partie. Rien n'est fermé, et Windows, les anti-triche et les logiciels d'enregistrement ne sont jamais touchés."],
    ['Mémoire en attente vidée si besoin', 'Seulement quand la mémoire libre devient faible : moins de saccades. Rien n\'est perdu.']])}
  ${L('Sans délai (45 secondes après le lancement, pour ne pas gêner le chargement)', [
    ['Réseau non bridé par le planificateur multimédia', 'Réglage Windows sans risque pour la connexion. Nagle et la fusion des paquets ne sont plus modifiés : ils ne servent à rien sur les jeux en UDP comme Fortnite.'],
    ['Mode Jeu activé, Game DVR coupé', 'Plus d\'enregistrement vidéo caché en fond.'],
    ['Priorité « jeux » de Windows (MMCSS)', 'Le planificateur multimédia traite le jeu en priorité. Réglage prudent : 10 % de marge gardée pour Windows.'],
    ['Économies d\'énergie coupées (Wi-Fi, PCIe, USB, boost CPU)', 'Évite les micro-coupures quand un composant se met en veille.'],
    ['Minuteur système précis (0,5 ms)', 'Les temps d\'attente du jeu sont plus réguliers.'],
    ['Services en pause (Windows Update, Optimisation de distribution, BITS, Recherche, Télémétrie)', 'Ils ne téléchargent ni n\'indexent pendant la partie, puis redémarrent à la fin.']])}
  <p class="mut"><b>Ce qui n'est jamais fait :</b> pas de priorité Temps réel, pas de désactivation de Windows Defender ni du pare-feu, pas de modification du BIOS, pas de pilote changé, pas de réglage qui redémarre une carte réseau en pleine partie.</p>
  <p class="mut"><b>Après une coupure :</b> si le PC s'éteint pendant une partie, VB OPTI remet tout comme avant au prochain démarrage (si « Lancer avec Windows » est actif, c'est automatique).</p></div>`); };

// ---- Mes jeux : optimisation FiveM (FiveM uniquement)
const jeuxFv = P.jeux;
P.jeux = async () => { await jeuxFv(); const L = await api('jeuxInfo'); if (!$('#page') || !L.some(g => g.nom === 'FiveM' && g.detecte)) return;
  const f = await api('fivemAdminEtat'); if (!$('#page') || $('#fa')) return;
  $('#page').insertAdjacentHTML('beforeend', `<div class="card" id="fa"><b>Optimisation FiveM : lancement sans administrateur</b>
    <p class="mut">${f.admin ? '⚠ FiveM est réglé pour démarrer en mode administrateur. Ce n\'est pas nécessaire : sans lui, le glisser-déposer, Discord et certains overlays marchent mieux, et un bug de FiveM a moins de pouvoir sur ton PC.' : '✔ FiveM ne démarre pas en mode administrateur.'} Ce réglage ne concerne <b>que FiveM</b> : les autres applications et les réglages généraux de Windows ne changent pas.</p>
    ${f.admin ? '<button class="b1" id="fo">Désactiver le mode administrateur pour FiveM</button>' : (f.sans ? '<button class="b2" id="fr">Remettre comme avant</button>' : '')}</div>`);
  if ($('#fo')) $('#fo').onclick = async () => { const r = await api('fivemAdminOff'); ok(r ? 'FiveM démarrera sans mode administrateur.' : 'Windows n\'a pas pris le changement (lance VB OPTI en administrateur).'); go('jeux'); };
  if ($('#fr')) $('#fr').onclick = async () => { await api('fivemAdminRestaurer'); ok('Remis comme avant.'); go('jeux'); }; };

// ---- PRO + : accès par rôle Discord (le contrôle réel est aussi fait dans l'application, pas seulement ici)
const PRO = ['opti', 'lat', 'fps', 'analyse', 'vent', 'radeon', 'demarrage', 'reseau', 'freeze'];
let ACC = null;
const accesMaj = async () => { try { ACC = await api('accesEtat'); } catch { ACC = null; } return ACC; };
const verrouMenu = async () => { const a = await accesMaj();
  { const a0 = NAV.some(n => n[0] === 'admin'), veut = !!(a && a.admin); if (a0 !== veut) { if (veut) NAV.splice(NAV.findIndex((n, i) => i > 0 && n[0] === 'H'), 0, ['admin', 'Admin']); else NAV.splice(NAV.findIndex(n => n[0] === 'admin'), 1); menu0(); const on = document.querySelector(`#nav a[data-p="${PAGE}"]`); if (on) on.classList.add('on'); } } DC = a && a.connecte && a.user && a.user.nom ? { nom: a.user.nom, avatar: a.user.avatar || null } : null; appliquerCompte(); const verrou = a && a.configure && !a.ok;
  PRO.forEach(k => { const e = document.querySelector(`#nav a[data-p="${k}"]`); if (!e) return; const l = e.querySelector('.lk'); if (verrou && !l) e.insertAdjacentHTML('beforeend', '<span class="lk">🔒</span>'); if (!verrou && l) l.remove(); }); };
const menu0 = menu; menu = function () { menu0(); verrouMenu(); };
const nomPage = (k) => ((NAV.find(n => n[0] === k) || [])[1]) || 'PRO +';
const pageVerrou = (k, a) => {
  const nom = a.user && a.user.nom ? E(a.user.nom) : '';
  const msg = a.expire ? 'Ta connexion Discord a expiré (elle dure 7 jours). Reconnecte-toi : ça prend quelques secondes.'
    : a.connecte && !a.ok ? (a.membre ? `Tu es connecté${nom ? ' en tant que <b>' + nom + '</b>' : ''}, mais tu n'as pas le rôle <b>${E(a.nomRole)}</b> sur le serveur Discord.` : `Tu es connecté${nom ? ' en tant que <b>' + nom + '</b>' : ''}, mais tu n'es pas membre du serveur Discord.`)
    : `Cette partie fait partie de <b>PRO +</b> : elle est réservée aux membres du serveur Discord qui ont le rôle <b>${E(a.nomRole)}</b>.`;
  $('#page').innerHTML = head('PRO +', nomPage(k), 'Réservé aux membres du serveur Discord.') + `<div class="card verrou"><div class="lg">🔒</div><h2>PRO + verrouillé</h2><p>${msg}</p>
    <p class="mut">Clique sur « Se connecter avec Discord » : une fenêtre officielle de Discord s'ouvre. VB OPTI lit seulement ton pseudo et tes rôles sur ce serveur. Ton mot de passe Discord n'est jamais vu par VB OPTI.</p>
    <div class="row" style="justify-content:center"><button class="b1" id="dc">Se connecter avec Discord</button>${a.invite ? '<button class="b2" id="di">Rejoindre le serveur</button>' : ''}${a.connecte || a.expire ? '<button class="b2" id="dd">Se déconnecter</button>' : ''}</div></div>`;
  $('#dc').onclick = async () => { $('#dc').disabled = true; const r = await api('accesConnecter'); if (r.annule) return go(k); if (!r.ok) { await accesMaj(); return erreur('Connexion Discord impossible', r.t); }
    await verrouMenu(); ok(r.acces ? 'Accès PRO + activé ✔' : 'Connecté, mais le rôle manque.'); go(k); };
  if ($('#di')) $('#di').onclick = () => api('accesInviter'); if ($('#dd')) $('#dd').onclick = async () => { await api('accesDeconnecter'); await verrouMenu(); go(k); };
};
PRO.forEach(k => { const w = P[k]; if (!w) return; P[k] = async (...args) => { const a = await accesMaj(); if (a && a.configure && !a.ok) return pageVerrou(k, a); return w(...args); }; });
// le profil « Je joue » du tableau de bord appartient à FPS Boost : caché sans accès
const dashPro = P.dash; P.dash = async () => { await dashPro(); const a = await accesMaj(); DC = a && a.connecte && a.user && a.user.nom ? { nom: a.user.nom, avatar: a.user.avatar || null } : null; appliquerCompte(); if (a && a.configure && !a.ok) { const j = $('#jp'); if (j) j.remove(); } };
// Paramètres : compte Discord
const infosPro = P.infos; P.infos = async (...x) => { await infosPro(...x); const a = await accesMaj(); if (!a || !a.configure || !$('#page')) return;
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><b>Compte Discord (PRO +)</b><p class="mut">${a.ok ? '✔ Accès PRO + actif' + (a.user ? ' pour <b>' + E(a.user.nom) + '</b>' : '') + (a.jours ? ' (connexion valable encore ' + a.jours + ' jour' + (a.jours > 1 ? 's' : '') + ')' : '') + '.' : a.connecte ? 'Connecté, mais le rôle ' + E(a.nomRole) + ' manque.' : 'Non connecté : les pages PRO + sont verrouillées.'}</p><div class="row" style="justify-content:flex-start"><button class="b1" id="pc">${a.connecte ? 'Reconnecter' : 'Se connecter avec Discord'}</button>${a.connecte || a.expire ? '<button class="b2" id="pd2">Se déconnecter</button>' : ''}<button class="b2" id="pv">Revérifier mon rôle</button></div></div>`);
  $('#pc').onclick = async () => { const r = await api('accesConnecter'); if (r.annule) return; if (!r.ok) return erreur('Connexion Discord impossible', r.t); await verrouMenu(); ok(r.acces ? 'Accès PRO + activé ✔' : 'Connecté, mais le rôle manque.'); go('infos'); };
  if ($('#pd2')) $('#pd2').onclick = async () => { await api('accesDeconnecter'); await verrouMenu(); go('infos'); };
  $('#pv').onclick = async () => { await api('accesRafraichir'); await verrouMenu(); ok('Rôle revérifié.'); go('infos'); }; };
// Paramètres : état du noyau natif (C++)
const infosCore = P.infos; P.infos = async (...x) => { await infosCore(...x); let c = null; try { c = await window.vb.api('coreEtat'); } catch {} if (!c || !$('#page')) return;
  $('#page').insertAdjacentHTML('beforeend', `<div class="card"><b>Noyau natif</b><p class="mut">${c.actif ? '✔ Actif : lecture des jeux, des réglages Windows et nettoyage en C++ (plus rapide).' : 'Pas actif : VB OPTI utilise la méthode classique (PowerShell). Tout fonctionne, en un peu plus lent.'}</p></div>`); };
// ===== Espace administrateur : membres PRO, retrait d'accès, téléchargements =====
P.admin = async () => {
  const a = await accesMaj();
  if (!a || !a.admin) { $('#page').innerHTML = `${head('Admin', 'Réservé')}<div class="card verrou"><div class="lg">🔒</div><h2>Réservé à l'administrateur</h2><p class="mut">Connecte-toi avec le compte Discord administrateur pour voir cette page.</p></div>`; return; }
  const A = (k, x) => window.vb.api(k, x);
  const s = await A('adminEtat');
  const date = d => { try { return new Date(d).toLocaleDateString('fr-BE'); } catch { return ''; } };
  const rendre = async () => {
    if (!s.jeton) {
      $('#page').innerHTML = `${head('Admin', "Gérer l'accès PRO +")}<div class="card"><h2>Connecter ton bot Discord</h2>
        <p class="mut">Pour compter les membres et retirer des accès, VB OPTI a besoin du jeton d'un bot Discord présent sur ton serveur. Il reste sur ton PC (chiffré par Windows), n'est jamais envoyé ailleurs qu'à Discord et n'est pas dans le code.</p>
        <ol><li>Va sur <b>discord.com/developers/applications</b> → ton application → onglet <b>Bot</b>.</li>
        <li>Active <b>Server Members Intent</b> (Privileged Gateway Intents), puis clique <b>Save Changes</b>.</li>
        <li>Clique <b>Reset Token</b>, copie le jeton, colle-le ci-dessous.</li>
        <li>Invite le bot : onglet <b>OAuth2 → URL Generator</b> → coche <b>bot</b>, puis la permission <b>Manage Roles</b> → ouvre le lien généré et choisis ton serveur.</li>
        <li>Sur Discord : Paramètres du serveur → Rôles → glisse le rôle du bot <b>au-dessus</b> du rôle ${E(s.nomRole)}.</li></ol>
        <p><input type="password" id="adj" placeholder="Jeton du bot" style="width:100%" autocomplete="off"></p>
        <div class="row"><button class="b1" id="ads">Enregistrer le jeton</button></div>
        <p class="mut">Ne partage jamais ce jeton. S'il fuite : « Reset Token » sur le portail Discord.</p></div>`;
      $('#ads').onclick = async () => { const r = await A('adminJeton', $('#adj').value); if (!r.ok) return erreur('Jeton refusé', r.t); ok('Bot connecté à ' + (r.serveur || 'ton serveur') + ' ✔'); s.jeton = true; rendre(); };
      return;
    }
    $('#page').innerHTML = `${head('Admin', "Gérer l'accès PRO +")}<div class="card"><p class="mut">Chargement…</p></div>`;
    const [m, d] = await Promise.all([A('adminMembres'), A('adminTelechargements')]);
    if (!m.ok) { $('#page').innerHTML = `${head('Admin', "Gérer l'accès PRO +")}<div class="card"><h2>Impossible de lire le serveur</h2><p>${E(m.t)}</p><div class="row"><button class="b2" id="adr">Réessayer</button><button class="b2" id="adx">Changer le jeton</button></div></div>`;
      $('#adr').onclick = rendre; $('#adx').onclick = async () => { await A('adminJetonRetirer'); s.jeton = false; rendre(); }; return; }
    const carte = u => `<div class="dp" data-nom="${E((u.nom + ' ' + u.pseudo).toLowerCase())}"><img src="${u.avatar || 'avatar.jpg'}" onerror="this.src='avatar.jpg'" alt=""><div class="dn" title="ID ${E(u.id)}"><span class="dl"><b>${E(u.nom)}</b>${u.pro ? `<span class="pill ok">${E(s.nomRole)}</span>` : ''}</span><small class="mut">@${E(u.pseudo)}</small><small class="mut">Arrivé le ${date(u.depuis)}</small></div>${u.pro ? `<button class="b2" data-r="${E(u.id)}" data-n="${E(u.nom)}">Retirer</button>` : `<button class="b2" data-gv="${E(u.id)}" data-n="${E(u.nom)}">Donner</button>`}</div>`;
    $('#page').innerHTML = `${head('Admin', m.serveur || "Gérer l'accès PRO +")}
      <div class="g3">
        <div class="card"><small class="mut">Membres du serveur</small><h1>${m.total}</h1></div>
        <div class="card"><small class="mut">Accès ${E(s.nomRole)} en cours</small><h1>${m.pro.length}</h1></div>
        <div class="card"><small class="mut">Téléchargements de l'installeur</small><h1>${d.ok ? d.total : 'n/d'}</h1><small class="mut">${d.ok ? 'compteur public GitHub, toutes versions' : E(d.t || '')}</small></div>
      </div>
      <div class="card"><h2>Profils Discord</h2>
        <p class="mut">Les membres ${E(s.nomRole)} d'abord, puis les autres membres du serveur${m.total > m.membres.length ? ' (les ' + m.membres.length + ' premiers)' : ''}. Retirer l'accès enlève le rôle sur Discord : l'appli de la personne se verrouille à sa prochaine vérification (au démarrage, puis toutes les 6 h ; au plus 72 h hors ligne).</p>
        <p><input id="dq" placeholder="Rechercher un nom ou un pseudo" style="width:100%"></p>
        <div class="dg" id="dgr">${m.membres.map(carte).join('') || '<p class="mut">Aucun membre trouvé.</p>'}</div></div>
      <div class="card"><h2>Donner l'accès</h2><p><input id="ada" placeholder="Identifiant Discord de la personne" style="width:100%"></p><div class="row"><button class="b1" id="adg">Donner l'accès ${E(s.nomRole)}</button></div></div>
      <div class="card"><p class="mut">VB OPTI ne collecte rien sur ses utilisateurs (tout reste en local) : on ne peut donc pas compter ceux qui l'utilisent sans le rôle. Tu vois ici les membres de ton serveur et ceux qui ont l'accès PRO +.</p>
        <div class="row"><button class="b2" id="adr">Actualiser</button><button class="b2" id="adx">Retirer le jeton du bot</button></div></div>`;
    $('#dq').oninput = e => { const q = e.target.value.trim().toLowerCase(); document.querySelectorAll('#dgr .dp').forEach(c => c.style.display = !q || c.dataset.nom.includes(q) ? '' : 'none'); };
    document.querySelectorAll('[data-gv]').forEach(b => b.onclick = async () => { const r = await A('adminAjouter', b.dataset.gv); if (!r.ok) return erreur('Accès non donné', r.t); ok('Accès donné à ' + b.dataset.n + ' ✔'); rendre(); });
    $('#adr').onclick = rendre;
    $('#adx').onclick = async () => { if (!(await modal('Retirer le jeton', '<p>Le jeton sera effacé de ce PC. Tu devras le saisir à nouveau pour gérer les accès.</p>'))) return; await A('adminJetonRetirer'); s.jeton = false; rendre(); };
    $('#adg').onclick = async () => { const r = await A('adminAjouter', $('#ada').value); if (!r.ok) return erreur('Accès non donné', r.t); ok('Accès donné ✔'); rendre(); };
    document.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { if (!(await modal("Retirer l'accès", `<p>Retirer le rôle ${E(s.nomRole)} à <b>${b.dataset.n}</b> ?</p><p class="mut">Son appli perdra PRO + à sa prochaine vérification. Tu peux lui redonner l'accès à tout moment.</p>`))) return;
      const r = await A('adminRetirer', b.dataset.r); if (!r.ok) return erreur('Accès non retiré', r.t); ok('Accès retiré ✔'); rendre(); });
  };
  await rendre();
};
// Paramètres : afficher son identifiant Discord (utile pour la liste des administrateurs)
const infosId = P.infos; P.infos = async (...x) => { await infosId(...x); const a = ACC; if (!a || !a.user || !a.user.id) return; const c = $('#pv') && $('#pv').closest('.card'); if (c) c.insertAdjacentHTML('beforeend', `<p class="mut">Ton identifiant Discord : <b>${E(a.user.id)}</b></p>`); };
verrouMenu();

// ---- Page « Latence minimale » : tout le maximum de performance et le minimum de latence en un seul endroit
P.lat = async () => {
  const p = await api('maxPlan'), E2 = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const li = (ok, t, d) => `<li>${ok ? '✔' : '○'} ${t}${d ? ` <small class="mut">· ${d}</small>` : ''}</li>`;
  const fait = p.etat;
  $('#page').innerHTML = head('lat', 'Latence minimale', 'Le maximum de performance et le moins de délai possible, en un seul clic.') + `
  <div class="card"><b>${fait ? '✔ Appliqué le ' + new Date(fait.date).toLocaleString('fr-BE') : 'Rien n\'est encore appliqué'}</b>
    <p class="mut">Un seul bouton règle tout ce qui peut baisser les ms et monter les FPS : Windows, graphismes du jeu, FPS Boost + Sans délai. (La carte réseau se règle à part, sur la page Réseau.) Tout est réversible avec « Tout remettre comme avant ».</p>
    <ul>
      ${li(!p.win.length, 'Réglages Windows : plan Ultime, mode jeu, priorité, effets réduits, souris précise, affichage direct en fenêtré', p.win.length ? p.win.length + ' à changer' : 'déjà réglés')}
      ${p.gr.length ? p.gr.map(g => li(!g.n, 'Graphismes ' + E2(g.nom) + ' : ' + (g.preset === 'lat' ? 'latence minimale' : 'FPS max'), g.n ? g.n + ' réglage(s) à changer : ferme le jeu, puis clique sur Appliquer' : 'déjà réglés')).join('') : li(false, 'Graphismes des jeux', 'aucun fichier de réglages trouvé (lance le jeu une fois)')}
      ${li(true, 'À chaque partie : applications en fond discrètes (mémoire, disque, 2 derniers cœurs), VB OPTI en retrait. Le processus du jeu n\'est jamais modifié', 'automatique avec FPS Boost')}
      ${li(p.boost && p.lat, 'FPS Boost + Sans délai + micro-freezes + concentration', p.boost && p.lat ? 'actifs' : 'à activer')}
    </ul>
    <p class="mut">Ferme tes jeux avant : un jeu ouvert réécrit ses réglages et le bouton ne peut pas les changer. Un redémarrage du PC termine le minuteur précis.</p>
    <div class="row" style="justify-content:flex-start"><button class="b1" id="lm">Appliquer le maximum</button><button class="b2" id="lr">Tout remettre comme avant</button></div></div>
  <div class="card"><b>À régler une fois à la main (le plus gros gain restant)</b>
    <p class="mut">Ces réglages sont dans le pilote de ta carte graphique : VB OPTI ne peut pas les poser sans risque, mais ce sont eux qui baissent le plus le délai.</p>
    <ul>
      <li><b>Radeon Anti-Lag</b> : logiciel AMD Adrenalin → Jeux → Graphismes → Radeon Anti-Lag <b>Activé</b>. C'est l'équivalent de NVIDIA Reflex : il réduit le délai entre ton clic et l'image.</li>
      <li><b>Radeon Chill</b> et <b>Enhanced Sync</b> : <b>Désactivés</b> (ils ajoutent du délai).</li>
      <li><b>Radeon Boost</b> : désactivé (il baisse la résolution quand tu bouges la souris).</li>
      <li><b>Écran</b> : fréquence au maximum (voir page BIOS) et, si ton écran l'a, mode « Overdrive / Response Time » sur Rapide, sans option « Motion smoothing ».</li>
      <li><b>Fortnite</b> : limite de FPS réglée sur la fréquence de ton écran ou un peu en dessous (un jeu qui dépasse ce que la carte graphique peut faire accumule du retard).</li>
    </ul></div>`;
  const show = async (titre, r) => modal(titre, '<ul>' + (r.out || []).map(x => `<li>${x.ok ? '✔' : '⚠'} ${E2(x.t)}${x.d ? ' <small class="mut">— ' + E2(x.d) + '</small>' : ''}</li>`).join('') + '</ul>' + (r.ok ? '' : '<p>' + E2(r.t || '') + '</p>'), 'OK', '');
  $('#lm').onclick = async () => {
    if (!p.pro) return modal('Accès PRO +', '<p>Cette page demande l\'accès PRO + (connexion Discord).</p>', 'OK', '');
    if (!await modal('Appliquer le maximum', '<p>VB OPTI va régler Windows, tes jeux, le réseau et activer FPS Boost + Sans délai. Un point de restauration Windows est créé. Tout est réversible ici même.</p>', 'Appliquer')) return;
    $('#lm').disabled = true; $('#lm').textContent = 'En cours…'; let r; try { r = await api('maxAppliquer'); } catch (e) { r = { ok: false, t: String((e && e.message) || e), out: [] }; } await show(r.ok ? 'Terminé' : 'Oups', r); go('lat'); };
  $('#lr').onclick = async () => { if (!await modal('Tout remettre', '<p>Coupe FPS Boost / Sans délai, remet la carte réseau, les graphismes et les réglages Windows comme par défaut.</p>', 'Remettre')) return; const r = await api('maxRestaurer'); await show('Remis comme avant', r); go('lat'); };
};

// ---- Thème : clair (défaut) ou sombre, bouton dans la barre du haut
(() => { try {
  const lire = () => { try { return localStorage.getItem('vbTheme'); } catch { return null; } };
  const poser = c => document.documentElement.classList.toggle('clair', c);
  poser(lire() !== 'sombre');
  const tb = document.getElementById('tb'); if (!tb || document.getElementById('th')) return;
  const b = document.createElement('button'); b.id = 'th'; b.title = 'Thème clair / sombre';
  const maj = () => { b.textContent = document.documentElement.classList.contains('clair') ? '☾' : '☀'; };
  b.onclick = () => { const c = !document.documentElement.classList.contains('clair'); poser(c); try { localStorage.setItem('vbTheme', c ? 'clair' : 'sombre'); } catch {} maj(); };
  const lg = document.getElementById('lg'); const cible = lg || tb.querySelector('button'); tb.insertBefore(b, cible || null); maj();
} catch {} })();

// ---- Longues listes d'explications : repliées par défaut, bouton « Voir le détail »
(() => { try {
  const traiter = () => {
    document.querySelectorAll('#page .card:not([data-rep])').forEach(c => {
      c.dataset.rep = '1'; if (c.classList.contains('nofold')) return;
      if (c.querySelector('button, input, select, textarea, canvas, svg')) return;
      if (c.querySelectorAll('li').length < 5 && (c.innerText || '').length < 650) return;
      c.classList.add('rep');
      const b = document.createElement('button'); b.className = 'b2 repb'; b.style.cssText = 'margin:-4px 0 14px 4px'; b.textContent = 'Voir le détail ▾';
      b.onclick = () => { const o = c.classList.toggle('ouvert'); b.style.marginTop = o ? '0' : '-4px'; b.textContent = o ? 'Réduire ▴' : 'Voir le détail ▾'; };
      c.after(b);
    });
  };
  let t = null; const pg = document.getElementById('page'); if (!pg) return;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(traiter, 120); }).observe(pg, { childList: true, subtree: true });
} catch {} })();

// ---- Page « OPTI JEUX » : le moteur qui calme en direct les programmes pendant la partie
P.opti = async () => {
  const g = await api('gouvEtat'), E2 = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ligne = x => `<li><b>${E2(x.n)}</b> <small class="mut">— ${x.r === 'disque' ? x.mb + ' Mo/s sur le disque' : x.r === 'blocage' ? 'cause d\'un micro-blocage (' + x.cpu + ' % du processeur)' : x.cpu + ' % du processeur'}</small></li>`;
  $('#page').innerHTML = head('opti', 'OPTI JEUX', 'Le moteur de VB OPTI qui protège ta partie en direct.') + `
  <div class="card nofold"><b>${g.actif ? '● En marche : ' + E2(g.jeu || 'partie en cours') : g.on ? 'Prêt (se lance avec le jeu)' : 'Désactivé'}</b>
    <p class="mut">Pendant une partie, OPTI JEUX surveille tous les programmes chaque seconde. Un programme qui prend trop de processeur (7 % ou plus pendant 2 s) ou trop de disque (20 Mo/s ou plus) est calmé tout de suite : priorité basse, mode économie, mémoire et disque derrière le jeu. Il est rendu dès qu'il se calme, dès que tu passes dessus, ou à la fin de la partie.</p>
    <label class="row" style="justify-content:flex-start;gap:10px"><input type="checkbox" id="og" ${g.on ? 'checked' : ''}> <span>Activer OPTI JEUX</span></label>
    <label class="row" style="justify-content:flex-start;gap:10px"><input type="checkbox" id="os" ${g.strict ? 'checked' : ''}> <span>Mode strict (seuils plus bas : 3 % du processeur, 8 Mo/s)</span></label>
    <p class="mut">Le mode strict calme plus de programmes, mais peut ralentir Discord ou ta musique : ajoute-les plus bas dans « à ne jamais toucher ». Pris en compte à la prochaine partie.</p>
    <p class="mut">Il fonctionne seul : pas besoin d'activer FPS boost.</p></div>
  ${g.actif ? `<div class="card"><b>Calmés pendant cette partie</b>${g.gain ? `<p class="mut">Environ ${g.gain} % de processeur rendus au jeu (estimation : somme de ce que ces programmes prenaient).</p>` : ''}${g.calmes.length ? '<ul>' + g.calmes.map(ligne).join('') + '</ul>' : '<p class="mut">Aucun programme n\'a eu besoin d\'être calmé pour l\'instant.</p>'}</div>` : ''}
  <div class="card"><b>Dernière partie${g.dern ? ' : ' + E2(g.dern.jeu) + ' · ' + new Date(g.dern.date).toLocaleString('fr-BE') : ''}</b>${g.dern && g.dern.gain ? `<p class="mut">Environ ${g.dern.gain} % de processeur rendus au jeu (estimation).</p>` : ''}
    ${g.dern ? (g.dern.calmes.length ? '<ul>' + g.dern.calmes.map(ligne).join('') + '</ul>' : '<p class="mut">Aucun programme n\'a pris trop de ressources : rien à calmer.</p>') : '<p class="mut">Pas encore de partie suivie.</p>'}</div>
  <div class="card nofold"><b>Côté Windows (Latence minimale)</b>
    <ul><li>Services de fond mis en pause pendant la partie : Optimisation de distribution, indexation (Search) ; Windows Update n'est jamais arrêté, télémétrie, rapports d'erreurs, Cartes. Ils redémarrent à la fin.</li>
    <li>Tâches de maintenance déjà en cours (diagnostic de compatibilité, défragmentation, nettoyage de composants) : arrêtées, elles repartent seules plus tard.</li>
    <li>Programmes Windows qui chargent le PC (TiWorker, indexation, CompatTelRunner, WebView2, SmartScreen…) : calmés comme les autres, jamais fermés.</li>
    <li>Plan d'alimentation, mode jeu, priorité des jeux, minuteur 0,5 ms, économies d'énergie PCIe/USB/Wi-Fi coupées : appliqués puis remis à la fin.</li></ul></div>
  <div class="card nofold"><b>Réglage par jeu</b>
    <p class="mut">Le mode strict peut être activé seulement pour certains jeux (par exemple FiveM, où chaque image compte).</p>
    ${(g.jeux || []).map(n => `<label class="row" style="justify-content:flex-start;gap:10px"><input type="checkbox" data-sj="${E2(n)}" ${(g.strictJeu || {})[n] ? 'checked' : ''}> <span>Mode strict pour ${E2(n)}</span></label>`).join('')}
    <label class="row" style="justify-content:flex-start;gap:10px;margin-top:10px"><input type="checkbox" id="osv" ${g.suivi ? 'checked' : ''}> <span>Suivre mes parties et mesurer les FPS (page Preuve)</span></label></div>
  <div class="card nofold"><b>Tes programmes à ne jamais toucher</b>
    <p class="mut">Ajoute ici un programme qu'OPTI JEUX ne doit jamais calmer (par exemple ton logiciel de stream ou de musique). Écris son nom sans « .exe ».</p>
    <div class="row" style="justify-content:flex-start;flex-wrap:wrap">${(g.garde || []).map(x => `<span class="pill pk">${E2(x)} <a href="#" data-rm="${E2(x)}" style="margin-left:6px">✕</a></span>`).join('') || '<small class="mut">Aucun pour l\'instant.</small>'}</div>
    <div class="row" style="justify-content:flex-start"><input type="text" id="gnom" placeholder="ex : Spotify" style="max-width:220px"><button class="b2" id="gadd">Ajouter</button></div></div>
  <div class="card nofold"><b>Depuis le début</b><p class="mut">${g.tot.parties} partie(s) suivie(s), ${g.tot.calmes} programme(s) calmé(s) au total.</p></div>
  <div class="card nofold"><b>Ce qu'OPTI JEUX ne touche jamais</b>
    <ul><li>Windows et ses services, VB OPTI lui-même.</li><li>Les anti-triche (EasyAntiCheat, BattlEye, Vanguard, FACEIT).</li><li>Les logiciels d'enregistrement et de stream (OBS, Medal, Streamlabs, XSplit).</li><li>Steam, Epic, Riot, FiveM, GTA et le jeu en cours.</li><li>Le programme que tu as au premier plan.</li></ul>
    <p class="mut">Rien n'est jamais fermé. Tout est remis comme avant à la fin de la partie.</p></div>`;
  const gsave = async l => { await api('fpsSet', { garde: l }); go('opti'); };
  $('#gadd').onclick = () => { const v = $('#gnom').value.replace(/\.exe$/i, '').trim(); if (v) gsave([...(g.garde || []), v]); };
  document.querySelectorAll('#page [data-rm]').forEach(a => a.onclick = e => { e.preventDefault(); gsave((g.garde || []).filter(x => x !== a.dataset.rm)); });
  document.querySelectorAll('#page [data-sj]').forEach(c => c.onchange = async () => { const o = { ...(g.strictJeu || {}) }; o[c.dataset.sj] = c.checked; await api('fpsSet', { strictJeu: o }); ok('Réglage enregistré (prochaine partie).'); go('opti'); });
  $('#osv').onchange = async e => { await api('fpsSet', { suivi: e.target.checked }); ok(e.target.checked ? 'Suivi des parties activé.' : 'Suivi des parties désactivé.'); go('opti'); };
  $('#os').onchange = async e => { await api('fpsSet', { strict: e.target.checked }); ok(e.target.checked ? 'Mode strict activé' : 'Mode strict désactivé'); go('opti'); };
  $('#og').onchange = async e => { await api('fpsSet', { gouv: e.target.checked }); ok(e.target.checked ? 'OPTI JEUX activé' : 'OPTI JEUX désactivé'); go('opti'); };
};
