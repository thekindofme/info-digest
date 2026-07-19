import { slugify } from './slug.js';

export const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Topic display labels (id -> human label) from data/topics.json; set by build. */
let TOPIC_LABELS = {};
export function setTopicLabels(map) { TOPIC_LABELS = map; }
export const topicLabel = (id) => TOPIC_LABELS[id] ?? String(id).replace(/-/g, ' ');

/** Source avatars (sourceId -> filename under /assets/avatars/); set by build. */
let AVATARS = {};
export function setAvatars(map) { AVATARS = map; }

/** Available UI designs [{id, name, url}]; set by build. Current design is 'paper'. */
let DESIGNS = [];
export function setDesigns(list) { DESIGNS = list; }

export const TYPE_META = {
  youtube: { label: 'VIDEO', verb: 'Watch on YouTube' },
  podcast: { label: 'POD', verb: 'Listen' },
  blog: { label: 'BLOG', verb: 'Read' },
  x: { label: 'X', verb: 'Open on X' },
  talk: { label: 'TALK', verb: 'Watch talk' },
};

export function fmtDuration(sec) {
  if (!sec) return null;
  if (sec < 60) return `${Math.round(sec)}s`;
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const utc = (ymd) => new Date(`${ymd}T12:00:00Z`);
export const fmtShort = (ymd) => { const d = utc(ymd); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
export const fmtDayRow = (ymd) => { const d = utc(ymd); return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
export const fmtDisplay = (ymd, { withYear = false } = {}) => {
  const d = utc(ymd);
  return `${DAYS_FULL[d.getUTCDay()]}, ${MONTHS_FULL[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ''}`;
};
export const fmtMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS_FULL[m - 1].toUpperCase()} ${y}`;
};

/** Page shell. `path` is site-absolute like "/d/2026-07-11/". */
export function layout({ title, path, body, buildInfo, latestDate }) {
  const onArchive = /^\/(archive|topics?|people|person|compan|sources?)/.test(path);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#FAF8F5">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#131215">
<script>(function(){try{var t=localStorage.theme;if(t==='dark'||t==='light')document.documentElement.dataset.theme=t;}catch(e){}document.documentElement.classList.add('js');})();</script>
<link rel="preload" href="/assets/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text y="13" font-size="13">📰</text></svg>')}">
</head>
<body data-latest="${esc(latestDate ?? '')}">
<header class="site-header">
  <nav class="col">
    <a class="wordmark" href="/">Digest</a>
    <div class="nav-actions">
      <button class="icon-btn" id="search-btn" aria-label="Search" title="Search ( / )">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      </button>
      <a class="nav-link${onArchive ? ' active' : ''}" href="/archive/">Archive</a>
      <button class="icon-btn" id="theme-btn" aria-label="Switch theme" title="Theme ( t )">
        <svg class="icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/></svg>
        <svg class="icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>
        <span class="auto-dot" aria-hidden="true"></span>
      </button>
    </div>
  </nav>
</header>
<main class="col">
${body}
</main>
<footer class="col site-footer">Rebuilt ${esc(buildInfo.timestamp)} · ${buildInfo.totalItems} items · <a href="/about/">About</a>${DESIGNS.length > 1 ? `<span class="ui-switch">UI: ${DESIGNS.map((d) => d.id === 'paper' ? `<strong>${esc(d.name)}</strong>` : `<a href="${esc(d.url)}">${esc(d.name)}</a>`).join(' · ')}</span>` : ''}</footer>
<div id="search-overlay" hidden>
  <div class="search-scrim"></div>
  <div class="search-panel" role="dialog" aria-modal="true" aria-label="Search digest">
    <div class="search-head">
      <input id="search-input" type="search" placeholder="Search titles, summaries, people, companies…" autocapitalize="off" autocomplete="off" aria-label="Search query">
      <button id="search-close" aria-label="Close search">Cancel</button>
    </div>
    <div id="search-results" role="listbox" aria-label="Search results"></div>
  </div>
</div>
<script src="/assets/app.js" defer></script>
</body>
</html>
`;
}

/** One item <article>. showDate: include date in the meta row (entity/search pages). */
export function renderItem(item, { showDate = false } = {}) {
  const t = TYPE_META[item.sourceType] ?? TYPE_META.blog;
  const dur = fmtDuration(item.durationSec);
  const metaBits = [
    `<span class="src">${esc(item.sourceName ?? item.sourceId)}</span>`,
    showDate && item.digestDate ? `<span>${esc(fmtShort(item.digestDate))}</span>` : null,
    dur ? `<span>${esc(dur)}</span>` : null,
  ].filter(Boolean).join('<span class="dot" aria-hidden="true">·</span>');

  const preview = esc(item.oneLiner ?? firstSentences(item.summary ?? item.description ?? '', 160));
  const chips = [
    ...(item.topics ?? []).map((x) => chip('topic', x, '#', topicLabel(x))),
    ...(item.people ?? []).map((x) => chip('person', x, '@')),
    ...(item.companies ?? []).map((x) => chip('company', x, '')),
  ].join('');

  const anchor = `i-${item.id.slice(0, 8)}`;
  const avatarFile = AVATARS[item.sourceId];
  const initial = (item.sourceName ?? '?').trim().charAt(0).toUpperCase();
  const avatar = avatarFile
    ? `<img class="avatar" src="/assets/avatars/${esc(avatarFile)}" alt="" width="28" height="28" loading="lazy">`
    : `<span class="avatar avatar-fallback" data-type="${esc(item.sourceType)}" aria-hidden="true">${esc(initial)}</span>`;
  return `<article class="item unread" id="${anchor}" data-id="${esc(item.id)}" data-type="${esc(item.sourceType)}">
<button class="favorite-btn" aria-label="Add to favorites" aria-pressed="false" title="Add to favorites">☆</button>
<button class="item-head" aria-expanded="false" aria-controls="${anchor}-body">
  ${avatar}
  <div class="item-head-main">
    <div class="meta"><span class="badge badge-${esc(item.sourceType)}">${t.label}</span>${metaBits}</div>
    <h2 class="item-title">${esc(item.title)}</h2>
    ${preview ? `<p class="item-preview">${preview}</p>` : ''}
  </div>
</button>
<div class="item-body-wrap" id="${anchor}-body">
  <div class="item-body">
    ${item.summary ? `<p class="item-summary">${esc(item.summary)}</p>` : ''}
    ${(item.keyPoints ?? []).length ? `<ul class="key-points">${item.keyPoints.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}
    ${item.whyItMatters ? `<div class="why"><span class="why-label">Why it matters</span><p>${esc(item.whyItMatters)}</p></div>` : ''}
    ${chips ? `<div class="chips">${chips}</div>` : ''}
    <div class="actions">
      <a class="btn-primary" href="${esc(item.url)}" target="_blank" rel="noopener">${t.verb} ↗</a>
      <button class="btn-copy" data-anchor="${anchor}">Copy link</button>
    </div>
  </div>
</div>
</article>`;
}

function chip(kind, name, glyph, label = name) {
  return `<a class="chip" href="/${kind}/${slugify(name)}/">${glyph ? `<span class="chip-glyph">${glyph}</span>` : ''}${esc(label)}</a>`;
}

export function firstSentences(text, maxLen) {
  const s = String(text).trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return stop > maxLen * 0.4 ? cut.slice(0, stop + 1) : cut.replace(/\s+\S*$/, '') + '…';
}

/** Item list with optional per-day date separators. */
export function renderItemList(items, { showDate = false, dateSeparators = false } = {}) {
  let out = '<div class="item-list">';
  let lastDate = null;
  for (const item of items) {
    if (dateSeparators && item.digestDate !== lastDate) {
      out += `<div class="date-sep">${esc(fmtShort(item.digestDate).toUpperCase())}</div>`;
      lastDate = item.digestDate;
    }
    out += renderItem(item, { showDate });
  }
  return out + '</div>';
}

export function renderAudioPlayer(date, audioFile) {
  return `<div class="player" data-audio="/audio/${esc(audioFile)}" data-title="Digest — ${esc(fmtShort(date))}">
  <button class="play-btn" aria-label="Play morning briefing">
    <svg class="icon-play" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>
    <svg class="icon-pause" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>
  </button>
  <div class="player-mid">
    <div class="player-row1"><span class="player-title">Morning briefing</span><span class="player-time">0:00 / –:––</span></div>
    <div class="player-track" role="slider" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><div class="player-progress"></div></div>
  </div>
  <button class="rate-btn" aria-label="Playback speed">1×</button>
  <noscript><audio controls src="/audio/${esc(audioFile)}"></audio></noscript>
</div>`;
}
