// Scrolling through the scenes, the drawing box, and the small buttons.
{
  const $ = i => document.getElementById(i), root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)"), stacked = matchMedia("(orientation:portrait),(max-width:700px) and (min-height:500px)");
  const parts = [...document.querySelectorAll(".part")], beats = parts.filter(e => e.classList.contains("beat")), links = [...document.querySelectorAll("header nav a")];

  /* ---------- where the visitor is ---------- */
  let view = null, going = null, here = parts[0];                    // view: "net" while a line is being read; going: the section a click is scrolling to
  function follow() {
    const H = innerHeight, live = Bed.ok; let i = 0;
    parts.forEach((e, k) => { if (e.getBoundingClientRect().top < H * .55) i = k; });
    if (H + scrollY >= root.scrollHeight - 2) i = parts.length - 1;
    here = going || parts[i]; if (here.id != "today") view = null;
    const b = here.getBoundingClientRect();
    root.dataset.now = here.id; root.classList.toggle("past", !here.classList.contains("beat"));
    Bed.scene(view || here.dataset.scene, going ? .4 : (H * .55 - b.top) / b.height);
    for (const a of links) document.querySelector(a.hash).contains(here) ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
    // on phones the text fades as it leaves, so the next picture has room to grow
    for (const e of beats) { const stage = e.firstElementChild, text = stage.querySelector(".text"), rest = parseFloat(stage.style.top) || 0;
      const k = live && stacked.matches && !calm.matches ? 1 - (rest - stage.getBoundingClientRect().top - 4) / (H * .1) : 1; text.style.opacity = k >= 1 ? "" : k < .03 ? "0" : k.toFixed(2); }
  }
  // a section taller than the screen scrolls to its end before it holds still
  // and on phones a short text leaves the picture a little more than half of the screen
  let wide = 0, high = 0;
  function layout() {
    if (innerWidth == wide && innerHeight != high && Math.abs(innerHeight - high) < 150 && matchMedia("(pointer:coarse)").matches) return follow();   // only the address bar sliding away
    wide = innerWidth; high = innerHeight;
    for (const e of beats) { const s = e.firstElementChild, t = s.querySelector(".text"); s.style.setProperty("--pic", Math.max(high * .46, Math.min(high * .64, wide + 50, high - t.offsetHeight - 40)) + "px"); s.style.top = Math.min(0, high - s.offsetHeight) + "px"; }
    Bed.measure(); follow();
  }
  function jump(id) {
    const e = $(id), part = e.matches(".part") ? e : e.querySelector(".part"), fast = calm.matches || !Bed.ok; going = part; follow();
    e.scrollIntoView({ behavior: fast ? "auto" : "smooth" }); part.tabIndex = -1; part.focus({ preventScroll: true });
    const done = () => { removeEventListener("scrollend", done); clearTimeout(late); going = null; follow(); }, late = setTimeout(done, fast ? 50 : 1800); addEventListener("scrollend", done);
  }
  for (const a of document.querySelectorAll('a[href^="#"]')) a.addEventListener("click", e => { e.preventDefault(); stop(); jump(a.hash.slice(1)); });
  document.addEventListener("focusin", e => {                       // tabbing to something that is not showing brings its section back
    const part = e.target.closest(".beat"); if (part && part != e.target && Bed.ok && e.target.matches(":focus-visible") && (part != here || part.querySelector(".text").style.opacity)) { going = null; part.scrollIntoView(); follow(); }
  });
  addEventListener("scroll", follow, { passive: true }); addEventListener("resize", () => { layout(); paint(); });
  addEventListener("no3d", () => { const e = here; for (const b of beats) { b.firstElementChild.style.top = ""; b.querySelector(".text").style.opacity = ""; } if (scrollY > 9) e.scrollIntoView(); });

  /* ---------- the drawing box ---------- */
  const g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  // order matches the network's answers 0 to 4; answer 5 is "none of these"
  const places = [
    { id: "research", name: "Research", shape: "one peak", f: x => g(x, .5, .17) },
    { id: "code", name: "Code", shape: "two peaks", f: x => Math.max(g(x, .27, .13), g(x, .73, .13)) },
    { id: "resume", name: "Resume", shape: "a step up", f: x => 1 / (1 + Math.exp(-(x - .5) * 16)) },
    { id: "tests", name: "Tests", shape: "three peaks", f: x => Math.max(g(x, .17, .085), g(x, .5, .085), g(x, .83, .085)) },
    { id: "contact", name: "Contact", shape: "a valley", f: x => 1 - g(x, .5, .18) }
  ];
  const COLS = 128, pad = $("pad"), ink = pad.getContext("2d"), say = $("say"), cols = new Float32Array(COLS).fill(NaN);
  let prev = null, travel = 0, drawing = false, leave = 0, demo = 0, back = 0;

  function paint() {
    const w = pad.clientWidth, h = pad.clientHeight, q = Math.min(2, devicePixelRatio || 1);
    if (pad.width != Math.round(w * q) || pad.height != Math.round(h * q)) { pad.width = Math.round(w * q); pad.height = Math.round(h * q); }
    ink.setTransform(q, 0, 0, q, 0, 0); ink.clearRect(0, 0, w, h);
    ink.lineWidth = 5; ink.lineCap = ink.lineJoin = "round"; ink.strokeStyle = "#1a35e0"; ink.beginPath();
    let on = false; for (let i = 0; i < COLS; i++) { const v = cols[i]; if (v !== v) continue; ink[on ? "lineTo" : "moveTo"]((i + .5) / COLS * w, (1 - v) * (h - 16) + 8); on = true; }
    ink.stroke();
    if (!on) { ink.setLineDash([2, 9]); ink.lineWidth = 3; ink.strokeStyle = "#9a9aa6"; ink.beginPath(); for (let i = 0; i <= 60; i++) ink.lineTo(w * (.12 + .76 * i / 60), h - 14 - places[0].f(i / 60) * (h - 30)); ink.stroke(); ink.setLineDash([]); }
  }
  const show = v => { view = v; follow(); };
  function read() { const p = Net.prepare(cols), out = p.line ? Net.run(p.line) : null; Bed.line(cols, out); return { ...p, out }; }
  function stop() { clearTimeout(leave); clearTimeout(back); cancelAnimationFrame(demo); }
  function begin() { stop(); cols.fill(NaN); prev = null; travel = 0; say.textContent = ""; Bed.line(cols, null); show("net"); }
  function clear() { cols.fill(NaN); paint(); say.textContent = ""; show(null); }
  function add(c, v) {                                               // fills every column between the last point and this one
    c = Math.max(0, Math.min(COLS - 1, Math.round(c))); v = Math.max(0, Math.min(1, v));
    const [a, b] = prev || [c, v], n = Math.max(1, Math.abs(c - a));
    for (let i = 0; i <= n; i++) cols[Math.round(a + (c - a) * i / n)] = b + (v - b) * i / n;
    prev = [c, v]; travel += Math.abs(c - a);
  }
  function finish() {
    const { why, out } = read(), loops = travel - cols.filter(v => v === v).length > COLS * .2; paint();   // each column keeps one height, so a line that goes back over itself cannot be read
    const best = out ? out.p.indexOf(Math.max(...out.p)) : 5, sure = out ? out.p[best] : 0;
    if (loops || best == 5 || sure < .7) {
      say.textContent = loops ? "That line doubles back. Draw it once, from side to side." : why == "short" ? "Too short to read. Draw right across the box." : why == "flat" ? "Nearly flat. Draw it taller." : "Not sure what that is. Try one of the five shapes.";
      back = setTimeout(() => show(null), 6000); return;
    }
    const to = places[best];
    say.textContent = `${to.shape[0].toUpperCase() + to.shape.slice(1)}, ${Math.min(99, Math.floor(sure * 100))}% sure. Opening ${to.name}.`;
    leave = setTimeout(() => { jump(to.id); back = setTimeout(clear, 1500); }, 2400);
  }
  const point = e => { const b = pad.getBoundingClientRect(); add((e.clientX - b.left) / b.width * COLS - .5, 1 - (e.clientY - b.top - 8) / (b.height - 16)); };
  pad.addEventListener("pointerdown", e => { if (e.button) return; try { pad.setPointerCapture(e.pointerId); } catch {} drawing = true; begin(); point(e); paint(); });
  pad.addEventListener("pointermove", e => { if (!drawing) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) point(q); read(); paint(); });
  for (const k of ["pointerup", "pointercancel"]) pad.addEventListener(k, () => { if (!drawing) return; drawing = false; finish(); });

  $("go").innerHTML = places.map(p => `<button type="button" id="go-${p.id}" aria-label="${p.name}: draw ${p.shape}"><svg viewBox="0 0 44 22" aria-hidden="true"><polyline points="${Array.from({ length: 45 }, (_, x) => x + "," + (21 - p.f(x / 44) * 20).toFixed(1)).join(" ")}"/></svg>${p.name}</button>`).join("");
  for (const p of places) $("go-" + p.id).addEventListener("click", () => {
    begin(); const t0 = performance.now(), long = calm.matches ? 1 : 800;
    const go = t => { const k = Math.min(1, Math.max(0, (t - t0) / long)); for (let c = Math.round(prev ? prev[0] : 8); c <= 8 + k * 111; c++) add(c, .06 + .88 * p.f((c - 8) / 111)); read(); paint(); if (k < 1) demo = requestAnimationFrame(go); else finish(); };
    demo = requestAnimationFrame(go);
  });
  for (const k of ["wheel", "touchmove"]) addEventListener(k, () => { if (!drawing) clearTimeout(leave); }, { passive: true });   // their own scroll wins

  $("copy").addEventListener("click", async () => {
    const b = $("copy"); try { await navigator.clipboard.writeText($("addr").textContent); b.textContent = "Copied"; } catch { getSelection().selectAllChildren($("addr")); b.textContent = "Selected, now copy it"; }
    setTimeout(() => b.textContent = "Copy email", 2500);
  });

  paint(); layout();
  document.fonts?.ready.then(layout);                                // text boxes change size when the fonts arrive
  new ResizeObserver(layout).observe(document.querySelector("main"));
}
