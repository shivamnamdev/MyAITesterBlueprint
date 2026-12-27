import datetime as dt
import unittest

from tests.helpers import make_data
import challenges
import dashboard_prefs
import events


class EventsTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()

    def add(self, **body):
        body = {"op": "add", "title": "Priya's birthday", "kind": "birthday", "yearly": True, "dates": ["03-14"], **body}
        events.apply(self.data, body)

    def test_add_sorts_dedupes_and_delete_removes(self):
        self.add(dates=["12-31", "03-14", "03-14"])
        ev = self.data["events"][0]
        self.assertEqual(ev["dates"], ["03-14", "12-31"])
        self.assertTrue(ev["id"].startswith("ev-"))
        events.apply(self.data, {"op": "delete", "id": ev["id"]})
        self.assertEqual(self.data["events"], [])
        with self.assertRaises(LookupError):
            events.apply(self.data, {"op": "delete", "id": ev["id"]})

    def test_feb_29_is_allowed_for_yearly_only_as_mm_dd(self):
        self.add(dates=["02-29"])
        with self.assertRaises(ValueError):
            self.add(dates=["2027-02-29"], yearly=False)
        self.add(dates=["2028-02-29"], yearly=False)
        self.assertEqual(len(self.data["events"]), 2)

    def test_bad_input_changes_nothing(self):
        for body in ({"title": ""}, {"title": "x" * 61}, {"kind": "party"}, {"dates": []}, {"dates": ["13-40"]},
                     {"dates": ["2026-03-14"]}, {"dates": ["3-4"]}, {"dates": ["01-01"] * 0}, {"dates": [f"01-{d:02d}" for d in range(1, 12)]}):
            with self.assertRaises(ValueError, msg=str(body)):
                self.add(**body)
        with self.assertRaises(ValueError):
            events.apply(self.data, {"op": "nope"})
        self.assertNotIn("events", self.data)

    def test_limit(self):
        self.data["events"] = [{"id": f"ev-{i}", "title": "x", "kind": "other", "yearly": True, "dates": ["01-01"]} for i in range(events.MAX_EVENTS)]
        with self.assertRaises(ValueError):
            self.add()


class ChallengesTests(unittest.TestCase):
    TODAY = dt.date(2026, 12, 27)

    def setUp(self):
        self.data = make_data()

    def run_op(self, **body):
        challenges.apply(self.data, body, today=self.TODAY)

    def start(self, **extra):
        self.run_op(op="start", title="Alcohol-free", days=30, level="bold", icon="🍃", **extra)
        return self.data["challenges"][-1]

    def test_start_then_tick_toggle_and_delete(self):
        ch = self.start()
        self.assertEqual((ch["started"], ch["days"], ch["level"], ch["done_dates"]), ("2026-12-27", 30, "bold", []))
        self.run_op(op="done", id=ch["id"])
        self.run_op(op="done", id=ch["id"], date="2026-12-26")
        self.assertEqual(self.data["challenges"][0]["done_dates"], ["2026-12-26", "2026-12-27"])
        self.run_op(op="done", id=ch["id"])
        self.assertEqual(self.data["challenges"][0]["done_dates"], ["2026-12-26"])
        self.run_op(op="delete", id=ch["id"])
        self.assertEqual(self.data["challenges"], [])

    def test_edit_keeps_progress_and_validates(self):
        ch = self.start()
        self.run_op(op="done", id=ch["id"])
        self.run_op(op="edit", id=ch["id"], title="Dry month", days=45, level="easy", icon="🌱")
        got = self.data["challenges"][0]
        self.assertEqual((got["title"], got["days"], got["level"], got["icon"], got["done_dates"]), ("Dry month", 45, "easy", "🌱", ["2026-12-27"]))
        self.run_op(op="edit", id=ch["id"], title="Only name")   # missing fields keep their values
        self.assertEqual(self.data["challenges"][0]["days"], 45)
        with self.assertRaises(ValueError):
            self.run_op(op="edit", id=ch["id"], title="x", days=0)
        with self.assertRaises(LookupError):
            self.run_op(op="edit", id="nope", title="x")
        self.assertEqual(self.data["challenges"][0]["title"], "Only name")

    def test_bad_input_changes_nothing(self):
        ch = self.start()
        before = [dict(c) for c in self.data["challenges"]]
        for body in ({"op": "start", "title": "", "days": 5}, {"op": "start", "title": "x", "days": 0}, {"op": "start", "title": "x", "days": 366},
                     {"op": "start", "title": "x", "days": True}, {"op": "start", "title": "x", "days": 5, "level": "insane"},
                     {"op": "done", "id": ch["id"], "date": "2026-12-30"}, {"op": "done", "id": ch["id"], "date": "nope"}, {"op": "huh"}):
            with self.assertRaises(ValueError, msg=str(body)):
                self.run_op(**body)
        with self.assertRaises(LookupError):
            self.run_op(op="done", id="missing")
        self.assertEqual(self.data["challenges"], before)

    def test_limit(self):
        for _ in range(challenges.MAX_CHALLENGES):
            self.start()
        with self.assertRaises(ValueError):
            self.start()


class PrefsTests(unittest.TestCase):
    def apply(self, prefs, vitals=None):
        vitals = vitals if vitals is not None else {}
        dashboard_prefs.apply(vitals, prefs)
        return vitals.get("prefs", {})

    def test_quote_set_trim_and_clear(self):
        self.assertEqual(self.apply({"quote": {"text": "  Keep going  "}}), {"quote": {"text": "Keep going"}})
        vitals = {"prefs": {"quote": {"text": "x"}}}
        self.assertNotIn("quote", self.apply({"quote": None}, vitals))
        with self.assertRaises(ValueError):
            self.apply({"quote": {"text": "x" * 201}})
        with self.assertRaises(ValueError):
            self.apply({"quote": "plain string"})

    def test_background_validated(self):
        ok = self.apply({"background": {"url": "https://example.com/a.jpg", "blur": 10, "dim": 20}})
        self.assertEqual(ok["background"], {"url": "https://example.com/a.jpg", "blur": 10, "dim": 20})
        self.assertEqual(self.apply({"background": {"url": "http://x.io/p.png"}})["background"], {"url": "http://x.io/p.png", "blur": 18, "dim": 35})
        for bad in ("javascript:alert(1)", "https://a.com/x y.jpg", 'https://a.com/"x.jpg', "https://a.com/x).jpg", "ftp://a.com/x.jpg", "", "https://a.com/" + "a" * 600):
            with self.assertRaises(ValueError, msg=bad):
                self.apply({"background": {"url": bad}})
        for blur, dim in ((41, 0), (-1, 0), (0, 81), ("5", 0), (True, 0)):
            with self.assertRaises(ValueError):
                self.apply({"background": {"url": "https://a.com/x.jpg", "blur": blur, "dim": dim}})
        vitals = {"prefs": {"background": {"url": "https://a.com/x.jpg", "blur": 1, "dim": 1}}}
        self.assertNotIn("background", self.apply({"background": None}, vitals))


if __name__ == "__main__":
    unittest.main()
