@echo off
chcp 65001 >nul
cd /d "%~dp0"
title VB OPTI - Creation de l'installeur

rem === Droits administrateur (necessaire a electron-builder sous Windows) ===
fltmc >nul 2>&1
if errorlevel 1 (
  echo  Clique sur Oui dans la fenetre Windows...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo  Lance d'abord LANCER.bat une fois pour installer les outils, puis recommence.
  pause
  exit /b 1
)

set CSC_IDENTITY_AUTO_DISCOVERY=false
echo.
echo  Creation de VB-OPTI-Setup.exe (5 a 10 minutes, ne ferme pas cette fenetre)...
echo.
call npm run build
if errorlevel 1 (
  echo.
  echo  ERREUR pendant la creation. Fais une capture de cette fenetre et envoie-la.
  pause
  exit /b 1
)
echo.
echo  Termine ! Ton installeur est dans le dossier "dist".
start "" "%~dp0dist"
pause
