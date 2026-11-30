@echo off
chcp 65001 >nul
title Orea - lancement
cd /d "%~dp0"

echo.
echo   ===============================================
echo     Orea : demarrage de l'API et du site
echo   ===============================================
echo.

rem --- Port de l'API : 8000, ou 8001 si un autre programme occupe deja le 8000 ---
set API_PORT=8000
netstat -ano | findstr /R /C:":8000 .*LISTENING" >nul && set API_PORT=8001
if "%API_PORT%"=="8001" echo   Le port 8000 est deja pris : l'API utilisera le port 8001.
rem Le site relaie /api/v1 vers cette adresse (lue au moment du build).
set API_INTERNAL_URL=http://127.0.0.1:%API_PORT%

rem --- API (FastAPI) dans sa propre fenetre ---
start "Orea - API (port %API_PORT%)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port %API_PORT%"

rem --- Site (Next.js) : version optimisee, bien plus rapide que le mode dev ---
echo   Preparation de la version optimisee du site (environ 1 minute)...
echo.
cd /d "%~dp0frontend"
call npm run build
if errorlevel 1 (
  echo.
  echo   La preparation du site a echoue : voir les messages ci-dessus.
  pause
  exit /b 1
)
start "Orea - Site (port 3000)" cmd /k "cd /d "%~dp0frontend" && npm run serve"

echo.
echo   Le site s'ouvre dans quelques secondes...
timeout /t 5 /nobreak >nul
start "" http://localhost:3000

echo.
echo   Site      : http://localhost:3000
echo   API       : http://127.0.0.1:%API_PORT%/docs
echo   Comptes   : aya@orea.ci, koffi@orea.ci, relais.cocody@orea.ci, admin@orea.ci
echo   Mot de passe : Orea2026!
echo.
echo   Pour tout arreter : ferme les deux fenetres "Orea - API" et "Orea - Site".
echo.
pause
