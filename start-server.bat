@echo off
setlocal
cd /d "%~dp0"

set PORT=4173
set URL=http://127.0.0.1:%PORT%/

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js first.
  pause
  exit /b 1
)

rem --- already running? ---
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo Server is already running. Opening browser...
  start "" "%URL%"
  exit /b 0
)

rem --- build if needed ---
if not exist "dist\index.html" (
  echo First run: building the app, please wait...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Build failed. See messages above.
    pause
    exit /b 1
  )
)

if not exist "logs" mkdir "logs"

echo Starting LifeGame server on port %PORT% ...
start "LifeGame Server" /min cmd /c "npm run preview -- --host 127.0.0.1 --port %PORT% --strictPort > logs\server.log 2>&1"

rem --- wait until port is listening (max 30s) ---
for /l %%i in (1,1,30) do (
  ping -n 2 127.0.0.1 >nul
  netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul && goto :up
)

echo [ERROR] Server did not start in time. Check logs\server.log
pause
exit /b 1

:up
echo Server is ready: %URL%
start "" "%URL%"
exit /b 0
