"""Dialogs for Daily 10 PM Summary, Today's Activity Log, and App Settings."""

from __future__ import annotations

from datetime import datetime

from PyQt6.QtCore import Qt, pyqtSignal
from PyQt6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDialog,
    QFormLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QSpinBox,
    QTableWidget,
    QTableWidgetItem,
    QTextBrowser,
    QVBoxLayout,
)

from .autostart import is_autostart_enabled, set_autostart_enabled
from .config import AppConfig
from .foxdesk_sync import (
    FREE_STARTER_PETS,
    send_email_otp,
    sign_in_with_password,
    sync_unlocked_pets,
    verify_email_otp,
)
from .storage import ActivityStorage

DARK_DIALOG_QSS = """
QDialog {
    background-color: #131722;
    color: #ecf0ff;
    font-family: "Segoe UI";
    font-size: 13px;
}
QLabel {
    color: #dce3f8;
}
QLineEdit, QSpinBox, QComboBox, QTextBrowser, QTableWidget {
    background-color: #1c2233;
    color: #f3f6ff;
    border: 1px solid #2f3852;
    border-radius: 8px;
    padding: 6px;
}
QHeaderView::section {
    background-color: #21283c;
    color: #b8c5ec;
    padding: 6px;
    border: none;
    font-weight: bold;
}
QPushButton {
    background-color: #4f6df5;
    color: white;
    border: none;
    border-radius: 8px;
    padding: 8px 16px;
    font-weight: 600;
}
QPushButton:hover {
    background-color: #627df7;
}
QPushButton#secondary {
    background-color: #252c42;
    color: #dbe3ff;
}
QPushButton#secondary:hover {
    background-color: #313b57;
}
"""


def _format_dur(sec: int) -> str:
    mins, s = divmod(max(0, sec), 60)
    hrs, mins = divmod(mins, 60)
    if hrs > 0:
        return f"{hrs}h {mins}m"
    if mins > 0:
        return f"{mins}m {s}s"
    return f"{s}s"


class TimelineDialog(QDialog):
    """Displays today's tracked 5-second AI insights and category stats."""

    def __init__(self, storage: ActivityStorage, parent=None) -> None:
        super().__init__(parent)
        self._storage = storage
        self.setWindowTitle("Today's AI Pet Activity Log")
        self.resize(840, 520)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)

        top_row = QHBoxLayout()
        self._stats_label = QLabel("Loading...")
        self._stats_label.setWordWrap(True)
        top_row.addWidget(self._stats_label, stretch=1)

        refresh_btn = QPushButton("↻ Refresh")
        refresh_btn.setObjectName("secondary")
        refresh_btn.clicked.connect(self.refresh)
        top_row.addWidget(refresh_btn)
        layout.addLayout(top_row)

        self._table = QTableWidget(0, 6)
        self._table.setHorizontalHeaderLabels(
            ["Time", "Duration", "Category", "App", "Focus", "What You Were Doing"]
        )
        header = self._table.horizontalHeader()
        header.setSectionResizeMode(0, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(1, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(2, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(3, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(4, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(5, QHeaderView.ResizeMode.Stretch)
        self._table.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
        layout.addWidget(self._table)

        self.refresh()

    def refresh(self) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        stats = self._storage.get_day_stats(today)
        activities = self._storage.get_day_activities(today)

        top_cats = ", ".join(
            f"{cat}: {_format_dur(sec)}"
            for cat, sec in list(stats.get("by_category_sec", {}).items())[:4]
        ) or "No activity yet"

        self._stats_label.setText(
            f"📅 {today}   |   ⏱ Tracked: {_format_dur(stats['total_sec'])}   "
            f"|   ✅ Productive: {_format_dur(stats['productive_sec'])}   "
            f"|   🎯 Avg Focus: {stats['avg_focus_score']}/10\n"
            f"Top Categories: {top_cats}"
        )

        self._table.setRowCount(len(activities))
        for row_idx, act in enumerate(reversed(activities)):
            time_str = act.timestamp.split("T")[-1][:8]
            items = [
                time_str,
                _format_dur(act.duration_sec),
                act.category,
                act.process_name or "Desktop",
                f"{act.focus_score}/10",
                act.summary,
            ]
            for col_idx, text in enumerate(items):
                item = QTableWidgetItem(text)
                if col_idx in (0, 1, 4):
                    item.setTextAlignment(Qt.AlignmentFlag.AlignCenter)
                self._table.setItem(row_idx, col_idx, item)


class DailySummaryDialog(QDialog):
    """Displays the 10 PM AI summary and lets the user view past dates or regenerate."""

    regenerate_requested = pyqtSignal(str)
    weekly_requested = pyqtSignal()
    speak_requested = pyqtSignal(str)
    stop_speak_requested = pyqtSignal()

    def __init__(self, storage: ActivityStorage, parent=None) -> None:
        super().__init__(parent)
        self._storage = storage
        self.setWindowTitle("AI Pet Daily Summary (10 PM Review)")
        self.resize(760, 600)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)

        controls = QHBoxLayout()
        controls.addWidget(QLabel("Date:"))
        self._date_combo = QComboBox()
        self._date_combo.currentTextChanged.connect(self._load_date)
        controls.addWidget(self._date_combo)
        controls.addStretch(1)

        self._speak_btn = QPushButton("🔊 Speak")
        self._speak_btn.setObjectName("secondary")
        self._speak_btn.clicked.connect(self._on_speak_clicked)
        controls.addWidget(self._speak_btn)

        self._stop_speak_btn = QPushButton("⏹ Stop")
        self._stop_speak_btn.setObjectName("secondary")
        self._stop_speak_btn.clicked.connect(self.stop_speak_requested.emit)
        controls.addWidget(self._stop_speak_btn)

        self._weekly_btn = QPushButton("📅 Weekly Wrapped")
        self._weekly_btn.setObjectName("secondary")
        self._weekly_btn.clicked.connect(self._on_weekly_clicked)
        controls.addWidget(self._weekly_btn)

        self._regen_btn = QPushButton("✨ Generate / Refresh Summary")
        self._regen_btn.clicked.connect(self._on_regen_clicked)
        controls.addWidget(self._regen_btn)
        layout.addLayout(controls)

        self._meta_label = QLabel("")
        layout.addWidget(self._meta_label)

        self._browser = QTextBrowser()
        self._browser.setOpenExternalLinks(True)
        layout.addWidget(self._browser)

        self.reload_dates()

    def reload_dates(self, select_date: str | None = None) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        dates = self._storage.list_summary_dates()
        if today not in dates:
            dates.insert(0, today)

        self._date_combo.blockSignals(True)
        self._date_combo.clear()
        self._date_combo.addItems(dates)
        target = select_date or today
        idx = self._date_combo.findText(target)
        if idx >= 0:
            self._date_combo.setCurrentIndex(idx)
        self._date_combo.blockSignals(False)
        self._load_date(self._date_combo.currentText())

    def show_summary(self, date_str: str, markdown: str) -> None:
        self.reload_dates(select_date=date_str)
        self._browser.setMarkdown(markdown)
        self._regen_btn.setEnabled(True)
        self._regen_btn.setText("✨ Generate / Refresh Summary")
        self._weekly_btn.setEnabled(True)

    def show_weekly_summary(self, week_key: str, markdown: str) -> None:
        self._meta_label.setText(f"📅 Sunday Weekly Wrapped — {week_key}")
        self._browser.setMarkdown(markdown)
        self._weekly_btn.setEnabled(True)
        self._weekly_btn.setText("📅 Weekly Wrapped")

    def set_generating(self, date_str: str) -> None:
        self._regen_btn.setEnabled(False)
        self._regen_btn.setText("Thinking...")
        self._meta_label.setText(f"Generating AI review for {date_str}...")

    def set_generating_weekly(self, week_key: str) -> None:
        self._weekly_btn.setEnabled(False)
        self._weekly_btn.setText("Generating...")
        self._meta_label.setText(f"Generating Weekly Wrapped for {week_key}...")

    def _on_weekly_clicked(self) -> None:
        self._weekly_btn.setEnabled(False)
        self._weekly_btn.setText("Generating...")
        self.weekly_requested.emit()

    def _on_regen_clicked(self) -> None:
        date_str = self._date_combo.currentText()
        if date_str:
            self.set_generating(date_str)
            self.regenerate_requested.emit(date_str)

    def _on_speak_clicked(self) -> None:
        text = self._browser.toPlainText().strip()
        if text:
            self.speak_requested.emit(text)

    def _load_date(self, date_str: str) -> None:
        if not date_str:
            return
        summary = self._storage.get_daily_summary(date_str)
        if summary:
            self._meta_label.setText(
                f"Generated at {summary['created_at']}  |  "
                f"Total tracked: {_format_dur(summary['total_tracked_sec'])}"
            )
            self._browser.setMarkdown(summary["summary_markdown"])
        else:
            stats = self._storage.get_day_stats(date_str)
            self._meta_label.setText(
                f"No summary generated yet for {date_str} "
                f"(Tracked so far: {_format_dur(stats['total_sec'])})."
            )
            self._browser.setMarkdown(
                f"### {date_str}\n\n"
                "Abhi tak aaj ki summary generate nahi hui hai.\n\n"
                "Raat **10:00 PM** par automatic summary ban jayegi, ya aap upar **Generate / Refresh Summary** button daba kar abhi dekh sakte hain!"
            )


class SettingsDialog(QDialog):
    """Settings dialog for Gemini API key, 5-second interval, 10 PM trigger, and privacy."""

    def __init__(self, config: AppConfig, parent=None) -> None:
        super().__init__(parent)
        self._config = config
        self.setWindowTitle("AI Desktop Pet Settings")
        self.resize(500, 460)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)
        form = QFormLayout()

        self._api_key = QLineEdit(config.gemini_api_key)
        self._api_key.setEchoMode(QLineEdit.EchoMode.Password)
        self._api_key.setPlaceholderText("Leave empty to use GEMINI_API_KEY env var")
        form.addRow("Gemini API Key:", self._api_key)

        self._model_combo = QComboBox()
        self._model_combo.setEditable(True)
        self._model_combo.addItems(["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"])
        self._model_combo.setCurrentText(config.gemini_model)
        form.addRow("Vision & Summary Model:", self._model_combo)

        self._interval_spin = QSpinBox()
        self._interval_spin.setRange(3, 120)
        self._interval_spin.setSuffix(" sec")
        self._interval_spin.setValue(config.capture_interval_sec)
        form.addRow("Screenshot Interval:", self._interval_spin)

        time_row = QHBoxLayout()
        self._hour_spin = QSpinBox()
        self._hour_spin.setRange(0, 23)
        self._hour_spin.setValue(config.summary_hour)
        self._min_spin = QSpinBox()
        self._min_spin.setRange(0, 59)
        self._min_spin.setValue(config.summary_minute)
        time_row.addWidget(self._hour_spin)
        time_row.addWidget(QLabel(":"))
        time_row.addWidget(self._min_spin)
        time_row.addStretch(1)
        form.addRow("Daily Summary Time (24h):", time_row)

        self._dedup_check = QCheckBox(
            "Skip redundant Gemini calls when screen hasn't changed (saves API cost)"
        )
        self._dedup_check.setChecked(config.deduplicate_unchanged)
        form.addRow("Smart Deduplication:", self._dedup_check)

        self._lang_combo = QComboBox()
        self._lang_combo.addItems(["hinglish", "english"])
        self._lang_combo.setCurrentText(config.summary_language)
        form.addRow("Summary Language:", self._lang_combo)

        self._pet_combo = QComboBox()
        unlocked = list(dict.fromkeys([*FREE_STARTER_PETS, *(config.unlocked_pets or [])]))
        self._pet_combo.addItems(unlocked)
        self._pet_combo.setCurrentText(config.pet_character)
        form.addRow("Pet Character:", self._pet_combo)

        account_row = QHBoxLayout()
        self._account_label = QLabel(self._format_account_status())
        self._account_label.setStyleSheet("color: #b7c4e6; font-size: 12px;")
        self._sync_btn = QPushButton("Sign In / Sync Pets")
        self._sync_btn.clicked.connect(self._open_account_sync)
        self._store_btn = QPushButton("Pet Store")
        self._store_btn.clicked.connect(self._open_pet_store)
        account_row.addWidget(self._account_label, 1)
        account_row.addWidget(self._sync_btn)
        account_row.addWidget(self._store_btn)
        form.addRow("FoxDesk Account:", account_row)

        self._privacy_edit = QLineEdit(", ".join(config.privacy_keywords))
        form.addRow("Privacy Skip Keywords:", self._privacy_edit)

        self._autostart_check = QCheckBox("Launch automatically when Windows starts")
        self._autostart_check.setChecked(is_autostart_enabled())
        form.addRow("Windows Auto-Start:", self._autostart_check)

        self._vault_edit = QLineEdit(config.screenshot_dir)
        self._vault_edit.setReadOnly(True)
        form.addRow("Screenshot Vault (Locked):", self._vault_edit)

        self._auto_del_check = QCheckBox(
            "Delete day's screenshots in this vault automatically after final summary"
        )
        self._auto_del_check.setChecked(config.auto_delete_after_summary)
        form.addRow("Post-Summary Cleanup:", self._auto_del_check)

        nudge_row = QHBoxLayout()
        self._nudge_check = QCheckBox("Nudge if distracted for")
        self._nudge_check.setChecked(config.focus_nudge_enabled)
        self._nudge_spin = QSpinBox()
        self._nudge_spin.setRange(1, 120)
        self._nudge_spin.setSuffix(" min")
        self._nudge_spin.setValue(config.focus_nudge_minutes)
        nudge_row.addWidget(self._nudge_check)
        nudge_row.addWidget(self._nudge_spin)
        nudge_row.addStretch(1)
        form.addRow("Smart Focus Nudge:", nudge_row)

        break_row = QHBoxLayout()
        self._break_check = QCheckBox("Eye-rest & water reminder every")
        self._break_check.setChecked(config.break_reminder_enabled)
        self._break_spin = QSpinBox()
        self._break_spin.setRange(10, 180)
        self._break_spin.setSuffix(" min")
        self._break_spin.setValue(config.break_reminder_minutes)
        break_row.addWidget(self._break_check)
        break_row.addWidget(self._break_spin)
        break_row.addStretch(1)
        form.addRow("Break Timer:", break_row)

        self._goals_check = QCheckBox("Ask for my 3 daily goals on startup")
        self._goals_check.setChecked(config.prompt_morning_goals)
        form.addRow("Morning Goals:", self._goals_check)

        voice_row = QHBoxLayout()
        self._voice_check = QCheckBox("Speak 10 PM summary aloud")
        self._voice_check.setChecked(config.voice_summary_enabled)
        self._voice_combo = QComboBox()
        self._voice_combo.addItems(
            [
                "en-IN-NeerjaExpressiveNeural",
                "en-IN-PrabhatNeural",
                "hi-IN-SwaraNeural",
                "hi-IN-MadhurNeural",
            ]
        )
        self._voice_combo.setCurrentText(config.voice_name)
        voice_row.addWidget(self._voice_check)
        voice_row.addWidget(self._voice_combo, stretch=1)
        form.addRow("Voice Summary:", voice_row)

        sleep_row = QHBoxLayout()
        self._sleep_check = QCheckBox("Late-night Sleep Guard after")
        self._sleep_check.setChecked(config.sleep_guard_enabled)
        self._sleep_hour_spin = QSpinBox()
        self._sleep_hour_spin.setRange(0, 23)
        self._sleep_hour_spin.setValue(config.sleep_guard_hour)
        self._sleep_min_spin = QSpinBox()
        self._sleep_min_spin.setRange(0, 59)
        self._sleep_min_spin.setValue(config.sleep_guard_minute)
        sleep_row.addWidget(self._sleep_check)
        sleep_row.addWidget(self._sleep_hour_spin)
        sleep_row.addWidget(QLabel(":"))
        sleep_row.addWidget(self._sleep_min_spin)
        sleep_row.addStretch(1)
        form.addRow("Sleep Guard (24h):", sleep_row)

        layout.addLayout(form)

        note = QLabel(
            f"Security: Screenshots are recorded only inside {config.screenshot_dir} and delete permission is strictly restricted to that single folder."
        )
        note.setWordWrap(True)
        note.setStyleSheet("color: #93a3cc; font-size: 11px;")
        layout.addWidget(note)

        btn_row = QHBoxLayout()
        btn_row.addStretch(1)
        cancel_btn = QPushButton("Cancel")
        cancel_btn.setObjectName("secondary")
        cancel_btn.clicked.connect(self.reject)
        save_btn = QPushButton("Save Settings")
        save_btn.clicked.connect(self._accept_and_apply)
        btn_row.addWidget(cancel_btn)
        btn_row.addWidget(save_btn)
        layout.addLayout(btn_row)

    def _format_account_status(self) -> str:
        if self._config.foxdesk_email:
            vip = " · VIP" if self._config.vip_active else ""
            count = len(self._config.unlocked_pets or FREE_STARTER_PETS)
            return f"{self._config.foxdesk_email}{vip} ({count} pets)"
        return "Not signed in (3 free pets)"

    def _open_pet_store(self) -> None:
        import webbrowser

        webbrowser.open(f"{self._config.foxdesk_api_base.rstrip('/')}/#store")

    def _open_account_sync(self) -> None:
        if self._config.foxdesk_access_token:
            res = sync_unlocked_pets(
                self._config.foxdesk_access_token,
                self._config.foxdesk_api_base,
            )
            if res.ok and res.unlocked_pet_ids:
                self._config.unlocked_pets = res.unlocked_pet_ids
                self._config.vip_active = res.vip_active
                if res.email:
                    self._config.foxdesk_email = res.email
                self._refresh_pet_combo()
                self._account_label.setText(self._format_account_status())
                QMessageBox.information(
                    self,
                    "Pets Synced",
                    f"Synced {len(res.unlocked_pet_ids)} unlocked pets from FoxDesk AI!",
                )
                return

        dlg = FoxDeskLoginDialog(self._config, self)
        if dlg.exec() == QDialog.DialogCode.Accepted:
            self._refresh_pet_combo()
            self._account_label.setText(self._format_account_status())

    def _refresh_pet_combo(self) -> None:
        current = self._pet_combo.currentText()
        unlocked = list(dict.fromkeys([*FREE_STARTER_PETS, *(self._config.unlocked_pets or [])]))
        self._pet_combo.clear()
        self._pet_combo.addItems(unlocked)
        if current in unlocked:
            self._pet_combo.setCurrentText(current)

    def _accept_and_apply(self) -> None:
        model_name = self._model_combo.currentText().strip() or "gemini-3.6-flash"
        self._config.gemini_api_key = self._api_key.text().strip()
        self._config.gemini_model = model_name
        self._config.summary_model = model_name
        self._config.capture_interval_sec = self._interval_spin.value()
        self._config.summary_hour = self._hour_spin.value()
        self._config.summary_minute = self._min_spin.value()
        self._config.deduplicate_unchanged = self._dedup_check.isChecked()
        self._config.summary_language = self._lang_combo.currentText()
        self._config.pet_character = self._pet_combo.currentText()
        self._config.privacy_keywords = [
            kw.strip() for kw in self._privacy_edit.text().split(",") if kw.strip()
        ]
        self._config.auto_delete_after_summary = self._auto_del_check.isChecked()
        self._config.focus_nudge_enabled = self._nudge_check.isChecked()
        self._config.focus_nudge_minutes = self._nudge_spin.value()
        self._config.break_reminder_enabled = self._break_check.isChecked()
        self._config.break_reminder_minutes = self._break_spin.value()
        self._config.prompt_morning_goals = self._goals_check.isChecked()
        self._config.voice_summary_enabled = self._voice_check.isChecked()
        self._config.voice_name = self._voice_combo.currentText()
        self._config.sleep_guard_enabled = self._sleep_check.isChecked()
        self._config.sleep_guard_hour = self._sleep_hour_spin.value()
        self._config.sleep_guard_minute = self._sleep_min_spin.value()
        set_autostart_enabled(self._autostart_check.isChecked())
        if not self._config.resolve_api_key():
            QMessageBox.warning(
                self,
                "API Key Needed",
                "No Gemini API key found in Settings or GEMINI_API_KEY environment variable.",
            )
        self.accept()


class WelcomeSetupDialog(QDialog):
    """First-run onboarding wizard for fresh laptops (Gemini key, pet choice, auto-start)."""

    def __init__(self, config: AppConfig, parent=None) -> None:
        super().__init__(parent)
        self._config = config
        self.setWindowTitle("Welcome to AI Desktop Pet")
        self.resize(480, 380)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)

        heading = QLabel("🦊 Welcome! Set Up Your AI Desktop Pet")
        heading.setStyleSheet("font-size: 16px; font-weight: bold; color: #f3f6ff;")
        layout.addWidget(heading)

        guide = QLabel(
            'Get a free Gemini API key from <a href="https://aistudio.google.com/apikey" '
            'style="color:#7da0ff;">Google AI Studio</a> and paste it below:'
        )
        guide.setOpenExternalLinks(True)
        guide.setWordWrap(True)
        layout.addWidget(guide)

        form = QFormLayout()
        self._api_key = QLineEdit(config.gemini_api_key)
        self._api_key.setEchoMode(QLineEdit.EchoMode.Password)
        self._api_key.setPlaceholderText("Paste your Gemini API key here...")
        form.addRow("Gemini API Key:", self._api_key)

        self._pet_combo = QComboBox()
        self._pet_combo.addItem("🦊 3D Cartoon Fox", "fox")
        self._pet_combo.addItem("🐱 3D Cartoon Cat", "cat")
        self._pet_combo.addItem("🦉 AI Owl-Bot", "bot")
        idx = self._pet_combo.findData(config.pet_character)
        if idx >= 0:
            self._pet_combo.setCurrentIndex(idx)
        form.addRow("Choose Your Pet:", self._pet_combo)

        self._lang_combo = QComboBox()
        self._lang_combo.addItems(["hinglish", "english"])
        self._lang_combo.setCurrentText(config.summary_language)
        form.addRow("Summary Language:", self._lang_combo)

        time_row = QHBoxLayout()
        self._hour_spin = QSpinBox()
        self._hour_spin.setRange(0, 23)
        self._hour_spin.setValue(config.summary_hour)
        self._min_spin = QSpinBox()
        self._min_spin.setRange(0, 59)
        self._min_spin.setValue(config.summary_minute)
        time_row.addWidget(self._hour_spin)
        time_row.addWidget(QLabel(":"))
        time_row.addWidget(self._min_spin)
        time_row.addStretch(1)
        form.addRow("Daily Summary Time:", time_row)

        self._autostart_check = QCheckBox("Launch automatically when Windows starts")
        self._autostart_check.setChecked(True)
        form.addRow("Auto-Start:", self._autostart_check)

        layout.addLayout(form)

        vault_info = QLabel(f"Screenshots folder: {config.screenshot_dir} (auto-cleaned after summary)")
        vault_info.setWordWrap(True)
        vault_info.setStyleSheet("color: #93a3cc; font-size: 11px;")
        layout.addWidget(vault_info)

        btn_row = QHBoxLayout()
        btn_row.addStretch(1)
        later_btn = QPushButton("Later")
        later_btn.setObjectName("secondary")
        later_btn.clicked.connect(self.reject)
        start_btn = QPushButton("🚀 Start My AI Pet")
        start_btn.clicked.connect(self._on_start)
        btn_row.addWidget(later_btn)
        btn_row.addWidget(start_btn)
        layout.addLayout(btn_row)

    def _on_start(self) -> None:
        key = self._api_key.text().strip()
        if not key and not self._config.resolve_api_key():
            QMessageBox.warning(
                self,
                "API Key Required",
                "Please paste a Gemini API key from Google AI Studio to enable AI tracking.",
            )
            return
        if key:
            self._config.gemini_api_key = key
        self._config.pet_character = str(self._pet_combo.currentData() or "fox")
        self._config.summary_language = self._lang_combo.currentText()
        self._config.summary_hour = self._hour_spin.value()
        self._config.summary_minute = self._min_spin.value()
        set_autostart_enabled(self._autostart_check.isChecked())
        self.accept()


class FoxDeskLoginDialog(QDialog):
    """Sign in via Email+Password, Desktop Sync Token (from /profile), or Email OTP."""

    def __init__(self, config: AppConfig, parent=None) -> None:
        super().__init__(parent)
        self._config = config
        self.setWindowTitle("FoxPet AI Account Sign In")
        self.resize(450, 300)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)
        layout.setContentsMargins(18, 18, 18, 18)
        layout.setSpacing(10)

        info = QLabel(
            "Option 1 (Fastest for Google users): Open foxdesk-ai.vercel.app/profile, "
            "click 'Copy Desktop Sync Token' and paste it below.\n"
            "Option 2: Sign in with your FoxPet AI Email + Password."
        )
        info.setWordWrap(True)
        info.setStyleSheet("color: #b7c4e6; font-size: 12px;")
        layout.addWidget(info)

        form = QFormLayout()
        self._token_edit = QLineEdit()
        self._token_edit.setPlaceholderText("Paste Desktop Sync Token from /profile (recommended)")
        form.addRow("Sync Token:", self._token_edit)

        self._email_edit = QLineEdit(config.foxdesk_email)
        self._email_edit.setPlaceholderText("you@example.com")
        form.addRow("Email:", self._email_edit)

        self._password_edit = QLineEdit()
        self._password_edit.setEchoMode(QLineEdit.EchoMode.Password)
        self._password_edit.setPlaceholderText("Password (or leave blank if using Sync Token)")
        form.addRow("Password:", self._password_edit)

        otp_row = QHBoxLayout()
        self._otp_edit = QLineEdit()
        self._otp_edit.setPlaceholderText("Optional 6-digit OTP")
        send_btn = QPushButton("Send OTP")
        send_btn.clicked.connect(self._on_send_code)
        otp_row.addWidget(self._otp_edit, 1)
        otp_row.addWidget(send_btn)
        form.addRow("Email OTP:", otp_row)
        layout.addLayout(form)

        self._status_lbl = QLabel("")
        self._status_lbl.setWordWrap(True)
        self._status_lbl.setStyleSheet("color: #86efac; font-size: 12px;")
        layout.addWidget(self._status_lbl)

        btn_row = QHBoxLayout()
        btn_row.addStretch(1)
        cancel_btn = QPushButton("Cancel")
        cancel_btn.clicked.connect(self.reject)
        verify_btn = QPushButton("Connect && Sync Pets")
        verify_btn.clicked.connect(self._on_verify)
        btn_row.addWidget(cancel_btn)
        btn_row.addWidget(verify_btn)
        layout.addLayout(btn_row)

    def _on_send_code(self) -> None:
        ok, msg = send_email_otp(self._email_edit.text())
        self._status_lbl.setStyleSheet(
            f"color: {'#86efac' if ok else '#fca5a5'}; font-size: 12px;"
        )
        self._status_lbl.setText(msg)

    def _on_verify(self) -> None:
        direct_token = self._token_edit.text().strip()
        email = self._email_edit.text().strip()
        password = self._password_edit.text()
        code = self._otp_edit.text().strip()

        if direct_token:
            token = direct_token
        elif password:
            ok, token, err = sign_in_with_password(email, password)
            if not ok:
                self._status_lbl.setStyleSheet("color: #fca5a5; font-size: 12px;")
                self._status_lbl.setText(err)
                return
        else:
            ok, token, err = verify_email_otp(email, code)
            if not ok:
                self._status_lbl.setStyleSheet("color: #fca5a5; font-size: 12px;")
                self._status_lbl.setText(err)
                return

        res = sync_unlocked_pets(token, self._config.foxdesk_api_base)
        if not res.ok:
            self._status_lbl.setStyleSheet("color: #fca5a5; font-size: 12px;")
            self._status_lbl.setText(res.error or "Could not sync pets.")
            return

        self._config.foxdesk_email = res.email or email
        self._config.foxdesk_access_token = token
        self._config.unlocked_pets = res.unlocked_pet_ids or list(FREE_STARTER_PETS)
        self._config.vip_active = res.vip_active
        if res.active_pet_id and res.active_pet_id in self._config.unlocked_pets:
            self._config.pet_character = res.active_pet_id
        self.accept()
