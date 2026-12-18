"""Vercel entry point (SOP 08). Every /api/* request is rewritten here (see vercel.json)."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
os.environ.setdefault("PLANNER_MODE", "cloud")  # the deployed app is always the multi-user app

from server import PlannerHandler  # noqa: E402


class handler(PlannerHandler):
    """Vercel's Python runtime looks for a BaseHTTPRequestHandler subclass named `handler`."""
