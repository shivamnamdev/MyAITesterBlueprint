"""Session tokens and Google ID-token checks (SOP 08)."""

import json
import os
import time
import unittest
from unittest import mock

from tests import helpers  # noqa: F401
import session as ses
import store as storemod
from tests.fake_cloud import CLIENT_ID, SESSION_SECRET, FakeCloud


class TokenTests(unittest.TestCase):
    def setUp(self):
        p = mock.patch.dict(os.environ, {"SESSION_SECRET": SESSION_SECRET})
        p.start()
        self.addCleanup(p.stop)

    def test_round_trip(self):
        tok, exp = ses.issue_token("g-123", "a@x.test")
        claims = ses.verify_token(tok)
        self.assertEqual((claims["sub"], claims["email"], claims["exp"]), ("g-123", "a@x.test", exp))

    def test_expires_after_seven_days(self):
        now = 1_000_000
        tok, exp = ses.issue_token("g-1", "a@x.test", now=now)
        self.assertEqual(exp, now + 7 * 86400)
        ses.verify_token(tok, now=exp - 1)
        with self.assertRaises(storemod.AuthError):
            ses.verify_token(tok, now=exp)

    def test_tampering_is_rejected(self):
        tok, _ = ses.issue_token("g-victim", "v@x.test")
        v, body, sig = tok.split(".")
        forged_body = ses._b64(json.dumps({"sub": "g-attacker", "email": "v@x.test", "exp": 9999999999}).encode())
        for bad in [f"{v}.{forged_body}.{sig}", f"{v}.{body}.{sig[:-2]}AA", f"v2.{body}.{sig}", f"{v}.{body}", "", "a.b.c",
                    "not a token", f"{v}.{body}.{sig}.extra", f"{v}..{sig}"]:
            with self.assertRaises(storemod.AuthError, msg=bad):
                ses.verify_token(bad)

    def test_token_signed_with_another_secret_is_rejected(self):
        with mock.patch.dict(os.environ, {"SESSION_SECRET": "x" * 40}):
            tok, _ = ses.issue_token("g-1", "a@x.test")
        with self.assertRaises(storemod.AuthError):
            ses.verify_token(tok)

    def test_non_string_input_is_rejected(self):
        for bad in (None, 5, b"x"):
            with self.assertRaises(storemod.AuthError):
                ses.verify_token(bad)

    def test_missing_or_short_secret_refuses_to_work(self):
        for secret in ("", "short"):
            with mock.patch.dict(os.environ, {"SESSION_SECRET": secret}):
                with self.assertRaises(storemod.StoreError):
                    ses.issue_token("g-1", "a@x.test")
                with self.assertRaises(storemod.StoreError):
                    ses.verify_token("v1.a.b")

    def test_user_id_is_safe_for_a_redis_key(self):
        self.assertEqual(ses.user_id_from_google_sub("1234567890"), "g-1234567890")
        self.assertEqual(ses.user_id_from_google_sub("12:34 56*"), "g-123456")


class GoogleTests(unittest.TestCase):
    def setUp(self):
        self.cloud = FakeCloud()
        self.addCleanup(self.cloud.stop)
        p = mock.patch.dict(os.environ, self.cloud.env())
        p.start()
        self.addCleanup(p.stop)
        self.cloud.add_google_user("good", "111", "Alice@X.test")

    def test_valid_credential(self):
        self.assertEqual(ses.verify_google_credential("good"), {"sub": "111", "email": "alice@x.test", "name": ""})

    def test_rejections(self):
        c = self.cloud
        c.add_google_user("wrong-aud", "2", "b@x.test", aud="someone-elses-app")
        c.add_google_user("wrong-iss", "3", "b@x.test", iss="https://evil.example")
        c.add_google_user("expired", "4", "b@x.test", exp=str(int(time.time()) - 5))
        c.add_google_user("unverified", "5", "b@x.test", email_verified="false")
        c.add_google_user("no-sub", "", "b@x.test")
        c.add_google_user("no-email", "6", "")
        c.add_google_user("bad-exp", "7", "b@x.test", exp="soon")
        for cred in ("wrong-aud", "wrong-iss", "expired", "unverified", "no-sub", "no-email", "bad-exp", "unknown", "", None, 5, "x" * 5000):
            with self.assertRaises(storemod.AuthError, msg=str(cred)[:20]):
                ses.verify_google_credential(cred)

    def test_first_name_comes_from_given_name_then_name_then_nothing(self):
        c = self.cloud
        c.add_google_user("gn", "10", "a@x.test", given_name="Priya", name="Priya Sharma")
        c.add_google_user("n", "11", "b@x.test", name="Sam Lee")
        c.add_google_user("none", "12", "c@x.test")
        self.assertEqual([ses.verify_google_credential(x)["name"] for x in ("gn", "n", "none")], ["Priya", "Sam", ""])

    def test_name_is_carried_in_the_session_token(self):
        with mock.patch.dict(os.environ, {"SESSION_SECRET": SESSION_SECRET}):
            tok, _ = ses.issue_token("g-1", "a@x.test", name="Priya")
            self.assertEqual(ses.verify_token(tok)["name"], "Priya")
            self.assertEqual(ses.verify_token(ses.issue_token("g-1", "a@x.test")[0])["name"], "")

    def test_google_issuer_without_scheme_is_accepted(self):
        self.cloud.add_google_user("short-iss", "8", "c@x.test", iss="accounts.google.com")
        self.assertEqual(ses.verify_google_credential("short-iss")["sub"], "8")

    def test_allowlist(self):
        with mock.patch.dict(os.environ, {"ALLOWED_EMAILS": "alice@x.test, bob@x.test"}):
            ses.verify_google_credential("good")
            self.cloud.add_google_user("stranger", "9", "eve@x.test")
            with self.assertRaises(PermissionError):
                ses.verify_google_credential("stranger")

    def test_missing_client_id_refuses(self):
        with mock.patch.dict(os.environ, {"GOOGLE_CLIENT_ID": ""}):
            with self.assertRaises(storemod.StoreError):
                ses.verify_google_credential("good")


if __name__ == "__main__":
    unittest.main()
