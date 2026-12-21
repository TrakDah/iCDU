@echo off
rem Runs a copy from TEMP on a single line: the folder holding this file is removed during uninstall.
copy /y "%~dp0install.ps1" "%TEMP%\msfs-cdu-uninstall.ps1" >nul & powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\msfs-cdu-uninstall.ps1" -Uninstall %* & pause & exit /b
