"""Phase 2 Handshake: Verify optional GROQ_API_KEY connectivity."""

import json
import os
import urllib.request
from pathlib import Path
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    load_env_file(PROJECT_ROOT / ".env")
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        print("[SKIP] GROQ_API_KEY is not set in .env (optional)")
        return 0

    url = "https://api.groq.com/openai/v1/chat/completions"
    payload = json.dumps({
        "model": "openai/gpt-oss-120b",
        "messages": [{"role": "user", "content": "Reply with exactly: GROQ_HANDSHAKE_OK"}],
        "max_tokens": 50,
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "Project9-LinkedInAI/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = data["choices"][0]["message"]["content"].strip()
        print(f"[OK] Groq API responded: {text}")
        return 0
    except Exception as exc:
        print(f"[FAIL] Groq API handshake failed: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

