"""A new user must not inherit the owner's personal text (SOP 03, SOP 04)."""

import re
import unittest

from tests.helpers import PROJECT
import command_parser
import store


class GenericDefaultsTests(unittest.TestCase):
    OWNER_WORDS = ("shivam", "kettlebell", "job /", "network touches", "istqb", "playwright", "selenium")

    def test_new_user_quests_are_generic(self):
        quests = store.new_user_doc()["side_quests"]
        self.assertEqual(len(quests), 5)
        text = " ".join(q["title"] for q in quests).lower()
        for word in self.OWNER_WORDS:
            self.assertNotIn(word, text)
        self.assertEqual(len({q["id"] for q in quests}), 5)

    def test_quest_seeding_rules_are_unchanged(self):
        self.assertEqual(command_parser.ensure_flow_fields({"side_quests": []})["side_quests"], [])
        self.assertEqual(len(command_parser.ensure_flow_fields({})["side_quests"]), 5)

    def test_no_personal_name_is_hard_coded_in_the_web_app(self):
        for path in (PROJECT / "web").glob("*.js"):
            self.assertIsNone(re.search(r"shivam", path.read_text(encoding="utf-8"), re.I), path.name)
        self.assertIn("Auth?.name", (PROJECT / "web" / "today.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
