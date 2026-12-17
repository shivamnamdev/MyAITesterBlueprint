#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON_BIN="$PROJECT_DIR/.venv/bin/python"
LOG_FILE="$PROJECT_DIR/.tmp/cron.log"
mkdir -p "$PROJECT_DIR/.tmp"

# Alternate days at 09:00 AM local time
CRON_LINE="0 9 */2 * * cd $PROJECT_DIR && $PYTHON_BIN tools/cron_runner.py >> $LOG_FILE 2>&1"

(crontab -l 2>/dev/null | grep -v "tools/cron_runner.py" || true; echo "$CRON_LINE") | crontab -
echo "Installed alternate-day 9:00 AM cron job:"
echo "  $CRON_LINE"

