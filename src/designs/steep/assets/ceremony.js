/* STEEP ceremony: scene flipping, gestures, audio rite, day index, hold. */
(function () {
  'use strict';
  var DD = JSON.parse(document.getElementById('day-data').textContent);
  var N = DD.n, FIN = N + 1;
  var scenes = [].slice.call(document.querySelectorAll('.scene'));
  var root = document.documentElement;
  var topstrip = document.getElementById('topstrip');
  var pfill = document.getElementById('pfill');
  var psegs = [].slice.call(document.querySelectorAll('.pseg'));
  var plDay = document.getElementById('pl-day');
  var plCount = document.getElementById('pl-count');
  var overlay = document.getElementById('index');
  var pill = document.getElementById('minipill');
  var audio = document.getElementById('brief-audio');
  var hint = document.getElementById('hint');
  var cur = 0, booted = false, pillDismissed = false;
  var FINE = matchMedia('(hover: hover) and (pointer: fine)');

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function held() { try { return JSON.parse(ls('steep.held') || '[]'); } catch (e) { return []; } }

  // ---------- scene flipping ----------

  function clampChips(scene) {
    if (scene.dataset.clamped) return;
    scene.dataset.clamped = '1';
    var box = scene.querySelector('.chips');
    if (!box) return;
    var kids = [].slice.call(box.children);
    if (kids.length < 3) return;
    var top0 = kids[0].offsetTop, rowH = 0, cutAt = -1;
    for (var i = 1; i < kids.length; i++) {
      var dy = kids[i].offsetTop - top0;
      if (dy > 0 && !rowH) rowH = dy;
      if (rowH && dy >= rowH * 2) { cutAt = i; break; }
    }
    if (cutAt < 0) return;
    var hiddenKids = kids.slice(cutAt);
    hiddenKids.forEach(function (k) { k.style.display = 'none'; });
    var more = document.createElement('button');
    more.className = 'chip more';
    more.textContent = '+' + hiddenKids.length;
    more.addEventListener('click', function () {
      hiddenKids.forEach(function (k) { k.style.display = ''; });
      more.remove();
    });
    box.appendChild(more);
  }

  function updateProgress() {
    var filled = cur === 0 ? 0 : cur >= FIN ? N : cur;
    if (pfill) pfill.style.transform = 'scaleX(' + (N ? filled / N : 0) + ')';
    psegs.forEach(function (s, i) { s.classList.toggle('on', i < filled); });
    if (cur === 0) {
      plDay.hidden = true;
      plCount.textContent = N + ' ITEMS';
    } else {
      plDay.hidden = false;
      plCount.textContent = (cur >= FIN ? N : cur) + ' OF ' + N;
    }
  }

  function updatePill() {
    if (!audio || !pill) return;
    var show = !audio.paused && cur !== 0 && !pillDismissed;
    pill.hidden = !show;
    pill.classList.remove('fade');
  }

  function hashFor(i) { return i === 0 ? '#0' : i >= FIN ? '#fin' : '#' + i; }

  function show(i, opts) {
    opts = opts || {};
    i = Math.max(0, Math.min(FIN, i));
    if (booted && i === cur) return;
    closeIndex(false);
    var prev = cur, old = scenes[prev], next = scenes[i];
    cur = i;
    root.style.setProperty('--dx', (i >= prev ? 14 : -14) + 'px');
    scenes.forEach(function (s) { s.classList.remove('leave', 'enter'); });
    if (booted && opts.animate !== false) {
      old.classList.remove('active');
      old.classList.add('leave');
      next.classList.add('active', 'enter');
      setTimeout(function () { old.classList.remove('leave'); next.classList.remove('enter'); }, 350);
    } else {
      scenes.forEach(function (s) { s.classList.remove('active'); });
      next.classList.add('active');
    }
    next.scrollTop = 0;
    requestAnimationFrame(function () { clampChips(next); });
    updateProgress();
    updatePill();
    if (i >= 1 && i <= N) lsSet('steep.pos.' + DD.date, String(i));
    if (i === FIN) { lsSet('steep.done.' + DD.date, '1'); refreshFinHeld(); }
    if (opts.push === false) history.replaceState(null, '', hashFor(i));
    else if (location.hash !== hashFor(i)) location.hash = hashFor(i);
    if (i === 1 && !ls('steep.hinted') && hint) {
      lsSet('steep.hinted', '1');
      hint.hidden = false;
      setTimeout(function () { hint.classList.add('fade'); }, 3000);
      setTimeout(function () { hint.hidden = true; }, 3700);
    }
    booted = true;
  }

  function parseHash() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!h) return null;
    if (h === 'index') return 'index';
    if (h === 'fin' || h === 'sfin') return FIN;
    var m = h.match(/^i-([0-9a-f]{8})$/);
    if (m) {
      var sc = document.querySelector('.scene[data-id8="' + m[1] + '"]');
      return sc ? Number(sc.dataset.i) : null;
    }
    m = h.match(/^s?(\d+)$/);
    return m ? Number(m[1]) : null;
  }

  window.addEventListener('hashchange', function () {
    var t = parseHash();
    if (t === 'index') { openIndex(); return; }
    if (t === null) t = 0;
    if (t !== cur) show(t, { push: false });
  });

  // ---------- day index overlay ----------

  function openIndex() {
    if (!overlay) return;
    var hs = held();
    [].slice.call(overlay.querySelectorAll('.idx-row')).forEach(function (row) {
      var i = Number(row.dataset.i);
      row.classList.toggle('read', i < cur);
      row.classList.toggle('current', i === cur);
      row.classList.toggle('held', hs.indexOf(row.dataset.id8) !== -1);
    });
    overlay.hidden = false;
    history.replaceState(null, '', '#index');
  }
  function closeIndex(fix) {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    if (fix !== false) history.replaceState(null, '', hashFor(cur));
  }
  if (overlay) {
    overlay.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { closeIndex(); return; }
      var row = e.target.closest('.idx-row');
      if (row) { e.preventDefault(); overlay.hidden = true; show(Number(row.dataset.i)); }
    });
  }
  plCount.addEventListener('click', function () {
    if (overlay.hidden) openIndex(); else closeIndex();
  });

  // ---------- hold ----------

  function toggleHold(id8) {
    if (!id8) return;
    var hs = held(), at = hs.indexOf(id8);
    if (at === -1) hs.push(id8); else hs.splice(at, 1);
    lsSet('steep.held', JSON.stringify(hs));
    refreshHoldButtons();
    refreshFinHeld();
  }
  function refreshHoldButtons() {
    var hs = held();
    [].slice.call(document.querySelectorAll('.hold-btn')).forEach(function (b) {
      var on = hs.indexOf(b.dataset.id8) !== -1;
      b.classList.toggle('held', on);
      b.querySelector('.hold-label').textContent = on ? 'Held ✓' : 'Hold';
    });
  }
  function refreshFinHeld() {
    var btn = document.getElementById('fin-held');
    if (!btn) return;
    var hs = held();
    var today = scenes.filter(function (s) { return s.dataset.id8 && hs.indexOf(s.dataset.id8) !== -1; }).length;
    btn.hidden = !today;
    if (today) btn.textContent = 'Review ' + today + ' held item' + (today === 1 ? '' : 's') + ' →';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.hold-btn');
    if (b) toggleHold(b.dataset.id8);
  });

  // ---------- audio rite ----------

  var rite = document.getElementById('rite');
  var riteMeta = document.getElementById('rite-meta');
  var mpTime = document.getElementById('mp-time');
  function fmtT(s) {
    s = Math.max(0, Math.round(s));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  if (audio && rite) {
    rite.addEventListener('click', function () {
      if (audio.paused) { pillDismissed = false; audio.play(); }
      else audio.pause();
    });
    audio.addEventListener('loadedmetadata', function () {
      if (audio.paused && riteMeta) riteMeta.textContent = 'Morning briefing · ' + fmtT(audio.duration);
    });
    function syncIcons() {
      var playing = !audio.paused;
      rite.querySelector('.ri-play').hidden = playing;
      rite.querySelector('.ri-pause').hidden = !playing;
      rite.setAttribute('aria-label', playing ? 'Pause morning briefing' : 'Play morning briefing');
      if (pill) {
        pill.querySelector('.mp-pause').hidden = !playing;
        pill.querySelector('.mp-play').hidden = playing;
      }
      updatePill();
    }
    audio.addEventListener('play', syncIcons);
    audio.addEventListener('pause', syncIcons);
    audio.addEventListener('timeupdate', function () {
      if (!audio.duration) return;
      var rem = '−' + fmtT(audio.duration - audio.currentTime);
      rite.style.setProperty('--p', audio.currentTime / audio.duration);
      if (riteMeta) riteMeta.textContent = 'Morning briefing · ' + rem;
      if (mpTime) mpTime.textContent = 'Briefing ' + rem;
    });
    audio.addEventListener('ended', function () {
      rite.style.setProperty('--p', 0);
      if (riteMeta) riteMeta.textContent = 'Morning briefing · ' + fmtT(audio.duration);
      if (pill && !pill.hidden) {
        pill.classList.add('fade');
        setTimeout(function () { pill.hidden = true; pill.classList.remove('fade'); }, 450);
      }
    });
    document.getElementById('mp-toggle').addEventListener('click', function () {
      if (audio.paused) audio.play(); else audio.pause();
    });
    document.getElementById('mp-x').addEventListener('click', function () {
      audio.pause();
      pillDismissed = true;
      pill.hidden = true;
    });
    var replay = document.getElementById('replay');
    if (replay) replay.addEventListener('click', function () {
      pillDismissed = false;
      audio.currentTime = 0;
      audio.play();
    });
  } else if (document.getElementById('replay')) {
    document.getElementById('replay').style.display = 'none';
  }

  // ---------- cover state ----------

  (function initCover() {
    var begin = document.getElementById('begin');
    if (!begin) return;
    var pos = Number(ls('steep.pos.' + DD.date) || 0);
    var done = ls('steep.done.' + DD.date) === '1';
    var note = document.getElementById('done-note');
    var startover = document.getElementById('startover');
    if (done) {
      begin.textContent = 'Read again';
      begin.href = '#1';
      if (note) note.hidden = false;
    } else if (pos >= 1 && pos < N) {
      begin.textContent = 'Resume — ' + pos + ' of ' + N;
      begin.href = '#' + pos;
      if (startover) startover.hidden = false;
    }
    if (startover) startover.addEventListener('click', function () {
      lsDel('steep.pos.' + DD.date);
      show(1);
    });
  })();

  // ---------- input: keys ----------

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (overlay && !overlay.hidden) {
      if (e.key === 'Escape' || e.key === 'i') { e.preventDefault(); closeIndex(); }
      return;
    }
    switch (e.key) {
      case 'ArrowRight': case ' ': case 'j': e.preventDefault(); show(cur + 1); break;
      case 'ArrowLeft': case 'k': e.preventDefault(); show(cur - 1); break;
      case 'Home': e.preventDefault(); show(0); break;
      case 'End': e.preventDefault(); show(FIN); break;
      case 'i': e.preventDefault(); openIndex(); break;
      case 'Escape': if (cur > 0) show(0); break;
      case 'h': toggleHold(scenes[cur] && scenes[cur].dataset.id8); break;
      case 'o':
        var u = scenes[cur] && scenes[cur].dataset.url;
        if (u) window.open(u, '_blank', 'noopener');
        break;
      case '/': e.preventDefault(); location.href = DD.rel + 'search/'; break;
      case 't': cycleTheme(); break;
    }
  });

  // ---------- input: tap zones ----------

  document.addEventListener('click', function (e) {
    if (overlay && !overlay.hidden) return;
    if (!e.target.closest('.scene')) return;
    if (e.target.closest('a,button,summary,details,input,audio,label,.foot,.minipill')) return;
    var x = e.clientX / window.innerWidth;
    if (FINE.matches) {
      if (x > 0.85) show(cur + 1);
      else if (x < 0.15) show(cur - 1);
    } else {
      if (x > 0.45) show(cur + 1);
      else if (x < 0.20) show(cur - 1);
    }
  });

  // ---------- input: swipe ----------

  (function () {
    var sx = 0, sy = 0, dx = 0, tracking = false, horizontal = null, target = null;
    document.addEventListener('touchstart', function (e) {
      if (overlay && !overlay.hidden) return;
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      dx = 0; horizontal = null; tracking = true;
      target = scenes[cur];
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!tracking) return;
      dx = e.touches[0].clientX - sx;
      var dy = e.touches[0].clientY - sy;
      if (horizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        horizontal = Math.abs(dy) / (Math.abs(dx) || 1) < 0.5774; // angle < 30°
      }
      if (horizontal && target) {
        target.style.transform = 'translateX(' + Math.max(-24, Math.min(24, dx)) + 'px)';
        e.preventDefault();
      }
    }, { passive: false });
    document.addEventListener('touchend', function () {
      if (!tracking) return;
      tracking = false;
      if (target) target.style.transform = '';
      if (horizontal && Math.abs(dx) >= 48) show(cur + (dx < 0 ? 1 : -1));
      target = null;
    });
  })();

  // ---------- desktop edge chevrons ----------

  var chevL = document.getElementById('chevL'), chevR = document.getElementById('chevR');
  if (FINE.matches) {
    document.addEventListener('mousemove', function (e) {
      var x = e.clientX / window.innerWidth;
      chevL.classList.toggle('show', x < 0.15 && cur > 0);
      chevR.classList.toggle('show', x > 0.85 && cur < FIN);
    });
  }

  // ---------- theme ----------

  function applyTheme(mode) {
    if (mode === 'light' || mode === 'dark') root.setAttribute('data-theme', mode);
    else root.removeAttribute('data-theme');
    var dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    [].slice.call(document.querySelectorAll('meta[name=theme-color]')).forEach(function (m) {
      m.setAttribute('content', mode ? (dark ? '#0E1513' : '#F1F4F2') : (m.media.indexOf('dark') !== -1 ? '#0E1513' : '#F1F4F2'));
    });
  }
  function cycleTheme() {
    var curMode = ls('steep.theme');
    var next = curMode === 'light' ? 'dark' : curMode === 'dark' ? null : 'light';
    if (next) lsSet('steep.theme', next); else lsDel('steep.theme');
    applyTheme(next);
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

  // ---------- boot ----------

  if (matchMedia('(min-width: 720px)').matches) {
    [].slice.call(document.querySelectorAll('.notes')).forEach(function (d) { d.open = true; });
  }
  refreshHoldButtons();
  refreshFinHeld();
  var t0 = parseHash();
  if (t0 === 'index') { show(Number(ls('steep.pos.' + DD.date) || 0), { animate: false, push: false }); openIndex(); }
  else show(t0 === null ? 0 : t0, { animate: false, push: false });
})();
