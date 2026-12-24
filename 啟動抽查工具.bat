@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 找不到 Node.js，請先到 https://nodejs.org/ 下載安裝 LTS 版本。
  pause
  exit /b 1
)
echo 正在啟動每月公告無障礙抽查工具…
node server.mjs
pause
