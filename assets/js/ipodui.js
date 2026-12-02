/* =========================================================
   圆盘模拟器
   用一个可操作的单色屏复现手册记载的界面层级与按键行为：
   主菜单 → Browse → 曲目列表 → Now Playing；
   另有 Playlists、Settings（shuffle / repeat / EQ / 背光）与 About。
   拖动圆环 = 滚动；MENU 返回；SELECT 进入；▶❙❙ 播放；◀◀ ▶▶ 换曲。
   ========================================================= */
(function () {
  'use strict';

  var host = document.getElementById('ipodScreen');
  if (!host) return;

  var wheel = document.getElementById('wheel');
  var cap = document.getElementById('ipodCap');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- 数据 ---------------- */
  var SONGS = [
    { t: 'Berceuse Op. 57', a: 'Scribe Tribe', al: 'In Session', len: 214 },
    { t: 'Girlfriend in S…', a: 'The Muted', al: 'Single', len: 178 },
    { t: 'Meinicke', a: 'Kraftwerk', al: 'Archive', len: 243 },
    { t: 'My Voices Lik…', a: 'Low Ceiling', al: 'Demos', len: 199 },
    { t: 'Original Spin', a: 'Scribe Tribe', al: 'In Session', len: 224 },
    { t: "You're a Pill", a: 'The Muted', al: 'Single', len: 165 }
  ];
  var PLAYLISTS = ['Classical', 'Electronic', 'untitled playlist'];

  var S = {
    stack: ['root'],
    sel: { root: 1, browse: 2, playlists: 0, songs: 4, settings: 0, about: 0 },
    track: 4,
    playing: false,
    prog: 0.62,
    settings: { Shuffle: 'Off', Repeat: 'Off', EQ: 'Off', Backlight: 'Off' }
  };

  function top() { return S.stack[S.stack.length - 1]; }

  /* ---------------- 各层定义 ---------------- */
  function rows() {
    var k = top();
    if (k === 'root') {
      return [
        { t: 'Playlists', go: 'playlists' },
        { t: 'Browse', go: 'browse' },
        { t: 'Extras', go: 'extras' },
        { t: 'Settings', go: 'settings' },
        { t: 'About', go: 'about' }
      ];
    }
    if (k === 'browse') {
      return [
        { t: 'Artists', go: 'songs' },
        { t: 'Albums', go: 'songs' },
        { t: 'Songs', go: 'songs' },
        { t: 'Genres', go: 'songs' },
        { t: 'Composers', go: 'songs' }
      ];
    }
    if (k === 'playlists') {
      return PLAYLISTS.map(function (p) { return { t: p, go: 'songs' }; });
    }
    if (k === 'songs') {
      return SONGS.map(function (s, i) { return { t: s.t, go: 'now', i: i }; });
    }
    if (k === 'settings') {
      return Object.keys(S.settings).map(function (n) {
        return { t: n, val: S.settings[n], toggle: n };
      });
    }
    return [];
  }

  function listLength() {
    var k = top();
    if (k === 'about' || k === 'extras') return 0;
    return rows().length;
  }

  /* ---------------- 渲染 ---------------- */
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function render() {
    var k = top();
    var html = '';

    if (k === 'now') {
      var s = SONGS[S.track];
      var played = Math.round(s.len * S.prog);
      html = '<div class="lcd-title">iPod</div>' +
        '<div class="np">' +
        '<div class="np-pos">' + (S.track + 1) + ' of ' + SONGS.length + '</div>' +
        '<div class="np-main">' +
        '<div class="np-title">' + esc(s.t) + '</div>' +
        '<div class="np-artist">' + esc(s.a) + '</div>' +
        '<div class="np-album">' + esc(s.al) + '</div>' +
        '</div>' +
        '<div class="np-foot">' +
        '<div class="np-bar"><i style="width:' + (S.prog * 100).toFixed(1) + '%"></i></div>' +
        '<div class="np-time"><span>' + fmt(played) + '</span><span>' + (S.playing ? '▶' : '❙❙') + ' −' + fmt(s.len - played) + '</span></div>' +
        '</div>' +
        '</div>';
      host.innerHTML = html;
      cap.textContent = 'Now Playing · ' + (S.playing ? '播放中' : '已暂停');
      return;
    }

    if (k === 'about') {
      host.innerHTML = '<div class="lcd-title">iPod</div><div class="np">' +
        '<div class="np-title">iPod</div>' +
        '<div class="np-artist">1,000 songs</div>' +
        '<div class="np-album">5 GB</div>' +
        '<div class="np-pos" style="text-align:center;margin-top:8px">2001</div>' +
        '</div>';
      cap.textContent = 'About · 容量与曲数取自发布页 [1]';
      return;
    }

    if (k === 'extras') {
      host.innerHTML = '<div class="lcd-title">iPod</div><div class="np">' +
        '<div class="np-title">Extras</div>' +
        '<div class="np-album" style="margin-top:6px">本例未展开</div>' +
        '</div>';
      cap.textContent = 'Extras · 不在本文论证范围内';
      return;
    }

    var list = rows();
    var sel = Math.min(S.sel[k] || 0, list.length - 1);
    S.sel[k] = Math.max(0, sel);
    html = '<div class="lcd-title">' + titleOf(k) + '</div><ul class="lcd-list">';
    list.forEach(function (r, i) {
      var cls = i === S.sel[k] ? 'lcd-sel' : '';
      var tail = r.val ? '<span class="arr">' + r.val + '</span>' : (r.go ? '<span class="arr">›</span>' : '');
      html += '<li class="' + cls + '"><span>' + esc(r.t) + '</span>' + tail + '</li>';
    });
    html += '</ul>';
    host.innerHTML = html;
    cap.textContent = titleOf(k) + ' · 第 ' + (S.sel[k] + 1) + ' / ' + list.length + ' 项';
  }

  function titleOf(k) {
    return { root: 'iPod', browse: 'Browse', playlists: 'Playlists', songs: 'Songs', settings: 'Settings' }[k] || 'iPod';
  }
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }

  /* ---------------- 动作 ---------------- */
  function move(d) {
    var k = top();
    var n = listLength();
    if (!n) return;
    S.sel[k] = (S.sel[k] + d + n) % n;
    render();
  }

  function press(key) {
    var k = top();
    if (key === 'menu') {
      if (S.stack.length > 1) {
        S.stack.pop();
        render();
      } else {
        flash('已在主菜单');
      }
      return;
    }
    if (key === 'select') {
      if (k === 'settings') {
        var name = rows()[S.sel[k]].toggle;
        S.settings[name] = S.settings[name] === 'Off' ? 'On' : 'Off';
        render();
        return;
      }
      if (k === 'extras') { flash('本例未展开 Extras'); return; }
      if (k === 'about') { flash('About 为信息页'); return; }
      if (k === 'now') {
        S.playing = !S.playing;
        render();
        return;
      }
      var r = rows()[S.sel[k]];
      if (r && r.go) {
        if (r.go === 'now') {
          S.track = r.i;
          S.prog = 0.12;
          S.playing = true;
        }
        if (r.go === 'settings' || r.go === 'about' || r.go === 'extras') S.sel[r.go] = 0;
        S.stack.push(r.go);
        render();
      }
      return;
    }
    if (key === 'prev' || key === 'next') {
      var d = key === 'next' ? 1 : -1;
      S.track = (S.track + d + SONGS.length) % SONGS.length;
      S.prog = 0;
      if (top() === 'now') render();
      else flash((d > 0 ? '下一曲' : '上一曲') + ' · ' + SONGS[S.track].t);
      return;
    }
    if (key === 'play') {
      if (top() === 'now') {
        S.playing = !S.playing;
        render();
      } else {
        S.stack.push('now');
        S.playing = true;
        render();
      }
    }
  }

  var flashEl = null, flashTimer = null;
  function flash(msg) {
    if (!cap) return;
    if (!flashEl) flashEl = cap;
    cap.dataset.msg = msg;
    cap.textContent = msg;
    cap.classList.add('is-flash');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () {
      cap.classList.remove('is-flash');
      render();
    }, 1200);
  }

  /* ---------------- 指针：点按与拖动 ---------------- */
  var down = false, dragging = false, startY = 0, acc = 0, moved = false;

  if (wheel) {
    wheel.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      down = true; dragging = false; moved = false;
      startY = e.clientY; acc = 0;
      wheel.classList.add('is-hold');
    });

    wheel.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dy = e.clientY - startY;
      if (!dragging && Math.abs(dy) > 7) dragging = true;
      if (!dragging) return;
      moved = true;
      acc += dy;
      startY = e.clientY;
      var step = 24;
      while (Math.abs(acc) >= step) {
        move(acc > 0 ? 1 : -1);
        acc += acc > 0 ? -step : step;
      }
    });

    function endDrag() {
      if (!down) return;
      down = false;
      wheel.classList.remove('is-hold');
      if (dragging) {
        // 拖动结束后吞掉紧随其后的 click
        var swallow = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
        wheel.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(function () {
          wheel.removeEventListener('click', swallow, true);
        }, 0);
      }
      dragging = false;
    }
    wheel.addEventListener('pointerup', endDrag);
    wheel.addEventListener('pointercancel', endDrag);
    wheel.addEventListener('pointerleave', function () { if (down) endDrag(); });

    // 键盘：方向键也能操作
    wheel.setAttribute('tabindex', '0');
    wheel.addEventListener('keydown', function (e) {
      var map = { ArrowUp: -1, ArrowDown: 1 };
      if (map[e.key]) { e.preventDefault(); move(map[e.key]); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press('select'); }
      else if (e.key === 'Backspace' || e.key === 'Escape') { e.preventDefault(); press('menu'); }
    });

    // 滚轮：在圆盘上滚动等于转动圆环
    wheel.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      move(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  }

  document.querySelectorAll('.hot').forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-key');
      b.classList.add('is-fire');
      setTimeout(function () { b.classList.remove('is-fire'); }, 220);
      press(key);
    });
  });

  /* ---------------- 播放进度 ---------------- */
  var last = performance.now();
  function tick(now) {
    var dt = (now - last) / 1000;
    last = now;
    if (S.playing && top() === 'now' && !reduce) {
      S.prog += dt / SONGS[S.track].len;
      if (S.prog >= 1) {
        S.track = (S.track + 1) % SONGS.length;
        S.prog = 0;
      }
      var bar = host.querySelector('.np-bar i');
      if (bar) bar.style.width = (S.prog * 100).toFixed(1) + '%';
      var times = host.querySelectorAll('.np-time span');
      if (times.length === 2) {
        var s = SONGS[S.track], played = Math.round(s.len * S.prog);
        times[0].textContent = fmt(played);
        times[1].textContent = '▶ −' + fmt(s.len - played);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  render();
})();
