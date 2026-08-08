@echo off
title Multilingual Disease Finder
echo ==================================================
echo      Starting Multilingual Disease Finder
echo ==================================================
echo.
echo The frontend and backend are starting up...
echo You can access the application at: 
echo.
echo        http://localhost:8082
echo.
echo ==================================================
echo Opening your default browser...
start http://localhost:8082

echo.
echo Starting the server... (Press Ctrl+C to stop)
python app.py
pause
