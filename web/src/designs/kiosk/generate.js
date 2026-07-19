/**
 * KIOSK — the day as a designed magazine. Static generator.
 * See docs/designs/kiosk.md. Pages: today, day/<date>, archive, topic/person/company/source.
 * Item detail = client-side Dossier overlay (#i/<id>); search = overlay fetching /data/search.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slugify } from '../../slug.js';

// ---------- tiny utils ----------

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** FNV-1a hash of a string -> topic palette slot 0..7 (stable across builds). */
function slot(slug) {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 8;
}

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const MON3 = MONTHS.map((m) => m.slice(0, 3));
const DAY3 = DAYS.map((d) => d.slice(0, 3));

const dparts = (iso) => { // 'YYYY-MM-DD' -> {y,m,d,dow} in UTC, deterministic
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
};
const fmtIssue = (iso) => { const p = dparts(iso); return `${DAYS[p.dow]} · ${MONTHS[p.m - 1]} ${p.d} ${p.y}`; };
const fmtShort = (iso) => { const p = dparts(iso); return `${MON3[p.m - 1]} ${p.d}`; };
const fmtNav = (iso) => { const p = dparts(iso); return `${DAY3[p.dow]} ${MON3[p.m - 1]} ${p.d}`; };
const fmtSince = (iso) => { const p = dparts(iso); return `${MON3[p.m - 1]} ${p.y}`; };
const fmtMonth = (iso) => { const p = dparts(iso); return `${MONTHS[p.m - 1]} ${p.y}`; };

const TYPE_GLYPH = { youtube: '▶ YT', podcast: '◉ POD', blog: '¶ BLOG', x: '\u{1D54F} X', talk: '⊙ TALK' };
const TYPE_VERB = { youtube: 'OPEN ON YOUTUBE', podcast: 'OPEN EPISODE', blog: 'READ THE POST', x: 'OPEN ON X', talk: 'OPEN THE TALK' };

const fmtDur = (sec) => {
  if (!sec) return '';
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}H ${m % 60}M` : `${m} MIN`;
};

// ---------- module state (set once per generate call) ----------

let T = {}; // topicLabels
let AV = {}; // avatars
let BASE = '/ui/kiosk/';
let UI_LINKS = [];
let SUGGEST = []; // top-6 topics for the search empty state

const topicLabel = (id) => T[id] ?? id.replace(/-/g, ' ');
const topicSlot = (id) => slot(slugify(topicLabel(id))); // slot from the topic's slug (stable across builds)

// ---------- shared fragments ----------

function avatar(item, size, cls = '') {
  const file = AV[item.sourceId];
  const s = ` style="width:${size}px;height:${size}px"`;
  if (file) {
    return `<img class="av ${cls}" src="/assets/avatars/${esc(file)}" alt="" width="${size}" height="${size}" loading="lazy"${s}>`;
  }
  const initial = (item.sourceName || '?').trim().charAt(0).toUpperCase();
  const sl = item.topics?.length ? topicSlot(item.topics[0]) : 0;
  return `<span class="av av-fb t${sl} ${cls}"${s}>${esc(initial)}</span>`;
}

function metaLine(item, { date = true } = {}) {
  const bits = [esc(item.sourceName), TYPE_GLYPH[item.sourceType] ?? item.sourceType.toUpperCase()];
  const dur = fmtDur(item.durationSec);
  if (dur) bits.push(dur);
  if (date && item.digestDate) bits.push(fmtShort(item.digestDate));
  return `<span class="meta">${bits.join(' <span class="dot">·</span> ')}</span>`;
}

const cardOpen = (item, cls) =>
  `<a class="card ${cls}" href="${esc(item.url)}" data-id="${esc(item.id)}">`;

function heroCard(item) {
  const sl = item.topics?.length ? topicSlot(item.topics[0]) : 0;
  return `${cardOpen(item, `hero t${sl}`)}
  <div class="hero-head">${avatar(item, 64)}${metaLine(item)}</div>
  <h2 class="hero-title">${esc(item.title)}</h2>
  <p class="oneliner">${esc(item.oneLiner)}</p>
  ${item.whyItMatters ? `<p class="why"><span class="why-label">WHY IT MATTERS —</span> ${esc(item.whyItMatters)}</p>` : ''}
</a>`;
}

function featureCard(item) {
  const sl = item.topics?.length ? topicSlot(item.topics[0]) : 0;
  return `${cardOpen(item, `feature t${sl}`)}
  <div class="card-head">${avatar(item, 28)}${metaLine(item)}</div>
  <h3 class="feature-title">${esc(item.title)}</h3>
  <p class="oneliner">${esc(item.oneLiner)}</p>
</a>`;
}

function plateCard(item) {
  const sl = item.topics?.length ? topicSlot(item.topics[0]) : 0;
  return `${cardOpen(item, `plate t${sl}`)}
  <div class="card-head">${avatar(item, 44)}${metaLine(item)}</div>
  <h3 class="plate-title">${esc(item.title)}</h3>
  <p class="oneliner">${esc(item.oneLiner)}</p>
</a>`;
}

function briefRow(item) {
  const sl = item.topics?.length ? topicSlot(item.topics[0]) : 0;
  return `${cardOpen(item, `brief t${sl}`)}
  ${avatar(item, 28)}
  <span class="brief-body">
    <h4 class="brief-title">${esc(item.title)}</h4>
    <p class="oneliner">${esc(item.oneLiner)}</p>
    ${metaLine(item)}
  </span>
</a>`;
}

// ---------- page shell ----------

function shell({ title, root, body, heroSlot = 1, data = null, desc = '' }) {
  const a = (p) => BASE + 'assets/' + p;
  const json = data ? `<script type="application/json" id="kiosk-data">${
    JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : '';
  return `<!DOCTYPE html>
<html lang="en" data-hero="t${heroSlot}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
<script>(function(){try{var t=localStorage.kioskTheme;if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}})()</script>
<link rel="preload" href="${a('fonts/bricolage-800.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${a('fonts/instrument-400.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${a('kiosk.css')}">
<script>window.KIOSK_UI_LINKS=${JSON.stringify(UI_LINKS).replace(/</g, '\\u003c')};window.KIOSK_ROOT=${JSON.stringify(root)};window.KIOSK_SUGGEST=${JSON.stringify(SUGGEST).replace(/</g, '\\u003c')};</script>
<script src="${a('kiosk.js')}" defer></script>
</head>
<body>
${body}
${json}
</body>
</html>
`;
}

function masthead({ root, dateLine, listen = null, homeHref }) {
  return `<header class="masthead">
  <div class="mast-row">
    <a class="wordmark" href="${homeHref ?? root ?? './'}">KIOSK</a>
    <div class="mast-tools">
      <button class="icon-btn" id="btn-search" aria-label="Search" title="Search (⌘K)">⌕</button>
      <button class="icon-btn" id="btn-theme" aria-label="Toggle theme" title="Theme">◐</button>
      <button class="icon-btn" id="btn-ui" aria-label="Switch interface" title="Switch interface">◧</button>
    </div>
  </div>
  <div class="mast-sub">
    <span class="issue-date">${dateLine}</span>
    ${listen ? `<button class="listen-pill" id="listen-pill" data-audio="${esc(listen)}">▶ MORNING BRIEFING</button>` : ''}
  </div>
</header>`;
}

function footer({ root, prev, next, extra = '' }) {
  return `<footer class="footer">
  <nav class="foot-days">
    ${prev ? `<a class="foot-day" href="${root}day/${prev}/">← ${fmtNav(prev)}</a>` : '<span></span>'}
    ${next ? `<a class="foot-day" href="${root}day/${next}/">${fmtNav(next)} →</a>` : ''}
  </nav>
  <div class="foot-row">
    <a class="foot-link" href="${root}archive/">BACK ISSUES</a>
    ${extra}
    <button class="icon-btn" id="btn-theme-2" aria-label="Toggle theme">◐</button>
    <button class="icon-btn" id="btn-ui-2" aria-label="Switch interface">◧</button>
  </div>
</footer>`;
}

// per-page embedded data for the Dossier + search overlay
function pageData(items, { root, date = null, prev = null, next = null }) {
  const used = {};
  const av = {};
  for (const it of items) {
    for (const t of it.topics ?? []) used[t] = topicLabel(t);
    if (AV[it.sourceId]) av[it.sourceId] = AV[it.sourceId];
  }
  return {
    root, date, prev, next,
    topicLabels: used,
    avatars: av,
    items: items.map((it) => ({
      id: it.id, sourceId: it.sourceId, sourceName: it.sourceName, sourceType: it.sourceType,
      title: it.title, url: it.url, durationSec: it.durationSec ?? null, date: it.digestDate,
      oneLiner: it.oneLiner, summary: it.summary, keyPoints: it.keyPoints ?? [],
      whyItMatters: it.whyItMatters ?? '', topics: it.topics ?? [], people: it.people ?? [], companies: it.companies ?? [],
    })),
  };
}

// ---------- day / today page ----------

function sectionize(rest) {
  const by = new Map();
  for (const it of rest) {
    const t = it.topics?.[0] ?? 'misc';
    if (!by.has(t)) by.set(t, []);
    by.get(t).push(it);
  }
  return [...by.entries()]
    .sort((a, b) => b[1].length - a[1].length || topicLabel(a[0]).localeCompare(topicLabel(b[0])))
    .map(([topic, items]) => ({ topic, items }));
}

function dayPage({ date, items, brief, prev, next, root, isToday }) {
  const heroItem = items[0] ?? null;
  const heroSlot = heroItem?.topics?.length ? topicSlot(heroItem.topics[0]) : 0;
  const nSources = new Set(items.map((i) => i.sourceId)).size;
  const dateLine = `${fmtIssue(date)} · ${items.length} ${items.length === 1 ? 'STORY' : 'STORIES'} · ${nSources} ${nSources === 1 ? 'SOURCE' : 'SOURCES'}`;
  const listen = brief?.audioFile ? `/audio/${brief.audioFile}` : null;

  const features = items.slice(1, 5);
  const sections = sectionize(items.slice(5));

  let cover;
  if (!heroItem) {
    cover = `<section class="quiet t0">
  <h2 class="quiet-title">A QUIET DAY.</h2>
  <p class="oneliner">Nothing new from your sources. The archive is one tap away.</p>
  <a class="foot-link" href="${root}archive/">BACK ISSUES</a>
</section>`;
  } else {
    cover = `<section class="cover">
  ${heroCard(heroItem)}
  ${features.length ? `<div class="feature-rail">${features.map(featureCard).join('\n')}</div>` : ''}
</section>`;
  }

  const letter = brief?.text ? `<section class="letter t${heroSlot}">
  ${brief.text.trim().split(/\n{2,}/).map((p, i) =>
    `<p class="letter-p${i === 0 ? ' letter-first' : ''}">${esc(p.trim())}</p>`).join('\n')}
</section>` : '';

  const strip = sections.length ? `<nav class="contents" id="contents" aria-label="Contents">
  <div class="contents-in">
  ${sections.map(({ topic, items: si }) =>
    `<a class="chip t${topicSlot(topic)}" href="#s-${esc(slugify(topicLabel(topic)))}"><span class="chip-name">${esc(topicLabel(topic)).toUpperCase()}</span> <span class="chip-n">${si.length}</span></a>`).join('\n  ')}
  </div>
</nav>` : '';

  const bands = sections.map(({ topic, items: si }) => {
    const sl = topicSlot(topic);
    const anchor = slugify(topicLabel(topic));
    const plates = si.slice(0, 2);
    const briefs = si.slice(2);
    return `<section class="band t${sl}" id="s-${esc(anchor)}" data-chip="#s-${esc(anchor)}">
  <div class="band-in">
    <h2 class="section-label"><a href="${root}topic/${esc(anchor)}/">${esc(topicLabel(topic)).toUpperCase()}</a> <span class="section-n">${si.length}</span></h2>
    <div class="plates">${plates.map(plateCard).join('\n')}</div>
    ${briefs.length ? `<div class="briefs">${briefs.map(briefRow).join('\n')}</div>` : ''}
  </div>
</section>`;
  }).join('\n');

  const body = `${masthead({ root, dateLine, listen, homeHref: isToday ? null : root })}
<main>
${letter}
${strip}
${cover}
${bands}
</main>
${footer({ root, prev, next })}`;

  return shell({
    title: isToday ? 'KIOSK — today' : `KIOSK — ${fmtIssue(date).toLowerCase()}`,
    desc: heroItem ? heroItem.oneLiner : 'Daily digest',
    root, body, heroSlot,
    data: pageData(items, { root, date, prev, next }),
  });
}

// ---------- archive ----------

function archivePage({ dates, byDate, root }) {
  const months = new Map();
  for (const d of dates) {
    const key = d.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(d);
  }
  const tiles = [...months.entries()].map(([, ds]) => `
<h2 class="month-label">${fmtMonth(ds[0] + '')}</h2>
<div class="wall">
${ds.map((d) => {
    const items = byDate[d];
    const hero = items[0];
    const sl = hero?.topics?.length ? topicSlot(hero.topics[0]) : 0;
    const srcs = [];
    const seen = new Set();
    for (const it of items) {
      if (!seen.has(it.sourceId)) { seen.add(it.sourceId); srcs.push(it); }
      if (srcs.length === 5) break;
    }
    return `<a class="mini t${sl}" href="${root}day/${d}/">
  <span class="meta">${fmtShort(d)} · ${dparts(d).y}</span>
  <span class="mini-title">${esc(hero?.title ?? 'No items')}</span>
  <span class="mini-foot"><span class="meta">${items.length} ${items.length === 1 ? 'STORY' : 'STORIES'}</span>
  <span class="mini-avs">${srcs.map((s) => avatar(s, 20)).join('')}</span></span>
</a>`;
  }).join('\n')}
</div>`).join('\n');

  const body = `${masthead({ root, dateLine: 'BACK ISSUES', homeHref: root })}
<main class="archive">
${tiles}
</main>
${footer({ root, prev: null, next: null })}`;
  return shell({ title: 'KIOSK — back issues', root, body, heroSlot: 0 });
}

// ---------- entity pages (topic / person / company / source) ----------

function entityPage({ kind, name, slugName, items, root, sourceMeta = null }) {
  const sl = kind === 'topic' ? topicSlot(slugName) : slot(slugify(name));
  const capped = items.slice(0, 200);
  const since = items.length ? items[items.length - 1].digestDate : null;
  const statBits = [];
  if (kind === 'source' && sourceMeta) statBits.push(sourceMeta.type.toUpperCase());
  else statBits.push(kind.toUpperCase());
  statBits.push(`${items.length} ${items.length === 1 ? 'ITEM' : 'ITEMS'}`);
  if (since) statBits.push(`SINCE ${fmtSince(since)}`);

  let identity;
  if (kind === 'source' && sourceMeta) {
    const fake = { sourceId: sourceMeta.id, sourceName: name, topics: [] };
    identity = `<div class="id-in id-source">${avatar(fake, 96)}<div>
  <h1 class="id-name">${esc(name)}</h1>
  <span class="meta">${statBits.join(' · ')}</span></div></div>`;
  } else if (kind === 'topic') {
    identity = `<div class="id-in"><h1 class="id-label">${esc(name).toUpperCase()}</h1>
  <span class="meta">${statBits.join(' · ')}</span></div>`;
  } else {
    identity = `<div class="id-in"><h1 class="id-name">${esc(name)}</h1>
  <span class="meta">${statBits.join(' · ')}</span></div>`;
  }

  const byDate = new Map();
  for (const it of capped) {
    if (!byDate.has(it.digestDate)) byDate.set(it.digestDate, []);
    byDate.get(it.digestDate).push(it);
  }
  const groups = [...byDate.entries()].map(([d, di]) => `
<section class="date-group">
  <h2 class="meta date-label"><a href="${root}day/${d}/">${fmtIssue(d)}</a></h2>
  <div class="plates">${di.slice(0, 1).map(plateCard).join('')}</div>
  ${di.length > 1 ? `<div class="briefs">${di.slice(1).map(briefRow).join('\n')}</div>` : ''}
</section>`).join('\n');

  const body = `${masthead({ root, dateLine: statBits.join(' · '), homeHref: root })}
<header class="identity t${sl}">${identity}</header>
<main class="entity">
${items.length === 0 ? '<p class="oneliner empty-note">No coverage yet.</p>' : groups}
${items.length > 200 ? '<p class="meta cap-note">OLDER ITEMS VIA SEARCH.</p>' : ''}
</main>
${footer({ root, prev: null, next: null })}`;

  return shell({
    title: `KIOSK — ${name}`, root, body, heroSlot: sl,
    data: pageData(capped, { root }),
  });
}

// ---------- main ----------

export async function generate(data, outDir, ctx) {
  const { items, briefs, registry, topicLabels, avatars, searchIndex } = data;
  T = topicLabels ?? {};
  AV = avatars ?? {};
  BASE = ctx.base ?? '/ui/kiosk/';
  UI_LINKS = (ctx.designs ?? []).map((d) => ({ name: d.name, href: d.url, current: d.id === 'kiosk' }));

  { // top-6 topics for search empty state (baked into every page's inline config)
    const counts = {};
    for (const it of items) for (const t of it.topics ?? []) counts[t] = (counts[t] || 0) + 1;
    SUGGEST = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([tid]) => ({ label: topicLabel(tid), slug: slugify(topicLabel(tid)) }));
  }

  const briefByDate = Object.fromEntries((briefs ?? []).map((b) => [b.date, b]));
  const dates = [...new Set(items.map((i) => i.digestDate))].sort().reverse();
  const byDate = {};
  for (const it of items) (byDate[it.digestDate] ??= []).push(it);

  const write = (rel, html) => {
    const dir = join(outDir, rel);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), html);
  };

  // day pages + today
  for (const [idx, date] of dates.entries()) {
    const args = {
      date, items: byDate[date], brief: briefByDate[date] ?? null,
      prev: dates[idx + 1] ?? null, next: dates[idx - 1] ?? null,
    };
    write(`day/${date}`, dayPage({ ...args, root: '../../', isToday: false }));
    if (idx === 0) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, 'index.html'), dayPage({ ...args, root: '', isToday: true }));
    }
  }
  if (dates.length === 0) {
    mkdirSync(outDir, { recursive: true });
    const today = (briefs?.[0]?.date) ?? '1970-01-01';
    writeFileSync(join(outDir, 'index.html'), dayPage({
      date: today, items: [], brief: briefs?.[0] ?? null, prev: null, next: null, root: '', isToday: true,
    }));
  }

  // archive
  write('archive', archivePage({ dates, byDate, root: '../' }));

  // topic pages — every topic id seen on any item
  const topicIds = [...new Set(items.flatMap((i) => i.topics ?? []))];
  for (const tid of topicIds) {
    const slugName = slugify(topicLabel(tid));
    write(`topic/${slugName}`, entityPage({
      kind: 'topic', name: topicLabel(tid), slugName: tid,
      items: items.filter((i) => (i.topics ?? []).includes(tid)), root: '../../',
    }));
  }

  // person / company pages
  for (const [kind, field] of [['person', 'people'], ['company', 'companies']]) {
    const names = [...new Set(items.flatMap((i) => i[field] ?? []))];
    for (const name of names) {
      write(`${kind}/${slugify(name)}`, entityPage({
        kind, name, slugName: slugify(name),
        items: items.filter((i) => (i[field] ?? []).includes(name)), root: '../../',
      }));
    }
  }

  // source pages
  const srcById = Object.fromEntries((registry?.sources ?? []).map((s) => [s.id, s]));
  const sourceIds = [...new Set(items.map((i) => i.sourceId))];
  for (const sid of sourceIds) {
    const meta = srcById[sid] ?? { id: sid, type: items.find((i) => i.sourceId === sid)?.sourceType ?? 'blog' };
    const name = items.find((i) => i.sourceId === sid)?.sourceName ?? sid;
    write(`source/${slugify(name)}`, entityPage({
      kind: 'source', name, slugName: slugify(name), sourceMeta: meta,
      items: items.filter((i) => i.sourceId === sid), root: '../../',
    }));
  }

}
