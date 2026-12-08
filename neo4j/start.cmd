@echo off
rem Double-click me: the Salt viewer, the airline and desk pages, and the room game.
rem Options go after the name, as with start.ps1:  start.cmd -Only viewer,airline
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
pause
