# STEEP
### slug: `steep`
*One cup. One pass. Done.*

---

## 1. The Bet

The digest is not a page you visit — it is a ceremony you perform once a day. Steep presents exactly one item at a time, full-screen, in a fixed sequence with a visible finish line. There is no list to skim, no fold to scroll past, no feed to graze. You begin at a threshold, you move through N scenes at your own pace, and you arrive at an ending that tells you *you are done*. The audio briefing is the opening rite, not a widget. Everything utilitarian (archive, search, browse) lives in a deliberately plain "reference room" behind the ceremony — quiet, monochrome, and never surfaced mid-ritual.

Anti-goals baked in: no infinite anything, no unread anxiety, no thumbnails, no engagement mechanics. The interface should feel like a well-paced narrated deck read over coffee.

---

## 2. IA & URL Structure

All paths relative to base `/ui/steep/`. All internal links are relative (e.g. `../../archive/`), never absolute, so the base path can move.

| Path | View |
|---|---|
| `/ui/steep/` | Today's ceremony (build copies the latest day page here) |
| `/ui/steep/d/<YYYY-MM-DD>/` | Day ceremony — single HTML page containing cover + all item scenes + fin scene, JS-flipped |
| `/ui/steep/d/<YYYY-MM-DD>/#3` | Deep link: ceremony opened at item 3 (1-based). `#0` = cover, `#fin` = ending, `#index` = day index overlay |
| `/ui/steep/archive/` | The Almanac — all days, grouped by month |
| `/ui/steep/search/` | The Ledger — client-side search |
| `/ui/steep/topic/<slug>/` | Reference list for a topic |
| `/ui/steep/person/<slug>/` | Reference list for a person |
| `/ui/steep/company/<slug>/` | Reference list for a company |
| `/ui/steep/source/<slug>/` | Reference list for a source |
| `/ui/steep/held/` | Held items shelf (reads localStorage, hydrates rows from `/data/search.json`) |

**Ceremony = one static page per day.** The full day's items are embedded as a JSON `<script type="application/json" id="day-data">` block in the day page; scene flipping is pure DOM show/hide, so the audio element never reloads mid-ritual. Reference pages (topic/person/company/source/archive) are plain statically generated documents. Item "detail" is not a separate page — the scene *is* the detail. Reference rows link into `d/<date>/#<n>`.

**localStorage keys** (namespace `steep.`): `steep.pos.<date>` (last scene index), `steep.done.<date>` (`"1"` when fin reached), `steep.held` (JSON array of item ids), `steep.theme` (`"light" | "dark"`, absent = system).

---

## 3. Typography

Two families, self-hosted woff2, latin subset, `font-display: swap`, both preloaded.

- **Fraunces** (variable or static: 400, 400 italic, 600) — display voice. Softly serifed, unhurried; nothing like Newsreader's newsy sharpness.
- **Public Sans** (400, 500, 600) — body and UI voice. No mono anywhere.

| Role | Font | Size / line-height | Weight | Extras |
|---|---|---|---|---|
| Cover date ("Saturday") | Fraunces | 44px / 1.1 (desktop 60px) | 400 | — |
| Cover date line 2 ("July 12") | Fraunces italic | 24px / 1.2 (desktop 30px) | 400 | color: secondary |
| Scene headline (item title) | Fraunces | 27px / 1.22 (desktop 34px) | 600 | `letter-spacing: -0.01em`, max 4 lines then ellipsis |
| Standfirst (oneLiner) | Fraunces italic | 19px / 1.45 (desktop 21px) | 400 | color: ink |
| Body (summary, morning brief) | Public Sans | 16.5px / 1.65 (desktop 17px) | 400 | max-width 34rem |
| Why-it-matters | Public Sans | 15px / 1.55 | 500 | — |
| Key points | Public Sans | 15px / 1.55 | 400 | — |
| Kicker / source name | Public Sans | 13px / 1.2 | 600 | `letter-spacing: 0.02em` |
| Meta (date, duration, counts) | Public Sans | 12px / 1.2 | 400 | color: secondary |
| Progress label ("12 of 23") | Public Sans | 11px / 1 | 500 | `letter-spacing: 0.08em`, uppercase, `font-variant-numeric: tabular-nums` |
| Chips, buttons | Public Sans | 13px / 1 | 500 | — |
| Reference-room row title | Public Sans | 15px / 1.4 | 600 | — |
| Reference-room section head | Fraunces | 22px / 1.3 | 600 | — |

---

## 4. Color Tokens

Cool pre-dawn palette — deliberately away from warm paper / burnt sienna. Light theme "Mist", dark theme "Pine".

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F1F4F2` | `#0E1513` | page background |
| `--bg-raise` | `#FAFBFA` | `#151D1A` | popovers, index overlay, audio pill |
| `--ink` | `#1B2320` | `#E7ECE9` | primary text |
| `--ink-2` | `#5A6560` | `#94A29B` | secondary text, meta |
| `--ink-3` | `#8B958F` | `#5E6B65` | disabled, placeholders |
| `--accent` | `#37655A` | `#82B8A6` | links, play button, active states, why-it-matters bar |
| `--accent-ink` | `#FAFBFA` | `#0E1513` | text on accent fills |
| `--accent-wash` | `#E2ECE8` | `#1C2A25` | chip fills, held highlight |
| `--hair` | `#DCE3DF` | `#243029` | hairlines (1px) |
| `--progress-off` | `#D3DBD6` | `#28352E` | unfilled progress segments |
| `--shadow` | `rgba(27,35,32,.10)` | `rgba(0,0,0,.45)` | popover shadow, `0 4px 24px` |

Theme: `prefers-color-scheme` by default; manual toggle writes `steep.theme` and sets `data-theme` on `<html>` (inline head script before paint — no flash). `<meta name="theme-color">` per theme.

---

## 5. Space, Radius, Motion

- Spacing scale: **4 / 8 / 12 / 16 / 24 / 32 / 48 / 72**. Scenes breathe: min 48px between scene blocks on mobile, 72px desktop.
- Radius: chips & buttons **999px** (full), popovers/overlays **16px**, audio pill **999px**. No boxed cards — scenes are full-bleed; content floats on `--bg`.
- Motion: scene transition = outgoing fades to 0 & slides −14px X, incoming from +14px X, **300ms `cubic-bezier(.33,.9,.4,1)`**. Reverse direction going back. Progress segments fill with 200ms ease. `prefers-reduced-motion: reduce` → 120ms opacity-only.
- Tap targets ≥ 44px everywhere.

---

## 6. Views

### 6.1 The Threshold (cover scene, `#0`)

Mobile layout, top to bottom, horizontally centered, content vertically centered in viewport with `padding: 24px 24px 96px`:

1. Progress bar (see §7.1) at top — all segments unfilled, label reads "23 ITEMS".
2. Date block: "Saturday" (Fraunces 44) over "July 12" (Fraunces italic 24, `--ink-2`). 32px below:
3. **Audio rite**: a 72px circle button, `--accent` fill, `--accent-ink` play triangle (24px). Under it: "Morning briefing · 1:42" (meta style). This is the visual anchor of the cover. If pressed, audio plays and the button becomes the mini-pill (§7.4) when the user advances.
4. 32px below: the **morning-brief paragraph**, body style, max 34rem.
5. 48px below: primary action — a full-width (max 320px) pill button, 52px tall, hairline border, `--ink` text: **"Begin — 23 items"**. If `steep.pos.<date>` exists and `< N`: **"Resume — 13 of 23"** with a secondary text link "Start over" beneath (13px, `--ink-2`, underlined). If `steep.done.<date>`: button reads **"Read again"** and a line above it says "Completed this morning ✓" (meta style, `--accent`).
6. Bottom-fixed footer row (see §7.6/§7.7): left — theme toggle; center — quiet links "Almanac · Search" (13px, `--ink-2`); right — UI switcher.

Desktop: identical composition centered in a 560px column; footer row becomes a single centered line 32px from bottom.

### 6.2 Item Scene (`#1 … #N`)

One item, full viewport. If content exceeds viewport height, the scene scrolls vertically *within itself* (`overflow-y: auto`); progress bar stays fixed.

Layout (mobile, `padding: 64px 24px 120px`, desktop column 560px centered):

1. **Fixed top strip** (height 48px, `--bg` with 24px bottom fade-out gradient): progress bar + label "12 OF 23" right-aligned, day "SAT · JUL 12" left-aligned (both progress-label style).
2. **Source row**: 28px circular avatar, 12px gap, source name (kicker style), type glyph (§7.3), then meta: `duration · published date` ("38 min · Jul 11"). Missing avatar → 28px circle in `--accent-wash` with source initial (Fraunces 14, `--accent`).
3. 16px below: **Headline** (item title).
4. 12px below: **Standfirst** — the oneLiner, Fraunces italic 19. This is the scannable crux; a reader flipping fast reads only rows 2–4.
5. 24px below: **Summary** (2–4 sentences, body style).
6. 20px below: **Why it matters** — 3px `--accent` left bar, 14px left padding, text in why-style, prefixed inline label "Why it matters — " in 600 weight `--accent`.
7. 20px below: **Notes** — a disclosure row: "Notes (4) ▾" (chip style text button, `--ink-2`). Expands keyPoints as a bulleted list (15px, 10px between bullets, 2px `--hair` left rule). Collapsed by default on mobile, **expanded by default on desktop**. Expansion state is not persisted.
8. 24px below: **Entities** — wrap of chips (§7.5): topics first, then people, then companies. Max 2 rows shown; overflow behind a "+3" chip that expands in place.
9. 24px below: **Actions row**: `Open ↗` — pill button, hairline border, 40px tall, opens `url` in new tab; and `Hold` — ghost button with bookmark glyph; when held: `--accent-wash` fill, `--accent` text, label "Held ✓". Never any embed or thumbnail — the source is always one tap away, never inlined.
10. Bottom-fixed: audio mini-pill if briefing is playing (§7.4).

**Navigation affordances**: on desktop, hovering the left/right 15% of the viewport shows a 40px chevron (‹ ›) at 40% opacity. On mobile, no visible affordance — gesture-first (§8). First-ever visit shows a one-time hint on scene 1: "Tap the right edge or swipe to continue" (12px, `--ink-2`, fades after 3s; sets `steep.hinted`).

### 6.3 Fin (`#fin`)

Vertically centered, generous:

1. A single 24px `--accent` circle with a check, drawn with a 400ms stroke animation (skip if reduced-motion).
2. "That's everything." — Fraunces 34/1.2.
3. Meta line: "23 items · 14 sources · Saturday, July 12" (meta style).
4. If holds exist today: pill button "Review 3 held items →" → `../../held/`.
5. Quiet links, stacked, 13px `--ink-2`: "Replay the briefing" (restarts audio, stays on fin) · "Back to the threshold" (`#0`) · "Visit the Almanac" (`../../archive/`).
6. Footer row as on cover.

Reaching fin sets `steep.done.<date>`. **No streaks, no stats history, no share.** Completion is its own reward.

### 6.4 Day Index (`#index` — utility overlay, not a scene)

Summoned by the "12 OF 23" label (tap) or `i` key. A full-screen overlay, `--bg-raise`, 16px radius top corners (mobile sheet) / centered 640px modal (desktop). Content: numbered compact rows — `07 · title (row-title style, 1 line) · source (meta)`. Read scenes (index < current pos) at 55% opacity; current row has a 3px `--accent` left bar; held rows show the bookmark glyph. Tap → jump to that scene, overlay closes. Close: ✕ (44px, top right), `Esc`, or scrim tap. This is the *only* list view of today, and it is intentionally plain — a table of contents, not a feed.

### 6.5 The Almanac (`/archive/`)

A quiet reference page, static column (max 640px, 24px padding). Header: "Almanac" (Fraunces 34). Then months as sections (section-head style, e.g. "July 2026"), each a stack of day rows separated by `--hair` hairlines:

- Row (56px min): left — "Sat 12" (row-title style, tabular); middle — first sentence of the morning brief, 1 line, ellipsis (body 14px, `--ink-2`); right — "23" (meta) plus a state dot: `--accent` filled = completed, `--accent` ring = started, none = untouched (from localStorage).
- Row links to `../d/<date>/` (which itself resumes/offers Begin).
- Missing days simply don't render — no gap markers.
- Footer: theme toggle · "Search" · "Held" · UI switcher.

The build emits the full archive list; if it exceeds 400 rows, older months render collapsed behind their month heading (tap to expand, CSS-only `<details>`).

### 6.6 The Ledger (`/search/`)

Single centered column (max 640px). A lone input: 52px tall, full-width, hairline border, radius 999px, placeholder "Search everything…" (16px). Autofocus on desktop only. On first keystroke, fetch `/data/search.json` (cached thereafter; show a 12px "loading index…" note under the input while fetching).

Matching: case-insensitive AND across whitespace-split tokens, matched against title + summary + source + topics + people + companies. Sort: date descending (recency is the only ranking — no scores, no fuzz). Debounce 150ms. Results as reference rows:

- Row: date ("Jul 12", meta, fixed 64px column) · title (row-title, 2-line clamp) · beneath it source + type glyph (meta). Row links to `../d/<date>/#<n>`; a small `↗` at row end (44px target) opens the source URL directly.
- Result count above list: "41 matches" (meta). Cap render at 100 rows with "Showing first 100 — refine your search" note.

### 6.7 Reference lists (`/topic/`, `/person/`, `/company/`, `/source/`)

Statically generated, same skeleton as the Ledger's results. Header: entity label (Fraunces 34) + count ("62 items", meta); source pages add the avatar at 48px. Rows grouped under day subheadings ("Saturday, July 12", kicker style). Same row anatomy and link behavior as search. No pagination — one page, `<details>`-collapsed past the most recent 60 rows.

### 6.8 Held (`/held/`)

Same reference skeleton. Header "Held" + count. Rows hydrated by matching `steep.held` ids against `/data/search.json`. Each row gets a "Release" ghost button (removes from localStorage, row fades out 200ms). Empty: see §9.

---

## 7. Components

### 7.1 Progress bar
Fixed top, full-width minus 16px side insets, 8px from top. One 2px-tall segment per item, 3px gaps, radius 1px; `--progress-off` unfilled, `--accent` filled (segments 1..current). If N > 60, degrade to a single continuous 2px bar with proportional fill. Cover: all off. Fin: all filled. The bar is *finite by design* — it is the promise of an ending.

### 7.2 Source row — as specified in §6.2.2. Avatars `loading="lazy"`, width/height attrs set.

### 7.3 Type glyphs
Inline SVGs, 14×14, 1.5px stroke `currentColor`, drawn in `--ink-2`: youtube = play triangle in rounded rect; podcast = three vertical bars (waveform); blog = pen nib; x = ✕ mark; talk = lectern/mic. Each carries `aria-label` ("YouTube video", …). Never colored, never brand logos.

### 7.4 Audio player
One `<audio preload="none" src="/audio/<date>.mp3">` per day page.
- **Cover state**: the 72px rite button (§6.1.3). Playing → icon becomes pause; a 2px ring around the circle fills conically with progress; time shows remaining ("−1:12").
- **Mini-pill**: once the user leaves the cover while audio plays, a fixed pill appears bottom-center (16px from bottom, safe-area aware): `--bg-raise`, shadow token, 44px tall, radius 999 — [pause/play 28px] "Briefing −0:48" (13px tabular) [✕ 28px]. ✕ stops and dismisses. Pill persists across scene flips (same document, audio never interrupts). Audio ends → pill fades out.
- No scrubber, no speed control, no download — it's 100 seconds.

### 7.5 Entity chips
Height 32px, padding 0 14px, radius 999px, `--accent-wash` fill, `--accent` text (13px/500). Topics use the human label; people chips get no marker, companies get a 6px square outline glyph before the label. Chip → its reference page (`../../topic/<slug>/` etc.).

### 7.6 Theme toggle
28px icon button (44px target), sun/moon line icon in `--ink-2`. Cycles system → light → dark → system; current mode shown in a 300ms tooltip label under it ("System"). Persists per §2.

### 7.7 UI switcher
A 28px circle button (44px target), hairline border, containing "⁙" (four-dot glyph) in `--ink-2`, placed bottom-right on cover/fin and in every reference-page footer. Tap → popover (`--bg-raise`, radius 16, shadow, min-width 200px) listing the 4 designs as rows (13px/500): current row marked with a filled `--accent` dot and non-clickable. Links come from a build-injected global: `<script>window.STEEP_UIS=[{name,href},…]</script>`. Never shown mid-scene — the switcher is a doorway, and doorways belong at thresholds.

---

## 8. Interactions & Input Map

**Mobile (ceremony page):**
- Tap right 55% of viewport → next scene. Tap left 20% → previous. Middle 25% and any interactive element (links, chips, buttons, disclosure) are exempt — taps there never navigate.
- Horizontal swipe (≥ 48px, angle < 30°) → next/prev with follow-finger translation up to 24px then commit animation. Vertical drag always scrolls the scene.
- Long content: taps still advance (tap zones are viewport-fixed).

**Desktop (ceremony page):**
- `→` / `Space` / `j` next · `←` / `k` previous · `Home` cover · `End` fin · `i` day index · `Esc` close overlay (or, from a scene, go to cover) · `h` hold/release current item · `o` open source in new tab · `/` navigates to `../../search/` · `t` theme toggle.
- Edge click-zones (15% each side) advance/retreat; hover shows chevrons (§6.2).

**Position memory**: every scene change writes `steep.pos.<date>` and `location.hash`. Back/forward buttons work via `hashchange` listener. Loading `#7` directly opens scene 7 with no animation.

**Reference pages** have zero custom key handling except `/` focusing the search input on the Ledger.

---

## 9. Empty & Edge States

- **No digest today**: cover renders with date, and in place of the rite button: "Nothing steeping yet. Today's digest hasn't been brewed." (body style, `--ink-2`) + link "Read yesterday →" (`../d/<prev-date>/`). No Begin button.
- **Day with 0 items but a brief**: cover shows brief + audio; Begin is replaced by "That's the whole story today — Fin →" linking straight to `#fin`.
- **Missing audio mp3**: rite button and briefing row simply don't render (build knows; no runtime 404 probing).
- **Search, no query**: under the input, three suggested chips built from the 3 most frequent topics in search.json.
- **Search, no matches**: "Nothing found for 'foo'. Fewer words often work better." (body, `--ink-2`, centered, 48px top margin).
- **Held, empty**: "Nothing held. While reading, tap Hold to keep an item here." + link "Go to today →".
- **Reference page with 1 item**: renders normally; counts always plural-aware.
- **JS disabled**: day page renders all scenes stacked vertically in document order with a noscript note; ceremony degrades to a readable long page.

---

## 10. Performance Budget & Build Outputs

- Fonts: 5 woff2 files ≤ 190KB total (Fraunces 400/400i/600 subset, Public Sans 400/500/600 — drop Public Sans 400i; italics only in Fraunces). Preload the two above-the-fold faces (Fraunces 400, Public Sans 400).
- CSS: one file ≤ 18KB min, shared across all views. JS: two files — `ceremony.js` ≤ 12KB min (scenes, gestures, audio, index overlay), `reference.js` ≤ 6KB (search, held, switcher popover, theme). No frameworks, no runtime CDN requests.
- Day page HTML with embedded JSON: target ≤ 150KB for a 40-item day. Avatars lazy-loaded.
- Pipeline emits: `d/<date>/index.html` per day, root `index.html` (copy of latest day with corrected relative paths), `archive/index.html`, `search/index.html`, `held/index.html`, and one page per topic/person/company/source slug. Slugs: lowercase, ASCII, hyphenated.

---

## 11. Deliberately Left Out

- **Any list view of today other than the index overlay** — the list is the feed, and the feed is the enemy.
- Thumbnails, hero images, embeds, favicons-as-decoration. Text and one avatar, nothing else.
- Streaks, stats, reading time estimates, "you're 80% done!" toasts. The progress bar already says everything.
- Related items, "more like this", cross-links between items. The sequence is the curation.
- Notifications, PWA install prompts, service worker, offline mode.
- Filtering/sorting controls on reference pages; search *is* the filter.
- Audio transcript view, scrubbing, playback speed.
- Marking individual items read/unread — position is the only state, Hold is the only flag.
