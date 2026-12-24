@echo off
rem Nhap dup de chay phan mem. Phan nay chi tim Node.js, viec con lai nam trong scripts\start.mjs.
rem Giu file nay khong dau (ASCII): cmd.exe doc sai lenh khi file co ky tu Unicode.
setlocal
title Quan ly du an
chcp 65001 >nul 2>&1

pushd "%~dp0"
if errorlevel 1 goto loi_thu_muc
if not exist "scripts\start.mjs" goto thieu_file

rem Phien ban hop le: 22.13 tro len trong nhanh 22, 24.x, hoac 26 tro len (theo Vite va Vitest).
set "KIEM_TRA=const [a,b]=process.versions.node.split('.').map(Number);process.exit(a==22&&b>=13||a==24||a>=26?0:1)"

set "NODE_EXE=node"
where node >nul 2>&1
if errorlevel 1 goto node_rieng
call node -e "%KIEM_TRA%" >nul 2>&1
if not errorlevel 1 goto chay

:node_rieng
set "NODE_EXE=%~dp0.start\node\node.exe"
if not exist "%NODE_EXE%" goto tai_node
"%NODE_EXE%" -e "%KIEM_TRA%" >nul 2>&1
if not errorlevel 1 goto chay

:tai_node
echo May chua co Node.js phu hop. Dang tai ban rieng cho phan mem (khoang 35 MB, chi lan dau)...
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "scripts\get-node.ps1"
if errorlevel 1 goto loi_node

:chay
call "%NODE_EXE%" "scripts\start.mjs" %*
set "KET_QUA=%ERRORLEVEL%"
if "%KET_QUA%"=="0" goto xong
echo.
pause
goto xong

:loi_thu_muc
echo [LOI] Khong mo duoc thu muc chua START.cmd.
pause
exit /b 1

:thieu_file
echo [LOI] Thieu scripts\start.mjs. Hay giai nen toan bo thu muc roi chay lai START.cmd.
set "KET_QUA=1"
pause
goto xong

:loi_node
echo.
echo [LOI] Khong chuan bi duoc Node.js. Kiem tra mang roi chay lai,
echo hoac tu cai Node.js 24 tai https://nodejs.org
set "KET_QUA=1"
pause

:xong
popd
exit /b %KET_QUA%
