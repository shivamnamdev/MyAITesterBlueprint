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
import store as storemod
from tests.fake_supabase import ANON_KEY, FakeSupabase


class CloudCase(unittest.TestCase):
    def setUp(self):
        self.sb = FakeSupabase()
        self.tmp = tempfile.TemporaryDirectory()
        self.local_file = Path(self.tmp.name) / "planner_data.json"
        self.local_file.write_text('{"local": "must never be served"}')
        storemod._TOKEN_CACHE.clear()
        env = {"PLANNER_MODE": "cloud", "SUPABASE_URL": self.sb.url, "SUPABASE_ANON_KEY": ANON_KEY}
        self.patches = [mock.patch.dict(os.environ, env), mock.patch.object(server, "DATA_FILE", self.local_file)]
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
        self.sb.stop()
        self.tmp.cleanup()

    def call(self, method, path, body=None, token=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        h = dict(headers or {})
        if token:
            h["Authorization"] = f"Bearer {token}"
        c.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
        r = c.getresponse()
        raw = r.read()
        c.close()
        try:
            return r.status, json.loads(raw)
        except ValueError:
            return r.status, raw

    def start_month(self, token, month_id="2026-12"):
        return self.call("POST", "/api/month/start", {"month_id": month_id}, token)

    def add_habit(self, token, month_id, name):
        return self.call("POST", "/api/habit/add", {"month_id": month_id, "name": name, "goal": 20}, token)


class AuthTests(CloudCase):
    def test_config_exposes_only_public_values(self):
        code, cfg = self.call("GET", "/api/config")
        self.assertEqual(code, 200)
        self.assertEqual(cfg, {"cloud": True, "supabase_url": self.sb.url, "supabase_anon_key": ANON_KEY})

    def test_health_is_public_and_has_no_user_data(self):
        code, body = self.call("GET", "/api/health")
        self.assertEqual(code, 200)
        self.assertEqual(set(body), {"status", "time"})

    def test_every_data_endpoint_needs_a_valid_login(self):
        _, tok = self.sb.add_user()
        for method, path, body in [("GET", "/api/data", None), ("POST", "/api/habit/add", {"month_id": "x", "name": "y"}),
                                   ("POST", "/api/month/start", {"month_id": "2026-12"}), ("POST", "/api/vitals", {"water": 1}),
                                   ("POST", "/api/command", {"text": "add task: x"}), ("POST", "/api/goal/delete", {"goal_id": "g"})]:
            for label, token, headers in [("no token", None, None), ("garbage token", "nope", None),
                                          ("wrong scheme", None, {"Authorization": f"Basic {tok}"})]:
                code, resp = self.call(method, path, body, token, headers)
                self.assertEqual(code, 401, f"{method} {path} with {label}: {resp}")
                self.assertEqual(resp.get("auth"), "required")
        self.assertEqual(self.sb.rows, {}, "unauthenticated calls must not create or read any planner")

    def test_expired_or_revoked_token_is_rejected(self):
        _, tok = self.sb.add_user()
        self.assertEqual(self.call("GET", "/api/data", token=tok)[0], 200)
        del self.sb.tokens[tok]
        storemod._TOKEN_CACHE.clear()  # the 30 s cache is the only reason a revoked token could outlive a call
        self.assertEqual(self.call("GET", "/api/data", token=tok)[0], 401)

    def test_local_file_is_never_used_in_cloud_mode(self):
        _, tok = self.sb.add_user()
        code, data = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 200)
        self.assertNotIn("local", data)
        self.assertEqual(self.local_file.read_text(), '{"local": "must never be served"}')

    def test_excel_sync_is_not_available(self):
        _, tok = self.sb.add_user()
        self.assertEqual(self.call("POST", "/api/sync/excel", {"mode": "merge"}, tok)[0], 404)


class NewUserTests(CloudCase):
    def test_new_user_gets_an_empty_planner_without_the_workbook(self):
        _, tok = self.sb.add_user()
        with mock.patch.object(server.parse_workbook, "parse_workbook", side_effect=AssertionError("workbook parsed")):
            code, data = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 200)
        self.assertEqual(data["months"], [])
        self.assertEqual(data["goals"], [])
        self.assertEqual(len(data["side_quests"]), 5)
        self.assertEqual(len(self.sb.rows), 1)

    def test_start_month_on_an_empty_planner_then_add_habits(self):
        _, tok = self.sb.add_user()
        code, resp = self.start_month(tok)
        self.assertEqual(code, 200, resp)
        m = resp["data"]["months"][0]
        self.assertEqual((m["id"], m["days_in_month"], m["habits"]), ("2026-12", 31, []))
        code, resp = self.add_habit(tok, "2026-12", "Walk")
        self.assertEqual(code, 200, resp)
        _, data = self.call("GET", "/api/data", token=tok)
        self.assertEqual([h["name"] for h in data["months"][0]["habits"]], ["Walk"])

    def test_two_sign_ins_of_the_same_user_share_one_row(self):
        uid, tok = self.sb.add_user()
        self.call("GET", "/api/data", token=tok)
        self.call("GET", "/api/data", token=tok)
        self.assertEqual(list(self.sb.rows), [uid])


class IsolationTests(CloudCase):
    def setUp(self):
        super().setUp()
        self.a_id, self.a = self.sb.add_user()
        self.b_id, self.b = self.sb.add_user()
        self.start_month(self.a)
        self.add_habit(self.a, "2026-12", "Alice secret habit")
        self.call("POST", "/api/vitals", {"word_of_year": "ALICEWORD"}, self.a)

    def test_user_b_sees_only_their_own_planner(self):
        code, data = self.call("GET", "/api/data", token=self.b)
        self.assertEqual(code, 200)
        self.assertEqual(data["months"], [])
        blob = json.dumps(data)
        self.assertNotIn("Alice", blob)
        self.assertNotIn("ALICEWORD", blob)

    def test_user_b_cannot_change_user_a(self):
        self.start_month(self.b)
        code, _ = self.add_habit(self.b, "2026-12", "Bob habit")
        self.assertEqual(code, 200)
        _, a_data = self.call("GET", "/api/data", token=self.a)
        _, b_data = self.call("GET", "/api/data", token=self.b)
        self.assertEqual([h["name"] for h in a_data["months"][0]["habits"]], ["Alice secret habit"])
        self.assertEqual([h["name"] for h in b_data["months"][0]["habits"]], ["Bob habit"])
        self.assertEqual(a_data["vitals"]["word_of_year"], "ALICEWORD")
        self.assertNotIn("word_of_year", b_data["vitals"])

    def test_a_user_id_in_the_request_is_ignored(self):
        for path, body in [("/api/habit/add", {"month_id": "2026-12", "name": "x", "user_id": self.a_id}),
                           ("/api/vitals", {"water": 3, "user_id": self.a_id}),
                           ("/api/month/start", {"month_id": "2027-01", "user_id": self.a_id})]:
            self.call("POST", path, body, self.b)
        _, a_data = self.call("GET", "/api/data", token=self.a)
        self.assertEqual([m["id"] for m in a_data["months"]], ["2026-12"])
        self.assertEqual([h["name"] for h in a_data["months"][0]["habits"]], ["Alice secret habit"])

    def test_every_database_request_is_scoped_to_the_caller(self):
        self.call("GET", "/api/data", token=self.b)
        self.start_month(self.b)
        for method, path, acting in self.sb.log:
            if "/rest/v1/" in path and acting == self.b_id:
                self.assertNotIn(self.a_id, path)
        self.assertEqual({r["user_id"] for r in self.sb.rows.values()}, {self.a_id, self.b_id})

    def test_forged_row_write_for_someone_else_is_refused_by_the_database(self):
        store = storemod.SupabaseStore(self.sb.url, ANON_KEY, self.b, self.a_id)  # B's token, A's id
        with self.assertRaises(storemod.StoreError):
            store.load()  # sees no row for A, then the insert for A's id is refused (RLS) -> error, never A's data
        self.assertEqual(self.sb.rows[self.a_id]["data"]["vitals"]["word_of_year"], "ALICEWORD")


class ConcurrencyAndFailureTests(CloudCase):
    def test_stale_save_is_a_409_and_does_not_overwrite(self):
        uid, tok = self.sb.add_user()
        self.start_month(tok)
        s1 = storemod.SupabaseStore(self.sb.url, ANON_KEY, tok, uid)
        s2 = storemod.SupabaseStore(self.sb.url, ANON_KEY, tok, uid)
        d1, d2 = s1.load(), s2.load()
        d1["vitals"]["book"] = "first"
        s1.save(d1)
        d2["vitals"]["book"] = "second"
        with self.assertRaises(storemod.StoreConflict):
            s2.save(d2)
        self.assertEqual(self.sb.rows[uid]["data"]["vitals"]["book"], "first")
        self.assertEqual(self.sb.rows[uid]["version"], 3)

    def test_conflict_reaches_the_client_as_409(self):
        uid, tok = self.sb.add_user()
        self.start_month(tok)
        real = storemod.SupabaseStore.save

        def racing_save(store_self, data):
            self.sb.rows[uid]["version"] += 1  # someone else saved between our load and save
            return real(store_self, data)

        with mock.patch.object(storemod.SupabaseStore, "save", racing_save):
            code, resp = self.add_habit(tok, "2026-12", "x")
        self.assertEqual(code, 409, resp)

    def test_database_outage_is_a_503_not_a_crash(self):
        _, tok = self.sb.add_user()
        self.sb.fail_with = 500
        code, resp = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 503)
        self.assertIn("error", resp)

    def test_missing_server_config_is_reported_not_leaked(self):
        _, tok = self.sb.add_user()
        with mock.patch.dict(os.environ, {"SUPABASE_URL": ""}):
            code, resp = self.call("GET", "/api/data", token=tok)
        self.assertEqual(code, 503)
        self.assertNotIn(ANON_KEY, json.dumps(resp))


class LocalModeUnchangedTests(unittest.TestCase):
    def test_config_says_local_and_data_needs_no_login(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.dict(os.environ, {"PLANNER_MODE": ""}):
            f = Path(t) / "d.json"
            f.write_text(json.dumps({"months": [], "goals": []}))
            with mock.patch.object(server, "DATA_FILE", f):
                httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.PlannerHandler)
                threading.Thread(target=httpd.serve_forever, daemon=True).start()
                try:
                    for path, want in [("/api/config", {"cloud": False}), ("/api/data", None)]:
                        c = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=5)
                        c.request("GET", path)
                        r = c.getresponse()
                        body = json.loads(r.read())
                        self.assertEqual(r.status, 200)
                        if want is not None:
                            self.assertEqual(body, want)
                finally:
                    httpd.shutdown()
                    httpd.server_close()


if __name__ == "__main__":
    unittest.main()
