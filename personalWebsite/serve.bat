@echo off
cd /d "%~dp0"
echo Buka http://localhost:8080
python -m http.server 8080
