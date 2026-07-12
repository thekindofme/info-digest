/* TAPE console — selection, triage keys, type-to-filter, archive console. No deps. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, body = doc.body;
  var page = body.dataset.page;            // 'day' | 'archive'
  var rel = body.dataset.rel || '';        // prefix back to tape root
  var pageDate = body.dataset.date || null;
  var dayDates = (body.dataset.dates || '').split(',').filter(Boolean); // newest first

  var $ = function (id) { return doc.getElementById(id); };
  var input = $('filter'), fbar = doc.querySelector('.fbar'), fcount = $('fcount');
  var rowsEl = $('rows'), listEl = $('list'), listEmpty = $('listempty');
  var pane = $('pane'), sbleft = $('sbleft'), hdcount = $('hdcount');
  var typesEl = $('types'), help = $('help'), helpback = $('helpback');
  var isDesktop = function () { return matchMedia('(min-width: 1024px)').matches; };

  var TY = ['vid', 'pod', 'blg', 'twt', 'tlk'];
  var TY_FULL = { vid: 'youtube', pod: 'podcast', blg: 'blog', twt: 'x', tlk: 'talk' };
  var TY_CODE = { vid: 'VID', pod: 'POD', blg: 'BLG', twt: 'TWT', tlk: 'TLK' };

  /* ---------- storage ---------- */
  function sget(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function sset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  var starSet = new Set(sget('tape:star', []));
  var readCache = {};
  function readSet(date) { return readCache[date] || (readCache[date] = new Set(sget('tape:read:' + date, []))); }
  function saveRead(date) { sset('tape:read:' + date, Array.from(readCache[date])); }
  function saveStar() { sset('tape:star', Array.from(starSet)); }
  (function prune() {
    var ref = pageDate || dayDates[0]; if (!ref) return;
    var cutoff = new Date(Date.parse(ref + 'T00:00:00Z') - 30 * 864e5).toISOString().slice(0, 10);
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i), m = k && k.match(/^tape:read:(\d{4}-\d{2}-\d{2})$/);
        if (m && m[1] < cutoff) localStorage.removeItem(k);
      }
    } catch (e) { }
  })();

  /* ---------- theme ---------- */
  function toggleTheme() {
    var dark = root.getAttribute('data-theme') === 'dark' ||
      (!root.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
    var t = dark ? 'light' : 'dark';
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('tape:theme', t); } catch (e) { }
  }

  /* ---------- state ---------- */
  var items = [];        // rendered, in DOM order
  var sel = null;
  var hideDone = !!sget('tape:hideDone', false);
  var sort = sget('tape:sort', 'time');
  var typesOn = { vid: true, pod: true, blg: true, twt: true, tlk: true };
  var lastAction = null;
  var archive = { data: null, els: {}, loaded: false, failed: false, topicLabels: {} };
  var SORTS = page === 'archive' ? ['time', 'source', 'type'] : ['time', 'source', 'duration', 'type'];
  if (SORTS.indexOf(sort) < 0) sort = 'time';

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function isDone(it) { return readSet(it.date).has(it.id); }
  function isStar(it) { return starSet.has(it.id); }
  function glyph(it) {
    var st = it.el.querySelector('.c-st');
    st.textContent = isStar(it) ? '★' : isDone(it) ? '✓' : '·';
    it.el.classList.toggle('done', isDone(it));
    it.el.classList.toggle('star', isStar(it));
  }

  /* ---------- filter ---------- */
  function parseQuery(q) {
    var terms = [], toks = [];
    q.trim().toLowerCase().split(/\s+/).forEach(function (w) {
      if (!w) return;
      var m = w.match(/^(t|p|c|s|type|is|from|to):(.*)$/);
      if (m) { if (m[2]) toks.push([m[1], m[2]]); }
      else terms.push(w);
    });
    return { terms: terms, toks: toks, empty: !terms.length && !toks.length };
  }
  function fieldMatch(str, val) {
    if (!str) return false;
    var ents = str.split('|');
    for (var i = 0; i < ents.length; i++) {
      var parts = ents[i].split('\t');
      for (var j = 0; j < parts.length; j++) if (parts[j].indexOf(val) === 0) return true;
    }
    return false;
  }
  function matchItem(it, pq) {
    var i;
    for (i = 0; i < pq.terms.length; i++) if (it.hay.indexOf(pq.terms[i]) < 0) return false;
    for (i = 0; i < pq.toks.length; i++) {
      var k = pq.toks[i][0], v = pq.toks[i][1];
      if (k === 't') { if (!fieldMatch(it.t, v)) return false; }
      else if (k === 'p') { if (!fieldMatch(it.p, v)) return false; }
      else if (k === 'c') { if (!fieldMatch(it.c, v)) return false; }
      else if (k === 's') { if (!fieldMatch(it.src, v)) return false; }
      else if (k === 'type') {
        var ok = it.ty.split(' ').some(function (x) { return x.indexOf(v) === 0; });
        if (!ok) return false;
      } else if (k === 'is') {
        if ('done'.indexOf(v) === 0) { if (!isDone(it)) return false; }
        else if ('star'.indexOf(v) === 0) { if (!isStar(it)) return false; }
        else if ('unread'.indexOf(v) === 0) { if (isDone(it)) return false; }
        else return false;
      } else if (k === 'from') { if (!(it.date >= v)) return false; }
      else if (k === 'to') { if (!(it.date <= v || it.date.indexOf(v) === 0)) return false; }
    }
    return true;
  }
  function typeOk(it) { return typesOn[it.ty.split(' ')[0]] !== false; }
  function allTypesOn() { return TY.every(function (t) { return typesOn[t]; }); }

  var applyFilter = page === 'archive' ? applyFilterArchive : applyFilterDay;

  function applyFilterDay() {
    var pq = parseQuery(input.value), n = 0;
    items.forEach(function (it) {
      var ok = typeOk(it) && !(hideDone && isDone(it)) && matchItem(it, pq);
      it.visible = ok;
      it.el.hidden = !ok;
      if (ok) n++;
    });
    fbar.classList.toggle('on', !!input.value.trim());
    fcount.textContent = (!pq.empty || !allTypesOn() || hideDone) ? n + '/' + items.length : '';
    if (!n && items.length) {
      listEmpty.textContent = !pq.empty
        ? '0/' + items.length + ' · no match for "' + input.value.trim() + '" · esc clears'
        : 'nothing to show · press z or 0';
      listEmpty.hidden = false;
    } else listEmpty.hidden = true;
    if (sel && !sel.visible) setSel(null, false);
    updateStatus();
  }

  /* ---------- selection / preview ---------- */
  function visibleItems() { return items.filter(function (i) { return i.visible; }); }
  function renderPane(it) {
    if (!pane || !isDesktop()) return;
    if (!it) {
      pane.innerHTML = '<div class="pane-empty">j/k select · o open · x done · s star · ? help</div>';
      return;
    }
    pane.innerHTML = '';
    pane.appendChild(it.det.cloneNode(true));
    pane.scrollTop = 0;
  }
  function setSel(it, scroll) {
    if (sel) sel.el.classList.remove('sel');
    sel = it;
    if (it) {
      it.el.classList.add('sel');
      if (scroll !== false) it.el.scrollIntoView({ block: 'nearest' });
    }
    renderPane(it);
  }
  function move(delta) {
    var v = visibleItems(); if (!v.length) return;
    var idx = sel ? v.indexOf(sel) : -1;
    idx = idx < 0 ? (delta > 0 ? 0 : v.length - 1) : Math.max(0, Math.min(v.length - 1, idx + delta));
    setSel(v[idx]);
  }
  function openAccordion(it) {
    items.forEach(function (o) { if (o !== it) o.el.classList.remove('open'); });
    if (it) it.el.classList.toggle('open');
  }

  /* ---------- triage actions ---------- */
  function setDoneState(it, val) {
    var s = readSet(it.date);
    if (val) s.add(it.id); else s.delete(it.id);
    saveRead(it.date); glyph(it);
  }
  function setStarState(it, val) {
    if (val) starSet.add(it.id); else starSet.delete(it.id);
    saveStar(); glyph(it);
  }
  function flash(it) {
    it.el.classList.add('flash');
    setTimeout(function () { it.el.classList.remove('flash'); }, 150);
  }
  function toggleDone(it, advance) {
    var v = visibleItems(), idx = v.indexOf(it), next = null;
    if (advance) {
      for (var i = idx + 1; i < v.length; i++) if (!isDone(v[i])) { next = v[i]; break; }
      if (!next && idx + 1 < v.length) next = v[idx + 1];
    }
    lastAction = { kind: 'done', it: it, prev: isDone(it), sel: sel };
    setDoneState(it, !isDone(it));
    applyFilter();
    if (advance && next && next.visible) setSel(next);
    else if (sel && !sel.visible) setSel(null, false);
    updateStatus();
  }
  function toggleStar(it) {
    lastAction = { kind: 'star', it: it, prev: isStar(it), sel: sel };
    setStarState(it, !isStar(it));
    applyFilter();
    updateStatus();
  }
  function undo() {
    if (!lastAction) return;
    var a = lastAction; lastAction = null;
    if (a.kind === 'done') setDoneState(a.it, a.prev); else setStarState(a.it, a.prev);
    applyFilter();
    if (a.sel) setSel(a.sel);
    updateStatus();
  }

  /* ---------- sort ---------- */
  function sortCmp(a, b) {
    if (sort === 'source') return a.srcName < b.srcName ? -1 : a.srcName > b.srcName ? 1 : cmpTime(a, b);
    if (sort === 'duration') return (a.dur || Infinity) - (b.dur || Infinity) || cmpTime(a, b);
    if (sort === 'type') return TY.indexOf(a.ty.split(' ')[0]) - TY.indexOf(b.ty.split(' ')[0]) || cmpTime(a, b);
    return cmpTime(a, b);
  }
  function cmpTime(a, b) {
    var x = b.pub || b.date || '', y = a.pub || a.date || '';
    return x < y ? -1 : x > y ? 1 : 0;
  }
  function applySort() {
    items.sort(sortCmp);
    var frag = doc.createDocumentFragment();
    items.forEach(function (it) { frag.appendChild(it.el); });
    rowsEl.appendChild(frag);
    if (sel) sel.el.scrollIntoView({ block: 'nearest' });
  }
  function cycleSort() {
    sort = SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length];
    sset('tape:sort', sort);
    if (page === 'archive') applyFilterArchive(); else applySort();
    updateStatus();
  }

  /* ---------- status ---------- */
  function updateStatus() {
    var done = 0, star = 0, unread = 0;
    items.forEach(function (it) {
      if (isDone(it)) done++; else unread++;
      if (isStar(it)) star++;
    });
    if (page === 'day') {
      sbleft.textContent = items.length + ' items · ' + done + ' ✓ · ' + star + ' ★ · sort:' + sort +
        ' · hide-done:' + (hideDone ? 'on' : 'off');
      if (hdcount) hdcount.textContent = unread + ' NEW';
    } else if (archive.loaded) {
      var d = archive.data;
      var range = d.length ? d[d.length - 1].date + ' → ' + d[0].date : '';
      sbleft.textContent = 'indexed ' + d.length + ' items' + (range ? ' · ' + range : '') +
        ' · sort:' + sort + ' · hide-done:' + (hideDone ? 'on' : 'off');
      if (hdcount) hdcount.textContent = d.length + ' INDEXED';
    }
  }

  /* ---------- type toggles ---------- */
  function paintTypes() {
    if (!typesEl) return;
    Array.prototype.forEach.call(typesEl.children, function (b) {
      b.setAttribute('aria-pressed', typesOn[b.dataset.ty] ? 'true' : 'false');
    });
  }
  function toggleType(t) { typesOn[t] = !typesOn[t]; paintTypes(); applyFilter(); }
  function clearTypes() { TY.forEach(function (t) { typesOn[t] = true; }); paintTypes(); applyFilter(); }

  /* ---------- day init ---------- */
  function initDay() {
    Array.prototype.forEach.call(rowsEl.querySelectorAll('.it'), function (el) {
      var d = el.dataset;
      var det = el.querySelector('.det');
      var it = {
        el: el, det: det, id: d.id, date: d.date, ty: d.ty, src: d.src,
        t: d.t, p: d.p, c: d.c, url: d.url, pub: d.pub || '', dur: +d.dur || 0,
        srcName: (d.src.split('\t')[1] || d.src), visible: true,
      };
      var sum = det.querySelector('.d-sum');
      it.hay = (el.querySelector('.c-tt').textContent + ' ' + (sum ? sum.textContent : '') + ' ' +
        d.src + ' ' + d.t + ' ' + d.p + ' ' + d.c).toLowerCase();
      glyph(it);
      items.push(it);
    });
    if (sort !== 'time') applySort();
    applyFilter();
  }

  /* ---------- archive ---------- */
  function tokFromParams() {
    var p = new URLSearchParams(location.search), parts = [];
    if (p.get('q')) parts.push(p.get('q'));
    [['topic', 't'], ['person', 'p'], ['company', 'c'], ['source', 's'], ['type', 'type'], ['from', 'from'], ['to', 'to']]
      .forEach(function (m) { var v = p.get(m[0]); if (v) parts.push(m[1] + ':' + v); });
    return parts.join(' ');
  }
  function paramsFromQuery() {
    var pq = parseQuery(input.value), p = new URLSearchParams();
    if (pq.terms.length) p.set('q', pq.terms.join(' '));
    var map = { t: 'topic', p: 'person', c: 'company', s: 'source', type: 'type', from: 'from', to: 'to' };
    pq.toks.forEach(function (tk) { if (map[tk[0]] && !p.has(map[tk[0]])) p.set(map[tk[0]], tk[1]); });
    var qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
  }
  function topicLabel(id) {
    return archive.topicLabels[id] || String(id).replace(/-/g, ' ');
  }
  function slug(name) {
    return String(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unnamed';
  }
  function buildArchiveItem(r) {
    // r = search.json row: {id,date,title,summary,source,type,topics,people,companies,url}
    var cls = { youtube: 'vid', podcast: 'pod', blog: 'blg', x: 'twt', talk: 'tlk' }[r.type] || 'twt';
    var it = {
      id: r.id, date: r.date, url: r.url, pub: r.date, dur: 0,
      ty: cls + ' ' + r.type,
      srcName: String(r.source).toLowerCase(),
      src: slug(r.source) + '\t' + String(r.source).toLowerCase(),
      t: (r.topics || []).map(function (x) { return x + '\t' + topicLabel(x).toLowerCase(); }).join('|'),
      p: (r.people || []).map(function (x) { return slug(x) + '\t' + String(x).toLowerCase(); }).join('|'),
      c: (r.companies || []).map(function (x) { return slug(x) + '\t' + String(x).toLowerCase(); }).join('|'),
      visible: true, raw: r,
    };
    it.hay = (r.title + ' ' + r.summary + ' ' + it.src + ' ' + it.t + ' ' + it.p + ' ' + it.c).toLowerCase();
    return it;
  }
  function buildArchiveEl(it) {
    if (it.el) return;
    var r = it.raw, cls = it.ty.split(' ')[0];
    var el = doc.createElement('article');
    el.className = 'it'; el.id = it.id;
    el.dataset.id = it.id; el.dataset.date = it.date;
    var chips = (r.topics || []).map(function (x) {
      return '<a class="chip" data-tok="t:' + escHtml(x) + '" href="?topic=' + encodeURIComponent(x) + '">#' + escHtml(topicLabel(x).toLowerCase()) + '</a>';
    }).concat((r.people || []).map(function (x) {
      return '<a class="chip" data-tok="p:' + escHtml(slug(x)) + '" href="?person=' + encodeURIComponent(slug(x)) + '">@' + escHtml(String(x).toLowerCase()) + '</a>';
    })).concat((r.companies || []).map(function (x) {
      return '<a class="chip" data-tok="c:' + escHtml(slug(x)) + '" href="?company=' + encodeURIComponent(slug(x)) + '">+' + escHtml(String(x).toLowerCase()) + '</a>';
    })).join('');
    el.innerHTML =
      '<div class="row" tabindex="-1">' +
      '<span class="c-st">·</span>' +
      '<span class="c-ty ty-' + cls + '">' + TY_CODE[cls] + '</span>' +
      '<span class="c-src">' + escHtml(it.srcName) + '</span>' +
      '<span class="c-tt"><b>' + escHtml(r.title) + '</b><span class="ol"> — ' + escHtml(r.summary) + '</span></span>' +
      '<span class="c-age">' + escHtml(it.date.slice(5)) + '</span>' +
      '</div>' +
      '<div class="det">' +
      '<div class="d-meta"><a class="d-srclnk" data-tok="s:' + escHtml(slug(r.source)) + '" href="?source=' + encodeURIComponent(slug(r.source)) + '">' + escHtml(it.srcName) + '</a> · <span class="ty-' + cls + ' d-tycode">' + TY_CODE[cls] + '</span> · ' + escHtml(it.date) + '</div>' +
      '<h2 class="d-title"><a href="' + escHtml(r.url) + '" target="_blank" rel="noopener">' + escHtml(r.title) + ' <span class="up">↗</span></a></h2>' +
      '<p class="d-sum">' + escHtml(r.summary) + '</p>' +
      (chips ? '<div class="d-chips">' + chips + '</div>' : '') +
      '<a class="d-open-day" href="../d/' + escHtml(it.date) + '/#' + escHtml(it.id) + '">→ open in day tape</a>' +
      '<div class="d-act"><a class="act" href="' + escHtml(r.url) + '" target="_blank" rel="noopener">OPEN ↗</a><button class="act act-done" type="button">✓ DONE</button><button class="act act-star" type="button">★ STAR</button></div>' +
      '</div>';
    it.el = el; it.det = el.querySelector('.det');
  }
  var ARCHIVE_CAP = 500;
  function applyFilterArchive() {
    if (!archive.loaded) return;
    var pq = parseQuery(input.value);
    fbar.classList.toggle('on', !!input.value.trim());
    paramsFromQuery();
    if (pq.empty && allTypesOn() && !hideDone) {
      items = [];
      rowsEl.textContent = '';
      listEmpty.textContent = 'type to filter ' + archive.data.length + ' items · e.g. t:ai from:2026-06-01';
      listEmpty.hidden = false;
      fcount.textContent = '';
      setSel(null, false);
      updateStatus();
      return;
    }
    var all = archive.data.map(function (r, i) { return archive.items[i]; });
    var matched = all.filter(function (it) {
      return typeOk(it) && !(hideDone && isDone(it)) && matchItem(it, pq);
    });
    matched.sort(sortCmp);
    var show = matched.slice(0, ARCHIVE_CAP);
    var frag = doc.createDocumentFragment();
    show.forEach(function (it) {
      buildArchiveEl(it);
      it.visible = true;
      glyph(it);
      frag.appendChild(it.el);
    });
    if (sel && show.indexOf(sel) < 0) { sel = null; renderPane(null); }
    rowsEl.textContent = '';
    rowsEl.appendChild(frag);
    if (sel) sel.el.classList.add('sel');
    items = show;
    fcount.textContent = matched.length + '/' + archive.data.length;
    if (!matched.length) {
      listEmpty.textContent = '0/' + archive.data.length + ' · no match for "' + input.value.trim() + '" · esc clears';
      listEmpty.hidden = false;
    } else if (matched.length > ARCHIVE_CAP) {
      listEmpty.textContent = '+' + (matched.length - ARCHIVE_CAP) + ' more · refine the filter';
      listEmpty.hidden = false;
    } else listEmpty.hidden = true;
    updateStatus();
  }
  function loadArchive() {
    sbleft.textContent = 'loading index…';
    fetch('/data/search.json').then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (data) {
      archive.data = data;
      archive.items = data.map(buildArchiveItem);
      archive.loaded = true;
      var q = tokFromParams();
      if (q && input) { input.value = q; }
      applyFilterArchive();
      updateStatus();
    }).catch(function () {
      archive.failed = true;
      sbleft.innerHTML = 'index unavailable · <button class="sb-btn" id="retrybtn" type="button">retry</button>';
      var rb = $('retrybtn');
      if (rb) rb.addEventListener('click', loadArchive);
      listEmpty.textContent = 'index unavailable · retry from the status bar';
      listEmpty.hidden = false;
    });
  }
  function initArchive() {
    try { archive.topicLabels = JSON.parse($('topiclabels').textContent); } catch (e) { }
    loadArchive();
  }

  /* ---------- briefing deck ---------- */
  var audio = $('briefaudio'), deckbtn = $('deckbtn'), decktime = $('decktime'), deckfill = $('deckfill');
  function fmtT(s) {
    if (!isFinite(s)) return '–:––';
    s = Math.floor(s);
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }
  function paintDeck() {
    if (!audio) return;
    var d = audio.duration;
    decktime.textContent = fmtT(audio.currentTime) + '/' + fmtT(d);
    deckfill.style.width = (d ? (audio.currentTime / d) * 100 : 0) + '%';
    deckbtn.textContent = audio.paused ? '▶' : '⏸';
  }
  function toggleBriefAudio() {
    if (!audio) return;
    if (audio.paused) audio.play(); else audio.pause();
  }
  if (audio) {
    ['play', 'pause', 'timeupdate', 'loadedmetadata', 'ended'].forEach(function (ev) {
      audio.addEventListener(ev, paintDeck);
    });
    deckbtn.addEventListener('click', toggleBriefAudio);
  }

  /* ---------- morning brief text ---------- */
  var briefrow = $('briefrow'), brieftg = $('brieftg');
  function toggleBriefText() {
    if (!briefrow) return;
    var open = briefrow.classList.toggle('open');
    if (brieftg) brieftg.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (briefrow) briefrow.addEventListener('click', function (e) {
    if (e.target.closest('a')) return;
    toggleBriefText();
  });

  /* ---------- help ---------- */
  function showHelp(on) {
    help.hidden = !on; helpback.hidden = !on;
  }
  helpback.addEventListener('click', function () { showHelp(false); });
  $('helpbtn').addEventListener('click', function () { showHelp(help.hidden); });
  $('themebtn').addEventListener('click', toggleTheme);

  /* ---------- filter events ---------- */
  function appendToken(tok) {
    var v = input.value.trim();
    if (v.split(/\s+/).indexOf(tok) < 0) input.value = (v ? v + ' ' : '') + tok + ' ';
    applyFilter();
    if (isDesktop()) input.focus();
  }
  if (input) {
    input.addEventListener('input', applyFilter);
    input.addEventListener('focus', function () { fbar.classList.add('show-types'); });
    input.addEventListener('blur', function () {
      setTimeout(function () {
        if (!input.value.trim() && allTypesOn() && doc.activeElement !== input) fbar.classList.remove('show-types');
      }, 150);
    });
  }
  if (typesEl) {
    typesEl.addEventListener('pointerdown', function (e) { e.preventDefault(); }); // keep filter focus
    typesEl.addEventListener('click', function (e) {
      var b = e.target.closest('.tychip'); if (!b) return;
      toggleType(b.dataset.ty);
    });
  }

  /* ---------- row + detail events ---------- */
  function itemOf(el) {
    var itEl = el.closest('.it'); if (!itEl) return null;
    for (var i = 0; i < items.length; i++) if (items[i].el === itEl) return items[i];
    return null;
  }
  doc.addEventListener('click', function (e) {
    var chip = e.target.closest('.chip, .d-srclnk');
    if (chip && chip.dataset.tok) { e.preventDefault(); appendToken(chip.dataset.tok); return; }
    var act = e.target.closest('.act-done, .act-star');
    if (act) {
      // act row lives in .det inside the item (mobile) — pane clones have it hidden
      var it = itemOf(act) || sel;
      if (it) { act.classList.contains('act-done') ? toggleDone(it, false) : toggleStar(it); }
      return;
    }
    var row = e.target.closest('.row');
    if (row && rowsEl.contains(row)) {
      var it2 = itemOf(row);
      if (it2) {
        setSel(it2, false);
        if (!isDesktop()) openAccordion(it2);
      }
    }
  });
  rowsEl.addEventListener('dblclick', function (e) {
    var row = e.target.closest('.row'); if (!row) return;
    var it = itemOf(row);
    if (it) window.open(it.url, '_blank', 'noopener');
  });

  /* ---------- swipe (mobile) ---------- */
  var sw = null;
  rowsEl.addEventListener('touchstart', function (e) {
    if (isDesktop()) return;
    var itEl = e.target.closest('.it'); if (!itEl) return;
    sw = {
      itEl: itEl, row: itEl.querySelector('.row'),
      x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, active: false, under: null,
    };
  }, { passive: true });
  rowsEl.addEventListener('touchmove', function (e) {
    if (!sw) return;
    var dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
    if (!sw.active) {
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) { if (Math.abs(dy) > 12) sw = null; return; }
      sw.active = true;
      var u = doc.createElement('div');
      u.className = 'sw';
      sw.itEl.insertBefore(u, sw.itEl.firstChild);
      sw.under = u;
    }
    sw.dx = dx;
    sw.under.className = 'sw ' + (dx > 0 ? 'sw-done' : 'sw-star');
    sw.under.textContent = dx > 0 ? '✓ DONE' : '★ STAR';
    sw.row.style.transform = 'translateX(' + dx + 'px)';
    e.preventDefault();
  }, { passive: false });
  rowsEl.addEventListener('touchend', function () {
    if (!sw) return;
    var s = sw; sw = null;
    if (!s.active) return;
    s.row.style.transition = 'transform 120ms';
    s.row.style.transform = '';
    setTimeout(function () {
      s.row.style.transition = '';
      if (s.under) s.under.remove();
    }, 130);
    var it = itemOf(s.itEl);
    if (!it) return;
    if (s.dx > 56) { toggleDone(it, false); flash(it); }
    else if (s.dx < -56) { toggleStar(it); flash(it); }
  });

  /* ---------- keyboard ---------- */
  var pendingG = 0;
  doc.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!help.hidden) {
      if (e.key === 'Escape' || e.key === '?') { showHelp(false); e.preventDefault(); }
      return;
    }
    var inInput = e.target === input;
    if (e.target !== input && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (inInput) {
      if (e.key === 'Escape') { input.value = ''; applyFilter(); input.blur(); e.preventDefault(); }
      else if (e.key === 'Enter') { input.blur(); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { move(1); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { move(-1); e.preventDefault(); }
      return;
    }
    var k = e.key, handled = true;
    var g = pendingG; pendingG = 0;
    switch (k) {
      case 'j': case 'ArrowDown': move(1); break;
      case 'k': case 'ArrowUp': move(-1); break;
      case 'J': move(10); break;
      case 'K': move(-10); break;
      case 'g':
        if (g && Date.now() - g < 600) { var v = visibleItems(); if (v.length) setSel(v[0]); }
        else pendingG = Date.now();
        break;
      case 'G': var v2 = visibleItems(); if (v2.length) setSel(v2[v2.length - 1]); break;
      case 'o': case 'Enter': if (sel) window.open(sel.url, '_blank', 'noopener'); break;
      case 'x': if (sel) toggleDone(sel, true); break;
      case 's': if (sel) toggleStar(sel); break;
      case 'u': undo(); break;
      case 'z': hideDone = !hideDone; sset('tape:hideDone', hideDone); applyFilter(); break;
      case '1': case '2': case '3': case '4': case '5': toggleType(TY[+k - 1]); break;
      case '0': clearTypes(); break;
      case '/': input.focus(); break;
      case 'Escape':
        if (input.value) { input.value = ''; applyFilter(); }
        else if (sel) setSel(null, false);
        break;
      case 'S': cycleSort(); break;
      case '[': var pd = $('prevday'); if (pd) location.href = pd.href; break;
      case ']': var nd = $('nextday'); if (nd) location.href = nd.href; break;
      case 't': location.href = rel || './'; break;
      case 'a': if (page !== 'archive') location.href = rel + 'archive/'; break;
      case 'b': toggleBriefAudio(); break;
      case 'B': toggleBriefText(); break;
      case '\\': toggleTheme(); break;
      case '?': showHelp(true); break;
      default:
        if (k.length === 1 && input) {
          input.focus();
          input.value += k;
          applyFilter();
        } else handled = false;
    }
    if (handled) e.preventDefault();
  });

  /* ---------- boot ---------- */
  paintTypes();
  if (page === 'archive') initArchive(); else initDay();
  updateStatus();

  // deep link: #<id8> → select, open, center
  var hash = location.hash.slice(1);
  if (hash && page === 'day') {
    var target = null;
    items.forEach(function (it) { if (it.id === hash) target = it; });
    if (target) {
      setSel(target, false);
      if (!isDesktop()) openAccordion(target);
      target.el.scrollIntoView({ block: 'center' });
    }
  }
})();
