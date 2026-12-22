@echo off
rem Runs a copy from TEMP on a single line: the folder holding this file is removed during uninstall. -InstallDir: this folder.
copy /y "%~dp0install.ps1" "%TEMP%\msfs-cdu-uninstall.ps1" >nul & cd /d "%TEMP%" & powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\msfs-cdu-uninstall.ps1" -Uninstall -InstallDir "%~dp0." %* & pause & exit /b
