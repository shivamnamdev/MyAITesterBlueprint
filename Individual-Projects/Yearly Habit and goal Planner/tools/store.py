#!/usr/bin/env python3
"""Where a planner document is loaded from and saved to. SOP: architecture/08_cloud_multi_user.md

FileStore     local single-user app: data/planner_data.json (unchanged behaviour).
UpstashStore  cloud multi-user: one Redis hash per user; the key is built from the verified user id only.
"""

from __future__ import annotations

import datetime as dt
import base64
import json
import os
import urllib.error
import urllib.request
import zlib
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


KEY_PREFIX = "habit-planner:v1:"
EMAIL_PREFIX = "habit-planner:email:"

# Atomic create-if-missing and compare-and-set save. Return 1 on success, 0 on conflict.
CREATE_LUA = "if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end redis.call('HSET', KEYS[1], 'v', ARGV[1], 'd', ARGV[2]) return 1"
SAVE_LUA = "if redis.call('HGET', KEYS[1], 'v') ~= ARGV[1] then return 0 end redis.call('HSET', KEYS[1], 'v', ARGV[2], 'd', ARGV[3]) return 1"


def upstash_config() -> tuple[str, str]:
    url = (os.environ.get("UPSTASH_REDIS_REST_URL") or os.environ.get("KV_REST_API_URL") or "").rstrip("/")
    token = os.environ.get("UPSTASH_REDIS_REST_TOKEN") or os.environ.get("KV_REST_API_TOKEN") or ""
    if not url or not token:
        raise StoreError("Cloud mode needs UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN")
    return url, token


def redis_cmd(url: str, token: str, command: list, http: Http = urllib_http) -> Any:
    status, body = http("POST", url, {"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                        json.dumps(command).encode())
    if status != 200:
        raise StoreError(f"Database error ({status})")
    reply = json.loads(body)
    if reply.get("error"):
        raise StoreError("Database error")
    return reply.get("result")


def pack(doc: dict[str, Any]) -> str:
    return base64.b64encode(zlib.compress(json.dumps(doc, ensure_ascii=False).encode("utf-8"), 6)).decode("ascii")


def unpack(blob: str) -> dict[str, Any]:
    return json.loads(zlib.decompress(base64.b64decode(blob)).decode("utf-8"))


class UpstashStore:
    def __init__(self, user_id: str, url: str | None = None, token: str | None = None, http: Http = urllib_http):
        if not user_id or ":" in user_id or " " in user_id:
            raise ValueError("bad user id")
        self.user_id = user_id
        self.url, self.token = (url, token) if url and token else upstash_config()
        self.http = http
        self.key = f"{KEY_PREFIX}{user_id}"
        self.version: int | None = None

    def _cmd(self, command: list) -> Any:
        return redis_cmd(self.url, self.token, command, self.http)

    def load(self) -> dict[str, Any]:
        v, d = self._cmd(["HMGET", self.key, "v", "d"])
        if v is not None and d is not None:
            self.version = int(v)
            return command_parser.ensure_flow_fields(unpack(d))
        doc = new_user_doc()
        if self._cmd(["EVAL", CREATE_LUA, 1, self.key, "1", pack(doc)]) != 1:
            return self.load()  # a parallel first request created it; read that one
        self.version = 1
        return doc

    def save(self, data: dict[str, Any]) -> None:
        if self.version is None:
            raise StoreError("save before load")
        data.setdefault("meta", {})["last_updated_at"] = _now()
        ok = self._cmd(["EVAL", SAVE_LUA, 1, self.key, str(self.version), str(self.version + 1), pack(data)])
        if ok != 1:
            raise StoreConflict("Your planner changed in another tab. Reload and try again.")
        self.version += 1


def remember_email(email: str, user_id: str, http: Http = urllib_http) -> None:
    url, token = upstash_config()
    redis_cmd(url, token, ["SET", f"{EMAIL_PREFIX}{email.lower()}", user_id], http)


def user_id_for_email(email: str, http: Http = urllib_http) -> str | None:
    url, token = upstash_config()
    return redis_cmd(url, token, ["GET", f"{EMAIL_PREFIX}{email.lower()}"], http)
