import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import year_profiles as yp  # noqa: E402


def months(*years):
    return [{"year": y, "month": 1} for y in years]


class LegacyYearTests(unittest.TestCase):
    def test_most_months_win(self):
        self.assertEqual(yp.legacy_year(months(2025, *[2026] * 12), 2027), 2026)

    def test_tie_goes_to_later_year(self):
        self.assertEqual(yp.legacy_year(months(2026, 2027), 2027), 2027)

    def test_no_months_uses_today(self):
        self.assertEqual(yp.legacy_year([], 2026), 2026)

    def test_valid_year(self):
        self.assertEqual(yp.valid_year("2027"), 2027)
        for bad in (None, "x", 1999, 2101, ""):
            self.assertIsNone(yp.valid_year(bad))


class UpdateYearTests(unittest.TestCase):
    def test_writes_are_per_year_and_legacy_is_kept(self):
        vitals = {"word_of_year": "FOCUS", "word_tagline": "t", "life_wheel": {"Body": 7}}
        ms = months(2025, *[2026] * 12, 2027)
        yp.update_year(vitals, ms, 2027, 2027, {"word_of_year": "BOLD", "life_wheel": {"Body": 99, "Mind": -3}})
        self.assertEqual(vitals["years"]["2026"], {"word": "FOCUS", "tagline": "t", "life_wheel": {"Body": 7}})
        self.assertEqual(vitals["years"]["2027"]["word"], "BOLD")
        self.assertEqual(vitals["years"]["2027"]["life_wheel"], {"Body": 10, "Mind": 1})

    def test_empty_word_falls_back(self):
        vitals = {}
        yp.update_year(vitals, [], 2026, 2026, {"word_of_year": "  "})
        self.assertEqual(vitals["years"]["2026"]["word"], "STEADY")

    def test_second_write_does_not_overwrite_migrated_year(self):
        vitals = {"word_of_year": "FOCUS"}
        ms = months(*[2026] * 12)
        yp.update_year(vitals, ms, 2026, 2027, {"word_of_year": "A"})
        yp.update_year(vitals, ms, 2026, 2027, {"word_of_year": "B"})
        self.assertEqual(vitals["years"]["2026"]["word"], "FOCUS")
        self.assertEqual(vitals["years"]["2027"]["word"], "B")


if __name__ == "__main__":
    unittest.main()
