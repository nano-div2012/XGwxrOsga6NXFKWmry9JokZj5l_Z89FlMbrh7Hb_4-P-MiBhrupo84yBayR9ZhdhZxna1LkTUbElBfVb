@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js belum terpasang. Unduh di https://nodejs.org & pause & exit /b)
:loop
node server.js
echo Server berhenti, menyala lagi dalam 3 detik...
timeout /t 3 >nul
goto loop
