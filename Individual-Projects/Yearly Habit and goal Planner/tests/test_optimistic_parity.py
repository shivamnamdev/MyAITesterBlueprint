"""The browser's instant toggles (web/optimistic.js) must give exactly what the server gives (SOP 12)."""

import copy
import json
import shutil
import subprocess
import unittest

from tests.helpers import PROJECT, make_data
from tests.test_api import ApiCase

CASES = [
    ("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "2026-12-h2", "day_index": 4}),
    ("/api/habit/toggle", {"month_id": "2026-12", "habit_id": "2026-12-h1", "day_index": 0}),
    ("/api/task/toggle", {"month_id": "2026-12", "date": "2026-12-01", "task_id": "d1"}),
    ("/api/task/toggle", {"month_id": "2026-12", "date": "2026-12-01", "task_id": "d2"}),
    ("/api/weekly_task/toggle", {"month_id": "2026-12", "week_key": "WEEK 1", "task_id": "2026-12-wt1"}),
    ("/api/monthly_task/toggle", {"month_id": "2026-12", "task_id": "2026-12-mt1"}),
    ("/api/monthly_task/toggle", {"month_id": "2026-12", "task_id": "2026-12-mt2"}),
    ("/api/quest/toggle", {"quest_id": "q-1", "date": "2026-12-22"}),
    ("/api/goal/update", {"goal_id": "g-1", "toggle_step_id": "s-1"}),
    ("/api/goal/update", {"goal_id": "g-1", "status": "✓ Achieved"}),
]

JS = """
const O = require('./web/optimistic.js');
const { data, path, body } = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const ok = O.apply(data, path, body);
process.stdout.write(JSON.stringify({ ok, data }));
"""


def strip(d):
    d = copy.deepcopy(d)
    d.pop("meta", None)
    return d


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class OptimisticParity(ApiCase):
    def test_every_covered_toggle_matches_the_server(self):
        for path, body in CASES:
            with self.subTest(path=path, body=body):
                self.file.write_text(json.dumps(make_data()), encoding="utf-8")
                status, server_res = self.call("POST", path, body)
                self.assertEqual(status, 200, server_res)
                r = subprocess.run(["node", "-e", JS], cwd=PROJECT, capture_output=True, text=True, timeout=30,
                                   input=json.dumps({"data": make_data(), "path": path, "body": body}))
                self.assertEqual(r.returncode, 0, r.stderr)
                local = json.loads(r.stdout)
                self.assertTrue(local["ok"])
                self.assertEqual(strip(local["data"]), strip(server_res["data"]))

    def test_covered_paths_are_all_exercised(self):
        r = subprocess.run(["node", "-e", "console.log(JSON.stringify(require('./web/optimistic.js').paths))"],
                           cwd=PROJECT, capture_output=True, text=True, timeout=30)
        self.assertEqual(set(json.loads(r.stdout)), {p for p, _ in CASES})


if __name__ == "__main__":
    unittest.main()
