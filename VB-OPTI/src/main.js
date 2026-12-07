// Processus principal : fenêtre + API locale (aucune donnée n'est envoyée sur Internet)
const { app, BrowserWindow, ipcMain, globalShortcut, Tray, Menu, Notification, clipboard, nativeImage, shell, dialog, screen } = require('electron');
const { execFile, spawn, exec } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os');
const si = require('systeminformation');
const { ps } = require('./modules/powershell');
const R = require('./modules/reglages');
const N = require('./modules/nettoyage');
const store = require('./modules/stockage');
const simu = require('./modules/simu');
const journal = require('./modules/journal');
// Une seule VB OPTI à la fois : deux copies ouvertes se battaient pour la même session de mesure des FPS (et doublaient OPTI JEUX).
{ let verrou = app.requestSingleInstanceLock(); for (let i = 0; !verrou && i < 20; i++) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400); } catch {} verrou = app.requestSingleInstanceLock(); } // un redémarrage voulu (mise à jour, « Réessayer ») laisse jusqu'à 8 s à l'ancienne copie pour se fermer
  if (!verrou) app.exit(0); else app.on('second-instance', () => { try { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } } catch {} }); }
process.on('uncaughtException', e => journal.ecrire('Exception : ' + (e.stack || e)));
process.on('unhandledRejection', e => journal.ecrire('Promesse rejetée : ' + ((e && e.stack) || e)));
try { app.setAppUserModelId('com.vbopti.app'); } catch {}
const ICONE_NOTIF = nativeImage.createFromPath(path.join(__dirname, '../build/icon.png'));
const THEMES = ['#4fd99a', '#ffffff', '#d4d4d4', '#9a9a9a', '#6ea8ff', '#b388ff', '#3ddc84', '#ff8a5c', '#ff5c8a'];
// Fluidité : rendu GPU, et (option) déblocage de la limite d'images pour les écrans 120/144 Hz. À régler AVANT le démarrage de la fenêtre.
try { app.commandLine.appendSwitch('js-flags', '--expose-gc --max-old-space-size=384'); app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,OptimizationHints,MediaRouter,Translate,AutofillServerCommunication'); app.commandLine.appendSwitch('enable-gpu-rasterization'); app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('enable-zero-copy');
  if ((store.get('prefs') || {}).fluide) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); } } catch {}
const PERM = { power: ['eco', 'equilibre', 'perf', 'ultime'], gamemode: ['on', 'off'], dvr: ['on', 'off'], visual: ['apparence', 'perf', 'perso', 'auto'], souris: ['pose', 'absent'], ptherm: ['on', 'off'], prio: ['jeu', 'defaut'], transp: ['on', 'off'], timer: ['on', 'off'], nagle: ['pose', 'absent'], cpumin: ['max', 'defaut'], hags: ['on', 'off', 'auto'] };
const appliquerRaccourci = (c) => { globalShortcut.unregisterAll(); if (c.raccourci) globalShortcut.register('CommandOrControl+Alt+O', () => { const o = ovCfg(); o.actif = !o.actif; store.set('ov', o); ovAppliquer(o, false); }); if (c.raccourci) globalShortcut.register('CommandOrControl+Alt+V', () => { if (win.isVisible() && win.isFocused()) win.hide(); else { win.show(); win.focus(); } }); };
let attente = 0; // téléchargements lancés par l'utilisateur et pas encore pris en charge
const DLDIR = () => path.join(app.getPath('downloads'), 'VB OPTI Downloads');
const urlOk = (u) => { try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.href : null; } catch { return null; } };
// ---------- Overlay (fenêtre transparente au-dessus du jeu : rien n'est injecté dans le jeu) ----------
const OV_DEF = { actif: false, auto: true, pos: 'hg', opacite: 0.8, hote: '1.1.1.1', champs: { fps: true, cpu: true, gpu: true, ram: true, ping: true, heure: false } };
const ovCfg = () => { const s = store.get('ov') || {}; return { ...OV_DEF, ...s, champs: { ...OV_DEF.champs, ...(s.champs || {}) } }; };
let compteC = null, pmInfo = '', ov = null, ovBusy = false, gpuV = null, gpuT = 0, pingV = null, pingT = 0, pm = null, pmFps = null, pmAt = 0, pmProc = null;
const GPU_CMD = "$c=(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -EA SilentlyContinue).CounterSamples;if($c){$m=0;foreach($g in ($c|Group-Object {if($_.InstanceName -match 'engtype_(\\w+)'){$Matches[1]}else{'x'}})){$v=($g.Group|Measure-Object CookedValue -Sum).Sum;if($v -gt $m){$m=$v}};[int][math]::Min(100,$m)}";
const pmExe = () => { const d = path.join(app.getPath('userData'), 'PresentMon'); try { const f = fs.readdirSync(d).find(x => /^presentmon.*\.exe$/i.test(x)); return f ? path.join(d, f) : null; } catch { return null; } };
function pmStop() { if (pm) { try { pm.kill(); } catch {} } pm = null; pmProc = null; pmFps = null; }
let pmN = 0;
// Sessions de suivi Windows oubliées (anciennes fermetures brutales) : elles bloquent les nouvelles et Windows n'en accepte que 64
const etwNettoie = () => new Promise(r => exec('logman query -ets', { windowsHide: true, timeout: 15000 }, (e, o) => { const noms = [...String(o || '').matchAll(/^(VBOPTI_\w+)/gm)].map(m => m[1]); let k = 0; const suite = () => { if (k >= noms.length) { if (noms.length) journal.ecrire('Sessions de suivi oubliées nettoyées : ' + noms.length); return r(); } exec('logman stop ' + noms[k++] + ' -ets', { windowsHide: true, timeout: 8000 }, suite); }; suite(); }));
function pmStart(proc, procs) { // FPS via PresentMon (outil externe optionnel, lecture des événements Windows, sans toucher au jeu)
  if (pm && pmProc === proc) return; pmStop(); const exe = pmExe(); if (!exe) { pmInfo = 'PresentMon introuvable dans son dossier.'; return; } pmProc = proc;
  const noms = [...new Set(procs && procs.length ? procs : [proc])].slice(0, 4), bas = noms.map(n => n.toLowerCase()), t0 = Date.now(), cle = Symbol();
  pmInfo = 'Lancé sur ' + noms.join(', ') + ' : en attente des images…';
  // mode : 'f2' (filtré, options --), 'f1' (filtré, options -), 'tous' (sans filtre : on garde le jeu reconnu ou l'appli la plus fluide)
  const lancer = (mode) => {
    const nb = mode !== 'f1' ? '--' : '-', args = mode === 'tous' ? [nb + 'output_stdout', nb + 'stop_existing_session', nb + 'session_name', 'VBOPTI_PM_' + process.pid + '_' + (++pmN)] : [...noms.flatMap(n => [nb + 'process_name', n]), nb + 'output_stdout', nb + 'stop_existing_session', nb + 'session_name', 'VBOPTI_PM_' + process.pid + '_' + (++pmN)];
    const p = spawn(exe, args, { windowsHide: true });
    let buf = '', col = -1, app = -1, hdr = false, t = {}, recu = false;
    const IGN = /^(dwm|explorer|vb[- ]?opti|electron|searchhost|shellexperiencehost|startmenuexperiencehost|textinputhost|applicationframehost|msedgewebview2|presentmon.*)\.exe$/i;
    p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue;
      const c = l.split(',');
      if (!hdr) { const c2 = c.findIndex(x => /msbetweenpresents/i.test(x)); if (c2 < 0) continue; hdr = true; col = c2; app = c.findIndex(x => /^application$|^processname$/i.test(x)); continue; }
      const v = parseFloat(c[col]); if (!(v > 0)) continue; const nom = app >= 0 ? String(c[app] || '') : proc;
      if (mode === 'tous' && IGN.test(nom)) continue;
      const a = (t[nom] = t[nom] || []); a.push(v); if (a.length > 240) a.shift();
      // le jeu : un des noms attendus ; sinon (mode sans filtre) l'appli qui a le plus d'images
      let best = null; if (mode !== 'tous') best = nom; else { const connu = Object.keys(t).find(k => bas.includes(k.toLowerCase())); best = connu || Object.keys(t).sort((x, y) => t[y].length - t[x].length)[0]; }
      const z = t[best]; let sum = 0, n = 0; for (let k = z.length - 1; k >= 0 && sum < 1000; k--) { sum += z[k]; n++; }
      if (n && sum) { pmFps = Math.round(n / (sum / 1000)); pmAt = Date.now(); recu = true; pmInfo = 'OK : images reçues de ' + best + (mode === 'tous' ? ' (détection automatique)' : ''); } } });
    p.stderr.on('data', (d) => { const m = String(d).trim().split('\n').pop().slice(0, 200); if (m) { pmInfo = 'PresentMon dit : ' + m; journal.ecrire('PresentMon : ' + m); } });
    p.on('error', (e) => { pmInfo = 'Impossible de lancer PresentMon : ' + e.message + ' (antivirus ou droits administrateur ?)'; if (pm === p) pm = null; });
    p.on('exit', (code) => { if (pm !== p) return; pm = null;
      if (!hdr && Date.now() - t0 < 3000 && mode === 'f2') return lancer('f1');
      if (!hdr && !/dit :/.test(pmInfo)) pmInfo = 'PresentMon s\'est arrêté (code ' + code + ') sans donner d\'images. Vérifie que l\'appli est bien en administrateur.'; });
    pm = p;
    if (mode !== 'tous') setTimeout(() => { if (pm === p && !recu && pmProc === proc) { try { p.kill(); } catch {} pm = null; pmInfo = 'Aucune image reçue de ' + noms.join(', ') + ' : essai en détection automatique…'; lancer('tous'); } }, 12000);
  };
  lancer('f2');
}
const core = require('./modules/core');
const tasklist0 = () => new Promise(r => exec('tasklist /fo csv /nh', { windowsHide: true, maxBuffer: 1e7 }, (e, o) => r((o || '').split('\n').map(l => (l.split('","')[0] || '').replace(/"/g, '').trim()).filter(Boolean))));
const tasklist = async () => (await core.procs()) || tasklist0();
const jeuEnCours0 = async () => { const n = await tasklist(); for (const g of GAMES) { const m = n.filter(x => GAMES.match(g, x)); if (m.length) { const bons = m.filter(x => !/(_BE|_EAC|crash|browser|launcher|helper|setup)/i.test(x) && /\.exe$/i.test(x)); return { nom: g.nom, proc: bons.find(x => /gtaprocess|shipping|gta5/i.test(x)) || bons[0] || m[0], procs: bons.length ? bons : m }; } } return null; };
let jecT = 0, jecP = null; const jeuEnCours = () => { const n = Date.now(); if (jecP && n - jecT < 1200) return jecP; jecT = n; jecP = jeuEnCours0().catch(() => null); return jecP; }; // une seule lecture des processus pour l'overlay ET le FPS (avant : deux par tick)
function ovFerme() { try { if (ov && !ov.isDestroyed()) { ov.destroy(); } } catch {} ov = null; } // la fenêtre de l'overlay est détruite quand elle ne sert pas : ~40 Mo de mémoire en moins
function ovAppliquer(c, show) {
  const n = Object.values(c.champs).filter(Boolean).length;
  if (!c.actif || !n) { ovFerme(); return; }
  const w = 560, h = 112, wa = screen.getPrimaryDisplay().workArea, mg = 12;
  const b = { width: w, height: h, x: c.pos.endsWith('d') ? wa.x + wa.width - w - mg : wa.x + mg, y: c.pos.startsWith('b') ? wa.y + wa.height - h - mg : wa.y + mg };
  if (!ov || ov.isDestroyed()) {
    ov = new BrowserWindow({ ...b, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false, hasShadow: false, show: false, webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'), contextIsolation: true } });
    ov.setAlwaysOnTop(true, 'screen-saver'); ov.setIgnoreMouseEvents(true); ov.loadFile(path.join(__dirname, 'renderer/overlay.html'));
  } else ov.setBounds(b);
  if (!ov.isVisible() && (show || !c.auto)) ov.showInactive();
}
const pingTcp = (h) => new Promise(r => { const t0 = process.hrtime.bigint(), s = require('net').connect({ host: h, port: 443, timeout: 1500 }); const fin = (v) => { try { s.destroy(); } catch {} r(v); };
  s.once('connect', () => fin(Math.max(1, Math.round(Number(process.hrtime.bigint() - t0) / 1e6)))); s.once('timeout', () => fin(null)); s.once('error', () => fin(null)); });
let nv = null, nvProc = null, nvAt = 0, sam = { jeu: null, v: [], lo: [] }, samBusy = false;
function nvStop() { if (nv) { try { nv.stop().catch(() => {}); } catch {} } nv = null; nvProc = null; }
let nvDiag = 0;
async function nvEnsure(proc) { if (nv && nvProc === proc) return; nvStop(); nvProc = proc; nvAt = Date.now(); nv = await core.fps(proc).catch(() => null); } // FPS natifs (vbcore) ; PresentMon seulement en secours
// Mesure des FPS pendant un jeu : pour l'overlay ET pour la page Preuve (même si l'overlay est éteint)
async function fpsTick() {
  if (samBusy) return; samBusy = true;
  try {
    const c = ovCfg(), f = API.fpsGet(), ovOn = c.actif && c.champs.fps && API.proOk(), jeu = await jeuEnCours();
    if (bench && jeu && jeu.nom !== bench.jeu) benchFin('jeu fermé ou changé');
    if (!jeu || !(f.suivi || ovOn || bench)) { if (bench && !jeu) benchFin('jeu fermé'); pmStop(); nvStop(); return; }
    if (sam.jeu !== jeu.nom) sam = { jeu: jeu.nom, v: [], lo: [], t: Date.now() };
    await nvEnsure(jeu.proc); const L = nv && nv.live;
    if (!L && nv && Date.now() - nvAt > 12000 && nvDiag !== nvAt) { nvDiag = nvAt; const st = nv.stat; journal.ecrire('FPS natif : aucune image après 12 s pour « ' + jeu.proc + ' » · ' + (nv.erreur ? 'erreur de la session (droits administrateur ?)' : st ? st.ev + ' événement(s) de ' + st.pids + ' programme(s), le plus actif : ' + (st.top || '?') + ' (' + st.tn + ')' : 'aucune donnée du noyau')); }
    if (L) { pmStop(); sam.v.push(L.fps); if (L.low > 0) sam.lo.push(L.low); sam.src = 'natif'; }
    else if (Date.now() - nvAt > 10000 && pmExe()) { pmStart(jeu.proc, jeu.procs); if (Date.now() - pmAt < 2500 && pmFps) { sam.v.push(pmFps); sam.src = 'PresentMon'; } }
    if (sam.v.length > 20000) sam.v.splice(0, 5000);
    if (bench) { const fp = L ? L.fps : (Date.now() - pmAt < 2500 ? pmFps : null); if (fp > 0) { bench.v.push(fp); if (L && L.low > 0) bench.lo.push(L.low); bench.src = L ? 'natif' : 'PresentMon'; }
      if (Date.now() - bench.tm > 3000) { bench.tm = Date.now(); try { const [l, m] = await Promise.all([si.currentLoad(), si.mem()]); bench.cpu.push(l.currentLoad); bench.ram.push(m.active / m.total * 100); } catch {} const pg = await pingTcp(ovCfg().hote); if (pg != null) bench.ping.push(pg); }
      if (Date.now() - bench.t0 >= bench.dur) benchFin(null); }
  } catch (e) { journal.ecrire('Mesure FPS : ' + e); } finally { samBusy = false; }
}
// ---- Test protocolé (page Preuve) : une « passe » de durée fixe, mêmes mesures à chaque fois
let bench = null;
const moy = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, mediane = a => { if (!a.length) return 0; const t = [...a].sort((x, y) => x - y); return t[Math.floor(t.length / 2)]; };
function benchFin(raison) {
  const b = bench; bench = null; if (!b) return;
  const sv = b.v.slice().sort((x, y) => x - y), ok = b.v.length >= 30 && !raison;
  const r = { id: b.id, jeu: b.jeu, mode: b.mode, date: b.t0, dur: Math.round((Date.now() - b.t0) / 1000), ok, raison: raison || (ok ? '' : 'pas assez d\'images mesurées'), src: b.src || '?', n: b.v.length,
    fps: Math.round(moy(b.v) * 10) / 10, low: b.lo.length ? Math.round(mediane(b.lo)) : (sv.length ? Math.round(sv[Math.floor(sv.length * 0.01)]) : 0), cpu: Math.round(moy(b.cpu) * 10) / 10, ram: Math.round(moy(b.ram) * 10) / 10,
    ping: b.ping.length ? Math.round(moy(b.ping)) : null, jitter: b.ping.length > 2 ? Math.round(moy(b.ping.slice(1).map((x, i) => Math.abs(x - b.ping[i]))) * 10) / 10 : null };
  const l = store.get('bench') || []; l.push(r); store.set('bench', l.slice(-80)); journal.ecrire('Test protocolé : ' + r.jeu + ' ' + r.mode + ' → ' + (r.ok ? r.fps + ' FPS, low ' + r.low : 'invalide (' + r.raison + ')'));
}
async function ovTick() {
  if (ovBusy) return; ovBusy = true;
  try {
    const c = ovCfg();
    if (!API.proOk()) { ovFerme(); return; }
    if (!c.actif || !Object.values(c.champs).some(Boolean)) { ovFerme(); return; }
    const jeu = await jeuEnCours();
    if (c.auto && !jeu) { ovFerme(); return; }
    ovAppliquer(c, true);
    const L = jeu && c.champs.fps && nv ? nv.live : null;
    if (c.champs.gpu && Date.now() - gpuT > (global.VB_JEU ? 30000 : 3000)) { gpuT = Date.now(); ps(GPU_CMD).then(r => { gpuV = r.out === '' ? null : Number(r.out); }); }
    if (c.champs.ping && Date.now() - pingT > 5000) { pingT = Date.now(); pingTcp(c.hote).then(v => { pingV = v; }); } // ping sans lancer de programme (connexion TCP), pour ne pas gêner le jeu
    const [l, m] = await Promise.all([si.currentLoad(), si.mem()]);
    let og = null; try { const ge = API.gouvEtat && API.gouvEtat(); if (ge && ge.actif) og = { n: ge.nCalmes || 0, dern: ge.derCalme || null }; } catch {}
    if (ov && !ov.isDestroyed()) ov.webContents.send('ov', { fps: L ? L.fps : (Date.now() - pmAt < 2500 ? pmFps : null), low: L ? L.low : null, cpu: Math.round(l.currentLoad), gpu: gpuV, ram: Math.round(m.active / m.total * 100), ping: pingV, t: new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }), champs: c.champs, op: c.opacite, droite: c.pos.endsWith('d'), og });
  } catch (e) { journal.ecrire('Overlay : ' + e); } finally { ovBusy = false; }
}
let dem = { t: 0, n: null }; // nombre de programmes au démarrage : mesuré en arrière-plan (ne ralentit pas le tableau de bord)
const demCount = () => { if (Date.now() - dem.t > 120000 && API.demarrageListe) { dem.t = Date.now(); API.demarrageListe().then(l => { dem.n = (l || []).filter(x => x.on).length; }).catch(() => {}); } return dem.n; };
const CIBLE = { power: 'ultime', gamemode: 'on', dvr: 'off', visual: 'perf', ptherm: 'off', prio: 'jeu' }; // minuteur retiré : effet à prouver (Windows 11 l'applique par processus)
let winMin = false, icoCache = null, artCache = null, tray, quitting = false, win, gpuCache = { t: 0, v: null }, enJeu = false, liveCache = { t: 0, v: null };

let specsCache = null;
const specs = async () => specsCache || (specsCache = await specs0());
const specs0 = async () => {
  const [c, g, m] = await Promise.all([si.cpu(), si.graphics(), si.mem()]);
  const gm = (g.controllers.find(x => /radeon|nvidia|geforce/i.test(x.model)) || g.controllers[0] || {}).model || '';
  return { cpu: c.brand.replace(/AMD |Intel\(R\) |\(R\)|\(TM\)|\d+-Core Processor/g, '').trim(), gpu: gm.replace(/AMD Radeon |NVIDIA GeForce /g, ''), ram: Math.round(m.total / 1073741824) + ' Go' };
};
const L = process.env.LOCALAPPDATA || '';
const PF = process.env.ProgramFiles || 'C:\\Program Files', PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
// proc : nom(s) du processus (séparés par |), « * » = commence par ; id = numéro Steam (lancement) ; steam / epic = nom du dossier / du jeu chez Steam / Epic
const GAMES = [
  { nom: 'FiveM', base: 1, lancer: 1, desc: 'Caches CitizenFX (anti-crash serveur) + priorité en jeu.', p: [L + '\\FiveM\\FiveM.exe'], proc: 'FiveM*', caches: [['fivem_sc', 'Cache serveurs'], ['fivem_scp', 'Cache serveurs (privé)'], ['fivem_c', 'Cache général (data cache)']] },
  { nom: 'GTA V', base: 1, lancer: 1, id: 271590, desc: 'Réglages Windows + priorité en jeu.', p: [PF86 + '\\Steam\\steamapps\\common\\Grand Theft Auto V', PF + '\\Epic Games\\GTAV', PF + '\\Rockstar Games\\Grand Theft Auto V'], steam: 'Grand Theft Auto V', epic: 'Grand Theft Auto V', proc: 'GTA5*', caches: [] },
  { nom: 'VALORANT', base: 1, lancer: 1, desc: 'Réglages Windows + priorité en jeu.', p: ['C:\\Riot Games\\VALORANT'], proc: 'VALORANT-Win64-Shipping', caches: [] },
  { nom: 'Fortnite', base: 1, lancer: 1, desc: 'Réglages Windows + priorité en jeu.', p: [PF + '\\Epic Games\\Fortnite'], epic: 'Fortnite', proc: 'FortniteClient-Win64-Shipping', caches: [] },
  { nom: 'Counter-Strike 2', lancer: 1, id: 730, steam: 'Counter-Strike Global Offensive', proc: 'cs2' },
  { nom: 'Apex Legends', lancer: 1, id: 1172470, steam: 'Apex Legends', epic: 'Apex Legends', p: [PF + '\\EA Games\\Apex', PF86 + '\\Origin Games\\Apex'], proc: 'r5apex*' },
  { nom: 'Call of Duty', lancer: 1, id: 1938090, steam: 'Call of Duty', p: [PF86 + '\\Call of Duty', PF + '\\Call of Duty'], proc: 'cod|modernwarfare|cod23-cod|blackops6' },
  { nom: 'League of Legends', lancer: 1, p: ['C:\\Riot Games\\League of Legends'], proc: 'League of Legends' },
  { nom: 'Rocket League', lancer: 1, id: 252950, steam: 'rocketleague', epic: 'Rocket League', proc: 'RocketLeague' },
  { nom: 'Overwatch 2', p: [PF86 + '\\Overwatch'], proc: 'Overwatch' },
  { nom: 'Rainbow Six Siege', lancer: 1, id: 359550, steam: "Tom Clancy's Rainbow Six Siege", p: [PF86 + '\\Ubisoft\\Ubisoft Game Launcher\\games\\Tom Clancy\'s Rainbow Six Siege'], proc: 'RainbowSix*' },
  { nom: 'Rust', lancer: 1, id: 252490, steam: 'Rust', proc: 'RustClient' },
  { nom: 'PUBG', lancer: 1, id: 578080, steam: 'PUBG', proc: 'TslGame' },
  { nom: 'Marvel Rivals', lancer: 1, id: 2767030, steam: 'MarvelRivals', proc: 'Marvel-Win64-Shipping' },
  { nom: 'Dota 2', lancer: 1, id: 570, steam: 'dota 2 beta', proc: 'dota2' },
  { nom: 'Destiny 2', lancer: 1, id: 1085660, steam: 'Destiny 2', proc: 'destiny2' },
  { nom: 'Roblox', p: [L + '\\Roblox'], proc: 'RobloxPlayerBeta' },
  { nom: 'Escape from Tarkov', p: ['C:\\Battlestate Games'], proc: 'EscapeFromTarkov' },
  { nom: 'Elden Ring', lancer: 1, id: 1245620, steam: 'ELDEN RING', proc: 'eldenring' },
  { nom: 'Cyberpunk 2077', lancer: 1, id: 1091500, steam: 'Cyberpunk 2077', epic: 'Cyberpunk 2077', proc: 'Cyberpunk2077' },
  { nom: 'Red Dead Redemption 2', lancer: 1, id: 1174180, steam: 'Red Dead Redemption 2', epic: 'Red Dead Redemption 2', proc: 'RDR2' },
  { nom: 'Helldivers 2', lancer: 1, id: 553850, steam: 'Helldivers 2', proc: 'helldivers2' },
  { nom: 'Genshin Impact', p: [PF + '\\Genshin Impact'], proc: 'GenshinImpact' }
].map(g => ({ desc: 'Réglages Windows + priorité en jeu.', p: [], caches: [], ...g }));
GAMES.match = (g, n) => { n = String(n).toLowerCase().replace(/\.exe$/, ''); return g.proc.toLowerCase().split('|').some(q => q.endsWith('*') ? n.startsWith(q.slice(0, -1)) : n === q); };
// Jeux installés ailleurs que dans le dossier habituel : on lit les bibliothèques Steam (tous les disques) et les installations Epic (lecture seule, sur ton PC)
let LIB = { t: 0, steam: [], epic: [] };
const bibli = () => {
  if (Date.now() - LIB.t < 60000) return LIB;
  const steam = new Set(), epic = [], ex = (x) => { try { return fs.existsSync(x); } catch { return false; } };
  const racines = [PF86 + '\\Steam', PF + '\\Steam']; for (const l of 'CDEFGHIJK') for (const d of ['Steam', 'SteamLibrary', 'Games\\Steam', 'Games\\SteamLibrary', 'Program Files (x86)\\Steam']) racines.push(l + ':\\' + d);
  for (const r of racines) { if (!ex(r)) continue; if (ex(r + '\\steamapps\\common')) steam.add(r + '\\steamapps\\common');
    try { const v = fs.readFileSync(r + '\\steamapps\\libraryfolders.vdf', 'utf8'); for (const m of v.matchAll(/"path"\s+"([^"]+)"/g)) { const c = m[1].replace(/\\\\/g, '\\') + '\\steamapps\\common'; if (ex(c)) steam.add(c); } } catch {} }
  try { const d = (process.env.ProgramData || 'C:\\ProgramData') + '\\Epic\\EpicGamesLauncher\\Data\\Manifests'; for (const f of fs.readdirSync(d).filter(x => /\.item$/i.test(x))) { try { const j = JSON.parse(fs.readFileSync(d + '\\' + f, 'utf8')); if (j.InstallLocation) epic.push({ nom: String(j.DisplayName || '').toLowerCase(), dir: j.InstallLocation }); } catch {} } } catch {}
  return (LIB = { t: Date.now(), steam: [...steam], epic });
};
const dossierJeu = (g) => {
  for (const x of g.p) { try { if (fs.existsSync(x)) return fs.statSync(x).isFile() ? path.dirname(x) : x; } catch {} }
  const B = bibli();
  if (g.steam) for (const c of B.steam) { const d = c + '\\' + g.steam; if (fs.existsSync(d)) return d; }
  if (g.epic) { const e = B.epic.find(x => x.nom === g.epic.toLowerCase() || x.nom.startsWith(g.epic.toLowerCase())); if (e && fs.existsSync(e.dir)) return e.dir; }
  return null;
};
const detecte = (g) => !!dossierJeu(g);
GAMES.det = detecte; GAMES.dir = dossierJeu;
// Jeux ajoutés à la main (le .exe choisi par l'utilisateur) : gardés dans le stockage local
const persoAjoute = (x) => { if (!x || !x.exe || GAMES.some(g => g.nom === x.nom)) return; GAMES.push({ nom: x.nom, perso: true, lancer: true, exe: x.exe, desc: 'Jeu ajouté par toi : réglages Windows + priorité en jeu.', p: [x.exe], proc: path.basename(x.exe).replace(/\.exe$/i, ''), caches: [] }); };
try { for (const x of (store.get('jeuxPerso') || [])) persoAjoute(x); } catch {}
const mesure = async () => { const [m, c, t] = await Promise.all([si.mem(), si.currentLoad(), R.etatComplet(true)]); return { ram: m.active, proc: t.nproc, cpu: Math.round(c.currentLoad) }; };
const adapte = () => { const M = API.machineCache && API.machineCache(); if (M) CIBLE.power = M.portable ? 'perf' : 'ultime'; return M; }; // portable : plan « Performances élevées » (pas ultime) pour ménager la batterie
const API = {
  win: (a) => { if (a === 'min') win.minimize(); if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); if (a === 'close') { if ((store.get('prefs') || {}).tray && !quitting) win.hide(); else app.quit(); } },
  async init() {
    const [a, sp] = await Promise.all([ps('([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)'), specs()]);
    return { consent: store.get('consent') === 2, prenom: store.get('prenom') || os.userInfo().username, admin: a.out === 'True', specs: sp };
  },
  consent: () => store.set('consent', 2),
  refuser: () => app.quit(),
  prenom: (p) => store.set('prenom', p),
  // Pendant un jeu, VB OPTI se fait discret : priorité basse, caches vidés, une seule lecture des capteurs toutes les 5 s
  enJeu(on) {
    enJeu = !!on; global.VB_JEU = !!on;
    try { if (win && !win.isDestroyed()) { win.webContents.send('jeu', !!on); win.webContents.setBackgroundThrottling(!!on); if (on && !win.isFocused() && win.isVisible() && !win.isMinimized()) { win.minimize(); winMin = true; } else if (!on && winMin) { winMin = false; win.restore(); } } } catch {}
    try { os.setPriority(process.pid, on ? os.constants.priority.PRIORITY_BELOW_NORMAL : os.constants.priority.PRIORITY_NORMAL); } catch {}
    if (on) { try { win && win.webContents.session.clearCache(); } catch {} try { global.gc && global.gc(); } catch {} }
    return enJeu;
  },
  compte() { // nom du PC + photo du compte Windows / Microsoft (lecture locale, rien n'est envoyé)
    if (compteC) return compteC; const u = os.userInfo().username, r = { pc: os.hostname(), user: u, photo: null };
    const mime = (b) => b[0] === 0xff ? 'image/jpeg' : 'image/png';
    try {
      const d = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'AccountPictures'); let best = null;
      for (const f of fs.readdirSync(d).filter(x => /\.accountpicture-ms$/i.test(x))) {
        const b = fs.readFileSync(path.join(d, f)); // le fichier contient des images JPEG/PNG : on garde la plus grande
        for (let i = 0; i < b.length - 4; i++) {
          let fin = -1, ok = false;
          if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) { fin = b.indexOf(Buffer.from([0xff, 0xd9]), i + 3); ok = fin > 0; if (ok) fin += 2; }
          else if (b[i] === 0x89 && b[i + 1] === 0x50 && b[i + 2] === 0x4e && b[i + 3] === 0x47) { fin = b.indexOf(Buffer.from('IEND'), i + 8); ok = fin > 0; if (ok) fin += 8; }
          if (ok) { const x = b.slice(i, fin); if (!best || x.length > best.length) best = x; i = fin - 1; }
        }
      }
      if (best) r.photo = 'data:' + mime(best) + ';base64,' + best.toString('base64');
    } catch {}
    if (!r.photo) try { const d = path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Microsoft', 'User Account Pictures'); const f = [u + '.png', u + '.jpg', 'user-192.png', 'user.png'].find(x => fs.existsSync(path.join(d, x))); if (f) { const b = fs.readFileSync(path.join(d, f)); r.photo = 'data:' + mime(b) + ';base64,' + b.toString('base64'); } } catch {}
    return (compteC = r);
  },
  async biosRedemarrer() { // redémarre le PC dans le BIOS/UEFI (10 s, annulable). Trois méthodes, essayées dans l'ordre, jusqu'à ce que Windows en accepte une.
    if (process.platform !== 'win32') return { ok: false, t: 'Disponible seulement sous Windows.' };
    const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), sd = path.join(sys, 'shutdown.exe');
    const lance = (exe, args) => new Promise(r => execFile(exe, args, { windowsHide: true, timeout: 20000 }, (e, o, er) => r(e ? { ok: false, msg: String(er || o || e.message).replace(/\s+/g, ' ').trim().slice(0, 160) } : { ok: true, msg: String(o || '').trim() })));
    const psEnc = (script) => lance(path.join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]);
    const essais = [];
    await lance(sd, ['/a']); // annule un redémarrage déjà programmé
    // 1) méthode directe de Windows
    const a = await lance(sd, ['/r', '/fw', '/t', '10']); if (a.ok) { journal.ecrire('Redémarrage BIOS : méthode directe'); return { ok: true, mode: 'fw' }; } essais.push('directe : ' + a.msg);
    // 2) on demande nous-mêmes au firmware (UEFI) d'ouvrir son menu au prochain démarrage, puis on redémarre normalement
    const FW = "$sig='[DllImport(\"kernel32.dll\",SetLastError=true)] public static extern uint GetFirmwareEnvironmentVariable(string n,string g,byte[] b,uint s);[DllImport(\"kernel32.dll\",SetLastError=true)] public static extern bool SetFirmwareEnvironmentVariable(string n,string g,byte[] b,uint s);[DllImport(\"advapi32.dll\",SetLastError=true)] public static extern bool OpenProcessToken(IntPtr h,uint a,out IntPtr t);[DllImport(\"advapi32.dll\",SetLastError=true)] public static extern bool LookupPrivilegeValue(string s,string n,out long l);[DllImport(\"advapi32.dll\",SetLastError=true)] public static extern bool AdjustTokenPrivileges(IntPtr t,bool d,ref TP n,int l,IntPtr p,IntPtr r);[StructLayout(LayoutKind.Sequential,Pack=1)] public struct TP{public int C;public long L;public int A;}';"
      + "Add-Type -MemberDefinition $sig -Name FW -Namespace VB;$t=[IntPtr]::Zero;[VB.FW]::OpenProcessToken((Get-Process -Id $PID).Handle,0x28,[ref]$t)|Out-Null;$l=0L;[VB.FW]::LookupPrivilegeValue($null,'SeSystemEnvironmentPrivilege',[ref]$l)|Out-Null;"
      + "$tp=New-Object VB.FW+TP;$tp.C=1;$tp.L=$l;$tp.A=2;[VB.FW]::AdjustTokenPrivileges($t,$false,[ref]$tp,0,[IntPtr]::Zero,[IntPtr]::Zero)|Out-Null;"
      + "$g='{8be4df61-93ca-11d2-aa0d-00e098032b8c}';$b=New-Object byte[] 8;[void][VB.FW]::GetFirmwareEnvironmentVariable('OsIndications',$g,$b,8);$v=[BitConverter]::ToUInt64($b,0) -bor 1;"
      + "if([VB.FW]::SetFirmwareEnvironmentVariable('OsIndications',$g,[BitConverter]::GetBytes([uint64]$v),8)){'OK'}else{'ERR '+[Runtime.InteropServices.Marshal]::GetLastWin32Error()}";
    const f = await psEnc(FW);
    if (f.ok && /OK/.test(f.msg)) { const r = await lance(sd, ['/r', '/t', '10']); if (r.ok) { journal.ecrire('Redémarrage BIOS : variable UEFI'); return { ok: true, mode: 'fw' }; } essais.push('reboot : ' + r.msg); }
    else essais.push('UEFI : ' + (f.msg || 'refusé'));
    // 3) menu bleu de Windows (Dépanner → Paramètres du micrologiciel UEFI)
    const c = await lance(sd, ['/r', '/o', '/t', '10']); if (c.ok) { journal.ecrire('Redémarrage BIOS : menu bleu (' + essais.join(' | ') + ')'); return { ok: true, mode: 'menu' }; } essais.push('menu bleu : ' + c.msg);
    journal.ecrire('Redémarrage BIOS impossible : ' + essais.join(' | '));
    return { ok: false, t: 'Windows a refusé les 3 méthodes de redémarrage dans le BIOS.\n' + essais.join('\n') + '\n\nSolution sûre : redémarre normalement et appuie sur Suppr (MSI) au tout début du démarrage.' };
  },
  async biosAnnuler() { return new Promise(r => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'shutdown.exe'), ['/a'], { windowsHide: true }, e => r(!e))); },
  async redemarrer() { return new Promise(r => execFile('shutdown', ['/r', '/t', '30', '/c', 'VB OPTI : redémarrage pour finir de régler ton PC'], { windowsHide: true }, e => r(!e))); },
  async live() {
    if (enJeu && liveCache.v && Date.now() - liveCache.t < 5000) return liveCache.v;
    const [c, m] = await Promise.all([si.currentLoad(), si.mem()]);
    // GPU : la mesure Windows est lente (plusieurs secondes) → lancée en arrière-plan, on répond tout de suite avec la dernière valeur
    if (!gpuCache.busy && Date.now() - gpuCache.t > 10000) { gpuCache.busy = true; gpuCache.t = Date.now();
      ps(GPU_CMD)
        .then(r => { gpuCache.v = r.out === '' ? null : Number(r.out); }).catch(() => {}).finally(() => { gpuCache.busy = false; }); }
    liveCache = { t: Date.now(), v: { cpu: Math.round(c.currentLoad), ram: Math.round(m.active / m.total * 100), gpu: gpuCache.v } }; return liveCache.v;
  },
  async etat() {
    adapte();
    const [{ e }, disques] = await Promise.all([R.etatComplet(), si.fsSize().catch(() => [])]), h = store.get('hist') || [], der = [];
    for (const k in e) { const l = [...h].reverse().find(x => x.k === k); if (l && l.apres !== e[k]) der.push({ k, v: l.apres }); }
    // Chaque critère a un poids ; k/v = réglage à changer pour le corriger, page = page où le corriger à la main
    const C = [
      { l: 'PC en mode haute performance', ok: ['perf', 'ultime'].includes(e.power), w: 25, k: 'power', v: CIBLE.power },
      { l: 'Mode Jeu de Windows activé', ok: e.gamemode === 'on', w: 10, k: 'gamemode', v: 'on' },
      { l: 'Enregistrement vidéo en fond coupé', ok: e.dvr === 'off', w: 10, k: 'dvr', v: 'off' },
      { l: 'Windows plus léger (effets réduits)', ok: e.visual === 'perf', w: 5, k: 'visual', v: 'perf' },
      { l: 'Carte graphique plus rapide (HAGS)', ok: e.hags === 'on', w: 10, k: 'hags', v: 'on' },
      { l: 'Souris précise (sans accélération)', ok: e.souris === 'pose', w: 10, k: 'souris', v: 'pose' },
      { l: 'Windows ne bride plus tes jeux (économie d\'énergie)', ok: e.ptherm === 'off', w: 5, k: 'ptherm', v: 'off' },
      { l: 'Jeu au premier plan prioritaire', ok: e.prio === 'jeu', w: 5, k: 'prio', v: 'jeu' },
      { l: 'Réseau plus réactif', ok: e.nagle === 'pose', w: 5, k: 'nagle', v: 'pose' }];
    const dn = demCount(); if (dn !== null) C.push({ l: dn <= 10 ? 'Démarrage rapide (' + dn + ' programmes)' : dn + ' programmes au démarrage (trop)', ok: dn <= 10, w: 10, page: 'demarrage' });
    const dc = disques.find(d => /^c/i.test(d.mount)) || disques[0]; if (dc) { const lib = Math.round(100 - dc.use); C.push({ l: 'Place sur le disque : ' + lib + ' % libre', ok: lib >= 15, w: 10, page: 'disque' }); }
    // BIOS : chaque point du diagnostic compte dans le score (lu en arrière-plan, mis en cache)
    const bd = API.biosCache ? API.biosCache() : null, WB = { 'Mode de démarrage': 5, 'Secure Boot': 5, 'TPM (fTPM / PTT)': 5, 'Vitesse de la RAM': 10, 'Double canal (dual channel)': 10, 'Intégrité de la mémoire (HVCI)': 5, 'Version du BIOS': 5 };
    if (bd) for (const x of bd.items) if (WB[x.t]) C.push({ l: 'BIOS : ' + x.t + (x.etat === 'ok' ? '' : ' — ' + x.d), ok: x.etat !== 'warn', w: WB[x.t], page: 'bios' });
    const tot = C.reduce((a, c) => a + c.w, 0), bon = C.reduce((a, c) => a + (c.ok ? c.w : 0), 0), score = Math.round(100 * bon / tot), bad = C.filter(c => !c.ok).length;
    const note = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'E';
    // Réglages qui ne marchent qu'après un redémarrage : en attente si modifiés depuis le dernier démarrage de Windows
    const boot = Date.now() - os.uptime() * 1000, NOM = { timer: 'Minuteur système précis', hags: 'Carte graphique plus rapide (HAGS)', visual: 'Windows plus léger (effets réduits)' }, redem = [];
    for (const k of Object.keys(NOM)) { const l = [...h].reverse().find(x => x.k === k); if (l && l.t > boot && l.src !== 'test') redem.push(NOM[k]); }
    return { e, redem, checks: C, der, defauts: R.defauts, hist: h, score, note,
      titre: bad ? `${score >= 75 ? 'Bon' : score >= 60 ? 'Moyen' : 'À améliorer'} — ${bad} point${bad > 1 ? 's' : ''} à revoir` : 'Excellent — tout est optimisé' };
  },
  appliquer: ({ k, v }) => R.appliquer(k, v, 'manuel'),
  async reappliquer(l) { let ok = true; for (const x of l) if (!await R.appliquer(x.k, x.v, 'reapply')) ok = false; return ok; },
  async plan() { const M = adapte(); const e = await R.etat(); let surBatterie = false; try { if (M && M.portable) { const b = await si.battery(); surBatterie = !!(b && b.hasBattery && !b.isCharging && !b.acConnected); } } catch {}
    return Object.entries(CIBLE).filter(([k, v]) => e[k] !== v && !(k === 'power' && surBatterie)).map(([k, v]) => ({ k, de: e[k], a: v })); }, // portable sur batterie : on ne touche pas au plan d'alimentation
  async optimiser() {
    const p = await API.plan(); let pr = Date.now() - (Number(store.get('prT')) || 0) < 7 * 864e5; // un point de restauration au plus tous les 7 jours (Windows en limite déjà un par jour)
    if (simu.actif()) { p.forEach(x => simu.note(`${x.k} : ${x.de} → ${x.a}`)); return { n: p.length, pr: true, simu: true }; }
    if (!pr) { const r = await ps("Checkpoint-Computer -Description 'VB OPTI' -RestorePointType MODIFY_SETTINGS -EA Stop"); pr = r.ok; if (pr) { store.set('pr', true); store.set('prT', Date.now()); } }
    const echecs = [];
    for (const x of p) if (!await R.appliquer(x.k, x.a, '1clic')) echecs.push(x.k);
    return { n: p.length - echecs.length, pr, echecs };
  },
  // Relance VB OPTI en administrateur (Windows demande la confirmation UAC)
  relancerAdmin() {
    return new Promise(res => {
      const a = app.isPackaged ? '' : ` -ArgumentList '${app.getAppPath().replace(/'/g, "''")}'`;
      execFile('powershell.exe', ['-NoProfile', '-Command', `Start-Process -FilePath '${process.execPath.replace(/'/g, "''")}'${a} -Verb RunAs`], { windowsHide: true }, e => { if (!e) setTimeout(() => app.quit(), 500); res(!e); });
    });
  },
  restaurer: () => R.restaurer(),
  scan: (k) => N.scan(k), vider: (k) => N.vider(k), ping: () => N.ping(),
  jeux: () => GAMES.filter(detecte).map(g => g.nom),
  async jeuAjouter() {
    const r = await dialog.showOpenDialog(win, { title: 'Choisis le .exe du jeu', filters: [{ name: 'Jeu (.exe)', extensions: ['exe'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, annule: true };
    const exe = r.filePaths[0], nom = path.basename(exe).replace(/\.exe$/i, '').replace(/[-_]?win64[-_]?shipping/i, '').replace(/[_-]+/g, ' ').trim() || 'Mon jeu';
    if (/^[A-Za-z]:\\Windows\\/i.test(exe) || /^(explorer|svchost|cmd|powershell|conhost|vb[- ]?opti|electron|chrome|msedge|firefox|discord|steam|epicgameslauncher)\.exe$/i.test(path.basename(exe))) return { ok: false, t: "Ce programme n'est pas un jeu (programme Windows ou lanceur). Choisis le .exe du jeu lui-même." };
    const l = store.get('jeuxPerso') || []; if (l.length >= 30) return { ok: false, t: 'Maximum 30 jeux ajoutés.' };
    if (GAMES.some(g => GAMES.match(g, path.basename(exe)))) return { ok: false, t: 'Ce jeu est déjà reconnu par VB OPTI.' };
    let n = nom, i = 2; while (GAMES.some(g => g.nom.toLowerCase() === n.toLowerCase())) n = nom + ' ' + i++;
    const x = { nom: n, exe }; l.push(x); store.set('jeuxPerso', l); persoAjoute(x); icoCache = null; return { ok: true, nom: n };
  },
  jeuRetirer(nom) { const l = (store.get('jeuxPerso') || []).filter(x => x.nom !== nom); store.set('jeuxPerso', l); const i = GAMES.findIndex(g => g.nom === nom && g.perso); if (i >= 0) GAMES.splice(i, 1); icoCache = null; return true; },
  async jeuxInfo() { const run = await tasklist().catch(() => []); return GAMES.map(g => { const en = run.some(x => GAMES.match(g, x)); return { nom: g.nom, desc: g.desc, detecte: detecte(g) || en, enCours: en, base: !!g.base, lancer: !!g.lancer, perso: !!g.perso, caches: g.caches.map(([k, l]) => ({ k, l })) }; }); },
  async boost({ caches }) {
    const av = await mesure(); let purge = 0;
    for (const k of caches) { purge += await N.scan(k); await N.vider(k); }
    await API.optimiser(); await new Promise(r => setTimeout(r, 3000));
    return { av, ap: await mesure(), purge };
  },
  async priorite(nom) {
    const g = GAMES.find(x => x.nom === nom); if (!g) return 0;
    { const n = await core.prio('High', g.proc.split('|')); if (n !== null) return n; }
    const r = await ps(`$n=0;Get-Process -Name ${g.proc.split('|').map(x => "'" + x + "'").join(',')} -EA SilentlyContinue|%{$_.PriorityClass='High';$n++};$n`);
    return Number(r.out.split('\n').pop()) || 0;
  },
  async latence(h) {
    if (!/^[A-Za-z0-9.\-]{1,253}$/.test(h)) return null;
    const r = await ps(`$p=Test-Connection '${h}' -Count 4 -EA SilentlyContinue|Select-Object -ExpandProperty ResponseTime;if($p){$m=$p|Measure-Object -Average -Minimum -Maximum;(([int]$m.Average),([int]$m.Minimum),([int]$m.Maximum)) -join ','}`);
    return r.out ? r.out.split(',').map(Number) : [];
  },
  async inputlag() {
    const r = await ps('(Get-CimInstance Win32_VideoController|Where-Object CurrentRefreshRate|Select-Object -First 1).CurrentRefreshRate');
    const hz = Number(r.out) || 60;
    return { hz, ms: (1000 / hz).toFixed(1), souris: await R.lire('souris'), nagle: await R.lire('nagle') };
  },
  prefsGet() { const c = { tray: false, autostart: false, notif: true, test: false, simu: false, raccourci: false, fluide: false, theme: '#ffffff', ...(store.get('prefs') || {}) }; if (!THEMES.includes(c.theme)) c.theme = '#ffffff';
    if (c.pal !== 5) { c.pal = 5; c.theme = '#ffffff'; store.set('prefs', { ...(store.get('prefs') || {}), pal: 5, theme: '#ffffff' }); } // nouvelle palette noir / gris : thème blanc une fois
    return c; },
  async prefsSet(p) {
    const c = { ...API.prefsGet() };
    for (const k of ['tray', 'autostart', 'notif', 'test', 'simu', 'raccourci', 'fluide', 'garde']) if (typeof p[k] === 'boolean') c[k] = p[k];
    if (THEMES.includes(p.theme)) c.theme = p.theme;
    if (typeof p.autostart === 'boolean') {
      if (!app.isPackaged) return { err: "Disponible uniquement dans l'application installée (.exe)." };
      const ok = await new Promise(r => execFile('schtasks', p.autostart ? ['/Create', '/TN', 'VB OPTI', '/TR', `"${process.execPath}" --cache`, '/SC', 'ONLOGON', '/RL', 'HIGHEST', '/F'] : ['/Delete', '/TN', 'VB OPTI', '/F'], { windowsHide: true }, e => r(!e)));
      if (!ok) return { err: 'Windows a refusé la modification (lance VB OPTI en administrateur).' };
    }
    store.set('prefs', c); if (typeof p.raccourci === 'boolean') appliquerRaccourci(c); return c;
  },
  async telecharger(u) {
    const url = urlOk(String(u || '').trim()); if (!url) return { err: 'Lien invalide (http ou https uniquement).' };
    fs.mkdirSync(DLDIR(), { recursive: true }); attente++; win.webContents.downloadURL(url); return { ok: true };
  },
  navigateur(u) { const url = urlOk(String(u || '').trim()); if (!url) return false; shell.openExternal(url); return true; },
  dossier() { fs.mkdirSync(DLDIR(), { recursive: true }); shell.openPath(DLDIR()); return DLDIR(); },
  dlListe: () => store.get('dls') || [],
  log: (m) => { journal.ecrire('UI : ' + m); return true; },
  async journalExporter() {
    const r = await dialog.showSaveDialog(win, { defaultPath: 'journal-vb-opti.txt', filters: [{ name: 'Texte', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, `VB OPTI ${app.getVersion()} · Electron ${process.versions.electron} · Windows ${os.release()}\r\n` + (journal.lire() || '(journal vide)'), 'utf8'); return true;
  },
  async rapportExporter() {
    const r = await dialog.showSaveDialog(win, { defaultPath: 'rapport-vb-opti.txt', filters: [{ name: 'Texte', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return false;
    const L = [], add = (t) => L.push(t);
    add(`VB OPTI ${app.getVersion()} · Electron ${process.versions.electron} · Windows ${os.release()} · ${new Date().toLocaleString('fr-BE')}`);
    try { const f = API.fpsGet(); add('FPS Boost : ' + (f.actif ? 'actif' : 'inactif') + ' · Sans délai : ' + (f.lat ? 'oui' : 'non') + ' · détection micro-freezes : ' + (f.freeze ? 'oui' : 'non')); } catch {}
    try { const c = await API.coreEtat(); add('Noyau natif : ' + JSON.stringify(c)); } catch {}
    try { const e = await R.etat(); add('Réglages Windows : ' + JSON.stringify(e)); } catch {}
    try { const fz = (await API.freezes()).filter(x => x.t > Date.now() - 3600e3); add(`Micro-freezes (dernière heure) : ${fz.length}`); fz.slice(-30).forEach(x => add('  ' + new Date(x.t).toLocaleTimeString('fr-BE') + ' ' + Math.round(x.ms) + ' ms cpu ' + x.cpu + ' ram ' + x.ram + ' disque ' + x.disk + ' gpu ' + x.gpu + ' ' + (x.top || ''))); } catch {}
    try { const c = await API.carteEtat(); add('Cartes réseau : ' + JSON.stringify(c)); } catch {}
    try { const l = Object.entries(LENT).sort((a, b) => b[1].tot - a[1].tot).slice(0, 12); add('Appels lents (> 600 ms) : ' + (l.length ? l.map(([k, o]) => k + ' ×' + o.n + ' moy ' + Math.round(o.tot / o.n) + ' ms max ' + o.max + ' ms').join(' ; ') : 'aucun')); } catch {}
    add('--- Journal ---'); add(journal.lire() || '(journal vide)');
    fs.writeFileSync(r.filePath, L.join('\r\n'), 'utf8'); return true;
  },
  journalEffacer: () => { journal.effacer(); return true; },
  async donneesReglages() {
    const f = API.fpsGet(), p = API.prefsGet();
    return { app: 'VB OPTI', v: 2, windows: await R.etat(), fps: { actif: f.actif, suivi: f.suivi, freeze: f.freeze, lat: f.lat, conc: f.conc, alerte: f.alerte, stream: f.stream, seuil: f.seuil, ferme: f.ferme, profils: f.profils }, prefs: { tray: p.tray, notif: p.notif, simu: p.simu, raccourci: p.raccourci, theme: p.theme }, ov: store.get('ov') || null };
  },
  async appliquerDonnees(d) {
    if (!d || d.app !== 'VB OPTI') return { err: "Ce n'est pas une sauvegarde VB OPTI." };
    if (d.fps && typeof d.fps === 'object') API.fpsSet(d.fps);
    if (d.prefs && typeof d.prefs === 'object') await API.prefsSet({ tray: d.prefs.tray, notif: d.prefs.notif, theme: d.prefs.theme });
    if (d.ov && typeof d.ov === 'object') { try { API.ovSet(d.ov); } catch {} }
    const e = await R.etat(), diff = [];
    for (const k in PERM) if (d.windows && PERM[k].includes(d.windows[k]) && e[k] !== d.windows[k]) diff.push({ k, de: e[k], a: d.windows[k] });
    return { diff };
  },
  async exporterReglages() {
    const r = await dialog.showSaveDialog(win, { defaultPath: 'reglages-vb-opti.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, JSON.stringify(await API.donneesReglages(), null, 1)); return true;
  },
  async importerReglages() {
    const r = await dialog.showOpenDialog(win, { filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    let d; try { if (fs.statSync(r.filePaths[0]).size > 200000) throw 0; d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { return { err: 'Fichier illisible.' }; }
    return API.appliquerDonnees(d);
  },
  // Code à partager : tes réglages dans un texte copiable (aucun envoi sur Internet)
  async partageCopier() { clipboard.writeText('VBOPTI1:' + Buffer.from(JSON.stringify(await API.donneesReglages())).toString('base64')); return true; },
  async partageColler() {
    const t = clipboard.readText().trim(); if (!t.startsWith('VBOPTI1:') || t.length > 200000) return { err: "Le presse-papiers ne contient pas de code VB OPTI. Copie d'abord le code reçu." };
    let d; try { d = JSON.parse(Buffer.from(t.slice(8), 'base64').toString('utf8')); } catch { return { err: 'Code illisible ou incomplet.' }; }
    return API.appliquerDonnees(d);
  },
  async importAppliquer(l) { for (const x of Array.isArray(l) ? l : []) if (PERM[x.k] && PERM[x.k].includes(x.a)) await R.appliquer(x.k, x.a, 'import'); return true; },
  ovGet: () => ovCfg(),
  ovSet(p) {
    const c = ovCfg();
    for (const k of ['actif', 'auto']) if (typeof p[k] === 'boolean') c[k] = p[k];
    if (['hg', 'hd', 'bg', 'bd'].includes(p.pos)) c.pos = p.pos;
    if ([1, 0.8, 0.6, 0.3, 0].includes(p.opacite)) c.opacite = p.opacite;
    if (typeof p.hote === 'string' && /^[A-Za-z0-9.\-]{1,253}$/.test(p.hote)) { c.hote = p.hote; pingT = 0; }
    if (p.champs && typeof p.champs === 'object') for (const k of Object.keys(OV_DEF.champs)) if (typeof p.champs[k] === 'boolean') c.champs[k] = p.champs[k];
    store.set('ov', c); ovAppliquer(c, false); return c;
  },
  // Icônes des jeux : lues sur ton PC, dans leurs fichiers .exe (rien n'est téléchargé)
  async jeuxIcones() {
    if (icoCache) return icoCache;
    const LA = process.env.LOCALAPPDATA || '', o = {};
    const C = { FiveM: [LA + '\\FiveM\\FiveM.exe'], 
      'GTA V': ['C:\\Program Files (x86)\\Steam\\steamapps\\common\\Grand Theft Auto V\\GTA5.exe', 'C:\\Program Files\\Epic Games\\GTAV\\GTA5.exe', 'C:\\Program Files\\Rockstar Games\\Grand Theft Auto V\\GTA5.exe'],
      VALORANT: ['C:\\Riot Games\\Riot Client\\RiotClientServices.exe', 'C:\\Riot Games\\VALORANT\\live\\ShooterGame\\Binaries\\Win64\\VALORANT-Win64-Shipping.exe'],
      Fortnite: ['C:\\Program Files\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe'] };
    for (const [n, L] of Object.entries(C)) { o[n] = null; const f = L.find(x => fs.existsSync(x)); if (f) { try { const img = await app.getFileIcon(f, { size: 'large' }); if (!img.isEmpty()) o[n] = img.toDataURL(); } catch {} } }
    // autres jeux : on cherche leur .exe dans leur dossier d'installation (4 niveaux au maximum)
    let vus = 0; const cherche = (d, noms, n) => { if (n > 3 || vus > 4000) return null; let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); vus += l.length; } catch { return null; }
      for (const e of l) if (e.isFile() && noms.includes(e.name.toLowerCase())) return d + '\\' + e.name;
      for (const e of l) if (e.isDirectory() && !/^(_redist|redist|engine|__installer|crashreport|easyanticheat|battleye)/i.test(e.name)) { const r = cherche(d + '\\' + e.name, noms, n + 1); if (r) return r; } return null; };
    for (const g of GAMES) { if (o[g.nom] !== undefined) continue; o[g.nom] = null; try { vus = 0; await new Promise(r => setImmediate(r)); const d = dossierJeu(g); if (!d) continue; const f = g.exe && fs.existsSync(g.exe) ? g.exe : cherche(d, g.proc.toLowerCase().replace(/\*/g, '').split('|').map(x => x + '.exe'), 0); if (f) { const img = await app.getFileIcon(f, { size: 'large' }); if (!img.isEmpty()) o[g.nom] = img.toDataURL(); } } catch {} }
    icoCache = o;
    return o;
  },
  // Images des jeux (cartes « Jouer ») : 1) cache de Steam sur ton PC, 2) image officielle Steam téléchargée une seule fois (puis gardée), 3) sinon icône du jeu
  async jeuxArt() {
    if (artCache) return artCache;
    const { net } = require('electron'), dir = path.join(app.getPath('userData'), 'art'); try { fs.mkdirSync(dir, { recursive: true }); } catch {}
    const steamDirs = ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam', 'D:\\Steam', 'D:\\SteamLibrary'].filter(d => fs.existsSync(d));
    const lit = (f) => { try { const b = fs.readFileSync(f); return b.length > 2000 ? 'data:image/jpeg;base64,' + b.toString('base64') : null; } catch { return null; } };
    const local = (id) => { for (const d of steamDirs) { const b = d + '\\appcache\\librarycache\\'; let r = lit(b + id + '_library_600x900.jpg'); if (r) return r; try { const sd = b + id; for (const h of fs.readdirSync(sd, { withFileTypes: true })) { if (h.isFile() && /library_600x900\.jpg$/i.test(h.name)) { r = lit(sd + '\\' + h.name); if (r) return r; } if (h.isDirectory()) { r = lit(sd + '\\' + h.name + '\\library_600x900.jpg'); if (r) return r; } } } catch {} } return null; };
    const web = async (id) => { const f = path.join(dir, id + '.jpg'); let r = lit(f); if (r) return r;
      for (const u of ['library_600x900.jpg', 'library_capsule.jpg', 'header.jpg']) { try { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); const x = await net.fetch('https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/' + u, { signal: c.signal }); clearTimeout(t); if (!x.ok) continue; const b = Buffer.from(await x.arrayBuffer()); if (b.length > 2000 && b[0] === 0xff && b[1] === 0xd8) { fs.writeFileSync(f, b); return 'data:image/jpeg;base64,' + b.toString('base64'); } } catch {} } return null; };
    const o = {}; for (const g of GAMES) { if (!/^\d+$/.test(String(g.id || ''))) continue; try { o[g.nom] = local(g.id) || await web(g.id); } catch { o[g.nom] = null; } }
    if (Object.values(o).some(Boolean) || !net) artCache = o; return o;
  },
  pmEtat() { return { present: !!pmExe(), info: pmInfo || 'Pas de jeu détecté pour le moment.', fps: Date.now() - pmAt < 2500 ? pmFps : null }; },
  pmDossier() { const d = path.join(app.getPath('userData'), 'PresentMon'); fs.mkdirSync(d, { recursive: true }); shell.openPath(d); return true; },
  async infos() { const [o, s] = await Promise.all([si.osInfo(), specs()]); const c = await si.cpu(); return { ...s, coeurs: c.physicalCores + ' cœurs / ' + c.cores + ' threads', os: o.distro + ' ' + o.build }; },
  effacer() { store.tout(); journal.effacer(); app.relaunch(); app.exit(); },
};
Object.assign(API, require('./modules/jeux2')({ ps, si, store, API, GAMES }));
Object.assign(API, require('./modules/extras')({ ps, si, store, R, GAMES, API, shell, dialog, getWin: () => win, notify: (t, b) => { if ((store.get('prefs') || {}).notif !== false) new Notification({ title: t, body: b, icon: ICONE_NOTIF, silent: false }).show(); } }));
Object.assign(API, require('./modules/outils')({ ps, store, API }));
Object.assign(API, require('./modules/carte')({ ps, store, API, GAMES }));
Object.assign(API, require('./modules/maxperf')({ store, API, R, ps }));
// ---- API de mesure (déclarée après la création de API)
API.benchDebut = async ({ minutes } = {}) => {
  if (bench) return { ok: false, t: 'Une passe est déjà en cours.' };
  const jeu = await jeuEnCours(); if (!jeu) return { ok: false, t: 'Lance d\'abord ton jeu, mets-toi dans la scène de test, puis démarre la passe.' };
  const f = API.fpsGet(), mode = f.gouv !== false ? 'avec' : 'sans', dur = Math.max(2, Math.min(15, Math.round(Number(minutes) || 5))) * 60000;
  bench = { id: Date.now(), jeu: jeu.nom, mode, t0: Date.now(), dur, v: [], lo: [], cpu: [], ram: [], ping: [], tm: 0 };
  return { ok: true, mode, jeu: jeu.nom, dur };
};
API.benchEtat = () => bench ? { actif: true, jeu: bench.jeu, mode: bench.mode, reste: Math.max(0, Math.round((bench.dur - (Date.now() - bench.t0)) / 1000)), n: bench.v.length, fps: bench.v.length ? Math.round(bench.v[bench.v.length - 1]) : null } : { actif: false };
API.benchStop = () => { benchFin('arrêtée'); return true; };
API.benchListe = () => store.get('bench') || [];
API.benchRaz = () => { store.set('bench', []); return true; };
{ const LS = require('./modules/latsys'); API.testGouv = async () => { if (global.VB_JEU) return { ok: false, t: 'Un jeu tourne : le test se fait hors partie.' }; const r = await core.testGouv(); journal.ecrire('Test OPTI JEUX : ' + r.t); return r; }; API.latSys = () => LS.mesure(); API.latSysHist = () => LS.historique(); API.msiEtat = () => LS.msiEtat(); API.msiSet = (a) => LS.msiSet(a); API.mpoEtat = () => LS.mpoEtat(); API.mpoSet = (a) => LS.mpoSet(a); }
API.bootTemps = async () => { // temps de démarrage mesuré par Windows (journal Diagnostics-Performance, événement 100)
  try { const r = await ps("Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Diagnostics-Performance/Operational';Id=100} -MaxEvents 6 -EA Stop|ForEach-Object{$x=[xml]$_.ToXml();$b=($x.Event.EventData.Data|Where-Object Name -eq 'BootTime').'#text';\"$($_.TimeCreated.ToString('o'))|$b\"}"); return (r.out || '').split('\n').map(l => l.trim().split('|')).filter(x => x.length === 2 && Number(x[1]) > 0).map(x => ({ d: x[0], s: Math.round(Number(x[1]) / 100) / 10 })); } catch { return []; }
};
API.fpsEchant = () => { const v = sam.v.filter(x => x > 0); if (v.length < 20) return null; const s = [...v].sort((x, y) => x - y); return { fps: Math.round(v.reduce((x, y) => x + y, 0) / v.length * 10) / 10, low: Math.round(s[Math.floor(s.length * 0.01)]), pics: 0, n: v.length, src: sam.src || '?' }; };
API.fpsEchantRaz = () => { sam = { jeu: null, v: [], lo: [] }; };
setTimeout(() => { try { API.live(); } catch {} }, 2500); // préchauffe la mesure de la carte graphique : le tableau de bord n'affiche plus « n/d » au premier affichage
Object.assign(API, require('./modules/acces')({ store, journal, getWin: () => win, API }));
Object.assign(API, require('./modules/admin')({ store, journal, API }));
// PRO + : sans accès (rôle Discord), FPS Boost, Sans délai, etc. ne peuvent pas être activés (contrôle fait ici, pas seulement dans l'interface)
{ const f0 = API.fpsSet; API.fpsSet = (p) => { p = { ...(p || {}) }; let refuse = null; if (!API.proOk()) for (const k of ['actif', 'suivi', 'freeze', 'lat', 'conc', 'alerte', 'stream']) if (p[k] === true) { delete p[k]; refuse = 'pro'; } const r = f0(p); return refuse ? { refuse } : r; }; }
Object.assign(API, require('./modules/extras2')({ ps, store, API, GAMES, N, journal, notify: (t, b) => { if ((store.get('prefs') || {}).notif !== false) new Notification({ title: t, body: b, icon: ICONE_NOTIF }).show(); } }));
setTimeout(demCount, 5000);
// Filets de sécurité : une erreur imprévue est notée dans le journal, l'appli ne se ferme pas
API.jsErreur = (t) => { journal.ecrire('Interface : ' + String(t).slice(0, 600)); return true; };
const LENT = {}; // appels lents (plus de 600 ms) : sert à repérer ce qu'il faut encore accélérer, visible dans le rapport de diagnostic
ipcMain.handle('api', async (e, n, a) => { const t0 = Date.now(); try { const r = await API[n](a); const d = Date.now() - t0; if (d > 600 && !/test|bench|scan|nettoy|clean|optim|vitesse|disque|maj|accesConnecter|admin|reparer|appliquer|restaurer|corriger|latence|qos|rapport|exporter|importer|ping/i.test(n)) { const o = LENT[n] || (LENT[n] = { n: 0, max: 0, tot: 0 }); o.n++; o.tot += d; o.max = Math.max(o.max, d); } return r; } catch (err) { journal.ecrire(`API ${n} : ${(err && err.stack) || err}`); throw err; } });
app.on('will-quit', () => { globalShortcut.unregisterAll(); pmStop(); nvStop(); });
let nettoye = false; // à la fermeture : remet les réglages du mode sans délai / FPS boost
app.on('before-quit', async (e) => { if (nettoye) return; e.preventDefault(); nettoye = true; try { await API.finJeu(); } catch {} app.quit(); });
// Après une mise à jour : l'ancien installeur téléchargé n'est plus utile, on le supprime (seulement le fichier VB-OPTI-Setup*.exe de notre dossier)
setTimeout(() => { try { const d = path.join(os.homedir(), 'Downloads', 'VB OPTI Downloads'); for (const f of fs.readdirSync(d)) if (/^VB-OPTI-Setup.*\.exe$/i.test(f)) fs.unlinkSync(path.join(d, f)); } catch {} }, 30000);
// Nettoyage automatique (seulement si tu l'actives) : fichiers temporaires + cache navigateurs, jamais pendant un jeu ; une notification résume le résultat
API.nettoAutoGet = () => ({ actif: false, jours: 14, dernier: 0, ...(store.get('nettoAuto') || {}) });
API.nettoAutoSet = (p) => { const c = API.nettoAutoGet(); if (typeof p.actif === 'boolean') c.actif = p.actif; if ([7, 14, 30].includes(p.jours)) c.jours = p.jours; if (p.actif && !c.dernier) c.dernier = Date.now(); store.set('nettoAuto', c); return c; };
const nettoAuto = async () => { try { const c = API.nettoAutoGet(); if (!c.actif || global.VB_JEU || Date.now() - c.dernier < c.jours * 864e5) return;
  let t = 0; for (const k of ['temp', 'navigateurs']) { t += await N.scan(k); await N.vider(k); }
  c.dernier = Date.now(); store.set('nettoAuto', c); journal.ecrire('Nettoyage automatique : ' + Math.round(t / 1048576) + ' Mo');
  if ((store.get('prefs') || {}).notif !== false) new Notification({ title: 'Nettoyage automatique', body: Math.round(t / 1048576) + ' Mo de fichiers temporaires supprimés.', icon: ICONE_NOTIF }).show(); } catch (e) { journal.ecrire('Nettoyage auto : ' + e); } };
setTimeout(nettoAuto, 180000); setInterval(nettoAuto, 6 * 3600 * 1000);
// Gardien des réglages : tes réglages Windows restent appliqués même appli fermée ou PC éteint (ce sont de vrais réglages Windows).
// Si Windows (mise à jour, par exemple) en change un, VB OPTI le remet et te le dit. Désactivable. Jamais pendant un jeu.
const DELIB = ['manuel', '1clic', 'reapply', 'import'], NOMS = { power: "Plan d'alimentation", gamemode: 'Mode Jeu', dvr: 'Game DVR', ptherm: 'Économie d\'énergie des applis', prio: 'Priorité des programmes', timer: 'Minuteur système', souris: 'Souris', nagle: 'Réseau', cpumin: 'Processeur', hags: 'Carte graphique (HAGS)', transp: 'Transparence', visual: 'Effets visuels' };
const voulu = () => { const o = {}; for (const x of (store.get('hist') || [])) { if (DELIB.includes(x.src)) o[x.k] = x.apres; else if (x.src === 'defauts') delete o[x.k]; } return o; };
let gardeOcc = false;
const garde = async () => { if (gardeOcc) return []; gardeOcc = true; const rev = []; try {
  const p = API.prefsGet(); if (p.garde === false || p.simu || simu.actif() || global.VB_JEU) return rev;
  if (store.get('fivemSansAdmin')) { try { const f = await API.fivemAdminEtat(); if (f.admin && await API.fivemAdminOff()) rev.push('FiveM sans administrateur'); } catch {} }
  const v = voulu(), ks = Object.keys(v).filter(k => v[k] !== 'perso'); if (!ks.length) { if (rev.length) journal.ecrire('Gardien : ' + rev.join(', ')); return rev; }
  const e = await R.etat(true); for (const k of ks) if (e[k] !== undefined && e[k] !== v[k] && !global.VB_JEU) { if (await R.appliquer(k, v[k], 'garde')) rev.push(NOMS[k] || k); }
  if (rev.length) { journal.ecrire('Gardien : réglage(s) remis : ' + rev.join(', ')); if (p.notif !== false) new Notification({ title: 'Réglages remis', body: 'Windows avait changé : ' + rev.join(', ') + '. VB OPTI les a remis comme tu les voulais.', icon: ICONE_NOTIF }).show(); }
} catch (e) { journal.ecrire('Gardien : ' + e); } finally { gardeOcc = false; } return rev; };
API.gardeEtat = () => ({ garde: API.prefsGet().garde !== false, autostart: !!API.prefsGet().autostart, n: Object.keys(voulu()).length });
// Au démarrage : on restaure et on VÉRIFIE que tout est bien actif (réglages Windows gardés, FPS boost / No Delay, tâche « lancer avec Windows »), puis on garde le résultat
const verifDemarrage = async () => { try {
  const rev = await garde(), p = API.prefsGet(), v = voulu(), ks = Object.keys(v).filter(k => v[k] !== 'perso');
  let actifs = 0; try { const e = await R.etat(true); actifs = ks.filter(k => e[k] === v[k]).length; } catch {}
  let tache = false; if (app.isPackaged) { tache = await new Promise(r => execFile('schtasks', ['/Query', '/TN', 'VB OPTI'], { windowsHide: true }, e => r(!e)));
    if (p.autostart && !tache) { const r = await API.prefsSet({ autostart: true }); tache = !(r && r.err); journal.ecrire('Démarrage avec Windows : tâche recréée'); } }
  const f = API.fpsGet(), res = { t: Date.now(), voulus: ks.length, actifs, remis: rev.length, tache, autostart: !!p.autostart, boost: !!f.actif, sansDelai: !!f.lat, fivem: !!store.get('fivemSansAdmin') };
  store.set('verifDem', res); journal.ecrire('Vérification au démarrage : ' + actifs + '/' + ks.length + ' réglages actifs, ' + rev.length + ' remis, FPS boost ' + (f.actif ? 'activé' : 'désactivé') + ', sans délai ' + (f.lat ? 'activé' : 'désactivé') + ', lancement avec Windows ' + (tache ? 'actif' : 'inactif'));
} catch (e) { journal.ecrire('Vérification au démarrage : ' + e); } };
API.coreEtat = () => core.etat().then(e => ({ actif: e.actif }));
API.verifEtat = () => store.get('verifDem') || null;
API.verifLancer = async () => { await verifDemarrage(); return store.get('verifDem'); };
setTimeout(verifDemarrage, 20000); setInterval(garde, 30 * 60 * 1000);
app.whenReady().then(() => {
  etwNettoie().catch(() => {});
  if (process.argv.includes('--restaurer-tout')) { // lancé par le désinstallateur, seulement si tu as répondu Oui
    setTimeout(() => app.exit(0), 90000); (async () => { try { await API.toutRemettre(); } catch {} app.exit(0); })(); return;
  }
  win = new BrowserWindow({ width: 1280, height: 800, minWidth: 1000, minHeight: 650, frame: false, show: false, backgroundColor: '#000000', fullscreenable: false,
    icon: path.join(__dirname, '../build/icon.ico'), webPreferences: { backgroundThrottling: false,  preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  Menu.setApplicationMenu(null); win.setMenuBarVisibility(false); // plus de menu caché : F11 (plein écran) et les raccourcis d'Electron n'existent plus
  win.on('enter-full-screen', () => win.setFullScreen(false));
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') e.preventDefault(); });
  { let tm = null; const dort = () => { try { win.webContents.setBackgroundThrottling(true); } catch {} clearTimeout(tm); tm = setTimeout(() => { try { win.webContents.session.clearCache(); if (global.gc) global.gc(); } catch {} }, 20000); };
    const reveil = () => { clearTimeout(tm); try { win.webContents.setBackgroundThrottling(!!global.VB_JEU); } catch {} };
    win.on('hide', dort); win.on('minimize', dort); win.on('show', reveil); win.on('restore', reveil); } // fenêtre cachée : le moteur d'affichage se met en veille et rend sa mémoire
  win.once('ready-to-show', () => { if (!process.argv.includes('--cache')) win.show(); }); // lancé avec Windows : démarre discrètement dans la barre des tâches
  win.loadFile(path.join(__dirname, 'renderer/index.html'));
  R.etatComplet(true).catch(() => {}); specs().catch(() => {}); // préchauffage : le tableau de bord s'ouvre instantanément
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '../build/icon.png')).resize({ width: 16, height: 16 }));
  tray.setToolTip('VB OPTI');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Ouvrir VB OPTI', click: () => win.show() }, { label: 'Quitter', click: () => { quitting = true; app.quit(); } }]));
  tray.on('click', () => win.show());
  appliquerRaccourci(API.prefsGet());
  { // Vérification automatique des mises à jour : au démarrage (25 s), puis toutes les 3 h. Réessaie vite si Internet n'est pas encore prêt (démarrage de Windows) et n'insiste pas pendant un jeu. Une version n'est proposée qu'une fois par session.
    let offerte = '';
    const tour = async (essais) => { let delai = 3 * 3600 * 1000, echec = false;
      try {
        if ((store.get('prefs') || {}).majAuto === false) { /* désactivé : on revérifiera la case plus tard */ }
        else if (global.VB_JEU) delai = 10 * 60 * 1000;
        else { const r = await API.majVerif();
          if (r && r.err) echec = r.err === 'reseau';
          else if (r && r.neuf && r.pret && r.v !== offerte && win && !win.isDestroyed()) { offerte = r.v; win.webContents.send('maj', { v: r.v, taille: r.taille, notes: r.notes }); } }
      } catch { echec = true; }
      if (echec && essais < 6) { delai = 45000; essais++; } else essais = 0;
      setTimeout(() => tour(essais), delai); };
    setTimeout(() => tour(0), 25000);
  }
  setInterval(ovTick, 1500); setInterval(fpsTick, 1500); ovAppliquer(ovCfg(), false);
  // Préchauffage : on lit les réglages et les icônes pendant que la fenêtre s'ouvre, pour que le tableau de bord soit prêt tout de suite
  R.etatComplet(true).catch(() => {}); try { bibli(); } catch {} if (API.biosCache) API.biosCache(); adapte(); setTimeout(() => API.jeuxIcones().catch(() => {}), 6000); // les icônes (recherche dans les dossiers de jeux) après l'ouverture, pas pendant
  journal.ecrire(`Démarrage VB OPTI ${app.getVersion()} · Electron ${process.versions.electron} · Windows ${os.release()}`);
  // Téléchargements : uniquement ceux lancés par l'utilisateur, enregistrés dans « VB OPTI Downloads », jamais exécutés
  win.webContents.session.on('will-download', (e, item) => {
    if (attente <= 0) { e.preventDefault(); return; }
    attente--;
    const nom = path.basename(item.getFilename()).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || 'telechargement';
    const ext = path.extname(nom), base = path.basename(nom, ext); let dest = path.join(DLDIR(), nom), i = 1;
    while (fs.existsSync(dest)) dest = path.join(DLDIR(), `${base} (${i++})${ext}`);
    item.setSavePath(dest);
    const send = (etat) => win.webContents.send('dl', { nom: path.basename(dest), recu: item.getReceivedBytes(), total: item.getTotalBytes(), etat });
    item.on('updated', () => send('en cours'));
    item.once('done', (ev, state) => { send(state === 'completed' ? 'terminé' : 'échoué');
      const l = store.get('dls') || []; l.push({ nom: path.basename(dest), taille: item.getReceivedBytes(), date: Date.now(), etat: state }); store.set('dls', l.slice(-50)); });
  });
});
app.on('window-all-closed', () => app.quit());
