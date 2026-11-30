@echo off
rem Create the first admin, or recover access if every admin is locked out.
cd /d "%~dp0"
call npm run add-admin
pause
