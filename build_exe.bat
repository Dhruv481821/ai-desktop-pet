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

echo [*] Building slim standalone AIDesktopPet.exe...
".venv\Scripts\pyinstaller.exe" ^
    --noconfirm ^
    --clean ^
    --windowed ^
    --name AIDesktopPet ^
    --icon "pet_app\assets\app_icon.ico" ^
    --add-data "pet_app\assets;pet_app\assets" ^
    --exclude-module PyQt6.QtWebEngineCore ^
    --exclude-module PyQt6.QtWebEngineWidgets ^
    --exclude-module PyQt6.QtQml ^
    --exclude-module PyQt6.QtQuick ^
    --exclude-module PyQt6.QtMultimedia ^
    --exclude-module PyQt6.QtPdf ^
    --exclude-module PyQt6.QtOpenGL ^
    --exclude-module PyQt6.QtOpenGLWidgets ^
    --exclude-module PIL._avif ^
    --exclude-module tkinter ^
    --exclude-module unittest ^
    --exclude-module pydoc ^
    main.py

if errorlevel 1 (
    echo [ERROR] PyInstaller build failed.
    pause
    exit /b 1
)

echo [*] Trimming unused Qt software GL / translations to shrink download size...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Remove-Item -Force -ErrorAction SilentlyContinue 'dist\AIDesktopPet\_internal\PyQt6\Qt6\bin\opengl32sw.dll','dist\AIDesktopPet\_internal\PIL\_avif*.pyd'; Remove-Item -Recurse -Force -ErrorAction SilentlyContinue 'dist\AIDesktopPet\_internal\PyQt6\Qt6\translations'"

echo [*] Creating portable ZIP archive...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -Path 'dist\AIDesktopPet\*' -DestinationPath 'dist\AIDesktopPet-Windows.zip' -Force"

echo.
echo [OK] Build complete:
echo   EXE: dist\AIDesktopPet\AIDesktopPet.exe
echo   ZIP: dist\AIDesktopPet-Windows.zip
endlocal
