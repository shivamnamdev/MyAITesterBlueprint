import unittest

from tests.helpers import make_data
import finance


class FinanceTests(unittest.TestCase):
    def setUp(self):
        self.data = make_data()

    def put(self, value, field="income", kind="real", month="2026-12"):
        finance.apply(self.data, {"month_id": month, "field": field, "kind": kind, "value": value})

    def test_set_round_and_clear_leaves_nothing_behind(self):
        self.put("50000.456")
        self.put(0, kind="projected")
        self.assertEqual(self.data["finances"]["2026-12"]["income"], {"real": 50000.46, "projected": 0})
        self.put("")
        self.put(None, kind="projected")
        self.assertEqual(self.data["finances"], {})

    def test_only_saving_may_be_negative(self):
        self.put("-200", field="saving")
        self.assertEqual(self.data["finances"]["2026-12"]["saving"]["real"], -200)
        with self.assertRaises(ValueError):
            self.put("-1", field="expenditure")

    def test_bad_input_changes_nothing(self):
        self.put(10)
        before = str(self.data["finances"])
        for body in ({"value": "abc"}, {"value": "nan"}, {"value": "1e20"}, {"month": "2026-13", "value": 1},
                     {"field": "debt", "value": 1}, {"kind": "guess", "value": 1}):
            with self.assertRaises(ValueError):
                self.put(body.pop("value"), **body)
        self.assertEqual(str(self.data["finances"]), before)
