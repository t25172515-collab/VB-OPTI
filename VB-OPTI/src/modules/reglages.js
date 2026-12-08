// Lecture / écriture des réglages Windows + historique pour restauration.
// - Lecture GROUPÉE : un seul appel PowerShell lit tous les réglages (rapide), avec petit cache.
// - Après CHAQUE modification, la valeur est relue pour vérifier que Windows l'a vraiment prise.
// - La valeur d'origine exacte (GUID du plan, valeur du processeur, masque des effets, souris) est sauvegardée.
const { ps, pcfg } = require('./powershell');
const store = require('./stockage');
const simu = require('./simu');
const journal = require('./journal');

const core = require('./core');
const rg = async (p, n) => { const c = await core.regget(p, n); if (c !== null) return c === '' ? null : Number(c); const r = await ps(`(Get-ItemProperty -Path '${p}' -Name '${n}' -EA SilentlyContinue).'${n}'`); return r.out === '' ? null : Number(r.out); };
const rs = async (p, n, v) => { if (await core.regset(p, n, v)) return { ok: true, out: '', err: '' }; return rs0(p, n, v); };
const rs0 = (p, n, v) => ps(`New-Item -Path '${p}' -Force|Out-Null;Set-ItemProperty -Path '${p}' -Name '${n}' -Value ${v} -Type DWord`);
const GB = 'HKCU:\\Software\\Microsoft\\GameBar', GC = 'HKCU:\\System\\GameConfigStore',
  GD = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR',
  VF = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects',
  GDK = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers',
  MS = 'HKCU:\\Control Panel\\Mouse', DK = 'HKCU:\\Control Panel\\Desktop';
const IF = "'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'";
const ACTIF = `$a=Get-ItemProperty $p;if($a.DhcpIPAddress -or ($a.IPAddress -and $a.IPAddress -ne '0.0.0.0'))`;
const RE_GUID = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
const GUID = { 'a1841308-3541-4fab-bc81-f71556f20b4a': 'eco', '381b4222-f694-41f0-9685-ff5bb260df2e': 'equilibre', '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c': 'perf' };
const VIS = { 1: 'apparence', 2: 'perf', 3: 'perso', 0: 'auto' };
// Masques officiels de « Meilleures performances » / « Meilleure apparence » (effets visuels)
const MASK = { perf: '90,12,03,80,10,00,00,00', apparence: '9E,3E,07,80,12,00,00,00' };
// Réglages « simple valeur de registre » : bon = valeur qui optimise, labels = [état optimisé, état par défaut]
const RD = {
  ptherm: { p: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling', n: 'PowerThrottlingOff', bon: 1, oui: 'off', non: 'on', def: null },
  prio: { p: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl', n: 'Win32PrioritySeparation', bon: 38, oui: 'jeu', non: 'defaut', def: 2 },
  transp: { p: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', n: 'EnableTransparency', bon: 0, oui: 'off', non: 'on', def: 1 },
  timer: { p: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel', n: 'GlobalTimerResolutionRequests', bon: 1, oui: 'on', non: 'off', def: null } };
const defauts = { ptherm: 'on', prio: 'defaut', transp: 'on', timer: 'off', power: 'equilibre', gamemode: 'on', dvr: 'on', visual: 'auto', souris: 'absent', nagle: 'absent', cpumin: 'defaut', hags: 'auto' };

// ---------- Interprétation des valeurs brutes ----------
// Plan « Performances ultimes » : son nom change selon la langue de Windows (« Performances optimales » en français…)
// et la copie créée a un nouveau GUID → on reconnaît le plan par son nom OU par les GUID qu'on a créés.
const ULT0 = 'e9a42b02-d5df-448d-aa00-03f14749eb61', RE_ULT = /ultimate|ultime|optimale|optimal|ultra/i;
const ultGuids = () => [ULT0, ...(store.get('ultGuids') || [])];
const lirePlan = (txt) => { const g = ((txt || '').match(RE_GUID) || [''])[0].toLowerCase(); return { guid: g, val: RE_ULT.test(txt || '') || ultGuids().includes(g) ? 'ultime' : (GUID[g] || 'perso') }; };
const lireCpu = (txt) => { const m = (txt || '').match(/0x[0-9a-f]+/gi) || []; const n = m.length >= 2 ? parseInt(m[m.length - 2], 16) : null; return { n, val: n === 100 ? 'max' : 'defaut' }; };

// ---------- Lecture groupée (1 seul PowerShell) ----------
const mouseNat = async () => { const a = await core.regget(MS, 'MouseSpeed'); if (a === null) return null; const b = await core.regget(MS, 'MouseThreshold1'), c = await core.regget(MS, 'MouseThreshold2'); return [a, b === null ? '' : b, c === null ? '' : c].join('|'); };
const SCRIPT_LECTURE = [
  "$o=@{}", "function g($p,$n){(Get-ItemProperty -Path $p -Name $n -EA SilentlyContinue).$n}",
  "$o.plan=(powercfg /getactivescheme) -join ' '",
  `$o.gb=g '${GB}' 'AutoGameModeEnabled'`, `$o.gc=g '${GC}' 'GameDVR_Enabled'`, `$o.gd=g '${GD}' 'AppCaptureEnabled'`,
  `$o.vf=g '${VF}' 'VisualFXSetting'`, `$o.hags=g '${GDK}' 'HwSchMode'`,
  `$m=Get-ItemProperty '${MS}' -EA SilentlyContinue;$o.mouse=([string]$m.MouseSpeed+'|'+[string]$m.MouseThreshold1+'|'+[string]$m.MouseThreshold2)`,
  `$i=@(Get-ChildItem ${IF} -EA SilentlyContinue|%{Get-ItemProperty $_.PSPath}|?{$_.DhcpIPAddress -or ($_.IPAddress -and $_.IPAddress -ne '0.0.0.0')});$o.nagle=$(if($i.Count -eq 0){'False'}else{[string](@($i|?{$_.TcpAckFrequency -ne 1 -or $_.TCPNoDelay -ne 1}).Count -eq 0)})`,
  "$o.cpu=(powercfg /query SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN) -join ' '",
  ...Object.keys(RD).map(k => `$o.${k}=g '${RD[k].p}' '${RD[k].n}'`),
  "$o.nproc=@(Get-Process).Count", "$o|ConvertTo-Json -Compress",
].join(';');

// Lecture native : le registre passe par le noyau C++ (en parallèle), powercfg est lancé directement, un seul petit PowerShell reste pour la carte réseau.
const { execFile } = require('child_process');
const pc = (args) => new Promise(r => execFile('powercfg', args, { windowsHide: true, timeout: 10000 }, (e, o) => r(e ? '' : String(o).replace(/\s+/g, ' '))));
async function lireNatif() {
  const t = await core.regget(GB, 'AutoGameModeEnabled'); if (t === null) return null; // noyau indisponible : ancienne méthode
  const v = async (p, n) => { const c = await core.regget(p, n); return c === null || c === '' ? null : Number(c); };
  const sz = async (n) => { const c = await core.regget(MS, n); return c === null ? '' : c; };
  const keys = Object.keys(RD);
  const [plan, cpu, gc, gd, vf, hags, ms, ms1, ms2, nagle, procs, ...rd] = await Promise.all([
    pc(['/getactivescheme']), pc(['/query', 'SCHEME_CURRENT', 'SUB_PROCESSOR', 'PROCTHROTTLEMIN']),
    v(GC, 'GameDVR_Enabled'), v(GD, 'AppCaptureEnabled'), v(VF, 'VisualFXSetting'), v(GDK, 'HwSchMode'),
    sz('MouseSpeed'), sz('MouseThreshold1'), sz('MouseThreshold2'),
    core.nagle('get').then(async r => r !== null ? String(r) : (await ps(`$i=@(Get-ChildItem ${IF} -EA SilentlyContinue|%{Get-ItemProperty $_.PSPath}|?{$_.DhcpIPAddress -or ($_.IPAddress -and $_.IPAddress -ne '0.0.0.0')});if($i.Count -eq 0){'False'}else{[string](@($i|?{$_.TcpAckFrequency -ne 1 -or $_.TCPNoDelay -ne 1}).Count -eq 0)}`)).out.trim()),
    core.procs(), ...keys.map(k => v(RD[k].p, RD[k].n)),
  ]);
  if (!plan) return null;
  const o = { plan, gb: t === '' ? null : Number(t), gc, gd, vf, hags, mouse: ms + '|' + ms1 + '|' + ms2, nagle, cpu, nproc: procs ? procs.length : 0 };
  keys.forEach((k, i) => { o[k] = rd[i]; });
  return o;
}

let cache = null, cacheT = 0, enCours = null;
const invalider = () => { cache = null; cacheT = 0; };
exports.invalider = invalider;
async function lireTout(force) {
  if (!force && cache && Date.now() - cacheT < 45000) return cache;
  if (enCours) return enCours;
  enCours = (async () => {
    try {
      let o = null, r = { out: '', err: '' };
      try { o = await lireNatif(); } catch { o = null; }
      if (!o) { r = await ps(SCRIPT_LECTURE); try { o = JSON.parse(r.out); } catch {} }
      if (!o) throw new Error('lecture groupée impossible : ' + (r.err || r.out).slice(0, 120));
      const e = {
        power: lirePlan(o.plan).val,
        gamemode: Number(o.gb) === 0 && o.gb !== null && o.gb !== undefined ? 'off' : 'on',
        dvr: ((o.gc !== null && o.gc !== undefined && Number(o.gc) === 0) || (o.gd !== null && o.gd !== undefined && Number(o.gd) === 0)) ? 'off' : 'on',
        visual: VIS[o.vf == null ? 0 : Number(o.vf)] || 'auto',
        souris: o.mouse === '0|0|0' ? 'pose' : 'absent',
        nagle: o.nagle === 'True' ? 'pose' : 'absent',
        cpumin: lireCpu(o.cpu).val,
        ...Object.fromEntries(Object.keys(RD).map(k => [k, o[k] != null && Number(o[k]) === RD[k].bon ? RD[k].oui : RD[k].non])),
        hags: Number(o.hags) === 2 && o.hags != null ? 'on' : Number(o.hags) === 1 && o.hags != null ? 'off' : 'auto',
      };
      cache = { e, nproc: Number(o.nproc) || 0 }; cacheT = Date.now(); return cache;
    } finally { enCours = null; }
  })();
  return enCours;
}
exports.etatComplet = lireTout;
exports.etat = async (force) => (await lireTout(force)).e;
exports.lire = async (k) => (await lireTout(false)).e[k];

// ---------- Lectures unitaires (vérification et sauvegarde des valeurs d'origine) ----------
const G = {
  async power() { return lirePlan((await pcfg('/getactivescheme')).out).val; },
  async gamemode() { const v = await rg(GB, 'AutoGameModeEnabled'); return v === 0 ? 'off' : 'on'; },
  async dvr() { const a = await rg(GC, 'GameDVR_Enabled'), b = await rg(GD, 'AppCaptureEnabled'); return a === 0 || b === 0 ? 'off' : 'on'; },
  async visual() { const v = await rg(VF, 'VisualFXSetting'); return VIS[v == null ? 0 : v] || 'auto'; },
  async souris() { const n = await mouseNat(); const o = n !== null ? n : (await ps(`$p=Get-ItemProperty '${MS}';($p.MouseSpeed,$p.MouseThreshold1,$p.MouseThreshold2) -join '|'`)).out; return o === '0|0|0' ? 'pose' : 'absent'; },
  async nagle() { const n = await core.nagle('get'); if (n !== null) return n === 'True' ? 'pose' : 'absent'; const r = await ps(`$i=@(Get-ChildItem ${IF}|%{Get-ItemProperty $_.PSPath}|?{$_.DhcpIPAddress -or ($_.IPAddress -and $_.IPAddress -ne '0.0.0.0')});if($i.Count -eq 0){'False'}else{[string](@($i|?{$_.TcpAckFrequency -ne 1 -or $_.TCPNoDelay -ne 1}).Count -eq 0)}`); return r.out === 'True' ? 'pose' : 'absent'; },
  async cpumin() { return lireCpu((await pcfg('/query SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN')).out).val; },
  async hags() { const v = await rg(GDK, 'HwSchMode'); return v === 2 ? 'on' : v === 1 ? 'off' : 'auto'; },
};
for (const k of Object.keys(RD)) G[k] = async () => { const v = await rg(RD[k].p, RD[k].n); return v === RD[k].bon ? RD[k].oui : RD[k].non; };
// Valeur brute d'origine, pour restaurer EXACTEMENT ce que l'utilisateur avait
const RAW = {
  async power() { return lirePlan((await pcfg('/getactivescheme')).out).guid || null; },
  async cpumin() { return lireCpu((await pcfg('/query SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN')).out).n; },
  async souris() { const n = await mouseNat(); const o = n !== null ? n : (await ps(`$p=Get-ItemProperty '${MS}';($p.MouseSpeed,$p.MouseThreshold1,$p.MouseThreshold2) -join '|'`)).out; return /^\d+\|\d+\|\d+$/.test(o) ? o : null; },
  async visual() { const n = await core.reggetbin(DK, 'UserPreferencesMask'); const o = n !== null ? n : (await ps(`$m=(Get-ItemProperty '${DK}' -EA SilentlyContinue).UserPreferencesMask;if($m){($m|%{'{0:X2}' -f $_}) -join ','}`)).out; return /^([0-9A-F]{2},)+[0-9A-F]{2}$/.test(o) ? o : null; },
};

for (const k of Object.keys(RD)) RAW[k] = () => rg(RD[k].p, RD[k].n);
// ---------- Écritures ----------
// Souris : on écrit dans le registre ET on prévient Windows (SystemParametersInfo) pour un effet immédiat
const spiSouris = (t1, t2, acc) => ps(`Add-Type -Namespace VB -Name Spi -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll",SetLastError=true)] public static extern bool SystemParametersInfo(uint a,uint b,int[] c,uint d);';[VB.Spi]::SystemParametersInfo(4,0,[int[]]@(${t1},${t2},${acc}),3)`);
const S = {
  async cpumin(v, raw) {
    const n = v === 'max' ? 100 : (Number.isInteger(raw) && raw >= 0 && raw < 100 ? raw : 5);
    { const a = await pcfg(`/setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN ${n}`); if (!a.ok) return a; return pcfg('/setactive SCHEME_CURRENT'); }
  },
  hags: async (v) => v === 'auto' ? ((await core.regdel(GDK, 'HwSchMode')) ? { ok: true, out: '', err: '' } : ps(`Remove-ItemProperty -Path '${GDK}' -Name HwSchMode -EA SilentlyContinue`)) : rs(GDK, 'HwSchMode', v === 'on' ? 2 : 1),
  async souris(v, raw) {
    const a = v === 'pose' ? ['0', '0', '0'] : (typeof raw === 'string' && /^\d+\|\d+\|\d+$/.test(raw) && raw !== '0|0|0' ? raw.split('|') : ['1', '6', '10']);
    const nat = (await core.regsetsz(MS, 'MouseSpeed', a[0])) && (await core.regsetsz(MS, 'MouseThreshold1', a[1])) && (await core.regsetsz(MS, 'MouseThreshold2', a[2]));
    if (!nat) await ps(`$k='${MS}';Set-ItemProperty $k MouseSpeed '${a[0]}';Set-ItemProperty $k MouseThreshold1 '${a[1]}';Set-ItemProperty $k MouseThreshold2 '${a[2]}'`);
    // SPI_SETMOUSE : {seuil1, seuil2, accélération}
    if (await core.spi(Number(a[1]), Number(a[2]), Number(a[0]))) return { ok: true, out: '', err: '' };
    return spiSouris(Number(a[1]), Number(a[2]), Number(a[0]));
  },
  nagle: async (v) => { if (await core.nagle(v === 'pose' ? 'on' : 'off')) return { ok: true, out: '', err: '' }; return v === 'pose'
    ? ps(`Get-ChildItem ${IF}|%{$p=$_.PSPath;${ACTIF}{Set-ItemProperty $p -Name TcpAckFrequency -Value 1 -Type DWord;Set-ItemProperty $p -Name TCPNoDelay -Value 1 -Type DWord}}`)
    : ps(`Get-ChildItem ${IF}|%{Remove-ItemProperty $_.PSPath -Name TcpAckFrequency,TCPNoDelay -EA SilentlyContinue}`); },
  async power(v, raw) {
    if (raw && RE_GUID.test(raw)) { const r = await pcfg(`/setactive ${raw}`); if (r.ok) return r; }
    if (v === 'ultime') {
      const l = await pcfg('/list');
      let g = (l.out.split('\n').find(x => { const m = x.match(RE_GUID); return m && (RE_ULT.test(x) || ultGuids().includes(m[0].toLowerCase())); }) || '').match(RE_GUID);
      if (!g) { const d = await pcfg(`-duplicatescheme ${ULT0}`); g = d.out.match(RE_GUID); if (g) store.set('ultGuids', [...(store.get('ultGuids') || []), g[0].toLowerCase()]); }
      if (!g) { journal.ecrire('Plan ultime indisponible sur ce PC : plan Performances élevées utilisé'); return pcfg('/setactive SCHEME_MIN'); }
      return pcfg(`/setactive ${g[0]}`);
    }
    return pcfg(`/setactive ${{ eco: 'SCHEME_MAX', equilibre: 'SCHEME_BALANCED', perf: 'SCHEME_MIN' }[v] || 'SCHEME_BALANCED'}`);
  },
  gamemode: (v) => rs(GB, 'AutoGameModeEnabled', v === 'on' ? 1 : 0),
  async dvr(v) { const n = v === 'on' ? 1 : 0; await rs(GC, 'GameDVR_Enabled', n); return rs(GD, 'AppCaptureEnabled', n); },
  // Effets visuels : le choix + le masque réel des effets (appliqué complètement à la prochaine ouverture de session)
  async visual(v, raw) {
    await rs(VF, 'VisualFXSetting', { apparence: 1, perf: 2, perso: 3, auto: 0 }[v]);
    const mask = MASK[v] || (typeof raw === 'string' ? raw : null);
    if (mask && /^([0-9A-Fa-f]{2},)+[0-9A-Fa-f]{2}$/.test(mask)) {
      const anim = v === 'perf' ? 0 : v === 'apparence' ? 1 : null;
      if (!(await core.regsetbin(DK, 'UserPreferencesMask', mask.toUpperCase()))) await ps(`Set-ItemProperty -Path '${DK}' -Name UserPreferencesMask -Type Binary -Value ([byte[]](${mask.split(',').map(x => '0x' + x).join(',')}))`);
      if (anim !== null && !(await core.regsetsz('HKCU:\\Control Panel\\Desktop\\WindowMetrics', 'MinAnimate', String(anim)))) await ps(`New-Item 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' -Force|Out-Null;Set-ItemProperty 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' -Name MinAnimate -Value '${anim}'`);
    }
    return { ok: true };
  },
};
for (const k of Object.keys(RD)) S[k] = async (v, raw) => { const d = RD[k];
  if (v === d.oui) return rs(d.p, d.n, d.bon);
  const o = Number.isInteger(raw) && raw !== d.bon ? raw : d.def;
  return o === null ? ((await core.regdel(d.p, d.n)) ? { ok: true, out: '', err: '' } : ps(`Remove-ItemProperty -Path '${d.p}' -Name '${d.n}' -EA SilentlyContinue`)) : rs(d.p, d.n, o); };
exports.defauts = defauts;

// Applique un réglage : sauvegarde l'original, écrit, RELIT pour vérifier. Renvoie true seulement si Windows l'a pris.
exports.appliquer = async (k, v, src = 'manuel') => {
  if (!S[k] || !G[k]) return false;
  const avant = await G[k]();
  if (avant === v) return true;
  if (simu.actif()) { simu.note(`${k} : ${avant} → ${v}`); return true; }
  let raw = null; try { if (RAW[k]) raw = await RAW[k](); } catch {}
  try { await S[k](v); } catch (e) { journal.ecrire(`Réglage ${k} : erreur ${e}`); invalider(); return false; }
  invalider();
  const apres = await G[k]();
  if (apres !== v) { journal.ecrire(`Réglage ${k} : demandé ${v}, lu ${apres} (non pris en compte)`); if (apres !== avant) { /* changement partiel : on garde la trace pour pouvoir restaurer */ } else return false; }
  const h = store.get('hist') || []; h.push({ t: Date.now(), k, avant, apres, raw, src }); store.set('hist', h);
  return apres === v;
};
// Annule toutes les modifications dans l'ordre inverse, avec les valeurs exactes d'origine
exports.restaurer = async () => {
  const h = store.get('hist') || []; let n = 0;
  for (const x of [...h].reverse()) {
    try { await S[x.k](x.avant === 'perso' ? defauts[x.k] : x.avant, x.raw); n++; } catch (e) { journal.ecrire(`Restauration ${x.k} : ${e}`); }
  }
  invalider(); store.set('hist', []); return n;
};

// Annule seulement les modifications faites APRÈS les n premières entrées de l'historique (utilisé par le test « Vérifier que tout marche »)
exports.restaurerDepuis = async (n) => {
  const h = store.get('hist') || [];
  for (const x of [...h.slice(n)].reverse()) { try { await S[x.k](x.avant === 'perso' ? defauts[x.k] : x.avant, x.raw); } catch (e) { journal.ecrire(`Restauration ${x.k} : ${e}`); } }
  invalider(); store.set('hist', h.slice(0, n));
};
