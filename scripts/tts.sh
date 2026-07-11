#!/usr/bin/env bash
# npm run tts -- <brief-text-file> <output-basename>
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -x .venv/bin/python ]; then
  echo "No .venv — run scripts/setup-tts.sh first" >&2
  exit 1
fi
exec .venv/bin/python scripts/tts.py "$@"
