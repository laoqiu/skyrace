@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto neednode
node -e "process.exit(require('node:sqlite') ? 0 : 1)" || goto neednode
if not exist "node_modules\quickjs-emscripten\package.json" (
  call npm ci --ignore-scripts --no-audit --no-fund || goto failed
)
if not exist "web\dist\index.html" (
  call npm --prefix web ci --no-audit --no-fund || goto failed
  call npm run build || goto failed
)
node platform\server.cjs --open
if errorlevel 1 goto failed
exit /b 0
:neednode
echo Please install Node.js 22.18 or later from https://nodejs.org/
:failed
pause
exit /b 1
