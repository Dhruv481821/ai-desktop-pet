"""Entry point for the AI Desktop Pet application."""

from __future__ import annotations

import ctypes
import os
import sys
import threading
import time
from datetime import datetime
from pathlib import Path

from PyQt6.QtCore import QObject, Qt, QTimer, pyqtSignal
from PyQt6.QtGui import QAction, QColor, QIcon, QPainter, QPixmap
from PyQt6.QtWidgets import QApplication, QMenu, QMessageBox, QSystemTrayIcon

from pet_app.analytics_dialog import AnalyticsDashboardDialog, MorningGoalsDialog
from pet_app.buddy_dialog import BuddyAccountabilityDialog
from pet_app.chat_dialog import AskPetDialog
from pet_app.autostart import register_url_protocol
from pet_app.config import APP_DIR, ASSETS_DIR, AppConfig, load_config, save_config
from pet_app.foxdesk_sync import SyncResult, ensure_pet_sprite, sync_unlocked_pets
from pet_app.local_bridge import LocalCloudBridge
from pet_app.pet_widget import DesktopPetWidget
from pet_app.scheduler import DailySummaryScheduler
from pet_app.screenshot_vault import ScreenshotVault
from pet_app.storage import ActivityStorage
from pet_app.tracker import ScreenTracker
from pet_app.ui_dialogs import DailySummaryDialog, SettingsDialog, TimelineDialog, WelcomeSetupDialog
from pet_app.voice_speaker import VoiceSpeaker
from pet_app.wellness import WellnessMonitor


def create_tray_icon() -> QIcon:
    """Render a fallback 64x64 icon in memory if asset files are unavailable."""
    pixmap = QPixmap(64, 64)
    pixmap.fill(Qt.GlobalColor.transparent)
    painter = QPainter(pixmap)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
    painter.setPen(Qt.PenStyle.NoPen)
    painter.setBrush(QColor(79, 109, 245))
    painter.drawEllipse(4, 4, 56, 56)
    painter.setBrush(QColor(255, 255, 255))
    painter.drawEllipse(16, 20, 32, 26)
    from PyQt6.QtCore import QPoint

    painter.drawPolygon([QPoint(17, 26), QPoint(16, 13), QPoint(27, 22)])
    painter.drawPolygon([QPoint(47, 26), QPoint(48, 13), QPoint(37, 22)])
    painter.setBrush(QColor(35, 42, 70))
    painter.drawEllipse(23, 28, 5, 6)
    painter.drawEllipse(36, 28, 5, 6)
    painter.end()
    return QIcon(pixmap)


def load_app_icon() -> QIcon:
    """Load the custom multi-resolution AI Desktop Pet logo for Taskbar, Dialogs, and Tray."""
    for candidate in (ASSETS_DIR / "app_icon.ico", ASSETS_DIR / "app_icon.png"):
        if candidate.exists():
            icon = QIcon(str(candidate))
            if not icon.isNull():
                return icon
    return create_tray_icon()


def _set_windows_app_id() -> None:
    """Give Windows Taskbar a dedicated AppUserModelID instead of grouping under pythonw.exe."""
    if os.name == "nt":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("AIDesktopPet.App.1")
        except Exception:
            pass


class PetApplicationController(QObject):
    """Coordinates pet widget, tray icon, 5s tracker, 10 PM scheduler, and dialogs."""

    _cloud_sync_ready = pyqtSignal(object)
    _bridge_auth_received = pyqtSignal(dict)
    _bridge_control_received = pyqtSignal(dict)

    def __init__(self, app: QApplication) -> None:
        super().__init__()
        self.app = app
        self.config: AppConfig = load_config()
        self.storage = ActivityStorage()
        self.vault = ScreenshotVault(self.config.screenshot_dir)
        self.vault.ensure_root()

        self.tracker = ScreenTracker(lambda: self.config, self.storage, vault=self.vault)
        self.scheduler = DailySummaryScheduler(lambda: self.config, self.storage, vault=self.vault)
        self.wellness = WellnessMonitor(lambda: self.config)
        self.voice_speaker = VoiceSpeaker()

        self.pet = DesktopPetWidget(
            character=self.config.pet_character,
            is_paused_getter=lambda: self.tracker.is_paused,
            is_deep_work_getter=lambda: self.wellness.is_deep_work_active,
        )
        self.pet.place_on_screen(self.config.pet_x, self.config.pet_y)

        self._timeline_dlg: TimelineDialog | None = None
        self._analytics_dlg: AnalyticsDashboardDialog | None = None
        self._summary_dlg: DailySummaryDialog | None = None
        self._chat_dlg: AskPetDialog | None = None
        self._buddy_dlg: BuddyAccountabilityDialog | None = None
        self._last_error_bubble_ts: float = 0.0
        self._cloud_sync_ready.connect(self._apply_cloud_sync)
        self._bridge_auth_received.connect(self._apply_bridge_auth)
        self._bridge_control_received.connect(self._apply_bridge_control)
        self._bridge = LocalCloudBridge(
            on_auth_payload=lambda p: self._bridge_auth_received.emit(p),
            on_control_payload=lambda p: self._bridge_control_received.emit(p),
            get_status=lambda: {
                "character": self.config.pet_character,
                "paused": self.tracker.is_paused,
                "size": self.pet.current_size_name(),
            },
        )
        self._cloud_sync_timer = QTimer(self)
        self._cloud_sync_timer.setInterval(20_000)
        self._cloud_sync_timer.timeout.connect(self._trigger_cloud_sync)

        self._setup_tray()
        self._connect_signals()

    def _setup_tray(self) -> None:
        self.tray = QSystemTrayIcon(load_app_icon(), self.app)
        self.tray.setToolTip("AI Desktop Pet — Tracking every 5s")

        menu = QMenu()
        self._tray_pause_act = QAction("⏸ Pause / Privacy Mode", menu)
        self._tray_pause_act.triggered.connect(self.toggle_pause)
        menu.addAction(self._tray_pause_act)

        dw_menu = menu.addMenu("⏱ Deep Work Lock")
        for mins in (25, 45, 60):
            act = QAction(f"Start {mins}m Focus Lock", dw_menu)
            act.triggered.connect(lambda _c=False, m=mins: self.start_deep_work(m))
            dw_menu.addAction(act)
        dw_stop = QAction("⏹ Stop Deep Work Lock", dw_menu)
        dw_stop.triggered.connect(self.stop_deep_work)
        dw_menu.addAction(dw_stop)

        chat_act = QAction("💬 Ask Pet (Chat)", menu)
        chat_act.triggered.connect(self.open_chat)
        menu.addAction(chat_act)

        buddy_act = QAction("💞 Buddy Mode", menu)
        buddy_act.triggered.connect(self.open_buddy)
        menu.addAction(buddy_act)

        timeline_act = QAction("📊 Today's Activity Log", menu)
        timeline_act.triggered.connect(self.open_timeline)
        menu.addAction(timeline_act)

        analytics_act = QAction("📈 Analytics Dashboard", menu)
        analytics_act.triggered.connect(self.open_analytics)
        menu.addAction(analytics_act)

        goals_act = QAction("🎯 Today's Goals", menu)
        goals_act.triggered.connect(self.open_goals)
        menu.addAction(goals_act)

        summary_act = QAction("🌙 Daily Summary (10 PM)", menu)
        summary_act.triggered.connect(self.open_summary)
        menu.addAction(summary_act)

        weekly_act = QAction("📅 Weekly Wrapped (Sunday)", menu)
        weekly_act.triggered.connect(self.open_weekly_wrapped)
        menu.addAction(weekly_act)

        gen_now_act = QAction("✨ Summarize Today Now", menu)
        gen_now_act.triggered.connect(self.generate_summary_now)
        menu.addAction(gen_now_act)

        speak_act = QAction("🔊 Speak Daily Summary", menu)
        speak_act.triggered.connect(self.speak_latest_summary)
        menu.addAction(speak_act)

        settings_act = QAction("⚙ Settings", menu)
        settings_act.triggered.connect(self.open_settings)
        menu.addAction(settings_act)

        menu.addSeparator()
        quit_act = QAction("❌ Quit", menu)
        quit_act.triggered.connect(self.quit_app)
        menu.addAction(quit_act)

        self.tray.setContextMenu(menu)
        self.tray.activated.connect(self._on_tray_activated)
        self.tray.show()

    def _connect_signals(self) -> None:
        self.pet.toggle_pause_requested.connect(self.toggle_pause)
        self.pet.start_deep_work_requested.connect(self.start_deep_work)
        self.pet.stop_deep_work_requested.connect(self.stop_deep_work)
        self.pet.open_timeline_requested.connect(self.open_timeline)
        self.pet.open_analytics_requested.connect(self.open_analytics)
        self.pet.open_goals_requested.connect(self.open_goals)
        self.pet.open_chat_requested.connect(self.open_chat)
        self.pet.open_buddy_requested.connect(self.open_buddy)
        self.pet.open_summary_requested.connect(self.open_summary)
        self.pet.open_weekly_requested.connect(self.open_weekly_wrapped)
        self.pet.generate_summary_now_requested.connect(self.generate_summary_now)
        self.pet.speak_summary_requested.connect(self.speak_latest_summary)
        self.pet.stop_speaking_requested.connect(self.voice_speaker.stop)
        self.pet.open_settings_requested.connect(self.open_settings)
        self.pet.character_changed.connect(self.change_character)
        self.pet.position_changed.connect(self.save_position)
        self.pet.quit_requested.connect(self.quit_app)

        self.tracker.state_changed.connect(self._on_tracker_state_changed)
        self.tracker.activity_logged.connect(self._on_activity_logged)
        self.tracker.tick_completed.connect(self._on_tick_completed)
        self.tracker.error_occurred.connect(self._on_tracker_error)

        self.wellness.focus_nudge_triggered.connect(self._on_focus_nudge)
        self.wellness.focus_streak_celebrated.connect(self._on_focus_streak)
        self.wellness.break_reminder_triggered.connect(self._on_break_reminder)
        self.wellness.sleep_guard_triggered.connect(self._on_sleep_guard)
        self.wellness.deep_work_distraction_alert.connect(self._on_deep_work_alert)
        self.wellness.deep_work_completed.connect(self._on_deep_work_completed)

        self.scheduler.summary_started.connect(self._on_summary_started)
        self.scheduler.summary_ready.connect(self._on_summary_ready)
        self.scheduler.summary_failed.connect(self._on_summary_failed)
        self.scheduler.screenshots_cleaned.connect(self._on_screenshots_cleaned)
        self.scheduler.weekly_summary_started.connect(self._on_weekly_started)
        self.scheduler.weekly_summary_ready.connect(self._on_weekly_ready)
        self.scheduler.weekly_summary_failed.connect(self._on_weekly_failed)

    def start(self) -> None:
        register_url_protocol()
        self.pet.show()
        self.scheduler.start()
        self._bridge.start()
        self._cloud_sync_timer.start()
        QTimer.singleShot(2000, self._trigger_cloud_sync)
        if not self.config.resolve_api_key():
            QTimer.singleShot(400, self._run_first_time_setup)
            return
        self.tracker.start()
        if self.config.prompt_morning_goals:
            QTimer.singleShot(1500, self._maybe_prompt_morning_goals)

    def _trigger_cloud_sync(self) -> None:
        token = (self.config.foxdesk_access_token or "").strip()
        if not token:
            return
        api_base = self.config.foxdesk_api_base

        def _worker() -> None:
            res = sync_unlocked_pets(token, api_base)
            if res.ok and res.active_pet_id:
                ensure_pet_sprite(res.active_pet_id, api_base)
            self._cloud_sync_ready.emit(res)

        threading.Thread(target=_worker, daemon=True).start()

    def _apply_cloud_sync(self, res: object) -> None:
        if not isinstance(res, SyncResult) or not res.ok:
            return
        changed = False
        if res.unlocked_pet_ids and res.unlocked_pet_ids != self.config.unlocked_pets:
            self.config.unlocked_pets = res.unlocked_pet_ids
            changed = True
        if res.vip_active != self.config.vip_active:
            self.config.vip_active = res.vip_active
            changed = True
        if res.email and res.email != self.config.foxdesk_email:
            self.config.foxdesk_email = res.email
            changed = True
        if (
            res.active_pet_id
            and res.active_pet_id in (self.config.unlocked_pets or [])
            and res.active_pet_id != self.config.pet_character
        ):
            self.change_character(res.active_pet_id)
            return
        if changed:
            save_config(self.config)

    def _apply_bridge_auth(self, payload: dict) -> None:
        token = str(payload.get("accessToken") or "").strip()
        email = str(payload.get("email") or "").strip()
        active_pet = str(payload.get("activePetId") or "").strip()
        changed = False
        if token and token != self.config.foxdesk_access_token:
            self.config.foxdesk_access_token = token
            changed = True
        if email and email != self.config.foxdesk_email:
            self.config.foxdesk_email = email
            changed = True
        if changed:
            save_config(self.config)
        if active_pet and active_pet in (self.config.unlocked_pets or []):
            self.change_character(active_pet)
        if token:
            self._trigger_cloud_sync()

    def _apply_bridge_control(self, payload: dict) -> None:
        action = str(payload.get("action") or "").strip().lower()
        if action == "quit":
            self.quit_app()
        elif action == "pause" and not self.tracker.is_paused:
            self.toggle_pause()
        elif action == "resume" and self.tracker.is_paused:
            self.toggle_pause()
        elif action == "show":
            self.pet.show()
            self.pet.raise_()
        elif action == "set_size":
            size = str(payload.get("size") or "medium").strip().lower()
            self.pet.set_pet_size(size)
            size_map = {"small": 0.8, "medium": 1.0, "large": 1.3}
            self.config.pet_scale = size_map.get(size, 1.0)
            save_config(self.config)

    def _run_first_time_setup(self) -> None:
        dlg = WelcomeSetupDialog(self.config)
        if dlg.exec():
            save_config(self.config)
            self.pet.set_character(self.config.pet_character)
            self.scheduler.check_schedule()
        self.tracker.start()
        if self.config.resolve_api_key() and self.config.prompt_morning_goals:
            QTimer.singleShot(800, self._maybe_prompt_morning_goals)
        elif not self.config.resolve_api_key():
            self.tray.showMessage(
                "AI Desktop Pet",
                "Right-click -> Settings me Gemini API key daalein!",
                QSystemTrayIcon.MessageIcon.Warning,
                5000,
            )

    def _on_tray_activated(self, reason: QSystemTrayIcon.ActivationReason) -> None:
        if reason == QSystemTrayIcon.ActivationReason.DoubleClick:
            self.open_timeline()

    def toggle_pause(self) -> None:
        new_paused = not self.tracker.is_paused
        self.tracker.set_paused(new_paused)
        self._tray_pause_act.setText("▶ Resume Tracking" if new_paused else "⏸ Pause / Privacy Mode")

    def start_deep_work(self, minutes: int) -> None:
        self.wellness.start_deep_work(minutes)
        self.pet.set_state("focused")
        self.tray.showMessage(
            "AI Pet — Deep Work Lock Started ⏱",
            f"{minutes} min Focus Lock ON! Distraction par main turant alert karunga.",
            QSystemTrayIcon.MessageIcon.Information,
            5000,
        )

    def stop_deep_work(self) -> None:
        if self.wellness.is_deep_work_active:
            self.wellness.stop_deep_work()
            self.pet.set_state("watching")
            self.tray.showMessage(
                "AI Pet — Deep Work Stopped",
                "Deep Work Focus Lock band kar diya gaya hai.",
                QSystemTrayIcon.MessageIcon.Information,
                4000,
            )

    def change_character(self, char_name: str) -> None:
        self.config.pet_character = char_name
        save_config(self.config)
        self.pet.set_character(char_name)

    def save_position(self, x: int, y: int) -> None:
        self.config.pet_x = x
        self.config.pet_y = y
        save_config(self.config)

    def open_timeline(self) -> None:
        if self._timeline_dlg is None:
            self._timeline_dlg = TimelineDialog(self.storage)
        self._timeline_dlg.refresh()
        self._timeline_dlg.show()
        self._timeline_dlg.raise_()
        self._timeline_dlg.activateWindow()

    def open_summary(self) -> None:
        if self._summary_dlg is None:
            self._summary_dlg = DailySummaryDialog(self.storage)
            self._summary_dlg.regenerate_requested.connect(self.scheduler.trigger_summary)
            self._summary_dlg.weekly_requested.connect(self._generate_weekly_from_dialog)
            self._summary_dlg.speak_requested.connect(
                lambda txt: self.voice_speaker.speak_async(txt, voice=self.config.voice_name)
            )
            self._summary_dlg.stop_speak_requested.connect(self.voice_speaker.stop)
        self._summary_dlg.reload_dates()
        self._summary_dlg.show()
        self._summary_dlg.raise_()
        self._summary_dlg.activateWindow()

    def _generate_weekly_from_dialog(self) -> None:
        self.scheduler.trigger_weekly_summary(datetime.now())

    def open_weekly_wrapped(self) -> None:
        now = datetime.now()
        wkey = self.scheduler.week_key_for(now)
        self.open_summary()
        existing = self.storage.get_weekly_summary(wkey)
        if existing and self._summary_dlg is not None:
            self._summary_dlg.show_weekly_summary(wkey, existing["summary_markdown"])
        else:
            if self._summary_dlg is not None:
                self._summary_dlg.set_generating_weekly(wkey)
            self.scheduler.trigger_weekly_summary(now)

    def open_analytics(self) -> None:
        if self._analytics_dlg is None:
            self._analytics_dlg = AnalyticsDashboardDialog(self.storage)
        self._analytics_dlg.reload_dates()
        self._analytics_dlg.show()
        self._analytics_dlg.raise_()
        self._analytics_dlg.activateWindow()

    def open_goals(self) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        dlg = MorningGoalsDialog(self.storage, today)
        dlg.exec()

    def open_chat(self) -> None:
        if self._chat_dlg is None:
            self._chat_dlg = AskPetDialog(lambda: self.config, self.storage)
        self._chat_dlg.show()
        self._chat_dlg.raise_()
        self._chat_dlg.activateWindow()

    def open_buddy(self) -> None:
        if self._buddy_dlg is None:
            self._buddy_dlg = BuddyAccountabilityDialog(lambda: self.config, self.storage)
        self._buddy_dlg.refresh_and_sync()
        self._buddy_dlg.show()
        self._buddy_dlg.raise_()
        self._buddy_dlg.activateWindow()

    def _maybe_prompt_morning_goals(self) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        if not self.storage.has_daily_goals_entry(today):
            self.open_goals()

    def speak_latest_summary(self) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        summary = self.storage.get_daily_summary(today)
        if summary and summary.get("summary_markdown"):
            self.voice_speaker.speak_async(summary["summary_markdown"], voice=self.config.voice_name)
        else:
            self.tray.showMessage(
                "AI Desktop Pet",
                "Aaj ki summary abhi generate nahi hui hai. 'Summarize Today Now' dabayein!",
                QSystemTrayIcon.MessageIcon.Information,
                4000,
            )

    def generate_summary_now(self) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        self.open_summary()
        if self._summary_dlg is not None:
            self._summary_dlg.set_generating(today)
        self.scheduler.trigger_summary(today)

    def open_settings(self) -> None:
        dlg = SettingsDialog(self.config)
        if dlg.exec():
            save_config(self.config)
            self.pet.set_character(self.config.pet_character)
            self.scheduler.check_schedule()
            self.pet.show_bubble("Settings saved!", 3.5)

    def _on_activity_logged(self, category: str, summary: str, _proc: str, _focus: int) -> None:
        self.pet.show_bubble(f"{category}: {summary}", 5.0)
        if self._timeline_dlg is not None and self._timeline_dlg.isVisible():
            self._timeline_dlg.refresh()
        if self._analytics_dlg is not None and self._analytics_dlg.isVisible():
            self._analytics_dlg.refresh()

    def _on_tick_completed(
        self, category: str, productive: bool, duration_sec: int, paused_or_unavailable: bool
    ) -> None:
        self.wellness.on_activity_tick(
            category=category,
            productive=productive,
            duration_sec=duration_sec,
            is_paused_or_unavailable=paused_or_unavailable,
        )

    def _on_focus_nudge(self, mins: int) -> None:
        self.pet.set_state("distracted")
        self.tray.showMessage(
            "AI Pet — Focus Nudge",
            f"Pichle {mins} min se Entertainment/distraction chal rahi hai. Chalo wapas focus par!",
            QSystemTrayIcon.MessageIcon.Warning,
            6000,
        )

    def _on_focus_streak(self, mins: int) -> None:
        self.pet.set_state("happy")
        self.tray.showMessage(
            "AI Pet — Focus Streak! 🔥",
            f"Kamaal! Lagatar {mins} minutes focused work complete!",
            QSystemTrayIcon.MessageIcon.Information,
            6000,
        )

    def _on_tracker_state_changed(self, state: str) -> None:
        if self.wellness.is_deep_work_active and state not in (
            "thinking",
            "distracted",
            "paused",
            "privacy",
            "error",
        ):
            self.pet.set_state("focused")
        else:
            self.pet.set_state(state)

    def _on_break_reminder(self, mins: int) -> None:
        self.pet.set_state("happy")
        self.tray.showMessage(
            "AI Pet — Eye-Rest & Water Break 💧",
            f"{mins} min continuous screen ho gaye! 20 sec door dekho aur thoda paani pee lo.",
            QSystemTrayIcon.MessageIcon.Information,
            7000,
        )

    def _on_sleep_guard(self, time_str: str) -> None:
        self.pet.set_state("sleeping")
        self.tray.showMessage(
            "AI Pet — Late-Night Sleep Guard 🌙",
            f"Raat ke {time_str} baj rahe hain! Ab so jao, kal subah fresh start karenge.",
            QSystemTrayIcon.MessageIcon.Information,
            8000,
        )

    def _on_deep_work_alert(self, category: str) -> None:
        self.pet.set_state("distracted")
        rem = self.wellness.deep_work_remaining_minutes
        self.tray.showMessage(
            "AI Pet — Deep Work Focus Alert! ⚠",
            f"Focus Lock active hai ({rem} min bache hain) — '{category}' band karke kaam par wapas aao!",
            QSystemTrayIcon.MessageIcon.Warning,
            6000,
        )

    def _on_deep_work_completed(self, target_mins: int, prod_pct: int) -> None:
        self.pet.set_state("happy")
        msg = f"Shabash! {target_mins} min Deep Work complete! Focus score: {prod_pct}%."
        self.tray.showMessage(
            "AI Pet — Deep Work Complete! 🎉",
            msg,
            QSystemTrayIcon.MessageIcon.Information,
            8000,
        )
        if self.config.voice_summary_enabled:
            self.voice_speaker.speak_async(msg, voice=self.config.voice_name)

    def _on_weekly_started(self, week_key: str) -> None:
        self.pet.set_state("thinking")

    def _on_weekly_ready(self, week_key: str, markdown: str) -> None:
        self.pet.set_state("happy")
        self.tray.showMessage(
            "AI Pet — Weekly Wrapped Ready 📅",
            f"Aapki {week_key} ki Sunday Weekly Wrapped report ready hai!",
            QSystemTrayIcon.MessageIcon.Information,
            8000,
        )
        self.open_summary()
        if self._summary_dlg is not None:
            self._summary_dlg.show_weekly_summary(week_key, markdown)
        if self.config.voice_summary_enabled:
            self.voice_speaker.speak_async(markdown, voice=self.config.voice_name)

    def _on_weekly_failed(self, week_key: str, error: str) -> None:
        self.pet.set_state("error")
        if self._summary_dlg is not None and self._summary_dlg.isVisible():
            self._summary_dlg.reload_dates()
            QMessageBox.warning(self._summary_dlg, f"Weekly Wrapped Failed ({week_key})", error)

    def _on_tracker_error(self, msg: str) -> None:
        now = time.monotonic()
        if now - self._last_error_bubble_ts > 30.0:
            self._last_error_bubble_ts = now
            self.pet.show_bubble(f"⚠ {msg[:70]}", 6.0)

    def _on_summary_started(self, date_str: str) -> None:
        self.pet.set_state("thinking")
        self.pet.show_bubble(f"Generating {date_str} daily summary...", 6.0)

    def _on_summary_ready(self, date_str: str, markdown: str) -> None:
        self.pet.set_state("summary")
        self.pet.show_bubble("Aaj ki Daily Summary ready hai! 🌙", 12.0)
        self.tray.showMessage(
            "AI Pet — Daily Summary Ready",
            f"Aapki {date_str} ki summary aur improvement tips ready hain!",
            QSystemTrayIcon.MessageIcon.Information,
            8000,
        )
        self.open_summary()
        if self._summary_dlg is not None:
            self._summary_dlg.show_summary(date_str, markdown)
        if self.config.voice_summary_enabled:
            self.voice_speaker.speak_async(markdown, voice=self.config.voice_name)

    def _on_summary_failed(self, date_str: str, error: str) -> None:
        self.pet.set_state("error")
        self.pet.show_bubble(f"Summary failed: {error[:55]}", 7.0)
        if self._summary_dlg is not None and self._summary_dlg.isVisible():
            self._summary_dlg.reload_dates(date_str)
            QMessageBox.warning(self._summary_dlg, "Summary Failed", error)

    def _on_screenshots_cleaned(self, date_str: str, deleted_count: int) -> None:
        if deleted_count > 0:
            self.pet.show_bubble(
                f"Summary done! {deleted_count} screenshots deleted from {self.vault.root_dir}",
                9.0,
            )

    def quit_app(self) -> None:
        self._bridge.stop()
        self.tracker.stop()
        self.scheduler.stop()
        self.voice_speaker.stop()
        self.tray.hide()
        self.app.quit()


def main() -> int:
    os.chdir(APP_DIR)
    _set_windows_app_id()
    app = QApplication(sys.argv)
    app.setWindowIcon(load_app_icon())
    app.setQuitOnLastWindowClosed(False)
    controller = PetApplicationController(app)
    controller.start()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
