"""Strictly scoped screenshot storage and post-summary cleanup vault.

Security boundary: write and delete operations are strictly locked to the
single designated screenshot folder (default: D:\\AI_Pet_Screenshots).
"""

from __future__ import annotations

import os
import re
from datetime import datetime
from pathlib import Path

from .config import default_screenshot_dir

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_IMAGE_EXTS = {".jpg", ".jpeg", ".png"}


class VaultScopeError(PermissionError):
    """Raised when an operation attempts to access or delete outside the single allowed folder."""


class ScreenshotVault:
    """Stores 5-second screenshots in one dedicated folder and deletes them only after summary."""

    def __init__(
        self,
        root_dir: Path | str | None = None,
        allowed_root: Path | str | None = None,
    ) -> None:
        default_dir = Path(default_screenshot_dir())
        self._allowed_root = Path(allowed_root if allowed_root is not None else default_dir).resolve()
        self._root_dir = Path(root_dir if root_dir is not None else default_dir).resolve()
        self._assert_allowed_root()

    @property
    def root_dir(self) -> Path:
        return self._root_dir

    def _assert_allowed_root(self) -> None:
        # Never allow drive roots (e.g. C:\, D:\) or any folder different from the designated vault.
        if self._allowed_root.parent == self._allowed_root:
            raise VaultScopeError("Drive root cannot be used as screenshot vault.")
        if self._root_dir != self._allowed_root:
            raise VaultScopeError(
                f"Access denied: pet may only manage screenshots inside '{self._allowed_root}', "
                f"not '{self._root_dir}'."
            )
        if os.path.islink(self._root_dir):
            raise VaultScopeError("Symlinked screenshot vault is not permitted.")

    def _safe_day_dir(self, date_str: str) -> Path:
        self._assert_allowed_root()
        if not _DATE_RE.match(date_str):
            raise VaultScopeError(f"Invalid date folder name: {date_str!r}")
        day_dir = (self._root_dir / date_str).resolve()
        if day_dir.parent != self._allowed_root:
            raise VaultScopeError(f"Path traversal blocked: {day_dir}")
        return day_dir

    def ensure_root(self) -> Path:
        self._assert_allowed_root()
        self._root_dir.mkdir(parents=True, exist_ok=True)
        return self._root_dir

    def save_screenshot(self, jpeg_bytes: bytes, now: datetime | None = None) -> Path:
        """Persist a 5-second screenshot inside <vault>/<YYYY-MM-DD>/ss_<HHMMSS>_<ms>.jpg."""
        ts = now or datetime.now()
        date_str = ts.strftime("%Y-%m-%d")
        day_dir = self._safe_day_dir(date_str)
        day_dir.mkdir(parents=True, exist_ok=True)

        ms = ts.microsecond // 1000
        filename = f"ss_{ts.strftime('%H%M%S')}_{ms:03d}.jpg"
        target = (day_dir / filename).resolve()
        if target.parent != day_dir:
            raise VaultScopeError(f"Unsafe target path: {target}")

        target.write_bytes(jpeg_bytes)
        return target

    def count_day_screenshots(self, date_str: str) -> int:
        """Count recorded screenshot images for date_str."""
        day_dir = self._safe_day_dir(date_str)
        if not day_dir.exists() or not day_dir.is_dir():
            return 0
        return sum(
            1
            for p in day_dir.iterdir()
            if p.is_file() and not os.path.islink(p) and p.suffix.lower() in _IMAGE_EXTS
        )

    def cleanup_day(self, date_str: str) -> int:
        """Delete only recorded screenshot images for date_str inside the single allowed folder."""
        day_dir = self._safe_day_dir(date_str)
        if not day_dir.exists() or not day_dir.is_dir():
            return 0
        if os.path.islink(day_dir):
            raise VaultScopeError(f"Refusing to delete inside symlinked folder: {day_dir}")

        deleted = 0
        for item in list(day_dir.iterdir()):
            resolved_item = item.resolve()
            if resolved_item.parent != day_dir:
                raise VaultScopeError(f"Blocked out-of-scope file: {resolved_item}")
            if item.is_file() and not os.path.islink(item) and item.suffix.lower() in _IMAGE_EXTS:
                item.unlink()
                deleted += 1

        # Remove the empty YYYY-MM-DD subfolder while keeping D:\AI_Pet_Screenshots itself.
        try:
            if not any(day_dir.iterdir()):
                day_dir.rmdir()
        except OSError:
            pass

        return deleted

    def cleanup_past_days(self, today_str: str) -> int:
        """Delete screenshots from any YYYY-MM-DD folder strictly older than today_str."""
        self._assert_allowed_root()
        if not self._root_dir.exists() or not self._root_dir.is_dir():
            return 0
        deleted = 0
        for child in list(self._root_dir.iterdir()):
            if not child.is_dir() or os.path.islink(child):
                continue
            name = child.name
            if _DATE_DIR_RE.fullmatch(name) and name < today_str:
                deleted += self.cleanup_day(name)
        return deleted
