@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-dev.ps1" %*
set "brickvisionExit=%errorlevel%"
if not "%brickvisionExit%"=="0" (
  echo.
  echo BrickVision could not start. Check the error above and the logs in output.
  if "%~1"=="" pause
)
exit /b %brickvisionExit%
