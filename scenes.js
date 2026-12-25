// Every picture on the page. A scene is only a function: given x, z and time, return a pin height. bed.js does the rest.
//   box   [left, right, back, front, height] in pins, only where the outline cannot be measured from f itself
//   at    where the figure (or the middle of the picture) stands: the next scene spreads out from there
//   f     (x, z, t, p, a): t runs all the time, p is how far through the scene the visitor has scrolled (0 to 1), a is seconds since it began
//   rough how much the pins differ in height by themselves, .5 if left out
//   tags  [text, x, z, align] for real HTML labels lying on flat pins
const Line = { cols: null, net: null, at: 0 };      // the visitor's drawing and the network's answer, set by bed.js

const Scenes = tall => {
  const { sin, abs, floor, exp, max, min, PI } = Math, E = 46;                       // pictures are at most 92 pins wide, so they fit both beds
  const hash = i => { const q = sin(i * 127.1) * 43758.5453; return q - floor(q); };
  const ease = (a, b, v) => { const q = max(0, min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
  const once = f => { const m = new Float32Array(65536).fill(NaN); return (x, z) => { const i = (z + 128) * 256 + x + 128, v = m[i]; return v === v ? v : m[i] = f(x, z); }; };   // still shapes are worked out once
  const unpack = ([w, h, b]) => { const q = atob(b); return { w, h, on: (x, y) => x >= 0 && y >= 0 && x < w && y < h && (q.charCodeAt((y * w + x) >> 3) >> (7 - ((y * w + x) & 7))) & 1 }; };
  const words = Object.fromEntries(Object.entries(WORDS).map(([k, a]) => [k, unpack(a[tall ? 1 : 0])]));
  const word = (k, x, z) => { const q = words[k]; return q.on(x + (q.w >> 1), z + (q.h >> 1)); };
  // the page itself never quite sits still: slow rings travel out through the empty pins
  const swell = (x, z, t) => { const q = sin(Math.hypot(x, z * 1.5) * .11 - t * 1.1) - .62; if (q <= 0) return 0;
    const far = min(1, max(abs(x) - (tall ? 44 : 65), abs(z) - (tall ? 13 : 18)) / 10); return far > 0 ? q * far * (2 + 2.4 * hash(x * 1.7 + z * 91)) : 0; };
  const grain = once((x, z) => hash(x * 3.1 + z * 57));

  /* ---------- Earth ---------- */
  const R = 38, tilt = .37, globe = once((x, z) => { const q = Math.hypot(x, z); return q < R ? Math.sqrt(R * R - q * q) / R : 0; });
  const lat = once((x, z) => Math.asin(-z / R * Math.cos(tilt) + globe(x, z) * sin(tilt)) * 57.2958), lon = once((x, z) => Math.atan2(x / R, globe(x, z) * Math.cos(tilt) + z / R * sin(tilt)) * 57.2958);
  const himalaya = once((x, z) => mountains(x, z, [[-11, -15, 12, 11], [-3, -14, 17, 12], [6, -11, 15, 12], [15, -8, 12, 11], [-7, -22, 11, 10], [3, -20, 13, 11], [12, -17, 11, 10]]));

  /* ---------- childhood and school ---------- */
  const range = once((x, z) => mountains(x, z, [[-25, -20, 25, 23], [-4, -31, 37, 29], [22, -23, 30, 24], [34, -8, 14, 13], [-36, -6, 12, 12]]));
  const chalk = once((x, z) => { const Z = z + 27, on = (...q) => stroke(x, Z, ...q, 1.5);
    return on(-37, -9, -25, -9) || on(-31, -15, -31, -3)                                                      // +
      || on(-15, -15, -4, -4) || on(-4, -15, -15, -4)                                                         // x
      || on(7, -12, 18, -12) || on(7, -6, 18, -6)                                                             // =
      || abs(Math.hypot(x - 32, Z + 9) - 6) < 1.5                                                             // circle
      || on(-37, 15, -24, 15) || on(-37, 15, -30.5, 4) || on(-24, 15, -30.5, 4)                               // triangle
      || on(-14, 4, -4, 4) || on(-14, 15, -4, 15) || on(-14, 4, -14, 15) || on(-4, 4, -4, 15)                 // square
      || on(7, 15, 38, 15) || on(7, 9, 26, 9) ? 1 : 0; });
  const board = (x, z) => { const dx = abs(x) - 45, dz = abs(z + 27) - 23; return dx > 0 || dz > 0 ? 0 : dx > -2 || dz > -2 ? 9 : 3 + chalk(x, z) * 5.5; };

  /* ---------- light ---------- */
  // Rhodamine 6G peak positions in cm-1 (PMC6266845, table 1). Heights and widths are illustrative.
  const peaks = [[612, .85], [772, .6], [1127, .25], [1187, .5], [1275, .2], [1312, .7], [1363, 1], [1449, .16], [1509, .92], [1575, .4], [1651, .8]];
  const spectrum = Array.from({ length: 200 }, (_, i) => { const c = 540 + i / 199 * 1180; return peaks.reduce((a, [p, k]) => a + k / (1 + ((c - p) / 11) ** 2), .02); });
  const rows = (x, d, n, e, t, wide = 1) => { const q = (x + e) / (2 * e); if (q < 0 || q >= 1 || d < 0 || d >= n * 4 || (d & 3) == 3 || abs(q - .5) * 2 > wide) return 0;
    const row = d >> 2, scan = exp(-(((q - (t * .22 % 1.3) + .1) * 45) ** 2));
    return .35 + spectrum[floor(q * 200)] * (.35 + .65 * row / (n - 1)) * (.9 + .1 * sin(t * 2 + row)) * 13 + hash(x * 7 + row * 131) * .5 + scan * 2.6; };

  /* ---------- the three projects ---------- */
  const code = (x, z, t) => { const e = tall ? 36 : 42; if (word("OPEN", x + e, z) || word("CLOSE", x - e, z)) return 6;
    const d = z + 22; if (d < 0 || d >= 45 || d % 5 > 2) return 0;
    const row = floor(d / 5), pad = [0, 5, 5, 10, 10, 10, 5, 5, 0][row] * (tall ? .7 : 1), len = [38, 52, 30, 46, 34, 42, 26, 48, 20][row] * (tall ? .84 : 1), L = tall ? -26 : -31;
    if (x < L + pad || x >= L + pad + len || hash(row * 40 + floor((x - L) / 6)) < .16 && (x - L) % 6 == 0) return 0;
    const at = t * 1.6 % 13, bad = row == 3 || row == 7;                          // two lines stand out until the review reaches them
    return (bad && at < row + .8 ? 9 + sin(t * 9 + x) * .8 : 2.6) + 3.5 * exp(-(((at - row) * 1.8) ** 2)); };
  const sheet = (x, z, t) => { if (abs(x) > 24 || abs(z) > 32) return 0;
    if ((x + 14) ** 2 + (z + 22) ** 2 < 42) return 8.5;
    const row = floor((z + 29) / 4); if ((z + 29) % 4 >= 2 || z <= -30 || z >= 29) return 3.4;
    const go = t * 3.2 % 22, pass = floor(t * 3.2 / 22) + (go > row ? 1 : 0), L = row < 4 ? -3 : -19, len = (row < 4 ? 11 : 22) + hash(row * 17 + pass * 5) * (row < 4 ? 11 : 16);
    return x >= L && x < L + len ? 5.3 + 6 * exp(-((go - row) ** 2)) : 3.4; };
  const quiz = (x, z, t, k = 1) => { const q = Math.hypot(x, z) / k, s = (Math.atan2(x, -z) / (2 * PI) + 1) % 1 * 24, left = 24 - floor(t * 2) % 25;   // one lap is a short quiz
    if (q > 19 && q < 29) return floor(s) < left ? (floor(s) == left - 1 ? 11 : 8) : 2.5;
    return q < 14 && (stroke(x / k, z / k, -8, 0, -2, 6, 2.3) || stroke(x / k, z / k, -2, 6, 9, -7, 2.3)) ? 6 + 2 * sin(t * 2) : 0; };
  // small versions of the same three, to stand around the figure
  const brace = once((x, z) => { const X = abs(x), k = (...q) => stroke(X, abs(z), ...q, 1.7); return k(10.5, 13, 13, 12) || k(13, 12, 14, 9) || k(14, 9, 14, 3.5) || k(14, 3.5, 17, 0) ? 1 : 0; });
  const smallCode = (x, z, t) => { if (abs(x) > 19 || abs(z) > 15) return 0; if (brace(x, z)) return 7; const d = z + 10; if (abs(x) > 10 || d < 0 || d > 20 || d % 5 > 1.5) return 0;
    const row = floor(d / 5), a = -9 + [0, 4, 4, 0][row], b = a + [15, 13, 9, 12][row]; return x >= a && x < b ? 4 + 4 * exp(-(((t * 1.5 % 7 - row) * 1.6) ** 2)) : 0; };
  const smallSheet = (x, z, t) => { if (abs(x) > 13 || abs(z) > 17) return 0; if ((x + 7) ** 2 + (z + 11) ** 2 < 14) return 10;
    const d = z + 14; if (d < 0 || z > 14 || d % 4 > 1.5) return 4.5; const row = floor(d / 4), go = t * 2.4 % 11, pass = floor(t * 2.4 / 11) + (go > row ? 1 : 0), a = row < 2 ? 0 : -10, len = (row < 2 ? 6 : 11) + hash(row * 17 + pass * 5) * (row < 2 ? 4 : 9);
    return x >= a && x < a + len ? 7 + 4 * exp(-((go - row) ** 2)) : 4.5; };

  const waveHand = t => 1.7 * sin(t * 4.2), ai = { c: [-31, 0], s: [31, 0], q: [0, -34] };
  return {
    name: { at: [0, 0], box: tall ? [-44, 44, -17, 17, 10] : [-63, 63, -16, 16, 10], pitch: 60, f: (x, z, t) => word("SAMEER", x, z) ? 8 + 1.6 * sin(x * .075 + z * .05 - t * 1.4) + 1.5 * grain(x, z) : swell(x, z, t) },

    earth: { at: [0, 0], near: [-25, 25, -33, 6, 22], pitch: 66, low: 44, rough: .18, shift: -.04, f(x, z, t, p, a) {
      const y = globe(x, z), up = ease(.66, .96, p); if (!y) return 0;
      const turn = max(1 - (1 - min(1, a / 5)) ** 3, ease(0, .5, p)), mid = 77 - 150 * (1 - turn) + 3 * sin(t * .5) * turn;
      const land = LAND(lon(x, z) + mid, lat(x, z));
      return .4 + y * R * .16 + (land ? 7.5 + grain(x, z) * .5 : 0) + himalaya(x, z) * up; } },

    child: { at: [2, 32], pitch: 54, shift: .02, f(x, z, t) {
      const g = figure(x - 2, z - 42, 28, { child: 1, wave: waveHand(t) }); if (g) return max(0, g) && g + .5 * sin(t * 2);
      const h = range(x, z); return h ? h + .8 * sin(x * .16 + z * .1 - t * 1.3) * min(1, h / 5) : 0; } },

    school: { at: [2, 34], pitch: 58, shift: .06, f(x, z, t, p, a) {
      const go = ease(.2, 3.6, a), walking = a > .2 && a < 3.6, step = walking ? sin(a * 6.4) : .12 * sin(t * 1.5);
      const g = figure(x - 2 - 20 * go, z - 45, 32, { child: 1, bag: 1, step }); if (g) return max(0, g);
      const h = board(x, z); return h > 5 ? h + 1.5 * exp(-(((x + 60 - t * 26 % 170) / 9) ** 2)) : h; } },

    university: { at: [0, 36], pitch: 55, rough: .25, f(x, z, t, p, a) {
      const g = figure(x, z - 47, 42, { cap: 1, step: .1 * sin(t * 1.3) }); if (g) return max(0, g);
      return rows(x, z + 51, 12, E, t, .6 + .4 * ease(0, 1.2, a)); } },

    ai: { at: [0, 20], pitch: 58, shift: .02, spots: [[...ai.c, 20, 17.5], [...ai.s, 16, 18], [...ai.q, 16, 15]], f(x, z, t) {
      const g = figure(x, z - 46, 50, { step: .1 * sin(t * 1.3) }); if (g) return max(0, g);
      return smallCode(x - ai.c[0], z - ai.c[1], t) || smallSheet(x - ai.s[0], z - ai.s[1], t) || quiz(x - ai.q[0], z - ai.q[1], t, .5) * .65; } },

    today: { at: [0, 30], pitch: 62, shift: .02, f(x, z, t) { const g = figure(x, z - 31, 62, { wave: waveHand(t) }); return max(0, g) && g + .5 * sin(z * .12 - t * 1.8); } },

    net: { at: [0, 34], rough: 0, box: [-E, E + (tall ? 0 : 14), -44, 40, 10], pitch: 54,
      tags: [...(tall ? [] : [["Your line", E + 3, 35, "l"], ["8 filters", E + 3, 15, "l"], ["12 filters", E + 3, -11, "l"], ["Answers", E + 3, -40, "l"]]), ...["Research", "Code", "Resume", "Tests", "Contact"].map((k, i) => [k, ((i + .5) / 5 * 2 - 1) * E, -28.5, "c"])],
      f(x, zz, t) {
        const z = zz - 8, q = (x + E + .5) / (2 * E + 1), { cols, net } = Line; if (q < 0 || q >= 1) return 0;
        if (z >= 24 && z < 31) { const c = cols && cols[floor(q * cols.length)]; return c === c && c != null ? 1.2 + c * 10 : 0; }
        if (!net) return 0;
        const seen = (t - Line.at) * 70 - (24 - z); if (seen < 0) return 0;          // the signal travels back through the bed
        if (z >= -5 && z < 19) { const k = 18 - z, c = floor(k / 3); return k % 3 == 2 ? 0 : net.a1[floor(q * 32) * 8 + c] / net.max1 * 7; }
        if (z >= -31 && z < -7) { const k = -8 - z, c = k >> 1; return k & 1 ? 0 : net.a2[floor(q * 16) * 12 + c] / net.max2 * 8; }
        if (z >= -52 && z < -44) { const c = floor(q * 5), g = q * 5 - c; return g < .08 || g > .92 ? 0 : 1 + net.p[c] * 8.5; }
        return 0; } },

    /* ---------- one calm relief for each section of the work ---------- */
    code: { at: [0, 0], pitch: 58, yaw: .2, shift: -.12, f: code },
    resume: { at: [0, 0], pitch: 52, yaw: -.34, shift: .16, f: sheet },
    tests: { at: [0, 0], pitch: 50, yaw: .3, shift: .3, f: (x, z, t) => quiz(x, z, t) },
    research: { at: [0, 0], pitch: 40, yaw: -.3, f: (x, z, t) => rows(x, z + 32, 16, E, t) },
    experience: { at: [0, 0], pitch: 50, yaw: -.16, shift: .05,
      tags: [["Research", tall ? -39 : -52, -7.5, "l"], ["Innodata", tall ? 13 : 18, 1, "r"], ["Drytis", tall ? 13 : 18, 19, "r"]],
      f(x, z, t) {
        const u = tall ? 3 : 4, m = (x + 13 * u) / u; if (m < 0 || m >= 26) return 0;                    // 26 months, August 2024 to September 2026
        const g = floor(m), wave = .7 * sin(g * .7 - t * 2), gap = (x + 13 * u) % u == 0 ? -1.2 : 0;
        if (abs(z + 18) < 5) return g < 18 ? 5 + wave + gap : 0;                                         // research, Aug 2024 to Jan 2026
        if (abs(z) < 5) return g >= 18 && g < 24 ? 8 + wave + gap : 0;                                   // Innodata, Feb to Jul 2026
        if (abs(z - 18) < 5) return g >= 18 ? 11 + wave + gap : 0;                                       // Drytis, Feb to Sep 2026
        return abs(z - 28) < 1 && (x + 13 * u) % u == 0 ? 1.5 : 0; } },
    help: { at: [0, 0], pitch: 54, yaw: .16, shift: -.05, f(x, z, t) {          // an answer, being checked
      const dx = max(0, abs(x) - 27), dz = max(0, abs(z + 5) - 13), q = Math.hypot(dx, dz) - 8, tail = z > 14 && z < 27 && x > -24 && x < -24 + (27 - z) * 1.1;
      if (q > 0 && !tail) return 0; if (tail || q > -2.5) return 7;
      if (stroke(x, z + 5, 9, 1, 15, 7, 2) || stroke(x, z + 5, 15, 7, 27, -8, 2)) return 9 + 1.5 * sin(t * 2);
      const d = z + 15; return d >= 0 && d < 21 && d % 6 < 2.5 && x > -28 && x < -28 + [27, 31, 22, 28][floor(d / 6)] ? 5 + sin(x * .2 - t * 2.4) : 2.6; } },
    skills: { at: [0, 0], pitch: 56, yaw: -.18, shift: .1, f(x, z, t) {          // </> , plainly
      if (stroke(x, z, -16, -15, -36, 0, 3.6) || stroke(x, z, -36, 0, -16, 15, 3.6)) return 8 + sin(z * .15 - t * 1.6);
      if (stroke(x, z, 7, -17, -7, 17, 3.2)) return 8 + sin(z * .15 - t * 1.6);
      if (stroke(x, z, 16, -15, 36, 0, 3.6) || stroke(x, z, 36, 0, 16, 15, 3.6)) return 8 + sin(z * .15 - t * 1.6);
      return 0; } },
    contact: { at: [0, 0], pitch: 56, yaw: .12, f: (x, z, t) => word(["HELLO", "NAMASTE", "SALAM"][floor(t / 3) % 3], x, z) ? 8 + .6 * sin(x * .1 - t * 2) + grain(x, z) : 0 }
  };
};
