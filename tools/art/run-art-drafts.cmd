@echo off
rem Generates + processes art for the 7 draft episodes (Gemini Nano Banana). Needs GEMINI_API_KEY in the repo-root .env.
rem Output goes to art\run-art-drafts.log. Afterwards open art\<id>\out\review.html for each and LOOK at the pictures
rem (the automatic checks cannot see gore, text in images, wrong geography), then run scripts\approve-drafts.cmd.
cd /d "%~dp0..\.."
where python >nul 2>&1 && (set "PY=python") || (set "PY=py -3")
set "LOG=art\run-art-drafts.log"
echo ==== run started %DATE% %TIME% ==== > "%LOG%"
for %%I in (costly-win council-splits cut-off-den great-flotilla high-crossing trapped-palace walls-within-walls) do (
  echo ---- generate %%I ---- >> "%LOG%"
  %PY% tools\art\artkit.py generate %%I >> "%LOG%" 2>&1
  echo ---- process %%I ---- >> "%LOG%"
  %PY% tools\art\artkit.py process %%I >> "%LOG%" 2>&1
)
echo ==== run finished %DATE% %TIME% ==== >> "%LOG%"
echo Done. See %LOG%, then review art\^<id^>\out\review.html for each episode.
pause
