@echo off
cd /d "%~dp0"
if exist server\package.json (
  cd server
  if not exist node_modules echo Dependencies not installed. Run npm install first.
  if exist node_modules npm start
) else (
  echo Server folder not found.
)
pause
