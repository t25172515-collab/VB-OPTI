// Bouton FR / EN : traduit le menu, les titres et les boutons principaux (les longs textes d'explication restent en français pour l'instant)
(() => {
  let L = 'fr'; try { L = localStorage.getItem('vbLang') === 'en' ? 'en' : 'fr'; } catch {}
  const EN = {
    'ESSENTIEL': 'ESSENTIALS', 'PLUS': 'MORE', 'ACCUEIL': 'HOME', 'DIAGNOSTIC': 'DIAGNOSTICS', 'NETTOYAGE': 'CLEANING', 'OPTIMISATION': 'OPTIMIZATION', 'SURVEILLANCE': 'MONITORING', 'SYSTÈME': 'SYSTEM',
    'Réduire': 'Collapse', 'Tableau de bord': 'Dashboard', 'Analyse du PC': 'PC analysis', 'Mes jeux': 'My games', 'Graphismes des jeux': 'Game graphics', 'Réglages Windows': 'Windows settings', 'FPS boost': 'FPS boost',
    'Nettoyage': 'Cleaning', 'Santé du PC': 'PC health', 'Après la partie': 'After the game', 'Ventilateurs': 'Fans', 'Pilote graphique': 'Graphics driver', 'Démarrage': 'Startup', 'Réseau': 'Network', 'Overlay FPS': 'FPS overlay',
    'Micro-freezes': 'Micro-freezes', 'Sauvegarde et partage': 'Backup and sharing', 'Historique': 'History', 'Mises à jour': 'Updates', 'Paramètres': 'Settings', 'Assistant': 'Assistant', 'Diagnostic': 'Diagnostics',
    'Matériel et BIOS': 'Hardware and BIOS', 'Analyse disque': 'Disk analysis', 'Désinstalleur': 'Uninstaller', 'Fichiers temporaires': 'Temporary files', 'Réparation Windows': 'Windows repair', 'CPU — priorité des processus': 'CPU — process priority',
    'Packs graphiques': 'Graphics packs', 'Profils par jeu': 'Game profiles', 'Boîte noire': 'Black box', 'Mes parties': 'My matches', 'Ventilateurs et températures': 'Fans and temperatures', 'Historique et restauration': 'History and restore',
    'Mises à jour et nouveautés': 'Updates and what\'s new', 'Téléchargements': 'Downloads', 'Forfait Free ·': 'Free plan ·', 'Mettre à niveau': 'Upgrade', 'VB OPTI — TABLEAU DE BORD': 'VB OPTI — DASHBOARD',
    'Lance un jeu avec ton PC déjà optimisé.': 'Launch a game with your PC already optimized.', 'Ajouter un jeu': 'Add a game', 'Ton jeu n\'est pas dans la liste ? Choisis son .exe.': 'Your game is not in the list? Pick its .exe.',
    'Lancer optimisé': 'Launch optimized', 'Retirer de la liste': 'Remove from list', 'Réglages du boost': 'Boost settings', 'Profil du jeu': 'Game profile', 'Graphismes': 'Graphics',
    'Détecté sur ce PC': 'Detected on this PC', 'Non détecté': 'Not detected', 'En cours de jeu': 'In game', 'PARTIES': 'MATCHES', 'TEMPS': 'TIME', 'DERNIÈRE': 'LAST',
    'OK': 'OK', 'Annuler': 'Cancel', 'Appliquer': 'Apply', 'Installer': 'Install', 'Plus tard': 'Later', 'Mettre à jour': 'Update', 'Installer maintenant': 'Install now', 'Enregistrer': 'Save', 'Enregistré.': 'Saved.',
    'Vérifier les mises à jour': 'Check for updates', 'Remettre par défaut': 'Reset to default', 'Tout remettre': 'Restore everything', 'Tout remettre comme avant': 'Restore everything as before', 'Terminé': 'Done', 'Super': 'Great',
    'Nettoyer': 'Clean', 'Copier l\'erreur': 'Copy the error', 'Lancer': 'Launch', 'Retirer': 'Remove', 'Gérer': 'Manage', 'Mise à jour réussie': 'Update successful', 'Mise à jour en cours…': 'Updating…',
    'Nettoyage automatique': 'Automatic cleaning', 'Réglages Windows ': 'Windows settings', 'Graphismes des jeux ': 'Game graphics', 'DNS et démarrage': 'DNS and startup', 'Aucune modification': 'No changes', 'Actuellement': 'Currently',
    'Optimiser mon PC': 'Optimize my PC', 'Analyser': 'Analyze', 'Relancer en administrateur': 'Restart as administrator', 'Confidentialité': 'Privacy', 'Fichiers temporaires ': 'Temporary files',
    'Mode concentration en cours': 'Focus mode on', 'Remettre les notifications': 'Restore notifications', 'Démarrer': 'Start', 'Arrêter': 'Stop', 'Copier': 'Copy', 'Fermer': 'Close', 'Oui': 'Yes', 'Non': 'No',
    'Super !': 'Great!', 'Détecté': 'Detected', 'Activé': 'On', 'Désactivé': 'Off', 'Par défaut': 'Default', 'Économie d\'énergie': 'Power saver', 'Équilibré': 'Balanced', 'Performances élevées': 'High performance', 'Performances ultimes': 'Ultimate performance',
    'Mode Jeu Windows': 'Windows Game Mode', 'Plan d\'alimentation': 'Power plan', 'Transparence de Windows': 'Windows transparency', 'Version du BIOS': 'BIOS version', 'Mode de démarrage': 'Boot mode', 'Vitesse de la RAM': 'RAM speed', 'Double canal': 'Dual channel',
    'Redémarrer dans le BIOS': 'Restart into BIOS', 'Annuler le redémarrage': 'Cancel the restart', 'Tout est bon': 'All good', 'À revoir': 'To review'
  };
  const RX = [[/^Version (.+) disponible\.?$/, 'Version $1 available.'], [/^Nouvelle version (.+)$/, 'New version $1'], [/^(.+) ajouté\.$/, '$1 added.'], [/^Installer la version (.+)$/, 'Install version $1'], [/^Lancer (.+) en mode optimisé$/, 'Launch $1 in optimized mode'], [/^Retirer (.+)$/, 'Remove $1'], [/^Version (.+)$/, 'Version $1'], [/^● Version (.+) disponible\.$/, '● Version $1 available.']];
  const tr = (s) => { const m = s.match(/^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}.?!…]*)$/u); if (!m || !m[2]) return s; let r = EN[m[2]]; if (r === undefined) for (const [re, o] of RX) if (re.test(m[2])) { r = m[2].replace(re, o); break; } return r === undefined ? s : m[1] + r + m[3]; };
  const walk = (n) => {
    if (n.nodeType === 3) { const t = tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(n.tagName) && !n.placeholder) return;
    for (const a of ['title', 'placeholder']) if (n.getAttribute && n.hasAttribute(a)) { const v = n.getAttribute(a), t = tr(v); if (t !== v) n.setAttribute(a, t); }
    for (const c of [...n.childNodes]) walk(c);
  };
  const btn = document.createElement('button'); btn.id = 'lg'; btn.textContent = L === 'en' ? 'FR' : 'EN'; btn.title = L === 'en' ? 'Passer en français' : 'Switch to English'; btn.style.cssText = 'width:40px;font-weight:700;font-size:11px';
  btn.onclick = () => { try { localStorage.setItem('vbLang', L === 'en' ? 'fr' : 'en'); } catch {} location.reload(); };
  const tb = document.getElementById('tb'); if (tb) tb.insertBefore(btn, tb.querySelector('button'));
  if (L !== 'en') return;
  document.documentElement.lang = 'en';
  const obs = new MutationObserver((ms) => { obs.disconnect(); try { for (const m of ms) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); } } catch {} obs.observe(document.body, { childList: true, subtree: true, characterData: true }); });
  walk(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true });
})();
