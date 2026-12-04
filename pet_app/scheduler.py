"""Daily 10 PM summary scheduler and manual summary runner."""

from __future__ import annotations

import threading
from datetime import datetime
from pathlib import Path
from typing import Callable

from PyQt6.QtCore import QObject, QTimer, pyqtSignal

from .config import SUMMARIES_DIR, AppConfig
from .gemini_client import GeminiClient
from .screenshot_vault import ScreenshotVault
from .storage import ActivityStorage


class DailySummaryScheduler(QObject):
    """Triggers the 10 PM daily summary automatically and supports on-demand generation."""

    summary_started = pyqtSignal(str)
    summary_ready = pyqtSignal(str, str)  # date_str, markdown
    summary_failed = pyqtSignal(str, str)  # date_str, error
    screenshots_cleaned = pyqtSignal(str, int)  # date_str, deleted_count
    weekly_summary_started = pyqtSignal(str)
    weekly_summary_ready = pyqtSignal(str, str)  # week_key, markdown
    weekly_summary_failed = pyqtSignal(str, str)  # week_key, error

    def __init__(
        self,
        config_getter: Callable[[], AppConfig],
        storage: ActivityStorage,
        client_factory: Callable[[str], GeminiClient] = GeminiClient,
        summaries_dir: Path = SUMMARIES_DIR,
        vault: ScreenshotVault | None = None,
    ) -> None:
        super().__init__()
        self._get_config = config_getter
        self._storage = storage
        self._client_factory = client_factory
        self._summaries_dir = summaries_dir
        self._summaries_dir.mkdir(parents=True, exist_ok=True)
        self._vault = vault or ScreenshotVault(self._get_config().screenshot_dir)

        self._in_flight: set[str] = set()
        self._auto_triggered: set[str] = set()
        self._cleanup_triggered: set[str] = set()
        self._past_cleaned_on: str | None = None
        self._lock = threading.Lock()

        self._timer = QTimer(self)
        self._timer.setInterval(15_000)  # Check every 15 seconds
        self._timer.timeout.connect(self.check_schedule)

    def start(self) -> None:
        self._timer.start()
        self.check_schedule()

    def stop(self) -> None:
        self._timer.stop()

    def should_trigger_auto_summary(self, now: datetime | None = None) -> bool:
        """Return True if current time is past configured 10 PM and today's summary hasn't run."""
        current = now or datetime.now()
        cfg = self._get_config()
        today_str = current.strftime("%Y-%m-%d")

        if today_str in self._auto_triggered:
            return False

        target = current.replace(
            hour=max(0, min(23, int(cfg.summary_hour))),
            minute=max(0, min(59, int(cfg.summary_minute))),
            second=0,
            microsecond=0,
        )
        if current < target:
            return False

        if self._storage.get_daily_summary(today_str) is not None:
            self._auto_triggered.add(today_str)
            return False

        activities = self._storage.get_day_activities(today_str)
        return len(activities) > 0

    @staticmethod
    def week_key_for(dt: datetime) -> str:
        iso_year, iso_week, _ = dt.isocalendar()
        return f"{iso_year}-W{iso_week:02d}"

    def should_trigger_weekly_summary(self, now: datetime | None = None) -> bool:
        """Return True on Sunday at/after summary time if this week's wrapped hasn't run."""
        current = now or datetime.now()
        if current.weekday() != 6:  # 6 = Sunday
            return False
        cfg = self._get_config()
        target = current.replace(
            hour=max(0, min(23, int(cfg.summary_hour))),
            minute=max(0, min(59, int(cfg.summary_minute))),
            second=0,
            microsecond=0,
        )
        if current < target:
            return False

        wkey = self.week_key_for(current)
        if f"W:{wkey}" in self._auto_triggered:
            return False
        if self._storage.get_weekly_summary(wkey) is not None:
            self._auto_triggered.add(f"W:{wkey}")
            return False

        weekly = self._storage.get_multi_day_stats(days=7, end_date=current)
        return sum(d.get("total_sec", 0) for d in weekly) > 0

    def check_schedule(self) -> None:
        now = datetime.now()
        today_str = now.strftime("%Y-%m-%d")
        cfg = self._get_config()

        # Clean up leftover screenshots from previous days if PC was closed before 10 PM
        if cfg.auto_delete_after_summary and self._past_cleaned_on != today_str:
            self._past_cleaned_on = today_str
            try:
                self._vault.cleanup_past_days(today_str)
            except Exception:
                pass

        if self.should_trigger_auto_summary(now):
            self._auto_triggered.add(today_str)
            self._cleanup_triggered.add(today_str)
            self.trigger_summary(today_str)
        elif cfg.auto_delete_after_summary and today_str not in self._cleanup_triggered:
            # Even if a manual summary already ran earlier today, still wipe today's screenshots at 10 PM
            target = now.replace(
                hour=max(0, min(23, int(cfg.summary_hour))),
                minute=max(0, min(59, int(cfg.summary_minute))),
                second=0,
                microsecond=0,
            )
            if now >= target:
                self._cleanup_triggered.add(today_str)
                try:
                    deleted = self._vault.cleanup_day(today_str)
                    if deleted > 0:
                        self.screenshots_cleaned.emit(today_str, deleted)
                except Exception:
                    pass

        if self.should_trigger_weekly_summary(now):
            wkey = self.week_key_for(now)
            self._auto_triggered.add(f"W:{wkey}")
            self.trigger_weekly_summary(now)

    def trigger_weekly_summary(self, anchor_dt: datetime | None = None) -> None:
        """Generate Sunday Weekly Wrapped asynchronously on a background thread."""
        ref = anchor_dt or datetime.now()
        wkey = self.week_key_for(ref)
        flight_key = f"W:{wkey}"
        with self._lock:
            if flight_key in self._in_flight:
                return
            self._in_flight.add(flight_key)

        self.weekly_summary_started.emit(wkey)
        thread = threading.Thread(
            target=self._run_weekly_generation,
            args=(ref, wkey),
            name=f"WeeklyGen-{wkey}",
            daemon=True,
        )
        thread.start()

    def generate_weekly_sync(self, anchor_dt: datetime | None = None) -> str:
        """Generate, save to SQLite + Markdown file, and return the Weekly Wrapped report."""
        ref = anchor_dt or datetime.now()
        wkey = self.week_key_for(ref)
        cfg = self._get_config()
        api_key = cfg.resolve_api_key()
        if not api_key:
            raise ValueError("Gemini API key is missing. Please add it in Settings.")

        weekly_days = self._storage.get_multi_day_stats(days=7, end_date=ref)
        goals_by_day = {
            d["date_str"]: self._storage.get_daily_goals(d["date_str"])
            for d in weekly_days
        }
        client = self._client_factory(api_key)
        markdown = client.generate_weekly_summary(
            week_key=wkey,
            weekly_days=weekly_days,
            goals_by_day=goals_by_day,
            language=cfg.summary_language,
            model=cfg.summary_model,
        )
        total_sec = sum(int(d.get("total_sec", 0)) for d in weekly_days)
        self._storage.save_weekly_summary(
            week_key=wkey,
            summary_markdown=markdown,
            total_tracked_sec=total_sec,
            now=ref,
        )
        md_file = self._summaries_dir / f"weekly_{wkey}.md"
        md_file.write_text(markdown, encoding="utf-8")
        return markdown

    def _run_weekly_generation(self, ref: datetime, wkey: str) -> None:
        try:
            markdown = self.generate_weekly_sync(ref)
            self.weekly_summary_ready.emit(wkey, markdown)
        except Exception as exc:
            self.weekly_summary_failed.emit(wkey, str(exc))
        finally:
            with self._lock:
                self._in_flight.discard(f"W:{wkey}")

    def trigger_summary(self, date_str: str | None = None) -> None:
        """Generate daily summary asynchronously on a background thread."""
        target_date = date_str or datetime.now().strftime("%Y-%m-%d")
        with self._lock:
            if target_date in self._in_flight:
                return
            self._in_flight.add(target_date)

        self.summary_started.emit(target_date)
        thread = threading.Thread(
            target=self._run_generation,
            args=(target_date,),
            name=f"SummaryGen-{target_date}",
            daemon=True,
        )
        thread.start()

    def generate_sync(self, date_str: str) -> str:
        """Generate, save to SQLite + Markdown file, and return the summary."""
        cfg = self._get_config()
        api_key = cfg.resolve_api_key()
        if not api_key:
            raise ValueError("Gemini API key is missing. Please add it in Settings.")

        activities = self._storage.get_day_activities(date_str)
        stats = self._storage.get_day_stats(date_str)
        goals = self._storage.get_daily_goals(date_str)
        client = self._client_factory(api_key)
        markdown = client.generate_daily_summary(
            date_str=date_str,
            activities=activities,
            stats=stats,
            language=cfg.summary_language,
            model=cfg.summary_model,
            goals=goals,
        )

        self._storage.save_daily_summary(
            date_str=date_str,
            summary_markdown=markdown,
            total_tracked_sec=int(stats.get("total_sec", 0)),
            category_breakdown_sec=dict(stats.get("by_category_sec", {})),
        )
        md_file = self._summaries_dir / f"{date_str}.md"
        md_file.write_text(markdown, encoding="utf-8")

        if cfg.auto_delete_after_summary:
            deleted = self._vault.cleanup_day(date_str)
            self.screenshots_cleaned.emit(date_str, deleted)

        return markdown

    def _run_generation(self, date_str: str) -> None:
        try:
            markdown = self.generate_sync(date_str)
            self.summary_ready.emit(date_str, markdown)
        except Exception as exc:
            self.summary_failed.emit(date_str, str(exc))
        finally:
            with self._lock:
                self._in_flight.discard(date_str)
