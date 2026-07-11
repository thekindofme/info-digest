# info-digest

Personal daily information digest: fetches new content from tracked sources (YouTube channels, podcasts, blogs), discovers content featuring tracked people/companies, summarizes everything with Claude, and publishes a static site with a daily audio briefing.

Docs: [PRD](docs/PRD.md) · [Design spec](docs/DESIGN.md) · [Evals](evals/EVALS.md)

## Layout

```
data/sources.yaml    source & entity registry (hand-editable)
data/topics.json     canonical topic registry (skill-curated)
data/items/          one JSON per content item, by month  } git-versioned history
data/briefs/         daily morning-brief JSON             }
data/audio/          daily TTS mp3s                       }
src/                 deterministic pipeline (tested)
skill/SKILL.md       the daily-digest Claude Code skill (symlinked to ~/.claude/skills)
evals/               skill evals: fixtures + deterministic grader + LLM rubric
site/                generated static site (gitignored, rebuilt from data/)
site-src/            CSS/JS/fonts copied into site/assets
```

## Commands

```bash
npm test                  # unit tests
npm run fetch             # pull feeds -> new pending items
npm run build             # data/ -> site/
npm run validate          # registry + all item files
npm run resolve-feeds     # (re)resolve feed URLs into data/feed-cache.json
npm run sync-vault        # diff Obsidian folder against registry
npm run tts -- <text-file> <out-basename>   # kokoro TTS
npm run serve             # preview site locally
npm run deploy            # wrangler pages deploy (needs `wrangler login` once)
node evals/run.js         # grade skill eval outputs
```

## Daily run

The `daily-digest` skill does the full loop: fetch → entity sweep → summarize → topic curation → brief + TTS → build → validate → commit → deploy. Trigger manually ("run the digest") or let the installed schedule run it.

**Installed schedule:** launchd job `com.yasith.daily-digest` runs `scripts/run-daily.sh` (headless `claude -p`) daily at 06:12 local; logs to `data/logs/`. Disable: `launchctl bootout gui/$UID ~/Library/LaunchAgents/com.yasith.daily-digest.plist`.

## Setup on a new machine

```bash
npm install
bash scripts/setup-tts.sh        # python venv + kokoro weights (~310 MB)
ln -sfn "$PWD/skill" ~/.claude/skills/daily-digest
npx wrangler login               # once, for deploys (optional)
```

Requires: Node ≥ 20, `yt-dlp`, `ffmpeg` (optional, wav fallback without), `uv`.
