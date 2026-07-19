# KIOSK

**slug:** `kiosk` · base path `/ui/kiosk/`

**The bet:** the day is a designed magazine, not a list. You navigate with your *eye* — by color, scale, and faces — before you read a single word. Since we can't hotlink thumbnails (no external assets), the imagery IS the design: topic color fields, giant display type, and source avatars used big, like bylines on a cover. Importance = physical size. The oneLiner is the only body copy most cards ever show, so scanning speed survives: every card, from hero to brief-row, has exactly one scannable sentence in the same text style at the same optical position (directly under the title).

---

## 1. IA & URL structure

All pages are static, generated daily by the pipeline. All internal links are **relative** (`../`, `./`) so the design works under any mount of `/ui/kiosk/`.

```
/ui/kiosk/
  index.html                     → today's issue (redirect-free copy of latest day)
  day/<YYYY-MM-DD>/index.html    → one issue per day
  archive/index.html             → "back issues" wall (all days, newest first)
  topic/<slug>/index.html        → all items ever, one topic
  person/<slug>/index.html       → all items mentioning a person
  company/<slug>/index.html      → all items mentioning a company
  source/<slug>/index.html       → all items from a source
  kiosk.css   kiosk.js           → single stylesheet + single script (shared)
  fonts/*.woff2
```

- **Item detail is NOT a page.** It's the **Dossier** — a client-side overlay (§6.6) opened via hash `#i/<itemId>` on the page that contains the item. Deep-linkable, back-button closes it. Each day/index page embeds its items as `<script type="application/json" id="kiosk-data">` so the Dossier needs zero fetches.
- **Search is NOT a page.** Overlay (§6.7), lazy-fetches `/data/search.json` on first open.
- Shared root assets referenced absolutely as given: `/audio/<date>.mp3`, `/assets/avatars/<file>`, `/data/search.json`.

## 2. Ranking & tiering (deterministic)

Pipeline emits items in importance order. Layout tiers derive purely from position:

| Tier | Which items | Where |
|---|---|---|
| **Hero** | item #1 of the day | Cover |
| **Feature** | items #2–5 | Cover rail |
| **Plate** | first 2 items of each topic section | Section grid |
| **Brief** | everything else | Section brief-list |

Remaining items (#6+) group into **topic sections** by their *first* topic; sections order by item-count descending, ties alphabetical. Days with ≤5 items render cover only — that's a feature, not a bug: a thin news day looks like a thin magazine.

## 3. Typography (self-hosted WOFF2, 4 files max)

| Role | Font | Files |
|---|---|---|
| Display | **Bricolage Grotesque** | wght 800 (one file, `opsz` axis kept) |
| Text | **Instrument Sans** | 400, 600 |
| Meta/mono | **Spline Sans Mono** | 500 |

Exact scale (mobile → desktop via `clamp`):

- **Masthead wordmark** ("KIOSK"): Bricolage 800, `clamp(40px, 11vw, 96px)`, letter-spacing `-0.03em`, uppercase.
- **Issue date**: Spline Mono 500, 12px, uppercase, letter-spacing `0.14em`.
- **Hero title**: Bricolage 800, `clamp(30px, 7.5vw, 64px)`, line-height 0.98, letter-spacing `-0.025em`. Max 4 lines then ellipsis.
- **Feature title**: Bricolage 800, `clamp(20px, 5vw, 26px)`, lh 1.05. Max 3 lines.
- **Plate title**: Bricolage 800, 20px, lh 1.1. Max 3 lines.
- **Brief title**: Instrument Sans 600, 15.5px, lh 1.3, max 2 lines.
- **oneLiner (all tiers)**: Instrument Sans 400, 15px/1.45, color `--ink-2`. One visual voice everywhere — this is the scan track.
- **Section label**: Bricolage 800, `clamp(26px, 6vw, 44px)`, uppercase, tracking `-0.02em`, in the section's topic color.
- **Meta line** (source · type · duration · date): Spline Mono 500, 11px, uppercase, tracking `0.08em`, `--ink-3`.
- **Body (Dossier summary)**: Instrument Sans 400, 16px/1.6.

## 4. Color tokens

Chrome is austere neutral; **all chroma belongs to topics.**

| Token | Light | Dark |
|---|---|---|
| `--paper` | `#F4F3F0` | `#0E0E11` |
| `--card` | `#FFFFFF` | `#1A1A1F` |
| `--ink` | `#131215` | `#F0EFEB` |
| `--ink-2` | `#4A4750` | `#B4B2BC` |
| `--ink-3` | `#8A8792` | `#77747F` |
| `--rule` | `#DDDBD4` | `#2B2B33` |
| `--overlay` | `rgba(19,18,21,.5)` | `rgba(0,0,0,.65)` |

**Topic palette** — 8 fixed slots; a topic's slug is FNV-1a hashed `% 8` (stable across builds). Each slot: `--t-fg` (text/rules) and `--t-wash` (section background).

| # | Name | fg light | wash light | fg dark | wash dark |
|---|---|---|---|---|---|
| 0 | Crimson | `#C22F45` | `#F7E3E5` | `#FF7387` | `#2A1418` |
| 1 | Cobalt | `#2B4BD7` | `#E2E7FA` | `#8CA2FF` | `#141A31` |
| 2 | Emerald | `#0B7D57` | `#DDEEE6` | `#4BCF9E` | `#0F241C` |
| 3 | Saffron | `#B36D00` | `#F6EAD5` | `#FFB13D` | `#291E0D` |
| 4 | Violet | `#6E38E0` | `#ECE4F9` | `#B491FF` | `#1F1531` |
| 5 | Cyan | `#0A7D9E` | `#DCEDF2` | `#4BC3E6` | `#0E2229` |
| 6 | Magenta | `#B01F82` | `#F5E1EE` | `#FF6BC9` | `#291023` |
| 7 | Moss | `#5B7318` | `#EAEEDA` | `#A9CE4B` | `#1C2110` |

All fg-on-wash and fg-on-paper pairs meet WCAG AA for the sizes used; oneLiner text always stays `--ink-2`, never topic-colored.

**Type-of-source glyphs** (Spline Mono, in meta line): `▶ YT · ◉ POD · ¶ BLOG · 𝕏 X · ⊙ TALK`. No per-type color — type is metadata, topic is identity.

## 5. Layout per view

Global: content max-width **1240px**, desktop grid **12 columns / 24px gutters / 32px side margins**; mobile single column, 16px margins. Breakpoint: 760px.

### 5.1 Today / Day issue

**Masthead (both):** wordmark KIOSK; under it one mono line `SATURDAY · JULY 12 2026 · 34 STORIES · 12 SOURCES`; right-aligned (desktop) / below (mobile): the **Listen pill** — `▶ MORNING BRIEFING · 1:48`, 36px tall, `--ink` fill, `--paper` text, radius 999px. 1px `--rule` under masthead.

**Cover letter:** the morning-brief paragraph, Instrument Sans 400 `clamp(17px,4.5vw,21px)/1.55`, max-width 62ch, with a 44px Bricolage drop cap in the hero's topic color.

**Contents strip:** horizontally scrollable row of section chips: topic name (Spline Mono 11px uppercase) + count, 3px underline in topic fg. Anchors to sections. This is the map of the atlas.

**Cover (desktop):** hero = cols 1–8; features #2–5 stacked in cols 9–12, separated by 1px rules. Hero card: full topic **wash** background, 6px topic-fg top bar, padding 32px; contents top-to-bottom: 64px avatar + meta line, hero title, oneLiner (max-width 46ch), `WHY IT MATTERS —` label (mono 11px topic-fg) + whyItMatters line. Feature cards: transparent bg, 28px avatar + meta, title, oneLiner, 3px left border in topic fg.

**Cover (mobile):** hero is **full-bleed** (edge to edge, wash background), then the 4 features as bordered cards in-column.

**Topic sections:** each section is a full-bleed horizontal band in `--t-wash` (padding 40px 0 desktop, 28px 0 mobile), with a 6px `--t-fg` top rule. Inside: giant section label + mono count; then desktop: 2 **Plate** cards side-by-side (6 cols each, `--card` bg, radius 12px, 20px padding, 44px avatar, title, oneLiner, meta), then **Brief** rows in 2 columns (6 cols each). Mobile: plates stacked, briefs single column. Brief row = 28px avatar · title · oneLiner · mono meta, 12px vertical padding, 1px `--rule` separators. Adjacent sections in different washes create the "colored regions" — the page reads as a striped atlas you can scroll-scan by hue.

**Footer:** prev-day / next-day issue links (Bricolage 800 18px, `← FRI JUL 11`), archive link, UI switcher (§6.9).

### 5.2 Archive — "the back-issue wall"

Grid of miniature covers: desktop 4 per row (3 cols each), mobile 2 per row. Each mini-cover = `--card` tile, radius 12px, aspect 3:4, 6px top bar in that day's hero-topic fg, containing: mono date, day's hero title (Bricolage 800 17px, max 4 lines), item count, and a row of the day's top 5 source avatars (20px, overlapping −6px). Months separated by Bricolage 800 28px labels. Whole tile links to the day.

### 5.3 Topic / Person / Company / Source pages

Shared template. **Identity header:** full-bleed wash band (topic pages: own wash; person/company/source: slot from hashing their slug) with — topics: giant label; sources: **96px avatar** + source name (Bricolage `clamp(30px,8vw,56px)`) + mono line `YOUTUBE · 87 ITEMS · SINCE MAR 2026`; persons/companies: name + mono stats. Below: items grouped by date (mono date labels), first item of each date rendered as a Plate, rest as Briefs. Desktop uses the same 2-col brief grid. No pagination; pipeline caps these pages at the most recent 200 items with a closing line "Older items via Search."

## 6. Components & interactions

**6.1 Cards** — entire card is the tap target and opens the **Dossier** (not the external URL; one consistent gesture). Hover (desktop): translateY(−2px), shadow `0 6px 24px rgba(0,0,0,.10)` (dark: border brightens to `--ink-3` instead), 140ms ease-out. Active: scale(.99). Focus-visible: 2px topic-fg outline, 2px offset.

**6.2 Avatars** — circular, 1px `--rule` ring; sizes: hero 64, source-header 96, plate 44, feature/brief 28. `loading="lazy"` below the fold. Missing avatar → circle in topic wash with source initial in Bricolage topic-fg.

**6.3 Listen pill & mini-player** — tap pill: audio (`/audio/<date>.mp3`, `preload="none"`) starts and a **sticky bottom mini-player** slides up (52px, `--ink` bg, `--paper` text): ▶/⏸, 2px progress bar in hero topic fg, elapsed/total mono, ✕. Persists while scrolling that page. No scrubbing beyond click-to-seek on the bar.

**6.4 Theme** — follows `prefers-color-scheme`; manual toggle in footer + masthead (`◐`, 20px). Sets `data-theme` on `<html>`, persists `localStorage.kioskTheme`, 3-state cycle auto→light→dark. Inline head script prevents flash.

**6.5 Contents strip** — sticky top on scroll (mobile only, 40px, `--paper` bg, bottom rule); current section's chip underline thickens to 3px via IntersectionObserver.

**6.6 Dossier (item detail overlay)** — hash `#i/<id>`. Mobile: full-screen sheet sliding up 240ms; desktop: right panel, 520px wide, page dimmed with `--overlay`. Structure top-down: 6px topic bar; header row (56px avatar, source name Instrument 600 15px, meta line); title Bricolage 800 `clamp(24px,6vw,34px)`; oneLiner; **summary** 16px/1.6; **KEY POINTS** (mono label 11px topic-fg) bullets with `—` markers 15px/1.5; **WHY IT MATTERS** in a wash-tinted inset box, radius 8px, padding 14px; entity chips (topics in topic fg outline, people/companies neutral outline, mono 11px — each links to its page); giant primary button `OPEN ON YOUTUBE ↗` (full-width, 52px, `--ink` bg, `--paper` text, Bricolage 800 16px) opening the item URL in a new tab. Close: ✕, Esc, back-button, overlay tap. Focus is trapped; restore focus on close.

**6.7 Search** — `⌘K` / `/` / masthead `⌕`. Full-screen overlay, `--paper` bg. Input: Bricolage 800 `clamp(24px,7vw,40px)`, borderless, bottom rule 2px `--ink`. Under it, type-filter chips (ALL / YT / POD / BLOG / X / TALK). Fetches `/data/search.json` once, caches in memory; naive scoring: substring match on title(×3), people/companies/topics(×2), summary(×1); results as Brief rows with topic-fg dot + date, max 50, rendered on 120ms debounce. Result tap → its day page with `#i/<id>`. No fuzzy matching, no highlighting — deliberate.

**6.8 Keyboard (desktop):** `j/k` move a topic-fg focus ring through cards, `Enter` opens Dossier, `o` opens source URL, `Esc` closes overlays, `←/→` prev/next day.

**6.9 UI switcher** — footer, and bottom of masthead menu: a 28×28 button `◧` (aria-label "Switch interface"). Opens a small popover card (radius 10px, `--card`, shadow): four rows — design name + one-word descriptor — from a build-time constant `window.KIOSK_UI_LINKS = [{name, href}]` injected by the pipeline; current design marked `● KIOSK`. Mono 12px. No preview thumbnails.

## 7. Empty states

- **No items today:** cover renders masthead + cover letter (pipeline always writes one) + a full-wash Crimson band: Bricolage 800 34px "A QUIET DAY." + oneLiner-style "Nothing new from your 30 sources. The archive is one tap away." + archive link.
- **Search no results:** "NOTHING FILED UNDER '<query>'." + suggestion chips of the 6 most common topics (baked into search overlay at build).
- **Entity page with 0 items** (pipeline shouldn't emit, but): identity header + "No coverage yet."
- **Audio missing:** Listen pill simply not rendered (build-time check).

## 8. Performance budget (4G, iPhone)

- Fonts: 4 subset WOFF2 (`latin`, ~120KB total), `font-display: swap`, preload display + text.
- `kiosk.css` ≤ 14KB gzip; `kiosk.js` ≤ 18KB gzip, `defer`, zero dependencies.
- Day page HTML incl. embedded JSON: ≤ 150KB gzip at 150 items (oneLiners + summaries only; keyPoints included — they're short).
- No images besides avatars (lazy below fold). No layout shift: avatar boxes fixed-size; fonts metric-overridden via `size-adjust`.
- Target: LCP (hero title) < 1.8s on 4G.

## 9. Deliberately left out

- **Thumbnails / og-images** — external, slow, and they'd flatten the color system. Faces + color + type carry the page.
- **Infinite scroll & pagination** — an issue has an end; entity pages cap at 200.
- **Read-tracking / unread state** — single user, daily ritual; the date is the state.
- **JS/masonry layout** — the grid is pure CSS, deterministic, no measuring, no reflow.
- **Filtering within a day** — the contents strip + color bands make filtering spatial, not mechanical.
- **Related-items, sharing, save-for-later** — out of scope for a personal morning scan.
