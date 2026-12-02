/* =========================================================
   首页三维 iPod 渲染
   依据 Apple《iPod (Original) User Guide》印刷页 1 的产品照建模：
   圆角矩形机身、白色亚克力面板、四角按键圆盘、160×128 单色屏。
   作者自建几何，非官方模型；渲染结果为示意，不作历史影像使用。
   ========================================================= */
(function () {
  'use strict';

  var host = document.getElementById('ipodStage');
  if (!host) return;
  if (typeof THREE === 'undefined') { document.documentElement.classList.add('no-webgl'); return; }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 尺寸（以机身高度 2.0 为单位，比例取自照片） ---------- */
  var W = 1.21, H = 2.0, SHELL_T = 0.255, BEV = 0.014;
  var FRONT_Z = SHELL_T / 2 + BEV;        // 机身正面 z
  var FACE_Z = FRONT_Z + 0.001;           // 白色面板正面
  var HOLE_R = 0.181;                     // 圆盘中心键半径
  var SCR_W = 0.845, SCR_H = 0.676, SCR_Y = 0.555;   // 占机宽 70%，高宽比 160:128
  var WHEEL_R = 0.505, WHEEL_Y = -0.385;

  /* ---------- 渲染器 ---------- */
  var renderer, scene, camera, group, raf = null, clock;
  var anchors = [], labels = [], labelEls = [];
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  if (!renderer.capabilities || !renderer.capabilities.isWebGL2 && !renderer.getContext()) {
    document.documentElement.classList.add('no-webgl');
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight, false);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  host.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, host.clientWidth / host.clientHeight, 0.1, 60);
  camera.position.set(0, 0.02, 6.1);

  /* ---------- 环境反射：暖色暗房 ---------- */
  function makeEnvTexture() {
    var c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    var g = c.getContext('2d');

    var sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0.00, '#1b1b1b');
    sky.addColorStop(0.34, '#3a3a3a');
    sky.addColorStop(0.52, '#5e5e5e');
    sky.addColorStop(0.62, '#232323');
    sky.addColorStop(1.00, '#080808');
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 512);

    // 主柔光箱（左上）
    var box = g.createRadialGradient(300, 150, 10, 300, 150, 300);
    box.addColorStop(0, 'rgba(255,255,255,0.95)');
    box.addColorStop(0.35, 'rgba(240,240,240,0.55)');
    box.addColorStop(1, 'rgba(240,240,240,0)');
    g.fillStyle = box;
    g.fillRect(0, 0, 700, 420);

    // 冷侧光（右侧，给镀铬面一条冷边）
    var cool = g.createLinearGradient(760, 0, 1024, 0);
    cool.addColorStop(0, 'rgba(235,235,235,0)');
    cool.addColorStop(0.42, 'rgba(255,255,255,0.85)');
    cool.addColorStop(0.58, 'rgba(255,255,255,0.85)');
    cool.addColorStop(1, 'rgba(235,235,235,0)');
    g.fillStyle = cool;
    g.fillRect(740, 30, 284, 330);

    // 余烬反光（右下）
    var bounce = g.createRadialGradient(820, 430, 5, 820, 430, 220);
    bounce.addColorStop(0, 'rgba(255,255,255,0.18)');
    bounce.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = bounce;
    g.fillRect(600, 260, 424, 252);

    // 顶部细长灯条，制造镀铬上的横向高光
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(0, 6, 1024, 10);

    // 一条更硬的高光带：让金属边缘出现清晰的明暗分界
    var strip = g.createLinearGradient(0, 150, 0, 210);
    strip.addColorStop(0, 'rgba(255,255,255,0)');
    strip.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    strip.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = strip;
    g.fillRect(80, 150, 760, 60);

    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  scene.environment = makeEnvTexture();

  /* ---------- 灯光 ---------- */
  var hemi = new THREE.HemisphereLight(0xf0f0f0, 0x080808, 0.18);
  scene.add(hemi);

  var key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(3.2, 4.2, 5.0);
  scene.add(key);

  var rim = new THREE.DirectionalLight(0xc8d0da, 1.7);
  rim.position.set(-3.4, 0.6, -3.2);
  scene.add(rim);

  var fill = new THREE.DirectionalLight(0xa8aeb6, 0.5);
  fill.position.set(-2.4, -1.6, 3.4);
  scene.add(fill);

  // 背侧冷光：勾出机身右侧轮廓
  var edge = new THREE.DirectionalLight(0xdfe9ff, 1.05);
  edge.position.set(4.6, 1.2, -3.4);
  scene.add(edge);

  /* ---------- 纹理：屏幕与圆盘 ---------- */
  function lcdTexture() {
    var c = document.createElement('canvas');
    c.width = 640; c.height = 512;   // 160 : 128
    var g = c.getContext('2d');
    g.fillStyle = '#d3d5d0';
    g.fillRect(0, 0, 640, 512);

    // 单色屏颗粒与轻微暗角
    var vign = g.createRadialGradient(320, 256, 100, 320, 256, 410);
    vign.addColorStop(0, 'rgba(0,0,0,0)');
    vign.addColorStop(1, 'rgba(40,52,30,0.22)');
    g.fillStyle = vign;
    g.fillRect(0, 0, 640, 512);
    g.fillStyle = 'rgba(40,52,30,0.055)';
    for (var y = 0; y < 512; y += 4) g.fillRect(0, y, 640, 1);

    g.fillStyle = '#1b1d1a';
    g.font = '600 24px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('iPod', 320, 38);

    // 电池
    g.strokeStyle = '#1b1d1a';
    g.lineWidth = 2.5;
    g.strokeRect(530, 18, 58, 25);
    g.fillStyle = '#1b1d1a';
    g.fillRect(535, 23, 38, 15);
    g.fillRect(590, 26, 5, 10);

    g.beginPath();
    g.moveTo(0, 56); g.lineTo(640, 56);
    g.strokeStyle = 'rgba(34,42,27,0.55)'; g.lineWidth = 2.5; g.stroke();

    var items = [
      ['Playlists', true], ['Browse', true], ['Extras', true],
      ['Settings', true], ['About', false]
    ];
    g.textAlign = 'left';
    g.font = '500 28px "Helvetica Neue", Arial, sans-serif';
    var sel = 1;
    items.forEach(function (it, i) {
      var ty = 100 + i * 78;
      if (i === sel) {
        g.fillStyle = '#222a1b';
        g.fillRect(12, ty - 34, 616, 48);
        g.fillStyle = '#d3d5d0';
      } else {
        g.fillStyle = '#1b1d1a';
      }
      g.fillText(it[0], 34, ty);
      if (it[1]) {
        g.beginPath();
        g.moveTo(590, ty - 18); g.lineTo(602, ty - 9); g.lineTo(590, ty);
        g.strokeStyle = i === sel ? '#c9ccc7' : '#1b1d1a';
        g.lineWidth = 2.6; g.stroke();
      }
    });

    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  function wheelTexture() {
    var c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    var g = c.getContext('2d');
    var cx = 512, cy = 512;
    var px = 512 / (WHEEL_R + 0.01);    // 单位 → 像素

    g.clearRect(0, 0, 1024, 1024);

    // 圆盘底：从外缘往内轻微变亮
    var ringGrad = g.createRadialGradient(cx - 120, cy - 160, 40, cx, cy, WHEEL_R * px);
    ringGrad.addColorStop(0, '#ffffff');
    ringGrad.addColorStop(0.55, '#f5f5f3');
    ringGrad.addColorStop(0.86, '#e6e6e4');
    ringGrad.addColorStop(1, '#cfcfcb');
    g.fillStyle = ringGrad;
    g.beginPath();
    g.arc(cx, cy, WHEEL_R * px, 0, Math.PI * 2);
    g.fill();

    // 中心孔（透明）
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(cx, cy, HOLE_R * px, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';

    // 四道分隔缝（对角线方向）
    g.strokeStyle = 'rgba(120,114,100,0.32)';
    g.lineWidth = 2;
    [45, 135, 225, 315].forEach(function (deg) {
      var a = deg * Math.PI / 180;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 0.195 * px, cy + Math.sin(a) * 0.195 * px);
      g.lineTo(cx + Math.cos(a) * (WHEEL_R - 0.005) * px, cy + Math.sin(a) * (WHEEL_R - 0.005) * px);
      g.stroke();
    });

    // 内侧阴影，制造凹陷感
    var shade = g.createRadialGradient(cx, cy, HOLE_R * px, cx, cy, (HOLE_R + 0.09) * px);
    shade.addColorStop(0, 'rgba(120,112,96,0.26)');
    shade.addColorStop(1, 'rgba(120,112,96,0)');
    g.fillStyle = shade;
    g.beginPath();
    g.arc(cx, cy, (HOLE_R + 0.09) * px, 0, Math.PI * 2);
    g.fill();

    // 外缘细线，让圆盘在白面板上有明确边界
    g.strokeStyle = 'rgba(96,96,96,0.68)';
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(cx, cy, WHEEL_R * px - 2, 0, Math.PI * 2);
    g.stroke();

    // 标签
    g.fillStyle = 'rgba(52,49,42,0.92)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 46px "Helvetica Neue", Arial, sans-serif';
    g.fillText('menu', cx, cy - 0.395 * px);
    g.font = '600 40px "Helvetica Neue", Arial, sans-serif';
    g.fillText('◀◀', cx - 0.40 * px, cy);
    g.fillText('▶▶', cx + 0.40 * px, cy);
    g.fillText('▶ ❙❙', cx, cy + 0.398 * px);

    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  function buttonTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(104, 92, 6, 128, 128, 130);
    grad.addColorStop(0, '#fdfcf8');
    grad.addColorStop(0.62, '#eeeeec');
    grad.addColorStop(0.92, '#d8d8d4');
    grad.addColorStop(1, '#cbcbc7');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(128, 128, 128, 0, Math.PI * 2);
    g.fill();
    // 边缘一圈极淡的内影
    g.strokeStyle = 'rgba(112,104,90,0.42)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.stroke();
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  /* ---------- 几何工具 ---------- */
  function roundedShape(w, h, r) {
    var s = new THREE.Shape();
    var x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function extrude(shape, depth, bevelT, bevelS, curve) {
    var g = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 5,
      curveSegments: curve || 24,
      steps: 1
    });
    g.computeVertexNormals();
    return g;
  }

  /* ---------- 组装 ---------- */
  group = new THREE.Group();
  scene.add(group);

  var steel = new THREE.MeshPhysicalMaterial({
    color: 0xdedad2, metalness: 1.0, roughness: 0.115, envMapIntensity: 1.7
  });
  var white = new THREE.MeshPhysicalMaterial({
    color: 0xf1ede4, metalness: 0.0, roughness: 0.36,
    clearcoat: 0.6, clearcoatRoughness: 0.22, envMapIntensity: 1.0
  });
  var darkMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b1712, metalness: 0.2, roughness: 0.55, envMapIntensity: 0.6
  });

  // 机身（不锈钢外壳，背面为镜面）
  var shellGeo = extrude(roundedShape(W, H, 0.072), SHELL_T, BEV, 0.014, 30);
  shellGeo.center();
  var shell = new THREE.Mesh(shellGeo, steel);
  group.add(shell);

  // 白色亚克力面板
  var faceGeo = extrude(roundedShape(W - 0.028, H - 0.028, 0.062), 0.010, 0.004, 0.004, 26);
  var face = new THREE.Mesh(faceGeo, white);
  face.position.z = FACE_Z - 0.014;   // 深度 0.010 + 两侧倒角 0.004
  group.add(face);

  // 面板边缘压暗，给白塑料一点体积
  (function faceShade() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 420;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 256, 420);
    var lg = g.createLinearGradient(0, 0, 0, 420);
    lg.addColorStop(0, 'rgba(60,48,36,0.13)');
    lg.addColorStop(0.14, 'rgba(60,48,36,0.02)');
    lg.addColorStop(0.86, 'rgba(60,48,36,0.03)');
    lg.addColorStop(1, 'rgba(60,48,36,0.15)');
    g.fillStyle = lg;
    g.fillRect(0, 0, 256, 420);
    var rg = g.createLinearGradient(0, 0, 256, 0);
    rg.addColorStop(0, 'rgba(60,48,36,0.10)');
    rg.addColorStop(0.10, 'rgba(60,48,36,0)');
    rg.addColorStop(0.90, 'rgba(60,48,36,0)');
    rg.addColorStop(1, 'rgba(60,48,36,0.10)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 420);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    var shade = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.034, H - 0.034),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.6 })
    );
    shade.position.set(0, 0, FACE_Z + 0.0003);
    group.add(shade);
  })();

  // 白色面板与镀铬外壳之间的暗缝：黑白版里靠它把两种「白」分开
  (function seam() {
    var outer = roundedShape(W - 0.020, H - 0.020, 0.070);
    var inner = roundedShape(W - 0.040, H - 0.040, 0.062);
    outer.holes.push(new THREE.Path(inner.getPoints(64).reverse()));
    var g = new THREE.ExtrudeGeometry(outer, {
      depth: 0.002, bevelEnabled: false, curveSegments: 24, steps: 1
    });
    var m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      color: 0x1b1b1b, roughness: 0.62, metalness: 0.2
    }));
    m.position.z = FACE_Z - 0.0035;
    group.add(m);
  })();

  // 屏幕：深色边框 + 单色 LCD + 一层薄玻璃
  var bezel = new THREE.Mesh(
    new THREE.PlaneGeometry(SCR_W + 0.026, SCR_H + 0.026),
    new THREE.MeshPhysicalMaterial({
      color: 0x232019, metalness: 0.15, roughness: 0.55, envMapIntensity: 0.4
    })
  );
  bezel.position.set(0, SCR_Y, FACE_Z + 0.0006);
  group.add(bezel);

  var lcdTex = lcdTexture();
  var lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(SCR_W, SCR_H),
    new THREE.MeshBasicMaterial({ map: lcdTex, toneMapped: false })
  );
  lcd.position.set(0, SCR_Y, FACE_Z + 0.0014);
  group.add(lcd);

  var glass = new THREE.Mesh(
    new THREE.PlaneGeometry(SCR_W + 0.026, SCR_H + 0.026),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, transparent: true, opacity: 0.03,
      roughness: 0.04, metalness: 0, clearcoat: 1, envMapIntensity: 1.8,
      depthWrite: false
    })
  );
  glass.position.set(0, SCR_Y, FACE_Z + 0.0022);
  group.add(glass);

  // 圆盘：底座略隆起，环面带标签，中心键独立
  var wheelBase = new THREE.Mesh(
    new THREE.CylinderGeometry(WHEEL_R + 0.006, WHEEL_R + 0.006, 0.008, 96),
    white
  );
  wheelBase.rotation.x = Math.PI / 2;
  wheelBase.position.set(0, WHEEL_Y, FACE_Z + 0.004);
  group.add(wheelBase);

  var ring = new THREE.Mesh(
    new THREE.RingGeometry(HOLE_R, WHEEL_R, 96, 1),
    new THREE.MeshPhysicalMaterial({
      map: wheelTexture(), transparent: true, roughness: 0.38,
      metalness: 0, clearcoat: 0.35, envMapIntensity: 0.85,
      side: THREE.DoubleSide
    })
  );
  ring.position.set(0, WHEEL_Y, FACE_Z + 0.0086);
  group.add(ring);

  var center = new THREE.Mesh(
    new THREE.CircleGeometry(HOLE_R, 72),
    new THREE.MeshPhysicalMaterial({
      map: buttonTexture(), roughness: 0.35, metalness: 0, clearcoat: 0.4, envMapIntensity: 0.9
    })
  );
  center.position.set(0, WHEEL_Y, FACE_Z + 0.0092);
  group.add(center);

  /* ---- 侧面与顶部细节 ---- */

  // Hold 开关：滑槽 + 拨钮（右侧，靠上）
  var holdSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, 0.135, 0.082),
    new THREE.MeshPhysicalMaterial({ color: 0x2a251d, metalness: 0.3, roughness: 0.5 })
  );
  holdSlot.position.set(W / 2 - 0.016, 0.40, 0);
  group.add(holdSlot);

  var holdKnob = new THREE.Mesh(
    new THREE.BoxGeometry(0.030, 0.062, 0.052),
    new THREE.MeshPhysicalMaterial({ color: 0xe9e5da, metalness: 0.15, roughness: 0.32, clearcoat: 0.6 })
  );
  holdKnob.position.set(W / 2 + 0.004, 0.435, 0);
  group.add(holdKnob);

  // FireWire 接口：顶部深色凹槽 + 金属边
  var fwHole = new THREE.Mesh(
    new THREE.BoxGeometry(0.175, 0.055, 0.098),
    new THREE.MeshPhysicalMaterial({ color: 0x14110c, metalness: 0.35, roughness: 0.62 })
  );
  fwHole.position.set(0.185, H / 2 - 0.026, 0.005);
  group.add(fwHole);

  var fwRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.196, 0.014, 0.116),
    steel
  );
  fwRim.position.set(0.185, H / 2 - 0.004, 0.005);
  group.add(fwRim);

  // 耳机口：顶部左侧的圆孔 + 一圈金属
  var jackRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.050, 0.050, 0.010, 32),
    steel
  );
  jackRing.position.set(-0.335, H / 2 - 0.004, 0.01);
  group.add(jackRing);

  var jack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.016, 32),
    new THREE.MeshPhysicalMaterial({ color: 0x090704, metalness: 0.4, roughness: 0.5 })
  );
  jack.position.set(-0.335, H / 2 - 0.008, 0.01);
  group.add(jack);

  /* ---------- 接触阴影 ---------- */
  function shadowTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(128, 128, 8, 128, 128, 126);
    grd.addColorStop(0, 'rgba(0,0,0,0.72)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.34)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    var t = new THREE.CanvasTexture(c);
    return t;
  }
  // 悬浮展示：不加接触阴影，改由页面光晕承担

  /* ---------- 姿态 ---------- */
  var BASE = { rx: 0.13, ry: -0.60, rz: -0.045 };
  group.rotation.set(BASE.rx, BASE.ry, BASE.rz);
  group.position.y = 0.02;

  /* ---------- 锚点标签 ---------- */
  anchors = [
    { key: 'screen', p: new THREE.Vector3(0, SCR_Y + 0.1, FACE_Z + 0.02), t: '160 × 128 单色屏' },
    { key: 'wheel', p: new THREE.Vector3(0, WHEEL_Y, FACE_Z + 0.02), t: '圆盘 + 四角按键' },
    { key: 'hold', p: new THREE.Vector3(W / 2 + 0.01, 0.42, 0), t: 'Hold 开关' },
    { key: 'port', p: new THREE.Vector3(0.185, H / 2, 0.01), t: 'FireWire 接口' }
  ];

  var labelWrap = document.getElementById('stageLabels');
  if (!labelWrap) {
    labelWrap = document.createElement('div');
    labelWrap.className = 'stage-labels';
    host.parentNode.appendChild(labelWrap);
  }

  anchors.forEach(function (a, i) {
    var el = document.createElement('div');
    el.className = 'stage-label stage-label-' + a.key;
    el.innerHTML = '<span class="sl-dot"></span><span class="sl-line"></span><span class="sl-t">' + a.t + '</span>';
    labelWrap.appendChild(el);
    labelEls.push(el);
  });

  /* ---------- 交互 ---------- */
  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  var stageEl = host.closest('.stage') || host;

  window.addEventListener('pointermove', function (e) {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  function progress() {
    var rect = stageEl.getBoundingClientRect();
    var total = rect.height - window.innerHeight;
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, -rect.top / total));
  }

  /* ---------- 循环 ---------- */
  var t0 = performance.now();
  var visible = true;

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible && !raf) start();
    }, { threshold: 0 }).observe(stageEl);
  }

  function resize() {
    var w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.position.z = window.innerWidth < 900 ? 7.8 : 6.1;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
  }
  window.addEventListener('resize', resize);
  resize();

  var v = new THREE.Vector3();

  function frame(now) {
    raf = null;
    if (!visible) return;

    var t = (now - t0) / 1000;
    var p = reduce ? 0.18 : progress();

    pointer.x += (pointer.tx - pointer.x) * 0.055;
    pointer.y += (pointer.ty - pointer.y) * 0.055;

    // 滚动驱动：从四分之三侧转到接近正面，再侧过去
    var ry = BASE.ry + p * 1.05 + pointer.x * 0.20;
    var rx = BASE.rx - p * 0.10 + pointer.y * 0.10;
    var float = Math.sin(t * 0.62) * 0.026;

    group.rotation.y = ry;
    group.rotation.x = rx;
    group.rotation.z = BASE.rz + Math.sin(t * 0.42) * 0.012;
    group.position.y = 0.02 + float + p * 0.18;
    var narrow = window.innerWidth < 900;
    var small = window.innerWidth < 620;
    group.position.x = (narrow ? 0 : 0.72) + Math.sin(t * 0.35) * 0.012;
    group.position.y += (narrow ? (small ? 0.62 : 0.34) : 0);

    camera.position.y = 0.02 + (p - 0.5) * 0.06;
    camera.lookAt(0, 0.05, 0);

    // 标签跟随
    if (labelWrap.classList.contains('is-on')) {
      anchors.forEach(function (a, i) {
        v.copy(a.p);
        group.localToWorld(v);
        v.project(camera);
        var x = (v.x * 0.5 + 0.5) * host.clientWidth;
        var y = (-v.y * 0.5 + 0.5) * host.clientHeight;
        var el = labelEls[i];
        var dir = x > host.clientWidth * 0.5 ? 1 : -1;
        el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        el.dataset.side = dir > 0 ? 'right' : 'left';
        el.style.opacity = v.z < 1 ? 1 : 0;
      });
    }

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  // 首帧先渲染一次，再进入循环
  renderer.render(scene, camera);
  start();

  window.__ipod = {
    setLabels: function (on) {
      labelWrap.classList.toggle('is-on', !!on);
    }
  };

  document.documentElement.classList.add('has-webgl');
})();
