// Text, scrolling, the camera's route, and the drawing. The page works without any of this; everything here adds to it.
{
  const $ = i => document.getElementById(i), root = document.documentElement, all = (q, e = document) => [...e.querySelectorAll(q)]; root.classList.add("js");
  const calm = matchMedia("(prefers-reduced-motion:reduce)"), upright = matchMedia("(orientation:portrait),(max-width:760px) and (min-height:500px)"), touch = matchMedia("(pointer:coarse)"), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

  /* ---------- the lines Sameer fills in later ---------- */
  for (const e of all("[data-fill]")) { const v = String((window.FILL || {})[e.dataset.fill] || "").trim(); if (!v) continue; const a = e.querySelector("a"); if (a) { if (!/^https:\/\//.test(v)) continue; a.href = v; } else (e.querySelector("dd") || e).textContent = v; e.hidden = false; }

  /* ---------- the route: where the camera stands and what the light does in each section ---------- */
  const rad = Math.PI / 180, plate = (id, x, y, z, az, half = 170) => ({ id, at: [x, y, z], turn: -az * rad, size: [half, half * 2, half / 26] });
  const S = {
    top:        { at: [15000, 4238, 7000], az: 40.6, tall: 43, el: 1.6, fov: 27, sun: [3.2, 112], fog: [3500, .0016, 240, 90000], snow: 2900, expo: .15, cirrus: .9, line: .85 },
    home:       { at: [-4500, 3900, 11500], az: 236, el: -8.5, fov: 31, sun: [11, 112], fog: [1350, .0007, 200, 80000], snow: 2900, expo: .115, cirrus: .5 },
    university: { at: [12500, 4750, 6500], az: 292, el: -3.6, fov: 29, sun: [7, 248], fog: [3050, .0011, 240, 80000], snow: 2900, expo: .125, cirrus: .8 },
    research:   { at: [5500, 4300, 9500], az: -4.2, tall: 0, el: 8, fov: 40, sun: [-16, 248], fog: [3000, .0008, 240, 80000], snow: 2900, expo: .95, aurora: .7, moon: 2, beam: 1 },
    papers:     { at: [10600, 4453, 4600], az: 43.3, tall: 46, el: 1, fov: 28.5, sun: [-15, 240], fog: [3300, .001, 240, 80000], snow: 2900, expo: .95, aurora: .45, moon: 1.8, plates: 1, crop: .54 },
    work:       { at: [15300, 4000, 9000], az: 164, el: -10.5, fov: 34, sun: [-6.5, 112], fog: [1250, .0007, 170, 80000], snow: 2900, expo: .95, night: .95, moon: 2.6, moonAt: [36, 248] },
    code:       { at: [9600, 4452, 6600], az: 81, tall: 82, el: 1.8, fov: 25, sun: [-5.6, 112], fog: [3300, .001, 240, 80000], snow: 2900, expo: .72, night: .8, moon: 2, plates: 1, crop: .53 },
    resume:     { at: [9200, 4389, 7600], az: 119, tall: 120, el: 2, fov: 25, sun: [-4.6, 112], fog: [3300, .001, 240, 80000], snow: 2900, expo: .60, night: .65, moon: 1.6, plates: 1, crop: .53 },
    tests:      { at: [9600, 4507, 2400], az: 98.6, tall: 99.6, el: 3.8, fov: 25, sun: [-3.4, 112], fog: [3300, .001, 240, 80000], snow: 2900, expo: .46, night: .4, plates: 1, crop: .53 },
    skills:     { at: [15800, 4400, 2600], az: 84, el: 2.6, fov: 30, sun: [-1.2, 112], fog: [3400, .0014, 260, 80000], snow: 2900, expo: .25, cirrus: .9, gain: .35 },
    contact:    { at: [22000, 4250, -4000], az: 100, el: 4.6, fov: 32, sun: [2.6, 112], fog: [3200, .0016, 260, 80000], snow: 2900, expo: .115, cirrus: .8 }
  };
  S.draw = { ...S.contact, az: 48, el: 2.5, expo: .155 };   // side light, so a drawn mountain shows its slopes
  const PL = [plate("code", 11011, 4357, 6402, 82), plate("resume", 10283, 4284, 8225, 120), plate("tests", 10859, 4443, 2599, 100), plate("paper1", 11507, 4326, 3491, 39, 128), plate("paper2", 11634, 4260, 3768, 51, 128)];   // each spot was measured, so the lower edge is buried in snow
  const sections = all("main>section"), ids = sections.map(e => e.id); let live = false, mode = null, white = 0, box = [], here = "top";

  /* ---------- layout and text ---------- */
  const bar = () => document.querySelector("header").offsetHeight;
  function measure() { const h = innerHeight; box = sections.map(e => { const st = e.firstElementChild; st.style.setProperty("--top", Math.min(0, h - st.offsetHeight) + "px"); const vt = st.querySelector(".text").offsetTop + "px"; st.style.setProperty("--vt", vt); return { vt, e, text: st.querySelector(".text"), y: e.offsetTop, hold: Math.max(0, e.offsetHeight - Math.max(h, st.offsetHeight)) }; }); follow(); }
  function follow() {
    const y = scrollY, h = innerHeight, cut0 = bar() + 4; let i = 0; box.forEach((b, k) => { if (y >= b.y - h * .5) i = k; }); if (y + h >= root.scrollHeight - 2) i = box.length - 1; here = ids[i]; root.dataset.now = here; let veil = 0;
    box.forEach((b, k) => {
      const p = (y - b.y) / h, gone = (y - b.y - b.hold) / h, o = !live ? 1 : (k ? ease(-.46, -.12, p) : 1) * (k == box.length - 1 ? 1 : 1 - ease(-.2, .1, gone)); if (o > veil) { veil = o; root.style.setProperty("--vt", b.vt); } b.text.style.opacity = o > .995 ? "" : o.toFixed(3); b.text.style.visibility = o < .01 && !b.text.contains(document.activeElement) ? "hidden" : "";
      const cut = o > .01 ? cut0 - b.text.getBoundingClientRect().top : 0; b.text.style.webkitMaskImage = b.text.style.maskImage = cut > 0 ? `linear-gradient(#0000 ${cut - 6}px,#000 ${cut + 30}px)` : "";
    });
    root.style.setProperty("--veil", veil.toFixed(3));
    for (const a of all("header nav a")) { const on = a.hash.slice(1), group = { research: ["research", "papers"], work: ["work"], code: ["code", "resume", "tests"], contact: ["contact"] }[on]; group.includes(here) ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); }
  }
  addEventListener("scroll", follow, { passive: true }); let w0 = 0, h0 = 0;
  addEventListener("resize", () => { if (innerWidth == w0 && Math.abs(innerHeight - h0) < 140 && touch.matches) return follow(); w0 = innerWidth; h0 = innerHeight; measure(); });
  new ResizeObserver(measure).observe(document.querySelector("main")); document.fonts?.ready.then(measure); measure();
  document.addEventListener("focusin", e => { const s = e.target.closest("main>section"); if (s && s.id != here && e.target.matches(":focus-visible")) { s.scrollIntoView(); follow(); } });

  /* ---------- jumping: through cloud instead of past everything ---------- */
  const wait = ms => new Promise(r => setTimeout(r, ms)); let whiteTo = 0;
  async function jump(id) {
    const e = $(id), soft = live; if (soft) { whiteTo = 1; root.classList.add("away"); await wait(430); } leaveDraw();
    e.scrollIntoView({ behavior: "instant" }); follow(); e.tabIndex = -1; e.focus({ preventScroll: true }); if (soft) { await wait(120); whiteTo = 0; root.classList.remove("away"); }
  }
  for (const a of all('a[href^="#"]')) a.addEventListener("click", e => { e.preventDefault(); clearTimeout(go); jump(a.hash.slice(1)); });
  $("copy").addEventListener("click", async () => { const b = $("copy"); try { await navigator.clipboard.writeText($("addr").textContent); b.textContent = "Copied"; } catch { getSelection().selectAllChildren($("addr")); b.textContent = "Selected, now copy it"; } setTimeout(() => b.textContent = "Copy email", 2500); });

  /* ---------- the drawing: a line across the sky, read by the network ---------- */
  const g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2)), COLS = 128;
  const places = [   // same order as the network's answers; the seventh answer is "none of these"
    { id: "research", name: "Research", shape: "one peak", f: x => g(x, .5, .17) },
    { id: "code", name: "Code review", shape: "two peaks", f: x => Math.max(g(x, .27, .13), .86 * g(x, .73, .13)) },
    { id: "resume", name: "Resume tool", shape: "a step up", f: x => 1 / (1 + Math.exp(-(x - .5) * 16)) },
    { id: "tests", name: "Test platform", shape: "three peaks", f: x => Math.max(.85 * g(x, .17, .085), g(x, .5, .085), .8 * g(x, .83, .085)) },
    { id: "contact", name: "Contact", shape: "a valley", f: x => 1 - g(x, .5, .18) },
    { id: "work", name: "Work", shape: "a step down", f: x => 1 / (1 + Math.exp((x - .5) * 16)) }
  ];
  const pad = $("pad"), ink = pad.getContext("2d"), say = $("say"), cols = new Float32Array(COLS).fill(NaN), crest = new Float32Array(256); let prev = null, travel = 0, drawing = false, go = 0, demo = 0, rise = 0, riseTo = 0, hot = 0, inkFade = 1, back = null;
  const skyTop = () => bar() + 10, skyLow = () => innerHeight * (upright.matches ? .60 : .66);
  function paint() {
    const w = pad.clientWidth, h = pad.clientHeight, q = Math.min(2, devicePixelRatio || 1); if (pad.width != Math.round(w * q) || pad.height != Math.round(h * q)) { pad.width = Math.round(w * q); pad.height = Math.round(h * q); } ink.setTransform(q, 0, 0, q, 0, 0); ink.clearRect(0, 0, w, h); const top = skyTop(), low = skyLow(), Y = v => low - v * (low - top); let on = false; ink.lineCap = ink.lineJoin = "round";
    const run = () => { ink.beginPath(); on = false; for (let i = 0; i < COLS; i++) { const v = cols[i]; if (v !== v) continue; ink[on ? "lineTo" : "moveTo"]((i + .5) / COLS * w, Y(v)); on = true; } ink.stroke(); };
    ink.globalAlpha = inkFade; ink.strokeStyle = "#ffb27a"; ink.lineWidth = 13; ink.shadowColor = "#ff9a4d"; ink.shadowBlur = 26; ink.globalAlpha = inkFade * .35; run(); ink.shadowBlur = 0; ink.globalAlpha = inkFade; ink.lineWidth = 3.5; ink.strokeStyle = "#fff4e6"; run();
    if (!on) { ink.globalAlpha = .75; ink.setLineDash([2, 11]); ink.lineWidth = 3; ink.strokeStyle = "#fff"; ink.beginPath(); for (let i = 0; i <= 80; i++) ink.lineTo(w * (.1 + .8 * i / 80), Y(.12 + .55 * places[1].f(i / 80))); ink.stroke(); ink.setLineDash([]); } ink.globalAlpha = 1;
  }
  function add(c, v) { c = clamp(Math.round(c), 0, COLS - 1); v = clamp(v, 0, 1); const [a, b] = prev || [c, v], n = Math.max(1, Math.abs(c - a)); for (let i = 0; i <= n; i++) cols[Math.round(a + (c - a) * i / n)] = b + (v - b) * i / n; prev = [c, v]; travel += Math.abs(c - a); }
  function begin() { clearTimeout(go); cancelAnimationFrame(demo); cols.fill(NaN); prev = null; travel = 0; say.textContent = ""; riseTo = 0; inkFade = 1; }
  function finish() {
    const p = Net.prepare(cols), out = p.line ? Net.run(p.line) : null, best = out ? out.indexOf(Math.max(...out)) : 6, sure = out ? out[best] : 0, loops = travel - cols.filter(v => v === v).length > COLS * .2;   // each column keeps one height, so a line that goes back over itself cannot be read
    if (p.why == "short") { say.textContent = "Too short to read. Draw right across the sky."; paint(); return; }
    toCrest(); riseTo = 1; hot = 1; paint();
    if (loops || p.why || best == 6 || sure < .7) { say.textContent = loops ? "That line doubles back. Draw it once, from side to side." : p.why ? "Nearly flat. Draw it taller." : "The network is not sure what that is. Try one of the six shapes."; return; }
    const to = places[best]; say.textContent = `${to.shape[0].toUpperCase() + to.shape.slice(1)}, ${Math.min(99, Math.floor(sure * 100))}% sure. Taking you to ${to.name}.`; go = setTimeout(() => jump(to.id), live ? 4200 : 1900);
  }
  const point = e => add(e.clientX / innerWidth * COLS - .5, (skyLow() - e.clientY) / (skyLow() - skyTop()));
  pad.addEventListener("pointerdown", e => { if (e.button) return; try { pad.setPointerCapture(e.pointerId); } catch {} drawing = true; begin(); point(e); paint(); });
  pad.addEventListener("pointermove", e => { if (!drawing) return; const c = e.getCoalescedEvents?.() || []; for (const q of c.length ? c : [e]) point(q); paint(); });
  pad.addEventListener("touchstart", e => e.preventDefault(), { passive: false });   // otherwise a fast line counts as a swipe and the browser swallows the next tap
  for (const k of ["pointerup", "pointercancel"]) pad.addEventListener(k, () => { if (drawing) { drawing = false; finish(); } });
  $("shapes").innerHTML = places.map(p => `<button type="button" id="go-${p.id}" aria-label="${p.name}: draw ${p.shape}"><svg viewBox="0 0 44 20" aria-hidden="true"><polyline points="${Array.from({ length: 45 }, (_, x) => x + "," + (19 - p.f(x / 44) * 18).toFixed(1)).join(" ")}"/></svg>${p.name}</button>`).join("");
  for (const p of places) $("go-" + p.id).addEventListener("click", () => { begin(); const t0 = performance.now(), long = calm.matches ? 1 : 850, tick = t => { const k = clamp((t - t0) / long, 0, 1); for (let c = Math.round(prev ? prev[0] : 10); c <= 10 + k * 107; c++) add(c, .16 + .62 * p.f((c - 10) / 107)); paint(); if (k < 1) demo = requestAnimationFrame(tick); else finish(); }; demo = requestAnimationFrame(tick); });
  async function enterDraw(from) { if (mode) return; back = from; const soft = live; if (soft) { whiteTo = 1; root.classList.add("away"); await wait(430); } mode = "draw"; $("draw").hidden = false; root.classList.add("drawing"); root.style.overflow = "hidden"; begin(); rise = 0; paint(); $("draw").tabIndex = -1; $("draw").focus({ preventScroll: true }); if (soft) { await wait(100); whiteTo = 0; root.classList.remove("away"); } }
  function leaveDraw() { if (!mode) return; mode = null; clearTimeout(go); cancelAnimationFrame(demo); $("draw").hidden = true; root.classList.remove("drawing"); root.style.overflow = ""; riseTo = rise = 0; follow(); }
  async function closeDraw() { const f = back; if (live) { whiteTo = 1; await wait(380); } leaveDraw(); f?.focus({ preventScroll: true }); whiteTo = 0; }
  for (const b of all("[data-draw]")) b.addEventListener("click", () => enterDraw(b)); $("close").addEventListener("click", closeDraw); all(".invite").forEach(e => e.hidden = false);
  $("draw").addEventListener("keydown", e => { if (e.key == "Escape") closeDraw(); if (e.key == "Tab") { const f = all("button", $("draw")), i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i == f.length - 1) { e.preventDefault(); f[0].focus(); } } });

  /* ---------- the 3D world ---------- */
  const mix = (a, b, k) => a + (b - a) * k, mixA = (a, b, k) => a.map((v, i) => mix(v, b[i], k)), turn = (a, b, k) => a + (((b - a) % 360 + 540) % 360 - 180) * k; let faces = null, sway = [0, 0], pull = [0, 0], frameMs = [], scale = 1, last = 0, busyAt = 0, ready = false, drawnFrame = null, tick = 0, t = 0;
  const face = s => upright.matches ? s.tall ?? s.az : s.az;   // some scenes look a little aside on a wide screen, to leave room for the text
  function between(A, B, k) {
    if (!k) return { ...A, az: face(A) }; const o = {}; for (const q of ["el", "fov", "snow", "expo"]) o[q] = mix(A[q], B[q], k); for (const q of ["cirrus", "aurora", "line", "beam", "plates"]) o[q] = mix(A[q] || 0, B[q] || 0, k); for (const q of ["moon", "gain"]) o[q] = mix(A[q] ?? 1, B[q] ?? 1, k); o.crop = mix(A.crop ?? .6, B.crop ?? .6, k);
    const dark = s => s.night ?? World.step(-3, -14, s.sun[0]); o.night = mix(dark(A), dark(B), k); o.moonAt = mixA(A.moonAt || [38, 112], B.moonAt || [38, 112], k); o.az = turn(face(A), face(B), k); o.sun = mixA(A.sun, B.sun, k); if (A.sun[0] > 0 && B.sun[0] > 0 && A.sun[1] != B.sun[1]) { o.sun[0] += 24 * Math.sin(Math.PI * k); o.expo *= 1 - .5 * Math.sin(Math.PI * k); }
    o.fog = [mix(A.fog[0], B.fog[0], k), Math.exp(mix(Math.log(A.fog[1]), Math.log(B.fog[1]), k)), mix(A.fog[2], B.fog[2], k), mix(A.fog[3], B.fog[3], k)]; o.at = mixA(A.at, B.at, k); const far = Math.hypot(A.at[0] - B.at[0], A.at[2] - B.at[2]), up = Math.sin(Math.PI * k); o.at[1] += up * Math.min(900, far * .06);
    const [x, y, z] = o.at, r = 260; let gr = -1e9; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) gr = Math.max(gr, World.height(x + a, z + b)); o.at[1] = Math.max(y, gr + 60 + 170 * up); return o;
  }
  function route() {
    const y = scrollY, h = innerHeight; let i = 0; for (let k = 0; k < box.length; k++) if (y >= box[k].y - h * .06) i = k; const b = box[i], n = box[i + 1], hold = b.y + b.hold; if (!n || y <= hold) return { ...S[ids[i]], az: face(S[ids[i]]), drift: b.hold ? (y - b.y) / b.hold - .5 : 0 };
    const k = clamp((y - hold) / (n.y - h * .06 - hold), 0, 1); return { ...between(S[ids[i]], S[ids[i + 1]], ease(0, 1, k)), drift: mix(.5, -.5, k) * (1 - Math.sin(Math.PI * k)) };
  }
  function state() {
    const tall = upright.matches, asp = innerWidth / Math.max(1, World.gl.canvas.clientHeight), s = mode ? { ...S.draw, drift: 0 } : route(), go = (s.drift || 0) * (1 - .7 * (s.plates || 0) - (s.line || 0)), az = (s.az + sway[0] * 1.3 + Math.sin(t * .11) * .25 + go * 2.2) * rad,   // less drift where a plate has to stay in the frame, or the network is reading the skyline
      el = (s.el - sway[1] * .6 + Math.sin(t * .083) * .12) * rad;
    const cam = [...s.at]; cam[0] += Math.cos(az) * (go * 60 + sway[0] * 14); cam[2] += Math.sin(az) * (go * 60 + sway[0] * 14);
    const f = tall ? 2 * Math.atan(Math.tan(s.fov * rad / 2) * 1.78 * (mode ? .62 : s.crop ?? .60) / asp) / rad : 2 * Math.atan(Math.tan(s.fov * rad / 2) * Math.max(1, 1.684 / asp)) / rad, fov = Math.min(f, 74), look = [cam[0] + Math.sin(az) * Math.cos(el) * 1e4, cam[1] + Math.sin(el) * 1e4, cam[2] - Math.cos(az) * Math.cos(el) * 1e4];
    const o = { cam, look, fov, aspect: asp, shift: mode ? [0, tall ? -.10 : -.02] : tall ? [0, -.40] : [asp > 1.95 ? -.4 : -.30, 0], sun: s.sun, fog: s.fog, snow: s.snow, expo: s.expo, cirrus: s.cirrus ?? .4, aurora: s.aurora || 0, night: s.night, sunGain: s.gain, moon: s.moon ?? 1, moonAt: s.moonAt, line: mode ? 0 : (s.line || 0), lineCol: [9, 5.2, 2.6], white, time: t };
    if (s.plates > .01 && faces) { const lamps = []; o.plates = PL.map(p => ({ at: p.at, size: p.size, turn: p.turn, face: faces[p.id], glow: 2.1, shown: 1, edge: [.60, .92, .92] })).filter(p => Math.hypot(p.at[0] - cam[0], p.at[2] - cam[2]) < 2600); for (const p of o.plates) { const d = [Math.sin(-p.turn), 0, -Math.cos(-p.turn)]; lamps.push({ at: [p.at[0] - d[0] * 70, p.at[1] + 110, p.at[2] - d[2] * 70], r: 820, c: [.42, .62, .68].map(v => v * s.plates * .8) }); } o.lamps = lamps; }
    if (s.beam > .01) { const hit = [5290, World.height(5290, 8230) + 5, 8230]; o.beam = [{ a: [6500, hit[1] + 150, 8560], b: hit, wide: 2.2, beamCol: [.3, 3.4, 1.2].map(v => v * s.beam), reachB: 1.01 }]; o.lamps = [{ at: [hit[0] + 14, hit[1] + 34, hit[2] + 14], r: 420, c: [.10, 1.5, .6].map(v => v * s.beam) }]; }   // the laser that makes the light
    if (mode && (rise > .002 || riseTo)) o.drawn = { ...drawnFrame, rise, hot: hot * 5, lineCol: [9, 5.2, 2.6] };
    return o;
  }
  // the drawn line becomes the crest: for every column, the height a mountain 5 km away needs to touch the line
  function toCrest() {
    if (!live) return; const D = 5200, s = state(), org = [s.cam[0], 2980, s.cam[2]], f = World.unit([s.look[0] - s.cam[0], 0, s.look[2] - s.cam[2]]), r = [-f[2], 0, f[0]], H = innerHeight, half = 1.28; org[0] += f[0] * D; org[2] += f[2] * D; let X = 0; const raw = [];
    for (let i = 0; i < 256; i++) { const u = (i + .5) / 256 * 2 * half - half, c = (u * .5 + .5) * COLS - .5; let v = NaN; if (c >= 0 && c <= COLS - 1) { const a = Math.floor(c), q = c - a, p = cols[a], n = cols[Math.min(COLS - 1, a + 1)]; v = p !== p ? n : n !== n ? p : p + (n - p) * q; } const low = skyLow(), y = low - (v === v ? v : 0) * (low - skyTop()), d = World.ray(u, 1 - 2 * y / H), k = D / (d[0] * f[0] + d[2] * f[2]); raw.push(v === v ? s.cam[1] + d[1] * k + D * D / 14600000 - org[1] : NaN); if (i == 255) X = Math.abs((d[0] * r[0] + d[2] * r[2]) * k) / ((i + .5) / 256 * 2 - 1); }
    let a = raw.findIndex(v => v === v), b = 255; while (b > 0 && raw[b] !== raw[b]) b--; for (let i = 0; i < 256; i++) { let h = i < a ? raw[a] - (a - i) * 34 : i > b ? raw[b] - (i - b) * 34 : raw[i]; crest[i] = clamp(h, 0, 4200) / 4200; } World.ridge(crest); drawnFrame = { span: [X, 2700, 0, 0], fwd: f, rgt: r, org, rise: 0, hot: 0 };
  }
  /* reading the real skyline, four times a second */
  let readAt = 0; function readSkyline() { const e = $("live"), asp = innerWidth / World.gl.canvas.clientHeight, k = Math.min(1, 1.684 / asp), mid = asp > 1.95 ? .4 : .3, line = upright.matches || k == 1 ? World.skyline(64) : World.skyline(64, Math.max(-1, mid - 1.3 * k), Math.min(1, mid + .7 * k)),   // on a very wide screen: the same stretch of ridge as on a laptop
      lo = Math.min(...line), hi = Math.max(...line), p = hi - lo < .04 ? null : Net.run(line.map(v => (v - lo) / (hi - lo))); if (!p) return; const b = p.indexOf(Math.max(...p)); e.innerHTML = b < 6 && p[b] > .7 ? `Live: a neural network on this page reads the skyline as <b>${places[b].shape}</b>, ${Math.min(99, Math.floor(p[b] * 100))}% sure.` : "Live: a neural network on this page is reading the skyline."; e.hidden = false; }
  /* names of the peaks under the standing light */
  const marks = $("marks"), names = [612, 772, 1187, 1363, 1509, 1651].map(v => { const e = document.createElement("span"); e.textContent = v + (v == 1651 ? " cm\u207b\u00b9" : ""); marks.append(e); return { e, v }; });
  function placeMarks(s) { const k = mode ? 0 : ease(.6, .7, s.aurora) * (here == "research" ? 1 : 0); marks.style.opacity = k; if (!k) return; for (const { e, v } of names) { const X = ((v - 540) / 1180 - .5) * 1.39, Z = -2.35; let L = 3, Y = 0; for (let i = 0; i < 12; i++) { Y = clamp((.72 - .18 * L) / 1.05, .02, 9) ; L = Math.hypot(X, Y, Z); } const q = World.place([X / L, Y / L, Z / L]); e.style.opacity = q && q[0] > innerWidth * (upright.matches ? .02 : .44) && q[0] < innerWidth - 60 && q[1] > bar() ? 1 : 0; if (q) e.style.transform = `translate(${q[0].toFixed(1)}px,${(q[1] + 6).toFixed(1)}px) translateX(-50%)`; } }
  const stop = () => { live = false; whiteTo = white = 0; root.classList.remove("live-3d", "away"); leaveDraw(); follow(); };
  function frame(ms) {
    if (!live) return; requestAnimationFrame(frame); const idle = ms - busyAt > 3000 && !whiteTo && !white && rise == riseTo; if (idle && ++tick & 1) return;   // half the frames when nobody is moving: kinder to the battery
    const dt = Math.min(.1, (ms - last) / 1000 || .016); last = ms; t += dt;
    for (const i of [0, 1]) sway[i] += (pull[i] - sway[i]) * (1 - Math.exp(-dt * 2.2)); white += (whiteTo - white) * (1 - Math.exp(-dt * (whiteTo ? 9 : 3.2))); if (white < .003 && !whiteTo) white = 0;
    if (rise != riseTo) rise = riseTo ? Math.min(1, rise + dt / 2.1) : Math.max(0, rise - dt * 3); if (hot && riseTo) { hot = Math.max(0, hot - dt / 3.4); const f = clamp(hot * 2 - .9, 0, 1); if (f != inkFade) { inkFade = f; paint(); } }
    const s = state(); if (s.drawn) s.drawn.rise = 1 - (1 - rise) ** 3; World.draw(s); placeMarks(s); if (here == "top" && !mode && ms - readAt > 250) { readAt = ms; readSkyline(); }
    if (idle || document.hidden) { frameMs = []; return; } frameMs.push(dt * 1000); const slow = frameMs.length == 12 && Math.min(...frameMs) > 45; if (frameMs.length < 45 && !slow) return;
    const m = frameMs.sort((a, b) => a - b)[frameMs.length >> 1]; frameMs = []; if (m > 45 && scale <= .5 && !force) return stop(); if (m > 23 && scale > .5) { scale = Math.max(.5, scale * (m > 40 ? .6 : .82)); size(); }   // shortcut: sharpness only steps down; a reload tries again
  }
  const force = /[?&]3d\b/.test(location.search);   // add ?3d to the address to run the 3D view without a graphics card
  function size() { const c = $("world"), w = c.clientWidth, h = c.clientHeight, most = touch.matches ? 8.2e5 : 2.3e6; let k = Math.min(devicePixelRatio || 1, touch.matches ? 1.6 : 1.5); k *= Math.min(1, Math.sqrt(most / (w * h * k * k))) * scale; c.width = Math.round(w * k); c.height = Math.round(h * k); if (ready) World.resize(c.width, c.height, 1); }
  async function wake() {
    if (calm.matches || live || navigator.connection?.saveData && !force) return; const c = $("world"); try {
      if (!ready) {
        const probe = document.createElement("canvas").getContext("webgl2"), info = probe?.getExtension("WEBGL_debug_renderer_info"); if (!probe) return; const card = info ? probe.getParameter(info.UNMASKED_RENDERER_WEBGL) : ""; probe.getExtension("WEBGL_lose_context")?.loseContext(); if (!force && /swiftshader|llvmpipe|software|basic render/i.test(card)) return;
        const weak = touch.matches || (navigator.hardwareConcurrency || 8) <= 4 && innerWidth < 1100; size();
        await World.start(c, { quality: weak ? .5 : 1, close: [10500, 6500, 11000] }); await Promise.all(["300 60px Spectral", "500 40px Spectral", "500 30px Schibsted"].map(f => document.fonts.load(f))); faces = Object.fromEntries(PL.map(p => [p.id, World.picture(Plates[p.id]())]));
        c.addEventListener("webglcontextlost", e => { e.preventDefault(); ready = false; stop(); }); ready = true; size();
      }
      if (calm.matches) return; live = true; measure(); last = busyAt = performance.now(); for (let i = 0; i < 3; i++) World.draw(state()); root.classList.add("live-3d"); requestAnimationFrame(frame);
    } catch (e) { live = false; console.info("The 3D view is off here:", e.message); }
  }
  addEventListener("pointermove", e => { if (e.pointerType == "touch") return; pull = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; }, { passive: true }); addEventListener("resize", size); calm.addEventListener("change", () => calm.matches ? stop() : wake()); for (const k of ["scroll", "pointermove", "pointerdown", "keydown"]) addEventListener(k, () => busyAt = performance.now(), { passive: true });
  if (document.readyState == "complete") wake(); else addEventListener("load", wake);
}
