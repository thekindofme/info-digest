import { mkdirSync, writeFileSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify } from './slug.js';
import {
  layout, renderItem, renderItemList, renderAudioPlayer, setTopicLabels, topicLabel, setAvatars, setDesigns,
  esc, fmtDisplay, fmtDayRow, fmtMonth, fmtShort, TYPE_META,
} from './render.js';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const SITE_SRC = unpacked(join(dirname(fileURLToPath(import.meta.url)), '..', 'site-src'));

function unpacked(path) {
  return path.includes('app.asar') ? path.replace('app.asar', 'app.asar.unpacked') : path;
}

/**
 * Generate the full static site into siteDir from the item store.
 * Deterministic given store contents + buildTimestamp. Returns stats.
 */
export function buildSite(registry, store, siteDir, {
  buildTimestamp = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
} = {}) {
  try {
    const reg = JSON.parse(readFileSync(join(store.dataDir, 'topics.json'), 'utf8'));
    setTopicLabels(Object.fromEntries((reg.topics ?? []).map((t) => [t.id, t.label])));
  } catch { setTopicLabels({}); }
  try {
    setAvatars(JSON.parse(readFileSync(join(store.dataDir, 'avatars', 'manifest.json'), 'utf8')));
  } catch { setAvatars({}); }
  const alternates = discoverDesigns();
  setDesigns(alternates.length
    ? [{ id: 'paper', name: 'Paper', url: '/' }, ...alternates.map((d) => ({ id: d.id, name: d.name, url: `/ui/${d.id}/` }))]
    : []);

  const items = store.allItems().filter((i) => i.status === 'summarized');
  const briefs = Object.fromEntries(store.allBriefs().map((b) => [b.date, b]));
  const dates = [...new Set(items.map((i) => i.digestDate))].sort().reverse();
  const latestDate = dates[0] ?? null;
  const buildInfo = { timestamp: buildTimestamp, totalItems: items.length };
  const ctx = { buildInfo, latestDate };

  const byDate = groupBy(items, (i) => i.digestDate);
  const write = (path, html) => {
    const dir = join(siteDir, path);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), html);
  };

  // --- Day pages + today ---
  for (const [idx, date] of dates.entries()) {
    const html = dayPage({
      date,
      items: byDate[date],
      brief: briefs[date] ?? null,
      prev: dates[idx + 1] ?? null,
      next: dates[idx - 1] ?? null,
      isLatest: idx === 0,
      ctx,
    });
    write(`d/${date}`, html);
    if (idx === 0) writeFileSync(join(siteDir, 'index.html'), html);
  }
  if (!dates.length) {
    writeFileSync(join(siteDir, 'index.html'), emptySitePage(ctx));
  }

  // --- Archive ---
  write('archive', archivePage(dates, byDate, ctx));
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  for (const month of months) {
    const mDates = dates.filter((d) => d.startsWith(month));
    write(`archive/${month}`, archivePage(mDates, byDate, ctx, { monthOnly: month }));
  }

  // --- Entities ---
  const entityKinds = [
    ['topic', 'topics', 'Topics', (i) => i.topics ?? []],
    ['person', 'people', 'People', (i) => i.people ?? []],
    ['company', 'companies', 'Companies', (i) => i.companies ?? []],
  ];
  for (const [kind, plural, title, getter] of entityKinds) {
    const map = new Map(); // name -> items
    for (const item of items) {
      for (const name of getter(item)) {
        if (!map.has(name)) map.set(name, []);
        map.get(name).push(item);
      }
    }
    write(plural, indexPage({ title, kind, entries: [...map.entries()], ctx }));
    for (const [name, entityItems] of map) {
      write(`${kind}/${slugify(name)}`, entityPage({ kind, name, items: entityItems, ctx }));
    }
  }

  // --- Sources ---
  const bySource = groupBy(items, (i) => i.sourceId);
  write('sources', sourcesPage(registry, bySource, ctx));
  for (const source of registry.sources) {
    const sItems = bySource[source.id] ?? [];
    write(`source/${slugify(source.name)}`, entityPage({
      kind: 'source', kindLabel: source.type.toUpperCase(), name: source.name, items: sItems, ctx,
    }));
  }

  // --- About, 404, search index, assets, redirects ---
  write('about', aboutPage(registry, ctx));
  writeFileSync(join(siteDir, '404.html'), layout({
    title: 'Not found — Digest', path: '/404', ...ctx,
    body: '<div class="day-header"><h1 class="day-title">Nothing here</h1></div><p class="brief empty">This page doesn’t exist — it may have rotated out of the archive.</p><p class="empty-link"><a href="/">Back to today →</a></p>',
  }));
  mkdirSync(join(siteDir, 'data'), { recursive: true });
  writeFileSync(join(siteDir, 'data', 'search.json'), JSON.stringify(searchIndex(items)));
  writeFileSync(join(siteDir, '_redirects'), '/d/latest/ / 302\n');
  mkdirSync(join(siteDir, 'audio'), { recursive: true });
  const audioSrc = join(store.dataDir, 'audio');
  if (existsSync(audioSrc)) cpSync(audioSrc, join(siteDir, 'audio'), { recursive: true });
  if (existsSync(SITE_SRC)) cpSync(SITE_SRC, join(siteDir, 'assets'), { recursive: true });
  const avatarsSrc = join(store.dataDir, 'avatars');
  if (existsSync(avatarsSrc)) cpSync(avatarsSrc, join(siteDir, 'assets', 'avatars'), { recursive: true });

  return {
    days: dates.length,
    items: items.length,
    pages: countPages(siteDir),
    latestDate,
  };
}

/** Discover alternate UI designs: src/designs/<id>/generate.js + optional assets/. */
export function discoverDesigns() {
  const designsDir = join(dirname(fileURLToPath(import.meta.url)), 'designs');
  if (!existsSync(designsDir)) return [];
  return readdirSync(designsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(designsDir, e.name, 'generate.js')))
    .map((e) => {
      let meta = {};
      try { meta = JSON.parse(readFileSync(join(designsDir, e.name, 'design.json'), 'utf8')); } catch { /* optional */ }
      return { id: e.name, name: meta.name ?? e.name, dir: join(designsDir, e.name) };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Everything an alternate design generator needs, in one plain object. */
export function designData(registry, store, { buildTimestamp } = {}) {
  const items = store.allItems().filter((i) => i.status === 'summarized');
  let topics = [];
  try { topics = JSON.parse(readFileSync(join(store.dataDir, 'topics.json'), 'utf8')).topics ?? []; } catch { /* ok */ }
  let avatars = {};
  try { avatars = JSON.parse(readFileSync(join(store.dataDir, 'avatars', 'manifest.json'), 'utf8')); } catch { /* ok */ }
  return {
    items,
    briefs: store.allBriefs(),
    registry,
    topicLabels: Object.fromEntries(topics.map((t) => [t.id, t.label])),
    avatars, // sourceId -> filename under /assets/avatars/ (root-absolute shared asset)
    buildInfo: { timestamp: buildTimestamp, totalItems: items.length },
    searchIndex: searchIndex(items),
  };
}

/**
 * Build alternate designs into <siteDir>/ui/<id>/. Each design owns its subtree.
 * A failing design is skipped, never breaks the main build.
 */
export async function buildDesigns(registry, store, siteDir, {
  buildTimestamp = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
  log = () => {},
} = {}) {
  const designs = discoverDesigns();
  const switcher = [
    { id: 'paper', name: 'Paper', url: '/' },
    ...designs.map((d) => ({ id: d.id, name: d.name, url: `/ui/${d.id}/` })),
  ];
  const data = designData(registry, store, { buildTimestamp });
  const results = [];
  for (const design of designs) {
    const outDir = join(siteDir, 'ui', design.id);
    try {
      mkdirSync(outDir, { recursive: true });
      const mod = await import(pathToFileURL(join(design.dir, 'generate.js')).href);
      await mod.generate(data, outDir, { base: `/ui/${design.id}/`, designs: switcher });
      const assets = unpacked(join(design.dir, 'assets'));
      if (existsSync(assets)) cpSync(assets, join(outDir, 'assets'), { recursive: true });
      results.push({ id: design.id, ok: true });
      log(`design ${design.id}: ok`);
    } catch (err) {
      results.push({ id: design.id, ok: false, error: String(err.message ?? err) });
      log(`design ${design.id}: ERROR ${err.message}`);
    }
  }
  return { designs: results, switcher };
}

/** Search index: last 365 days, flat, minimal fields. */
export function searchIndex(items) {
  const cutoff = items.length
    ? shiftDate([...items].sort((a, b) => b.digestDate.localeCompare(a.digestDate))[0].digestDate, -365)
    : null;
  return items
    .filter((i) => !cutoff || i.digestDate >= cutoff)
    .map((i) => ({
      id: i.id.slice(0, 8),
      date: i.digestDate,
      title: i.title,
      summary: [i.oneLiner, i.summary].filter(Boolean).join(' '),
      source: i.sourceName ?? i.sourceId,
      type: i.sourceType,
      topics: i.topics ?? [],
      people: i.people ?? [],
      companies: i.companies ?? [],
      url: i.url,
    }));
}

function dayPage({ date, items, brief, prev, next, isLatest, ctx }) {
  // Kicker prefix is recomputed by JS from the viewer's local calendar date; the
  // static build never claims TODAY (a page built at 23:59 UTC would lie by morning).
  const header = `<div class="day-header">
  <div class="day-kicker" data-date="${esc(date)}">${items.length} ITEM${items.length === 1 ? '' : 'S'}</div>
  <h1 class="day-title">${esc(fmtDisplay(date, { withYear: !isLatest && !date.startsWith(String(new Date().getUTCFullYear())) }))}</h1>
  <div class="day-nav">
    ${prev ? `<a class="icon-btn" href="/d/${prev}/" aria-label="Previous day" title="Previous day ( [ )">←</a><span class="day-nav-date">${esc(fmtShort(prev))}</span>` : ''}
    ${next ? `<span class="day-nav-date">${esc(fmtShort(next))}</span><a class="icon-btn" href="/d/${next}/" aria-label="Next day" title="Next day ( ] )">→</a>` : ''}
  </div>
</div>`;

  const briefHtml = brief?.text
    ? `<p class="brief">${esc(brief.text)}</p>${brief.audioFile ? renderAudioPlayer(date, brief.audioFile) : ''}`
    : '';

  const body = items.length
    ? `${header}${briefHtml}<hr class="rule">${renderItemList(items)}`
    : `${header}<p class="brief empty">Nothing new today. The feeds were quiet.</p>${prev ? `<p class="empty-link"><a href="/d/${prev}/">Browse yesterday →</a></p>` : ''}`;

  return layout({ title: `Digest — ${fmtShort(date)}`, path: `/d/${date}/`, body, ...ctx });
}

function emptySitePage(ctx) {
  return layout({
    title: 'Digest', path: '/', ...ctx,
    body: '<div class="day-header"><h1 class="day-title">Digest</h1></div><p class="brief empty">No digests yet. The first run will populate this page.</p>',
  });
}

function archivePage(dates, byDate, ctx, { monthOnly = null } = {}) {
  const months = groupBy(dates, (d) => d.slice(0, 7));
  const monthKeys = Object.keys(months).sort().reverse();
  const recentMonths = monthOnly ? monthKeys : monthKeys.slice(0, 3);
  const olderMonths = monthOnly ? [] : monthKeys.slice(3);

  let body = `<div class="day-header"><h1 class="day-title">${monthOnly ? esc(fmtMonth(monthOnly)) : 'Archive'}</h1></div>`;
  if (!monthOnly) {
    body += `<div class="filter-row"><a href="/topics/">Topics</a><a href="/people/">People</a><a href="/companies/">Companies</a><a href="/sources/">Sources</a></div>`;
  }
  for (const month of recentMonths) {
    body += `<div class="month-label">${esc(fmtMonth(month))}</div>`;
    for (const date of months[month]) {
      const dayItems = byDate[date];
      const topTopics = topN(dayItems.flatMap((i) => i.topics ?? []), 3).map(topicLabel);
      body += `<a class="day-row" href="/d/${date}/">
  <span class="day-row-main"><span class="day-row-date">${esc(fmtDayRow(date))}</span>${topTopics.length ? `<span class="day-row-topics">${esc(topTopics.join(' · '))}</span>` : ''}</span>
  <span class="day-row-count">${dayItems.length} items</span>
</a>`;
    }
  }
  for (const month of olderMonths) {
    const mDates = months[month];
    const count = mDates.reduce((n, d) => n + byDate[d].length, 0);
    body += `<a class="day-row month-collapsed" href="/archive/${month}/">
  <span class="day-row-date">${esc(fmtMonth(month))}</span>
  <span class="day-row-count">${mDates.length} days · ${count} items</span>
</a>`;
  }
  if (!dates.length) body += '<p class="brief empty">Nothing archived yet.</p>';
  return layout({ title: 'Archive — Digest', path: monthOnly ? `/archive/${monthOnly}/` : '/archive/', body, ...ctx });
}

function indexPage({ title, kind, entries, ctx }) {
  const sorted = entries.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  let body = `<div class="day-header"><h1 class="day-title">${esc(title)} <span class="count">· ${entries.length}</span></h1></div>`;
  body += `<button class="sort-toggle" data-mode="count">Sort: by count</button><div class="index-list">`;
  for (const [name, items] of sorted) {
    const label = kind === 'topic' ? topicLabel(name) : name;
    body += `<a class="index-row" href="/${kind}/${slugify(name)}/" data-name="${esc(label.toLowerCase())}" data-count="${items.length}">
  <span class="index-name">${esc(label)}</span><span class="index-count">${items.length}</span>
</a>`;
  }
  body += '</div>';
  if (!entries.length) body += '<p class="brief empty">Nothing here yet.</p>';
  return layout({ title: `${title} — Digest`, path: `/${kind === 'topic' ? 'topics' : kind === 'person' ? 'people' : 'companies'}/`, body, ...ctx });
}

function entityPage({ kind, kindLabel, name, items, ctx }) {
  const sorted = [...items].sort((a, b) => b.digestDate.localeCompare(a.digestDate));
  const shown = sorted.slice(0, 100);
  const firstSeen = sorted.at(-1)?.digestDate;
  const displayName = kind === 'topic' ? topicLabel(name) : name;
  let body = `<div class="day-header">
  <div class="day-kicker">${esc(kindLabel ?? kind.toUpperCase())}</div>
  <h1 class="day-title">${esc(displayName)}</h1>
  <div class="entity-meta">${items.length} item${items.length === 1 ? '' : 's'}${firstSeen ? ` · first seen ${esc(fmtShort(firstSeen))} ${firstSeen.slice(0, 4)}` : ''}</div>
</div>`;
  body += shown.length
    ? renderItemList(shown, { showDate: true, dateSeparators: true })
    : '<p class="brief empty">Nothing here yet.</p>';
  if (sorted.length > 100) {
    body += `<p class="empty-link">Showing latest 100. <a href="/?q=${encodeURIComponent(name)}">Search for older items →</a></p>`;
  }
  return layout({ title: `${name} — Digest`, path: `/${kind}/${slugify(name)}/`, body, ...ctx });
}

function sourcesPage(registry, bySource, ctx) {
  let body = `<div class="day-header"><h1 class="day-title">Sources <span class="count">· ${registry.sources.length}</span></h1></div>`;
  const byType = groupBy(registry.sources, (s) => s.type);
  for (const type of Object.keys(TYPE_META)) {
    const sources = byType[type];
    if (!sources?.length) continue;
    body += `<div class="month-label"><span class="type-dot" data-type="${type}"></span>${type.toUpperCase()}</div>`;
    for (const s of sources.sort((a, b) => a.name.localeCompare(b.name))) {
      const count = bySource[s.id]?.length ?? 0;
      // Zero-count sources render as unlinked muted rows — a link to an empty page has no scent.
      body += count
        ? `<a class="index-row" href="/source/${slugify(s.name)}/"><span class="index-name">${esc(s.name)}</span><span class="index-count">${count}</span></a>`
        : `<div class="index-row muted"><span class="index-name">${esc(s.name)}</span><span class="index-count">quiet</span></div>`;
    }
  }
  return layout({ title: 'Sources — Digest', path: '/sources/', body, ...ctx });
}

function aboutPage(registry, ctx) {
  const body = `<div class="day-header"><h1 class="day-title">About</h1></div>
<p class="brief">A private daily digest of ${registry.sources.length} sources and ${registry.entities.length} tracked people & companies — fetched, summarized, and rebuilt every morning by an automated pipeline. Summaries are AI-generated from transcripts and posts; always follow the link before quoting anything.</p>`;
  return layout({ title: 'About — Digest', path: '/about/', body, ...ctx });
}

const groupBy = (arr, fn) => {
  const out = {};
  for (const x of arr) (out[fn(x)] ??= []).push(x);
  return out;
};

function topN(strings, n) {
  const counts = {};
  for (const s of strings) counts[s] = (counts[s] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n).map(([s]) => s);
}

function shiftDate(ymd, days) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function countPages(siteDir) {
  let n = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name));
      else if (e.name === 'index.html') n++;
    }
  };
  walk(siteDir);
  return n;
}
