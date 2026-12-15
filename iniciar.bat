@echo off
chcp 65001 >nul
title Fuga da Lua
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Precisa instalar o Node.js primeiro: https://nodejs.org  ^(versao LTS^)
  echo  Depois de instalar, abra este arquivo de novo.
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando o jogo ^(so na primeira vez^)...
  call npm install
)
call npm start
pause
