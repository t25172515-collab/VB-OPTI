// Latence système : gigue du planificateur Windows (mesure) + mode MSI de la carte graphique (lecture / réglage avec sauvegarde)
const { Worker } = require('worker_threads');
const core = require('./core');
const { ps } = require('./powershell');
const store = require('./stockage');
const journal = require('./journal');

// Le worker dort 1 ms pendant 8 secondes, et note de combien Windows le réveille en retard (en ms). Rien n'est modifié sur le PC.
const CODE = `const {parentPort,workerData}=require('worker_threads');const sab=new Int32Array(new SharedArrayBuffer(4));const N=workerData.n,d=[];const f=Date.now();
for(let i=0;i<N&&Date.now()-f<8000;i++){const t=process.hrtime.bigint();Atomics.wait(sab,0,0,1);d.push(Number(process.hrtime.bigint()-t)/1e6-1)}parentPort.postMessage(d)`;
exports.mesure = () => new Promise((res) => {
  let fini = false; const fin = (v) => { if (!fini) { fini = true; res(v); } };
  try {
    const w = new Worker(CODE, { eval: true, workerData: { n: 8000 } });
    w.on('message', (d) => { d.sort((a, b) => a - b); const q = (p) => d[Math.min(d.length - 1, Math.floor(d.length * p))];
      const r = { t: Date.now(), n: d.length, p50: +q(0.5).toFixed(3), p95: +q(0.95).toFixed(3), p99: +q(0.99).toFixed(3), max: +d[d.length - 1].toFixed(2), pics: d.filter(x => x > 2).length, jeu: !!global.VB_JEU };
      const h = (store.get('latsysHist') || []).concat([r]).slice(-20); store.set('latsysHist', h); journal.ecrire('Latence système : p99 ' + r.p99 + ' ms, max ' + r.max + ' ms, ' + r.pics + ' pics > 2 ms'); fin({ ok: true, r, hist: h }); });
    w.on('error', (e) => fin({ ok: false, t: String(e && e.message || e) })); setTimeout(() => { try { w.terminate(); } catch {} fin({ ok: false, t: 'Mesure trop longue' }); }, 40000);
  } catch (e) { fin({ ok: false, t: String(e && e.message || e) }); }
});
exports.historique = () => store.get('latsysHist') || [];

// MSI : la carte graphique prévient le processeur par un message direct (moins de latence que l'ancienne ligne d'interruption). La plupart des cartes AMD l'ont déjà.
const OK = /^PCI\\[A-Za-z0-9&._\-]+\\[A-Za-z0-9&._\-]+$/;
const BASE = (id) => 'HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\' + id + '\\Device Parameters\\Interrupt Management\\MessageSignaledInterruptProperties';
exports.msiEtat = async () => {
  const vc = await core.wmi('ROOT\\CIMV2', 'SELECT Name,PNPDeviceID FROM Win32_VideoController'); const o = [];
  for (const g of vc || []) if (/^PCI\\/i.test(g.PNPDeviceID || '')) { const v = await core.regget(BASE(g.PNPDeviceID), 'MSISupported'); o.push({ nom: String(g.Name || ''), id: String(g.PNPDeviceID), msi: v === null || v === '' ? -1 : Number(v) }); }
  const r = { out: JSON.stringify(o) };
  try { const l = JSON.parse(r.out || '[]'); return l.filter(x => OK.test(x.id)).map(x => ({ nom: x.nom, id: x.id, msi: x.msi })); } catch { return []; }
};
// on=true : active MSI (valeur d'origine sauvegardée) ; on=false : remet l'origine. Un redémarrage de Windows est nécessaire.
exports.msiSet = async ({ id, on } = {}) => {
  if (typeof id !== 'string' || !OK.test(id)) return { ok: false, t: 'Carte non reconnue' };
  const l = await exports.msiEtat(); const g = l.find(x => x.id === id); if (!g) return { ok: false, t: 'Carte introuvable' };
  const sv = store.get('msiAvant') || {};
  if (on) {
    if (g.msi === 1) return { ok: true, deja: true, t: 'MSI est déjà actif sur cette carte : rien à changer.' };
    if (!(id in sv)) { sv[id] = g.msi; store.set('msiAvant', sv); }
    if (!(await core.regset(BASE(id), 'MSISupported', 1))) null;
  } else {
    if (!(id in sv)) return { ok: true, deja: true, t: 'Rien à remettre : aucune modification faite par VB OPTI.' };
    if (sv[id] === -1) { if (!(await core.regdel(BASE(id), 'MSISupported'))) null; } else if (!(await core.regset(BASE(id), 'MSISupported', Number(sv[id]) === 1 ? 1 : 0))) null;
    delete sv[id]; store.set('msiAvant', sv);
  }
  const n = (await exports.msiEtat()).find(x => x.id === id);
  journal.ecrire('MSI ' + (on ? 'activé' : 'remis') + ' sur ' + g.nom + ' (redémarrage nécessaire)');
  return { ok: !!n && (on ? n.msi === 1 : true), t: 'Fait. Redémarre Windows pour que ce soit pris en compte.' };
};

// MPO (Multi-Plane Overlay) : sur certains PC il cause des saccades ou écrans noirs. Désactivation = clé Windows OverlayTestMode=5 (comme le conseillent AMD et NVIDIA). Redémarrage nécessaire.
const DWM = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Dwm';
exports.mpoEtat = async () => { const rv = await core.regget(DWM, 'OverlayTestMode'); const r = { out: rv === null || rv === '' ? 'ABSENT' : String(rv) }; const v = (r.out || '').trim(); return { desactive: v === '5', valeur: v === 'ABSENT' ? null : Number(v), modifie: store.get('mpoAvant') !== undefined && store.get('mpoAvant') !== null }; };
exports.mpoSet = async ({ off } = {}) => {
  const e = await exports.mpoEtat();
  if (off) {
    if (e.desactive) return { ok: true, t: 'MPO est déjà désactivé.' };
    if (store.get('mpoAvant') === undefined || store.get('mpoAvant') === null) store.set('mpoAvant', e.valeur === null ? 'ABSENT' : e.valeur);
    if (!(await core.regset(DWM, 'OverlayTestMode', 5))) null;
  } else {
    const o = store.get('mpoAvant');
    if (o === undefined || o === null) { if (!e.desactive) return { ok: true, t: 'Rien à remettre : MPO n\'a pas été modifié par VB OPTI.' }; (await core.regdel(DWM, 'OverlayTestMode') || null); }
    else if (o === 'ABSENT') (await core.regdel(DWM, 'OverlayTestMode') || null); else (await core.regset(DWM, 'OverlayTestMode', Number(o) | 0) || null);
    store.set('mpoAvant', null);
  }
  const n = await exports.mpoEtat(); journal.ecrire('MPO ' + (off ? 'désactivé' : 'remis') + ' (redémarrage nécessaire)');
  return { ok: off ? n.desactive : !n.desactive, t: 'Fait. Redémarre Windows pour que ce soit pris en compte.' };
};
