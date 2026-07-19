# Signal — Personal Information Digest

## Problem

Yasith follows ~30 information sources (YouTube channels, podcasts, blogs, newsletters, X accounts) plus people (Boris Cherny, Karpathy, Simon Willison, …) and companies (Anthropic, OpenAI, …). Checking each source daily is slow and content from tracked *people* often appears in sources he does not follow (e.g. Boris on an untracked podcast). He wants one place, updated daily, that surfaces everything new, summarized, so he can scan and decide what to consume.

## Solution

A daily-run Claude Code skill + deterministic pipeline that:

1. **Fetches** new items from tracked sources (RSS/Atom for YouTube channels, podcasts, blogs).
2. **Discovers** new content featuring tracked people/companies via agentic web search (not limited to tracked sources).
3. **Summarizes** each new item (transcript-aware for video/audio via yt-dlp subtitles) with Claude.
4. **Publishes** a static site (Cloudflare Pages-ready): today's digest, browsable archive, search.
5. **Speaks**: generates a ~2 min daily audio briefing with Kokoro TTS (open-weights, local).
6. **Versions** everything in git — data and site are committed each run.

## Users & platforms

Single user, no auth. iPhone Safari (primary, morning scan) + macOS desktop browsers. Light/dark follows system, manual toggle.

## Architecture

```
sources.yaml  ──┐
                ├─ fetch (deterministic, Node) ──> data/items/*.json  (new items, status=pending)
state.json  ────┘                                        │
                                                         ▼
skill run (Claude):  transcripts (yt-dlp) ─ summarize ─ entity web-search sweep ─ brief text
                                                         │
                                                         ▼
build (deterministic, Node) ──> site/  ──> kokoro TTS (python) ──> git commit ──> wrangler pages deploy
```

### Deterministic vs agentic split

| Deterministic (tested code) | Agentic (skill instructions) |
|---|---|
| Source registry parse/validate | Entity discovery via WebSearch |
| RSS/Atom fetch + parse + dedup | Per-item summarization |
| YouTube handle → channel-id resolution | Morning-brief writing |
| Transcript download (yt-dlp) | Topic assignment quality |
| Item store read/write, schema validation | Judgment calls on relevance |
| Static site generation, search index | |
| TTS audio generation | |
| Deploy | |

### Data model

`data/sources.yaml` — registry:
```yaml
sources:
  - id: yt-dwarkesh
    type: youtube        # youtube | podcast | blog | x
    name: Dwarkesh Patel
    url: https://www.youtube.com/@DwarkeshPatel
    feed: (resolved feed URL, cached)
entities:
  - id: person-boris-cherny
    type: person         # person | company
    name: Boris Cherny
    aliases: [bcherny]
    affiliation: Anthropic
```

`data/items/YYYY-MM/<id>.json` — one file per item (git-friendly):
```json
{
  "id": "sha1(url)…", "sourceId": "yt-dwarkesh", "sourceType": "youtube",
  "title": "...", "url": "...", "published": "ISO", "durationSec": 4520,
  "discoveredVia": "feed | entity-search",
  "status": "pending | summarized | skipped",
  "summary": "...", "keyPoints": ["..."], "whyItMatters": "...",
  "topics": ["agents"], "people": ["Boris Cherny"], "companies": ["Anthropic"],
  "fetchedAt": "ISO", "digestDate": "YYYY-MM-DD"
}
```

`data/briefs/YYYY-MM-DD.json` — morning brief text + audio filename.
`data/state.json` — seen-GUID set per source, last-run timestamps.

### Static site

Generated into `site/`. Views: Today (brief + audio + items), archive by date/topic/person/company/source, client-side search over a generated `search-index.json`. Design per `docs/DESIGN.md` (authored by independent UX pass). Vanilla HTML/CSS/JS, self-hosted fonts, no CDNs.

### Audio briefing

Kokoro (open weights, via `kokoro-onnx`, local, uv-managed Python 3.12 venv). Input: brief text written by skill. Output: `site/audio/YYYY-MM-DD.mp3` (wav→mp3 via ffmpeg if present, else wav).

### Skill

`skill/SKILL.md` (installable to `~/.claude/skills/daily-digest`). Steps: fetch → transcripts → summarize pending items (JSON contract enforced by `npm run validate`) → entity sweep (WebSearch per entity, last 24-48h, dedup against store) → write brief → build → TTS → commit → (optional) deploy. Designed to be run by cron/scheduled agent daily.

## Non-goals (v1)

- X/Twitter timeline scraping (no free API; X accounts tracked via entity search only).
- Read-state sync across devices, bookmarking.
- Full-text article storage (summaries + links only).
- Auth, multi-user.
- Email/newsletter ingestion (future: Gmail MCP).

## Success criteria

- Fresh items from ≥90% of RSS-capable sources appear within one daily run.
- Every published item has summary + why-it-matters; broken items excluded, never block the run.
- Site loads < 1s on 4G, works with JS disabled for reading (search/toggle need JS).
- Pipeline unit-tested; skill has evals with fixtures + JSON-schema grading.
- Each run = one git commit; site deployable via `npm run deploy`.
