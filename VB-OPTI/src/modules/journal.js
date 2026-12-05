// Journal d'erreurs 100% local (AppData de VB OPTI) : tu l'envoies toi-même si besoin
const { app } = require('electron'), fs = require('fs'), path = require('path');
const f = () => path.join(app.getPath('userData'), 'vbopti.log');
exports.ecrire = (m) => { try { const p = f(); fs.mkdirSync(path.dirname(p), { recursive: true }); if (fs.existsSync(p) && fs.statSync(p).size > 500000) fs.writeFileSync(p, ''); fs.appendFileSync(p, `${new Date().toISOString()} ${String(m).slice(0, 800)}\n`); } catch {} };
exports.lire = () => { try { return fs.readFileSync(f(), 'utf8'); } catch { return ''; } };
exports.effacer = () => { try { fs.unlinkSync(f()); } catch {} };
