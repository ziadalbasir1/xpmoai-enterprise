@echo off
setlocal
cd /d "%~dp0"
echo Creating synthetic export examples from the reference workbook...
python scripts\generate_synthetic_exports.py --project-root .
if errorlevel 1 goto failed
echo.
echo Reading the exported CSV files directly...
python scripts\run_exported_file_intake.py --project-root .
if errorlevel 1 goto failed
echo.
echo Complete. Review data-engine\exported-file-output\readiness_report.md
goto done
:failed
echo.
echo The demo stopped. Review the error message above.
:done
echo.
pause
