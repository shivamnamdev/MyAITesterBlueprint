"""CLI tool to list, start, stop, or check ports for all MyAITesterBlueprint apps."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.app_registry import APPS
from tools.process_manager import ProcessManager, is_port_in_use


def main() -> int:
    parser = argparse.ArgumentParser(description="MyAITesterBlueprint App Launcher CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("list", help="List all registered apps, folders, colors, and assigned ports")
    sub.add_parser("ports", help="Check port availability for all web apps")

    p_start = sub.add_parser("start", help="Start a specific app and stream its logs")
    p_start.add_argument("app_id", choices=[a.id for a in APPS])
    p_start.add_argument("--port", type=int, default=None)

    args = parser.parse_args()

    if args.cmd == "list":
        print(json.dumps([a.to_dict() for a in APPS], indent=2))
        return 0

    if args.cmd == "ports":
        for a in APPS:
            if a.port is not None:
                busy = is_port_in_use(a.port)
                state = "OCCUPIED" if busy else "FREE"
                print(f"{a.id:30s} | {a.tab:10s} | port {a.port} | {state}")
        return 0

    if args.cmd == "start":
        pm = ProcessManager()
        status = pm.start(args.app_id, custom_port=args.port)
        print(f"Started {status['name']} -> {status['url']} (PID {status['pid']})")
        print("Press Ctrl+C to stop.")
        try:
            import time
            seen = 0
            while True:
                logs = pm.get_logs(args.app_id)
                for line in logs[seen:]:
                    print(line)
                seen = len(logs)
                time.sleep(0.5)
        except KeyboardInterrupt:
            pm.stop(args.app_id)
            print("\nStopped cleanly.")
            return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())

