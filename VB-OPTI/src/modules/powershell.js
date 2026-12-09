// Exécute une commande PowerShell et renvoie {ok,out,err}
const { execFile } = require('child_process');
const os = require('os');
const J = require('./journal');
exports.ps = (cmd) => new Promise((res) => {
  const cp = execFile('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', cmd],
    { windowsHide: true, timeout: 120000, maxBuffer: 1e7 },
    (e, o, s) => { if (e) J.ecrire('PS échec : ' + cmd.slice(0, 100) + ' → ' + String((s || e.message)).slice(0, 200)); res({ ok: !e, out: (o || '').trim(), err: ((s || (e && e.message)) || '').trim() }); });
  // Pendant un jeu, nos commandes PowerShell passent en priorité basse : elles ne volent jamais de temps au jeu
  if (global.VB_JEU && cp && cp.pid) { try { os.setPriority(cp.pid, os.constants.priority.PRIORITY_LOW); } catch {} }
});

// powercfg est un programme natif : on le lance directement, sans démarrer PowerShell (beaucoup plus léger)
exports.pcfg = (line) => new Promise((res) => {
  execFile('powercfg', String(line).trim().split(/\s+/), { windowsHide: true, timeout: 15000, maxBuffer: 1e7 }, (e, o, er) => res({ ok: !e, out: String(o || '').trim(), err: String(er || (e && e.message) || '').trim() }));
});

// reg.exe est natif lui aussi
exports.regExe = (args) => new Promise((res) => {
  execFile('reg', args, { windowsHide: true, timeout: 15000 }, (e, o, er) => res({ ok: !e, out: String(o || '').trim(), err: String(er || (e && e.message) || '').trim() }));
});
// Droits administrateur : fltmc ne marche que pour un administrateur (aucun PowerShell)
exports.estAdmin = () => new Promise((res) => {
  execFile('fltmc', [], { windowsHide: true, timeout: 8000 }, (e) => {
    if (!e) return res(true);
    if (e.code === 'ENOENT') return exports.ps('([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)').then(r => res(r.out === 'True'));
    res(false);
  });
});

// Services, lancement de programmes, empreinte de fichier, archives, TRIM : tout en natif (net.exe, sc.exe, node, tar.exe, defrag.exe)
const nat = (cmd, args, ms) => new Promise((res) => {
  execFile(cmd, args, { windowsHide: true, timeout: ms || 30000, maxBuffer: 1e7 }, (e, o, er) => res({ ok: !e, code: e && e.code, out: String(o || '').trim(), err: String(er || '').trim() }));
});
exports.svcEnCours = async (n) => { if (!/^[A-Za-z0-9_.\-]{1,80}$/.test(n)) return false; const r = await nat('sc', ['query', n], 8000); return /\b4\s+RUNNING\b/i.test(r.out); };
exports.svcStart = (n) => /^[A-Za-z0-9_.\-]{1,80}$/.test(n) ? nat('net', ['start', n], 30000) : Promise.resolve({ ok: false });
exports.svcStop = (n) => /^[A-Za-z0-9_.\-]{1,80}$/.test(n) ? nat('net', ['stop', n, '/y'], 30000) : Promise.resolve({ ok: false });
exports.lancer = (p) => new Promise((res) => {
  try { const c = require('child_process').spawn(String(p), [], { detached: true, stdio: 'ignore', windowsHide: false }); c.on('error', () => res(false)); c.unref(); setTimeout(() => res(true), 150); } catch { res(false); }
});
exports.sha256 = (p) => new Promise((res) => {
  try { const h = require('crypto').createHash('sha256'); const st = require('fs').createReadStream(p); st.on('data', (d) => h.update(d)); st.on('error', () => res('')); st.on('end', () => res(h.digest('hex').toUpperCase())); } catch { res(''); }
});
exports.dezipper = async (zip, dir) => { try { require('fs').mkdirSync(dir, { recursive: true }); } catch {} return nat('tar', ['-xf', zip, '-C', dir], 120000); };
exports.trimC = () => nat('defrag', ['C:', '/L'], 300000);
