/* Baby Panda Treks: real mountains in the browser.
   Plain WebGL2, no library. Heights: AWS Terrain Tiles (SRTM). Colour: Sentinel-2 cloudless 2016 by EOX,
   lit in Blender (_src/3d). Routes: OpenStreetMap, as shown in Thadam. */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- small matrix helpers (column-major) ---------- */
const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
};
// ox/oy shift the picture inside the frame without changing the perspective
const perspective = (fov, asp, n, f, ox, oy) => {
  const t = 1 / Math.tan(fov / 2);
  return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -ox, -oy, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
};
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const basis = (eye, at) => {
  const z = norm([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
  const x = norm(cross([0, 1, 0], z));
  return { x, y: cross(z, x), z };
};
const viewOf = (eye, { x, y, z }) => new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);

/* ---------- GL helpers ---------- */
function context(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!gl) throw new Error('no webgl2');
  return gl;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t);
    gl.shaderSource(sh, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
    const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u, a: (n) => gl.getAttribLocation(p, n) };
}
function texture(gl, img) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return t;
}
// a mountain path has patchy signal: ask up to three times before giving up. `early` is a request already on its way
const get = async (url, read, early) => {
  for (let n = 0; ; n++) {
    try { const r = await ((!n && early) || fetch(url)); if (!r.ok) throw new Error(`${r.status} ${url}`); return await read(r); }
    catch (err) { if (n === 2) throw err; await new Promise((ok) => setTimeout(ok, 400 * 3 ** n)); }
  }
};
const picture = (url, early) => get(url, async (r) => createImageBitmap(await r.blob()), early);

/* ---------- terrain files: heights as gradient-predicted deltas ---------- */
const cache = new Map();
export function terrain(base, id, light = 'gold', early) {
  const key = `${base}${id}`;
  if (!cache.has(key)) cache.set(key, (async () => {
    const [meta, buf] = await Promise.all([
      get(`${base}${id}.json`, (r) => r.json()),
      get(`${base}${id}.bin`, (r) => r.arrayBuffer()),
    ]);
    const d = new DataView(buf), G = meta.g, q = new Int32Array(G * G), h = new Float32Array(G * G);
    const k = (meta.hi - meta.lo) / 1600 / (meta.side * 1000) * meta.ex;
    for (let y = 0, i = 0, o = 0; y < G; y++) for (let x = 0; x < G; x++, i++) {
      let v = d.getInt8(o++);
      if (v === -128) { v = d.getInt16(o, true); o += 2; }
      const l = x ? q[i - 1] : y ? q[i - G] : 0, u = y ? q[i - G] : l;
      q[i] = v + (x && y ? l + u - q[i - G - 1] : l);
      h[i] = q[i] * k;
    }
    return { ...meta, h };
  })().catch((err) => { cache.delete(key); throw err; }));
  const pic = `${key}-${light}`;
  if (!cache.has(pic)) cache.set(pic, picture(`${pic}.webp`, early).catch((err) => { cache.delete(pic); throw err; }));
  return Promise.all([cache.get(key), cache.get(pic)]).then(([m, img]) => ({ ...m, img }));
}
export const heightAt = (t, x, z) => {
  const G = t.g - 1, fx = clamp((x + 0.5) * G, 0, G - 0.001), fz = clamp((z + 0.5) * G, 0, G - 0.001);
  const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, h = t.h, o = j * t.g + i;
  return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + t.g] * (1 - a) + h[o + t.g + 1] * a) * b;
};

/* ---------- shaders ---------- */
const LAND_V = `
in vec2 aP; in float aA, aB, aS;
uniform mat4 uM; uniform float uMix, uRise; uniform vec4 uMA, uMB;
out vec2 vUv; out vec3 vW; out float vMix, vMet, vS;
void main(){
  float r = length(aP) * 1.35;
  float m = smoothstep(0., 1., clamp(uMix * 1.7 - r * .7, 0., 1.));   // the change ripples out from the middle
  float rise = smoothstep(0., 1., clamp(uRise * 1.7 - r * .7, 0., 1.));
  float h = mix(aA, aB, m);
  vMet = mix(uMA.x + aA * uMA.y, uMB.x + aB * uMB.y, m);
  vec3 p = vec3(aP.x, h * rise - aS * .055, aP.y);
  if (aS > .5) p.y = -.055;
  vUv = (aP + .5) * .994 + .003; vW = p; vMix = m; vS = aS;
  gl_Position = uM * vec4(p, 1.);
}`;
const LAND_F = `
in vec2 vUv; in vec3 vW; in float vMix, vMet, vS; out vec4 o;
uniform sampler2D uA, uB; uniform float uLine, uStep, uAlpha, uGain, uFade; uniform vec3 uEye, uLens, uHaze;
float line(float m, float s){ float f = m / s; float d = abs(fract(f - .5) - .5) / max(fwidth(f), 1e-4); return 1. - smoothstep(.4, 1.5, d); }
void main(){
  vec3 c = mix(texture(uA, vUv).rgb, texture(uB, vUv).rgb, uFade < 0. ? vMix : uFade) * uGain;
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  float steep = 1. - smoothstep(.45, .8, abs(n.y));
  float strata = sin(vMet * .22) * .5 + sin(vMet * .083 + 1.3) * .5;       // basalt layers on the cliffs
  c *= 1. + steep * strata * .06;
  float dist = length(uEye - vW);
  c = mix(c, uHaze, smoothstep(1.2, 3.1, dist) * .30);
  vec3 lime = vec3(.706, .863, .424);
  float major = line(vMet, uStep * 5.), minor = line(vMet, uStep) * .5;
  float l = max(major, minor);
  c = mix(c, vec3(.022, .026, .016) + lime * l * .95, uLine);              // the paper map it rises from
  float lens = uLens.z * (1. - smoothstep(.055, .15, distance(vW.xz, uLens.xy)));
  c = mix(c, mix(c * .62, lime, l), lens);
  if (vS > 0.) {                                                           // cut side of the block
    float d = clamp(-vW.y / .055, 0., 1.);
    float bed = sin(vW.y * 330. + sin(vW.x * 9. + vW.z * 7.) * 1.1) * .5 + sin(vW.y * 121. + vW.x * 6. - vW.z * 5.) * .5;
    vec3 earth = mix(vec3(.21, .155, .11), vec3(.03, .024, .02), smoothstep(-.6, 1., d));
    c = mix(earth * (.86 + .2 * bed), vec3(.02, .024, .015), uLine * .8);
  }
  o = vec4(c * uAlpha, uAlpha);
}`;
const PATH_V = `
in vec3 aP, aQ; in float aD, aT;
uniform mat4 uM; uniform vec2 uR; uniform float uW, uRise;
out float vT, vD;
vec4 at(vec3 p){ return uM * vec4(p.x, p.y * uRise + .003, p.z, 1.); }
void main(){
  vec4 a = at(aP), b = at(aQ);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uR; d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
  a.xy += vec2(-d.y, d.x) * aD * uW / uR * a.w; a.z -= .0035 * a.w;
  vT = aT; vD = aD; gl_Position = a;
}`;
const PATH_F = `
in float vT, vD; out vec4 o; uniform float uT, uAlpha, uKm; 
void main(){
  float e = 1. - smoothstep(.55, 1., abs(vD));
  float done = 1. - smoothstep(uT - .0015, uT + .0015, vT);
  float dash = smoothstep(.35, .5, abs(fract(vT * uKm * 7.) - .5) * 2.);
  vec4 c = mix(vec4(1., .96, .9, .62 * dash), vec4(.80, .95, .48, 1.), done);
  float a = c.a * e * uAlpha; if (a < .01) discard;
  o = vec4(c.rgb * a, a);
}`;
const DOT_V = `
in vec2 aP; uniform mat4 uM; uniform vec3 uP; uniform vec2 uR; uniform float uS; out vec2 v;
void main(){ vec4 a = uM * vec4(uP, 1.); a.xy += aP * uS / uR * a.w; v = aP; gl_Position = a; }`;
const DOT_F = `
in vec2 v; out vec4 o; uniform float uAlpha, uKind;
void main(){
  float r = length(v), w = fwidth(r);
  vec4 c;
  if (uKind > .5) {
    float core = 1. - smoothstep(.40 - w, .40 + w, r), ring = 1. - smoothstep(.56 - w, .56 + w, r), halo = pow(max(0., 1. - r), 2.) * .55;
    c = mix(vec4(.7, .9, .4, 1.) * halo, vec4(.07, .1, .04, 1.), ring); c = mix(c, vec4(.98, 1., .93, 1.), core);
  } else {
    float ring = 1. - smoothstep(1. - w * 1.5, 1., r), core = 1. - smoothstep(.55 - w, .55 + w, r);
    c = mix(vec4(.96, .94, .9, 1.) * ring, vec4(.05, .06, .04, 1.), core);
  }
  o = c * uAlpha;
}`;

/* ---------- a mountain you can turn ---------- */
export class Relief {
  constructor(canvas, { spring, renderers, wake, reduce = false, lens = true, onDraw = null, step = 20 }) {
    this.canvas = canvas; this.wake = wake; this.reduce = reduce; this.onDraw = onDraw; this.step = step;
    this.gl = context(canvas);
    this.pose = { yaw: 0.6, pitch: 0.5, dist: 2.2, at: [0, 0.03, 0], ox: 0, oy: 0 };
    this.turn = spring(0, { damping: 1, response: 0.9 });
    this.tip = spring(0, { damping: 1, response: 0.5 });
    this.mix = spring(0, { damping: 1, response: 1.15 });
    this.rise = spring(1, { damping: 1, response: 1.9 });
    this.line = spring(0, { damping: 1, response: 2.4 });
    this.trail = spring(0, { damping: 1, response: 0.35 });
    this.trailAlpha = spring(0, { damping: 1, response: 0.5 });
    this.lensOn = spring(0, { damping: 1, response: 0.35 });
    this.lx = spring(0, { damping: 1, response: 0.14 }); this.lz = spring(0, { damping: 1, response: 0.14 });
    this.motion = [this.turn, this.tip, this.mix, this.rise, this.line, this.trail, this.trailAlpha, this.lensOn, this.lx, this.lz];
    this.gain = 1; this.haze = [0.27, 0.3, 0.31]; this.visible = true; this.dirty = true; this.pics = new Map();
    this.max = 3; this.slow = 0; this.then = 0;
    this.build();
    this.size();
    new ResizeObserver(() => { this.size(); this.touch(); }).observe(canvas);
    new IntersectionObserver(([en]) => { this.visible = en.isIntersecting; if (this.visible) this.touch(); }, { rootMargin: '80px' }).observe(canvas);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false; this.pics.clear(); this.build();
      if (this.b) { this.put('A', this.b); this.put('B', this.b); this.path(this.b); }
      this.touch();
    });
    renderers.add(() => this.frame());
    this.gestures(lens);
  }
  touch() { this.dirty = true; this.wake(); }
  size() {
    const c = this.canvas, small = Math.min(innerWidth, innerHeight) < 600;
    const dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.75, this.max);
    c.width = Math.max(1, Math.round(c.clientWidth * dpr)); c.height = Math.max(1, Math.round(c.clientHeight * dpr)); this.dpr = dpr;
  }
  build() {
    const gl = this.gl, G = 200; this.G = G;
    this.land = program(gl, LAND_V, LAND_F); this.road = program(gl, PATH_V, PATH_F); this.spot = program(gl, DOT_V, DOT_F);
    const edge = [];
    for (let i = 0; i < G - 1; i++) edge.push(i);
    for (let i = 0; i < G - 1; i++) edge.push(i * G + G - 1);
    for (let i = G - 1; i > 0; i--) edge.push((G - 1) * G + i);
    for (let i = G - 1; i > 0; i--) edge.push(i * G);
    this.edge = edge;
    const n = G * G, N = n + edge.length * 2, P = new Float32Array(N * 3), at = (o, i, s) => { P[o * 3] = (i % G) / (G - 1) - 0.5; P[o * 3 + 1] = ((i / G) | 0) / (G - 1) - 0.5; P[o * 3 + 2] = s; };
    for (let i = 0; i < n; i++) at(i, i, 0);
    edge.forEach((e, i) => { at(n + i * 2, e, 0.001); at(n + i * 2 + 1, e, 1); });
    const I = [];
    for (let y = 0; y < G - 1; y++) for (let x = 0; x < G - 1; x++) { const a = y * G + x; I.push(a, a + G, a + 1, a + 1, a + G, a + G + 1); }
    edge.forEach((_, i) => { const a = n + i * 2, b = n + ((i + 1) % edge.length) * 2; I.push(a, a + 1, b, b, a + 1, b + 1); });
    this.count = I.length; this.N = N;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.DYNAMIC_DRAW); return b; };
    const attr = (pr, name, size, stride, off) => { const l = pr.a(name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off); } };
    buf(P); attr(this.land, 'aP', 2, 12, 0); attr(this.land, 'aS', 1, 12, 8);
    this.hA = buf(new Float32Array(N)); attr(this.land, 'aA', 1, 0, 0);
    this.hB = buf(new Float32Array(N)); attr(this.land, 'aB', 1, 0, 0);
    buf(new Uint32Array(I), gl.ELEMENT_ARRAY_BUFFER);
    this.pathVao = gl.createVertexArray(); gl.bindVertexArray(this.pathVao);
    this.pathBuf = buf(new Float32Array(8));
    attr(this.road, 'aP', 3, 32, 0); attr(this.road, 'aQ', 3, 32, 12); attr(this.road, 'aD', 1, 32, 24); attr(this.road, 'aT', 1, 32, 28);
    this.dotVao = gl.createVertexArray(); gl.bindVertexArray(this.dotVao);
    buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); attr(this.spot, 'aP', 2, 0, 0);
    gl.bindVertexArray(null);
  }
  tex(img) {
    if (!this.pics.has(img)) {
      this.pics.set(img, texture(this.gl, img));
      if (this.pics.size > 5) { const [old, t] = this.pics.entries().next().value; if (old !== this.a?.img && old !== this.b?.img) { this.gl.deleteTexture(t); this.pics.delete(old); } }
    }
    return this.pics.get(img);
  }
  put(slot, t) {
    const gl = this.gl, n = this.G * this.G, d = new Float32Array(this.N);
    d.set(t.h); this.edge.forEach((e, i) => { d[n + i * 2] = d[n + i * 2 + 1] = t.h[e]; });
    gl.bindBuffer(gl.ARRAY_BUFFER, this['h' + slot]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
    this[slot.toLowerCase()] = t; this.tex(t.img);
  }
  path(t) {
    const gl = this.gl; this.route = null;
    if (!t.route) return;
    const total = t.route[t.route.length - 1][3];
    const pts = t.route.map(([x, y, ele, m]) => ({ x, z: -y, y: heightAt(t, x, -y), ele, m, t: m / total }));
    const v = [];
    pts.forEach((p, i) => {
      const last = i === pts.length - 1, q = pts[last ? i - 1 : i + 1], s = last ? -1 : 1;
      const Q = [p.x + (q.x - p.x) * s, p.y + (q.y - p.y) * s, p.z + (q.z - p.z) * s];
      for (const side of [-1, 1]) v.push(p.x, p.y, p.z, ...Q, side, p.t);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pathBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    this.route = { pts, total, n: v.length / 8 };
  }
  // where the walker is at fraction f of the route
  pointAt(f) {
    const { pts, total } = this.route, m = clamp(f, 0, 1) * total;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const c = (lo + hi) >> 1; if (pts[c].m <= m) lo = c; else hi = c; }
    const a = pts[lo], b = pts[hi], k = clamp((m - a.m) / Math.max(1, b.m - a.m), 0, 1), l = (p) => a[p] + (b[p] - a[p]) * k;
    return { x: l('x'), y: l('y'), z: l('z'), ele: l('ele'), m };
  }
  show(t, { animate = true } = {}) {
    if (!this.a || !animate || this.reduce) {
      this.put('A', t); this.put('B', t); this.mix.jump(1); this.path(t); this.trailAlpha.jump(1); this.touch(); return;
    }
    // Interrupted mid-change: bake what is on screen now into slot A, so nothing jumps.
    const m = this.mix.value;
    if (m < 0.999 && this.a !== this.b) {
      const h = new Float32Array(this.G * this.G);
      for (let i = 0, y = 0; y < this.G; y++) for (let x = 0; x < this.G; x++, i++) {
        const r = Math.hypot(x / (this.G - 1) - 0.5, y / (this.G - 1) - 0.5) * 1.35;
        let k = clamp(m * 1.7 - r * 0.7, 0, 1); k = k * k * (3 - 2 * k);
        h[i] = this.a.h[i] + (this.b.h[i] - this.a.h[i]) * k;
      }
      this.put('A', { ...(m > 0.5 ? this.b : this.a), h });
    } else this.put('A', this.b);
    this.put('B', t); this.mix.jump(0); this.mix.to(1);
    this.trailAlpha.jump(0); this.path(t); this.pendingTrail = true; this.touch();
  }
  // swap only the light (same mountain, different time of day)
  lights(imgA, imgB, k) { if (!this.b) return; this.a = { ...this.b, img: imgA }; this.b = { ...this.b, img: imgB }; this.lightMix = k; this.touch(); }
  camera() {
    const p = this.pose, w = this.canvas.width, h = this.canvas.height, asp = w / h, fov = 0.5;
    const yaw = p.yaw + this.turn.value, pitch = clamp(p.pitch + this.tip.value, 0.08, 1.5);
    const fit = Math.max(1, (p.fit || 1.15) / asp), d = p.dist * fit, at = p.at;
    const eye = [at[0] + Math.sin(yaw) * Math.cos(pitch) * d, at[1] + Math.sin(pitch) * d, at[2] + Math.cos(yaw) * Math.cos(pitch) * d];
    const b = basis(eye, at);
    return { eye, b, fov, asp, m: mul(perspective(fov, asp, 0.05, 20, p.ox, p.oy), viewOf(eye, b)) };
  }
  project(x, y, z) {
    const m = this.cam.m, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.canvas.clientWidth, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.canvas.clientHeight];
  }
  // which spot on the ground is under the pointer?
  pick(px, py) {
    if (!this.cam || !this.b) return null;
    const { eye, b, fov, asp } = this.cam, t = Math.tan(fov / 2);
    const nx = (px / this.canvas.clientWidth * 2 - 1 - this.pose.ox) * t * asp, ny = (1 - py / this.canvas.clientHeight * 2 - this.pose.oy) * t;
    const d = norm([0, 1, 2].map((i) => b.x[i] * nx + b.y[i] * ny - b.z[i]));
    let prev = 0;
    for (let s = 0.4; s < 7; s += 0.012) {
      const x = eye[0] + d[0] * s, y = eye[1] + d[1] * s, z = eye[2] + d[2] * s;
      if (Math.abs(x) < 0.5 && Math.abs(z) < 0.5 && y < heightAt(this.b, x, z)) {
        const h = heightAt(this.b, x, z); return { x, z, metres: this.b.lo + h / this.b.ex * this.b.side * 1000, s: prev };
      }
      if (y < -0.1 && d[1] < 0) break;
      prev = s;
    }
    return null;
  }
  frame() {
    if (!this.visible || this.lost || !this.b) return;
    const moving = this.motion.some((s) => !s.settled);
    if (!moving && !this.dirty && !this.last) return;
    const now = performance.now(); // a slow machine gets fewer pixels, not fewer frames
    if (this.last && now - this.then > 34 && now - this.then < 400) { if (++this.slow > 24 && this.max > 1) { this.max = this.max > 1.5 ? 1.25 : 1; this.slow = 0; this.size(); } } else this.slow = Math.max(0, this.slow - 0.2);
    this.then = now; this.last = moving; this.dirty = false;
    if (this.pendingTrail && this.mix.value > 0.7) { this.pendingTrail = false; this.trailAlpha.to(1); }
    const gl = this.gl, c = this.canvas, cam = this.cam = this.camera();
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    const L = this.land.u, k = (t) => [t.lo, t.side * 1000 / t.ex, 0, 0];
    gl.useProgram(this.land.p); gl.uniformMatrix4fv(L.uM, false, cam.m);
    gl.uniform1f(L.uMix, this.lightMix != null ? 0 : this.mix.value); gl.uniform1f(L.uRise, this.rise.value);
    gl.uniform4fv(L.uMA, k(this.a)); gl.uniform4fv(L.uMB, k(this.b));
    gl.uniform1f(L.uLine, clamp(this.line.value, 0, 1)); gl.uniform1f(L.uStep, this.step); gl.uniform1f(L.uAlpha, 1); gl.uniform1f(L.uGain, this.gain);
    gl.uniform3fv(L.uEye, cam.eye); gl.uniform3fv(L.uHaze, this.haze); gl.uniform3f(L.uLens, this.lx.value, this.lz.value, clamp(this.lensOn.value, 0, 1));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex(this.a.img)); gl.uniform1i(L.uA, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex(this.b.img)); gl.uniform1i(L.uB, 1);
    gl.uniform1f(L.uFade, this.lightMix ?? -1);
    gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    let here = null;
    if (this.route && this.trailAlpha.value > 0.005) {
      const R = this.road.u, al = clamp(this.trailAlpha.value, 0, 1), f = clamp(this.trail.value, 0, 1), rise = clamp(this.rise.value, 0, 1);
      here = this.pointAt(f);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.useProgram(this.road.p); gl.uniformMatrix4fv(R.uM, false, cam.m); gl.uniform2f(R.uR, c.width, c.height);
      gl.uniform1f(R.uW, 3.1 * this.dpr * 2); gl.uniform1f(R.uT, f); gl.uniform1f(R.uRise, rise); gl.uniform1f(R.uKm, Math.max(3, this.route.total / 1000));
      gl.bindVertexArray(this.pathVao);
      gl.disable(gl.DEPTH_TEST); gl.uniform1f(R.uAlpha, 0.2 * al); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.route.n); // hidden stretch, faint
      gl.enable(gl.DEPTH_TEST); gl.uniform1f(R.uAlpha, al); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.route.n);
      gl.disable(gl.DEPTH_TEST);
      const S = this.spot.u, dotAt = (p, s, kind, a) => { gl.uniform3f(S.uP, p.x, p.y * rise + 0.003, p.z); gl.uniform1f(S.uS, s * this.dpr * 2); gl.uniform1f(S.uKind, kind); gl.uniform1f(S.uAlpha, a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      gl.useProgram(this.spot.p); gl.uniformMatrix4fv(S.uM, false, cam.m); gl.uniform2f(S.uR, c.width, c.height); gl.bindVertexArray(this.dotVao);
      dotAt(this.route.pts[0], 5, 0, al); dotAt(this.route.pts[this.route.pts.length - 1], 5, 0, al); dotAt(here, 17, 1, al);
    }
    gl.bindVertexArray(null);
    this.onDraw?.(this, here);
  }
  /* drag 1:1, let go with the finger's speed, soft limits on the tilt */
  gestures(lens) {
    const c = this.canvas, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    let id = null, sx = 0, sy = 0, t0 = 0, p0 = 0, hist = [], live = false;
    c.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; hist = [[e.timeStamp, e.clientX]]; live = e.pointerType === 'mouse';
      this.turn.jump(this.turn.value); t0 = this.turn.value; p0 = this.tip.value; // catch it mid-spin
      if (live) { c.setPointerCapture(id); c.classList.add('grabbing'); this.lensOn.to(0); }
      this.wake();
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) {
        if (lens && fine && !this.reduce && id === null) {
          const r = c.getBoundingClientRect(), hit = this.pick(e.clientX - r.left, e.clientY - r.top);
          if (hit) { if (this.lensOn.value < 0.02) { this.lx.jump(hit.x); this.lz.jump(hit.z); } this.lx.to(hit.x); this.lz.to(hit.z); this.lensOn.to(1); } else this.lensOn.to(0);
          this.hover = hit; this.wake();
        }
        return;
      }
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!live) { if (Math.abs(dx) < 8) return; live = true; sx = e.clientX; c.setPointerCapture(id); c.classList.add('grabbing'); c.dispatchEvent(new Event('turned')); return; }
      hist.push([e.timeStamp, e.clientX]); if (hist.length > 6) hist.shift();
      this.turn.jump(t0 - dx * this.perPx());
      if (e.pointerType === 'mouse') {
        const want = p0 + dy * 0.004, base = this.pose.pitch, lo = 0.16 - base, hi = 1.35 - base;
        const over = want < lo ? want - lo : want > hi ? want - hi : 0;
        this.tip.jump(over ? (over < 0 ? lo : hi) + (over * 0.5 * 0.55) / (0.5 + 0.55 * Math.abs(over)) : want);
      }
      if (Math.abs(dx) > 8) c.dispatchEvent(new Event('turned'));
      this.touch();
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; c.classList.remove('grabbing');
      if (live && hist.length > 1) {
        const [ta, xa] = hist[0], [tb, xb] = hist[hist.length - 1];
        const v = e.timeStamp - tb > 80 ? 0 : (xb - xa) / Math.max(1, tb - ta) * 1000; // px/s
        const vy = -v * this.perPx();
        if (!this.reduce && Math.abs(v) > 40) { this.turn.velocity = vy; this.turn.to(this.turn.value + clamp(vy * 0.28, -2.4, 2.4)); this.turn.velocity = vy; }
        const base = this.pose.pitch; this.tip.to(clamp(this.tip.value, 0.16 - base, 1.35 - base));
      }
      live = false; this.wake();
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => { this.lensOn.to(0); this.hover = null; this.wake(); });
    c.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-0.35, 0], ArrowRight: [0.35, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
      if (!d) return;
      e.preventDefault(); this.turn.to(this.turn.target + d[0]); this.tip.to(clamp(this.tip.target + d[1], 0.16 - this.pose.pitch, 1.35 - this.pose.pitch));
      c.dispatchEvent(new Event('turned'));
    });
  }
  perPx() { return 4.2 / Math.max(420, Math.min(this.canvas.clientWidth, 1100)); }
}

/* ---------- a phone you can turn ---------- */
const PHONE_V = `
in vec3 aP, aN; uniform mat4 uM, uO; out vec3 vN, vP, vL;
void main(){ vec4 w = uO * vec4(aP, 1.); vL = aP; vP = w.xyz; vN = mat3(uO) * aN; gl_Position = uM * w; }`;
const PHONE_F = `
in vec3 vN, vP, vL; out vec4 o; uniform sampler2D uS; uniform vec3 uEye; uniform vec2 uH; uniform float uDim;
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec3 n = normalize(vN), v = normalize(uEye - vP), r = reflect(-v, n);
  float soft = smoothstep(.15, .95, r.y) * .55 + smoothstep(.72, .98, r.x * .8 + r.y * .25) * 1.1 + smoothstep(.75, 1., -r.x * .9 + r.y * .2) * .6;
  float fres = pow(1. - max(dot(n, v), 0.), 4.);
  vec3 c = vec3(.055, .053, .05) + vec3(1., .96, .9) * soft * .5 + fres * .25;
  if (abs(vL.z) > uH.y - .0005) {
    vec2 half_ = vec2(.5, uH.x);
    if (vL.z > 0.) {
      float d = box(vL.xy, half_ - .034, .082), w = fwidth(d);
      vec2 uv = vec2(vL.x / (1. - .068) + .5, .5 - vL.y / (2. * uH.x - .068));
      vec3 s = texture(uS, uv).rgb;
      c = mix(s * uDim, vec3(.012), smoothstep(-w, w, d));
      float glare = smoothstep(.0, .55, r.x * .9 + r.y * .55 - .28 + vL.y * .22 + vL.x * .1);
      c += glare * vec3(.10, .10, .095) + fres * .3;
    } else {
      c = vec3(.075, .073, .068) + smoothstep(.2, 1., r.y + r.x * .3) * .10;
      float d = box(vL.xy - vec2(.27, uH.x - .24), vec2(.13, .13), .07); c = mix(c, vec3(.02), 1. - smoothstep(-.004, .004, d));
    }
  }
  o = vec4(c, 1.);
}`;
export class Phone {
  constructor(canvas, urls, { spring, renderers, wake, reduce, onDraw }) {
    Object.assign(this, { canvas, wake, reduce, onDraw, urls, index: 0, dirty: true, visible: true });
    this.gl = context(canvas);
    this.yaw = spring(-0.42, { damping: 0.82, response: 0.62 }); this.pitch = spring(0.1, { damping: 1, response: 0.5 });
    this.rest = -0.42; this.shown = 0; this.turns = 0;
    this.build(); this.size();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.build(); this.load(); });
    new ResizeObserver(() => { this.size(); this.dirty = true; wake(); }).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.dirty = true; wake(); }).observe(canvas);
    renderers.add(() => this.frame()); this.gestures();
  }
  size() { const d = Math.min(devicePixelRatio || 1, 2), c = this.canvas; c.width = Math.max(1, c.clientWidth * d | 0); c.height = Math.max(1, c.clientHeight * d | 0); }
  build() {
    const gl = this.gl, H = 1.075, D = 0.052, R = 0.125, B = 0.022, v = [], ring = [];
    this.H = H; this.D = D; this.pr = program(gl, PHONE_V, PHONE_F);
    for (const [cx, cy, a0] of [[0.5 - R, H - R, 0], [-0.5 + R, H - R, 1], [-0.5 + R, -H + R, 2], [0.5 - R, -H + R, 3]])
      for (let i = 0; i <= 14; i++) { const a = (a0 + i / 14) * Math.PI / 2; ring.push([cx, cy, Math.cos(a), Math.sin(a)]); }
    const prof = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; prof.push([D - B + Math.sin(a) * B, Math.cos(a) * B - B, Math.cos(a), Math.sin(a)]); }
    const rows = [...prof.slice().reverse(), ...prof.map(([z, r, nr, nz]) => [-z, r, nr, -nz])]; // front edge, round, back edge
    const pt = (q, r) => [q[0] + q[2] * (R + r[1]), q[1] + q[3] * (R + r[1]), r[0], q[2] * r[2], q[3] * r[2], r[3]];
    ring.forEach((q, i) => { const q2 = ring[(i + 1) % ring.length]; for (let j = 0; j < rows.length - 1; j++) { const a = pt(q, rows[j]), b = pt(q2, rows[j]), c = pt(q, rows[j + 1]), d = pt(q2, rows[j + 1]); v.push(...a, ...c, ...b, ...b, ...c, ...d); }
      for (const s of [1, -1]) { const z = D * s, f = (p) => [p[0] + p[2] * (R - B), p[1] + p[3] * (R - B), z, 0, 0, s]; v.push(0, 0, z, 0, 0, s, ...f(q), ...f(q2)); } });
    this.n = v.length / 6; this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    [['aP', 0], ['aN', 12]].forEach(([n, o]) => { const l = this.pr.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, o); });
  }
  async load() { this.tex = []; const im = await Promise.all(this.urls.map(picture)); this.tex = im.map((i) => texture(this.gl, i)); this.dirty = true; this.wake(); }
  go(i, dir = 1) {
    i = (i + this.urls.length) % this.urls.length; if (i === this.index) return;
    this.index = i;
    if (this.reduce) { this.shown = i; this.dirty = true; this.wake(); return; }
    this.turns += dir; this.yaw.set(1, 0.95); this.yaw.to(this.rest + this.turns * TAU); // a full spin; the screen changes while it faces away
  }
  frame() {
    if (!this.visible || this.lost || !this.tex?.length) return;
    const moving = !this.yaw.settled || !this.pitch.settled; if (!moving && !this.dirty && !this.last) return;
    this.last = moving; this.dirty = false;
    const y = this.yaw.value, facing = Math.cos(y);
    if (facing < 0 || Math.abs(y - this.yaw.target) < 1.4) this.shown = this.index;
    const gl = this.gl, c = this.canvas, asp = c.width / c.height, fov = 0.42, dist = Math.max(1.22, 0.72 / asp) / Math.tan(fov / 2) ;
    const eye = [0, 0, dist], M = mul(perspective(fov, asp, 0.1, 30, 0, 0), viewOf(eye, basis(eye, [0, 0, 0])));
    const p = this.pitch.value, cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
    const O = new Float32Array([cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, 0, 1]);
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.pr.p); const u = this.pr.u;
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniformMatrix4fv(u.uO, false, O); gl.uniform3fv(u.uEye, eye); gl.uniform2f(u.uH, this.H, this.D); gl.uniform1f(u.uDim, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[this.shown]); gl.uniform1i(u.uS, 0);
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, this.n); this.onDraw?.(this);
  }
  gestures() {
    const c = this.canvas; let id = null, sx, sy, y0, p0, hist = [], live;
    c.addEventListener('pointerdown', (e) => { if (e.button) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; hist = [[e.timeStamp, sx]]; live = e.pointerType === 'mouse'; this.yaw.jump(this.yaw.value); y0 = this.yaw.value; p0 = this.pitch.value; if (live) { c.setPointerCapture(id); c.classList.add('grabbing'); } });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) {
        if (id === null && e.pointerType === 'mouse' && !this.reduce) { const r = c.getBoundingClientRect(); this.lean = ((e.clientX - r.left) / r.width - 0.5) * 0.5; this.yaw.set(1, 0.6); this.yaw.to(this.rest + this.turns * TAU + this.lean); this.pitch.to(0.1 + ((e.clientY - r.top) / r.height - 0.5) * 0.2); }
        return;
      }
      const dx = e.clientX - sx;
      if (!live) { if (Math.abs(dx) < 8) return; live = true; sx = e.clientX; c.setPointerCapture(id); return; }
      hist.push([e.timeStamp, e.clientX]); if (hist.length > 6) hist.shift();
      this.yaw.jump(y0 + dx * 0.011);
      if (e.pointerType === 'mouse') { const w = p0 + (e.clientY - sy) * 0.005; this.pitch.jump(0.6 * Math.tanh(w / 0.6)); }
      this.dirty = true; this.wake();
    });
    const end = (e) => {
      if (e.pointerId !== id) return; id = null; c.classList.remove('grabbing');
      if (Math.abs(e.clientX - sx) < 6 && e.type === 'pointerup') { this.onTap?.(); return; }
      const [ta, xa] = hist[0], [tb, xb] = hist[hist.length - 1], v = live && e.timeStamp - tb < 80 ? (xb - xa) / Math.max(1, tb - ta) * 11 : 0; // rad/s
      // throw it: settle on whichever full turn the flick is heading for
      const land = Math.round((this.yaw.value + v * 0.22 - this.rest) / TAU);
      if (land !== this.turns) { const d = Math.sign(land - this.turns); this.turns = land; this.index = (this.index + d + this.urls.length) % this.urls.length; this.onPick?.(this.index); }
      this.yaw.set(0.82, 0.62); this.yaw.to(this.rest + land * TAU); this.yaw.velocity = v; this.pitch.to(0.1); this.wake();
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => { if (id === null) { this.yaw.to(this.rest + this.turns * TAU); this.pitch.to(0.1); } });
    c.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, Enter: 1, ' ': 1 }[e.key]; if (d) { e.preventDefault(); this.onKey?.(d); } });
  }
}
