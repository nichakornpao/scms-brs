@echo off
chcp 65001 >nul

echo ==================================================
echo   Stopping SCMS-BRS (All Ports: 3000, 4200, 4201)
echo ==================================================

echo [1/3] Stopping Backend API (Port 3000)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do (
    taskkill /f /t /pid %%a >nul 2>&1
)

echo [2/3] Stopping Staff Portal (Port 4200)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":4200 " ^| findstr "LISTENING"') do (
    taskkill /f /t /pid %%a >nul 2>&1
)

echo [3/3] Stopping Farmer Portal (Port 4201)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":4201 " ^| findstr "LISTENING"') do (
    taskkill /f /t /pid %%a >nul 2>&1
)

REM Close the labeled SCMS-BRS terminal windows opened by start.bat
taskkill /fi "WINDOWTITLE eq SCMS-BRS*" /t /f >nul 2>&1

echo.
echo ==================================================
echo   SCMS-BRS (3000 / 4200 / 4201) stopped cleanly.
echo ==================================================
pause
