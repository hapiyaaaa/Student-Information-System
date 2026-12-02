@echo off
setlocal
cd /d "%~dp0"
title Student Information System - Setup
echo ============================================
echo   Student Information System - one-time setup
echo ============================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python was not found.
    echo Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH".
    pause
    exit /b 1
)

set "PY=python"

rem --- remove a broken venv left over from an earlier attempt ---
if exist venv (
    venv\Scripts\python.exe -c "import sys" >nul 2>nul
    if errorlevel 1 (
        echo Removing a broken venv folder...
        rmdir /s /q venv 2>nul
    )
)

rem --- create the virtual environment ---
if not exist venv\Scripts\python.exe (
    echo Creating virtual environment...
    python -m venv venv >nul 2>nul
)

if exist venv\Scripts\python.exe (
    set "PY=venv\Scripts\python.exe"
    echo Using virtual environment.
) else (
    echo [NOTE] Could not create a virtual environment here - Windows blocked it.
    echo        Installing the packages for your user account instead. This is fine.
)
echo.

echo Installing Flask, Supabase and python-dotenv...
"%PY%" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 (
    echo.
    echo [ERROR] Installing packages failed. Check your internet connection and try again.
    pause
    exit /b 1
)

if not exist .env (
    copy .env.example .env >nul
    echo.
    echo Created .env - Notepad will open it now.
    echo Paste your Supabase URL and SECRET key ^(sb_secret_...^), then save and close Notepad.
    notepad .env
)

echo.
echo ============================================
echo   Setup complete! Double-click run.bat to start the app.
echo ============================================
pause
