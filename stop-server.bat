@echo off
setlocal
set PORT=4173
set FOUND=0

for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:":%PORT% .*LISTENING"') do (
  taskkill /PID %%p /T /F >nul 2>&1
  set FOUND=1
)

if "%FOUND%"=="1" (
  echo Server stopped. You can close this window.
) else (
  echo Server is not running.
)
ping -n 4 127.0.0.1 >nul
exit /b 0
