@echo off
cd /d "%~dp0.."
python script\generate_cards.py %*
pause