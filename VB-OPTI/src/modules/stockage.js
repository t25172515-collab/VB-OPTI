// Stockage 100% local (dossier AppData de l'app ; gardé quand tu réinstalles ou mets à jour)
// Écriture « à toute épreuve » : si le PC s'éteint en pleine écriture (coupure, plantage), le fichier n'est jamais abîmé :
// on écrit dans un fichier temporaire, on force l'écriture sur le disque, on garde une copie de secours, puis on remplace.
const { app } = require('electron'), fs = require('fs'), path = require('path');
const f = () => path.join(app.getPath('userData'), 'vbopti.json');
const lire = () => { for (const x of [f(), f() + '.bak']) { try { const j = JSON.parse(fs.readFileSync(x, 'utf8')); if (j && typeof j === 'object') return j; } catch {} } return {}; };
exports.get = (k) => lire()[k];
exports.set = (k, v) => {
  const d = lire(); d[k] = v; fs.mkdirSync(path.dirname(f()), { recursive: true });
  const t = f() + '.tmp', fd = fs.openSync(t, 'w');
  try { fs.writeSync(fd, JSON.stringify(d, null, 1)); try { fs.fsyncSync(fd); } catch {} } finally { fs.closeSync(fd); }
  fs.renameSync(t, f()); // remplacement instantané : le fichier est toujours soit l'ancien, soit le nouveau, jamais à moitié écrit
  try { fs.copyFileSync(f(), f() + '.bak'); } catch {} // copie de secours = dernière version valide
};
exports.tout = () => { for (const x of [f(), f() + '.bak', f() + '.tmp']) { try { fs.unlinkSync(x); } catch {} } };
