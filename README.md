# info-digest

Personal daily information digest with two clients: the original static web experience and a native macOS desktop app. It fetches new content from tracked sources (YouTube channels, podcasts, blogs), discovers content featuring tracked people/companies, summarizes everything with Claude, and publishes a daily digest with audio narration.

Docs: [PRD](web/docs/PRD.md) · [Design spec](web/docs/DESIGN.md) · [Evals](web/evals/EVALS.md)

## Repository layout

```
web/        original data pipeline, static site, source registry, skill, and tests
desktop/    Electron macOS shell, native navigation, refresh, and Music export
```

The root `package.json` is intentionally only an orchestrator for both applications. The web implementation and desktop shell remain separate, while the desktop app consumes the web pipeline as its content engine. A shared package can be extracted later if a second independent consumer makes that boundary worthwhile.

## Desktop app

The desktop app adds native macOS navigation, digest history and search, daily background refresh, in-app reading, richer summaries and topic classification, and export of videos and narrated articles to an iTunes/Music-compatible daily playlist.

New article, podcast, and video content is summarized semantically through the locally authenticated OpenCode CLI. The default model is `opencode/big-pickle`; set `INFO_DIGEST_OPENCODE_MODEL=provider/model` to override it. OpenCode runs in pure, non-interactive mode with batched source text and validated JSON output. If it is unavailable, refresh continues with a deterministic fallback and reports the missing semantic summaries.

```bash
npm install
npm run desktop             # run locally
npm run test:desktop        # desktop tests
npm run desktop:package     # create a ZIP without leaving a loose indexed app
npm run desktop:install     # replace the single copy in /Applications
```

The packaged app installs a launchd calendar job for the daily refresh. Refreshes
use a cross-process lock, checkpoint each completed semantic summary, and time
out hung OpenCode children so manual and scheduled runs cannot corrupt one another.

## Interfaces

The same daily data renders as four switchable UIs (footer switcher on every page):

| UI | Route | Bet |
|---|---|---|
| **Paper** (default) | `/` | Typography-first morning paper — single column, inline expansion |
| **Kiosk** | `/ui/kiosk/` | Visual magazine — topic color-fields, hero/feature tiers, giant display type |
| **Steep** | `/ui/steep/` | Calm ritual — one item per scene, progress bar, cover→scenes→fin |
| **Tape** | `/ui/tape/` | Operator console — dense mono rows, type-to-filter, `j/k/x/s` triage |

Each alternate UI is a self-contained generator in `web/src/designs/<slug>/generate.js`, discovered at build and emitted under `web/site/ui/<slug>/`. Specs live in [web/docs/designs/](web/docs/designs/).

## Layout

```
web/data/sources.yaml    source & entity registry (hand-editable)
web/data/topics.json     canonical topic registry (skill-curated)
web/data/items/          one JSON per content item, by month  } git-versioned history
web/data/briefs/         daily morning-brief JSON             }
web/data/audio/          daily TTS mp3s                       }
web/src/                 deterministic pipeline (tested)
web/skill/SKILL.md       the daily-digest Claude Code skill
web/evals/               skill evals: fixtures + deterministic grader + LLM rubric
web/site/                generated static site (gitignored, rebuilt from data/)
web/site-src/            CSS/JS/fonts copied into site/assets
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
node web/evals/run.js     # grade skill eval outputs
```

## Daily run

The `daily-digest` skill does the full loop: fetch → entity sweep → summarize → topic curation → brief + TTS → build → validate → commit → deploy. Trigger manually ("run the digest") or let the installed schedule run it.

**Installed schedule:** the packaged app maintains launchd job `com.yasith.infodigest.daily-refresh`. At 06:12 local it launches `/Applications/Info Digest.app` with `--background-refresh`, refreshes the desktop data and OpenCode summaries without opening a window, then exits. Logs are written to `~/Library/Logs/Info Digest/daily-refresh.log`. Opening a newer packaged app automatically repairs the job's executable path and configuration.

## Setup on a new machine

```bash
npm install
bash web/scripts/setup-tts.sh    # python venv + kokoro weights (~310 MB)
ln -sfn "$PWD/web/skill" ~/.claude/skills/daily-digest
npx wrangler login               # once, for deploys (optional)
```

Requires: Node ≥ 20, `yt-dlp`, `ffmpeg` (optional, wav fallback without), `uv`.

## License

Code is MIT (see `LICENSE`). Bundled fonts are open-licence Google Fonts (SIL OFL). The sample data in `web/data/` holds short summaries that link to the original posts and videos, which remain their creators' work.
