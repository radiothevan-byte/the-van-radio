// Renders a "Pick the Route" entry to a PNG for sharing (Stories / WhatsApp status / Feed).
// Its own look, deliberately NOT a postcard: a night-drive road sign + "now playing" vinyl panel, the
// message on a torn note with a binder clip, and a sunset road at the bottom. The WHOLE message is always
// drawn: the card grows (and the type shrinks a little) instead of cutting the text.
// Pure canvas. Resolves to a Blob, or null on any drawing problem (callers fall back to the link share).
import { W, H, SANS, HEAD, rr, wrap, fit, loadImage } from "./postcardimage.js";
import { seeded, rrPath, tornPath, agedPaper, drawPinIcon, drawNoteIcon, drawPersonIcon, drawVanIcon, capsGr, setLS, probe } from "./shareart.js";

const CYAN = "#39ACD0", CREAM = "#f2ead6", INK = "#10242f", TEAL = "#137a93", PAPER = "#f1e0bc";
const MAXH = H - 64;

function vinyl(ctx, cx, cy, R) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#050606"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.4;
  for (let r = R * 0.42; r < R - 5; r += 6.5) { ctx.strokeStyle = `rgba(255,255,255,${0.05 + ((r * 13) % 5) / 90})`; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); }
  const g = ctx.createConicGradient ? ctx.createConicGradient(-0.6, cx, cy) : null;
  if (g) { g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.06, "rgba(255,255,255,.16)"); g.addColorStop(0.14, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(0.56, "rgba(255,255,255,.12)"); g.addColorStop(0.64, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, 7); ctx.fill(); }
  ctx.fillStyle = "#f3dfb4"; ctx.beginPath(); ctx.arc(cx, cy, R * 0.34, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(42,38,32,.3)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * 0.28, 0, 7); ctx.stroke();
  ctx.fillStyle = "#0a1a22"; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
  ctx.restore();
}

function binderClip(ctx, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12);
  ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  ctx.strokeStyle = "#8d949a"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(22, 4); ctx.lineTo(22, -34); ctx.arc(38, -34, 16, Math.PI, 0); ctx.lineTo(54, 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(86, 4); ctx.lineTo(86, -34); ctx.arc(70, -34, 16, 0, Math.PI, true); ctx.lineTo(54, 4); ctx.stroke();
  ctx.shadowColor = "transparent";
  const g = ctx.createLinearGradient(0, 0, 0, 62); g.addColorStop(0, "#2b3033"); g.addColorStop(1, "#0d0f10");
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(108, 0); ctx.lineTo(100, 58); ctx.lineTo(8, 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(8, 6, 92, 5);
  ctx.restore();
}

function compass(ctx, cx, cy, r) {
  ctx.save(); ctx.strokeStyle = CREAM; ctx.fillStyle = CREAM; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, 7); ctx.stroke();
  for (let k = 0; k < 4; k++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate((k * Math.PI) / 2); ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.lineTo(r * 0.16, 0); ctx.lineTo(-r * 0.16, 0); ctx.closePath(); ctx.fill(); ctx.restore(); }
  ctx.font = `700 15px ${SANS}`; ctx.textAlign = "center"; ctx.fillText("N", cx, cy - r - 8); ctx.fillText("S", cx, cy + r + 20); ctx.fillText("E", cx + r + 14, cy + 5); ctx.fillText("W", cx - r - 15, cy + 5);
  ctx.restore();
}

export async function renderRouteImage(entry, labels, _try = 0) {
  try {
    if (typeof document === "undefined") return null;
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load("700 40px Poppins"), document.fonts.load("800 40px Poppins"), document.fonts.load("italic 800 40px Poppins"), document.fonts.load("italic 600 34px Inter"), document.fonts.load("600 34px Inter")]); } catch (e) { /* system fonts */ }
    }
    const road = await loadImage("/share-art/route-road.jpg");
    const measure = document.createElement("canvas").getContext("2d"); if (!measure) return null;

    // ---------------- layout (card coordinates) ----------------
    const CW = W - 112, SIDE = 56;
    const dest = String(entry.placeName || "").trim();
    let df = 62, destLines = [];
    if (dest) { for (; df >= 38; df -= 4) { measure.font = `italic 800 ${df}px ${HEAD}`; destLines = wrap(measure, dest, CW - 2 * SIDE - 150, 99); if (destLines.length <= 3) break; } }
    const DLH = Math.round(df * 1.24);
    const paperH = destLines.length ? destLines.length * DLH + 58 : 0;
    const paperTop = 262;
    const destBlockH = dest ? 56 + paperH + 40 : 0; // label row + torn paper + underline

    // song panel
    const items = [];
    if (entry.songTitle) items.push({ icon: "note", label: labels.songTitle, value: String(entry.songTitle) });
    if (entry.artist) items.push({ icon: "person", label: labels.artist, value: String(entry.artist) });
    // the sender's name normally signs the message note; with no message it gets its own row, so it is never lost
    const hasMsg = !!String(entry.story || "").trim();
    if (!hasMsg && entry.displayName) items.push({ icon: "person", label: labels.from || labels.artist, value: String(entry.displayName) });
    const PX0 = 196, PW = CW - PX0 - 40;
    measure.font = `700 34px ${HEAD}`;
    for (const it of items) it.lines = wrap(measure, it.value, PW - 120, 2);
    const itemH = (it) => 34 + 12 + it.lines.length * 44 + 22;
    const panelH = items.length ? items.reduce((a, it) => a + itemH(it), 0) + 24 : 0;

    // message note
    const msg = String(entry.story || "").trim();
    const RH = road ? Math.round(CW * road.naturalHeight / road.naturalWidth) : 250;
    const topBlock = paperTop + (dest ? paperH + 50 : 0) + (items.length ? 30 + Math.max(panelH, 200) : 0);
    let mf = 36, mlines = [], MLH = 0;
    const NW = CW - 2 * 52, MTX = 88, MTW = NW - 88 - 56;
    const noteBlock = () => {
      if (!msg) return 0;
      measure.font = `italic 600 ${mf}px ${SANS}`; mlines = wrap(measure, msg, MTW, 999); MLH = Math.round(mf * 1.46);
      return 116 + mlines.length * MLH + (entry.displayName ? 78 : 36);
    };
    let nh = noteBlock();
    const total = () => topBlock + (msg ? 44 + nh : 0) + 36 + RH;
    while (msg && total() > MAXH && mf > 22) { mf -= 1; nh = noteBlock(); }
    const CH = Math.max(total(), 1000);

    // ---------------- canvas ----------------
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true }); if (!ctx) return null; // software canvas: no GPU-memory drops
    let noteProbe = null;
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    const bg = ctx.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 1200); bg.addColorStop(0, "#124f63"); bg.addColorStop(1, "#06222d");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const rn = seeded(9); for (let i = 0; i < 4000; i++) { ctx.fillStyle = rn() > 0.5 ? "rgba(255,255,255,.03)" : "rgba(0,0,0,.05)"; ctx.fillRect(rn() * W, rn() * H, 2, 2); }

    const CX = 56, CY = Math.max(32, Math.round((H - CH) / 2));
    ctx.save(); ctx.translate(CX, CY);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; ctx.fillStyle = "#0e4254"; rr(ctx, 0, 0, CW, CH, 40); ctx.fill(); ctx.restore();
    ctx.save(); const cardP = new Path2D(); rrPath(cardP, 0, 0, CW, CH, 40); ctx.clip(cardP);
    const cg = ctx.createLinearGradient(0, 0, 0, CH); cg.addColorStop(0, "#14566b"); cg.addColorStop(0.55, "#0d3f51"); cg.addColorStop(1, "#0a3140"); ctx.fillStyle = cg; ctx.fillRect(0, 0, CW, CH);
    const gl = ctx.createRadialGradient(CW * 0.85, 120, 10, CW * 0.85, 120, 520); gl.addColorStop(0, "rgba(57,172,208,.28)"); gl.addColorStop(1, "rgba(57,172,208,0)"); ctx.fillStyle = gl; ctx.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 1600; i++) { ctx.fillStyle = rn() > 0.5 ? "rgba(255,255,255,.04)" : "rgba(0,0,0,.06)"; ctx.fillRect(rn() * CW, rn() * CH, 2, 2); }

    // --- sunset road along the bottom (from the brand artwork) ---
    const roadTop = CH - RH;
    if (road) {
      ctx.drawImage(road, 0, roadTop, CW, RH);
      const fade = ctx.createLinearGradient(0, roadTop - 2, 0, roadTop + 110); fade.addColorStop(0, "#0a3140"); fade.addColorStop(1, "rgba(10,49,64,0)"); ctx.fillStyle = fade; ctx.fillRect(0, roadTop - 2, CW, 112);
    } else { const sg = ctx.createLinearGradient(0, roadTop, 0, CH); sg.addColorStop(0, "#0a3140"); sg.addColorStop(1, "#e8863a"); ctx.fillStyle = sg; ctx.fillRect(0, roadTop, CW, RH); }

    // --- signpost + arrow sign ---
    const pg = ctx.createLinearGradient(40, 0, 70, 0); pg.addColorStop(0, "#4a3118"); pg.addColorStop(0.5, "#b88a52"); pg.addColorStop(1, "#4a3118");
    ctx.fillStyle = pg; ctx.fillRect(44, 56, 26, paperTop + (dest ? 40 : 0) - 40); ctx.beginPath(); ctx.arc(57, 54, 17, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8;
    const sign = new Path2D(); sign.moveTo(66, 58); sign.lineTo(566, 58); sign.lineTo(618, 112); sign.lineTo(566, 166); sign.lineTo(66, 166); sign.closePath();
    const sgd = ctx.createLinearGradient(0, 58, 0, 166); sgd.addColorStop(0, "#143b4e"); sgd.addColorStop(1, "#0a2230"); ctx.fillStyle = sgd; ctx.fill(sign); ctx.restore();
    ctx.lineJoin = "round"; ctx.strokeStyle = "#e8d7a7"; ctx.lineWidth = 7; ctx.stroke(sign);
    ctx.save(); ctx.translate(0, 0); ctx.strokeStyle = "rgba(232,215,167,.55)"; ctx.lineWidth = 2; const sg2 = new Path2D(); sg2.moveTo(80, 72); sg2.lineTo(560, 72); sg2.lineTo(602, 112); sg2.lineTo(560, 152); sg2.lineTo(80, 152); sg2.closePath(); ctx.stroke(sg2); ctx.restore();
    drawPinIcon(ctx, 124, 96, 17, CREAM, "#0e2a39");
    ctx.fillStyle = CREAM; ctx.font = `italic 800 46px ${HEAD}`; ctx.fillText(fit(ctx, capsGr(labels.kicker), 380, 46, 800, HEAD, 28), 160, 128);
    // route doodle top-right: mountain, dashed path, van, compass
    ctx.save(); ctx.strokeStyle = "rgba(190,210,218,.85)"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(646, 112); ctx.lineTo(680, 66); ctx.lineTo(698, 90); ctx.lineTo(720, 60); ctx.lineTo(764, 112); ctx.stroke();
    ctx.setLineDash([12, 12]); ctx.strokeStyle = CREAM; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(500, 172); ctx.bezierCurveTo(580, 220, 660, 190, 730, 150); ctx.bezierCurveTo(770, 128, 800, 140, 820, 128); ctx.stroke(); ctx.restore();
    drawVanIcon(ctx, 736, 80, 72, CREAM, 1.6);
    compass(ctx, 902, 112, 34);

    // --- destination ---
    if (dest) {
      drawPinIcon(ctx, 96, 224, 11, CREAM, "#0e2a39");
      ctx.fillStyle = CREAM; ctx.font = `700 24px ${SANS}`; setLS(ctx, "3px"); ctx.fillText(capsGr(labels.destination), 124, 236); setLS(ctx, "0px");
      let pw = 0; measure.font = `italic 800 ${df}px ${HEAD}`; for (const ln of destLines) pw = Math.max(pw, measure.measureText(ln).width);
      const px = 96, py = paperTop - 18, pwid = Math.min(CW - px - 40, Math.max(pw + 90, 540));
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6; ctx.fillStyle = PAPER; ctx.fill(tornPath(px, py, pwid, paperH, 5, 4, 20)); ctx.restore();
      ctx.save(); ctx.clip(tornPath(px, py, pwid, paperH, 5, 4, 20)); agedPaper(ctx, px, py, pwid, paperH, 31, ["#f4e5c4", "#e8d3a6"]); ctx.restore();
      ctx.fillStyle = INK; ctx.font = `italic 800 ${df}px ${HEAD}`; let ty = py + 20 + df * 0.92;
      for (const ln of destLines) { ctx.fillText(ln, px + 44, ty); ty += DLH; }
      ctx.strokeStyle = CYAN; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(px + 150, py + paperH + 20); ctx.quadraticCurveTo(px + 330, py + paperH + 10, px + Math.min(pwid - 40, 560), py + paperH + 18); ctx.stroke();
    }

    // --- song panel with vinyl ---
    let y = paperTop + (dest ? paperH + 50 : 0);
    if (items.length) {
      const ph = Math.max(panelH, 200), py = y + 30;
      vinyl(ctx, 112, py + ph / 2, 98);
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8; ctx.fillStyle = "#0a2230"; rr(ctx, PX0, py, CW - PX0 - 40, ph, 20); ctx.fill(); ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 2; rr(ctx, PX0, py, CW - PX0 - 40, ph, 20); ctx.stroke();
      ctx.save(); ctx.clip((() => { const p = new Path2D(); rrPath(p, PX0, py, CW - PX0 - 40, ph, 20); return p; })()); ctx.fillStyle = CYAN; ctx.fillRect(PX0, py, 9, ph); ctx.restore();
      let iy = py + (ph - panelH) / 2 + 12;
      for (const it of items) {
        if (it.icon === "note") drawNoteIcon(ctx, PX0 + 40, iy + 6, 34, CREAM); else drawPersonIcon(ctx, PX0 + 40, iy + 6, 32, CREAM);
        ctx.fillStyle = "rgba(242,234,214,.75)"; ctx.font = `700 19px ${SANS}`; setLS(ctx, "2.5px"); ctx.fillText(capsGr(it.label), PX0 + 98, iy + 24); setLS(ctx, "0px");
        ctx.fillStyle = "#fff"; ctx.font = `700 34px ${HEAD}`; let vy = iy + 24 + 48;
        for (const ln of it.lines) { ctx.fillText(ln, PX0 + 98, vy); vy += 44; }
        iy += itemH(it);
      }
      y = py + ph;
    }

    // --- the message on a torn note (whole text) ---
    if (msg) {
      const nx = 52, ny = y + 44;
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 20; ctx.shadowOffsetY = 10; ctx.fillStyle = PAPER; ctx.fill(tornPath(nx, ny, NW, nh, 5, 12, 24)); ctx.restore();
      ctx.save(); ctx.clip(tornPath(nx, ny, NW, nh, 5, 12, 24)); agedPaper(ctx, nx, ny, NW, nh, 47, ["#f4e5c4", "#e8d3a6"]); ctx.restore();
      ctx.fillStyle = TEAL; ctx.font = `800 27px ${HEAD}`; setLS(ctx, "3px"); ctx.fillText(capsGr(labels.message), nx + 160, ny + 56); setLS(ctx, "0px");
      ctx.font = `800 110px ${HEAD}`; ctx.fillText("“", nx + 34, ny + 150);
      ctx.fillStyle = INK; ctx.font = `italic 600 ${mf}px ${SANS}`; let my = ny + 84;
      for (const ln of mlines) { my += MLH; ctx.fillText(ln, nx + MTX, my); }
      ctx.fillStyle = TEAL; ctx.font = `800 110px ${HEAD}`; ctx.textAlign = "right"; ctx.fillText("”", nx + NW - 34, my + 56); ctx.textAlign = "left";
      if (entry.displayName) {
        ctx.fillStyle = TEAL; ctx.textAlign = "right"; ctx.font = `700 34px ${HEAD}`;
        ctx.fillText(fit(ctx, `— ${capsGr(entry.displayName)}`, NW - 200, 34, 700, HEAD, 22), nx + NW - 110, my + 62); ctx.textAlign = "left";
      }
      binderClip(ctx, nx + 8, ny - 6);
      noteProbe = { paper: [nx + 70, ny + nh - 30, 120, 14], ink: [nx + MTX, ny + 84 + MLH - mf, 170, mf] };
    }
    // the note is the last heavy part of the picture: prove it is really there, otherwise draw again (never ship a card with an empty note)
    if (noteProbe) {
      const pp = probe(ctx, ...noteProbe.paper), pi = probe(ctx, ...noteProbe.ink);
      if (pp && pi && (pp.light < 170 || pi.dark < 15)) { canvas.width = 0; return _try < 2 ? renderRouteImage(entry, labels, _try + 1) : null; }
    }
    ctx.restore(); // card clip
    ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.lineWidth = 3; rr(ctx, 1.5, 1.5, CW - 3, CH - 3, 40); ctx.stroke();
    ctx.restore(); // card translate

    if (CY + CH + 58 < H) { ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.65)"; ctx.font = `600 26px ${SANS}`; setLS(ctx, "2px"); ctx.fillText("The Van Web App", W / 2, CY + CH + 52); setLS(ctx, "0px"); }

    return await new Promise((resolve) => { try { canvas.toBlob((b) => { canvas.width = 0; resolve(b || null); }, "image/png"); } catch (e) { resolve(null); } });
  } catch (e) {
    return null;
  }
}
