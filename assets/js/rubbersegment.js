/* =========================================================
   RubberSegment（原生版，API 对齐 ReactBits 的 <RubberSegment />）
   items / defaultValue / onChange / trackColor / thumbColor /
   textColor / activeTextColor / size / radius / inset /
   equalSlots / stretch / squash / speed / glide / draggable
   这里用作顶部章节导航：滑块随滚动跟随、可拖动、拖到哪节跳哪节。
   ========================================================= */
(function () {
  'use strict';

  var DEFAULTS = {
    size: 'md',            // sm | md | lg
    radius: 10,
    inset: 3,
    equalSlots: true,
    stretch: 100,          // 轨道最大宽度（px 或 '100%'）
    squash: 3,             // 拉伸强度
    speed: 1,              // 动画速度倍率
    glide: 75,             // 位移过程的“滑行”比例
    draggable: true
  };

  var HEIGHTS = { sm: 30, md: 36, lg: 42 };
  var PAD = { sm: '6px 10px', md: '8px 14px', lg: '9px 16px' };

  function RubberSegment(root, opts) {
    if (!root) return null;
    var o = {};
    for (var k in DEFAULTS) o[k] = DEFAULTS[k];
    for (var j in opts) if (opts[j] !== undefined) o[j] = opts[j];

    var items = Array.prototype.slice.call(root.querySelectorAll('[data-nav], .rseg-item'));
    if (!items.length) return null;

    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- 结构 ---------- */
    root.classList.add('rseg');
    root.style.setProperty('--rseg-radius', o.radius + 'px');
    root.style.setProperty('--rseg-inset', o.inset + 'px');
    root.style.setProperty('--rseg-h', HEIGHTS[o.size] + 'px');
    if (o.trackColor) root.style.setProperty('--rseg-track', o.trackColor);
    if (o.textColor) root.style.setProperty('--rseg-text', o.textColor);
    if (o.activeTextColor) root.style.setProperty('--rseg-active-text', o.activeTextColor);
    root.classList.toggle('is-equal', !!o.equalSlots);
    if (o.stretch) root.style.setProperty('--rseg-max', typeof o.stretch === 'number' ? o.stretch + 'px' : o.stretch);

    var thumb = root.querySelector('.rseg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'rseg-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      root.insertBefore(thumb, root.firstChild);
    }
    if (o.thumbColor) thumb.style.background = o.thumbColor;

    items.forEach(function (a) {
      a.classList.add('rseg-item');
      a.style.padding = PAD[o.size] || PAD.md;
      a.setAttribute('draggable', 'false');   // 链接默认可拖拽，会触发 pointercancel
    });

    // 彻底关掉浏览器原生拖拽，否则拖动滑块会被中断
    root.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* ---------- 几何 ---------- */
    var geo = items.map(function () { return { x: 0, w: 0 }; });
    var active = -1;

    function measure() {
      var tr = root.getBoundingClientRect();
      items.forEach(function (a, i) {
        var r = a.getBoundingClientRect();
        geo[i] = { x: r.left - tr.left, w: r.width };
      });
    }

    /* ---------- 弹簧 ---------- */
    var st = { x: 0, w: 0, vx: 0, vw: 0, tx: 0, tw: 0, squash: 1, on: false };
    var raf = null, last = 0;

    function place(x, w, squash) {
      thumb.style.width = w + 'px';
      thumb.style.transform = 'translate3d(' + x + 'px,0,0) scaleX(' + squash + ')';
    }

    function snapTo(i) {
      var g = geo[i];
      if (!g) return;
      st.tx = g.x + o.inset * 0;
      st.tw = g.w;
    }

    function tick(now) {
      raf = null;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      var k = 260 * o.speed, c = 26 * Math.sqrt(o.speed);

      st.vx += (k * (st.tx - st.x) - c * st.vx) * dt;
      st.vw += (k * (st.tw - st.w) - c * st.vw) * dt;
      st.x += st.vx * dt;
      st.w += st.vw * dt;

      // 速度 → 拉伸（squash 越大越夸张）
      var v = Math.abs(st.vx) * 0.0016 * (o.squash / 3);
      var target = 1 + Math.min(0.15, v);
      st.squash += (target - st.squash) * Math.min(1, dt * 18);

      place(st.x, st.w, st.squash);

      if (Math.abs(st.vx) > 0.6 || Math.abs(st.vw) > 0.6 || Math.abs(st.squash - 1) > 0.002 ||
          Math.abs(st.tx - st.x) > 0.4 || Math.abs(st.tw - st.w) > 0.4) {
        raf = requestAnimationFrame(tick);
      } else {
        st.x = st.tx; st.w = st.tw; st.squash = 1;
        place(st.x, st.w, 1);
      }
    }

    function run() {
      if (reduce) { place(st.tx, st.tw, 1); return; }
      last = performance.now();
      if (!raf) raf = requestAnimationFrame(tick);
    }

    /* ---------- 选中 ---------- */
    var lockedUntil = 0;
    var settleTimer = null, hardTimer = null;

    // 导航自己引起的滚动结束前，不让滚动回调改选中项
    function holdUntilScrollEnds() {
      lockedUntil = Infinity;
      clearTimeout(settleTimer);
      clearTimeout(hardTimer);
      var onScroll = function () {
        clearTimeout(settleTimer);
        settleTimer = setTimeout(function () {
          lockedUntil = 0;
          window.removeEventListener('scroll', onScroll);
        }, 180);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      hardTimer = setTimeout(function () {
        lockedUntil = 0;
        window.removeEventListener('scroll', onScroll);
      }, 2600);
    }

    function setActive(index, silent) {
      // 拖动/点击之后的短暂锁：等页面滚动落位，避免被滚动回调来回改
      if (silent && performance.now() < lockedUntil) return;
      if (index < 0 || index >= items.length) {
        root.classList.add('is-idle');
        items.forEach(function (a) { a.classList.remove('is-active'); a.removeAttribute('aria-current'); });
        active = -1;
        return;
      }
      root.classList.remove('is-idle');
      items.forEach(function (a, i) {
        a.classList.toggle('is-active', i === index);
        if (i === index) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      if (index === active) return;          // 位置没变就不用再滑一次
      active = index;
      snapTo(index);
      // 一次跨多格时先压扁再弹出，像橡皮筋
      if (!reduce) {
        var dist = Math.abs(st.tx - st.x);
        if (dist > geo[index].w * 1.2) st.squash = 1 + Math.min(0.14, (dist / geo[index].w) * 0.035);
      }
      run();
      if (!silent && o.onChange) o.onChange(items[index].getAttribute('data-nav') || items[index].textContent, index);
    }

    /* ---------- 拖动 ---------- */
    if (o.draggable) {
      var down = false, dragging = false, grab = 0, startX = 0, lastX = 0, lastT = 0, vel = 0, moved = false;

      root.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        down = true; dragging = false; moved = false;
        measure();
        root.classList.remove('is-idle');
        grab = e.clientX - (geo[Math.max(0, active)].x);
        startX = e.clientX; lastX = e.clientX; lastT = performance.now(); vel = 0;
        root.classList.add('is-press');
      });

      root.addEventListener('pointermove', function (e) {
        if (!down) return;
        if (!dragging && Math.abs(e.clientX - startX) > 4) {
          dragging = true;
          root.classList.add('is-drag');
          try { root.setPointerCapture(e.pointerId); } catch (err) {}
        }
        if (!dragging) return;
        moved = true;
        var now = performance.now();
        var dt = Math.max(1, now - lastT);
        vel = (e.clientX - lastX) / dt * 1000;
        lastX = e.clientX; lastT = now;

        var x = e.clientX - grab;
        var min = geo[0].x, max = geo[geo.length - 1].x;
        x = Math.max(min, Math.min(max, x));

        // 指针下方的项文字同步变深，拖动时也读得清
        var under = 0, ud = 1e9;
        geo.forEach(function (g, k) {
          var d = Math.abs(g.x + g.w / 2 - x - (g.w / 2));
          if (g.x <= x + 4 && g.x + g.w > x + 4) { under = k; ud = 0; }
        });
        if (ud === 0) items.forEach(function (a, k) { a.classList.toggle('is-under', k === under); });
        st.x = x; st.tx = x;
        // 拖动时按速度拉伸，方向朝拖动的反方向
        var s = 1 + Math.min(0.16, Math.abs(vel) * 0.0007 * (o.squash / 3));
        st.squash = s;
        place(st.x, geo[Math.max(0, active)].w, st.squash);
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(function (n) { tick(n); }); }
      });

      function end(e) {
        if (!down) return;
        down = false;
        root.classList.remove('is-press', 'is-drag');
        items.forEach(function (a) { a.classList.remove('is-under'); });
        if (!dragging) return;
        dragging = false;

        // 取指针位置最近的格子
        var cx = e.clientX - root.getBoundingClientRect().left;
        var best = 0, bd = 1e9;
        geo.forEach(function (g, i) {
          var d = Math.abs(g.x + g.w / 2 - cx);
          if (d < bd) { bd = d; best = i; }
        });
        holdUntilScrollEnds();
        setActive(best, false);

        // 拖动结束后吞掉紧跟的 click，避免误触链接
        var swallow = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
        root.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(function () { root.removeEventListener('click', swallow, true); }, 0);
      }

      root.addEventListener('pointerup', end);
      root.addEventListener('pointercancel', end);
    }

    /* ---------- 点击 ---------- */
    items.forEach(function (a, i) {
      a.addEventListener('click', function () {
        holdUntilScrollEnds();
        setActive(i, true);
      });
      a.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') setActive(i, true);
      });
    });

    /* ---------- 尺寸变化 ---------- */
    measure();
    setActive(opts && opts.defaultIndex ? opts.defaultIndex : 0, true);
    place(st.tx, st.tw, 1);

    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function () {
        var prev = active;
        measure();
        if (prev >= 0) { st.x = geo[prev].x; st.w = geo[prev].w; snapTo(prev); place(st.tx, st.tw, 1); }
      });
      ro.observe(root);
    }
    window.addEventListener('resize', function () {
      measure();
      if (active >= 0) { snapTo(active); st.x = st.tx; st.w = st.tw; place(st.x, st.w, 1); }
    });

    return {
      setActive: setActive,
      get index() { return active; },
      items: items,
      _st: st,
      _geo: geo,
      _measure: measure
    };
  }

  window.RubberSegment = RubberSegment;
})();
