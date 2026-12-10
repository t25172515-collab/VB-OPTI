// Pont vers le noyau natif C++ (core/vbcore.exe). Si le noyau est absent ou ne répond pas,
// chaque fonction renvoie null et l'appli utilise l'ancienne méthode (PowerShell) : rien ne casse.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const J = require('./journal');

let dispo = null, essai = null, echecs = 0;
const chemin = () => {
  const l = [];
  try { if (process.resourcesPath) l.push(path.join(process.resourcesPath, 'core', 'vbcore.exe')); } catch {}
  l.push(path.join(__dirname, '..', '..', 'core', 'vbcore.exe'));
  return l.find(p => { try { return !/\.asar[\\/]/.test(p) && fs.existsSync(p); } catch { return false; } }) || null;
};
const brut = (args, ms) => new Promise(res => {
  const p = chemin();
  if (!p) return res({ ok: false, infra: true, out: '' });
  execFile(p, args, { windowsHide: true, timeout: ms || 20000, maxBuffer: 1e7, encoding: 'utf8' }, (e, o) => {
    if (!e) return res({ ok: true, out: o || '' });
    res({ ok: false, infra: typeof e.code !== 'number', out: '' }); // code numérique = le noyau a répondu (refus), sinon problème de lancement
  });
});
const pret = async () => {
  if (dispo !== null) return dispo;
  if (!essai) essai = brut(['ver'], 8000).then(r => {
    dispo = r.ok && /^vbcore/.test(r.out);
    try { J.ecrire('Noyau natif : ' + (dispo ? 'actif' : 'indisponible (ancienne méthode utilisée)')); } catch {}
    return dispo;
  });
  return essai;
};
const run = async (args, ms) => {
  if (!(await pret())) return null;
  const r = await brut(args, ms);
  if (r.ok) { echecs = 0; return r.out; }
  if (r.infra && ++echecs >= 3) { dispo = false; try { J.ecrire('Noyau natif désactivé après 3 échecs de lancement'); } catch {} }
  return null;
};
const nombreOk = (v) => Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 4294967295;

exports.dispo = pret;
exports.etat = async () => ({ actif: await pret(), chemin: chemin() });
exports.mesure = async (gpu) => { const o = await run(gpu === false ? ['mesure', 'nogpu'] : ['mesure'], 8000); if (o === null) return null; const m = String(o).trim().split(/\s+/).map(Number); return m.length >= 3 && m.every(Number.isFinite) ? { cpu: m[0], ram: m[1], gpu: m[2] >= 0 ? m[2] : null } : null; }; // CPU %, RAM %, GPU % en une lecture
exports.procs = async () => { const o = await run(['procs'], 10000); return o === null ? null : o.split(/\r?\n/).map(s => s.trim()).filter(Boolean); };
exports.regget = async (p, n) => { const o = await run(['regget', p, n], 8000); return o === null ? null : o.trim(); };
exports.regset = async (p, n, v) => { if (!nombreOk(v)) return null; const o = await run(['regset', p, n, String(Number(v))], 8000); return o === null ? null : true; };
exports.regdel = async (p, n) => { const o = await run(['regdel', p, n], 8000); return o === null ? null : true; };
exports.regsetsz = async (p, n, v) => { const o = await run(['regsetsz', p, n, String(v)], 8000); return o === null ? null : true; };
exports.regsetbin = async (p, n, hex) => { if (!/^([0-9A-Fa-f]{2},)*[0-9A-Fa-f]{2}$/.test(String(hex))) return null; const o = await run(['regsetbin', p, n, String(hex)], 8000); return o === null ? null : true; };
exports.reggetbin = async (p, n) => { const o = await run(['reggetbin', p, n], 8000); return o === null ? null : o.trim(); };
exports.nagle = async (mode) => { const o = await run(['nagle', mode], 10000); return o === null ? null : o.trim() || true; };
exports.spi = async (t1, t2, acc) => { const o = await run(['spi', String(t1), String(t2), String(acc)], 8000); return o === null ? null : true; };
exports.ping = async (h, n, ms) => { if (!/^[A-Za-z0-9.\-]{1,100}$/.test(String(h))) return null; const o = await run(['ping', String(h), String(n || 4), String(ms || 2000)], (Number(n || 4) * (Number(ms || 2000) + 200)) + 5000); return o === null ? null : String(o).trim().split(',').filter(Boolean).map(Number); };
exports.hz = async () => { const o = await run(['hz'], 5000); const v = o === null ? 0 : Number(String(o).trim()); return v >= 24 && v <= 1000 ? v : null; };
exports.size = async (l) => { const o = await run(['size', ...l], 120000); return o === null ? null : Number(o.trim()) || 0; };
exports.clean = async (l) => { const o = await run(['clean', ...l], 300000); return o === null ? null : Number(o.trim()) || 0; };
// ---- FPS Boost : priorités et applications ----
const nomOk = (x) => /^[\w.*-]+$/.test(String(x));
exports.prio = async (classe, noms) => { if (!/^[A-Za-z]+$/.test(classe) || !noms.every(nomOk)) return null; const o = await run(['prio', classe, ...noms]); return o === null ? null : Number(o.trim()) || 0; };
exports.fond = async (bas, haut) => { if (![...bas, ...haut].every(nomOk)) return null; const o = await run(['fond', '--bas', ...bas, ...(haut && haut.length ? ['--haut', ...haut] : [])]); if (o === null) return null; try { const l = JSON.parse(o || '[]'); return Array.isArray(l) ? l : null; } catch { return null; } };
exports.setprio = async (pid, classe) => { if (!Number.isInteger(pid) || !/^[A-Za-z]+$/.test(classe)) return null; const o = await run(['setprio', String(pid), classe]); return o === null ? null : true; };
const PROT = /^(system|idle|registry|smss|csrss|wininit|winlogon|lsass|services|svchost|dwm|explorer|fontdrvhost|msmpeng)$/i;
exports.kill = async (nom) => { if (!/^[\w.-]+$/.test(String(nom))) return null; if (PROT.test(String(nom).replace(/\.exe$/i, ''))) return ""; /* processus Windows : jamais fermés */ const o = await run(['kill', nom]); return o === null ? null : o.trim(); };
// ---- Détecteur de micro-blocages : le noyau tourne en continu et écrit une ligne JSON à chaque blocage du PC ----
const { spawn } = require('child_process');
exports.stall = async (cb, surExit, seuil) => {
  if (!(await pret())) return null; const p = chemin(); if (!p) return null;
  let cp; try { cp = spawn(p, ['stall', String(seuil || 40)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); } catch { return null; }
  let buf = ''; cp.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { cb(JSON.parse(l)); } catch {} } });
  cp.on('error', () => { if (surExit) surExit(); }); cp.on('exit', () => { if (surExit) surExit(); });
  return { stop() { try { cp.stdin.end(); } catch {} try { cp.kill(); } catch {} } };
};
// ---- Latence : minuteur précis (processus natif qui vit pendant la partie) et fin de la mise en économie du jeu ----
exports.timer = async () => {
  if (!(await pret())) return null; const p = chemin(); if (!p) return null;
  let cp; try { cp = spawn(p, ['timer'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); } catch { return null; }
  cp.on('error', () => {}); cp.stdout.on('data', () => {});
  return { kill() { try { cp.stdin.end(); } catch {} try { cp.kill(); } catch {} } };
};
exports.eco = async (proc) => { const noms = String(proc || '').split('|').filter(Boolean); if (!noms.length || !noms.every(nomOk)) return null; const o = await run(['eco', ...noms]); return o === null ? null : Number(o.trim()) || 0; };
exports.calme = async (on, noms) => { if (!Array.isArray(noms) || !noms.length || !noms.every(nomOk)) return null; const o = await run(['calme', on ? 'on' : 'off', ...noms]); return o === null ? null : (parseInt(o, 10) || 0); };
exports.jeuPrio = async (proc) => { const noms = String(proc || '').split('|').filter(Boolean); if (!noms.length || !noms.every(nomOk)) return null; const o = await run(['jeuprio', ...noms]); return o === null ? null : (parseInt(o, 10) || 0); };
// ---- Gouverneur de partie : calme en direct les programmes qui prennent trop de processeur, rend tout à la fin ----
exports.gouv = async (exclus, cb, strict) => {
  if (!(await pret())) return null; const p = chemin(); if (!p) return null;
  const ex = (exclus || []).map(String).filter(x => /^[\w.*-]+$/.test(x));
  let cp; try { cp = spawn(p, ['gouv', ...(strict ? ['--cpu', '3', '--io', '8'] : []), ...ex], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); } catch { return null; }
  let buf = ''; cp.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { cb(JSON.parse(l)); } catch {} } });
  let fini = false; const attente = new Promise(r => { cp.on('exit', () => { fini = true; r(); }); cp.on('error', () => { fini = true; r(); }); });
  return { async stop() { try { cp.stdin.end(); } catch {} await Promise.race([attente, new Promise(r => setTimeout(r, 4500))]); if (!fini) { try { cp.kill(); } catch {} } } };
};
const fpsOuvert = new Map(); // une seule session de mesure par jeu (Windows n'en accepte qu'une) : partagée entre l'overlay et le suivi des parties
exports.fps = async (proc) => { // mesure les FPS du jeu ; stop() rend { fps, low, pics, n } ou null ; live = { fps, low } en direct
  if (!(await pret())) return null; const p = chemin(); if (!p) return null;
  const nom = String(proc || '').toLowerCase().replace(/\.exe/g, ''); if (!/^[\w.*|-]*$/.test(nom)) return null;
  let S = fpsOuvert.get(nom);
  if (!S) {
    let cp; try { cp = spawn(p, ['fps', nom], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { try { J.ecrire('FPS natif : impossible de lancer vbcore (' + e.message + ')'); } catch {} return null; }
    S = { t0: Date.now(), cp, refs: 0, res: null, err: false, fini: false, live: null, liveAt: 0, buf: '' };
    cp.stdout.on('data', d => { S.buf += d; let i; while ((i = S.buf.indexOf('}')) >= 0) { const l = S.buf.slice(0, i + 1).trim(); S.buf = S.buf.slice(i + 1); /* vbcore n'envoie pas de retour à la ligne entre ses messages : on les découpe à l'accolade fermante (avant : rien n'était jamais lu, donc jamais de FPS) */ try { const o = JSON.parse(l); if (o.a === 'fin') S.res = o; else if (o.a === 'live') { S.live = { fps: o.fps, low: o.low }; S.liveAt = Date.now(); } else if (o.a === 'err') { S.err = true; S.errc = o.c; try { J.ecrire('FPS natif : erreur ' + o.c + ' (droits administrateur ou session de mesure déjà prise)'); } catch {} } else if (o.a === 'stat') { S.stat = o; } } catch {} } });
    S.attente = new Promise(r => { cp.stderr && cp.stderr.on('data', d => { S.se = (S.se || '') + String(d).slice(0, 200); }); cp.on('exit', (code) => { S.fini = true; S.code = code; if (Date.now() - S.t0 < 60000) { try { J.ecrire('FPS natif : vbcore s\'est arrêté après ' + Math.round((Date.now() - S.t0) / 1000) + ' s (code ' + code + ')' + (S.se ? ' : ' + S.se.trim() : '')); } catch {} } fpsOuvert.delete(nom); r(); }); cp.on('error', () => { S.fini = true; S.err = true; fpsOuvert.delete(nom); r(); }); });
    fpsOuvert.set(nom, S);
  }
  S.refs++; let rendu = false;
  return { async stop() { if (rendu) return null; rendu = true; if (--S.refs <= 0) { try { S.cp.stdin.end(); } catch {} } await Promise.race([S.attente, new Promise(r => setTimeout(r, S.refs > 0 ? 12000 : 9000))]); if (!S.fini && S.refs <= 0) { try { S.cp.kill(); } catch {} } if (S.refs <= 0) fpsOuvert.delete(nom); const res = S.res; return res && res.fps > 0 ? { fps: res.fps, low: res.low, pics: res.pics, n: res.n } : null; },
    get live() { return Date.now() - S.liveAt < 4000 ? S.live : null; }, get erreur() { return S.err; }, get stat() { return S.stat || null; }, get mort() { return S.fini; } };
};
exports.ecoPid = async (mode, pids) => { if (!['on', 'reset'].includes(mode) || !pids.every(Number.isInteger) || !pids.length) return null; const o = await run(['ecopid', mode, ...pids.map(String)]); return o === null ? null : Number(o.trim()) || 0; };

// ---- Test d'OPTI JEUX : un programme gourmand de test (copie du noyau nommée vbtest-burn.exe) charge le processeur ~10 s ; on vérifie que le gouverneur le calme vraiment
exports.testGouv = async () => {
  if (!(await pret())) return { ok: false, t: 'Noyau natif indisponible.' }; const p = chemin(); if (!p) return { ok: false, t: 'Noyau natif introuvable.' };
  const os = require('os'), b = path.join(os.tmpdir(), 'vbtest-burn.exe'); try { fs.copyFileSync(p, b); } catch (e) { return { ok: false, t: 'Copie de test impossible : ' + e.message }; }
  const ev = []; const g = await exports.gouv([], e => { if (e && e.n && /vbtest-burn/i.test(String(e.n))) ev.push({ ...e, t: Date.now() }); });
  if (!g) return { ok: false, t: 'Le gouverneur n\'a pas pu démarrer.' };
  const t0 = Date.now(); let bp; try { bp = spawn(b, ['burn', '14'], { windowsHide: true, stdio: 'ignore' }); } catch (e) { await g.stop(); return { ok: false, t: 'Lancement du test impossible : ' + e.message }; }
  const fin = new Promise(r => { bp.on('exit', r); bp.on('error', r); });
  for (let i = 0; i < 20 && !ev.some(x => x.a === 'on'); i++) await new Promise(r => setTimeout(r, 1000));
  const on = ev.find(x => x.a === 'on'); await Promise.race([fin, new Promise(r => setTimeout(r, 12000))]); try { bp.kill(); } catch {}
  await g.stop(); try { fs.unlinkSync(b); } catch {}
  if (!on) return { ok: false, t: 'Le programme de test a chargé le processeur mais OPTI JEUX ne l\'a pas calmé en 20 s.' };
  return { ok: true, apres: Math.round((on.t - t0) / 100) / 10, cpu: Number(on.cpu) || 0, t: 'OPTI JEUX a calmé le programme de test en ' + (Math.round((on.t - t0) / 100) / 10) + ' s (' + (Number(on.cpu) || 0) + ' % du processeur), puis le test a tout remis.' };
};

// ---- Fondation (vbcore 19) : détection du matériel, journal des valeurs d'origine, Tout annuler, point de restauration natif
exports.hw = async () => { const o = await run(['hw'], 8000); if (o === null) return null; try { return JSON.parse(o); } catch { return null; } };
exports.jset = async (id, cle, nom, type, val) => { const o = await run(['jset', String(id), cle, nom, type === 'S' ? 'S' : 'D', String(val)], 10000); return o === null ? null : true; };
exports.jundo = async (id) => { const o = await run(['jundo', id || 'tout'], 60000); if (o === null) return null; try { return JSON.parse(o); } catch { return null; } };
exports.jlist = async () => { const o = await run(['jlist'], 8000); if (o === null) return null; try { return JSON.parse(o); } catch { return null; } };
exports.restore = async (desc) => { const o = await run(['restore', String(desc || 'VB OPTI')], 90000); return o === null ? null : /^ok/.test(String(o).trim()); };
// ---- Carte réseau native (vbcore 20)
exports.nicList = async () => { const o = await run(['nic'], 15000); if (o === null) return null; try { const v = JSON.parse(o); return Array.isArray(v) ? v : null; } catch { return null; } };
exports.nicSet = async (g, kw, v) => (await run(['nic', 'set', g, kw, String(v)], 10000)) === null ? null : true;
exports.nicPnp = async (g, v) => (await run(['nic', 'pnp', g, String(v)], 10000)) === null ? null : true;
exports.nicPut = async (g, kw, type, v) => (await run(type === 'del' ? ['nic', 'put', g, kw, 'del'] : ['nic', 'put', g, kw, type, String(v)], 10000)) === null ? null : true;
exports.nicRestart = async (g) => (await run(['nic', 'restart', g], 30000)) === null ? null : true;
// ---- DNS et QoS natifs (vbcore 21)
exports.dnsBench = async (srv, noms) => { const o = await run(['dnsbench', srv, ...noms], 20000); if (o === null) return null; const v = Number(String(o).trim()); return v > 0 ? v : null; };
exports.qos = async (mode, exes) => { const o = await run(mode === 'on' ? ['qos', 'on', ...exes] : ['qos', mode], 20000); return o === null ? null : (Number(String(o).trim()) || 0); };
// ---- Outils génériques (vbcore 22) : WMI, journal d'événements, DNS, corbeille, chemin d'un processus, existence d'une clé
const jr = async (args, ms) => { const o = await run(args, ms); if (o === null) return null; try { return JSON.parse(o); } catch { return null; } };
exports.wmi = async (ns, wql) => { const v = await jr(['wmi', ns, wql], 30000); return Array.isArray(v) ? v : null; };
exports.evt = async (journal, xpath, max) => { const v = await jr(['evt', journal, xpath, String(max || 20)], 30000); return Array.isArray(v) ? v : null; };
exports.dnsList = async () => { const v = await jr(['dns'], 8000); return Array.isArray(v) ? v : null; };
exports.corbeille = async (mode) => { const o = await run(['corbeille', mode], 60000); return o === null ? null : (mode === 'size' ? Number(String(o).trim()) || 0 : true); };
exports.procPath = async (nom) => { const o = await run(['procpath', String(nom)], 8000); return o === null ? null : String(o).trim(); };
exports.regKey = async (p) => { const o = await run(['regkey', p], 5000); return o === null ? null : String(o).trim() === '1'; };
exports.regEnum = async (p) => { const v = await jr(['regenum', p], 15000); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; };
exports.purge = async () => { const o = await run(['purge'], 15000); return o === null ? null : Number(String(o).trim()) === 0; };
exports.regTree = async (p) => { const v = await jr(['regtree', p], 20000); return Array.isArray(v) ? v : null; };
exports.ecran = async () => { const o = await run(['ecran'], 5000); if (o === null) return null; const q = String(o).trim().split('|').map(Number); return q.length === 4 && q[0] > 0 ? { cur: q[0], max: q[1], w: q[2], h: q[3] } : null; };
exports.uefi = async () => { const o = await run(['uefi'], 10000); return o !== null && /OK/.test(String(o)); };
exports.runas = async (exe, args) => { const o = await run(['runas', exe, ...(args || [])], 20000); return o !== null && /OK/.test(String(o)); };
