# Digest — Design Specification

*Authored by an independent UX design pass. Implementation must follow this spec; deviations require a note in this file.*

## Implementation deviations (post-UX-review, 2026-07-12)

- **§7 focus ring vs §7 perf:** `content-visibility: auto` paint containment clips a +4px-offset outline on collapsed items, making the j/k focus ring invisible. Resolution: item-head focus rings draw **inward** (`outline-offset: -2px`); the 4px offset stands everywhere else.
- **§5 muted contrast:** spec values measured below AA at 12px (4.01:1 light, 3.85:1 dark). Now `#6E6960` light / `#8A867E` dark (≥4.9:1).
- **§4.1 minimap:** dot-per-item stacking overflows the viewport on 100+-item days. Now a fixed 70vh rail with proportionally-positioned dots (a true minimap); `aria-hidden`, dots untabbable.
- **§6.5 search on mobile:** full-screen panel made the scrim unreachable, so a visible Cancel button (<768px only) closes the overlay; dialog is `aria-modal` and the page behind goes `inert`.
- **§6.1:** collapsed bodies are `visibility: hidden` + `inert` (they held ~900 invisible tab stops); the collapsed 2-line preview is hidden when expanded (it duplicated the summary's first sentence).
- **Topic display:** topic slugs render via labels from `data/topics.json` (`skills-and-harnesses` → "Skills & harnesses").
- **Durations under 60s** render as seconds ("20s"), never "0m".
- **§1 "no favicons" partially reversed (user request, 2026-07-12):** each item shows a 28px circular source avatar (YouTube channel photo — a face for personal channels; site icon for blogs; colored-initial fallback). Fetched once into `data/avatars/`, served self-hosted, `loading=lazy`, decorative (`alt=""`). Thumbnails of the content itself remain out.

A single-user daily information digest. Static, fast, typography-first. The design goal is a page that reads like a well-set morning paper and scans like a checklist: **read summary → decide → open or skip → next.**

---

## 1. Design Stance (read this first)

- **No thumbnails, no favicons, no images.** Type, color, and spacing carry the entire visual system. This is the single biggest decision in the spec: it makes the page load instantly, keeps the eye moving vertically, and makes typography genuinely be the feature.
- **One reading column, everywhere.** Desktop does not get a multi-column dashboard; it gets a wider, more comfortable version of the same column. A digest is a sequence, not a grid.
- **Inline expansion, not detail pages.** The scan loop must never lose scroll position. Every item expands in place.
- **Serif for editorial voice, sans for machine-generated apparatus, mono for data.** The font assignment encodes what kind of text you're reading before you read it.

---

## 2. Information Architecture & URL Structure

Every page is pre-rendered static HTML by the pipeline. JS is enhancement only (search, expansion, audio, theme). Trailing-slash directory URLs (Cloudflare Pages default).

```
/                        Today view (a copy of the latest /d/ page, rebuilt daily)
/d/2026-07-11/           A specific day's digest (canonical, permanent)
/archive/                Timeline: months → days, with item counts
/topics/                 A–Z index of all topics with counts
/topic/agentic-coding/   All items tagged with a topic, newest first
/people/                 A–Z index of tracked + mentioned people
/person/boris-cherny/    All items mentioning a person
/companies/              A–Z index of companies
/company/anthropic/      All items mentioning a company
/sources/                All followed sources, grouped by type
/source/latent-space/    All items from one source
/about/                  One paragraph: what this is, when it rebuilds
```

- **Slugs:** lowercase, ASCII, hyphenated (`boris-cherny`, `latent-space`). The pipeline owns slug stability.
- **Item anchors:** every item has `id="i-{hash8}"` (8-char content hash, stable across rebuilds). `/d/2026-07-11/#i-a3f9c2d1` deep-links to an item; on load, JS expands and scrolls to an anchored item.
- **Data files (for JS):**
  - `/data/search.json` — flat array of all items: `{id, date, title, summary, source, type, topics, people, companies, url}`. Lazy-loaded on first search focus. Cap at last 365 days.
  - `/audio/2026-07-11.mp3` — daily briefing.
- **Redirects:** `/d/latest/` → `/` via `_redirects`. No other routing logic exists.

Archive pages (`/topic/*`, `/person/*`, etc.) are the same item-list template as a day page, minus the brief and audio, plus a header describing the filter.

---

## 3. Typography System

Three families, all open (SIL OFL, Google Fonts catalog), self-hosted as subset woff2 variable fonts. Total budget: ≤ 220 KB fonts, `font-display: swap`, preload the two text faces.

| Role | Font | Files |
|---|---|---|
| **Editorial serif** — morning brief, item titles, expanded summaries | **Newsreader** (variable, optical sizing) | `Newsreader[opsz,wght].woff2` + italic |
| **UI sans** — nav, buttons, chips, labels, collapsed summaries, index pages | **Inter** (variable) | `InterVariable.woff2` |
| **Data mono** — dates, durations, counts, badges, kbd hints | **IBM Plex Mono** (static 400 + 500 only) | 2 small files |

Why: Newsreader is designed for on-screen news reading with real optical sizing — at 28px `opsz` it's a handsome display face, at 17px it's a comfortable text face. Inter disappears into UI. Plex Mono makes metadata read as *data*, creating a second scannable track down the page.

**Root:** `html { font-size: 100%; }` — everything in rem. Body text is deliberately 17px-equivalent on all viewports.

### Type scale (rem / px @ 16px root)

| Token | Size | Weight | LH | Face | Usage |
|---|---|---|---|---|---|
| `--t-display` | 1.75rem / 28 | 500 | 1.2 | Newsreader opsz 28 | Page H1 ("Friday, July 11"), archive headers |
| `--t-title` | 1.1875rem / 19 | 550 | 1.3 | Newsreader opsz 20 | Item titles |
| `--t-brief` | 1.125rem / 18 | 400 | 1.6 | Newsreader opsz 18 | Morning brief paragraph |
| `--t-body` | 1.0625rem / 17 | 400 | 1.55 | Newsreader opsz 17 | Expanded summary, key points |
| `--t-ui` | 0.9375rem / 15 | 400/500 | 1.45 | Inter | Collapsed 1-line summary preview, nav, buttons, why-it-matters |
| `--t-label` | 0.8125rem / 13 | 500 | 1.4 | Inter | Chips, section labels, empty states |
| `--t-meta` | 0.75rem / 12 | 400/500 | 1.4 | IBM Plex Mono | Source · date · duration line, badges, counts |

- Letter-spacing: `--t-meta` and `--t-label` get `+0.04em` and uppercase where noted; serif sizes get `0`; `--t-display` gets `-0.01em`.
- Desktop (≥ 960px): only `--t-display` grows, to 2rem/32px. Nothing else changes — reading sizes are already correct.
- Max line length: enforced by the 42rem column (§4), ≈ 66 characters of Newsreader at 17px.
- Numerals: `font-variant-numeric: tabular-nums` on all Plex Mono metadata.

---

## 4. Layout

### Global frame (all pages)

- Single centered column: `max-width: 42rem` (672px), horizontal padding `1.25rem` mobile / `2rem` ≥ 768px.
- **Header** (all pages, not sticky on mobile, sticky on desktop with `backdrop-filter: blur(12px)` over `--bg` at 85% opacity):
  - Left: wordmark **"Digest"** — Newsreader 500, 1.0625rem, links to `/`.
  - Right, in order: **Search** (icon button, magnifier), **Archive** (text link, `--t-ui` 500), **theme toggle** (§6.8). Gap 0.25rem between buttons; each is a 44×44px hit area.
- **Footer:** one line, `--t-meta`, `--text-muted`: `Rebuilt 2026-07-11 06:02 UTC · 23 items · About`. Nothing else.

### 4.1 Today view (`/`, `/d/<date>/`)

Vertical order, mobile and desktop identical in structure:

1. **Date header** — block, `padding-top: 2rem`:
   - Line 1: `--t-meta`, uppercase, `--text-muted`: `TODAY · 23 ITEMS` (on archive days: `2 DAYS AGO · 23 ITEMS`).
   - Line 2: `--t-display`: **Friday, July 11** (no year on today; year shown for other years).
   - Below, `margin-top: 0.75rem`: **prev/next day arrows** — two 44×44 icon buttons (`←` `→`) with the adjacent dates in `--t-meta` beside them; next is hidden on the latest day. These link to adjacent `/d/` pages (pipeline emits prev/next).
2. **Morning brief** — `margin-top: 1.5rem`. The editorial paragraph in `--t-brief`, `--text` color, no box, no border. It should look like the opening paragraph of a paper's front page, not a card.
3. **Audio briefing player** — `margin-top: 1rem` (§6.3).
4. **Divider** — `margin: 2rem 0`, 1px `--border`.
5. **Item list** — items in pipeline order (pipeline ranks by importance, not time). No section grouping by type — grouping breaks the ranked scan. Items separated by 1px `--border` rules with `1.25rem` padding above/below each item; no card boxes, no shadows. The rule-separated list *is* the design.
6. Footer.

**Desktop differences (≥ 960px):** the column stays 42rem. Add a **left gutter rail** at `left: calc(50% - 21rem - 4rem)`, width 3rem, visible only ≥ 1100px: a vertical sequence of item-type dots (8px circles in each item's type color) acting as a minimap; each dot is a link to its item anchor, current-viewport items' dots at full opacity, others at 35%. This is the only desktop-exclusive element.

### 4.2 Archive timeline (`/archive/`)

- H1 "Archive" in `--t-display`.
- Below: **filter shortcuts row** — four text links in `--t-ui`: Topics · People · Companies · Sources.
- Then months, newest first. Month heading: `--t-label` uppercase muted (`JULY 2026`), followed by a list of day rows.
- **Day row:** flex, 48px min-height, bottom border `--border`. Left: date in `--t-ui` 500 (`Fri, Jul 11`). Right: `--t-meta` muted: `23 items`. Entire row is the link. Below the count, on days with them, up to 3 top topics as plain muted `--t-meta` text (not chips) — e.g. `agents · evals · funding`.
- Show the last 3 months fully; older months collapse to a single row (`APRIL 2026 · 30 days · 512 items`) that links to `/archive/2026-04/` (same template, one month).

### 4.3 Entity indexes (`/topics/`, `/people/`, `/companies/`, `/sources/`)

- H1 + count (`Topics · 148`).
- A single list (not columns) of rows: name in `--t-ui` 500, right-aligned item count in `--t-meta` muted. Sorted by count descending, then A–Z; a `--t-label` toggle at top switches to A–Z sort (JS reorder).
- `/sources/` groups rows under type labels (YOUTUBE, PODCAST, BLOG, X, TALK) with the type's dot before each label.

### 4.4 Entity detail (`/topic/x/`, `/person/x/`, `/company/x/`, `/source/x/`)

- Header: `--t-meta` uppercase kind label (`PERSON`), then name in `--t-display`, then `--t-meta` muted `41 items · first seen Mar 2026`.
- Then the standard item list, with **date separators**: a `--t-meta` muted date line (`JUL 11`) before the first item of each day.
- Cap the static page at the 100 most recent items; a final row links to search pre-filtered to the entity for older material.

---

## 5. Color System

Warm paper light mode, warm near-black dark mode. Never pure #FFF or #000. All pairs meet WCAG AA at their used sizes.

### Semantic tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FAF8F5` | `#131215` | Page background |
| `--surface` | `#F1EEE9` | `#1C1B1F` | Player, chips, kbd, expanded-item wash |
| `--surface-raised` | `#FFFFFF` | `#242327` | Search overlay panel |
| `--text` | `#1F1D1A` | `#EDEAE4` | Primary text |
| `--text-secondary` | `#57534C` | `#A8A49C` | Summaries (collapsed), why-it-matters |
| `--text-muted` | `#807A70` | `#75716A` | Metadata, counts, footer |
| `--border` | `#E4E0D8` | `#2C2B30` | Rules, dividers |
| `--border-strong` | `#C9C3B8` | `#413F45` | Inputs, focused chip |
| `--accent` | `#B3541E` | `#E08A4E` | Links-on-hover, active states, focus rings, play button |
| `--accent-bg` | `#F6E7DC` | `#3A2A1E` | Accent-tinted fills (active chip) |

The accent is a burnt sienna — warm, editorial, unmistakably not-a-default-blue.

### Source-type accents

Used for: badge text/dot, minimap dots. Muted, similar perceived lightness so no type shouts.

| Type | Light | Dark | Label |
|---|---|---|---|
| `--type-youtube` | `#A63D33` | `#E07B70` | `VIDEO` |
| `--type-podcast` | `#6D4FA3` | `#A78BDB` | `POD` |
| `--type-blog` | `#3E7250` | `#7FB894` | `BLOG` |
| `--type-x` | `#3F6E8C` | `#7FAECB` | `X` |
| `--type-talk` | `#8C6A1D` | `#CBA24D` | `TALK` |

### Mode switching

```css
:root { /* light values */ }
:root[data-theme="dark"] { /* dark values */ }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* dark values */ }
}
```

Inline `<head>` script (≤ 10 lines, before CSS) reads `localStorage.theme` and stamps `data-theme` to prevent flash. `<meta name="theme-color">` set per mode via two media-attributed tags (`#FAF8F5` / `#131215`).

---

## 6. Component Specs

### 6.1 Item (the core component)

Semantic structure: `<article>` containing a `<button aria-expanded>` header region and a collapsible body. Not `<details>` — we need animated height and `aria` control.

**Collapsed (default):**

```
[BADGE]  Latent Space · Jul 11 · 1h 12m          ← meta row
How Claude Code Was Built                         ← title
Boris Cherny on the origins of Claude Code,      ← preview
its agent architecture, and what's next…
```

- **Meta row:** flex, gap 0.5rem, `--t-meta`. Badge first (§6.2), then `source · date · duration` in `--text-muted`, middle-dot separated. Date is `Jul 11` (omit on day pages where the page *is* the date — show only on entity/search results). Duration only for video/audio.
- **Title:** `--t-title`, `--text`, `margin-top: 0.375rem`, clamp to 3 lines.
- **Preview:** first sentence-and-a-bit of the summary, `--t-ui` 400, `--text-secondary`, clamp to 2 lines, `margin-top: 0.25rem`.
- Entire collapsed block is the expand button. Hover (desktop): title color → `--accent`. No chevron icon.

**Expanded (in place, below the header block):**

Body gets `padding-top: 0.75rem`, and the article gains `background: --surface` extended full-bleed to the column edges (negative margin + padding `1.25rem`) with `border-radius: 12px`, so the open item reads as a sheet lifted out of the list.

Order inside:
1. **Full summary** — `--t-body`, `--text`. All 2–4 sentences.
2. **Key points** — `<ul>`, `--t-body`, `margin-top 0.75rem`; markers are `–` (en dash) in `--text-muted`, `padding-left 1.1rem`, `0.375rem` between bullets.
3. **Why it matters** — `margin-top 0.875rem`. Label `WHY IT MATTERS` in `--t-meta` uppercase `--accent`, then the one-liner in `--t-ui` 500 `--text`.
4. **Entity chips row** — `margin-top 0.875rem`, wrap-flex of chips (§6.6): topics first, then people, then companies. Prefix glyph inside the chip: `#` topic, `@` person, no prefix for company.
5. **Action row** — `margin-top 1rem`, flex, gap 0.75rem:
   - **Primary:** `Watch on YouTube ↗` / `Listen ↗` / `Read ↗` / `Open on X ↗` / `Watch talk ↗` (verb per type) — a filled button: `--text` bg / `--bg` text (inverted), 44px height, `border-radius: 10px`, padding `0 1.125rem`, `--t-ui` 500. Opens `url` in new tab.
   - **Secondary:** `Copy link` — text button, `--text-muted`, copies the item's anchor URL; flips to `Copied` for 1.5s.
6. Collapse: tapping the header region again, or `Esc`/`e`.

**One-open-at-a-time is NOT enforced.** Open state is not persisted.

### 6.2 Source-type badge

- `--t-meta` 500, uppercase label from the type table, in the type color, preceded by a 7px filled dot of the same color, gap 5px. No pill background, no border.

### 6.3 Audio briefing player

Custom minimal player wrapping a hidden `<audio preload="none">` (no download until first play).

- Container: `--surface`, `border-radius: 12px`, padding `0.875rem 1rem`, flex row, gap `0.875rem`, min-height 60px.
- **Play/pause:** 44×44 circular button, `--accent` fill, `--bg`-colored icon. The only filled-accent element on the page.
- **Middle column (flex 1):**
  - Line 1: `--t-label` 500 `--text`: `Morning briefing` · right-aligned `--t-meta` muted time `0:00 / 2:04`.
  - Line 2: progress bar — full-width 4px track (`--border-strong`), played portion `--accent`, 14px invisible-padded hit area, draggable/tappable to seek (styled `<div>` driving `currentTime`).
- **Speed toggle:** text button, `--t-meta` 500, cycles `1× → 1.25× → 1.5× → 1×`, persisted in `localStorage.rate`.
- If the mp3 is missing for the day, the component is not rendered at all.
- MediaSession API metadata set so lock-screen controls work on iPhone.

### 6.4 Navigation (header)

Active-page indication: the Archive link gets `--text` (vs `--text-muted` default) when on any archive/entity page. No hamburger.

### 6.5 Search

- **Trigger:** header icon button, or `/` key, or `⌘K`.
- **Overlay:** full-screen on mobile; on ≥ 768px a centered panel `36rem` wide, `10vh` from top, `--surface-raised`, `border-radius: 16px`, shadow, page behind scrimmed `rgb(0 0 0 / 0.32)`.
- **Input:** 52px tall, `--t-ui` at 1.0625rem, no border, placeholder `Search titles, summaries, people, companies…`, autofocus, `type="search"`, `autocapitalize=off`.
- **Index:** `/data/search.json` fetched on first open, cached in memory. Matching: case/diacritic-insensitive substring over title + summary + entity names; multi-word query = AND of tokens. Debounce 120ms.
- **Results:** max 30, grouped under `--t-meta` date labels, each result = compact item row (badge + title 1-line + source, 52px min-height). Entity name matches additionally surface up to 3 **entity rows** at top. Enter opens first result; ↑/↓ move selection; result click navigates to the item's day page anchor (which auto-expands it).
- Empty query shows nothing but the input.

### 6.6 Tag chips (entities)

- Height 32px (44px hit target via padding), `border-radius: 16px`, padding `0 0.75rem`, `--surface` bg, 1px `--border` border, `--t-label` `--text-secondary`. Prefix glyph (`#`, `@`) in `--text-muted`.
- Tap → entity page. Hover/focus: border `--border-strong`, text `--text`.
- **Active state** (entity's own chip on its page): `--accent-bg` fill, `--accent` text, no border.
- Chips appear on expanded items only.

### 6.7 Date navigation

- Prev/next arrows in the day header: 44×44, icon `--text-muted`, hover `--text`. Keyboard `[` / `]`. No calendar widget.

### 6.8 Theme toggle

- 44×44 icon button in header: sun/moon. Cycle: system → light → dark → system; on "system" a 5px dot sits under the icon. Stores `light`/`dark` in `localStorage.theme`, removes key for system. `aria-label` reflects next action.

---

## 7. Interaction Details

**Expansion:** animate `grid-template-rows: 0fr → 1fr` wrapper, 200ms `cubic-bezier(0.2, 0, 0, 1)`; background wash fades in 150ms. `prefers-reduced-motion: reduce` → instant toggle. Anchored items get `scroll-margin-top: 4.5rem`.

**Keyboard (desktop):**
- `j` / `k` — move item focus down/up (2px `--accent` outline, 4px offset)
- `o` or `Enter` — toggle expand focused item; `Shift+Enter` — open item URL in new tab
- `e` / `Esc` — collapse
- `/` or `⌘K` — search; `Esc` closes
- `[` / `]` — previous / next day
- `t` — theme cycle
- All interactive elements Tab-reachable; `:focus-visible` styling only.

**Touch:** every tap target ≥ 44×44px. No swipe gestures, no long-press.

**Scroll/perf:** server-rendered HTML. `content-visibility: auto; contain-intrinsic-size: auto 120px` on collapsed articles. Fonts preloaded + `swap` with metric-tuned fallbacks (Georgia / -apple-system).

**Links:** external links `target="_blank" rel="noopener"`, suffixed `↗` (text). Internal navigation plain page loads — no SPA router.

---

## 8. Empty & Edge States

| State | Treatment |
|---|---|
| **No items today** | Date header renders normally. In place of brief + list: serif line *"Nothing new today. The feeds were quiet."* + link `Browse yesterday →`. Audio player hidden. |
| **No brief but items exist** | Brief block omitted entirely. Never render a placeholder. |
| **Missing audio** | Player not rendered. |
| **Missing duration / entities / why-it-matters** | Segment and separator omitted. Renderer rule: never print an empty label. |
| **Long titles** | 3-line clamp collapsed; full title expanded. `overflow-wrap: anywhere`. |
| **Long source names** | Ellipsis on the source segment only; date/duration never truncate. |
| **1-item or 30+ item day** | Identical layout. No pagination on day pages. |
| **Search: no results** | Single row: `No matches for "query"`. |
| **Search index fetch fails** | Row: `Search is offline — index failed to load. Retry`. |
| **JS disabled** | Items rendered expanded-by-default (`.js` class on `<html>` gates collapsed styles). Search button hidden. Audio falls back to native `<audio controls>`. |
| **Stale deploy** | `/` shows last built day; relative label (`2 DAYS AGO`) computed by JS from build date. Footer build timestamp is static truth. |

---

## 9. Deliberately Left Out

- **Thumbnails/OG images** — the strongest lever for speed and typographic integrity.
- **Read/unread & bookmarks** — state creep on a static site; the daily rebuild is the read boundary.
- **Filters/sort on day pages** — the pipeline ranks; entity pages are the filters.
- **Infinite scroll & pagination machinery.**
- **Calendar date-picker** — the archive list is faster.
- **Sharing buttons, comments, reactions** — single user; `Copy link` covers it.
- **Service worker/offline** — adds a cache-invalidation failure mode to a daily-rebuilt site.
- **Fuzzy search library** — substring AND-matching needs no dependency.
- **Type-based sections/tabs on Today** — grouping by medium destroys the importance ranking.
- **Animations beyond expansion** — one motion, one place.
