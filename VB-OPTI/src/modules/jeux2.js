// Graphismes des jeux, mode concentration, températures, mises à jour, rapport.
// Règles : tout est local, rien ne se fait sans clic (ou sans case cochée), tout est réversible.
const { app, clipboard, net, shell } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const { exec } = require('child_process');
const simu = require('./simu'), journal = require('./journal');

let SETUP = null; // lien de l'installeur de la dernière version : gardé ici, jamais envoyé à l'interface
const DEPOT = 't25172515-collab/VB-OPTI'; // dépôt GitHub des mises à jour (fixe : les utilisateurs n'ont rien à régler)
let TC = { t: 0, v: null };
module.exports = ({ ps, si, store, API, GAMES }) => {
  const APPDATA = process.env.APPDATA || '', LA = process.env.LOCALAPPDATA || '';
  const docs = () => { try { return app.getPath('documents'); } catch { return path.join(os.homedir(), 'Documents'); } };

  // ---------- 1) Graphismes des jeux ----------
  // Chaque jeu : le fichier de réglages et les valeurs de chaque préréglage.
  // Seules les lignes DÉJÀ présentes dans le fichier sont modifiées (rien n'est inventé).
  const GTA_FPS = { Tessellation: 0, ShadowQuality: 0, ReflectionQuality: 0, ReflectionMSAA: 0, SSAO: 0, AnisotropicFiltering: 2, MSAA: 0, MSAAFragments: 0, MSAAQuality: 0, TextureQuality: 1, ParticleQuality: 0, WaterQuality: 0, GrassQuality: 0, ShaderQuality: 0, Shadow_SoftShadows: 0, UltraShadows_Enabled: 'false', Shadow_ParticleShadows: 'false', Shadow_LongShadows: 'false', FXAA_Enabled: 'false', TXAA_Enabled: 'false', Lighting_FogVolumes: 'false', PostFX: 0, DoF: 'false', MotionBlurStrength: '0.000000', VSync: 0 };
  const GTA_EQ = { Tessellation: 0, ShadowQuality: 1, ReflectionQuality: 1, ReflectionMSAA: 0, SSAO: 0, AnisotropicFiltering: 4, MSAA: 0, MSAAFragments: 0, MSAAQuality: 0, TextureQuality: 2, ParticleQuality: 1, WaterQuality: 1, GrassQuality: 1, ShaderQuality: 1, Shadow_SoftShadows: 1, UltraShadows_Enabled: 'false', Shadow_ParticleShadows: 'true', Shadow_LongShadows: 'false', FXAA_Enabled: 'true', TXAA_Enabled: 'false', PostFX: 1, DoF: 'false', MotionBlurStrength: '0.000000', VSync: 0 };
  const FN_FPS = { 'sg.ViewDistanceQuality': 2, 'sg.ShadowQuality': 0, 'sg.AntiAliasingQuality': 0, 'sg.TextureQuality': 1, 'sg.EffectsQuality': 0, 'sg.PostProcessQuality': 0, 'sg.FoliageQuality': 0, 'sg.ShadingQuality': 0, bUseVSync: 'False', bMotionBlur: 'False', bShowGrass: 'False' };
  const FN_EQ = { 'sg.ViewDistanceQuality': 2, 'sg.ShadowQuality': 1, 'sg.AntiAliasingQuality': 1, 'sg.TextureQuality': 2, 'sg.EffectsQuality': 1, 'sg.PostProcessQuality': 1, 'sg.FoliageQuality': 1, 'sg.ShadingQuality': 1, bUseVSync: 'False', bMotionBlur: 'False' };
  // Latence minimale (build / édition) : mode performance, DirectX 11, souris sans accélération, pas de V-Sync ni de flou
  const FN_LAT = { PreferredFeatureLevel: 'es31', PreferredRHI: 'dx11', bDisableMouseAcceleration: 'True', bUseVSync: 'False', bMotionBlur: 'False', bShowGrass: 'False', bUseDynamicResolution: 'False' };
  const PRESETS = [['eq', 'Équilibré', "Bon compromis : belle image, FPS corrects."], ['fps', 'FPS max', 'Image simplifiée pour gagner un maximum de FPS.'], ['lat', 'Latence minimale', 'Le moins de délai possible entre ton clic et l\'écran (construire, éditer) : mode performance, DirectX 11, souris sans accélération. Ton mode d\'affichage n\'est pas touché.']];
  const CIBLES = {
    FiveM: { type: 'xml', f: () => path.join(APPDATA, 'CitizenFX', 'gta5_settings.xml'), eq: GTA_EQ, fps: GTA_FPS, note: "Fichier de réglages graphiques de FiveM (séparé de celui de GTA V). Si tu utilises un pack graphique (ENB / QuantV), garde plutôt « Équilibré »." },
    'GTA V': { type: 'xml', f: () => path.join(docs(), 'Rockstar Games', 'GTA V', 'settings.xml'), eq: GTA_EQ, fps: GTA_FPS, note: 'Fichier settings.xml de GTA V (dans Documents).' },
    Fortnite: { type: 'ini', f: () => path.join(LA, 'FortniteGame', 'Saved', 'Config', 'WindowsClient', 'GameUserSettings.ini'), eq: FN_EQ, fps: FN_FPS, lat: FN_LAT, note: "Fortnite doit avoir été lancé au moins une fois. Si Fortnite remet ses valeurs, relance-le puis réapplique." },
    VALORANT: { guide: ['Réglages → Vidéo → Général : Mode d\'affichage Plein écran, Limiter les FPS en jeu : Désactivé (ou 3 × ta fréquence d\'écran).', 'Qualité graphique : Rendu multithread : Activé · Qualité des matériaux : Bas · Textures : Bas · Détails : Bas · Qualité de l\'interface : Bas.', 'Vignette : Désactivée · V-Sync : Désactivé · Anti-aliasing : Aucun ou MSAA 2x · Filtrage anisotrope : 1x.', 'Améliorer la netteté : Désactivé · Ombres : Désactivées · Distorsion : Désactivée.', "VALORANT synchronise ses réglages avec ton compte Riot : VB OPTI ne les modifie pas (ils seraient écrasés). Fais-le dans le jeu."] }
  };
  const lire = (g) => { const f = CIBLES[g].f(); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const reXml = (k) => new RegExp('(<' + k + '\\s+value=")([^"]*)(")');
  const reIni = (k) => new RegExp('^(' + k.replace(/\./g, '\\.') + '=)(.*?)(\\r?)$', 'm');
  const valeur = (c, txt, k) => { const m = txt.match(c.type === 'xml' ? reXml(k) : reIni(k)); return m ? m[2] : null; };
  const poser = (c, txt, k, v) => txt.replace(c.type === 'xml' ? reXml(k) : reIni(k), (m, a, _o, b) => a + v + (b || ''));
  const meme = (a, b) => String(a).toLowerCase() === String(b).toLowerCase() || (!isNaN(a) && !isNaN(b) && Number(a) === Number(b));
  const tl1 = () => new Promise(r => exec('tasklist /fo csv /nh', { windowsHide: true, maxBuffer: 1e7 }, (e, o) => r((o || '').split('\n').map(l => (l.split('","')[0] || '').replace(/"/g, '').toLowerCase()).filter(Boolean))));
  const tl = async () => { const l = await require('./core').procs(); return l ? l.map(x => x.toLowerCase()) : tl1(); };
  const enCours = async (nom) => { const g = GAMES.find(x => x.nom === nom); if (!g) return false; return (await tl()).some(n => GAMES.match(g, n)); };
  const bak = (g) => path.join(app.getPath('userData'), 'sauvegardes-graphiques', g.replace(/\W/g, '_') + '.bak');

  function plan(g, pre) {
    const c = CIBLES[g]; if (!c || !c.f || !c[pre]) return null;
    const txt = lire(g); if (txt == null) return { absent: true, chg: [] };
    const chg = [];
    for (const [k, v] of Object.entries(c[pre])) { const de = valeur(c, txt, k); if (de !== null && !meme(de, v)) chg.push({ k, de, a: String(v) }); }
    return { absent: false, chg };
  }

  const M = {
    grInfo() {
      const h = store.get('graph') || {};
      return GAMES.map(x => { const c = CIBLES[x.nom] || {}, f = c.f ? c.f() : null;
        return { nom: x.nom, detecte: GAMES.det(x), edit: !!c.f, guide: c.guide || null, note: c.note || '', fichier: f, existe: f ? fs.existsSync(f) : false, applique: h[x.nom] ? { preset: h[x.nom].preset, date: h[x.nom].date, n: Object.keys(h[x.nom].avant || {}).length } : null,
          presets: c.f ? PRESETS.filter(([k]) => c[k]).map(([k, l, d]) => ({ k, l, d, n: (plan(x.nom, k) || { chg: [] }).chg.length })) : [] }; });
    },
    grPlan: ({ jeu, preset }) => plan(jeu, preset),
    async grAppliquer({ jeu, preset }) {
      const c = CIBLES[jeu]; if (!c || !c.f || !c[preset]) return { ok: false, t: 'Jeu ou préréglage inconnu.' };
      if (await enCours(jeu)) return { ok: false, t: 'Ferme ' + jeu + " d'abord : il réécrit ses réglages à la fermeture." };
      const p = plan(jeu, preset); if (!p || p.absent) return { ok: false, t: "Fichier de réglages introuvable : lance " + jeu + ' une fois puis ferme-le.' };
      if (!p.chg.length) return { ok: true, n: 0, t: 'Déjà réglé comme ça.' };
      if (simu.actif()) { simu.note('graphismes ' + jeu + ' → ' + preset); return { ok: true, n: p.chg.length, simu: true }; }
      const f = c.f(); let txt = fs.readFileSync(f, 'utf8');
      try { fs.mkdirSync(path.dirname(bak(jeu)), { recursive: true }); if (!fs.existsSync(bak(jeu))) fs.copyFileSync(f, bak(jeu)); } catch (e) { journal.ecrire('Sauvegarde graphismes : ' + e.message); }
      const h = store.get('graph') || {}, prev = (h[jeu] && h[jeu].avant) || {}, avant = { ...prev };
      for (const x of p.chg) { if (!(x.k in avant)) avant[x.k] = x.de; txt = poser(c, txt, x.k, x.a); }
      try { fs.writeFileSync(f, txt); } catch (e) { journal.ecrire('Écriture graphismes ' + jeu + ' : ' + e.message); return { ok: false, t: "Windows a refusé l'écriture du fichier." }; }
      const rel = fs.readFileSync(f, 'utf8'); // relecture : on vérifie que le fichier contient bien les nouvelles valeurs
      if (!p.chg.every(x => meme(valeur(c, rel, x.k), x.a))) { try { fs.copyFileSync(bak(jeu), f); } catch {} journal.ecrire('Graphismes ' + jeu + ' : vérification échouée, fichier remis'); return { ok: false, t: 'Vérification échouée : le fichier a été remis comme avant.' }; }
      h[jeu] = { preset, date: Date.now(), avant, fichier: f }; store.set('graph', h);
      journal.ecrire(`Graphismes ${jeu} : ${p.chg.length} réglage(s) → ${preset}`);
      return { ok: true, n: p.chg.length };
    },
    async grRestaurer(jeu) {
      const c = CIBLES[jeu], h = store.get('graph') || {}; if (!c || !c.f || !h[jeu]) return { ok: false, t: 'Rien à restaurer.' };
      if (await enCours(jeu)) return { ok: false, t: 'Ferme ' + jeu + " d'abord." };
      if (simu.actif()) { simu.note('graphismes ' + jeu + ' restaurés'); return { ok: true, simu: true }; }
      const f = c.f(); if (!fs.existsSync(f)) return { ok: false, t: 'Fichier introuvable.' };
      let txt = fs.readFileSync(f, 'utf8'); for (const [k, v] of Object.entries(h[jeu].avant)) txt = poser(c, txt, k, v);
      fs.writeFileSync(f, txt); const rel = fs.readFileSync(f, 'utf8');
      const bon = Object.entries(h[jeu].avant).every(([k, v]) => meme(valeur(c, rel, k), v));
      if (bon) { delete h[jeu]; store.set('graph', h); journal.ecrire('Graphismes ' + jeu + ' restaurés'); }
      return { ok: bon, t: bon ? '' : 'Certaines valeurs n\'ont pas pu être remises.' };
    },

    // ---------- 5) Mode concentration (notifications Windows coupées PENDANT un jeu seulement) ----------
    async concStart() {
      const core1 = require('./core');
      if (simu.actif()) { simu.note('mode concentration activé'); return true; }
      if (store.get('conc')) return true;
      const K = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings";
      const cv = await core1.regget(K, 'NOC_GLOBAL_SETTING_TOASTS_ENABLED');
      if (cv !== null && (await core1.regset(K, 'NOC_GLOBAL_SETTING_TOASTS_ENABLED', 0))) { store.set('conc', { orig: cv === '' ? 'ABSENT' : cv }); return true; }
      const r = await ps(`$k='${K}';if(-not(Test-Path $k)){New-Item $k -Force|Out-Null};$v=(Get-ItemProperty $k -Name NOC_GLOBAL_SETTING_TOASTS_ENABLED -EA SilentlyContinue).NOC_GLOBAL_SETTING_TOASTS_ENABLED;if($v -eq $null){'ABSENT'}else{[string]$v};Set-ItemProperty $k -Name NOC_GLOBAL_SETTING_TOASTS_ENABLED -Value 0 -Type DWord`);
      const orig = (r.out.split('\n')[0] || '').trim();
      store.set('conc', { orig }); // mémorisé sur disque : même si l'app plante, on remettra au prochain lancement
      return r.ok;
    },
    async concStop() {
      const core1 = require('./core');
      const c = store.get('conc'); if (!c) return true;
      const K = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings";
      const cmd = c.orig === 'ABSENT' || c.orig === '' ? `Remove-ItemProperty '${K}' -Name NOC_GLOBAL_SETTING_TOASTS_ENABLED -EA SilentlyContinue` : `Set-ItemProperty '${K}' -Name NOC_GLOBAL_SETTING_TOASTS_ENABLED -Value ${parseInt(c.orig, 10) || 1} -Type DWord`;
      if (c.orig === 'ABSENT' || c.orig === '' ? await core1.regdel(K, 'NOC_GLOBAL_SETTING_TOASTS_ENABLED') : await core1.regset(K, 'NOC_GLOBAL_SETTING_TOASTS_ENABLED', parseInt(c.orig, 10) || 1)) { store.set('conc', null); return true; }
      const r = await ps(cmd); if (r.ok) store.set('conc', null); return r.ok;
    },

    // ---------- 3) Températures ----------
    async temps() {
      if (TC.v && Date.now() - TC.t < 10000) return TC.v; // une seule lecture des capteurs toutes les 10 s
      const [c, g] = await Promise.all([si.cpuTemperature().catch(() => ({})), si.graphics().catch(() => ({ controllers: [] }))]);
      const gt = (g.controllers || []).map(x => x.temperatureGpu).filter(x => typeof x === 'number' && x > 0)[0];
      TC = { t: Date.now(), v: { cpu: typeof c.main === 'number' && c.main > 0 ? Math.round(c.main) : null, gpu: gt ? Math.round(gt) : null } }; return TC.v;
    },
    alerteSon: () => { try { shell.beep(); } catch {} },

    // ---------- 4) Mises à jour (uniquement quand tu cliques) ----------
    majInfo: () => ({ version: app.getVersion() }), // aucun lien n'est envoyé à l'interface
    majDepot: () => true,
    async majVerif() {
      const d = DEPOT;
      try {
        const r = await net.fetch(`https://api.github.com/repos/${d}/releases/latest`, { headers: { 'User-Agent': 'VB-OPTI', Accept: 'application/vnd.github+json' } });
        if (r.status === 404) return { err: 'aucune' }; if (!r.ok) return { err: 'http' + r.status };
        const j = await r.json(), v = String(j.tag_name || '').replace(/^v/i, ''), a = app.getVersion().split('.').map(Number), b = v.split('.').map(Number);
        let neuf = false; for (let i = 0; i < 3; i++) { if ((b[i] || 0) > (a[i] || 0)) { neuf = true; break; } if ((b[i] || 0) < (a[i] || 0)) break; }
        const as = (j.assets || []).find(x => /setup.*\.exe$/i.test(x.name) && /^https:\/\/github\.com\//.test(x.browser_download_url || '')); SETUP = as ? as.browser_download_url : null; return { v, neuf, notes: String(j.body || '').slice(0, 1500), pret: !!SETUP, taille: as ? as.size : 0 };
      } catch { return { err: 'reseau' }; }
    },
    async majInstaller() { // un clic = tout est automatique : téléchargement, installation sans questions, puis l'appli se rouvre toute seule. Le lien reste dans l'application (jamais affiché).
      if (!SETUP) await M.majVerif(); const u = SETUP;
      if (typeof u !== 'string' || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/.+\.exe$/i.test(u)) return { ok: false, t: 'Lien de mise à jour invalide.' };
      let buf = null;
      for (let essai = 0; essai < 2 && !buf; essai++) { // un deuxième essai si la connexion a coupé
        try {
          const r = await net.fetch(u, { headers: { 'User-Agent': 'VB-OPTI' } }); if (!r.ok) { if (essai) return { ok: false, t: 'Téléchargement refusé par GitHub (code ' + r.status + ').' }; continue; }
          const tot = Number(r.headers.get('content-length')) || 0, morceaux = []; let recu = 0, dernier = 0; const BW = require('electron').BrowserWindow, envoi = (fin) => { try { const w = BW.getAllWindows().find(x => !x.isDestroyed() && x.webContents && !/overlay/i.test(x.webContents.getURL())); if (w) w.webContents.send('dl', { nom: 'VB-OPTI-Setup.exe', recu, total: tot || recu + (fin ? 0 : 1e6), etat: fin ? 'terminé' : 'en cours' }); } catch {} };
          if (r.body && r.body.getReader) { const lec = r.body.getReader(); for (;;) { const { done, value } = await lec.read(); if (done) break; morceaux.push(Buffer.from(value)); recu += value.length; if (Date.now() - dernier > 120) { dernier = Date.now(); envoi(false); } } } else { morceaux.push(Buffer.from(await r.arrayBuffer())); recu = morceaux[0].length; }
          envoi(true); const b = Buffer.concat(morceaux); // la barre de l'écran de mise à jour avance pour de vrai (avant : aucun signal pendant le téléchargement) if (b.length < 1e6 || b.slice(0, 2).toString() !== 'MZ') { if (essai) return { ok: false, t: 'Le fichier téléchargé n\'est pas un installeur valide.' }; continue; }
          buf = b;
        } catch { if (essai) return { ok: false, t: 'Pas de connexion à Internet, ou GitHub est inaccessible.' }; await new Promise(r => setTimeout(r, 1500)); }
      }
      if (!buf) return { ok: false, t: 'Téléchargement impossible. Réessaie dans un instant.' };
      try {
        const dir = path.join(require('os').homedir(), 'Downloads', 'VB OPTI Downloads'); fs.mkdirSync(dir, { recursive: true });
        const f = path.join(dir, 'VB-OPTI-Setup.exe'); fs.writeFileSync(f, buf); journal.ecrire('Mise à jour téléchargée : ' + f);
        { const m = u.match(/\/releases\/download\/v?([^/]+)\//); store.set('majAttendue', { v: m ? m[1] : '', de: app.getVersion(), t: Date.now() }); }
        // L'installeur est lancé directement (aucune fenêtre noire) : il installe sans question, ferme l'ancienne appli lui-même, puis relance VB OPTI
        try { require('child_process').spawn(f, ['/S', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); }
        catch (e) { const er = await shell.openPath(f); if (er) return { ok: false, t: 'Impossible de lancer l\'installeur : ' + er }; }
        setTimeout(() => app.quit(), 800); return { ok: true };
      } catch (e) { return { ok: false, t: 'Impossible d\'écrire l\'installeur (' + e.message + ').' }; }
    },
    majBilan() { // au démarrage : la dernière mise à jour a-t-elle réussi ? (ou la version a-t-elle changé depuis la dernière fois)
      const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
      const cur = app.getVersion(), at = store.get('majAttendue'), vue = store.get('verVue'); store.set('verVue', cur);
      if (at) { store.set('majAttendue', null); if (at.v && cmp(cur, at.v) >= 0) return { type: 'ok', v: cur, de: at.de }; return { type: 'echec', v: at.v, cur }; }
      if (vue && vue !== cur && cmp(cur, vue) > 0) return { type: 'ok', v: cur, de: vue };
      return null;
    },
    majAutoGet: () => (store.get('prefs') || {}).majAuto !== false, // activé par défaut ; une case permet de le couper
    majAutoSet(v) { store.set('prefs', { ...(store.get('prefs') || {}), majAuto: !!v }); return true; },

    // ---------- 6) Rapport à copier ----------
    async rapport() {
      const [i, s] = await Promise.all([API.infos(), API.etat()]);
      const L = ['VB OPTI v' + app.getVersion() + ' — rapport du ' + new Date().toLocaleString('fr-BE'), '', `PC : ${i.cpu} (${i.coeurs}) · ${i.gpu} · ${i.ram} · ${i.os}`, 'Score : ' + s.score + '/100 (note ' + s.note + ')', '', 'Réglages Windows :'];
      for (const [k, v] of Object.entries(s.e || {})) L.push(' - ' + k + ' : ' + v);
      L.push('', 'Jeux détectés : ' + (API.jeux().join(', ') || 'aucun'));
      const err = journal.lire().split('\n').filter(x => /exception|échec|echec|refus|impossible|vérification/i.test(x)).slice(-8);
      L.push('', 'Dernières erreurs :', ...(err.length ? err.map(x => ' ' + x.slice(0, 200)) : [' aucune']));
      clipboard.writeText(L.join('\n')); return true;
    }
  };
  // Au lancement : si l'app a planté pendant un jeu, on remet les notifications
  setTimeout(async () => { try { if (store.get('conc') && !(await tl()).some(n => GAMES.some(g => GAMES.match(g, n)))) await M.concStop(); } catch {} }, 4000);
  return M;
};
