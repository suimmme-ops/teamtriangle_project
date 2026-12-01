@echo off
chcp 65001 >nul
cd /d "%~dp0"
set ROOT=%~dp0
set PORT=8766
start "" http://localhost:8766/landing/
node prototype\serve.js
pause
