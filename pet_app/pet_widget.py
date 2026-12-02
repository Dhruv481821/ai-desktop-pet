"""Animated transparent always-on-top AI Desktop Pet widget."""

from __future__ import annotations

import math
import time
from pathlib import Path
from typing import Callable

from PyQt6.QtCore import QPoint, QRectF, Qt, QTimer, pyqtSignal
from PyQt6.QtGui import (
    QAction,
    QColor,
    QLinearGradient,
    QPainter,
    QPainterPath,
    QPen,
    QPixmap,
    QRadialGradient,
)
from PyQt6.QtWidgets import QApplication, QMenu, QWidget

from .config import ASSETS_DIR


class DesktopPetWidget(QWidget):
    """Floating animated 2D companion pet with speech bubble and quick controls."""

    toggle_pause_requested = pyqtSignal()
    start_deep_work_requested = pyqtSignal(int)  # minutes
    stop_deep_work_requested = pyqtSignal()
    open_timeline_requested = pyqtSignal()
    open_analytics_requested = pyqtSignal()
    open_goals_requested = pyqtSignal()
    open_chat_requested = pyqtSignal()
    open_buddy_requested = pyqtSignal()
    open_summary_requested = pyqtSignal()
    open_weekly_requested = pyqtSignal()
    generate_summary_now_requested = pyqtSignal()
    speak_summary_requested = pyqtSignal()
    stop_speaking_requested = pyqtSignal()
    open_settings_requested = pyqtSignal()
    character_changed = pyqtSignal(str)
    position_changed = pyqtSignal(int, int)
    quit_requested = pyqtSignal()

    def __init__(
        self,
        character: str = "cat",
        is_paused_getter: Callable[[], bool] | None = None,
        is_deep_work_getter: Callable[[], bool] | None = None,
    ) -> None:
        super().__init__()
        self._character = (character or "fox").strip() or "fox"
        self._is_paused_getter = is_paused_getter or (lambda: False)
        self._is_deep_work_getter = is_deep_work_getter or (lambda: False)
        self._state = "watching"  # watching, focused, thinking, sleeping, paused, privacy, distracted, happy, error
        self._scale = 0.46
        self._sprites: dict[str, QPixmap] = {}
        self._load_sprites()
        self._ensure_character_loaded(self._character)

        self._drag_offset: QPoint | None = None
        self._drag_moved = False
        self._start_time = time.monotonic()

        self.setWindowTitle("AI Desktop Pet")
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.setMouseTracking(True)
        self.setFixedSize(76, 76)

        self._anim_timer = QTimer(self)
        self._anim_timer.setInterval(33)  # ~30 FPS
        self._anim_timer.timeout.connect(self.update)
        self._anim_timer.start()

    def place_on_screen(self, saved_x: int, saved_y: int) -> None:
        """Position pet at saved coordinates or bottom-right corner of primary screen."""
        screen = QApplication.primaryScreen()
        if not screen:
            return
        avail = screen.availableGeometry()
        if saved_x >= 0 and saved_y >= 0:
            x = max(avail.left(), min(saved_x, avail.right() - self.width()))
            y = max(avail.top(), min(saved_y, avail.bottom() - self.height()))
        else:
            x = avail.right() - self.width() - 28
            y = avail.bottom() - self.height() - 18
        self.move(x, y)

    def set_character(self, character: str) -> None:
        clean = (character or "").strip()
        if clean:
            self._ensure_character_loaded(clean)
            self._character = clean
            self.update()

    def set_pet_size(self, size_name: str) -> None:
        presets = {
            "small": (0.36, 62),
            "medium": (0.46, 76),
            "large": (0.60, 98),
        }
        scale, box = presets.get((size_name or "").lower(), (0.46, 76))
        self._scale = scale
        self.setFixedSize(box, box)
        self.update()

    def current_size_name(self) -> str:
        if self._scale <= 0.40:
            return "small"
        if self._scale >= 0.54:
            return "large"
        return "medium"

    def set_state(self, state: str) -> None:
        self._state = state
        self.update()

    def closeEvent(self, event) -> None:  # type: ignore[override]
        self._anim_timer.stop()
        super().closeEvent(event)

    def _load_sprites(self) -> None:
        poses = ("", "focused", "sleeping", "distracted", "happy")
        for char in ("cat", "fox", "bot"):
            for pose in poses:
                suffix = f"_{pose}" if pose else ""
                key = f"{char}{suffix}"
                path = ASSETS_DIR / f"{key}.png"
                if path.exists():
                    pix = QPixmap(str(path))
                    if not pix.isNull():
                        self._sprites[key] = pix

        pets_dir = ASSETS_DIR / "pets"
        if pets_dir.exists():
            for png in pets_dir.glob("*.png"):
                pix = QPixmap(str(png))
                if not pix.isNull():
                    self._sprites[png.stem] = pix

    def _ensure_character_loaded(self, character: str) -> None:
        if character in self._sprites:
            return
        from .foxdesk_sync import ensure_pet_sprite

        sprite_path = ensure_pet_sprite(character)
        if sprite_path and sprite_path.exists():
            pix = QPixmap(str(sprite_path))
            if not pix.isNull():
                self._sprites[character] = pix

    def _resolve_sprite(self) -> tuple[QPixmap | None, bool]:
        """Return (pixmap, used_dedicated_pose) for the current character and state."""
        state_to_pose = {
            "focused": "focused",
            "sleeping": "sleeping",
            "paused": "sleeping",
            "distracted": "distracted",
            "happy": "happy",
            "summary": "happy",
        }
        pose = state_to_pose.get(self._state, "")
        if pose:
            dedicated = self._sprites.get(f"{self._character}_{pose}")
            if dedicated is not None:
                return dedicated, True
        return self._sprites.get(self._character), False

    def show_bubble(self, text: str, duration_sec: float = 6.5) -> None:
        # Intentionally keep zero floating text/letters above the pet.
        _ = (text, duration_sec)

    # --- Mouse Interaction ---

    def mousePressEvent(self, event) -> None:  # type: ignore[override]
        if event.button() == Qt.MouseButton.LeftButton:
            self._drag_offset = event.globalPosition().toPoint() - self.frameGeometry().topLeft()
            self._drag_moved = False
            event.accept()
        elif event.button() == Qt.MouseButton.RightButton:
            self._show_context_menu(event.globalPosition().toPoint())
            event.accept()

    def mouseMoveEvent(self, event) -> None:  # type: ignore[override]
        if self._drag_offset is not None and (event.buttons() & Qt.MouseButton.LeftButton):
            target = event.globalPosition().toPoint() - self._drag_offset
            self.move(target)
            self._drag_moved = True
            event.accept()

    def mouseReleaseEvent(self, event) -> None:  # type: ignore[override]
        if event.button() == Qt.MouseButton.LeftButton:
            if self._drag_moved:
                self.position_changed.emit(self.x(), self.y())
            self._drag_offset = None
            event.accept()

    def mouseDoubleClickEvent(self, event) -> None:  # type: ignore[override]
        if event.button() == Qt.MouseButton.LeftButton:
            self.open_timeline_requested.emit()
            event.accept()

    def _show_context_menu(self, global_pos: QPoint) -> None:
        menu = QMenu(self)
        menu.setStyleSheet(
            """
            QMenu {
                background-color: #1e2230;
                color: #f0f4ff;
                border: 1px solid #394260;
                border-radius: 8px;
                padding: 6px;
                font-size: 13px;
            }
            QMenu::item {
                padding: 6px 16px;
                border-radius: 5px;
            }
            QMenu::item:selected {
                background-color: #4f6df5;
            }
            """
        )

        paused = self._is_paused_getter()
        pause_act = QAction("▶ Resume Tracking" if paused else "⏸ Pause / Privacy Mode", menu)
        pause_act.triggered.connect(self.toggle_pause_requested.emit)
        menu.addAction(pause_act)

        if self._is_deep_work_getter():
            dw_stop = QAction("⏹ Stop Deep Work Lock", menu)
            dw_stop.triggered.connect(self.stop_deep_work_requested.emit)
            menu.addAction(dw_stop)
        else:
            dw_menu = menu.addMenu("⏱ Start Deep Work")
            for mins in (25, 45, 60):
                dw_act = QAction(f"{mins} min Focus Lock", dw_menu)
                dw_act.triggered.connect(lambda _c=False, m=mins: self.start_deep_work_requested.emit(m))
                dw_menu.addAction(dw_act)

        menu.addSeparator()

        chat_act = QAction("💬 Ask Pet (Chat)", menu)
        chat_act.triggered.connect(self.open_chat_requested.emit)
        menu.addAction(chat_act)

        buddy_act = QAction("💞 Buddy Accountability Mode", menu)
        buddy_act.triggered.connect(self.open_buddy_requested.emit)
        menu.addAction(buddy_act)

        timeline_act = QAction("📊 Today's Activity Log", menu)
        timeline_act.triggered.connect(self.open_timeline_requested.emit)
        menu.addAction(timeline_act)

        analytics_act = QAction("📈 Analytics Dashboard", menu)
        analytics_act.triggered.connect(self.open_analytics_requested.emit)
        menu.addAction(analytics_act)

        goals_act = QAction("🎯 Today's Goals", menu)
        goals_act.triggered.connect(self.open_goals_requested.emit)
        menu.addAction(goals_act)

        summary_view_act = QAction("🌙 View Daily Summary", menu)
        summary_view_act.triggered.connect(self.open_summary_requested.emit)
        menu.addAction(summary_view_act)

        weekly_act = QAction("📅 Weekly Wrapped", menu)
        weekly_act.triggered.connect(self.open_weekly_requested.emit)
        menu.addAction(weekly_act)

        summary_now_act = QAction("✨ Summarize Today Now", menu)
        summary_now_act.triggered.connect(self.generate_summary_now_requested.emit)
        menu.addAction(summary_now_act)

        speak_act = QAction("🔊 Speak Daily Summary", menu)
        speak_act.triggered.connect(self.speak_summary_requested.emit)
        menu.addAction(speak_act)

        stop_voice_act = QAction("⏹ Stop Voice", menu)
        stop_voice_act.triggered.connect(self.stop_speaking_requested.emit)
        menu.addAction(stop_voice_act)

        menu.addSeparator()
        pet_menu = menu.addMenu("🐾 Switch Pet")
        for key, label in (("fox", "🦊 3D Cartoon Fox"), ("cat", "🐱 3D Cartoon Cat"), ("bot", "🦉 AI Owl-Bot")):
            act = QAction(label, pet_menu)
            act.setCheckable(True)
            act.setChecked(self._character == key)
            act.triggered.connect(lambda _checked=False, k=key: self.character_changed.emit(k))
            pet_menu.addAction(act)

        settings_act = QAction("⚙ Settings", menu)
        settings_act.triggered.connect(self.open_settings_requested.emit)
        menu.addAction(settings_act)

        menu.addSeparator()
        quit_act = QAction("❌ Quit Pet", menu)
        quit_act.triggered.connect(self.quit_requested.emit)
        menu.addAction(quit_act)

        menu.exec(global_pos)

    # --- Custom Realistic Sprite & Vector Painting ---
    def paintEvent(self, event) -> None:  # type: ignore[override]
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        painter.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, True)

        now = time.monotonic()
        t = now - self._start_time
        bob = math.sin(t * 2.6) * 2.0
        if self._state in ("happy", "summary"):
            bob = -abs(math.sin(t * 6.5)) * 4.5

        sprite, used_dedicated_pose = self._resolve_sprite()
        if sprite is not None:
            w = float(self.width())
            h = float(self.height())
            # Soft ambient shadow beneath the pet
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(0, 0, 0, 65))
            shadow_w = 40.0 - bob * 1.4
            painter.drawEllipse(QRectF((w - shadow_w) / 2.0, h - 10.0, shadow_w, 7.0))

            # Gentle lifelike breathing squash/stretch + mood motion
            breath = 1.0 + math.sin(t * 2.6) * 0.018
            draw_w = 64.0 * breath
            draw_h = 64.0 * (2.0 - breath)
            dx = (w - draw_w) / 2.0
            dy = h - draw_h - 6.0 + bob

            tilt_deg = 0.0
            if self._state == "distracted" and not used_dedicated_pose:
                tilt_deg = math.sin(t * 14.0) * 6.0
            elif self._state in ("paused", "sleeping") and not used_dedicated_pose:
                tilt_deg = 7.0

            painter.save()
            if self._state in ("paused", "sleeping"):
                painter.setOpacity(0.65)
            elif self._state == "privacy":
                painter.setOpacity(0.75)

            if tilt_deg != 0.0:
                cx_s = dx + draw_w / 2.0
                cy_s = dy + draw_h * 0.7
                painter.translate(cx_s, cy_s)
                painter.rotate(tilt_deg)
                painter.translate(-cx_s, -cy_s)

            painter.drawPixmap(QRectF(dx, dy, draw_w, draw_h), sprite, QRectF(sprite.rect()))
            painter.restore()

            # Non-text state visual accessories (glasses/sparkles/alert ring)
            self._draw_sprite_mood_fx(painter, dx, dy, draw_w, draw_h, t, used_dedicated_pose)

            # Tiny live status dot at bottom-right (no text)
            self._draw_compact_dot(painter, w - 16.0, h - 14.0, t)
            return

        painter.scale(self._scale, self._scale)
        base_w = self.width() / self._scale
        base_h = self.height() / self._scale
        cx = base_w / 2.0
        base_cy = base_h * 0.56
        cy = base_cy + bob

        # Soft ground shadow
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(0, 0, 0, 55))
        shadow_w = 64 - bob * 1.2
        painter.drawEllipse(QRectF(cx - shadow_w / 2, base_cy + 38, shadow_w, 12))

        if self._character == "cat":
            self._draw_cat(painter, cx, cy, t)
        elif self._character == "fox":
            self._draw_fox(painter, cx, cy, t)
        else:
            self._draw_bot(painter, cx, cy, t)

        # Compact status indicator dot (no text letters above the pet)
        self._draw_status_fx(painter, cx, cy, t)

    def _draw_sprite_mood_fx(
        self,
        painter: QPainter,
        dx: float,
        dy: float,
        dw: float,
        dh: float,
        t: float,
        used_dedicated_pose: bool,
    ) -> None:
        """Draw small non-text visual reactions (glasses, sparkles, sleep crescent, alert halo)."""
        if self._state == "focused" and not used_dedicated_pose:
            # Cute tiny round glasses overlay for characters without a dedicated glasses pose
            eye_y = dy + dh * 0.34
            cx = dx + dw / 2.0
            painter.setPen(QPen(QColor(48, 52, 68), 1.4))
            painter.setBrush(QColor(135, 210, 255, 35))
            painter.drawEllipse(QRectF(cx - 12.5, eye_y - 4.5, 9.5, 9.5))
            painter.drawEllipse(QRectF(cx + 3.0, eye_y - 4.5, 9.5, 9.5))
            painter.drawLine(int(cx - 3.0), int(eye_y), int(cx + 3.0), int(eye_y))
        elif self._state == "privacy":
            eye_y = dy + dh * 0.34
            cx = dx + dw / 2.0
            painter.setPen(QPen(QColor(20, 22, 32), 1.4))
            painter.setBrush(QColor(22, 26, 42, 225))
            painter.drawRoundedRect(QRectF(cx - 13.0, eye_y - 4.0, 10.5, 7.5), 2.5, 2.5)
            painter.drawRoundedRect(QRectF(cx + 2.5, eye_y - 4.0, 10.5, 7.5), 2.5, 2.5)
            painter.drawLine(int(cx - 2.5), int(eye_y - 1), int(cx + 2.5), int(eye_y - 1))
        elif self._state in ("happy", "summary"):
            # Twinkling golden 4-point star sparkles around the pet
            painter.setPen(Qt.PenStyle.NoPen)
            for idx, (ox, oy) in enumerate(((-20.0, -18.0), (21.0, -15.0), (19.0, 6.0))):
                r = 2.4 + math.sin(t * 7.0 + idx * 1.9) * 1.1
                sx = dx + dw / 2.0 + ox
                sy = dy + dh * 0.4 + oy
                painter.setBrush(QColor(255, 220, 90, 230))
                painter.drawEllipse(QRectF(sx - r, sy - r, r * 2, r * 2))
        elif self._state in ("paused", "sleeping"):
            # Soft glowing sleep moon crescent dot (no letters)
            mx = dx + dw - 11.0
            my = dy + 8.0 + math.sin(t * 2.2) * 1.5
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(175, 198, 255, 210))
            painter.drawEllipse(QRectF(mx, my, 8.0, 8.0))
            painter.setBrush(QColor(22, 26, 40, 210))
            painter.drawEllipse(QRectF(mx + 2.5, my - 1.0, 6.5, 6.5))

    def _draw_compact_dot(self, painter: QPainter, x: float, y: float, t: float) -> None:
        color_map = {
            "watching": QColor(72, 224, 138),
            "focused": QColor(72, 224, 138),
            "thinking": QColor(110, 175, 255),
            "idle": QColor(245, 198, 72),
            "sleeping": QColor(165, 175, 195),
            "paused": QColor(165, 175, 195),
            "privacy": QColor(188, 122, 255),
            "distracted": QColor(255, 158, 68),
            "error": QColor(255, 98, 98),
            "happy": QColor(255, 214, 70),
            "summary": QColor(255, 214, 70),
        }
        dot_color = color_map.get(self._state, QColor(72, 224, 138))
        if self._state in ("thinking", "distracted"):
            pulse = 12.0 + math.sin(t * 8.0) * 2.5
            painter.setPen(Qt.PenStyle.NoPen)
            c = QColor(dot_color)
            c.setAlpha(105)
            painter.setBrush(c)
            painter.drawEllipse(QRectF(x + 4.0 - pulse / 2.0, y + 4.0 - pulse / 2.0, pulse, pulse))
        painter.setPen(QPen(QColor(255, 255, 255), 1.2))
        painter.setBrush(dot_color)
        painter.drawEllipse(QRectF(x, y, 8.0, 8.0))

    def _is_blinking(self, t: float) -> bool:
        cycle = t % 3.8
        return 3.55 <= cycle <= 3.72

    def _draw_eyes(self, painter: QPainter, cx: float, eye_y: float, eye_dx: float, t: float) -> None:
        if self._state == "paused":
            # Cozy sleeping arcs
            pen = QPen(QColor(35, 35, 50), 2.6, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap)
            painter.setPen(pen)
            for sign in (-1, 1):
                ex = cx + sign * eye_dx
                painter.drawArc(QRectF(ex - 6, eye_y - 3, 12, 8), 180 * 16, 180 * 16)
            return

        if self._state == "privacy":
            # Cool privacy sunglasses
            painter.setPen(QPen(QColor(20, 22, 30), 2.0))
            painter.setBrush(QColor(25, 30, 45))
            painter.drawRoundedRect(QRectF(cx - eye_dx - 10, eye_y - 6, 20, 12), 4, 4)
            painter.drawRoundedRect(QRectF(cx + eye_dx - 10, eye_y - 6, 20, 12), 4, 4)
            painter.drawLine(int(cx - eye_dx + 10), int(eye_y - 1), int(cx + eye_dx - 10), int(eye_y - 1))
            return

        if self._state == "summary":
            # Happy excited ^ ^ eyes
            pen = QPen(QColor(35, 35, 50), 2.6, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap)
            painter.setPen(pen)
            for sign in (-1, 1):
                ex = cx + sign * eye_dx
                painter.drawArc(QRectF(ex - 6, eye_y - 3, 12, 8), 0, 180 * 16)
            return

        if self._is_blinking(t):
            pen = QPen(QColor(35, 35, 50), 2.5, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap)
            painter.setPen(pen)
            for sign in (-1, 1):
                ex = cx + sign * eye_dx
                painter.drawLine(int(ex - 5), int(eye_y), int(ex + 5), int(eye_y))
            return

        # Normal bright eyes with subtle look-around
        look_x = math.sin(t * 1.1) * 1.4
        painter.setPen(Qt.PenStyle.NoPen)
        for sign in (-1, 1):
            ex = cx + sign * eye_dx
            painter.setBrush(QColor(30, 34, 52))
            painter.drawEllipse(QRectF(ex - 5.5, eye_y - 6, 11, 12))
            painter.setBrush(QColor(255, 255, 255))
            painter.drawEllipse(QRectF(ex - 2.5 + look_x, eye_y - 3.5, 4.2, 4.2))

    def _draw_cat(self, painter: QPainter, cx: float, cy: float, t: float) -> None:
        # Wagging tail
        tail_wag = math.sin(t * 4.0) * 9.0
        tail = QPainterPath()
        tail.moveTo(cx + 25, cy + 20)
        tail.cubicTo(cx + 50, cy + 16 + tail_wag, cx + 52, cy - 10 + tail_wag, cx + 40, cy - 16 + tail_wag)
        painter.setPen(QPen(QColor(244, 240, 252), 9, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap))
        painter.drawPath(tail)

        # Body
        body_grad = QLinearGradient(cx, cy - 35, cx, cy + 36)
        body_grad.setColorAt(0.0, QColor(252, 248, 255))
        body_grad.setColorAt(1.0, QColor(225, 222, 242))
        painter.setPen(QPen(QColor(72, 68, 102), 2.2))
        painter.setBrush(body_grad)
        painter.drawRoundedRect(QRectF(cx - 28, cy - 4, 56, 38), 22, 22)

        # Ears
        for sign in (-1, 1):
            ear = QPainterPath()
            ear.moveTo(cx + sign * 24, cy - 22)
            ear.lineTo(cx + sign * 30, cy - 46)
            ear.lineTo(cx + sign * 8, cy - 33)
            ear.closeSubpath()
            painter.setBrush(QColor(248, 244, 255))
            painter.setPen(QPen(QColor(72, 68, 102), 2.2))
            painter.drawPath(ear)

            inner = QPainterPath()
            inner.moveTo(cx + sign * 22, cy - 25)
            inner.lineTo(cx + sign * 26, cy - 39)
            inner.lineTo(cx + sign * 12, cy - 31)
            inner.closeSubpath()
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(255, 168, 196))
            painter.drawPath(inner)

        # Head
        painter.setPen(QPen(QColor(72, 68, 102), 2.2))
        painter.setBrush(QColor(252, 249, 255))
        painter.drawEllipse(QRectF(cx - 32, cy - 36, 64, 48))

        # Rosy cheeks
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(255, 158, 185, 130))
        painter.drawEllipse(QRectF(cx - 24, cy - 8, 10, 6))
        painter.drawEllipse(QRectF(cx + 14, cy - 8, 10, 6))

        # Eyes + cute nose/mouth
        self._draw_eyes(painter, cx, cy - 14, 13, t)
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(255, 128, 165))
        painter.drawEllipse(QRectF(cx - 3, cy - 9, 6, 4.5))

        # Collar & status gem
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(98, 118, 255))
        painter.drawRoundedRect(QRectF(cx - 18, cy + 6, 36, 6), 3, 3)

        # Paws (typing motion when watching!)
        paw_y = cy + 28 + (math.sin(t * 9.0) * 2.0 if self._state == "watching" else 0.0)
        painter.setPen(QPen(QColor(72, 68, 102), 1.8))
        painter.setBrush(QColor(252, 249, 255))
        painter.drawEllipse(QRectF(cx - 19, paw_y, 13, 9))
        painter.drawEllipse(QRectF(cx + 6, paw_y, 13, 9))

    def _draw_fox(self, painter: QPainter, cx: float, cy: float, t: float) -> None:
        # Fluffy tail
        tail_wag = math.sin(t * 3.8) * 7.0
        painter.setPen(QPen(QColor(135, 62, 26), 2.0))
        painter.setBrush(QColor(246, 134, 52))
        painter.drawEllipse(QRectF(cx + 14, cy + 4 + tail_wag * 0.4, 38, 24))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(255, 245, 232))
        painter.drawEllipse(QRectF(cx + 36, cy + 8 + tail_wag * 0.4, 16, 15))

        # Body
        painter.setPen(QPen(QColor(135, 62, 26), 2.2))
        painter.setBrush(QColor(246, 134, 52))
        painter.drawRoundedRect(QRectF(cx - 26, cy - 2, 52, 36), 20, 20)
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(255, 245, 232))
        painter.drawEllipse(QRectF(cx - 14, cy + 4, 28, 26))

        # Ears
        for sign in (-1, 1):
            ear = QPainterPath()
            ear.moveTo(cx + sign * 25, cy - 20)
            ear.lineTo(cx + sign * 32, cy - 48)
            ear.lineTo(cx + sign * 7, cy - 32)
            ear.closeSubpath()
            painter.setPen(QPen(QColor(135, 62, 26), 2.2))
            painter.setBrush(QColor(246, 134, 52))
            painter.drawPath(ear)

        # Head
        painter.setPen(QPen(QColor(135, 62, 26), 2.2))
        painter.setBrush(QColor(246, 134, 52))
        painter.drawEllipse(QRectF(cx - 31, cy - 36, 62, 46))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(255, 245, 232))
        painter.drawEllipse(QRectF(cx - 24, cy - 14, 48, 23))

        self._draw_eyes(painter, cx, cy - 15, 13, t)
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(40, 32, 34))
        painter.drawEllipse(QRectF(cx - 3.5, cy - 6, 7, 5))

    def _draw_bot(self, painter: QPainter, cx: float, cy: float, t: float) -> None:
        # Antenna
        painter.setPen(QPen(QColor(115, 145, 255), 2.6))
        painter.drawLine(int(cx), int(cy - 36), int(cx), int(cy - 50))
        glow = QRadialGradient(cx, cy - 52, 8)
        glow.setColorAt(0.0, QColor(120, 245, 255))
        glow.setColorAt(1.0, QColor(79, 109, 245, 0))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(glow)
        painter.drawEllipse(QRectF(cx - 8, cy - 60, 16, 16))
        painter.setBrush(QColor(135, 245, 255))
        painter.drawEllipse(QRectF(cx - 4, cy - 56, 8, 8))

        # Rounded body pod
        grad = QLinearGradient(cx, cy - 36, cx, cy + 36)
        grad.setColorAt(0.0, QColor(240, 245, 255))
        grad.setColorAt(1.0, QColor(192, 205, 240))
        painter.setPen(QPen(QColor(68, 86, 145), 2.2))
        painter.setBrush(grad)
        painter.drawRoundedRect(QRectF(cx - 34, cy - 36, 68, 66), 24, 24)

        # Visor screen
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(22, 28, 48))
        painter.drawRoundedRect(QRectF(cx - 25, cy - 24, 50, 28), 11, 11)

        # Glowing cyan eyes on visor
        if self._state == "paused":
            painter.setPen(QPen(QColor(110, 225, 255), 2.4))
            painter.drawLine(int(cx - 16), int(cy - 10), int(cx - 6), int(cy - 10))
            painter.drawLine(int(cx + 6), int(cy - 10), int(cx + 16), int(cy - 10))
        else:
            painter.setBrush(QColor(110, 235, 255))
            h = 3 if self._is_blinking(t) else 10
            painter.drawRoundedRect(QRectF(cx - 15, cy - 10 - h / 2, 8, h), 3, 3)
            painter.drawRoundedRect(QRectF(cx + 7, cy - 10 - h / 2, 8, h), 3, 3)

    def _draw_status_fx(self, painter: QPainter, cx: float, cy: float, t: float) -> None:
        # Small live status dot near shoulder
        color_map = {
            "watching": QColor(72, 224, 138),
            "thinking": QColor(110, 175, 255),
            "idle": QColor(245, 198, 72),
            "paused": QColor(165, 175, 195),
            "privacy": QColor(188, 122, 255),
            "error": QColor(255, 98, 98),
            "summary": QColor(255, 214, 70),
        }
        dot_color = color_map.get(self._state, QColor(72, 224, 138))
        if self._state == "thinking":
            pulse = 12.0 + math.sin(t * 7.0) * 2.5
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(110, 175, 255, 90))
            painter.drawEllipse(QRectF(cx + 29 - pulse / 2, cy + 21 - pulse / 2, pulse, pulse))
        painter.setPen(QPen(QColor(255, 255, 255), 1.5))
        painter.setBrush(dot_color)
        painter.drawEllipse(QRectF(cx + 24, cy + 16, 10, 10))
