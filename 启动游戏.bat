@echo off
rem One-click launcher: start local static server and open the game.
cd /d "%~dp0"
start "starbox-server" /min cmd /c "python -m http.server 8000"
timeout /t 1 /nobreak >nul
start "" "http://localhost:8000/index.html"
exit
