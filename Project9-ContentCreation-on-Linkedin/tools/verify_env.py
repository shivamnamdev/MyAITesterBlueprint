"""Phase 2 Handshake: Verify .env configuration."""

from pathlib import Path
import os

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = PROJECT_ROOT / ".env"

REQUIRED_VARS = [
    ("GEMINI_API_KEY", "Gemini API (Text + Nano Banana Image Generation)"),
    ("LINKEDIN_ACCESS_TOKEN", "LinkedIn OAuth 2.0 Access Token"),
]

OPTIONAL_VARS = [
    ("GROQ_API_KEY", "Groq API (Optional fast text generation)"),
    ("ELEVENLABS_API_KEY", "ElevenLabs API (Image generation)"),
    ("LINKEDIN_PERSON_URN", "LinkedIn Person URN (auto-fetched if blank)"),
    ("LINKEDIN_CLIENT_ID", "LinkedIn OAuth Client ID"),
    ("LINKEDIN_CLIENT_SECRET", "LinkedIn OAuth Client Secret"),
    ("TAVILY_API_KEY", "Tavily Web Search (optional trend enhancer)"),
    ("CRON_SECRET", "Secret token for /api/cron/run"),
]


def load_env_file(path: Path) -> None:
    """Load key=value pairs from .env into os.environ without external deps."""
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def main() -> int:
    load_env_file(ENV_PATH)
    print(f"Checking environment: {ENV_PATH} (exists={ENV_PATH.exists()})\n")

    missing_required = 0
    print("=== REQUIRED ===")
    for key, desc in REQUIRED_VARS:
        val = os.getenv(key, "").strip()
        status = "SET" if val else "MISSING"
        if not val:
            missing_required += 1
        print(f"  [{status:7}] {key:24} - {desc}")

    print("\n=== OPTIONAL ===")
    for key, desc in OPTIONAL_VARS:
        val = os.getenv(key, "").strip()
        status = "SET" if val else "UNSET"
        print(f"  [{status:7}] {key:24} - {desc}")

    return 1 if missing_required else 0


if __name__ == "__main__":
    raise SystemExit(main())

