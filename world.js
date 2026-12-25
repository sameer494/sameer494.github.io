// The world: real terrain, real light. Raw WebGL2, no library. World.start(canvas) loads it, World.draw(state) paints one frame.
const World = (() => {
  let gl, Q, P = {}, T = {}, F = {}, W = 0, H = 0, patch, inst, sizeKey = "";
  const S2 = 14600000, rad = Math.PI / 180;
  const NEAR = 24462, FARX = 130464, FARZ0 = -212004, FARZ1 = 48924;

  /* ---------- small helpers ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

  function program(name, vs, fs, blocks = []) {
    const pre = GLSL.head + blocks.map(b => GLSL[b]).join(""), make = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const v = make(gl.VERTEX_SHADER, vs === GLSL.full ? GLSL.head + vs : pre + vs), f = make(gl.FRAGMENT_SHADER, pre + fs), p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); P[name] = { p, v, f, u: null };
  }
  function use(name) {
    const q = P[name];
    if (!q.u) {
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(name + ": " + (gl.getShaderInfoLog(q.v) || "") + (gl.getShaderInfoLog(q.f) || "") + (gl.getProgramInfoLog(q.p) || ""));
      q.u = {}; for (let i = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const a = gl.getActiveUniform(q.p, i), n = a.name.replace("[0]", ""); q.u[n] = { at: gl.getUniformLocation(q.p, a.name), type: a.type }; }
    }
    gl.useProgram(q.p); return q;
  }
  function feed(q, vals) {
    let unit = 0;
    for (const k in q.u) {
      const { at, type } = q.u[k], v = vals[k] ?? T[k]; if (v === undefined) throw Error("no value for " + k);
      if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at, unit++); }
      else if (type === gl.FLOAT) gl.uniform1f(at, v); else if (type === gl.INT) gl.uniform1i(at, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v); else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v); else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v); else gl.uniformMatrix4fv(at, false, v);
    }
  }
  function tex(w, h, kind, { mip, wrap = gl.CLAMP_TO_EDGE, data = null, near } = {}) {
    const [i, f, t] = { r16: [gl.R16F, gl.RED, gl.FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], hdr: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16: [gl.RG16F, gl.RG, gl.FLOAT], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE] }[kind], x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x); if (data || !mip) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data); } else gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, i, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : near ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return Object.assign(x, { w, h });
  }
  const target = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return Object.assign(f, { t, w: t.w, h: t.h }); };
  const on = f => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, f ? f.w : W, f ? f.h : H); };
  const fill = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  /* ---------- heights ---------- */
  const land = {};
  async function heights(name, step) {
    const r = await fetch(`assets/${name}.png`); if (!r.ok) throw Error(name + " " + r.status);
    const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" }), n = b.width, c = Object.assign(document.createElement("canvas"), { width: n, height: n }).getContext("2d", { willReadFrequently: true }); c.drawImage(b, 0, 0);
    const d = c.getImageData(0, 0, n, n).data, raw = new Float32Array(n * n), h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) raw[i] = (d[i * 4] * 256 + d[i * 4 + 1]) * step;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, l = x ? -1 : 0, R = x < n - 1 ? 1 : 0, u = y ? -n : 0, D = y < n - 1 ? n : 0; h[i] = raw[i] * .6 + (raw[i + l] + raw[i + R] + raw[i + u] + raw[i + D]) * .1; }   // softens the stairs left by rounding
    land[name] = { n, h }; const two = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { const hi = Math.floor(h[i] / 64) * 64; two[i * 2] = hi; two[i * 2 + 1] = h[i] - hi; }
    return tex(n, n, "rg16", { data: two });
  }
  function read(m, u, v) { const { n, h } = m, x = clamp(u * n - .5, 0, n - 1.001), y = clamp(v * n - .5, 0, n - 1.001), i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * n + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b; }
  function height(x, z) { const e = Math.max(Math.abs(x), Math.abs(z)), f = () => read(land.far, (x + FARX) / (2 * FARX), (z - FARZ0) / (FARZ1 - FARZ0)); if (e >= NEAR) return f(); const a = read(land.near, x / (2 * NEAR) + .5, z / (2 * NEAR) + .5); return e < NEAR - 1800 ? a : a + (f() - a) * step(NEAR - 1800, NEAR - 60, e); }

  /* ---------- start ---------- */
  let closeBox = [0, 0, 9000, 0];
  const pause = () => new Promise(r => setTimeout(r));
  async function start(canvas, { quality = 1, close = [0, 0, 9000], az = [112, 248], tick = pause } = {}) {
    gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" }); if (!gl) throw Error("no WebGL2");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw Error("no float targets");
    Q = quality; const an = gl.getExtension("EXT_texture_filter_anisotropic");
    const loads = [heights("near", 2), heights("far", 6)];
    const all = [["noise", "bakeNoise", ["noise"]], ["detail", "bakeDetail", ["noise"]], ["close", "bakeClose", ["noise", "height", "gully"]], ["light", "bakeLight", ["height"]], ["skyMap", "skyMap", ["air"]], ["sky", "skyF", ["noise", "sky"]], ["fog", "fogF", ["height", "sky", "ground"]], ["mix", "mixF"], ["down", "downF"], ["up", "upF"], ["final", "finalF"]];
    for (const [n, f, b] of all) program(n, GLSL.full, GLSL[f], b); program("land", GLSL.landV, GLSL.landF, ["height", "sky", "ground"]);
    program("plate", GLSL.plateV, GLSL.plateF, ["sky", "ground"]); program("beam", GLSL.beamV, GLSL.beamF); program("drawnMap", GLSL.full, "uniform sampler2D noiseT;" + GLSL.drawnMap, ["noise", "gully"]); program("drawnLight", GLSL.full, GLSL.drawnLight); program("drawn", GLSL.drawnV, GLSL.drawnF, ["sky", "ground"]);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);

    const once = (name, w, h, mip, vals = {}, tiles = 1) => { const t = tex(w, h, "rgba8", { mip, wrap: vals.wrap || gl.CLAMP_TO_EDGE }), f = target(t); on(f); const q = use(name); feed(q, vals); fill(); if (mip) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Q > .7 ? 8 : 4); } gl.deleteFramebuffer(f); return t; };
    T.noiseT = once("noise", 512, 512, true, { wrap: gl.REPEAT }); T.detail = once("detail", 512, 512, true, { wrap: gl.REPEAT }); await tick();
    [T.nearH, T.farH] = await Promise.all(loads); gl.bindVertexArray(vao);
    // the close-up map: real heights with gullies cut into them
    closeBox = [close[0], close[1], close[2], 1]; T.closeH = tex(4, 4, "rg16", { data: new Float32Array(32) });
    const n = Q > .7 ? 2048 : 1024, ch = tex(n, n, "rg16"), cf = gl.createFramebuffer(); { gl.bindFramebuffer(gl.FRAMEBUFFER, cf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ch, 0); }
    // heavy passes are cut into strips so the page never freezes
    const strips = async (f, w, h, name, vals, k) => { for (let i = 0; i < k; i++) { gl.bindVertexArray(vao); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(h * i / k), w, Math.ceil(h / k) + 1); feed(use(name), vals); fill(); gl.disable(gl.SCISSOR_TEST); gl.flush(); await tick(); } };
    await strips(cf, n, n, "close", { closeBox: [close[0], close[1], close[2], 0] }, 8); gl.deleteFramebuffer(cf); T.closeH = ch;
    const dir = a => [Math.sin(a * rad), -Math.cos(a * rad)], sweep = async (name, w, h, box, cb, k) => {
      for (const what of [0, 1]) { const s = what ? .5 : 1, tw = Math.round(w * s), th = Math.round(h * s), t = tex(tw, th, "rgba8", { mip: true }), f = target(t); await strips(f, tw, th, "light", { box, px: (box[2] - box[0]) / tw, east: dir(az[0]), west: dir(az[1]), what, closeBox: cb }, what ? k * 2 : 2);
        gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Q > .7 ? 8 : 4); gl.deleteFramebuffer(f); T[name + (what ? "L" : "N")] = t; } };
    const no = [0, 0, 1, 0]; await sweep("far", 1024, 1024, [-FARX, FARZ0, FARX, FARZ1], no, 3); await sweep("near", 1024, 1024, [-NEAR, -NEAR, NEAR, NEAR], no, 3); await sweep("close", n, n, [close[0] - close[2], close[1] - close[2], close[0] + close[2], close[1] + close[2]], closeBox, 6);

    // one flat patch of triangles, repeated wherever detail is needed
    const G = Q > .7 ? 48 : 32, v = [], ix = []; for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) v.push(x / G, y / G); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const a = y * (G + 1) + x; ix.push(a, a + G + 1, a + 1, a + 1, a + G + 1, a + G + 2); }
    patch = { G, vao: gl.createVertexArray(), count: ix.length }; gl.bindVertexArray(patch.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, 16 * 1200, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    patch.full = vao; T.skyMap = tex(128, 64, "hdr"); F.sky = target(T.skyMap); T.spec = tex(256, 1, "r8", { data: spectrum() }); T.ridgeT = tex(256, 1, "r16", { data: new Float32Array(256) }); T.drawnH = tex(1024, 384, "rg16"); T.drawnL = tex(1024, 384, "rgba8"); F.dh = target(T.drawnH); F.dl = target(T.drawnL);
  }
  // Rhodamine 6G peak positions in cm-1, from table 1 of PMC6266845. Heights and widths are illustrative.
  function spectrum() { const p = [[612, .85], [772, .62], [1127, .28], [1187, .5], [1275, .24], [1312, .7], [1363, 1], [1449, .2], [1509, .92], [1575, .42], [1651, .8]], o = new Uint8Array(256); for (let i = 0; i < 256; i++) { const c = 540 + i / 255 * 1180; o[i] = 255 * Math.min(1, p.reduce((a, [q, k]) => a + k / (1 + ((c - q) / 13) ** 2), .015)); } return o; }

  /* ---------- which patches to draw ---------- */
  const lim = new Map();
  function span(x, z, s) { const k = x + "," + z + "," + s; let b = lim.get(k); if (!b) { let a = 1e9, c = -1e9; const n = s > 20000 ? 17 : 9; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const h = height(clamp(x + s * i / (n - 1), -FARX, FARX), clamp(z + s * j / (n - 1), FARZ0, FARZ1)); a = Math.min(a, h); c = Math.max(c, h); } const pad = s > 4000 ? 500 : 120; b = [a - pad, c + pad]; lim.set(k, b); } return b; }
  function choose(cam, planes, reach) {
    const out = [], R = 262144, ox = -R / 2, oz = FARZ1 - R;
    const walk = (x, z, s) => {
      if (x > FARX || z > FARZ1 || x + s < -FARX || z + s < FARZ0) return; const [lo, hi] = span(x, z, s), cx = clamp(cam[0], x, x + s), cz = clamp(cam[2], z, z + s), dy = cam[1] - clamp(cam[1], lo, hi), d2 = (cx - cam[0]) ** 2 + (cz - cam[2]) ** 2, drop = d2 / S2;
      for (const p of planes) { const X = p[0] > 0 ? x + s : x, Z = p[2] > 0 ? z + s : z, Y = p[1] > 0 ? hi : lo - drop - s * s / S2; if (p[0] * (X - cam[0]) + p[1] * (Y - cam[1]) + p[2] * (Z - cam[2]) + p[3] < 0) return; }
      const d = Math.sqrt(d2 + dy * dy), min = Math.max(Math.abs(x + s / 2 - closeBox[0]), Math.abs(z + s / 2 - closeBox[1])) < closeBox[2] ? 512 : 1024;
      if (s > min && d < s * reach * .5) { const h = s / 2; walk(x, z, h); walk(x + h, z, h); walk(x, z + h, h); walk(x + h, z + h, h); } else if (out.length < 4700) out.push(x, z, s, s <= min ? 1 : 1);
    }; walk(ox, oz, R); return out;
  }

  /* ---------- sizes ---------- */
  function resize(w, h, scale) {
    const k = [w, h, scale].join(); if (k === sizeKey) return; sizeKey = k; W = w; H = h; const kill = o => { if (o) { gl.deleteFramebuffer(o); if (o.t) gl.deleteTexture(o.t); } };
    for (const n of ["ms", "scene", "fog", "fog1", "mixed", "d0", "d1", "d2", "d3", "u0", "u1", "u2"]) kill(F[n]); if (F.rb) F.rb.forEach(r => gl.deleteRenderbuffer(r));
    const sw = Math.max(2, Math.round(w * scale)), sh = Math.max(2, Math.round(h * scale)), hd = (a, b) => target(tex(Math.max(2, a), Math.max(2, b), "hdr"));
    const samples = Math.min(Q > .7 ? 4 : 2, (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [0])[0] || 0);
    F.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms); F.rb = [gl.RGBA16F, gl.DEPTH_COMPONENT24].map((f, i) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, sw, sh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r); return r; }); Object.assign(F.ms, { w: sw, h: sh });
    F.scene = hd(sw, sh); F.mixed = hd(sw, sh); const fq = Q > .7 ? 2.5 : 3; F.fog = hd(Math.round(sw / fq), Math.round(sh / fq)); F.fog1 = hd(F.fog.w, F.fog.h); last = null; let a = sw, b = sh; for (let i = 0; i < 4; i++) { a = a >> 1; b = b >> 1; if (!i) { a >>= 1; b >>= 1; } F["d" + i] = hd(a, b); if (i < 3) F["u" + i] = hd(a, b); }
  }

  /* ---------- light of the moment, worked out on the processor with the same physics ---------- */
  function sunThrough(y, el, haze) { const RG = 6360, RT = 6460, s = [Math.cos(el), Math.sin(el)], p = [0, RG + y / 1000], b = p[1] * s[1], t = -b + Math.sqrt(b * b - p[1] * p[1] + RT * RT), od = [0, 0, 0], n = 24; for (let i = 0; i < n; i++) { const k = t * (i + .5) / n, q = Math.hypot(s[0] * k, p[1] + s[1] * k) - RG, h = Math.max(0, q); od[0] += Math.exp(-h / 8) * t / n; od[1] += Math.exp(-h / 1.2) * t / n; od[2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * t / n; }
    const dip = -Math.sqrt(Math.max(0, 1 - (RG / p[1]) ** 2)), v = step(-.014, .014, Math.sin(el) - dip); return [5.802, 13.558, 33.1].map((r, i) => Math.exp(-(r * od[0] + 3.996 * 1.11 * haze * od[1] + [.65, 1.881, .085][i] * od[2]) * 1e-3) * v); }
  function ambient(el, night) { const d = step(-.17, .5, Math.sin(el)), lo = step(-.2, .06, Math.sin(el)); return { top: [.17 + 1.05 * d, .29 + 1.75 * d, .62 + 3.0 * d].map((v, i) => v * lo * .62 + [.004, .0065, .0125][i] * night * 1.7), side: [.42 + 1.15 * d, .40 + 1.45 * d, .52 + 1.9 * d].map((v, i) => v * lo * .50 + [.003, .0045, .008][i] * night * 1.5) }; }

  // a picture for a glass plate, painted on an ordinary canvas
  function picture(source) { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; }
  // the visitor's line, as crest heights from 0 to 1 across the range
  function ridge(line) { gl.bindTexture(gl.TEXTURE_2D, T.ridgeT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RED, gl.FLOAT, line); }

  let shot = 0, last = null, eye = null;
  const ray = (x, y) => unit([0, 1, 2].map(i => eye.I[i] * x + eye.I[4 + i] * y + eye.I[12 + i]));                                   // screen (-1..1) to a direction
  function place(d) { const v = eye.VP, w = v[3] * d[0] + v[7] * d[1] + v[11] * d[2]; return w <= 0 ? null : [((v[0] * d[0] + v[4] * d[1] + v[8] * d[2]) / w + 1) / 2 * eye.w, (1 - (v[1] * d[0] + v[5] * d[1] + v[9] * d[2]) / w) / 2 * eye.h]; }   // a direction to page pixels
  function skyline(n, from = -1, to = 1) { const o = new Float32Array(n); for (let i = 0; i < n; i++) { const d = ray(from + (i + .5) / n * (to - from), 0), l = Math.hypot(d[0], d[2]), x = d[0] / l, z = d[2] / l; let m = -1; for (let s = 250; s < 120000; s = s * 1.03 + 12) { const X = eye.cam[0] + x * s, Z = eye.cam[2] + z * s; if (Math.abs(X) > FARX || Z < FARZ0 || Z > FARZ1) break; m = Math.max(m, (height(X, Z) - s * s / S2 - eye.cam[1]) / s); } const p = place([x, m, z]); o[i] = p ? 1 - p[1] / eye.h : 0; } return o; }
  function draw(s) {
    const { cam, look, fov = 42, aspect = W / H, shift = [0, 0] } = s, el = s.sun[0] * rad, a = s.sun[1] * rad, sun = [Math.cos(el) * Math.sin(a), Math.sin(el), -Math.cos(el) * Math.cos(a)];
    const f = unit(sub(look, cam)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), t = 1 / Math.tan(fov * rad / 2), N = 12, Z = 340000;
    const proj = new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, shift[0], shift[1], (Z + N) / (N - Z), -1, 0, 0, 2 * Z * N / (N - Z), 0]), rot = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, 0, 0, 0, 1]), VP = mul(proj, rot);
    const corner = (x, y) => { const vx = (x + shift[0]) * aspect / t, vy = (y + shift[1]) / t; return [0, 1, 2].map(i => r[i] * vx + u[i] * vy + f[i]); }, tr = [[-1, -1], [1, -1], [-1, 1]].map(c => corner(...c));
    // inverse for directions: a matrix that maps screen corners to view rays
    const IVP = new Float32Array(16); for (let i = 0; i < 3; i++) { const cx = (tr[1][i] - tr[0][i]) / 2, cy = (tr[2][i] - tr[0][i]) / 2, c0 = tr[0][i] + cx + cy; IVP[i] = cx; IVP[4 + i] = cy; IVP[8 + i] = 0; IVP[12 + i] = c0; } IVP[15] = 1;
    eye = { I: IVP, VP, cam: [...cam], w: gl.canvas.clientWidth, h: gl.canvas.clientHeight };
    const planes = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => { const m = [0, 1, 2, 3].map(i => VP[i * 4 + 3] + (x ? x * VP[i * 4] : y * VP[i * 4 + 1])); return m; }); planes.push([f[0], f[1], f[2], 0]);
    const haze = s.haze ?? 1, night = s.night ?? step(-3, -14, s.sun[0]), T0 = sunThrough(Math.max(cam[1], 2500), el, haze), sunCol = T0.map((v, i) => v * [20, 19.4, 18.6][i] * (s.sunGain ?? 1)), am = ambient(el, night), moonlit = night > .5, ma = (s.moonAt || [38, 112]).map(v => v * rad), key = moonlit ? [Math.cos(ma[0]) * Math.sin(ma[1]), Math.sin(ma[0]), -Math.cos(ma[0]) * Math.cos(ma[1])] : sun, keyCol = moonlit ? [.052, .070, .105].map(v => v * (night - .5) * 2 * (s.moon ?? 1)) : sunCol;
    const lamps = s.lamps || [], lp = new Float32Array(16), lc = new Float32Array(12); lamps.slice(0, 4).forEach((l, i) => { lp.set([...l.at, l.r], i * 4); lc.set(l.c, i * 3); });
    const G = { VP, IVP, cam, sun, key, sunFlat: unit([sun[0], 0, sun[2]]).filter((_, i) => i != 1), sunCol: keyCol, skyTop: am.top, skySide: am.side, time: s.time || 0, snowLine: s.snow ?? 2450, night, haze, eastness: step(255, 105, moonlit ? ma[1] / rad : s.sun[1]), soft: .014, closeBox, grid: patch.G, reach: Q > .7 ? 3.4 : 2.5, aspect, sunDisk: T0.map(v => v * 2600), aurora: s.aurora || 0, camKm: Math.max(.2, cam[1] / 1000), cirrus: s.cirrus ?? .8, cirCol: sunThrough(9000, el + .045, haze).map((v, i) => v * [2.6, 2.5, 2.4][i] + am.side[i] * .25), lampPos: lp, lampCol: lc, frame: shot++ % 16 };
    gl.bindVertexArray(patch.full); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); on(F.sky); feed(use("skyMap"), G); fill();

    const dr = s.drawn; if (dr) { const D = { ...G, ...dr }; on(F.dh); feed(use("drawnMap"), D); fill(); on(F.dl); feed(use("drawnLight"), D); fill(); }
    on(F.ms); gl.clearBufferfv(gl.DEPTH, 0, [1]); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); const nodes = choose(cam, planes, G.reach), nn = nodes.length / 4; gl.bindVertexArray(patch.vao); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nodes), gl.DYNAMIC_DRAW); gl.disable(gl.CULL_FACE);
    feed(use("land"), G); gl.drawElementsInstanced(gl.TRIANGLES, patch.count, gl.UNSIGNED_SHORT, 0, nn);
    if (dr) { const n = Q > .7 ? [10, 4] : [8, 3]; feed(use("drawn"), { ...G, ...dr, cellN: n }); gl.drawElementsInstanced(gl.TRIANGLES, patch.count, gl.UNSIGNED_SHORT, 0, n[0] * n[1]); }
    gl.bindVertexArray(patch.full); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); feed(use("sky"), G); fill(); gl.depthMask(true);
    gl.enable(gl.BLEND); for (const q of [...(s.plates || [])].sort((a, b) => Math.hypot(b.at[0] - cam[0], b.at[2] - cam[2]) - Math.hypot(a.at[0] - cam[0], a.at[2] - cam[2]))) { gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ZERO); gl.depthMask(false); gl.enable(gl.CULL_FACE); for (const side of [gl.FRONT, gl.BACK]) { gl.cullFace(side); feed(use("plate"), { ...G, ...q }); gl.drawArrays(gl.TRIANGLES, 0, 36); } gl.disable(gl.CULL_FACE); gl.depthMask(true); }
    if (s.beam) { gl.depthMask(false); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); for (const q of s.beam) { feed(use("beam"), { ...G, ...q }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.depthMask(true); } gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.scene); gl.blitFramebuffer(0, 0, F.ms.w, F.ms.h, 0, 0, F.ms.w, F.ms.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(patch.full); let src = F.scene.t;
    if (s.fog && s.fog[1] > 0) { [F.fog, F.fog1] = [F.fog1, F.fog]; on(F.fog); feed(use("fog"), { ...G, was: F.fog1.t, keep: last ? .86 : 0, VP0: last ? last.VP : VP, cam0: last ? last.cam : cam, scene: F.scene.t, fog: s.fog, fog2: s.mist || [0, 1000, 400, 0], steps: Q > .7 ? 22 : 12 }); fill(); last = { VP, cam: [...cam] }; on(F.mixed); feed(use("mix"), { scene: F.scene.t, fogT: F.fog.t, fpx: [1 / F.fog.w, 1 / F.fog.h] }); fill(); src = F.mixed.t; }
    let from = src; for (let i = 0; i < 4; i++) { const q = F["d" + i]; on(q); feed(use("down"), { src: from, px: [.5 / q.w, .5 / q.h], cut: i ? 0 : .02 }); fill(); from = q.t; }
    for (let i = 2; i >= 0; i--) { const q = F["u" + i]; on(q); feed(use("up"), { src: from, px: [1 / F["d" + (i + 1)].w, 1 / F["d" + (i + 1)].h], gain: .72 }); fill(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); feed(use("up"), { src: F["d" + i].t, px: [1 / q.w, 1 / q.h], gain: .5 }); fill(); gl.disable(gl.BLEND); from = q.t; }
    on(null); feed(use("final"), { scene: src, bloom: from, expo: s.expo ?? .1, time: s.time || 0, white: s.white || 0, line: s.line || 0, px: [1 / F.scene.w, 1 / F.scene.h], lineCol: s.lineCol || [8, 5, 3], shade: [0, 0, 0, 0] }); fill(); return nn;
  }
  return { start, resize, draw, height, picture, ridge, ray, place, skyline, eyeAt: () => eye.cam, sub, unit, step, clamp, get gl() { return gl; }, get T() { return T; } };
})();
