@echo off
rem Generates + processes the planned art (Gemini Nano Banana). Output is logged to art\run-art.log.
rem Needs: Python with Pillow, google-genai, python-dotenv; GEMINI_API_KEY in the repo-root .env.
cd /d "%~dp0..\.."
where python >nul 2>&1 && (set "PY=python") || (set "PY=py -3")
set "LOG=art\run-art.log"
echo ==== run started %DATE% %TIME% ==== > "%LOG%"
for %%I in (island-standoff long-frost caesar-4-ides marsh-withdrawal shared) do (
  echo ---- generate %%I ---- >> "%LOG%"
  %PY% tools\art\artkit.py generate %%I >> "%LOG%" 2>&1
  echo ---- process %%I ---- >> "%LOG%"
  %PY% tools\art\artkit.py process %%I >> "%LOG%" 2>&1
)
echo ==== run finished %DATE% %TIME% ==== >> "%LOG%"
echo Done. See art\run-art.log
pause
