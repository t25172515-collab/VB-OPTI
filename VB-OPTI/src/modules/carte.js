// Carte réseau : repère l'économie d'énergie qui fait décrocher certaines cartes (Realtek surtout) et la désactive sur demande.
// Tout est réversible : les anciennes valeurs sont gardées ici et « Remettre comme avant » les restaure.
const simu = require('./simu');
module.exports = ({ ps, store, API, GAMES }) => {
  const Q = (s) => String(s).replace(/'/g, "''");
  const CLS = "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e972-e325-11ce-bfc1-08002be10318}";
  const J = async (cmd) => { const r = await ps(cmd); if (!r.out) return []; try { const v = JSON.parse(r.out); return Array.isArray(v) ? v : [v]; } catch { return []; } };
  const lire = () => J(`Get-NetAdapter -Physical -EA 0|Where-Object Status -eq 'Up'|ForEach-Object{$n=$_.Name;$g=$_.InterfaceGuid;
    $k=Get-ChildItem '${CLS}' -EA 0|Where-Object{(Get-ItemProperty $_.PSPath -EA 0).NetCfgInstanceId -eq $g}|Select-Object -First 1;
    $pc=$null;if($k){$pc=(Get-ItemProperty $k.PSPath -EA 0).PnPCapabilities};
    $adv=@(Get-NetAdapterAdvancedProperty -Name $n -EA 0|Where-Object{$_.DisplayName -match 'Energy|Green|conomie|Power Saving|EEE'}|ForEach-Object{[pscustomobject]@{p=$_.DisplayName;kw=$_.RegistryKeyword;v=[string]$_.DisplayValue;rv=[string]($_.RegistryValue -join ',')}});
    [pscustomobject]@{n=$n;d=$_.InterfaceDescription;pc=$pc;adv=$adv}}|ConvertTo-Json -Compress -Depth 4`);
  const eteint = (v) => /^(disabled|d[ée]sactiv|off|non|0)/i.test(String(v || '').trim());
  const M0 = {
    async carteEtat() {
      const l = await lire(), pb = [];
      for (const c of l) {
        const adv = Array.isArray(c.adv) ? c.adv : (c.adv ? [c.adv] : []);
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
        const adv = (Array.isArray(c.adv) ? c.adv : (c.adv ? [c.adv] : [])).filter(a => !eteint(a.v) && a.kw);
        const eco = c.pc == null || (Number(c.pc) & 16) === 0;
        if (!eco && !adv.length) continue;
        if (!sauv.find(s => s.n === c.n)) sauv.push({ n: c.n, pc: c.pc == null ? null : Number(c.pc), adv: adv.map(a => ({ kw: a.kw, rv: a.rv })) });
        let cmd = '';
        if (eco) cmd += `$g=(Get-NetAdapter -Name '${Q(c.n)}').InterfaceGuid;$k=Get-ChildItem '${CLS}'|Where-Object{(Get-ItemProperty $_.PSPath -EA 0).NetCfgInstanceId -eq $g}|Select-Object -First 1;if($k){Set-ItemProperty $k.PSPath -Name PnPCapabilities -Value 24 -Type DWord};`;
        for (const a of adv) cmd += `Set-NetAdapterAdvancedProperty -Name '${Q(c.n)}' -RegistryKeyword '${Q(a.kw)}' -RegistryValue 0 -EA SilentlyContinue;`;
        cmd += `Restart-NetAdapter -Name '${Q(c.n)}' -EA SilentlyContinue`;
        const r = await ps(cmd); if (r.ok) n++;
      }
      store.set('carteSauv', sauv);
      return n > 0;
    },
    async carteRestaurer() {
      const sauv = store.get('carteSauv') || [];
      if (!sauv.length) return false;
      if (simu.actif()) { simu.note('Carte réseau : réglages remis comme avant'); store.set('carteSauv', []); return true; }
      for (const s of sauv) {
        let cmd = `$g=(Get-NetAdapter -Name '${Q(s.n)}' -EA 0).InterfaceGuid;$k=Get-ChildItem '${CLS}'|Where-Object{(Get-ItemProperty $_.PSPath -EA 0).NetCfgInstanceId -eq $g}|Select-Object -First 1;if($k){`;
        cmd += s.pc == null ? `Remove-ItemProperty $k.PSPath -Name PnPCapabilities -EA SilentlyContinue` : `Set-ItemProperty $k.PSPath -Name PnPCapabilities -Value ${Number(s.pc) | 0} -Type DWord`;
        cmd += '};';
        for (const a of s.adv || []) { const v = String(a.rv || '').split(',')[0].replace(/[^0-9]/g, ''); if (v !== '') cmd += `Set-NetAdapterAdvancedProperty -Name '${Q(s.n)}' -RegistryKeyword '${Q(a.kw)}' -RegistryValue ${v} -EA SilentlyContinue;`; }
        cmd += `Restart-NetAdapter -Name '${Q(s.n)}' -EA SilentlyContinue`;
        await ps(cmd);
      }
      store.set('carteSauv', []);
      return true;
    }
  };

  // ---------- Latence en jeu (UDP) : modération des interruptions + contrôle de flux coupés, priorité réseau (QoS) des jeux ----------
  const LATK = ['*InterruptModeration', '*FlowControl', '*LsoV2IPv4', '*LsoV2IPv6'];
  const exes = () => [...new Set((GAMES || []).flatMap(g => String(g.proc || '').split('|')).filter(x => /^[\w.-]+$/.test(x) && !x.includes('*')).map(x => x.replace(/\.exe$/i, '') + '.exe'))];
  Object.assign(M0, {
    async reseauJeuEtat() {
      const q = await ps("(Get-NetQosPolicy -PolicyStore ActiveStore -EA SilentlyContinue|Where-Object Name -like 'VB OPTI*'|Measure-Object).Count");
      return { lat: !!(store.get('carteLat') || []).length, qos: Number(q.out) > 0, jeux: exes().length };
    },
    async carteLatence(on) {
      if (simu.actif()) { simu.note('Latence réseau : ' + (on ? 'activée' : 'remise')); return true; }
      if (on) {
        const l = await J(`Get-NetAdapter -Physical -EA 0|Where-Object Status -eq 'Up'|ForEach-Object{$n=$_.Name;[pscustomobject]@{n=$n;p=@(Get-NetAdapterAdvancedProperty -Name $n -EA 0|Where-Object{@('*InterruptModeration','*FlowControl','*LsoV2IPv4','*LsoV2IPv6') -contains $_.RegistryKeyword}|ForEach-Object{[pscustomobject]@{kw=$_.RegistryKeyword;rv=[string]($_.RegistryValue -join ',')}})}}|ConvertTo-Json -Compress -Depth 4`);
        const sauv = store.get('carteLat') || []; let n = 0;
        for (const c of l) {
          const p = (Array.isArray(c.p) ? c.p : (c.p ? [c.p] : [])).filter(x => LATK.includes(x.kw) && String(x.rv) !== '0'); if (!p.length) continue;
          if (!sauv.find(x => x.n === c.n)) sauv.push({ n: c.n, p: p.map(x => ({ kw: x.kw, rv: x.rv })) });
          const cmd = p.map(x => `Set-NetAdapterAdvancedProperty -Name '${Q(c.n)}' -RegistryKeyword '${Q(x.kw)}' -RegistryValue 0 -EA SilentlyContinue`).join(';') + `;Restart-NetAdapter -Name '${Q(c.n)}' -EA SilentlyContinue`;
          if ((await ps(cmd)).ok) n++;
        }
        store.set('carteLat', sauv); return n > 0;
      }
      const sauv = store.get('carteLat') || []; if (!sauv.length) return false;
      for (const c of sauv) {
        const cmd = c.p.map(x => { const v = String(x.rv || '').split(',')[0].replace(/[^0-9]/g, ''); return v === '' ? '' : `Set-NetAdapterAdvancedProperty -Name '${Q(c.n)}' -RegistryKeyword '${Q(x.kw)}' -RegistryValue ${v} -EA SilentlyContinue`; }).filter(Boolean).join(';');
        await ps((cmd ? cmd + ';' : '') + `Restart-NetAdapter -Name '${Q(c.n)}' -EA SilentlyContinue`);
      }
      store.set('carteLat', []); return true;
    },
    async qosJeux(on) { // marque le trafic des jeux « prioritaire » (DSCP 46). Utile seulement si ta box en tient compte.
      if (simu.actif()) { simu.note('QoS jeux : ' + (on ? 'activé' : 'retiré')); return true; }
      await ps("Get-NetQosPolicy -PolicyStore ActiveStore -EA SilentlyContinue|Where-Object Name -like 'VB OPTI*'|ForEach-Object{Remove-NetQosPolicy -Name $_.Name -PolicyStore ActiveStore -Confirm:$false -EA SilentlyContinue}");
      if (!on) return true;
      for (const e of exes()) await ps(`New-NetQosPolicy -Name 'VB OPTI ${Q(e)}' -AppPathNameMatchCondition '${Q(e)}' -DSCPAction 46 -PolicyStore ActiveStore -EA SilentlyContinue|Out-Null`);
      return true;
    }
  });
  return M0;
};
