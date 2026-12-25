#!/usr/bin/env python3
"""Personal device tokens for /api/ingest. SOP: architecture/13_byod_device_ingest.md

Only the SHA-256 of a token is stored, and never inside the planner document (so /api/data cannot leak it).
Two maps: lookup[hash] -> user id ("" once revoked) and registry[user id] -> list of {id, label, hash, created}.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import secrets
import time
from pathlib import Path
from typing import Any, Callable

import store as storemod

PREFIX = "nap_"
MAX_TOKENS = 5
LOOKUP_KEY = "habit-planner:devtok:"
REGISTRY_KEY = "habit-planner:devtoks:"
RATE_KEY = "habit-planner:devrate:"
RATE_LIMIT = 60  # accepted pushes per key per UTC hour (SOP 13 phase 1)
RATE_WINDOW = 3600
LAST_USED_EVERY_S = 60


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_token() -> str:
    return PREFIX + secrets.token_urlsafe(32)


class FileBackend:
    """Local single-user mode: one small JSON file next to the planner data."""

    def __init__(self, path: Path):
        self.path = Path(path)

    def _read(self) -> dict[str, str]:
        try:
            return json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def get(self, key: str) -> str | None:
        return self._read().get(key)

    def set(self, key: str, value: str) -> None:
        doc = self._read()
        doc[key] = value
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(doc), encoding="utf-8")
        tmp.replace(self.path)


class UpstashBackend:
    def __init__(self, http: storemod.Http = storemod.urllib_http):
        self.http = http

    def get(self, key: str) -> str | None:
        url, token = storemod.upstash_config()
        return storemod.redis_cmd(url, token, ["GET", key], self.http)

    def set(self, key: str, value: str) -> None:
        url, token = storemod.upstash_config()
        storemod.redis_cmd(url, token, ["SET", key, value], self.http)


class DeviceTokens:
    def __init__(self, backend: FileBackend | UpstashBackend, now: Callable[[], str] | None = None,
                 clock: Callable[[], float] | None = None):
        self.b = backend
        self.now = now or (lambda: dt.datetime.now(dt.timezone.utc).isoformat())
        self.clock = clock or time.time

    def _registry(self, uid: str) -> list[dict[str, Any]]:
        try:
            rows = json.loads(self.b.get(REGISTRY_KEY + uid) or "[]")
        except ValueError:
            return []
        return rows if isinstance(rows, list) else []

    @staticmethod
    def _public(row: dict[str, Any]) -> dict[str, Any]:
        return {"id": row["id"], "label": row["label"], "created": row["created"], "last_used": row.get("last_used")}

    def list(self, uid: str) -> list[dict[str, Any]]:
        return [self._public(r) for r in self._registry(uid)]

    def create(self, uid: str, label: str) -> tuple[str, dict[str, Any]]:
        label = " ".join(str(label or "").split())[:40] or "My device"
        rows = self._registry(uid)
        if len(rows) >= MAX_TOKENS:
            raise ValueError(f"You can have up to {MAX_TOKENS} device tokens. Revoke one first.")
        token = new_token()
        row = {"id": secrets.token_hex(4), "label": label, "hash": hash_token(token), "created": self.now()}
        self.b.set(LOOKUP_KEY + row["hash"], uid)
        self.b.set(REGISTRY_KEY + uid, json.dumps(rows + [row]))
        return token, self._public(row)

    def revoke(self, uid: str, token_id: str) -> bool:
        rows = self._registry(uid)
        row = next((r for r in rows if r.get("id") == token_id), None)
        if row is None:
            return False
        self.b.set(LOOKUP_KEY + row["hash"], "")  # revoked: lookups return nothing
        self.b.set(REGISTRY_KEY + uid, json.dumps([r for r in rows if r is not row]))
        return True

    def resolve(self, token: str) -> str | None:
        if not isinstance(token, str) or not token.startswith(PREFIX) or len(token) > 100:
            return None
        return self.b.get(LOOKUP_KEY + hash_token(token)) or None

    def touch(self, uid: str, token: str) -> tuple[bool, int]:
        """Count one push for this key. Returns (allowed, retry_after_seconds); stamps last_used when allowed."""
        digest = hash_token(token)
        ts = self.clock()
        window = int(ts // RATE_WINDOW)
        try:
            rec = json.loads(self.b.get(RATE_KEY + digest) or "{}")
        except ValueError:
            rec = {}
        count = rec.get("n", 0) if rec.get("w") == window and isinstance(rec.get("n"), int) else 0
        if count >= RATE_LIMIT:
            return False, int((window + 1) * RATE_WINDOW - ts) + 1
        self.b.set(RATE_KEY + digest, json.dumps({"w": window, "n": count + 1}))
        rows = self._registry(uid)
        row = next((r for r in rows if r.get("hash") == digest), None)
        if row is not None:
            prev = row.get("last_used")
            try:
                age = (dt.datetime.fromisoformat(self.now()) - dt.datetime.fromisoformat(prev)).total_seconds() if prev else None
            except ValueError:
                age = None
            if age is None or age >= LAST_USED_EVERY_S:
                row["last_used"] = self.now()
                self.b.set(REGISTRY_KEY + uid, json.dumps(rows))
        return True, 0
