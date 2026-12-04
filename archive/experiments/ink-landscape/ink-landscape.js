/*
 * Ink landscape — homepage hero, right-middle.
 *
 * A small sumi-e style painting (ink tree, misty mountain washes, a rock with water lines,
 * sometimes a red sun and birds) generated fresh on every visit and on every Reset, and painted
 * in stages: washes first, then the ground, then the tree growing branch by branch, then its
 * leaves or blossoms, then birds. It sits on its own canvas above the watercolour drops and
 * multiplies into the paper like real ink, so the drop animation is untouched.
 *
 * Each composition comes from one random seed, so a resize redraws the same painting at the new
 * size (instantly, without replaying). Not drawn on narrow screens, where the headline needs the
 * width. Experimental: the design before this was added is kept on the branch
 * design/before-ink-landscape.
 */
(function () {
  'use strict';

  var hero = document.getElementById('hero');
  var canvas = document.getElementById('wc-ink');
  if (!hero || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var clearEl = hero.querySelector('[data-wc-clear]');

  var W = 0, H = 0, dpr = 1;
  var region = null;       // where the painting goes, CSS px
  var layers = null;       // offscreen canvases per element
  var ops = [];            // timed drawing operations
  var seed = 0, elapsed = 0, duration = 0, running = false, last = 0, painted = false;

  function rng(s) {
    return function () {
      s |= 0; s = s + 0x6D2B79F5 | 0;
      var t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Smooth 1D noise from a few seeded sine waves
  function wobble(rand, amp) {
    var w = [], i;
    for (i = 1; i <= 4; i++) w.push([rand() * 6.28, (0.4 + rand()) * i, amp / i]);
    return function (t) {
      var v = 0;
      for (var k = 0; k < w.length; k++) v += Math.sin(t * w[k][1] + w[k][0]) * w[k][2];
      return v;
    };
  }

  function layer() {
    var c = document.createElement('canvas');
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    var x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c: c, x: x };
  }

  // ---------------------------------------------------------------------------
  // Regions and sizing
  // ---------------------------------------------------------------------------
  function measure() {
    var r = hero.getBoundingClientRect();
    W = r.width; H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (W < 900) { region = null; return; }
    var left = W * 0.5;
    if (clearEl) {
      var t = clearEl.getBoundingClientRect();
      left = Math.max(left, t.right - r.left + 48);
    }
    if (W - left < 300) { region = null; return; }
    // The sketch runs off the right edge of the hero (no border), so the painting area is a
    // little wider than the page; the composition is laid out on its visible part.
    region = { x0: left, x1: W * 0.94, y0: H * 0.16, y1: H * 0.8, edge: W + 40 };
  }

  // ---------------------------------------------------------------------------
  // Brushes
  // ---------------------------------------------------------------------------
  // A tapered ink stroke along a polyline, stamped as soft discs, with dry-brush breaks
  function strokeStamps(pts, w0, w1, rand, dry) {
    var stamps = [], i, j;
    var total = 0, segs = [];
    for (i = 1; i < pts.length; i++) {
      var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push(d); total += d;
    }
    var along = 0;
    for (i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], d2 = segs[i - 1];
      var n = Math.max(1, Math.ceil(d2 / 0.9));
      for (j = 0; j < n; j++) {
        var f = j / n, s = (along + d2 * f) / Math.max(total, 1);
        var w = w0 + (w1 - w0) * s;
        var gap = dry && rand() < dry * s;              // dry brush: breaks towards the end
        stamps.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, w * (0.85 + rand() * 0.3), gap ? 0.15 : 1]);
      }
      along += d2;
    }
    return stamps;
  }

  function curve(x0, y0, x1, y1, bend, rand, n) {
    var pts = [], i, nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    var off = (rand() - 0.5) * bend, off2 = (rand() - 0.5) * bend * 0.5;
    for (i = 0; i <= n; i++) {
      var t = i / n, k = Math.sin(t * Math.PI) * off + Math.sin(t * Math.PI * 2) * off2;
      pts.push([x0 + (x1 - x0) * t + nx * k, y0 + (y1 - y0) * t + ny * k]);
    }
    return pts;
  }

  // ---------------------------------------------------------------------------
  // Composition
  // ---------------------------------------------------------------------------
  function compose(s) {
    var rand = rng(s);
    var R = region, rw = R.x1 - R.x0, rh = R.y1 - R.y0;
    ops = [];
    layers = { wash: layer(), ground: layer(), tree: layer(), leaves: layer(), birds: layer() };

    var style = ['lean', 'willow', 'plum'][Math.floor(rand() * 3)];
    var leaf = ['sienna', 'red', 'pale'][Math.floor(rand() * 3)];
    var leafColour = { sienna: [146, 92, 54], red: [208, 62, 44], pale: [214, 160, 168] }[leaf];
    var groundY = R.y0 + rh * (0.74 + rand() * 0.08);
    var treeOnLeft = rand() < 0.5;
    var rootX = R.x0 + rw * (treeOnLeft ? 0.26 + rand() * 0.12 : 0.62 + rand() * 0.12);

    // --- washes: sun (sometimes) and two misty mountain ridges ------------------------------
    var wash = layers.wash.x;
    if (rand() < 0.4) {
      var sx = R.x0 + rw * (treeOnLeft ? 0.62 : 0.32), sy = R.y0 + rh * 0.28, sr = Math.min(rw, rh) * (0.13 + rand() * 0.05);
      wash.save(); wash.filter = 'blur(1.5px)';
      for (var k = 0; k < 3; k++) {
        wash.beginPath();
        for (var a = 0; a <= 64; a++) {
          var ang = a / 64 * 6.283, rr = sr * (0.96 + rand() * 0.08);
          wash[a ? 'lineTo' : 'moveTo'](sx + Math.cos(ang) * rr, sy + Math.sin(ang) * rr);
        }
        wash.fillStyle = 'rgba(206,64,52,' + (0.16 + k * 0.08) + ')';
        wash.fill();
      }
      wash.restore();
    }
    for (var m = 0; m < 2; m++) {
      var mw = wobble(rand, 1);
      var base = groundY - rh * (0.06 + m * 0.03), peak = rh * (0.42 - m * 0.12) * (0.8 + rand() * 0.4);
      var px = m === 0 ? R.x0 + rw * (0.75 + rand() * 0.35) : R.x0 + rw * (0.25 + rand() * 0.5);   // the far ridge continues off the page
      var grd = wash.createLinearGradient(0, base - peak, 0, base);
      var g = m ? 'rgba(96,100,108,' : 'rgba(130,134,140,';
      grd.addColorStop(0, g + (m ? 0.34 : 0.22) + ')');
      grd.addColorStop(0.65, g + (m ? 0.14 : 0.08) + ')');
      grd.addColorStop(1, g + '0)');
      wash.save(); wash.filter = 'blur(2.5px)';
      wash.beginPath(); wash.moveTo(R.x0, base);
      for (var x = R.x0; x <= R.edge; x += 4) {
        var t = (x - px) / (rw * (0.26 + m * 0.08));
        var hgt = peak * Math.exp(-t * t * 1.4) * (1 + 0.14 * mw(x * 0.006)) + peak * 0.08 * (1 + mw(x * 0.013 + 3));
        wash.lineTo(x, base - Math.max(0, hgt));
      }
      wash.lineTo(R.edge, base); wash.closePath();
      wash.fillStyle = grd; wash.fill(); wash.restore();
    }
    ops.push({ kind: 'fade', layer: 'wash', t0: 0, dur: 1.6 });

    // --- ground: an ink-and-earth rock, water lines and a faint reflection -------------------
    var gr = layers.ground.x, gw = wobble(rand, 1);
    var gx0 = rootX - rw * (0.22 + rand() * 0.08), gx1 = rootX + rw * (0.22 + rand() * 0.1);
    var gh = rh * (0.08 + rand() * 0.05);
    gr.save(); gr.filter = 'blur(1.2px)';
    for (var layerN = 0; layerN < 3; layerN++) {
      gr.beginPath(); gr.moveTo(gx0, groundY);
      for (x = gx0; x <= gx1; x += 3) {
        var u = (x - gx0) / (gx1 - gx0);
        gr.lineTo(x, groundY - gh * Math.sin(u * Math.PI) * (0.8 + 0.3 * gw(x * 0.03 + layerN)) * (1 - layerN * 0.22));
      }
      gr.lineTo(gx1, groundY + 2); gr.closePath();
      gr.fillStyle = layerN === 0 ? 'rgba(120,88,60,0.34)' : layerN === 1 ? 'rgba(70,70,76,0.3)' : 'rgba(40,40,46,0.35)';
      gr.fill();
    }
    gr.restore();
    // a dry ink contour along the top of the rock
    var contour = [];
    for (x = gx0 + (gx1 - gx0) * 0.05; x <= gx1 - (gx1 - gx0) * 0.08; x += 6) {
      var u2 = (x - gx0) / (gx1 - gx0);
      contour.push([x, groundY - gh * Math.sin(u2 * Math.PI) * (0.8 + 0.3 * gw(x * 0.03)) + 1]);
    }
    strokeStamps(contour, 3.2, 1.2, rand, 0.45).forEach(function (st) {
      gr.globalAlpha = 0.3 * st[3]; gr.fillStyle = 'rgb(30,30,34)';
      gr.beginPath(); gr.arc(st[0], st[1], st[2] / 2, 0, 6.283); gr.fill();
    });
    gr.globalAlpha = 1;
    // dry-brush water lines
    for (var wl = 0; wl < 7; wl++) {
      var wy = groundY + 6 + wl * (4 + rand() * 5), wx = R.x0 + rw * (0.05 + rand() * 0.4);
      var wlen = rand() < 0.5 ? R.edge - wx : rw * (0.15 + rand() * 0.45);   // some lines run off the edge
      gr.fillStyle = 'rgba(70,72,78,' + (0.12 + rand() * 0.18) + ')';
      for (x = 0; x < wlen; x += 2) if (rand() > 0.12) gr.fillRect(wx + x, wy + Math.sin(x * 0.05) * 0.6, 2.2, 0.8 + rand() * 0.9);
    }
    ops.push({ kind: 'fade', layer: 'ground', t0: 1.1, dur: 1.0 });

    // --- tree: recursive ink branches, grown depth by depth ------------------------------------
    var maxDepth = style === 'plum' ? 7 : 8;
    var trunkLen = rh * (style === 'willow' ? 0.17 : 0.15) * (0.85 + rand() * 0.25);
    var lean = (treeOnLeft ? 1 : -1) * (0.12 + rand() * 0.3);
    var tStart = 2.0, perDepth = 0.42;
    var leafSpots = [];
    (function branch(x0, y0, ang, len, w, depth, tBegin) {
      var x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
      var pts = curve(x0, y0, x1, y1, len * (style === 'plum' ? 0.14 : 0.24), rand, 8);
      var dur = perDepth * (0.8 + rand() * 0.4);
      var w1 = Math.max(0.6, w * 0.66);
      if (depth < 3) {   // a pale, wider bleed under the heavy strokes: wet ink spreading into paper
        ops.push({ kind: 'stroke', layer: 'tree', t0: tBegin, dur: dur, stamps: strokeStamps(pts, w * 1.9, w1 * 1.9, rand, 0),
          colour: [70, 70, 78], alpha: 0.12 });
      }
      ops.push({ kind: 'stroke', layer: 'tree', t0: tBegin, dur: dur,
        stamps: strokeStamps(pts, w, w1, rand, depth > 3 ? 0.3 : depth < 2 ? 0.12 : 0.06),
        colour: depth < 2 ? [22, 22, 26] : [34, 34, 40], alpha: depth < 2 ? 0.95 : 0.88 });
      if (depth >= maxDepth - 2) leafSpots.push([x1, y1, tBegin + dur, ang, depth]);
      if (depth >= maxDepth || len < 6) return;
      var kids = depth < 1 ? 2 : (rand() < 0.45 ? 3 : 2);
      for (var c = 0; c < kids; c++) {
        var spread = style === 'plum' ? 0.6 + rand() * 0.5 : 0.4 + rand() * 0.45;
        var na = ang + (c - (kids - 1) / 2) * spread + (rand() - 0.5) * 0.35;
        // branches reach outward like a real crown; willow tips droop
        na += (Math.cos(na) > 0 ? 0.08 : -0.08) * depth;
        if (style === 'willow' && depth >= 3) na += (Math.PI / 2 - na) * 0.3 * (depth / maxDepth);
        branch(x1, y1, na, len * (0.7 + rand() * 0.16), w * 0.66, depth + 1, tBegin + dur * 0.7);
      }
    })(rootX, groundY - gh * 0.4, -Math.PI / 2 + lean, trunkLen, Math.max(7, rw * 0.022), 0, tStart);

    // --- leaves or blossoms at the tips -------------------------------------------------------
    leafSpots.forEach(function (tp) {
      if (rand() < 0.62) return;                        // sparse, so the branches show through
      var n = leaf === 'sienna' ? 1 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 3);
      for (var i = 0; i < n; i++) {
        var lx = tp[0] + (rand() - 0.5) * 14, ly = tp[1] + (rand() - 0.5) * 12 + (leaf === 'sienna' ? rand() * 6 : 0);
        ops.push({ kind: 'leaf', layer: 'leaves', t0: tp[2] + 0.1 + rand() * 0.8, dur: 0.25, x: lx, y: ly,
          ang: leaf === 'sienna' ? Math.PI / 2 + (rand() - 0.5) * 1.4 : rand() * 6.28,
          size: leaf === 'sienna' ? 2.4 + rand() * 1.8 : 1.6 + rand() * 1.8,
          shape: leaf === 'sienna' ? 'leaf' : 'petal', colour: leafColour, alpha: 0.45 + rand() * 0.35 });
      }
    });

    // --- birds (sometimes) --------------------------------------------------------------------
    if (rand() < 0.65) {
      var nb = 2 + Math.floor(rand() * 3), bx = R.x0 + rw * (treeOnLeft ? 0.6 : 0.2), by = R.y0 + rh * 0.18;
      for (var b = 0; b < nb; b++) {
        ops.push({ kind: 'bird', layer: 'birds', t0: 5.0 + b * 0.25, dur: 0.4,
          x: bx + rand() * rw * 0.25, y: by + rand() * rh * 0.15, size: 4 + rand() * 4 });
      }
    }

    duration = 0;
    ops.forEach(function (o) { o.done = 0; duration = Math.max(duration, o.t0 + o.dur); });
  }

  // ---------------------------------------------------------------------------
  // Drawing over time
  // ---------------------------------------------------------------------------
  function advance(t) {
    ops.forEach(function (o) {
      var p = Math.max(0, Math.min(1, (t - o.t0) / o.dur));
      if (o.kind === 'stroke') {
        var upto = Math.floor(o.stamps.length * p), x = layers[o.layer].x;
        for (var i = o.done; i < upto; i++) {
          var st = o.stamps[i];
          x.globalAlpha = o.alpha * 0.32 * st[3];
          x.fillStyle = 'rgb(' + o.colour.join(',') + ')';
          x.beginPath(); x.arc(st[0], st[1], st[2] / 2, 0, 6.283); x.fill();
        }
        o.done = Math.max(o.done, upto);
        x.globalAlpha = 1;
      } else if ((o.kind === 'leaf' || o.kind === 'bird') && p >= 1 && !o.done) {
        var lx = layers[o.layer].x;
        lx.save();
        if (o.kind === 'leaf') {
          lx.translate(o.x, o.y); lx.rotate(o.ang);
          lx.fillStyle = 'rgba(' + o.colour.join(',') + ',' + o.alpha + ')';
          lx.beginPath();
          if (o.shape === 'leaf') lx.ellipse(0, 0, o.size * 1.6, o.size * 0.55, 0, 0, 6.283);
          else lx.arc(0, 0, o.size, 0, 6.283);
          lx.fill();
        } else {
          lx.strokeStyle = 'rgba(30,30,34,0.85)'; lx.lineWidth = 1.2; lx.lineCap = 'round';
          lx.beginPath();
          lx.moveTo(o.x - o.size, o.y - o.size * 0.35);
          lx.quadraticCurveTo(o.x - o.size * 0.4, o.y - o.size * 0.5, o.x, o.y);
          lx.quadraticCurveTo(o.x + o.size * 0.4, o.y - o.size * 0.5, o.x + o.size, o.y - o.size * 0.35);
          lx.stroke();
        }
        lx.restore();
        o.done = 1;
      }
    });
  }

  function composite(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ['wash', 'ground', 'tree', 'leaves', 'birds'].forEach(function (name) {
      var a = 1;
      ops.some(function (o) {
        if (o.kind === 'fade' && o.layer === name) { a = Math.max(0, Math.min(1, (t - o.t0) / o.dur)); a = a * a * (3 - 2 * a); return true; }
        return false;
      });
      if (a > 0) { ctx.globalAlpha = a; ctx.drawImage(layers[name].c, 0, 0); }
    });
    ctx.globalAlpha = 1;
  }

  function frame(ms) {
    if (!running) return;
    var dt = Math.min((ms - last) / 1000, 0.25);   // keeps time on slow devices; pauses with the tab
    last = ms;
    if (!document.hidden) elapsed += dt;
    advance(elapsed);
    composite(elapsed);
    if (elapsed >= duration) { running = false; return; }
    requestAnimationFrame(frame);
  }

  // Paint a new composition (animated), or redraw the current one at once (after a resize)
  function paint(newSeed, instant) {
    measure();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!region) { running = false; return; }
    seed = newSeed;
    compose(seed);
    painted = true;
    if (instant) { elapsed = duration; advance(duration); composite(duration); running = false; return; }
    elapsed = 0; last = performance.now();
    if (!running) { running = true; requestAnimationFrame(frame); }
  }

  var instantTest = /[?&]ink=instant/.test(location.search);   // for checking compositions quickly
  function newPainting() { paint((Math.random() * 1e9) | 0, instantTest); }

  // Reset (the watercolour control) also paints a new landscape, once the old paint has faded
  var resetBtn = document.getElementById('wc-reset');
  if (resetBtn) resetBtn.addEventListener('click', function () {
    canvas.style.transition = 'opacity .6s ease'; canvas.style.opacity = '0';
    setTimeout(function () { canvas.style.opacity = '1'; newPainting(); }, 650);
  });

  var lastW = 0, lastH = 0, queued = false;
  window.addEventListener('resize', function () {
    if (queued) return; queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var r = hero.getBoundingClientRect();
      if (Math.abs(r.width - lastW) < 2 && Math.abs(r.height - lastH) / Math.max(lastH, 1) < 0.2) return;
      lastW = r.width; lastH = r.height;
      if (painted || running) paint(seed, true);
    });
  });

  // Start with the watercolour drops: once the preloader has gone
  function start() {
    var r = hero.getBoundingClientRect(); lastW = r.width; lastH = r.height;
    setTimeout(newPainting, 500);
  }
  if (!document.body.classList.contains('loading')) start();
  else if ('MutationObserver' in window) {
    var mo = new MutationObserver(function () {
      if (!document.body.classList.contains('loading')) { mo.disconnect(); start(); }
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  } else setTimeout(start, 7000);
})();
