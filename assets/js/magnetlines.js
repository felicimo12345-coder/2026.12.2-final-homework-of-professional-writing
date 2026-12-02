/* =========================================================
   MagnetLines —— 全屏磁力线段背景（原生 canvas 实现）
   网格上均匀排列的短线，指针进入 radius 后转向指针；
   距离越近越亮，屏幕边缘渐隐。对应组件参数：
   color #efefef · spacing 26 · lineWidth 2 · lineHeight 15
   radius 160 · fade .65 · edgeFade .5 · tiltX 55
   ========================================================= */
(function () {
  var cv = document.getElementById('bgLines');
  if (!cv || !cv.getContext) return;

  var ctx = cv.getContext('2d');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CFG = {
    color: '#efefef',
    spacing: 26,
    lineWidth: 2,
    lineHeight: 15,
    radius: 160,
    fade: 0.65,
    edgeFade: 0.5,
    tiltX: 55
  };

  var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  var W = 0, H = 0, pts = [], running = false, idle = true;
  var ptr = { x: -9999, y: -9999 };

  /* 依 tiltX 做一点纵向压缩，模拟俯视视角 */
  var TILT = Math.cos(CFG.tiltX * Math.PI / 180);

  function build() {
    W = cv.clientWidth || window.innerWidth;
    H = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var sp = CFG.spacing;
    var cols = Math.ceil(W / sp) + 1;
    var rows = Math.ceil(H / (sp * TILT)) + 1;
    pts = [];
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        pts.push({
          x: i * sp + sp * 0.5,
          y: j * sp * TILT + sp * 0.5,
          a: 0,
          ta: 0
        });
      }
    }
  }

  var BUCKETS = [0.065, 0.10, 0.14, 0.18, 0.22, 0.27];

  function frame() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, W, H);

    var L = CFG.lineHeight, R = CFG.radius;
    var edgeMax = Math.min(W, H) * CFG.edgeFade * 0.5;
    var seg = [[], [], [], [], [], []];
    var moving = false;
    var i, p, dx, dy, d, infl, ta, diff, cos, sin, ex, ey, edge, idx;

    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      dx = ptr.x - p.x;
      dy = ptr.y - p.y;
      d = Math.sqrt(dx * dx + dy * dy);
      infl = d < R ? (1 - d / R) : 0;

      /* 指针在半径内：线段指向指针；否则回到竖直 */
      ta = infl > 0 ? Math.atan2(dy, dx) : 0;
      diff = ta - p.a;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.002) {
        p.a += diff * 0.17;
        moving = true;
      } else {
        p.a = ta;
      }

      /* 边缘渐隐 */
      ex = Math.min(p.x, W - p.x) / edgeMax;
      ey = Math.min(p.y, H - p.y) / edgeMax;
      edge = Math.min(1, Math.min(ex, ey));
      if (edge < 0) edge = 0;

      idx = infl > 0.66 ? 5 : infl > 0.5 ? 4 : infl > 0.33 ? 3 : infl > 0.16 ? 2 : infl > 0.05 ? 1 : 0;
      /* 远的线随距衰减一点，近的亮 */
      var fadeMul = 1 - CFG.fade * (1 - edge) * 0.85;
      cos = Math.cos(p.a) * (L / 2);
      sin = Math.sin(p.a) * (L / 2);
      seg[idx].push(p.x - cos, p.y - sin, p.x + cos, p.y + sin);
      seg[idx].alpha = BUCKETS[idx] * fadeMul;
    }

    ctx.strokeStyle = CFG.color;
    ctx.lineWidth = CFG.lineWidth;
    ctx.lineCap = 'round';
    for (i = 0; i < seg.length; i++) {
      var arr = seg[i];
      if (!arr.length) continue;
      ctx.globalAlpha = arr.alpha || BUCKETS[i];
      ctx.beginPath();
      for (var q = 0; q < arr.length; q += 4) {
        ctx.moveTo(arr[q], arr[q + 1]);
        ctx.lineTo(arr[q + 2], arr[q + 3]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (moving) {
      requestAnimationFrame(frame);
    } else {
      running = false;
    }
  }

  function kick() {
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  }

  function onMove(e) {
    var t = e.touches ? e.touches[0] : e;
    ptr.x = t.clientX;
    ptr.y = t.clientY;
    idle = false;
    kick();
  }

  function onLeave() {
    ptr.x = -9999;
    ptr.y = -9999;
    kick();
  }

  function reset() {
    build();
    if (reduce) {
      ptr.x = -9999; ptr.y = -9999;
      frame();
      return;
    }
    kick();
  }

  reset();

  var rt = null;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(reset, 160);
  });

  if (!reduce) {
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
  }
})();
