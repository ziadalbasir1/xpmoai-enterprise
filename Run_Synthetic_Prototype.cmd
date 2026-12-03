@echo off
setlocal
cd /d "%~dp0"
echo Running the local synthetic-only workbook prototype...
python scripts\run_synthetic_prototype.py --project-root .
set "RUN_RESULT=%ERRORLEVEL%"
if not "%RUN_RESULT%"=="0" (
  echo.
  echo The prototype stopped with an error. Check the message above.
) else (
  echo.
  echo Complete. Open data-engine\output\readiness_report.md for the review summary.
)
echo.
pause
exit /b %RUN_RESULT%