"""Local loopback bridge (127.0.0.1:8767) for automatic website -> desktop pet login."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Callable

BRIDGE_HOST = "127.0.0.1"
BRIDGE_PORT = 8767
ALLOWED_ORIGINS = {
    "https://foxdesk-ai.vercel.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
}


class LocalCloudBridge:
    """Tiny localhost HTTP listener that receives auth tokens & pet picks from foxdesk-ai.vercel.app."""

    def __init__(
        self,
        on_auth_payload: Callable[[dict], None],
        port: int = BRIDGE_PORT,
    ) -> None:
        self._on_auth_payload = on_auth_payload
        self._port = port
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._server is not None:
            return
        parent = self

        class _Handler(BaseHTTPRequestHandler):
            def _cors_origin(self) -> str:
                origin = (self.headers.get("Origin") or "").strip()
                if origin in ALLOWED_ORIGINS:
                    return origin
                return "https://foxdesk-ai.vercel.app"

            def _send_cors(self, status: int, body: dict | None = None) -> None:
                self.send_response(status)
                self.send_header("Access-Control-Allow-Origin", self._cors_origin())
                self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                if body is not None:
                    self.wfile.write(json.dumps(body).encode("utf-8"))

            def do_OPTIONS(self) -> None:  # noqa: N802
                self._send_cors(204)

            def do_POST(self) -> None:  # noqa: N802
                if self.path != "/api/cloud-auth":
                    self._send_cors(404, {"error": "Not found"})
                    return
                try:
                    length = int(self.headers.get("Content-Length") or "0")
                except ValueError:
                    length = 0
                if length <= 0 or length > 32768:
                    self._send_cors(400, {"error": "Invalid payload size"})
                    return
                raw = self.rfile.read(length).decode("utf-8", errors="replace")
                try:
                    payload = json.loads(raw)
                except json.JSONDecodeError:
                    self._send_cors(400, {"error": "Invalid JSON"})
                    return
                if not isinstance(payload, dict):
                    self._send_cors(400, {"error": "Expected JSON object"})
                    return
                parent._on_auth_payload(payload)
                self._send_cors(200, {"ok": True})

            def log_message(self, format: str, *args) -> None:  # noqa: A002
                return

        try:
            self._server = ThreadingHTTPServer((BRIDGE_HOST, self._port), _Handler)
        except OSError:
            self._server = None
            return

        self._thread = threading.Thread(
            target=self._server.serve_forever,
            name="FoxPetLocalBridge",
            daemon=True,
        )
        self._thread.start()

    def stop(self) -> None:
        if self._server is not None:
            try:
                self._server.shutdown()
                self._server.server_close()
            except Exception:
                pass
            self._server = None
            self._thread = None
