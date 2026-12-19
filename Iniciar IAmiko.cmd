@echo off
cd /d "%~dp0"
node scripts\launch.cjs
if errorlevel 1 (
  echo No se pudo iniciar IAmiko. Revisa el error anterior.
  pause
  exit /b 1
)
