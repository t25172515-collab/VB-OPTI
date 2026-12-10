// Carte réseau : repère l'économie d'énergie qui fait décrocher certaines cartes (Realtek surtout) et la désactive sur demande.
// Tout est réversible : les anciennes valeurs sont gardées (magasin + journal du noyau) et « Remettre comme avant » les restaure.
// Tout passe par le noyau natif C++ (vbcore) : plus de PowerShell.
const simu = require('./simu');
const core = require('./core');
module.exports = ({ store, API, GAMES }) => {
  const lire = async () => (await core.nicList()) || [];
  const eteint = (v) => /^(disabled|d[ée]sactiv|off|non|0)/i.test(String(v || '').trim());
  const M0 = {
    async carteEtat() {
      const l = await lire(), pb = [];
      for (const c of l) {
        const adv = Array.isArray(c.adv) ? c.adv : [];
        const eco = c.pc == null || (Number(c.pc) & 16) === 0;
        const advMal = adv.filter(a => !eteint(a.v));
        if (eco || advMal.length) pb.push({ n: c.n, d: c.d, eco, adv: advMal.map(a => a.p) });
      }
      return { cartes: l.map(c => ({ n: c.n, d: c.d })), problemes: pb, sauvegarde: !!(store.get('carteSauv') || []).length };
    },
    async carteCorriger() {
      if (simu.actif()) { simu.note('Carte réseau : économie d\'énergie désactivée'); return true; }
      const l = await lire(), sauv = store.get('carteSauv') || [];
      let n = 0;
      for (const c of l) {
        const adv = (Array.isArray(c.adv) ? c.adv : []).filter(a => !eteint(a.v) && a.kw);
        const eco = c.pc == null || (Number(c.pc) & 16) === 0;
        if (!eco && !adv.length) continue;
        if (!sauv.find(s => s.n === c.n)) sauv.push({ n: c.n, g: c.g, pc: c.pc == null ? null : Number(c.pc), adv: adv.map(a => ({ kw: a.kw, rv: a.rv })) });
        let ok = true;
        if (eco) ok = !!(await core.nicPnp(c.g, 24)) && ok;
        for (const a of adv) ok = !!(await core.nicSet(c.g, a.kw, '0')) && ok;
        await core.nicRestart(c.g);
        if (ok) n++;
      }
      store.set('carteSauv', sauv);
      return n > 0;
    },
    async carteRestaurer() {
      const sauv = store.get('carteSauv') || [];
      if (!sauv.length) return false;
      if (simu.actif()) { simu.note('Carte réseau : réglages remis comme avant'); store.set('carteSauv', []); return true; }
      for (const s of sauv) {
        if (!s.g) continue;
        if (s.pc == null) await core.nicPut(s.g, 'PnPCapabilities', 'del'); else await core.nicPut(s.g, 'PnPCapabilities', 'D', Number(s.pc) | 0);
        for (const a of s.adv || []) { const v = String(a.rv || '').split(',')[0].replace(/[^0-9]/g, ''); if (v !== '') await core.nicPut(s.g, a.kw, 'S', v); }
        await core.nicRestart(s.g);
      }
      store.set('carteSauv', []); try { await core.jundo('carte'); } catch {}
      return true;
    }
  };

  // ---------- Latence en jeu (UDP) : modération des interruptions + contrôle de flux coupés, priorité réseau (QoS) des jeux ----------
  const LATK = ['*InterruptModeration', '*FlowControl', '*LsoV2IPv4', '*LsoV2IPv6'];
  const exes = () => [...new Set((GAMES || []).flatMap(g => String(g.proc || '').split('|')).filter(x => /^[\w.-]+$/.test(x) && !x.includes('*')).map(x => x.replace(/\.exe$/i, '') + '.exe'))];
  Object.assign(M0, {
    async reseauJeuEtat() {
      const qn = await core.qos('count');
      return { lat: !!(store.get('carteLat') || []).length, qos: (qn || 0) > 0, jeux: exes().length };
    },
    async carteLatence(on) {
      if (simu.actif()) { simu.note('Latence réseau : ' + (on ? 'activée' : 'remise')); return true; }
      if (on) {
        const l = (await lire()).map(c => ({ n: c.n, g: c.g, p: (c.lat || []).map(x => ({ kw: x.kw, rv: x.rv })) }));
        const sauv = store.get('carteLat') || []; let n = 0;
        for (const c of l) {
          const p = c.p.filter(x => LATK.includes(x.kw) && String(x.rv) !== '0'); if (!p.length) continue;
          if (!sauv.find(x => x.n === c.n)) sauv.push({ n: c.n, g: c.g, p: p.map(x => ({ kw: x.kw, rv: x.rv })) });
          let ok = true; for (const x of p) ok = !!(await core.nicSet(c.g, x.kw, '0')) && ok;
          await core.nicRestart(c.g); if (ok) n++;
        }
        store.set('carteLat', sauv); return n > 0;
      }
      const sauv = store.get('carteLat') || []; if (!sauv.length) return false;
      for (const c of sauv) {
        if (!c.g) continue;
        for (const x of c.p) { const v = String(x.rv || '').split(',')[0].replace(/[^0-9]/g, ''); if (v !== '') await core.nicPut(c.g, x.kw, 'S', v); }
        await core.nicRestart(c.g);
      }
      store.set('carteLat', []); try { await core.jundo('carte-lat'); } catch {} return true;
    },
    async qosJeux(on) { // marque le trafic des jeux « prioritaire » (DSCP 46). Utile seulement si ta box en tient compte.
      if (simu.actif()) { simu.note('QoS jeux : ' + (on ? 'activé' : 'retiré')); return true; }
      if (!on) return (await core.qos('off')) !== null;
      return ((await core.qos('on', exes())) || 0) > 0;
    }
  });
  return M0;
};
