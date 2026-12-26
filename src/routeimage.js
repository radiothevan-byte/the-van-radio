// Renders a "Pick the Route" entry to a PNG for sharing (Stories / WhatsApp status / Feed).
// Its own look, deliberately NOT a postcard: the app's dark night-drive palette, a road leading to a
// road-sign style destination, a "now playing" vinyl card for the song and the message told like a
// radio dedication. Same 9:16 frame as the postcard picture, content kept inside the centre 4:5 band.
// Pure canvas. Resolves to a Blob, or null on any drawing problem (callers fall back to the link share).
import { W, H, BAND_TOP, SANS, HEAD, rr, wrap, fit, loadImage } from "./postcardimage.js";
import { LOGO_NOBG_B64 } from "./brandlogo.js";

const BG = "#0a0d0b", CYAN = "#39ACD0", CYAN_D = "#2C86A6", YELLOW = "#ffd23f", SAND = "#f8d392", SURFACE = "#121c1f";
const caps = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u0344]/g, "").toUpperCase();
const ls = (ctx, v) => { if ("letterSpacing" in ctx) ctx.letterSpacing = v; };

function drawVan(ctx, x, y, size, col, lw = 1.7) { // same outline as the app's Home tab icon (24x24)
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const d of ["M6 4.2h9.5", "M7.8 4.2v1.8M13.7 4.2v1.8", "M3 17.4V8.6A2.6 2.6 0 0 1 5.6 6h9.5a2.6 2.6 0 0 1 2.1 1.1l2.7 3.7a2.6 2.6 0 0 1 .5 1.5v5.1", "M3 17.4h1.6M8.6 17.4h6.8M19.4 17.4h1.5", "M3 12.2h16.9M9.9 6v6.2M14.7 6v6.2"]) ctx.stroke(new Path2D(d));
  for (const cx of [6.6, 17.4]) { ctx.beginPath(); ctx.arc(cx, 17.4, 2, 0, 7); ctx.stroke(); }
  ctx.restore();
}

function drawPin(ctx, cx, cy, r, col, hole) {
  ctx.save(); ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.quadraticCurveTo(cx + r, cy + r * 1.1, cx, cy + r * 2.05); ctx.quadraticCurveTo(cx - r, cy + r * 1.1, cx - r, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(cx, cy, r * 0.4, 0, 7); ctx.fill(); ctx.restore();
}

function vinyl(ctx, cx, cy, R) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#050606"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.4;
  for (let r = R * 0.42; r < R - 5; r += 6.5) { ctx.strokeStyle = `rgba(255,255,255,${0.05 + ((r * 13) % 5) / 90})`; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); }
  // light sweep
  const g = ctx.createConicGradient ? ctx.createConicGradient(-0.6, cx, cy) : null;
  if (g) { g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.06, "rgba(255,255,255,.16)"); g.addColorStop(0.14, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(0.56, "rgba(255,255,255,.12)"); g.addColorStop(0.64, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, 7); ctx.fill(); }
  // label
  ctx.fillStyle = SAND; ctx.beginPath(); ctx.arc(cx, cy, R * 0.36, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(42,38,32,.35)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * 0.3, 0, 7); ctx.stroke();
  drawVan(ctx, cx - R * 0.2, cy - R * 0.2, R * 0.4, "#2a2620", 1.9);
  ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(cx, cy + R * 0.01, 5, 0, 7); ctx.fill();
  ctx.restore();
}

export async function renderRouteImage(entry, labels) {
  try {
    if (typeof document === "undefined") return null;
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load("700 40px Poppins"), document.fonts.load("800 40px Poppins"), document.fonts.load("500 34px Inter"), document.fonts.load("italic 500 34px Inter"), document.fonts.load("700 34px Inter")]); } catch (e) { /* system fonts */ }
    }
    const logo = await loadImage(LOGO_NOBG_B64);
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";

    // ---- night backdrop: deep black-green with cyan glows and faint map roads ----
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    for (const [gx, gy, gr, ga] of [[W * 0.85, 330, 760, 0.30], [W * 0.05, 1500, 820, 0.20]]) {
      const g = ctx.createRadialGradient(gx, gy, 20, gx, gy, gr); g.addColorStop(0, `rgba(57,172,208,${ga})`); g.addColorStop(1, "rgba(57,172,208,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.save(); ctx.strokeStyle = "rgba(57,172,208,.10)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (const d of ["M-40 420 C 260 300 380 700 700 560 S 1000 300 1140 380", "M-40 1180 C 220 1020 420 1400 760 1240 S 1040 1040 1140 1100", "M240 -40 C 330 280 150 560 330 900 S 560 1500 480 1980", "M860 -40 C 800 340 1010 640 900 1000 S 760 1560 900 1980"]) ctx.stroke(new Path2D(d));
    ctx.setLineDash([2, 22]); ctx.strokeStyle = "rgba(57,172,208,.16)"; ctx.lineWidth = 5; ctx.stroke(new Path2D("M-40 780 C 300 700 520 1000 1140 820")); ctx.restore();

    ctx.translate(0, BAND_TOP); // everything below is laid out for a 1080x1350 band
    const X0 = 56, XW = W - 112;

    // ---- header: logo badge + kicker ----
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
    ctx.fillStyle = SAND; rr(ctx, X0, 40, 270, 112, 20); ctx.fill(); ctx.restore();
    if (logo) { const lh = 86, lw = lh * logo.naturalWidth / logo.naturalHeight; ctx.drawImage(logo, X0 + (270 - lw) / 2, 40 + (112 - lh) / 2, lw, lh); }
    ctx.fillStyle = CYAN; ctx.font = `800 40px ${HEAD}`; ls(ctx, "5px");
    ctx.fillText(caps(labels.kicker), X0 + 306, 104);
    ls(ctx, "3px"); ctx.fillStyle = YELLOW; ctx.font = `700 22px ${SANS}`; ctx.fillText("VAN ATLAS", X0 + 308, 140); ls(ctx, "0px");

    // ---- measure the rest ----
    const dest = String(entry.placeName || "").trim();
    ctx.font = `800 70px ${HEAD}`;
    const destLines = dest ? wrap(ctx, dest, XW - 190, 2) : [];
    const signH = 78 + destLines.length * 88 + 34;
    const fields = [];
    if (entry.songTitle) fields.push(entry.songTitle);
    const hasSong = !!(entry.songTitle || entry.artist);
    const playH = hasSong ? 248 : 0;
    const msg = String(entry.story || "").trim();
    const hasName = !!entry.displayName;
    const GAP = 34;
    const usedFixed = 176 + signH + (hasSong ? GAP + playH : 0) + 70; // header + sign + player + footer
    const MF = 36, MLH = 52;
    let maxLines = Math.max(2, Math.min(6, Math.floor((1350 - usedFixed - 200 - GAP - 24 - 162) / MLH)));
    ctx.font = `italic 500 ${MF}px ${SANS}`;
    const msgLines = msg ? wrap(ctx, msg, XW - 112, maxLines) : [];
    const bubbleH = msgLines.length ? 92 + msgLines.length * MLH + (hasName ? 70 : 24) : 0;
    // the road graphic takes whatever height the rest leaves (a short message gives it more room)
    const roadH = Math.max(200, Math.min(340, 1350 - usedFixed - (bubbleH ? GAP + bubbleH : 0) - 24));

    // ---- road to the destination ----
    const rt = 176, rb = rt + roadH; // road zone
    const sx = 130, sy = rb - 40, ex = W - 150, ey = rt + 70;
    const road = new Path2D(); road.moveTo(sx, sy); road.bezierCurveTo(sx + 330, sy + 20, sx + 150, ey + 40, sx + 470, ey + 70); road.bezierCurveTo(sx + 640, ey + 95, ex - 240, ey - 40, ex, ey);
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 62; ctx.translate(0, 8); ctx.stroke(road); ctx.translate(0, -8);
    ctx.strokeStyle = "#232b2e"; ctx.lineWidth = 56; ctx.stroke(road);
    ctx.strokeStyle = "rgba(57,172,208,.55)"; ctx.lineWidth = 3; // edge lines
    ctx.save(); ctx.lineWidth = 60; ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.stroke(road); ctx.restore();
    ctx.strokeStyle = "#232b2e"; ctx.lineWidth = 54; ctx.stroke(road);
    ctx.setLineDash([26, 22]); ctx.strokeStyle = YELLOW; ctx.lineWidth = 6; ctx.stroke(road); ctx.restore();
    // start: the van
    ctx.save(); ctx.shadowColor = "rgba(255,210,63,.5)"; ctx.shadowBlur = 22; ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.arc(sx, sy, 44, 0, 7); ctx.fill(); ctx.restore();
    drawVan(ctx, sx - 27, sy - 27, 54, "#0a0d0b", 1.9);
    // end: glowing pin
    for (const [r, a] of [[92, 0.10], [64, 0.18]]) { ctx.fillStyle = `rgba(57,172,208,${a})`; ctx.beginPath(); ctx.arc(ex, ey + 16, r, 0, 7); ctx.fill(); }
    ctx.save(); ctx.shadowColor = "rgba(57,172,208,.9)"; ctx.shadowBlur = 24; drawPin(ctx, ex, ey - 22, 30, CYAN, BG); ctx.restore();

    // ---- destination: a road sign ----
    let y = rb + 6;
    // two posts
    ctx.fillStyle = "#3a4448"; ctx.fillRect(X0 + 150, y, 22, 44); ctx.fillRect(X0 + XW - 172, y, 22, 44);
    y += 16;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 12;
    const sg = ctx.createLinearGradient(0, y, 0, y + signH); sg.addColorStop(0, "#2f9bc0"); sg.addColorStop(1, CYAN_D);
    ctx.fillStyle = sg; rr(ctx, X0, y, XW, signH, 30); ctx.fill(); ctx.restore();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 6; rr(ctx, X0 + 14, y + 14, XW - 28, signH - 28, 20); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.font = `700 23px ${SANS}`; ls(ctx, "4px");
    ctx.fillText(caps(labels.destination), X0 + 48, y + 62); ls(ctx, "0px");
    ctx.fillStyle = "#fff"; ctx.font = `800 70px ${HEAD}`;
    let ty = y + 62;
    for (const ln of destLines) { ty += 88; ctx.fillText(ln, X0 + 48, ty); }
    // arrow
    const ax = X0 + XW - 78, ay = y + signH / 2;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 10; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(ax - 34, ay); ctx.lineTo(ax + 30, ay); ctx.moveTo(ax + 4, ay - 28); ctx.lineTo(ax + 32, ay); ctx.lineTo(ax + 4, ay + 28); ctx.stroke();
    y += signH + GAP;

    // ---- now playing: vinyl + title/artist + equalizer ----
    if (hasSong) {
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
      ctx.fillStyle = SURFACE; rr(ctx, X0, y, XW, playH, 28); ctx.fill(); ctx.restore();
      ctx.strokeStyle = "rgba(57,172,208,.45)"; ctx.lineWidth = 2.5; rr(ctx, X0, y, XW, playH, 28); ctx.stroke();
      vinyl(ctx, X0 + 40 + 96, y + playH / 2, 96);
      const tx = X0 + 40 + 192 + 36, tw = XW - (tx - X0) - 36;
      // "NOW PLAYING" + equalizer bars
      ctx.fillStyle = YELLOW; ctx.font = `800 21px ${SANS}`; ls(ctx, "3px"); ctx.fillText("♪ " + caps(labels.songTitle), tx, y + 54); ls(ctx, "0px");
      const bars = [14, 26, 18, 32, 22, 12, 28];
      ctx.fillStyle = CYAN; bars.forEach((bh, i) => { rr(ctx, X0 + XW - 36 - bars.length * 11 + i * 11, y + 56 - bh, 6, bh, 3); ctx.fill(); });
      ctx.fillStyle = "#fff"; ctx.font = `700 40px ${HEAD}`;
      const title = entry.songTitle ? fit(ctx, entry.songTitle, tw, 40, 700, HEAD, 26) : fit(ctx, entry.artist, tw, 40, 700, HEAD, 26);
      ctx.fillText(title, tx, y + 112);
      if (entry.songTitle && entry.artist) { ctx.fillStyle = "rgba(255,255,255,.72)"; ctx.font = `500 29px ${SANS}`; ctx.fillText(fit(ctx, entry.artist, tw, 29, 500, SANS, 20), tx, y + 156); }
      // progress line
      const py = y + 184;
      ctx.fillStyle = "rgba(255,255,255,.2)"; rr(ctx, tx, py, tw, 6, 3); ctx.fill();
      ctx.fillStyle = YELLOW; rr(ctx, tx, py, tw * 0.38, 6, 3); ctx.fill(); ctx.beginPath(); ctx.arc(tx + tw * 0.38, py + 3, 9, 0, 7); ctx.fill();
      if (entry.musicUrl) {
        ctx.fillStyle = CYAN; ctx.beginPath(); ctx.arc(tx + 17, y + 220, 0, 0, 7);
        ctx.font = `700 24px ${SANS}`; ctx.fillStyle = CYAN; ctx.fillText("▶  " + fit(ctx, labels.listen, tw - 40, 24, 700, SANS, 18), tx, y + 227);
      }
      y += playH + GAP;
    }

    // ---- message told like a radio dedication ----
    if (msgLines.length) {
      const bx = X0, bw = XW, bh = bubbleH;
      ctx.fillStyle = "rgba(57,172,208,.12)"; rr(ctx, bx, y, bw, bh, 28); ctx.fill();
      ctx.strokeStyle = "rgba(57,172,208,.5)"; ctx.lineWidth = 2.5; rr(ctx, bx, y, bw, bh, 28); ctx.stroke();
      // speech tail pointing at the song above
      ctx.fillStyle = "#0e2a33"; ctx.beginPath(); ctx.moveTo(bx + 120, y + 1); ctx.lineTo(bx + 150, y - 22); ctx.lineTo(bx + 182, y + 1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(57,172,208,.5)"; ctx.beginPath(); ctx.moveTo(bx + 120, y + 1); ctx.lineTo(bx + 150, y - 22); ctx.lineTo(bx + 182, y + 1); ctx.stroke();
      ctx.fillStyle = CYAN; ctx.font = `800 21px ${SANS}`; ls(ctx, "3px"); ctx.fillText(caps(labels.message), bx + 44, y + 50); ls(ctx, "0px");
      ctx.fillStyle = YELLOW; ctx.font = `800 110px ${HEAD}`; ctx.fillText("“", bx + 34, y + 140);
      ctx.fillStyle = "#f4f7f5"; ctx.font = `italic 500 ${MF}px ${SANS}`;
      let my = y + 70;
      for (const ln of msgLines) { my += MLH; ctx.fillText(ln, bx + 96, my); }
      if (hasName) {
        ctx.fillStyle = YELLOW; ctx.font = `700 34px ${HEAD}`; ctx.textAlign = "right";
        ctx.fillText(fit(ctx, `— ${entry.displayName}`, bw - 90, 34, 700, HEAD, 22), bx + bw - 44, y + bh - 28); ctx.textAlign = "left";
      }
    }

    ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.font = `600 26px ${SANS}`; ls(ctx, "2px");
    ctx.fillText("The Van Web App", W / 2, 1318); ls(ctx, "0px");

    return await new Promise((resolve) => { try { canvas.toBlob((b) => resolve(b || null), "image/png"); } catch (e) { resolve(null); } });
  } catch (e) {
    return null;
  }
}
