/* Digest client enhancement: expansion, theme, search, audio, keyboard. No deps. */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  if (window !== window.top) document.documentElement.classList.add('desktop-embed');

  /* ---------- Theme: system → light → dark → system ---------- */
  const mql = matchMedia('(prefers-color-scheme: dark)');
  function themeState() { return localStorage.theme === 'dark' ? 'dark' : localStorage.theme === 'light' ? 'light' : 'system'; }
  function applyTheme() {
    const st = themeState();
    const html = document.documentElement;
    if (st === 'system') delete html.dataset.theme; else html.dataset.theme = st;
    const dark = st === 'dark' || (st === 'system' && mql.matches);
    html.classList.toggle('dark-active', dark);
    html.classList.toggle('theme-system', st === 'system');
    const btn = $('#theme-btn');
    const next = st === 'system' ? 'light' : st === 'light' ? 'dark' : 'system';
    if (btn) btn.setAttribute('aria-label', `Theme: ${st}. Switch to ${next} theme`);
  }
  function cycleTheme() {
    const st = themeState();
    if (st === 'system') localStorage.theme = 'light';
    else if (st === 'light') localStorage.theme = 'dark';
    else localStorage.removeItem('theme');
    applyTheme();
  }
  applyTheme();
  mql.addEventListener('change', applyTheme);
  $('#theme-btn')?.addEventListener('click', cycleTheme);

  /* ---------- Relative day label (viewer's LOCAL calendar date, not elapsed time) ---------- */
  const kicker = $('.day-kicker[data-date]');
  if (kicker) {
    const [y, m, d] = kicker.dataset.date.split('-').map(Number);
    const digestMidnight = new Date(y, m - 1, d); // local midnight of digest date
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((todayMidnight - digestMidnight) / 864e5);
    const rel = days <= 0 ? 'TODAY' : days === 1 ? 'YESTERDAY' : `${days} DAYS AGO`;
    kicker.textContent = `${rel} · ${kicker.textContent.replace(/^(LATEST|TODAY|YESTERDAY|\d+ DAYS AGO)\s*·\s*/, '')}`;
  }

  /* ---------- Item expansion ---------- */
  function setOpen(item, open) {
    item.classList.toggle('open', open);
    $('.item-head', item)?.setAttribute('aria-expanded', String(open));
    const wrap = $('.item-body-wrap', item);
    if (wrap) wrap.inert = !open; // collapsed bodies leave tab order + AX tree
  }
  let readIds = new Set();
  let favoriteIds = new Set();
  let readFilter = 'all';
  function applyReadState() {
    $$('.item[data-id]').forEach((item) => {
      const read = readIds.has(item.dataset.id);
      item.classList.toggle('read', read);
      item.classList.toggle('unread', !read);
      const favorite = favoriteIds.has(item.dataset.id);
      item.classList.toggle('favorite', favorite);
      item.hidden = readFilter === 'read' ? !read : readFilter === 'unread' ? read : readFilter === 'favorite' ? !favorite : false;
      const button = $('.favorite-btn', item);
      if (button) { button.textContent = favorite ? '★' : '☆'; button.setAttribute('aria-pressed', String(favorite)); button.setAttribute('aria-label', favorite ? 'Remove from favorites' : 'Add to favorites'); button.title = button.getAttribute('aria-label'); }
    });
    $$('.result-row[data-id]').forEach((row) => {
      const read = readIds.has(row.dataset.id);
      const favorite = favoriteIds.has(row.dataset.id);
      row.classList.toggle('read', read);
      row.classList.toggle('favorite', favorite);
      row.hidden = readFilter === 'read' ? !read : readFilter === 'unread' ? read : readFilter === 'favorite' ? !favorite : false;
    });
  }
  function markRead(item) {
    if (!item?.dataset.id || readIds.has(item.dataset.id)) return;
    readIds.add(item.dataset.id); applyReadState();
    window.parent?.postMessage({ type: 'digest-item-read', id: item.dataset.id }, '*');
  }
  $$('.item-body-wrap').forEach((w) => { w.inert = true; });
  document.addEventListener('click', (e) => {
    const favorite = e.target.closest('.favorite-btn');
    if (favorite) { window.parent?.postMessage({ type: 'digest-item-favorite', id: favorite.closest('.item').dataset.id }, '*'); return; }
    const visited = e.target.closest('.item[data-id] a, .result-row[data-id]');
    if (visited) markRead(visited.closest('[data-id]'));
    const head = e.target.closest('.item-head');
    if (head && !e.target.closest('a')) {
      const item = head.closest('.item');
      markRead(item);
      setOpen(item, !item.classList.contains('open'));
      return;
    }
    const copy = e.target.closest('.btn-copy');
    if (copy) {
      const url = location.origin + location.pathname + '#' + copy.dataset.anchor;
      (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => {
        copy.textContent = 'Copied';
        setTimeout(() => { copy.textContent = 'Copy link'; }, 1500);
      }).catch(() => {
        copy.textContent = 'Copy failed';
        setTimeout(() => { copy.textContent = 'Copy link'; }, 1500);
      });
    }
  });
  // Deep link: expand + scroll anchored item
  if (location.hash.startsWith('#i-')) {
    const item = $(location.hash.replace(/[^#\w-]/g, ''));
    if (item?.classList.contains('item')) {
      markRead(item);
      setOpen(item, true);
      requestAnimationFrame(() => item.scrollIntoView());
    }
  }

  /* ---------- Search ---------- */
  const overlay = $('#search-overlay');
  const input = $('#search-input');
  const resultsEl = $('#search-results');
  let index = null, indexPromise = null, selected = 0, results = [];

  const pageChrome = ['.site-header', 'main', '.site-footer'].map((s) => $(s)).filter(Boolean);
  function openSearch({ preserve = false } = {}) {
    overlay.hidden = false;
    input.value = preserve ? sessionStorage.getItem('digest.search') ?? '' : '';
    resultsEl.innerHTML = '';
    input.focus();
    pageChrome.forEach((el) => { el.inert = true; }); // modal: page behind is inert
    loadIndex()?.then?.(() => { if (input.value) render(input.value); });
  }
  function closeSearch() {
    overlay.hidden = true;
    pageChrome.forEach((el) => { el.inert = false; });
    $('#search-btn')?.focus();
  }
  $('#search-close')?.addEventListener('click', closeSearch);
  function loadIndex() {
    if (index || indexPromise) return indexPromise;
    resultsEl.innerHTML = '<div class="result-loading">Loading index…</div>';
    indexPromise = fetch('/data/search.json')
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((data) => { index = data; resultsEl.innerHTML = ''; })
      .catch(() => {
        indexPromise = null;
        resultsEl.innerHTML = '<div class="result-empty">Search is offline — index failed to load. <a href="#" id="retry-idx">Retry</a></div>';
        $('#retry-idx')?.addEventListener('click', (e) => { e.preventDefault(); loadIndex(); });
      });
    return indexPromise;
  }
  const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  function search(q) {
    const tokens = norm(q).split(/\s+/).filter(Boolean);
    if (!tokens.length || !index) return [];
    return index.filter((it) => {
      const hay = norm(`${it.title} ${it.summary} ${it.source} ${it.people.join(' ')} ${it.companies.join(' ')} ${it.topics.join(' ')}`);
      return tokens.every((t) => hay.includes(t));
    }).slice(0, 30);
  }
  function entityMatches(q) {
    if (!index) return [];
    const nq = norm(q);
    const ents = new Map();
    for (const it of index) {
      for (const [kind, names] of [['person', it.people], ['company', it.companies], ['topic', it.topics]]) {
        for (const name of names) {
          if (norm(name).includes(nq)) {
            const k = kind + ':' + name;
            ents.set(k, (ents.get(k) ?? { kind, name, n: 0 }));
            ents.get(k).n++;
          }
        }
      }
    }
    return [...ents.values()].sort((a, b) => b.n - a.n).slice(0, 3);
  }
  function slugify(name) {
    return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unnamed';
  }
  const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function render(q) {
    results = [];
    if (!q.trim()) { resultsEl.innerHTML = ''; return; }
    if (!index) return;
    const ents = entityMatches(q);
    const items = search(q);
    let html = '';
    for (const e of ents) {
      const glyph = e.kind === 'person' ? '@ ' : e.kind === 'topic' ? '# ' : '';
      results.push(`/${e.kind}/${slugify(e.name)}/`);
      html += `<a class="result-row result-entity" href="/${e.kind}/${slugify(e.name)}/"><div class="result-main"><div class="result-title">${glyph}${escHtml(e.name)}</div><div class="result-src">${e.kind} · ${e.n} items</div></div></a>`;
    }
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fmtDate = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
    let lastDate = null;
    for (const it of items) {
      if (it.date !== lastDate) { html += `<div class="result-date">${escHtml(fmtDate(it.date))}</div>`; lastDate = it.date; }
      const href = `/d/${it.date}/#i-${it.id}`;
      results.push(href);
      html += `<a class="result-row" data-id="${escHtml(it.id)}" href="${href}"><span class="badge badge-${escHtml(it.type)}"></span><div class="result-main"><div class="result-title">${escHtml(it.title)}</div><div class="result-src">${escHtml(it.source)}</div></div></a>`;
    }
    if (!html) html = `<div class="result-empty">No matches for "${escHtml(q)}"</div>`;
    resultsEl.innerHTML = html;
    applyReadState();
    selected = 0;
    updateSelection();
  }
  function updateSelection() {
    $$('.result-row', resultsEl).forEach((el, i) => el.classList.toggle('selected', i === selected));
  }
  let debounce;
  input?.addEventListener('input', () => {
    sessionStorage.setItem('digest.search', input.value);
    clearTimeout(debounce);
    debounce = setTimeout(() => render(input.value), 120);
  });
  input?.addEventListener('keydown', (e) => {
    const rows = $$('.result-row', resultsEl);
    if (e.key === 'ArrowDown') { e.preventDefault(); selected = Math.min(selected + 1, rows.length - 1); updateSelection(); rows[selected]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selected = Math.max(selected - 1, 0); updateSelection(); rows[selected]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && rows[selected]) { location.href = rows[selected].href; }
  });
  $('#search-btn')?.addEventListener('click', openSearch);
  $('.search-scrim')?.addEventListener('click', closeSearch);
  // ?q= pre-filter (from entity pages' "older items" link)
  const q = new URLSearchParams(location.search).get('q');
  if (q) { openSearch(); loadIndex().then?.(() => { input.value = q; render(q); }); }

  window.addEventListener('message', (event) => {
    if (event.data?.type === 'digest-search') openSearch({ preserve: event.data.preserve });
    if (event.data?.type === 'digest-history') history[event.data.direction === 'forward' ? 'forward' : 'back']();
    if (event.data?.type === 'digest-read-state') {
      readIds = new Set(event.data.ids ?? []);
      favoriteIds = new Set(event.data.favorites ?? []);
      readFilter = ['all', 'unread', 'read', 'favorite'].includes(event.data.filter) ? event.data.filter : 'all';
      applyReadState();
    }
  });

  const pageDate = document.querySelector('.day-kicker[data-date]')?.dataset.date ?? null;
  window.parent?.postMessage({ type: 'digest-location', path: location.pathname, date: pageDate, title: document.title }, '*');
  const scrollKey = `digest.scroll.${location.pathname}`;
  requestAnimationFrame(() => scrollTo(0, Number(sessionStorage.getItem(scrollKey)) || 0));
  addEventListener('pagehide', () => sessionStorage.setItem(scrollKey, String(scrollY)));

  /* ---------- Audio player ---------- */
  $$('.player').forEach((player) => {
    const audio = new Audio();
    audio.preload = 'none';
    audio.src = player.dataset.audio;
    const playBtn = $('.play-btn', player);
    const timeEl = $('.player-time', player);
    const track = $('.player-track', player);
    const progress = $('.player-progress', player);
    const rateBtn = $('.rate-btn', player);
    const rates = [1, 1.25, 1.5];
    let rate = Number(localStorage.rate) || 1;
    if (!rates.includes(rate)) rate = 1;
    const applyRate = () => { audio.playbackRate = rate; rateBtn.textContent = rate + '×'; };
    applyRate();
    const fmt = (s) => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '–:––';
    playBtn.addEventListener('click', () => { audio.paused ? audio.play() : audio.pause(); });
    audio.addEventListener('play', () => {
      player.classList.add('playing');
      playBtn.setAttribute('aria-label', 'Pause morning briefing');
      applyRate();
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: player.dataset.title, artist: 'Digest' });
      }
    });
    audio.addEventListener('pause', () => {
      player.classList.remove('playing');
      playBtn.setAttribute('aria-label', 'Play morning briefing');
    });
    audio.addEventListener('timeupdate', () => {
      timeEl.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`;
      if (audio.duration) {
        const pct = (audio.currentTime / audio.duration) * 100;
        progress.style.width = pct + '%';
        track.setAttribute('aria-valuenow', String(Math.round(pct)));
      }
    });
    audio.addEventListener('loadedmetadata', () => { timeEl.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`; });
    const seek = (clientX) => {
      const rect = track.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      if (audio.duration) audio.currentTime = frac * audio.duration;
    };
    track.addEventListener('pointerdown', (e) => {
      seek(e.clientX);
      const move = (ev) => seek(ev.clientX);
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
    });
    track.addEventListener('keydown', (e) => {
      if (e.key === ' ') { e.preventDefault(); playBtn.click(); }
      if (e.key === 'ArrowRight') audio.currentTime += 10;
      if (e.key === 'ArrowLeft') audio.currentTime -= 10;
    });
    rateBtn.addEventListener('click', () => {
      rate = rates[(rates.indexOf(rate) + 1) % rates.length];
      localStorage.rate = String(rate);
      applyRate();
    });
  });

  /* ---------- Sort toggle on index pages ---------- */
  $('.sort-toggle')?.addEventListener('click', function () {
    const list = $('.index-list');
    const rows = $$('.index-row', list);
    const byName = this.dataset.mode === 'count';
    rows.sort((a, b) => byName
      ? a.dataset.name.localeCompare(b.dataset.name)
      : Number(b.dataset.count) - Number(a.dataset.count) || a.dataset.name.localeCompare(b.dataset.name));
    rows.forEach((r) => list.appendChild(r));
    this.dataset.mode = byName ? 'name' : 'count';
    this.textContent = byName ? 'Sort: A–Z' : 'Sort: by count';
  });

  /* ---------- Minimap (built client-side, desktop only) ---------- */
  if (matchMedia('(min-width: 1100px)').matches) {
    const items = $$('.item');
    if (items.length > 3) {
      const rail = document.createElement('nav');
      rail.className = 'minimap';
      // Decorative scroll aid: hidden from AX tree, dots not tabbable (clicks still work).
      rail.setAttribute('aria-hidden', 'true');
      items.forEach((item, i) => {
        const a = document.createElement('a');
        a.href = '#' + item.id;
        a.className = 'type-dot';
        a.dataset.type = item.dataset.type;
        a.tabIndex = -1;
        // Proportional position: the rail is a true minimap of the whole list.
        a.style.top = `${(items.length === 1 ? 0 : i / (items.length - 1)) * 100}%`;
        rail.appendChild(a);
      });
      document.body.appendChild(rail);
      const io = new IntersectionObserver((entries) => {
        for (const en of entries) {
          const dot = rail.querySelector(`a[href="#${en.target.id}"]`);
          dot?.classList.toggle('current', en.isIntersecting);
        }
      }, { rootMargin: '-10% 0px' });
      items.forEach((i) => io.observe(i));
    }
  }

  /* ---------- Keyboard ---------- */
  let focusIdx = -1;
  const items = $$('.item');
  function focusItem(idx) {
    focusIdx = Math.max(0, Math.min(idx, items.length - 1));
    const head = $('.item-head', items[focusIdx]);
    head?.focus();
    items[focusIdx].scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('keydown', (e) => {
    const inInput = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (!overlay.hidden) {
      if (e.key === 'Escape') closeSearch();
      return;
    }
    if (inInput) return;
    if (e.metaKey && e.key === 'k') { e.preventDefault(); openSearch(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case '/': e.preventDefault(); openSearch(); break;
      case 'j': focusItem(focusIdx + 1); break;
      case 'k': focusItem(focusIdx - 1); break;
      case 'o': case 'Enter': {
        if (e.key === 'Enter' && !e.target.closest?.('.item-head')) break;
        const item = document.activeElement?.closest?.('.item') ?? items[focusIdx];
        if (item && e.key === 'o') setOpen(item, !item.classList.contains('open'));
        break;
      }
      case 'O': {
        const item = document.activeElement?.closest?.('.item') ?? items[focusIdx];
        const url = item && $('.btn-primary', item)?.href;
        if (url) open(url, '_blank', 'noopener');
        break;
      }
      case 'e': case 'Escape': {
        const item = document.activeElement?.closest?.('.item') ?? items[focusIdx];
        if (item) setOpen(item, false);
        break;
      }
      case '[': { const a = $('.day-nav a[aria-label="Previous day"]'); if (a) location.href = a.href; break; }
      case ']': { const a = $('.day-nav a[aria-label="Next day"]'); if (a) location.href = a.href; break; }
      case 't': cycleTheme(); break;
    }
  });
  // Shift+Enter opens URL when a head is focused
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.shiftKey) {
      const item = document.activeElement?.closest?.('.item');
      const url = item && $('.btn-primary', item)?.href;
      if (url) { e.preventDefault(); open(url, '_blank', 'noopener'); }
    }
  });
})();
window.addEventListener('message', (event) => {
  if (event.data?.type !== 'digest-theme') return;
  document.documentElement.dataset.theme = event.data.theme;
  localStorage.setItem('theme', event.data.theme);
});
