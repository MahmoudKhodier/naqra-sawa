@echo off
rem The developer dashboard (tools/dash/README.md): builds the report in WSL, then opens it in the default browser.
rem Read-only. The page lands outside the repo, in ..\dashboard beside the app folder.
chcp 65001 >nul
setlocal
for %%I in ("%~dp0..\..") do set "APP=%%~fI"
for %%I in ("%~dp0..\..\..\dashboard") do set "OUT=%%~fI"
echo.
echo  بيتعمل تقرير نقرأ سوا... / Building the dashboard...
echo.
wsl.exe -d Ubuntu --cd "%APP%" -e bash -lc "node tools/dash/report.mjs"
set "CODE=%ERRORLEVEL%"
if not "%CODE%"=="0" (
  echo.
  echo  الداشبورد ما اتحدثش - اقرا الرسالة اللي فوق. الكود: %CODE%
  echo  The dashboard was not refreshed - see the message above.
  if exist "%OUT%\index.html" echo  هفتحلك آخر نسخة اتعملت. / Opening the last one made.
  echo.
  pause
)
if exist "%OUT%\index.html" start "" "%OUT%\index.html"
endlocal
