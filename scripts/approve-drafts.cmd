@echo off
rem Human gate for the 7 draft episodes: approves each episode and its art under YOUR name.
rem Run it only after you have played each draft (add ?draft-episodes to the dev URL) and looked at each review.html.
rem The approve commands refuse agent/bot names on purpose; this script does not work around that.
cd /d "%~dp0.."
where python >nul 2>&1 && (set "PY=python") || (set "PY=py -3")
set /p REVIEWER=Your name (recorded as reviewer): 
if "%REVIEWER%"=="" (echo A name is required. & pause & exit /b 1)
for %%I in (costly-win council-splits cut-off-den great-flotilla high-crossing trapped-palace walls-within-walls) do (
  echo ---- %%I ----
  set "OK="
  choice /m "Approve episode %%I"
  if not errorlevel 2 call npx tsx pipeline/approve.ts %%I --reviewer "%REVIEWER%"
  choice /m "Approve art for %%I"
  if not errorlevel 2 %PY% tools\art\artkit.py approve %%I --reviewer "%REVIEWER%"
)
echo Done. Update tests\art-ship.test.ts to list the newly approved art, run npm test, then merge.
pause
