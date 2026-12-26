// Small canvas drawing helpers shared by the two share pictures (postcard + Pick the Route).
// Pure canvas, no dependencies. Everything is deterministic (seeded) so a picture never "jitters" between renders.

export function seeded(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

export function rrPath(p, x, y, w, h, r) {
  p.moveTo(x + r, y); p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r); p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.closePath();
}

// A rectangle with a rough, torn-paper edge.
export function tornPath(x, y, w, h, amp = 4, seed = 3, step = 22) {
  const rnd = seeded(seed), p = new Path2D(); const j = () => (rnd() - 0.5) * 2 * amp;
  p.moveTo(x + j(), y + j());
  for (let px = x + step; px < x + w; px += step) p.lineTo(px, y + j());
  p.lineTo(x + w + j(), y + j());
  for (let py = y + step; py < y + h; py += step) p.lineTo(x + w + j(), py);
  p.lineTo(x + w + j(), y + h + j());
  for (let px = x + w - step; px > x; px -= step) p.lineTo(px, y + h + j());
  p.lineTo(x + j(), y + h + j());
  for (let py = y + h - step; py > y; py -= step) p.lineTo(x + j(), py);
  p.closePath(); return p;
}

// Rectangle with a perforated (postage stamp) edge: a Path2D to fill with "evenodd".
export function perforatedPath(x, y, w, h, r = 6, gap = 17) {
  const p = new Path2D(); p.rect(x, y, w, h);
  const nx = Math.round(w / gap), ny = Math.round(h / gap);
  for (let i = 0; i <= nx; i++) { const cx = x + (w * i) / nx; for (const cy of [y, y + h]) { p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, Math.PI * 2); } }
  for (let j = 0; j <= ny; j++) { const cy = y + (h * j) / ny; for (const cx of [x, x + w]) { p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, Math.PI * 2); } }
  return p;
}

// Aged paper: warm gradient, grain, stains and a few creases inside the current clip.
export function agedPaper(ctx, x, y, w, h, seed = 11, tone = ["#f3e6c8", "#ecd9b0"]) {
  const rnd = seeded(seed);
  const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, tone[0]); g.addColorStop(1, tone[1]);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 7; i++) { // stains
    const cx = x + rnd() * w, cy = y + rnd() * h, r = 80 + rnd() * 220;
    const s = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); s.addColorStop(0, `rgba(150,105,50,${0.05 + rnd() * 0.07})`); s.addColorStop(1, "rgba(150,105,50,0)");
    ctx.fillStyle = s; ctx.fillRect(x, y, w, h);
  }
  const e = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.35, x + w / 2, y + h / 2, Math.max(w, h) * 0.72);
  e.addColorStop(0, "rgba(120,80,30,0)"); e.addColorStop(1, "rgba(120,80,30,.26)"); ctx.fillStyle = e; ctx.fillRect(x, y, w, h);
  const area = w * h;
  for (let i = 0; i < area / 380; i++) { ctx.fillStyle = rnd() > 0.5 ? "rgba(110,80,40,.07)" : "rgba(255,255,255,.30)"; ctx.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) { // creases
    const sx = x + rnd() * w, sy = y + rnd() * h; ctx.strokeStyle = `rgba(110,75,35,${0.10 + rnd() * 0.08})`; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.bezierCurveTo(sx + 60 + rnd() * 120, sy + 30 - rnd() * 60, sx + 120 + rnd() * 160, sy - 30 + rnd() * 60, sx + 200 + rnd() * 200, sy + (rnd() - 0.5) * 120); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.translate(1.5, 1.5); ctx.stroke(); ctx.translate(-1.5, -1.5);
  }
}

export function airmailTile(c1 = "#2f4f80", c2 = "#b23a30", cream = "#efe0bd") {
  const t = document.createElement("canvas"); t.width = 80; t.height = 80; const c = t.getContext("2d");
  c.fillStyle = cream; c.fillRect(0, 0, 80, 80);
  const bands = [[c1, 0], [c2, 40]];
  for (const [col, off] of bands) {
    c.fillStyle = col;
    for (const k of [0, 80]) { c.beginPath(); c.moveTo(off + k, 0); c.lineTo(off + k + 20, 0); c.lineTo(off + k + 20 - 80, 80); c.lineTo(off + k - 80, 80); c.closePath(); c.fill(); }
    c.beginPath(); c.moveTo(off + 80, 0); c.lineTo(off + 100, 0); c.lineTo(off + 20, 80); c.lineTo(off, 80); c.closePath(); c.fill();
  }
  return t;
}

export function drawPinIcon(ctx, cx, cy, r, col, hole) {
  ctx.save(); ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.quadraticCurveTo(cx + r, cy + r * 1.1, cx, cy + r * 2.05); ctx.quadraticCurveTo(cx - r, cy + r * 1.1, cx - r, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(cx, cy, r * 0.4, 0, 7); ctx.fill(); ctx.restore();
}
export function drawNoteIcon(ctx, x, y, s, col) { // ♫ — x,y = top-left of an s×s box
  ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; ctx.lineCap = "round";
  const u = s / 10;
  ctx.beginPath(); ctx.ellipse(x + 2.6 * u, y + 8 * u, 2.3 * u, 1.7 * u, -0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 7.6 * u, y + 6.6 * u, 2.3 * u, 1.7 * u, -0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 4.6 * u, y + 7.7 * u); ctx.lineTo(x + 4.6 * u, y + 1.6 * u); ctx.lineTo(x + 9.6 * u, y + 0.4 * u); ctx.lineTo(x + 9.6 * u, y + 6.3 * u); ctx.stroke();
  ctx.restore();
}
export function drawPersonIcon(ctx, x, y, s, col) {
  ctx.save(); ctx.fillStyle = col; const u = s / 10;
  ctx.beginPath(); ctx.arc(x + 5 * u, y + 3 * u, 2.5 * u, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 0.6 * u, y + 10 * u); ctx.quadraticCurveTo(x + 0.6 * u, y + 5.6 * u, x + 5 * u, y + 5.6 * u); ctx.quadraticCurveTo(x + 9.4 * u, y + 5.6 * u, x + 9.4 * u, y + 10 * u); ctx.closePath(); ctx.fill();
  ctx.restore();
}
export function drawVanIcon(ctx, x, y, size, col, lw = 1.7) { // same outline as the app's Home tab icon (24x24)
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const d of ["M6 4.2h9.5", "M7.8 4.2v1.8M13.7 4.2v1.8", "M3 17.4V8.6A2.6 2.6 0 0 1 5.6 6h9.5a2.6 2.6 0 0 1 2.1 1.1l2.7 3.7a2.6 2.6 0 0 1 .5 1.5v5.1", "M3 17.4h1.6M8.6 17.4h6.8M19.4 17.4h1.5", "M3 12.2h16.9M9.9 6v6.2M14.7 6v6.2"]) ctx.stroke(new Path2D(d));
  for (const cx of [6.6, 17.4]) { ctx.beginPath(); ctx.arc(cx, 17.4, 2, 0, 7); ctx.stroke(); }
  ctx.restore();
}

export const capsGr = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u0344]/g, "").toUpperCase();
export const setLS = (ctx, v) => { if ("letterSpacing" in ctx) ctx.letterSpacing = v; };

// A brush-like underline stroke (tapered ends), from (x1,y) to (x2,y).
export function brushStroke(ctx, x1, x2, y, th, col, bend = 6) {
  ctx.save(); ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(x1, y + bend * 0.2);
  ctx.quadraticCurveTo((x1 + x2) / 2, y - bend, x2, y - bend * 0.2);
  ctx.quadraticCurveTo((x1 + x2) / 2 + 10, y - bend + th, x1 + 8, y + th * 0.9);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

// Reads back a patch of the finished drawing (in the ctx's current coordinates) to prove that a late, heavy part of the
// picture really got painted: some phones silently drop drawing commands when graphics memory runs short.
// Returns { dark, light } = number of dark pixels, mean brightness (0-255).
export function probe(ctx, x, y, w, h) {
  try {
    const m = ctx.getTransform();
    const d = ctx.getImageData(Math.max(0, Math.round(m.e + x)), Math.max(0, Math.round(m.f + y)), Math.max(1, w), Math.max(1, h)).data;
    let dark = 0, sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += l; n++; if (l < 90) dark++; }
    return { dark, light: n ? sum / n : 0 };
  } catch (e) { return null; }
}
