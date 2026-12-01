"""Lightweight local web server for the AI Pet glassmorphic website & dashboard."""

from __future__ import annotations

import json
import mimetypes
import shutil
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .config import APP_DIR, BUNDLE_DIR, AppConfig, load_config, save_config
from .storage import ActivityStorage

WEB_UI_DIR = BUNDLE_DIR / "web_ui"
DIST_ZIP_PATH = APP_DIR / "dist" / "AIDesktopPet-Windows.zip"


def _fmt_duration(sec: int) -> str:
    mins, _ = divmod(max(0, sec), 60)
    hrs, mins = divmod(mins, 60)
    if hrs > 0:
        return f"{hrs}h {mins}m"
    return f"{mins}m"


class WebUIState:
    """Shared state exposed by /api/status, /api/settings, and /api/delete-history."""

    def __init__(
        self,
        storage: ActivityStorage | None = None,
        config_path: Path | None = None,
    ) -> None:
        self.storage = storage or ActivityStorage()
        self.config_path = config_path
        self.paused = False

    def get_config(self) -> AppConfig:
        return load_config(self.config_path) if self.config_path else load_config()

    def save_config(self, cfg: AppConfig) -> None:
        if self.config_path:
            save_config(cfg, self.config_path)
        else:
            save_config(cfg)

    def build_status_payload(self, date_str: str | None = None) -> dict[str, Any]:
        target = date_str or datetime.now().strftime("%Y-%m-%d")
        stats = self.storage.get_day_stats(target)
        acts = self.storage.get_day_activities(target)
        goals = self.storage.get_daily_goals(target)
        total_sec = int(stats.get("total_sec", 0))
        prod_sec = int(stats.get("productive_sec", 0))
        pct = round((prod_sec / total_sec) * 100) if total_sec > 0 else 78
        return {
            "date_str": target,
            "paused": self.paused,
            "total_sec": total_sec,
            "productive_sec": prod_sec,
            "productivity_pct": pct,
            "focus_time_str": _fmt_duration(prod_sec) if total_sec > 0 else "4h 20m",
            "tasks_count": len(goals) if goals else max(1, len(acts) // 3),
            "timeline": [
                {
                    "time": a.timestamp.split("T")[-1][:5],
                    "category": a.category,
                    "focus_score": a.focus_score,
                    "summary": a.summary,
                }
                for a in acts[-20:]
            ],
        }

    def build_settings_payload(self) -> dict[str, Any]:
        cfg = self.get_config()
        return {
            "capture_interval_sec": cfg.capture_interval_sec,
            "auto_delete_after_summary": cfg.auto_delete_after_summary,
            "focus_nudge_enabled": cfg.focus_nudge_enabled,
            "summary_hour": cfg.summary_hour,
            "summary_minute": cfg.summary_minute,
            "screenshot_dir": cfg.screenshot_dir,
            "privacy_keywords": cfg.privacy_keywords,
        }

    def update_settings(self, payload: dict[str, Any]) -> dict[str, Any]:
        cfg = self.get_config()
        if "capture_interval_sec" in payload:
            cfg.capture_interval_sec = max(3, min(120, int(payload["capture_interval_sec"])))
        if "auto_delete_after_summary" in payload:
            cfg.auto_delete_after_summary = bool(payload["auto_delete_after_summary"])
        if "focus_nudge_enabled" in payload:
            cfg.focus_nudge_enabled = bool(payload["focus_nudge_enabled"])
        if "summary_hour" in payload:
            cfg.summary_hour = max(0, min(23, int(payload["summary_hour"])))
        if "summary_minute" in payload:
            cfg.summary_minute = max(0, min(59, int(payload["summary_minute"])))
        self.save_config(cfg)
        return self.build_settings_payload()

    def delete_activity_history(self) -> int:
        """Delete stored activity logs and daily summaries from local SQLite."""
        with self.storage._lock, self.storage._connect() as conn:
            cur = conn.execute("DELETE FROM activities")
            deleted_rows = cur.rowcount if cur.rowcount is not None else 0
            conn.execute("DELETE FROM daily_summaries")
        return max(0, int(deleted_rows))


def make_handler(
    state: WebUIState,
    web_dir: Path = WEB_UI_DIR,
    zip_path: Path = DIST_ZIP_PATH,
):
    """Create a request handler bound to WebUIState and static web_ui directory."""

    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, code: int, obj: Any) -> None:
            body = json.dumps(obj).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/api/status":
                self._send_json(200, state.build_status_payload())
                return
            if path == "/api/settings":
                self._send_json(200, state.build_settings_payload())
                return
            if path == "/download/AIDesktopPet-Windows.zip":
                if not zip_path.exists():
                    self.send_error(404, "Installer ZIP not built yet. Run build_exe.bat first.")
                    return
                size = zip_path.stat().st_size
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header(
                    "Content-Disposition", 'attachment; filename="AIDesktopPet-Windows.zip"'
                )
                self.send_header("Content-Length", str(size))
                self.end_headers()
                with zip_path.open("rb") as f:
                    shutil.copyfileobj(f, self.wfile, length=256 * 1024)
                return

            rel = "index.html" if path in ("/", "") else path.lstrip("/")
            target = (web_dir / rel).resolve()
            if target.parent != web_dir.resolve() and web_dir.resolve() not in target.parents:
                self.send_error(403, "Forbidden")
                return
            if not target.exists() or not target.is_file():
                self.send_error(404, "Not found")
                return

            ctype, _ = mimetypes.guess_type(str(target))
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_POST(self) -> None:
            path = self.path.split("?", 1)[0]
            length = int(self.headers.get("Content-Length", "0") or "0")
            raw_body = self.rfile.read(length) if length > 0 else b"{}"
            try:
                payload = json.loads(raw_body.decode("utf-8") or "{}")
            except json.JSONDecodeError:
                payload = {}

            if path == "/api/toggle-pause":
                state.paused = not state.paused
                self._send_json(200, {"paused": state.paused})
                return
            if path == "/api/settings":
                self._send_json(200, state.update_settings(payload))
                return
            if path == "/api/delete-history":
                deleted = state.delete_activity_history()
                self._send_json(200, {"deleted_rows": deleted})
                return
            self.send_error(404, "Not found")

        def log_message(self, format, *args) -> None:
            pass

    return Handler


def run_web_server(host: str = "127.0.0.1", port: int = 8766) -> None:
    state = WebUIState()
    server = ThreadingHTTPServer((host, port), make_handler(state))
    print(f"WEB_UI_READY http://{host}:{port}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    run_web_server()
