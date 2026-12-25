"""BYOD (SOP 13): device tokens and /api/ingest, locally and in cloud mode."""

import datetime as dt
import json
import unittest

from tests.helpers import make_data
from tests.test_api import ApiCase
from tests.test_cloud import CloudCase
import device_ingest
import device_tokens

TODAY = dt.date(2026, 12, 22)
NOW = "2026-12-22T07:00:00+00:00"


def apply(body, data=None):
    data = data if data is not None else make_data()
    return data, device_ingest.apply(data, body, TODAY, NOW)


class IngestRules(unittest.TestCase):
    def test_metrics_land_under_device_and_manual_values_survive(self):
        data = make_data()
        data["vitals"] = {"days": {"2026-12-22": {"sleep": 6, "water": 3}}}
        _, res = apply({"source": "apple-health", "metrics": {"steps": 8421.4, "sleep_h": 7.256, "move_min": 34}}, data)
        day = data["vitals"]["days"]["2026-12-22"]
        self.assertEqual(day["sleep"], 6)  # typed value untouched
        self.assertEqual(day["water"], 3)
        self.assertEqual(day["device"], {"steps": 8421, "sleep_h": 7.26, "move_min": 34, "source": "apple-health", "updated_at": NOW})
        self.assertEqual(res["applied"], {"steps": 8421, "sleep_h": 7.26, "move_min": 34})

    def test_second_push_merges_per_metric(self):
        data, _ = apply({"metrics": {"steps": 1000, "resting_hr": 60}})
        apply({"metrics": {"steps": 2000}}, data)
        d = data["vitals"]["days"]["2026-12-22"]["device"]
        self.assertEqual((d["steps"], d["resting_hr"]), (2000, 60))

    def test_unknown_keys_are_ignored_and_reported(self):
        _, res = apply({"metrics": {"steps": 5, "blood_type": "O"}})
        self.assertEqual(res["ignored"], ["blood_type"])

    def test_rejects_bad_input(self):
        bad = [
            {}, {"metrics": {}}, {"metrics": []}, {"metrics": {"nope": 1}},
            {"metrics": {"steps": True}}, {"metrics": {"steps": "9"}}, {"metrics": {"steps": -1}},
            {"metrics": {"steps": 10**9}}, {"metrics": {"sleep_h": float("nan")}}, {"metrics": {"sleep_h": float("inf")}},
            {"metrics": {"resting_hr": 5}}, {"metrics": {"steps": 5}, "source": "Bad Source!"},
            {"metrics": {"steps": 5}, "source": 7}, {"metrics": {"steps": 5}, "date": "22/12/2026"},
            {"metrics": {"steps": 5}, "date": "2026-12-25"}, {"metrics": {"steps": 5}, "date": "2026-11-01"},
        ]
        for body in bad:
            with self.subTest(body=body):
                data = make_data()
                with self.assertRaises(ValueError):
                    device_ingest.apply(data, body, TODAY, NOW)
                self.assertNotIn("vitals", data)  # a rejected push changes nothing

    def test_date_window(self):
        self.assertEqual(apply({"metrics": {"steps": 1}, "date": "2026-12-23"})[1]["date"], "2026-12-23")  # phone a day ahead of UTC
        self.assertEqual(apply({"metrics": {"steps": 1}, "date": "2026-12-08"})[1]["date"], "2026-12-08")  # 14 days back


class TokenStore(unittest.TestCase):
    def setUp(self):
        import tempfile, pathlib
        self.tmp = tempfile.TemporaryDirectory()
        self.path = pathlib.Path(self.tmp.name) / "tok.json"
        self.t = device_tokens.DeviceTokens(device_tokens.FileBackend(self.path), now=lambda: NOW)

    def tearDown(self):
        self.tmp.cleanup()

    def test_secret_is_never_stored_and_resolves_to_its_owner(self):
        token, row = self.t.create("u1", "  My   phone ")
        self.assertTrue(token.startswith("nap_") and len(token) > 40)
        self.assertEqual(row["label"], "My phone")
        self.assertNotIn(token, self.path.read_text())
        self.assertEqual(self.t.resolve(token), "u1")
        self.assertEqual(self.t.list("u1"), [row])
        self.assertNotIn("hash", row)

    def test_revoke_kills_the_token_and_only_for_its_owner(self):
        token, row = self.t.create("u1", "a")
        self.assertFalse(self.t.revoke("u2", row["id"]))
        self.assertEqual(self.t.resolve(token), "u1")
        self.assertTrue(self.t.revoke("u1", row["id"]))
        self.assertIsNone(self.t.resolve(token))
        self.assertEqual(self.t.list("u1"), [])

    def test_limit_and_garbage(self):
        for i in range(device_tokens.MAX_TOKENS):
            self.t.create("u1", f"d{i}")
        with self.assertRaises(ValueError):
            self.t.create("u1", "one too many")
        for junk in ["", None, "nap_", "nap_nope", "Bearer x", "x" * 500, 123]:
            self.assertIsNone(self.t.resolve(junk))


class RateAndLastUsed(unittest.TestCase):
    def setUp(self):
        import tempfile, pathlib
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = pathlib.Path(self.tmp.name) / "tok.json"
        self.clock = [1_800_000_000.0]
        self.nowt = [dt.datetime(2026, 12, 22, 7, 0, tzinfo=dt.timezone.utc)]
        self.t = device_tokens.DeviceTokens(device_tokens.FileBackend(self.path),
                                            now=lambda: self.nowt[0].isoformat(), clock=lambda: self.clock[0])
        self.token, self.row = self.t.create("u1", "phone")

    def test_limit_then_reset_next_hour(self):
        for _ in range(device_tokens.RATE_LIMIT):
            self.assertEqual(self.t.touch("u1", self.token), (True, 0))
        ok, retry = self.t.touch("u1", self.token)
        self.assertFalse(ok)
        self.assertTrue(1 <= retry <= 3601)
        self.clock[0] += 3600
        self.assertTrue(self.t.touch("u1", self.token)[0])

    def test_limit_is_per_key(self):
        other, _ = self.t.create("u1", "watch")
        for _ in range(device_tokens.RATE_LIMIT):
            self.t.touch("u1", self.token)
        self.assertFalse(self.t.touch("u1", self.token)[0])
        self.assertTrue(self.t.touch("u1", other)[0])

    def test_last_used_is_stamped_and_throttled(self):
        self.assertIsNone(self.t.list("u1")[0]["last_used"])
        self.t.touch("u1", self.token)
        first = self.t.list("u1")[0]["last_used"]
        self.assertEqual(first, self.nowt[0].isoformat())
        self.nowt[0] += dt.timedelta(seconds=30)
        self.t.touch("u1", self.token)
        self.assertEqual(self.t.list("u1")[0]["last_used"], first)  # within a minute: not rewritten
        self.nowt[0] += dt.timedelta(seconds=60)
        self.t.touch("u1", self.token)
        self.assertEqual(self.t.list("u1")[0]["last_used"], self.nowt[0].isoformat())


class LocalApi(ApiCase):
    def setUp(self):
        super().setUp()
        self.addCleanup(lambda: (self.file.parent / "device_tokens.json").unlink(missing_ok=True))

    def ingest(self, body, token=None, raw=None):
        c = __import__("http.client").client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        h = {"Authorization": f"Bearer {token}"} if token else {}
        payload = raw if raw is not None else json.dumps(body)
        c.request("POST", "/api/ingest", body=payload, headers=h)
        r = c.getresponse()
        data = json.loads(r.read())
        c.close()
        return r.status, data

    def new_token(self, label="phone"):
        code, res = self.call("POST", "/api/devices/create", {"label": label})
        self.assertEqual(code, 200, res)
        return res["token"], res["id"]

    def test_full_flow_and_token_never_leaks(self):
        token, tid = self.new_token()
        code, res = self.ingest({"date": dt.date.today().isoformat(), "metrics": {"steps": 9000}}, token)
        self.assertEqual((code, res["ok"], res["applied"]), (200, True, {"steps": 9000}))
        self.assertNotIn("data", res)  # the token gets no planner data back
        day = self.call("GET", "/api/data")[1]["vitals"]["days"][dt.date.today().isoformat()]
        self.assertEqual(day["device"]["steps"], 9000)
        everything = json.dumps(self.call("GET", "/api/data")[1]) + json.dumps(self.call("GET", "/api/devices")[1])
        self.assertNotIn(token, everything)
        self.assertEqual([t["id"] for t in self.call("GET", "/api/devices")[1]["tokens"]], [tid])
        self.assertEqual(self.call("POST", "/api/devices/revoke", {"id": tid})[0], 200)
        self.assertEqual(self.ingest({"metrics": {"steps": 1}}, token)[0], 401)

    def test_429_after_the_hourly_limit_and_last_used_listed(self):
        token, _ = self.new_token()
        self.assertIsNone(self.call("GET", "/api/devices")[1]["tokens"][0]["last_used"])
        for _ in range(device_tokens.RATE_LIMIT):
            self.assertEqual(self.ingest({"metrics": {"steps": 1}}, token)[0], 200)
        code, res = self.ingest({"metrics": {"steps": 2}}, token)
        self.assertEqual(code, 429)
        self.assertIn("Too many", res["error"])
        self.assertIsNotNone(self.call("GET", "/api/devices")[1]["tokens"][0]["last_used"])

    def test_auth_and_input_errors(self):
        token, _ = self.new_token()
        self.assertEqual(self.ingest({"metrics": {"steps": 1}})[0], 401)
        self.assertEqual(self.ingest({"metrics": {"steps": 1}}, "nap_wrong")[0], 401)
        self.assertEqual(self.ingest({"metrics": {"steps": -4}}, token)[0], 400)
        self.assertEqual(self.ingest(None, token, raw="{not json")[0], 400)
        code, res = self.ingest({"metrics": {"steps": 1}, "pad": "x" * 9000}, token)
        self.assertEqual(code, 413, res)
        self.assertEqual(self.call("POST", "/api/devices/revoke", {"id": "nope"})[0], 404)

    def test_vitals_endpoint_cannot_forge_device_data(self):
        self.call("POST", "/api/vitals", {"date": "2026-12-22", "device": {"steps": 99999}, "water": 2})
        day = self.call("GET", "/api/data")[1]["vitals"]["days"]["2026-12-22"]
        self.assertEqual(day["water"], 2)
        self.assertNotIn("device", day)


class CloudApi(CloudCase):
    def ingest(self, token, body):
        return self.call("POST", "/api/ingest", body, token)

    def test_tokens_are_per_user_and_need_sign_in_to_manage(self):
        _, alice = self.sign_in("alice")
        _, bob = self.sign_in("bob")
        self.assertEqual(self.call("POST", "/api/devices/create", {"label": "x"})[0], 401)
        self.assertEqual(self.call("GET", "/api/devices")[0], 401)
        _, a = self.call("POST", "/api/devices/create", {"label": "alice phone"}, alice)
        day = dt.date.today().isoformat()
        self.assertEqual(self.ingest(a["token"], {"date": day, "metrics": {"steps": 4321}})[0], 200)
        self.assertEqual(self.call("GET", "/api/data", token=alice)[1]["vitals"]["days"][day]["device"]["steps"], 4321)
        self.assertNotIn("device", json.dumps(self.call("GET", "/api/data", token=bob)[1]))  # Bob sees nothing of Alice's
        self.assertEqual(self.call("GET", "/api/devices", token=bob)[1]["tokens"], [])
        self.assertEqual(self.call("POST", "/api/devices/revoke", {"id": a["id"]}, bob)[0], 404)  # Bob cannot revoke it
        self.assertEqual(self.call("POST", "/api/devices/revoke", {"id": a["id"]}, alice)[0], 200)
        self.assertEqual(self.ingest(a["token"], {"metrics": {"steps": 1}})[0], 401)

    def test_a_session_token_is_not_a_device_token_and_vice_versa(self):
        _, alice = self.sign_in("alice")
        self.assertEqual(self.ingest(alice, {"metrics": {"steps": 1}})[0], 401)
        _, a = self.call("POST", "/api/devices/create", {"label": "p"}, alice)
        self.assertEqual(self.call("GET", "/api/data", token=a["token"])[0], 401)  # a device token reads nothing


if __name__ == "__main__":
    unittest.main()
