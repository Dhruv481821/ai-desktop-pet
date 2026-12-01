"""Buddy / Couple Accountability Mode dialog (shares only Focus Score & Streak)."""

from __future__ import annotations

from typing import Callable

from PyQt6.QtWidgets import (
    QApplication,
    QDialog,
    QFileDialog,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QVBoxLayout,
)

from .buddy_sync import (
    BuddyStats,
    build_my_buddy_stats,
    decode_buddy_card,
    encode_buddy_card,
    sync_with_shared_folder,
)
from .config import AppConfig, save_config
from .storage import ActivityStorage
from .ui_dialogs import DARK_DIALOG_QSS


def _render_card_text(card: BuddyStats) -> str:
    return (
        f"👤 {card.user_name}  ({card.date_str})\n"
        f"⏱ Tracked: {card.total_minutes}m   |   ✅ Productive: {card.productive_minutes}m ({card.productive_percent}%)\n"
        f"🎯 Avg Focus: {card.avg_focus_score}/10   |   📋 Goals: {card.goals_count}\n"
        f"Updated: {card.updated_at.split('T')[-1]}"
    )


class BuddyAccountabilityDialog(QDialog):
    """Side-by-side accountability view for you and your partner (zero screenshots shared)."""

    def __init__(
        self,
        config_getter: Callable[[], AppConfig],
        storage: ActivityStorage,
        parent=None,
    ) -> None:
        super().__init__(parent)
        self._get_config = config_getter
        self._storage = storage

        self.setWindowTitle("💞 Buddy / Couple Accountability Mode")
        self.resize(620, 460)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)

        privacy_lbl = QLabel(
            "Privacy Safe: Sirf Productive %, Focus Score aur Goals count share hota hai — koi screenshot ya app history nahi."
        )
        privacy_lbl.setWordWrap(True)
        privacy_lbl.setStyleSheet("color: #9ba8d0; font-size: 12px;")
        layout.addWidget(privacy_lbl)

        name_row = QHBoxLayout()
        name_row.addWidget(QLabel("My Display Name:"))
        self._name_edit = QLineEdit(self._get_config().buddy_name)
        name_row.addWidget(self._name_edit, stretch=1)
        save_name_btn = QPushButton("Save")
        save_name_btn.setObjectName("secondary")
        save_name_btn.clicked.connect(self._save_settings)
        name_row.addWidget(save_name_btn)
        layout.addLayout(name_row)

        cards_row = QHBoxLayout()
        self._my_lbl = self._make_card_box("My Today's Stats", cards_row)
        self._partner_lbl = self._make_card_box("Partner's Stats", cards_row)
        self._partner_lbl.setText("No partner card loaded yet.\nPaste a PETBUDDY code or sync via shared folder!")
        layout.addLayout(cards_row)

        # Quick Copy/Paste Code row
        code_row = QHBoxLayout()
        copy_btn = QPushButton("📋 Copy My Buddy Code")
        copy_btn.clicked.connect(self._copy_my_code)
        paste_btn = QPushButton("📥 Paste Partner's Code")
        paste_btn.setObjectName("secondary")
        paste_btn.clicked.connect(self._paste_partner_code)
        code_row.addWidget(copy_btn)
        code_row.addWidget(paste_btn)
        layout.addLayout(code_row)

        self._paste_input = QLineEdit()
        self._paste_input.setPlaceholderText("Paste partner's PETBUDDY:... code here and click 'Paste Partner's Code'")
        layout.addWidget(self._paste_input)

        # Shared Cloud Folder (OneDrive / Google Drive) Auto-Sync row
        folder_row = QHBoxLayout()
        folder_row.addWidget(QLabel("Shared Folder:"))
        self._folder_edit = QLineEdit(self._get_config().buddy_sync_folder)
        self._folder_edit.setPlaceholderText("Optional OneDrive / Google Drive shared folder path...")
        folder_row.addWidget(self._folder_edit, stretch=1)
        browse_btn = QPushButton("Browse")
        browse_btn.setObjectName("secondary")
        browse_btn.clicked.connect(self._browse_folder)
        sync_btn = QPushButton("🔄 Sync Now")
        sync_btn.clicked.connect(self.refresh_and_sync)
        folder_row.addWidget(browse_btn)
        folder_row.addWidget(sync_btn)
        layout.addLayout(folder_row)

        self.refresh_and_sync()

    def _make_card_box(self, title: str, parent_layout: QHBoxLayout) -> QLabel:
        frame = QFrame()
        frame.setStyleSheet(
            "QFrame { background-color: #181e2e; border: 1px solid #2e3854; border-radius: 10px; padding: 10px; }"
        )
        fl = QVBoxLayout(frame)
        hdr = QLabel(title)
        hdr.setStyleSheet("color: #7da0ff; font-weight: bold; font-size: 13px; border: none;")
        body = QLabel("-")
        body.setWordWrap(True)
        body.setStyleSheet("color: #eef2ff; font-size: 12px; border: none;")
        fl.addWidget(hdr)
        fl.addWidget(body, stretch=1)
        parent_layout.addWidget(frame, stretch=1)
        return body

    def _save_settings(self) -> None:
        cfg = self._get_config()
        cfg.buddy_name = self._name_edit.text().strip() or "Me"
        cfg.buddy_sync_folder = self._folder_edit.text().strip()
        save_config(cfg)
        self.refresh_and_sync()

    def _browse_folder(self) -> None:
        chosen = QFileDialog.getExistingDirectory(self, "Select Shared Buddy Folder")
        if chosen:
            self._folder_edit.setText(chosen)
            self._save_settings()

    def _copy_my_code(self) -> None:
        cfg = self._get_config()
        card = build_my_buddy_stats(self._storage, cfg.buddy_name)
        token = encode_buddy_card(card)
        cb = QApplication.clipboard()
        if cb:
            cb.setText(token)
        QMessageBox.information(
            self,
            "Buddy Code Copied",
            "Aapka PETBUDDY code clipboard par copy ho gaya hai — WhatsApp/Telegram par bhej dein!",
        )

    def _paste_partner_code(self) -> None:
        raw = self._paste_input.text().strip()
        if not raw:
            cb = QApplication.clipboard()
            raw = cb.text().strip() if cb else ""
        try:
            partner = decode_buddy_card(raw)
            self._partner_lbl.setText(_render_card_text(partner))
            self._paste_input.clear()
        except Exception as exc:
            QMessageBox.warning(self, "Invalid Code", str(exc))

    def refresh_and_sync(self) -> None:
        cfg = self._get_config()
        my_card = build_my_buddy_stats(self._storage, cfg.buddy_name)
        self._my_lbl.setText(_render_card_text(my_card))

        folder = self._folder_edit.text().strip() or cfg.buddy_sync_folder.strip()
        if folder:
            try:
                partners = sync_with_shared_folder(folder, my_card)
                if partners:
                    self._partner_lbl.setText("\n\n".join(_render_card_text(p) for p in partners))
            except Exception as exc:
                self._partner_lbl.setText(f"Folder sync error: {exc}")
