@echo off
cd /d "%~dp0"
curl.exe -X POST http://127.0.0.1:5000/telemetry -H "Content-Type: application/json" --data-binary "@exemplo_telemetria.json"
echo.
pause
