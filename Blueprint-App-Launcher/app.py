"""Blueprint App Launcher — Zero-dependency HTTP Server (Port 5050 by default)."""

from __future__ import annotations

import json
import mimetypes
import os
import re
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from tools.process_manager import ProcessManager

BASE_DIR = Path(__file__).resolve().parent
TEMPLATES_DIR = BASE_DIR / "templates"
STATIC_DIR = BASE_DIR / "static"

pm = ProcessManager()


class LauncherHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return  # Keep console clean

    def _send_json(self, payload: object, status: int = 200) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _send_file(self, path: Path) -> None:
        if not path.is_file():
            self._send_json({"error": "Not found"}, status=404)
            return
        data = path.read_bytes()
        ctype, _ = mimetypes.guess_type(str(path))
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", f"{ctype or 'application/octet-stream'}; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw.strip() else {}

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path

        if path == "/":
            self._send_file(TEMPLATES_DIR / "index.html")
            return

        if path.startswith("/static/"):
            rel = path[len("/static/"):]
            target = (STATIC_DIR / rel).resolve()
            if STATIC_DIR.resolve() not in target.parents:
                self._send_json({"error": "Forbidden"}, status=403)
                return
            self._send_file(target)
            return

        if path == "/api/apps":
            self._send_json({"apps": pm.list_all()})
            return

        m = re.fullmatch(r"/api/apps/([^/]+)/logs", path)
        if m:
            app_id = m.group(1)
            try:
                self._send_json({"id": app_id, "logs": pm.get_logs(app_id)})
            except KeyError as exc:
                self._send_json({"error": str(exc)}, status=404)
            return

        self._send_json({"error": "Not found"}, status=404)

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path

        if path == "/api/apps/start-all-web":
            self._send_json({"apps": pm.start_all_web()})
            return

        if path == "/api/apps/stop-all":
            self._send_json({"apps": pm.stop_all()})
            return

        m = re.fullmatch(r"/api/apps/([^/]+)/(start|stop|restart)", path)
        if not m:
            self._send_json({"error": "Not found"}, status=404)
            return

        app_id, action = m.group(1), m.group(2)
        try:
            if action == "start":
                body = self._read_json_body()
                custom_port = body.get("port")
                if custom_port is not None:
                    custom_port = int(custom_port)
                self._send_json({"app": pm.start(app_id, custom_port=custom_port)})
            elif action == "stop":
                self._send_json({"app": pm.stop(app_id)})
            else:
                self._send_json({"app": pm.restart(app_id)})
        except KeyError as exc:
            self._send_json({"error": str(exc)}, status=404)
        except (ValueError, FileNotFoundError, RuntimeError) as exc:
            self._send_json({"error": str(exc)}, status=400)


def main() -> None:
    port = int(os.environ.get("PORT", 5050))
    server = ThreadingHTTPServer(("127.0.0.1", port), LauncherHandler)
    print("=" * 64)
    print("🚀 Blueprint App Launcher — MyAITesterBlueprint Hub")
    print(f"📍 Open Dashboard: http://localhost:{port}")
    print("=" * 64)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Blueprint App Launcher...")
    finally:
        pm.stop_all()
        server.server_close()


if __name__ == "__main__":
    main()
