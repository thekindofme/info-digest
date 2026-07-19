/**
 * TAPE — wire-feed console UI for info-digest.
 * One row per item, monospace everything, preview pane, type-to-filter,
 * triage keyboard model. See docs/designs/tape.md.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slugify } from '../../slug.js';

const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const TYPE_CODE = { youtube: 'VID', podcast: 'POD', blog: 'BLG', x: 'TWT', talk: 'TLK' };
const TYPE_CLS = { youtube: 'vid', podcast: 'pod', blog: 'blg', x: 'twt', talk: 'tlk' };
const TYPES = ['youtube', 'podcast', 'blog', 'x', 'talk'];

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const attr = esc; // same escaping is safe in double-quoted attributes

function weekday(ymd) { return WD[new Date(`${ymd}T12:00:00Z`).getUTCDay()]; }

function fmtDur(sec) {
  if (!sec) return '—';
  const m = Math.round(sec / 60);
  if (m < 60) return `${Math.max(m, 1)}m`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
}

function fmtAge(publishedIso, refMs) {
  if (!publishedIso) return '—';
  const t = Date.parse(publishedIso);
  if (Number.isNaN(t)) return '—';
  const min = Math.max(0, Math.round((refMs - t) / 60000));
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

/** Reference clock: buildInfo.timestamp, else latest fetched/published instant in the data. */
function refClock(data) {
  const ts = String(data.buildInfo?.timestamp ?? '');
  const parsed = Date.parse(ts.replace(' UTC', 'Z').replace(' ', 'T'));
  if (!Number.isNaN(parsed)) return parsed;
  let max = 0;
  for (const i of data.items) {
    for (const t of [i.fetchedAt, i.published]) {
      const v = t ? Date.parse(t) : NaN;
      if (!Number.isNaN(v) && v > max) max = v;
    }
  }
  return max || Date.parse('2026-01-01T00:00:00Z');
}

function topicLabelOf(topicLabels, id) {
  return topicLabels[id] ?? String(id).replace(/-/g, ' ');
}

/* ---------------- item row + detail ---------------- */

function entityData(items, topicLabels, item) {
  // "id\tlabel" entries joined by "|" — the client prefix-matches both halves.
  const t = (item.topics ?? []).map((id) => `${id}\t${topicLabelOf(topicLabels, id).toLowerCase()}`).join('|');
  const p = (item.people ?? []).map((n) => `${slugify(n)}\t${n.toLowerCase()}`).join('|');
  const c = (item.companies ?? []).map((n) => `${slugify(n)}\t${n.toLowerCase()}`).join('|');
  return { t, p, c };
}

function renderItem(item, { rel, refMs, topicLabels, avatars }) {
  const id8 = item.id.slice(0, 8);
  const code = TYPE_CODE[item.sourceType] ?? '???';
  const cls = TYPE_CLS[item.sourceType] ?? 'twt';
  const srcName = String(item.sourceName ?? item.sourceId).toLowerCase();
  const srcSlug = slugify(item.sourceName ?? item.sourceId);
  const dur = fmtDur(item.durationSec);
  const age = fmtAge(item.published, refMs);
  const ents = entityData(null, topicLabels, item);
  const pubFull = item.published ? item.published.slice(0, 16).replace('T', ' ') : item.digestDate;
  const avatarFile = avatars[item.sourceId];

  const chips = [
    ...(item.topics ?? []).map((t) =>
      `<a class="chip" data-tok="t:${attr(t)}" href="${rel}archive/?topic=${encodeURIComponent(t)}">#${esc(topicLabelOf(topicLabels, t).toLowerCase())}</a>`),
    ...(item.people ?? []).map((p) =>
      `<a class="chip" data-tok="p:${attr(slugify(p))}" href="${rel}archive/?person=${encodeURIComponent(slugify(p))}">@${esc(p.toLowerCase())}</a>`),
    ...(item.companies ?? []).map((c) =>
      `<a class="chip" data-tok="c:${attr(slugify(c))}" href="${rel}archive/?company=${encodeURIComponent(slugify(c))}">+${esc(c.toLowerCase())}</a>`),
  ].join('');

  const kp = (item.keyPoints ?? []).length
    ? `<ul class="d-kp">${item.keyPoints.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : '';

  return `<article class="it" id="${attr(id8)}" data-id="${attr(id8)}" data-date="${attr(item.digestDate)}" data-ty="${attr(`${cls} ${item.sourceType}`)}" data-src="${attr(`${srcSlug}\t${srcName}`)}" data-t="${attr(ents.t)}" data-p="${attr(ents.p)}" data-c="${attr(ents.c)}" data-url="${attr(item.url)}" data-pub="${attr(item.published ?? '')}" data-dur="${item.durationSec ?? 0}">
<div class="row" tabindex="-1">
<span class="c-st">·</span><span class="c-ty ty-${cls}">${code}</span><span class="c-src">${esc(srcName)}</span><span class="c-tt"><b>${esc(item.title)}</b><span class="ol"> — ${esc(item.oneLiner ?? '')}</span></span><span class="c-dur">${dur}</span><span class="c-age">${age}</span>
</div>
<div class="det">
<div class="d-meta">${avatarFile ? `<img class="d-av" src="/assets/avatars/${attr(avatarFile)}" alt="" loading="lazy" width="20" height="20">` : ''}<a class="d-srclnk" data-tok="s:${attr(srcSlug)}" href="${rel}archive/?source=${encodeURIComponent(srcSlug)}">${esc(srcName)}</a> · <span class="ty-${cls} d-tycode">${code}</span> · ${dur} · ${esc(pubFull)}</div>
<h2 class="d-title"><a href="${attr(item.url)}" target="_blank" rel="noopener">${esc(item.title)} <span class="up">↗</span></a></h2>
${item.oneLiner ? `<p class="d-ol">${esc(item.oneLiner)}</p>` : ''}
${item.whyItMatters ? `<div class="d-why">${esc(item.whyItMatters)}</div>` : ''}
${item.summary ? `<p class="d-sum">${esc(item.summary)}</p>` : ''}
${kp}
${chips ? `<div class="d-chips">${chips}</div>` : ''}
<div class="d-act"><a class="act" href="${attr(item.url)}" target="_blank" rel="noopener">OPEN ↗</a><button class="act act-done" type="button">✓ DONE</button><button class="act act-star" type="button">★ STAR</button></div>
</div>
</article>`;
}

/* ---------------- shared shell ---------------- */

function shell({ rel, title, page, date, dates, body, ctx, deck, count }) {
  const switcher = ctx.designs.map((d) => {
    const cur = d.id === 'tape';
    return `<a class="ui-opt${cur ? ' cur' : ''}" href="${attr(d.url)}">${cur ? '▸ ' : '&nbsp;&nbsp;'}${esc(d.name.toLowerCase())}</a>`;
  }).join('');

  return `<!doctype html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${esc(title)}</title>
<script>(function(){try{var t=localStorage.getItem('tape:theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}var c=document.documentElement.classList;c.remove('no-js');c.add('js');})();</script>
<link rel="preload" href="${rel}assets/fonts/jetbrains-mono-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${rel}assets/tape.css">
</head>
<body data-page="${attr(page)}"${date ? ` data-date="${attr(date)}"` : ''} data-dates="${attr(dates.join(','))}" data-rel="${attr(rel)}">
${body}
<div class="help-back" id="helpback" hidden></div>
<div class="help" id="help" role="dialog" aria-label="Keyboard help" hidden>
<div class="help-h">KEYMAP</div>
<table class="help-t">
<tr><td>j / ↓ · k / ↑</td><td>next / prev row</td><td>J / K</td><td>jump 10</td></tr>
<tr><td>g g · G</td><td>first / last</td><td>o / Enter</td><td>open source ↗</td></tr>
<tr><td>x</td><td>done + advance</td><td>s</td><td>toggle ★</td></tr>
<tr><td>u</td><td>undo last x/s</td><td>z</td><td>hide/show done</td></tr>
<tr><td>1–5 · 0</td><td>type filters · clear</td><td>/</td><td>focus filter</td></tr>
<tr><td>S</td><td>cycle sort</td><td>Esc</td><td>clear → blur → deselect</td></tr>
<tr><td>[ · ] · t</td><td>prev / next / today</td><td>a</td><td>archive</td></tr>
<tr><td>b · B</td><td>briefing audio · text</td><td>\\</td><td>theme</td></tr>
<tr><td>?</td><td>this overlay</td><td></td><td></td></tr>
</table>
<div class="help-f">filter tokens: t: topic · p: person · c: company · s: source · type: · is:done|star|unread${page === 'archive' ? ' · from: · to:' : ''}</div>
<div class="help-f">★/✓ are stored per-device · no sync</div>
<div class="help-f help-ui">ui: ${ctx.designs.map((d) => `<a href="${attr(d.url)}">${d.id === 'tape' ? '▸' : ''}${esc(d.id)}</a>`).join(' ')}</div>
</div>
<footer class="sb">
<span class="sb-left" id="sbleft">${esc(count)}</span>
<span class="sb-right">
<button class="sb-btn" id="themebtn" type="button" title="theme ( \\ )">◐</button>
<button class="sb-btn" id="helpbtn" type="button">? help</button>
<details class="ui-sw" id="uisw"><summary>ui:tape ▾</summary><div class="ui-list">${switcher}</div></details>
</span>
</footer>
<script src="${rel}assets/tape.js" defer></script>
</body>
</html>`;
}

/* ---------------- day page ---------------- */

function dayPage({ date, items, brief, prev, next, dates, rel, refMs, topicLabels, avatars, ctx, isToday }) {
  const wd = weekday(date);
  const audio = brief?.audioFile ? `/audio/${brief.audioFile}` : null;

  const pager = `<nav class="pager" aria-label="Day">
${prev ? `<a class="pg" id="prevday" href="${rel}d/${attr(prev)}/">◀</a>` : '<span class="pg off">◀</span>'}
<span class="pg-date">${wd} <span class="yr">${date.slice(0, 5)}</span>${date.slice(5)}</span>
${next ? `<a class="pg" id="nextday" href="${next === dates[0] ? rel || './' : `${rel}d/${next}/`}">▶</a>` : '<span class="pg off">▶</span>'}
</nav>`;

  const deck = audio
    ? `<div class="deck" id="deck"><button class="deck-btn" id="deckbtn" type="button" aria-label="Play briefing">▶</button><span class="deck-lbl">BRIEF</span> <span class="deck-time" id="decktime">0:00/–:––</span><span class="deck-bar"><span class="deck-fill" id="deckfill"></span></span><audio id="briefaudio" preload="none" src="${attr(audio)}"></audio></div>`
    : `<div class="deck off"><span class="deck-lbl">BRIEF —</span></div>`;

  const typeChips = TYPES.map((t, i) =>
    `<button class="tychip ty-${TYPE_CLS[t]}" type="button" data-ty="${TYPE_CLS[t]}" aria-pressed="true" title="${t} ( ${i + 1} )">${TYPE_CODE[t]}</button>`).join('');

  const briefRow = brief?.text
    ? `<div class="brief" id="briefrow"><button class="brief-tg" id="brieftg" type="button" aria-expanded="false"><span class="brief-lbl">BRIEF</span> <span class="brief-car">▸</span></button><span class="brief-txt" id="brieftxt">${esc(brief.text)}</span></div>`
    : '';

  const rows = items.map((i) => renderItem(i, { rel, refMs, topicLabels, avatars })).join('\n');

  const body = `<header class="hd">
<a class="wordmark" href="${rel || './'}">TAPE</a>
${pager}
${deck}
<span class="hd-count" id="hdcount">${items.length} NEW</span>
<a class="hd-link" href="${rel}archive/">ARCHIVE</a>
</header>
<div class="fbar">
<label class="fslash" for="filter">/</label>
<input id="filter" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="filter… (t: p: c: s: type: is:)" aria-label="Filter items">
<span class="fcount" id="fcount"></span>
<div class="types" id="types">${typeChips}</div>
</div>
${briefRow}
<main class="main">
<section class="list" id="list">
<div class="cols"><span class="c-st">ST</span><span class="c-ty">TYP</span><span class="c-src">SOURCE</span><span class="c-tt">TITLE</span><span class="c-dur">DUR</span><span class="c-age">AGE</span></div>
<div class="rows" id="rows">
${rows}
</div>
<div class="empty" id="listempty" hidden></div>
</section>
<aside class="pane" id="pane" aria-label="Preview">
<div class="pane-empty">j/k select · o open · x done · s star · ? help</div>
</aside>
</main>`;

  return shell({
    rel, page: 'day', date, dates, ctx, body,
    title: `TAPE — ${date}`,
    count: `${items.length} items`,
  });
}

/* ---------------- archive page ---------------- */

function archivePage({ dates, rel, ctx, topicLabels = {} }) {
  const typeChips = TYPES.map((t, i) =>
    `<button class="tychip ty-${TYPE_CLS[t]}" type="button" data-ty="${TYPE_CLS[t]}" aria-pressed="true" title="${t} ( ${i + 1} )">${TYPE_CODE[t]}</button>`).join('');

  const body = `<header class="hd">
<a class="wordmark" href="${rel || './'}">TAPE</a>
<nav class="pager"><span class="pg-date">ARCHIVE</span></nav>
<span class="hd-count" id="hdcount"></span>
<a class="hd-link" href="${rel || './'}">TODAY</a>
</header>
<div class="fbar">
<label class="fslash" for="filter">/</label>
<input id="filter" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="filter… (t: p: c: s: type: is: from: to:)" aria-label="Filter archive">
<span class="fcount" id="fcount"></span>
<div class="types" id="types">${typeChips}</div>
</div>
<main class="main">
<section class="list" id="list">
<div class="cols"><span class="c-st">ST</span><span class="c-ty">TYP</span><span class="c-src">SOURCE</span><span class="c-tt">TITLE</span><span class="c-age">DATE</span></div>
<div class="rows" id="rows"></div>
<div class="empty" id="listempty"><noscript>The archive console needs JavaScript — browse day pages instead.</noscript></div>
</section>
<aside class="pane" id="pane" aria-label="Preview">
<div class="pane-empty">type to filter · j/k select · ? help</div>
</aside>
</main>
<script type="application/json" id="topiclabels">${JSON.stringify(topicLabels).replace(/</g, '\\u003c')}</script>`;

  return shell({
    rel, page: 'archive', date: null, dates, ctx, body,
    title: 'TAPE — archive',
    count: 'loading index…',
  });
}

/* ---------------- entry point ---------------- */

export async function generate(data, outDir, ctx) {
  const { items, briefs, topicLabels, avatars } = data;
  const refMs = refClock(data);
  const briefByDate = Object.fromEntries(briefs.map((b) => [b.date, b]));
  const dates = [...new Set(items.map((i) => i.digestDate))].sort().reverse(); // newest first
  const byDate = {};
  for (const i of items) (byDate[i.digestDate] ??= []).push(i);
  for (const d of dates) {
    byDate[d].sort((a, b) => String(b.published ?? '').localeCompare(String(a.published ?? '')));
  }

  const write = (relPath, html) => {
    const dir = join(outDir, relPath);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), html);
  };

  for (const [idx, date] of dates.entries()) {
    const args = {
      date,
      items: byDate[date],
      brief: briefByDate[date] ?? null,
      prev: dates[idx + 1] ?? null,
      next: dates[idx - 1] ?? null,
      dates, refMs, topicLabels, avatars, ctx,
    };
    write(`d/${date}`, dayPage({ ...args, rel: '../../', isToday: false }));
    if (idx === 0) {
      writeFileSync(join(outDir, 'index.html'), dayPage({ ...args, rel: '', isToday: true }));
    }
  }
  if (!dates.length) {
    writeFileSync(join(outDir, 'index.html'), archivePage({ dates, rel: '', ctx, topicLabels }));
  }

  write('archive', archivePage({ dates, rel: '../', ctx, topicLabels }));
}
