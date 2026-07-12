# TAPE — design spec

**Slug:** `tape` · **Base path:** `/ui/tape/`
**The bet:** the user is an operator clearing a wire feed, not a reader browsing a magazine. One row per item, ~38 rows per desktop viewport, monospace everything, a persistent preview pane instead of navigation, type-to-filter instead of search, and a triage keyboard model (`j/k/x/s/o`) so 150 items can be cleared in 4 minutes without touching the mouse. Every pixel of chrome carries data or is deleted.

---

## 1. Information architecture & URLs

All pages are static HTML emitted by the daily pipeline. All internal links are **relative to the page's own depth** (e.g. from `/ui/tape/d/2026-07-11/` a link to archive is `../../archive/`). No absolute `/ui/tape/` paths in markup.

| URL | View |
|---|---|
| `/ui/tape/` | **Today** — latest digest, fully server-rendered rows (build copies newest day here) |
| `/ui/tape/d/<YYYY-MM-DD>/` | Any day's tape, same template |
| `/ui/tape/d/<date>/#<itemId>` | Deep link: page loads with that row selected, preview open, row scrolled to center |
| `/ui/tape/archive/` | **Archive console** — single page, client-side facet filtering over `/data/search.json` |
| `/ui/tape/archive/?q=&type=&topic=&person=&company=&source=&from=&to=` | Deep-linkable filter state (query params mirror filter tokens, updated via `replaceState`) |

There is **no item detail page**. Detail = the preview pane (desktop) or inline expansion (mobile). There are no per-topic/per-person pages; browsing by entity is the archive console with a token pre-filled — every topic/person/company/source chip anywhere in the UI links to `archive/?topic=…` etc.

Day pages embed their items as server-rendered DOM. `search.json` is fetched **lazily**, only when the archive opens.

---

## 2. Typography

One family. Everything is mono — titles, prose, chrome. This is the bet; do not "improve" summaries with a sans.

- **Font:** JetBrains Mono, self-hosted woff2, latin subset only, weights **400** and **700** (two files, `font-display: swap`). Fallback stack: `"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace`.
- **Numerals are inherently tabular** (mono) — durations, ages, counts align for free.

| Role | Size / line-height | Weight | Case/tracking |
|---|---|---|---|
| List row (desktop) | 13px / 26px | 400 (title span 700) | as-is |
| List row (mobile) meta line | 11px / 16px | 400 | source UPPERCASE |
| List row (mobile) title line | 13px / 18px | 700 | as-is |
| Column headers, section labels, chrome | 11px / 16px | 700 | UPPERCASE, letter-spacing 0.08em |
| Preview/expanded title | 15px / 21px | 700 | as-is |
| Preview prose (summary, keyPoints, brief) | 13px / 20px | 400 | as-is |
| whyItMatters | 13px / 20px | 700 | as-is |
| Filter input | 13px / — | 400 | as-is |
| Status bar | 11px / 16px | 400 | lowercase |

No font-size anywhere above 15px (except iOS input zoom guard: 16px in the mobile filter input). No italics anywhere.

---

## 3. Color tokens

Follows system via `prefers-color-scheme`; manual toggle (`\` key / status-bar control) sets `data-theme="dark|light"` on `<html>`, persisted to `localStorage["tape:theme"]`. Dark is the flagship; light is "printed tape," not a pastel remix.

| Token | Dark | Light |
|---|---|---|
| `--bg` | `#0B0D10` | `#FCFCFB` |
| `--bg-raised` (header, status bar, preview) | `#14181D` | `#F2F4F5` |
| `--bg-selected` (selected row) | `#1B2129` | `#E9EEF2` |
| `--border` | `#232A32` | `#DDE2E6` |
| `--text` | `#D9E1E8` | `#1A2129` |
| `--text-dim` (oneLiner, meta) | `#8A96A3` | `#5B6673` |
| `--text-faint` (done rows, hints) | `#525C66` | `#9AA4AD` |
| `--accent` (selection caret, links, play head) | `#3FE080` | `#0B8A47` |
| `--accent-bg` (whyItMatters bar, active token) | `#123A26` | `#DCF2E5` |
| `--star` | `#FFC53D` | `#B7791F` |
| `--type-vid` | `#FF5C5C` | `#C92A2A` |
| `--type-pod` | `#A78BFA` | `#7048E8` |
| `--type-blg` | `#5CA8FF` | `#1971C2` |
| `--type-twt` | `#9CA3AF` | `#495057` |
| `--type-tlk` | `#FFB454` | `#B35C00` |

No gradients, no shadows, no border-radius above **2px** anywhere. Focus/selection is shown by background + a 2px `--accent` left edge, never by outline glow.

---

## 4. Layout

### 4.1 Desktop (≥1024px)

Fixed full-viewport console, `body { overflow: hidden }`; only the list scrolls.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ TAPE  ◀ FRI 2026-07-12 ▶   ▶ BRIEF 0:00/1:43 ▂▂▂▄──   148 NEW   ARCHIVE │ 32px header
│ /  filter… (t: p: c: s: type: is:)                    [VID][POD][BLG]…  │ 28px filter bar
├──────────────────────────────────────────────┬───────────────────────────┤
│ ST TYP SOURCE       TITLE — ONELINER  DUR AGE│  PREVIEW PANE             │
│ ★  VID lexfridman   Karpathy on … — a… 2h14 3h│  (selected item)          │
│ ·  BLG stratechery  Aggregation… — wh…   9m 5h│                           │
│  … ~38 rows visible …                        │                           │
├──────────────────────────────────────────────┴───────────────────────────┤
│ 148 items · 12 ✓ · 3 ★ · sort:time · hide-done:off      ? help  ui:tape ▾│ 24px status bar
└──────────────────────────────────────────────────────────────────────────┘
```

- **Header (32px, `--bg-raised`, 1px bottom border):** wordmark `TAPE` (11px/700/tracked, `--accent`); day pager `◀ 2026-07-12 ▶` (links to adjacent day pages; weekday shown); **briefing deck** (§5.4); item count; `ARCHIVE` link.
- **Filter bar (28px):** full-width input, transparent bg, 1px bottom border that turns `--accent` when non-empty; right-aligned **type toggles** — five 3-letter chips (`VID POD BLG TWT TLK`) in their type colors, dimmed to 35% opacity when filtered out.
- **List (left, flex):** rows per §5.1. Scrollbar: native, thin.
- **Preview pane (right):** width `clamp(360px, 38vw, 560px)`, 1px left border, own scroll. Always shows the selected item (§5.3). Below 1024px it disappears and the mobile inline-expansion model takes over.
- **Status bar (24px, fixed bottom):** live counts, current sort, hide-done state, `? help`, UI switcher (§8).

### 4.2 Mobile / iPhone (<1024px)

Same soul, touch verbs replace keys. Normal document scroll.

- **Header, 2 lines, sticky top, `--bg-raised`:**
  - Line 1 (36px): `TAPE  ◀ FRI 07-12 ▶` · `▶ 1:43` briefing button · `148`
  - Line 2 (40px): filter input (full width, 16px font-size in the input only to prevent iOS zoom) + type-toggle chips scroll horizontally in a 28px strip below when input is focused.
- **Rows:** two lines, min-height 48px, full-bleed, 1px `--border` bottom.
  - Line 1 (11px, dim): `★` `VID` `LEXFRIDMAN` `2h14` `3h` — type code colored, rest `--text-dim`.
  - Line 2 (13px/700): title, single line, ellipsis. No oneLiner in the collapsed mobile row — it appears first in the expansion.
- **Tap row → inline expansion** (accordion, only one open; §5.3 content). No sheets, no page navigation, 120ms height transition max.
- **Swipe right on row → toggle DONE** (row flashes `--accent-bg` 150ms, row dims). **Swipe left → toggle ★.** Threshold 56px, with underlay labels `✓ DONE` / `★ STAR` revealed during the drag.
- **Morning brief:** first block above the list, collapsed to 2 lines with `↕ BRIEF` affordance; tap to expand.
- **Status/footer:** a single 11px line after the last row with counts + ui switcher links.

### 5.1 List row (desktop)

CSS grid, `grid-template-columns: 16px 34px 100px 1fr 44px 32px; column-gap: 10px; padding: 0 12px;` height 26px, single line, `white-space: nowrap`.

| Col | Content | Spec |
|---|---|---|
| ST | state glyph | `·` unread (`--text-faint`), `✓` done (`--text-faint`), `★` starred (`--star`) |
| TYP | 3-letter type code | `VID POD BLG TWT TLK`, 11px/700, type color |
| SOURCE | source name | lowercased, truncated with `…`, `--text-dim`. **No avatars in rows** — deliberate (§9). |
| TITLE — ONELINER | `<b>title</b>` 700, then ` — ` then oneLiner `--text-dim` 400 | one line, ellipsis |
| DUR | duration | compact: `9m`, `48m`, `2h14`. No duration: `—` |
| AGE | published age | `3h`, `1d`, `2d`, right-aligned |

States: **selected** = `--bg-selected` background + 2px `--accent` left edge. **Done** = entire row `--text-faint`, title weight drops to 400. **Hover** = `--bg-selected` at 50% opacity; hover never moves selection. Click selects; double-click opens source URL in new tab.

A sticky 20px column-header row (`ST TYP SOURCE TITLE DUR AGE`, 11px tracked, `--text-faint`) sits under the filter bar.

### 5.2 Filter — the core interaction

**No search overlay exists.** The filter bar filters the visible list live on every keystroke (pre-lowercased haystack string per row, `display:none` non-matches).

- Bare words AND-match against title+oneLiner+summary+source+topics+people+companies.
- **Token syntax:** `t:ai` (topic) · `p:karpathy` (person) · `c:anthropic` (company) · `s:stratechery` (source) · `type:pod` · `is:done` `is:star` `is:unread`. Tokens are plain text; matching is prefix, case-insensitive.
- Clicking any topic/person/company chip in a preview **appends its token** to the filter (day pages) or links into the archive with that param.
- Match count renders inline right of the input: `7/148`. No match highlighting (deliberate).
- **Scope:** day pages filter today only. The archive console runs the identical syntax over all of `search.json`, plus `from:`/`to:` date tokens; archive rows get a `DATE` column (`07-11`) replacing AGE.
- `Esc` clears the filter and returns focus to the list. Filter state on archive syncs to query params.

### 5.3 Preview pane / mobile expansion (item detail)

Order, top to bottom (16px padding, 12px stanza gaps):

1. **Meta line:** 20px circular avatar (the only image in the UI) · source name · type code (colored) · duration · full date.
2. **Title** 15px/700 — the title is the link, opens source URL in new tab. Trailing `↗` glyph.
3. **oneLiner** 13px `--text` (promoted to full brightness).
4. **WHY** block: whyItMatters, 700 weight, 3px `--accent` left border, `--accent-bg` background, 8px padding.
5. **Summary** `--text-dim`.
6. **keyPoints** as `-` bulleted lines, `--text`.
7. **Entity chips:** 2px-radius bordered chips (11px, 4px×8px padding); tap = filter token (§5.2). Prefix glyphs: `#` topic, `@` person, `+` company.
8. **Action row (mobile only):** three 40px text buttons `OPEN ↗ · ✓ DONE · ★ STAR`, full-width thirds.

Empty preview (desktop first load): centered 11px `--text-faint`: `j/k select · o open · x done · s star · ? help`.

### 5.4 Briefing deck

In the header: `▶ BRIEF 0:00/1:43` + a 64px×4px progress bar. Click ▶/⏸ or press `b`. `<audio preload="none">`, path relative to page depth. Missing mp3 → deck renders `BRIEF —` disabled.

### 5.5 Morning brief text

Desktop: a single row above the column headers, `BRIEF ▸` + first ~120ch, `--text-dim`; click or `B` expands inline (max-width 88ch). Collapsed by default.

### 5.6 Archive console

Same shell minus briefing deck. First visit fetches `../data/search.json` → status bar `loading index…` then `indexed N items · <first> → <last>`. Archive rows same as day rows with DATE column; selecting shows a **reduced preview** (search.json has no keyPoints/whyItMatters — title, summary, entities, and a `→ open in day tape` link to `../d/<date>/#<id>`). Default view empty until a filter is typed: centered `type to filter N items · e.g. t:ai from:2026-06-01`.

---

## 6. Keyboard model (desktop)

**Routing rule:** bound keys execute commands; any *unbound* printable character focuses the filter input and types itself. While the filter input is focused, all printables type; `↓/↑` still move selection; `Enter` blurs to the list; `Esc` clears+blurs.

| Key | Action |
|---|---|
| `j` / `↓` , `k` / `↑` | next / previous visible row, preview follows, selection kept ≥3 rows from edge |
| `J` / `K` | jump 10 rows |
| `g g` / `G` | first / last row |
| `o` / `Enter` (list) | open source URL in new tab |
| `x` | toggle DONE **and advance to next unread** — the triage key |
| `s` | toggle ★ (does not advance) |
| `u` | undo last x/s (single-level) |
| `z` | hide/show done rows (persisted) |
| `1–5` | toggle type filter; `0` clears types |
| `/` | focus filter |
| `Esc` | clear filter → blur → deselect (progressive) |
| `S` | cycle sort: time → source → duration → type |
| `[` / `]` | previous / next day · `t` today |
| `a` | archive |
| `b` | play/pause briefing · `B` expand brief text |
| `\` | theme toggle |
| `?` | help overlay — the one permitted overlay: static keymap table |

The 4-minute loop: land on `/ui/tape/`, `b` for audio, `j j j` down the tape reading title—crux, `x` through noise, `s` the keepers, `o` anything urgent, done.

---

## 7. State, persistence, empty states

`localStorage`: `tape:read:<date>` (array of ids, pruned after 30 days) · `tape:star` (global id set) · `tape:theme` · `tape:hideDone` · `tape:sort`. No sync — ★/✓ are per-device (said in help overlay footer).

**Empty states (exact copy, centered, 13px `--text-faint`):**
- Filter no matches: `0/148 · no match for "…" · esc clears`
- Date with no digest: `no tape for 2026-07-06 · ◀ 07-05 · 07-08 ▶` (nearest days from a build-inlined manifest)
- Tiny day: status bar `5 items` — no apologetic illustration
- Archive before first filter: see §5.6
- `search.json` failure: `index unavailable · retry`

**Performance budget:** first paint of a 150-item day ≤ 1.0s on 4G: HTML ≤ 25 KB gz, CSS ≤ 8 KB gz, JS ≤ 14 KB gz (no framework), two woff2, zero images at load (preview avatar lazy), audio `preload="none"`, `search.json` deferred. Fixed-height rows, `size-adjust` fallback tuned to JetBrains Mono.

---

## 8. UI switcher

Far right of the desktop status bar: `ui:tape ▾` — a native `<details>` opening upward, listing the four designs as plain 11px links (from the build-injected manifest), current marked `▸ tape`. On mobile: the footer line + a duplicate list in the `?` help overlay.

---

## 9. Deliberately left out

- **Avatars/thumbnails in the list** — a colored type code + source name scans faster than a face at 16px. Avatars survive only in the preview meta line.
- **Card layouts, hero items, images, illustrations, empty-state art.**
- **Search overlay / command palette** — the filter bar IS the palette.
- **Pagination & infinite scroll** — a day is one page.
- **Match highlighting, hover previews, tooltips, animations >120ms, skeleton loaders.**
- **Read-position sync, accounts, share buttons, related items, reactions.**
- **Font weights beyond 400/700, any second typeface, any size above 15px** — the grid is the aesthetic.
