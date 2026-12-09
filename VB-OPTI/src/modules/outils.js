// Outils de fiabilité : test réel des réglages, historique unique, installation du compteur FPS (PresentMon).
// Tout est local ; le téléchargement de PresentMon ne se fait que quand tu cliques.
const { app, net } = require('electron');
const fs = require('fs'), path = require('path');
const R = require('./reglages'), simu = require('./simu'), journal = require('./journal');

module.exports = ({ ps, store, API }) => {
  const EST_ADMIN = "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)";

  // ---------- Journal d'actions (DNS, démarrage) : sert à l'historique unique ----------
  const ORIG = {}, push = (txt, undo) => { const a = store.get('actions') || []; a.push({ t: Date.now(), txt, undo }); store.set('actions', a.slice(-100)); };
  const entoure = (nom, f) => { const o = API[nom]; if (!o) return; ORIG[nom] = o; API[nom] = async (a) => { const r = await o(a); try { if (r === true) f(a); } catch {} return r; }; };
  entoure('dnsSet', k => { if (k !== 'defaut') push('DNS changé (' + k + ')', { fn: 'dnsSet', arg: 'defaut' }); });
  entoure('demarrageSet', ({ h, n, on }) => push('Démarrage : ' + n + (on ? ' activé' : ' désactivé'), { fn: 'demarrageSet', arg: { h, n, on: !on } }));

  // ---------- Test réel : on change chaque réglage, on relit, puis on remet comme avant ----------
  const ALT = { power: c => c === 'ultime' ? 'equilibre' : 'ultime', gamemode: c => c === 'on' ? 'off' : 'on', dvr: c => c === 'on' ? 'off' : 'on', visual: c => c === 'perf' ? 'apparence' : 'perf', souris: c => c === 'pose' ? 'absent' : 'pose', nagle: c => c === 'pose' ? 'absent' : 'pose', cpumin: c => c === 'max' ? 'defaut' : 'max', hags: c => c === 'on' ? 'off' : 'on', ptherm: c => c === 'off' ? 'on' : 'off', prio: c => c === 'jeu' ? 'defaut' : 'jeu', transp: c => c === 'off' ? 'on' : 'off', timer: c => c === 'on' ? 'off' : 'on' };
  const chrono = async (nom, f, bon, info) => { const t = Date.now(); try { const r = await f(); const b = bon(r); return { nom, ok: b === null ? null : !!b, ms: Date.now() - t, info: info ? info(r) : '' }; } catch (e) { return { nom, ok: false, ms: Date.now() - t, info: String(e.message || e).slice(0, 100) }; } };

  // ---------- Ventilateurs et températures précises (LibreHardwareMonitor, téléchargé uniquement au clic) ----------
  const LHM = () => path.join(app.getPath('userData'), 'LibreHardwareMonitor'), esq = (s) => String(s).replace(/'/g, "''");
  const trouve = (d, nom) => { try { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { const r = trouve(p, nom); if (r) return r; } else if (f.name.toLowerCase() === nom.toLowerCase()) return p; } } catch {} return null; };
  const lhmDll = () => trouve(LHM(), 'LibreHardwareMonitorLib.dll');
  const lireCapteurs = async () => {
    const dll = lhmDll(); if (!dll) return null; const dir = path.dirname(dll);
    const r = await ps(`$d='${esq(dir)}';try{Add-Type -Path "$d\\HidSharp.dll" -EA SilentlyContinue}catch{};Add-Type -Path "$d\\LibreHardwareMonitorLib.dll";$c=New-Object LibreHardwareMonitor.Hardware.Computer;$c.IsCpuEnabled=$true;$c.IsMotherboardEnabled=$true;$c.IsGpuEnabled=$true;$c.IsControllerEnabled=$true;$c.Open();$o=@();function w($h){$h.Update();foreach($s in $h.Sensors){if(($s.SensorType -eq 'Fan' -or $s.SensorType -eq 'Temperature') -and $null -ne $s.Value){$script:o+=[pscustomobject]@{t=[string]$s.SensorType;n=($h.Name+' — '+$s.Name);v=[math]::Round($s.Value)}}};foreach($x in $h.SubHardware){w $x}};foreach($h in $c.Hardware){w $h};$c.Close();ConvertTo-Json -InputObject @($o) -Compress`);
    if (!r.ok) { journal.ecrire('Capteurs : ' + (r.err || '').slice(0, 200)); return []; }
    try { return JSON.parse(r.out || '[]'); } catch { return []; }
  };
  const ventAvant = API.ventilateurs;

  // ---------- FiveM : lancement sans mode administrateur (FiveM uniquement) ----------
  // Windows garde ce choix dans « AppCompatFlags\Layers » (case « Exécuter en tant qu'administrateur » des propriétés). On retire UNIQUEMENT cette case,
  // et seulement pour les programmes situés dans un dossier FiveM. Les autres applications et les réglages généraux de Windows ne sont pas touchés.
  const FIVEM_SCAN = "$o=@();foreach($h in 'HKCU:','HKLM:'){$k=$h+'\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers';if(Test-Path $k){$p=Get-ItemProperty $k;foreach($n in $p.PSObject.Properties.Name){if($n -match '\\\\FiveM[^\\\\]*\\\\' -and $n -match '\\.exe$' -and ([string]$p.$n) -match 'RUNASADMIN'){$o+=[pscustomobject]@{h=$h;n=$n;v=[string]$p.$n}}}}};ConvertTo-Json -InputObject @($o) -Compress";
  const fivemLire = async () => { const r = await ps(FIVEM_SCAN); try { const v = JSON.parse(r.out || '[]'); return Array.isArray(v) ? v : [v]; } catch { return []; } };
  const lk = (h) => h + '\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers';
  const FIVEM = {
    async fivemAdminEtat() { const l = await fivemLire(); return { admin: l.length > 0, n: l.length, sans: !!store.get('fivemSansAdmin') }; },
    async fivemAdminOff() {
      const l = await fivemLire(); store.set('fivemSansAdmin', true);
      if (!l.length) return true;
      const sv = store.get('fivemAdmin') || []; for (const x of l) if (!sv.some(y => y.h === x.h && y.n === x.n)) sv.push(x); store.set('fivemAdmin', sv);
      for (const x of l) { const nv = x.v.replace(/\s*RUNASADMIN/ig, '').trim(), esc = x.n.replace(/'/g, "''");
        await ps(nv === '' || nv === '~' ? `Remove-ItemProperty -Path '${lk(x.h)}' -Name '${esc}' -EA SilentlyContinue` : `Set-ItemProperty -Path '${lk(x.h)}' -Name '${esc}' -Value '${nv.replace(/'/g, "''")}'`); }
      const ok = (await fivemLire()).length === 0;
      if (ok) { push('FiveM : lancement en administrateur désactivé', { fn: 'fivemAdminRestaurer', arg: null }); journal.ecrire('FiveM : mode administrateur désactivé (' + l.length + ' programme(s))'); }
      return ok;
    },
    async fivemAdminRestaurer() { // remet la case comme avant (annulation)
      for (const x of store.get('fivemAdmin') || []) { const esc = x.n.replace(/'/g, "''"); await ps(`New-Item -Path '${lk(x.h)}' -Force|Out-Null;Set-ItemProperty -Path '${lk(x.h)}' -Name '${esc}' -Value '${x.v.replace(/'/g, "''")}'`); }
      store.set('fivemAdmin', []); store.set('fivemSansAdmin', false); return true;
    },
  };
  return { ...FIVEM,
    async ventEtat() { return { lib: !!lhmDll() }; },
    async ventilateurs() {
      const c = await lireCapteurs();
      if (c && c.length) { const f = c.filter(x => x.t === 'Fan').map(x => ({ n: x.n, s: x.v + ' tr/min', t: 'Fan', v: x.v })); const t = c.filter(x => x.t === 'Temperature').map(x => ({ n: x.n, s: x.v + ' °C', t: 'Temperature', v: x.v })); return [...f, ...t]; }
      return ventAvant ? ventAvant() : [];
    },
    async ventInstaller() {
      try {
        const r = await net.fetch('https://api.github.com/repos/LibreHardwareMonitor/LibreHardwareMonitor/releases/latest', { headers: { 'User-Agent': 'VB-OPTI', Accept: 'application/vnd.github+json' } });
        if (!r.ok) return { ok: false, t: 'GitHub ne répond pas (' + r.status + ').' };
        const j = await r.json(), Z = (j.assets || []).filter(x => /\.zip$/i.test(x.name) && /^LibreHardwareMonitor/i.test(x.name) && !/net(\d|core)|\.net\./i.test(x.name.replace(/net472/i, '')));
        const a = Z.find(x => /^LibreHardwareMonitor\.zip$/i.test(x.name)) || Z.find(x => /net472/i.test(x.name)) || Z[0];
        if (!a || !/^https:\/\/github\.com\//.test(a.browser_download_url)) return { ok: false, t: 'Aucun fichier compatible trouvé sur GitHub.' };
        const d = await net.fetch(a.browser_download_url); if (!d.ok) return { ok: false, t: 'Téléchargement refusé (' + d.status + ').' };
        const buf = Buffer.from(await d.arrayBuffer()); if (buf.length < 200000 || buf.slice(0, 2).toString() !== 'PK') return { ok: false, t: "Le fichier téléchargé n'est pas une archive valide." };
        const dir = LHM(); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
        const zip = path.join(dir, 'lhm.zip'); fs.writeFileSync(zip, buf);
        let ex = await require('./powershell').dezipper(zip, dir); if (!ex.ok) ex = await ps(`Expand-Archive -LiteralPath '${esq(zip)}' -DestinationPath '${esq(dir)}' -Force`); try { fs.unlinkSync(zip); } catch {}
        if (!ex.ok || !lhmDll()) return { ok: false, t: "Archive téléchargée mais illisible (LibreHardwareMonitorLib.dll introuvable)." };
        journal.ecrire('LibreHardwareMonitor installé : ' + a.name); return { ok: true, v: j.tag_name || '' };
      } catch (e) { journal.ecrire('LibreHardwareMonitor : ' + e.message); return { ok: false, t: 'Pas de connexion à Internet, ou GitHub est inaccessible.' }; }
    },

    // ---------- Historique unique ----------
    async histo() {
      const g = store.get('graph') || {};
      let win = store.get('hist') || [], perdu = false;
      // Historique perdu (réinstallation) : on montre ce qui est actuellement différent des valeurs par défaut de Windows
      if (!win.length) { try { const e = await R.etat(true); win = Object.keys(R.defauts).filter(k => e[k] !== undefined && e[k] !== R.defauts[k]).map(k => ({ t: null, k, avant: R.defauts[k], apres: e[k] })); perdu = win.length > 0; } catch {} }
      // Mode concentration resté bloqué alors qu'aucun jeu ne tourne : on remet les notifications tout de suite
      if (store.get('conc')) { try { const s = await API.suiviEtat(); if (!s.cur) await API.concStop(); } catch {} }
      return { perdu, win, graph: Object.entries(g).map(([jeu, x]) => ({ jeu, preset: x.preset, date: x.date, n: Object.keys(x.avant || {}).length })), actions: store.get('actions') || [], conc: !!store.get('conc') };
    },
    async annulerAction(i) {
      const a = store.get('actions') || [], x = a[i]; if (!x) return false;
      let ok = false; try { ok = (await (ORIG[x.undo.fn] || API[x.undo.fn])(x.undo.arg)) === true || ok; } catch {}
      if (ok) { a.splice(i, 1); store.set('actions', a); } return ok;
    },
    async toutRemettre() {
      const out = { win: 0, graph: [], actions: 0, echecs: [] };
      out.win = await R.restaurer();
      if (!out.win && !(store.get('hist') || []).length) { // aucun historique (réinstallation) : on remet les valeurs par défaut de Windows
        try { const e = await R.etat(true); for (const k of Object.keys(R.defauts)) if (e[k] !== undefined && e[k] !== R.defauts[k]) { await R.appliquer(k, R.defauts[k], 'defauts'); out.win++; } out.defauts = true; } catch (x) { journal.ecrire('Remise aux défauts : ' + x); }
      }
      if (store.get('conc')) { try { await API.concStop(); } catch {} }
      for (const x of Object.keys(store.get('graph') || {})) { const r = await API.grRestaurer(x); if (r.ok) out.graph.push(x); else out.echecs.push(x + ' : ' + r.t); }
      const a = [...(store.get('actions') || [])].reverse();
      for (let i = 0; i < a.length; i++) { let ok = false; try { const rr = await (ORIG[a[i].undo.fn] || API[a[i].undo.fn])(a[i].undo.arg); ok = rr === true || (a[i].undo.fn !== 'demarrageSet' && !!rr); } catch {} if (ok) out.actions++; else out.echecs.push(a[i].txt); }
      store.set('actions', []); journal.ecrire('Tout remis comme avant : ' + JSON.stringify(out)); return out;
    },

    // ---------- Compteur FPS (PresentMon) : téléchargement uniquement au clic ----------
    async pmInstaller() {
      try {
        const r = await net.fetch('https://api.github.com/repos/GameTechDev/PresentMon/releases/latest', { headers: { 'User-Agent': 'VB-OPTI', Accept: 'application/vnd.github+json' } });
        if (!r.ok) return { ok: false, t: 'GitHub ne répond pas (' + r.status + ').' };
        const j = await r.json(), A = (j.assets || []).filter(x => /\.exe$/i.test(x.name) && /^PresentMon/i.test(x.name) && !/service|install|setup|capture|app/i.test(x.name));
        const a = A.find(x => /x64/i.test(x.name)) || A[0];
        if (!a || !/^https:\/\/github\.com\//.test(a.browser_download_url)) return { ok: false, t: 'Aucun fichier PresentMon compatible trouvé sur GitHub.' };
        const d = await net.fetch(a.browser_download_url); if (!d.ok) return { ok: false, t: 'Téléchargement refusé (' + d.status + ').' };
        const buf = Buffer.from(await d.arrayBuffer());
        if (buf.length < 300000 || buf.slice(0, 2).toString() !== 'MZ') return { ok: false, t: "Le fichier téléchargé n'est pas un programme Windows valide." };
        const dir = path.join(app.getPath('userData'), 'PresentMon'); fs.mkdirSync(dir, { recursive: true });
        for (const f of fs.readdirSync(dir)) if (/^presentmon.*\.exe$/i.test(f)) { try { fs.unlinkSync(path.join(dir, f)); } catch {} }
        fs.writeFileSync(path.join(dir, a.name), buf); journal.ecrire('PresentMon installé : ' + a.name);
        return { ok: true, v: j.tag_name || '' };
      } catch (e) { journal.ecrire('PresentMon : ' + e.message); return { ok: false, t: 'Pas de connexion à Internet, ou GitHub est inaccessible.' }; }
    }
  };
};
