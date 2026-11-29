/* ILVARUM · Chromband
   Zeichnet das flüssige Chromband im Kopfbereich mit WebGL. Das Band ist ein
   verdrehter, flacher Körper mit elliptischem Querschnitt, in dem sich ein
   gedachtes Studio spiegelt. Es schwingt langsam, sein Licht folgt dem Zeiger,
   und beim Scrollen kommt es zur Ruhe.
   Ohne WebGL bleibt die statische Fassung (assets/img/chromband.svg) sichtbar. */
(function () {
  'use strict';

  var stage = document.querySelector('[data-chrome]');
  if (!stage) return;
  var canvas = stage.querySelector('canvas');
  if (!canvas || !canvas.getContext) return;

  var root = document.documentElement;
  var calm = root.classList.contains('calm');

  var VERT = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }';

  /* Koordinaten im Shader sind die Einheiten der statischen Fassung
     (1000 x 560), damit beide Fassungen dieselbe Form zeigen. */
  var FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uRes;',
    'uniform vec3 uBox;',      // x0, y0 in Pixeln (Ursprung oben links), Pixel je Einheit
    'uniform float uTime;',
    'uniform vec2 uLight;',    // Lichtposition in Einheiten
    'uniform float uReveal;',
    'uniform float uShadow;',
    'uniform vec4 uF[4];',     // vorderes Band: (x0, x1, cy, amp) (decay, cycles, phase, w0) (w1, twist, tw0, dim) (taper, -, -, -)
    'uniform vec4 uB[4];',     // hinteres Band
    'uniform sampler2D uEnv;',
    'const float PI = 3.14159265359;',
    'const float RHO = 0.30;',   // Dicke des Bands im Verhältnis zur Breite
    'const float IR2 = 11.1111;', // 1 / RHO^2
    'const float FOOT = 1.0;',    // Breite des Filters in Bildpunkten

    'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',

    /* Mittellinie: gedämpfte Welle. Liefert Lage quer zum Band (k, -1..1 innen),
       halbe sichtbare Breite (h), Steigung (m) und Verdrehung (th). */
    'float centre(vec2 p, float x0, float x1, float cy, float amp, float decay, float cycles, float phase, float w0, float w1, float twist, float tw0, float taper,',
    '             out float t, out float h, out float m, out float th, out float hn){',
    '  t = (p.x - x0) / (x1 - x0);',
    '  float en = exp(-decay * t);',
    '  float ang = 2.0 * PI * cycles * t + phase;',
    '  float yc = cy + amp * en * sin(ang);',
    '  m = amp * en * (cos(ang) * 2.0 * PI * cycles - decay * sin(ang)) / (x1 - x0);',
    '  th = PI * twist * t + tw0;',
    '  float ct = cos(th), st = sin(th);',
    '  float a = 0.5 * (w1 + (w0 - w1) * pow(max(1.0 - t, 0.0), taper));',
    '  hn = sqrt(ct * ct + RHO * RHO * st * st);',
    '  h = max(a * hn, 0.001);',
    '  return (p.y - yc) * inversesqrt(1.0 + m * m) / h;',
    '}',

    /* Die Umgebung liegt in zehn Schärfestufen vor (Zeilen 0-9 hinten, 10-19 vorn).
       lv wählt die Stufe passend zu dem Winkelbereich, den ein Bildpunkt abdeckt. */
    'vec3 envRow(float u, float row){ return texture2D(uEnv, vec2(u, (row + 0.5) / 20.0)).rgb; }',
    'vec3 envAt(float up, float fb, float lv){',
    '  float u = asin(clamp(up, -1.0, 1.0)) / PI + 0.5;',
    '  float l = clamp(lv, 0.0, 9.0);',
    '  return mix(envRow(u, l), envRow(u, 10.0 + l), fb);',
    '}',

    /* Normale im Querschnitt: sichtbarer Punkt auf der verdrehten Ellipse. */
    'vec2 secNormal(float k, float ct, float st, float hn){',
    '  float dn = clamp(k, -0.998, 0.998) * hn;',
    '  float qa = st * st + ct * ct * IR2;',
    '  float qb = dn * ct * st * (1.0 - IR2);',
    '  float qc = dn * dn * (ct * ct + st * st * IR2) - 1.0;',
    '  float v = (-qb + sqrt(max(qb * qb - qa * qc, 0.0))) / qa;',
    '  float ex = dn * ct + v * st;',
    '  float ey = -dn * st + v * ct;',
    '  return normalize(vec2(ex * ct - ey * st * IR2, ex * st + ey * ct * IR2));',
    '}',

    'vec4 band(vec2 p, float x0, float x1, float cy, float amp, float decay, float cycles, float phase, float w0, float w1, float twist, float tw0, float dim, float taper, float aa){',
    '  float t, h, m, th, hn;',
    '  float k = centre(p, x0, x1, cy, amp, decay, cycles, phase, w0, w1, twist, tw0, taper, t, h, m, th, hn);',
    '  if (t < -0.02 || t > 1.0) return vec4(0.0);',
    '  float edge = aa / max(h, aa);',
    '  float cover = (1.0 - smoothstep(1.0 - edge, 1.0, abs(k))) * clamp(h / aa, 0.0, 1.0);',
    '  cover *= 1.0 - smoothstep(uReveal - 0.06, uReveal, t);',
    '  if (cover <= 0.0) return vec4(0.0);',

    /* Normale am Punkt und einen Bildpunkt weiter zur Bandmitte. Ihr Abstand sagt,
       wie stark sich die Spiegelung innerhalb eines Bildpunkts dreht; an den Rändern
       und an dünnen Stellen ist das viel, dort wird weicher gefiltert. */
    '  float ct = cos(th), st = sin(th);',
    '  vec2 nn = secNormal(k, ct, st, hn);',
    '  float dk = aa / (1.25 * h) * (k < 0.0 ? -1.0 : 1.0);',
    '  float da = min(length(nn - secNormal(k - dk, ct, st, hn)) * FOOT, 2.0);',

    /* Langsame Wellen auf der Oberfläche: sie kippen die Normale leicht. */
    '  float tilt = 0.16 * sin(p.x * 0.0105 + uTime * 0.42 + 1.9 * k) + 0.07 * sin(p.x * 0.0230 - uTime * 0.31 + 1.3);',
    '  float cs = cos(tilt), sn = sin(tilt);',
    '  nn = vec2(nn.x * cs - nn.y * sn, nn.x * sn + nn.y * cs);',
    '  nn.y = max(nn.y, 0.03);',
    '  float inv = inversesqrt(1.0 + m * m);',
    '  vec2 e = vec2(-m, 1.0) * inv;',
    '  vec2 tau = vec2(1.0, m) * inv;',
    '  float along = 0.07 * sin(p.x * 0.017 - uTime * 0.45 + 2.6 * k);',
    '  vec3 n = normalize(vec3(e * nn.x + tau * along * nn.y, nn.y));',

    '  vec3 r = vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0);',
    '  vec2 toL = clamp((uLight - p) / 520.0, -1.0, 1.0);',
    '  float rot = 0.50 * toL.x;',
    '  float up = dot(r.xy, vec2(sin(rot), -cos(rot))) + 0.16 * toL.y * (1.0 - abs(r.y));',
    '  float fb = smoothstep(-0.45, 0.25, r.z);',
    '  vec3 c = envAt(up, fb, log2(max(da * 1303.8, 1.0))) * dim;',

    /* Glanzlicht: je breiter der Winkelbereich im Bildpunkt, desto breiter und
       flacher die Spitze, bei gleicher Lichtmenge. */
    '  vec3 l = normalize(vec3(uLight - p, 260.0));',
    '  float nh = max(dot(n, normalize(l + vec3(0.0, 0.0, 1.0))), 0.0);',
    '  float v2 = da * da / 12.0;',
    '  float s1 = 1.0 / (1.0 / 180.0 + v2), s2 = 1.0 / (1.0 / 22.0 + v2);',
    '  c += (pow(nh, s1) * 1.10 * sqrt(s1 / 180.0) + pow(nh, s2) * 0.12 * sqrt(s2 / 22.0)) * (0.35 + 0.65 * dim);',
    /* Lichtkante an der Spitze, solange das Band einläuft. */
    '  float tip = 1.0 - smoothstep(0.0, 0.10, uReveal - t);',
    '  c += tip * tip * 0.9 * step(uReveal, 1.19);',
    '  return vec4(c * cover, cover);',
    '}',

    /* Weicher Schatten, den das vordere Band auf das hintere wirft. */
    'float mask(vec2 p, float x0, float x1, float cy, float amp, float decay, float cycles, float phase, float w0, float w1, float twist, float tw0, float taper){',
    '  float t, h, m, th, hn;',
    '  float k = centre(p, x0, x1, cy, amp, decay, cycles, phase, w0, w1, twist, tw0, taper, t, h, m, th, hn);',
    '  if (t < -0.02 || t > 1.0) return 0.0;',
    '  float soft = clamp(16.0 / max(h, 1.0), 0.15, 1.2);',
    '  return (1.0 - smoothstep(1.0 - 0.3 * soft, 1.0 + soft, abs(k))) * (1.0 - smoothstep(uReveal - 0.06, uReveal, t));',
    '}',

    'void main(){',
    '  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
    '  vec2 p = (px - uBox.xy) / uBox.z;',
    '  float aa = 1.25 / uBox.z;',
    '  vec2 sd = (p - vec2(470.0, 522.0)) / vec2(440.0, 22.0);',
    '  vec4 col = vec4(0.0, 0.0, 0.0, exp(-dot(sd, sd) * 2.2) * uShadow * min(uReveal, 1.0));',
    '  vec4 b = band(p, uB[0].x, uB[0].y, uB[0].z, uB[0].w, uB[1].x, uB[1].y, uB[1].z, uB[1].w, uB[2].x, uB[2].y, uB[2].z, uB[2].w, uB[3].x, aa);',
    '  if (b.a > 0.0) {',
    '    float sh = mask(p + vec2(-8.0, -22.0), uF[0].x, uF[0].y, uF[0].z, uF[0].w, uF[1].x, uF[1].y, uF[1].z, uF[1].w, uF[2].x, uF[2].y, uF[2].z, uF[3].x);',
    '    b.rgb *= 1.0 - 0.6 * sh;',
    '  }',
    '  col = b + col * (1.0 - b.a);',
    '  vec4 f = band(p, uF[0].x, uF[0].y, uF[0].z, uF[0].w, uF[1].x, uF[1].y, uF[1].z, uF[1].w, uF[2].x, uF[2].y, uF[2].z, uF[2].w, uF[3].x, aa);',
    '  col = f + col * (1.0 - f.a);',
    '  col.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * col.a;',
    '  gl_FragColor = col;',
    '}'
  ].join('\n');

  /* Das gespiegelte Studio als Helligkeit über dem Höhenwinkel (in Grad):
     unten der Boden, bei 0 der Horizont, oben das große Flächenlicht.
     VORN gilt für Spiegelungen zur Kamera hin, HINTEN für die Rückseite. */
  var VORN = [
    [-90, 0.86], [-65, 0.72], [-40, 0.42], [-18, 0.16], [-4, 0.04], [-0.6, 0.015], [0.0, 0.03], [0.5, 0.80],
    [6, 0.52], [16, 0.34], [26, 0.26], [31, 0.34], [34, 0.96], [41, 1.00], [63, 1.00], [71, 0.62], [80, 0.30], [90, 0.22]
  ];
  var HINTEN = [
    [-90, 0.86], [-65, 0.34], [-35, 0.08], [0, 0.015], [5, 0.03], [12, 0.40], [18, 0.90], [34, 0.95], [48, 0.45], [65, 0.25], [90, 0.22]
  ];
  var ENV_W = 2048;

  /* Form der beiden Bänder in Einheiten der Zeichenfläche. */
  var FRONT = { x0: -200, x1: 1060, cy: 245, amp: 165, decay: 1.75, cycles: 1.75, phase: 0.9, w0: 320, w1: 3, twist: 1.45, tw0: -0.35, dim: 1.0, taper: 0.7 };
  var BACK = { x0: -160, x1: 1100, cy: 300, amp: 125, decay: 1.25, cycles: 1.45, phase: 2.7, w0: 190, w1: 2, twist: 1.1, tw0: 0.3, dim: 0.7, taper: 0.9 };
  var LEVELS = 10;

  /* Helligkeit je Farbkanal über den Höhenwinkel, noch ohne Rundung. */
  function profile(points) {
    var ch = [new Float32Array(ENV_W), new Float32Array(ENV_W), new Float32Array(ENV_W)];
    var j = 0;
    for (var i = 0; i < ENV_W; i++) {
      var deg = (i / (ENV_W - 1)) * 180 - 90;
      while (j < points.length - 2 && deg > points[j + 1][0]) j++;
      var a = points[j], b = points[j + 1];
      var f = (deg - a[0]) / Math.max(b[0] - a[0], 1e-6);
      f = f < 0 ? 0 : f > 1 ? 1 : f;
      f = f * f * (3 - 2 * f);
      var v = a[1] + (b[1] - a[1]) * f;
      /* Am Horizont ist das Licht eine Spur wärmer, sonst leicht kühl. */
      var warm = Math.exp(-Math.pow((deg - 3) / 7, 2));
      ch[0][i] = Math.min(1, v * (0.985 + 0.035 * warm));
      ch[1][i] = Math.min(1, v * (0.992 + 0.004 * warm));
      ch[2][i] = Math.min(1, v * (1.02 - 0.075 * warm));
    }
    return ch;
  }

  /* Gleitender Mittelwert über 2 * half + 1 Werte, an den Enden fortgesetzt. */
  function box(src, half) {
    var n = src.length, pad = half + 1, pre = new Float64Array(n + 2 * pad + 1);
    for (var i = 0; i < n + 2 * pad; i++) pre[i + 1] = pre[i] + src[Math.min(n - 1, Math.max(0, i - pad))];
    var out = new Float32Array(n), size = 2 * half + 1;
    for (var k = 0; k < n; k++) out[k] = (pre[k + pad + half + 1] - pre[k + pad - half]) / size;
    return out;
  }

  /* Je Stufe doppelt so breit gefiltert: Stufe L mittelt über etwa 2^L Texel. */
  function envPixels() {
    var data = new Uint8Array(ENV_W * LEVELS * 2 * 4);
    [HINTEN, VORN].forEach(function (points, side) {
      var base = profile(points);
      for (var L = 0; L < LEVELS; L++) {
        var half = Math.max(0, Math.round(Math.pow(2, L) * 0.354 - 0.5));
        var row = (side * LEVELS + L) * ENV_W;
        for (var c = 0; c < 3; c++) {
          var vals = half > 0 ? box(box(base[c], half), half) : base[c];
          for (var i = 0; i < ENV_W; i++) data[(row + i) * 4 + c] = Math.round(255 * vals[i]);
        }
        for (var i2 = 0; i2 < ENV_W; i2++) data[(row + i2) * 4 + 3] = 255;
      }
    });
    return data;
  }

  var gl = null, prog = null, uni = {}, buf = null, tex = null;

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }

  function setup() {
    var opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    gl.useProgram(prog);
    ['uRes', 'uBox', 'uTime', 'uLight', 'uReveal', 'uShadow', 'uF', 'uB', 'uEnv'].forEach(function (n) { uni[n] = gl.getUniformLocation(prog, n); });
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ENV_W, LEVELS * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, envPixels());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(uni.uEnv, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }

  try {
    if (!setup()) { root.classList.add('no-gl'); return; }
  } catch (e) {
    root.classList.add('no-gl');
    return;
  }
  root.classList.add('gl');

  /* ---------- Maße ---------- */
  var BUDGET = 4.2e6;   // höchstens so viele Bildpunkte je Bild
  var quality = 1, dpr = 1, cssW = 0, cssH = 0, box = [0, 0, 1], unit = 1, offX = 0, offY = 0;

  function measure() {
    var r = stage.getBoundingClientRect();
    cssW = r.width; cssH = r.height;
    if (cssW < 1 || cssH < 1) return;
    var W = Math.min(Math.max(cssW, 480), 1300);
    unit = W / 1000;
    offX = (cssW - W) / 2;
    /* Auf flachen Fenstern rückt das Band nach oben, damit es über der Textkarte sichtbar bleibt. */
    offY = Math.min(Math.max(52, Math.min(window.innerWidth * 0.09, window.innerHeight * 0.32 - 150)), 140);
    dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    var area = cssW * Math.min(cssH, offY + 600 * unit) * dpr * dpr;
    if (area > BUDGET) dpr *= Math.sqrt(BUDGET / area);
    var w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    box = [offX * dpr, offY * dpr, unit * dpr];
    gl.viewport(0, 0, w, h);
    /* Nur der Streifen, in dem das Band liegt, wird gezeichnet. */
    var top = Math.max(0, Math.floor((offY - 40 * unit) * dpr));
    var bottom = Math.min(h, Math.ceil((offY + 600 * unit) * dpr));
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, h - bottom, w, Math.max(1, bottom - top));
  }

  /* ---------- Zustand ---------- */
  var last = performance.now(), time = 0;
  var reveal = calm ? 1.2 : 0, revealFrom = -1;
  var light = [560, 150], pointer = null, pointerAt = -1e9;
  var visible = true, running = false, lost = false, raf = 0;
  var slow = 0, frames = 0, skip = false, scrollAt = -1e9;

  var packed = new Float32Array(16);
  function pack(o, amp, phase, tw0) {
    packed[0] = o.x0; packed[1] = o.x1; packed[2] = o.cy; packed[3] = amp;
    packed[4] = o.decay; packed[5] = o.cycles; packed[6] = phase; packed[7] = o.w0;
    packed[8] = o.w1; packed[9] = o.twist; packed[10] = tw0; packed[11] = o.dim;
    packed[12] = o.taper;
    return packed;
  }

  function idleLight(t) { return [540 + 300 * Math.sin(t * 0.23), 170 + 110 * Math.cos(t * 0.31)]; }

  function draw(now) {
    raf = 0;
    if (lost || cssW < 1) return;
    /* Rührt sich weder Zeiger noch Seite, genügt jedes zweite Bild. */
    var idle = !calm && reveal >= 1.2 && now - pointerAt > 1600 && now - scrollAt > 400;
    if (idle && (skip = !skip)) { if (running) raf = requestAnimationFrame(draw); return; }
    var dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;

    if (!calm) {
      time += dt;
      if (revealFrom < 0) revealFrom = now + 200;
      var k = Math.min(Math.max((now - revealFrom) / 2100, 0), 1);
      reveal = (1 - Math.pow(1 - k, 3)) * 1.2;
      var home = idleLight(time);
      var mix = pointer ? Math.max(0, 1 - (now - pointerAt) / 5000) : 0;
      mix = mix * mix * (3 - 2 * mix);
      var tx = pointer ? home[0] + (pointer[0] - home[0]) * mix : home[0];
      var ty = pointer ? home[1] + (pointer[1] - home[1]) * mix : home[1];
      var ease = 1 - Math.exp(-dt * 5.5);
      light[0] += (tx - light[0]) * ease;
      light[1] += (ty - light[1]) * ease;
    }

    var sy = calm ? 0 : (window.pageYOffset || 0);
    var phase = sy * 0.0016;
    var still = 1 - 0.38 * Math.min(sy / Math.max(cssH * 0.9, 1), 1);
    var t = time;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uni.uRes, canvas.width, canvas.height);
    gl.uniform3f(uni.uBox, box[0], box[1], box[2]);
    gl.uniform1f(uni.uTime, time);
    gl.uniform2f(uni.uLight, light[0], light[1]);
    gl.uniform1f(uni.uReveal, reveal);
    gl.uniform1f(uni.uShadow, 0.55);
    gl.uniform4fv(uni.uF, pack(FRONT,
      FRONT.amp * still * (1 + 0.04 * Math.sin(t * 0.50)),
      FRONT.phase + 0.22 * Math.sin(t * 0.33) + phase,
      FRONT.tw0 + 0.20 * Math.sin(t * 0.21 + 0.6) + phase * 0.35));
    gl.uniform4fv(uni.uB, pack(BACK,
      BACK.amp * still * (1 + 0.05 * Math.sin(t * 0.43 + 2.0)),
      BACK.phase + 0.20 * Math.sin(t * 0.27 + 1.0) + phase * 0.7,
      BACK.tw0 + 0.24 * Math.sin(t * 0.17 + 2.1) - phase * 0.25));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* Wird das Gerät zu langsam, sinkt die Auflösung schrittweise. */
    if (!calm && !idle && quality > 0.7) {
      frames++;
      if (dt > 0.034) slow++;
      if (frames >= 90) {
        if (slow > 45) { quality = Math.max(0.7, quality * 0.8); measure(); }
        frames = 0; slow = 0;
      }
    }
    if (running && !calm) raf = requestAnimationFrame(draw);
  }

  function update() {
    var should = visible && !document.hidden && !lost;
    if (should && !running) { running = true; last = performance.now(); frames = 0; slow = 0; if (!raf) raf = requestAnimationFrame(draw); }
    else if (!should) { running = false; }
  }
  function once() { if (!raf && !lost) raf = requestAnimationFrame(draw); }

  /* ---------- Ereignisse ---------- */
  function onPointer(e) {
    if (calm) return;
    var r = stage.getBoundingClientRect();
    pointer = [(e.clientX - r.left - offX) / unit, (e.clientY - r.top - offY) / unit];
    pointerAt = performance.now();
  }
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerdown', onPointer, { passive: true });
  window.addEventListener('scroll', function () { scrollAt = performance.now(); }, { passive: true });

  var resizeTimer = 0;
  function onResize() { clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { measure(); if (calm || !running) once(); }, 60); }
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(stage);
  window.addEventListener('resize', onResize);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; update(); }, { rootMargin: '80px' }).observe(stage);
  }
  document.addEventListener('visibilitychange', update);

  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; running = false; root.classList.remove('gl'); root.classList.add('no-gl'); });
  canvas.addEventListener('webglcontextrestored', function () {
    try { if (setup()) { lost = false; root.classList.remove('no-gl'); root.classList.add('gl'); measure(); update(); once(); } } catch (e) {}
  });

  measure();
  if (calm) once(); else update();
})();
