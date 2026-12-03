@echo off
setlocal

set "SCRIPT=%~dp0scripts\build_connected_power_query_workbook.ps1"
if not exist "%SCRIPT%" (
  echo Could not find the Power Query setup script:
  echo %SCRIPT%
  pause
  exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%"
set "RESULT=%ERRORLEVEL%"

if "%RESULT%"=="0" (
  echo.
  echo The connected workbook was created and refreshed.
  echo Open the output path printed above. A new file is used if an earlier output exists.
) else (
  echo.
  echo Setup did not finish. The original starter workbook was left unchanged.
  echo If the error says Excel access is denied, Excel automation could not start in this Windows session.
)

echo.
pause
exit /b %RESULT%
