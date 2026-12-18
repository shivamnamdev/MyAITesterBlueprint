"""The weekday letters the Month view shows must equal the workbook's own header (row 11) for every month sheet."""

import json
import shutil
import subprocess
import unittest
import zipfile

from tests.helpers import PROJECT
import parse_workbook as pw

NODE_SNIPPET = """
const L = require('./web/month_logic.js');
const req = JSON.parse(process.argv[1]);
console.log(JSON.stringify(req.map(({year, month, days}) =>
  Array.from({length: days}, (_, i) => L.weekdayLetter(year, month, i + 1)))));
"""


@unittest.skipUnless(pw.DEFAULT_XLSX.exists() and shutil.which("node"), "workbook or node missing")
class WeekdayHeaderTests(unittest.TestCase):
    def test_letters_match_every_sheet(self):
        with zipfile.ZipFile(pw.DEFAULT_XLSX) as z:
            ss = pw.load_shared_strings(z)
            sheets = [(n, p) for n, p in pw.get_sheet_map(z) if n.endswith("Habit Tracker")]
            parsed = {m["sheet_name"]: m for m in pw.parse_workbook()["months"]}
            wanted, from_excel = [], []
            for name, path in sheets:
                m = parsed[name]
                cells = pw.read_sheet_cells(z, path, ss)
                letters = [cells.get((11, 9 + i)) for i in range(m["days_in_month"])]
                self.assertTrue(all(letters), f"{name}: missing weekday letter in row 11")
                wanted.append({"year": m["year"], "month": m["month"], "days": m["days_in_month"]})
                from_excel.append(letters)
        self.assertGreaterEqual(len(sheets), 13)
        out = subprocess.run(["node", "-e", NODE_SNIPPET, json.dumps(wanted)], cwd=PROJECT,
                             capture_output=True, text=True, timeout=60, check=True).stdout
        ours = json.loads(out)
        for req, a, b in zip(wanted, from_excel, ours):
            self.assertEqual(a, b, f"{req['year']}-{req['month']:02d}: workbook {''.join(a)} vs ours {''.join(b)}")


if __name__ == "__main__":
    unittest.main()
