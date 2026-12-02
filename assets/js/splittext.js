/* =========================================================
   SplitText（原生版，API 对齐 ReactBits 的 <SplitText />）
   参数：effect / splitType / delay / duration / staggerFrom /
        trigger / hoverEffect / loop / loopDelay / mask /
        threshold / rootMargin / onComplete
   说明：中文没有词间空格，所以 splitType:"words" 实际按「空格 + 标点」
        切分，chars 则在词内逐字拆分；<br> 与内部元素（如 .h3-num）保留。
   ========================================================= */
(function (global) {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var DEFAULTS = {
    effect: 'rise',        // rise | fade | blur
    splitType: 'chars',    // chars | words
    delay: 24,             // 每个单位之间的间隔 (ms)
    duration: 0.9,         // 单个单位的动画时长 (s)
    startDelay: 0,         // 整体延迟 (ms)
    staggerFrom: 'start',  // start | end | center | random
    trigger: 'view',       // view | load
    hoverEffect: 'none',   // none | lift
    loop: false,
    loopDelay: 1.6,
    mask: false,
    threshold: 0.12,
    rootMargin: '0px 0px -8% 0px'
  };

  function merge(a, b) {
    var o = {};
    for (var k in a) o[k] = a[k];
    for (var j in b) if (b[j] !== undefined) o[j] = b[j];
    return o;
  }

  /* 把节点拆成「单位」：一个单位 = 一个词（或一个内联元素） */
  function tokenize(el) {
    var out = [];
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        var parts = node.nodeValue.split(/(\s+)/);
        parts.forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) out.push({ space: true, text: p });
          else out.push({ text: p });
        });
      } else if (node.nodeType === 1) {
        if (node.tagName === 'BR') out.push({ br: true });
        else out.push({ node: node, sign: true });
      }
    });
    return out;
  }

  function build(el, opts) {
    var units = tokenize(el);
    var frag = document.createDocumentFragment();
    var idx = 0;
    var made = [];

    units.forEach(function (u) {
      if (u.space) { frag.appendChild(document.createTextNode(' ')); return; }
      if (u.br) { frag.appendChild(document.createElement('br')); return; }

      // 内联元素整体当作一个单位
      if (u.sign) {
        var w0 = document.createElement('span');
        w0.className = 'st-w' + (opts.mask ? ' st-mask' : '');
        var holder = document.createElement('span');
        holder.className = 'st-c';
        holder.style.setProperty('--i', idx++);
        holder.appendChild(u.node);
        w0.appendChild(holder);
        made.push(holder);
        frag.appendChild(w0);
        return;
      }

      // 先切块：中文按 2 字一组（保证一行能自然换行），拉丁词整体保留
      var chunks = /[一-龥]/.test(u.text)
        ? (u.text.match(/[一-龥]{1,2}|[^一-龥]+/g) || [u.text])
        : [u.text];

      // 行首禁则：标点不能单独成块，也不能跟着下一个词一起换行
      chunks = chunks.reduce(function (acc, ck) {
        var lead = ck.match(/^[，。、；：！？）」』…—·]+/);
        if (lead && acc.length) {
          acc[acc.length - 1] += lead[0];
          ck = ck.slice(lead[0].length);
        }
        if (ck) acc.push(ck);
        return acc;
      }, []);

      chunks.forEach(function (ck) {
        var word = document.createElement('span');
        word.className = 'st-w';
        if (opts.mask) word.classList.add('st-mask');

        if (opts.splitType === 'chars') {
          Array.prototype.forEach.call(ck, function (ch) {
            if (/\s/.test(ch)) { word.appendChild(document.createTextNode(' ')); return; }
            var c = document.createElement('span');
            c.className = 'st-c';
            c.textContent = ch;
            c.style.setProperty('--i', idx++);
            word.appendChild(c);
            made.push(c);
          });
        } else {
          var w = document.createElement('span');
          w.className = 'st-c';
          w.textContent = ck;
          w.style.setProperty('--i', idx++);
          word.appendChild(w);
          made.push(w);
        }
        frag.appendChild(word);
      });
    });

    el.innerHTML = '';
    el.appendChild(frag);
    return made;
  }

  function order(i, n, from) {
    if (from === 'end') return n - 1 - i;
    if (from === 'center') return Math.abs(i - (n - 1) / 2);
    if (from === 'random') return Math.random() * n;
    return i;
  }

  function SplitText(el, options) {
    var opts = merge(DEFAULTS, options || {});
    var chars = build(el, opts);
    var n = chars.length;

    el.classList.add('st-root', 'st-' + opts.effect);
    el.style.setProperty('--st-dur', opts.duration + 's');
    if (opts.hoverEffect === 'lift') el.classList.add('st-lift');

    // 按 staggerFrom 重排每个单位的延迟
    chars.forEach(function (c, i) {
      var o = order(i, n, opts.staggerFrom);
      c.style.setProperty('--o', Math.round(o));
    });
    el.style.setProperty('--st-stagger', opts.delay + 'ms');
    el.style.setProperty('--st-delay', opts.startDelay + 'ms');

    var done = false;
    function play() {
      if (done) return;
      done = true;
      el.classList.add('st-in');
      el.dispatchEvent(new CustomEvent('split:complete', { bubbles: true }));
      if (opts.onComplete) opts.onComplete(el);
      if (opts.loop && !reduce) {
        setTimeout(function () {
          el.classList.remove('st-in');
          done = false;
          setTimeout(play, 60);
        }, (opts.duration * 1000) + opts.delay * n + opts.loopDelay * 1000);
      }
    }

    if (reduce) {
      el.classList.add('st-in');
      return { el: el, play: play, chars: chars };
    }

    if (opts.trigger === 'load' || !('IntersectionObserver' in window)) {
      requestAnimationFrame(function () { requestAnimationFrame(play); });
    } else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { play(); io.disconnect(); }
        });
      }, { threshold: opts.threshold, rootMargin: opts.rootMargin });
      io.observe(el);
    }

    // 悬停：字符按顺序轻抬
    if (opts.hoverEffect === 'lift') {
      var t = null;
      el.addEventListener('pointerenter', function () {
        clearTimeout(t);
        el.classList.add('st-hover');
      });
      el.addEventListener('pointerleave', function () {
        clearTimeout(t);
        t = setTimeout(function () { el.classList.remove('st-hover'); }, 120);
      });
    }

    return { el: el, play: play, chars: chars };
  }

  /* ---------- 自动套用 ---------- */
  var MAP = [
    ['.hero-title', { splitType: 'chars', delay: 30, duration: 1.15, mask: true, trigger: 'load', hoverEffect: 'lift', startDelay: 120 }],
    ['.hero-sub', { splitType: 'chars', delay: 18, duration: .9, trigger: 'load', startDelay: 420 }],
    ['.hero-lede', { splitType: 'words', delay: 16, duration: .85, trigger: 'load', startDelay: 520 }],
    ['.h2', { splitType: 'chars', delay: 20, duration: 1.0, mask: true, hoverEffect: 'lift' }],
    ['.h3', { splitType: 'chars', delay: 14, duration: .8 }],
    ['.kicker', { splitType: 'words', delay: 22, duration: .7 }],
    ['.lede', { splitType: 'words', delay: 12, duration: .8 }],
    ['.sc2-p', { splitType: 'words', delay: 10, duration: .75 }],
    ['.qbox-q', { splitType: 'chars', delay: 24, duration: 1.0, mask: true }],
    ['.callout-quote p', { splitType: 'chars', delay: 22, duration: .95, mask: true }],
    ['.closing-p', { splitType: 'words', delay: 12, duration: .8 }],
    ['.band-quote', { splitType: 'chars', delay: 26, duration: 1.1, mask: true }],
    ['.card h3', { splitType: 'chars', delay: 14, duration: .75 }],
    ['.cost h5', { splitType: 'chars', delay: 14, duration: .75 }],
    ['.cmp-panel h5', { splitType: 'words', delay: 14, duration: .75 }],
    ['.step b', { splitType: 'chars', delay: 16, duration: .8 }],
    ['.mirror-head h4', { splitType: 'chars', delay: 14, duration: .8 }],
    ['.table-head h4', { splitType: 'words', delay: 12, duration: .7 }],
    ['.closing .kicker', { splitType: 'words', delay: 18, duration: .7 }],
    // 正文段落：按词/二字块轻微上浮，不做逐字，避免拖慢阅读
    ['.sec-body > p', { splitType: 'words', delay: 9, duration: .7 }],
    ['.col-text p', { splitType: 'words', delay: 9, duration: .7 }],
    ['.qbox-p', { splitType: 'words', delay: 9, duration: .7 }],
    ['.assume p', { splitType: 'words', delay: 8, duration: .65 }],
    ['.correction p', { splitType: 'words', delay: 8, duration: .65 }],
    ['.bound li', { splitType: 'words', delay: 7, duration: .6 }],
    ['.cost p', { splitType: 'words', delay: 7, duration: .6 }],
    ['.cmp-p', { splitType: 'words', delay: 7, duration: .6 }],
    ['.wp-desc', { splitType: 'words', delay: 7, duration: .6 }],
    ['.sc2-note', { splitType: 'words', delay: 6, duration: .55 }],
    ['.figcap-block', { splitType: 'words', delay: 6, duration: .55 }]
  ];

  function auto(root) {
    MAP.forEach(function (row) {
      var sel = row[0];
      Array.prototype.forEach.call((root || document).querySelectorAll(sel), function (el) {
        if (el.dataset.stDone) return;
        if (el.closest('.lcd, .stage-labels, .syncfig, .wheel-panel')) return;
        var text = (el.textContent || '').trim();
        if (!text) return;
        // 逐字模式只用于短句；长段落一律降级为按词
        var chars = text.length;
        if (chars > 90 && row[1].splitType === 'chars') return;
        if (chars > 900) return;

        // 交给 SplitText 之后，父级的 reveal/blur 让位
        el.removeAttribute('data-reveal');
        el.removeAttribute('data-blur');
        el.classList.remove('is-in');
        el.dataset.stDone = '1';

        SplitText(el, row[1]);
      });
    });
  }

  global.SplitText = SplitText;
  global.SplitText.auto = auto;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { auto(); }, { once: true });
  } else {
    auto();
  }
})(window);
