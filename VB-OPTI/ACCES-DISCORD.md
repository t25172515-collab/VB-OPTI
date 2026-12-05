# Accès PRO + par rôle Discord — réglage (5 minutes)

1. Va sur https://discord.com/developers/applications → ton application (ou « New Application »).
2. Onglet **OAuth2** → **Redirects** → **Add Redirect** : `http://localhost/vb-opti` → Save.
   Copie le **Client ID** (onglet General Information).
3. Dans Discord (Paramètres > Avancés > Mode développeur activé) : clic droit sur ton **serveur** → *Copier l'identifiant du serveur*,
   puis Paramètres du serveur > Rôles > clic droit sur le rôle PRO → *Copier l'identifiant du rôle*.
4. Ouvre `src/acces-config.json` avec le Bloc-notes et remplis :
   - `clientId` : le Client ID
   - `guildId` : l'identifiant du serveur
   - `roleId` : l'identifiant du rôle
   - `invite` : ton lien d'invitation (https://discord.gg/xxxx) pour le bouton « Rejoindre le serveur » (facultatif)
   - `nomRole` : le nom du rôle affiché (ex. PRO)
5. Commit + push comme d'habitude. Tant que clientId / guildId / roleId sont vides, PRO + reste OUVERT (pas de verrou).

Fonctionnement : la personne clique « Se connecter avec Discord » (fenêtre officielle Discord), VB OPTI lit son pseudo et ses rôles
sur ton serveur (autorisations identify + guilds.members.read), puis vérifie le rôle au démarrage et toutes les 6 h.
Rôle retiré = accès perdu à la prochaine vérification. Connexion valable 7 jours, puis il faut se reconnecter. Hors ligne : accès gardé 72 h.
