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
