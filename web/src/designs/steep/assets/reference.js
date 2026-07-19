/* STEEP reference room: theme, switcher, almanac dots, ledger search, held shelf. */
(function () {
  'use strict';
  var root = document.documentElement;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function held() { try { return JSON.parse(ls('steep.held') || '[]'); } catch (e) { return []; } }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- theme + switcher ----------

  function cycleTheme() {
    var cur = ls('steep.theme');
    var next = cur === 'light' ? 'dark' : cur === 'dark' ? null : 'light';
    if (next) lsSet('steep.theme', next); else lsDel('steep.theme');
    if (next) root.setAttribute('data-theme', next); else root.removeAttribute('data-theme');
    var dark = next === 'dark' || (next !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    [].slice.call(document.querySelectorAll('meta[name=theme-color]')).forEach(function (m) {
      m.setAttribute('content', next ? (dark ? '#0E1513' : '#F1F4F2') : (m.media.indexOf('dark') !== -1 ? '#0E1513' : '#F1F4F2'));
    });
    [].slice.call(document.querySelectorAll('.theme-toggle .tt')).forEach(function (tt) {
      tt.textContent = next ? next.charAt(0).toUpperCase() + next.slice(1) : 'System';
      tt.hidden = false;
      clearTimeout(tt._t);
      tt._t = setTimeout(function () { tt.hidden = true; }, 1000);
    });
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('.theme-toggle')) cycleTheme();
    var sw = e.target.closest('details.switcher');
    [].slice.call(document.querySelectorAll('details.switcher[open]')).forEach(function (d) {
      if (d !== sw) d.removeAttribute('open');
    });
  });

  // ---------- almanac state dots ----------

  [].slice.call(document.querySelectorAll('.dot[data-date]')).forEach(function (dot) {
    var d = dot.dataset.date;
    if (ls('steep.done.' + d) === '1') dot.dataset.state = 'done';
    else if (Number(ls('steep.pos.' + d) || 0) >= 1) dot.dataset.state = 'started';
  });

  // ---------- shared row rendering ----------

  var GLYPHS = {
    youtube: '<svg class="glyph" viewBox="0 0 14 14" aria-hidden="true"><rect x="1.2" y="2.8" width="11.6" height="8.4" rx="2.2"/><path d="M5.9 5.4v3.2L8.8 7z" fill="currentColor" stroke="none"/></svg>',
    podcast: '<svg class="glyph" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.2 5v4M7 2.5v9M10.8 5v4"/></svg>',
    blog: '<svg class="glyph" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 2.2l2.8 2.8L4.6 12.2H1.8V9.4z"/><path d="M7.6 3.6l2.8 2.8"/></svg>',
    x: '<svg class="glyph" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8"/></svg>',
    talk: '<svg class="glyph" viewBox="0 0 14 14" aria-hidden="true"><rect x="5.2" y="1.5" width="3.6" height="6.5" rx="1.8"/><path d="M3 6.5a4 4 0 0 0 8 0M7 10.5V13"/></svg>'
  };
  var MOS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtShort(d) { return MOS[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10)); }
  function rowHtml(r, rel, extra) {
    return '<li class="rrow">' +
      '<a class="rrow-link" href="' + rel + 'd/' + r.date + '/#i-' + r.id + '">' +
      '<span class="rrow-date">' + fmtShort(r.date) + '</span>' +
      '<span class="rrow-main"><span class="rrow-title">' + esc(r.title) + '</span>' +
      '<span class="rrow-src">' + (GLYPHS[r.type] || GLYPHS.blog) + esc(r.source) + '</span></span></a>' +
      '<a class="rrow-open" href="' + esc(r.url) + '" target="_blank" rel="noopener" aria-label="Open source">↗</a>' +
      (extra || '') + '</li>';
  }

  var indexCache = null;
  function fetchIndex(cb) {
    if (indexCache) { cb(indexCache); return; }
    fetch('/data/search.json').then(function (r) { return r.json(); }).then(function (j) {
      indexCache = j; cb(j);
    }).catch(function () { cb(null); });
  }

  // ---------- ledger ----------

  var q = document.getElementById('q');
  if (q) {
    var note = document.getElementById('search-note');
    var results = document.getElementById('results');
    var countEl = document.getElementById('result-count');
    var noRes = document.getElementById('no-results');
    var sugg = document.getElementById('sugg');
    var rel = results.dataset.rel;
    var timer = null, fetched = false;

    function haystack(r) {
      return [r.title, r.summary, r.source,
        (r.topics || []).map(function (t) { return t + ' ' + t.replace(/-/g, ' '); }).join(' '),
        (r.people || []).join(' '), (r.companies || []).join(' ')
      ].join(' ').toLowerCase();
    }
    function run() {
      var query = q.value.trim().toLowerCase();
      if (!query) {
        results.innerHTML = '';
        countEl.hidden = true; noRes.hidden = true;
        if (sugg) sugg.hidden = false;
        return;
      }
      if (sugg) sugg.hidden = true;
      if (!fetched) {
        fetched = true;
        if (note) note.hidden = false;
        fetchIndex(function () { if (note) note.hidden = true; run(); });
        return;
      }
      if (!indexCache) { noRes.hidden = false; noRes.textContent = 'The search index failed to load.'; return; }
      var tokens = query.split(/\s+/);
      var hits = indexCache.filter(function (r) {
        var h = haystack(r);
        return tokens.every(function (t) { return h.indexOf(t) !== -1; });
      }).sort(function (a, b) { return b.date < a.date ? -1 : b.date > a.date ? 1 : 0; });
      countEl.hidden = false;
      countEl.textContent = hits.length + ' match' + (hits.length === 1 ? '' : 'es');
      noRes.hidden = hits.length > 0;
      if (!hits.length) noRes.innerHTML = 'Nothing found for ‘' + esc(q.value.trim()) + '’. Fewer words often work better.';
      var capped = hits.slice(0, 100);
      results.innerHTML = capped.map(function (r) { return rowHtml(r, rel); }).join('') +
        (hits.length > 100 ? '<li class="rrow"><span class="empty-note" style="margin:16px 0">Showing first 100 — refine your search</span></li>' : '');
    }
    q.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(run, 150);
    });
    if (sugg) sugg.addEventListener('click', function (e) {
      var c = e.target.closest('.sugg');
      if (c) { q.value = c.dataset.q; run(); q.focus(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && e.target !== q) { e.preventDefault(); q.focus(); }
    });
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) q.focus();
  }

  // ---------- held shelf ----------

  var heldList = document.getElementById('held-list');
  if (heldList) {
    var heldEmpty = document.getElementById('held-empty');
    var heldCount = document.getElementById('held-count');
    var hrel = heldList.dataset.rel;
    function renderHeld() {
      var hs = held();
      if (!hs.length) {
        heldList.innerHTML = '';
        heldEmpty.hidden = false;
        heldCount.textContent = '';
        return;
      }
      fetchIndex(function (idx) {
        if (!idx) { heldEmpty.hidden = false; return; }
        var rows = idx.filter(function (r) { return hs.indexOf(r.id) !== -1; })
          .sort(function (a, b) { return b.date < a.date ? -1 : b.date > a.date ? 1 : 0; });
        heldCount.textContent = rows.length + ' item' + (rows.length === 1 ? '' : 's');
        heldEmpty.hidden = rows.length > 0;
        heldList.innerHTML = rows.map(function (r) {
          return rowHtml(r, hrel, '<button class="btn ghost release" data-id="' + r.id + '">Release</button>');
        }).join('');
      });
    }
    heldList.addEventListener('click', function (e) {
      var b = e.target.closest('.release');
      if (!b) return;
      var hs = held().filter(function (id) { return id !== b.dataset.id; });
      lsSet('steep.held', JSON.stringify(hs));
      var row = b.closest('.rrow');
      row.classList.add('releasing');
      setTimeout(function () {
        row.remove();
        var n = hs.length;
        heldCount.textContent = n ? n + ' item' + (n === 1 ? '' : 's') : '';
        heldEmpty.hidden = n > 0;
      }, 200);
    });
    renderHeld();
  }
})();
