@echo off
setlocal
set "PREVIEW=%~dp0app\public\enterprise-preview\index.html"
if not exist "%PREVIEW%" (
  echo.
  echo Preview page not found: %PREVIEW%
  pause
  exit /b 1
)
start "" "%PREVIEW%"
