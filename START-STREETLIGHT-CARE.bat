@echo off
setlocal
title Streetlight Care - System Launcher
color 0B

echo ======================================================================
echo           STREETLIGHT CARE - BELAGAVI CITY ONE-CLICK STARTUP
echo ======================================================================
echo.

set "PROJECT_ROOT=%~dp0"
if "%PROJECT_ROOT:~-1%"=="\" set "PROJECT_ROOT=%PROJECT_ROOT:~0,-1%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT_ROOT%\scripts\startup.ps1" -ProjectRoot "%PROJECT_ROOT%"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Streetlight Care startup encountered an error.
    echo Please review the messages above.
    pause
    exit /b %errorlevel%
)

echo.
pause
