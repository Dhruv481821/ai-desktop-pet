"""Smart Focus Nudge, Deep Work Focus Lock, Late-Night Sleep Guard, and Break Monitor."""

from __future__ import annotations

from datetime import datetime
from typing import Callable

from PyQt6.QtCore import QObject, pyqtSignal

from .config import AppConfig


class WellnessMonitor(QObject):
    """Tracks distraction streaks, Deep Work lock, Sleep Guard, and eye-rest breaks."""

    focus_nudge_triggered = pyqtSignal(int)  # distracted minutes
    focus_streak_celebrated = pyqtSignal(int)  # productive streak minutes
    break_reminder_triggered = pyqtSignal(int)  # continuous active minutes
    sleep_guard_triggered = pyqtSignal(str)  # HH:MM formatted local time
    deep_work_distraction_alert = pyqtSignal(str)  # distracted category
    deep_work_completed = pyqtSignal(int, int)  # target_minutes, productive_percent

    def __init__(self, config_getter: Callable[[], AppConfig]) -> None:
        super().__init__()
        self._get_config = config_getter

        self._distracted_sec = 0
        self._nudge_cooldown_sec = 0

        self._productive_streak_sec = 0
        self._last_celebrated_milestone_min = 0

        self._active_screen_sec = 0
        self._idle_gap_sec = 0

        # Late-night Sleep Guard state
        self._sleep_cooldown_sec = 0

        # Deep Work / Pomodoro Focus Lock state
        self._deep_work_active = False
        self._deep_work_target_sec = 0
        self._deep_work_elapsed_sec = 0
        self._deep_work_productive_sec = 0
        self._deep_work_alert_cooldown_sec = 0

    @property
    def productive_streak_minutes(self) -> int:
        return self._productive_streak_sec // 60

    @property
    def active_screen_minutes(self) -> int:
        return self._active_screen_sec // 60

    @property
    def is_deep_work_active(self) -> bool:
        return self._deep_work_active

    @property
    def deep_work_remaining_minutes(self) -> int:
        if not self._deep_work_active:
            return 0
        rem = max(0, self._deep_work_target_sec - self._deep_work_elapsed_sec)
        return (rem + 59) // 60

    def start_deep_work(self, minutes: int = 45) -> None:
        self._deep_work_active = True
        self._deep_work_target_sec = max(1, int(minutes)) * 60
        self._deep_work_elapsed_sec = 0
        self._deep_work_productive_sec = 0
        self._deep_work_alert_cooldown_sec = 0

    def stop_deep_work(self) -> None:
        self._deep_work_active = False
        self._deep_work_elapsed_sec = 0
        self._deep_work_productive_sec = 0

    @staticmethod
    def is_late_night(now: datetime, sleep_hour: int, sleep_minute: int) -> bool:
        """Return True between configured bedtime (e.g. 23:30) and 04:59 AM."""
        cur_mins = now.hour * 60 + now.minute
        bed_mins = sleep_hour * 60 + sleep_minute
        return cur_mins >= bed_mins or now.hour < 5

    def on_activity_tick(
        self,
        *,
        category: str,
        productive: bool,
        duration_sec: int,
        is_paused_or_unavailable: bool = False,
        now: datetime | None = None,
    ) -> str | None:
        """Process one tracking interval and emit wellness/deep-work/sleep-guard signals."""
        cfg = self._get_config()
        step = max(1, int(duration_sec))
        current_dt = now or datetime.now()
        triggered_event: str | None = None

        if self._sleep_cooldown_sec > 0:
            self._sleep_cooldown_sec = max(0, self._sleep_cooldown_sec - step)
        if self._deep_work_alert_cooldown_sec > 0:
            self._deep_work_alert_cooldown_sec = max(0, self._deep_work_alert_cooldown_sec - step)

        if is_paused_or_unavailable or category == "Idle":
            self._idle_gap_sec += step
            if self._idle_gap_sec >= 180:
                self._active_screen_sec = 0
                self._distracted_sec = 0
            return None

        # Active on screen
        self._idle_gap_sec = 0
        self._active_screen_sec += step

        if self._nudge_cooldown_sec > 0:
            self._nudge_cooldown_sec = max(0, self._nudge_cooldown_sec - step)

        # 1. Deep Work / Pomodoro Focus Lock
        if self._deep_work_active:
            self._deep_work_elapsed_sec += step
            if productive:
                self._deep_work_productive_sec += step
            elif self._deep_work_alert_cooldown_sec == 0:
                self._deep_work_alert_cooldown_sec = 30
                self.deep_work_distraction_alert.emit(category)
                triggered_event = "deep_work_alert"

            if self._deep_work_elapsed_sec >= self._deep_work_target_sec:
                target_mins = max(1, self._deep_work_target_sec // 60)
                prod_pct = round(
                    (self._deep_work_productive_sec / max(1, self._deep_work_elapsed_sec)) * 100
                )
                self._deep_work_active = False
                self.deep_work_completed.emit(target_mins, prod_pct)
                triggered_event = "deep_work_completed"

        # 2. Focus Streak & Anti-Distraction Nudge
        if productive:
            self._distracted_sec = 0
            self._productive_streak_sec += step
            streak_min = self._productive_streak_sec // 60
            milestone = (streak_min // 60) * 60
            if milestone >= 60 and milestone > self._last_celebrated_milestone_min:
                self._last_celebrated_milestone_min = milestone
                self.focus_streak_celebrated.emit(milestone)
                triggered_event = triggered_event or "focus_streak"
        else:
            self._productive_streak_sec = 0
            self._last_celebrated_milestone_min = 0
            self._distracted_sec += step
            threshold_sec = max(1, int(cfg.focus_nudge_minutes)) * 60
            if (
                not self._deep_work_active
                and cfg.focus_nudge_enabled
                and self._distracted_sec >= threshold_sec
                and self._nudge_cooldown_sec == 0
            ):
                mins = max(1, self._distracted_sec // 60)
                self._nudge_cooldown_sec = threshold_sec
                self.focus_nudge_triggered.emit(mins)
                triggered_event = triggered_event or "focus_nudge"

        # 3. Eye-Rest & Water Break Reminder
        break_threshold_sec = max(5, int(cfg.break_reminder_minutes)) * 60
        if cfg.break_reminder_enabled and self._active_screen_sec >= break_threshold_sec:
            mins = max(1, self._active_screen_sec // 60)
            self._active_screen_sec = 0
            self.break_reminder_triggered.emit(mins)
            triggered_event = triggered_event or "break_reminder"

        # 4. Late-Night Sleep Guard
        if (
            cfg.sleep_guard_enabled
            and self._sleep_cooldown_sec == 0
            and self.is_late_night(current_dt, cfg.sleep_guard_hour, cfg.sleep_guard_minute)
        ):
            self._sleep_cooldown_sec = 20 * 60  # Remind gently every 20 minutes
            self.sleep_guard_triggered.emit(current_dt.strftime("%H:%M"))
            triggered_event = triggered_event or "sleep_guard"

        return triggered_event
