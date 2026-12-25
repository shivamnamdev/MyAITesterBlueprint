import unittest

from tests.helpers import make_data
import server


class UpdateHabitTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()
        self.first, self.last = self.data["months"][0], self.data["months"][-1]
        self.habit = self.last["habits"][0]
        self.old = self.habit["name"]

    def update(self, **body):
        server.update_habit(self.data, {"month_id": self.last["id"], "habit_id": self.habit["id"], **body})

    def test_goal_is_clamped_and_blank_means_every_day(self):
        days = self.last["days_in_month"]
        ticks = list(self.habit["days"])
        for raw, want in ((12, 12), ("7", 7), (99, days), (0, 1), ("", days), (None, days)):
            self.update(goal=raw)
            self.assertEqual(self.habit["goal"], want, raw)
        self.assertEqual(self.habit["days"], ticks)

    def test_rename_all_months_tombstones_old_name_and_updates_tiles(self):
        self.first["habits"][0]["name"] = self.old
        self.data.setdefault("vitals", {})["prefs"] = {"tiles": [{"param": self.old}]}
        self.update(name="  Renamed ")
        self.assertEqual([self.first["habits"][0]["name"], self.habit["name"]], ["Renamed", "Renamed"])
        self.assertIn(f"{self.last['id']}|{self.old}", self.data["deleted"]["habits"])
        self.assertEqual(self.data["vitals"]["prefs"]["tiles"][0]["param"], "Renamed")

    def test_rename_this_month_only(self):
        self.first["habits"][0]["name"] = self.old
        self.update(name="Renamed", all_months=False)
        self.assertEqual(self.first["habits"][0]["name"], self.old)

    def test_invalid_input_changes_nothing(self):
        self.last["habits"].append({**self.habit, "id": "other", "name": "Taken"})
        before = dict(self.habit)
        for body in ({"name": " "}, {"name": "taken", "goal": 3}, {"goal": "abc"}):
            with self.assertRaises(ValueError):
                self.update(**body)
        self.assertEqual(self.habit, before)
        with self.assertRaises(LookupError):
            server.update_habit(self.data, {"month_id": self.last["id"], "habit_id": "nope"})


class UpdateTaskTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()
        self.month = self.data["months"][-1]
        self.mid = self.month["id"]
        self.date = f"{self.mid}-01"
        self.month["tasks_by_date"] = {self.date: [{"id": "d1", "title": "Old", "done": True}]}
        self.month["weekly_tasks"] = {"WEEK 1": [{"id": "w1", "title": "Old", "done": False}]}
        self.month["monthly_tasks"] = [{"id": "m1", "title": "Old", "done": False}]

    def test_renames_each_kind_and_keeps_tick(self):
        for kind, tid in (("task", "d1"), ("weekly_task", "w1"), ("monthly_task", "m1")):
            server.update_task(self.data, kind, {"month_id": self.mid, "date": self.date, "week_key": "WEEK 1", "task_id": tid, "title": " New "})
        self.assertEqual(self.month["tasks_by_date"][self.date][0], {"id": "d1", "title": "New", "done": True})
        self.assertEqual(self.month["weekly_tasks"]["WEEK 1"][0]["title"], "New")
        self.assertEqual(self.month["monthly_tasks"][0]["title"], "New")
        self.assertIn(f"{self.date}|Old", self.data["deleted"]["tasks"])

    def test_blank_or_unknown_changes_nothing(self):
        with self.assertRaises(ValueError):
            server.update_task(self.data, "monthly_task", {"month_id": self.mid, "task_id": "m1", "title": "  "})
        with self.assertRaises(LookupError):
            server.update_task(self.data, "task", {"month_id": self.mid, "date": "nope", "task_id": "d1", "title": "x"})
        self.assertEqual(self.month["monthly_tasks"][0]["title"], "Old")
