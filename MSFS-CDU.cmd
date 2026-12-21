@echo off
rem MSFS-CDU: starts the server for the iPad CDU. Close the window to quit.
title MSFS-CDU
cd /d "%~dp0"
node src\main.js
pause
