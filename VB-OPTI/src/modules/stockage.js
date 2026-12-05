// Stockage 100% local (dossier AppData de l'app, supprimé à la désinstallation)
const { app } = require('electron'), fs = require('fs'), path = require('path');
const f = () => path.join(app.getPath('userData'), 'vbopti.json');
const lire = () => { try { return JSON.parse(fs.readFileSync(f(), 'utf8')); } catch { return {}; } };
exports.get = (k) => lire()[k];
exports.set = (k, v) => { const d = lire(); d[k] = v; fs.mkdirSync(path.dirname(f()), { recursive: true }); fs.writeFileSync(f(), JSON.stringify(d, null, 1)); };
exports.tout = () => { try { fs.unlinkSync(f()); } catch {} };
