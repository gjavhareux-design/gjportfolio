/*
 * Watercolor hero background — homepage only.
 *
 * This is a small paint simulation, not an animation. Three things live on the GPU:
 *   paper   fibre height and how easily water soaks along the fibres (made once)
 *   state   per pixel: amount of sienna, indigo, ochre pigment (rgb) and water (a)
 *   init    the opening painting, kept so "Reset" can bring it back
 *
 * Every simulation step:
 *   - water spreads to neighbours, but only crosses onto dry paper where there is enough of it,
 *     and more easily along fibres, so wet edges stop in ragged, fibrous lines;
 *   - pigment travels with the water and mixes with pigment already in the wet film,
 *     so two colours touching while wet blend into each other (wet-on-wet);
 *   - water evaporates fastest at the edge of a wet area, so water flows outward and carries
 *     pigment to the rim: the darker edge a real wash gets when it dries;
 *   - once dry, pigment stays put. Re-wetting it lifts and moves it again.
 *
 * The display pass turns pigment amounts into colour the way glazes work (each pigment absorbs
 * light, Beer–Lambert), adds paper tooth and granulation, and keeps the headline area light.
 *
 * Interaction, modelled on a wet round brush in Krita:
 *   press and drag      paint a stroke; the brush smudges wet paint along the stroke, lays down
 *                       its colour, and runs dry the further you go (broken, dry-brush texture)
 *   click / tap         drop a loaded bloom of paint that spreads and dries with a dark rim
 *   colour swatches     sienna, indigo, ochre, or clear water (lifts and blends what's there)
 *
 * The loop only runs while something is wet, the hero is on screen and the tab is visible.
 * Opening: once the preloader has gone, pigment is dropped onto the paper drop by drop; each
 * bloom spreads, neighbouring blooms blend while wet, and dries into its final shape (~8 s). It plays for every visitor.
 */
(function () {
  'use strict';

  var hero = document.getElementById('hero');
  var canvas = document.getElementById('wc-canvas');
  var splatterCanvas = document.getElementById('wc-splatter');
  if (!hero || !canvas) return;

  var clearEl = hero.querySelector('[data-wc-clear]');

  // ---------------------------------------------------------------------------
  // GLSL
  // ---------------------------------------------------------------------------
  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';

  var NOISE = [
    'precision highp float;',
    'vec2 hash2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.0+2.0*fract(sin(p)*43758.5453123);}',
    'float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);vec2 u=f*f*(3.0-2.0*f);',
    '  return mix(mix(dot(hash2(i),f),dot(hash2(i+vec2(1.0,0.0)),f-vec2(1.0,0.0)),u.x),',
    '             mix(dot(hash2(i+vec2(0.0,1.0)),f-vec2(0.0,1.0)),dot(hash2(i+vec2(1.0,1.0)),f-vec2(1.0,1.0)),u.x),u.y)*0.5+0.5;}',
    'float fbm(vec2 p){float v=0.0;float a=0.5;mat2 r=mat2(0.8,0.6,-0.6,0.8);',
    '  for(int i=0;i<5;i++){v+=a*noise(p);p=r*p*2.03+vec2(1.7,9.2);a*=0.5;}return v/0.97;}',
    ''
  ].join('\n');

  // Paper: r = height (tooth), g = permeability along fibres. Scale is in CSS pixels.
  var FS_PAPER = NOISE + [
    'uniform vec2 u_size;', // texture size
    'uniform vec2 u_css;',  // hero size in CSS px
    'void main(){',
    '  vec2 px=gl_FragCoord.xy/u_size*u_css;',
    '  float tooth=fbm(px*0.09)*0.65+noise(px*0.33)*0.35;',
    '  float f=0.0;',                               // cotton fibres: short stretched streaks
    '  for(int i=0;i<3;i++){',
    '    float an=float(i)*2.1+0.4; vec2 d=vec2(cos(an),sin(an));',
    '    vec2 q=vec2(dot(px,d),dot(px,vec2(-d.y,d.x)));',
    '    f+=smoothstep(0.62,0.9,noise(q*vec2(0.035,0.42)+float(i)*13.7));',
    '  }',
    '  float perm=clamp(0.28+0.5*fbm(px*0.05+7.3)+0.35*f,0.0,1.0);',
    '  gl_FragColor=vec4(tooth,perm,0.0,1.0);',
    '}'
  ].join('\n');

  // Opening painting, laid out after the reference: blooms on the left and right edges,
  // sienna and ochre running into indigo while still wet.
  var FS_INIT = NOISE + [
    'uniform vec2 u_size;',
    'uniform float u_aspect;',
    'vec2 W;',                                           // shared warp so washes look poured, not round
    'float n2(vec2 p){return noise(p)*0.67+noise(p*2.1+5.3)*0.33;}',
    'float blob(vec2 p, vec2 c, vec2 r, float rag, float seed){',
    '  vec2 q=p+W+(vec2(noise(p*3.3+seed),noise(p*3.3+seed+3.1))-0.5)*0.10;',
    '  float d=length((q-c)/r);',
    '  float w=(n2(p*6.5+seed*1.7)-0.5)*rag+(noise(p*22.0+seed)-0.5)*0.12;',
    '  float sd=(d+w-1.0)*min(r.x,r.y);',                  // signed distance in screen-height units
    '  return 1.0-smoothstep(-0.012,0.0,sd);',
    '}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/u_size;',
    '  float A=u_aspect; float Ar=min(A,1.9);',
    '  vec2 p=vec2(uv.x*A,uv.y);',
    '  W=(vec2(fbm(p*1.4+11.0),fbm(p*1.4+23.0))-0.5)*0.34;',
    '  float xr=A;',
    '  float load=0.55+0.9*fbm(p*2.6+2.0);',             // uneven pigment load inside each wash
    '  float S=0.0,I=0.0,O=0.0;',
    // top-left corner: peach halo, sienna body, indigo running into it from below
    '  O+=0.20*blob(p,vec2(0.0,0.9),vec2(0.24*Ar,0.34),0.55,1.0);',
    '  S+=0.12*blob(p,vec2(0.0,0.92),vec2(0.2*Ar,0.29),0.5,2.0);',
    '  S+=0.52*blob(p,vec2(-0.02*Ar,0.95),vec2(0.13*Ar,0.21),0.45,3.0)*load;',
    '  I+=0.55*blob(p,vec2(-0.01*Ar,0.71),vec2(0.085*Ar,0.11),0.5,4.0)*load;',
    '  S+=0.16*blob(p,vec2(0.0,0.74),vec2(0.11*Ar,0.1),0.55,5.0);',
    // right: big peach/sienna from the top, indigo core, peach taper, sienna at the bottom
    '  O+=0.24*blob(p,vec2(xr,0.84),vec2(0.25*Ar,0.48),0.55,9.0);',
    '  S+=0.13*blob(p,vec2(xr,0.84),vec2(0.21*Ar,0.42),0.5,10.0);',
    '  S+=0.52*blob(p,vec2(xr+0.01*Ar,1.0),vec2(0.12*Ar,0.21),0.45,11.0)*load;',
    '  I+=0.62*blob(p,vec2(xr-0.012*Ar,0.79),vec2(0.065*Ar,0.12),0.5,12.0)*load;',
    '  S+=0.15*blob(p,vec2(xr,0.52),vec2(0.085*Ar,0.20),0.55,13.0);',
    '  O+=0.14*blob(p,vec2(xr,0.45),vec2(0.10*Ar,0.26),0.55,14.0);',
    '  S*=1.0-0.75*smoothstep(0.08,0.3,I); O*=1.0-0.8*smoothstep(0.08,0.3,I);',  // indigo pushes the warm colours aside
    '  vec3 c=vec3(S,I,O);',
    '  float any=max(max(S,I),O);',
    '  float w=smoothstep(0.01,0.08,any)*(0.24+0.14*fbm(p*4.0+30.0));',      // painted wet
    '  w+=0.3*smoothstep(0.66,0.8,fbm(p*4.5+41.0))*step(0.08,any);',          // extra-wet pools: they bloom as it dries
    '  gl_FragColor=vec4(c,w);',
    '}'
  ].join('\n');

  // One simulation step
  var FS_SIM = NOISE + [
    'uniform sampler2D u_state;',
    'uniform sampler2D u_paper;',
    'uniform vec2 u_texel;',
    'uniform float u_evap;',
    'void flowFrom(vec4 s, vec4 nb, float k, inout float dw, inout vec3 dc){',
    '  float w=s.a, wn=nb.a;',
    '  float lo=min(w,wn), hi=max(w,wn);',
    '  float thr=0.09+0.24*(1.0-k);',                    // water only crosses dry paper when there is enough
    '  float open=max(step(0.012,lo),step(thr,hi));',
    '  float fw=(wn-w)*0.2*k*open;',                     // >0: water flows in from the neighbour
    '  dw+=fw;',
    '  vec3 conc=fw>0.0 ? nb.rgb/max(wn,0.05) : s.rgb/max(w,0.05);',
    '  dc+=fw*min(conc,vec3(6.0))*0.32;',                 // pigment carried by the water
    '  dc+=(nb.rgb-s.rgb)*0.028*k*smoothstep(0.0,0.1,lo);', // pigments mixing inside the wet film
    '}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy*u_texel;',
    '  vec2 dx=vec2(u_texel.x,0.0), dy=vec2(0.0,u_texel.y);',
    '  vec4 s=texture2D(u_state,uv);',
    '  vec4 a=texture2D(u_state,uv+dx), b=texture2D(u_state,uv-dx), c=texture2D(u_state,uv+dy), d=texture2D(u_state,uv-dy);',
    '  float k0=texture2D(u_paper,uv).g;',
    '  float ka=0.5*(k0+texture2D(u_paper,uv+dx).g), kb=0.5*(k0+texture2D(u_paper,uv-dx).g);',
    '  float kc=0.5*(k0+texture2D(u_paper,uv+dy).g), kd=0.5*(k0+texture2D(u_paper,uv-dy).g);',
    '  float dw=0.0; vec3 dc=vec3(0.0);',
    '  flowFrom(s,a,ka,dw,dc); flowFrom(s,b,kb,dw,dc); flowFrom(s,c,kc,dw,dc); flowFrom(s,d,kd,dw,dc);',
    '  float minN=min(min(a.a,b.a),min(c.a,d.a));',
    '  float edge=smoothstep(0.0,0.12,s.a-minN);',       // the rim of a wet area dries first
    '  float w=max(s.a+dw-u_evap*(1.0+5.0*edge),0.0);',
    '  vec3 col=max(s.rgb+dc,vec3(0.0));',
    '  gl_FragColor=vec4(min(col,vec3(2.0)),min(w,1.2));',
    '}'
  ].join('\n');

  // Brush stamp / pigment drop: one capsule-shaped dab from u_a to u_b
  var FS_STAMP = NOISE + [
    'uniform sampler2D u_state;',
    'uniform sampler2D u_paper;',
    'uniform vec2 u_texel;',
    'uniform float u_aspect;',
    'uniform vec2 u_a; uniform vec2 u_b;',   // segment, uv
    'uniform float u_r;',                    // radius, in hero-height units
    'uniform vec3 u_pig;',                   // brush colour (pigment mix)
    'uniform float u_load;',                 // 1 = freshly loaded, 0 = dry brush
    'uniform float u_water;',
    'uniform float u_deposit;',
    'uniform float u_smudge;',
    'uniform float u_drop;',                 // 1 = pigment drop instead of a stroke
    'uniform float u_seed;',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy*u_texel;',
    '  vec2 asp=vec2(u_aspect,1.0);',
    '  vec2 p=uv*asp, a=u_a*asp, b=u_b*asp, ab=b-a;',
    '  float t=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-9),0.0,1.0);',
    '  float d=length(p-(a+ab*t));',
    '  vec4 pp=texture2D(u_paper,uv);',
    '  float rag=(fbm(p/u_r*1.3+u_seed)-0.5)*mix(0.35,0.9,u_drop);',
    '  float m=1.0-smoothstep(0.55,1.0,d/u_r+rag);',
    '  float dry=1.0-u_load;',                                    // a drying brush skips the valleys of the paper
    '  m*=mix(1.0,smoothstep(dry*0.85-0.05,dry*0.85+0.2,pp.r+0.15*noise(p/u_r*6.0)),step(u_drop,0.5));',
    '  vec4 s=texture2D(u_state,uv);',
    // smudge: pull the wet paint behind the brush forward along the stroke
    '  vec2 dir=length(ab)>1e-6?normalize(ab):vec2(0.0);',
    '  vec4 behind=texture2D(u_state,uv-dir/asp*u_r*0.7);',
    '  float sm=m*u_smudge*mix(0.35,1.0,smoothstep(0.0,0.3,max(s.a,behind.a)));',
    '  s.rgb=mix(s.rgb,behind.rgb,sm);',
    '  s.rgb+=u_pig*m*u_deposit;',
    '  s.a=max(s.a,u_water*m)+u_water*m*0.08;',
    '  gl_FragColor=vec4(min(s.rgb,vec3(1.6)),min(s.a,1.2));',
    '}'
  ].join('\n');

  // Blend the state toward a second texture (Reset), or copy (u_k = 0)
  var FS_MIX = 'precision highp float;uniform sampler2D u_state;uniform sampler2D u_init;uniform vec2 u_texel;uniform float u_k;' +
    'void main(){vec2 uv=gl_FragCoord.xy*u_texel;gl_FragColor=mix(texture2D(u_state,uv),texture2D(u_init,uv),u_k);}';

  // Opening animation: pigment is dropped onto the paper as a handful of drops, one after another.
  // Each drop lands as a small dot and blooms outward with a crisp wet edge (fast at first, then
  // slowing). A bloom carries the opening painting's pigment for wherever it reaches, so where
  // neighbouring drops meet, their wet colours run into each other; the simulation then dries it.
  var FS_REVEAL = NOISE + [
    'uniform sampler2D u_state;',
    'uniform sampler2D u_init;',
    'uniform vec2 u_texel;',
    'uniform float u_aspect;',
    'uniform float u_t;',            // seconds since the opening started
    'uniform vec4 u_dropsR[16];',    // uv x, uv y, start time, max radius (height units)
    'uniform int u_countR;',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy*u_texel;',
    '  vec2 asp=vec2(u_aspect,1.0); vec2 p=uv*asp;',
    '  float m=0.0, band=0.0;',
    '  for(int k=0;k<16;k++){',
    '    if(k>=u_countR) break;',
    '    vec4 d=u_dropsR[k];',
    '    float age=u_t-d.z; if(age<0.0) continue;',
    '    float grow=1.0-exp(-age*1.25);',
    '    float r=d.w*(0.05+0.95*grow);',
    '    float dist=length(p-d.xy*asp);',
    '    dist+=(fbm(p*5.0+float(k)*3.7)-0.5)*r*0.55+(noise(p*26.0+float(k))-0.5)*r*0.08;', // ragged bloom edge
    '    float inside=1.0-smoothstep(r-0.006,r,dist);',
    '    m=max(m,inside);',
    '    band=max(band,inside*(1.0-smoothstep(0.0,0.05,r-dist))*(1.0-grow*0.7));',       // wet front
    '  }',
    '  vec4 s=texture2D(u_state,uv), i=texture2D(u_init,uv);',
    '  float painted=step(0.01,max(max(i.r,i.g),i.b));',
    '  s.rgb=max(s.rgb,i.rgb*m);',
    '  s.a=max(s.a,(i.a+0.25*band)*m*painted);',
    '  gl_FragColor=s;',
    '}'
  ].join('\n');

  // Final colour
  var FS_DISPLAY = NOISE + [
    'uniform sampler2D u_state;',
    'uniform vec2 u_res;',
    'uniform vec2 u_simTexel;',
    'uniform vec4 u_clear;',
    'uniform float u_pxScale;',   // display pixels per CSS pixel
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/u_res;',
    '  vec2 px=gl_FragCoord.xy/u_pxScale;',
    '  float aspect=u_res.x/u_res.y; vec2 asp=vec2(aspect,1.0);',
    // jitter the lookup by a fibre-scale amount so edges read as paper, not as a blurred upscale
    '  vec2 j=(vec2(noise(px*0.11),noise(px*0.11+17.3))-0.5)*u_simTexel*2.2;',
    '  vec4 s=texture2D(u_state,uv+j);',
    '  vec3 c=s.rgb; float w=s.a;',
    '  vec2 o=u_simTexel*2.0;',
    '  vec3 avg=(texture2D(u_state,uv+j+vec2(o.x,0.0)).rgb+texture2D(u_state,uv+j-vec2(o.x,0.0)).rgb+texture2D(u_state,uv+j+vec2(0.0,o.y)).rgb+texture2D(u_state,uv+j-vec2(0.0,o.y)).rgb)*0.25;',
    '  c+=max(c-avg,vec3(0.0))*1.4;',                       // darker rim where a wash ends
    '  float tooth=noise(px*0.45)*0.55+noise(px*0.14)*0.45;',
    '  c*=vec3(0.82+0.36*tooth, 0.62+0.76*tooth, 0.88+0.24*tooth);',   // indigo granulates most
    '  c*=1.0+0.22*smoothstep(0.0,0.25,w);',                         // wet paint reads darker
    '  vec2 e=max(abs(uv-u_clear.xy)*asp-u_clear.zw*asp,0.0);',
    '  float dr=length(e)+(fbm(uv*asp*5.0)-0.5)*0.08;',
    '  c*=1.0-0.7*(1.0-smoothstep(0.0,0.2,dr));',                   // keep the headline area light
    '  vec3 paper=vec3(0.961,0.937,0.902);',
    '  paper*=1.0-(fbm(px*0.004)-0.5)*0.03;',
    '  vec3 aS=vec3(0.337,1.041,1.514);',    // -ln(#B65A38) burnt sienna
    '  vec3 aI=vec3(1.852,1.551,1.053);',    // -ln(#283659) indigo
    '  vec3 aO=vec3(0.147,0.498,0.877);',    // -ln(#DC9B6A) warm ochre
    '  vec3 col=paper*exp(-(c.r*aS+c.g*aI+c.b*aO));',
    '  col+=(tooth-0.5)*0.022;',
    '  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);',
    '}'
  ].join('\n');

  // ---------------------------------------------------------------------------
  // WebGL plumbing
  // ---------------------------------------------------------------------------
  var gl, isGL2 = false, P = {}, quad, texFmt, simOK = false;
  var paperT, initT, stateA, stateB;            // {tex, fbo}
  var simW = 2, simH = 2, dispW = 2, dispH = 2, heroW = 1, heroH = 1;
  var EVAP = 0.0011, STEPS_PER_SEC = 150;
  var settledSaved = false;
  var REVEAL_SECONDS = 5.2;
  var reveal = { state: 'waiting', start: 0 };   // waiting → running → done

  function sh(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('[watercolor]', gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  function program(fs, names) {
    var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    var p = gl.createProgram();
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('[watercolor] link'); return null; }
    var u = {};
    names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return { p: p, u: u };
  }

  // Pick a render target format: half float where possible, 8-bit as a last resort
  function chooseFormat() {
    var cands = [];
    if (isGL2) {
      if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        cands.push({ internal: gl.RGBA16F, type: gl.HALF_FLOAT, float: true });
    } else {
      var hf = gl.getExtension('OES_texture_half_float');
      gl.getExtension('OES_texture_half_float_linear');
      gl.getExtension('EXT_color_buffer_half_float');
      if (hf) cands.push({ internal: gl.RGBA, type: hf.HALF_FLOAT_OES, float: true });
    }
    cands.push({ internal: gl.RGBA, type: gl.UNSIGNED_BYTE, float: false });
    for (var i = 0; i < cands.length; i++) {
      var t = target(4, 4, cands[i]);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (ok) return cands[i];
    }
    return null;
  }

  function target(w, h, fmt) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internal, w, h, 0, gl.RGBA, fmt.type, null);
    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex: tex, fbo: fbo };
  }

  function initGL() {
    simOK = false;
    var opts = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true };
    gl = canvas.getContext('webgl2', opts);
    isGL2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', opts);
    if (!gl) return;
    texFmt = chooseFormat();
    if (!texFmt) return;
    if (!texFmt.float) { EVAP = 0.005; STEPS_PER_SEC = 60; } // 8-bit can't hold tiny changes

    P.paper = program(FS_PAPER, ['u_size', 'u_css']);
    P.init = program(FS_INIT, ['u_size', 'u_aspect']);
    P.sim = program(FS_SIM, ['u_state', 'u_paper', 'u_texel', 'u_evap']);
    P.stamp = program(FS_STAMP, ['u_state', 'u_paper', 'u_texel', 'u_aspect', 'u_a', 'u_b', 'u_r', 'u_pig', 'u_load', 'u_water', 'u_deposit', 'u_smudge', 'u_drop', 'u_seed']);
    P.mix = program(FS_MIX, ['u_state', 'u_init', 'u_texel', 'u_k']);
    P.reveal = program(FS_REVEAL, ['u_state', 'u_init', 'u_texel', 'u_aspect', 'u_t', 'u_dropsR', 'u_countR']);
    P.display = program(FS_DISPLAY, ['u_state', 'u_res', 'u_simTexel', 'u_clear', 'u_pxScale']);
    for (var k in P) if (!P[k]) return;

    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    simOK = true;
  }

  function bindTex(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
  function draw(fbo, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function swap() { var t = stateA; stateA = stateB; stateB = t; }

  function freeTargets() {
    [paperT, initT, stateA, stateB].forEach(function (t) { if (t) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } });
    paperT = initT = stateA = stateB = null;
  }

  // (Re)create the paper and the opening painting at the current size
  function buildSim() {
    freeTargets();
    simW = Math.max(64, Math.round(Math.min(heroW * 0.6, 820)));
    simH = Math.max(64, Math.round(simW * heroH / heroW));
    var u8 = { internal: gl.RGBA, type: gl.UNSIGNED_BYTE };
    paperT = target(simW, simH, u8);
    initT = target(simW, simH, texFmt);
    stateA = target(simW, simH, texFmt);
    stateB = target(simW, simH, texFmt);

    gl.useProgram(P.paper.p);
    gl.uniform2f(P.paper.u.u_size, simW, simH);
    gl.uniform2f(P.paper.u.u_css, heroW, heroH);
    draw(paperT.fbo, simW, simH);

    gl.useProgram(P.init.p);
    gl.uniform2f(P.init.u.u_size, simW, simH);
    gl.uniform1f(P.init.u.u_aspect, heroW / heroH);
    draw(initT.fbo, simW, simH);
    settledSaved = false;

    if (reveal.state === 'done') {
      // A resize after the opening has played: show the painting already dry
      draw(stateA.fbo, simW, simH);
      step(900);
      wake(0.2);
    } else {
      // Blank paper until the preloader hands over; the opening animation paints it
      gl.bindFramebuffer(gl.FRAMEBUFFER, stateA.fbo);
      gl.viewport(0, 0, simW, simH);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (reveal.state === 'running') wake(REVEAL_SECONDS + 6);
    }
  }

  // Where the opening drops land: [uv x, uv y, start (s), radius as a share of the wash size]
  var OPEN_DROPS = [
    // top-left corner: sienna first, then indigo below it, then the peach edges
    [0.03, 0.92, 0.00, 1.0], [0.09, 0.82, 0.35, 0.9], [0.02, 0.71, 0.75, 0.8],
    [0.15, 0.93, 1.10, 0.8], [0.12, 0.70, 1.45, 0.75],
    // top-right down to the middle: sienna at the top, the indigo core, then down the edge
    [0.97, 0.95, 0.20, 1.0], [0.89, 0.88, 0.55, 0.9], [0.975, 0.79, 0.90, 0.75],
    [0.92, 0.66, 1.25, 0.9], [0.97, 0.52, 1.60, 0.85], [0.88, 0.47, 1.95, 0.8], [0.96, 0.36, 2.25, 0.75]
  ];
  var dropsR = new Float32Array(16 * 4);

  function revealPass(t) {
    var Ar = Math.min(heroW / heroH, 1.9);
    var base = 0.12 + 0.12 * Ar;                    // bloom size follows the wash size on this screen
    for (var k = 0; k < OPEN_DROPS.length; k++) {
      var d = OPEN_DROPS[k];
      dropsR.set([d[0], d[1], d[2], base * d[3]], k * 4);
    }
    gl.useProgram(P.reveal.p);
    var u = P.reveal.u;
    gl.uniform1i(u.u_state, 0); gl.uniform1i(u.u_init, 1);
    gl.uniform2f(u.u_texel, 1 / simW, 1 / simH);
    gl.uniform1f(u.u_aspect, heroW / heroH);
    gl.uniform1f(u.u_t, t);
    gl.uniform4fv(u.u_dropsR, dropsR);
    gl.uniform1i(u.u_countR, OPEN_DROPS.length);
    bindTex(0, stateA.tex); bindTex(1, initT.tex);
    draw(stateB.fbo, simW, simH);
    swap();
  }

  function startReveal() {
    if (reveal.state !== 'waiting') return;
    reveal.state = 'running';
    reveal.start = now();
    wake(REVEAL_SECONDS + 6);   // spreading, then a few seconds of bleeding and drying
  }

  function step(n) {
    gl.useProgram(P.sim.p);
    gl.uniform1i(P.sim.u.u_state, 0);
    gl.uniform1i(P.sim.u.u_paper, 1);
    gl.uniform2f(P.sim.u.u_texel, 1 / simW, 1 / simH);
    gl.uniform1f(P.sim.u.u_evap, EVAP);
    bindTex(1, paperT.tex);
    for (var i = 0; i < n; i++) {
      bindTex(0, stateA.tex);
      draw(stateB.fbo, simW, simH);
      swap();
    }
  }

  function stamp(a, b, o) {
    gl.useProgram(P.stamp.p);
    var u = P.stamp.u;
    gl.uniform1i(u.u_state, 0); gl.uniform1i(u.u_paper, 1);
    gl.uniform2f(u.u_texel, 1 / simW, 1 / simH);
    gl.uniform1f(u.u_aspect, heroW / heroH);
    gl.uniform2f(u.u_a, a[0], a[1]); gl.uniform2f(u.u_b, b[0], b[1]);
    gl.uniform1f(u.u_r, o.r);
    gl.uniform3f(u.u_pig, o.pig[0], o.pig[1], o.pig[2]);
    gl.uniform1f(u.u_load, o.load);
    gl.uniform1f(u.u_water, o.water);
    gl.uniform1f(u.u_deposit, o.deposit);
    gl.uniform1f(u.u_smudge, o.smudge);
    gl.uniform1f(u.u_drop, o.drop ? 1 : 0);
    gl.uniform1f(u.u_seed, Math.random() * 50);
    bindTex(0, stateA.tex); bindTex(1, paperT.tex);
    draw(stateB.fbo, simW, simH);
    swap();
  }

  function mixPass(srcTex, otherTex, k, dstFbo) {
    gl.useProgram(P.mix.p);
    gl.uniform1i(P.mix.u.u_state, 0); gl.uniform1i(P.mix.u.u_init, 1);
    gl.uniform2f(P.mix.u.u_texel, 1 / simW, 1 / simH);
    gl.uniform1f(P.mix.u.u_k, k);
    bindTex(0, srcTex); bindTex(1, otherTex);
    draw(dstFbo, simW, simH);
  }
  function mixToInit(k) { mixPass(stateA.tex, initT.tex, k, stateB.fbo); swap(); }
  // Keep the dried opening painting so Reset returns to it, not to the wet first pass
  function saveSettled() { mixPass(stateA.tex, paperT.tex, 0, initT.fbo); settledSaved = true; }

  function display() {
    gl.useProgram(P.display.p);
    var u = P.display.u;
    gl.uniform1i(u.u_state, 0);
    gl.uniform2f(u.u_res, dispW, dispH);
    gl.uniform2f(u.u_simTexel, 1 / simW, 1 / simH);
    gl.uniform4f(u.u_clear, clearRect[0], clearRect[1], clearRect[2], clearRect[3]);
    gl.uniform1f(u.u_pxScale, dispW / heroW);
    bindTex(0, stateA.tex);
    draw(null, dispW, dispH);
  }

  // ---------------------------------------------------------------------------
  // Size, headline clear zone, splatters
  // ---------------------------------------------------------------------------
  var clearRect = [0.3, 0.55, 0.25, 0.2];

  function updateClearRect() {
    if (!clearEl) return;
    var h = hero.getBoundingClientRect(), r = clearEl.getBoundingClientRect();
    if (!h.width || !h.height) return;
    var pad = 16;
    clearRect = [(r.left + r.width / 2 - h.left) / h.width, 1 - (r.top + r.height / 2 - h.top) / h.height,
      (r.width / 2 + pad) / h.width, (r.height / 2 + pad) / h.height];
  }

  var builtW = 0, builtH = 0;
  function resize() {
    var r = hero.getBoundingClientRect();
    heroW = Math.max(1, r.width); heroH = Math.max(1, r.height);
    var s = Math.min(window.devicePixelRatio || 1, 1.5);
    if (heroW * s > 2400) s = 2400 / heroW;
    dispW = canvas.width = Math.max(2, Math.round(heroW * s));
    dispH = canvas.height = Math.max(2, Math.round(heroH * s));
    updateClearRect();
    drawSplatters();
    if (!simOK) { drawFallback(); return; }
    // Repaint only when the shape really changes (not when a phone's address bar slides)
    var changed = !builtW || Math.abs(heroW - builtW) / builtW > 0.12 || Math.abs(heroH - builtH) / builtH > 0.25;
    if (changed) { builtW = heroW; builtH = heroH; buildSim(); }
    display();
  }

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Flicked-brush splatters near the painted edges, fixed to the paper
  function drawSplatters() {
    if (!splatterCanvas) return;
    var ctx = splatterCanvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    splatterCanvas.width = Math.round(heroW * dpr);
    splatterCanvas.height = Math.round(heroH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, heroW, heroH);
    var rand = rng(20261203);
    var sienna = [168, 74, 44], indigo = [40, 54, 89], terra = [140, 58, 34];
    var groups = [
      // x, y (fractions of the hero), spread in px, count, colours
      [0.955, 0.13, 26, 4, [indigo]], [0.93, 0.27, 40, 6, [sienna, terra]], [0.965, 0.42, 30, 4, [sienna]],
      [0.9, 0.52, 22, 3, [sienna]], [0.04, 0.38, 26, 4, [indigo, sienna]], [0.17, 0.12, 22, 3, [sienna]]
    ];
    var narrow = heroW < 768;
    groups.forEach(function (g) {
      var n = narrow ? Math.ceil(g[3] / 2) : g[3];
      for (var i = 0; i < n; i++) {
        var c = g[4][Math.floor(rand() * g[4].length)];
        var x = g[0] * heroW + (rand() - 0.5) * g[2] * 2, y = g[1] * heroH + (rand() - 0.5) * g[2] * 2;
        var r0 = 1.2 + Math.pow(rand(), 2.2) * (narrow ? 3.5 : 5.5);
        blot(ctx, x, y, r0, c, 0.55 + rand() * 0.35, rand);
        if (rand() < 0.4) {
          var ang = rand() * Math.PI * 2;
          blot(ctx, x + Math.cos(ang) * r0 * 3, y + Math.sin(ang) * r0 * 3, Math.max(0.6, r0 * 0.35), c, 0.6, rand);
        }
      }
    });
  }

  function blot(ctx, x, y, r, c, a, rand) {
    var pts = 14;
    ctx.beginPath();
    for (var i = 0; i <= pts; i++) {
      var th = (i / pts) * Math.PI * 2, rr = r * (0.9 + rand() * 0.2);
      var px = x + Math.cos(th) * rr, py = y + Math.sin(th) * rr * 0.92;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    var g = ctx.createRadialGradient(x, y, 0, x, y, r), rgb = c.join(',');
    g.addColorStop(0, 'rgba(' + rgb + ',' + (a * 0.65).toFixed(3) + ')');
    g.addColorStop(0.8, 'rgba(' + rgb + ',' + (a * 0.85).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
    ctx.fillStyle = g; ctx.fill();
  }

  // Static picture when WebGL isn't available
  function drawFallback() {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#F5EFE6'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    [[0.0, 0.05, 0.2, '182,90,56', 0.5], [0.0, 0.3, 0.1, '40,54,89', 0.45],
     [1.0, 0.1, 0.24, '220,155,106', 0.5], [1.0, 0.0, 0.14, '182,90,56', 0.55], [1.0, 0.22, 0.08, '40,54,89', 0.5]].forEach(function (b) {
      var g = ctx.createRadialGradient(b[0] * w, b[1] * h, 0, b[0] * w, b[1] * h, b[2] * w);
      g.addColorStop(0, 'rgba(' + b[3] + ',' + b[4] + ')'); g.addColorStop(1, 'rgba(' + b[3] + ',0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------------------
  // Brush
  // ---------------------------------------------------------------------------
  var PIGMENTS = { sienna: [1, 0, 0], indigo: [0, 1, 0], ochre: [0, 0, 1], water: [0, 0, 0] };
  var brushName = 'sienna';
  var stroke = null;
  var BRUSH_PX = 20;

  function toUV(e) {
    var r = hero.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
  }
  function blocked(t) { return !!t.closest('a, button, input, textarea, select, label, nav, h1, p, [data-wc-ui]'); }

  function dropAt(uv, name) {
    if (!simOK) return;
    var water = name === 'water';
    stamp(uv, uv, {
      r: (water ? 46 : 38 + Math.random() * 16) / heroH,
      pig: PIGMENTS[name], load: 1, water: water ? 1.0 : 0.95,
      deposit: water ? 0 : 0.5, smudge: 0, drop: true
    });
    wake(9);
  }

  function paintSegment(a, b, dist) {
    if (!simOK) return;
    var water = brushName === 'water';
    var load = Math.max(0.12, Math.exp(-stroke.len * 1.3));   // the brush runs dry along the stroke
    stroke.len += dist;
    var moving = dist > 0.0005;
    stamp(a, b, {
      // taper in at the start of a stroke, slimmer when the brush moves fast
      r: BRUSH_PX / heroH * (0.75 + 0.25 * load) * (0.45 + 0.55 * Math.min(1, stroke.len / 0.05)) * (1 - Math.min(dist * 6, 0.35)),
      pig: PIGMENTS[brushName], load: load,
      water: water ? 0.75 : 0.2 + 0.55 * load,
      deposit: water ? 0 : (moving ? 0.1 : 0.015) * (0.4 + 0.6 * load),
      smudge: water ? 0.6 : 0.4, drop: false
    });
    wake(9);
  }

  hero.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || blocked(e.target)) return;
    var uv = toUV(e);
    if (e.pointerType === 'touch') { stroke = { touch: true, start: uv, t: performance.now(), x: e.clientX, y: e.clientY }; return; }
    e.preventDefault();                                   // no text selection while painting
    try { hero.setPointerCapture(e.pointerId); } catch (err) {}
    stroke = { last: uv, len: 0, moved: 0, startPx: [e.clientX, e.clientY], queue: [] };
  });

  hero.addEventListener('pointermove', function (e) {
    if (!stroke || stroke.touch) return;
    stroke.moved = Math.max(stroke.moved, Math.hypot(e.clientX - stroke.startPx[0], e.clientY - stroke.startPx[1]));
    if (stroke.moved < 4) return;
    stroke.queue.push(toUV(e));
    wake(9);
  });

  function endStroke(e) {
    if (!stroke) return;
    if (stroke.touch) {
      var quick = performance.now() - stroke.t < 400 && Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y) < 10;
      if (quick && e.type === 'pointerup') dropAt(stroke.start, brushName);
    } else if (stroke.moved < 4 && e.type === 'pointerup') {
      dropAt(stroke.last, brushName);                     // a click without dragging: a pigment drop
    } else {
      flushStroke();
    }
    stroke = null;
  }
  hero.addEventListener('pointerup', endStroke);
  hero.addEventListener('pointercancel', endStroke);

  function flushStroke() {
    if (!stroke || stroke.touch || !stroke.queue.length) return;
    var asp = heroW / heroH;
    var q = stroke.queue; stroke.queue = [];
    var every = Math.max(1, Math.ceil(q.length / 6));     // at most ~6 dabs per frame
    for (var i = every - 1; ; i += every) {
      var b = q[Math.min(i, q.length - 1)], a = stroke.last;
      paintSegment(a, b, Math.hypot((b[0] - a[0]) * asp, b[1] - a[1]));
      stroke.last = b;
      if (i >= q.length - 1) break;
    }
  }

  // Controls
  var swatches = Array.prototype.slice.call(hero.querySelectorAll('[data-wc-brush]'));
  function selectBrush(name) {
    brushName = name;
    swatches.forEach(function (s) {
      var on = s.getAttribute('data-wc-brush') === name;
      s.setAttribute('aria-checked', on ? 'true' : 'false');
      s.tabIndex = on ? 0 : -1;
    });
  }
  swatches.forEach(function (s, i) {
    s.addEventListener('click', function () { selectBrush(s.getAttribute('data-wc-brush')); });
    s.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var n = swatches[(i + d + swatches.length) % swatches.length];
      n.focus(); selectBrush(n.getAttribute('data-wc-brush'));
    });
  });
  selectBrush('sienna');

  var btnDrop = document.getElementById('wc-drop');
  if (btnDrop) btnDrop.addEventListener('click', function () {
    var left = Math.random() < 0.5, names = ['sienna', 'indigo', 'ochre'];
    dropAt([left ? 0.03 + Math.random() * 0.12 : 0.85 + Math.random() * 0.12, 0.15 + Math.random() * 0.7],
      names[Math.floor(Math.random() * 3)]);
  });

  var resetFrames = 0;
  var btnReset = document.getElementById('wc-reset');
  if (btnReset) btnReset.addEventListener('click', function () { resetFrames = 40; wake(settledSaved ? 1.5 : 6); });

  // ---------------------------------------------------------------------------
  // Loop: runs only while paint is wet (or resetting), on screen, with the tab visible
  // ---------------------------------------------------------------------------
  var activeUntil = 0, running = false, inView = true, last = 0, acc = 0;

  function now() { return performance.now() / 1000; }
  function wake(seconds) {
    activeUntil = Math.max(activeUntil, now() + seconds);
    start();
  }
  function start() {
    if (running || !simOK || !inView || document.hidden) return;
    running = true; last = performance.now(); acc = 0;
    requestAnimationFrame(frame);
  }

  function frame(ms) {
    if (!running) return;
    if (!inView || document.hidden || !simOK) { running = false; return; }
    var dt = Math.min((ms - last) / 1000, 0.05);
    last = ms;

    if (reveal.state === 'running') {
      var rt = now() - reveal.start;
      revealPass(rt);
      if (rt >= REVEAL_SECONDS) reveal.state = 'done';
    }
    if (stroke && !stroke.touch) flushStroke();
    if (resetFrames > 0) {
      mixToInit(resetFrames === 1 ? 1 : 0.1);
      resetFrames--;
    }
    acc += dt * STEPS_PER_SEC;
    var n = Math.min(Math.floor(acc), 8);
    acc -= n;
    if (n > 0) step(n);
    display();

    if (now() > activeUntil && !stroke && resetFrames === 0 && reveal.state !== 'running') {
      if (!settledSaved) saveSettled();
      running = false;
      return;
    }
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  initGL();
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); simOK = false; running = false; }, false);
  canvas.addEventListener('webglcontextrestored', function () { initGL(); builtW = 0; resize(); }, false);

  var resizeQueued = false;
  function queueResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function () { resizeQueued = false; resize(); });
  }
  window.addEventListener('resize', queueResize);
  if ('ResizeObserver' in window) new ResizeObserver(queueResize).observe(hero);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { updateClearRect(); if (simOK) display(); });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      if (inView && now() < activeUntil) start();
    }).observe(hero);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && now() < activeUntil) start(); });

  resize();

  // Start the opening once the hero is fully visible: when the preloader has landed its logo
  // and gone (or was skipped, or isn't shown on a repeat visit).
  function introOver() { return !document.body.classList.contains('loading'); }
  function checkIntro() {
    if (reveal.state !== 'waiting' || !introOver()) return;
    if (introObserver) introObserver.disconnect();
    setTimeout(startReveal, 120);
  }
  var introObserver = 'MutationObserver' in window ? new MutationObserver(checkIntro) : null;
  if (introObserver) introObserver.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
  else setTimeout(startReveal, 6000);
  checkIntro();
})();
