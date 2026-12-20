@echo off
cd /d "%~dp0Simulator"
python lab.py
if errorlevel 1 pause
