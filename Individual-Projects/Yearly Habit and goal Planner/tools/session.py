#!/usr/bin/env python3
"""Sign-in for the cloud app: Google ID token check and our own signed session tokens.

SOP: architecture/08_cloud_multi_user.md
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
import urllib.parse
from typing import Any

from store import AuthError, StoreError, Http, urllib_http

SESSION_DAYS = 7
GOOGLE_ISSUERS = ("accounts.google.com", "https://accounts.google.com")


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def session_secret() -> bytes:
    secret = os.environ.get("SESSION_SECRET", "")
    if len(secret) < 32:
        raise StoreError("Cloud mode needs SESSION_SECRET (32 or more characters)")
    return secret.encode("utf-8")


def _sign(secret: bytes, body: str) -> str:
    return _b64(hmac.new(secret, body.encode("ascii"), hashlib.sha256).digest())


def issue_token(user_id: str, email: str, now: float | None = None, days: int = SESSION_DAYS, name: str = "") -> tuple[str, int]:
    exp = int((now if now is not None else time.time()) + days * 86400)
    body = _b64(json.dumps({"sub": user_id, "email": email, "name": name, "exp": exp}, separators=(",", ":")).encode())
    return f"v1.{body}.{_sign(session_secret(), 'v1.' + body)}", exp


def verify_token(token: str, now: float | None = None) -> dict[str, Any]:
    """Return the claims of a valid session token or raise AuthError. Never touches the network."""
    if not isinstance(token, str):
        raise AuthError("Sign in required")
    try:
        version, body, sig = token.split(".")
    except ValueError:
        raise AuthError("Sign in required") from None
    secret = session_secret()
    if version != "v1" or not hmac.compare_digest(sig, _sign(secret, f"v1.{body}")):
        raise AuthError("Sign in required")
    try:
        claims = json.loads(_unb64(body))
    except (ValueError, UnicodeDecodeError):
        raise AuthError("Sign in required") from None
    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub or not isinstance(claims.get("exp"), int):
        raise AuthError("Sign in required")
    if claims["exp"] <= (now if now is not None else time.time()):
        raise AuthError("Your session ended. Please sign in again.")
    return claims


def tokeninfo_url() -> str:
    return os.environ.get("GOOGLE_TOKENINFO_URL", "https://oauth2.googleapis.com/tokeninfo")


def verify_google_credential(credential: str, http: Http = urllib_http, now: float | None = None) -> dict[str, str]:
    """Ask Google to validate an ID token, then check audience, issuer, expiry and email. Returns {sub, email}."""
    client_id = os.environ.get("GOOGLE_CLIENT_ID", "")
    if not client_id:
        raise StoreError("Cloud mode needs GOOGLE_CLIENT_ID")
    if not isinstance(credential, str) or not credential or len(credential) > 4096:
        raise AuthError("Google sign-in failed")
    status, body = http("GET", f"{tokeninfo_url()}?id_token={urllib.parse.quote(credential, safe='')}", {}, None)
    if status != 200:
        raise AuthError("Google sign-in failed")
    info = json.loads(body)
    try:
        expired = int(info.get("exp", 0)) <= (now if now is not None else time.time())
    except (TypeError, ValueError):
        expired = True
    if (info.get("aud") != client_id or info.get("iss") not in GOOGLE_ISSUERS or expired
            or str(info.get("email_verified")).lower() != "true" or not info.get("sub") or not info.get("email")):
        raise AuthError("Google sign-in failed")
    email = str(info["email"]).lower()
    allowed = [e.strip().lower() for e in os.environ.get("ALLOWED_EMAILS", "").split(",") if e.strip()]
    if allowed and email not in allowed:
        raise PermissionError("This planner is invite-only and your email is not on the list.")
    name = str(info.get("given_name") or str(info.get("name") or "").split(" ")[0])[:40]
    return {"sub": str(info["sub"]), "email": email, "name": name}


def user_id_from_google_sub(sub: str) -> str:
    return "g-" + "".join(c for c in sub if c.isalnum())
