"""Deterministic subprocess & port manager for Blueprint-App-Launcher."""

from __future__ import annotations

import atexit
import os
import signal
import socket
import subprocess
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Deque, Dict, List, Optional

from .app_registry import APP_BY_ID, APPS, REPO_ROOT, AppSpec


def is_port_in_use(port: int, host: str = "127.0.0.1") -> bool:
    """Return True if a TCP service is currently listening on host:port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.25)
        return sock.connect_ex((host, port)) == 0


def find_free_port(start: int = 5300, end: int = 5399) -> int:
    """Find the first unused TCP port in [start, end]."""
    for candidate in range(start, end + 1):
        if not is_port_in_use(candidate):
            return candidate
    raise RuntimeError(f"No free port available in range {start}-{end}")


@dataclass
class ManagedProcess:
    app: AppSpec
    popen: Optional[subprocess.Popen[str]] = None
    assigned_port: Optional[int] = None
    started_at: Optional[str] = None
    exit_code: Optional[int] = None
    logs: Deque[str] = field(default_factory=lambda: deque(maxlen=400))
    lock: threading.Lock = field(default_factory=threading.Lock)


class ProcessManager:
    """Manages starting, stopping, port-conflict resolution, and log capture."""

    def __init__(self) -> None:
        self._procs: Dict[str, ManagedProcess] = {
            app.id: ManagedProcess(app=app, assigned_port=app.port) for app in APPS
        }
        self._global_lock = threading.Lock()
        atexit.register(self.stop_all)

    def _build_command_and_env(self, app: AppSpec, port: Optional[int]) -> tuple[List[str], Dict[str, str]]:
        env = os.environ.copy()
        env["PATH"] = f"/opt/homebrew/bin:/usr/local/bin:{env.get('PATH', '')}"
        env["PYTHONUNBUFFERED"] = "1"
        env.update(app.env)

        cmd = list(app.command)
        if port is not None:
            if app.port_arg_style == "env":
                env["PORT"] = str(port)
            elif app.port_arg_style == "uvicorn":
                cmd.extend(["--port", str(port)])
            elif app.port_arg_style == "vite":
                cmd.extend(["--port", str(port)])
            elif app.port_arg_style == "flask_noreload":
                cmd.append(
                    f"import app as m; m.app.run(host='127.0.0.1', port={port}, debug=False)"
                )
        return cmd, env

    def _stream_logs(self, mp: ManagedProcess, popen: subprocess.Popen[str]) -> None:
        assert popen.stdout is not None
        try:
            for line in iter(popen.stdout.readline, ""):
                if not line:
                    break
                with mp.lock:
                    mp.logs.append(line.rstrip("\n"))
        finally:
            rc = popen.wait()
            with mp.lock:
                mp.exit_code = rc
                mp.logs.append(f"[hub] Process exited with code {rc}")

    def start(self, app_id: str, custom_port: Optional[int] = None) -> Dict[str, object]:
        if app_id not in APP_BY_ID:
            raise KeyError(f"Unknown app id: {app_id}")

        mp = self._procs[app_id]
        app = mp.app

        if app.kind == "blueprint":
            raise ValueError(f"{app.name} is a blueprint-only folder and has no runnable server.")

        with mp.lock:
            if mp.popen is not None and mp.popen.poll() is None:
                return self.get_status(app_id)

            target_port = custom_port if custom_port is not None else app.port
            if target_port is not None and is_port_in_use(target_port):
                fallback = find_free_port(5300, 5399)
                mp.logs.append(
                    f"[hub] Port {target_port} was already occupied externally; auto-assigned free port {fallback}."
                )
                target_port = fallback

            cwd_path = REPO_ROOT / app.cwd
            if not cwd_path.exists():
                raise FileNotFoundError(f"Working directory missing: {cwd_path}")

            cmd, env = self._build_command_and_env(app, target_port)
            mp.logs.clear()
            mp.logs.append(f"[hub] Starting {app.name} in {cwd_path} -> {' '.join(cmd)}")
            if target_port:
                mp.logs.append(f"[hub] Assigned URL: http://localhost:{target_port}")

            popen = subprocess.Popen(
                cmd,
                cwd=str(cwd_path),
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                start_new_session=True,
            )
            mp.popen = popen
            mp.assigned_port = target_port
            mp.started_at = datetime.now(timezone.utc).isoformat()
            mp.exit_code = None

            t = threading.Thread(target=self._stream_logs, args=(mp, popen), daemon=True)
            t.start()

        # Give it a tiny moment to fail fast if misconfigured
        time.sleep(0.2)
        return self.get_status(app_id)

    def stop(self, app_id: str) -> Dict[str, object]:
        if app_id not in APP_BY_ID:
            raise KeyError(f"Unknown app id: {app_id}")

        mp = self._procs[app_id]
        with mp.lock:
            popen = mp.popen
            if popen is not None and popen.poll() is None:
                mp.logs.append("[hub] Stopping process group...")
                try:
                    os.killpg(os.getpgid(popen.pid), signal.SIGTERM)
                    popen.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(os.getpgid(popen.pid), signal.SIGKILL)
                    popen.wait(timeout=2)
                except ProcessLookupError:
                    pass
                mp.exit_code = popen.returncode
                mp.logs.append("[hub] Stopped.")
        return self.get_status(app_id)

    def restart(self, app_id: str) -> Dict[str, object]:
        self.stop(app_id)
        return self.start(app_id)

    def stop_all(self) -> List[Dict[str, object]]:
        results = []
        for app_id in list(self._procs.keys()):
            results.append(self.stop(app_id))
        return results

    def start_all_web(self) -> List[Dict[str, object]]:
        results = []
        for app in APPS:
            if app.kind == "web":
                results.append(self.start(app.id))
        return results

    def get_logs(self, app_id: str) -> List[str]:
        if app_id not in APP_BY_ID:
            raise KeyError(f"Unknown app id: {app_id}")
        mp = self._procs[app_id]
        with mp.lock:
            return list(mp.logs)

    def get_status(self, app_id: str) -> Dict[str, object]:
        mp = self._procs[app_id]
        app = mp.app

        if app.kind == "blueprint":
            return {
                **app.to_dict(),
                "status": "blueprint",
                "pid": None,
                "activePort": None,
                "portInUseExternal": False,
                "url": None,
                "startedAt": None,
                "exitCode": None,
            }

        popen = mp.popen
        running = popen is not None and popen.poll() is None
        active_port = mp.assigned_port if running else app.port
        port_external = False
        if not running and active_port is not None:
            port_external = is_port_in_use(active_port)

        if running:
            status = "running"
        elif mp.exit_code is not None and mp.exit_code != 0 and app.kind == "cli":
            status = "error"
        elif mp.exit_code == 0 and app.kind == "cli" and mp.started_at is not None:
            status = "completed"
        elif mp.exit_code is not None and mp.exit_code not in (0, -signal.SIGTERM, -signal.SIGKILL):
            status = "error"
        else:
            status = "stopped"

        return {
            **app.to_dict(),
            "status": status,
            "pid": popen.pid if running and popen else None,
            "activePort": active_port,
            "portInUseExternal": port_external,
            "url": f"http://localhost:{active_port}" if active_port and app.kind == "web" else None,
            "startedAt": mp.started_at,
            "exitCode": mp.exit_code,
        }

    def list_all(self) -> List[Dict[str, object]]:
        return [self.get_status(app.id) for app in APPS]

