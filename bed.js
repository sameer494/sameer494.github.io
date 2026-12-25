// The bed: a field of pins, white on top, coloured on the sides. Raw WebGL2, no library.
// Bed.scene(name, p) picks the picture and says how far through it the visitor has scrolled.
// Bed.line(cols, result) feeds the visitor's drawing and the network's answer. The pictures themselves are in scenes.js.
const Bed = (() => {
  const cv = document.getElementById("bed"), root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), tallScreen = matchMedia("(orientation:portrait),(max-width:700px) and (min-height:500px)"), touch = matchMedia("(pointer:coarse)");
  const gl = cv.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) { root.classList.add("no3d"); return { scene() {}, line() {}, measure() {}, ok: false }; }

  /* ---------- drawing ---------- */
  const VS = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  layout(location=0) in vec3 p; layout(location=1) in vec3 n;
  uniform sampler2D H; uniform mat4 M; uniform ivec2 G;
  out vec3 w; flat out vec3 N; flat out ivec2 C; flat out float h;
  void main(){
    C = ivec2(gl_InstanceID % G.x, gl_InstanceID / G.x);
    h = texelFetch(H, C, 0).r; N = n;
    ivec2 q = C + ivec2(n.xz);                // a side only reaches down to its neighbour, so nothing hidden is drawn
    float lo = any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, G)) ? 0. : texelFetch(H, q, 0).r;
    w = vec3(float(C.x) + p.x, p.y > .5 ? h : min(h, lo), float(C.y) + p.z);
    gl_Position = M * vec4(w.x - float(G.x)*.5, w.y, w.z - float(G.y)*.5, 1.);
  }`;
  const FS = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  in vec3 w; flat in vec3 N; flat in ivec2 C; flat in float h;
  uniform sampler2D H; uniform ivec2 G; uniform float shift; uniform int steps;
  out vec4 o;
  const vec3 PAGE = vec3(${[0xf4, 0xf4, 0xf1].map(v => (v / 255).toFixed(5))}), L = vec3(-.62,.66,-.42);
  float at(ivec2 c){ return any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, G)) ? 0. : texelFetch(H, c, 0).r; }
  vec3 pigment(vec2 q){                       // cobalt, crimson, vermilion, yellow across the bed
    float u = clamp((q.x - float(G.x)*.5) / 118. + .5 + shift + (q.y - float(G.y)*.5) / 260., 0., 1.) * 3.;
    vec3 a = vec3(.06,.17,.88), b = vec3(.86,.05,.33), c = vec3(1.,.27,.07), d = vec3(1.,.76,.03);
    return u < 1. ? mix(a,b,smoothstep(.15,.95,u)) : u < 2. ? mix(b,c,smoothstep(1.,2.,u)) : mix(c,d,smoothstep(2.,2.9,u));
  }
  float shade(vec3 p){                        // walks toward the light over the height map
    float s = 0., r = L.y / length(L.xz); vec2 d = normalize(L.xz);
    for (int i = 1; i <= steps; i++){ float t = float(i) * .9; s = max(s, (at(ivec2(floor(p.xz + d*t))) - (p.y + r*t)) / (.6 + t*.16)); }
    return clamp(s, 0., 1.);
  }
  void main(){
    vec3 c; float s = shade(w + N * .02);
    if (N.y > .5){
      c = PAGE * mix(vec3(1.), mix(vec3(.72,.72,.76), pigment(w.xz), .14), s) + vec3(.045) * smoothstep(0., 6., h) * (1. - s);
      vec2 f = w.xz - vec2(C);                // colour bounced from taller neighbours, and a fine seam between pins
      for (int i = 0; i < 4; i++){
        ivec2 q = i==0 ? ivec2(-1,0) : i==1 ? ivec2(1,0) : i==2 ? ivec2(0,-1) : ivec2(0,1);
        float e = i==0 ? f.x : i==1 ? 1.-f.x : i==2 ? f.y : 1.-f.y, up = at(C+q) - h;
        c = mix(c, c * mix(vec3(1.), pigment(w.xz), .55), smoothstep(0., 3.5, up) * (1. - e*.75) * .8);
        c *= 1. - .2 * smoothstep(.02, .4, abs(up)) * smoothstep(.12, .0, e);
      }
    } else {
      float base = at(C + ivec2(N.xz)), y = max(w.y - base, 0.);
      c = pigment(w.xz) * (abs(N.x) > .5 ? (N.x < 0. ? 1.06 : .74) : .93);
      c *= mix(.68, 1., smoothstep(0., 4., y)) * (1. - .16*s);
      c = mix(PAGE, c, smoothstep(.0, .5, h - base));   // hair-high steps stay white
    }
    o = vec4(c, 1.);
  }`;
  let prog, U, tex, ok = true;
  function build() {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog); U = Object.fromEntries(["M", "G", "shift", "steps"].map(k => [k, gl.getUniformLocation(prog, k)]));
    const v = [], quad = (n, a, b, c, d) => [a, b, c, a, c, d].forEach(q => v.push(...q, ...n));
    quad([0, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]);
    quad([0, 0, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]);
    quad([1, 0, 0], [1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]);
    quad([-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0xf4 / 255, 0xf4 / 255, 0xf1 / 255, 1);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  }
  function giveUp(e) { if (e) console.warn("3D is off:", e.message); ok = false; root.classList.add("no3d"); dispatchEvent(new Event("no3d")); }
  try { build(); } catch (e) { giveUp(e); }
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); giveUp(); });

  /* ---------- the pins ---------- */
  const OPEN = .55;                                 // seconds the page stays an empty sheet
  let W, D, n, s, v, r, rv, to, amp, aim, stiff, rough, out, dist, tall = null, scenes;
  function lay() {
    if (tall === tallScreen.matches) return;
    tall = tallScreen.matches; [W, D] = tall ? [104, 128] : [168, 112]; n = W * D; scenes = Scenes(tall);
    [s, v, r, rv, to, amp, aim, stiff, rough, out, dist] = Array.from({ length: 11 }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) { stiff[i] = 60 + 70 * Math.random(); rough[i] = Math.random(); }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, W, D, 0, gl.RED, gl.FLOAT, out);
    prev = null; ready = 0; labels();
  }

  /* ---------- which picture ---------- */
  let now = "name", p = 0, pAim = 0, since = OPEN, prev = null, clock = 0, ready = 0;
  function scene(k, q = 0) {
    pAim = q; if (!ok) return;
    if (k != now) {
      prev = { k: now, p, since }; now = k; p = q; since = Math.max(clock, OPEN);
      const [x, z] = scenes[k].at; for (let j = 0, i = 0; j < D; j++) for (let c = 0; c < W; c++, i++) dist[i] = Math.hypot(c - (W >> 1) - x, j - (D >> 1) - z);
    }
    once();
  }
  // Every pin's height for this frame. A new picture spreads out from the figure as a ring; pins it has not reached yet keep playing the old one.
  function targets() {
    const f = scenes[now].f, uneven = scenes[now].rough ?? .5, a = still.matches ? 99 : clock - since, front = a * 95, old = prev && front < 215 ? scenes[prev.k].f : null, oa = prev ? clock - prev.since : 0;
    for (let j = 0, i = 0; j < D; j++) for (let k = 0; k < W; k++, i++) {
      const x = k - (W >> 1), z = j - (D >> 1), d = front - dist[i];
      to[i] = a < 0 ? 0 : d >= 0 || still.matches ? f(x, z, clock, p, a) : old ? old(x, z, clock, prev.p, oa) : 0;
      if (to[i] > 1 && uneven) to[i] += rough[i] * uneven + .5 * Math.sin(x * .09 + z * .07 - clock * 1.3);   // no two pins stand equally high, and a slow wave runs through them; the network shows its values as they are
      if (old && d > 0 && d < 12) to[i] += 1.8 * Math.sin(d * .2618);
    }
  }

  /* ---------- camera ---------- */
  const cam = { d: 260, pitch: 89.9, yaw: 0, sx: 0, sy: 0 }, T = Math.tan(12 * Math.PI / 180), M = new Float32Array(16);
  let px = 1, vw = 1, vh = 1, free = {};
  function matrix(c = cam) {
    const q = c.pitch * Math.PI / 180, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(q), sp = Math.sin(q), f = 1 / T, a = vh / vw, N = c.d * .25, F = c.d * 3;
    const vx = [cy, 0, -sy], vy = [-sp * sy, cp, -sp * cy], vz = [cp * sy, sp, cp * cy], z1 = (F + N) / (N - F), z2 = 2 * F * N / (N - F);
    for (let i = 0; i < 3; i++) { M[i * 4] = f * a * vx[i] - c.sx * vz[i]; M[i * 4 + 1] = f * vy[i] - c.sy * vz[i]; M[i * 4 + 2] = z1 * vz[i]; M[i * 4 + 3] = -vz[i]; }
    M[12] = c.sx * c.d; M[13] = c.sy * c.d; M[14] = -z1 * c.d + z2; M[15] = c.d;
    px = vh / (2 * T * c.d);                                                          // screen pixels per pin near the middle
  }
  const project = (x, y, z) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; return [((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * vw / 2, (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * vh / 2]; };
  // where a screen point meets the bed, as a pin index pair
  function pick(X, Y) {
    const a = X / vw * 2 - 1, b = 1 - Y / vh * 2, A = M[0] - a * M[3], B = M[8] - a * M[11], C = a * M[15] - M[12], E = M[1] - b * M[3], F = M[9] - b * M[11], G = b * M[15] - M[13], q = A * F - B * E;
    return [Math.floor((C * F - B * G) / q + W / 2), Math.floor((A * G - C * E) / q + D / 2)];
  }
  // The free space for each picture, [left, top, right, bottom] in pixels, between the menu and that section's own text at rest.
  const calm = [...document.querySelectorAll(".calm")], menu = document.querySelector("header");
  function measure() {
    if (!ok) return;
    const top = menu.offsetHeight;
    for (const part of document.querySelectorAll(".part")) {
      const text = part.querySelector(".text"), stage = text.offsetParent, b = text.getBoundingClientRect();
      const y = Math.max(text.offsetTop + (part.id == "today" ? parseFloat(stage.style.top) || 0 : 0), vh * .34);   // the drawing is read with the whole box on screen
      free[part.dataset.scene] = part.id == "top" ? [vw * .06, top, vw * .94, text.offsetTop - 12] : tall ? [vw * .05, top + 10, vw * .95, y - 16] : [b.right + 36, top + 16, vw - Math.max(40, vw * .05), vh - 44];
    }
    free.net = free.today; fits = {}; once();
  }
  // The outline of a picture: in every row of pins its leftmost, rightmost and tallest pin, over a few moments of its movement.
  function outline(k) {
    const { box, f } = scenes[k], P = [];
    if (box) for (const x of [box[0], box[1]]) for (const z of [box[2], box[3]]) P.push([x, 0, z], [x, box[4], z]);
    else for (let j = 0; j < D; j++) {
      const z = j - (D >> 1); let l = 1e3, R = -1e3, top = [0, 0, 0];
      for (const t of [.5, 1.3, 3.5, 6.5]) for (let i = 0; i < W; i++) { const x = i - (W >> 1), h = f(x, z, t, .4, 99); if (h < 1) continue; l = Math.min(l, x); R = Math.max(R, x + 1); if (h > top[1]) top = [x, h, z]; }
      if (R > l) P.push([l, 0, z], [l, 0, z + 1], [R, 0, z + 1], [l, top[1] * .6, z], [R, top[1] * .6, z], top);
    }
    return P;
  }
  // Distance and shift that put those points exactly inside the free space. The projection is shifted, the bed never moves.
  function fit(P, pitch, yaw, [l, t, R, b]) {
    const c = { d: 0, pitch, yaw, sx: 0, sy: 0 }; let lo = 40, hi = 1500, q;
    const spread = d => { c.d = d; matrix(c); q = [1e9, 1e9, -1e9, -1e9];
      for (const e of P) { const [X, Y] = project(...e); q = [Math.min(q[0], X), Math.min(q[1], Y), Math.max(q[2], X), Math.max(q[3], Y)]; }
      return Math.max((q[2] - q[0]) / (R - l), (q[3] - q[1]) / (b - t)); };
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; spread(m) > 1 ? lo = m : hi = m; }
    spread(hi); c.sx = (l + R - q[0] - q[2]) / vw; c.sy = (q[1] + q[3] - t - b) / vh; return c;
  }
  let fits = {};                                                                      // worked out once per picture and screen size
  function goal() {
    const c = scenes[now], g = fits[now] ||= fit(outline(now), c.pitch, c.yaw || 0, free[now]), q = c.near && !still.matches ? smooth((p - .62) / .34) : 0; if (!q) return { ...g };
    const [l, R, t, b, h] = c.near, to = fits.near ||= fit([[l, 0, t], [R, 0, t], [l, 0, b], [R, 0, b], [0, h, t]], c.low, 0, free[now]), o = {}; for (const k in g) o[k] = g[k] + (to[k] - g[k]) * q; return o;
  }
  const smooth = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };

  /* ---------- keep the pins flat under text ---------- */
  function hush(hard) {
    const boxes = []; for (const e of calm) { if (e.style.opacity === "0") continue; const b = e.getBoundingClientRect(); if (b.bottom > 0 && b.top < vh && b.width) boxes.push([b.left - 8, b.top - 8, b.right + 8, b.bottom + 6]); }
    const q = cam.pitch * Math.PI / 180, up = Math.cos(q) * vh / (2 * T), deep = px * Math.sin(q), soft = 5 * px;
    for (let j = 0, i = 0; j < D; j++) for (let k = 0; k < W; k++, i++) {
      const x = k - W / 2 + .5, z = j - D / 2 + .5, w = M[3] * x + M[11] * z + M[15], X = ((M[0] * x + M[8] * z + M[12]) / w + 1) * vw / 2, Y = (1 - (M[1] * x + M[9] * z + M[13]) / w) * vh / 2;
      let g = Math.min(1, Math.min(k, j, W - 1 - k, D - 1 - j) / 5);                    // the bed's rim always melts into the page
      for (const [l, t, R, b] of boxes) {
        const side = Math.max(l - X, X - R) / soft; if (side >= g) continue;
        // a pin below the text may rise only as far as the text's lower edge, one above it only until its shadow would reach the text
        const q = Math.max(side, Y < t ? Math.min((t - Y) / soft, (t - Y) * 1.4 / (deep * Math.max(3, s[i]))) : Y > b ? (Y - b) * w / (up * Math.max(3, s[i] + 1)) : 0); if (q < g) g = Math.max(0, q);
      }
      aim[i] = g; if (hard) amp[i] = g;
    }
  }

  /* ---------- labels that lie on the bed ---------- */
  const tagBox = document.getElementById("tags"), spots = [...document.querySelectorAll(".spot")]; let tags = {};
  function labels() {
    tagBox.textContent = ""; tags = {};
    for (const k in scenes) if (scenes[k].tags) tags[k] = scenes[k].tags.map(([text, x, z, side]) => { const e = document.createElement("span"); e.textContent = text; tagBox.append(e); return { e, x, z, side }; });
  }
  function place() {
    const settled = still.matches || clock - since > .9;
    for (const k in tags) for (const { e, x, z, side } of tags[k]) {
      const on = k == now && settled && (k != "net" || Line.net && (still.matches || clock - Line.at > .5)); e.classList.toggle("on", !!on); if (!on) continue;
      const [X, Y] = project(x, 0, z); e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(${{ l: 0, c: -50, r: -100 }[side]}%,-50%)`;
      if (k != "net") for (const b of calm) { const q = b.getBoundingClientRect(), m = e.getBoundingClientRect(); if (m.left < q.right + 6 && m.right > q.left - 6 && m.top < q.bottom + 6 && m.bottom > q.top - 6) { e.classList.remove("on"); break; } }
    }
    spots.forEach((e, i) => {
      const on = now == "ai" && settled; e.classList.toggle("on", on); if (now != "ai") return;
      const [x, z, w, d] = scenes.ai.spots[i], [l, t] = project(x - w, 6, z - d), [R, b] = project(x + w, 0, z + d + 4.5);                 // the label starts clear of the object's shadow
      e.style.cssText = `left:${l.toFixed(1)}px;top:${t.toFixed(1)}px;width:${(R - l).toFixed(1)}px;padding-top:${(b - t).toFixed(1)}px`;
    });
  }

  /* ---------- one frame ---------- */
  const mouse = { x: 0, y: 0, on: false }; let awake = 0, last = 0, scale = 0, slow = 0, frames = 0, lean = false, hue = 0;
  function push(X, Y, power, size) {
    const [a, b] = pick(X, Y); awake = 1;
    for (let j = Math.max(1, b - size); j <= Math.min(D - 2, b + size); j++) for (let k = Math.max(1, a - size); k <= Math.min(W - 2, a + size); k++) { const q = ((k - a) ** 2 + (j - b) ** 2) / (size * size * .3); rv[j * W + k] += power * Math.exp(-q); }
  }
  function step(dt) {
    const wet = awake > 0; let stir = 0;
    for (let i = 0; i < n; i++) { v[i] += ((to[i] - s[i]) * stiff[i] - v[i] * 11) * dt; s[i] += v[i] * dt; amp[i] = aim[i] < amp[i] ? aim[i] : amp[i] + (aim[i] - amp[i]) * Math.min(1, dt * 9); }   // text pushes pins down at once, they come back slowly
    if (!wet) return;
    for (let j = 1; j < D - 1; j++) for (let i = j * W + 1; i < j * W + W - 1; i++) rv[i] += (r[i - 1] + r[i + 1] + r[i - W] + r[i + W] - 4 * r[i]) * 1500 * dt - rv[i] * 2.4 * dt;
    for (let i = 0; i < n; i++) { r[i] += rv[i] * dt; stir = Math.max(stir, Math.abs(r[i]), Math.abs(rv[i]) * .05); }
    if (stir < .01) awake = 0;
  }
  function resize() {
    if (!ok) return;
    const w = root.clientWidth, h = cv.clientHeight || innerHeight; if (!scale) scale = Math.min(devicePixelRatio || 1, touch.matches ? 2 : 1.75);
    lay(); const cw = Math.round(w * scale), ch = Math.round(h * scale); vw = w; vh = h;
    if (cv.width != cw || cv.height != ch) { cv.width = cw; cv.height = ch; }
    measure();
  }
  function draw() {
    gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, D, gl.RED, gl.FLOAT, out);
    gl.uniformMatrix4fv(U.M, false, M); gl.uniform2i(U.G, W, D); gl.uniform1i(U.steps, lean ? 7 : 13);
    gl.uniform1f(U.shift, hue); gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, n);
  }
  function frame(ms) {
    if (!ok) return;
    const real = Math.min(.1, (ms - last) / 1000 || .016); last = ms;
    if (still.matches) {                                                              // reduced motion: one still picture
      clock = now == "tests" ? 3.2 : now == "net" ? Line.at + 9 : 1; p = .4; Object.assign(cam, goal()); hue = scenes[now].shift || 0; matrix();
      targets(); s.set(to); hush(true); for (let i = 0; i < n; i++) out[i] = s[i] * amp[i]; draw(); place(); ready = 1; return;
    }
    clock += real; p += (pAim - p) * (1 - Math.exp(-real * 7));
    const g = goal(), k = 1 - Math.exp(-real * (clock < 3 ? 2.1 : 3.4)); if (clock < .7) { g.pitch = 89.9; g.yaw = 0; if (!ready) Object.assign(cam, g); }
    for (const q in cam) cam[q] += (g[q] - cam[q]) * k;
    hue += ((scenes[now].shift || 0) - hue) * k; matrix();
    hush(!ready);
    if (mouse.on) { mouse.on = false; push(mouse.x, mouse.y, 20, 5); }
    targets(); const parts = Math.min(4, Math.ceil(real / .0171)); for (let i = 0; i < parts; i++) step(Math.min(.017, real / parts));
    for (let i = 0; i < n; i++) out[i] = (s[i] + Math.max(-4, Math.min(9, r[i]))) * amp[i];
    draw(); place(); ready = 1;
    // shortcut: quality only steps down, never back up; reload to retry
    if (clock > 2.5) { frames++; if (real > .024) slow++; if (frames == 40) { if (slow > 20 && scale > .6) { scale = Math.max(.6, scale * .75); lean = true; resize(); } frames = slow = 0; } }
    requestAnimationFrame(frame);
  }
  let queued = 0; const once = () => { if (still.matches && !queued) queued = requestAnimationFrame(t => { queued = 0; frame(t); }); };
  addEventListener("resize", resize);
  addEventListener("scroll", once, { passive: true });
  addEventListener("pointermove", e => { if (e.target.id == "pad") return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; }, { passive: true });
  addEventListener("pointerdown", e => { if (ok && !still.matches && ready && !(e.target.closest && e.target.closest("a:not(.spot),button,#pad"))) push(e.clientX, e.clientY, 95, 7); }, { passive: true });
  still.addEventListener("change", () => { last = performance.now(); requestAnimationFrame(frame); });
  if (ok) { resize(); requestAnimationFrame(frame); }

  return {
    get ok() { return ok; }, scene, measure,
    line(c, res) { Line.cols = c; if (!res || !Line.net) Line.at = clock; Line.net = res; once(); }
  };
})();
