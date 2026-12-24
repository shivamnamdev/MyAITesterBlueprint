import unittest

from tests.helpers import make_data
import goalmap


class GoalMapTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()
        goalmap.apply(self.data, {"op": "template"})

    def node(self, title):
        return next(n for n in self.data["goalmap"]["nodes"] if n["title"] == title)

    def test_template_has_the_six_areas_and_is_added_once(self):
        areas = [n["title"] for n in self.data["goalmap"]["nodes"] if n["parent"] is None]
        self.assertEqual(areas, list(goalmap.TEMPLATE))
        with self.assertRaises(ValueError):
            goalmap.apply(self.data, {"op": "template"})

    def test_add_rename_and_rename_the_centre(self):
        goalmap.apply(self.data, {"op": "add", "parent": self.node("Travel")["id"], "title": "  Next   trip "})
        goalmap.apply(self.data, {"op": "rename", "id": self.node("Next trip")["id"], "title": "Trips"})
        goalmap.apply(self.data, {"op": "rename", "id": "root", "title": "My plan"})
        self.assertEqual(self.node("Trips")["parent"], self.node("Travel")["id"])
        self.assertEqual(self.data["goalmap"]["title"], "My plan")

    def test_delete_removes_sub_branches_but_keeps_goals(self):
        goal = self.data["goals"][0]
        goalmap.place_goal(self.data, goal, {"node_id": self.node("Parents")["id"], "term": "long"})
        self.assertEqual(goal["area"], "Relationships")
        count = len(self.data["goals"])
        goalmap.apply(self.data, {"op": "delete", "id": self.node("Relationships")["id"]})
        titles = {n["title"] for n in self.data["goalmap"]["nodes"]}
        self.assertFalse(titles & {"Relationships", "Family", "Parents", "Friends"})
        self.assertEqual((len(self.data["goals"]), goal["node_id"], goal["term"]), (count, "", "long"))

    def test_bad_input_changes_nothing(self):
        before = str(self.data["goalmap"])
        deep = self.node("Appearance")["id"]
        for body in ({"op": "add", "title": " "}, {"op": "add", "title": "x" * 61}, {"op": "rename", "id": deep, "title": ""}, {"op": "nope"}):
            with self.assertRaises(ValueError):
                goalmap.apply(self.data, body)
        for body in ({"op": "add", "parent": "gone", "title": "a"}, {"op": "delete", "id": "gone"}):
            with self.assertRaises(LookupError):
                goalmap.apply(self.data, body)
        self.assertEqual(str(self.data["goalmap"]), before)

    def test_renaming_a_goal_does_not_let_excel_bring_the_old_one_back(self):
        goal = self.data["goals"][0]
        old = goal["title"]
        goalmap.rename_goal(self.data, goal, "  New name ")
        self.assertEqual(goal["title"], "New name")
        self.assertIn(old, self.data["deleted"]["goals"])

    def test_depth_and_unknown_branch(self):
        parent = self.node("Appearance")["id"]
        for _ in range(goalmap.MAX_DEPTH - 3):
            goalmap.apply(self.data, {"op": "add", "parent": parent, "title": "deeper"})
            parent = self.data["goalmap"]["nodes"][-1]["id"]
        with self.assertRaises(ValueError):
            goalmap.apply(self.data, {"op": "add", "parent": parent, "title": "too deep"})
        goal = self.data["goals"][0]
        goalmap.place_goal(self.data, goal, {"node_id": "gone", "term": "soon"})
        self.assertEqual((goal["node_id"], goal["term"]), ("", ""))
