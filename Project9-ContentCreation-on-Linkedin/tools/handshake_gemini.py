"""Phase 2 Handshake: Verify GEMINI_API_KEY connectivity."""

import json
import os
import urllib.request
from pathlib import Path
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    load_env_file(PROJECT_ROOT / ".env")
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("[SKIP] GEMINI_API_KEY is not set in .env")
        return 1

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key={api_key}"
    payload = json.dumps({
        "contents": [{"parts": [{"text": "Reply with exactly: GEMINI_HANDSHAKE_OK"}]}]
    }).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
        print(f"[OK] Gemini API responded: {text}")
        return 0
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        print(f"[FAIL] Gemini API handshake failed: {exc} | {body[:300]}")
        return 1
    except Exception as exc:
        print(f"[FAIL] Gemini API handshake failed: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

