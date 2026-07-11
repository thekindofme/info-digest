#!/usr/bin/env bash
# Daily digest runner — invoked by launchd (com.yasith.daily-digest).
# Runs the daily-digest skill headlessly and logs to data/logs/.
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/logs
LOG="data/logs/$(date +%F).log"
{
  echo "=== daily digest run $(date -u +%FT%TZ) ==="
  # PATH for launchd (no user shell env): homebrew for node/yt-dlp/ffmpeg, fnm shims via node in PATH
  export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
  command -v claude >/dev/null || export PATH="$HOME/.claude/local:$PATH"
  claude -p "Run the daily-digest skill end to end for today." \
    --permission-mode acceptEdits \
    --max-turns 400 \
    2>&1
  echo "=== exit $? at $(date -u +%FT%TZ) ==="
} >>"$LOG" 2>&1
