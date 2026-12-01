"""Lightweight local web server for the AI Pet glassmorphic website UI."""

from __future__ import annotations

import json
import mimetypes
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .config import BUNDLE_DIR
from .storage import ActivityStorage

WEB_UI_DIR = BUNDLE_DIR / "web_ui"


def _fmt_duration(sec: int) -> str:
    mins, _ = divmod(max(0, sec), 60)
    hrs, mins = divmod(mins, 60)
    if hrs > 0:
        return f"{hrs}h {mins}m"
    return f"{mins}m"


class WebUIState:
    """Shared state exposed by /api/status and /api/toggle-pause."""

    def __init__(self, storage: ActivityStorage | None = None) -> None:
        self.storage = storage or ActivityStorage()
        self.paused = False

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


def make_handler(state: WebUIState, web_dir: Path = WEB_UI_DIR):
    """Create a request handler bound to WebUIState and static web_ui directory."""

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/api/status":
                body = json.dumps(state.build_status_payload()).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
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
            if path == "/api/toggle-pause":
                state.paused = not state.paused
                body = json.dumps({"paused": state.paused}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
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
