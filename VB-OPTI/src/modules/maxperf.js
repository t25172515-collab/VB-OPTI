// Page « Performance max » : un seul bouton applique le maximum de performance et le minimum de latence, un seul bouton remet tout.
// Rien de nouveau n'est inventé ici : on appelle les mêmes fonctions que les autres pages (réglages Windows, graphismes, FPS Boost, Sans délai, réseau).
const core = require('./core');
module.exports = ({ store, API, R, ps }) => {
  const DXK = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
  // « Optimisations pour les jeux en fenêtré » de Windows 11 : le jeu en plein écran fenêtré passe en affichage direct (moins de délai). Valeur d'origine gardée.
  async function dxFenetre(on) {
    if (on) {
      const rv = await core.regget(DXK, 'DirectXUserGlobalSettings');
      const r = rv !== null ? { out: rv === '' ? 'NONE' : rv } : await ps(`$k='${DXK}';if(-not(Test-Path $k)){New-Item $k -Force|Out-Null};$v=(Get-ItemProperty $k -Name DirectXUserGlobalSettings -EA SilentlyContinue).DirectXUserGlobalSettings;if($null -eq $v){'NONE'}else{$v}`);
      const av = (r.out || '').trim(); if (!store.get('dxAvant')) store.set('dxAvant', av || 'NONE');
      if (/SwapEffectUpgradeEnable=1/i.test(av)) return true;
      const nv = (av && av !== 'NONE' ? av.replace(/SwapEffectUpgradeEnable=\d;?/i, '').replace(/;?$/, ';') : '') + 'SwapEffectUpgradeEnable=1;';
      if (!(await core.regsetsz(DXK, 'DirectXUserGlobalSettings', nv.replace(/'/g, '')))) await ps(`Set-ItemProperty '${DXK}' -Name DirectXUserGlobalSettings -Value '${nv.replace(/'/g, '')}' -EA Stop`); return true;
    }
    const av = store.get('dxAvant'); if (!av) return false;
    if (av === 'NONE') { if (!(await core.regdel(DXK, 'DirectXUserGlobalSettings'))) await ps(`Remove-ItemProperty '${DXK}' -Name DirectXUserGlobalSettings -EA SilentlyContinue`); }
    else if (!(await core.regsetsz(DXK, 'DirectXUserGlobalSettings', String(av).replace(/'/g, '')))) await ps(`Set-ItemProperty '${DXK}' -Name DirectXUserGlobalSettings -Value '${String(av).replace(/'/g, '')}' -EA SilentlyContinue`);
    store.set('dxAvant', null); return true;
  }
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
      try { const r = await API.optimiser(); A('Réglages Windows (plan Ultime, mode jeu, priorité, effets réduits)', !(r.echecs && r.echecs.length), r.n + ' réglage(s) changé(s)' + (r.echecs && r.echecs.length ? ' — échec : ' + r.echecs.join(', ') : '')); } catch (e) { A('Réglages Windows', false, String(e.message || e)); }
      try { const ok = await R.appliquer('souris', 'pose', 'manuel'); A('Souris précise (accélération coupée)', !!ok, ok ? 'appliqué' : 'refusé par Windows'); } catch (e) { A('Souris précise', false, String(e.message || e)); }
      const g = []; for (const x of graphChoix()) { const r = await API.grAppliquer({ jeu: x.nom, preset: x.preset }); g.push(x.nom); A('Graphismes ' + x.nom + ' (' + (x.preset === 'lat' ? 'latence minimale' : 'FPS max') + ')', !!r.ok, r.ok ? (r.n || 0) + ' réglage(s)' : r.t); }
      try { API.fpsSet({ actif: true, suivi: true, lat: true, freeze: true, conc: true }); A('FPS Boost + Sans délai + détection des micro-freezes + mode concentration', true, 'actifs dès le prochain jeu'); } catch (e) { A('FPS Boost', false, String(e.message || e)); }
      let net = false; // carte réseau (modération d'interruptions, LSO) et QoS DSCP : retirés du « maximum » (gain non prouvé) ; la carte réseau reste réglable à la main sur la page Réseau
      try { await dxFenetre(true); A('Affichage direct des jeux en fenêtré (Windows 11)', true, 'appliqué'); } catch (e) { A('Affichage direct en fenêtré', false, String(e.message || e)); }
      store.set('maxPerf', { date: Date.now(), graph: g, net });
      return { ok: true, out, redem: true };
    },
    async maxRestaurer() {
      const out = [], A = (t, ok, d) => out.push({ t, ok, d: d || '' }), e = store.get('maxPerf') || {};
      try { API.fpsSet({ actif: false, lat: false, conc: false, freeze: false }); A('FPS Boost, Sans délai, concentration', true, 'coupés'); } catch (x) { A('FPS Boost', false, String(x.message || x)); }
      try { await API.carteLatence(false); await API.qosJeux(false); A('Réseau (carte et priorité)', true, 'remis comme avant'); } catch (x) { A('Réseau', false, String(x.message || x)); }
      for (const nom of Object.keys(store.get('graph') || {})) { const r = await API.grRestaurer(nom); A('Graphismes ' + nom, !!r.ok, r.ok ? 'remis' : r.t); }
      try { const d = defauts(); let n = 0; for (const [k, v] of Object.entries(d)) { if (['nagle', 'transp', 'cpumin', 'hags'].includes(k)) continue; if (await R.appliquer(k, v, 'defauts')) n++; } A('Réglages Windows', true, n + ' remis par défaut'); } catch (x) { A('Réglages Windows', false, String(x.message || x)); }
      try { await dxFenetre(false); A('Affichage direct en fenêtré', true, 'remis comme avant'); } catch {}
      store.set('maxPerf', null);
      return { ok: true, out };
    }
  };
};
