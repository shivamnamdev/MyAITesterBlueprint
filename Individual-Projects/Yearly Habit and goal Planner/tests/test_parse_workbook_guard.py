"""parse_workbook.py must never overwrite existing planner data."""

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tests.helpers import PROJECT


@unittest.skipUnless(list(PROJECT.glob("*.xlsx")), "workbook not present")
class OverwriteGuardTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        shutil.copytree(PROJECT / "tools", self.root / "tools", ignore=shutil.ignore_patterns("__pycache__"))
        for x in PROJECT.glob("*.xlsx"):
            shutil.copy(x, self.root)
        self.out = self.root / "data" / "planner_data.json"

    def tearDown(self):
        self.tmp.cleanup()

    def run_tool(self):
        return subprocess.run([sys.executable, "-B", str(self.root / "tools" / "parse_workbook.py")],
                              capture_output=True, text=True, cwd=self.root, timeout=60)

    def test_refuses_and_leaves_existing_data_untouched(self):
        self.out.parent.mkdir()
        self.out.write_text('{"precious": "my ticks"}', encoding="utf-8")
        r = self.run_tool()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Refusing to overwrite", r.stderr)
        self.assertEqual(self.out.read_text(encoding="utf-8"), '{"precious": "my ticks"}')

    def test_seeds_a_fresh_setup(self):
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(self.out.is_file() and self.out.stat().st_size > 1000)


if __name__ == "__main__":
    unittest.main()
