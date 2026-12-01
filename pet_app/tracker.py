"""Background 5-second screen capture and Gemini activity analysis worker."""

from __future__ import annotations

import io
import threading
import time
from datetime import datetime
from typing import Callable

import mss
from mss.exception import ScreenShotError
from PIL import Image, ImageChops, ImageGrab
from PyQt6.QtCore import QObject, pyqtSignal

from .config import AppConfig
from .gemini_client import ActivityInsight, GeminiClient
from .screenshot_vault import ScreenshotVault
from .storage import ActivityStorage
from .window_info import get_foreground_window_info, is_privacy_blocked


def make_thumbnail(img: Image.Image, size: tuple[int, int] = (64, 64)) -> Image.Image:
    """Create a tiny grayscale thumbnail for fast screen-change comparison."""
    return img.convert("L").resize(size, Image.Resampling.BILINEAR)


def compute_diff_percent(thumb_a: Image.Image | None, thumb_b: Image.Image) -> float:
    """Return mean absolute pixel difference percentage (0..100) between two thumbnails."""
    if thumb_a is None:
        return 100.0
    diff = ImageChops.difference(thumb_a, thumb_b)
    hist = diff.histogram()
    # Histogram has 256 buckets for grayscale image
    total_pixels = thumb_b.width * thumb_b.height
    if total_pixels <= 0:
        return 100.0
    weighted_sum = sum(val * count for val, count in enumerate(hist))
    mean_diff = weighted_sum / total_pixels
    return (mean_diff / 255.0) * 100.0


def encode_screenshot_jpeg(img: Image.Image, max_width: int = 1280, quality: int = 75) -> bytes:
    """Downscale if needed and encode screenshot strictly in memory as JPEG bytes."""
    work = img
    if work.width > max_width:
        ratio = max_width / float(work.width)
        new_h = max(1, int(work.height * ratio))
        work = work.resize((max_width, new_h), Image.Resampling.LANCZOS)
    if work.mode != "RGB":
        work = work.convert("RGB")
    buf = io.BytesIO()
    work.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


class ScreenUnavailableError(RuntimeError):
    """Raised when the desktop cannot be captured (e.g., locked screen or UAC prompt)."""


def capture_primary_screen() -> Image.Image:
    """Capture the primary monitor and return a PIL Image in memory."""
    try:
        with mss.mss() as sct:
            monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
            raw = sct.grab(monitor)
            return Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")
    except (ScreenShotError, OSError):
        try:
            return ImageGrab.grab()
        except Exception as exc:
            raise ScreenUnavailableError("Desktop locked or unavailable") from exc


class ScreenTracker(QObject):
    """Runs every N seconds (default 5s) to capture screen, call Gemini, and delete raw image."""

    activity_logged = pyqtSignal(str, str, str, int)  # category, summary, process, focus_score
    tick_completed = pyqtSignal(str, bool, int, bool)  # category, productive, duration_sec, paused_or_unavailable
    state_changed = pyqtSignal(str)  # watching, focused, thinking, sleeping, paused, privacy, distracted, happy, error
    error_occurred = pyqtSignal(str)

    def __init__(
        self,
        config_getter: Callable[[], AppConfig],
        storage: ActivityStorage,
        client_factory: Callable[[str], GeminiClient] = GeminiClient,
        vault: ScreenshotVault | None = None,
    ) -> None:
        super().__init__()
        self._get_config = config_getter
        self._storage = storage
        self._client_factory = client_factory
        self._vault = vault or ScreenshotVault(self._get_config().screenshot_dir)

        self._stop_event = threading.Event()
        self._paused_event = threading.Event()
        self._thread: threading.Thread | None = None

        self._cached_api_key: str = ""
        self._client: GeminiClient | None = None

        self._last_thumb: Image.Image | None = None
        self._last_window_key: tuple[str, str] | None = None
        self._last_ai_ts: float = 0.0
        self._last_date_str: str = ""
        self._last_insight: ActivityInsight | None = None

    @property
    def is_paused(self) -> bool:
        return self._paused_event.is_set()

    def set_paused(self, paused: bool) -> None:
        if paused:
            self._paused_event.set()
            self.state_changed.emit("paused")
        else:
            self._paused_event.clear()
            self.state_changed.emit("watching")

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, name="ScreenTrackerThread", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=3.0)

    def _ensure_client(self, api_key: str) -> GeminiClient:
        if self._client is None or api_key != self._cached_api_key:
            self._client = self._client_factory(api_key)
            self._cached_api_key = api_key
        return self._client

    def process_single_tick(self, now: datetime | None = None) -> str:
        """Execute one 5-second tracking cycle. Returns status code for diagnostics/testing."""
        cfg = self._get_config()
        current_dt = now or datetime.now()
        today_str = current_dt.strftime("%Y-%m-%d")

        if self._paused_event.is_set():
            self.state_changed.emit("paused")
            self.tick_completed.emit("Idle", False, cfg.capture_interval_sec, True)
            return "paused"

        win = get_foreground_window_info()
        if is_privacy_blocked(win.title, win.process_name, cfg.privacy_keywords):
            self.state_changed.emit("privacy")
            self.tick_completed.emit("Other", True, cfg.capture_interval_sec, True)
            return "privacy_blocked"

        api_key = cfg.resolve_api_key()
        if not api_key:
            self.state_changed.emit("error")
            self.error_occurred.emit("Gemini API key missing. Open Settings to add your key.")
            return "missing_api_key"

        img: Image.Image | None = None
        jpeg_bytes: bytes | None = None
        try:
            img = capture_primary_screen()
            thumb = make_thumbnail(img)
            diff_pct = compute_diff_percent(self._last_thumb, thumb)
            window_key = (win.title, win.process_name)
            now_mono = time.monotonic()

            # Record every 5-second screenshot into the dedicated D:\AI_Pet_Screenshots vault
            jpeg_bytes = encode_screenshot_jpeg(img)
            img.close()
            img = None
            self._vault.save_screenshot(jpeg_bytes, now=current_dt)

            same_day = self._last_date_str == today_str
            same_window = self._last_window_key == window_key
            within_heartbeat = (now_mono - self._last_ai_ts) < max(5, cfg.max_heartbeat_sec)
            unchanged_screen = diff_pct < cfg.diff_threshold_percent

            if (
                cfg.deduplicate_unchanged
                and same_day
                and same_window
                and unchanged_screen
                and within_heartbeat
            ):
                if self._storage.extend_last_activity(today_str, cfg.capture_interval_sec):
                    if self._last_insight is not None:
                        self.state_changed.emit(self._mood_for_insight(self._last_insight))
                        self.tick_completed.emit(
                            self._last_insight.category,
                            self._last_insight.productive,
                            cfg.capture_interval_sec,
                            False,
                        )
                    return "extended_heartbeat"

            self.state_changed.emit("thinking")
            client = self._ensure_client(api_key)
            insight: ActivityInsight = client.analyze_screenshot(
                image_bytes=jpeg_bytes,
                window_title=win.title,
                process_name=win.process_name,
                model=cfg.gemini_model,
            )

            self._storage.log_activity(
                window_title=win.title,
                process_name=win.process_name,
                category=insight.category,
                summary=insight.summary,
                productive=insight.productive,
                focus_score=insight.focus_score,
                duration_sec=cfg.capture_interval_sec,
                ai_analyzed=True,
                now=current_dt,
            )

            self._last_thumb = thumb
            self._last_window_key = window_key
            self._last_ai_ts = now_mono
            self._last_date_str = today_str
            self._last_insight = insight

            self.state_changed.emit(self._mood_for_insight(insight))
            self.activity_logged.emit(
                insight.category,
                insight.summary,
                win.process_name or "Desktop",
                insight.focus_score,
            )
            self.tick_completed.emit(
                insight.category,
                insight.productive,
                cfg.capture_interval_sec,
                False,
            )
            return "analyzed"
        except ScreenUnavailableError:
            self.state_changed.emit("sleeping")
            self.tick_completed.emit("Idle", False, cfg.capture_interval_sec, True)
            return "screen_unavailable"
        except Exception as exc:
            self.state_changed.emit("error")
            self.error_occurred.emit(str(exc))
            return "error"
        finally:
            # Ensure raw screenshot is never retained in memory or on disk.
            if img is not None:
                try:
                    img.close()
                except Exception:
                    pass
            del jpeg_bytes

    @staticmethod
    def _mood_for_insight(insight: ActivityInsight) -> str:
        if insight.category == "Idle":
            return "sleeping"
        if insight.category in ("Coding", "Study", "Productivity", "Design"):
            return "focused"
        return "watching"

    def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            started = time.monotonic()
            self.process_single_tick()
            interval = max(2, int(self._get_config().capture_interval_sec))
            elapsed = time.monotonic() - started
            wait_sec = max(0.5, interval - elapsed)
            self._stop_event.wait(timeout=wait_sec)
