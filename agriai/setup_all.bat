@echo off
setlocal enabledelayedexpansion

title AgriAi - Setup Completo Automatico

echo =================================================================
echo   AGRIAI - MODULO 1: RACCOLTA IN CAMPO (ALL-IN-ONE SETUP)
echo =================================================================
echo.

cd /d "%~dp0"
set PATH=C:\Program Files\Docker\Docker\resources\bin;%PATH%

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup_all.ps1" %*
set SCRIPT_EXIT=%ERRORLEVEL%

if %SCRIPT_EXIT% neq 0 (
    echo.
    echo -----------------------------------------------------------------
    echo [AVVISO] Lo script si e' interrotto con codice: %SCRIPT_EXIT%
    echo -----------------------------------------------------------------
    echo Premi un tasto per chiudere questa finestra...
    pause >nul
    exit /b %SCRIPT_EXIT%
)

echo.
echo Operazione completata. Premi un tasto per uscire...
pause >nul
