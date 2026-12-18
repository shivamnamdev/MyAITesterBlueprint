"""Daily-task dates: read by header position (SOP 01) so Sept (text dates) and Nov/Dec (stale Oct dates) load."""

import copy
import datetime as dt
import unittest
import zipfile

import parse_workbook as pw
import server
from tests.helpers import make_data

HAVE_XLSX = pw.DEFAULT_XLSX.exists()


class DayHeaderTests(unittest.TestCase):
    def test_header_shapes(self):
        for v in ("1 -Sept", "2-Sept", "10-Sept", " 30 - Sep ", 46296, 46296.0):
            self.assertTrue(pw.is_day_header(v), v)
        for v in (None, "", "DAILY TASKS", "WEEK 1", "TOTAL TASKS", True, 12, "Sept", "Call bank 3-pm x"):
            self.assertFalse(pw.is_day_header(v), v)


@unittest.skipUnless(HAVE_XLSX, "workbook not present")
class WorkbookDateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.months = {m["id"]: m for m in pw.parse_workbook()["months"]}

    def test_every_task_date_is_inside_its_month(self):
        for mid, m in self.months.items():
            for key in m["tasks_by_date"]:
                self.assertTrue(key.startswith(mid + "-"), f"{mid} holds {key}")
                self.assertLessEqual(int(key[-2:]), m["days_in_month"])

    def test_sept_nov_dec_have_daily_tasks(self):
        for mid in ("2026-09", "2026-11", "2026-12"):
            n = sum(len(v) for v in self.months[mid]["tasks_by_date"].values())
            self.assertGreater(n, 0, f"{mid} has no daily tasks")

    def test_position_matches_serial_where_the_sheet_is_right(self):
        """For months whose headers are real, correct serial dates, position and value agree."""
        with zipfile.ZipFile(pw.DEFAULT_XLSX) as z:
            ss = pw.load_shared_strings(z)
            for name, path in pw.get_sheet_map(z):
                if not name.endswith("Habit Tracker"):
                    continue
                m = next(x for x in self.months.values() if x["sheet_name"] == name)
                if m["id"] in ("2026-09", "2026-11", "2026-12", "2025-12"):
                    continue
                cells = pw.read_sheet_cells(z, path, ss)
                serials = [cells[(r, c)] for r in range(58, 106) for c in (2, 9, 16, 23, 30, 37, 44)
                           if isinstance(cells.get((r, c)), (int, float)) and 45000 <= cells[(r, c)] <= 50000]
                dates = [(dt.date(1899, 12, 30) + dt.timedelta(days=int(v))).isoformat() for v in serials]
                # a sheet may have fewer headers than days (July stops at 30); never more than the month
                self.assertEqual(dates[: m["days_in_month"]], [f"{m['id']}-{d:02d}" for d in range(1, len(dates[: m["days_in_month"]]) + 1)], name)
                self.assertGreaterEqual(len(dates), m["days_in_month"] - 1, name)


class RepairTests(unittest.TestCase):
    def month_with_strays(self, gone=None):
        data = make_data()
        dec = next(m for m in data["months"] if m["id"] == "2026-12")
        dec["tasks_by_date"] = {
            "2026-10-05": [{"id": "a", "title": "Stray October row", "done": True}, {"id": "b", "title": "Second", "done": False}],
            "2026-12-05": [{"id": "c", "title": "Second", "done": False}],
            "2026-10-31": [{"id": "e", "title": "Last day", "done": False}],
        }
        return dec, gone or {}

    def test_strays_move_to_same_day_of_the_month_keeping_done(self):
        dec, gone = self.month_with_strays()
        self.assertEqual(server.repair_misdated_tasks(dec, gone), 2)
        t = dec["tasks_by_date"]
        self.assertEqual(sorted(t), ["2026-12-05", "2026-12-31"])
        self.assertEqual([x["title"] for x in t["2026-12-05"]], ["Second", "Stray October row"])  # "Second" not duplicated
        self.assertTrue(next(x for x in t["2026-12-05"] if x["title"] == "Stray October row")["done"])
        self.assertEqual(len({x["id"] for k in t for x in t[k]}), 3)

    def test_deleted_tasks_stay_deleted_under_old_or_new_date(self):
        dec, _ = self.month_with_strays()
        server.repair_misdated_tasks(dec, {"tasks": ["2026-10-05|Stray October row", "2026-12-31|Last day"]})
        self.assertEqual([x["title"] for x in dec["tasks_by_date"]["2026-12-05"]], ["Second"])
        self.assertNotIn("2026-12-31", dec["tasks_by_date"])

    def test_in_month_dates_are_untouched_and_second_run_is_a_no_op(self):
        dec, gone = self.month_with_strays()
        server.repair_misdated_tasks(dec, gone)
        snap = copy.deepcopy(dec["tasks_by_date"])
        self.assertEqual(server.repair_misdated_tasks(dec, gone), 0)
        self.assertEqual(dec["tasks_by_date"], snap)

    def test_day_beyond_month_length_is_left_alone(self):
        data = make_data()
        nov = next(m for m in data["months"] if m["id"] == "2026-11")  # 30 days
        nov["tasks_by_date"] = {"2026-10-31": [{"id": "z", "title": "x", "done": False}]}
        self.assertEqual(server.repair_misdated_tasks(nov, {}), 0)
        self.assertIn("2026-10-31", nov["tasks_by_date"])

    def test_merge_from_excel_runs_the_repair(self):
        cur, fresh = make_data(), make_data()
        for m in fresh["months"]:  # the fixed parser never emits out-of-month dates
            m["tasks_by_date"] = {k: v for k, v in m["tasks_by_date"].items() if k.startswith(m["id"])}
        dec = next(m for m in cur["months"] if m["id"] == "2026-12")
        before = len(dec["tasks_by_date"].get("2026-10-05", []))
        self.assertEqual(before, 1)
        out = server.merge_from_excel(cur, fresh)
        dec = next(m for m in out["months"] if m["id"] == "2026-12")
        self.assertNotIn("2026-10-05", dec["tasks_by_date"])
        self.assertEqual([t["title"] for t in dec["tasks_by_date"]["2026-12-05"]], ["Stray October row"])


if __name__ == "__main__":
    unittest.main()
