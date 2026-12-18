"""A small stand-in for Supabase (auth user lookup + habit_planner_docs with row-level security).

It behaves like the real service for what the planner uses: a token identifies one user, and every
read or write on habit_planner_docs is restricted to that user's own row, whatever the query asks for.
"""

from __future__ import annotations

import json
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ANON_KEY = "test-anon-key"


class FakeSupabase:
    def __init__(self):
        self.tokens: dict[str, str] = {}      # access token -> user id
        self.rows: dict[str, dict] = {}       # user id -> {"user_id","data","version","updated_at"}
        self.log: list[tuple[str, str, str | None]] = []   # (method, path, acting user)
        self.passwords: dict[str, tuple[str, str]] = {}   # email -> (user id, password)
        self.fail_with: int | None = None     # force every rest call to this status
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, code, payload=None):
                body = json.dumps(payload).encode() if payload is not None else b""
                self.send_response(code)
                self.send_header("Access-Control-Allow-Origin", "*")  # the browser test calls this from another port
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def _user(self):
                if self.headers.get("apikey") != ANON_KEY:
                    return None
                auth = self.headers.get("Authorization", "")
                return outer.tokens.get(auth[7:]) if auth.startswith("Bearer ") else None

            def do_OPTIONS(self):
                self.send_response(204)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Headers", "content-type, apikey, authorization")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
                self.send_header("Content-Length", "0")
                self.end_headers()

            def _handle(self):
                url = urlparse(self.path)
                uid = self._user()
                outer.log.append((self.command, self.path, uid))
                if url.path == "/auth/v1/logout":
                    return self._send(204)
                if url.path == "/auth/v1/signup" and self.command == "POST":
                    length = int(self.headers.get("Content-Length", "0"))
                    creds = json.loads(self.rfile.read(length) or b"{}")
                    if creds.get("email") in outer.passwords:
                        return self._send(422, {"msg": "User already registered"})
                    new_id = str(uuid.uuid4())
                    outer.passwords[creds["email"]] = (new_id, creds["password"])
                    token = f"tok-{uuid.uuid4()}"
                    outer.tokens[token] = new_id
                    return self._send(200, {"access_token": token, "refresh_token": "r-" + token, "expires_in": 3600,
                                            "user": {"id": new_id, "email": creds["email"]}})
                if url.path == "/auth/v1/token" and self.command == "POST":
                    length = int(self.headers.get("Content-Length", "0"))
                    creds = json.loads(self.rfile.read(length) or b"{}")
                    known = outer.passwords.get(creds.get("email"))
                    if not known or known[1] != creds.get("password"):
                        return self._send(400, {"error_description": "Invalid login credentials"})
                    token = f"tok-{uuid.uuid4()}"
                    outer.tokens[token] = known[0]
                    return self._send(200, {"access_token": token, "refresh_token": "r-" + token, "expires_in": 3600,
                                            "user": {"id": known[0], "email": creds.get("email")}})
                if url.path == "/auth/v1/user":
                    return self._send(200, {"id": uid}) if uid else self._send(401, {"msg": "invalid JWT"})
                if url.path != "/rest/v1/habit_planner_docs":
                    return self._send(404, {})
                if outer.fail_with:
                    return self._send(outer.fail_with, {"message": "boom"})
                if not uid:
                    return self._send(401, {"message": "JWT expired"})
                q = {k: v[0] for k, v in parse_qs(url.query).items()}
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length)) if length else None
                visible = [r for r in outer.rows.values() if r["user_id"] == uid]  # row-level security

                def matches(r):
                    for col in ("user_id", "version"):
                        if col in q and q[col].startswith("eq.") and str(r[col]) != q[col][3:]:
                            return False
                    return True

                if self.command == "GET":
                    return self._send(200, [{"data": r["data"], "version": r["version"]} for r in visible if matches(r)])
                if self.command == "POST":
                    if body.get("user_id") != uid:
                        return self._send(403, {"code": "42501", "message": "new row violates row-level security policy"})
                    if uid in outer.rows:
                        return self._send(409, {"code": "23505"})
                    outer.rows[uid] = {"user_id": uid, "data": body["data"], "version": body.get("version", 1), "updated_at": ""}
                    return self._send(201, [dict(outer.rows[uid])])
                if self.command == "PATCH":
                    hit = [r for r in visible if matches(r)]
                    for r in hit:
                        r.update({k: body[k] for k in ("data", "version", "updated_at") if k in body})
                    return self._send(200, [dict(r) for r in hit])
                return self._send(405, {})

            do_GET = do_POST = do_PATCH = _handle

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def add_user(self) -> tuple[str, str]:
        uid, token = str(uuid.uuid4()), f"tok-{uuid.uuid4()}"
        self.tokens[token] = uid
        return uid, token

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()
