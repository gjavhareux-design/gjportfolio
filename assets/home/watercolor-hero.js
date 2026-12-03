/*
 * Watercolor hero background — homepage only.
 *
 * Layers (inside #hero):
 *   #wc-canvas      WebGL wash: ambient wet-on-wet washes + pigment drops the visitor adds
 *   #wc-splatter    static splatter specks, drawn once per resize (2D canvas)
 *   .wc-grain       cold-press paper grain (SVG, CSS)
 *
 * What changed from the first prototype, and why:
 *   - Drops dry instead of vanishing. A real wash dries lighter with a darker edge and stays;
 *     the prototype faded drops to nothing after ~28 s.
 *   - Each drop keeps its own random seed. The prototype seeded the shape from the drop's array
 *     index, so every bloom on the page changed shape when the 13th drop pushed the oldest out.
 *   - The oldest drop fades out gently when the limit is reached, and Reset fades too,
 *     rather than paint disappearing in one frame.
 *   - Drops spread further and with softer edges into areas that already hold pigment
 *     (wet-on-wet), and dry with crisp edges on bare paper (wet-on-dry).
 *   - Drop growth and drying run on real time; the Flow toggle only speeds up the ambient drift.
 *     In the prototype "Fluid" also made drops balloon 2.6x faster.
 *   - The cursor drags wet pigment like a damp brush (a short trail that relaxes), instead of
 *     drawing concentric water ripples, which watercolor doesn't do.
 *   - Cursor velocity is measured per second from pointer timestamps and clamped, so there is no
 *     jolt on the first move and the feel is the same at 60 Hz and 120 Hz.
 *   - Splatters are fixed to the paper. They floated and "breathed" in the prototype.
 *   - The text area is kept clear using the real position of the hero text, so the copy stays
 *     readable at every screen size.
 *   - Rendering is scaled down (a soft wash doesn't need full resolution), lowered further on slow
 *     devices, and paused when the hero is off screen or the tab is hidden.
 *   - prefers-reduced-motion: ambient drift is frozen; drops still bloom when clicked.
 */
(function () {
  'use strict';

  var hero = document.getElementById('hero');
  var canvas = document.getElementById('wc-canvas');
  var splatterCanvas = document.getElementById('wc-splatter');
  if (!hero || !canvas) return;

  var clearEl = hero.querySelector('[data-wc-clear]');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  var MAX_ACTIVE_DROPS = 12;  // visible, settled drops
  var MAX_DROPS = 16;         // incl. drops that are fading out
  var TRAIL_LEN = 8;

  var drops = [];             // {x, y, born, color, seed, size, fadeStart}
  var nextColor = 0;          // 0 sienna, 1 indigo, 2 ochre
  var trail = [];             // {x, y, vx, vy, t}
  var lastTrailT = 0;
  var ptr = { has: false, x: 0, y: 0, vx: 0, vy: 0, t: 0 };

  var flow = reduceMotion ? 0 : 1, targetFlow = flow;
  var simTime = 37.0;         // start mid-drift so the first frame isn't a "default" pose
  var clearRect = [0.3, 0.55, 0.25, 0.2]; // uv centre x,y + half extents
  var renderScale = 0.7;      // backing pixels per CSS pixel
  var heroW = 1, heroH = 1;

  function now() { return performance.now() / 1000; }

  // ---------------------------------------------------------------------------
  // Shaders
  // ---------------------------------------------------------------------------
  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';

  var FS = [
    'precision highp float;',
    'uniform vec2 u_res;',
    'uniform float u_time;',      // ambient drift time (scaled by Flow)
    'uniform float u_now;',       // real seconds
    'uniform vec4 u_clear;',      // text clear zone: uv centre, uv half size
    'uniform vec4 u_trail[8];',   // uv pos, uv/s velocity
    'uniform float u_trailAge[8];',
    'uniform vec4 u_drops[16];',  // uv pos, birth time, colour index
    'uniform vec4 u_dropsB[16];', // seed, size, fade start (-1 = none), unused
    'uniform int u_dropCount;',

    'vec2 hash2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.0+2.0*fract(sin(p)*43758.5453123);}',
    'float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);vec2 u=f*f*(3.0-2.0*f);',
    '  return mix(mix(dot(hash2(i),f),dot(hash2(i+vec2(1.0,0.0)),f-vec2(1.0,0.0)),u.x),',
    '             mix(dot(hash2(i+vec2(0.0,1.0)),f-vec2(0.0,1.0)),dot(hash2(i+vec2(1.0,1.0)),f-vec2(1.0,1.0)),u.x),u.y)*0.5+0.5;}',
    'float fbm(vec2 p){float v=0.0;float a=0.5;mat2 r=mat2(0.8,0.6,-0.6,0.8);',
    '  for(int i=0;i<5;i++){v+=a*noise(p);p=r*p*2.03+vec2(1.7,9.2);a*=0.5;}return v;}',
    'float fbm3(vec2 p){float v=0.0;float a=0.5;mat2 r=mat2(0.8,0.6,-0.6,0.8);',
    '  for(int i=0;i<3;i++){v+=a*noise(p);p=r*p*2.03+vec2(1.7,9.2);a*=0.5;}return v/0.875;}',

    // Shared wet-on-wet warp field, computed once per pixel and reused by every wash.
    'vec2 gQ; vec2 gR; float gGran;',

    // Ambient wash: body density + wet-edge ring.
    // soft: 0 = crisp edge (paint charged onto damp paper), ~0.5 = wet-into-wet bleed.
    'vec2 wash(vec2 p, vec2 c, vec2 rad, float warp, float seed, float soft){',
    '  float dist=length((p-c)/rad);',
    '  float n=fbm3(p*6.5+seed);',                              // ragged, fibrous boundary
    '  float od=dist+(gR.x-0.5)*warp+(gQ.y-0.5)*warp*0.5+(n-0.5)*mix(0.32,0.14,soft);',
    '  float body=smoothstep(1.0,1.0-max(soft,0.05),od);',
    '  float load=noise(p*2.3+gR*1.2+seed*0.7);',                // uneven pigment load inside the wash
    '  body*=0.62+0.5*load;',
    '  body*=mix(0.8,1.0,smoothstep(0.95,0.35,od));',
    '  float edge=smoothstep(1.0,0.955,od)*smoothstep(0.86,0.975,od)*(1.0-soft);',
    '  return vec2(body,edge);',
    '}',

    // Transparent glaze: pigment absorbs light, it doesn't cover the paper
    'vec3 glaze(vec3 c, vec3 pig, float body, float edge, float gran){',
    '  float d=clamp(body*mix(1.0,0.72+0.56*gGran,gran)+edge*0.3,0.0,0.95);',
    '  return c*mix(vec3(1.0),pig,d);',
    '}',

    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/u_res;',
    '  float aspect=u_res.x/max(u_res.y,1.0);',
    '  vec2 asp=vec2(aspect,1.0);',
    '  vec2 p0=uv*asp;',

    // Damp-brush drag: pigment near the cursor trail is pulled along the stroke, then relaxes
    '  vec2 disp=vec2(0.0);',
    '  for(int i=0;i<8;i++){',
    '    float age=u_trailAge[i]; if(age<0.0) continue;',
    '    vec4 s=u_trail[i];',
    '    vec2 d=p0-s.xy*asp;',
    '    float w=exp(-dot(d,d)/0.0110)*exp(-age*1.7);',
    '    disp+=s.zw*asp*w;',
    '  }',
    '  disp*=0.03; float dl=length(disp); if(dl>0.07) disp*=0.07/dl;',
    '  vec2 p=p0-disp;',

    '  float t=u_time;',
    '  gQ=vec2(fbm(p*1.5+vec2(t*0.018,-t*0.013)),fbm(p*1.5+vec2(5.2,1.3)+vec2(-t*0.015,t*0.017)));',
    '  gR=vec2(fbm(p*2.5+2.0*gQ+vec2(1.7,9.2)+t*0.010),fbm(p*2.5+2.0*gQ+vec2(8.3,2.8)-t*0.009));',
    '  gGran=fbm3(p0*26.0);', // granulation sits in the paper tooth, so it isn't warped

    '  vec3 paper=vec3(0.961,0.937,0.902);',
    '  vec3 ochre=vec3(0.863,0.608,0.416);',
    '  vec3 peach=vec3(0.906,0.737,0.588);',
    '  vec3 sienna=vec3(0.714,0.353,0.220);',
    '  vec3 terra=vec3(0.604,0.259,0.145);',
    '  vec3 indigo=vec3(0.157,0.212,0.349);',
    '  vec3 paynes=vec3(0.235,0.302,0.451);',
    '  vec3 slate=vec3(0.541,0.588,0.675);',

    '  vec3 col=mix(paper,vec3(0.950,0.918,0.872),fbm3(p0*2.2)*0.4);',

    // Left: ochre + sienna bloom from mid-left, bleeding into indigo lower-left
    '  vec2 w;',
    '  w=wash(p,vec2(-0.02*aspect,0.70),vec2(0.30*aspect,0.46),0.55,1.2,0.55); col=glaze(col,peach,w.x*0.6,w.y*0.45,0.2);',
    '  w=wash(p,vec2(-0.05*aspect,0.60),vec2(0.22*aspect,0.34),0.62,3.7,0.22);',
    '  col=glaze(col,mix(sienna,terra,gR.y),w.x*0.8,w.y*1.1,0.35);',
    '  w=wash(p,vec2(-0.04*aspect,0.24),vec2(0.21*aspect,0.32),0.64,7.1,0.3);',
    '  col=glaze(col,mix(slate,indigo,smoothstep(0.15,0.85,w.x)),w.x*0.85,w.y*1.0,1.0);',
    // Right: ochre + terracotta cascading from top-right, indigo core mid-right, tapering down
    '  w=wash(p,vec2(0.95*aspect,0.78),vec2(0.29*aspect,0.48),0.56,11.4,0.5); col=glaze(col,ochre,w.x*0.6,w.y*0.5,0.2);',
    '  w=wash(p,vec2(1.0*aspect,0.90),vec2(0.22*aspect,0.36),0.6,15.8,0.18); col=glaze(col,sienna,w.x*0.78,w.y*1.1,0.35);',
    '  w=wash(p,vec2(0.97*aspect,0.56),vec2(0.16*aspect,0.25),0.58,19.3,0.28);',
    '  col=glaze(col,mix(paynes,indigo,smoothstep(0.2,0.85,w.x)),w.x*0.9,w.y*1.0,1.0);',
    '  w=wash(p,vec2(0.99*aspect,0.28),vec2(0.15*aspect,0.34),0.62,23.1,0.45); col=glaze(col,peach,w.x*0.55,w.y*0.4,0.2);',

    // How much pigment is already on the paper here: drops spread into it (wet-on-wet)
    '  float wetLocal=clamp((dot(paper-col,vec3(0.333))) *3.2,0.0,1.0);',

    // Pigment drops
    '  for(int i=0;i<16;i++){',
    '    if(i>=u_dropCount) break;',
    '    vec4 a=u_drops[i]; vec4 b=u_dropsB[i];',
    '    float age=max(u_now-a.z,0.0);',
    '    float grow=1.0-exp(-age*1.5);',                    // fast bloom, then it settles
    '    float wet=exp(-age/7.0);',                          // 1 = just dropped, 0 = dry
    '    float rad=b.y*(0.16+0.84*grow);',
    '    float evo=(1.0-exp(-age*0.3))*2.5;',               // shape moves while wet, then freezes
    '    vec2 c=a.xy*asp;',
    '    vec2 dv=(p-c)/vec2(rad*1.08,rad);',
    '    float nd=fbm(p*4.2+b.x+vec2(evo*0.35,-evo*0.25));',
    '    float od=length(dv)+(nd-0.5)*0.95+(gR.y-0.5)*0.35;',
    '    od/=1.0+0.4*wetLocal;',                             // reaches further into damp pigment
    '    float soft=mix(0.06,0.42,wetLocal);',               // crisp on dry paper, feathered on wet
    '    float body=1.0-smoothstep(1.0-soft,1.0+soft*0.35,od);',
    '    float core=mix(1.0,mix(0.55,0.85,wetLocal),1.0-wet);', // pigment migrates out as it dries
    '    body*=mix(core,1.0,smoothstep(0.55,0.95,od));',
    '    float ring=smoothstep(0.72-soft,0.97-soft*0.6,od)*(1.0-smoothstep(1.0-soft*0.6,1.0+soft*0.35,od));',
    '    float edgeAmt=mix(0.15,0.95,1.0-wet)*(1.0-0.75*wetLocal);',
    '    float fade=b.z<0.0?1.0:1.0-smoothstep(0.0,1.4,u_now-b.z);',
    '    float appear=smoothstep(0.0,0.18,age);',
    '    float k=fade*appear;',
    '    vec3 pig=sienna; float gr=0.35;',
    '    if(a.w>0.5&&a.w<1.5){pig=mix(paynes,indigo,body);gr=1.0;}',
    '    else if(a.w>=1.5){pig=ochre;gr=0.2;}',
    '    col=glaze(col,pig,body*mix(0.55,0.74,wet)*k,ring*edgeAmt*k,gr);',
    '    wetLocal=clamp(wetLocal+body*wet*k*0.8,0.0,1.0);',  // later drops can bleed into this one
    '  }',

    // Keep the text area clear (lifted paper), with an organic, non-boxy boundary
    '  vec2 e=max(abs(uv-u_clear.xy)*asp-u_clear.zw*asp,0.0);',
    '  float dr=length(e)+(gR.x-0.5)*0.10;',
    '  float clearAmt=1.0-smoothstep(0.0,0.24,dr);',
    '  col=mix(col,paper,clearAmt*0.82);',

    '  col+=(noise(gl_FragCoord.xy*0.45)-0.5)*0.016;',
    '  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);',
    '}'
  ].join('\n');

  // ---------------------------------------------------------------------------
  // WebGL setup (re-runnable after context loss)
  // ---------------------------------------------------------------------------
  var gl = null, prog = null, U = null, glOk = false;

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[watercolor] shader error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function initGL() {
    glOk = false;
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'default' })
      || canvas.getContext('experimental-webgl');
    if (!gl) return;
    var vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return;
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('[watercolor] link error'); return; }
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one big triangle
    var loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    function u(n) { return gl.getUniformLocation(prog, n); }
    U = {
      res: u('u_res'), time: u('u_time'), now: u('u_now'), clear: u('u_clear'),
      trail: u('u_trail'), trailAge: u('u_trailAge'),
      drops: u('u_drops'), dropsB: u('u_dropsB'), count: u('u_dropCount')
    };
    glOk = true;
  }

  initGL();
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); glOk = false; }, false);
  canvas.addEventListener('webglcontextrestored', function () { initGL(); resize(); }, false);

  // ---------------------------------------------------------------------------
  // Sizing, text clear zone, splatters
  // ---------------------------------------------------------------------------
  function updateClearRect() {
    if (!clearEl) return;
    var h = hero.getBoundingClientRect(), r = clearEl.getBoundingClientRect();
    if (!h.width || !h.height) return;
    var pad = 20;
    var cx = (r.left + r.width / 2 - h.left) / h.width;
    var cy = 1 - (r.top + r.height / 2 - h.top) / h.height;
    clearRect = [cx, cy, (r.width / 2 + pad) / h.width, (r.height / 2 + pad) / h.height];
  }

  function resize() {
    var r = hero.getBoundingClientRect();
    heroW = Math.max(1, r.width); heroH = Math.max(1, r.height);
    var s = renderScale * Math.min(window.devicePixelRatio || 1, 1.5);
    var maxW = 1700;
    if (heroW * s > maxW) s = maxW / heroW;
    canvas.width = Math.max(1, Math.round(heroW * s));
    canvas.height = Math.max(1, Math.round(heroH * s));
    if (glOk) gl.viewport(0, 0, canvas.width, canvas.height);
    updateClearRect();
    drawSplatters();
    if (!glOk) drawFallback();
  }

  // Seeded RNG so splatters land in the same places after a resize
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function drawSplatters() {
    if (!splatterCanvas) return;
    var ctx = splatterCanvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    splatterCanvas.width = Math.round(heroW * dpr);
    splatterCanvas.height = Math.round(heroH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, heroW, heroH);

    var rand = rng(20261203);
    var palette = [[182, 90, 56], [154, 66, 37], [40, 54, 89], [60, 77, 115], [220, 155, 106]];
    var count = heroW < 768 ? 14 : 28;

    for (var i = 0; i < count; i++) {
      var right = i % 2 === 0;
      var x = (right ? 0.84 + rand() * 0.14 : 0.02 + rand() * 0.14) * heroW;
      var y = (0.08 + rand() * 0.84) * heroH;
      var c = palette[Math.floor(rand() * palette.length)];
      var r0 = 1.2 + Math.pow(rand(), 2) * 4.5;
      var a = 0.28 + rand() * 0.4;
      blot(ctx, x, y, r0, c, a, rand);
      // a few satellite specks thrown off in one direction, like a flicked brush
      if (rand() < 0.45) {
        var ang = rand() * Math.PI * 2, n = 1 + Math.floor(rand() * 3);
        for (var k = 1; k <= n; k++) {
          var dist = r0 * (2.2 + k * 1.6 + rand());
          blot(ctx, x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, Math.max(0.5, r0 * (0.45 - k * 0.1)), c, a * 0.85, rand);
        }
      }
    }
  }

  // One dried droplet: slightly irregular outline, pigment pooled at the rim
  function blot(ctx, x, y, r, c, a, rand) {
    var pts = 14, i;
    ctx.beginPath();
    for (i = 0; i <= pts; i++) {
      var th = (i / pts) * Math.PI * 2;
      var rr = r * (0.9 + rand() * 0.2);
      var px = x + Math.cos(th) * rr, py = y + Math.sin(th) * rr * 0.92;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    var rgb = c[0] + ',' + c[1] + ',' + c[2];
    g.addColorStop(0, 'rgba(' + rgb + ',' + (a * 0.6).toFixed(3) + ')');
    g.addColorStop(0.75, 'rgba(' + rgb + ',' + (a * 0.8).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fill();
  }

  // Static 2D fallback when WebGL isn't available
  function drawFallback() {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#F5EFE6'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    [[0.02, 0.36, 0.28, '182,90,56', 0.34], [0.02, 0.76, 0.22, '40,54,89', 0.34],
     [0.96, 0.2, 0.26, '220,155,106', 0.36], [0.97, 0.44, 0.17, '40,54,89', 0.38]].forEach(function (b) {
      var g = ctx.createRadialGradient(b[0] * w, b[1] * h, 0, b[0] * w, b[1] * h, b[2] * w);
      g.addColorStop(0, 'rgba(' + b[3] + ',' + b[4] + ')');
      g.addColorStop(1, 'rgba(' + b[3] + ',0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  var resizeQueued = false;
  function queueResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function () { resizeQueued = false; resize(); });
  }
  window.addEventListener('resize', queueResize);
  if ('ResizeObserver' in window) new ResizeObserver(queueResize).observe(hero);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateClearRect);
  resize();

  // ---------------------------------------------------------------------------
  // Interaction
  // ---------------------------------------------------------------------------
  function toUV(e) {
    var r = hero.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
  }

  hero.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return; // on touch, a finger moving is a scroll, not a brush
    var p = toUV(e), t = now();
    if (!ptr.has || t - ptr.t > 0.15) { // first move, or a pause: no velocity jolt
      ptr.has = true; ptr.x = p[0]; ptr.y = p[1]; ptr.t = t; ptr.vx = ptr.vy = 0;
      return;
    }
    var dt = Math.max(t - ptr.t, 1 / 240);
    var vx = (p[0] - ptr.x) / dt, vy = (p[1] - ptr.y) / dt;
    var m = Math.hypot(vx, vy), MAXV = 2.2;
    if (m > MAXV) { vx *= MAXV / m; vy *= MAXV / m; }
    var k = 1 - Math.exp(-dt * 18);   // smoothing that doesn't depend on event rate
    ptr.vx += (vx - ptr.vx) * k; ptr.vy += (vy - ptr.vy) * k;
    ptr.x = p[0]; ptr.y = p[1]; ptr.t = t;
  });
  hero.addEventListener('pointerleave', function () { ptr.has = false; });

  function spawnDrop(x, y) {
    var t = now();
    drops.push({ x: x, y: y, born: t, color: nextColor, seed: Math.random() * 100, size: 0.08 + Math.random() * 0.06, fadeStart: -1 });
    nextColor = (nextColor + 1) % 3;
    var active = drops.filter(function (d) { return d.fadeStart < 0; });
    if (active.length > MAX_ACTIVE_DROPS) active[0].fadeStart = t; // oldest fades out gently
    while (drops.length > MAX_DROPS) drops.shift();
  }

  hero.addEventListener('click', function (e) {
    if (e.target.closest('a, button, input, textarea, select, label, nav')) return;
    var sel = window.getSelection && String(window.getSelection());
    if (sel) return; // the visitor was selecting text
    var p = toUV(e);
    spawnDrop(p[0], p[1]);
  });

  var btnDrop = document.getElementById('wc-drop');
  var btnFlow = document.getElementById('wc-flow');
  var flowLabel = document.getElementById('wc-flow-label');
  var btnReset = document.getElementById('wc-reset');

  if (btnDrop) btnDrop.addEventListener('click', function () {
    // land on the painted edges, away from the text
    var left = Math.random() < 0.5;
    spawnDrop(left ? 0.04 + Math.random() * 0.2 : 0.74 + Math.random() * 0.22, 0.2 + Math.random() * 0.6);
  });
  if (btnFlow) {
    if (reduceMotion) btnFlow.hidden = true;
    btnFlow.addEventListener('click', function () {
      var fluid = targetFlow < 1.5;
      targetFlow = fluid ? 2.6 : 1;
      if (flowLabel) flowLabel.textContent = fluid ? 'Fluid' : 'Calm';
      btnFlow.setAttribute('aria-pressed', fluid ? 'true' : 'false');
    });
  }
  if (btnReset) btnReset.addEventListener('click', function () {
    var t = now();
    drops.forEach(function (d) { if (d.fadeStart < 0) d.fadeStart = t; });
  });

  // ---------------------------------------------------------------------------
  // Loop (paused when off screen / tab hidden)
  // ---------------------------------------------------------------------------
  var dropA = new Float32Array(MAX_DROPS * 4), dropB = new Float32Array(MAX_DROPS * 4);
  var trailA = new Float32Array(TRAIL_LEN * 4), trailAge = new Float32Array(TRAIL_LEN);
  var last = performance.now(), running = false, inView = true;
  var perfSum = 0, perfN = 0;

  function frame(ms) {
    if (!running) return;
    var dt = Math.min((ms - last) / 1000, 0.05);
    var rawDt = (ms - last) / 1000;
    last = ms;
    var t = now();

    flow += (targetFlow - flow) * (1 - Math.exp(-dt * 2.5));
    if (!reduceMotion) simTime += dt * flow;

    // brush trail sampling
    if (ptr.has && t - lastTrailT > 0.035 && Math.hypot(ptr.vx, ptr.vy) > 0.03) {
      trail.push({ x: ptr.x, y: ptr.y, vx: ptr.vx, vy: ptr.vy, t: t });
      if (trail.length > TRAIL_LEN) trail.shift();
      lastTrailT = t;
    }
    // ease velocity to rest when the cursor stops sending events
    if (ptr.has && t - ptr.t > 0.05) { var dk = Math.exp(-dt * 10); ptr.vx *= dk; ptr.vy *= dk; }

    // retire drops that have finished fading
    for (var i = drops.length - 1; i >= 0; i--) {
      if (drops[i].fadeStart >= 0 && t - drops[i].fadeStart > 1.5) drops.splice(i, 1);
    }

    if (glOk) {
      for (i = 0; i < MAX_DROPS; i++) {
        var d = drops[i];
        if (d) {
          dropA.set([d.x, d.y, d.born, d.color], i * 4);
          dropB.set([d.seed, d.size, d.fadeStart, 0], i * 4);
        } else {
          dropA.set([-10, -10, 0, 0], i * 4); dropB.set([0, 0, -1, 0], i * 4);
        }
      }
      for (i = 0; i < TRAIL_LEN; i++) {
        var s = trail[i];
        if (s && t - s.t < 3) { trailA.set([s.x, s.y, s.vx, s.vy], i * 4); trailAge[i] = t - s.t; }
        else { trailA.set([-10, -10, 0, 0], i * 4); trailAge[i] = -1; }
      }
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.time, simTime);
      gl.uniform1f(U.now, t);
      gl.uniform4f(U.clear, clearRect[0], clearRect[1], clearRect[2], clearRect[3]);
      gl.uniform4fv(U.trail, trailA);
      gl.uniform1fv(U.trailAge, trailAge);
      gl.uniform4fv(U.drops, dropA);
      gl.uniform4fv(U.dropsB, dropB);
      gl.uniform1i(U.count, drops.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Adaptive quality: if frames are consistently slow, render the wash smaller
      if (rawDt > 0 && rawDt < 0.5) { perfSum += rawDt; perfN++; }
      if (perfN >= 60) {
        if (perfSum / perfN > 0.026 && renderScale > 0.38) { renderScale *= 0.82; resize(); }
        perfSum = 0; perfN = 0;
      }
    }
    requestAnimationFrame(frame);
  }

  function setRunning() {
    var should = inView && !document.hidden && glOk;
    if (should && !running) {
      running = true; last = performance.now(); perfSum = 0; perfN = 0;
      requestAnimationFrame(frame);
    } else if (!should) {
      running = false;
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting; setRunning();
    }).observe(hero);
  }
  document.addEventListener('visibilitychange', setRunning);
  canvas.addEventListener('webglcontextrestored', setRunning);
  setRunning();
})();
