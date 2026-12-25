"""Cloud mode (SOP 08): login required, one private planner per user, never touches the workbook or local file."""

import http.client
import json
import os
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from tests import helpers  # noqa: F401  (puts tools/ on sys.path)
import server
import session as ses
import store as storemod
from tests.fake_cloud import CLIENT_ID, FakeCloud


class CloudCase(unittest.TestCase):
    def setUp(self):
        self.cloud = FakeCloud()
        self.tmp = tempfile.TemporaryDirectory()
        self.local_file = Path(self.tmp.name) / "planner_data.json"
        self.local_file.write_text('{"local": "must never be served"}')
        self.patches = [mock.patch.dict(os.environ, self.cloud.env()), mock.patch.object(server, "DATA_FILE", self.local_file)]
        for p in self.patches:
            p.start()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.PlannerHandler)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        for p in self.patches:
            p.stop()
        self.cloud.stop()
        self.tmp.cleanup()

    def call(self, method, path, body=None, token=None, headers=None, raw=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        h = dict(headers or {})
        if token:
            h["Authorization"] = f"Bearer {token}"
        c.request(method, path, body=raw if raw is not None else (json.dumps(body) if body is not None else None), headers=h)
        r = c.getresponse()
        data = r.read()
        c.close()
        try:
            return r.status, json.loads(data)
        except ValueError:
            return r.status, data

    def sign_in(self, name, email=None):
        """Register a Google account with the fake and sign in through the real endpoint. Returns (user id, token)."""
        email = email or f"{name}@x.test"
        self.cloud.add_google_user(f"cred-{name}", f"sub-{name}", email)
        code, resp = self.call("POST", "/api/auth/google", {"credential": f"cred-{name}"})
        self.assertEqual(code, 200, resp)
        return ses.user_id_from_google_sub(f"sub-{name}"), resp["token"]

    def start_month(self, token, month_id="2026-12"):
        return self.call("POST", "/api/month/start", {"month_id": month_id}, token)

    def add_habit(self, token, month_id, name):
        return self.call("POST", "/api/habit/add", {"month_id": month_id, "name": name, "goal": 20}, token)


class SignInTests(CloudCase):
    def test_config_exposes_only_the_public_client_id(self):
        code, cfg = self.call("GET", "/api/config")
        self.assertEqual((code, cfg), (200, {"cloud": True, "google_client_id": CLIENT_ID}))

    def test_sign_in_returns_a_session_for_the_google_account(self):
        uid, tok = self.sign_in("alice")
        claims = ses.verify_token(tok)
        self.assertEqual((claims["sub"], claims["email"]), (uid, "alice@x.test"))
        self.assertEqual(self.cloud.strings[storemod.EMAIL_PREFIX + "alice@x.test"], uid)

    def test_sign_in_returns_the_first_name_for_the_greeting(self):
        self.cloud.add_google_user("cred-p", "sub-p", "p@x.test", given_name="Priya")
        code, resp = self.call("POST", "/api/auth/google", {"credential": "cred-p"})
        self.assertEqual((code, resp["name"], ses.verify_token(resp["token"])["name"]), (200, "Priya", "Priya"))

    def test_bad_google_credentials_get_no_session(self):
        self.cloud.add_google_user("other-app", "1", "a@x.test", aud="another-app")
        for cred in ("unknown", "other-app", "", None):
            code, resp = self.call("POST", "/api/auth/google", {"credential": cred})
            self.assertEqual(code, 401, cred)
            self.assertNotIn("token", resp)
        self.assertEqual(self.call("POST", "/api/auth/google", raw="{nope")[0], 400)
        self.assertEqual(self.cloud.hashes, {})

    def test_invite_list_blocks_other_emails(self):
        with mock.patch.dict(os.environ, {"ALLOWED_EMAILS": "alice@x.test"}):
            self.sign_in("alice")
            self.cloud.add_google_user("cred-eve", "sub-eve", "eve@x.test")
            code, resp = self.call("POST", "/api/auth/google", {"credential": "cred-eve"})
        self.assertEqual(code, 403)
        self.assertNotIn("token", resp)

    def test_health_is_public_and_has_no_user_data(self):
        code, body = self.call("GET", "/api/health")
        self.assertEqual((code, set(body)), (200, {"status", "time"}))

    def test_missing_server_config_is_reported_without_leaking_secrets(self):
        for var in ("SESSION_SECRET", "GOOGLE_CLIENT_ID", "UPSTASH_REDIS_REST_TOKEN"):
            with mock.patch.dict(os.environ, {var: ""}):
                _, tok = (None, None)
                code, resp = self.call("GET", "/api/data", token="v1.a.b")
                self.assertIn(code, (401, 503), var)
                blob = json.dumps(resp)
                for secret in (os.environ.get("SESSION_SECRET", ""), "test-upstash-token"):
                    self.assertNotIn(secret or "\0", blob)


class AuthEnforcementTests(CloudCase):
    def test_every_data_endpoint_needs_a_valid_session(self):
        uid, good = self.sign_in("alice")
        expired, _ = ses.issue_token(uid, "a@x.test", now=1000)
        forged = good.rsplit(".", 1)[0] + ".AAAA"
        endpoints = [("GET", "/api/data", None), ("POST", "/api/habit/add", {"month_id": "x", "name": "y"}),
                     ("POST", "/api/month/start", {"month_id": "2026-12"}), ("POST", "/api/vitals", {"water": 1}),
                     ("POST", "/api/command", {"text": "add task: x"}), ("POST", "/api/goal/delete", {"goal_id": "g"}),
                     ("POST", "/api/habit/toggle", {}), ("POST", "/api/sync/excel", {})]
        before = json.dumps(self.cloud.hashes, sort_keys=True)
        for method, path, body in endpoints:
            for label, token, headers in [("no token", None, None), ("garbage", "nope", None), ("expired", expired, None),
                                          ("forged", forged, None), ("basic scheme", None, {"Authorization": f"Basic {good}"})]:
                code, resp = self.call(method, path, body, token, headers)
                self.assertEqual(code, 401, f"{method} {path} with {label}: {resp}")
                self.assertEqual(resp.get("auth"), "required")
        self.assertEqual(json.dumps(self.cloud.hashes, sort_keys=True), before)

    def test_local_file_is_never_used(self):
        _, tok = self.sign_in("alice")
        code, data = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 200)
        self.assertNotIn("local", data)
        self.assertEqual(self.local_file.read_text(), '{"local": "must never be served"}')

    def test_excel_sync_is_not_available(self):
        _, tok = self.sign_in("alice")
        self.assertEqual(self.call("POST", "/api/sync/excel", {"mode": "merge"}, tok)[0], 404)


class NewUserTests(CloudCase):
    def test_new_user_gets_an_empty_planner_without_the_workbook(self):
        _, tok = self.sign_in("alice")
        with mock.patch.object(server.parse_workbook, "parse_workbook", side_effect=AssertionError("workbook parsed")):
            code, data = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 200)
        self.assertEqual((data["months"], data["goals"], len(data["side_quests"])), ([], [], 5))

    def test_start_month_on_an_empty_planner_then_add_habits(self):
        _, tok = self.sign_in("alice")
        code, resp = self.start_month(tok)
        self.assertEqual(code, 200, resp)
        m = resp["data"]["months"][0]
        self.assertEqual((m["id"], m["days_in_month"], m["habits"]), ("2026-12", 31, []))
        self.assertEqual(self.add_habit(tok, "2026-12", "Walk")[0], 200)
        _, data = self.call("GET", "/api/data", token=tok)
        self.assertEqual([h["name"] for h in data["months"][0]["habits"]], ["Walk"])

    def test_signing_in_again_keeps_the_same_planner(self):
        uid, tok = self.sign_in("alice")
        self.start_month(tok)
        _, tok2 = self.sign_in("alice")
        _, data = self.call("GET", "/api/data", token=tok2)
        self.assertEqual([m["id"] for m in data["months"]], ["2026-12"])
        self.assertEqual(list(self.cloud.hashes), [storemod.KEY_PREFIX + uid])


class IsolationTests(CloudCase):
    def setUp(self):
        super().setUp()
        self.a_id, self.a = self.sign_in("alice")
        self.b_id, self.b = self.sign_in("bob")
        self.start_month(self.a)
        self.add_habit(self.a, "2026-12", "Alice secret habit")
        self.call("POST", "/api/vitals", {"word_of_year": "ALICEWORD"}, self.a)

    def test_user_b_sees_only_their_own_planner(self):
        code, data = self.call("GET", "/api/data", token=self.b)
        self.assertEqual((code, data["months"]), (200, []))
        blob = json.dumps(data)
        self.assertNotIn("Alice", blob)
        self.assertNotIn("ALICEWORD", blob)

    def test_user_b_cannot_change_user_a(self):
        self.start_month(self.b)
        self.add_habit(self.b, "2026-12", "Bob habit")
        _, a_data = self.call("GET", "/api/data", token=self.a)
        _, b_data = self.call("GET", "/api/data", token=self.b)
        self.assertEqual([h["name"] for h in a_data["months"][0]["habits"]], ["Alice secret habit"])
        self.assertEqual([h["name"] for h in b_data["months"][0]["habits"]], ["Bob habit"])
        self.assertEqual(a_data["vitals"]["word_of_year"], "ALICEWORD")
        self.assertNotIn("word_of_year", b_data["vitals"])

    def test_ids_in_the_request_are_ignored(self):
        for path, body in [("/api/habit/add", {"month_id": "2026-12", "name": "x", "user_id": self.a_id, "sub": self.a_id}),
                           ("/api/vitals", {"water": 3, "user_id": self.a_id}),
                           ("/api/month/start", {"month_id": "2027-01", "user_id": self.a_id})]:
            self.call("POST", path, body, self.b)
        _, a_data = self.call("GET", "/api/data", token=self.a)
        self.assertEqual([m["id"] for m in a_data["months"]], ["2026-12"])
        self.assertEqual([h["name"] for h in a_data["months"][0]["habits"]], ["Alice secret habit"])

    def test_query_string_cannot_select_another_user(self):
        code, data = self.call("GET", f"/api/data?user={self.a_id}&user_id={self.a_id}", token=self.b)
        self.assertEqual((code, data["months"]), (200, []))

    def test_redis_keys_touched_for_b_only_contain_bs_id(self):
        n = len(self.cloud.log)
        self.call("GET", "/api/data", token=self.b)
        self.start_month(self.b)
        self.call("POST", "/api/vitals", {"water": 2}, self.b)
        for cmd in self.cloud.log[n:]:
            keys = [str(x) for x in cmd[1:] if str(x).startswith("habit-planner:")]
            self.assertTrue(all(k == storemod.KEY_PREFIX + self.b_id for k in keys), cmd[:2])
            self.assertNotIn(self.a_id, json.dumps(cmd))

    def test_each_user_has_exactly_one_key(self):
        self.call("GET", "/api/data", token=self.b)
        self.assertEqual(set(self.cloud.hashes), {storemod.KEY_PREFIX + self.a_id, storemod.KEY_PREFIX + self.b_id})


class StoreTests(CloudCase):
    def store(self, uid):
        return storemod.UpstashStore(uid)

    def test_stale_save_is_a_conflict_and_does_not_overwrite(self):
        s1, s2 = self.store("g-1"), self.store("g-1")
        d1, d2 = s1.load(), s2.load()
        d1["vitals"]["book"] = "first"
        s1.save(d1)
        d2["vitals"]["book"] = "second"
        with self.assertRaises(storemod.StoreConflict):
            s2.save(d2)
        self.assertEqual(storemod.unpack(self.cloud.hashes[storemod.KEY_PREFIX + "g-1"]["d"])["vitals"]["book"], "first")
        self.assertEqual(self.cloud.hashes[storemod.KEY_PREFIX + "g-1"]["v"], "2")

    def test_conflict_reaches_the_client_as_409(self):
        uid, tok = self.sign_in("alice")
        self.start_month(tok)
        real = storemod.UpstashStore.save

        def racing(store_self, data):
            self.cloud.hashes[storemod.KEY_PREFIX + uid]["v"] = "99"  # someone else saved in between
            return real(store_self, data)

        with mock.patch.object(storemod.UpstashStore, "save", racing):
            code, resp = self.add_habit(tok, "2026-12", "x")
        self.assertEqual(code, 409, resp)

    def test_data_round_trips_with_unicode_and_stays_small(self):
        s = self.store("g-2")
        doc = s.load()
        doc["vitals"]["word_of_year"] = "ünï-中文-🙂"
        doc["blob"] = "x" * 700_000
        s.save(doc)
        again = self.store("g-2").load()
        self.assertEqual(again["vitals"]["word_of_year"], "ünï-中文-🙂")
        self.assertLess(len(self.cloud.hashes[storemod.KEY_PREFIX + "g-2"]["d"]), 20_000)

    def test_bad_user_ids_are_refused(self):
        for bad in ("", "a:b", "a b", None):
            with self.assertRaises(ValueError):
                storemod.UpstashStore(bad)

    def test_outage_is_a_503_not_a_crash(self):
        _, tok = self.sign_in("alice")
        self.cloud.fail_with = 500
        code, resp = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 503)
        self.assertIn("error", resp)

    def test_wrong_database_token_is_reported_not_leaked(self):
        _, tok = self.sign_in("alice")
        with mock.patch.dict(os.environ, {"UPSTASH_REDIS_REST_TOKEN": "wrong"}):
            code, resp = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 503)
        self.assertNotIn("wrong", json.dumps(resp))

    def test_vercel_integration_variable_names_are_accepted(self):
        env = {k: v for k, v in os.environ.items() if not k.startswith("UPSTASH_")}
        env.update({"KV_REST_API_URL": self.cloud.url, "KV_REST_API_TOKEN": "test-upstash-token"})
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertEqual(storemod.UpstashStore("g-3").load()["months"], [])


class LocalModeUnchangedTests(unittest.TestCase):
    def test_config_says_local_and_data_needs_no_login(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.dict(os.environ, {"PLANNER_MODE": "", "PLANNER_USER_NAME": "Ada Lovelace"}):
            f = Path(t) / "d.json"
            f.write_text(json.dumps({"months": [], "goals": []}))
            with mock.patch.object(server, "DATA_FILE", f):
                httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.PlannerHandler)
                threading.Thread(target=httpd.serve_forever, daemon=True).start()
                try:
                    for path, want in [("/api/config", {"cloud": False, "user_name": "Ada"}), ("/api/data", None)]:
                        c = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=5)
                        c.request("GET", path)
                        r = c.getresponse()
                        body = json.loads(r.read())
                        self.assertEqual(r.status, 200)
                        if want is not None:
                            self.assertEqual(body, want)
                    c = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=5)
                    c.request("POST", "/api/auth/google", body="{}")
                    self.assertEqual(c.getresponse().status, 404)  # no sign-in endpoint locally
                finally:
                    httpd.shutdown()
                    httpd.server_close()


if __name__ == "__main__":
    unittest.main()
