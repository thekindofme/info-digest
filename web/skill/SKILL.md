---
name: daily-digest
description: Run the daily personal information digest — fetch new content from tracked sources, discover content featuring tracked people/companies, summarize everything, rebuild the static site, generate the audio briefing, and commit. Use when the user says "run the digest", "daily digest", "update my digest", or on the daily schedule.
---

# Daily Digest Run

Repo: `~/code/info-digest`. All commands run from there.
The deterministic work is in tested scripts — you do judgment work only: summaries, entity discovery, the morning brief. Never edit `src/` during a run.

If any single step fails for a single item or source, log it and continue; only abort the run if fetch, build, or validate fail wholesale.

## 1. Fetch new items from tracked feeds

```bash
npm run fetch
```

Emits JSON: new pending items + per-source errors. Feed errors for individual sources are normal (site down, feed moved); mention persistent offenders in the run summary but keep going.

## 1b. Feedless sources

Sources marked `feedless: true` in `data/sources.yaml` have no RSS. For each: fetch its `url`, find article links newer than the last run (compare against `data/items/` URLs), and write pending item files for genuinely new posts (same shape as feed items, `"discoveredVia": "feed"`). Skip if the page is unreachable.

## 2. Entity sweep — discover content beyond tracked feeds

For each entity in `data/sources.yaml` (`entities:` list), do a web search for content from the LAST 2 DAYS, e.g.:
- `"<entity name>" podcast OR interview OR talk` (people)
- `"<entity name>" announcement OR blog OR launch` (companies)

Rules:
- Only accept items with a concrete URL to real content (video, podcast episode, post). No news-about-news, no aggregator pages, no speculation.
- Dedup: compute nothing — just check the URL isn't already in `data/items/` (`grep -r "<url>" data/items/ || true`). Feed items usually win; skip if present.
- For each accepted discovery, write a pending item file the same shape as fetch writes (see `data/items/` for examples), with `"discoveredVia": "entity-search"`, `"sourceId": "<entity-id>"`, `"sourceType"` = best guess of medium (`youtube`/`podcast`/`blog`/`talk`/`x`), `"sourceName"` = where it appeared (e.g. the podcast's name), and `"digestDate"` = today. Set `people`/`companies` to include the tracked entity.
- Be conservative: 0 discoveries is a fine outcome. Bad discoveries poison the digest.

## 3. Summarize every pending item

List pending items: `node -e 'import("./src/store.js").then(async ({Store})=>{const s=new Store("data");console.log(JSON.stringify(s.pendingItems().map(i=>({id:i.id,path:s.itemPath(i),title:i.title,url:i.url,sourceType:i.sourceType})),null,2))})'`

For each pending item:
1. Get the content:
   - YouTube/talk: `node bin/cli.js transcript "<url>"` (also returns durationSec — fill it in if the item lacks it). If no captions, summarize from the feed `description` and say so.
   - Blog: fetch the URL and read the article.
   - Podcast: if it's a YouTube-hosted episode use the transcript command; otherwise use the feed description/show notes.
2. Update the item JSON file in place (path from the listing above), setting:
   - `status`: `"summarized"` — or `"skipped"` (with `"skipReason"`) for pure ads, shorts <2min, or re-uploads.
   - `oneLiner`: ONE line, max ~110 characters — the article-level alpha: its central claim plus the consequence that makes it matter. Write it after understanding the entire piece. It must answer “what should I now believe or know?” and stand alone for someone who reads nothing else. Synthesize; never copy the opening, closing, or a convenient sentence from the longer summary. Not a teaser, title rephrase, topic label, source name, or “a video about.” Example: “OpenAI folded Codex into ChatGPT as a mode — the standalone dev brand is gone.”
   - `summary`: 2–4 sentences, max ~500 characters total. Concrete and specific — what is actually said/shown, not what the title promises. No hype words.
   - `keyPoints`: 2–5 bullets, each a real takeaway someone could quote (one clause or sentence each).
   - `whyItMatters`: ONE short sentence, max ~150 characters, addressed to Yasith — an engineer building with Claude/agents (see `data/sources.yaml` for what he tracks).
   - `topics`: 1–4 kebab-case tags from `data/topics.json` (use the canonical `id`; if the natural tag is listed as an alias, use its canonical id instead). Only invent a new tag when nothing in the registry fits.
   - `people`, `companies`: names actually featured/central (not merely name-dropped). Use canonical names from `data/sources.yaml` entities when they match.
   - `durationSec`: fill from transcript step if missing.

Summarize honestly. If a video is thin content, say so in the summary — the whole point is helping decide what to skip.

## 3b. Topic clustering — keep emergent topics coherent

Topics are how content clusters across different sources/people/companies, so tend the garden after summarizing:

1. Collect today's invented (non-registry) tags: for each, if ≥3 items across the whole store share it (or a near-synonym), promote it to `data/topics.json` as a canonical topic — pick the clearest kebab-case id, list the synonyms as `aliases`.
2. If an invented tag duplicates an existing canonical topic in meaning, rewrite the item files to use the canonical id and add the tag to that topic's `aliases`.
3. Singleton oddball tags are fine — leave them; they either grow into clusters or stay findable via search.

The site builds `/topic/<id>/` pages automatically; a topic page shows every item under that topic regardless of source, person, or company.

## 4. Morning brief + audio

Write `data/briefs/<today>.json`:
```json
{ "date": "YYYY-MM-DD", "text": "...", "audioFile": "YYYY-MM-DD.mp3" }
```
`text`: one paragraph, 60–120 words, newspaper-lede voice, plain text (it is also the TTS script — no URLs, no markdown, expand acronyms on first use). Name the 2–3 most important items and the general shape of the day. If nothing notable, say that plainly.

Then generate audio:
```bash
echo "<the brief text>" > /tmp/brief.txt
npm run tts -- /tmp/brief.txt data/audio/<today>
```
If TTS fails, remove `audioFile` from the brief JSON and continue — the site renders fine without audio.

## 5. Build, validate, commit

```bash
npm run build && npm run validate
git add -A && git commit -m "digest: <today> — <n> items"
```

If `validate` fails, fix the offending item files (it prints which) and rebuild.

## 6. Deploy (only if configured)

If `wrangler whoami` succeeds: `npm run deploy`. Otherwise skip silently — local site/ is the artifact.

## 7. Report

End with: item count by source type, discoveries from the entity sweep, sources that errored, and the brief text.

## Maintenance (occasional, not every run)

- `npm run sync-vault` — lists URLs in the Obsidian folder not yet tracked. If any look like real sources, add them to `data/sources.yaml` (follow existing id conventions) and mention the addition in the report.
- After adding sources: `node bin/cli.js avatars` fetches their avatar/favicon (idempotent — skips sources that already have one).
- New topics proliferating? Consolidate near-duplicate tags across item files (e.g. `ai-agents` vs `agents`).
