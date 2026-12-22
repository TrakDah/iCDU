@echo off
rem Brings the popped-out MCDU window back to the middle of the screen (if MSFS-CDU crashed while it was moved off-screen).
rem Only when exactly one popped-out instrument window is open: with several, iCDU cannot tell which one it had moved.
"%LOCALAPPDATA%\MSFS-CDU\MSFS-CDU.exe" --restore-window
if %ERRORLEVEL%==0 echo The MCDU window was moved back to the middle of the main screen.
if %ERRORLEVEL%==2 echo The window could not be moved: PowerShell did not start or answer, or Windows refused the move. Nothing else was changed. Try again, or restart the sim.
if %ERRORLEVEL%==3 echo No popped-out instrument window was found. Nothing was moved.
if %ERRORLEVEL%==4 echo Several popped-out instrument windows are open, so iCDU cannot tell which one it moved. Nothing was moved. Close the other pop-outs and run this again.
pause
