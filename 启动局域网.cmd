@echo off
cd /d "%~dp0"
if not exist node_modules\ws\package.json (
  call npm.cmd ci --ignore-scripts --no-fund --no-audit
  if errorlevel 1 goto error
)
echo Open http://127.0.0.1:5194/ when ready. Keep this window open while playing.
call npm.cmd run lan
if not errorlevel 1 exit /b 0
:error
echo If the server is already running, visit http://127.0.0.1:5194/
pause
