@echo off
echo Starting SEPCAM Projector UI...
start npm run dev -- --host

:: Wait for Vite to start (ping localhost until it responds, or just wait a few seconds)
timeout /t 3 /nobreak >nul

:: Open Chrome
echo Opening controller...
start chrome http://localhost:5173
