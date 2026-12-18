import copy
import unittest

from tests.helpers import make_data, month_of
import month_manager
from month_manager import MonthError, start_month


class StartMonthTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()

    def test_creates_next_month_with_empty_days(self):
        new = start_month(self.data, "2027-01")
        self.assertEqual((new["label"], new["year"], new["month"], new["days_in_month"]), ("Jan 2027", 2027, 1, 31))
        self.assertEqual([m["id"] for m in self.data["months"]], ["2026-11", "2026-12", "2027-01"])
        for h in new["habits"]:
            self.assertEqual(h["days"], [0] * 31)

    def test_source_month_is_not_modified(self):
        before = copy.deepcopy(month_of(self.data, "2026-12"))
        start_month(self.data, "2027-01")
        self.assertEqual(month_of(self.data, "2026-12"), before)

    def test_only_chosen_habits_are_carried_in_source_order(self):
        new = start_month(self.data, "2027-01", habit_ids=["2026-12-h3", "2026-12-h1"])
        self.assertEqual([h["name"] for h in new["habits"]], ["Make the bed", "MMA Training"])
        self.assertEqual([h["index"] for h in new["habits"]], [1, 2])

    def test_empty_selection_carries_no_habits(self):
        self.assertEqual(start_month(self.data, "2027-01", habit_ids=[])["habits"], [])

    def test_omitted_selection_carries_all(self):
        self.assertEqual(len(start_month(self.data, "2027-01")["habits"]), 3)

    def test_goal_rule(self):
        # full-month goal follows the new month's length; other goals are kept but capped
        new = start_month(self.data, "2027-02")  # 28 days
        goals = {h["name"]: h["goal"] for h in new["habits"]}
        self.assertEqual(goals["Make the bed"], 28)
        self.assertEqual(goals["Read 20 pages"], 20)
        self.assertEqual(goals["MMA Training"], 28)

    def test_month_lengths(self):
        self.assertEqual(start_month(make_data(), "2027-02")["days_in_month"], 28)
        self.assertEqual(start_month(make_data(), "2028-02")["days_in_month"], 29)

    def test_list_items_carry_only_when_unfinished_and_requested(self):
        carried = start_month(self.data, "2027-01", carry_list=True)["monthly_tasks"]
        self.assertEqual([t["title"] for t in carried], ["Renew passport"])
        self.assertFalse(carried[0]["done"])
        self.assertEqual(start_month(make_data(), "2027-01", carry_list=False)["monthly_tasks"], [])

    def test_dated_and_weekly_tasks_start_empty(self):
        new = start_month(self.data, "2027-01")
        self.assertEqual((new["tasks_by_date"], new["weekly_tasks"]), ({}, {}))

    def test_new_ids_are_unique(self):
        new = start_month(self.data, "2027-01")
        ids = [h["id"] for h in new["habits"]] + [t["id"] for t in new["monthly_tasks"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertTrue(all(i.startswith("2027-01-") for i in ids))

    def test_uses_latest_earlier_month_as_source(self):
        start_month(self.data, "2027-01", habit_ids=["2026-12-h1"])
        feb = start_month(self.data, "2027-02")
        self.assertEqual([h["name"] for h in feb["habits"]], ["Make the bed"])

    def test_creating_a_gap_month_uses_earlier_source(self):
        self.assertEqual(len(start_month(self.data, "2027-03")["habits"]), 3)

    def test_errors(self):
        for bad in ("2027-13", "2027-1", "january", "", "1999-01"):
            with self.subTest(bad=bad), self.assertRaises(MonthError) as cm:
                start_month(self.data, bad)
            self.assertEqual(cm.exception.status, 400)
        with self.assertRaises(MonthError) as cm:
            start_month(self.data, "2026-12")
        self.assertEqual(cm.exception.status, 409)

    def test_failed_calls_change_nothing(self):
        before = copy.deepcopy(self.data)
        for bad in ("2026-12", "nope", "1999-01"):
            with self.assertRaises(MonthError):
                start_month(self.data, bad)
        self.assertEqual(self.data, before)


if __name__ == "__main__":
    unittest.main()


class EmptyPlannerTests(unittest.TestCase):
    def test_first_month_of_a_new_planner_has_no_habits(self):
        from month_manager import start_month
        data = {"months": []}
        m = start_month(data, "2026-12")
        self.assertEqual((m["id"], m["days_in_month"], m["habits"], m["monthly_tasks"]), ("2026-12", 31, [], []))
        self.assertEqual([x["id"] for x in data["months"]], ["2026-12"])

    def test_a_month_before_all_others_starts_empty_and_leaves_them_alone(self):
        from month_manager import start_month
        later = {"id": "2026-12", "habits": [{"id": "h", "name": "Keep", "goal": 31, "days": [1] * 31}],
                 "monthly_tasks": [{"id": "t", "title": "Open", "done": False}], "days_in_month": 31}
        data = {"months": [copy.deepcopy(later)]}
        m = start_month(data, "2026-06")
        self.assertEqual((m["days_in_month"], m["habits"], m["monthly_tasks"]), (30, [], []))
        self.assertEqual([x["id"] for x in data["months"]], ["2026-06", "2026-12"])
        self.assertEqual(data["months"][1], later)
