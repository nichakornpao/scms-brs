@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==================================================
echo   Starting SCMS-BRS (Dual-Portal + Mobile Wi-Fi)
echo ==================================================

echo [1/3] Starting Backend API (Port 3000)...
start "SCMS-BRS Backend (3000)" /D "%~dp0backend" cmd /k "npm start"

timeout /t 2 /nobreak >nul

echo [2/3] Starting Staff Portal (Port 4200)...
start "SCMS-BRS Staff Portal (4200)" /D "%~dp0frontend" cmd /k "npm run start:staff"

echo [3/3] Starting Farmer Portal (Port 4201)...
start "SCMS-BRS Farmer Portal (4201)" /D "%~dp0frontend" cmd /k "npm run start:farmer"

echo.
echo ==================================================
echo   All 3 SCMS-BRS services are starting!
echo   [PC Localhost]
echo   - Backend API   : http://localhost:3000
echo   - Staff Portal  : http://localhost:4200
echo   - Farmer Portal : http://localhost:4201
echo.
echo   [Mobile / Smartphone on same Wi-Fi]
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /R /C:"IPv4 Address"') do (
    for /f "tokens=1" %%b in ("%%a") do (
        echo   - Farmer Portal : http://%%b:4201
    )
)
echo ==================================================
timeout /t 5 /nobreak >nul
