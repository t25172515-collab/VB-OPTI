# VB OPTI — Mode d'emploi

## Lancement rapide (recommandé)

Double-clique sur **`LANCER.bat`** : il installe tout ce qui manque (une seule fois) puis ouvre VB OPTI. Pour une mise à jour, copie les nouveaux fichiers par-dessus l'ancien dossier sans supprimer `node_modules`. Si tu as quand même tout remplacé, relance simplement `LANCER.bat`.

## Nouveautés de la version 1.1

- **Mes jeux** : tes jeux, ton temps de jeu, « Lancer optimisé ».
- **Graphismes des jeux** : FiveM, GTA V et Fortnite en un clic (Équilibré ou FPS max), copie de sauvegarde et bouton « Restaurer ». Ferme le jeu avant. RedM et VALORANT : guide à suivre dans le jeu.
- **Guide Radeon** : réglages AMD Adrenalin à cocher.
- **FPS boost** : mode concentration (notifications coupées en jeu) et alerte de surchauffe, uniquement pendant un jeu.
- **Mises à jour** : indique ton dépôt GitHub (pseudo/depot), puis « Vérifier » (connexion Internet seulement à ce moment-là).
- **Infos PC** : bouton « Copier le rapport » pour demander de l'aide.
- **Vérifier que tout marche** : teste chaque réglage pour de vrai (puis remet tout comme avant) et dit ce que Windows refuse.
- **Historique et restauration** : toutes les modifications au même endroit, avec « Tout remettre comme avant ».
- **Overlay FPS** : bouton pour installer le compteur FPS en 1 clic.
- **Score PC** : 9 critères au lieu de 4, avec un bouton « Corriger » sur chacun.

## Créer l'installeur à partager (VB-OPTI-Setup.exe)

1. Lance **`LANCER.bat`** une fois (il installe les outils), puis ferme l'app.
2. Double-clique sur **`CREER-INSTALLEUR.bat`** et accepte la fenêtre Windows. Compte 5 à 10 minutes.
3. Le fichier **`VB-OPTI-Setup.exe`** apparaît dans le dossier `dist`. C'est lui que tu envoies aux autres : ils n'ont besoin de rien d'autre (ni Node.js ni commandes).

### L'avertissement « Windows a protégé votre PC » (SmartScreen)

Comme VB OPTI n'est pas « signé » (un certificat payant, environ 200 € par an), Windows affiche cet écran à chaque nouvelle personne. Ce n'est pas un virus. Pour continuer : **Informations complémentaires → Exécuter quand même**. Mets-le dans ton message sur Discord pour rassurer tout le monde. Plus il y a de téléchargements, moins l'avertissement apparaît. La vraie solution est un certificat de signature de code (je peux t'expliquer le moins cher).

## 1. Installer les prérequis (une seule fois)
Installe Node.js LTS : https://nodejs.org (garde les options par défaut).

## 2. Préparer le projet
Dézippe le dossier, ouvre un terminal **PowerShell dans ce dossier** (clic droit > Ouvrir dans le terminal), puis :

    npm install

## 3. Lancer en mode développement
Ouvre le terminal **en administrateur** (sinon certains réglages échouent), puis :

    npm start

## 4. Compiler l'installeur .exe
    npm run build

Le fichier `VB OPTI Setup 1.0.0.exe` apparaît dans le dossier `dist`. Double-clique dessus pour installer : raccourcis Bureau + menu Démarrer, l'app demande les droits Administrateur au lancement.
(Si une erreur de liens symboliques apparaît : active le « Mode développeur » Windows ou lance le terminal en administrateur.)

## Sécurité
Tout est local et réversible (Smart Optimisation > « Restaurer »). Point de restauration Windows créé avant la 1re optimisation. Le BIOS n'est jamais modifié (seulement lu en lecture seule pour te conseiller), Windows Defender n'est jamais touché. La désinstallation supprime les données de l'app.

## Personnaliser l'icône
Remplace `build/icon.png` par ton image carrée de 512x512 px (PNG), puis relance `npm run build`.

## Options de l'application
Dans « Infos PC » : réduction dans la zone de notification, lancement avec Windows (version installée), notifications, export du diagnostic. Le lancement avec Windows crée une tâche planifiée « VB OPTI » ; elle est supprimée à la désinstallation.

## Téléchargements
Page « Téléchargements » : colle un lien, VB OPTI le télécharge dans `Téléchargements\VB OPTI Downloads` (ou l'ouvre dans ton navigateur). Rien n'est lancé automatiquement.

## Mettre VB OPTI en téléchargement (page + lien)
Le setup s'appelle toujours `VB-OPTI-Setup.exe` (dossier `dist` après `npm run build`). À l'installation, il crée le dossier `Téléchargements\VB OPTI Downloads` (à la désinstallation, il n'est supprimé que s'il est vide).

1. Dans GitHub Desktop : *File > Add local repository* (ce dossier), puis **Publish repository** en **public** (sinon personne ne peut télécharger).
2. Sur github.com, dans ton dépôt : **Releases > Create a new release**, tag `v1.0.0`, glisse `VB-OPTI-Setup.exe` dedans, **Publish release**.
3. Ouvre `docs/index.html`, remplace `TON-PSEUDO/TON-DEPOT` par ton pseudo et le nom du dépôt (ex. `vxpn/vb-opti`), puis *Commit* + *Push* dans GitHub Desktop.
4. Sur github.com : **Settings > Pages > Deploy from a branch > main > /docs > Save**.
5. Ta page de téléchargement sera : `https://TON-PSEUDO.github.io/TON-DEPOT/` — le bouton lance le téléchargement dans le navigateur.

Pour une mise à jour : rebuild, crée une nouvelle release avec le nouveau `VB-OPTI-Setup.exe` ; le lien « latest » pointe toujours vers la dernière.

## Fiabilité et outils (page « Infos PC »)
- **Vérifier ce PC** : test de ce qui marche ou non sur ton PC (lancé aussi au premier démarrage).
- **Journal d'erreurs** : fichier local ; exporte-le et envoie-le si quelque chose plante. Il n'est jamais envoyé automatiquement.
- **Mode simulation** : rien n'est modifié, les changements sont seulement notés au journal.
- **Exporter / importer mes réglages** : réglages Windows, profils, préférences. Raccourci global Ctrl+Alt+V et couleur de l'app au choix.

## Mode sans délai (page « FPS boost »)
À activer toi-même. Quand un jeu démarre : plan Ultime, Windows Update/Optimisation de la distribution/BITS mis en pause, Game DVR coupé, cache DNS vidé, VB OPTI en priorité basse. Tout est remis à la fermeture du jeu ou de VB OPTI. VB OPTI doit rester ouvert.

## Analyse du PC
Page « Analyse du PC » : lecture seule. Elle vérifie Windows Defender, pare-feu, UAC, mises à jour, santé des disques, fichiers à double extension, exécutables dans Temp, programmes non signés, démarrage et tâches planifiées suspects, fichier hosts, proxy. Ce n'est PAS un antivirus : un élément signalé est « à vérifier », pas forcément dangereux. Rien n'est supprimé.

## Réparation Windows et nettoyage supplémentaire
Page « Réparation Windows » : point de restauration manuel, SFC, DISM, réparation réseau (redémarrage requis), TRIM du SSD. Le nettoyage propose aussi le cache shaders GPU et les rapports de plantage.

## Overlay en jeu (page « Overlay »)
Fenêtre transparente par-dessus le jeu : FPS, CPU, GPU, RAM, ping, heure (au choix), position et opacité réglables. Jeu en **fenêtré sans bordure** (le plein écran exclusif la cache). Les FPS demandent l'outil gratuit **PresentMon** : télécharge-le (page GitHub « GameTechDev/PresentMon », Releases) et dépose l'exe dans le dossier ouvert par le bouton « Ouvrir le dossier PresentMon ». Raccourci Ctrl+Alt+O (si activé dans Infos PC).

## Photo de profil
Elle se trouve dans `src/renderer/avatar.jpg` (affichée sur le tableau de bord et dans la barre latérale). Remplace ce fichier par une autre image carrée pour la changer.

## Vérification des réglages
Chaque réglage est relu après modification : si Windows ne l'a pas pris en compte, VB OPTI le dit au lieu de faire croire que c'est appliqué. Les valeurs d'origine exactes (plan d'alimentation, état du processeur, souris, effets visuels) sont sauvegardées pour « Restaurer ».
