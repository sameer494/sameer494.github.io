// What stands on the glass plates. Painted once on ordinary canvases, then handed to the 3D world as textures.
const Plates = (() => {
  const W = 1100, H = 1100,   // the lowest part stays empty, it stands in the snow
     sans = (s, w = 500) => `${w} ${s}px Schibsted, system-ui, sans-serif`, serif = (s, w = 500) => `${w} ${s}px Spectral, Georgia, serif`, mono = s => `500 ${s}px ui-monospace, Consolas, Menlo, monospace`;
  function sheet(draw) { const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d"); x.fillStyle = "rgba(9,18,26,.62)"; x.fillRect(0, 0, W, H); x.textBaseline = "alphabetic"; draw(x); return c; }
  function wrap(x, text, left, y, width, line) { let row = ""; for (const w of text.split(" ")) { if (x.measureText(row + w).width > width && row) { x.fillText(row.trim(), left, y); y += line; row = ""; } row += w + " "; } x.fillText(row.trim(), left, y); return y + line; }
  const ice = "#e9f6ff", dim = "#9fb9c9", warm = "#ffb27a", red = "#ff8f7a", mint = "#9af0cf";
  return {
    code: () => sheet(x => {
      x.font = sans(30, 600); x.fillStyle = dim; x.fillText("orders.py", 66, 84);
      const rows = [["def find_orders(db, name):", 0], ["query = \"SELECT * FROM orders", 1], ["         WHERE name = '\" + name + \"'\"", 1, red], ["rows = db.execute(query)", 1], ["total = 0", 1], ["for row in rows:", 1], ["total += row[3] * 1.18", 2, warm], ["return rows, total", 1]];
      rows.forEach(([t, i, hot], n) => { const y = 160 + n * 53; if (hot) { x.fillStyle = hot + "2e"; x.fillRect(48, y - 38, W - 96, 52); x.fillStyle = hot; x.fillRect(48, y - 38, 6, 52); } x.font = mono(33); x.fillStyle = hot || ice; x.fillText(t, 76 + i * 44, y); });
      const say = (y, c, a, b) => { x.font = sans(33, 700); x.fillStyle = c; x.fillText(a, 66, y); const w = x.measureText(a).width; x.font = sans(33); x.fillStyle = ice; wrap(x, b, 66 + 190, y, W - 330, 44); }; say(652, red, "High", "Input goes straight into the query. Pass it as a parameter."); say(772, warm, "Low", "1.18 has no name. Make it a constant so readers know what it is.");
      x.font = sans(26); x.fillStyle = dim; x.fillText("Example review", 66, 888);
    }),
    resume: () => sheet(x => {
      x.fillStyle = "rgba(233,246,255,.10)"; x.fillRect(60, 60, W - 120, 740); x.fillStyle = ice; x.font = serif(52); x.fillText("Resume", 104, 146); x.font = sans(30, 600); x.fillStyle = warm; x.fillText("Chosen role: data analyst", 104, 200);
      const pair = (y, a, b, keys) => { x.font = sans(31); x.fillStyle = dim; x.fillText(a, 104, y); const w = x.measureText(a).width; x.fillRect(104, y - 11, w, 2.5); let q = 104; x.font = sans(36, 600); y += 56; for (const word of b.split(" ")) { const k = keys.includes(word.replace(/[.,]/g, "")), ww = x.measureText(word + " ").width; if (q + ww > W - 100) { q = 104; y += 50; } if (k) { x.fillStyle = mint + "33"; x.fillRect(q - 5, y - 35, ww - 1, 46); } x.fillStyle = k ? mint : ice; x.fillText(word, q, y); q += ww; } };
      pair(290, "Made reports every week.", "Built weekly sales reports in SQL and Excel.", ["SQL", "Excel", "reports"]); pair(450, "Good with numbers and charts.", "Turned raw data into dashboards for the sales team.", ["data", "dashboards"]);
      x.font = sans(31); x.fillStyle = dim; x.fillText("Helped the team with tools.", 104, 660); x.fillRect(104, 649, x.measureText("Helped the team with tools.").width, 2.5); x.font = sans(36, 600); x.fillStyle = ice; x.fillText("Automated daily exports with", 104, 716); x.fillStyle = mint; x.fillText("Pyth", 104 + x.measureText("Automated daily exports with ").width, 716); x.fillStyle = warm; x.fillRect(104 + x.measureText("Automated daily exports with Pyth").width + 6, 684, 4, 40);
      x.font = sans(26); x.fillStyle = dim; x.fillText("Example rewrite, as the model writes it", 66, 868);
    }),
    tests: () => sheet(x => {
      x.font = sans(30, 600); x.fillStyle = dim; x.fillText("Question 3 of 10", 66, 100); x.lineWidth = 15; x.lineCap = "round"; x.strokeStyle = "rgba(233,246,255,.18)"; x.beginPath(); x.arc(940, 150, 78, 0, 7); x.stroke(); x.strokeStyle = warm; x.beginPath(); x.arc(940, 150, 78, -Math.PI / 2, Math.PI * .92); x.stroke(); x.font = sans(48, 700); x.fillStyle = ice; x.textAlign = "center"; x.fillText("0:24", 940, 167); x.textAlign = "left";
      x.font = serif(56); x.fillStyle = ice; wrap(x, "Which search halves the list at every step?", 66, 222, 740, 66);
      ["Linear search", "Binary search", "Bubble sort", "Breadth-first search"].forEach((t, i) => { const y = 390 + i * 112, on = i == 1; x.lineWidth = 2.5; x.strokeStyle = on ? mint : "rgba(233,246,255,.35)"; x.fillStyle = on ? mint + "2b" : "rgba(233,246,255,.05)"; x.beginPath(); x.roundRect(66, y, W - 132, 90, 10); x.fill(); x.stroke(); x.beginPath(); x.arc(118, y + 45, 15, 0, 7); x.stroke(); if (on) { x.fillStyle = mint; x.beginPath(); x.arc(118, y + 45, 8, 0, 7); x.fill(); } x.font = sans(37, on ? 680 : 500); x.fillStyle = on ? mint : ice; x.fillText(t, 164, y + 58); });
      x.font = sans(26); x.fillStyle = dim; x.fillText("Example question", 66, 888);
    }),
    paper1: () => paper("Machine Learning-Assisted SERS for Industrial Pollutant Rhodamine 6G Detection", "Taylor & Francis, CRC Press", "August 2026", "10.1201/9781042003679-46"),
    paper2: () => paper("Multi-Task Deep Learning for Automated Detection and Quantification of Sugar Mixtures in Raman Spectroscopy-Based Food Authentication", "IEEE ACROSET 2026", "September 2026", "10.1109/ACROSET70960.2026.11742433")
  };
  function paper(title, where, when, doi) { return sheet(x => { const long = title.length > 100, s = long ? 68 : 76; x.font = serif(s); x.fillStyle = ice; let y = wrap(x, title, 76, 150, W - 140, s * 1.13); x.font = sans(46, 640); x.fillStyle = mint; x.fillText("Sameer Ahmed", 76, y + 22); x.font = sans(38); x.fillStyle = ice; x.fillText("First author", 76, y + 74); x.fillStyle = "rgba(233,246,255,.35)"; x.fillRect(76, 768, W - 152, 2); x.font = sans(40, 640); x.fillStyle = ice; x.fillText(where, 76, 834); x.textAlign = "right"; x.fillText(when, W - 76, 834); x.textAlign = "left"; x.font = sans(36); x.fillStyle = dim; x.fillText("doi.org/" + doi, 76, 892); }); }
})();
