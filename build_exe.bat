@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [ERROR] .venv not found. Run install.bat first.
    pause
    exit /b 1
)

echo [*] Installing/verifying PyInstaller...
".venv\Scripts\python.exe" -m pip install --upgrade pyinstaller
if errorlevel 1 exit /b 1

echo [*] Building standalone AIDesktopPet.exe...
".venv\Scripts\pyinstaller.exe" ^
    --noconfirm ^
    --clean ^
    --windowed ^
    --name AIDesktopPet ^
    --icon "pet_app\assets\app_icon.ico" ^
    --add-data "pet_app\assets;pet_app\assets" ^
    main.py

if errorlevel 1 (
    echo [ERROR] PyInstaller build failed.
    pause
    exit /b 1
)

echo [*] Creating portable ZIP archive...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -Path 'dist\AIDesktopPet\*' -DestinationPath 'dist\AIDesktopPet-Windows.zip' -Force"

echo.
echo [OK] Build complete:
echo   EXE: dist\AIDesktopPet\AIDesktopPet.exe
echo   ZIP: dist\AIDesktopPet-Windows.zip
endlocal
