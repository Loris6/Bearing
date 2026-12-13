@echo off
REM Startet Bearing auf Windows: Doppelklick auf start.bat
cd /d "%~dp0"
if not exist .venv python -m venv .venv
call .venv\Scripts\activate
pip install -q -r requirements.txt
python app.py
