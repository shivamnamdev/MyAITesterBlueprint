#!/usr/bin/env python3
"""One-off: copy a local planner_data.json into ONE user's cloud planner. SOP: architecture/08_cloud_multi_user.md

Signs in with the user's own email and password (from .env) and writes through their own token, so
row-level security applies. Never uses a service key. Refuses if the account already has months.

    python3 tools/import_user_data.py            # imports data/planner_data.json
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import store as storemod  # noqa: E402
from env_loader import load_env  # noqa: E402

DEFAULT_FILE = Path(__file__).resolve().parent.parent / "data" / "planner_data.json"


def sign_in(base: str, anon: str, email: str, password: str, http=storemod.urllib_http) -> tuple[str, str]:
    status, body = http("POST", f"{base}/auth/v1/token?grant_type=password",
                        {"apikey": anon, "Content-Type": "application/json"},
                        json.dumps({"email": email, "password": password}).encode())
    if status != 200:
        raise storemod.AuthError("Sign-in failed: check the email and password")
    j = json.loads(body)
    return j["access_token"], j["user"]["id"]


def import_data(store: storemod.SupabaseStore, local_file: Path) -> dict[str, int]:
    doc = store.load()
    if doc.get("months"):
        raise SystemExit("Refusing to import: this account already has planner months. Nothing was changed.")
    incoming = json.loads(local_file.read_text(encoding="utf-8"))
    if not isinstance(incoming.get("months"), list) or not incoming["months"]:
        raise SystemExit(f"{local_file} has no months to import. Nothing was changed.")
    incoming.setdefault("meta", {})["imported_at"] = storemod._now()
    store.save(incoming)
    return {"months": len(incoming["months"]), "goals": len(incoming.get("goals", []))}


def main() -> None:
    load_env()
    need = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "PLANNER_IMPORT_EMAIL", "PLANNER_IMPORT_PASSWORD"]
    missing = [k for k in need if not os.environ.get(k)]
    if missing:
        raise SystemExit("Missing in .env: " + ", ".join(missing))
    base = os.environ["SUPABASE_URL"].rstrip("/")
    anon = os.environ["SUPABASE_ANON_KEY"]
    token, uid = sign_in(base, anon, os.environ["PLANNER_IMPORT_EMAIL"], os.environ["PLANNER_IMPORT_PASSWORD"])
    counts = import_data(storemod.SupabaseStore(base, anon, token, uid), DEFAULT_FILE)
    print(f"Imported {counts['months']} months and {counts['goals']} goals into your account.")


if __name__ == "__main__":
    main()
