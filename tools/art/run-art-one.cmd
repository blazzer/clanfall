@echo off
rem Generates + processes the art for ONE episode (only images missing from its inbox are generated).
rem Usage: tools\art\run-art-one.cmd caesar-4-ides      Needs GEMINI_API_KEY in the repo-root .env. Log: art\run-art-one.log
cd /d "%~dp0..\.."
if "%~1"=="" (echo Usage: tools\art\run-art-one.cmd ^<episode-id^> & exit /b 1)
where python >nul 2>&1 && (set "PY=python") || (set "PY=py -3")
set "LOG=art\run-art-one.log"
echo ==== run started %DATE% %TIME% ==== > "%LOG%"
%PY% tools\art\artkit.py generate %1 >> "%LOG%" 2>&1
%PY% tools\art\artkit.py process %1 >> "%LOG%" 2>&1
type "%LOG%"
echo ==== run finished %DATE% %TIME% ==== >> "%LOG%"
echo Done. Open art\%1\out\review.html and LOOK at the pictures, then tell the assistant to approve.
pause
