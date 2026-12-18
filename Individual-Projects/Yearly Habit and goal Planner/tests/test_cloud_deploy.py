"""Deployment glue (SOP 08): Vercel entry point, config files, and the one-off data import."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tests import helpers  # noqa: F401
from tests.helpers import PROJECT, make_data
import import_user_data as imp
import store as storemod
from tests.fake_cloud import FakeCloud


class VercelFilesTests(unittest.TestCase):
    def test_entry_point_is_a_request_handler_in_cloud_mode(self):
        code = ("import sys; sys.path.insert(0, %r); import os; os.environ.pop('PLANNER_MODE', None)\n"
                "from api.index import handler; import server\n"
                "from http.server import BaseHTTPRequestHandler as B\n"
                "assert issubclass(handler, B) and server.cloud_mode(), 'bad entry point'; print('ok')") % str(PROJECT)
        r = subprocess.run([sys.executable, "-I", "-c", code], cwd=PROJECT, capture_output=True, text=True)
        self.assertEqual(r.stdout.strip(), "ok", r.stdout + r.stderr)

    def test_vercel_json_routes_api_and_ships_tools(self):
        cfg = json.loads((PROJECT / "vercel.json").read_text())
        self.assertEqual(cfg["outputDirectory"], "web")
        self.assertIn({"source": "/api/(.*)", "destination": "/api/index"}, cfg["rewrites"])
        self.assertEqual(cfg["functions"]["api/index.py"]["includeFiles"], "tools/**")

    def test_private_files_are_kept_out_of_the_upload_and_the_repo(self):
        ignore = (PROJECT / ".vercelignore").read_text().split()
        for pattern in (".env", "data/", "*.xlsx", "*.db", ".tmp/"):
            self.assertIn(pattern, ignore)
        gi = (PROJECT / ".gitignore").read_text().split() + (PROJECT.parent.parent / ".gitignore").read_text().split()
        for pattern in (".env", ".vercel/"):
            self.assertIn(pattern, gi)


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.cloud = FakeCloud()
        p = mock.patch.dict(os.environ, self.cloud.env())
        p.start()
        self.addCleanup(p.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.file = Path(self.tmp.name) / "planner_data.json"
        self.file.write_text(json.dumps(make_data()), encoding="utf-8")
        storemod.remember_email("me@x.test", "g-me")
        storemod.UpstashStore("g-me").load()          # "signed in once": empty planner exists
        storemod.remember_email("other@x.test", "g-other")
        storemod.UpstashStore("g-other").load()

    def tearDown(self):
        self.cloud.stop()
        self.tmp.cleanup()

    def doc(self, uid):
        return storemod.unpack(self.cloud.hashes[storemod.KEY_PREFIX + uid]["d"])

    def test_import_lands_in_that_users_planner_only(self):
        counts = imp.import_data("Me@X.test", self.file)
        self.assertEqual(counts["months"], 2)
        self.assertEqual(len(self.doc("g-me")["months"]), 2)
        self.assertEqual(self.doc("g-other")["months"], [])

    def test_unknown_email_is_refused(self):
        with self.assertRaises(SystemExit):
            imp.import_data("nobody@x.test", self.file)

    def test_import_refuses_a_planner_that_already_has_data(self):
        imp.import_data("me@x.test", self.file)
        before = self.cloud.hashes[storemod.KEY_PREFIX + "g-me"]["d"]
        with self.assertRaises(SystemExit):
            imp.import_data("me@x.test", self.file)
        self.assertEqual(self.cloud.hashes[storemod.KEY_PREFIX + "g-me"]["d"], before)

    def test_empty_months_do_not_block_the_import(self):
        s = storemod.UpstashStore("g-me")
        doc = s.load()
        doc["months"] = [{"id": "2026-12", "habits": [], "tasks_by_date": {}, "weekly_tasks": {}, "monthly_tasks": []}]
        s.save(doc)
        self.assertEqual(imp.import_data("me@x.test", self.file)["months"], 2)

    def test_any_user_content_blocks_the_import(self):
        for edit in (lambda d: d["goals"].append({"id": "g"}),
                     lambda d: d["vitals"]["days"].update({"2026-12-01": {"water": 1}}),
                     lambda d: d["months"].append({"id": "2026-12", "habits": [{"id": "h"}], "tasks_by_date": {}, "monthly_tasks": []}),
                     lambda d: d["months"].append({"id": "2026-12", "habits": [], "tasks_by_date": {"2026-12-01": [{"id": "t"}]}, "monthly_tasks": []}),
                     lambda d: d["months"].append({"id": "2026-12", "habits": [], "tasks_by_date": {}, "weekly_tasks": {"OTHERS": [{"id": "w"}]}, "monthly_tasks": []}),
                     lambda d: d["months"].append({"id": "2026-12", "habits": [], "tasks_by_date": {}, "monthly_tasks": [{"id": "m"}]})):
            s = storemod.UpstashStore("g-me")
            doc = s.load()
            edit(doc)
            s.save(doc)
            with self.assertRaises(SystemExit):
                imp.import_data("me@x.test", self.file)
            doc = s.load()
            doc.update({"goals": [], "months": []})
            doc["vitals"] = {"days": {}}
            s.save(doc)

    def test_import_refuses_an_empty_file(self):
        self.file.write_text(json.dumps({"months": []}))
        with self.assertRaises(SystemExit):
            imp.import_data("me@x.test", self.file)
        self.assertEqual(self.doc("g-me")["months"], [])

    def test_script_needs_an_email_and_reports_missing_storage_settings(self):
        copy = Path(self.tmp.name) / "tools"  # a copy, so the real project .env is not read
        shutil.copytree(PROJECT / "tools", copy, ignore=shutil.ignore_patterns("__pycache__"))
        run = lambda *a: subprocess.run([sys.executable, "-I", str(copy / "import_user_data.py"), *a], cwd=self.tmp.name,
                                        capture_output=True, text=True, env={"PATH": "/usr/bin"})
        self.assertIn("Usage", run().stderr)
        r = run("me@x.test")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("storage settings", r.stderr)


if __name__ == "__main__":
    unittest.main()
