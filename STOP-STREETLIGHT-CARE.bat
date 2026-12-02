@echo off
setlocal
title Streetlight Care - Graceful Shutdown
color 0C

echo ======================================================================
echo           STREETLIGHT CARE - GRACEFUL SYSTEM SHUTDOWN
echo ======================================================================
echo.

set "PROJECT_ROOT=%~dp0"
if "%PROJECT_ROOT:~-1%"=="\" set "PROJECT_ROOT=%PROJECT_ROOT:~0,-1%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT_ROOT%\scripts\shutdown.ps1" -ProjectRoot "%PROJECT_ROOT%"

echo.
pause
