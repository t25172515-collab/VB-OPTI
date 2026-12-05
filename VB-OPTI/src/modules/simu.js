// Mode simulation : quand il est actif, aucune modification n'est faite (elles sont seulement notées au journal)
const store = require('./stockage'), journal = require('./journal');
exports.actif = () => !!(store.get('prefs') || {}).simu;
exports.note = (t) => journal.ecrire('SIMULATION : ' + t);
