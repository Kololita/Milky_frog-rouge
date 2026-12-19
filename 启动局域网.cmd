@echo off
cd /d "%~dp0"
node -e "require('ws'); require('sharp')" >nul 2>&1
if errorlevel 1 (
  call npm.cmd ci --ignore-scripts --no-fund --no-audit
  if errorlevel 1 goto error
)
echo Open http://127.0.0.1:5219/ when ready. Keep this window open while playing.
call npm.cmd run lan
if not errorlevel 1 exit /b 0
:error
echo If the server is already running, visit http://127.0.0.1:5219/
pause
