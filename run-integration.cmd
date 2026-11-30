@echo off
cd /d "%~dp0"
..\node_modules\.bin\vite.cmd --port 5175 --strictPort --host 127.0.0.1
