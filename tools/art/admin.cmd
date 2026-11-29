@echo off
rem Local art admin panel (opens http://127.0.0.1:8787). Close this window to stop it.
cd /d "%~dp0..\.."
where python >nul 2>&1 && (set "PY=python") || (set "PY=py -3")
%PY% tools\art\admin.py
pause
