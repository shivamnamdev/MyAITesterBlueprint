#!/usr/bin/env python3
"""Fake Google + Upstash for the tutorial recording (SOP 09), with one fictional planner pre-filled.

    python3 tools/tutorial/fake_backend.py env.json     # writes the environment for the server, then waits
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "tools"), str(ROOT / "tools" / "tutorial")]

import sample_data  # noqa: E402
import session  # noqa: E402
import store  # noqa: E402
from tests.fake_cloud import FakeCloud  # noqa: E402

cloud = FakeCloud()
cloud.add_google_user("fake:new", "sub-new", "alex@example.test", given_name="Alex")
cloud.add_google_user("fake:rich", "sub-rich", "alex.busy@example.test", given_name="Alex")
rich_id = session.user_id_from_google_sub("sub-rich")
cloud.hashes[store.KEY_PREFIX + rich_id] = {"v": "1", "d": store.pack(sample_data.build())}
Path(sys.argv[1]).write_text(json.dumps(cloud.env()), encoding="utf-8")
time.sleep(3600)
