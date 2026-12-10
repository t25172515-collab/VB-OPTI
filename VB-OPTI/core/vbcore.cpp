// VB OPTI - noyau natif (C++). Petit programme appelé par l'application : rapide, sans PowerShell.
// Commandes : ver | procs | prio <classe> <nom>... | fond --bas <nom>... --haut <nom>... | setprio <pid> <classe> | kill <nom> | stall [seuil_ms] | timer | eco <nom>... | ecopid <on|reset> <pid>... | regget <clé> <nom> | regset <clé> <nom> <nombre> | regdel <clé> <nom>
//             size <dossier>... | clean <dossier>...
// Règles de sécurité : jamais de réseau, jamais d'écriture ailleurs que dans le registre demandé,
// et « clean » refuse les dossiers système / racines / chemins avec « .. ».
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#include <tlhelp32.h>
#include <psapi.h>
#include <mmsystem.h>
#include <winioctl.h>
#include <evntrace.h>
#include <evntcons.h>
#include <algorithm>
#include <winsock2.h>
#include <ws2tcpip.h>
#include <iphlpapi.h>
#include <icmpapi.h>
#include <setupapi.h>
#include <wbemidl.h>
#include <objbase.h>
#include <pdh.h>
#include <pdhmsg.h>
#include <string>
#include <vector>
#include <map>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <cwctype>

typedef std::wstring W;

static std::string u8(const W& w) {
  if (w.empty()) return std::string();
  int n = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s((size_t)n, '\0');
  WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), &s[0], n, nullptr, nullptr);
  return s;
}
static void out(const std::string& s) {
  HANDLE h = GetStdHandle(STD_OUTPUT_HANDLE);
  DWORD n = 0;
  if (h && h != INVALID_HANDLE_VALUE && !s.empty()) WriteFile(h, s.data(), (DWORD)s.size(), &n, nullptr);
}
static void err(const std::string& s) {
  HANDLE h = GetStdHandle(STD_ERROR_HANDLE);
  DWORD n = 0;
  if (h && h != INVALID_HANDLE_VALUE && !s.empty()) WriteFile(h, s.data(), (DWORD)s.size(), &n, nullptr);
}

// ---------- Registre ----------
static bool parseKey(const W& p, HKEY& root, W& sub) {
  size_t i = p.find(L'\\');
  W r = (i == W::npos) ? p : p.substr(0, i);
  sub = (i == W::npos) ? W() : p.substr(i + 1);
  if (!r.empty() && r.back() == L':') r.pop_back();
  for (auto& c : r) c = (wchar_t)towupper(c);
  if (r == L"HKCU" || r == L"HKEY_CURRENT_USER") root = HKEY_CURRENT_USER;
  else if (r == L"HKLM" || r == L"HKEY_LOCAL_MACHINE") root = HKEY_LOCAL_MACHINE;
  else return false;
  return true;
}
static int regget(const W& p, const W& n) {
  HKEY root; W sub;
  if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; }
  HKEY k;
  if (RegOpenKeyExW(root, sub.c_str(), 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return 0; // clé absente = pas de valeur
  DWORD type = 0, size = 0;
  if (RegQueryValueExW(k, n.c_str(), nullptr, &type, nullptr, &size) != ERROR_SUCCESS) { RegCloseKey(k); return 0; }
  if (type == REG_DWORD && size == 4) {
    DWORD v = 0; size = 4;
    if (RegQueryValueExW(k, n.c_str(), nullptr, &type, (LPBYTE)&v, &size) == ERROR_SUCCESS) out(std::to_string((unsigned long)v));
  } else if (type == REG_SZ || type == REG_EXPAND_SZ) {
    std::vector<wchar_t> b(size / 2 + 2, 0); DWORD sz = size;
    if (RegQueryValueExW(k, n.c_str(), nullptr, &type, (LPBYTE)b.data(), &sz) == ERROR_SUCCESS) out(u8(W(b.data())));
  }
  RegCloseKey(k);
  return 0;
}
static int regset(const W& p, const W& n, const W& val) {
  HKEY root; W sub;
  if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; }
  wchar_t* fin = nullptr;
  unsigned long long x = wcstoull(val.c_str(), &fin, 10);
  if (val.empty() || (fin && *fin)) { err("valeur invalide"); return 2; }
  HKEY k; DWORD disp = 0;
  LONG r = RegCreateKeyExW(root, sub.c_str(), 0, nullptr, 0, KEY_SET_VALUE | KEY_WOW64_64KEY, nullptr, &k, &disp);
  if (r != ERROR_SUCCESS) { err("ouverture refusee (" + std::to_string((long)r) + ")"); return 2; }
  DWORD v = (DWORD)x;
  r = RegSetValueExW(k, n.c_str(), 0, REG_DWORD, (const BYTE*)&v, sizeof(v));
  RegCloseKey(k);
  if (r != ERROR_SUCCESS) { err("ecriture refusee (" + std::to_string((long)r) + ")"); return 2; }
  return 0;
}
static int regdel(const W& p, const W& n) {
  HKEY root; W sub;
  if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; }
  HKEY k;
  if (RegOpenKeyExW(root, sub.c_str(), 0, KEY_SET_VALUE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return 0;
  LONG r = RegDeleteValueW(k, n.c_str());
  RegCloseKey(k);
  if (r != ERROR_SUCCESS && r != ERROR_FILE_NOT_FOUND) { err("suppression refusee (" + std::to_string((long)r) + ")"); return 2; }
  return 0;
}


// ---------- Registre : texte, binaire, réseau (Nagle), souris ----------
static int regsetsz(const W& p, const W& n, const W& val) {
  HKEY root; W sub;
  if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; }
  HKEY k; DWORD disp = 0;
  LONG r = RegCreateKeyExW(root, sub.c_str(), 0, nullptr, 0, KEY_SET_VALUE | KEY_WOW64_64KEY, nullptr, &k, &disp);
  if (r != ERROR_SUCCESS) { err("ouverture refusee (" + std::to_string((long)r) + ")"); return 2; }
  r = RegSetValueExW(k, n.c_str(), 0, REG_SZ, (const BYTE*)val.c_str(), (DWORD)((val.size() + 1) * sizeof(wchar_t)));
  RegCloseKey(k);
  if (r != ERROR_SUCCESS) { err("ecriture refusee (" + std::to_string((long)r) + ")"); return 2; }
  return 0;
}
static int regsetbin(const W& p, const W& n, const W& hex) {
  HKEY root; W sub;
  if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; }
  std::vector<BYTE> b; W cur;
  for (size_t i = 0; i <= hex.size(); i++) {
    if (i == hex.size() || hex[i] == L',') {
      if (cur.empty()) { err("valeur invalide"); return 2; }
      wchar_t* fin = nullptr; unsigned long x = wcstoul(cur.c_str(), &fin, 16);
      if ((fin && *fin) || x > 255) { err("valeur invalide"); return 2; }
      b.push_back((BYTE)x); cur.clear();
    } else cur += hex[i];
  }
  HKEY k; DWORD disp = 0;
  LONG r = RegCreateKeyExW(root, sub.c_str(), 0, nullptr, 0, KEY_SET_VALUE | KEY_WOW64_64KEY, nullptr, &k, &disp);
  if (r != ERROR_SUCCESS) { err("ouverture refusee (" + std::to_string((long)r) + ")"); return 2; }
  r = RegSetValueExW(k, n.c_str(), 0, REG_BINARY, b.data(), (DWORD)b.size());
  RegCloseKey(k);
  if (r != ERROR_SUCCESS) { err("ecriture refusee (" + std::to_string((long)r) + ")"); return 2; }
  return 0;
}
static int reggetbin(const W& p, const W& n) {
  HKEY root; W sub;
  if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; }
  HKEY k;
  if (RegOpenKeyExW(root, sub.c_str(), 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return 0;
  DWORD type = 0, size = 0;
  if (RegQueryValueExW(k, n.c_str(), nullptr, &type, nullptr, &size) == ERROR_SUCCESS && type == REG_BINARY && size > 0) {
    std::vector<BYTE> b(size); DWORD sz = size;
    if (RegQueryValueExW(k, n.c_str(), nullptr, &type, b.data(), &sz) == ERROR_SUCCESS) {
      std::string o; char t[8];
      for (DWORD i = 0; i < sz; i++) { snprintf(t, sizeof t, i ? ",%02X" : "%02X", b[i]); o += t; }
      out(o);
    }
  }
  RegCloseKey(k);
  return 0;
}
// Nagle : interfaces réseau actives (adresse IP présente)
static bool ifActive(HKEY k) {
  wchar_t b[256]; DWORD sz = sizeof b, type = 0;
  if (RegQueryValueExW(k, L"DhcpIPAddress", nullptr, &type, (LPBYTE)b, &sz) == ERROR_SUCCESS && (type == REG_SZ || type == REG_MULTI_SZ) && b[0]) return true;
  sz = sizeof b; type = 0;
  if (RegQueryValueExW(k, L"IPAddress", nullptr, &type, (LPBYTE)b, &sz) == ERROR_SUCCESS && (type == REG_SZ || type == REG_MULTI_SZ) && b[0] && W(b) != L"0.0.0.0") return true;
  return false;
}
static int nagleCmd(const std::vector<W>& a) {
  if (a.size() != 1) { err("usage: nagle get|on|off"); return 2; }
  HKEY base;
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces", 0, KEY_ENUMERATE_SUB_KEYS | KEY_WOW64_64KEY, &base) != ERROR_SUCCESS) { if (a[0] == L"get") out("False"); return 0; }
  int actifs = 0, bons = 0, echecs = 0;
  wchar_t name[256];
  for (DWORD i = 0;; i++) {
    DWORD ln = 256;
    if (RegEnumKeyExW(base, i, name, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break;
    HKEY k;
    REGSAM acc = KEY_QUERY_VALUE | KEY_WOW64_64KEY;
    if (a[0] != L"get") acc |= KEY_SET_VALUE;
    if (RegOpenKeyExW(base, name, 0, acc, &k) != ERROR_SUCCESS) { if (a[0] != L"get") echecs++; continue; }
    if (a[0] == L"off") {
      RegDeleteValueW(k, L"TcpAckFrequency"); RegDeleteValueW(k, L"TCPNoDelay");
    } else if (ifActive(k)) {
      actifs++;
      if (a[0] == L"on") {
        DWORD v = 1;
        if (RegSetValueExW(k, L"TcpAckFrequency", 0, REG_DWORD, (const BYTE*)&v, sizeof v) != ERROR_SUCCESS || RegSetValueExW(k, L"TCPNoDelay", 0, REG_DWORD, (const BYTE*)&v, sizeof v) != ERROR_SUCCESS) echecs++;
      } else {
        DWORD v1 = 0, v2 = 0, sz = 4, type = 0;
        bool ok1 = RegQueryValueExW(k, L"TcpAckFrequency", nullptr, &type, (LPBYTE)&v1, &sz) == ERROR_SUCCESS && v1 == 1;
        sz = 4; bool ok2 = RegQueryValueExW(k, L"TCPNoDelay", nullptr, &type, (LPBYTE)&v2, &sz) == ERROR_SUCCESS && v2 == 1;
        if (ok1 && ok2) bons++;
      }
    }
    RegCloseKey(k);
  }
  RegCloseKey(base);
  if (a[0] == L"get") out(actifs > 0 && bons == actifs ? "True" : "False");
  return echecs ? 2 : 0;
}
static int spiCmd(const std::vector<W>& a) {
  if (a.size() != 3) { err("usage: spi <seuil1> <seuil2> <accel>"); return 2; }
  int v[3];
  for (int i = 0; i < 3; i++) { wchar_t* fin = nullptr; long x = wcstol(a[i].c_str(), &fin, 10); if (a[i].empty() || (fin && *fin) || x < 0 || x > 20) { err("valeur invalide"); return 2; } v[i] = (int)x; }
  if (!SystemParametersInfoW(SPI_SETMOUSE, 0, v, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE)) { err("SystemParametersInfo a echoue"); return 2; }
  return 0;
}


// ---------- Ping (ICMP, sans PowerShell) et fréquence d'écran ----------
static int pingCmd(const std::vector<W>& a) {
  if (a.size() < 2) { err("usage: ping <hote> <nombre> [delai_ms]"); return 2; }
  wchar_t* fin = nullptr; long n = wcstol(a[1].c_str(), &fin, 10);
  if (a[1].empty() || (fin && *fin) || n < 1 || n > 50) { err("nombre invalide"); return 2; }
  long delai = 2000;
  if (a.size() > 2) { fin = nullptr; delai = wcstol(a[2].c_str(), &fin, 10); if (a[2].empty() || (fin && *fin) || delai < 100 || delai > 10000) { err("delai invalide"); return 2; } }
  WSADATA wd; if (WSAStartup(MAKEWORD(2, 2), &wd) != 0) { err("winsock indisponible"); return 2; }
  ADDRINFOW hints = {}; hints.ai_family = AF_INET; ADDRINFOW* res = nullptr;
  if (GetAddrInfoW(a[0].c_str(), nullptr, &hints, &res) != 0 || !res) { WSACleanup(); err("hote introuvable"); return 2; }
  IPAddr ip = ((sockaddr_in*)res->ai_addr)->sin_addr.S_un.S_addr;
  FreeAddrInfoW(res);
  HANDLE h = IcmpCreateFile();
  if (h == INVALID_HANDLE_VALUE) { WSACleanup(); err("icmp indisponible"); return 2; }
  char data[32] = "VBOPTI-PING-0123456789ABCDEFGH"; std::vector<BYTE> rep(sizeof(ICMP_ECHO_REPLY) + sizeof data + 8);
  std::string o;
  for (long i = 0; i < n; i++) {
    DWORD r = IcmpSendEcho(h, ip, data, (WORD)sizeof data, nullptr, rep.data(), (DWORD)rep.size(), (DWORD)delai);
    if (r > 0) { ICMP_ECHO_REPLY* e = (ICMP_ECHO_REPLY*)rep.data(); if (e->Status == IP_SUCCESS) { if (!o.empty()) o += ","; o += std::to_string((unsigned long)e->RoundTripTime); } }
    if (i + 1 < n) Sleep(150);
  }
  IcmpCloseHandle(h); WSACleanup();
  out(o);
  return 0;
}
static int hzCmd() {
  DEVMODEW dm = {}; dm.dmSize = sizeof dm;
  if (!EnumDisplaySettingsW(nullptr, ENUM_CURRENT_SETTINGS, &dm)) { err("ecran illisible"); return 2; }
  out(std::to_string((unsigned long)dm.dmDisplayFrequency));
  return 0;
}

// ---------- Processus ----------
static int procs() {
  HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (s == INVALID_HANDLE_VALUE) { err("snapshot impossible"); return 2; }
  PROCESSENTRY32W e; e.dwSize = sizeof(e);
  std::string o;
  if (Process32FirstW(s, &e)) do { o += u8(e.szExeFile); o += '\n'; } while (Process32NextW(s, &e));
  CloseHandle(s);
  out(o);
  return 0;
}

// ---------- Dossiers ----------
static W expand(const W& p) {
  DWORD n = ExpandEnvironmentStringsW(p.c_str(), nullptr, 0);
  if (!n) return p;
  std::vector<wchar_t> b(n + 1, 0);
  ExpandEnvironmentStringsW(p.c_str(), b.data(), n + 1);
  W r(b.data());
  while (r.size() > 3 && (r.back() == L'\\' || r.back() == L'/')) r.pop_back();
  return r;
}
static bool isLink(DWORD a) { return (a & FILE_ATTRIBUTE_REPARSE_POINT) != 0; }

static uint64_t sizeOf(const W& dir, int depth) {
  if (depth > 40) return 0;
  uint64_t t = 0;
  WIN32_FIND_DATAW f;
  HANDLE h = FindFirstFileExW((dir + L"\\*").c_str(), FindExInfoBasic, &f, FindExSearchNameMatch, nullptr, FIND_FIRST_EX_LARGE_FETCH);
  if (h == INVALID_HANDLE_VALUE) return 0;
  do {
    if (!wcscmp(f.cFileName, L".") || !wcscmp(f.cFileName, L"..")) continue;
    if (f.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) { if (!isLink(f.dwFileAttributes)) t += sizeOf(dir + L"\\" + f.cFileName, depth + 1); }
    else t += ((uint64_t)f.nFileSizeHigh << 32) | f.nFileSizeLow;
  } while (FindNextFileW(h, &f));
  FindClose(h);
  return t;
}

// Supprime le contenu (pas le dossier lui-même). Ce qui est utilisé par Windows est simplement ignoré.
static void viderDossier(const W& dir, int depth) {
  if (depth > 40) return;
  WIN32_FIND_DATAW f;
  HANDLE h = FindFirstFileExW((dir + L"\\*").c_str(), FindExInfoBasic, &f, FindExSearchNameMatch, nullptr, 0);
  if (h == INVALID_HANDLE_VALUE) return;
  std::vector<std::pair<W, DWORD>> l;
  do {
    if (!wcscmp(f.cFileName, L".") || !wcscmp(f.cFileName, L"..")) continue;
    l.push_back({ W(f.cFileName), f.dwFileAttributes });
  } while (FindNextFileW(h, &f));
  FindClose(h);
  for (auto& e : l) {
    W full = dir + L"\\" + e.first;
    if (e.second & FILE_ATTRIBUTE_DIRECTORY) {
      if (isLink(e.second)) { RemoveDirectoryW(full.c_str()); continue; } // lien : on retire le lien, jamais la cible
      viderDossier(full, depth + 1);
      RemoveDirectoryW(full.c_str());
    } else {
      if (e.second & FILE_ATTRIBUTE_READONLY) SetFileAttributesW(full.c_str(), FILE_ATTRIBUTE_NORMAL);
      DeleteFileW(full.c_str());
    }
  }
}

static W minus(W s) { for (auto& c : s) c = (wchar_t)towlower(c); return s; }
static bool sur(const W& p) { // chemin autorisé pour « clean » ?
  if (p.size() < 8) return false;
  if (p.find(L"..") != W::npos) return false;
  if (p.size() < 3 || p[1] != L':' || p[2] != L'\\') return false;
  int comp = 0; size_t i = 3;
  while (i < p.size()) { size_t j = p.find(L'\\', i); if (j == W::npos) j = p.size(); if (j > i) comp++; i = j + 1; }
  if (comp < 2) return false;
  const wchar_t* interdits[] = { L"USERPROFILE", L"WINDIR", L"SystemRoot", L"ProgramFiles", L"ProgramFiles(x86)", L"ProgramData", L"SystemDrive", L"HOMEPATH", L"PUBLIC", L"ALLUSERSPROFILE" };
  W m = minus(p);
  for (auto v : interdits) {
    W x = minus(expand(W(L"%") + v + L"%"));
    if (x.size() > 3 && x[0] != L'%' && m == x) return false;
  }
  W users = minus(expand(L"%SystemDrive%\\Users"));
  if (m == users) return false;
  return true;
}

static int sizeCmd(const std::vector<W>& a) {
  uint64_t t = 0;
  for (auto& d : a) { W p = expand(d); if (p.find(L"..") != W::npos) continue; t += sizeOf(p, 0); }
  out(std::to_string((unsigned long long)t));
  return 0;
}
static int cleanCmd(const std::vector<W>& a) {
  uint64_t avant = 0, apres = 0; int refus = 0;
  for (auto& d : a) {
    W p = expand(d);
    if (!sur(p)) { refus++; continue; }
    DWORD at = GetFileAttributesW(p.c_str());
    if (at == INVALID_FILE_ATTRIBUTES || !(at & FILE_ATTRIBUTE_DIRECTORY) || isLink(at)) continue;
    avant += sizeOf(p, 0);
    viderDossier(p, 0);
    apres += sizeOf(p, 0);
  }
  out(std::to_string((unsigned long long)(avant > apres ? avant - apres : 0)));
  if (refus) err("dossiers refuses : " + std::to_string(refus));
  return 0;
}

// ---------- Priorités et applications (FPS Boost) ----------
static bool joker(const W& t, const W& p, size_t i = 0, size_t j = 0) { // comparaison sans casse, « * » = n'importe quoi
  while (j < p.size()) {
    if (p[j] == L'*') { for (size_t k = i; k <= t.size(); k++) if (joker(t, p, k, j + 1)) return true; return false; }
    if (i >= t.size() || towlower(t[i]) != towlower(p[j])) return false;
    i++; j++;
  }
  return i == t.size();
}
static W baseNom(const W& exe) { // « chrome.exe » -> « chrome » (comme le nom de processus de Windows)
  if (exe.size() > 4 && minus(exe.substr(exe.size() - 4)) == L".exe") return exe.substr(0, exe.size() - 4);
  return exe;
}
struct Proc { DWORD pid; W nom; };
static std::vector<Proc> listeProcs(const std::vector<W>& motifs) {
  std::vector<Proc> r;
  HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (s == INVALID_HANDLE_VALUE) return r;
  PROCESSENTRY32W e; e.dwSize = sizeof(e);
  DWORD moi = GetCurrentProcessId();
  if (Process32FirstW(s, &e)) do {
    if (e.th32ProcessID == moi || e.th32ProcessID == 0 || e.th32ProcessID == 4) continue;
    W b = baseNom(e.szExeFile);
    for (auto& m : motifs) if (joker(b, m)) { r.push_back({ e.th32ProcessID, b }); break; }
  } while (Process32NextW(s, &e));
  CloseHandle(s);
  return r;
}
static bool classeVers(const W& n, DWORD& c) {
  W m = minus(n);
  if (m == L"idle") c = IDLE_PRIORITY_CLASS;
  else if (m == L"belownormal") c = BELOW_NORMAL_PRIORITY_CLASS;
  else if (m == L"normal") c = NORMAL_PRIORITY_CLASS;
  else if (m == L"abovenormal") c = ABOVE_NORMAL_PRIORITY_CLASS;
  else if (m == L"high") c = HIGH_PRIORITY_CLASS;
  else return false; // pas de « temps réel » : trop risqué
  return true;
}
static const char* classeNom(DWORD c) {
  switch (c) {
    case IDLE_PRIORITY_CLASS: return "Idle";
    case BELOW_NORMAL_PRIORITY_CLASS: return "BelowNormal";
    case NORMAL_PRIORITY_CLASS: return "Normal";
    case ABOVE_NORMAL_PRIORITY_CLASS: return "AboveNormal";
    case HIGH_PRIORITY_CLASS: return "High";
  }
  return nullptr;
}
static bool protege(const W& b) { // jamais touchés, même si demandé
  const wchar_t* l[] = { L"system", L"idle", L"registry", L"smss", L"csrss", L"wininit", L"winlogon", L"lsass", L"services", L"svchost", L"dwm", L"explorer", L"fontdrvhost", L"MsMpEng" };
  W m = minus(b);
  for (auto x : l) if (m == minus(x)) return true;
  return false;
}
static int prioCmd(const std::vector<W>& a) {
  DWORD c;
  if (a.size() < 2 || !classeVers(a[0], c)) { err("classe invalide"); return 2; }
  std::vector<W> m(a.begin() + 1, a.end());
  int n = 0;
  for (auto& p : listeProcs(m)) {
    if (protege(p.nom)) continue;
    HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, p.pid);
    if (!h) continue;
    if (SetPriorityClass(h, c)) n++;
    CloseHandle(h);
  }
  out(std::to_string(n));
  return 0;
}
static int fondCmd(const std::vector<W>& a) {
  std::vector<W> bas, haut; int mode = 0;
  for (auto& x : a) { if (x == L"--bas") mode = 1; else if (x == L"--haut") mode = 2; else if (mode == 1) bas.push_back(x); else if (mode == 2) haut.push_back(x); }
  std::string o = "[";
  bool premier = true;
  for (int pass = 0; pass < 2; pass++) {
    const std::vector<W>& m = pass == 0 ? bas : haut;
    if (m.empty()) continue;
    DWORD cible = pass == 0 ? BELOW_NORMAL_PRIORITY_CLASS : ABOVE_NORMAL_PRIORITY_CLASS;
    for (auto& p : listeProcs(m)) {
      if (protege(p.nom)) continue;
      HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION | PROCESS_SET_QUOTA, FALSE, p.pid);
      if (!h) continue;
      DWORD avant = GetPriorityClass(h);
      const char* nom = classeNom(avant);
      if (nom && SetPriorityClass(h, cible)) {
        // (plus de vidage de la mémoire de travail : au démarrage de Windows ça saturait le disque et le PC se figeait)
        if (!premier) o += ",";
        o += "{\"i\":" + std::to_string((unsigned long)p.pid) + ",\"p\":\"" + nom + "\"}";
        premier = false;
      }
      CloseHandle(h);
    }
  }
  o += "]";
  out(o);
  return 0;
}
static int setPrioCmd(const std::vector<W>& a) {
  DWORD c;
  if (a.size() != 2 || !classeVers(a[1], c)) { err("arguments invalides"); return 2; }
  wchar_t* fin = nullptr; unsigned long pid = wcstoul(a[0].c_str(), &fin, 10);
  if (a[0].empty() || (fin && *fin) || pid == 0) { err("pid invalide"); return 2; }
  HANDLE h = OpenProcess(PROCESS_SET_INFORMATION, FALSE, (DWORD)pid);
  if (!h) return 0; // le processus n'existe plus : rien à remettre
  SetPriorityClass(h, c);
  CloseHandle(h);
  return 0;
}
static int killCmd(const std::vector<W>& a) {
  if (a.size() != 1) { err("un seul nom attendu"); return 2; }
  if (a[0].find(L'*') != W::npos || a[0].empty() || protege(a[0])) { err("nom refuse"); return 2; }
  std::vector<W> m{ a[0] };
  bool premier = true;
  for (auto& p : listeProcs(m)) {
    if (protege(p.nom)) continue;
    HANDLE h = OpenProcess(PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, p.pid);
    if (!h) continue;
    if (premier) { // chemin du premier exemplaire, pour pouvoir le relancer après la partie
      wchar_t b[MAX_PATH * 2]; DWORD n = MAX_PATH * 2;
      if (QueryFullProcessImageNameW(h, 0, b, &n)) out(u8(W(b, n)));
      premier = false;
    }
    TerminateProcess(h, 1);
    CloseHandle(h);
  }
  return 0;
}


// ---------- Latence : minuteur système précis et fin de la « mise en économie » du jeu ----------
// timer : demande un minuteur à 0,5 ms (comme un jeu bien codé) et le garde tant que l'appli qui nous a lancés est ouverte.
//         (remplace le petit programme PowerShell d'avant : plus léger, aucune fenêtre, plus fiable)
// eco <noms...> : retire au jeu la « limitation d'énergie » (EcoQoS / Power Throttling) de Windows 11, qui peut ralentir ses fils d'exécution.
typedef LONG (WINAPI *NtSetTimerResolution_t)(ULONG, BOOLEAN, PULONG);
struct PowerThrottle { ULONG Version; ULONG ControlMask; ULONG StateMask; };
typedef BOOL (WINAPI *SetProcessInformation_t)(HANDLE, int, LPVOID, DWORD);
static int timerCmd(const std::vector<W>&) {
  ULONG actuel = 0; bool ok = false;
  HMODULE nt = GetModuleHandleW(L"ntdll.dll");
  NtSetTimerResolution_t f = nt ? (NtSetTimerResolution_t)GetProcAddress(nt, "NtSetTimerResolution") : nullptr;
  if (f && f(5000, TRUE, &actuel) == 0) ok = true; else { timeBeginPeriod(1); actuel = 10000; ok = true; }
  out("ok " + std::to_string(actuel / 10) + "us");
  HANDLE in = GetStdHandle(STD_INPUT_HANDLE);
  for (;;) {
    Sleep(1000);
    DWORD n = 0;
    if (in && in != INVALID_HANDLE_VALUE && GetFileType(in) == FILE_TYPE_PIPE && !PeekNamedPipe(in, nullptr, 0, nullptr, &n, nullptr)) break;
  }
  if (f) { ULONG x = 0; f(5000, FALSE, &x); } else timeEndPeriod(1);
  return ok ? 0 : 1;
}
static int ecoCmd(const std::vector<W>& a) {
  if (a.empty()) { err("noms attendus"); return 2; }
  HMODULE k = GetModuleHandleW(L"kernel32.dll");
  SetProcessInformation_t spi = k ? (SetProcessInformation_t)GetProcAddress(k, "SetProcessInformation") : nullptr;
  if (!spi) { out("0"); return 0; } // Windows trop ancien : rien à faire
  int n = 0;
  for (auto& p : listeProcs(a)) {
    if (protege(p.nom)) continue;
    HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, p.pid);
    if (!h) continue;
    PowerThrottle t = { 1, 0x1 /* PROCESS_POWER_THROTTLING_EXECUTION_SPEED */, 0 /* 0 = jamais limité */ };
    if (spi(h, 4 /* ProcessPowerThrottling */, &t, sizeof(t))) n++;
    CloseHandle(h);
  }
  out(std::to_string(n));
  return 0;
}


// ecopid <on|reset> <pid>... : met des processus précis en « économie » (on) ou les remet au choix de Windows (reset).
// Sert à rendre VB OPTI lui-même le plus discret possible pendant une partie.
static int ecoPidCmd(const std::vector<W>& a) {
  if (a.size() < 2 || (a[0] != L"on" && a[0] != L"reset")) { err("on|reset puis des pid"); return 2; }
  bool on = a[0] == L"on";
  HMODULE k = GetModuleHandleW(L"kernel32.dll");
  SetProcessInformation_t spi = k ? (SetProcessInformation_t)GetProcAddress(k, "SetProcessInformation") : nullptr;
  if (!spi) { out("0"); return 0; }
  int n = 0;
  for (size_t i = 1; i < a.size(); i++) {
    DWORD pid = (DWORD)wcstoul(a[i].c_str(), nullptr, 10); if (!pid || pid == GetCurrentProcessId()) continue;
    HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!h) continue;
    PowerThrottle t = { 1, on ? 0x1u : 0x0u, on ? 0x1u : 0x0u };
    if (spi(h, 4, &t, sizeof(t))) n++;
    CloseHandle(h);
  }
  out(std::to_string(n));
  return 0;
}


// ---------- « calme » : les applications en fond (navigateur, Discord…) deviennent discrètes pour la mémoire, le disque et le processeur ----------
// on  : priorité mémoire très basse (leurs pages sont reprises en premier), priorité disque très basse, limitées aux 2 derniers cœurs logiques
// off : tout remis (priorité mémoire/disque normales, tous les cœurs). Les processus Windows sont protégés et ne sont jamais touchés.
typedef LONG (NTAPI *NtSetInformationProcess_t)(HANDLE, ULONG, PVOID, ULONG);
struct MemPrio { ULONG MemoryPriority; };
static NtSetInformationProcess_t ntSetInfo() { HMODULE n = GetModuleHandleW(L"ntdll.dll"); return n ? (NtSetInformationProcess_t)GetProcAddress(n, "NtSetInformationProcess") : nullptr; }
static void prioMemIo(HANDLE h, ULONG mem, ULONG io) {
  HMODULE k = GetModuleHandleW(L"kernel32.dll");
  SetProcessInformation_t spi = k ? (SetProcessInformation_t)GetProcAddress(k, "SetProcessInformation") : nullptr;
  if (spi) { MemPrio m = { mem }; spi(h, 0, &m, sizeof(m)); }          // ProcessMemoryPriority
  NtSetInformationProcess_t nt = ntSetInfo();
  if (nt) { ULONG v = io; nt(h, 33, &v, sizeof(v)); }                  // ProcessIoPriority
}
static int calmeCmd(const std::vector<W>& a) {
  if (a.size() < 2 || (a[0] != L"on" && a[0] != L"off")) { err("on|off puis des noms"); return 2; }
  bool on = a[0] == L"on";
  std::vector<W> m(a.begin() + 1, a.end());
  int n = 0;
  for (auto& p : listeProcs(m)) {
    if (protege(p.nom)) continue;
    HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION, FALSE, p.pid);
    if (!h) continue;
    prioMemIo(h, on ? 1 : 5, on ? 0 : 2);
    DWORD_PTR pm = 0, sm = 0;
    if (GetProcessAffinityMask(h, &pm, &sm) && sm) {
      int cpus = 0; for (DWORD_PTR x = sm; x; x >>= 1) cpus += (int)(x & 1);
      if (!on) SetProcessAffinityMask(h, sm);
      else if (cpus >= 8) { // les 2 derniers cœurs logiques : le jeu garde les autres
        DWORD_PTR bit = (DWORD_PTR)1 << (sizeof(DWORD_PTR) * 8 - 1), nouv = 0; int pris = 0;
        for (; bit && pris < 2; bit >>= 1) if (sm & bit) { nouv |= bit; pris++; }
        if (nouv) SetProcessAffinityMask(h, nouv);
      }
    }
    CloseHandle(h); n++;
  }
  out(std::to_string(n));
  return 0;
}
// « jeuprio » : le jeu garde sa mémoire en priorité normale et passe en priorité disque haute (si Windows l'autorise)
static int jeuPrioCmd(const std::vector<W>& a) {
  if (a.empty()) { err("noms attendus"); return 2; }
  int n = 0;
  for (auto& p : listeProcs(a)) {
    if (protege(p.nom)) continue;
    HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION, FALSE, p.pid);
    if (!h) continue;
    prioMemIo(h, 5, 3);
    CloseHandle(h); n++;
  }
  out(std::to_string(n));
  return 0;
}

// ---------- Détecteur de micro-blocages du PC (« stall ») ----------
// Un fil très prioritaire dort 5 ms en boucle et mesure son réveil : si Windows le réveille en retard de plus que le seuil,
// c'est que TOUT le PC a eu un blocage (pilote, disque, processeur saturé...). Chaque blocage est écrit en une ligne JSON.
// Un 2e fil, peu prioritaire, regarde toutes les 2 s quel processus a utilisé le plus de processeur (suspect probable).
static CRITICAL_SECTION g_cs;
static char g_top[96] = "";
static int g_topPct = 0, g_cpuPct = 0;
static int g_disk = -1, g_gpu = -1, g_dtopMB = 0; static unsigned g_netKB = 0; static char g_dtop[96] = "";
static volatile bool g_stop = false;

static ULONGLONG ft(const FILETIME& f) { return ((ULONGLONG)f.dwHighDateTime << 32) | f.dwLowDateTime; }

// --- mesures complémentaires (toutes en lecture seule, échantillonnées toutes les 2 s) ---
static int diskBusy() { // % d'occupation du disque le plus chargé (0..3) ; -1 si indisponible
  static ULONGLONG idle0[4] = {0}, q0[4] = {0}; static bool init[4] = {false};
  int best = -1;
  for (int i = 0; i < 4; i++) {
    wchar_t p[40]; swprintf(p, 40, L"\\\\.\\PhysicalDrive%d", i);
    HANDLE h = CreateFileW(p, 0, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (h == INVALID_HANDLE_VALUE) continue;
    DISK_PERFORMANCE dp; DWORD n = 0;
    if (DeviceIoControl(h, IOCTL_DISK_PERFORMANCE, nullptr, 0, &dp, sizeof(dp), &n, nullptr)) {
      ULONGLONG idle = (ULONGLONG)dp.IdleTime.QuadPart, q = (ULONGLONG)dp.QueryTime.QuadPart;
      if (init[i] && q > q0[i]) { double busy = 100.0 - (double)(idle - idle0[i]) * 100.0 / (double)(q - q0[i]); if (busy < 0) busy = 0; if (busy > 100) busy = 100; if ((int)busy > best) best = (int)busy; }
      idle0[i] = idle; q0[i] = q; init[i] = true;
    }
    CloseHandle(h);
  }
  return best;
}
static unsigned netKB(double secs) { // débit réseau total en Ko/s (hors boucle locale)
  static ULONGLONG prev = 0; static bool init = false;
  ULONG sz = 0; GetIfTable(nullptr, &sz, FALSE); if (!sz) return 0;
  std::vector<char> buf(sz); MIB_IFTABLE* t = (MIB_IFTABLE*)buf.data();
  if (GetIfTable(t, &sz, FALSE) != NO_ERROR) return 0;
  ULONGLONG tot = 0; for (DWORD i = 0; i < t->dwNumEntries; i++) { auto& r = t->table[i]; if (r.dwType == IF_TYPE_SOFTWARE_LOOPBACK || r.dwOperStatus != IF_OPER_STATUS_OPERATIONAL) continue; tot += (ULONGLONG)r.dwInOctets + r.dwOutOctets; }
  unsigned v = (init && tot >= prev && secs > 0) ? (unsigned)((tot - prev) / 1024.0 / secs) : 0; prev = tot; init = true; return v;
}
struct Gpu { PDH_HQUERY q = nullptr; PDH_HCOUNTER c = nullptr; bool ok = false; };
static Gpu g_g;
static void gpuInit() {
  if (PdhOpenQueryW(nullptr, 0, &g_g.q) != ERROR_SUCCESS) return;
  if (PdhAddEnglishCounterW(g_g.q, L"\\GPU Engine(*)\\Utilization Percentage", 0, &g_g.c) != ERROR_SUCCESS) { PdhCloseQuery(g_g.q); g_g.q = nullptr; return; }
  PdhCollectQueryData(g_g.q); g_g.ok = true;
}
static int gpuPct() { // somme des moteurs par type (3D, copie, vidéo...), on garde le plus chargé ; -1 si indisponible
  if (!g_g.ok) return -1;
  if (PdhCollectQueryData(g_g.q) != ERROR_SUCCESS) return -1;
  DWORD bs = 0, cnt = 0; PDH_STATUS st = PdhGetFormattedCounterArrayW(g_g.c, PDH_FMT_DOUBLE, &bs, &cnt, nullptr);
  if (st != PDH_MORE_DATA || !bs) return -1;
  std::vector<char> b(bs); PDH_FMT_COUNTERVALUE_ITEM_W* it = (PDH_FMT_COUNTERVALUE_ITEM_W*)b.data();
  if (PdhGetFormattedCounterArrayW(g_g.c, PDH_FMT_DOUBLE, &bs, &cnt, it) != ERROR_SUCCESS) return -1;
  double sum[8] = {0}; const wchar_t* ty[8] = { L"engtype_3D", L"engtype_Compute", L"engtype_Copy", L"engtype_VideoDecode", L"engtype_VideoEncode", L"engtype_VR", L"engtype_Graphics", L"engtype_Other" };
  for (DWORD i = 0; i < cnt; i++) for (int k = 0; k < 8; k++) if (wcsstr(it[i].szName, ty[k])) { sum[k] += it[i].FmtValue.doubleValue; break; }
  double m = 0; for (int k = 0; k < 8; k++) if (sum[k] > m) m = sum[k];
  if (m > 100) m = 100; return (int)m;
}
static DWORD WINAPI suspect(LPVOID) {
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
  struct P { DWORD pid; ULONGLONG t; ULONGLONG io; };
  gpuInit(); ULONGLONG tick0 = GetTickCount64();
  std::vector<P> avant; ULONGLONG k0 = 0, u0 = 0, i0 = 0; bool init = false;
  while (!g_stop) {
    FILETIME fi, fk, fu; GetSystemTimes(&fi, &fk, &fu);
    ULONGLONG ki = ft(fk), ui = ft(fu), ii = ft(fi);
    std::vector<P> maintenant; std::vector<W> noms;
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (s != INVALID_HANDLE_VALUE) {
      PROCESSENTRY32W e; e.dwSize = sizeof(e);
      if (Process32FirstW(s, &e)) do {
        if (e.th32ProcessID == 0) continue;
        HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, e.th32ProcessID);
        if (!h) continue;
        FILETIME c, x, k, u; IO_COUNTERS ioc; ULONGLONG io = 0;
        { HANDLE h2 = OpenProcess(PROCESS_QUERY_INFORMATION, FALSE, e.th32ProcessID); if (h2) { if (GetProcessIoCounters(h2, &ioc)) io = ioc.ReadTransferCount + ioc.WriteTransferCount; CloseHandle(h2); } }
        if (GetProcessTimes(h, &c, &x, &k, &u)) { maintenant.push_back({ e.th32ProcessID, ft(k) + ft(u), io }); noms.push_back(baseNom(e.szExeFile)); }
        CloseHandle(h);
      } while (Process32NextW(s, &e));
      CloseHandle(s);
    }
    if (init) {
      ULONGLONG total = (ki - k0) + (ui - u0), repos = ii - i0; // k inclut le repos
      int cpu = total ? (int)(100 - (repos * 100 / total)) : 0; if (cpu < 0) cpu = 0; if (cpu > 100) cpu = 100;
      ULONGLONG best = 0; size_t bi = (size_t)-1;
      for (size_t i = 0; i < maintenant.size(); i++) for (auto& o : avant) if (o.pid == maintenant[i].pid) {
        ULONGLONG d = maintenant[i].t - o.t; if (d > best) { best = d; bi = i; } break; }
      ULONGLONG tick1 = GetTickCount64(); double secs = (tick1 - tick0) / 1000.0; tick0 = tick1;
      ULONGLONG bio = 0; size_t bj = (size_t)-1;
      for (size_t i = 0; i < maintenant.size(); i++) for (auto& o : avant) if (o.pid == maintenant[i].pid) { if (maintenant[i].io >= o.io) { ULONGLONG d = maintenant[i].io - o.io; if (d > bio) { bio = d; bj = i; } } break; }
      int dk = diskBusy(), gp = gpuPct(); unsigned nk = netKB(secs);
      EnterCriticalSection(&g_cs);
      g_disk = dk; g_gpu = gp; g_netKB = nk; g_dtopMB = secs > 0 ? (int)(bio / 1048576.0 / secs) : 0;
      if (bj != (size_t)-1 && bio > 1048576) { std::string n = u8(noms[bj]); strncpy(g_dtop, n.c_str(), sizeof(g_dtop) - 1); g_dtop[sizeof(g_dtop) - 1] = 0; } else g_dtop[0] = 0;
      g_cpuPct = cpu;
      if (bi != (size_t)-1 && total) { std::string n = u8(noms[bi]); strncpy(g_top, n.c_str(), sizeof(g_top) - 1); g_top[sizeof(g_top) - 1] = 0; g_topPct = (int)(best * 100 / total); } else { g_top[0] = 0; g_topPct = 0; }
      LeaveCriticalSection(&g_cs);
    }
    avant = maintenant; k0 = ki; u0 = ui; i0 = ii; init = true;
    for (int i = 0; i < 20 && !g_stop; i++) Sleep(100);
  }
  return 0;
}
static std::string jsonEsc(const char* s) { std::string o; for (; *s; s++) { if (*s == '"' || *s == '\\') o += '\\'; if ((unsigned char)*s >= 32) o += *s; } return o; }
static int stallCmd(const std::vector<W>& a) {
  double seuil = 40; if (!a.empty()) { double v = wcstod(a[0].c_str(), nullptr); if (v >= 15 && v <= 2000) seuil = v; }
  InitializeCriticalSection(&g_cs);
  timeBeginPeriod(1);
  HANDLE th = CreateThread(nullptr, 0, suspect, nullptr, 0, nullptr);
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
  LARGE_INTEGER f, t0, t1; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&t0);
  HANDLE in = GetStdHandle(STD_INPUT_HANDLE); int tour = 0;
  for (;;) {
    Sleep(5);
    QueryPerformanceCounter(&t1);
    double ms = (double)(t1.QuadPart - t0.QuadPart) * 1000.0 / (double)f.QuadPart - 5.0; t0 = t1;
    if (ms > seuil) {
      MEMORYSTATUSEX m; m.dwLength = sizeof(m); GlobalMemoryStatusEx(&m);
      char top[96], dtop[96]; int tp, cpu, dk, gp, dm; unsigned nk; EnterCriticalSection(&g_cs); strcpy(top, g_top); strcpy(dtop, g_dtop); tp = g_topPct; cpu = g_cpuPct; dk = g_disk; gp = g_gpu; dm = g_dtopMB; nk = g_netKB; LeaveCriticalSection(&g_cs);
      FILETIME now; GetSystemTimeAsFileTime(&now); unsigned long long unix_ms = (ft(now) - 116444736000000000ULL) / 10000ULL;
      char buf[640]; snprintf(buf, sizeof(buf), "{\"t\":%llu,\"ms\":%d,\"cpu\":%d,\"ram\":%d,\"top\":\"%s\",\"tp\":%d,\"disk\":%d,\"gpu\":%d,\"net\":%u,\"dtop\":\"%s\",\"dmb\":%d}\n", unix_ms, (int)ms, cpu, (int)m.dwMemoryLoad, jsonEsc(top).c_str(), tp, dk, gp, nk, jsonEsc(dtop).c_str(), dm);
      out(buf);
    }
    if (++tour >= 200) { // ~1 s : si l'application qui nous a lancés est fermée, on s'arrête
      tour = 0; DWORD n = 0;
      if (in && in != INVALID_HANDLE_VALUE && GetFileType(in) == FILE_TYPE_PIPE && !PeekNamedPipe(in, nullptr, 0, nullptr, &n, nullptr)) break;
    }
  }
  g_stop = true; WaitForSingleObject(th, 3000); timeEndPeriod(1);
  return 0;
}

// ---------- « gouv » : gouverneur de la partie ----------
// Toutes les secondes, regarde chaque programme. Un programme (hors jeu, hors Windows, hors enregistrement/stream) qui consomme >= 7 % du processeur
// pendant 2 mesures de suite (2 s) est calmé : priorité basse + mode économie + mémoire/disque derrière le jeu. Dès qu'il se calme (< 2 % pendant 10 s),
// ou quand la partie se termine, tout lui est rendu. Chaque action est écrite en une ligne JSON.
struct Calme { DWORD classe; int bas; W nom; };
static bool sousWindows(HANDLE h) {
  wchar_t b[MAX_PATH * 2]; DWORD n = MAX_PATH * 2;
  if (!QueryFullProcessImageNameW(h, 0, b, &n)) return true; // chemin illisible : on ne touche pas
  W m = minus(W(b, n));
  return m.compare(0, 11, L"c:\\windows\\") == 0;
}
static void rendre(DWORD pid, const Calme& c) {
  HANDLE h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION, FALSE, pid);
  if (!h) return;
  SetPriorityClass(h, c.classe);
  HMODULE k = GetModuleHandleW(L"kernel32.dll");
  SetProcessInformation_t spi = k ? (SetProcessInformation_t)GetProcAddress(k, "SetProcessInformation") : nullptr;
  if (spi) { PowerThrottle t = { 1, 0, 0 }; spi(h, 4, &t, sizeof(t)); }
  prioMemIo(h, 5, 2);
  CloseHandle(h);
}
static int gouvCmd(const std::vector<W>& args) {
  int seuilCpu = 7; double seuilIo = 20; std::vector<W> excl; // options : --cpu N (%), --io N (Mo/s) ; le reste = noms jamais touchés
  for (size_t i = 0; i < args.size(); i++) {
    if (args[i] == L"--cpu" && i + 1 < args.size()) { int v = _wtoi(args[++i].c_str()); if (v >= 2 && v <= 50) seuilCpu = v; }
    else if (args[i] == L"--io" && i + 1 < args.size()) { double v = _wtof(args[++i].c_str()); if (v >= 3 && v <= 500) seuilIo = v; }
    else excl.push_back(args[i]);
  }
  SYSTEM_INFO si; GetSystemInfo(&si); int ncpu = si.dwNumberOfProcessors > 0 ? (int)si.dwNumberOfProcessors : 1;
  std::map<DWORD, std::pair<ULONGLONG, ULONGLONG>> prev; // pid -> (temps processeur, horloge) en 100 ns
  std::map<DWORD, int> chaud, froid; std::map<DWORD, Calme> calmes; std::map<DWORD, ULONGLONG> prevIo;
  HMODULE k = GetModuleHandleW(L"kernel32.dll");
  SetProcessInformation_t spi = k ? (SetProcessInformation_t)GetProcAddress(k, "SetProcessInformation") : nullptr;
  HANDLE in = GetStdHandle(STD_INPUT_HANDLE);
  DWORD moi = GetCurrentProcessId();
  out("{\"a\":\"debut\"}");
  for (;;) {
    FILETIME now; GetSystemTimeAsFileTime(&now); ULONGLONG t = ft(now);
    HANDLE sn = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    std::map<DWORD, bool> vivants;
    DWORD av = 0; { HWND w = GetForegroundWindow(); if (w) GetWindowThreadProcessId(w, &av); } // programme au premier plan : jamais calmé (et rendu tout de suite)
    MEMORYSTATUSEX ms; ms.dwLength = sizeof(ms); GlobalMemoryStatusEx(&ms);
    if (sn != INVALID_HANDLE_VALUE) {
      PROCESSENTRY32W e; e.dwSize = sizeof(e);
      if (Process32FirstW(sn, &e)) do {
        DWORD pid = e.th32ProcessID; if (pid <= 4 || pid == moi) continue;
        W b = baseNom(e.szExeFile);
        HANDLE h = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_SET_INFORMATION | PROCESS_SET_QUOTA, FALSE, pid);
        if (!h) { h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid); if (!h) continue; }
        FILETIME c0, x0, k0, u0;
        if (GetProcessTimes(h, &c0, &x0, &k0, &u0)) {
          ULONGLONG cpu = ft(k0) + ft(u0); vivants[pid] = true;
          auto it = prev.find(pid); int pct = 0; double mbs = 0;
          IO_COUNTERS io; ULONGLONG ioNow = 0; if (GetProcessIoCounters(h, &io)) ioNow = io.ReadTransferCount + io.WriteTransferCount;
          if (it != prev.end() && t > it->second.second) {
            pct = (int)((cpu - it->second.first) * 100 / (t - it->second.second) / ncpu);
            auto ii = prevIo.find(pid); if (ii != prevIo.end() && ioNow >= ii->second) mbs = (double)(ioNow - ii->second) * 1e7 / (double)(t - it->second.second) / 1048576.0;
          }
          bool known = it != prev.end(); prev[pid] = { cpu, t }; prevIo[pid] = ioNow;
          if (known) {
            auto cm = calmes.find(pid);
            if (cm != calmes.end()) {
              if (pid == av) { rendre(pid, cm->second); out("{\"a\":\"off\",\"pid\":" + std::to_string((unsigned long)pid) + ",\"n\":\"" + jsonEsc(u8(cm->second.nom).c_str()) + "\"}"); calmes.erase(cm); froid.erase(pid); chaud.erase(pid); }
              else if (pct < 2 && mbs < 2) { if (++froid[pid] >= 10) { rendre(pid, cm->second); out("{\"a\":\"off\",\"pid\":" + std::to_string((unsigned long)pid) + ",\"n\":\"" + jsonEsc(u8(cm->second.nom).c_str()) + "\"}"); calmes.erase(cm); froid.erase(pid); chaud.erase(pid); } }
              else froid[pid] = 0;
            } else if ((pct >= seuilCpu || mbs >= seuilIo) && pid != av && !protege(b) && calmes.size() < 12) {
              bool exclu = minus(b) == L"vbcore" || minus(b).compare(0, 6, L"vb opt") == 0;
              for (auto& x : excl) if (joker(b, x)) { exclu = true; break; }
              // programmes de Windows qui chargent le PC pendant une partie (mises à jour, indexation, télémétrie) : calmés aussi, jamais fermés
              static const wchar_t* winOk[] = { L"tiworker", L"trustedinstaller", L"compattelrunner", L"searchindexer", L"searchprotocolhost", L"searchfilterhost", L"mousocoreworker", L"usocoreworker", L"devicecensus", L"sihclient", L"musnotification", L"wsappx", L"msedgewebview2", L"smartscreen" };
              bool winCalmable = false; { W mb = minus(b); for (auto x : winOk) if (mb == x) { winCalmable = true; break; } }
              if (!exclu && (winCalmable || !sousWindows(h))) {
                if (++chaud[pid] >= 2) {
                  DWORD cl = GetPriorityClass(h);
                  if (cl == NORMAL_PRIORITY_CLASS || cl == ABOVE_NORMAL_PRIORITY_CLASS || cl == HIGH_PRIORITY_CLASS) {
                    if (SetPriorityClass(h, BELOW_NORMAL_PRIORITY_CLASS)) {
                      if (spi) { PowerThrottle tt = { 1, 1, 1 }; spi(h, 4, &tt, sizeof(tt)); }
                      prioMemIo(h, 3, 1);
                      if (ms.dwMemoryLoad >= 80) EmptyWorkingSet(h); // mémoire presque pleine : elle rend la sienne au jeu
                      calmes[pid] = { cl, 0, b }; froid[pid] = 0;
                      out("{\"a\":\"on\",\"pid\":" + std::to_string((unsigned long)pid) + ",\"n\":\"" + jsonEsc(u8(b).c_str()) + "\",\"cpu\":" + std::to_string(pct) + ",\"mb\":" + std::to_string((int)mbs) + ",\"r\":\"" + (mbs >= seuilIo && pct < seuilCpu ? "disque" : "cpu") + "\"}");
                    }
                  }
                  chaud[pid] = 0;
                }
              }
            } else chaud[pid] = 0;
          }
        }
        CloseHandle(h);
      } while (Process32NextW(sn, &e));
      CloseHandle(sn);
    }
    for (auto it = prev.begin(); it != prev.end();) { if (!vivants.count(it->first)) { prevIo.erase(it->first); calmes.erase(it->first); chaud.erase(it->first); froid.erase(it->first); it = prev.erase(it); } else ++it; }
    bool fin = false;
    for (int i = 0; i < 10 && !fin; i++) { // 1 s, en vérifiant chaque 100 ms que l'application est toujours là
      Sleep(100); DWORD n = 0;
      if (in && in != INVALID_HANDLE_VALUE && GetFileType(in) == FILE_TYPE_PIPE && !PeekNamedPipe(in, nullptr, 0, nullptr, &n, nullptr)) fin = true;
    }
    if (fin) break;
  }
  for (auto& c : calmes) rendre(c.first, c.second);
  out("{\"a\":\"fin\",\"n\":" + std::to_string((int)calmes.size()) + "}");
  return 0;
}

// ---- fps : mesure les images par seconde d'un jeu (trace Windows « Present » de DXGI, comme PresentMon). Lecture seule, demande les droits administrateur.
static std::map<DWORD, std::vector<ULONGLONG>> g_fr; static CRITICAL_SECTION g_fcs; static LONGLONG g_qf = 1;
static const GUID G_DXGI = {0xCA11C036, 0x0102, 0x4A2D, {0xA6, 0xAD, 0xF0, 0x3C, 0xFE, 0xD5, 0xD3, 0xC9}};
static VOID WINAPI fpsEv(PEVENT_RECORD e) {
  if (e->EventHeader.EventDescriptor.Id == 42 && IsEqualGUID(e->EventHeader.ProviderId, G_DXGI)) {
    EnterCriticalSection(&g_fcs); std::vector<ULONGLONG>& v = g_fr[e->EventHeader.ProcessId];
    if (v.size() < 3000000) v.push_back((ULONGLONG)e->EventHeader.TimeStamp.QuadPart);
    LeaveCriticalSection(&g_fcs);
  }
}
static DWORD WINAPI fpsThread(LPVOID p) { TRACEHANDLE h = *(TRACEHANDLE*)p; ProcessTrace(&h, 1, nullptr, nullptr); return 0; }
static void fpsInit(EVENT_TRACE_PROPERTIES* P, size_t sz) {
  memset(P, 0, sz); P->Wnode.BufferSize = (ULONG)sz; P->Wnode.Flags = WNODE_FLAG_TRACED_GUID; P->Wnode.ClientContext = 1;
  P->LogFileMode = EVENT_TRACE_REAL_TIME_MODE; P->LoggerNameOffset = sizeof(EVENT_TRACE_PROPERTIES);
}
static bool nomOk(W n, const W& motifs) { // n = nom du programme ; motifs = « a|b* » (sans .exe)
  if (n.size() > 4 && n.substr(n.size() - 4) == L".exe") n = n.substr(0, n.size() - 4);
  size_t i = 0; while (i <= motifs.size()) { size_t j = motifs.find(L'|', i); if (j == W::npos) j = motifs.size(); W m = motifs.substr(i, j - i);
    if (!m.empty()) { if (m.back() == L'*') { if (n.compare(0, m.size() - 1, m, 0, m.size() - 1) == 0) return true; } else if (n == m) return true; }
    i = j + 1; }
  return false;
}
static int fpsCmd(const std::vector<W>& a) {
  W nom = a.empty() ? L"" : a[0]; for (auto& ch : nom) ch = (wchar_t)towlower(ch);
  InitializeCriticalSection(&g_fcs); LARGE_INTEGER f; QueryPerformanceFrequency(&f); g_qf = f.QuadPart > 0 ? f.QuadPart : 1;
  const wchar_t* sess = L"VBOPTI_FPS"; size_t sz = sizeof(EVENT_TRACE_PROPERTIES) + 512; std::vector<char> buf(sz, 0);
  EVENT_TRACE_PROPERTIES* P = (EVENT_TRACE_PROPERTIES*)buf.data();
  fpsInit(P, sz); ControlTraceW(0, sess, P, EVENT_TRACE_CONTROL_STOP); // une ancienne session oubliée
  fpsInit(P, sz); TRACEHANDLE th = 0; ULONG r = StartTraceW(&th, sess, P);
  if (r != ERROR_SUCCESS) { out("{\"a\":\"err\",\"c\":" + std::to_string((unsigned long)r) + "}"); return 2; }
  r = EnableTraceEx2(th, &G_DXGI, EVENT_CONTROL_CODE_ENABLE_PROVIDER, TRACE_LEVEL_VERBOSE, 0xFFFFFFFFFFFFFFFFULL, 0, 0, nullptr);
  if (r != ERROR_SUCCESS) { out("{\"a\":\"err\",\"c\":" + std::to_string((unsigned long)r) + "}"); fpsInit(P, sz); ControlTraceW(th, nullptr, P, EVENT_TRACE_CONTROL_STOP); return 2; }
  EVENT_TRACE_LOGFILEW lf; memset(&lf, 0, sizeof(lf)); lf.LoggerName = (LPWSTR)sess;
  lf.ProcessTraceMode = PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD | PROCESS_TRACE_MODE_RAW_TIMESTAMP; lf.EventRecordCallback = fpsEv;
  TRACEHANDLE ph = OpenTraceW(&lf);
  if (ph == ((TRACEHANDLE)INVALID_HANDLE_VALUE)) { out("{\"a\":\"err\",\"c\":-1}"); fpsInit(P, sz); ControlTraceW(th, nullptr, P, EVENT_TRACE_CONTROL_STOP); return 2; }
  HANDLE thr = CreateThread(nullptr, 0, fpsThread, &ph, 0, nullptr);
  out("{\"a\":\"debut\"}");
  HANDLE in = GetStdHandle(STD_INPUT_HANDLE); std::map<DWORD, W> noms;
  for (;;) { // on note le nom des programmes qui dessinent, car le jeu peut déjà être fermé quand on s'arrête
    HANDLE sn = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (sn != INVALID_HANDLE_VALUE) { PROCESSENTRY32W pe; pe.dwSize = sizeof(pe);
      EnterCriticalSection(&g_fcs); if (Process32FirstW(sn, &pe)) do { if (g_fr.count(pe.th32ProcessID)) { W n = pe.szExeFile; for (auto& ch : n) ch = (wchar_t)towlower(ch); noms[pe.th32ProcessID] = n; } } while (Process32NextW(sn, &pe)); LeaveCriticalSection(&g_fcs); CloseHandle(sn); }
    { // mesure en direct (pour l'overlay) : FPS sur ~3 s, 1 % low sur ~30 s
      LARGE_INTEGER qn; QueryPerformanceCounter(&qn); ULONGLONG now = (ULONGLONG)qn.QuadPart; DWORD bp = 0; size_t bc = 0;
      EnterCriticalSection(&g_fcs);
      for (auto& kv : g_fr) { if (kv.second.size() < 10) continue; bool ok = nom.empty() || (noms.count(kv.first) && nomOk(noms[kv.first], nom)); if (ok && kv.second.size() > bc) { bc = kv.second.size(); bp = kv.first; } }
      double lf = 0, ll = 0; bool has = false;
      if (bp) { std::vector<ULONGLONG>& v = g_fr[bp]; size_t n3 = 0, st = v.size(); ULONGLONG t3 = now > 3 * (ULONGLONG)g_qf ? now - 3 * (ULONGLONG)g_qf : 0, t30 = now > 30 * (ULONGLONG)g_qf ? now - 30 * (ULONGLONG)g_qf : 0;
        std::vector<double> d30; ULONGLONG first3 = 0, last3 = 0;
        for (size_t i = st; i-- > 1;) { if (v[i] < t30) break; double ms = (double)(v[i] - v[i - 1]) * 1000.0 / (double)g_qf; if (ms > 0.2 && ms < 1000) d30.push_back(ms); if (v[i] >= t3) { n3++; if (!last3) last3 = v[i]; first3 = v[i]; } }
        if (n3 >= 5 && last3 > first3) { lf = (double)(n3 - 1) * (double)g_qf / (double)(last3 - first3); has = true; }
        if (d30.size() >= 30) { std::sort(d30.begin(), d30.end()); ll = 1000.0 / d30[(size_t)(d30.size() * 0.99)]; } }
      LeaveCriticalSection(&g_fcs);
      if (has) { char o[120]; snprintf(o, sizeof(o), "{\"a\":\"live\",\"fps\":%.0f,\"low\":%.0f}", lf, ll); out(o); } }
    { static int tic = 0; if (++tic % 5 == 0) { // diagnostic toutes les 5 s : combien d'images reçues, de quels programmes
        size_t tot = 0, bn2 = 0; DWORD bp2 = 0; EnterCriticalSection(&g_fcs); for (auto& kv : g_fr) { tot += kv.second.size(); if (kv.second.size() > bn2) { bn2 = kv.second.size(); bp2 = kv.first; } }
        size_t np = g_fr.size(); W tn = noms.count(bp2) ? noms[bp2] : W(); LeaveCriticalSection(&g_fcs);
        char o[300]; snprintf(o, sizeof(o), "{\"a\":\"stat\",\"ev\":%llu,\"pids\":%llu,\"top\":\"%s\",\"tn\":%llu}", (unsigned long long)tot, (unsigned long long)np, jsonEsc(u8(tn).c_str()).c_str(), (unsigned long long)bn2); out(o); } }
    DWORD av = 0; if (!PeekNamedPipe(in, nullptr, 0, nullptr, &av, nullptr)) break;
    if (av) { char b[256]; DWORD n = 0; if (!ReadFile(in, b, sizeof(b), &n, nullptr) || n == 0) break; }
    Sleep(1000);
  }
  fpsInit(P, sz); ControlTraceW(th, nullptr, P, EVENT_TRACE_CONTROL_STOP); WaitForSingleObject(thr, 5000); CloseTrace(ph);
  DWORD best = 0; size_t bn = 0; EnterCriticalSection(&g_fcs);
  for (auto& kv : g_fr) { if (kv.second.size() < 60) continue; bool ok = nom.empty() || (noms.count(kv.first) && nomOk(noms[kv.first], nom)); if (ok && kv.second.size() > bn) { bn = kv.second.size(); best = kv.first; } }
  std::vector<double> d; if (best) { std::vector<ULONGLONG>& v = g_fr[best]; std::sort(v.begin(), v.end());
    for (size_t i = 1; i < v.size(); i++) { double ms = (double)(v[i] - v[i - 1]) * 1000.0 / (double)g_qf; if (ms > 0.2 && ms < 1000) d.push_back(ms); } }
  LeaveCriticalSection(&g_fcs);
  if (d.size() < 60) { out("{\"a\":\"fin\",\"n\":" + std::to_string(d.size()) + ",\"fps\":0,\"low\":0,\"pics\":0}"); return 0; }
  double sum = 0; for (double x : d) sum += x; double moy = sum / d.size();
  std::vector<double> s2 = d; std::sort(s2.begin(), s2.end()); double med = s2[s2.size() / 2], p99 = s2[(size_t)(s2.size() * 0.99)]; int pics = 0;
  for (double x : d) if (x > med * 2.5 && x > 25.0) pics++;
  char o[200]; snprintf(o, sizeof(o), "{\"a\":\"fin\",\"n\":%d,\"fps\":%.1f,\"low\":%.1f,\"pics\":%d}", (int)d.size(), 1000.0 / moy, 1000.0 / p99, pics); out(o);
  return 0;
}

// ---- burn : charge le processeur pendant N secondes (sert uniquement au test d'OPTI JEUX, sous un nom de copie « vbtest-burn.exe »)
static DWORD WINAPI burnThr(LPVOID p) { ULONGLONG fin = GetTickCount64() + (ULONGLONG)(uintptr_t)p * 1000; volatile double x = 1.0; while (GetTickCount64() < fin) { for (int i = 0; i < 200000; i++) x = x * 1.0000001 + 0.0000001; } return 0; }
static int burnCmd(const std::vector<W>& a) {
  int n = a.empty() ? 10 : _wtoi(a[0].c_str()); if (n < 1) n = 1; if (n > 30) n = 30;
  HANDLE h[3]; for (int i = 0; i < 3; i++) h[i] = CreateThread(nullptr, 0, burnThr, (LPVOID)(uintptr_t)n, 0, nullptr);
  WaitForMultipleObjects(3, h, TRUE, (DWORD)(n + 5) * 1000); out("{\"a\":\"fin\"}"); return 0;
}


// mesure : « cpu ram gpu » en pourcent, sans PowerShell (remplace systeminformation et Get-Counter pendant le jeu). gpu = -1 si illisible.
static ULONGLONG ft2u(const FILETIME& f) { return ((ULONGLONG)f.dwHighDateTime << 32) | f.dwLowDateTime; }
static int mesureCmd(const std::vector<W>& a) {
  bool avecGpu = a.empty() || a[0] != L"nogpu";
  FILETIME i0, k0, u0, i1, k1, u1; GetSystemTimes(&i0, &k0, &u0);
  PDH_HQUERY q = nullptr; PDH_HCOUNTER ct = nullptr; bool pdhOk = false;
  if (avecGpu && PdhOpenQueryW(nullptr, 0, &q) == ERROR_SUCCESS) {
    if (PdhAddEnglishCounterW(q, L"\\GPU Engine(*)\\Utilization Percentage", 0, &ct) == ERROR_SUCCESS) { PdhCollectQueryData(q); pdhOk = true; }
  }
  Sleep(400);
  GetSystemTimes(&i1, &k1, &u1);
  ULONGLONG idle = ft2u(i1) - ft2u(i0), tot = (ft2u(k1) - ft2u(k0)) + (ft2u(u1) - ft2u(u0)); // le noyau inclut le temps d'inactivité
  int cpu = tot ? (int)(100.0 - 100.0 * (double)idle / (double)tot + 0.5) : 0; if (cpu < 0) cpu = 0; if (cpu > 100) cpu = 100;
  MEMORYSTATUSEX ms; memset(&ms, 0, sizeof(ms)); ms.dwLength = sizeof(ms); GlobalMemoryStatusEx(&ms);
  int ram = (int)ms.dwMemoryLoad;
  int gpu = -1;
  if (pdhOk && PdhCollectQueryData(q) == ERROR_SUCCESS) {
    DWORD sz = 0, n = 0; PDH_STATUS s = PdhGetFormattedCounterArrayW(ct, PDH_FMT_DOUBLE, &sz, &n, nullptr);
    if (s == PDH_MORE_DATA && sz) {
      std::vector<char> b(sz); PDH_FMT_COUNTERVALUE_ITEM_W* it = (PDH_FMT_COUNTERVALUE_ITEM_W*)b.data();
      if (PdhGetFormattedCounterArrayW(ct, PDH_FMT_DOUBLE, &sz, &n, it) == ERROR_SUCCESS) {
        std::map<W, double> g; // somme par type de moteur (3D, copie, vidéo…) : on garde le plus chargé, comme le Gestionnaire des tâches
        for (DWORD i = 0; i < n; i++) { W nm = it[i].szName ? it[i].szName : L""; size_t p = nm.find(L"engtype_"); W k = p == W::npos ? L"x" : nm.substr(p + 8); g[k] += it[i].FmtValue.doubleValue; }
        double m = 0; for (auto& kv : g) if (kv.second > m) m = kv.second; if (m > 100) m = 100; gpu = (int)(m + 0.5);
      }
    }
  }
  if (q) PdhCloseQuery(q);
  out(std::to_string(cpu) + " " + std::to_string(ram) + " " + std::to_string(gpu));
  return 0;
}

// ---------- Fondation : journal des valeurs d'origine, Tout annuler, détection du matériel, point de restauration ----------
// Journal : %ProgramData%\VB-OPTI\journal.tsv, une ligne par réglage : id <TAB> clé <TAB> nom <TAB> type (D=nombre, S=texte) <TAB> A (absent) ou V (valeur) <TAB> valeur d'origine
// La valeur d'origine est écrite sur le disque AVANT le changement, et la première valeur d'origine n'est jamais écrasée.
static W journalPath() {
  wchar_t pd[MAX_PATH]; DWORD n = GetEnvironmentVariableW(L"ProgramData", pd, MAX_PATH);
  W d = (n && n < MAX_PATH) ? W(pd) : W(L"C:\\ProgramData"); d += L"\\VB-OPTI"; CreateDirectoryW(d.c_str(), nullptr); return d + L"\\journal.tsv";
}
static std::vector<std::vector<W>> journalLire() {
  std::vector<std::vector<W>> L; HANDLE h = CreateFileW(journalPath().c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
  if (h == INVALID_HANDLE_VALUE) return L; DWORD sz = GetFileSize(h, nullptr), rd = 0; std::string b(sz, '\0'); if (sz) ReadFile(h, &b[0], sz, &rd, nullptr); CloseHandle(h); b.resize(rd);
  int wn = b.empty() ? 0 : MultiByteToWideChar(CP_UTF8, 0, b.data(), (int)b.size(), nullptr, 0); W w((size_t)wn, L'\0'); if (wn) MultiByteToWideChar(CP_UTF8, 0, b.data(), (int)b.size(), &w[0], wn);
  size_t p = 0; while (p < w.size()) { size_t e = w.find(L'\n', p); if (e == W::npos) e = w.size(); W ln = w.substr(p, e - p); p = e + 1; if (!ln.empty() && ln.back() == L'\r') ln.pop_back(); if (ln.empty()) continue;
    std::vector<W> f; size_t q = 0; for (;;) { size_t t = ln.find(L'\t', q); if (t == W::npos) { f.push_back(ln.substr(q)); break; } f.push_back(ln.substr(q, t - q)); q = t + 1; } if (f.size() >= 5) { while (f.size() < 6) f.push_back(W()); L.push_back(f); } }
  return L;
}
static bool journalEcrire(const std::vector<std::vector<W>>& L) {
  W tmp = journalPath() + L".tmp"; std::string s; for (auto& f : L) { for (size_t i = 0; i < f.size(); i++) { if (i) s += '\t'; s += u8(f[i]); } s += '\n'; }
  HANDLE h = CreateFileW(tmp.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL | FILE_FLAG_WRITE_THROUGH, nullptr); if (h == INVALID_HANDLE_VALUE) return false;
  DWORD n = 0; bool ok = s.empty() || WriteFile(h, s.data(), (DWORD)s.size(), &n, nullptr); FlushFileBuffers(h); CloseHandle(h); if (!ok) return false;
  return MoveFileExW(tmp.c_str(), journalPath().c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) != 0;
}
static bool propre(const W& s) { return s.find(L'\t') == W::npos && s.find(L'\n') == W::npos && s.find(L'\r') == W::npos; }
// lit la valeur actuelle : 0 = absente, 1 = nombre, 2 = texte
static int valeurActuelle(const W& p, const W& n, W& v) {
  HKEY root; W sub; if (!parseKey(p, root, sub)) return 0; HKEY k; if (RegOpenKeyExW(root, sub.c_str(), 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return 0;
  DWORD t = 0, sz = 0; int r = 0; if (RegQueryValueExW(k, n.c_str(), nullptr, &t, nullptr, &sz) == ERROR_SUCCESS) {
    if (t == REG_DWORD && sz == 4) { DWORD x = 0; sz = 4; RegQueryValueExW(k, n.c_str(), nullptr, &t, (LPBYTE)&x, &sz); v = std::to_wstring((unsigned long)x); r = 1; }
    else if (t == REG_SZ) { std::vector<wchar_t> b(sz / 2 + 2, 0); DWORD s2 = sz; RegQueryValueExW(k, n.c_str(), nullptr, &t, (LPBYTE)b.data(), &s2); v = W(b.data()); r = 2; } }
  RegCloseKey(k); return r;
}
// jset <id> <clé> <nom> <D|S> <valeur> : note l'original (une seule fois), puis écrit la nouvelle valeur
static int jsetCmd(const std::vector<W>& a) {
  if (a.size() != 5 || (a[3] != L"D" && a[3] != L"S")) { err("usage jset"); return 2; }
  for (auto& x : a) if (!propre(x)) { err("caractere interdit"); return 2; }
  auto L = journalLire(); bool deja = false; for (auto& f : L) if (f[0] == a[0] && f[1] == a[1] && f[2] == a[2]) deja = true;
  if (!deja) { W cur; int t = valeurActuelle(a[1], a[2], cur); std::vector<W> f = { a[0], a[1], a[2], t == 2 ? L"S" : L"D", t ? L"V" : L"A", cur }; L.push_back(f); if (!journalEcrire(L)) { err("journal illisible : rien n'a ete change"); return 2; } }
  return a[3] == L"D" ? regset(a[1], a[2], a[4]) : regsetsz(a[1], a[2], a[4]);
}
static bool annuleLigne(const std::vector<W>& f) {
  if (f[4] == L"A") return regdel(f[1], f[2]) == 0;
  return f[3] == L"S" ? regsetsz(f[1], f[2], f[5]) == 0 : regset(f[1], f[2], f[5]) == 0;
}
// jundo <id|tout> : remet les valeurs d'origine ; les lignes réussies sont retirées du journal
static int jundoCmd(const std::vector<W>& a) {
  if (a.size() != 1) { err("usage jundo"); return 2; }
  auto L = journalLire(); std::vector<std::vector<W>> reste; int ok = 0, ko = 0;
  for (auto it = L.rbegin(); it != L.rend(); ++it) { if (a[0] == L"tout" || (*it)[0] == a[0]) { if (annuleLigne(*it)) ok++; else { ko++; reste.insert(reste.begin(), *it); } } else reste.insert(reste.begin(), *it); }
  journalEcrire(reste); out("{\"ok\":" + std::to_string(ok) + ",\"echec\":" + std::to_string(ko) + "}"); return ko ? 1 : 0;
}
static std::string jesc(const W& w) { std::string s = u8(w), r; for (char c : s) { if (c == '"' || c == '\\') { r += '\\'; r += c; } else if ((unsigned char)c < 32) r += ' '; else r += c; } return r; }
static std::string jescN(const std::string& s) { std::string r; for (char c : s) { if (c == '"' || c == '\\') { r += '\\'; r += c; } else if ((unsigned char)c < 32) r += ' '; else r += c; } return r; }
static int jlistCmd() {
  auto L = journalLire(); std::string s = "["; for (size_t i = 0; i < L.size(); i++) { if (i) s += ","; auto& f = L[i]; s += "{\"id\":\"" + jesc(f[0]) + "\",\"cle\":\"" + jesc(f[1]) + "\",\"nom\":\"" + jesc(f[2]) + "\",\"avant\":" + (f[4] == L"A" ? std::string("null") : "\"" + jesc(f[5]) + "\"") + "}"; }
  out(s + "]"); return 0;
}
// hw : détection du matériel (JSON)
typedef LONG(WINAPI* RtlGetVersionFn)(OSVERSIONINFOW*);
static int hwCmd() {
  int r[4] = { 0 }; auto cpuid = [&](unsigned leaf, unsigned sub) { unsigned a, b, c, d; __asm__ __volatile__("cpuid" : "=a"(a), "=b"(b), "=c"(c), "=d"(d) : "a"(leaf), "c"(sub)); r[0] = (int)a; r[1] = (int)b; r[2] = (int)c; r[3] = (int)d; };
  cpuid(0, 0); unsigned maxl = (unsigned)r[0]; char ven[13]; memcpy(ven, &r[1], 4); memcpy(ven + 4, &r[3], 4); memcpy(ven + 8, &r[2], 4); ven[12] = 0;
  char br[49] = { 0 }; cpuid(0x80000000u, 0); if ((unsigned)r[0] >= 0x80000004u) for (unsigned i = 0; i < 3; i++) { cpuid(0x80000002u + i, 0); memcpy(br + i * 16, r, 16); }
  int hybride = 0; if (maxl >= 7) { cpuid(7, 0); hybride = (r[3] >> 15) & 1; }
  std::string brs = br; while (!brs.empty() && brs[0] == ' ') brs.erase(0, 1);
  std::string marque = !strcmp(ven, "AuthenticAMD") ? "AMD" : !strcmp(ven, "GenuineIntel") ? "Intel" : "autre";
  bool x3d = brs.find("X3D") != std::string::npos;
  SYSTEM_INFO si; GetSystemInfo(&si); int phys = 0; DWORD len = 0; GetLogicalProcessorInformation(nullptr, &len);
  if (len) { std::vector<SYSTEM_LOGICAL_PROCESSOR_INFORMATION> v(len / sizeof(SYSTEM_LOGICAL_PROCESSOR_INFORMATION)); if (GetLogicalProcessorInformation(v.data(), &len)) for (auto& x : v) if (x.Relationship == RelationProcessorCore) phys++; }
  SYSTEM_POWER_STATUS sp; bool port = GetSystemPowerStatus(&sp) && sp.BatteryFlag != 128 && sp.BatteryFlag != 255;
  OSVERSIONINFOW ov; memset(&ov, 0, sizeof(ov)); ov.dwOSVersionInfoSize = sizeof(ov); HMODULE nt = GetModuleHandleW(L"ntdll.dll"); RtlGetVersionFn rv = nt ? (RtlGetVersionFn)GetProcAddress(nt, "RtlGetVersion") : nullptr; if (rv) rv(&ov);
  MEMORYSTATUSEX ms; ms.dwLength = sizeof(ms); GlobalMemoryStatusEx(&ms);
  bool amd = false, nv = false, intel = false; std::string gpus; DISPLAY_DEVICEW dd; for (DWORD i = 0;; i++) { memset(&dd, 0, sizeof(dd)); dd.cb = sizeof(dd); if (!EnumDisplayDevicesW(nullptr, i, &dd, 0)) break; if (!(dd.StateFlags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP)) continue;
    W n = dd.DeviceString; W m = n; for (auto& c : m) c = (wchar_t)towupper(c); if (m.find(L"AMD") != W::npos || m.find(L"RADEON") != W::npos) amd = true; if (m.find(L"NVIDIA") != W::npos || m.find(L"GEFORCE") != W::npos) nv = true; if (m.find(L"INTEL") != W::npos) intel = true; if (!gpus.empty()) gpus += " + "; gpus += jesc(n); }
  out("{\"cpuMarque\":\"" + marque + "\",\"cpu\":\"" + jescN(brs) + "\",\"coeurs\":" + std::to_string(phys) + ",\"threads\":" + std::to_string(si.dwNumberOfProcessors) + ",\"hybride\":" + (hybride ? "true" : "false") + ",\"x3d\":" + (x3d ? "true" : "false") + ",\"portable\":" + (port ? "true" : "false") + ",\"build\":" + std::to_string(ov.dwBuildNumber) + ",\"win11\":" + (ov.dwBuildNumber >= 22000 ? "true" : "false") + ",\"ramMo\":" + std::to_string((unsigned long long)(ms.ullTotalPhys / 1048576)) + ",\"gpuAmd\":" + (amd ? "true" : "false") + ",\"gpuNvidia\":" + (nv ? "true" : "false") + ",\"gpuIntel\":" + (intel ? "true" : "false") + ",\"gpu\":\"" + gpus + "\"}");
  return 0;
}
// restore <description> : point de restauration par l'API native Windows (plus de PowerShell)
#pragma pack(push, 1)
struct VBRPI { DWORD dwEventType; DWORD dwRestorePtType; INT64 llSequenceNumber; WCHAR szDescription[256]; };
struct VBSMS { DWORD nStatus; INT64 llSequenceNumber; };
#pragma pack(pop)
typedef BOOL(WINAPI* SRSetFn)(VBRPI*, VBSMS*);
static int restoreCmd(const std::vector<W>& a) {
  HMODULE m = LoadLibraryW(L"srclient.dll"); SRSetFn f = m ? (SRSetFn)GetProcAddress(m, "SRSetRestorePointW") : nullptr; if (!f) { err("API de restauration absente"); return 2; }
  // Windows limite à 1 point par 24 h : on lève la limite le temps de l'appel, puis on remet exactement ce qui était là
  const W k = L"HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", n = L"SystemRestorePointCreationFrequency"; W cur; int t = valeurActuelle(k, n, cur); regset(k, n, L"0");
  VBRPI pi; memset(&pi, 0, sizeof(pi)); pi.dwEventType = 100; pi.dwRestorePtType = 12; W d = a.empty() ? W(L"VB OPTI") : a[0]; wcsncpy(pi.szDescription, d.c_str(), 255); VBSMS st; memset(&st, 0, sizeof(st));
  BOOL ok = f(&pi, &st); DWORD code = st.nStatus;
  if (ok) { VBRPI e; memset(&e, 0, sizeof(e)); e.dwEventType = 101; e.dwRestorePtType = 12; e.llSequenceNumber = st.llSequenceNumber; VBSMS s2; memset(&s2, 0, sizeof(s2)); f(&e, &s2); }
  if (t == 0) regdel(k, n); else regset(k, n, cur);
  if (ok && code == 0) { out("ok"); return 0; } out("echec " + std::to_string((unsigned long)code)); return 1;
}

// ---------- Carte réseau native (remplace Get-NetAdapter / Set-NetAdapterAdvancedProperty / Restart-NetAdapter) ----------
static const W CLSNET = L"SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e972-e325-11ce-bfc1-08002be10318}";
static bool rdSz(HKEY k, const W& n, W& o) { DWORD t = 0, sz = 0; if (RegQueryValueExW(k, n.c_str(), nullptr, &t, nullptr, &sz) != ERROR_SUCCESS || (t != REG_SZ && t != REG_EXPAND_SZ)) return false; std::vector<wchar_t> b(sz / 2 + 2, 0); DWORD s2 = sz; if (RegQueryValueExW(k, n.c_str(), nullptr, &t, (LPBYTE)b.data(), &s2) != ERROR_SUCCESS) return false; o = W(b.data()); return true; }
static bool rdDw(HKEY k, const W& n, DWORD& v) { DWORD t = 0, sz = 4; return RegQueryValueExW(k, n.c_str(), nullptr, &t, (LPBYTE)&v, &sz) == ERROR_SUCCESS && t == REG_DWORD; }
static W nicSub(const W& guid) { HKEY k; if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, CLSNET.c_str(), 0, KEY_ENUMERATE_SUB_KEYS | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return W();
  W res; for (DWORD i = 0;; i++) { wchar_t nm[64]; DWORD ln = 64; if (RegEnumKeyExW(k, i, nm, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break; HKEY s; if (RegOpenKeyExW(k, nm, 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &s) != ERROR_SUCCESS) continue; W id; bool ok = rdSz(s, L"NetCfgInstanceId", id) && minus(id) == minus(guid); RegCloseKey(s); if (ok) { res = nm; break; } }
  RegCloseKey(k); return res; }
static W nicPath(const W& sub) { return L"HKLM\\" + CLSNET + L"\\" + sub; }
static bool kwOk(const W& s) { if (s.empty() || s.size() > 80) return false; for (wchar_t c : s) if (!(iswalnum(c) || c == L'*' || c == L'_')) return false; return true; }
static bool guidOk(const W& s) { if (s.size() < 36 || s.size() > 40) return false; for (wchar_t c : s) if (!(iswxdigit(c) || c == L'-' || c == L'{' || c == L'}')) return false; return true; }
static bool paramMatch(const W& desc, const W& kw) { W d = minus(desc); static const wchar_t* m[] = { L"energy", L"green", L"conomie", L"power saving", L"eee", L"énergie" }; for (auto x : m) if (d.find(x) != W::npos) return true; W k = minus(kw); return k == L"*eee" || k.find(L"powersaving") != W::npos || k.find(L"greenethernet") != W::npos; }
static int nicListCmd() {
  ULONG sz = 32768; std::vector<char> b(sz); IP_ADAPTER_ADDRESSES* aa = (IP_ADAPTER_ADDRESSES*)b.data(); ULONG r = GetAdaptersAddresses(AF_UNSPEC, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER, nullptr, aa, &sz);
  if (r == ERROR_BUFFER_OVERFLOW) { b.resize(sz); aa = (IP_ADAPTER_ADDRESSES*)b.data(); r = GetAdaptersAddresses(AF_UNSPEC, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER, nullptr, aa, &sz); }
  if (r != NO_ERROR) { err("liste des cartes impossible"); return 2; }
  std::string s = "["; bool first = true; std::map<W, bool> vus;
  for (; aa; aa = aa->Next) {
    if (aa->OperStatus != IfOperStatusUp || (aa->IfType != IF_TYPE_ETHERNET_CSMACD && aa->IfType != IF_TYPE_IEEE80211)) continue;
    int wn = MultiByteToWideChar(CP_ACP, 0, aa->AdapterName, -1, nullptr, 0); W guid((size_t)wn, L'\0'); MultiByteToWideChar(CP_ACP, 0, aa->AdapterName, -1, &guid[0], wn); guid.resize(wcslen(guid.c_str())); if (vus[guid]) continue; vus[guid] = true;
    W sub = nicSub(guid); if (sub.empty()) continue; HKEY k; if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, (CLSNET + L"\\" + sub).c_str(), 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) continue;
    DWORD ch = 0; rdDw(k, L"Characteristics", ch); if (!(ch & 4)) { RegCloseKey(k); continue; } // 4 = carte physique (les cartes virtuelles sont ignorées)
    DWORD pc = 0; bool hasPc = rdDw(k, L"PnPCapabilities", pc);
    std::string adv = "[", lat = "["; bool fa = true, fl = true;
    HKEY np; if (RegOpenKeyExW(k, L"Ndi\\Params", 0, KEY_ENUMERATE_SUB_KEYS | KEY_QUERY_VALUE | KEY_WOW64_64KEY, &np) == ERROR_SUCCESS) {
      for (DWORD i = 0;; i++) { wchar_t kw[128]; DWORD ln = 128; if (RegEnumKeyExW(np, i, kw, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break; HKEY pk; if (RegOpenKeyExW(np, kw, 0, KEY_QUERY_VALUE | KEY_ENUMERATE_SUB_KEYS | KEY_WOW64_64KEY, &pk) != ERROR_SUCCESS) continue;
        W desc; rdSz(pk, L"ParamDesc", desc); W K = kw; bool isLat = K == L"*InterruptModeration" || K == L"*FlowControl" || K == L"*LsoV2IPv4" || K == L"*LsoV2IPv6"; bool isEco = paramMatch(desc, K);
        if (isLat || isEco) { W rv; if (!rdSz(k, K, rv)) { RegCloseKey(pk); continue; } W disp = rv; HKEY ek; if (RegOpenKeyExW(pk, L"enum", 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &ek) == ERROR_SUCCESS) { W t; if (rdSz(ek, rv, t)) disp = t; RegCloseKey(ek); }
          std::string o = "{\"p\":\"" + jesc(desc) + "\",\"kw\":\"" + jesc(K) + "\",\"v\":\"" + jesc(disp) + "\",\"rv\":\"" + jesc(rv) + "\"}"; if (isEco) { if (!fa) adv += ","; adv += o; fa = false; } if (isLat) { if (!fl) lat += ","; lat += o; fl = false; } }
        RegCloseKey(pk); }
      RegCloseKey(np); }
    adv += "]"; lat += "]"; W desc2; rdSz(k, L"DriverDesc", desc2); RegCloseKey(k);
    if (!first) s += ","; first = false;
    s += "{\"n\":\"" + jesc(aa->FriendlyName ? W(aa->FriendlyName) : W()) + "\",\"d\":\"" + jesc(desc2) + "\",\"g\":\"" + jesc(guid) + "\",\"pc\":" + (hasPc ? std::to_string((unsigned long)pc) : std::string("null")) + ",\"adv\":" + adv + ",\"lat\":" + lat + "}";
  }
  out(s + "]"); return 0;
}
// nic set <guid> <mot-clé> <valeur> : écrit une propriété avancée (avec journal) ; nic pnp <guid> <valeur> : PnPCapabilities (avec journal)
// nic put <guid> <mot-clé> <S|D|del> [valeur] : pareil SANS journal (pour remettre l'ancienne valeur)
static int nicRestartCmd(const W& guid) {
  W sub = nicSub(guid); if (sub.empty()) return 2; HKEY k; if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, (CLSNET + L"\\" + sub).c_str(), 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return 2;
  W inst; bool ok = rdSz(k, L"DeviceInstanceID", inst); RegCloseKey(k); if (!ok) { err("identifiant du peripherique introuvable"); return 2; }
  HMODULE m = LoadLibraryW(L"setupapi.dll"); if (!m) return 2;
  typedef HDEVINFO(WINAPI* fCreate)(const GUID*, HWND); typedef BOOL(WINAPI* fOpen)(HDEVINFO, PCWSTR, HWND, DWORD, PSP_DEVINFO_DATA); typedef BOOL(WINAPI* fSet)(HDEVINFO, PSP_DEVINFO_DATA, PSP_CLASSINSTALL_HEADER, DWORD); typedef BOOL(WINAPI* fCall)(DI_FUNCTION, HDEVINFO, PSP_DEVINFO_DATA); typedef BOOL(WINAPI* fDest)(HDEVINFO);
  auto c1 = (fCreate)GetProcAddress(m, "SetupDiCreateDeviceInfoList"); auto o1 = (fOpen)GetProcAddress(m, "SetupDiOpenDeviceInfoW"); auto s1 = (fSet)GetProcAddress(m, "SetupDiSetClassInstallParamsW"); auto k1 = (fCall)GetProcAddress(m, "SetupDiCallClassInstaller"); auto d1 = (fDest)GetProcAddress(m, "SetupDiDestroyDeviceInfoList");
  if (!c1 || !o1 || !s1 || !k1 || !d1) return 2; HDEVINFO h = c1(nullptr, nullptr); if (h == INVALID_HANDLE_VALUE) return 2; SP_DEVINFO_DATA di; memset(&di, 0, sizeof(di)); di.cbSize = sizeof(di); int rr = 2;
  if (o1(h, inst.c_str(), nullptr, 0, &di)) { SP_PROPCHANGE_PARAMS pp; memset(&pp, 0, sizeof(pp)); pp.ClassInstallHeader.cbSize = sizeof(SP_CLASSINSTALL_HEADER); pp.ClassInstallHeader.InstallFunction = DIF_PROPERTYCHANGE; pp.StateChange = DICS_PROPCHANGE; pp.Scope = DICS_FLAG_GLOBAL; pp.HwProfile = 0; if (s1(h, &di, &pp.ClassInstallHeader, sizeof(pp)) && k1(DIF_PROPERTYCHANGE, h, &di)) rr = 0; }
  d1(h); return rr;
}
static int nicCmd(const std::vector<W>& a) {
  if (a.empty()) return nicListCmd();
  if (a.size() < 2 || !guidOk(a[1])) { err("usage nic"); return 2; }
  if (a[0] == L"restart") return nicRestartCmd(a[1]);
  W sub = nicSub(a[1]); if (sub.empty()) { err("carte introuvable"); return 2; } W path = nicPath(sub);
  if (a[0] == L"set" && a.size() == 4 && kwOk(a[2])) { bool lat = a[2] == L"*InterruptModeration" || a[2] == L"*FlowControl" || a[2] == L"*LsoV2IPv4" || a[2] == L"*LsoV2IPv6"; return jsetCmd({ lat ? L"carte-lat" : L"carte", path, a[2], L"S", a[3] }); }
  if (a[0] == L"pnp" && a.size() == 3) return jsetCmd({ L"carte", path, L"PnPCapabilities", L"D", a[2] });
  if (a[0] == L"put" && a.size() >= 4 && kwOk(a[2])) { if (a[3] == L"del") return regdel(path, a[2]); if (a.size() != 5) return 2; return a[3] == L"S" ? regsetsz(path, a[2], a[4]) : regset(path, a[2], a[4]); }
  err("usage nic"); return 2;
}

// ---------- DNS (mesure) et priorité réseau des jeux (QoS) natifs ----------
// dnsbench <serveur> <nom>... : envoie une vraie requête DNS (UDP 53) et rend la moyenne en ms (0 = pas de réponse)
static int dnsbenchCmd(const std::vector<W>& a) {
  if (a.size() < 2) { err("usage dnsbench"); return 2; }
  WSADATA wd; if (WSAStartup(MAKEWORD(2, 2), &wd)) return 2; std::string srv = u8(a[0]); sockaddr_in sa; memset(&sa, 0, sizeof(sa)); sa.sin_family = AF_INET; sa.sin_port = htons(53);
  if (InetPtonA(AF_INET, srv.c_str(), &sa.sin_addr) != 1) { err("adresse invalide"); WSACleanup(); return 2; }
  double tot = 0; int n = 0;
  for (size_t i = 1; i < a.size(); i++) {
    std::string nom = u8(a[i]); std::string q; q += (char)(0x56 + i); q += (char)0xB0; q += (char)1; q += (char)0; q += (char)0; q += (char)1; q.append(6, '\0'); size_t p = 0;
    while (p <= nom.size()) { size_t e = nom.find('.', p); if (e == std::string::npos) e = nom.size(); if (e - p > 63) break; q += (char)(e - p); q += nom.substr(p, e - p); p = e + 1; if (e == nom.size()) break; }
    q += (char)0; q += (char)0; q += (char)1; q += (char)0; q += (char)1;
    SOCKET s = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP); if (s == INVALID_SOCKET) continue; DWORD to = 1500; setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, (const char*)&to, sizeof(to));
    LARGE_INTEGER f, t0, t1; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&t0); char buf[512];
    if (sendto(s, q.data(), (int)q.size(), 0, (sockaddr*)&sa, sizeof(sa)) > 0) { int r = recv(s, buf, sizeof(buf), 0); QueryPerformanceCounter(&t1); if (r >= 12 && (unsigned char)buf[0] == (unsigned char)q[0]) { tot += (double)(t1.QuadPart - t0.QuadPart) * 1000.0 / (double)f.QuadPart; n++; } }
    closesocket(s);
  }
  WSACleanup(); out(std::to_string(n ? (int)(tot / n + 0.5) : 0)); return 0;
}
// qos on <exe>... | off | count : stratégie de priorité réseau (DSCP 46) dans le magasin de stratégies de Windows
static const W QOSK = L"SOFTWARE\\Policies\\Microsoft\\Windows\\QoS";
static int qosOff() {
  HKEY k; if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, QOSK.c_str(), 0, KEY_ENUMERATE_SUB_KEYS | KEY_WRITE | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) return 0;
  std::vector<W> l; for (DWORD i = 0;; i++) { wchar_t nm[256]; DWORD ln = 256; if (RegEnumKeyExW(k, i, nm, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break; if (W(nm).compare(0, 7, L"VB OPTI") == 0) l.push_back(nm); }
  for (auto& x : l) RegDeleteKeyW(k, x.c_str()); RegCloseKey(k); return (int)l.size();
}
static void qosRafraichir() { HMODULE m = LoadLibraryW(L"userenv.dll"); if (!m) return; typedef BOOL(WINAPI* F)(BOOL, DWORD); F f = (F)GetProcAddress(m, "RefreshPolicyEx"); if (f) f(TRUE, 1 /*RP_FORCE*/); }
static int qosCmd(const std::vector<W>& a) {
  if (a.empty()) return 2;
  if (a[0] == L"count") { HKEY k; int n = 0; if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, QOSK.c_str(), 0, KEY_ENUMERATE_SUB_KEYS | KEY_WOW64_64KEY, &k) == ERROR_SUCCESS) { for (DWORD i = 0;; i++) { wchar_t nm[256]; DWORD ln = 256; if (RegEnumKeyExW(k, i, nm, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break; if (W(nm).compare(0, 7, L"VB OPTI") == 0) n++; } RegCloseKey(k); } out(std::to_string(n)); return 0; }
  if (a[0] == L"off") { qosOff(); qosRafraichir(); return 0; }
  if (a[0] != L"on") return 2;
  qosOff(); int n = 0;
  for (size_t i = 1; i < a.size(); i++) { const W& e = a[i]; bool bon = !e.empty() && e.size() < 80; for (wchar_t c : e) if (!(iswalnum(c) || c == L'.' || c == L'_' || c == L'-')) bon = false; if (!bon) continue;
    W key = L"HKLM\\" + QOSK + L"\\VB OPTI " + e; bool ok = regsetsz(key, L"Version", L"1.0") == 0; ok = ok && regsetsz(key, L"Application Name", e) == 0; ok = ok && regsetsz(key, L"Protocol", L"*") == 0;
    ok = ok && regsetsz(key, L"Local Port", L"*") == 0 && regsetsz(key, L"Local IP", L"*") == 0 && regsetsz(key, L"Local IP Prefix Length", L"*") == 0 && regsetsz(key, L"Remote Port", L"*") == 0 && regsetsz(key, L"Remote IP", L"*") == 0 && regsetsz(key, L"Remote IP Prefix Length", L"*") == 0 && regsetsz(key, L"DSCP Value", L"46") == 0 && regsetsz(key, L"Throttle Rate", L"-1") == 0; if (ok) n++; }
  qosRafraichir(); out(std::to_string(n)); return 0;
}

// ---------- Outils génériques (remplacent la plupart des appels PowerShell restants) ----------
// wmi <espace> <requête WQL> : lit WMI et rend un tableau JSON (toutes les propriétés de chaque objet)
static void jvar(std::string& o, VARIANT& v);
static void jarr(std::string& o, VARIANT& v) {
  SAFEARRAY* sa = v.parray; if (!sa || SafeArrayGetDim(sa) != 1) { o += "null"; return; } LONG lo = 0, hi = -1; SafeArrayGetLBound(sa, 1, &lo); SafeArrayGetUBound(sa, 1, &hi); VARTYPE et = v.vt & ~VT_ARRAY; o += "[";
  for (LONG i = lo; i <= hi; i++) { if (i > lo) o += ","; VARIANT e; VariantInit(&e); if (et == VT_VARIANT) SafeArrayGetElement(sa, &i, &e); else { e.vt = et; SafeArrayGetElement(sa, &i, &e.llVal); } jvar(o, e); if (et != VT_VARIANT && et != VT_BSTR) { /* types simples : rien à libérer */ } else VariantClear(&e); }
  o += "]";
}
static void jvar(std::string& o, VARIANT& v) {
  if (v.vt & VT_ARRAY) { jarr(o, v); return; }
  switch (v.vt) {
    case VT_NULL: case VT_EMPTY: o += "null"; return;
    case VT_BOOL: o += v.boolVal ? "true" : "false"; return;
    case VT_I1: case VT_I2: case VT_I4: case VT_UI1: case VT_UI2: case VT_UI4: case VT_INT: case VT_UINT: { VARIANT d; VariantInit(&d); if (SUCCEEDED(VariantChangeType(&d, &v, 0, VT_I8))) { o += std::to_string((long long)d.llVal); return; } o += "null"; return; }
    case VT_R4: case VT_R8: { VARIANT d; VariantInit(&d); if (SUCCEEDED(VariantChangeType(&d, &v, 0, VT_R8))) { char b[64]; snprintf(b, sizeof(b), "%.6g", d.dblVal); o += b; return; } o += "null"; return; }
    default: { VARIANT d; VariantInit(&d); if (SUCCEEDED(VariantChangeType(&d, &v, 0, VT_BSTR)) && d.bstrVal) { o += "\"" + jesc(W(d.bstrVal)) + "\""; VariantClear(&d); return; } o += "null"; }
  }
}
static int wmiCmd(const std::vector<W>& a) {
  if (a.size() != 2) { err("usage wmi"); return 2; }
  HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED); bool init = SUCCEEDED(hr); CoInitializeSecurity(nullptr, -1, nullptr, nullptr, RPC_C_AUTHN_LEVEL_DEFAULT, RPC_C_IMP_LEVEL_IMPERSONATE, nullptr, EOAC_NONE, nullptr);
  IWbemLocator* loc = nullptr; int rc = 2;
  if (SUCCEEDED(CoCreateInstance(CLSID_WbemLocator, nullptr, CLSCTX_INPROC_SERVER, IID_IWbemLocator, (void**)&loc))) {
    IWbemServices* svc = nullptr; BSTR ns = SysAllocString(a[0].c_str());
    if (SUCCEEDED(loc->ConnectServer(ns, nullptr, nullptr, nullptr, 0, nullptr, nullptr, &svc))) {
      CoSetProxyBlanket(svc, RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE, nullptr, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE, nullptr, EOAC_NONE);
      BSTR wql = SysAllocString(L"WQL"), q = SysAllocString(a[1].c_str()); IEnumWbemClassObject* en = nullptr;
      if (SUCCEEDED(svc->ExecQuery(wql, q, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, nullptr, &en))) {
        std::string o = "["; bool first = true; IWbemClassObject* ob = nullptr; ULONG n = 0;
        while (en->Next(WBEM_INFINITE, 1, &ob, &n) == S_OK && n) { if (!first) o += ","; first = false; o += "{"; ob->BeginEnumeration(WBEM_FLAG_NONSYSTEM_ONLY); BSTR nm = nullptr; VARIANT v; bool f2 = true;
          while (ob->Next(0, &nm, &v, nullptr, nullptr) == S_OK) { if (!f2) o += ","; f2 = false; o += "\"" + jesc(W(nm)) + "\":"; jvar(o, v); VariantClear(&v); SysFreeString(nm); }
          ob->EndEnumeration(); o += "}"; ob->Release(); }
        o += "]"; out(o); en->Release(); rc = 0; }
      SysFreeString(wql); SysFreeString(q); svc->Release(); }
    SysFreeString(ns); loc->Release(); }
  if (rc) err("requete WMI impossible"); if (init) CoUninitialize(); return rc;
}
// evt <journal> <XPath> <max> : derniers événements du journal Windows, en XML (tableau JSON de chaînes)
static int evtCmd(const std::vector<W>& a) {
  if (a.size() != 3) { err("usage evt"); return 2; } int mx = _wtoi(a[2].c_str()); if (mx < 1 || mx > 200) mx = 20;
  HMODULE m = LoadLibraryW(L"wevtapi.dll"); if (!m) return 2; typedef HANDLE(WINAPI* fQ)(HANDLE, LPCWSTR, LPCWSTR, DWORD); typedef BOOL(WINAPI* fN)(HANDLE, DWORD, HANDLE*, DWORD, DWORD, PDWORD); typedef BOOL(WINAPI* fR)(HANDLE, HANDLE, DWORD, DWORD, PVOID, PDWORD, PDWORD); typedef BOOL(WINAPI* fC)(HANDLE);
  auto Q = (fQ)GetProcAddress(m, "EvtQuery"); auto N = (fN)GetProcAddress(m, "EvtNext"); auto R = (fR)GetProcAddress(m, "EvtRender"); auto C = (fC)GetProcAddress(m, "EvtClose"); if (!Q || !N || !R || !C) return 2;
  HANDLE h = Q(nullptr, a[0].c_str(), a[1].c_str(), 0x1 /*EvtQueryChannelPath*/ | 0x200 /*EvtQueryReverseDirection*/); if (!h) { err("journal illisible"); return 2; }
  std::string o = "["; int cnt = 0; HANDLE ev[8];
  while (cnt < mx) { DWORD got = 0; if (!N(h, 8, ev, 2000, 0, &got) || !got) break; for (DWORD i = 0; i < got && cnt < mx; i++) { DWORD need = 0, used = 0; R(nullptr, ev[i], 1 /*EvtRenderEventXml*/, 0, nullptr, &need, &used); if (need) { std::vector<wchar_t> b(need / 2 + 2, 0); if (R(nullptr, ev[i], 1, need, b.data(), &need, &used)) { if (cnt) o += ","; o += "\"" + jesc(W(b.data())) + "\""; cnt++; } } C(ev[i]); } }
  C(h); out(o + "]"); return 0;
}
// dns : serveurs DNS de chaque carte active (JSON [{a:alias, i:index, d:[adresses]}])
static int dnsListCmd() {
  ULONG sz = 32768; std::vector<char> b(sz); IP_ADAPTER_ADDRESSES* aa = (IP_ADAPTER_ADDRESSES*)b.data(); ULONG r = GetAdaptersAddresses(AF_INET, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST, nullptr, aa, &sz);
  if (r == ERROR_BUFFER_OVERFLOW) { b.resize(sz); aa = (IP_ADAPTER_ADDRESSES*)b.data(); r = GetAdaptersAddresses(AF_INET, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST, nullptr, aa, &sz); }
  if (r != NO_ERROR) return 2; std::string s = "["; bool f = true;
  for (; aa; aa = aa->Next) { if (aa->OperStatus != IfOperStatusUp || (aa->IfType != IF_TYPE_ETHERNET_CSMACD && aa->IfType != IF_TYPE_IEEE80211)) continue; std::string d = "["; bool fd = true;
    for (auto* ds = aa->FirstDnsServerAddress; ds; ds = ds->Next) { if (ds->Address.lpSockaddr->sa_family != AF_INET) continue; char ip[64]; inet_ntop(AF_INET, &((sockaddr_in*)ds->Address.lpSockaddr)->sin_addr, ip, sizeof(ip)); if (!fd) d += ","; fd = false; d += std::string("\"") + ip + "\""; } d += "]";
    if (!f) s += ","; f = false; s += "{\"a\":\"" + jesc(W(aa->FriendlyName)) + "\",\"i\":" + std::to_string((unsigned long)aa->IfIndex) + ",\"d\":" + d + "}"; }
  out(s + "]"); return 0;
}
// corbeille size | clear
static int corbeilleCmd(const std::vector<W>& a) {
  if (a.empty()) return 2; if (a[0] == L"size") { SHQUERYRBINFO q; memset(&q, 0, sizeof(q)); q.cbSize = sizeof(q); if (SHQueryRecycleBinW(nullptr, &q) != S_OK) { out("0"); return 0; } out(std::to_string((long long)q.i64Size)); return 0; }
  if (a[0] == L"clear") { SHEmptyRecycleBinW(nullptr, nullptr, SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND); return 0; } return 2;
}
// procpath <nom> : chemin complet du premier processus de ce nom (sans .exe)
static int procPathCmd(const std::vector<W>& a) {
  if (a.empty()) return 2; W nom = minus(a[0]); HANDLE sn = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0); if (sn == INVALID_HANDLE_VALUE) return 2; PROCESSENTRY32W pe; pe.dwSize = sizeof(pe);
  if (Process32FirstW(sn, &pe)) do { W b = minus(W(pe.szExeFile)); if (b.size() > 4 && b.substr(b.size() - 4) == L".exe") b.resize(b.size() - 4); if (b == nom) { HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pe.th32ProcessID); if (p) { wchar_t pt[MAX_PATH * 2]; DWORD n = MAX_PATH * 2; if (QueryFullProcessImageNameW(p, 0, pt, &n)) { out(u8(W(pt))); CloseHandle(p); CloseHandle(sn); return 0; } CloseHandle(p); } } } while (Process32NextW(sn, &pe));
  CloseHandle(sn); return 0;
}
// regkey <clé> : 1 si la clé existe, sinon 0
static int regkeyCmd(const W& p) { HKEY root; W sub; if (!parseKey(p, root, sub)) return 2; HKEY k; bool ok = RegOpenKeyExW(root, sub.c_str(), 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &k) == ERROR_SUCCESS; if (ok) RegCloseKey(k); out(ok ? "1" : "0"); return 0; }

// regenum <clé> : sous-clés et valeurs (texte ou nombre) d'une clé, en JSON {s:[...], v:[{n,v}]}
static int regenumCmd(const W& p) {
  HKEY root; W sub; if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; } HKEY k;
  if (RegOpenKeyExW(root, sub.c_str(), 0, KEY_QUERY_VALUE | KEY_ENUMERATE_SUB_KEYS | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) { out("{\"s\":[],\"v\":[]}"); return 0; }
  std::string o = "{\"s\":["; for (DWORD i = 0;; i++) { wchar_t nm[512]; DWORD ln = 512; if (RegEnumKeyExW(k, i, nm, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break; if (i) o += ","; o += "\"" + jesc(W(nm)) + "\""; }
  o += "],\"v\":["; bool f = true;
  for (DWORD i = 0;; i++) { wchar_t nm[512]; DWORD ln = 512, t = 0, sz = 0; if (RegEnumValueW(k, i, nm, &ln, nullptr, &t, nullptr, &sz) != ERROR_SUCCESS) break;
    if (t == REG_SZ || t == REG_EXPAND_SZ) { std::vector<wchar_t> b(sz / 2 + 2, 0); DWORD s2 = sz; if (RegQueryValueExW(k, nm, nullptr, &t, (LPBYTE)b.data(), &s2) != ERROR_SUCCESS) continue; if (!f) o += ","; f = false; o += "{\"n\":\"" + jesc(W(nm)) + "\",\"v\":\"" + jesc(W(b.data())) + "\"}"; }
    else if (t == REG_DWORD) { DWORD v = 0, s2 = 4; if (RegQueryValueExW(k, nm, nullptr, &t, (LPBYTE)&v, &s2) != ERROR_SUCCESS) continue; if (!f) o += ","; f = false; o += "{\"n\":\"" + jesc(W(nm)) + "\",\"v\":" + std::to_string((unsigned long)v) + "}"; } }
  RegCloseKey(k); out(o + "]}"); return 0;
}
// purge : vide la liste « en attente » de la mémoire de Windows (NtSetSystemInformation, comme RAMMap)
static int purgeCmd() {
  HANDLE tk; if (OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &tk)) { TOKEN_PRIVILEGES tp; tp.PrivilegeCount = 1; tp.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED; if (LookupPrivilegeValueW(nullptr, L"SeProfileSingleProcessPrivilege", &tp.Privileges[0].Luid)) AdjustTokenPrivileges(tk, FALSE, &tp, 0, nullptr, nullptr); CloseHandle(tk); }
  typedef LONG(NTAPI* F)(int, PVOID, ULONG); F f = (F)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "NtSetSystemInformation"); if (!f) return 2; int cmd = 4; /* MemoryPurgeStandbyList */ LONG r = f(80 /* SystemMemoryListInformation */, &cmd, sizeof(cmd)); out(std::to_string((long)r)); return r == 0 ? 0 : 1;
}

// regtree <clé> : pour chaque sous-clé, ses valeurs (texte/nombre) en un seul appel : [{k:"nom", v:{nom:valeur}}]
static int regtreeCmd(const W& p) {
  HKEY root; W sub; if (!parseKey(p, root, sub)) { err("cle invalide"); return 2; } HKEY k;
  if (RegOpenKeyExW(root, sub.c_str(), 0, KEY_ENUMERATE_SUB_KEYS | KEY_WOW64_64KEY, &k) != ERROR_SUCCESS) { out("[]"); return 0; }
  std::string o = "["; bool f = true;
  for (DWORD i = 0;; i++) { wchar_t nm[512]; DWORD ln = 512; if (RegEnumKeyExW(k, i, nm, &ln, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break; HKEY s; if (RegOpenKeyExW(k, nm, 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &s) != ERROR_SUCCESS) continue;
    if (!f) o += ","; f = false; o += "{\"k\":\"" + jesc(W(nm)) + "\",\"v\":{"; bool fv = true;
    for (DWORD j = 0;; j++) { wchar_t vn[256]; DWORD vl = 256, t = 0, sz = 0; if (RegEnumValueW(s, j, vn, &vl, nullptr, &t, nullptr, &sz) != ERROR_SUCCESS) break;
      if (t == REG_SZ || t == REG_EXPAND_SZ) { std::vector<wchar_t> b(sz / 2 + 2, 0); DWORD s2 = sz; if (RegQueryValueExW(s, vn, nullptr, &t, (LPBYTE)b.data(), &s2) != ERROR_SUCCESS) continue; if (!fv) o += ","; fv = false; o += "\"" + jesc(W(vn)) + "\":\"" + jesc(W(b.data())) + "\""; }
      else if (t == REG_DWORD) { DWORD v = 0, s2 = 4; if (RegQueryValueExW(s, vn, nullptr, &t, (LPBYTE)&v, &s2) != ERROR_SUCCESS) continue; if (!fv) o += ","; fv = false; o += "\"" + jesc(W(vn)) + "\":" + std::to_string((unsigned long)v); } }
    o += "}}"; RegCloseKey(s); }
  RegCloseKey(k); out(o + "]"); return 0;
}

// ecran : « actuel|max|largeur|hauteur » (fréquence actuelle, fréquence max à la résolution actuelle)
static int ecranCmd() {
  DEVMODEW d; memset(&d, 0, sizeof(d)); d.dmSize = sizeof(d); if (!EnumDisplaySettingsW(nullptr, ENUM_CURRENT_SETTINGS, &d)) return 2; DWORD cur = d.dmDisplayFrequency, w = d.dmPelsWidth, h = d.dmPelsHeight, mx = cur;
  for (DWORD i = 0;; i++) { DEVMODEW e; memset(&e, 0, sizeof(e)); e.dmSize = sizeof(e); if (!EnumDisplaySettingsW(nullptr, i, &e)) break; if (e.dmPelsWidth == w && e.dmPelsHeight == h && e.dmDisplayFrequency > mx) mx = e.dmDisplayFrequency; }
  out(std::to_string(cur) + "|" + std::to_string(mx) + "|" + std::to_string(w) + "|" + std::to_string(h)); return 0;
}

// uefi : demande au firmware d'ouvrir son menu (BIOS) au prochain démarrage (variable OsIndications, bit 0)
static int uefiCmd() {
  HANDLE tk; if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &tk)) return 2; TOKEN_PRIVILEGES tp; tp.PrivilegeCount = 1; tp.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED;
  if (!LookupPrivilegeValueW(nullptr, L"SeSystemEnvironmentPrivilege", &tp.Privileges[0].Luid) || !AdjustTokenPrivileges(tk, FALSE, &tp, 0, nullptr, nullptr)) { CloseHandle(tk); err("privilege refuse"); return 2; } CloseHandle(tk);
  const wchar_t* g = L"{8be4df61-93ca-11d2-aa0d-00e098032b8c}"; unsigned long long v = 0; DWORD n = GetFirmwareEnvironmentVariableW(L"OsIndications", g, &v, 8); if (n != 8) v = 0; v |= 1;
  if (!SetFirmwareEnvironmentVariableW(L"OsIndications", g, &v, 8)) { err("ecriture refusee (" + std::to_string((long)GetLastError()) + ")"); return 2; } out("OK"); return 0;
}
// runas <exe> [arguments] : relance un programme en administrateur (fenêtre de confirmation Windows)
static int runasCmd(const std::vector<W>& a) {
  if (a.empty()) return 2; W args; for (size_t i = 1; i < a.size(); i++) { if (i > 1) args += L" "; args += L"\"" + a[i] + L"\""; }
  HINSTANCE r = ShellExecuteW(nullptr, L"runas", a[0].c_str(), args.empty() ? nullptr : args.c_str(), nullptr, SW_SHOWNORMAL); if ((INT_PTR)r <= 32) { err("lancement refuse"); return 2; } out("OK"); return 0;
}

int main() {
  int argc = 0;
  LPWSTR* av = CommandLineToArgvW(GetCommandLineW(), &argc);
  if (!av || argc < 2) { err("usage : vbcore <commande>"); return 1; }
  W c = av[1];
  std::vector<W> a;
  for (int i = 2; i < argc; i++) a.push_back(av[i]);
  int r = 1;
  if (c == L"ver") { out("vbcore 22"); r = 0; }
  else if (c == L"jset") r = jsetCmd(a);
  else if (c == L"jundo") r = jundoCmd(a);
  else if (c == L"jlist") r = jlistCmd();
  else if (c == L"hw") r = hwCmd();
  else if (c == L"nic") r = nicCmd(a);
  else if (c == L"dnsbench") r = dnsbenchCmd(a);
  else if (c == L"qos") r = qosCmd(a);
  else if (c == L"wmi") r = wmiCmd(a);
  else if (c == L"regenum" && a.size() == 1) r = regenumCmd(a[0]);
  else if (c == L"purge") r = purgeCmd();
  else if (c == L"uefi") r = uefiCmd();
  else if (c == L"runas") r = runasCmd(a);
  else if (c == L"ecran") r = ecranCmd();
  else if (c == L"regtree" && a.size() == 1) r = regtreeCmd(a[0]);
  else if (c == L"evt") r = evtCmd(a);
  else if (c == L"dns") r = dnsListCmd();
  else if (c == L"corbeille") r = corbeilleCmd(a);
  else if (c == L"procpath") r = procPathCmd(a);
  else if (c == L"regkey" && a.size() == 1) r = regkeyCmd(a[0]);
  else if (c == L"restore") r = restoreCmd(a);
  else if (c == L"procs") r = procs();
  else if (c == L"mesure") r = mesureCmd(a);
  else if (c == L"regget" && a.size() == 2) r = regget(a[0], a[1]);
  else if (c == L"regset" && a.size() == 3) r = regset(a[0], a[1], a[2]);
  else if (c == L"regdel" && a.size() == 2) r = regdel(a[0], a[1]);
  else if (c == L"regsetsz" && a.size() == 3) r = regsetsz(a[0], a[1], a[2]);
  else if (c == L"regsetbin" && a.size() == 3) r = regsetbin(a[0], a[1], a[2]);
  else if (c == L"reggetbin" && a.size() == 2) r = reggetbin(a[0], a[1]);
  else if (c == L"nagle") r = nagleCmd(a);
  else if (c == L"ping") r = pingCmd(a);
  else if (c == L"hz") r = hzCmd();
  else if (c == L"spi") r = spiCmd(a);
  else if (c == L"prio") r = prioCmd(a);
  else if (c == L"fond") r = fondCmd(a);
  else if (c == L"setprio") r = setPrioCmd(a);
  else if (c == L"kill") r = killCmd(a);
  else if (c == L"stall") r = stallCmd(a);
  else if (c == L"timer") r = timerCmd(a);
  else if (c == L"eco") r = ecoCmd(a);
  else if (c == L"ecopid") r = ecoPidCmd(a);
  else if (c == L"calme") r = calmeCmd(a);
  else if (c == L"gouv") r = gouvCmd(a);
  else if (c == L"fps") r = fpsCmd(a);
  else if (c == L"burn") r = burnCmd(a);
  else if (c == L"jeuprio") r = jeuPrioCmd(a);
  else if (c == L"size") r = sizeCmd(a);
  else if (c == L"clean") r = cleanCmd(a);
  else err("commande inconnue");
  LocalFree(av);
  return r;
}
