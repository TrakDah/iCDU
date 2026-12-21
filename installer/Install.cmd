@echo off
rem Installs MSFS-CDU. First shows what will change and asks before anything is done.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
