"""Windows auto-start registration using HKCU Run registry key."""

from __future__ import annotations

import os
import sys
from pathlib import Path

from .config import APP_DIR

RUN_KEY_PATH = r"Software\Microsoft\Windows\CurrentVersion\Run"
APP_RUN_VALUE_NAME = "AIDesktopPet"


def build_autostart_command(app_dir: Path = APP_DIR) -> str:
    """Return the windowless command used to launch AI Desktop Pet on Windows login."""
    if getattr(sys, "frozen", False):
        return f'"{Path(sys.executable).resolve()}"'
    venv_pythonw = app_dir / ".venv" / "Scripts" / "pythonw.exe"
    if venv_pythonw.exists():
        exe = venv_pythonw
    else:
        exe = Path(sys.executable)
        if exe.name.lower() == "python.exe":
            cand = exe.with_name("pythonw.exe")
            if cand.exists():
                exe = cand
    main_script = app_dir / "main.py"
    return f'"{exe}" "{main_script}"'


def is_autostart_enabled(value_name: str = APP_RUN_VALUE_NAME) -> bool:
    """Check whether AI Desktop Pet is registered in HKCU Run."""
    if os.name != "nt":
        return False
    import winreg

    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY_PATH, 0, winreg.KEY_READ) as key:
            val, _ = winreg.QueryValueEx(key, value_name)
            return bool(str(val).strip())
    except FileNotFoundError:
        return False
    except OSError:
        return False


def set_autostart_enabled(enabled: bool, value_name: str = APP_RUN_VALUE_NAME) -> None:
    """Enable or disable automatic Windows login launch in HKCU Run."""
    if os.name != "nt":
        return
    import winreg

    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, RUN_KEY_PATH, 0, winreg.KEY_SET_VALUE) as key:
        if enabled:
            winreg.SetValueEx(key, value_name, 0, winreg.REG_SZ, build_autostart_command())
        else:
            try:
                winreg.DeleteValue(key, value_name)
            except FileNotFoundError:
                pass
