#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8765}"
echo "Starting APEX // Yearly Habit & Goal Command Center on http://127.0.0.1:${PORT}"
exec python3 tools/server.py

