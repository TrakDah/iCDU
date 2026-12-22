@echo off
rem Starts iCDU by hand (without the automatic start). It has no window; it stops when the sim closes, or after 10 minutes
rem without the sim. If iCDU is already running, nothing happens.
start "" "%~dp0MSFS-CDU.exe" --exit-with-sim
