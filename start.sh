#!/usr/bin/env bash
# Starts RotiCut Studio on a local server and opens the browser.
# ES modules do NOT work when index.html is opened by double-click (file://):
# it must be served over http. This script does it all.

set -e
cd "$(dirname "$0")"

PORT="${1:-8099}"
URL="http://127.0.0.1:${PORT}/"

if ! command -v php >/dev/null 2>&1; then
  echo "PHP not found. Install PHP 8.1+ (sudo apt install php-cli php-sqlite3)."; exit 1
fi

echo "RotiCut Studio su ${URL}"
echo "Press Ctrl+C to stop."

# open the browser (best-effort)
( sleep 1; (xdg-open "$URL" || open "$URL") >/dev/null 2>&1 || true ) &

php -S "127.0.0.1:${PORT}"
