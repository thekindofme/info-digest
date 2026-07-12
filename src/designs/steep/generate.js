/**
 * STEEP — "One cup. One pass. Done."
 * Ceremony-style alternate UI: one day = one page of full-screen scenes
 * (cover → items → fin), flipped by JS; plain reference room behind it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slugify } from '../../slug.js';

// ---------- tiny utils ----------

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const WDS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MOS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dt = (ymd) => new Date(`${ymd}T12:00:00Z`);
const fmtWeekday = (d) => WDS[dt(d).getUTCDay()];
const fmtMonthDay = (d) => `${MOS[dt(d).getUTCMonth()]} ${dt(d).getUTCDate()}`;
const fmtShort = (d) => `${MOS[dt(d).getUTCMonth()].slice(0, 3)} ${dt(d).getUTCDate()}`;
const fmtDayUpper = (d) => `${WDS[dt(d).getUTCDay()].slice(0, 3)} · ${MOS[dt(d).getUTCMonth()].slice(0, 3)} ${dt(d).getUTCDate()}`.toUpperCase();
const fmtDayRow = (d) => `${WDS[dt(d).getUTCDay()].slice(0, 3)} ${dt(d).getUTCDate()}`;
const fmtMonthYear = (m) => `${MOS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const fmtFull = (d) => `${fmtWeekday(d)}, ${fmtMonthDay(d)}`;
const fmtDur = (sec) => {
  if (!sec) return '';
  const m = Math.max(1, Math.round(sec / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`;
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const firstSentence = (t) => (String(t ?? '').match(/^.*?[.!?](?=\s|$)/s) ?? [String(t ?? '')])[0];

// ---------- glyphs ----------

const GLYPHS = {
  youtube: '<svg class="glyph" viewBox="0 0 14 14" aria-label="YouTube video" role="img"><rect x="1.2" y="2.8" width="11.6" height="8.4" rx="2.2"/><path d="M5.9 5.4v3.2L8.8 7z" fill="currentColor" stroke="none"/></svg>',
  podcast: '<svg class="glyph" viewBox="0 0 14 14" aria-label="Podcast episode" role="img"><path d="M3.2 5v4M7 2.5v9M10.8 5v4"/></svg>',
  blog: '<svg class="glyph" viewBox="0 0 14 14" aria-label="Blog post" role="img"><path d="M9 2.2l2.8 2.8L4.6 12.2H1.8V9.4z"/><path d="M7.6 3.6l2.8 2.8"/></svg>',
  x: '<svg class="glyph" viewBox="0 0 14 14" aria-label="X post" role="img"><path d="M3 3l8 8M11 3l-8 8"/></svg>',
  talk: '<svg class="glyph" viewBox="0 0 14 14" aria-label="Talk" role="img"><rect x="5.2" y="1.5" width="3.6" height="6.5" rx="1.8"/><path d="M3 6.5a4 4 0 0 0 8 0M7 10.5V13"/></svg>',
};
const glyph = (type) => GLYPHS[type] ?? GLYPHS.blog;

const BOOKMARK = '<svg class="bmk" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 1.8h7v10.7L7 9.6l-3.5 2.9z"/></svg>';
const SUN = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6"/><path d="M10 1.6v2.2M10 16.2v2.2M1.6 10h2.2M16.2 10h2.2M4 4l1.6 1.6M14.4 14.4L16 16M16 4l-1.6 1.6M5.6 14.4L4 16"/></svg>';

// ---------- main ----------

export async function generate(data, outDir, ctx) {
  const { items, briefs, registry, topicLabels, avatars, searchIndex } = data;
  const base = ctx.base;
  const topicLabel = (id) => topicLabels[id] ?? id.replace(/-/g, ' ');

  // Day model: union of item-dates and brief-dates, newest first.
  const byDate = {};
  for (const it of items) (byDate[it.digestDate] ??= []).push(it);
  const briefByDate = Object.fromEntries(briefs.map((b) => [b.date, b]));
  const dates = [...new Set([...Object.keys(byDate), ...Object.keys(briefByDate)])].sort().reverse();
  const latest = dates[0] ?? null;

  // Scene position of every item within its day (1-based) — reference rows deep-link with it.
  const posOf = new Map();
  for (const d of dates) (byDate[d] ?? []).forEach((it, i) => posOf.set(it.id, i + 1));

  const write = (relPath, html) => {
    const dir = join(outDir, relPath);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), html);
  };

  // ---------- shared page chrome ----------

  const head = ({ title, extra = '' }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F1F4F2">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0E1513">
<link rel="preload" href="${base}assets/fonts/fraunces-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${base}assets/fonts/public-sans-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}assets/steep.css">
<script>(function(){var d=document.documentElement;try{var t=localStorage.getItem('steep.theme');if(t==='light'||t==='dark'){d.setAttribute('data-theme',t);var b=t==='dark'?'#0E1513':'#F1F4F2';document.querySelectorAll('meta[name=theme-color]').forEach(function(m){m.setAttribute('content',b)})}}catch(e){}d.classList.add('js')})();</script>
${extra}</head>`;

  const switcher = () => {
    const rows = ctx.designs.map((d) => d.id === 'steep'
      ? `<span class="sw-row current"><span class="sw-dot"></span>${esc(d.name)}</span>`
      : `<a class="sw-row" href="${esc(d.url)}"><span class="sw-dot off"></span>${esc(d.name)}</a>`).join('');
    return `<details class="switcher"><summary aria-label="Switch UI" title="Switch UI"><span class="sw-glyph">⁙</span></summary><div class="sw-pop">${rows}</div></details>`;
  };

  const footRow = (links) => `<div class="foot">
<button class="iconbtn theme-toggle needs-js" aria-label="Toggle theme" title="Theme">${SUN}<span class="tt" hidden>System</span></button>
<nav class="foot-links">${links}</nav>
${switcher()}
</div>`;

  // ---------- ceremony (day) page ----------

  const avatarHtml = (it) => {
    const f = avatars[it.sourceId];
    return f
      ? `<img class="avatar" src="/assets/avatars/${esc(f)}" width="28" height="28" loading="lazy" alt="">`
      : `<span class="avatar avatar-fb" aria-hidden="true">${esc((it.sourceName ?? '?').trim().charAt(0).toUpperCase())}</span>`;
  };

  const chipsHtml = (it, rel) => {
    const chips = [];
    for (const t of it.topics ?? []) chips.push(`<a class="chip" href="${rel}topic/${slugify(t)}/">${esc(topicLabel(t))}</a>`);
    for (const p of it.people ?? []) chips.push(`<a class="chip" href="${rel}person/${slugify(p)}/">${esc(p)}</a>`);
    for (const c of it.companies ?? []) chips.push(`<a class="chip chip-co" href="${rel}company/${slugify(c)}/"><span class="sq" aria-hidden="true"></span>${esc(c)}</a>`);
    return chips.length ? `<div class="chips">${chips.join('')}</div>` : '';
  };

  const itemScene = (it, n, rel) => {
    const meta = [fmtDur(it.durationSec), it.published ? fmtShort(it.published.slice(0, 10)) : null].filter(Boolean).join(' · ');
    const kp = it.keyPoints ?? [];
    return `<section class="scene item" id="s${n}" data-i="${n}" data-id8="${esc(it.id.slice(0, 8))}" data-url="${esc(it.url)}">
<div class="scene-body">
<div class="srcrow">${avatarHtml(it)}<span class="srcname">${esc(it.sourceName ?? it.sourceId)}</span>${glyph(it.sourceType)}<span class="srcmeta">${esc(meta)}</span></div>
<h2 class="headline">${esc(it.title)}</h2>
<p class="standfirst">${esc(it.oneLiner ?? '')}</p>
<p class="summary">${esc(it.summary ?? '')}</p>
${it.whyItMatters ? `<p class="why"><span class="why-label">Why it matters — </span>${esc(it.whyItMatters)}</p>` : ''}
${kp.length ? `<details class="notes"><summary>Notes (${kp.length}) <span class="caret">▾</span></summary><ul>${kp.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></details>` : ''}
${chipsHtml(it, rel)}
<div class="actions">
<a class="btn open-btn" href="${esc(it.url)}" target="_blank" rel="noopener">Open ↗</a>
<button class="btn ghost hold-btn needs-js" data-id8="${esc(it.id.slice(0, 8))}">${BOOKMARK}<span class="hold-label">Hold</span></button>
</div>
</div>
</section>`;
  };

  const coverScene = (date, dayItems, brief, rel) => {
    const n = dayItems.length;
    const hasAudio = Boolean(brief?.audioFile);
    const rite = hasAudio ? `<div class="rite">
<button class="rite-btn needs-js" id="rite" aria-label="Play morning briefing" style="--p:0">
<svg class="ri-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>
<svg class="ri-pause" viewBox="0 0 24 24" aria-hidden="true" hidden><path d="M8 5.5v13M16 5.5v13" stroke-width="3.4"/></svg>
</button>
<div class="rite-meta" id="rite-meta">Morning briefing</div>
<noscript><audio controls preload="none" src="/audio/${esc(brief.audioFile)}" class="ns-audio"></audio></noscript>
</div>` : '';
    const begin = n
      ? `<div class="begin-wrap">
<p class="done-note" id="done-note" hidden>Completed this morning ✓</p>
<a class="begin-btn" id="begin" href="#s1" data-n="${n}">Begin — ${plural(n, 'item')}</a>
<button class="startover needs-js" id="startover" hidden>Start over</button>
</div>`
      : `<div class="begin-wrap"><a class="begin-btn" href="#sfin">That’s the whole story today — Fin →</a></div>`;
    return `<section class="scene cover" id="s0" data-i="0">
<div class="cover-inner">
<div class="cover-date"><span class="cover-day">${esc(fmtWeekday(date))}</span><em class="cover-md">${esc(fmtMonthDay(date))}</em></div>
${rite}
${brief?.text ? `<p class="brief-text">${esc(brief.text)}</p>` : ''}
${begin}
</div>
${footRow(`<a href="${rel}archive/">Almanac</a><span class="dotsep">·</span><a href="${rel}search/">Search</a>`)}
</section>`;
  };

  const finScene = (date, dayItems, rel) => {
    const nSources = new Set(dayItems.map((i) => i.sourceId)).size;
    return `<section class="scene fin" id="sfin" data-i="${dayItems.length + 1}">
<div class="fin-inner">
<svg class="fin-check" viewBox="0 0 48 48" aria-hidden="true"><circle class="fc-ring" cx="24" cy="24" r="21"/><path class="fc-tick" d="M15 24.5l6.5 6.5L33.5 18"/></svg>
<h2 class="fin-title">That’s everything.</h2>
<p class="fin-meta">${plural(dayItems.length, 'item')} · ${plural(nSources, 'source')} · ${esc(fmtFull(date))}</p>
<a class="btn fin-held needs-js" id="fin-held" href="${rel}held/" hidden>Review held items →</a>
<div class="fin-links">
<button class="quiet needs-js" id="replay">Replay the briefing</button>
<a class="quiet" href="#s0">Back to the threshold</a>
<a class="quiet" href="${rel}archive/">Visit the Almanac</a>
</div>
</div>
${footRow(`<a href="${rel}archive/">Almanac</a><span class="dotsep">·</span><a href="${rel}search/">Search</a>`)}
</section>`;
  };

  const indexOverlay = (date, dayItems) => `<div class="overlay" id="index" hidden role="dialog" aria-modal="true" aria-label="Day index">
<div class="scrim" data-close></div>
<div class="panel">
<div class="panel-head"><span class="panel-title">${esc(fmtFull(date))}</span><button class="xbtn" data-close aria-label="Close">✕</button></div>
<ol class="idx-list">
${dayItems.map((it, i) => `<li><a class="idx-row" href="#s${i + 1}" data-i="${i + 1}" data-id8="${esc(it.id.slice(0, 8))}"><span class="idx-num">${String(i + 1).padStart(2, '0')}</span><span class="idx-main"><span class="idx-title">${esc(it.title)}</span><span class="idx-src">${esc(it.sourceName ?? it.sourceId)}</span></span>${BOOKMARK}</a></li>`).join('\n')}
</ol>
</div>
</div>`;

  const progressBar = (nItems, date) => {
    const seg = nItems > 0 && nItems <= 60;
    const bar = seg
      ? `<div class="pbar seg" id="pbar">${'<span class="pseg"></span>'.repeat(nItems)}</div>`
      : `<div class="pbar cont" id="pbar"><span class="pfill" id="pfill"></span></div>`;
    return `<div class="topstrip" id="topstrip">
${bar}
<div class="plabels"><span class="plabel pl-day" id="pl-day" hidden>${esc(fmtDayUpper(date))}</span><button class="plabel pl-count needs-js" id="pl-count" aria-label="Open day index">${nItems ? `${nItems} ITEMS` : 'QUIET DAY'}</button></div>
</div>`;
  };

  const dayPage = (date, { rel }) => {
    const dayItems = byDate[date] ?? [];
    const brief = briefByDate[date] ?? null;
    const n = dayItems.length;
    const dayJson = JSON.stringify({
      date, n, rel,
      audio: brief?.audioFile ? `/audio/${brief.audioFile}` : null,
      day: fmtDayUpper(date),
    }).replace(/</g, '\\u003c');
    const body = `<body class="ceremony">
${progressBar(n, date)}
<main class="stage" id="stage">
${coverScene(date, dayItems, brief, rel)}
${dayItems.map((it, i) => itemScene(it, i + 1, rel)).join('\n')}
${finScene(date, dayItems, rel)}
</main>
${indexOverlay(date, dayItems)}
<div class="chev chev-l" id="chevL" aria-hidden="true">‹</div>
<div class="chev chev-r" id="chevR" aria-hidden="true">›</div>
<div class="hint" id="hint" hidden>Tap the right edge or swipe to continue</div>
<div class="minipill" id="minipill" hidden>
<button class="mp-btn" id="mp-toggle" aria-label="Pause briefing"><svg viewBox="0 0 24 24" aria-hidden="true" class="mp-pause"><path d="M8.5 6v12M15.5 6v12" stroke-width="3"/></svg><svg viewBox="0 0 24 24" aria-hidden="true" class="mp-play" hidden><path d="M9 6.5v11l9-5.5z"/></svg></button>
<span class="mp-time" id="mp-time">Briefing</span>
<button class="mp-btn" id="mp-x" aria-label="Stop briefing">✕</button>
</div>
${brief?.audioFile ? `<audio id="brief-audio" preload="none" src="/audio/${esc(brief.audioFile)}"></audio>` : ''}
<noscript><p class="ns-note">Reading without JavaScript: all of today’s items are laid out below, in order, cover to fin.</p></noscript>
<script type="application/json" id="day-data">${dayJson}</script>
<script src="${base}assets/ceremony.js" defer></script>
</body></html>`;
    return head({ title: `Steep — ${fmtFull(date)}` }) + body;
  };

  // ---------- reference room ----------

  const refPage = ({ title, docTitle, headerHtml, bodyHtml, rel, footLinks, needsRefJs = true }) => head({ title: docTitle ?? `${title} — Steep` }) + `<body class="reference">
<main class="refwrap">
${headerHtml}
${bodyHtml}
${footRow(footLinks)}
</main>
${needsRefJs ? `<script src="${base}assets/reference.js" defer></script>` : ''}
</body></html>`;

  const refRow = (it, rel, { withDate = true } = {}) => {
    const n = posOf.get(it.id);
    return `<li class="rrow">
<a class="rrow-link" href="${rel}d/${it.digestDate}/#s${n}">
${withDate ? `<span class="rrow-date">${esc(fmtShort(it.digestDate))}</span>` : ''}
<span class="rrow-main"><span class="rrow-title">${esc(it.title)}</span><span class="rrow-src">${glyph(it.sourceType)}${esc(it.sourceName ?? it.sourceId)}</span></span>
</a>
<a class="rrow-open" href="${esc(it.url)}" target="_blank" rel="noopener" aria-label="Open source">↗</a>
</li>`;
  };

  // Rows grouped under day subheadings, collapsed past the most recent 60 rows (cut at day boundaries).
  const groupedRows = (list, rel) => {
    const sorted = [...list].sort((a, b) => b.digestDate.localeCompare(a.digestDate) || (posOf.get(a.id) - posOf.get(b.id)));
    const days = [];
    for (const it of sorted) {
      if (!days.length || days.at(-1).date !== it.digestDate) days.push({ date: it.digestDate, items: [] });
      days.at(-1).items.push(it);
    }
    let count = 0, cut = days.length;
    for (let i = 0; i < days.length; i++) {
      if (count >= 60) { cut = i; break; }
      count += days[i].items.length;
    }
    const render = (dd) => `<div class="day-group"><h3 class="day-sub">${esc(fmtFull(dd.date))}</h3><ol class="rlist">${dd.items.map((it) => refRow(it, rel)).join('')}</ol></div>`;
    let out = days.slice(0, cut).map(render).join('');
    const older = days.slice(cut);
    if (older.length) {
      const oc = older.reduce((s, d) => s + d.items.length, 0);
      out += `<details class="older"><summary>Show ${plural(oc, 'older item')}</summary>${older.map(render).join('')}</details>`;
    }
    return out;
  };

  const entityPage = ({ kind, name, label, list, extraHead = '' }) => {
    const rel = '../../';
    return refPage({
      title: label,
      headerHtml: `<header class="ref-head">${extraHead}<h1 class="ref-title">${esc(label)}</h1><p class="ref-count">${plural(list.length, 'item')}</p></header>`,
      bodyHtml: list.length ? groupedRows(list, rel) : '<p class="empty-note">Nothing here yet.</p>',
      rel,
      footLinks: `<a href="${rel}archive/">Almanac</a><span class="dotsep">·</span><a href="${rel}search/">Search</a><span class="dotsep">·</span><a href="${rel}held/">Held</a>`,
    });
  };

  // ---------- emit ceremony pages ----------

  for (const date of dates) write(`d/${date}`, dayPage(date, { rel: '../../' }));
  if (latest) {
    writeFileSync(join(outDir, 'index.html'), dayPage(latest, { rel: '' }));
  } else {
    writeFileSync(join(outDir, 'index.html'), refPage({
      title: 'Steep',
      headerHtml: '<header class="ref-head"><h1 class="ref-title">Steep</h1></header>',
      bodyHtml: '<p class="empty-note">Nothing steeping yet. Today’s digest hasn’t been brewed.</p>',
      rel: '',
      footLinks: `<a href="archive/">Almanac</a><span class="dotsep">·</span><a href="search/">Search</a>`,
    }));
  }

  // ---------- Almanac ----------

  {
    const rel = '../';
    const months = {};
    for (const d of dates) (months[d.slice(0, 7)] ??= []).push(d);
    const monthKeys = Object.keys(months).sort().reverse();
    const collapse = dates.length > 400;
    let rows = 0;
    const monthHtml = (m) => `<section class="alm-month"><h2 class="alm-mh">${esc(fmtMonthYear(m))}</h2>${months[m].map((d) => {
      const dayItems = byDate[d] ?? [];
      const brief = briefByDate[d];
      return `<a class="alm-row" href="${rel}d/${d}/">
<span class="alm-date">${esc(fmtDayRow(d))}</span>
<span class="alm-brief">${esc(firstSentence(brief?.text ?? ''))}</span>
<span class="alm-right"><span class="alm-count">${dayItems.length}</span><span class="dot needs-js" data-date="${esc(d)}"></span></span>
</a>`;
    }).join('')}</section>`;
    let bodyHtml = '';
    for (const m of monthKeys) {
      const h = monthHtml(m);
      bodyHtml += (collapse && rows > 90)
        ? `<details class="older"><summary>${esc(fmtMonthYear(m))} — ${plural(months[m].length, 'day')}</summary>${h}</details>`
        : h;
      rows += months[m].length;
    }
    if (!dates.length) bodyHtml = '<p class="empty-note">Nothing archived yet.</p>';
    write('archive', refPage({
      title: 'Almanac',
      headerHtml: '<header class="ref-head"><h1 class="ref-title">Almanac</h1></header>',
      bodyHtml, rel,
      footLinks: `<a href="${rel}search/">Search</a><span class="dotsep">·</span><a href="${rel}held/">Held</a>`,
    }));
  }

  // ---------- Ledger (search) ----------

  {
    const rel = '../';
    const counts = {};
    for (const r of searchIndex) for (const t of r.topics ?? []) counts[t] = (counts[t] ?? 0) + 1;
    const topTopics = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
    const sugg = topTopics.map((t) => `<button class="chip sugg needs-js" data-q="${esc(t.replace(/-/g, ' '))}">${esc(topicLabel(t))}</button>`).join('');
    write('search', refPage({
      title: 'Ledger',
      headerHtml: '<header class="ref-head"><h1 class="ref-title">Ledger</h1></header>',
      bodyHtml: `<div class="search-box"><input type="search" id="q" class="search-input" placeholder="Search everything…" autocomplete="off" aria-label="Search everything">
<p class="search-note" id="search-note" hidden>loading index…</p>
<div class="sugg-row" id="sugg">${sugg}</div></div>
<p class="result-count" id="result-count" hidden></p>
<ol class="rlist" id="results" data-rel="${rel}"></ol>
<p class="empty-note" id="no-results" hidden></p>
<noscript><p class="empty-note">Search needs JavaScript. Try the <a href="${rel}archive/">Almanac</a> instead.</p></noscript>`,
      rel,
      footLinks: `<a href="${rel}archive/">Almanac</a><span class="dotsep">·</span><a href="${rel}held/">Held</a>`,
    }));
  }

  // ---------- Held ----------

  write('held', refPage({
    title: 'Held',
    headerHtml: '<header class="ref-head"><h1 class="ref-title">Held</h1><p class="ref-count" id="held-count"></p></header>',
    bodyHtml: `<ol class="rlist" id="held-list" data-rel="../"></ol>
<div class="empty-note" id="held-empty" hidden>Nothing held. While reading, tap Hold to keep an item here.<br><a href="../">Go to today →</a></div>
<noscript><p class="empty-note">The held shelf needs JavaScript.</p></noscript>`,
    rel: '../',
    footLinks: `<a href="../archive/">Almanac</a><span class="dotsep">·</span><a href="../search/">Search</a>`,
  }));

  // ---------- Entity reference pages ----------

  const kinds = [
    ['topic', (i) => i.topics ?? [], (id) => topicLabel(id)],
    ['person', (i) => i.people ?? [], (n) => n],
    ['company', (i) => i.companies ?? [], (n) => n],
  ];
  for (const [kind, getter, labelOf] of kinds) {
    const map = new Map();
    for (const it of items) for (const name of getter(it)) {
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(it);
    }
    for (const [name, list] of map) {
      write(`${kind}/${slugify(name)}`, entityPage({ kind, name, label: labelOf(name), list }));
    }
  }

  const bySource = {};
  for (const it of items) (bySource[it.sourceId] ??= []).push(it);
  for (const s of registry.sources) {
    const f = avatars[s.id];
    const av = f
      ? `<img class="avatar avatar-lg" src="/assets/avatars/${esc(f)}" width="48" height="48" alt="">`
      : `<span class="avatar avatar-fb avatar-lg" aria-hidden="true">${esc(s.name.trim().charAt(0).toUpperCase())}</span>`;
    write(`source/${slugify(s.name)}`, entityPage({
      kind: 'source', name: s.name, label: s.name,
      list: bySource[s.id] ?? [], extraHead: av,
    }));
  }
}
