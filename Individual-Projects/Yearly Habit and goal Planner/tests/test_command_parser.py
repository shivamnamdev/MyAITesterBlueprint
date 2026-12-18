import copy
import unittest

from tests.helpers import make_data, month_of
import command_parser as cp

TODAY = "2026-12-17"


class CommandTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()

    def run_cmd(self, text, month_id="2026-12", today=TODAY):
        return cp.execute_command(self.data, text, month_id, today)[1]

    def dec(self):
        return month_of(self.data, "2026-12")

    def test_done_marks_todays_habit_in_the_right_month_only(self):
        logs = self.run_cmd("done: make the bed")
        self.assertEqual(self.dec()["habits"][0]["days"][16], 1)
        self.assertEqual(month_of(self.data, "2026-11")["habits"][0]["days"][16], 0)
        self.assertIn("Make the bed", logs[0])

    def test_done_marks_todays_task(self):
        self.dec()["tasks_by_date"][TODAY] = [{"id": "x", "title": "Call the bank", "done": False}]
        self.run_cmd("done: call the bank")
        self.assertTrue(self.dec()["tasks_by_date"][TODAY][0]["done"])

    def test_done_with_commas_marks_several(self):
        self.run_cmd("done: make the bed, mma")
        self.assertEqual([h["days"][16] for h in self.dec()["habits"]], [1, 0, 1])

    def test_no_match_is_reported_and_changes_nothing(self):
        before = copy.deepcopy(self.data)
        logs = self.run_cmd("done: something that does not exist")
        self.assertIn("No habit or today's task matched", logs[0])
        self.assertEqual(self.data["months"], before["months"])

    def test_add_task_defaults_to_today_and_understands_tomorrow_and_iso(self):
        self.run_cmd("add task: Buy flowers")
        self.run_cmd("add task: Dentist tomorrow")
        self.run_cmd("add task: Passport 2026-12-24")
        tbd = self.dec()["tasks_by_date"]
        self.assertEqual(tbd[TODAY][0]["title"], "Buy flowers")
        self.assertEqual(tbd["2026-12-18"][0]["title"], "Dentist")
        self.assertEqual(tbd["2026-12-24"][0]["title"], "Passport")

    def test_add_task_for_another_month_lands_in_that_month(self):
        self.run_cmd("add task: Plan ahead 2026-11-20")
        self.assertEqual(month_of(self.data, "2026-11")["tasks_by_date"]["2026-11-20"][0]["title"], "Plan ahead")

    def test_add_habit(self):
        self.run_cmd("add habit: Stretch")
        h = self.dec()["habits"][-1]
        self.assertEqual((h["name"], h["days"]), ("Stretch", [0] * 31))
        self.assertEqual(h["index"], 4)

    def test_energy(self):
        self.run_cmd("energy: beast mode")
        self.assertEqual(self.data["energy_logs"][TODAY], "beast")

    def test_quest_completes_once(self):
        self.run_cmd("quest: deep")
        logs = self.run_cmd("quest: deep")
        self.assertEqual(self.data["side_quests"][1]["completed_dates"], [TODAY])
        self.assertIn("already completed", logs[0])

    def test_multiple_commands(self):
        logs = self.run_cmd("add task: A; add task: B\nenergy: high")
        self.assertEqual(len(logs), 3)

    def test_missing_month_never_falls_back_to_another_month(self):
        before = copy.deepcopy(self.data["months"])
        self.run_cmd("done: make the bed; add habit: Stretch; add task: X", month_id="2027-01", today="2027-01-01")
        # the task goes to wherever the date says, but no existing month's habits are touched
        self.assertEqual([m["habits"] for m in self.data["months"]], [m["habits"] for m in before])


class RolloverTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()

    def test_moves_unfinished_earlier_tasks_within_the_month(self):
        moved = cp.rollover_unfinished_tasks(self.data, "2026-12", "2026-12-17")
        tbd = month_of(self.data, "2026-12")["tasks_by_date"]
        self.assertEqual(moved, 2)
        self.assertEqual({t["title"] for t in tbd["2026-12-17"]}, {"Pay rent", "Call bank"})
        self.assertEqual([t["title"] for t in tbd["2026-12-01"]], ["Finished one"])  # finished stays as history
        self.assertEqual(tbd["2026-12-10"], [])

    def test_rows_dated_outside_the_month_are_left_alone(self):
        cp.rollover_unfinished_tasks(self.data, "2026-12", "2026-12-17")
        tbd = month_of(self.data, "2026-12")["tasks_by_date"]
        self.assertEqual(tbd["2026-10-05"][0]["title"], "Stray October row")
        self.assertNotIn("Stray October row", [t["title"] for t in tbd["2026-12-17"]])

    def test_later_dates_and_the_target_date_are_not_moved(self):
        cp.rollover_unfinished_tasks(self.data, "2026-12", "2026-12-05")
        tbd = month_of(self.data, "2026-12")["tasks_by_date"]
        self.assertEqual([t["title"] for t in tbd["2026-12-10"]], ["Call bank"])

    def test_duplicate_titles_are_not_duplicated(self):
        month_of(self.data, "2026-12")["tasks_by_date"]["2026-12-17"] = [{"id": "z", "title": "pay rent", "done": False}]
        cp.rollover_unfinished_tasks(self.data, "2026-12", "2026-12-17")
        titles = [t["title"].lower() for t in month_of(self.data, "2026-12")["tasks_by_date"]["2026-12-17"]]
        self.assertEqual(titles.count("pay rent"), 1)

    def test_unknown_month_moves_nothing(self):
        self.assertEqual(cp.rollover_unfinished_tasks(self.data, "2027-01", "2027-01-01"), 0)


class EnsureFlowFieldsTests(unittest.TestCase):
    def test_seeds_defaults_when_missing(self):
        d = cp.ensure_flow_fields({})
        self.assertEqual(len(d["side_quests"]), len(cp.DEFAULT_SIDE_QUESTS))
        self.assertEqual(d["energy_logs"], {})

    def test_seeded_defaults_are_independent_copies(self):
        d = cp.ensure_flow_fields({})
        d["side_quests"][0]["completed_dates"].append("2026-12-17")
        self.assertEqual(cp.DEFAULT_SIDE_QUESTS[0]["completed_dates"], [])

    def test_an_emptied_list_stays_empty(self):
        self.assertEqual(cp.ensure_flow_fields({"side_quests": []})["side_quests"], [])

    def test_a_non_list_is_replaced_with_defaults(self):
        self.assertTrue(cp.ensure_flow_fields({"side_quests": None})["side_quests"])


if __name__ == "__main__":
    unittest.main()
