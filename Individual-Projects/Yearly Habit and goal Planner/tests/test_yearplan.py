import json
import unittest

from tests.helpers import make_data
import goalmap
import yearplan


class YearPlanTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()

    def run_op(self, **body):
        body.setdefault("year", 2027)
        yearplan.apply(self.data, body)

    def nodes(self, year="2027"):
        return self.data.get("yearplans", {}).get(year, {}).get("nodes", [])

    def node(self, title):
        return next(n for n in self.nodes() if n["title"] == title)

    def test_add_rename_delete_and_years_are_independent(self):
        self.run_op(op="add", title="  Health  ")
        self.run_op(op="add", parent=self.node("Health")["id"], title="Run")
        self.run_op(op="add", title="Other year", year=2028)
        self.run_op(op="rename", id="root", title="My 2027")
        self.run_op(op="rename", id=self.node("Run")["id"], title="Run 10k")
        self.assertEqual(self.data["yearplans"]["2027"]["title"], "My 2027")
        self.assertEqual(len(self.nodes("2028")), 1)
        self.run_op(op="delete", id=self.node("Health")["id"])
        self.assertEqual(self.nodes(), [])
        self.assertEqual(len(self.nodes("2028")), 1)

    def test_new_plan_is_titled_focus(self):
        self.run_op(op="add", title="Health")
        self.assertEqual(self.data["yearplans"]["2027"]["title"], "2027 Focus")

    def test_copy_life_copies_top_level_areas_once(self):
        with self.assertRaises(ValueError):
            self.run_op(op="copy_life")
        goalmap.apply(self.data, {"op": "template"})
        self.run_op(op="copy_life")
        self.assertEqual([n["title"] for n in self.nodes()], list(goalmap.TEMPLATE))
        self.assertTrue(all(n["parent"] is None for n in self.nodes()))
        with self.assertRaises(ValueError):
            self.run_op(op="copy_life")

    def test_goal_leaf_links_once_cannot_have_children_and_goes_with_the_goal(self):
        goal = self.data["goals"][0]
        self.run_op(op="add", title="Money")
        self.run_op(op="add", parent=self.node("Money")["id"], goal_id=goal["id"])
        leaf = self.nodes()[-1]
        self.assertEqual(leaf["goal_id"], goal["id"])
        with self.assertRaises(ValueError):
            self.run_op(op="add", parent=self.node("Money")["id"], goal_id=goal["id"])
        with self.assertRaises(ValueError):
            self.run_op(op="add", parent=leaf["id"], title="Child")
        with self.assertRaises(ValueError):
            self.run_op(op="rename", id=leaf["id"], title="Nope")
        yearplan.forget_goal(self.data, goal["id"])
        self.assertEqual([n["title"] for n in self.nodes()], ["Money"])

    def test_attach_puts_a_new_goal_on_the_plan(self):
        goal = {"id": "goal-9", "title": "Learn Spanish", "steps": []}
        yearplan.attach(self.data, 2027, None, goal)
        self.assertEqual(self.nodes()[0]["goal_id"], "goal-9")
        with self.assertRaises(ValueError):
            yearplan.attach(self.data, 1999, None, goal)
        with self.assertRaises(LookupError):
            yearplan.attach(self.data, 2027, "missing", goal)

    def test_bad_input_changes_nothing(self):
        self.run_op(op="add", title="Health")
        before = json.dumps(self.data, sort_keys=True)
        deep = self.node("Health")["id"]
        for _ in range(yearplan.MAX_DEPTH - 1):
            self.run_op(op="add", parent=deep, title="Deeper")
            deep = self.nodes()[-1]["id"]
        before = json.dumps(self.data, sort_keys=True)
        bad = [dict(op="add", title=""), dict(op="add", title="x" * 61), dict(op="add", parent=deep, title="Too deep"),
               dict(op="add", parent="missing", title="A"), dict(op="rename", id="missing", title="A"),
               dict(op="delete", id="missing"), dict(op="add", goal_id="nope"), dict(op="fly"),
               dict(op="add", title="A", year=1999), dict(op="add", title="A", year="abc"), dict(op="add", title="A", year=None)]
        for body in bad:
            with self.assertRaises((ValueError, LookupError), msg=str(body)):
                self.run_op(**body)
        self.assertEqual(json.dumps(self.data, sort_keys=True), before)


if __name__ == "__main__":
    unittest.main()
