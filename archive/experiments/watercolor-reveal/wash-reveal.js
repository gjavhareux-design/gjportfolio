/*
 * Experiment: the Work section arrives under a watercolour wash, and scrolling washes it away.
 *
 * A canvas the size of the screen sits over the top of the Work section. It is painted once with
 * a soft wash of the hero's pigments (sienna, ochre, indigo) on the paper colour. As the section
 * scrolls up into view, irregular wet blooms are lifted out of the wash from the top down, with a
 * darker pigment rim along the wet edge (the way watercolour pools at the edge of a lifted area),
 * until the projects underneath are fully revealed. Scrolling back up paints it back in.
 * Progress follows scroll position only, so it is the same every time you pass through.
 */
(function () {
  'use strict';
  var work = document.getElementById('work');
  var veil = work && work.querySelector('.wash-veil');
  var canvas = veil && veil.querySelector('canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  var W = 0, H = 0, dpr = 1, wash = null, sprites = [], stamps = [], lastN = -1, lastP = -1;
  var PAPER = '#F5EFE6';
  var PIGMENTS = [[182, 90, 56], [220, 155, 106], [40, 54, 89]];   // sienna, ochre, indigo

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // A soft, irregular bloom shape (rendered once, reused as a stamp)
  function makeSprite(rand, size) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'), r = size * 0.3, n = 28, k, pts = [];
    var w1 = rand() * 6.28, w2 = rand() * 6.28, w3 = rand() * 6.28;
    for (k = 0; k < n; k++) {
      var a = k / n * Math.PI * 2;
      var rr = r * (1 + 0.16 * Math.sin(a * 3 + w1) + 0.09 * Math.sin(a * 5 + w2) + 0.05 * Math.sin(a * 9 + w3) + (rand() - 0.5) * 0.08);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    // Draw only the blurred shadow of the shape: a soft-edged bloom that works in every browser
    x.shadowColor = '#000'; x.shadowBlur = size * 0.09; x.shadowOffsetX = size * 4;
    x.translate(size / 2 - size * 4, size / 2);
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    for (k = 1; k <= n; k++) {
      var p0 = pts[k % n], p1 = pts[(k + 1) % n];
      x.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
    }
    x.fill();
    return c;
  }

  function build() {
    var vw = work.clientWidth, vh = window.innerHeight;
    if (!vw || !vh) return;
    W = vw; H = vh; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var rand = rng(20261208);

    // The wash: paper, then broad soft pools of pigment, heavier towards the top
    wash = document.createElement('canvas'); wash.width = canvas.width; wash.height = canvas.height;
    var g = wash.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    for (var i = 0; i < 26; i++) {
      var pg = PIGMENTS[i % 3 === 2 && rand() < 0.6 ? 2 : (rand() < 0.55 ? 0 : 1)];
      var cx = rand() * W, cy = Math.pow(rand(), 1.3) * H, rad = (0.18 + rand() * 0.28) * Math.max(W, H);
      var grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      var a = 0.10 + rand() * 0.12;
      grad.addColorStop(0, 'rgba(' + pg + ',' + a + ')');
      grad.addColorStop(0.55, 'rgba(' + pg + ',' + (a * 0.45) + ')');
      grad.addColorStop(1, 'rgba(' + pg + ',0)');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
    }
    // Granulation: a fine speckle of pigment settling into the paper
    for (i = 0; i < W * H / 900; i++) {
      var p2 = PIGMENTS[(rand() * 3) | 0];
      g.fillStyle = 'rgba(' + p2 + ',' + (0.05 + rand() * 0.08) + ')';
      g.fillRect(rand() * W, rand() * H, 1 + rand() * 1.5, 1 + rand() * 1.5);
    }

    // Blooms that lift the wash, laid out over the screen and ordered top-down with a wavy front
    sprites = []; for (i = 0; i < 6; i++) sprites.push(makeSprite(rand, 256));
    stamps = [];
    var R = Math.max(60, Math.min(W, H) * 0.11), step = R * 0.95;
    var ph1 = rand() * 6.28, ph2 = rand() * 6.28;
    for (var y = -R * 0.3; y < H + R; y += step) {
      for (var x = -R * 0.3; x < W + R; x += step) {
        var jx = x + (rand() - 0.5) * step * 0.8, jy = y + (rand() - 0.5) * step * 0.8;
        var front = jy + Math.sin(jx / W * 5 + ph1) * H * 0.09 + Math.sin(jx / W * 11 + ph2) * H * 0.04 + rand() * H * 0.12;
        stamps.push({ x: jx, y: jy, r: R * (0.85 + rand() * 0.6), s: (rand() * sprites.length) | 0,
          rot: rand() * 6.28, key: front, tint: PIGMENTS[(rand() * 3) | 0] });
      }
    }
    stamps.sort(function (a, b) { return a.key - b.key; });
    lastN = -1; lastP = -1;
  }

  function stamp(s, scale, alpha) {
    var sp = sprites[s.s], d = s.r * 2 * scale / 0.6;   // sprite shape fills ~60% of its canvas
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y); ctx.rotate(s.rot);
    ctx.drawImage(sp, -d / 2, -d / 2, d, d);
    ctx.restore();
  }

  // p: overall progress; frontY: how far down the screen-sized veil the wet edge has run (px)
  function draw(p, frontY) {
    var total = stamps.length, n = 0;
    while (n < total && stamps[n].key < frontY) n++;
    if (n < total) {                                  // ease the next bloom in for a smooth edge
      var prev = n ? stamps[n - 1].key : frontY - 1, next = stamps[n].key;
      n += Math.max(0, Math.min(1, (frontY - prev) / Math.max(next - prev, 1)));
    }
    var full = Math.floor(n), part = n - full;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (p >= 1) return;
    ctx.drawImage(wash, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var i, band = Math.max(8, Math.round(total * 0.12));
    // Pigment pooling at the wet edge: the newest blooms leave a darker rim on the wash
    ctx.globalCompositeOperation = 'source-atop';
    for (i = Math.max(0, full - band); i <= Math.min(full, total - 1); i++) {
      var s = stamps[i], age = (full - i) / band;
      ctx.save();
      var sp = sprites[s.s], d = s.r * 2 * 1.22 / 0.6;
      ctx.globalAlpha = 0.35 * (1 - age) * (i === full ? part : 1);
      ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      // tint the bloom shape with its pigment
      ctx.drawImage(tinted(s), -d / 2, -d / 2, d, d);
      ctx.restore();
    }
    // Lift the paint out where the water has run
    ctx.globalCompositeOperation = 'destination-out';
    for (i = 0; i < full; i++) stamp(stamps[i], 1, 1);
    if (full < total && part > 0) stamp(stamps[full], 0.5 + 0.5 * part, part);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Pigment-coloured copies of the bloom sprites, cached per sprite and colour
  var tintCache = {};
  function tinted(s) {
    var key = s.s + ':' + s.tint;
    if (tintCache[key]) return tintCache[key];
    var src = sprites[s.s], c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    var x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in';
    x.fillStyle = 'rgb(' + s.tint + ')'; x.fillRect(0, 0, c.width, c.height);
    return (tintCache[key] = c);
  }

  function update() {
    ticking = false;
    var r = work.getBoundingClientRect(), vh = window.innerHeight;
    // 0 while the section's top is in the lower third of the screen, 1 as it reaches the top,
    // so the wash lifts while you are looking at it
    var p = Math.max(0, Math.min(1, (vh * 0.72 - r.top) / (vh * 0.66)));
    // The wet edge runs down the part of the section that is on screen, then past its bottom
    var visible = Math.min(H, vh - Math.max(r.top, 0));
    var frontY = visible * (0.15 + 1.35 * p * p);
    veil.style.transform = 'translateY(' + Math.max(0, -r.top) + 'px)';
    veil.style.visibility = p >= 1 ? 'hidden' : 'visible';
    if (Math.abs(frontY - lastP) < 0.5) return;
    lastP = frontY;
    draw(p, frontY);
  }

  var ticking = false;
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  build(); update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { tintCache = {}; build(); update(); });
  window.addEventListener('load', function () { build(); update(); });
})();
