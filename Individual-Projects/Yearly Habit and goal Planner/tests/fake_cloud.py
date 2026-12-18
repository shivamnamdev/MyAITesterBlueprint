"""Stand-ins for Google's token check and Upstash Redis (REST), for tests and the browser run.

The Redis fake supports exactly the commands the planner uses (HMGET, SET, GET and the two known Lua scripts).
"""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import store as storemod

CLIENT_ID = "test-client-id.apps.googleusercontent.com"
UPSTASH_TOKEN = "test-upstash-token"
SESSION_SECRET = "s" * 40


class FakeCloud:
    def __init__(self):
        self.google: dict[str, dict] = {}     # credential -> claims returned by tokeninfo
        self.hashes: dict[str, dict] = {}     # redis key -> {"v": str, "d": str}
        self.strings: dict[str, str] = {}
        self.log: list[list] = []             # every redis command received
        self.fail_with: int | None = None
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, code, payload):
                body = json.dumps(payload).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self):
                url = urlparse(self.path)
                if url.path != "/tokeninfo":
                    return self._send(404, {})
                claims = outer.google.get(parse_qs(url.query).get("id_token", [""])[0])
                return self._send(200, claims) if claims else self._send(400, {"error": "invalid_token"})

            def do_POST(self):
                if self.headers.get("Authorization") != f"Bearer {UPSTASH_TOKEN}":
                    return self._send(401, {"error": "Unauthorized"})
                if outer.fail_with:
                    return self._send(outer.fail_with, {"error": "boom"})
                cmd = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
                outer.log.append(cmd)
                op = cmd[0].upper()
                if op == "HMGET":
                    h = outer.hashes.get(cmd[1], {})
                    return self._send(200, {"result": [h.get(f) for f in cmd[2:]]})
                if op == "SET":
                    outer.strings[cmd[1]] = cmd[2]
                    return self._send(200, {"result": "OK"})
                if op == "GET":
                    return self._send(200, {"result": outer.strings.get(cmd[1])})
                if op == "EVAL":
                    script, key, args = cmd[1], cmd[3], [str(a) for a in cmd[4:]]
                    if script == storemod.CREATE_LUA:
                        if key in outer.hashes:
                            return self._send(200, {"result": 0})
                        outer.hashes[key] = {"v": args[0], "d": args[1]}
                        return self._send(200, {"result": 1})
                    if script == storemod.SAVE_LUA:
                        if outer.hashes.get(key, {}).get("v") != args[0]:
                            return self._send(200, {"result": 0})
                        outer.hashes[key] = {"v": args[1], "d": args[2]}
                        return self._send(200, {"result": 1})
                return self._send(400, {"error": "ERR unknown command"})

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def add_google_user(self, credential: str, sub: str, email: str, **overrides):
        claims = {"aud": CLIENT_ID, "iss": "https://accounts.google.com", "exp": str(int(time.time()) + 3600),
                  "sub": sub, "email": email, "email_verified": "true"}
        claims.update(overrides)
        self.google[credential] = claims

    def env(self) -> dict[str, str]:
        return {"PLANNER_MODE": "cloud", "GOOGLE_CLIENT_ID": CLIENT_ID, "SESSION_SECRET": SESSION_SECRET,
                "UPSTASH_REDIS_REST_URL": self.url, "UPSTASH_REDIS_REST_TOKEN": UPSTASH_TOKEN,
                "GOOGLE_TOKENINFO_URL": f"{self.url}/tokeninfo", "ALLOWED_EMAILS": ""}

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()
