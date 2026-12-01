"""Morning Goals Check-in and Visual Weekly/Hourly Analytics Dashboard."""

from __future__ import annotations

from datetime import datetime

from PyQt6.QtCore import QRectF, Qt
from PyQt6.QtGui import QColor, QFont, QPainter, QPen
from PyQt6.QtWidgets import (
    QComboBox,
    QDialog,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from .storage import ActivityStorage
from .ui_dialogs import DARK_DIALOG_QSS, _format_dur


class MorningGoalsDialog(QDialog):
    """Quick morning prompt to set today's 3 focus targets."""

    def __init__(self, storage: ActivityStorage, date_str: str | None = None, parent=None) -> None:
        super().__init__(parent)
        self._storage = storage
        self._date_str = date_str or datetime.now().strftime("%Y-%m-%d")
        self.setWindowTitle("Aaj Ke Focus Goals")
        self.resize(460, 290)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)
        title = QLabel(f"🎯 Aaj ke 3 main goals kya hain? ({self._date_str})")
        title.setStyleSheet("font-size: 15px; font-weight: bold; color: #f3f6ff;")
        layout.addWidget(title)

        sub = QLabel(
            "Raat 10:00 PM summary me main bataunga ki aapne in goals par kitna kaam kiya!"
        )
        sub.setWordWrap(True)
        sub.setStyleSheet("color: #9ba8d0; font-size: 12px;")
        layout.addWidget(sub)

        existing = self._storage.get_daily_goals(self._date_str)
        placeholders = [
            "e.g. Finish Python backend APIs",
            "e.g. 2 hours DSA / System Design practice",
            "e.g. Zero Instagram / Reels during work hours",
        ]
        self._edits: list[QLineEdit] = []
        for idx in range(3):
            edit = QLineEdit()
            edit.setPlaceholderText(placeholders[idx])
            if idx < len(existing):
                edit.setText(existing[idx])
            self._edits.append(edit)
            layout.addWidget(edit)

        btn_row = QHBoxLayout()
        skip_btn = QPushButton("Skip Today")
        skip_btn.setObjectName("secondary")
        skip_btn.clicked.connect(self._on_skip)
        save_btn = QPushButton("Save Goals")
        save_btn.clicked.connect(self._on_save)
        btn_row.addStretch(1)
        btn_row.addWidget(skip_btn)
        btn_row.addWidget(save_btn)
        layout.addLayout(btn_row)

    def _on_skip(self) -> None:
        if not self._storage.has_daily_goals_entry(self._date_str):
            self._storage.save_daily_goals(self._date_str, [])
        self.reject()

    def _on_save(self) -> None:
        goals = [e.text().strip() for e in self._edits if e.text().strip()]
        self._storage.save_daily_goals(self._date_str, goals)
        self.accept()


class HourlyFocusChartWidget(QWidget):
    """24-hour stacked bar chart showing productive vs distraction minutes per hour."""

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self._hours: list[dict[str, int]] = []
        self.setMinimumHeight(165)

    def set_data(self, hours: list[dict[str, int]]) -> None:
        self._hours = hours
        self.update()

    def paintEvent(self, event) -> None:  # type: ignore[override]
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        w = self.width()
        h = self.height()

        painter.setPen(QPen(QColor(46, 56, 84), 1))
        painter.setBrush(QColor(24, 30, 46))
        painter.drawRoundedRect(QRectF(0, 0, w - 1, h - 1), 10, 10)

        painter.setPen(QColor(215, 224, 250))
        painter.setFont(QFont("Segoe UI", 9, QFont.Weight.Bold))
        painter.drawText(14, 22, "Hourly Focus Breakdown (Green = Productive, Coral = Distraction)")

        if not self._hours:
            return

        left, right, top, bottom = 16.0, 16.0, 34.0, 24.0
        chart_w = max(10.0, w - left - right)
        chart_h = max(10.0, h - top - bottom)
        slot_w = chart_w / 24.0
        bar_w = max(4.0, slot_w - 4.0)
        max_sec = max([b["total_sec"] for b in self._hours] + [3600])

        for idx, b in enumerate(self._hours):
            bx = left + idx * slot_w + (slot_w - bar_w) / 2.0
            prod_h = (b["productive_sec"] / max_sec) * chart_h
            dist_h = (b["distraction_sec"] / max_sec) * chart_h

            # Faint empty slot
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(34, 42, 64))
            painter.drawRoundedRect(QRectF(bx, top, bar_w, chart_h), 3, 3)

            base_y = top + chart_h
            if prod_h > 0.5:
                painter.setBrush(QColor(72, 212, 138))
                painter.drawRoundedRect(QRectF(bx, base_y - prod_h, bar_w, prod_h), 3, 3)
            if dist_h > 0.5:
                painter.setBrush(QColor(245, 108, 108))
                painter.drawRoundedRect(
                    QRectF(bx, base_y - prod_h - dist_h, bar_w, dist_h), 3, 3
                )

            if idx in (0, 6, 12, 18, 23):
                painter.setPen(QColor(145, 160, 200))
                painter.setFont(QFont("Segoe UI", 8))
                painter.drawText(
                    QRectF(bx - 10, base_y + 4, bar_w + 20, 16),
                    Qt.AlignmentFlag.AlignCenter,
                    f"{idx}h",
                )


class CategoryBarsWidget(QWidget):
    """Horizontal category duration bars."""

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self._items: list[tuple[str, int]] = []
        self.setMinimumHeight(155)

    def set_data(self, by_category_sec: dict[str, int]) -> None:
        self._items = list(by_category_sec.items())[:6]
        self.update()

    def paintEvent(self, event) -> None:  # type: ignore[override]
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        w = self.width()
        h = self.height()

        painter.setPen(QPen(QColor(46, 56, 84), 1))
        painter.setBrush(QColor(24, 30, 46))
        painter.drawRoundedRect(QRectF(0, 0, w - 1, h - 1), 10, 10)

        painter.setPen(QColor(215, 224, 250))
        painter.setFont(QFont("Segoe UI", 9, QFont.Weight.Bold))
        painter.drawText(14, 22, "Top Categories")

        if not self._items:
            painter.setPen(QColor(145, 160, 200))
            painter.setFont(QFont("Segoe UI", 9))
            painter.drawText(QRectF(0, 30, w, h - 40), Qt.AlignmentFlag.AlignCenter, "No data yet")
            return

        palette = {
            "Coding": QColor(94, 145, 255),
            "Study": QColor(148, 118, 255),
            "Productivity": QColor(72, 212, 138),
            "Communication": QColor(76, 198, 224),
            "Browsing": QColor(245, 195, 78),
            "Entertainment": QColor(245, 108, 108),
        }
        max_sec = max(sec for _, sec in self._items) or 1
        y = 36.0
        for cat, sec in self._items:
            painter.setPen(QColor(225, 232, 252))
            painter.setFont(QFont("Segoe UI", 8))
            painter.drawText(14, int(y + 12), cat)
            painter.drawText(
                QRectF(w - 90, y, 76, 16),
                Qt.AlignmentFlag.AlignRight,
                _format_dur(sec),
            )
            bar_x = 112.0
            bar_max_w = max(40.0, w - bar_x - 86.0)
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(35, 43, 66))
            painter.drawRoundedRect(QRectF(bar_x, y + 3, bar_max_w, 10), 4, 4)

            fill_w = max(6.0, (sec / max_sec) * bar_max_w)
            painter.setBrush(palette.get(cat, QColor(110, 175, 255)))
            painter.drawRoundedRect(QRectF(bar_x, y + 3, fill_w, 10), 4, 4)
            y += 20.0


class WeeklyTrendChartWidget(QWidget):
    """7-day trend bar chart showing total vs productive time."""

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self._days: list[dict] = []
        self.setMinimumHeight(155)

    def set_data(self, days: list[dict]) -> None:
        self._days = days
        self.update()

    def paintEvent(self, event) -> None:  # type: ignore[override]
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        w = self.width()
        h = self.height()

        painter.setPen(QPen(QColor(46, 56, 84), 1))
        painter.setBrush(QColor(24, 30, 46))
        painter.drawRoundedRect(QRectF(0, 0, w - 1, h - 1), 10, 10)

        painter.setPen(QColor(215, 224, 250))
        painter.setFont(QFont("Segoe UI", 9, QFont.Weight.Bold))
        painter.drawText(14, 22, "Last 7 Days Trend (Blue = Total, Green = Productive)")

        if not self._days:
            return

        left, right, top, bottom = 18.0, 18.0, 34.0, 26.0
        chart_w = max(20.0, w - left - right)
        chart_h = max(20.0, h - top - bottom)
        slot_w = chart_w / max(1, len(self._days))
        bar_w = min(28.0, max(10.0, slot_w * 0.48))
        max_sec = max([d["total_sec"] for d in self._days] + [3600])

        for idx, d in enumerate(self._days):
            bx = left + idx * slot_w + (slot_w - bar_w) / 2.0
            base_y = top + chart_h
            tot_h = (d["total_sec"] / max_sec) * chart_h
            prod_h = (d["productive_sec"] / max_sec) * chart_h

            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(68, 105, 215, 160))
            if tot_h > 1:
                painter.drawRoundedRect(QRectF(bx, base_y - tot_h, bar_w, tot_h), 4, 4)
            painter.setBrush(QColor(72, 212, 138))
            if prod_h > 1:
                painter.drawRoundedRect(QRectF(bx, base_y - prod_h, bar_w, prod_h), 4, 4)

            label = d["date_str"][5:]
            painter.setPen(QColor(155, 170, 210))
            painter.setFont(QFont("Segoe UI", 8))
            painter.drawText(
                QRectF(bx - 14, base_y + 4, bar_w + 28, 16),
                Qt.AlignmentFlag.AlignCenter,
                label,
            )


class AnalyticsDashboardDialog(QDialog):
    """Visual Analytics Dashboard with KPI cards, hourly focus, categories, and 7-day trend."""

    def __init__(self, storage: ActivityStorage, parent=None) -> None:
        super().__init__(parent)
        self._storage = storage
        self.setWindowTitle("AI Pet — Visual Analytics Dashboard")
        self.resize(840, 610)
        self.setStyleSheet(DARK_DIALOG_QSS)

        layout = QVBoxLayout(self)

        top = QHBoxLayout()
        top.addWidget(QLabel("Date:"))
        self._date_combo = QComboBox()
        self._date_combo.currentTextChanged.connect(self.refresh)
        top.addWidget(self._date_combo)
        top.addStretch(1)

        refresh_btn = QPushButton("↻ Refresh")
        refresh_btn.setObjectName("secondary")
        refresh_btn.clicked.connect(self.reload_dates)
        top.addWidget(refresh_btn)
        layout.addLayout(top)

        cards_row = QHBoxLayout()
        self._card_labels: list[QLabel] = []
        for title_text in ("Tracked Time", "Productive %", "Avg Focus", "Morning Goals"):
            frame = QFrame()
            frame.setStyleSheet(
                "QFrame { background-color: #181e2e; border: 1px solid #2e3854; border-radius: 10px; padding: 8px; }"
            )
            fl = QVBoxLayout(frame)
            t_lbl = QLabel(title_text)
            t_lbl.setStyleSheet("color: #93a3cc; font-size: 11px; border: none;")
            v_lbl = QLabel("-")
            v_lbl.setStyleSheet("color: #f3f6ff; font-size: 18px; font-weight: bold; border: none;")
            fl.addWidget(t_lbl)
            fl.addWidget(v_lbl)
            self._card_labels.append(v_lbl)
            cards_row.addWidget(frame)
        layout.addLayout(cards_row)

        self._hourly_chart = HourlyFocusChartWidget()
        layout.addWidget(self._hourly_chart)

        bottom_row = QHBoxLayout()
        self._cat_bars = CategoryBarsWidget()
        self._weekly_chart = WeeklyTrendChartWidget()
        bottom_row.addWidget(self._cat_bars, stretch=1)
        bottom_row.addWidget(self._weekly_chart, stretch=1)
        layout.addLayout(bottom_row)

        self.reload_dates()

    def reload_dates(self) -> None:
        today = datetime.now().strftime("%Y-%m-%d")
        dates = self._storage.list_summary_dates()
        if today not in dates:
            dates.insert(0, today)
        cur = self._date_combo.currentText() or today
        self._date_combo.blockSignals(True)
        self._date_combo.clear()
        self._date_combo.addItems(dates)
        idx = self._date_combo.findText(cur)
        self._date_combo.setCurrentIndex(idx if idx >= 0 else 0)
        self._date_combo.blockSignals(False)
        self.refresh(self._date_combo.currentText())

    def refresh(self, date_str: str | None = None) -> None:
        target = date_str or self._date_combo.currentText() or datetime.now().strftime("%Y-%m-%d")
        stats = self._storage.get_day_stats(target)
        goals = self._storage.get_daily_goals(target)
        total = stats["total_sec"]
        prod_pct = round((stats["productive_sec"] / total) * 100) if total > 0 else 0

        self._card_labels[0].setText(_format_dur(total))
        self._card_labels[1].setText(f"{prod_pct}%")
        self._card_labels[2].setText(f"{stats['avg_focus_score']}/10")
        self._card_labels[3].setText(f"{len(goals)} set" if goals else "None")

        self._hourly_chart.set_data(self._storage.get_hourly_breakdown(target))
        self._cat_bars.set_data(stats["by_category_sec"])
        try:
            anchor = datetime.strptime(target, "%Y-%m-%d")
        except ValueError:
            anchor = datetime.now()
        self._weekly_chart.set_data(self._storage.get_multi_day_stats(days=7, end_date=anchor))
