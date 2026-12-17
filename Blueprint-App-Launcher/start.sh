#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PORT="${PORT:-5050}"

if lsof -ti :"$PORT" >/dev/null 2>&1; then
  echo "⚠️  Port $PORT is already in use. Freeing port $PORT..."
  kill -9 $(lsof -ti :"$PORT") 2>/dev/null || true
fi

echo "🚀 Starting Blueprint App Launcher on http://localhost:$PORT"
exec python3 app.py
