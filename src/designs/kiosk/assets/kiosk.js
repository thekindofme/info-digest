/* KIOSK — dossier overlay, search, mini-player, theme, contents strip, keyboard, UI switcher. */
(function () {
  'use strict';

  var ROOT = window.KIOSK_ROOT || '';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return [].slice.call((el || document).querySelectorAll(s)); };

  var dataEl = document.getElementById('kiosk-data');
  var PAGE = dataEl ? JSON.parse(dataEl.textContent) : { items: [], topicLabels: {}, avatars: {}, root: ROOT };
  var itemById = {};
  PAGE.items.forEach(function (it) { itemById[it.id] = it; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slugify(name) {
    return String(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unnamed';
  }
  // FNV-1a % 8 — must match generate.js
  function slot(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h % 8;
  }
  var GLYPH = { youtube: '▶ YT', podcast: '◉ POD', blog: '¶ BLOG', x: '𝕏 X', talk: '⊙ TALK' };
  var VERB = { youtube: 'OPEN ON YOUTUBE', podcast: 'OPEN EPISODE', blog: 'READ THE POST', x: 'OPEN ON X', talk: 'OPEN THE TALK' };
  var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function fmtShort(iso) { if (!iso) return ''; var p = iso.split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]); }
  function fmtDur(sec) {
    if (!sec) return '';
    var m = Math.round(sec / 60);
    return m >= 60 ? Math.floor(m / 60) + 'H ' + (m % 60) + 'M' : m + ' MIN';
  }
  function tLabel(id) { return PAGE.topicLabels[id] || id.replace(/-/g, ' '); }
  function tSlot(id) { return slot(slugify(tLabel(id))); }
  function fmtTime(t) {
    if (!isFinite(t)) return '0:00';
    t = Math.floor(t);
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }

  /* ---------- theme (3-state: auto -> light -> dark) ---------- */
  function themeNow() { try { return localStorage.kioskTheme || 'auto'; } catch (e) { return 'auto'; } }
  function cycleTheme() {
    var next = { auto: 'light', light: 'dark', dark: 'auto' }[themeNow()];
    try { next === 'auto' ? localStorage.removeItem('kioskTheme') : localStorage.kioskTheme = next; } catch (e) {}
    if (next === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
  }
  ['btn-theme', 'btn-theme-2'].forEach(function (id) {
    var b = document.getElementById(id);
    if (b) b.addEventListener('click', cycleTheme);
  });

  /* ---------- overlays: shared open/close plumbing ---------- */
  var lastFocus = null;
  function trapFocus(container, e) {
    if (e.key !== 'Tab') return;
    var f = $$('a[href], button, input, [tabindex]:not([tabindex="-1"])', container)
      .filter(function (el) { return el.offsetParent !== null || container === el; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }

  /* ---------- dossier ---------- */
  var dossier = null, scrim = null, dossierOpenedByUs = false;

  function buildDossier(it) {
    var sl = it.topics.length ? tSlot(it.topics[0]) : 0;
    var avFile = PAGE.avatars[it.sourceId];
    var av = avFile
      ? '<img class="av" src="/assets/avatars/' + esc(avFile) + '" alt="" width="56" height="56" style="width:56px;height:56px">'
      : '<span class="av av-fb t' + sl + '" style="width:56px;height:56px">' + esc((it.sourceName || '?').charAt(0).toUpperCase()) + '</span>';
    var meta = [esc(it.sourceName), GLYPH[it.sourceType] || esc(it.sourceType).toUpperCase()];
    var dur = fmtDur(it.durationSec); if (dur) meta.push(dur);
    if (it.date) meta.push(fmtShort(it.date));
    var chips = it.topics.map(function (t) {
      return '<a class="dos-chip topic t' + tSlot(t) + '" href="' + PAGE.root + 'topic/' + slugify(tLabel(t)) + '/">' + esc(tLabel(t)) + '</a>';
    }).concat(it.people.map(function (p) {
      return '<a class="dos-chip" href="' + PAGE.root + 'person/' + slugify(p) + '/">' + esc(p) + '</a>';
    })).concat(it.companies.map(function (c) {
      return '<a class="dos-chip" href="' + PAGE.root + 'company/' + slugify(c) + '/">' + esc(c) + '</a>';
    })).join('');

    return '<div class="dos-bar"></div><div class="dos-in">'
      + '<div class="dos-top">' + av
      + '<div><span class="dos-src">' + esc(it.sourceName) + '</span><span class="meta">' + meta.slice(1).join(' · ') + '</span></div>'
      + '<button class="dos-close" aria-label="Close">✕</button></div>'
      + '<h2 class="dos-title">' + esc(it.title) + '</h2>'
      + '<p class="oneliner">' + esc(it.oneLiner) + '</p>'
      + '<p class="dos-summary">' + esc(it.summary) + '</p>'
      + (it.keyPoints.length ? '<span class="dos-label">KEY POINTS</span><ul class="dos-points">'
        + it.keyPoints.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>' : '')
      + (it.whyItMatters ? '<div class="dos-why"><span class="dos-label">WHY IT MATTERS</span>' + esc(it.whyItMatters) + '</div>' : '')
      + (chips ? '<div class="dos-chips">' + chips + '</div>' : '')
      + '<a class="dos-open" href="' + esc(it.url) + '" target="_blank" rel="noopener">'
      + (VERB[it.sourceType] || 'OPEN SOURCE') + ' ↗</a>'
      + '</div>';
  }

  function openDossier(id, viaHash) {
    var it = itemById[id];
    if (!it) { // 8-char search ids -> prefix match
      for (var k in itemById) if (k.indexOf(id) === 0) { it = itemById[k]; break; }
    }
    if (!it) return false;
    closeSearch();
    if (!dossier) {
      scrim = document.createElement('div'); scrim.className = 'scrim'; scrim.hidden = true;
      dossier = document.createElement('aside');
      dossier.className = 'dossier'; dossier.setAttribute('role', 'dialog'); dossier.setAttribute('aria-modal', 'true');
      document.body.appendChild(scrim); document.body.appendChild(dossier);
      scrim.addEventListener('click', closeDossier);
      dossier.addEventListener('keydown', function (e) { trapFocus(dossier, e); });
      dossier.addEventListener('click', function (e) {
        if (e.target.closest('.dos-close')) closeDossier();
      });
    }
    var sl = it.topics.length ? tSlot(it.topics[0]) : 0;
    dossier.className = 'dossier t' + sl;
    dossier.innerHTML = buildDossier(it);
    lastFocus = document.activeElement;
    scrim.hidden = false;
    document.body.classList.add('lock');
    dossier.scrollTop = 0;
    requestAnimationFrame(function () { dossier.classList.add('open'); });
    $('.dos-close', dossier).focus();
    if (!viaHash && location.hash !== '#i/' + it.id) {
      dossierOpenedByUs = true;
      location.hash = '#i/' + it.id;
    }
    return true;
  }

  function closeDossier(fromHash) {
    if (!dossier || !dossier.classList.contains('open')) return;
    dossier.classList.remove('open');
    scrim.hidden = true;
    document.body.classList.remove('lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    if (fromHash !== true && /^#i\//.test(location.hash)) {
      if (dossierOpenedByUs) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
    }
    dossierOpenedByUs = false;
  }

  function onHash() {
    var m = location.hash.match(/^#i\/([A-Za-z0-9]+)/);
    if (m) openDossier(m[1], true);
    else closeDossier(true);
  }
  window.addEventListener('hashchange', onHash);
  if (/^#i\//.test(location.hash)) onHash();

  // card clicks -> dossier
  document.addEventListener('click', function (e) {
    var card = e.target.closest('a.card[data-id]');
    if (!card || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (itemById[card.dataset.id]) {
      e.preventDefault();
      openDossier(card.dataset.id);
    }
  });

  /* ---------- search ---------- */
  var search = null, searchInput = null, searchIndexData = null, searchType = 'all', debounceT = null;
  var TYPE_CHIPS = [['all', 'ALL'], ['youtube', 'YT'], ['podcast', 'POD'], ['blog', 'BLOG'], ['x', 'X'], ['talk', 'TALK']];

  function openSearch() {
    closeDossier();
    if (!search) {
      search = document.createElement('div');
      search.className = 'search'; search.setAttribute('role', 'dialog'); search.setAttribute('aria-modal', 'true');
      search.innerHTML = '<div class="search-in">'
        + '<div class="search-top"><input class="search-input" type="search" placeholder="SEARCH THE STAND" aria-label="Search">'
        + '<button class="dos-close" aria-label="Close search">✕</button></div>'
        + '<div class="search-filters">' + TYPE_CHIPS.map(function (t) {
          return '<button class="sf' + (t[0] === 'all' ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>';
        }).join('') + '</div>'
        + '<div class="search-results"></div></div>';
      document.body.appendChild(search);
      searchInput = $('.search-input', search);
      searchInput.addEventListener('input', function () {
        clearTimeout(debounceT);
        debounceT = setTimeout(renderResults, 120);
      });
      search.addEventListener('keydown', function (e) { trapFocus(search, e); });
      search.addEventListener('click', function (e) {
        var f = e.target.closest('.sf');
        if (f) {
          searchType = f.dataset.t;
          $$('.sf', search).forEach(function (b) { b.classList.toggle('on', b === f); });
          renderResults();
        }
        if (e.target.closest('.dos-close')) closeSearch();
        var r = e.target.closest('a[data-goto]');
        if (r) {
          var id = r.dataset.goto;
          if (openDossier(id)) { e.preventDefault(); } // same-page item: open dossier in place
        }
      });
      if (!searchIndexData) {
        fetch('/data/search.json').then(function (r) { return r.json(); })
          .then(function (j) { searchIndexData = j; renderResults(); })
          .catch(function () { searchIndexData = []; });
      }
    }
    search.hidden = false;
    document.body.classList.add('lock');
    lastFocus = document.activeElement;
    searchInput.focus();
    renderResults();
  }
  function closeSearch() {
    if (!search || search.hidden) return;
    search.hidden = true;
    document.body.classList.remove('lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function score(it, q) {
    var s = 0;
    if (it.title.toLowerCase().indexOf(q) !== -1) s += 3;
    var ents = (it.people || []).concat(it.companies || []).concat((it.topics || []).map(tLabel)).join(' ').toLowerCase();
    if (ents.indexOf(q) !== -1) s += 2;
    if (it.summary.toLowerCase().indexOf(q) !== -1) s += 1;
    return s;
  }
  function renderResults() {
    if (!search) return;
    var box = $('.search-results', search);
    var q = searchInput.value.trim().toLowerCase();
    if (!q) { box.innerHTML = ''; return; }
    if (!searchIndexData) { box.innerHTML = '<p class="meta">LOADING…</p>'; return; }
    var hits = [];
    for (var i = 0; i < searchIndexData.length; i++) {
      var it = searchIndexData[i];
      if (searchType !== 'all' && it.type !== searchType) continue;
      var s = score(it, q);
      if (s > 0) hits.push([s, it]);
    }
    hits.sort(function (a, b) { return b[0] - a[0] || (a[1].date < b[1].date ? 1 : -1); });
    hits = hits.slice(0, 50);
    if (!hits.length) {
      var sugg = (window.KIOSK_SUGGEST || []).map(function (t) {
        return '<a class="dos-chip topic t' + slot(t.slug) + '" href="' + ROOT + 'topic/' + t.slug + '/">' + esc(t.label) + '</a>';
      }).join('');
      box.innerHTML = '<div class="search-empty"><h3 class="quiet-title">NOTHING FILED UNDER ‘' + esc(searchInput.value.trim().toUpperCase()) + '’.</h3>'
        + (sugg ? '<div class="dos-chips">' + sugg + '</div>' : '') + '</div>';
      return;
    }
    box.innerHTML = hits.map(function (h) {
      var it = h[1];
      var sl = it.topics && it.topics.length ? tSlot(it.topics[0]) : 0;
      return '<a class="card brief t' + sl + '" data-goto="' + esc(it.id) + '" href="' + ROOT + 'day/' + esc(it.date) + '/#i/' + esc(it.id) + '">'
        + '<span class="sr-dot"></span><span class="brief-body">'
        + '<h4 class="brief-title">' + esc(it.title) + '</h4>'
        + '<p class="oneliner">' + esc((it.summary || '').split('. ')[0]) + '.</p>'
        + '<span class="meta">' + esc(it.source) + ' · ' + (GLYPH[it.type] || '') + ' · ' + fmtShort(it.date) + '</span>'
        + '</span></a>';
    }).join('');
  }
  var sb = document.getElementById('btn-search');
  if (sb) sb.addEventListener('click', openSearch);

  /* ---------- mini player ---------- */
  var player = null, audio = null;
  function buildPlayer(src) {
    audio = new Audio();
    audio.preload = 'none';
    audio.src = src;
    player = document.createElement('div');
    player.className = 'player';
    player.innerHTML = '<button class="pl-toggle" aria-label="Play/pause">⏸</button>'
      + '<div class="pl-bar"><div class="pl-track"><div class="pl-fill"></div></div></div>'
      + '<span class="pl-time">0:00 / –:––</span>'
      + '<button class="pl-close" aria-label="Close player">✕</button>';
    document.body.appendChild(player);
    var fill = $('.pl-fill', player), time = $('.pl-time', player), toggle = $('.pl-toggle', player);
    audio.addEventListener('timeupdate', function () {
      if (audio.duration) fill.style.width = (audio.currentTime / audio.duration * 100) + '%';
      time.textContent = fmtTime(audio.currentTime) + ' / ' + (audio.duration ? fmtTime(audio.duration) : '–:––');
    });
    audio.addEventListener('play', function () { toggle.textContent = '⏸'; });
    audio.addEventListener('pause', function () { toggle.textContent = '▶'; });
    audio.addEventListener('ended', function () { toggle.textContent = '▶'; });
    toggle.addEventListener('click', function () { audio.paused ? audio.play() : audio.pause(); });
    $('.pl-close', player).addEventListener('click', function () {
      audio.pause();
      player.classList.remove('open');
    });
    $('.pl-bar', player).addEventListener('click', function (e) {
      if (!audio.duration) return;
      var r = e.currentTarget.getBoundingClientRect();
      audio.currentTime = (e.clientX - r.left) / r.width * audio.duration;
    });
  }
  var pill = document.getElementById('listen-pill');
  if (pill) pill.addEventListener('click', function () {
    if (!player) buildPlayer(pill.dataset.audio);
    player.classList.add('open');
    audio.play();
  });

  /* ---------- contents strip highlight ---------- */
  if ('IntersectionObserver' in window) {
    var bands = $$('.band[data-chip]');
    if (bands.length) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var sel = en.target.dataset.chip;
          $$('.chip').forEach(function (c) {
            c.classList.toggle('on', c.getAttribute('href') === sel);
          });
        });
      }, { rootMargin: '-20% 0px -60% 0px' });
      bands.forEach(function (b) { io.observe(b); });
    }
  }

  /* ---------- UI switcher popover ---------- */
  var uisw = null;
  function toggleUisw(btn) {
    if (uisw && !uisw.hidden) { uisw.hidden = true; return; }
    if (!uisw) {
      uisw = document.createElement('div');
      uisw.className = 'uisw';
      uisw.innerHTML = (window.KIOSK_UI_LINKS || []).map(function (l) {
        return '<a class="' + (l.current ? 'cur' : '') + '" href="' + esc(l.href) + '">' + esc(l.name) + '</a>';
      }).join('');
      document.body.appendChild(uisw);
      document.addEventListener('click', function (e) {
        if (uisw && !uisw.hidden && !e.target.closest('.uisw') && !e.target.closest('[id^="btn-ui"]')) uisw.hidden = true;
      });
    }
    uisw.hidden = false;
    var r = btn.getBoundingClientRect();
    var below = r.bottom + 200 < window.innerHeight;
    uisw.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 210)) + 'px';
    if (below) { uisw.style.top = (r.bottom + 6) + 'px'; uisw.style.bottom = 'auto'; }
    else { uisw.style.bottom = (window.innerHeight - r.top + 6) + 'px'; uisw.style.top = 'auto'; }
  }
  ['btn-ui', 'btn-ui-2'].forEach(function (id) {
    var b = document.getElementById(id);
    if (b) b.addEventListener('click', function (e) { e.stopPropagation(); toggleUisw(b); });
  });

  /* ---------- keyboard ---------- */
  var cards = $$('a.card[data-id]');
  var kbdIdx = -1;
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (uisw && !uisw.hidden) { uisw.hidden = true; return; }
      if (search && !search.hidden) { closeSearch(); return; }
      closeDossier();
      return;
    }
    var inOverlay = (search && !search.hidden) || (dossier && dossier.classList.contains('open'));
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !inOverlay)) {
      e.preventDefault(); openSearch(); return;
    }
    if (inOverlay || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'j' || e.key === 'k') {
      if (!cards.length) return;
      e.preventDefault();
      kbdIdx = e.key === 'j' ? Math.min(kbdIdx + 1, cards.length - 1) : Math.max(kbdIdx - 1, 0);
      cards.forEach(function (c, i) { c.classList.toggle('kbd', i === kbdIdx); });
      cards[kbdIdx].focus({ preventScroll: true });
      cards[kbdIdx].scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (e.key === 'o') {
      var c = document.activeElement && document.activeElement.closest && document.activeElement.closest('a.card[data-id]');
      if (c) window.open(c.href, '_blank', 'noopener');
    } else if (e.key === 'ArrowLeft' && PAGE.prev) {
      location.href = PAGE.root + 'day/' + PAGE.prev + '/';
    } else if (e.key === 'ArrowRight' && PAGE.next) {
      location.href = PAGE.root + 'day/' + PAGE.next + '/';
    }
  });
  document.addEventListener('focusout', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('kbd')) e.target.classList.remove('kbd');
  });
})();
