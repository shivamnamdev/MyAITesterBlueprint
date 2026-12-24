import unittest

from tests.helpers import make_data
import goal_actions
import month_manager

TODAY = "2026-12-10"


class GoalActionTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()
        self.goal = self.data["goals"][0]
        self.nov, self.dec = self.data["months"]

    def add(self, freq, title="Walk", **extra):
        goal_actions.apply(self.data, {"op": "add", "goal_id": self.goal["id"], "freq": freq, "title": title, "today": TODAY, **extra})
        return self.goal["actions"][-1]

    def linked(self, month, action):
        return [i for lst in goal_actions._items(month) for i in lst if i.get("action_id") == action["id"]]

    def test_each_frequency_creates_the_right_items_from_today_on(self):
        daily, weekly, monthly = self.add("daily", days=20), self.add("weekly", "Plan"), self.add("monthly", "Review")
        this_year, later = self.add("yearly", "Check-up", month=12), self.add("yearly", "Renew", month=3)
        self.assertEqual([h["goal"] for h in self.linked(self.dec, daily)], [20])
        self.assertEqual(len(self.linked(self.dec, weekly)), 4)  # weeks 2 to 5
        self.assertEqual(len(self.linked(self.dec, monthly)), 1)
        self.assertEqual(len(self.linked(self.dec, this_year)), 1)
        self.assertEqual(self.linked(self.dec, later), [])
        for action in (daily, weekly, monthly, this_year):
            self.assertEqual(self.linked(self.nov, action), [])

    def test_a_habit_with_the_same_name_is_linked_not_duplicated(self):
        count = len(self.dec["habits"])
        action = self.add("daily", "make the BED")
        self.assertEqual((len(self.dec["habits"]), len(self.linked(self.dec, action))), (count, 1))

    def test_new_month_carries_and_creates_without_duplicates(self):
        daily, weekly, monthly, yearly = self.add("daily"), self.add("weekly", "Plan"), self.add("monthly", "Review"), self.add("yearly", "Check-up", month=2)
        jan = month_manager.start_month(self.data, "2027-01")
        self.assertEqual([len(self.linked(jan, a)) for a in (daily, weekly, monthly, yearly)], [1, 5, 1, 0])
        self.assertEqual(sum(t["title"] == "Review" for t in jan["monthly_tasks"]), 1)
        feb = month_manager.start_month(self.data, "2027-02")
        self.assertEqual([len(self.linked(feb, a)) for a in (weekly, yearly)], [4, 1])
        october = month_manager.start_month(self.data, "2026-10")
        self.assertEqual(self.linked(october, monthly), [])

    def test_unchosen_habit_and_achieved_goal_stay_out(self):
        daily, monthly = self.add("daily"), self.add("monthly", "Review")
        jan = month_manager.start_month(self.data, "2027-01", habit_ids=[])
        self.assertEqual(self.linked(jan, daily), [])
        self.goal["status"] = "✓ Achieved"
        feb = month_manager.start_month(self.data, "2027-02")
        self.assertEqual(self.linked(feb, monthly), [])

    def test_update_renames_and_delete_keeps_ticked_items(self):
        daily, weekly = self.add("daily", days=10), self.add("weekly", "Plan")
        goal_actions.apply(self.data, {"op": "update", "goal_id": self.goal["id"], "action_id": daily["id"], "title": "Run", "days": "", "today": TODAY})
        habit = self.linked(self.dec, daily)[0]
        self.assertEqual((habit["name"], habit["goal"]), ("Run", 31))
        habit["days"][0] = 1
        done = self.linked(self.dec, weekly)[0]
        done["done"] = True
        goal_actions.drop_all(self.data, self.goal, TODAY)
        self.assertIn(habit, self.dec["habits"])
        self.assertNotIn("action_id", habit)
        titles = [t["title"] for lst in self.dec["weekly_tasks"].values() for t in lst]
        self.assertEqual(titles.count("Plan"), 1)

    def test_bad_input_changes_nothing(self):
        before = str(self.data)
        for extra in ({"freq": "hourly"}, {"title": " "}, {"freq": "daily", "days": 40}, {"freq": "yearly", "month": 13}):
            with self.assertRaises(ValueError):
                self.add(**{"freq": "weekly", **extra})
        with self.assertRaises(LookupError):
            goal_actions.apply(self.data, {"op": "delete", "goal_id": self.goal["id"], "action_id": "none"})
        self.assertEqual(str(self.data), before)
