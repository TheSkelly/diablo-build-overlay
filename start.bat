@echo off
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org and run this again. & pause & exit /b 1)
rem Install or update packages on the first run and whenever package.json changes.
fc /b package.json node_modules\.installed-package.json >nul 2>nul
if errorlevel 1 (
  echo Installing what the overlay needs, this takes a minute...
  call npm install --no-audit --no-fund || (pause & exit /b 1)
  copy /y package.json node_modules\.installed-package.json >nul
)
start "" /b npx electron .
