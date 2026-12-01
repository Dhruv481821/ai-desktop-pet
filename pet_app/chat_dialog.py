"""Interactive 'Ask Pet' quick chat dialog using today's memory and optional live screen."""

from __future__ import annotations

import threading
from datetime import datetime
from typing import Callable

from PyQt6.QtCore import Qt, pyqtSignal
from PyQt6.QtWidgets import (
    QCheckBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QTextBrowser,
    QVBoxLayout,
)

from .config import AppConfig
from .gemini_client import GeminiClient
from .storage import ActivityStorage
from .tracker import ScreenUnavailableError, capture_primary_screen, encode_screenshot_jpeg
from .ui_dialogs import DARK_DIALOG_QSS
from .window_info import get_foreground_window_info, is_privacy_blocked


class AskPetDialog(QDialog):
    """Floating chat window to ask the pet about today's timeline or current screen."""

    _reply_ready = pyqtSignal(str)
    _reply_failed = pyqtSignal(str)

    def __init__(
        self,
        config_getter: Callable[[], AppConfig],
        storage: ActivityStorage,
        client_factory: Callable[[str], GeminiClient] = GeminiClient,
        parent=None,
    ) -> None:
        super().__init__(parent)
        self._get_config = config_getter
        self._storage = storage
        self._client_factory = client_factory
        self._history_html: list[str] = []

        self.setWindowTitle("💬 Ask AI Pet")
        self.resize(540, 500)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)

        top_lbl = QLabel("Apne pet se kuch bhi pucho — aaj ke logs ya current screen ke baare me!")
        top_lbl.setStyleSheet("color: #9ba8d0; font-size: 12px;")
        layout.addWidget(top_lbl)

        # Quick-ask chips
        chips_row = QHBoxLayout()
        for q_text in (
            "Aaj maine kya-kya kiya?",
            "Mera focus score kaisa hai?",
            "Meri screen par kya hai?",
        ):
            btn = QPushButton(q_text)
            btn.setObjectName("secondary")
            btn.setStyleSheet("padding: 4px 10px; font-size: 11px;")
            btn.clicked.connect(lambda _c=False, q=q_text: self._send_question(q))
            chips_row.addWidget(btn)
        layout.addLayout(chips_row)

        self._chat_view = QTextBrowser()
        self._chat_view.setOpenExternalLinks(True)
        layout.addWidget(self._chat_view, stretch=1)

        self._include_screen = QCheckBox("Include live screen (auto-skips privacy windows)")
        self._include_screen.setChecked(True)
        layout.addWidget(self._include_screen)

        input_row = QHBoxLayout()
        self._input = QLineEdit()
        self._input.setPlaceholderText("e.g. Aaj 3 PM par main kya kar raha tha? / Is error ko samjhao...")
        self._input.returnPressed.connect(self._on_send_clicked)
        input_row.addWidget(self._input, stretch=1)

        self._send_btn = QPushButton("Ask")
        self._send_btn.clicked.connect(self._on_send_clicked)
        input_row.addWidget(self._send_btn)
        layout.addLayout(input_row)

        self._reply_ready.connect(self._on_reply)
        self._reply_failed.connect(self._on_error)

    def _append_message(self, sender: str, text: str, color: str) -> None:
        safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br>")
        self._history_html.append(
            f'<div style="margin-bottom:10px;"><b style="color:{color};">{sender}:</b><br>{safe}</div>'
        )
        self._chat_view.setHtml("".join(self._history_html))
        sb = self._chat_view.verticalScrollBar()
        if sb:
            sb.setValue(sb.maximum())

    def _on_send_clicked(self) -> None:
        q = self._input.text().strip()
        if not q:
            return
        self._input.clear()
        self._send_question(q)

    def _send_question(self, question: str) -> None:
        self._append_message("You", question, "#7da0ff")
        self._send_btn.setEnabled(False)
        self._send_btn.setText("Thinking...")

        include_screen = self._include_screen.isChecked()
        thread = threading.Thread(
            target=self._worker,
            args=(question, include_screen),
            name="AskPetWorker",
            daemon=True,
        )
        thread.start()

    def _worker(self, question: str, include_screen: bool) -> None:
        img_bytes: bytes | None = None
        try:
            cfg = self._get_config()
            api_key = cfg.resolve_api_key()
            if not api_key:
                raise ValueError("Gemini API key is missing. Open Settings to add it.")

            if include_screen:
                win = get_foreground_window_info()
                if not is_privacy_blocked(win.title, win.process_name, cfg.privacy_keywords):
                    try:
                        img = capture_primary_screen()
                        img_bytes = encode_screenshot_jpeg(img, max_width=960, quality=65)
                        img.close()
                    except ScreenUnavailableError:
                        img_bytes = None

            today = datetime.now().strftime("%Y-%m-%d")
            activities = self._storage.get_day_activities(today)
            stats = self._storage.get_day_stats(today)
            goals = self._storage.get_daily_goals(today)

            client = self._client_factory(api_key)
            answer = client.ask_pet(
                question=question,
                activities=activities,
                stats=stats,
                goals=goals,
                image_bytes=img_bytes,
                language=cfg.summary_language,
                model=cfg.gemini_model,
            )
            self._reply_ready.emit(answer or "Hmm, mujhe koi jawab nahi mila.")
        except Exception as exc:
            self._reply_failed.emit(str(exc))
        finally:
            del img_bytes

    def _on_reply(self, answer: str) -> None:
        self._append_message("AI Pet", answer, "#48e08a")
        self._send_btn.setEnabled(True)
        self._send_btn.setText("Ask")

    def _on_error(self, err: str) -> None:
        self._append_message("Error", err, "#ff6b6b")
        self._send_btn.setEnabled(True)
        self._send_btn.setText("Ask")
