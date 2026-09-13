@echo off
echo Starting SCMS-BRS Services...

echo Starting Backend...
cd backend
start "SCMS-BRS Backend" cmd /k "npm start"
cd ..

echo Starting Frontend...
cd frontend
start "SCMS-BRS Frontend" cmd /k "npm start"
cd ..

echo ==================================================
echo Projects are starting in new windows!
echo Backend API at: http://localhost:3000
echo Frontend at: http://localhost:4200
echo ==================================================
