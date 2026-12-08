@echo off
title SETUP for worldbest500.com
rem Double-click to set up the sign-in for worldbest500.com/admin.
cd /d "%~dp0.."
python scripts\setup_login_security.py
echo.
pause
