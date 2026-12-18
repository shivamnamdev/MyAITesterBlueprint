#!/usr/bin/env python3
"""Where a planner document is loaded from and saved to. SOP: architecture/08_cloud_multi_user.md

FileStore     local single-user app: data/planner_data.json (unchanged behaviour).
SupabaseStore cloud multi-user: one row per user in `habit_planner_docs`, read and written with
              the *user's own* access token so Supabase row-level security isolates users.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable

import command_parser
import parse_workbook

AREAS_OF_LIFE = ["💰 Finances", "💼 Career", "📈 Personal Growth", "❤️ Health & Wellness", "👯\u200d♀️ Relationships"]


class StoreError(Exception):
    """The backing service failed (network, 5xx)."""


class StoreConflict(StoreError):
    """The document changed since it was loaded; the caller should reload and retry."""


class AuthError(Exception):
    """Missing, invalid or expired credentials."""


def _now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def new_user_doc() -> dict[str, Any]:
    """An empty planner for a brand-new user. Never touches the workbook."""
    return command_parser.ensure_flow_fields({
        "meta": {"version": "1.0", "source_file": "", "last_synced_at": None, "last_updated_at": _now()},
        "areas_of_life": list(AREAS_OF_LIFE),
        "months": [],
        "goals": [],
        "vitals": {"days": {}},
    })


class FileStore:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> dict[str, Any]:
        if not self.path.exists():
            payload = parse_workbook.parse_workbook()
            command_parser.ensure_flow_fields(payload)
            parse_workbook.save_json_atomic(payload, self.path)
            return payload
        with self.path.open("r", encoding="utf-8") as f:
            return command_parser.ensure_flow_fields(json.load(f))

    def save(self, data: dict[str, Any]) -> None:
        data.setdefault("meta", {})["last_updated_at"] = _now()
        parse_workbook.save_json_atomic(data, self.path)


Http = Callable[[str, str, dict[str, str], bytes | None], tuple[int, bytes]]


def urllib_http(method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        try:
            return e.code, e.read()
        finally:
            e.close()
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise StoreError(f"Can't reach the database: {e}") from e


_TOKEN_CACHE: dict[str, tuple[float, str]] = {}
_TOKEN_TTL = 30.0


def verify_token(base_url: str, anon_key: str, token: str, http: Http = urllib_http) -> str:
    """Ask Supabase who this token belongs to; return the user id. Raises AuthError."""
    if not token:
        raise AuthError("Sign in required")
    key = hashlib.sha256(token.encode()).hexdigest()
    hit = _TOKEN_CACHE.get(key)
    if hit and hit[0] > time.monotonic():
        return hit[1]
    status, body = http("GET", f"{base_url}/auth/v1/user", {"apikey": anon_key, "Authorization": f"Bearer {token}"}, None)
    if status in (401, 403):
        raise AuthError("Session expired, sign in again")
    if status != 200:
        raise StoreError(f"Auth service error ({status})")
    uid = json.loads(body).get("id")
    if not uid:
        raise AuthError("Sign in required")
    _TOKEN_CACHE[key] = (time.monotonic() + _TOKEN_TTL, uid)
    return uid


class SupabaseStore:
    TABLE = "habit_planner_docs"

    def __init__(self, base_url: str, anon_key: str, token: str, user_id: str, http: Http = urllib_http):
        self.base, self.anon, self.token, self.user_id, self.http = base_url.rstrip("/"), anon_key, token, user_id, http
        self.version: int | None = None

    def _call(self, method: str, query: str, body: Any = None, prefer: str | None = None) -> tuple[int, Any]:
        headers = {"apikey": self.anon, "Authorization": f"Bearer {self.token}", "Content-Type": "application/json"}
        if prefer:
            headers["Prefer"] = prefer
        raw = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
        status, resp = self.http(method, f"{self.base}/rest/v1/{self.TABLE}{query}", headers, raw)
        if status == 401:
            raise AuthError("Session expired, sign in again")
        if status == 403:  # row-level security refused the write: never retry, never treat as a login problem
            raise StoreError("Not allowed")
        if status >= 500 or status == 0:
            raise StoreError(f"Database error ({status})")
        return status, (json.loads(resp) if resp else None)

    def load(self) -> dict[str, Any]:
        uid = urllib.parse.quote(self.user_id, safe="")
        status, rows = self._call("GET", f"?user_id=eq.{uid}&select=data,version")
        if status != 200:
            raise StoreError(f"Could not load planner ({status})")
        if rows:
            self.version = rows[0]["version"]
            return command_parser.ensure_flow_fields(rows[0]["data"])
        doc = new_user_doc()
        status, created = self._call("POST", "", {"user_id": self.user_id, "data": doc, "version": 1},
                                     prefer="return=representation")
        if status == 409:  # a parallel first request created it; read that one
            return self.load()
        if status not in (200, 201) or not created:
            raise StoreError(f"Could not create planner ({status})")
        self.version = created[0]["version"]
        return doc

    def save(self, data: dict[str, Any]) -> None:
        if self.version is None:
            raise StoreError("save before load")
        data.setdefault("meta", {})["last_updated_at"] = _now()
        uid = urllib.parse.quote(self.user_id, safe="")
        status, rows = self._call(
            "PATCH", f"?user_id=eq.{uid}&version=eq.{self.version}",
            {"data": data, "version": self.version + 1, "updated_at": _now()}, prefer="return=representation")
        if status not in (200, 204):
            raise StoreError(f"Could not save planner ({status})")
        if not rows:
            raise StoreConflict("Your planner changed in another tab. Reload and try again.")
        self.version += 1
