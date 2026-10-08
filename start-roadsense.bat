@echo off
title RoadSense - Mohali Launcher
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run-roadsense.ps1"
