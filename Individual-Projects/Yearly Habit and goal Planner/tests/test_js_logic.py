"""Runs the JavaScript unit tests (calendar maths) with Node's built-in runner."""

import shutil
import subprocess
import unittest

from tests.helpers import PROJECT


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class JsLogicTests(unittest.TestCase):
    def test_month_logic(self):
        r = subprocess.run(["node", "--test", "tests/month_logic.test.js"], cwd=PROJECT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_day_logic(self):
        r = subprocess.run(["node", "--test", "tests/day_logic.test.js"], cwd=PROJECT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_optimistic(self):
        r = subprocess.run(["node", "--test", "tests/optimistic.test.js"], cwd=PROJECT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_tiles_logic(self):
        r = subprocess.run(["node", "--test", "tests/tiles_logic.test.js"], cwd=PROJECT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_extras_logic(self):
        r = subprocess.run(["node", "--test", "tests/extras_logic.test.js"], cwd=PROJECT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_help_map(self):
        r = subprocess.run(["node", "--test", "tests/help_map.test.js"], cwd=PROJECT,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
