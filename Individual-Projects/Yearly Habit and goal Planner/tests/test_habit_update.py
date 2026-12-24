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
