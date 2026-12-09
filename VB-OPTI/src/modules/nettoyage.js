// Nettoyage : fichiers temporaires + cache FiveM (dossiers précis uniquement)
const { ps } = require('./powershell');
const simu = require('./simu');
const core = require('./core');
// Liste des dossiers d'une catégorie, au format « %VAR% » pour le noyau natif (null = catégorie sans dossiers)
const liste = (k) => D[k] ? (D[k].match(/"([^"]+)"/g) || []).map(x => x.slice(1, -1).replace(/\$env:(\w+)/g, '%$1%')) : null;
const F = '$env:LOCALAPPDATA\\FiveM\\FiveM.app\\data';
const D = {
  temp: '"$env:TEMP","$env:WINDIR\\Temp"',
  fivem: `"${F}\\cache","${F}\\server-cache","${F}\\server-cache-priv"`,
};
Object.assign(D, { fivem_sc: `"${F}\\server-cache"`, fivem_scp: `"${F}\\server-cache-priv"`, fivem_c: `"${F}\\cache"` });
Object.assign(D, { navigateurs: '"$env:LOCALAPPDATA\\Google\\Chrome\\User Data\\Default\\Cache","$env:LOCALAPPDATA\\Microsoft\\Edge\\User Data\\Default\\Cache"', winupdate: '"$env:WINDIR\\SoftwareDistribution\\Download"' });
exports.scan = async (k) => {
  if (k === 'corbeille') return Number((await ps('$s=0;(New-Object -ComObject Shell.Application).NameSpace(0xA).Items()|%{$s+=$_.Size};[int64]$s')).out) || 0;
  if (!D[k]) return 0;
  { const n = await core.size(liste(k)); if (n !== null) return n; }
  const r = await ps(`$s=0;foreach($d in @(${D[k]})){if(Test-Path $d){$s+=(Get-ChildItem $d -Recurse -Force -EA SilentlyContinue|Measure-Object Length -Sum).Sum}};[int64]$s`);
  return Number(r.out) || 0;
};
const vider0 = async (k) => { if (k !== 'corbeille' && D[k]) { const n = await core.clean(liste(k)); if (n !== null) return; } return vider1(k); };
const vider1 = (k) => k === 'corbeille' ? ps('Clear-RecycleBin -Force -EA SilentlyContinue') : !D[k] ? Promise.resolve() : ps(`foreach($d in @(${D[k]})){if(Test-Path $d){Get-ChildItem $d -Force -EA SilentlyContinue|Remove-Item -Recurse -Force -EA SilentlyContinue}}`);
exports.ping = async () => { const nat = await require('./core').ping('1.1.1.1', 4, 2000); if (nat) return nat.length ? Math.round(nat.reduce((x, y) => x + y, 0) / nat.length) : null; return Number((await ps('(Test-Connection 1.1.1.1 -Count 4 | Measure-Object ResponseTime -Average).Average')).out) || null; };

exports.vider = (k) => simu.actif() ? (simu.note('nettoyage ' + k), Promise.resolve()) : vider0(k);

Object.assign(D, { shaders: '"$env:LOCALAPPDATA\\AMD\\DxCache","$env:LOCALAPPDATA\\D3DSCache","$env:LOCALAPPDATA\\NVIDIA\\DXCache"', dumps: '"$env:WINDIR\\Minidump","$env:WINDIR\\LiveKernelReports"' });
