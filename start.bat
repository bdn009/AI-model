@echo off
echo Starting AI Coding Assistant...

start "" /min ollama serve
timeout /t 2 /nobreak >nul

cd backend
start "" /min cmd /c "call venv\Scripts\activate && python manage.py runserver"
timeout /t 3 /nobreak >nul

cd ..\frontend
start "" cmd /c "npm run dev"
timeout /t 3 /nobreak >nul

start "" http://localhost:5173

echo.
echo Running at http://localhost:5173
echo Press any key to stop...
pause >nul
taskkill /F /IM node.exe >nul 2>&1
