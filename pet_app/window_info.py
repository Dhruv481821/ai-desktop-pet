"""Active foreground window detection on Windows using ctypes."""

from __future__ import annotations

import ctypes
import ctypes.wintypes as wintypes
import os
from dataclasses import dataclass


@dataclass
class ForegroundWindowInfo:
    """Title and executable name of the active foreground window."""

    title: str
    process_name: str


def get_foreground_window_info() -> ForegroundWindowInfo:
    """Return the active window title and process executable name on Windows."""
    if os.name != "nt":
        return ForegroundWindowInfo(title="", process_name="")

    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32

    hwnd = user32.GetForegroundWindow()
    if not hwnd:
        return ForegroundWindowInfo(title="", process_name="")

    length = user32.GetWindowTextLengthW(hwnd)
    title = ""
    if length > 0:
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        title = buf.value.strip()

    pid = wintypes.DWORD(0)
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))

    process_name = ""
    if pid.value:
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid.value)
        if handle:
            try:
                size = wintypes.DWORD(512)
                exe_buf = ctypes.create_unicode_buffer(512)
                if kernel32.QueryFullProcessImageNameW(handle, 0, exe_buf, ctypes.byref(size)):
                    process_name = os.path.basename(exe_buf.value)
            finally:
                kernel32.CloseHandle(handle)

    return ForegroundWindowInfo(title=title, process_name=process_name)


def is_privacy_blocked(window_title: str, process_name: str, keywords: list[str]) -> bool:
    """Check whether the active window matches any configured privacy keyword."""
    haystack = f"{window_title} {process_name}".lower()
    return any(kw.strip().lower() in haystack for kw in keywords if kw.strip())
