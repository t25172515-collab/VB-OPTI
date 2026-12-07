// Modules supplémentaires : démarrage, processus, FPS boost/profils, parties, réseau, disque, désinstalleur, diagnostic...
const { exec } = require('child_process');
const os = require('os');
const fs = require('fs'), { spawn, execFile } = require('child_process');
const simu = require('./simu'), journal = require('./journal'), core = require('./core');
let electronApp = null; try { electronApp = require('electron').app; } catch {}
const MC = { v: null, p: null }, MAT = { t: 0, v: null }, BD = { t: 0, v: null, p: null };
module.exports = ({ ps, si, store, R, GAMES, API, shell, dialog, getWin, notify }) => {
  const esc = (s) => String(s).replace(/'/g, "''");
  const J = async (cmd) => { const r = await ps(cmd); if (!r.out) return []; try { const v = JSON.parse(r.out); return Array.isArray(v) ? v : [v]; } catch { return []; } };
  const APPS = ['chrome', 'msedge', 'firefox', 'opera', 'brave', 'Spotify', 'OneDrive', 'ms-teams', 'Teams', 'EpicGamesLauncher', 'Discord', 'Skype', 'Dropbox', 'GoogleDriveFS'];
  const DNS = { cloudflare: ['1.1.1.1', '1.0.0.1'], google: ['8.8.8.8', '8.8.4.4'], quad9: ['9.9.9.9', '149.112.112.112'] };
  const DIRS = { 'Téléchargements': '$env:USERPROFILE\\Downloads', Documents: '$env:USERPROFILE\\Documents', Bureau: '$env:USERPROFILE\\Desktop', 'Vidéos': '$env:USERPROFILE\\Videos', Images: '$env:USERPROFILE\\Pictures', 'AppData Local': '$env:LOCALAPPDATA', Temp: '$env:TEMP' };
  const progs = () => J(`$k='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';Get-ItemProperty $k -EA SilentlyContinue|Where-Object{$_.DisplayName -and $_.UninstallString -and -not $_.SystemComponent}|Sort-Object DisplayName -Unique|ForEach-Object{[pscustomobject]@{n=$_.DisplayName;e=[string]$_.Publisher;mb=[int]($_.EstimatedSize/1024);u=$_.UninstallString}}|ConvertTo-Json -Compress`);
  const demLst = () => J(`$o=@();foreach($h in 'HKCU','HKLM'){$r=$h+':\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';$a=$h+':\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';if(Test-Path $r){$p=Get-ItemProperty $r;$ap=Get-ItemProperty $a -EA SilentlyContinue;foreach($n in ($p.PSObject.Properties|Where-Object{$_.Name -notmatch '^PS'}).Name){$v=$ap.$n;$o+=[pscustomobject]@{h=$h;n=$n;on=-not($v -and ($v[0] -band 1) -eq 1)}}}};$o|ConvertTo-Json -Compress`);

  // --- Configuration (cases à cocher = actions automatiques désactivées par défaut)
  let CFG = null;
  const FL = () => CFG || (CFG = Object.assign({ actif: false, suivi: false, freeze: false, lat: false, conc: false, alerte: false, stream: false, gouv: true, seuil: 85, ferme: [], profils: {} }, store.get('fps') || {}));
  const freezes = []; let last = Date.now();
  let stallProc = null, stallEnCours = false;
  // Détection des micro-blocages : le noyau natif (fil très prioritaire) repère tout blocage du PC > 40 ms ; sans noyau, ancienne méthode (blocages > 0,7 s de VB OPTI)
  const stallMaj = async () => { if (stallEnCours) return; stallEnCours = true;
    try {
      if (FL().freeze && !stallProc) { stallProc = await core.stall(e => { if (!e || !Number.isFinite(e.ms)) return; freezes.push({ t: e.t || Date.now(), ms: e.ms, cpu: e.cpu, ram: e.ram, top: String(e.top || ''), tp: e.tp, disk: e.disk, gpu: e.gpu, net: e.net, dtop: String(e.dtop || ''), dmb: e.dmb, jeu: cur ? cur.jeu : null }); if (freezes.length > 300) freezes.shift(); if (cur && e.top && e.tp >= 15) reactif(String(e.top), e.tp, e.ms).catch(() => {}); }, () => { stallProc = null; }, 40); }
      else if (!FL().freeze && stallProc) { stallProc.stop(); stallProc = null; }
    } catch {} stallEnCours = false; };
  setTimeout(stallMaj, 4000);
  setInterval(() => { const n = Date.now(), d = n - last; last = n; if (!cur) return; if (FL().freeze && !stallProc && d > 700) { freezes.push({ t: n, ms: d }); if (freezes.length > 100) freezes.shift(); } }, 200);

  // --- Mode sans délai : uniquement pendant qu'un jeu tourne, tout est remis ensuite
  const CIBLE_LAT = { dvr: 'off', gamemode: 'on', cpumin: 'max', souris: 'pose' }, SVC = ['DoSvc', 'WSearch', 'DiagTrack', 'WerSvc', 'MapsBroker']; // Windows Update (wuauserv, UsoSvc, BITS) n'est jamais arrêté, même temporairement ; // SysMain retiré : le couper ralentit le chargement des jeux

  // Réglages du système pour les jeux (priorité du jeu pour Windows, réseau non bridé, Wi-Fi sans économie d'énergie). Valeurs d'origine sauvegardées puis remises.
  const SP = 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile', GT = SP + '\\Tasks\\Games';
  const REG = [[SP, 'NetworkThrottlingIndex', 'REG_DWORD', 4294967295], [SP, 'SystemResponsiveness', 'REG_DWORD', 10], // 10 = minimum raisonnable pour Windows (0 pourrait affamer les services en arrière-plan)
   
    [GT, 'GPU Priority', 'REG_DWORD', 8], [GT, 'Priority', 'REG_DWORD', 6], [GT, 'Scheduling Category', 'REG_SZ', 'High'], [GT, 'SFIO Priority', 'REG_SZ', 'High']];
  const WIFI = ['SCHEME_CURRENT', '19cbb8fa-5279-450e-9fac-8a3d5fedd0c1', '12bbebe6-58d6-4636-95bb-3217ef867c1a'];
  const rd = (p, n) => ps(`$v=(Get-ItemProperty -Path 'Registry::${p}' -Name '${n}' -EA SilentlyContinue).'${n}';if($null -eq $v){'ABSENT'}else{$v}`).then(r => r.out.trim());
  const norm = (v) => { const n = Number(v); return Number.isFinite(n) && String(v).trim() !== '' ? (n < 0 ? n + 4294967296 : n) : String(v); };
  const wr = (p, n, t, v) => ps(`reg add "${p}" /v "${n}" /t ${t} /d "${v}" /f`);
  // Réglages d'alimentation qui causent des micro-coupures : Wi-Fi, lien PCIe (carte graphique / SSD), USB, boost processeur
  const PW = [['wifi', WIFI[1], WIFI[2], 0], ['pcie', 'ee12f906-d277-404b-b6da-e5fa1a576df5', '501a4d13-42af-4429-9fd1-a8218c268e20', 0],
    ['usb', '2a737441-1930-4402-8d77-b2bebba308a3', '48e6b7a6-50f5-4782-a5d4-53bb8f07e226', 0], ['boost', '54533251-82be-4824-96c1-47b60b740d00', 'be337238-0d82-4146-a960-4f3749d470c7', 2], ['cores', '54533251-82be-4824-96c1-47b60b740d00', '0cc5b647-c1df-4637-891a-dec35c318583', 100]];
  const pwLire = async (sub, st) => { const q = await ps(`powercfg /q SCHEME_CURRENT ${sub} ${st} 2>$null; exit 0`), m = /Current AC Power Setting Index:\s*0x([0-9a-f]+)/i.exec(q.out || ''); return q.ok && m ? parseInt(m[1], 16) : null; };
  const pwEcrire = (sub, st, v) => ps(`powercfg /setacvalueindex SCHEME_CURRENT ${sub} ${st} ${v}`);
  const GPUK = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
  async function sysStart(s) {
    const L = []; let ok = 0;
    for (const [p, n, t, v] of REG) { const o = await rd(p, n); if (norm(o) === norm(v)) continue; L.push({ p, n, t, o }); await wr(p, n, t, v); if (norm(await rd(p, n)) === norm(v)) ok++; }
    const pw = []; for (const [k, sub, st, v] of PW) { const o = await pwLire(sub, st); if (o !== null && o !== v) { pw.push({ k, sub, st, o }); await pwEcrire(sub, st, v); if ((await pwLire(sub, st)) === v) ok++; } }
    if (pw.length) await ps('powercfg /setactive SCHEME_CURRENT');
    // Réseau : Nagle et la fusion des paquets (RSC) ne sont plus touchés (gain nul sur les jeux en UDP, et risque de coupures)
    const rsc = null;
    // Le jeu utilise la carte graphique puissante (utile sur PC avec 2 cartes graphiques)
    let gpu = null; const g = GAMES.find(x => x.nom === s.jeu);
    if (g) { const pth = (await ps(`(Get-Process -Name '${g.proc.split('|')[0].replace('*', '')}' -EA SilentlyContinue|Select-Object -First 1).Path`)).out.trim();
      if (/^[A-Za-z]:\\[^"'<>|*?]+\.exe$/i.test(pth)) { const o = await rd(GPUK, pth); if (o !== 'GpuPreference=2;') { await wr(GPUK, pth, 'REG_SZ', 'GpuPreference=2;'); if ((await rd(GPUK, pth)) === 'GpuPreference=2;') { gpu = { pth, o }; ok++; } } } }
    s.sys = { L, pw, rsc, gpu, ok }; store.set('sysavant', s.sys); journal.ecrire('Mode sans délai : ' + ok + ' réglage(s) système appliqué(s)');
  }
  async function sysStop(s) {
    const x = (s && s.sys) || store.get('sysavant'); if (!x) return;
    for (const { p, n, t, o } of x.L) { if (o === 'ABSENT') await ps(`reg delete "${p}" /v "${n}" /f`); else await wr(p, n, t, norm(o)); }
    for (const { sub, st, o } of x.pw || []) await pwEcrire(sub, st, o);
    if (x.wifi != null) await pwEcrire(WIFI[1], WIFI[2], x.wifi);
    if ((x.pw || []).length || x.wifi != null) await ps('powercfg /setactive SCHEME_CURRENT');
    if (x.rsc) await ps('Set-NetOffloadGlobalSetting -ReceiveSegmentCoalescing Enabled -EA SilentlyContinue');
    if (x.gpu) { if (x.gpu.o === 'ABSENT') await ps(`reg delete "${GPUK}" /v "${x.gpu.pth}" /f`); else await wr(GPUK, x.gpu.pth, 'REG_SZ', x.gpu.o); }
    store.set('sysavant', null); journal.ecrire('Mode sans délai : réglages système remis');
  }
  setTimeout(async () => { try { if (store.get('sysavant') && !cur) await sysStop(null); } catch {} }, 8000);
  // Au démarrage : si le PC s'est éteint ou l'appli a planté pendant une partie, on remet les réglages d'avant (jamais pendant un jeu)
  setTimeout(async () => { try { const x = store.get('sessionAvant'); if (!x || cur) return; const n = await tl(); if (n.some(m => GAMES.some(g => GAMES.match(g, m)))) return;
    for (const [k, a] of Object.entries(x.avant || {})) if (a !== 'perso') await R.appliquer(k, a, 'latence');
    for (const sv of x.svc || []) if (/^[A-Za-z]+$/.test(sv)) await ps(`Start-Service -Name '${sv}' -EA SilentlyContinue`);
    if (['eco', 'equilibre', 'perf', 'ultime'].includes(x.power)) await R.appliquer('power', x.power, 'profil');
    store.set('sessionAvant', null); journal.ecrire('Reprise après coupure : réglages de la dernière partie remis'); } catch {} }, 12000);
  // Applications en fond (navigateur, Spotify, Discord…) : priorité réduite + mémoire rendue au jeu. Rien n'est fermé ; priorités remises ensuite.
  const REC = ['Medal', 'obs64', 'obs32', 'StreamlabsOBS', 'XSplit.Core'];
  async function fondStart() {
    const stream = !!FL().stream, liste = stream ? APPS.filter(a => !['Medal'].includes(a)) : APPS;
    { const l = await core.fond(liste, stream ? REC : []); if (l) { journal.ecrire('Applications en fond mises en retrait : ' + l.length); try { calmeNoms = liste.slice(); const n = await core.calme(true, calmeNoms); if (n) journal.ecrire('Applications en fond rendues discrètes (mémoire, disque, 2 derniers cœurs) : ' + n + ' processus'); } catch {} return l; } }
    const r = await ps(`$o=@();Add-Type -Namespace VB -Name Mem -MemberDefinition '[System.Runtime.InteropServices.DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(System.IntPtr h);';foreach($p in (Get-Process -Name ${liste.map(a => "'" + a + "'").join(',')} -EA SilentlyContinue)){try{$o+=[pscustomobject]@{i=$p.Id;p=[string]$p.PriorityClass};$p.PriorityClass='BelowNormal';[VB.Mem]::EmptyWorkingSet($p.Handle)|Out-Null}catch{}};${stream ? `foreach($p in (Get-Process -Name ${REC.map(a => "'" + a + "'").join(',')} -EA SilentlyContinue)){try{$o+=[pscustomobject]@{i=$p.Id;p=[string]$p.PriorityClass};$p.PriorityClass='AboveNormal'}catch{}};` : ''}if($o.Count){ConvertTo-Json -InputObject @($o) -Compress}else{'[]'}`);
    try { const l = JSON.parse(r.out || '[]'); journal.ecrire('Applications en fond mises en retrait : ' + l.length); return l; } catch { return []; }
  }
  const ANTI = ['EasyAntiCheat*', 'BEService*', 'BattlEye*', 'vgc', 'vgtray', 'EAAntiCheat*', 'FACEIT*', 'FiveM*', 'GTA5*', 'Voicemeeter*', 'steam*', 'Epic*', 'Riot*'];
  const exclusions = (g) => [...String(g.proc).split('|'), ...REC, ...ANTI, ...((FL().garde || []).filter(x => /^[\w.*-]+$/.test(x)))];
  // Réaction immédiate : un micro-blocage dont le coupable est un programme (≥ 15 % du processeur) → il est calmé tout de suite, rendu à la fin de la partie
  const NOMS_PROT = /^(system|idle|registry|smss|csrss|wininit|winlogon|lsass|services|svchost|dwm|explorer|fontdrvhost|msmpeng|audiodg|vbcore|vb ?opti|electron)$/i;
  async function reactif(nom, cpu, ms) {
    const S = cur; if (!S || !S.gouv || FL().gouv === false) return;
    const n = nom.replace(/\.exe$/i, ''); if (!/^[\w. -]+$/.test(n) || n.includes(' ') || NOMS_PROT.test(n)) return;
    const g = GAMES.find(x => x.nom === S.jeu); if (!g) return;
    const joker = (m, x) => new RegExp('^' + m.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(x);
    if (exclusions(g).some(m => joker(m, n))) return;
    S.reac = S.reac || new Set(); if (S.reac.has(n) || S.reac.size >= 8) return;
    const r = await core.calme(true, [n]); if (!r) return;
    S.reac.add(n); S.calmes = S.calmes || []; S.calmes.push({ n, cpu: Number(cpu) || 0, mb: 0, r: 'blocage' });
    journal.ecrire('OPTI JEUX : ' + n + ' calmé tout de suite (micro-blocage de ' + Math.round(ms) + ' ms, ' + (Number(cpu) || 0) + ' % du processeur)');
  }
  async function gouvStart(g) {
    if (FL().gouv === false) return;
    try { // gouverneur : calme en direct les programmes qui volent du processeur pendant la partie (rien n'est fermé)
            const EXCL = exclusions(g);
            const S = cur; if (!S) return; S.calmes = []; S.gainCpu = 0; S.gouv = await core.gouv(EXCL, e => { if (!e) return; if (e.a === 'on' && e.n) { const dq = e.r === 'disque'; S.calmes.push({ n: String(e.n).slice(0, 40), cpu: Number(e.cpu) || 0, mb: Number(e.mb) || 0, r: dq ? 'disque' : 'cpu', t: Date.now() }); if (!dq) S.gainCpu = (S.gainCpu || 0) + (Number(e.cpu) || 0); journal.ecrire('OPTI JEUX : ' + e.n + ' calmé pendant la partie (' + (dq ? (Number(e.mb) || 0) + ' Mo/s sur le disque' : (Number(e.cpu) || 0) + ' % du processeur') + ')'); } else if (e.a === 'off' && e.n) { for (let k = S.calmes.length - 1; k >= 0; k--) if (S.calmes[k].n === String(e.n).slice(0, 40) && !S.calmes[k].fin) { S.calmes[k].fin = Date.now(); break; } journal.ecrire('OPTI JEUX : ' + e.n + ' rendu (calmé ou passé au premier plan)'); } }, FL().strict === true || ((FL().strictJeu || {})[S.jeu] === true));
          } catch {}
  }
  let calmeNoms = [];
  async function fondStop(l) { if (calmeNoms.length) { try { await core.calme(false, calmeNoms); } catch {} calmeNoms = []; } for (const x of l || []) if (/^[A-Za-z]+$/.test(x.p) && Number.isInteger(x.i)) if (!(await core.setprio(x.i, x.p))) await ps(`$q=Get-Process -Id ${x.i} -EA SilentlyContinue;if($q){try{$q.PriorityClass='${x.p}'}catch{}}`); }
  // Mémoire « en attente » de Windows (cache) : vidée pendant le jeu quand la mémoire libre devient faible → moins de saccades. Rien n'est perdu.
  const PURGE = `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public static class VBMem{[DllImport("advapi32.dll",SetLastError=true)]static extern bool OpenProcessToken(IntPtr h,uint a,out IntPtr t);[DllImport("advapi32.dll",SetLastError=true,CharSet=CharSet.Unicode)]static extern bool LookupPrivilegeValue(string s,string n,out long l);[DllImport("advapi32.dll",SetLastError=true)]static extern bool AdjustTokenPrivileges(IntPtr t,bool d,ref TP n,int l,IntPtr p,IntPtr r);[DllImport("ntdll.dll")]static extern int NtSetSystemInformation(int c,IntPtr i,int l);[StructLayout(LayoutKind.Sequential)]struct TP{public int Count;public long Luid;public int Attr;}public static int Purge(){IntPtr t;if(!OpenProcessToken(System.Diagnostics.Process.GetCurrentProcess().Handle,0x28,out t))return -1;TP p=new TP();p.Count=1;p.Attr=2;if(!LookupPrivilegeValue(null,"SeProfileSingleProcessPrivilege",out p.Luid))return -2;AdjustTokenPrivileges(t,false,ref p,0,IntPtr.Zero,IntPtr.Zero);IntPtr m=Marshal.AllocHGlobal(4);Marshal.WriteInt32(m,4);int r=NtSetSystemInformation(80,m,4);Marshal.FreeHGlobal(m);return r;}}';`;
  async function memoire(force) {
    const r = await ps(`$m=Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory -EA SilentlyContinue;if(-not $m){'0,0,-9';return};$f=[double]$m.FreeAndZeroPageListBytes;$s=[double]$m.StandbyCacheNormalPriorityBytes+[double]$m.StandbyCacheReserveBytes+[double]$m.StandbyCacheCoreBytes;$c=-9;if($s -gt 1GB -and ($f -lt 1GB -or ${force ? '$s -gt 2GB' : '$false'})){${PURGE}$c=[VBMem]::Purge()};"$f,$s,$c"`);
    const [f, s, c] = (r.out.split('\n').pop() || '').split(',').map(Number); if (c === 0) journal.ecrire('Mémoire en attente vidée (' + Math.round(s / 1048576) + ' Mo, libre ' + Math.round(f / 1048576) + ' Mo)'); return c === 0;
  }
  // Minuteur à 0,5 ms (comme le fait un jeu bien codé) : un petit processus qui ne vit que pendant la partie
  const TMR = `Add-Type -TypeDefinition 'using System.Runtime.InteropServices;public static class VBT{[DllImport("ntdll.dll")]public static extern int NtSetTimerResolution(uint d,bool s,out uint c);}';$c=[uint32]0;[VBT]::NtSetTimerResolution(5000,$true,[ref]$c)|Out-Null;while($true){Start-Sleep 3600}`;
  async function timerStart() { try { const n = await core.timer(); if (n) { timers.add(n); return n; } } catch {} try { const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', TMR], { windowsHide: true, stdio: 'ignore' }); p.on('error', () => {}); timers.add(p); return p; } catch { return null; } }
  const timers = new Set(); process.on('exit', () => { for (const p of timers) try { p.kill(); } catch {} });
  function timerStop(p) { if (!p) return; try { p.kill(); } catch {} timers.delete(p); }
  // Reprise après coupure : ce qui a été changé pendant la partie est noté sur disque, pour tout remettre même si le PC s'éteint en plein jeu
  const sauvSession = (s) => { try { store.set('sessionAvant', { avant: (s.lat && s.lat.avant) || {}, svc: (s.lat && s.lat.svc) || [], power: s.power || null }); } catch {} };
  async function latenceStart(s) {
    s.lat = { avant: {}, svc: [], prio: false };
    for (const [k, v] of Object.entries(CIBLE_LAT)) { const a = await R.lire(k); if (a !== v) { s.lat.avant[k] = a; sauvSession(s); await R.appliquer(k, v, 'latence'); } }
    if (s.power === null) { const a = await R.lire('power'); const cib = (MC.v && MC.v.portable) ? 'perf' : 'ultime'; if (a !== 'ultime' && a !== cib) { s.power = a; sauvSession(s); await R.appliquer('power', cib, 'latence'); } }
    await sysStart(s);
    for (const n of SVC) { const r = await ps(`(Get-Service -Name '${n}' -EA SilentlyContinue).Status`); if (r.out === 'Running') { s.lat.svc.push(n); sauvSession(s); await ps(`Stop-Service -Name '${n}' -Force -EA SilentlyContinue`); } }
    try { // tâches de maintenance Windows déjà en cours (diagnostic, défragmentation, nettoyage) : arrêtées, elles repartent seules plus tard
      const r = await ps(`$n=0;foreach($t in 'Microsoft Compatibility Appraiser','ProgramDataUpdater','ScheduledDefrag','StartComponentCleanup','Consolidator'){$x=Get-ScheduledTask -TaskName $t -EA SilentlyContinue|Where-Object State -eq 'Running';if($x){$x|Stop-ScheduledTask -EA SilentlyContinue;$n++}};$n`);
      const n = parseInt((r.out || '').trim().split('\n').pop(), 10) || 0; if (n) journal.ecrire('OPTI JEUX : ' + n + ' tâche(s) de maintenance Windows arrêtée(s) pendant la partie');
    } catch {}
    try { os.setPriority(process.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); s.lat.prio = true; } catch {}
  }
  async function latenceStop(s) {
    if (!s || !s.lat) return;
    for (const [k, a] of Object.entries(s.lat.avant)) if (a !== 'perso') await R.appliquer(k, a, 'latence');
    for (const n of s.lat.svc) await ps(`Start-Service -Name '${n}' -EA SilentlyContinue`);
    await sysStop(s);
    if (s.lat.prio) { try { os.setPriority(process.pid, os.constants.priority.PRIORITY_NORMAL); } catch {} }
    store.set('sessionAvant', null);
  }
  // --- Surveillance des jeux (FPS boost auto + suivi des parties), uniquement si activé par l'utilisateur
  // Analyse de fin de partie : explique d'où viennent les ralentissements (mesures prises pendant le jeu, sur ton PC uniquement)
  function analyser(s, c) {
    const sm = s.sm || [], fin = Date.now(); if (fin - s.debut < 120000 || sm.length < 3) return null;
    const pc = (f) => Math.round(100 * sm.filter(f).length / sm.length), moy = (k) => Math.round(sm.reduce((a, x) => a + x[k], 0) / sm.length);
    const cpuMoy = moy('cpu'), cpuMax = Math.max(...sm.map(x => x.cpu)), ramMax = Math.max(...sm.map(x => x.ram)), cpuHaut = pc(x => x.cpu >= 95), ramHaut = pc(x => x.ram >= 90);
    const fr = freezes.filter(f => f.t >= s.debut), frMax = fr.reduce((a, f) => Math.max(a, f.ms), 0), seuil = Number(c.seuil) || 85, causes = [];
    if (cpuHaut >= 20) causes.push(`Processeur saturé (≥ 95 %) pendant ${cpuHaut} % de la partie : ferme les applications en fond, baisse la distance d'affichage et la population dans les graphismes.`);
    if (ramHaut >= 10 || ramMax >= 95) causes.push(`Mémoire presque pleine (pic ${ramMax} %) : ferme le navigateur et Discord pendant le jeu, ou ajoute de la RAM.`);
    if (s.tmax && s.tmax >= seuil) causes.push(`Chauffe élevée (pic ${s.tmax} °C) : vérifie la ventilation du boîtier et la courbe des ventilateurs (page Ventilateurs).`);
    if (fr.length >= 3) { const cnt = {}; fr.forEach(f => { if (f.top) cnt[f.top] = (cnt[f.top] || 0) + 1; }); const sus = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; causes.push(`${fr.length} micro-blocages du PC (le plus long ${Math.round(frMax)} ms)${sus ? ', surtout quand « ' + sus[0] + ' » travaillait' : ''} : souvent le disque, un antivirus ou un pilote. Page Micro-freezes.`); }
    // Connexion : ping vers ta box (réseau local) et vers Internet pendant la partie
    let pingR = null; const pg = s.pg || [];
    if (pg.length >= 10) {
      const val = (k) => pg.map(x => x[k]).filter(v => v != null), med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
      const vi = val('i'), mi = med(vi), seuilP = Math.max(80, mi * 3);
      const perte = Math.round(100 * pg.filter(x => x.i == null).length / pg.length), pics = pg.filter(x => x.i == null || x.i >= seuilP);
      const picsLoc = pics.filter(x => x.g == null || x.g >= Math.max(40, med(val('g')) * 3)).length;
      pingR = { moy: vi.length ? Math.round(vi.reduce((a, b) => a + b, 0) / vi.length) : null, max: vi.length ? Math.max(...vi) : null, perte, pics: pics.length };
      if (perte >= 2 || pics.length >= 3) causes.push(picsLoc >= pics.length / 2
        ? `Connexion instable côté réseau local (${pics.length} pics, ${perte} % de perte) : le problème est entre ton PC et ta box. Passe en câble Ethernet de bonne qualité, redémarre la box, coupe l'économie d'énergie de la carte réseau (page Réseau).`
        : `Connexion instable côté Internet (${pics.length} pics, ${perte} % de perte) alors que ta box répond bien : cela vient de ton fournisseur d'accès ou des serveurs du jeu. Essaie une autre région de jeu, ou contacte ton fournisseur si ça dure.`);
    }
    if (!causes.length) causes.push(c.freeze ? "Rien d'anormal côté PC : si ça ramait, c'est surtout " + (/fivem/i.test(s.jeu) ? 'le serveur (FiveM)' : 'les serveurs du jeu ou ta connexion') + " ou le jeu lui-même." : "Rien d'anormal côté PC. Active la détection des micro-freezes (page Micro-freezes) pour une analyse plus complète.");
    const an = { jeu: s.jeu, debut: s.debut, fin, cpuMoy, cpuMax, ramMax, tmax: s.tmax || null, freezes: fr.length, calmes: (s.calmes || []).slice(0, 12), ping: pingR, causes, resume: causes[0].slice(0, 110) };
    const l = store.get('analyses') || []; l.push(an); store.set('analyses', l.slice(-20)); return an;
  }
  // VB OPTI se fait le plus discret possible pendant une partie : priorité basse + mode économie de Windows pour tous ses processus
  const discret = async (on) => { try {
    const pids = electronApp ? electronApp.getAppMetrics().map(m => m.pid).filter(Number.isInteger) : []; if (!pids.length) return;
    await core.ecoPid(on ? 'on' : 'reset', pids);
    for (const p of pids) if (p !== process.pid) await core.setprio(p, on ? 'BelowNormal' : 'Normal');
  } catch {} };
  let tickJeu = false; let cur = null;
  // Mesure de la connexion pendant la partie : un ping vers ta box et un vers Internet toutes les 3 s (ping.exe de Windows, quelques octets)
  let passerelle = null, pingBusy = false;
  const ping1 = (h) => new Promise(r => execFile('ping', ['-n', '1', '-w', '1000', h], { windowsHide: true, timeout: 4000 }, (e, o) => { const m = /(?:=|<)\s*(\d+)\s*(?:ms)/i.exec(o || ''); r(m ? Number(m[1]) : null); }));
  const trouverPasserelle = () => new Promise(r => exec('route print -4 0.0.0.0', { windowsHide: true }, (e, o) => { const m = /^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)/m.exec(o || ''); r(m ? m[1] : null); }));
  setInterval(async () => { try {
    if (!cur || pingBusy || cur.fin || (!FL().suivi && !FL().actif && !FL().lat)) return; pingBusy = true;
    if (!passerelle) passerelle = await trouverPasserelle() || '';
    const [g, i] = await Promise.all([passerelle ? ping1(passerelle) : Promise.resolve(null), ping1('1.1.1.1')]);
    if (cur) { (cur.pg = cur.pg || []).push({ g: passerelle ? g : 0, i }); if (cur.pg.length > 3000) cur.pg.shift(); }
  } catch {} finally { pingBusy = false; } }, 3000);
  const tl0 = () => new Promise(r => exec('tasklist /fo csv /nh', { windowsHide: true, maxBuffer: 1e7 }, (e, o) => r((o || '').split('\n').map(l => (l.split('","')[0] || '').replace(/"/g, '').toLowerCase()).filter(Boolean))));
  const tl = async () => { const l = await core.procs(); return l ? l.map(x => x.toLowerCase()) : tl0(); };
  // Si VB OPTI a été fermé pendant une partie, on la récupère au démarrage
  setTimeout(() => { try { const x = store.get('partieCours'); if (x && x.fin - x.debut > 60000) { const p = store.get('parties') || []; p.push({ jeu: x.jeu, debut: x.debut, fin: x.fin }); store.set('parties', p.slice(-200)); } store.set('partieCours', null); } catch {} }, 3000);
  setInterval(async () => {
    try {
      if (simu.actif()) return;
      if (API.proOk && !API.proOk() && !cur) return; // PRO + : sans le rôle Discord, aucune action automatique
      const c = FL(); if (!c.actif && !c.suivi && !c.lat && !c.conc && !c.alerte && !cur) return;
      if (cur && (tickJeu = !tickJeu)) return; // en jeu : une vérification toutes les 10 s au lieu de 5 s
      const names = await tl(), g = GAMES.find(x => names.some(n => GAMES.match(x, n)));
      if (g && cur && (c.suivi || c.actif || c.lat || c.alerte)) { try { const [l, m] = await Promise.all([si.currentLoad(), si.mem()]); (cur.sm = cur.sm || []).push({ cpu: Math.round(l.currentLoad), ram: Math.round(m.active / m.total * 100) }); if (cur.sm.length > 2000) cur.sm.shift(); } catch {} }
      if (g && cur && (c.actif || c.lat) && FL().purgeMem === true && Date.now() - (cur.sb || 0) > 30000) { cur.sb = Date.now(); await memoire(false); } // désactivé par défaut : vider le cache mémoire de Windows provoque des saccades (mythe)
      if (g && cur && c.suivi && Date.now() - (cur.cp || 0) > 60000) { cur.cp = Date.now(); store.set('partieCours', { jeu: cur.jeu, debut: cur.debut, fin: cur.cp }); } // point de sauvegarde : une partie n'est pas perdue si VB OPTI est fermé pendant le jeu
      if (g && !cur && (c.actif || c.suivi || c.lat || c.conc || c.alerte)) {
        cur = { jeu: g.nom, debut: Date.now(), fermes: [], power: null }; API.enJeu(true); if (c.suivi) { try { const m = await core.fps(g.proc); if (m && cur) cur.mesure = m; } catch {} } // mesure des FPS (lecture seule)
        if (c.suivi) store.set('partieCours', { jeu: g.nom, debut: cur.debut, fin: cur.debut });
        if (!c.actif && !c.lat) notify('Jeu détecté', g.nom + ' est lancé. VB OPTI veille sur ton PC.');
        if (c.actif) notify('FPS boost activé', g.nom + ' détecté.');
        if (c.actif) {
          const pf = c.profils[g.nom] || {};
          if (FL().touchJeu === true) await API.priorite(g.nom); if (FL().touchJeu === true) try { const n = await core.eco(g.proc); if (n) journal.ecrire('Jeu sans mise en économie Windows (EcoQoS) : ' + n + ' processus'); const q = await core.jeuPrio(g.proc); if (q) journal.ecrire('Jeu en priorité disque haute : ' + q + ' processus'); } catch {}
          await gouvStart(g);
          if (!c.lat) await sysStart(cur);
          cur.fond = await fondStart(); cur.timer = FL().timer === true ? await timerStart() : null; cur.discret = true; await discret(true); // le boost FPS profite aussi des réglages système (priorité du jeu pour Windows)
          if (pf.power) { cur.power = await R.lire('power'); sauvSession(cur); await R.appliquer('power', pf.power, 'profil'); }
          if (pf.fermer !== false) for (const n of c.ferme) {
            let path = await core.kill(n);
            if (path === null) { const r = await ps(`$p=Get-Process -Name '${n}' -EA SilentlyContinue|Select-Object -First 1;if($p){$p.Path;Stop-Process -Name '${n}' -Force -EA SilentlyContinue}`); path = (r.out.split('\n')[0] || '').trim(); }
             if (/\.exe$/i.test(path)) cur.fermes.push(path);
          }
        }
        if (c.lat) { await new Promise(r => setTimeout(r, 45000)); /* on attend la fin du chargement du jeu avant les réglages : pas de saccade au lancement */ if (!cur) return; if (!cur.fond) cur.fond = await fondStart(); if (!cur.timer && FL().timer === true) { cur.timer = await timerStart(); } if (!cur.discret) { cur.discret = true; await discret(true); } if (!cur.gouv) await gouvStart(g); await latenceStart(cur); notify('Mode sans délai', g.nom + ' : ' + ((cur.sys && cur.sys.ok) || 0) + ' réglage(s) système + réseau optimisés.'); }
        if (!c.actif && !c.lat && FL().gouv !== false) await gouvStart(g); // OPTI JEUX marche aussi seul, sans FPS boost
        if (c.conc) { cur.conc = await API.concStart(); }
      } else if (g && cur && c.alerte && Date.now() - (cur.tt || 0) > 15000) { // alerte surchauffe : une mesure toutes les 15 s, seulement pendant un jeu
        cur.tt = Date.now(); const t = await API.temps(), seuil = Number(c.seuil) || 85, max = Math.max(t.cpu || 0, t.gpu || 0); cur.tmax = Math.max(cur.tmax || 0, max);
        if (max >= seuil && Date.now() - (cur.at || 0) > 180000) { cur.at = Date.now(); API.alerteSon(); notify('Surchauffe', `${t.cpu ? 'CPU ' + t.cpu + ' °C' : ''}${t.cpu && t.gpu ? ' · ' : ''}${t.gpu ? 'GPU ' + t.gpu + ' °C' : ''} (seuil ${seuil} °C). Vérifie ta ventilation.`); }
      } else if (!g && cur) {
        const s = cur; cur = null; API.enJeu(false); try { const an = analyser(s, c); if (an) notify('Partie terminée : ' + s.jeu, an.resume); } catch (e) { journal.ecrire('Analyse de partie : ' + e); }
        timerStop(s.timer); if (s.reac && s.reac.size) { try { await core.calme(false, [...s.reac]); } catch {} } if (s.gouv) { try { await s.gouv.stop(); } catch {} { const t = store.get('gouvTot') || { parties: 0, calmes: 0 }; t.parties++; t.calmes += (s.calmes || []).length; store.set('gouvTot', t); } store.set('gouvDern', { jeu: s.jeu, debut: s.debut, fin: Date.now(), date: Date.now(), calmes: (s.calmes || []).slice(0, 12), gain: Math.round(s.gainCpu || 0) }); } if (s.discret) await discret(false); await fondStop(s.fond); await latenceStop(s); if (!s.lat && s.sys) await sysStop(s); if (s.conc) await API.concStop();
        if (s.lat) notify('Mode sans délai terminé', 'Réglages remis.');
        if (c.actif) notify('FPS boost terminé', s.jeu + ' fermé : réglages remis.');
        store.set('partieCours', null);
        let fm = null, mi = ''; if (s.mesure) { try { fm = await s.mesure.stop(); } catch {} } if (fm) mi = 'natif'; else { try { const e = API.fpsEchant && API.fpsEchant(); if (e) { fm = e; mi = e.src; } } catch {} } if (!fm) mi = !s.mesure ? 'mesure impossible (noyau natif)' : 'pas assez d\'images mesurées'; try { API.fpsEchantRaz && API.fpsEchantRaz(); } catch {}
        if (c.suivi) { const p = store.get('parties') || []; p.push({ jeu: s.jeu, debut: s.debut, fin: Date.now(), gouv: !!s.gouv, calmes: (s.calmes || []).length, gain: Math.round(s.gainCpu || 0), fps: fm ? fm.fps : 0, low: fm ? fm.low : 0, pics: fm ? fm.pics : 0, mi, noms: [...new Set((s.calmes || []).map(x => x.n))].slice(0, 6) }); store.set('parties', p.slice(-200)); }
        for (const p of s.fermes) await ps(`Start-Process '${esc(p)}'`);
        if (['eco', 'equilibre', 'perf', 'ultime'].includes(s.power)) await R.appliquer('power', s.power, 'profil'); store.set('sessionAvant', null);
      }
    } catch {}
  }, 5000);

  // --- Analyse du PC (LECTURE SEULE : rien n'est supprimé ni modifié)
  const scanPaths = new Set();
  const ETAPES = [['defender', 'Windows Defender'], ['secu', 'Paramètres de sécurité'], ['maj', 'Mises à jour Windows'], ['disques', 'Santé des disques'], ['dbl', 'Fichiers à double extension'], ['temp', 'Exécutables dans les dossiers temporaires'], ['sign', 'Programmes non signés (AppData, ProgramData)'], ['persist', 'Démarrage et tâches planifiées'], ['reseau', 'Fichier hosts et proxy'], ['proc', 'Programmes lancés depuis Temp ou Téléchargements'], ['diag', 'Réglages du PC']];
  const JR = async (c) => { const r = await ps(c); let v = []; if (r.out) { try { v = JSON.parse(r.out); } catch {} } return { ok: r.ok, items: Array.isArray(v) ? v : [v] }; };
  const reg = async (p, n) => (await ps(`(Get-ItemProperty '${p}' -Name '${n}' -EA SilentlyContinue).'${n}'`)).out;
  const SUS = /\\temp\\|\\appdata\\local\\temp|-enc\b|-encodedcommand|mshta|wscript|cscript|-w(indowstyle)? hidden|\\users\\public|\.vbs\b|\.hta\b/i;
  const nom = (p) => String(p).split('\\').pop();
  const LA = process.env.LOCALAPPDATA || '';
  const LAUNCH = { FiveM: { exe: LA + '\\FiveM\\FiveM.exe' },
    VALORANT: { exe: 'C:\\Riot Games\\Riot Client\\RiotClientServices.exe', args: ['--launch-product=valorant', '--launch-patchline=live'] },
    'League of Legends': { exe: 'C:\\Riot Games\\Riot Client\\RiotClientServices.exe', args: ['--launch-product=league_of_legends', '--launch-patchline=live'] }, 'GTA V': { uri: 'steam://rungameid/271590' }, Fortnite: { uri: 'com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true' } };
  return {
    async modePartie(nom) {
      if (simu.actif()) { simu.note('mode partie ' + nom); return true; }
      const gj = GAMES.find(g => g.nom === nom), l = LAUNCH[nom] || (gj && gj.exe ? { exe: gj.exe } : gj && gj.id ? { uri: 'steam://rungameid/' + gj.id } : null); if (!gj || !l || (l.exe && !fs.existsSync(l.exe))) return false;
      if (nom === 'FiveM') { try { await API.fivemAdminOff(); } catch {} } // optimisation FiveM : plus de lancement en mode administrateur (FiveM seulement)
      await API.optimiser();
      for (const n of FL().ferme) if ((await core.kill(n)) === null) await ps(`Stop-Process -Name '${n}' -Force -EA SilentlyContinue`);
      if (l.exe) { // FiveM sans administrateur : on le lance via l'Explorateur de Windows pour qu'il ne reçoive pas les droits admin de VB OPTI
        if (nom === 'FiveM' && store.get('fivemSansAdmin')) spawn('explorer.exe', [l.exe], { detached: true, stdio: 'ignore' }).unref(); else spawn(l.exe, l.args || [], { detached: true, stdio: 'ignore' }).unref(); }
      else shell.openExternal(l.uri);
      return true;
    },
    async exporterDiag() {
      const [i, d, h] = await Promise.all([API.infos(), API.diagnostic(), API.sante()]);
      const txt = ['VB OPTI — Rapport du ' + new Date().toLocaleString('fr-BE'), '', `PC : ${i.cpu} (${i.coeurs}) · ${i.gpu} · ${i.ram} · ${i.os}`, `CPU ${h.cpu} % · RAM ${h.ram} %`, '', ...d.map(y => (y.bad ? '[À REVOIR] ' : '[OK] ') + y.t)].join('\r\n');
      const r = await dialog.showSaveDialog(getWin(), { defaultPath: 'rapport-vb-opti.txt', filters: [{ name: 'Texte', extensions: ['txt'] }] });
      if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, txt, 'utf8'); return true;
    },
    async autotest() {
      const t = [], add = (n, ok, bon, mal) => t.push({ n, ok, d: ok ? bon : mal });
      const a = await ps('([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)');
      add('Droits Administrateur', a.out === 'True', 'OK', 'Lance VB OPTI en administrateur, sinon certains réglages échoueront.');
      const p1 = await ps('1+1'); add('PowerShell', p1.out === '2', 'OK', 'PowerShell ne répond pas : la plupart des fonctions ne marcheront pas.');
      const w = await ps("New-Item 'HKCU:\\Software\\VBOPTI_TEST' -Force|Out-Null;$ok=Test-Path 'HKCU:\\Software\\VBOPTI_TEST';Remove-Item 'HKCU:\\Software\\VBOPTI_TEST' -EA SilentlyContinue;$ok");
      add('Écriture dans le registre', w.out === 'True', 'OK', 'Impossible : les réglages Windows ne pourront pas être appliqués.');
      const pw = await ps('powercfg /getactivescheme'); add("Lecture du plan d'alimentation", /[0-9a-f]{8}-/i.test(pw.out), 'OK', 'powercfg ne répond pas : le plan d\'alimentation ne sera pas géré.');
      const sp = await ps('[bool](Get-CimInstance Win32_ShadowStorage -EA SilentlyContinue)'); add('Points de restauration (Protection du système)', sp.out === 'True', 'OK', 'Non configurée : active « Protection du système » dans Windows, sinon aucun point de restauration ne sera créé avant l\'optimisation.');
      const g = await ps("$c=(Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -EA SilentlyContinue).CounterSamples;[bool]$c"); add('Jauge GPU', g.out === 'True', 'OK', 'Indisponible : la jauge GPU affichera n/d.');
      const tp = await si.cpuTemperature(); add('Température CPU', tp.main != null, 'OK', 'Non lisible (courant sur les CPU AMD) : affichée n/d.');
      const dn = await ps('[bool](Get-Command Resolve-DnsName -EA SilentlyContinue)'); add('Outils DNS', dn.out === 'True', 'OK', 'Resolve-DnsName absent : la comparaison de DNS ne marchera pas.');
      t.filter(y => !y.ok).forEach(y => journal.ecrire('Auto-test : ' + y.n + ' → ' + y.d));
      return t;
    },
    async finJeu() { // appelé à la fermeture de VB OPTI : on remet tout en place
      if (!cur) return; const s = cur; cur = null; if (s.discret) await discret(false); await latenceStop(s); if (s.conc) await API.concStop();
      for (const p of s.fermes) await ps(`Start-Process '${esc(p)}'`);
      if (['eco', 'equilibre', 'perf', 'ultime'].includes(s.power)) await R.appliquer('power', s.power, 'profil'); store.set('sessionAvant', null);
    },
    async materiel() { // LECTURE SEULE : aucune écriture dans le BIOS. Lectures en parallèle + cache 60 s (plus rapide)
      if (MAT.v && Date.now() - MAT.t < 60000) return MAT.v;
      const j = async (c) => { const r = await ps(c); try { return JSON.parse(r.out); } catch { return null; } };
      const arr = (v) => v == null ? [] : Array.isArray(v) ? v : [v];
      const [bios0, sb, tpm, ram0, cpu0, gpu0, vr0] = await Promise.all([
        j(`$b=Get-CimInstance Win32_BIOS;$m=Get-CimInstance Win32_BaseBoard;[pscustomobject]@{fab=$b.Manufacturer;ver=$b.SMBIOSBIOSVersion;date=$(if($b.ReleaseDate){$b.ReleaseDate.ToString('yyyy-MM-dd')});carte=($m.Manufacturer+' '+$m.Product);mode=$env:firmware_type}|ConvertTo-Json -Compress`),
        ps(`try{[string](Confirm-SecureBootUEFI)}catch{'n/d'}`).then(r => r.out), ps(`try{[string](Get-Tpm).TpmPresent}catch{'n/d'}`).then(r => r.out),
        j(`Get-CimInstance Win32_PhysicalMemory|ForEach-Object{[pscustomobject]@{go=[int]($_.Capacity/1GB);rate=$_.Speed;conf=$_.ConfiguredClockSpeed;ref=([string]$_.PartNumber).Trim()}}|ConvertTo-Json -Compress`),
        j(`$c=Get-CimInstance Win32_Processor|Select-Object -First 1;[pscustomobject]@{nom=$c.Name.Trim();coeurs=$c.NumberOfCores;threads=$c.NumberOfLogicalProcessors;max=$c.MaxClockSpeed;act=$c.CurrentClockSpeed;virt=[string]$c.VirtualizationFirmwareEnabled}|ConvertTo-Json -Compress`),
        j(`Get-CimInstance Win32_VideoController|ForEach-Object{[pscustomobject]@{nom=$_.Name;pilote=$_.DriverVersion;date=$(if($_.DriverDate){$_.DriverDate.ToString('yyyy-MM-dd')});hz=$_.CurrentRefreshRate;res=([string]$_.CurrentHorizontalResolution+'x'+[string]$_.CurrentVerticalResolution)}}|ConvertTo-Json -Compress`),
        ps(`$m=(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -EA SilentlyContinue).'HardwareInformation.qwMemorySize';$m|Where-Object{$_}|Select-Object -First 1`).then(r => Number(r.out) || null)]);
      const bios = bios0 || {}, ram = arr(ram0), cpu = cpu0 || {}, gpu = arr(gpu0), vr = vr0;
      const c = [];
      if (bios.mode && bios.mode !== 'UEFI') c.push("Windows démarre en mode Legacy (pas UEFI) : certains jeux et protections anti-triche exigent l'UEFI.");
      if (sb === 'False') c.push('Secure Boot désactivé : VALORANT peut l\'exiger sous Windows 11. Active-le dans le BIOS (avec TPM 2.0).');
      if (tpm === 'False') c.push('TPM non détecté : VALORANT peut l\'exiger sous Windows 11. Vérifie « fTPM / PTT » dans le BIOS.');
      const lent = ram.filter(m => m.conf && m.conf <= 2666);
      if (lent.length) c.push(`Ta RAM tourne à ${lent[0].conf} MHz : si tes barrettes sont vendues pour plus, active XMP / DOCP / EXPO (selon ta carte) dans le BIOS.`);
      if (bios.date && (Date.now() - new Date(bios.date).getTime()) > 548 * 86400000) c.push(`BIOS daté du ${bios.date} : regarde sur le site du fabricant de ta carte mère s'il existe une mise à jour (à faire avec précaution).`);
      c.push('Dans le BIOS, vérifie aussi « Above 4G Decoding » et « Resizable BAR » : activés, ils peuvent donner des FPS sur les cartes graphiques compatibles (impossible à lire depuis Windows).');
      MAT.t = Date.now(); MAT.v = { bios, sb, tpm, ram, cpu, gpu, vram: vr, conseils: c }; return MAT.v;
    },
    scanEtapes: () => ETAPES,
    async scanEtape(id) {
      const out = [], F = (niv, t, d, f, pg) => { if (f) scanPaths.add(f); out.push({ niv, t, d, f, pg }); };
      if (id === 'defender') scanPaths.clear();
      try {
        if (id === 'defender') {
          const s = (await JR(`try{$s=Get-MpComputerStatus;[pscustomobject]@{rt=$s.RealTimeProtectionEnabled;age=$s.AntivirusSignatureAge}|ConvertTo-Json -Compress}catch{}`)).items[0];
          const th = (await JR(`try{Get-MpThreatDetection|Sort-Object InitialDetectionTime -Descending|Select-Object -First 5|ForEach-Object{[pscustomobject]@{t=$_.InitialDetectionTime.ToString('yyyy-MM-dd');r=[string]($_.Resources -join ' ')}}|ConvertTo-Json -Compress}catch{}`)).items.filter(y => y && y.t);
          if (!s || s.rt == null) F('info', 'Windows Defender non lisible', 'Un autre antivirus est peut-être installé, ou Defender est désactivé. Vérifie dans Sécurité Windows.');
          else { if (s.rt === false) F('crit', 'Protection en temps réel désactivée', 'Windows Defender ne surveille pas ton PC. Réactive-la dans Sécurité Windows (sauf si un autre antivirus la remplace).'); if (Number(s.age) > 7) F('warn', 'Définitions antivirus anciennes', `Mises à jour vieilles de ${s.age} jours : lance Windows Update.`); }
          if (th.length) F('crit', 'Menaces détectées récemment par Defender', th.map(y => `${y.t} — ${y.r}`).join('\n'));
        }
        if (id === 'secu') {
          const fw = (await JR(`Get-NetFirewallProfile|ForEach-Object{[pscustomobject]@{n=$_.Name;e=[string]$_.Enabled}}|ConvertTo-Json -Compress`)).items;
          fw.filter(y => y && y.e === 'False').forEach(y => F('crit', `Pare-feu désactivé (profil ${y.n})`, 'Réactive le Pare-feu Windows dans Sécurité Windows.'));
          if ((await reg('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', 'EnableLUA')) === '0') F('crit', 'Contrôle de compte d\'utilisateur (UAC) désactivé', 'Réactive-le : il empêche les programmes de modifier ton PC sans ton accord.');
          if ((await reg('HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server', 'fDenyTSConnections')) === '0') F('warn', 'Bureau à distance (RDP) activé', 'Désactive-le si tu ne t\'en sers pas : c\'est une porte d\'entrée fréquente.');
          if ((await ps('(Get-SmbServerConfiguration -EA SilentlyContinue).EnableSMB1Protocol')).out === 'True') F('warn', 'SMBv1 activé', 'Ancien protocole vulnérable : désactive-le dans « Fonctionnalités Windows ».');
          if ((await ps('(Get-LocalUser -EA SilentlyContinue|Where-Object{$_.SID.Value -like \'*-501\'}).Enabled')).out === 'True') F('warn', 'Compte Invité activé', 'Désactive-le si personne ne s\'en sert.');
        }
        if (id === 'maj') {
          const d = Number((await ps(`$d=(Get-HotFix -EA SilentlyContinue|Where-Object InstalledOn|Sort-Object InstalledOn -Descending|Select-Object -First 1).InstalledOn;if($d){[int]((Get-Date)-$d).TotalDays}`)).out);
          if (d > 90) F('warn', 'Aucune mise à jour Windows depuis ' + d + ' jours', 'Lance Windows Update.');
          if ((await ps(`[bool]((Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') -or (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending'))`)).out === 'True') F('warn', 'Redémarrage en attente', 'Windows attend un redémarrage pour finir des mises à jour.');
        }
        if (id === 'disques') {
          (await JR(`Get-PhysicalDisk|ForEach-Object{[pscustomobject]@{n=$_.FriendlyName;s=[string]$_.HealthStatus}}|ConvertTo-Json -Compress`)).items.filter(y => y && y.s && y.s !== 'Healthy').forEach(y => F('crit', `Disque « ${y.n} » : état ${y.s}`, 'Sauvegarde tes données dès maintenant.'));
          if (Number((await ps(`try{@(Get-CimInstance -Namespace root\\wmi -ClassName MSStorageDriver_FailurePredictStatus -EA Stop|Where-Object PredictFailure).Count}catch{0}`)).out) > 0) F('crit', 'Un disque annonce une panne prochaine (SMART)', 'Sauvegarde tes données et prévois de remplacer le disque.');
        }
        if (id === 'dbl') {
          const r = await JR(`$d=@((Join-Path $env:USERPROFILE 'Downloads'),(Join-Path $env:USERPROFILE 'Desktop'),(Join-Path $env:USERPROFILE 'Documents'),$env:TEMP,'C:\\Users\\Public');Get-ChildItem -Path $d -Recurse -Depth 4 -File -Force -EA SilentlyContinue|Where-Object{$_.Name -match '\\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp3|mp4|zip|rar)\\.(exe|scr|bat|cmd|vbs|vbe|js|jse|ps1|com|pif|lnk|hta)$'}|Select-Object -First 30|ForEach-Object{[pscustomobject]@{p=$_.FullName;mb=[math]::Round($_.Length/1MB,1)}}|ConvertTo-Json -Compress`);
          r.items.filter(y => y && y.p).forEach(y => F('warn', 'Double extension : ' + nom(y.p), `${y.p} (${y.mb} Mo) — typique d'un fichier piégé qui se fait passer pour un document.`, y.p));
          if (!r.ok && !r.items.filter(y => y && y.p).length) F('info', 'Analyse incomplète', 'Cette étape a pris trop de temps.');
        }
        if (id === 'temp') {
          const it = (await JR(`Get-ChildItem $env:TEMP -Recurse -Depth 3 -File -Force -EA SilentlyContinue|Where-Object{$_.Extension -match '^\\.(exe|scr|bat|cmd|vbs|ps1|hta|js)$'}|Sort-Object LastWriteTime -Descending|Select-Object -First 15|ForEach-Object{[pscustomobject]@{p=$_.FullName;d=$_.LastWriteTime.ToString('yyyy-MM-dd')}}|ConvertTo-Json -Compress`)).items.filter(y => y && y.p);
          if (it.length) F('info', `${it.length} exécutable(s) ou script(s) récents dans Temp`, "Courant (installeurs, mises à jour). Vérifie ceux que tu ne reconnais pas.");
          it.forEach(y => F('info', nom(y.p), `${y.p} · ${y.d}`, y.p));
        }
        if (id === 'sign') {
          (await JR(`$p=@($env:APPDATA,$env:ProgramData,'C:\\Users\\Public');Get-ChildItem -Path $p -Recurse -Depth 1 -File -Force -EA SilentlyContinue|Where-Object{$_.Extension -match '^\\.(exe|dll|scr)$'}|Select-Object -First 40|ForEach-Object{$s=Get-AuthenticodeSignature -LiteralPath $_.FullName -EA SilentlyContinue;if($s -and $s.Status -ne 'Valid'){[pscustomobject]@{p=$_.FullName;s=[string]$s.Status}}}|ConvertTo-Json -Compress`)).items.filter(y => y && y.p)
            .forEach(y => F(y.s === 'HashMismatch' ? 'warn' : 'info', 'Non signé : ' + nom(y.p), `${y.s} — ${y.p}. Beaucoup de logiciels légitimes ne sont pas signés.`, y.p));
        }
        if (id === 'persist') {
          (await JR(`$o=@();foreach($k in 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'){if(Test-Path $k){$p=Get-ItemProperty $k;foreach($n in ($p.PSObject.Properties|Where-Object{$_.Name -notmatch '^PS'}).Name){$o+=[pscustomobject]@{n=$n;c=[string]$p.$n}}}};$o|ConvertTo-Json -Compress`)).items.filter(y => y && y.c && SUS.test(y.c)).forEach(y => F('warn', 'Démarrage suspect : ' + y.n, y.c));
          (await JR(`Get-ChildItem (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs\\Startup'),(Join-Path $env:ProgramData 'Microsoft\\Windows\\Start Menu\\Programs\\StartUp') -File -Force -EA SilentlyContinue|Where-Object Name -ne 'desktop.ini'|ForEach-Object{[pscustomobject]@{n=$_.Name;p=$_.FullName}}|ConvertTo-Json -Compress`)).items.filter(y => y && y.p).forEach(y => F('info', 'Dossier Démarrage : ' + y.n, y.p, y.p));
          (await JR(`Get-ScheduledTask -EA SilentlyContinue|Where-Object{$_.TaskPath -notlike '\\Microsoft\\*'}|ForEach-Object{$a=$_.Actions|Select-Object -First 1;[pscustomobject]@{n=$_.TaskName;c=([string]$a.Execute+' '+[string]$a.Arguments)}}|ConvertTo-Json -Compress`)).items.filter(y => y && y.c && SUS.test(y.c)).forEach(y => F('warn', 'Tâche planifiée suspecte : ' + y.n, y.c));
        }
        if (id === 'reseau') {
          const h = (await JR(`Get-Content (Join-Path $env:WINDIR 'System32\\drivers\\etc\\hosts') -EA SilentlyContinue|Where-Object{$_ -and $_.Trim() -notmatch '^#'}|ForEach-Object{$_.Trim()}|ConvertTo-Json -Compress`)).items.filter(y => typeof y === 'string' && !/localhost/i.test(y));
          if (h.length > 30) F('info', `Fichier hosts : ${h.length} entrées`, 'Probablement une liste de blocage de pub (courant).'); else if (h.length) F('warn', 'Fichier hosts modifié', h.join('\n') + '\nVérifie que tu reconnais ces entrées : un virus peut rediriger des sites.');
          if ((await reg('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings', 'ProxyEnable')) === '1') F('warn', 'Proxy activé', 'Serveur : ' + ((await reg('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings', 'ProxyServer')) || 'n/d') + '. Vérifie que c\'est voulu.');
        }
        if (id === 'proc') {
          (await JR(`Get-Process -EA SilentlyContinue|Where-Object{$_.Path -match '\\\\Temp\\\\|\\\\Downloads\\\\'}|Select-Object -First 15|ForEach-Object{[pscustomobject]@{n=$_.ProcessName;p=$_.Path}}|ConvertTo-Json -Compress`)).items.filter(y => y && y.p).forEach(y => F('warn', 'Programme lancé depuis Temp/Téléchargements : ' + y.n, y.p, y.p));
        }
        if (id === 'diag') (await API.diagnostic()).filter(y => y.bad).forEach(y => F('warn', y.t, 'Réglage à revoir.', null, y.page));
      } catch (e) { journal.ecrire('Analyse ' + id + ' : ' + e); F('info', 'Étape non terminée', String(e).slice(0, 150)); }
      return out;
    },
    montrer(p) { if (!scanPaths.has(p)) return false; shell.showItemInFolder(p); return true; },
    async virustotal(p) {
      if (!scanPaths.has(p)) return false;
      const r = await ps(`(Get-FileHash -Algorithm SHA256 -LiteralPath '${esc(p)}' -EA SilentlyContinue).Hash`);
      if (!/^[0-9A-Fa-f]{64}$/.test(r.out)) return false; shell.openExternal('https://www.virustotal.com/gui/file/' + r.out.toLowerCase()); return true;
    },
    defenderScan() { exec('powershell.exe -NoProfile -Command "Start-MpScan -ScanType QuickScan"', { windowsHide: true }, () => {}); return true; },
    async sauverTexte({ nom: n, texte }) {
      if (typeof texte !== 'string' || texte.length > 200000) return false;
      const r = await dialog.showSaveDialog(getWin(), { defaultPath: String(n || 'rapport.txt').replace(/[^\w.\-]/g, '_'), filters: [{ name: 'Texte', extensions: ['txt'] }] });
      if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, texte, 'utf8'); return true;
    },
    async reparer(k) {
      if (!['sfc', 'dism', 'reseau', 'trim', 'point', 'restauration'].includes(k)) return { ok: false, t: 'Action inconnue.' };
      if (simu.actif()) { simu.note('réparation ' + k); return { ok: true, t: 'Simulation : rien n\'a été exécuté.' }; }
      const run = (cmd, args, u16) => new Promise(r => execFile(cmd, args, { windowsHide: true, maxBuffer: 1e8, encoding: 'buffer' }, (e, o) => r({ ok: !e, t: Buffer.from(o || '').toString(u16 ? 'utf16le' : 'latin1').replace(/\0/g, '').split(/\r?\n/).map(y => y.trim()).filter(Boolean).slice(-5).join('\n') })));
      if (k === 'sfc') return run('sfc.exe', ['/scannow'], true);
      if (k === 'dism') return run('DISM.exe', ['/Online', '/Cleanup-Image', '/RestoreHealth'], false);
      if (k === 'reseau') { await run('ipconfig.exe', ['/flushdns']); const a = await run('netsh.exe', ['winsock', 'reset']); const b = await run('netsh.exe', ['int', 'ip', 'reset']); return { ok: a.ok && b.ok, t: 'Réseau réinitialisé. Redémarre le PC pour terminer.' }; }
      if (k === 'trim') { const r = await ps('Optimize-Volume -DriveLetter C -ReTrim -EA Stop'); return { ok: r.ok, t: r.ok ? 'TRIM terminé sur C:.' : 'Non applicable (disque dur ou droits insuffisants).' }; }
      if (k === 'point') { const r = await ps("Checkpoint-Computer -Description 'VB OPTI (manuel)' -RestorePointType MODIFY_SETTINGS -EA Stop"); return { ok: r.ok, t: r.ok ? 'Point de restauration créé.' : 'Impossible : ' + r.err.slice(0, 160) }; }
      exec('rstrui.exe'); return { ok: true, t: 'Restauration du système ouverte.' };
    },
    async perfNiveau() { // estimation du niveau du PC (lecture seule, d'après les composants)
      const [m, dk] = await Promise.all([API.materiel(), ps(`Get-PhysicalDisk|ForEach-Object{[string]$_.BusType+'/'+[string]$_.MediaType}`).then(r => r.out)]);
      const c = m.cpu || {}, ram = m.ram || [], g = (m.gpu || []).map(x => x.nom || '').filter(x => !/basic|remote|virtual|parsec|meta/i.test(x)), gn = g.find(x => /nvidia|geforce|radeon|rx |arc /i.test(x)) || g[0] || '';
      const cl = n => Math.max(0, Math.min(100, Math.round(n)));
      const cpu = cl((c.threads || 4) * 3.5 + Math.max(0, ((c.max || 3000) - 3000)) / 1500 * 35);
      const go = ram.reduce((a, r) => a + (r.go || 0), 0), vit = Math.max(0, ...ram.map(r => r.conf || r.rate || 0));
      const rm = cl((go >= 64 ? 90 : go >= 32 ? 80 : go >= 16 ? 60 : go >= 8 ? 30 : 15) + (vit >= 3200 ? 10 : vit && vit <= 2666 ? -5 : 0) + (ram.length >= 2 ? 5 : 0));
      const T = [[/rtx\s*50[89]0|rtx\s*4090|4080|rx\s*7900|rx\s*9070/i, 100], [/rtx\s*(50[67]0|4070|3080|3090)|rx\s*(6800|6900|7800|7700\s*xt|9060)/i, 88], [/rtx\s*(3070|2080|4060\s*ti)|rx\s*(6700|6750|7700)|gtx\s*1080/i, 78], [/rtx\s*(3060|2070|4060|5060)|rx\s*(6600|6650|7600)|gtx\s*1070|rx\s*5700/i, 66], [/rtx\s*2060|gtx\s*1660|gtx\s*1650\s*super|rx\s*(5600|5500|590|580)|gtx\s*1060/i, 50], [/gtx\s*(1650|1050|960|970)|rx\s*(570|560|550)/i, 35], [/uhd|iris|vega\s*\d|intel\(r\)\s*graphics|radeon\(tm\)\s*graphics|radeon\s*graphics/i, 12]];
      const gp = (T.find(([r]) => r.test(gn)) || [0, m.vram ? Math.min(70, m.vram / 1073741824 * 8) : 40])[1];
      const nv = /nvme/i.test(dk), ssd = /ssd/i.test(dk), dq = nv ? 100 : ssd ? 85 : /hdd|unspecified|sata/i.test(dk) ? (ssd ? 85 : 35) : 60;
      const gl = Math.min(cl(gp * .4 + cpu * .3 + rm * .15 + dq * .15), cl(gp + 12)), lab = v => v >= 85 ? 'Excellent' : v >= 70 ? 'Très bon' : v >= 55 ? 'Bon' : v >= 40 ? 'Moyen' : 'Faible';
      const jeu = (nom, req) => { const v = gp * .6 + cpu * .4, e = v >= req + 20 ? 'Très confortable' : v >= req ? 'Confortable' : v >= req - 15 ? 'Limite : baisse les graphismes' : 'Difficile'; return { nom, e }; };
      const rem = []; if (cpu + 25 < gp) rem.push('Ton processeur est plus faible que ta carte graphique : il peut la freiner dans les jeux lourds.'); if (gp + 25 < cpu) rem.push('Ta carte graphique est plus faible que ton processeur : c\'est elle qui limite les FPS.'); if (rm < 55) rem.push('Peu de mémoire ou mémoire lente : 16 Go en double canal est le minimum conseillé.'); if (dq < 60) rem.push('Un SSD accélère nettement le chargement des jeux.');
      return { global: gl, label: lab(gl), parts: [['Processeur', c.nom || 'n/d', cpu, lab(cpu)], ['Carte graphique', gn || 'n/d', cl(gp), lab(gp)], ['Mémoire', go + ' Go' + (vit ? ' · ' + vit + ' MHz' : ''), rm, lab(rm)], ['Stockage', nv ? 'SSD NVMe' : ssd ? 'SSD' : dk ? 'Disque dur' : 'n/d', dq, lab(dq)]], jeux: [jeu('VALORANT', 20), jeu('Fortnite (1080p, élevé)', 55), jeu('GTA V / FiveM', 50)], remarques: rem };
    },
    async machine() { // profil de CETTE machine : marque du processeur / de la carte graphique, portable ou fixe, Windows 10/11
      if (MC.v) return MC.v;
      const [m, ch] = await Promise.all([API.materiel(), ps(`$c=@((Get-CimInstance Win32_SystemEnclosure -EA SilentlyContinue).ChassisTypes);$b=@(Get-CimInstance Win32_Battery -EA SilentlyContinue).Count;[pscustomobject]@{c=$c;b=$b}|ConvertTo-Json -Compress`).then(r => { try { return JSON.parse(r.out); } catch { return {}; } })]);
      const cn = (m.cpu && m.cpu.nom) || '', gl = (m.gpu || []).map(x => x.nom || '').filter(x => !/basic|remote|virtual|parsec|meta/i.test(x));
      const ded = gl.find(x => /nvidia|geforce|rtx|gtx|quadro|radeon\s*(rx|pro)|\barc\b/i.test(x)), gn = ded || gl[0] || '';
      const cpuV = /amd|ryzen|athlon/i.test(cn) ? 'amd' : /intel|core|pentium|celeron/i.test(cn) ? 'intel' : 'autre';
      const gpuV = /nvidia|geforce|rtx|gtx|quadro/i.test(gn) ? 'nvidia' : /radeon|amd/i.test(gn) ? 'amd' : /intel|uhd|iris|arc/i.test(gn) ? 'intel' : 'autre';
      const types = [].concat(ch.c || []), portable = types.some(t => [8, 9, 10, 11, 14, 30, 31, 32].includes(t)) || (ch.b || 0) > 0;
      const bld = parseInt(String(os.release()).split('.')[2], 10) || 0;
      return (MC.v = { cpu: cn, cpuV, gpu: gn, gpuV, hybride: !!ded && gl.length > 1, portable, win11: bld >= 22000, ramGo: (m.ram || []).reduce((a, r) => a + (r.go || 0), 0), carte: (m.bios && m.bios.carte) || '', fab: (m.bios && m.bios.fab) || '' });
    },
    machineCache() { if (!MC.v && !MC.p) MC.p = API.machine().catch(() => {}).finally(() => { MC.p = null; }); return MC.v; },
    biosSupport() { const c = MC.v && MC.v.carte || (MAT.v && MAT.v.bios && MAT.v.bios.carte) || ''; shell.openExternal('https://www.google.com/search?q=' + encodeURIComponent((c || 'carte mère') + ' BIOS support téléchargement')); return true; },
    biosCache() { // dernier diagnostic BIOS connu (relu en arrière-plan au plus toutes les 5 min)
      if (!BD.v || Date.now() - BD.t > 300000) { if (!BD.p) BD.p = API.biosDiag().then(v => { BD.v = v; BD.t = Date.now(); }).catch(() => {}).finally(() => { BD.p = null; }); }
      return BD.v;
    },
    async biosDiag() { // LECTURE SEULE : rien n'est écrit dans le BIOS
      const m = await API.materiel(), D = [], add = (etat, t, d) => D.push({ etat, t, d });
      const x = (await ps(`$s=Get-CimInstance Win32_ComputerSystem;$dg=Get-CimInstance -Namespace root\\Microsoft\\Windows\\DeviceGuard -ClassName Win32_DeviceGuard -EA SilentlyContinue;$sl=Get-CimInstance Win32_PhysicalMemoryArray|Select-Object -First 1;[pscustomobject]@{hv=[string]$s.HypervisorPresent;vbs=@($dg.SecurityServicesRunning);slots=$sl.MemoryDevices}|ConvertTo-Json -Compress`)).out; let z = {}; try { z = JSON.parse(x); } catch {}
      const b = m.bios || {}, c = m.cpu || {}, ram = m.ram || [];
      add(b.mode === 'UEFI' ? 'ok' : 'warn', 'Mode de démarrage', b.mode === 'UEFI' ? 'UEFI : parfait.' : 'Mode « ' + (b.mode || 'inconnu') + ' » : il faut l\'UEFI pour Windows 11 et certains anti-triche.');
      add(m.sb === 'True' ? 'ok' : m.sb === 'False' ? 'warn' : 'info', 'Secure Boot', m.sb === 'True' ? 'Activé.' : m.sb === 'False' ? 'Désactivé : VALORANT et certains jeux peuvent le demander.' : 'Impossible à lire.');
      add(m.tpm === 'True' ? 'ok' : m.tpm === 'False' ? 'warn' : 'info', 'TPM (fTPM / PTT)', m.tpm === 'True' ? 'Présent.' : m.tpm === 'False' ? 'Non détecté : active « fTPM » (AMD) ou « PTT » (Intel) dans le BIOS.' : 'Impossible à lire.');
      add(c.virt === 'True' ? 'ok' : c.virt === 'False' ? 'info' : 'info', 'Virtualisation (SVM / VT-x)', c.virt === 'True' ? 'Activée.' : 'Désactivée. Utile seulement pour émulateurs / machines virtuelles.');
      if (ram.length) { const gr = Math.max(...ram.map(r => r.rate || 0)), cf = Math.max(...ram.map(r => r.conf || 0)); add(cf && gr && cf + 100 < gr ? 'warn' : 'ok', 'Vitesse de la RAM', cf ? `Tourne à ${cf} MHz (barrette annoncée ${gr || '?'} MHz).` + (cf + 100 < gr ? ' Active XMP / DOCP dans le BIOS.' : ' XMP / DOCP semble actif.') : 'Vitesse illisible.');
        add(ram.length >= 2 ? 'ok' : 'warn', 'Double canal (dual channel)', ram.length >= 2 ? ram.length + ' barrettes : double canal possible.' + (z.slots && ram.length === 2 && z.slots >= 4 ? ' Les deux dans les slots A2 et B2 (2e et 4e) est le bon montage.' : '') : '1 seule barrette : mets-en 2 identiques pour gagner des FPS.'); }
      { // fréquence de l'écran : Windows laisse souvent 60 Hz alors que l'écran sait faire plus (lecture seule)
        let hz = null; try { const r = await ps('Add-Type -Name DM -Namespace W -MemberDefinition \'[DllImport("user32.dll")]public static extern bool EnumDisplaySettingsA(string d,int m,byte[] dm);\';$b=New-Object byte[] 156;[BitConverter]::GetBytes([int16]156).CopyTo($b,36);[void][W.DM]::EnumDisplaySettingsA($null,-1,$b);$w=[BitConverter]::ToInt32($b,108);$h=[BitConverter]::ToInt32($b,112);$c=[BitConverter]::ToInt32($b,120);$mx=$c;$i=0;while($true){$d=New-Object byte[] 156;[BitConverter]::GetBytes([int16]156).CopyTo($d,36);if(-not [W.DM]::EnumDisplaySettingsA($null,$i,$d)){break};if([BitConverter]::ToInt32($d,108) -eq $w -and [BitConverter]::ToInt32($d,112) -eq $h){$f=[BitConverter]::ToInt32($d,120);if($f -gt $mx){$mx=$f}};$i++};"$c|$mx|$w|$h"'); const q = String(r.out || '').trim().split('\n').pop().split('|').map(Number); if (q.length === 4 && q[0] > 0) hz = { cur: q[0], max: q[1], w: q[2], h: q[3] }; } catch {}
        if (hz) add(hz.max > hz.cur + 5 ? 'warn' : 'ok', "Fréquence de l'écran", hz.max > hz.cur + 5 ? `Ton écran tourne à ${hz.cur} Hz alors qu'il sait faire ${hz.max} Hz en ${hz.w}×${hz.h}. Réglages Windows → Système → Affichage → Affichage avancé → Fréquence d'actualisation : choisis ${hz.max} Hz (image plus fluide, moins de délai).` : `${hz.cur} Hz en ${hz.w}×${hz.h} : c'est le maximum que Windows propose pour cet écran.`);
        else add('info', "Fréquence de l'écran", "Impossible à lire. Vérifie dans Windows → Affichage avancé que la fréquence est au maximum de ton écran.");
      }
      add('info', 'Resizable BAR (Smart Access Memory)', "VB OPTI ne peut pas le lire de façon fiable. Il se vérifie dans le BIOS (« Above 4G Decoding » + « Re-Size BAR Support » sur Activé) puis dans le logiciel AMD Adrenalin (Performances → Réglages → Smart Access Memory) ou le panneau NVIDIA. Gain de quelques % de FPS sur certains jeux.");
      add(z.hv === 'True' ? 'info' : 'ok', 'Hyperviseur Windows', z.hv === 'True' ? 'Actif (Hyper-V / VBS / WSL). Peut coûter quelques % de FPS.' : 'Inactif : aucun coût.');
      const vb = [].concat(z.vbs || []); add(vb.includes(2) ? 'warn' : 'ok', 'Intégrité de la mémoire (HVCI)', vb.includes(2) ? 'Activée : protège mais coûte parfois 5 à 10 % de FPS. Réglage dans Sécurité Windows > Isolation du noyau.' : 'Désactivée : pas de perte de FPS.');
      const age = b.date ? (Date.now() - new Date(b.date).getTime()) / 86400000 : null;
      add(age == null ? 'info' : age > 730 ? 'warn' : 'ok', 'Version du BIOS', (b.fab || '') + ' ' + (b.ver || '?') + (b.date ? ' du ' + b.date + (age > 730 ? ' : plus de 2 ans, regarde s\'il existe une mise à jour stable.' : ' : récent.') : ''));
      return { carte: b.carte || '', ver: (b.fab || '') + ' ' + (b.ver || ''), date: b.date || '', items: D };
    },
    ouvrir(k) { const u = { pilotes: 'https://www.amd.com/fr/support', pilotesNvidia: 'https://www.nvidia.com/fr-fr/drivers/', pilotesIntel: 'https://www.intel.fr/content/www/fr/fr/download-center/home.html', presentmon: 'https://github.com/GameTechDev/PresentMon/releases' }[k]; if (u) shell.openExternal(u); return !!u; },
    gouvEtat: () => ({ garde: FL().garde || [], tot: store.get('gouvTot') || { parties: 0, calmes: 0 }, actif: !!(cur && cur.gouv), jeu: cur ? cur.jeu : null, debut: cur ? cur.debut : null, calmes: cur && cur.calmes ? cur.calmes.slice(0, 12) : [], nCalmes: cur && cur.calmes ? cur.calmes.length : 0, derCalme: cur && cur.calmes && cur.calmes.length ? cur.calmes[cur.calmes.length - 1] : null, gain: cur ? Math.round(cur.gainCpu || 0) : 0, strict: FL().strict === true, strictJeu: FL().strictJeu || {}, jeux: GAMES.map(g => g.nom), suivi: !!FL().suivi, dern: store.get('gouvDern') || null, on: FL().gouv !== false, boost: !!(FL().actif || FL().lat) }),
    fpsGet: () => ({ ...FL(), apps: APPS, jeux: GAMES.map(g => g.nom) }),
    fpsSet(p) {
      const c = { ...FL() };
      for (const k of ['actif', 'suivi', 'freeze', 'lat', 'conc', 'alerte', 'stream', 'gouv', 'strict', 'timer', 'touchJeu', 'purgeMem']) if (typeof p[k] === 'boolean') c[k] = p[k];
      if (Array.isArray(p.garde)) c.garde = p.garde.map(x => String(x).replace(/\.exe$/i, '').trim()).filter(x => /^[\w.-]{1,40}$/.test(x)).slice(0, 30);
      if (p.strictJeu && typeof p.strictJeu === 'object') { const o = {}; for (const g of GAMES) if (typeof p.strictJeu[g.nom] === 'boolean') o[g.nom] = p.strictJeu[g.nom]; c.strictJeu = o; } // mode strict réglé jeu par jeu
      if (Number.isFinite(p.seuil)) c.seuil = Math.max(60, Math.min(100, Math.round(p.seuil)));
      if (Array.isArray(p.ferme)) c.ferme = p.ferme.filter(x => APPS.includes(x));
      if (p.profils && typeof p.profils === 'object') { const o = {}; for (const g of GAMES) { const x = p.profils[g.nom]; if (x) o[g.nom] = { power: ['', 'perf', 'ultime'].includes(x.power) ? x.power : '', fermer: !!x.fermer }; } c.profils = o; }
      CFG = c; store.set('fps', c); stallMaj(); return true;
    },
    parties: () => store.get('parties') || [],
    analyses: () => store.get('analyses') || [],
    // État du suivi : prouve que la détection fonctionne (jeu en cours, processus vus)
    async suiviEtat() {
      const names = await tl();
      return { cur: cur ? { jeu: cur.jeu, debut: cur.debut } : null, surveilles: GAMES.map(g => g.nom), vus: [...new Set(names.filter(n => GAMES.some(x => GAMES.match(x, n))))].slice(0, 6), actif: !!FL().suivi };
    },
    freezes: () => freezes,
    freezesEtat: () => ({ natif: !!stallProc }),
    demarrageListe: demLst,
    // Renvoie true si Windows a pris le changement, sinon un texte qui explique pourquoi
    async demarrageSet({ h, n, on }) {
      if (simu.actif()) { simu.note('démarrage ' + n + ' → ' + on); return true; }
      if (!['HKCU', 'HKLM'].includes(h) || typeof n !== 'string' || !n || /["\r\n]/.test(n)) return 'Programme invalide.';
      const x = (await demLst()).find(y => y.h === h && y.n === n); if (!x) return "Programme introuvable dans la liste de Windows (il a peut-être été retiré).";
      const key = h + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';
      const w = await ps(`reg add "${key}" /v "${n}" /t REG_BINARY /d ${on ? '020000000000000000000000' : '030000000000000000000000'} /f`);
      if (!w.ok) { journal.ecrire('Démarrage ' + n + ' : ' + (w.err || w.out)); return h === 'HKLM' ? "Windows refuse : ce programme est pour tous les utilisateurs, il faut lancer VB OPTI en administrateur." : 'Windows a refusé la modification (détails dans le journal).'; }
      const y = (await demLst()).find(z => z.h === h && z.n === n); // relecture : vérifie que Windows a bien pris le changement
      if (!y || y.on !== !!on) { journal.ecrire('Démarrage ' + n + ' : écrit mais relu ' + (y ? y.on : 'absent')); return "Windows n'a pas pris le changement en compte."; }
      return true;
    },
    processus: () => J(`Get-Process|Sort-Object WS -Descending|Select-Object -First 30|ForEach-Object{[pscustomobject]@{id=$_.Id;n=$_.ProcessName;mb=[int]($_.WS/1MB);p=[string]$_.PriorityClass}}|ConvertTo-Json -Compress`),
    async priorite_proc({ id, niveau }) {
      if (simu.actif()) { simu.note('priorité ' + id + ' → ' + niveau); return true; }
      if (!Number.isInteger(id) || !['Normal', 'High', 'RealTime'].includes(niveau)) return false;
      // Processus vitaux protégés (jamais modifiés) ; le résultat est relu pour vérifier
      const r = await ps(`$p=Get-Process -Id ${id} -EA Stop;if(@('system','idle','csrss','wininit','winlogon','lsass','services','smss','dwm','registry','memcompression','audiodg','electron','vb opti') -contains $p.ProcessName.ToLower()){'BLOQUE'}else{$p.PriorityClass='${niveau}';[string]$p.PriorityClass}`);
      if (r.out !== niveau) journal.ecrire(`Priorité ${id} : demandé ${niveau}, lu ${r.out || r.err.slice(0, 80)}`);
      return r.out === niveau;
    },
    async sante() {
      const [t, l, m, f] = await Promise.all([si.cpuTemperature(), si.currentLoad(), si.mem(), si.fsSize()]);
      return { temp: t.main, cpu: Math.round(l.currentLoad), ram: Math.round(m.active / m.total * 100), uptime: os.uptime(), disques: f.map(d => ({ n: d.mount, libre: Math.round(100 - d.use), tot: d.size })) };
    },
    dnsEtat: () => J(`Get-NetAdapter|Where-Object Status -eq 'Up'|ForEach-Object{$d=(Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4).ServerAddresses;[pscustomobject]@{a=$_.Name;d=($d -join ',')}}|ConvertTo-Json -Compress`),
    async dnsSet(k) {
      if (simu.actif()) { simu.note('DNS → ' + k); return true; }
      if (k !== 'defaut' && !DNS[k]) return false;
      const av = await API.dnsEtat();
      for (const x of av) await ps(k === 'defaut' ? `Set-DnsClientServerAddress -InterfaceAlias '${esc(x.a)}' -ResetServerAddresses` : `Set-DnsClientServerAddress -InterfaceAlias '${esc(x.a)}' -ServerAddresses ('${DNS[k].join("','")}')`);
      const ap = await API.dnsEtat(); // relecture pour vérifier
      return ap.every(x => k === 'defaut' ? true : DNS[k].every(d => String(x.d).includes(d)));
    },
    async dnsBench() {
      const o = {};
      for (const s of ['1.1.1.1', '8.8.8.8', '9.9.9.9']) o[s] = Number((await ps(`$t=@();foreach($n in 'google.com','wikipedia.org','cloudflare.com'){$t+=(Measure-Command{Resolve-DnsName $n -Server '${s}' -DnsOnly -QuickTimeout -EA SilentlyContinue|Out-Null}).TotalMilliseconds};[int](($t|Measure-Object -Average).Average)`)).out) || null;
      return o;
    },
    disqueDossiers: () => Object.keys(DIRS),
    async disqueTaille(k) { if (!DIRS[k]) return 0; return Number((await ps(`$s=(Get-ChildItem "${DIRS[k]}" -Recurse -Force -File -EA SilentlyContinue|Measure-Object Length -Sum).Sum;[int64]$s`)).out) || 0; },
    programmes: async () => (await progs()).map(({ n, e, mb }) => ({ n, e, mb })),
    async desinstaller(n) { const p = (await progs()).find(x => x.n === n); if (!p) return false; exec(p.u, { windowsHide: false }, () => {}); return true; },
    boite: () => J(`Get-WinEvent -FilterHashtable @{LogName='System','Application';Level=1,2;StartTime=(Get-Date).AddDays(-3)} -MaxEvents 40 -EA SilentlyContinue|ForEach-Object{$m=([string]$_.Message) -replace '\\s+',' ';[pscustomobject]@{t=$_.TimeCreated.ToString('dd/MM HH:mm');s=$_.ProviderName;i=$_.Id;m=$m.Substring(0,[math]::Min(140,$m.Length))}}|ConvertTo-Json -Compress`),
    ventilateurs: () => J(`Get-CimInstance Win32_Fan -EA SilentlyContinue|ForEach-Object{[pscustomobject]@{n=$_.Name;s=$_.Status}}|ConvertTo-Json -Compress`),
    async diagnostic() {
      const [s, h, d] = await Promise.all([API.etat(), API.sante(), demLst()]), L = [];
      const add = (bad, t, page, ok) => L.push({ bad, t: bad ? t : ok, page });
      add(h.ram > 85, `RAM utilisée à ${h.ram} % : ferme des applications gourmandes.`, 'cpu', `RAM correcte (${h.ram} %).`);
      for (const x of h.disques) add(x.libre < 15, `Disque ${x.n} presque plein (${x.libre} % libre) : libère de la place.`, 'disque', `Disque ${x.n} : ${x.libre} % libre.`);
      add(h.uptime > 7 * 86400, `PC allumé depuis ${Math.floor(h.uptime / 86400)} jours : un redémarrage aide.`, null, 'Durée depuis le dernier démarrage correcte.');
      add(!s.checks[0].ok, 'Beaucoup de processus en arrière-plan.', 'cpu', 'Peu de processus en arrière-plan.');
      add(!['perf', 'ultime'].includes(s.e.power), "Plan d'alimentation pas assez performant.", 'smart', "Plan d'alimentation performant.");
      add(s.e.dvr !== 'off', 'Game DVR / enregistrement en arrière-plan actif.', 'smart', 'Enregistrement en arrière-plan coupé.');
      add(s.e.gamemode !== 'on', 'Mode Jeu Windows désactivé.', 'smart', 'Mode Jeu activé.');
      add(s.e.souris !== 'pose', "Accélération de la souris encore active (gênant en visée).", 'input', 'Accélération de la souris désactivée.');
      const na = d.filter(x => x.on).length; add(na > 8, `${na} programmes au démarrage : désactive ceux dont tu n'as pas besoin.`, 'demarrage', `${na} programme(s) au démarrage.`);
      return L;
    },
  };
};
