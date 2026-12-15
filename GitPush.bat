@echo off
setlocal enabledelayedexpansion
title GitHub Safe Push Script
color 07

echo =======================================================
echo          GitHub Safe Push ^& Sync Script
echo =======================================================
echo.

:: 1. Check if it is a valid Git repository
if not exist ".git" (
    color 0C
    echo [ERROR] Sir, this is not a Git repository! No .git folder found.
    echo Please initialize with "git init" and connect to GitHub first.
    echo.
    pause
    exit /b 1
)

:: 2. Detect the current branch
FOR /F "tokens=*" %%g IN ('git branch --show-current') do (SET CURRENT_BRANCH=%%g)
if "%CURRENT_BRANCH%"=="" SET CURRENT_BRANCH=main

echo [INFO] Current Branch: !CURRENT_BRANCH!
echo.

:: 3. Show what code is new/modified
echo =======================================================
echo [LOG] NEW / MODIFIED FILES TO PUSH:
git status -s
echo =======================================================
echo.

:: 4. Ask for a commit message
set /p commit_msg="Enter commit message (Leave blank for auto-timestamp): "
if "!commit_msg!"=="" set commit_msg=chore: update %date% %time%

echo.
echo [INFO] Staging all files...
git add .

echo [INFO] Committing changes...
git commit -m "!commit_msg!"

echo.
echo [INFO] Pushing safely to GitHub (never force-pushing)...
git push origin !CURRENT_BRANCH! 2> push_error_log.txt

if !errorlevel! neq 0 (
    color 0C
    echo.
    echo [ERROR] Push failed! Force-push is disabled to protect remote history.
    echo =======================================================
    type push_error_log.txt
    echo =======================================================
    echo.
    echo [NEXT STEP] Run: git pull --rebase origin !CURRENT_BRANCH!
    echo             Then re-run this script after resolving any conflicts.
) else (
    color 0A
    echo.
    echo [SUCCESS] Code successfully pushed to GitHub, Sir!
)

if exist push_error_log.txt del push_error_log.txt

echo.
echo =======================================================
echo [LOG] RECENT COMMIT HISTORY:
git log --oneline -n 5
echo =======================================================
echo.

pause
