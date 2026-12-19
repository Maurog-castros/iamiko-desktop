@echo off
cd /d "%~dp0"
if not exist node_modules\electron\dist\electron.exe (
  call npm ci || goto fail
)
call npm run dev || goto fail
exit /b
:fail
echo No se pudo iniciar IAmiko. Revisa el error anterior.
pause
exit /b 1
