#!/usr/bin/env python3
"""One-off: copy a local planner_data.json into ONE signed-up user's cloud planner. SOP: architecture/08_cloud_multi_user.md

The person signs in once on the deployed site first (that creates their empty planner and records their email).
Then, on your machine, with the Upstash credentials in .env:

    python3 tools/import_user_data.py you@gmail.com            # imports data/planner_data.json

Refuses if that planner already has months. Writes only that user's planner.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import store as storemod  # noqa: E402
from env_loader import load_env  # noqa: E402

DEFAULT_FILE = Path(__file__).resolve().parent.parent / "data" / "planner_data.json"


def import_data(email: str, local_file: Path) -> dict[str, int]:
    uid = storemod.user_id_for_email(email)
    if not uid:
        raise SystemExit(f"{email} has not signed in to the cloud app yet. Sign in once on the site, then run this again.")
    store = storemod.UpstashStore(uid)
    doc = store.load()
    if doc.get("months"):
        raise SystemExit("Refusing to import: this planner already has months. Nothing was changed.")
    incoming = json.loads(local_file.read_text(encoding="utf-8"))
    if not isinstance(incoming.get("months"), list) or not incoming["months"]:
        raise SystemExit(f"{local_file} has no months to import. Nothing was changed.")
    incoming.setdefault("meta", {})["imported_at"] = storemod._now()
    store.save(incoming)
    return {"months": len(incoming["months"]), "goals": len(incoming.get("goals", []))}


def main() -> None:
    load_env()
    if len(sys.argv) != 2 or "@" not in sys.argv[1]:
        raise SystemExit("Usage: python3 tools/import_user_data.py you@example.com")
    try:
        counts = import_data(sys.argv[1], DEFAULT_FILE)
    except storemod.StoreError as err:
        raise SystemExit(f"Missing or wrong storage settings in .env: {err}")
    print(f"Imported {counts['months']} months and {counts['goals']} goals into that account.")


if __name__ == "__main__":
    main()
