#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATE="$ROOT_DIR/scripts/com.careerledger.worker.plist.template"
PLIST_DEST="$HOME/Library/LaunchAgents/com.careerledger.worker.plist"

mkdir -p "$ROOT_DIR/data/logs" "$HOME/Library/LaunchAgents"
sed "s|__REPO_ROOT__|$ROOT_DIR|g" "$TEMPLATE" > "$PLIST_DEST"

echo "Wrote LaunchAgent to $PLIST_DEST"
echo "Load with: launchctl load -w \"$PLIST_DEST\""
