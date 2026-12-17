"""Phase 2 Helper: Local OAuth 2.0 flow to obtain LINKEDIN_ACCESS_TOKEN cleanly.

Prerequisites:
1. Add http://localhost:8085/callback to your LinkedIn App's Authorized redirect URLs.
2. Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in .env.
"""

import http.server
import json
import os
import secrets
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent
REDIRECT_URI = "http://localhost:8085/callback"
SCOPES = "openid profile w_member_social"


def exchange_code_for_token(code: str, client_id: str, client_secret: str) -> dict:
    data = urllib.parse.urlencode({
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": REDIRECT_URI,
        "client_id": client_id,
        "client_secret": client_secret,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://www.linkedin.com/oauth/v2/accessToken",
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_person_urn(access_token: str) -> str:
    req = urllib.request.Request(
        "https://api.linkedin.com/v2/userinfo",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    sub = data.get("sub", "")
    return f"urn:li:person:{sub}" if sub else ""


def main() -> int:
    load_env_file(PROJECT_ROOT / ".env")
    client_id = os.getenv("LINKEDIN_CLIENT_ID", "").strip()
    client_secret = os.getenv("LINKEDIN_CLIENT_SECRET", "").strip()

    if not client_id or not client_secret:
        print("[ERROR] Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in .env first.")
        return 1

    state = secrets.token_urlsafe(16)
    result = {"code": None, "error": None}

    class CallbackHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != "/callback":
                self.send_response(404)
                self.end_headers()
                return
            params = urllib.parse.parse_qs(parsed.query)
            if params.get("state", [""])[0] != state:
                result["error"] = "State mismatch"
            elif "error" in params:
                result["error"] = params.get("error_description", params["error"])[0]
            else:
                result["code"] = params.get("code", [None])[0]

            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            msg = "Authorization received! You can close this tab and return to the terminal."
            if result["error"]:
                msg = f"Authorization failed: {result['error']}"
            self.wfile.write(f"<html><body><h2>{msg}</h2></body></html>".encode("utf-8"))

        def log_message(self, format, *args):
            return

    auth_url = "https://www.linkedin.com/oauth/v2/authorization?" + urllib.parse.urlencode({
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": REDIRECT_URI,
        "state": state,
        "scope": SCOPES,
    })

    server = http.server.HTTPServer(("localhost", 8085), CallbackHandler)
    print(f"Opening browser for LinkedIn OAuth...\nIf it doesn't open, visit:\n{auth_url}\n")
    webbrowser.open(auth_url)

    while result["code"] is None and result["error"] is None:
        server.handle_request()
    server.server_close()

    if result["error"] or not result["code"]:
        print(f"[FAIL] OAuth failed: {result['error']}")
        return 1

    token_data = exchange_code_for_token(result["code"], client_id, client_secret)
    access_token = token_data.get("access_token", "")
    expires_in = token_data.get("expires_in", 0)
    urn = fetch_person_urn(access_token) if access_token else ""

    print("\n[OK] Copy these into Project9-ContentCreation-on-Linkedin/.env:\n")
    print(f"LINKEDIN_ACCESS_TOKEN={access_token}")
    print(f"LINKEDIN_PERSON_URN={urn}")
    print(f"\n(Token valid for ~{int(expires_in) // 86400} days)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

