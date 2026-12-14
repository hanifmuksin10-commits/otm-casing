#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
PORT="${1:-8765}"
echo "OTM Unibody 3D — http://localhost:${PORT}/"
python3 -m http.server "$PORT"
