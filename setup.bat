@echo off
echo ========================================
echo    AI Coding Assistant - Setup
echo ========================================
echo.

where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Install Ollama first!
    echo Download from: https://ollama.com
    pause
    exit /b 1
)

echo [1/4] Starting Ollama...
start "" /min ollama serve
timeout /t 2 /nobreak >nul

echo [2/4] Downloading AI model...
ollama pull qwen2.5-coder:7b

echo [3/4] Setting up Python...
cd backend
if not exist "venv" python -m venv venv
call venv\Scripts\activate
pip install -r requirements.txt --quiet
python manage.py migrate --run-syncdb

echo [4/4] Setting up React...
cd ..\frontend
call npm install

echo.
echo ========================================
echo    Setup Complete! Run: start.bat
echo ========================================
pause
