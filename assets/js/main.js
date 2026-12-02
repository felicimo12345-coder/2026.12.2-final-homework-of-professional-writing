/* =========================================================
   汇报网页交互
   纯原生实现：拆分文字、模糊入场、滚动揭示、计数、圆盘、菜单走查、
   同步情景、灯箱、章节导航
   ========================================================= */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- 1. 标题逐行上移 ---------- */
  function splitTitle(el) {
    var parts = el.innerHTML.split(/<br\s*\/?>/i);
    el.innerHTML = parts.map(function (t) {
      return '<span class="lnw"><span>' + t + '</span></span>';
    }).join('');
    requestAnimationFrame(function () { el.classList.add('is-in'); });
  }

  /* ---------- 2. 逐词模糊入场 ---------- */
  function blurText(el) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue.trim().length) nodes.push(n);
    }
    var idx = 0;
    nodes.forEach(function (node) {
      var parts = node.nodeValue.split(/(\s+)/);
      var frag = document.createDocumentFragment();
      parts.forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var groups = part.length > 6 && /[\u4e00-\u9fa5]/.test(part) ? groupCJK(part, 3) : [part];
        groups.forEach(function (g) {
          var s = document.createElement('span');
          s.className = 'w';
          s.textContent = g;
          s.style.transitionDelay = (idx++ * 16) + 'ms';
          frag.appendChild(s);
        });
      });
      node.parentNode.replaceChild(frag, node);
    });
  }
  function groupCJK(str, size) {
    var out = [];
    for (var i = 0; i < str.length; i += size) out.push(str.slice(i, i + size));
    return out;
  }

  /* ---------- 3. 滚动揭示 ---------- */
  function initReveal() {
    var items = $$('[data-reveal],[data-blur]');
    if (!('IntersectionObserver' in window) || reduce) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 4. 数字增长 ---------- */
  function initCounters() {
    var nums = $$('[data-count]');
    if (!nums.length) return;
    var run = function (el) {
      var target = parseFloat(el.getAttribute('data-count'));
      if (reduce) { el.textContent = target.toLocaleString('en-US'); return; }
      var start = performance.now();
      var dur = 1400;
      var tick = function (now) {
        var p = Math.min(1, (now - start) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * e).toLocaleString('en-US');
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) { nums.forEach(run); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
      });
    }, { threshold: 0.6 });
    nums.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 5. 光标高光 / 磁吸 / 倾斜 ---------- */
  function initPointerFx() {
    $$('[data-spotlight]').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });

    $$('[data-magnet]').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left - r.width / 2) * 0.18;
        var y = (e.clientY - r.top - r.height / 2) * 0.18;
        el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });

    $$('[data-tilt]').forEach(function (box) {
      var img = $('img', box);
      if (!img || reduce) return;
      box.style.transition = 'transform .5s cubic-bezier(.22,.61,.24,1)';
      box.addEventListener('pointermove', function (e) {
        var r = box.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width;
        var py = (e.clientY - r.top) / r.height;
        box.style.transform = 'perspective(1000px) rotateY(' + ((px - .5) * 7).toFixed(2) + 'deg) rotateX(' + ((.5 - py) * 6).toFixed(2) + 'deg)';
        box.style.setProperty('--mx', (px * 100) + '%');
        box.style.setProperty('--my', (py * 100) + '%');
      });
      box.addEventListener('pointerleave', function () {
        box.style.transform = '';
      });
    });
  }

  /* ---------- 6. 解密式文字 ---------- */
  function initDecrypt() {
    $$('[data-decrypt],.decrypt i').forEach(function (el) {
      var final = el.getAttribute('data-decrypt') || el.textContent;
      if (reduce) { el.textContent = final; return; }
      var glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/·—';
      var started = false;
      var start = function () {
        if (started) return;
        started = true;
        var t0 = performance.now();
        var dur = 1500;
        var tick = function (now) {
          var p = Math.min(1, (now - t0) / dur);
          var keep = Math.floor(p * final.length);
          var out = '';
          for (var i = 0; i < final.length; i++) {
            var c = final[i];
            if (c === ' ') { out += ' '; continue; }
            out += i < keep ? c : glyphs[Math.floor(Math.random() * glyphs.length)];
          }
          el.textContent = out;
          if (p < 1) requestAnimationFrame(tick);
          else el.textContent = final;
        };
        requestAnimationFrame(tick);
      };
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) {
          es.forEach(function (e) { if (e.isIntersecting) { start(); io.disconnect(); } });
        }, { threshold: 0.5 });
        io.observe(el);
      } else start();
    });
  }

  /* ---------- 7. 导航：进度、当前章节、键盘 ---------- */
  function initNav() {
    var bar = $('#progressBar');
    var num = $('#progressNum');
    var topbar = $('#topbar');
    var secs = $$('section[id]');
    var links = $$('.nav a');
    var ticking = false;
    var segIndex = -2;

    // 顶部导航换成 RubberSegment：滑块跟随滚动、可拖动
    var navEl = $('#mainNav');
    if (navEl && window.RubberSegment) {
      window.__rseg = window.RubberSegment(navEl, {
        defaultIndex: 0,
        size: 'md',
        radius: 10,
        inset: 3,
        equalSlots: true,
        stretch: 560,
        squash: 3,
        speed: 1,
        glide: 75,
        draggable: true,
        trackColor: 'var(--track)',
        thumbColor: 'var(--ember)',
        textColor: 'rgba(255,237,215,.56)',
        activeTextColor: '#1a1108',
        onChange: function (value) {
          var link = navEl.querySelector('[data-nav="' + value + '"]');
          var target = link && document.querySelector(link.getAttribute('href'));
          if (target) target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }

    function onScroll() {
      var st = window.pageYOffset || document.documentElement.scrollTop;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(1, st / h) : 0;
      if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
      if (num) num.textContent = Math.round(p * 100);
      if (topbar) topbar.classList.toggle('is-stuck', st > 10);

      var mark = st + window.innerHeight * 0.32;
      var current = null;
      secs.forEach(function (s) {
        if (s.offsetTop <= mark) current = s.id;
      });
      var idx = -1;
      links.forEach(function (a, i) {
        var on = a.getAttribute('data-nav') === current;
        a.classList.toggle('is-active', on);
        if (on) idx = i;
      });
      if (window.__rseg && idx !== segIndex) {
        window.__rseg.setActive(idx, true);
        segIndex = idx;
      }
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    onScroll();

    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if ($('#lightbox').classList.contains('is-open')) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var ids = ['top', 'thesis', 'ctx', 'decision', 'effect', 'evidence', 'refs', 'note'];
        var pos = 0;
        for (var i = 0; i < ids.length; i++) {
          var el = document.getElementById(ids[i]);
          if (el && el.getBoundingClientRect().top <= 120) pos = i;
        }
        var next = e.key === 'ArrowRight' ? Math.min(ids.length - 1, pos + 1) : Math.max(0, pos - 1);
        var target = document.getElementById(ids[next]);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
      }
    });

    var pb = $('#printBtn');
    if (pb) pb.addEventListener('click', function () { window.print(); });
  }

  /* ---------- 8. 圆盘 ---------- */
  var WHEEL = {
    menu: {
      name: 'MENU',
      src: '手册印刷页 3 · 作者重绘',
      desc: '退出当前列表，回到上一层。在 Now Playing 屏，短按返回，长按打开背光。',
      list: [['默认', '返回上一级'], ['播放屏长按', '开背光'], ['性质', '只做「退」，不删任何东西']],
      foot: '全机没有一个「删除」「移动」「重命名」入口。'
    },
    select: {
      name: 'SELECT',
      src: '手册印刷页 3 · 作者重绘',
      desc: '圆盘中心的按钮，进入当前选中项：列表里的专辑、歌单，或菜单里的下一级。',
      list: [['默认', '确认 / 进入'], ['在播放屏', '滚轮改为调节音量'], ['据此', '确认是唯一「往里走」的动作']],
      foot: '四个方向的推送与中心按下共用同一块圆盘，拇指不必离开这一区域。'
    },
    prev: {
      name: '◀◀ 上一曲',
      src: '手册印刷页 3 · 作者重绘',
      desc: '跳到当前列表中的上一首。手册对长按行为未作说明，此处不代它补写。',
      list: [['默认', '上一曲'], ['长按', '手册未记载'], ['位置', '圆盘左缘']],
      foot: '左右两键只换曲目，不换列表；层级移动一律交给 Menu。'
    },
    next: {
      name: '▶▶ 下一曲',
      src: '手册印刷页 3 · 作者重绘',
      desc: '跳到当前列表中的下一首。与上一曲对称，功能单一。',
      list: [['默认', '下一曲'], ['长按', '手册未记载'], ['位置', '圆盘右缘']],
      foot: '把「翻歌」与「翻页」分开，是这套按键能保持四个的原因之一。'
    },
    play: {
      name: '▶／❙❙ 播放·暂停',
      src: '手册印刷页 3 · 作者重绘',
      desc: '短按暂停或继续；长按关机。同一颗键承担三种状态，是单键多功能的典型。',
      list: [['短按', '播放 / 暂停'], ['长按', '关机'], ['相关', '暂停两分钟后自动关机']],
      foot: '「任意键开机」也在同一套逻辑里：按键先唤醒设备，再执行功能。'
    }
  };

  function initWheel() {
    var panel = $('#wheelPanel');
    var hots = $$('.hot');
    if (!panel || !hots.length) return;

    var base = panel.innerHTML;

    function show(key) {
      var d = WHEEL[key];
      if (!d) return;
      hots.forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-key') === key); });
      var list = d.list.map(function (r) {
        return '<li><b>' + r[0] + '</b>' + r[1] + '</li>';
      }).join('');
      panel.innerHTML =
        '<div class="wp-head"><span class="wp-name">' + d.name + '</span>' +
        '<span class="wp-src">' + d.src + '</span></div>' +
        '<p class="wp-desc">' + d.desc + '</p>' +
        '<ul class="wp-list">' + list + '</ul>' +
        '<p class="wp-foot">' + d.foot + '</p>';
      panel.classList.remove('is-swap');
      void panel.offsetWidth;
      panel.classList.add('is-swap');
    }

    hots.forEach(function (b) {
      var key = b.getAttribute('data-key');
      b.addEventListener('click', function () { show(key); });
      b.addEventListener('pointerenter', function () { show(key); });
      b.addEventListener('focus', function () { show(key); });
    });

    panel.addEventListener('pointerleave', function () {
      hots.forEach(function (b) { b.classList.remove('is-active'); });
      panel.innerHTML = base;
      panel.classList.remove('is-swap');
      void panel.offsetWidth;
      panel.classList.add('is-swap');
    });
  }

  /* ---------- 9. 菜单走查 ---------- */
  var MENUWALK = [
    {
      title: '主菜单',
      desc: '五项：Playlists、Browse、Extras、Settings、About。标题栏右侧是电池图标，列表右侧的箭头表示还有下一级。',
      meta: '一屏五项，不滚动',
      items: [['Playlists', 1], ['Browse', 1], ['Extras', 1], ['Settings', 1], ['About', 0]],
      sel: 1
    },
    {
      title: 'Browse',
      desc: '五个浏览维度：Artists、Albums、Songs、Genres、Composers。它们不是 iPod 自己生成的分类，而是曲库里已有的字段。',
      meta: '一屏五项，与曲库字段一一对应',
      items: [['Artists', 1], ['Albums', 1], ['Songs', 1], ['Genres', 1], ['Composers', 0]],
      sel: 2
    },
    {
      title: '歌曲列表',
      desc: '选中 Songs 后是一次平铺的曲目列表，只有曲名，没有封面、没有信息栏。这一屏之后就是播放。',
      meta: '同一屏内只显示 6 条，其余靠滚轮',
      items: [['Berceuse Op. 57', 0], ['Girlfriend in S…', 0], ['Meinicke', 0], ['My Voices Lik…', 0], ['Original Spin', 0], ["You're a Pill", 0]],
      sel: 4
    },
    {
      title: 'Now Playing',
      desc: '「28 of 32」说明它在整个列表中的位置；下面是曲名、艺人与专辑，再下面是进度与已播／剩余时间。没有封面位置。',
      meta: '160×128，单色，无插图',
      type: 'now',
      items: [['28 of 32', 0], ['Original Spin', 0], ['Scribe Tribe', 0], ['In Session', 0], ['1:28 / −0:56', 0]],
      sel: 0
    }
  ];

  function initMenuWalk() {
    var screen = $('#mwScreen');
    if (!screen) return;
    var titleEl = $('#mwTitle'), descEl = $('#mwDesc'), metaEl = $('#mwMeta'), stepEl = $('#mwStep');
    var side = $('.mw-side');
    var i = 0;

    function render() {
      var d = MENUWALK[i];
      if (d.type === 'now') {
        screen.innerHTML =
          '<div class="lcd-title">iPod</div>' +
          '<div class="np">' +
            '<div class="np-pos">28 of 32</div>' +
            '<div class="np-main">' +
              '<div class="np-title">Original Spin</div>' +
              '<div class="np-artist">Scribe Tribe</div>' +
              '<div class="np-album">In Session</div>' +
            '</div>' +
            '<div class="np-foot">' +
              '<div class="np-bar"><i></i></div>' +
              '<div class="np-time"><span>1:28</span><span>−0:56</span></div>' +
            '</div>' +
          '</div>';
      } else {
        screen.innerHTML =
          '<div class="lcd-title">iPod</div><ul class="lcd-list">' +
          d.items.map(function (it, k) {
            var sel = k === d.sel ? ' class="lcd-sel"' : '';
            var arr = it[1] ? '<span class="arr">›</span>' : '';
            return '<li' + sel + '><span>' + it[0] + '</span>' + arr + '</li>';
          }).join('') + '</ul>';
      }
      titleEl.textContent = d.title;
      descEl.textContent = d.desc;
      metaEl.textContent = d.meta;
      stepEl.textContent = String(i + 1);
      $$('.mini-btn').forEach(function (b) {
        var dir = b.getAttribute('data-mw');
        b.disabled = (dir === 'prev' && i === 0) || (dir === 'next' && i === MENUWALK.length - 1);
      });
      side.classList.remove('is-swap');
      void side.offsetWidth;
      side.classList.add('is-swap');
    }

    $$('.mini-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var dir = b.getAttribute('data-mw');
        i = Math.max(0, Math.min(MENUWALK.length - 1, i + (dir === 'next' ? 1 : -1)));
        render();
      });
    });
    screen.addEventListener('click', function () {
      if (i < MENUWALK.length - 1) { i += 1; render(); }
    });
    render();
  }

  /* ---------- 10. 元数据对应 ---------- */
  function initMirror() {
    $$('[data-pair]').forEach(function (row) {
      var key = row.getAttribute('data-pair');
      var light = function (on) {
        $$('[data-pair="' + key + '"]').forEach(function (r) { r.classList.toggle('is-lit', on); });
      };
      row.addEventListener('pointerenter', function () { light(true); });
      row.addEventListener('pointerleave', function () { light(false); });
    });
  }

  /* ---------- 11. 同步情景 ---------- */
  function initSync() {
    var body = $('#syncBody');
    if (!body) return;
    var ipod = $('#syncIpod');
    var ipodTag = $('.node-tag', ipod);
    var mac = $('.node-mac', body);
    var macK = $('.node-k', mac);
    var macTag = $('.node-tag', mac);
    var log = $('#syncLogTxt');
    var chips = $$('[data-sync]');

    var macKText = macK.innerHTML;
    var macTagHTML = macTag.outerHTML;
    var macTagText = macTag.innerHTML;
    var logHTML = log.innerHTML;
    var flag = null;

    function clearFlag() {
      if (flag && flag.parentNode) flag.parentNode.removeChild(flag);
      flag = null;
    }

    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        chips.forEach(function (x) { x.classList.remove('is-on'); });
        c.classList.add('is-on');
        var mode = c.getAttribute('data-sync');
        clearFlag();

        if (mode === 'other') {
          ipod.classList.add('is-replaced');
          if (ipodTag) ipodTag.style.display = 'none';
          macK.innerHTML = '另一台 Mac · 另一个曲库';
          if (macTag) macTag.innerHTML = '被认作新的 primary computer';
          flag = document.createElement('p');
          flag.className = 'sync-flag';
          flag.textContent = '接受同步 → 原有歌曲、有声书与视讯被删除';
          ipod.appendChild(flag);
          log.innerHTML = '换一台电脑并同意同步，这台机器被认作新的 primary computer；接受后原有歌曲、有声书与视讯被删除。<a class="ref" href="#ref5">[5]</a><a class="ref" href="#ref15">[15]</a> 这里是规则后果的演示，不是厂商原话，也不是用户调查结论。';
        } else {
          ipod.classList.remove('is-replaced');
          if (ipodTag) ipodTag.style.display = '';
          if (macK) macK.innerHTML = macKText;
          if (macTag) macTag.innerHTML = macTagText;
          log.innerHTML = logHTML;
        }
      });
    });
  }

  /* ---------- 12. 图片放大 ---------- */
  function initLightbox() {
    var lb = $('#lightbox'), img = $('#lbImg'), cap = $('#lbCap'), close = $('#lbClose');
    if (!lb) return;
    var lastFocus = null;

    function open(src, caption, alt) {
      lastFocus = document.activeElement;
      img.src = src;
      img.alt = alt || '';
      cap.innerHTML = caption || '';
      lb.hidden = false;
      requestAnimationFrame(function () { lb.classList.add('is-open'); });
      close.focus();
      document.documentElement.style.overflow = 'hidden';
    }
    function shut() {
      lb.classList.remove('is-open');
      document.documentElement.style.overflow = '';
      setTimeout(function () { lb.hidden = true; img.src = ''; }, 260);
      if (lastFocus) lastFocus.focus();
    }

    $$('[data-zoom]').forEach(function (fig) {
      var im = $('img', fig);
      var fc = $('figcaption', fig);
      if (!im) return;
      im.addEventListener('click', function () {
        var src = im.currentSrc || im.src;
        if (/fig6-itunes\.png$/.test(src)) src = src.replace('fig6-itunes.png', 'fig6-itunes-2x.png');
        open(src, fc ? fc.innerHTML : '', im.alt);
      });
      im.setAttribute('title', '点击放大');
    });

    close.addEventListener('click', shut);
    lb.addEventListener('click', function (e) { if (e.target === lb) shut(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lb.classList.contains('is-open')) shut();
    });
  }

  /* ---------- 13. 时间轴：按住拖动 ---------- */
  function initTimeline() {
    $$('.tl-scroll').forEach(function (el) {
      var down = false, startX = 0, startLeft = 0, moved = false;
      el.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        down = true; moved = false;
        startX = e.clientX; startLeft = el.scrollLeft;
        el.classList.add('is-drag');
      });
      el.addEventListener('pointermove', function (e) {
        if (!down) return;
        var dx = e.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        if (moved) {
          el.scrollLeft = startLeft - dx;
          e.preventDefault();
        }
      });
      function up() {
        if (!down) return;
        down = false;
        el.classList.remove('is-drag');
        if (moved) {
          var swallow = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
          el.addEventListener('click', swallow, { capture: true, once: true });
          setTimeout(function () { el.removeEventListener('click', swallow, true); }, 0);
        }
      }
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', function () { if (down) up(); });

      var mark = function () { el.classList.toggle('is-scrolled', el.scrollLeft > 8); };
      el.addEventListener('scroll', mark, { passive: true });
      mark();
    });
  }

  /* ---------- 13. 首屏两段式：滚动切换与标签 ---------- */
  function initStage() {
    var stage = document.querySelector('.stage');
    if (!stage) return;
    var last = -1;
    function tick() {
      var r = stage.getBoundingClientRect();
      var total = r.height - window.innerHeight;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      if (p > 0.46) stage.classList.add('is-phase2');
      else if (p < 0.33) stage.classList.remove('is-phase2');
      if (window.__ipod && Math.abs(p - last) > 0.02) {
        window.__ipod.setLabels(p > 0.5);
        last = p;
      }
    }
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', tick);
    tick();
  }

  /* ---------- 启动 ---------- */
  function boot() {
    var h1 = $('[data-lines]');
    if (h1) splitTitle(h1);
    $$('[data-blur]').forEach(blurText);
    initReveal();
    initCounters();
    initPointerFx();
    initDecrypt();
    initNav();
    initWheel();
    initMenuWalk();
    initMirror();
    initSync();
    initLightbox();
    initStage();
    initTimeline();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
