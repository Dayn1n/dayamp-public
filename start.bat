@echo off
rem Double-click to run DayAmp. Needs Python 3 on PATH.
cd /d "%~dp0"
python serve.py %*
if errorlevel 1 pause
