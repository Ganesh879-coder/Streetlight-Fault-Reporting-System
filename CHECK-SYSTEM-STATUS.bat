@echo off
setlocal
title Streetlight Care - System Status
color 0E

echo ======================================================================
echo           STREETLIGHT CARE - SYSTEM STATUS MONITOR
echo ======================================================================
echo.

set "PROJECT_ROOT=%~dp0"
if "%PROJECT_ROOT:~-1%"=="\" set "PROJECT_ROOT=%PROJECT_ROOT:~0,-1%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT_ROOT%\scripts\status.ps1" -ProjectRoot "%PROJECT_ROOT%"

echo.
pause
