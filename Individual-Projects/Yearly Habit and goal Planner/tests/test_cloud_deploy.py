"""Deployment glue (SOP 08): Vercel entry point, config files, and the one-off data import."""

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from http.server import BaseHTTPRequestHandler
from pathlib import Path

from tests import helpers  # noqa: F401
from tests.helpers import PROJECT, make_data
import import_user_data as imp
import store as storemod
from tests.fake_supabase import ANON_KEY, FakeSupabase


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
        self.sb = FakeSupabase()
        self.uid, _ = self.sb.add_user()
        self.sb.passwords["me@example.test"] = (self.uid, "correct horse")
        self.tmp = tempfile.TemporaryDirectory()
        self.file = Path(self.tmp.name) / "planner_data.json"
        self.file.write_text(json.dumps(make_data()), encoding="utf-8")

    def tearDown(self):
        self.sb.stop()
        self.tmp.cleanup()

    def store(self):
        token, uid = imp.sign_in(self.sb.url, ANON_KEY, "me@example.test", "correct horse")
        return storemod.SupabaseStore(self.sb.url, ANON_KEY, token, uid)

    def test_wrong_password_is_refused(self):
        with self.assertRaises(storemod.AuthError):
            imp.sign_in(self.sb.url, ANON_KEY, "me@example.test", "nope")

    def test_import_lands_in_the_signed_in_users_row_only(self):
        other_id, _ = self.sb.add_user()
        counts = imp.import_data(self.store(), self.file)
        self.assertEqual(counts["months"], 2)
        self.assertEqual(len(self.sb.rows[self.uid]["data"]["months"]), 2)
        self.assertNotIn(other_id, self.sb.rows)

    def test_import_refuses_an_account_that_already_has_data(self):
        imp.import_data(self.store(), self.file)
        before = json.dumps(self.sb.rows[self.uid]["data"], sort_keys=True)
        with self.assertRaises(SystemExit):
            imp.import_data(self.store(), self.file)
        self.assertEqual(json.dumps(self.sb.rows[self.uid]["data"], sort_keys=True), before)

    def test_import_refuses_an_empty_file(self):
        self.file.write_text(json.dumps({"months": []}))
        with self.assertRaises(SystemExit):
            imp.import_data(self.store(), self.file)
        self.assertEqual(self.sb.rows[self.uid]["data"]["months"], [])

    def test_script_reports_missing_env_without_printing_values(self):
        copy = Path(self.tmp.name) / "tools"  # a copy, so the real project .env is not read
        shutil.copytree(PROJECT / "tools", copy, ignore=shutil.ignore_patterns("__pycache__"))
        r = subprocess.run([sys.executable, "-I", str(copy / "import_user_data.py")], cwd=self.tmp.name,
                           capture_output=True, text=True, env={"PATH": "/usr/bin"})
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Missing in .env", r.stderr + r.stdout)


if __name__ == "__main__":
    unittest.main()
