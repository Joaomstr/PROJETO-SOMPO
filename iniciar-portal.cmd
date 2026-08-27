@echo off
rem ============================================================
rem  Agro Risco ERP - inicia o portal local e o mantem de pe.
rem  De dois cliques neste arquivo. Se o servidor cair, ele
rem  religa sozinho em 3 segundos. Feche esta janela para parar.
rem ============================================================
cd /d "%~dp0"
title Agro Risco ERP - servidor local (nao feche esta janela)
:loop
echo.
echo [Agro Risco] subindo o portal em http://localhost:8080 ...
call bun run dev
echo.
echo [Agro Risco] o servidor parou. Religando em 3 segundos... (feche a janela para desistir)
timeout /t 3 /nobreak >nul
goto loop
