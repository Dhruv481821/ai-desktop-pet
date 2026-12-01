@echo off
setlocal
cd /d "%~dp0"
echo ======================================================
echo   AI Desktop Pet - 1-Click Windows Setup
echo ======================================================
echo.

set "PY_CMD="
where python >nul 2>nul && set "PY_CMD=python"
if "%PY_CMD%"=="" (
    where py >nul 2>nul && set "PY_CMD=py -3"
)

if "%PY_CMD%"=="" (
    echo [ERROR] Python 3.10+ is not installed on this PC.
    echo Please install Python from https://www.python.org/downloads/
    echo ^(Check "Add python.exe to PATH" during installation.^)
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo [*] Creating Python virtual environment...
    %PY_CMD% -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Failed to create .venv.
        pause
        exit /b 1
    )
)

echo [*] Installing dependencies...
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies.
    pause
    exit /b 1
)

echo [*] Enabling Windows Auto-Start and creating Desktop shortcut...
".venv\Scripts\python.exe" -c "from pet_app.autostart import set_autostart_enabled; set_autostart_enabled(True)"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d = [Environment]::GetFolderPath('Desktop'); $ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut((Join-Path $d 'AI Desktop Pet.lnk')); $s.TargetPath = '%~dp0.venv\Scripts\pythonw.exe'; $s.Arguments = '\"%~dp0main.py\"'; $s.WorkingDirectory = '%~dp0'; $s.IconLocation = '%~dp0pet_app\assets\app_icon.ico'; $s.Save()"

echo.
echo [OK] Setup complete! Launching AI Desktop Pet...
start "" "%~dp0.venv\Scripts\pythonw.exe" "%~dp0main.py"
endlocal
