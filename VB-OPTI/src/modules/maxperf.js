// Page « Performance max » : un seul bouton applique le maximum de performance et le minimum de latence, un seul bouton remet tout.
// Rien de nouveau n'est inventé ici : on appelle les mêmes fonctions que les autres pages (réglages Windows, graphismes, FPS Boost, Sans délai, réseau).
module.exports = ({ store, API, R }) => {
  const defauts = () => (R && R.defauts) || {};
  const graphChoix = () => API.grInfo().filter(g => g.edit && g.existe && g.presets.length).map(g => ({ nom: g.nom, preset: g.presets.some(p => p.k === 'lat') ? 'lat' : (g.presets.some(p => p.k === 'fps') ? 'fps' : null), n: 0 })).filter(g => g.preset);
  return {
    async maxPlan() {
      const win = await API.plan(), gr = [];
      for (const g of graphChoix()) { const p = API.grPlan({ jeu: g.nom, preset: g.preset }); gr.push({ nom: g.nom, preset: g.preset, n: p && p.chg ? p.chg.length : 0 }); }
      const f = API.fpsGet(), net = await API.reseauJeuEtat(), e = store.get('maxPerf') || null;
      return { win, gr, boost: !!f.actif, lat: !!f.lat, conc: !!f.conc, reseau: net, pro: !!API.proOk(), etat: e };
    },
    async maxAppliquer() {
      if (!API.proOk()) return { ok: false, t: 'Cette page demande l\'accès PRO +.' };
      const out = [], A = (t, ok, d) => out.push({ t, ok, d: d || '' });
      try { const r = await API.optimiser(); A('Réglages Windows (plan Ultime, mode jeu, priorité, minuteur, effets réduits)', !(r.echecs && r.echecs.length), r.n + ' réglage(s) changé(s)' + (r.echecs && r.echecs.length ? ' — échec : ' + r.echecs.join(', ') : '')); } catch (e) { A('Réglages Windows', false, String(e.message || e)); }
      try { const ok = await R.appliquer('souris', 'pose', 'manuel'); A('Souris précise (accélération coupée)', !!ok, ok ? 'appliqué' : 'refusé par Windows'); } catch (e) { A('Souris précise', false, String(e.message || e)); }
      const g = []; for (const x of graphChoix()) { const r = await API.grAppliquer({ jeu: x.nom, preset: x.preset }); g.push(x.nom); A('Graphismes ' + x.nom + ' (' + (x.preset === 'lat' ? 'latence minimale' : 'FPS max') + ')', !!r.ok, r.ok ? (r.n || 0) + ' réglage(s)' : r.t); }
      try { API.fpsSet({ actif: true, suivi: true, lat: true, freeze: true, conc: true }); A('FPS Boost + Sans délai + détection des micro-freezes + mode concentration', true, 'actifs dès le prochain jeu'); } catch (e) { A('FPS Boost', false, String(e.message || e)); }
      let net = false; try { net = await API.carteLatence(true); A('Carte réseau en faible latence', true, net ? 'appliqué (la connexion a coupé 2-3 s)' : 'déjà optimale ou non modifiable'); } catch (e) { A('Carte réseau', false, String(e.message || e)); }
      try { await API.qosJeux(true); A('Trafic des jeux prioritaire (QoS)', true, 'actif jusqu\'au redémarrage du PC'); } catch (e) { A('QoS', false, String(e.message || e)); }
      store.set('maxPerf', { date: Date.now(), graph: g, net });
      return { ok: true, out, redem: true };
    },
    async maxRestaurer() {
      const out = [], A = (t, ok, d) => out.push({ t, ok, d: d || '' }), e = store.get('maxPerf') || {};
      try { API.fpsSet({ actif: false, lat: false, conc: false, freeze: false }); A('FPS Boost, Sans délai, concentration', true, 'coupés'); } catch (x) { A('FPS Boost', false, String(x.message || x)); }
      try { await API.carteLatence(false); await API.qosJeux(false); A('Réseau (carte et priorité)', true, 'remis comme avant'); } catch (x) { A('Réseau', false, String(x.message || x)); }
      for (const nom of Object.keys(store.get('graph') || {})) { const r = await API.grRestaurer(nom); A('Graphismes ' + nom, !!r.ok, r.ok ? 'remis' : r.t); }
      try { const d = defauts(); let n = 0; for (const [k, v] of Object.entries(d)) { if (['nagle', 'transp', 'cpumin', 'hags'].includes(k)) continue; if (await R.appliquer(k, v, 'defauts')) n++; } A('Réglages Windows', true, n + ' remis par défaut'); } catch (x) { A('Réglages Windows', false, String(x.message || x)); }
      store.set('maxPerf', null);
      return { ok: true, out };
    }
  };
};
