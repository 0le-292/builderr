@echo off
setlocal
echo ==============================================
echo     Antigravity Dev Environment Startup
echo ==============================================
echo.

echo [1/4] Checking if Docker is running...
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Docker is not running or not accessible!
    echo Please start Docker Desktop, wait for it to initialize, and then run this script again.
    echo.
    pause
    exit /b 1
)
echo Docker is running.
echo.

echo [2/4] Starting Backend Services (Postgres + FastAPI)...
cd backend
docker compose up --build -d
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Failed to start backend services via docker compose.
    echo Please check the docker errors above.
    echo.
    pause
    exit /b 1
)

echo.
echo [3/4] Waiting for Backend to initialize and run migrations...
echo Waiting 10 seconds...
timeout /t 10 /nobreak >nul
echo.

:: Check if backend container is still running
docker compose ps | findstr /i "backend" | findstr /i "Up" >nul
if %errorlevel% neq 0 (
    echo [ERROR] The backend container failed to start or crashed.
    echo.
    echo --- BACKEND LOGS ---
    docker compose logs backend
    echo --------------------
    echo.
    echo Please review the logs above to identify the issue.
    pause
    exit /b 1
)
echo Backend started successfully!
echo.

echo [4/4] Starting Frontend...
cd ../frontend
echo Installing frontend dependencies (if missing)...
call npm install >nul 2>&1

:: Open the Vite dev server in a new, dedicated terminal window
start "Antigravity Frontend" cmd /c "echo Starting Vite... && npm run dev"

echo ==============================================
echo              Startup Complete!
echo ==============================================
echo.
echo - Backend API: http://localhost:8000
echo - Postgres DB: localhost:5432
echo - Frontend: A new terminal window has opened for Vite (http://localhost:3000)
echo.
echo Note: To stop the backend later, open a terminal in the /backend folder and run 'docker compose down'.
echo.
pause
