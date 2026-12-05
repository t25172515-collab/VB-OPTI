@echo off
chcp 65001 >nul
cd /d "%~dp0"
title VB OPTI - Lancement

rem === Droits administrateur : sinon Windows refuse la plupart des reglages ===
fltmc >nul 2>&1
if errorlevel 1 (
  echo  VB OPTI a besoin des droits administrateur. Clique sur Oui dans la fenetre Windows...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

rem === Deja installe ? On lance direct ===
if exist "node_modules\electron\dist\electron.exe" goto lancer

echo.
echo  Premiere installation de VB OPTI (une seule fois, 2-3 minutes)...
echo.

call npm install
if not exist "node_modules\electron\package.json" (
  echo.
  echo  ERREUR : npm install a echoue. Verifie que Node.js est installe.
  pause
  exit /b 1
)

rem === Version d'Electron installee ===
for /f %%v in ('node -p "require('./node_modules/electron/package.json').version"') do set EV=%%v

rem === Cache fixe, hors du projet : survit si tu remplaces le dossier ===
set CACHE=%LOCALAPPDATA%\VB-OPTI-cache
set ZIP=%CACHE%\electron-v%EV%-win32-x64.zip
if not exist "%CACHE%" mkdir "%CACHE%"

if not exist "%ZIP%" (
  echo  Telechargement d'Electron %EV% ...
  powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri 'https://github.com/electron/electron/releases/download/v%EV%/electron-v%EV%-win32-x64.zip' -OutFile '%ZIP%'"
)

echo  Installation d'Electron...
powershell -NoProfile -Command "Expand-Archive -Path '%ZIP%' -DestinationPath 'node_modules\electron\dist' -Force"
<nul set /p ="electron.exe" > "node_modules\electron\path.txt"

if not exist "node_modules\electron\dist\electron.exe" (
  echo.
  echo  ERREUR : Electron n'a pas pu etre installe.
  del "%ZIP%" >nul 2>&1
  pause
  exit /b 1
)

:lancer
echo  Lancement de VB OPTI...
call npm start
if errorlevel 1 pause
