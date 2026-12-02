@echo off
cd /d "%~dp0"
title Student Information System - Server (close this window to stop)

if not exist .env (
    echo [ERROR] No .env file found. Double-click setup.bat first.
    pause
    exit /b 1
)

set "PY=python"
if exist venv\Scripts\python.exe set "PY=venv\Scripts\python.exe"

echo Starting the server... your browser will open in a few seconds.
echo Keep this window open while using the app. Close it to stop the server.
echo.
start "" cmd /c "timeout /t 3 >nul & start http://127.0.0.1:5000"
"%PY%" run.py
pause
