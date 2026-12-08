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
