"""Phase 2 Handshake: Verify LINKEDIN_ACCESS_TOKEN and discover Person URN."""

import json
import os
import urllib.request
from pathlib import Path
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    load_env_file(PROJECT_ROOT / ".env")
    token = os.getenv("LINKEDIN_ACCESS_TOKEN", "").strip()
    if not token:
        print("[SKIP] LINKEDIN_ACCESS_TOKEN is not set in .env")
        return 1

    url = "https://api.linkedin.com/v2/userinfo"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "User-Agent": "Project9-LinkedInAI/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        sub = data.get("sub", "")
        name = data.get("name", "Unknown")
        urn = f"urn:li:person:{sub}" if sub else "Unknown"
        print(f"[OK] LinkedIn authenticated as: {name}")
        print(f"     LINKEDIN_PERSON_URN={urn}")
        return 0
    except Exception as exc:
        print(f"[FAIL] LinkedIn API handshake failed: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

