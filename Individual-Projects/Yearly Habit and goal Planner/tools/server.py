#!/usr/bin/env python3
"""Local HTTP server + JSON persistence API for Yearly Habit & Goal Planner."""

from __future__ import annotations

import datetime as dt
import json
import mimetypes
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

TOOLS_DIR = Path(__file__).resolve().parent
BASE_DIR = TOOLS_DIR.parent
WEB_DIR = BASE_DIR / "web"
DATA_FILE = BASE_DIR / "data" / "planner_data.json"

sys.path.insert(0, str(TOOLS_DIR))
import parse_workbook  # noqa: E402
import command_parser  # noqa: E402
import goalmap  # noqa: E402
import goal_actions  # noqa: E402
import finance  # noqa: E402
import month_manager  # noqa: E402
import year_profiles  # noqa: E402
import yearplan  # noqa: E402
import device_ingest  # noqa: E402
import device_tokens  # noqa: E402
import dashboard_prefs  # noqa: E402
import challenges  # noqa: E402
import events  # noqa: E402
import store as storemod  # noqa: E402
import session as sessionmod  # noqa: E402
from env_loader import load_env  # noqa: E402

load_env()  # .env is optional and never overrides real environment variables

DATA_LOCK = threading.Lock()
_REQUEST = threading.local()  # holds the store for the request being handled
MAX_INGEST_BYTES = 8192


def device_token_store() -> "device_tokens.DeviceTokens":
    if cloud_mode():
        return device_tokens.DeviceTokens(device_tokens.UpstashBackend())
    return device_tokens.DeviceTokens(device_tokens.FileBackend(DATA_FILE.parent / "device_tokens.json"))


def local_first_name() -> str:
    """Local mode has no sign-in: use PLANNER_USER_NAME, else the computer account's full name (SOP 20)."""
    full = os.environ.get("PLANNER_USER_NAME", "").strip()
    if not full:
        try:
            import getpass
            import pwd
            full = pwd.getpwnam(getpass.getuser()).pw_gecos.split(",")[0].strip()
        except (ImportError, KeyError, OSError):
            full = ""
    return full.split()[0][:40] if full else ""


def cloud_mode() -> bool:
    """Cloud = many users, Google sign-in and Upstash storage (SOP 08). Local = one user, JSON file."""
    return os.environ.get("PLANNER_MODE", "").lower() == "cloud"


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def current_store():
    return getattr(_REQUEST, "store", None) or storemod.FileStore(DATA_FILE)


def load_data() -> dict[str, Any]:
    return current_store().load()


def save_data(data: dict[str, Any]) -> None:
    current_store().save(data)


WEEK_KEYS = ("WEEK 1", "WEEK 2", "WEEK 3", "WEEK 4", "WEEK 5", "OTHERS")


def _valid_day(month_id: str, date_key: str) -> bool:
    """date_key must be a real calendar day that belongs to month_id (YYYY-MM)."""
    if not date_key.startswith(month_id + "-"):
        return False
    try:
        return dt.date.fromisoformat(date_key).isoformat() == date_key and date_key[:7] == month_id
    except ValueError:
        return False


def bury(data: dict[str, Any], kind: str, key: str) -> None:
    """Remember a deleted Excel-origin item so Merge from Excel does not bring it back."""
    lst = data.setdefault("deleted", {}).setdefault(kind, [])
    if key not in lst:
        lst.append(key)


def update_habit(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Change a habit's name and/or monthly goal (SOP 15). Validates everything before changing anything."""
    mid = body.get("month_id")
    month = next((m for m in data["months"] if m["id"] == mid), None)
    habit = next((h for h in month["habits"] if h["id"] == body.get("habit_id")), None) if month else None
    if habit is None:
        raise LookupError("Habit not found")

    goal = habit.get("goal")
    if "goal" in body:
        raw = body["goal"]
        try:
            goal = month["days_in_month"] if raw in (None, "") else int(raw)
        except (TypeError, ValueError, OverflowError):
            raise ValueError("Goal must be a number of days") from None
        goal = max(1, min(goal, month["days_in_month"]))

    old = habit["name"]
    new = old
    if "name" in body:
        new = str(body["name"] or "").strip()
        if not new:
            raise ValueError("Habit name required")

    targets = [(month, habit)]
    if new != old:
        if body.get("all_months", True):
            targets += [(m, h) for m in data["months"] if m is not month for h in m["habits"] if h["name"] == old]
        for m, h in targets:
            if any(x is not h and x["name"].casefold() == new.casefold() for x in m["habits"]):
                raise ValueError(f"{m.get('label', m['id'])} already has a habit called {new}")

    habit["goal"] = goal
    if new == old:
        return
    for m, h in targets:
        h["name"] = new
        bury(data, "habits", f"{m['id']}|{old}")
        buried = data["deleted"]["habits"]
        if f"{m['id']}|{new}" in buried:
            buried.remove(f"{m['id']}|{new}")
    if body.get("all_months", True):  # Today tiles point at a habit by name
        for tile in (data.get("vitals", {}).get("prefs", {}) or {}).get("tiles", []) or []:
            if tile.get("param") == old:
                tile["param"] = new


def update_task(data: dict[str, Any], kind: str, body: dict[str, Any]) -> None:
    """Change the title of a daily ("task"), "weekly_task" or "monthly_task" (SOP 15)."""
    month = next((m for m in data["months"] if m["id"] == body.get("month_id")), None) or {}
    if kind == "task":
        tasks = month.get("tasks_by_date", {}).get(str(body.get("date")), [])
    elif kind == "weekly_task":
        tasks = month.get("weekly_tasks", {}).get(str(body.get("week_key")), [])
    else:
        tasks = month.get("monthly_tasks", [])
    task = next((t for t in tasks if t["id"] == body.get("task_id")), None)
    if task is None:
        raise LookupError("Task not found")
    title = str(body.get("title") or "").strip()
    if not title:
        raise ValueError("Task title required")
    old, task["title"] = task["title"], title
    if kind == "task" and title != old:
        bury(data, "tasks", f"{body['date']}|{old}")
        if f"{body['date']}|{title}" in data["deleted"]["tasks"]:
            data["deleted"]["tasks"].remove(f"{body['date']}|{title}")


def move_task(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Move a dated task to another day of the same month (drag and drop on the Month calendar, SOP 07)."""
    month = next((m for m in data["months"] if m["id"] == body.get("month_id")), None)
    if month is None:
        raise LookupError("Month not found")
    src, dst = str(body.get("date")), str(body.get("to_date"))
    if not _valid_day(month["id"], dst):
        raise ValueError("Drop it on a day inside this month")
    tbd = month.setdefault("tasks_by_date", {})
    task = next((t for t in tbd.get(src, []) if t["id"] == body.get("task_id")), None)
    if task is None:
        raise LookupError("Task not found")
    if src == dst:
        return
    tbd[src].remove(task)
    if not tbd[src]:
        del tbd[src]
    bury(data, "tasks", f"{src}|{task['title']}")
    gone = data.get("deleted", {}).get("tasks", [])
    if f"{dst}|{task['title']}" in gone:
        gone.remove(f"{dst}|{task['title']}")
    task["id"] = f"{dst}-t{int(dt.datetime.now().timestamp() * 1000)}"
    tbd.setdefault(dst, []).append(task)
    month["tasks_by_date"] = dict(sorted(tbd.items()))


def repair_misdated_tasks(month: dict[str, Any], gone: dict[str, Any]) -> int:
    """Move tasks filed under a date outside their month onto the same day number of the month (SOP 01).

    Older parsers read stale or text date headers, so Nov/Dec rows were stored under 2026-10-DD.
    Returns how many tasks were moved. Stored `done` flags win; tombstoned tasks are dropped.
    """
    prefix = f"{month['id']}-"
    days = month.get("days_in_month", 31)
    tbd = month.get("tasks_by_date") or {}
    buried = set(gone.get("tasks", []))
    moved = 0
    for old_key in [k for k in tbd if not k.startswith(prefix)]:
        day = old_key[-2:]
        if not (day.isdigit() and 1 <= int(day) <= days):
            continue  # not a recognisable day: leave it alone
        new_key = f"{prefix}{day}"
        target = tbd.setdefault(new_key, [])
        titles = {t["title"] for t in target}
        for t in tbd.pop(old_key):
            if f"{old_key}|{t['title']}" in buried or f"{new_key}|{t['title']}" in buried:
                continue
            if t["title"] in titles:
                continue
            target.append({**t, "id": f"{new_key}-t{len(target) + 1}-m"})
            titles.add(t["title"])
            moved += 1
        if not target:
            tbd.pop(new_key, None)
    month["tasks_by_date"] = dict(sorted(tbd.items()))
    return moved


def merge_from_excel(current: dict[str, Any], fresh: dict[str, Any]) -> dict[str, Any]:
    """Merge new months/habits/tasks/goals from Excel without overwriting local completions."""
    gone = current.get("deleted", {})
    existing_months = {m["id"]: m for m in current.get("months", [])}
    for fm in fresh.get("months", []):
        mid = fm["id"]
        if mid not in existing_months:
            existing_months[mid] = fm
        else:
            em = existing_months[mid]
            repair_misdated_tasks(em, gone)
            existing_habit_names = {h["name"]: h for h in em.get("habits", [])}
            for fh in fm.get("habits", []):
                if fh["name"] not in existing_habit_names and f"{mid}|{fh['name']}" not in gone.get("habits", []):
                    em["habits"].append(fh)
            for date_key, f_tasks in fm.get("tasks_by_date", {}).items():
                e_tasks = em.setdefault("tasks_by_date", {}).setdefault(date_key, [])
                existing_titles = {t["title"] for t in e_tasks}
                for ft in f_tasks:
                    if ft["title"] not in existing_titles and f"{date_key}|{ft['title']}" not in gone.get("tasks", []):
                        e_tasks.append(ft)

    existing_goal_titles = {g["title"] for g in current.get("goals", [])}
    for fg in fresh.get("goals", []):
        if fg["title"] not in existing_goal_titles and fg["title"] not in gone.get("goals", []):
            current.setdefault("goals", []).append(fg)

    current["months"] = sorted(existing_months.values(), key=lambda m: (m["year"], m["month"]))
    current.setdefault("meta", {})["last_synced_at"] = now_iso()
    return current


class PlannerHandler(BaseHTTPRequestHandler):
    server_version = "YearlyHabitPlanner/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        # Keep terminal clean unless debugging
        pass

    def _send_json(self, code: int, payload: Any, headers: dict[str, str] | None = None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _bind_store(self) -> bool:
        """Pick the store for this request. In cloud mode that needs a valid session; False = already answered."""
        _REQUEST.store = None
        _REQUEST.user_id = "local"
        if not cloud_mode():
            return True
        try:
            auth = self.headers.get("Authorization", "")
            token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
            claims = sessionmod.verify_token(token)  # the user id comes only from here
            _REQUEST.store = storemod.UpstashStore(claims["sub"])
            _REQUEST.user_id = claims["sub"]
            return True
        except storemod.AuthError as err:
            self._send_json(401, {"error": str(err), "auth": "required"})
        except storemod.StoreError as err:
            self._send_json(503, {"error": str(err)})
        return False

    def _guarded(self, handler) -> None:
        try:
            handler()
        except storemod.AuthError as err:
            self._send_json(401, {"error": str(err), "auth": "required"})
        except storemod.StoreConflict as err:
            self._send_json(409, {"error": str(err)})
        except storemod.StoreError as err:
            self._send_json(503, {"error": str(err)})
        finally:
            _REQUEST.store = None

    def do_GET(self) -> None:
        self._guarded(self._handle_get)

    def do_POST(self) -> None:
        self._guarded(self._handle_post)

    def _handle_get(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/config":
            if cloud_mode():
                client_id = os.environ.get("GOOGLE_CLIENT_ID", "")
                if not client_id:
                    self._send_json(503, {"error": "Cloud mode needs GOOGLE_CLIENT_ID"})
                    return
                self._send_json(200, {"cloud": True, "google_client_id": client_id})
            else:
                first = local_first_name()
                self._send_json(200, {"cloud": False, **({"user_name": first} if first else {})})
            return

        if parsed.path == "/api/data":
            if not self._bind_store():
                return
            with DATA_LOCK:
                data = load_data()
            self._send_json(200, data)
            return

        if parsed.path == "/api/devices":
            if not self._bind_store():
                return
            self._send_json(200, {"tokens": device_token_store().list(_REQUEST.user_id)})
            return

        if parsed.path == "/api/health":
            self._send_json(200, {"status": "ok", "time": now_iso()})
            return

        rel = "index.html" if parsed.path in ("/", "") else parsed.path.lstrip("/")
        target = (WEB_DIR / rel).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            self.send_error(404, "Not Found")
            return

        mime, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def _google_sign_in(self) -> None:
        """Trade a Google ID token for our own session token (SOP 08)."""
        try:
            body = self._read_json()
        except json.JSONDecodeError:
            self._send_json(400, {"error": "Invalid JSON"})
            return
        try:
            who = sessionmod.verify_google_credential(body.get("credential"))
        except PermissionError as err:
            self._send_json(403, {"error": str(err)})
            return
        uid = sessionmod.user_id_from_google_sub(who["sub"])
        token, exp = sessionmod.issue_token(uid, who["email"], name=who["name"])
        storemod.remember_email(who["email"], uid)
        self._send_json(200, {"token": token, "email": who["email"], "name": who["name"], "expires_at": exp})

    def _devices_post(self, path: str, body: dict[str, Any]) -> None:
        """Create / revoke a personal device token (signed-in user only; never touches planner data)."""
        tokens = device_token_store()
        uid = _REQUEST.user_id
        if path == "/api/devices/create":
            try:
                token, row = tokens.create(uid, body.get("label"))
            except ValueError as err:
                self._send_json(400, {"error": str(err)})
                return
            self._send_json(200, {"ok": True, "token": token, **row})
            return
        if tokens.revoke(uid, str(body.get("id") or "")):
            self._send_json(200, {"ok": True})
        else:
            self._send_json(404, {"error": "Token not found"})

    def _ingest(self) -> None:
        """Device push (SOP 13). Authenticated by a personal device token, answers with no planner data."""
        auth = self.headers.get("Authorization", "")
        token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
        tokens = device_token_store()
        uid = tokens.resolve(token)
        if not uid:
            self._send_json(401, {"error": "Invalid or revoked device token"})
            return
        allowed, retry = tokens.touch(uid, token)
        if not allowed:
            self._send_json(429, {"error": f"Too many pushes from this key (max {device_tokens.RATE_LIMIT} per hour)"},
                            {"Retry-After": str(retry)})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length > MAX_INGEST_BYTES:
            self._send_json(413, {"error": f"Body too large (max {MAX_INGEST_BYTES} bytes)"})
            return
        try:
            body = self._read_json()
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send_json(400, {"error": "Invalid JSON"})
            return
        _REQUEST.store = storemod.UpstashStore(uid) if cloud_mode() else None
        with DATA_LOCK:
            data = load_data()
            try:
                result = device_ingest.apply(data, body, dt.date.today(), now_iso())
            except ValueError as err:
                self._send_json(400, {"error": str(err)})
                return
            save_data(data)
        self._send_json(200, {"ok": True, **result})

    def _handle_post(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/auth/google" and cloud_mode():
            self._google_sign_in()
            return
        if parsed.path == "/api/ingest":
            self._ingest()
            return
        if not self._bind_store():
            return
        try:
            body = self._read_json()
        except json.JSONDecodeError:
            self._send_json(400, {"error": "Invalid JSON"})
            return

        if parsed.path in ("/api/devices/create", "/api/devices/revoke"):
            self._devices_post(parsed.path, body)
            return

        with DATA_LOCK:
            data = load_data()

            if parsed.path == "/api/habit/toggle":
                mid = body.get("month_id")
                hid = body.get("habit_id")
                day_idx = body.get("day_index")
                for m in data["months"]:
                    if m["id"] == mid:
                        for h in m["habits"]:
                            if h["id"] == hid and isinstance(day_idx, int) and 0 <= day_idx < len(h["days"]):
                                h["days"][day_idx] = 0 if h["days"][day_idx] == 1 else 1
                                save_data(data)
                                self._send_json(200, {"ok": True, "data": data})
                                return
                self._send_json(404, {"error": "Habit or day not found"})
                return

            if parsed.path == "/api/habit/add":
                mid = body.get("month_id")
                name = str(body.get("name", "")).strip()
                if not name:
                    self._send_json(400, {"error": "Habit name required"})
                    return
                for m in data["months"]:
                    if m["id"] == mid:
                        goal = int(body.get("goal") or m["days_in_month"])
                        next_idx = max((h["index"] for h in m["habits"]), default=0) + 1
                        m["habits"].append({
                            "id": f"{mid}-h{next_idx}-{int(dt.datetime.now().timestamp())}",
                            "index": next_idx,
                            "name": name,
                            "goal": max(1, min(goal, m["days_in_month"])),
                            "days": [0] * m["days_in_month"],
                        })
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Month not found"})
                return

            if parsed.path == "/api/habit/update":
                try:
                    update_habit(data, body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path in ("/api/task/update", "/api/weekly_task/update", "/api/monthly_task/update"):
                try:
                    update_task(data, parsed.path.split("/")[2], body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/task/move":
                try:
                    move_task(data, body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/habit/delete":
                mid = body.get("month_id")
                hid = body.get("habit_id")
                for m in data["months"]:
                    if m["id"] == mid:
                        habit = next((h for h in m["habits"] if h["id"] == hid), None)
                        if habit is None:
                            self._send_json(404, {"error": "Habit not found"})
                            return
                        m["habits"].remove(habit)
                        bury(data, "habits", f"{mid}|{habit['name']}")
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Month not found"})
                return

            if parsed.path == "/api/task/toggle":
                mid = body.get("month_id")
                date_key = body.get("date")
                tid = body.get("task_id")
                for m in data["months"]:
                    if m["id"] == mid:
                        for t in m.get("tasks_by_date", {}).get(date_key, []):
                            if t["id"] == tid:
                                t["done"] = not t["done"]
                                save_data(data)
                                self._send_json(200, {"ok": True, "data": data})
                                return
                self._send_json(404, {"error": "Task not found"})
                return

            if parsed.path == "/api/task/add":
                mid = body.get("month_id")
                date_key = body.get("date")
                title = str(body.get("title", "")).strip()
                if not title or not date_key:
                    self._send_json(400, {"error": "date and title required"})
                    return
                if not _valid_day(str(mid), str(date_key)):
                    self._send_json(400, {"error": "date must be a real day inside that month"})
                    return
                for m in data["months"]:
                    if m["id"] == mid:
                        tasks = m.setdefault("tasks_by_date", {}).setdefault(date_key, [])
                        tasks.append({
                            "id": f"{date_key}-t{int(dt.datetime.now().timestamp() * 1000)}",
                            "title": title,
                            "done": False,
                        })
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Month not found"})
                return

            if parsed.path == "/api/task/delete":
                mid = body.get("month_id")
                date_key = body.get("date")
                tid = body.get("task_id")
                for m in data["months"]:
                    if m["id"] == mid:
                        day = m.get("tasks_by_date", {}).get(date_key, [])
                        task = next((t for t in day if t["id"] == tid), None)
                        if task is None:
                            break
                        day.remove(task)
                        bury(data, "tasks", f"{date_key}|{task['title']}")
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Task not found"})
                return

            if parsed.path == "/api/weekly_task/toggle":
                mid = body.get("month_id")
                wk = body.get("week_key")
                tid = body.get("task_id")
                for m in data["months"]:
                    if m["id"] == mid:
                        for t in m.get("weekly_tasks", {}).get(wk, []):
                            if t["id"] == tid:
                                t["done"] = not t["done"]
                                save_data(data)
                                self._send_json(200, {"ok": True, "data": data})
                                return
                self._send_json(404, {"error": "Weekly task not found"})
                return

            if parsed.path == "/api/weekly_task/add":
                mid = body.get("month_id")
                wk = body.get("week_key")
                title = str(body.get("title", "")).strip()
                if not title or not wk:
                    self._send_json(400, {"error": "week_key and title required"})
                    return
                if wk not in WEEK_KEYS:
                    self._send_json(400, {"error": "week_key must be WEEK 1 to WEEK 5 or OTHERS"})
                    return
                for m in data["months"]:
                    if m["id"] == mid:
                        lst = m.setdefault("weekly_tasks", {}).setdefault(wk, [])
                        lst.append({
                            "id": f"{mid}-wt-{int(dt.datetime.now().timestamp() * 1000)}",
                            "title": title,
                            "done": False,
                        })
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Month not found"})
                return

            if parsed.path == "/api/weekly_task/delete":
                for m in data["months"]:
                    if m["id"] == body.get("month_id"):
                        lst = m.get("weekly_tasks", {}).get(body.get("week_key"), [])
                        task = next((t for t in lst if t["id"] == body.get("task_id")), None)
                        if task is None:
                            break
                        lst.remove(task)
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Weekly task not found"})
                return

            if parsed.path == "/api/monthly_task/delete":
                for m in data["months"]:
                    if m["id"] == body.get("month_id"):
                        lst = m.get("monthly_tasks", [])
                        task = next((t for t in lst if t["id"] == body.get("task_id")), None)
                        if task is None:
                            break
                        lst.remove(task)
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Monthly task not found"})
                return

            if parsed.path == "/api/monthly_task/toggle":
                mid = body.get("month_id")
                tid = body.get("task_id")
                for m in data["months"]:
                    if m["id"] == mid:
                        for t in m.get("monthly_tasks", []):
                            if t["id"] == tid:
                                t["done"] = not t["done"]
                                save_data(data)
                                self._send_json(200, {"ok": True, "data": data})
                                return
                self._send_json(404, {"error": "Monthly task not found"})
                return

            if parsed.path == "/api/monthly_task/add":
                mid = body.get("month_id")
                title = str(body.get("title", "")).strip()
                if not title:
                    self._send_json(400, {"error": "title required"})
                    return
                for m in data["months"]:
                    if m["id"] == mid:
                        lst = m.setdefault("monthly_tasks", [])
                        lst.append({
                            "id": f"{mid}-mt-{int(dt.datetime.now().timestamp() * 1000)}",
                            "title": title,
                            "done": False,
                        })
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Month not found"})
                return

            if parsed.path == "/api/goalmap":
                try:
                    goalmap.apply(data, body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/yearplan":
                try:
                    yearplan.apply(data, body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path in ("/api/event", "/api/challenge"):
                module = events if parsed.path == "/api/event" else challenges
                try:
                    module.apply(data, body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/finance":
                try:
                    finance.apply(data, body)
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/goal/action":
                try:
                    goal_actions.apply(data, body)
                except LookupError as err:
                    self._send_json(404, {"error": str(err)})
                    return
                except ValueError as err:
                    self._send_json(400, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/goal/update":
                gid = body.get("goal_id")
                for g in data.get("goals", []):
                    if g["id"] == gid:
                        if "status" in body:
                            g["status"] = body["status"]
                        if "title" in body and str(body["title"]).strip():
                            goalmap.rename_goal(data, g, str(body["title"]))
                        if "reward" in body:
                            g["reward"] = str(body["reward"]).strip()
                        if "deadline" in body:
                            g["deadline"] = str(body["deadline"]).strip()
                        if "area" in body:
                            g["area"] = str(body["area"]).strip()
                        if "toggle_step_id" in body:
                            sid = body["toggle_step_id"]
                            for s in g.get("steps", []):
                                if s["id"] == sid:
                                    s["done"] = not s["done"]
                        if "remove_step_id" in body:
                            steps = g.get("steps", [])
                            if not any(s["id"] == body["remove_step_id"] for s in steps):
                                self._send_json(404, {"error": "Step not found"})
                                return
                            g["steps"] = [s for s in steps if s["id"] != body["remove_step_id"]]
                        goalmap.place_goal(data, g, body)
                        if "rename_step_id" in body and str(body.get("step_text", "")).strip():
                            step = next((s for s in g.get("steps", []) if s["id"] == body["rename_step_id"]), None)
                            if step is None:
                                self._send_json(404, {"error": "Step not found"})
                                return
                            step["text"] = str(body["step_text"]).strip()
                        if "add_step_text" in body and str(body["add_step_text"]).strip():
                            g.setdefault("steps", []).append({
                                "id": f"{gid}-s{int(dt.datetime.now().timestamp() * 1000)}",
                                "text": str(body["add_step_text"]).strip(),
                                "done": False,
                            })
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Goal not found"})
                return

            if parsed.path == "/api/goal/delete":
                goal = next((g for g in data.get("goals", []) if g["id"] == body.get("goal_id")), None)
                if goal is None:
                    self._send_json(404, {"error": "Goal not found"})
                    return
                goal_actions.drop_all(data, goal, body.get("today"))
                data["goals"].remove(goal)
                yearplan.forget_goal(data, goal["id"])
                bury(data, "goals", goal["title"])
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/goal/add":
                title = str(body.get("title", "")).strip()
                if not title:
                    self._send_json(400, {"error": "Goal title required"})
                    return
                gid = f"goal-{int(dt.datetime.now().timestamp() * 1000)}"
                raw_steps = body.get("steps", [])
                steps = [
                    {"id": f"{gid}-s{i+1}", "text": str(s).strip(), "done": False}
                    for i, s in enumerate(raw_steps)
                    if str(s).strip()
                ]
                goal = {
                    "id": gid,
                    "title": title,
                    "area": str(body.get("area") or "📈 Personal Growth"),
                    "reward": str(body.get("reward") or "Celebrate milestone"),
                    "status": "○ In Progress",
                    "deadline": str(body.get("deadline") or "2026-12-31"),
                    "steps": steps,
                }
                goalmap.place_goal(data, goal, body)
                if body.get("plan_year"):
                    if not body.get("deadline"):
                        goal["deadline"] = f"{int(body['plan_year'])}-12-31" if str(body["plan_year"]).isdigit() else goal["deadline"]
                    try:
                        yearplan.attach(data, body["plan_year"], body.get("plan_parent"), goal)
                    except LookupError as err:
                        self._send_json(404, {"error": str(err)})
                        return
                    except ValueError as err:
                        self._send_json(400, {"error": str(err)})
                        return
                data.setdefault("goals", []).append(goal)
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/month/start":
                try:
                    month_manager.start_month(
                        data,
                        str(body.get("month_id") or ""),
                        body.get("habit_ids"),
                        bool(body.get("carry_list", True)),
                    )
                except month_manager.MonthError as err:
                    self._send_json(err.status, {"error": str(err)})
                    return
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/sync/excel":
                if cloud_mode():  # the workbook is never deployed
                    self._send_json(404, {"error": "Excel sync is not available in the cloud app"})
                    return
                if body.get("mode", "merge") != "merge":
                    self._send_json(400, {"error": "Only mode 'merge' is supported"})
                    return
                data = merge_from_excel(data, parse_workbook.parse_workbook())
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/command":
                text = str(body.get("text", "")).strip()
                if not text:
                    self._send_json(400, {"error": "Command text required"})
                    return
                today_str = str(body.get("today") or dt.date.today().isoformat())
                month_id = str(body.get("month_id") or today_str[:7])
                data, logs = command_parser.execute_command(data, text, month_id, today_str)
                save_data(data)
                self._send_json(200, {"ok": True, "logs": logs, "data": data})
                return

            if parsed.path == "/api/energy":
                date_key = str(body.get("date") or dt.date.today().isoformat())
                level = str(body.get("level", "steady")).lower()
                if level not in ("low", "steady", "high", "beast"):
                    self._send_json(400, {"error": "Invalid energy level"})
                    return
                data.setdefault("energy_logs", {})[date_key] = level
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/task/rollover":
                mid = str(body.get("month_id") or "")
                target_date = str(body.get("target_date") or dt.date.today().isoformat())
                moved = command_parser.rollover_unfinished_tasks(data, mid, target_date)
                save_data(data)
                self._send_json(200, {"ok": True, "moved": moved, "data": data})
                return

            if parsed.path == "/api/quest/toggle":
                qid = str(body.get("quest_id") or "")
                date_key = str(body.get("date") or dt.date.today().isoformat())
                for q in data.get("side_quests", []):
                    if q["id"] == qid:
                        dates = q.setdefault("completed_dates", [])
                        if date_key in dates:
                            dates.remove(date_key)
                        else:
                            dates.append(date_key)
                        save_data(data)
                        self._send_json(200, {"ok": True, "data": data})
                        return
                self._send_json(404, {"error": "Quest not found"})
                return

            if parsed.path == "/api/quest/delete":
                quests = data.get("side_quests", [])
                quest = next((q for q in quests if q["id"] == body.get("quest_id")), None)
                if quest is None:
                    self._send_json(404, {"error": "Quest not found"})
                    return
                quests.remove(quest)
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/quest/add":
                title = str(body.get("title", "")).strip()
                if not title:
                    self._send_json(400, {"error": "Quest title required"})
                    return
                xp = int(body.get("xp") or 30)
                kind = str(body.get("kind") or "daily")
                data.setdefault("side_quests", []).append({
                    "id": f"q-{int(dt.datetime.now().timestamp() * 1000)}",
                    "title": title,
                    "xp": xp,
                    "kind": kind,
                    "completed_dates": [],
                })
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

            if parsed.path == "/api/vitals":
                vitals = data.setdefault("vitals", {})
                if "prefs" in body:
                    try:
                        dashboard_prefs.apply(vitals, body["prefs"])
                    except ValueError as err:
                        self._send_json(400, {"error": str(err)})
                        return
                date_key = str(body.get("date") or dt.date.today().isoformat())
                day_v = vitals.setdefault("days", {}).setdefault(date_key, {})
                for k in ("water", "sleep", "move", "reading", "mood", "energy", "one_line"):
                    if k in body:
                        day_v[k] = body[k]
                if "book" in body:
                    vitals["book"] = str(body["book"]).strip()
                year = year_profiles.valid_year(body.get("year"))
                if year is not None:
                    year_profiles.update_year(vitals, data.get("months", []), dt.date.today().year, year, body)
                elif "word_of_year" in body:
                    vitals["word_of_year"] = str(body["word_of_year"]).strip() or "STEADY"
                if year is None and "word_tagline" in body:
                    vitals["word_tagline"] = str(body["word_tagline"]).strip()
                if year is None and "life_wheel" in body and isinstance(body["life_wheel"], dict):
                    lw = vitals.setdefault("life_wheel", {})
                    for area, val in body["life_wheel"].items():
                        lw[area] = max(1, min(10, int(val)))
                if "top3" in body and isinstance(body["top3"], list):
                    day_v["top3"] = body["top3"][:3]
                save_data(data)
                self._send_json(200, {"ok": True, "data": data})
                return

        self._send_json(404, {"error": "Unknown endpoint"})


def main() -> None:
    port = int(os.environ.get("PORT", "8765"))
    if not cloud_mode():
        with DATA_LOCK:
            load_data()
    server = ThreadingHTTPServer(("127.0.0.1", port), PlannerHandler)
    print(f"Yearly Habit & Goal Planner running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
        server.server_close()


if __name__ == "__main__":
    main()

