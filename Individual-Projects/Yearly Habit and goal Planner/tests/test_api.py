"""API tests against a real server on a free port, backed by a temporary data file."""

import copy
import http.client
import json
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from tests.helpers import make_data, month_of
import server


class ApiCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.file = Path(self.tmp.name) / "planner_data.json"
        self.file.write_text(json.dumps(make_data()), encoding="utf-8")
        self.patch = mock.patch.object(server, "DATA_FILE", self.file)
        self.patch.start()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.PlannerHandler)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.patch.stop()
        self.tmp.cleanup()

    def call(self, method, path, body=None, raw=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        c.request(method, path, body=raw if raw is not None else (json.dumps(body) if body is not None else None))
        r = c.getresponse()
        data = r.read()
        c.close()
        try:
            return r.status, json.loads(data)
        except ValueError:
            return r.status, data

    def post(self, path, body):
        return self.call("POST", path, body)

    def data(self):
        return json.loads(self.file.read_text(encoding="utf-8"))

    def assert_rejected(self, path, body, status):
        before = self.file.read_bytes()
        code, resp = self.post(path, body)
        self.assertEqual(code, status, resp)
        self.assertIn("error", resp)
        self.assertEqual(self.file.read_bytes(), before, "a rejected request must not write")


class BasicsTests(ApiCase):
    def test_health_and_data(self):
        self.assertEqual(self.call("GET", "/api/health")[1]["status"], "ok")
        self.assertEqual(len(self.call("GET", "/api/data")[1]["months"]), 2)

    def test_unknown_endpoint_and_bad_json(self):
        self.assert_rejected("/api/nope", {}, 404)
        code, _ = self.call("POST", "/api/habit/toggle", raw="{not json")
        self.assertEqual(code, 400)

    def test_static_files_cannot_escape_web_dir(self):
        self.assertEqual(self.call("GET", "/../tools/server.py")[0], 404)
        self.assertEqual(self.call("GET", "/../../etc/passwd")[0], 404)
        self.assertEqual(self.call("GET", "/")[0], 200)


class HabitTests(ApiCase):
    def test_toggle_add_delete(self):
        self.post("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "2026-12-h2", "day_index": 4})
        self.assertEqual(month_of(self.data(), "2026-12")["habits"][1]["days"][4], 1)
        self.post("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "2026-12-h2", "day_index": 4})
        self.assertEqual(month_of(self.data(), "2026-12")["habits"][1]["days"][4], 0)
        code, resp = self.post("/api/habit/add", {"month_id": "2026-12", "name": "Stretch", "goal": 99})
        self.assertEqual(code, 200)
        added = month_of(resp["data"], "2026-12")["habits"][-1]
        self.assertEqual((added["name"], added["goal"], len(added["days"])), ("Stretch", 31, 31))

    def test_delete_is_per_month_and_tombstoned(self):
        code, resp = self.post("/api/habit/delete", {"month_id": "2026-12", "habit_id": "2026-12-h1"})
        self.assertEqual(code, 200)
        self.assertEqual(len(month_of(resp["data"], "2026-12")["habits"]), 2)
        self.assertEqual(len(month_of(resp["data"], "2026-11")["habits"]), 3)
        self.assertEqual(resp["data"]["deleted"]["habits"], ["2026-12|Make the bed"])

    def test_bad_targets_are_rejected(self):
        self.assert_rejected("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "nope", "day_index": 0}, 404)
        self.assert_rejected("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "2026-12-h1", "day_index": 99}, 404)
        self.assert_rejected("/api/habit/delete", {"month_id": "2026-12", "habit_id": "nope"}, 404)
        self.assert_rejected("/api/habit/delete", {"month_id": "1999-01", "habit_id": "x"}, 404)
        self.assert_rejected("/api/habit/add", {"month_id": "2026-12", "name": "  "}, 400)


class TaskTests(ApiCase):
    def test_dated_task_lifecycle(self):
        self.post("/api/task/add", {"month_id": "2026-12", "date": "2026-12-17", "title": "New"})
        tid = month_of(self.data(), "2026-12")["tasks_by_date"]["2026-12-17"][0]["id"]
        self.post("/api/task/toggle", {"month_id": "2026-12", "date": "2026-12-17", "task_id": tid})
        self.assertTrue(month_of(self.data(), "2026-12")["tasks_by_date"]["2026-12-17"][0]["done"])
        self.post("/api/task/delete", {"month_id": "2026-12", "date": "2026-12-17", "task_id": tid})
        d = self.data()
        self.assertEqual(month_of(d, "2026-12")["tasks_by_date"]["2026-12-17"], [])
        self.assertEqual(d["deleted"]["tasks"], ["2026-12-17|New"])

    def test_task_moves_to_another_day(self):
        self.post("/api/task/add", {"month_id": "2026-12", "date": "2026-12-17", "title": "Drag me"})
        tid = month_of(self.data(), "2026-12")["tasks_by_date"]["2026-12-17"][0]["id"]
        self.post("/api/task/toggle", {"month_id": "2026-12", "date": "2026-12-17", "task_id": tid})
        self.post("/api/task/move", {"month_id": "2026-12", "date": "2026-12-17", "task_id": tid, "to_date": "2026-12-20"})
        d = self.data()
        tbd = month_of(d, "2026-12")["tasks_by_date"]
        self.assertEqual(tbd.get("2026-12-17", []), [])
        moved = tbd["2026-12-20"][-1]
        self.assertEqual((moved["title"], moved["done"]), ("Drag me", True))
        self.assertIn("2026-12-17|Drag me", d["deleted"]["tasks"])
        self.assert_rejected("/api/task/move", {"month_id": "2026-12", "date": "2026-12-20", "task_id": moved["id"], "to_date": "2027-01-02"}, 400)
        self.assert_rejected("/api/task/move", {"month_id": "2026-12", "date": "2026-12-20", "task_id": "nope", "to_date": "2026-12-21"}, 404)

    def test_weekly_and_monthly_lifecycle(self):
        self.post("/api/weekly_task/add", {"month_id": "2026-12", "week_key": "WEEK 2", "title": "W"})
        wid = month_of(self.data(), "2026-12")["weekly_tasks"]["WEEK 2"][0]["id"]
        self.post("/api/weekly_task/toggle", {"month_id": "2026-12", "week_key": "WEEK 2", "task_id": wid})
        self.assertTrue(month_of(self.data(), "2026-12")["weekly_tasks"]["WEEK 2"][0]["done"])
        self.post("/api/weekly_task/delete", {"month_id": "2026-12", "week_key": "WEEK 2", "task_id": wid})
        self.assertEqual(month_of(self.data(), "2026-12")["weekly_tasks"]["WEEK 2"], [])

        self.post("/api/monthly_task/add", {"month_id": "2026-12", "title": "M"})
        self.assertEqual(len(month_of(self.data(), "2026-12")["monthly_tasks"]), 3)
        self.post("/api/monthly_task/toggle", {"month_id": "2026-12", "task_id": "2026-12-mt1"})
        self.assertTrue(month_of(self.data(), "2026-12")["monthly_tasks"][0]["done"])
        self.post("/api/monthly_task/delete", {"month_id": "2026-12", "task_id": "2026-12-mt1"})
        self.assertEqual(len(month_of(self.data(), "2026-12")["monthly_tasks"]), 2)

    def test_bad_targets_are_rejected(self):
        self.assert_rejected("/api/task/delete", {"month_id": "2026-12", "date": "2026-12-01", "task_id": "nope"}, 404)
        self.assert_rejected("/api/task/add", {"month_id": "2026-12", "date": "2026-12-01", "title": ""}, 400)
        for bad_date in ("2026-11-30", "2026-12-32", "2026-12-1", "2027-12-01", "2026-12", "x", "2026-12-01 "):
            self.assert_rejected("/api/task/add", {"month_id": "2026-12", "date": bad_date, "title": "x"}, 400)
        for bad_week in ("WEEK 6", "week 1", "WEEK 0", "Others", "x"):
            self.assert_rejected("/api/weekly_task/add", {"month_id": "2026-12", "week_key": bad_week, "title": "x"}, 400)
        code, _ = self.post("/api/weekly_task/add", {"month_id": "2026-12", "week_key": "OTHERS", "title": "ok"})
        self.assertEqual(code, 200)
        self.assert_rejected("/api/weekly_task/delete", {"month_id": "2026-12", "week_key": "WEEK 1", "task_id": "nope"}, 404)
        self.assert_rejected("/api/monthly_task/delete", {"month_id": "2026-12", "task_id": "nope"}, 404)
        self.assert_rejected("/api/monthly_task/add", {"month_id": "2026-12", "title": " "}, 400)

    def test_rollover_stays_inside_the_month(self):
        code, resp = self.post("/api/task/rollover", {"month_id": "2026-12", "target_date": "2026-12-17"})
        self.assertEqual((code, resp["moved"]), (200, 2))
        self.assertEqual(month_of(resp["data"], "2026-12")["tasks_by_date"]["2026-10-05"][0]["title"], "Stray October row")


class GoalAndQuestTests(ApiCase):
    def test_goal_lifecycle(self):
        self.post("/api/goal/update", {"goal_id": "g-1", "status": "✓ Achieved", "add_step_text": "Third"})
        g = self.data()["goals"][0]
        self.assertEqual((g["status"], len(g["steps"])), ("✓ Achieved", 3))
        self.post("/api/goal/update", {"goal_id": "g-1", "toggle_step_id": "s-1"})
        self.assertTrue(self.data()["goals"][0]["steps"][0]["done"])
        self.post("/api/goal/update", {"goal_id": "g-1", "remove_step_id": "s-1"})
        self.assertEqual([s["id"] for s in self.data()["goals"][0]["steps"]][0], "s-2")
        self.post("/api/goal/add", {"title": "New goal", "steps": ["a", " ", "b"]})
        self.assertEqual(len(self.data()["goals"][1]["steps"]), 2)
        self.post("/api/goal/delete", {"goal_id": "g-1"})
        d = self.data()
        self.assertEqual([g["title"] for g in d["goals"]], ["New goal"])
        self.assertEqual(d["deleted"]["goals"], ["PAY OFF DEBT"])

    def test_bad_targets_are_rejected(self):
        self.assert_rejected("/api/goal/delete", {"goal_id": "nope"}, 404)
        self.assert_rejected("/api/goal/update", {"goal_id": "g-1", "remove_step_id": "nope"}, 404)
        self.assert_rejected("/api/goal/update", {"goal_id": "nope"}, 404)
        self.assert_rejected("/api/goal/add", {"title": ""}, 400)

    def test_year_plan_branches_goals_and_cleanup(self):
        self.post("/api/yearplan", {"year": 2027, "op": "add", "title": "Health"})
        area = self.data()["yearplans"]["2027"]["nodes"][0]["id"]
        self.post("/api/goal/add", {"title": "Run 10k", "plan_year": 2027, "plan_parent": area})
        d = self.data()
        goal = d["goals"][-1]
        self.assertEqual(goal["deadline"], "2027-12-31")
        self.assertEqual(d["yearplans"]["2027"]["nodes"][-1]["goal_id"], goal["id"])
        self.assert_rejected("/api/goal/add", {"title": "Nope", "plan_year": 2027, "plan_parent": "missing"}, 404)
        self.assert_rejected("/api/goal/add", {"title": "Nope", "plan_year": 1999}, 400)
        self.assert_rejected("/api/yearplan", {"year": 2027, "op": "add", "title": ""}, 400)
        self.assert_rejected("/api/yearplan", {"year": 2027, "op": "delete", "id": "missing"}, 404)
        self.post("/api/goal/delete", {"goal_id": goal["id"]})
        self.assertEqual([n["title"] for n in self.data()["yearplans"]["2027"]["nodes"]], ["Health"])

    def test_important_days_challenges_and_new_prefs_round_trip(self):
        self.post("/api/event", {"op": "add", "title": "Priya's birthday", "kind": "birthday", "yearly": True, "dates": ["03-14"]})
        ev = self.data()["events"][0]
        self.assert_rejected("/api/event", {"op": "add", "title": "", "dates": ["03-14"]}, 400)
        self.assert_rejected("/api/event", {"op": "delete", "id": "nope"}, 404)
        self.post("/api/event", {"op": "delete", "id": ev["id"]})
        self.assertEqual(self.data()["events"], [])
        self.post("/api/challenge", {"op": "start", "title": "Alcohol-free", "days": 30, "level": "bold"})
        ch = self.data()["challenges"][0]
        self.post("/api/challenge", {"op": "done", "id": ch["id"]})
        self.assertEqual(len(self.data()["challenges"][0]["done_dates"]), 1)
        self.assert_rejected("/api/challenge", {"op": "start", "title": "x", "days": 0}, 400)
        self.assert_rejected("/api/challenge", {"op": "done", "id": "nope"}, 404)
        self.post("/api/vitals", {"prefs": {"quote": {"text": "Keep going"}, "background": {"url": "https://example.com/a.jpg", "blur": 12, "dim": 30}}})
        prefs = self.data()["vitals"]["prefs"]
        self.assertEqual(prefs["quote"], {"text": "Keep going"})
        self.assertEqual(prefs["background"]["blur"], 12)
        self.assert_rejected("/api/vitals", {"prefs": {"background": {"url": "javascript:alert(1)"}}}, 400)

    def test_quests_toggle_add_delete_and_stay_deleted(self):
        self.post("/api/quest/toggle", {"quest_id": "q-1", "date": "2026-12-17"})
        self.assertEqual(self.data()["side_quests"][0]["completed_dates"], ["2026-12-17"])
        self.post("/api/quest/toggle", {"quest_id": "q-1", "date": "2026-12-17"})
        self.assertEqual(self.data()["side_quests"][0]["completed_dates"], [])
        self.post("/api/quest/add", {"title": "New", "xp": 10})
        self.assertEqual(len(self.data()["side_quests"]), 3)
        for q in list(self.data()["side_quests"]):
            self.post("/api/quest/delete", {"quest_id": q["id"]})
        self.assertEqual(self.call("GET", "/api/data")[1]["side_quests"], [], "defaults must not come back")
        self.assert_rejected("/api/quest/delete", {"quest_id": "q-1"}, 404)
        self.assert_rejected("/api/quest/add", {"title": ""}, 400)


class DayDataTests(ApiCase):
    def test_vitals_validation(self):
        self.post("/api/vitals", {"date": "2026-12-17", "water": 3, "mood": "Good", "book": " Atomic Habits ",
                                  "life_wheel": {"Body": 99, "Mind": -5},
                                  "top3": [{"title": str(i)} for i in range(6)]})
        d = self.data()
        self.assertEqual(d["vitals"]["days"]["2026-12-17"]["water"], 3)
        self.assertEqual(d["vitals"]["book"], "Atomic Habits")
        self.assertEqual(d["vitals"]["life_wheel"], {"Body": 10, "Mind": 1})
        self.assertEqual(len(d["vitals"]["days"]["2026-12-17"]["top3"]), 3)

    def test_dashboard_choice_is_saved_and_validated(self):
        code, _ = self.post("/api/vitals", {"prefs": {"dashboard": "focus"}})
        self.assertEqual(code, 200)
        self.assertEqual(self.data()["vitals"]["prefs"]["dashboard"], "focus")
        self.assert_rejected("/api/vitals", {"prefs": {"dashboard": "nope"}}, 400)
        self.assert_rejected("/api/vitals", {"prefs": "focus"}, 400)
        self.assert_rejected("/api/vitals", {"prefs": {"dashboard": "custom"}}, 400)  # nothing uploaded yet

    def test_custom_dashboard_limits_and_fallback(self):
        html = "<!doctype html><p>mine</p>"
        self.post("/api/vitals", {"prefs": {"custom_dashboard": {"name": "  Mine  ", "html": html}, "dashboard": "custom"}})
        prefs = self.data()["vitals"]["prefs"]
        self.assertEqual(prefs["dashboard"], "custom")
        self.assertEqual(prefs["custom_dashboard"], {"name": "Mine", "html": html})
        self.assert_rejected("/api/vitals", {"prefs": {"custom_dashboard": {"html": "x" * 100_001}}}, 400)
        self.assert_rejected("/api/vitals", {"prefs": {"custom_dashboard": {"html": 5}}}, 400)
        self.post("/api/vitals", {"prefs": {"custom_dashboard": None}})
        prefs = self.data()["vitals"]["prefs"]
        self.assertNotIn("custom_dashboard", prefs)
        self.assertEqual(prefs["dashboard"], "focus")

    def test_tiles_are_validated_and_saved(self):
        tiles = [{"id": "a1", "type": "bar", "source": "habit", "param": " Make the bed ", "size": "m", "range": "14", "title": "Bed"},
                 {"id": "b_2", "type": "kpi", "source": "streaks", "size": "s", "range": "7"}]
        code, _ = self.post("/api/vitals", {"prefs": {"tiles": tiles, "dashboard": "tiles"}})
        self.assertEqual(code, 200)
        saved = self.data()["vitals"]["prefs"]
        self.assertEqual(saved["dashboard"], "tiles")
        self.assertEqual(saved["tiles"][0]["param"], "Make the bed")
        bad = dict(tiles[1])
        for change in ({"type": "pie"}, {"source": "secrets"}, {"size": "xl"}, {"range": "999"}, {"id": "a b"}, {"id": "a1"}):
            self.assert_rejected("/api/vitals", {"prefs": {"tiles": [tiles[0], {**bad, **change}]}}, 400)
        self.assert_rejected("/api/vitals", {"prefs": {"tiles": [{"id": "h", "type": "kpi", "source": "habit", "size": "s", "range": "7"}]}}, 400)
        self.assert_rejected("/api/vitals", {"prefs": {"tiles": [{**bad, "id": f"t{i}"} for i in range(25)]}}, 400)
        self.assert_rejected("/api/vitals", {"prefs": {"tiles": "nope"}}, 400)
        self.assert_rejected("/api/vitals", {"prefs": {"tiles": [{**bad, "hidden": "yes"}]}}, 400)
        self.post("/api/vitals", {"prefs": {"tiles": [{**bad, "hidden": True}, {**bad, "id": "c3", "hidden": False}]}})
        got = self.data()["vitals"]["prefs"]["tiles"]
        self.assertTrue(got[0]["hidden"])
        self.assertNotIn("hidden", got[1])

    def test_word_and_wheel_are_kept_per_year(self):
        self.post("/api/vitals", {"year": 2026, "word_of_year": "FOCUS", "life_wheel": {"Body": 7}})
        self.post("/api/vitals", {"year": 2027, "word_of_year": "BOLD", "life_wheel": {"Body": 3}})
        years = self.data()["vitals"]["years"]
        self.assertEqual(years["2026"]["word"], "FOCUS")
        self.assertEqual(years["2026"]["life_wheel"], {"Body": 7})
        self.assertEqual(years["2027"]["word"], "BOLD")
        self.assertEqual(years["2027"]["life_wheel"], {"Body": 3})

    def test_vitals_ignores_unknown_fields(self):
        self.post("/api/vitals", {"date": "2026-12-17", "hack": "x"})
        self.assertNotIn("hack", self.data()["vitals"]["days"]["2026-12-17"])

    def test_energy(self):
        self.post("/api/energy", {"date": "2026-12-17", "level": "BEAST"})
        self.assertEqual(self.data()["energy_logs"]["2026-12-17"], "beast")
        self.assert_rejected("/api/energy", {"date": "2026-12-17", "level": "meh"}, 400)

    def test_command_does_not_touch_other_months(self):
        before = self.data()
        code, resp = self.post("/api/command", {"text": "done: make the bed", "month_id": "2027-01", "today": "2027-01-01"})
        self.assertEqual(code, 200)
        self.assertEqual(resp["data"]["months"], before["months"])
        self.assert_rejected("/api/command", {"text": "  "}, 400)


class MonthAndSyncTests(ApiCase):
    def test_start_month(self):
        code, resp = self.post("/api/month/start", {"month_id": "2027-01", "habit_ids": ["2026-12-h1"]})
        self.assertEqual(code, 200)
        self.assertEqual([h["name"] for h in month_of(resp["data"], "2027-01")["habits"]], ["Make the bed"])
        self.assert_rejected("/api/month/start", {"month_id": "2027-01"}, 409)
        self.assert_rejected("/api/month/start", {"month_id": "bad"}, 400)

    def fresh_from_excel(self):
        fresh = make_data()
        dec = month_of(fresh, "2026-12")
        dec["habits"].append({"id": "x", "index": 4, "name": "Brand new from Excel", "goal": 31, "days": [0] * 31})
        dec["tasks_by_date"]["2026-12-01"].append({"id": "x1", "title": "New dated", "done": False})
        fresh["goals"].append({"id": "g-9", "title": "New goal from Excel", "area": "", "reward": "", "status": "", "deadline": "", "steps": []})
        return fresh

    def test_merge_adds_new_items_and_keeps_local_edits(self):
        self.post("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "2026-12-h2", "day_index": 0})
        with mock.patch.object(server.parse_workbook, "parse_workbook", return_value=self.fresh_from_excel()):
            code, resp = self.post("/api/sync/excel", {"mode": "merge"})
        self.assertEqual(code, 200)
        dec = month_of(resp["data"], "2026-12")
        self.assertIn("Brand new from Excel", [h["name"] for h in dec["habits"]])
        self.assertEqual(dec["habits"][1]["days"][0], 1, "local tick survives the merge")
        self.assertIn("New goal from Excel", [g["title"] for g in resp["data"]["goals"]])

    def test_deleted_items_do_not_come_back_after_merge(self):
        self.post("/api/habit/delete", {"month_id": "2026-12", "habit_id": "2026-12-h1"})
        self.post("/api/task/delete", {"month_id": "2026-12", "date": "2026-12-01", "task_id": "d1"})
        self.post("/api/goal/delete", {"goal_id": "g-1"})
        with mock.patch.object(server.parse_workbook, "parse_workbook", return_value=self.fresh_from_excel()):
            code, resp = self.post("/api/sync/excel", {})
        d = resp["data"]
        self.assertNotIn("Make the bed", [h["name"] for h in month_of(d, "2026-12")["habits"]])
        self.assertNotIn("Pay rent", [t["title"] for t in month_of(d, "2026-12")["tasks_by_date"]["2026-12-01"]])
        self.assertNotIn("PAY OFF DEBT", [g["title"] for g in d["goals"]])
        # ...but a habit deleted from December does not block the same habit in November
        self.assertIn("Make the bed", [h["name"] for h in month_of(d, "2026-11")["habits"]])

    def test_only_merge_mode_exists(self):
        for mode in ("reset", "replace", ""):
            with self.subTest(mode=mode):
                self.assert_rejected("/api/sync/excel", {"mode": mode}, 400)


if __name__ == "__main__":
    unittest.main()
