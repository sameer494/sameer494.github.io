// A real 1D-CNN: 64 inputs, 8 filters, 12 filters, 6 answers. Weights are in data.js (NET).
const Net = (() => {
  const [w1, b1, w2, b2, w3, b3] = NET;
  // strided 1D convolution with ReLU, laid out as [position * channels + channel]
  function conv(x, len, cin, w, b, k, cout, padLeft) {
    const n = len / 2, out = new Float32Array(n * cout);
    for (let i = 0; i < n; i++) for (let c = 0; c < cout; c++) {
      let s = b[c];
      for (let j = 0; j < k; j++) {
        const p = i * 2 + j - padLeft;
        if (p >= 0 && p < len) for (let d = 0; d < cin; d++) s += x[p * cin + d] * w[(j * cin + d) * cout + c];
      }
      out[i * cout + c] = s > 0 ? s : 0;
    }
    return out;
  }
  function run(line) {
    const a1 = conv(line, 64, 1, w1, b1, 7, 8, 2);
    const a2 = conv(a1, 32, 8, w2, b2, 5, 12, 1);
    const z = Array.from(b3, (b, c) => { let s = b; for (let i = 0; i < 192; i++) s += a2[i] * w3[i * 6 + c]; return s; });
    const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), t = e.reduce((p, q) => p + q);
    return { line, a1, a2, p: e.map(v => v / t), max1: Math.max(...a1, 1e-6), max2: Math.max(...a2, 1e-6) };
  }
  // Turns a drawn row of heights (NaN where nothing was drawn) into the 64 values the network expects.
  function prepare(cols) {
    let a = cols.findIndex(v => v === v), b = cols.length - 1;
    while (b > a && cols[b] !== cols[b]) b--;
    if (a < 0 || (b - a) < cols.length * .2) return { why: "short" };
    const line = new Float32Array(64); let lo = 9, hi = -9;
    for (let i = 0; i < 64; i++) {
      const p = a + (b - a) * i / 63, q = Math.floor(p), v = cols[q] + ((cols[Math.min(q + 1, b)]) - cols[q]) * (p - q);
      line[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
    if (hi - lo < .15) return { why: "flat" };
    for (let i = 0; i < 64; i++) line[i] = (line[i] - lo) / (hi - lo);
    return { line };
  }
  return { run, prepare };
})();
