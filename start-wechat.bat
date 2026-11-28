@echo off
setlocal
cd /d "%~dp0"

echo.
echo  CARDIA - Heart Atlas
echo  --------------------
echo  This starts a local preview server for testing on your phone.
echo  Your phone and this computer must be on the same Wi-Fi network.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Please install Node.js 18 or newer first.
  echo https://nodejs.org/
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist dist\index.html (
  echo Building production files...
  call npm run build
  if errorlevel 1 goto :fail
)

echo.
echo Starting preview server. Open the Network URL printed below on your phone.
echo If Windows Firewall asks, allow Node.js access to the local network.
echo For a public WeChat link, upload the dist folder to a static HTTPS host.
echo.
call npm run preview
goto :end

:fail
echo.
echo Setup or build failed. Please review the messages above.
pause

:end
endlocal
