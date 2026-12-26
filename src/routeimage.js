// Renders a "Pick the Route" entry (destination, song, message, signature, stamp) to a PNG for
// sharing through the native share sheet (Stories / WhatsApp status / Feed). Same look and the
// same 9:16 frame (card inside the centre 4:5 band) as the postcard image. Pure canvas.
// Resolves to a Blob, or null on any drawing problem; callers then fall back to the link share.
import { W, H, BAND, BAND_TOP, PAPER, INK, BLUE, SANS, HEAD, rr, wrap, fit, drawStamp } from "./postcardimage.js";

const caps = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u0344]/g, "").toUpperCase();

function drawPin(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.quadraticCurveTo(cx + r, cy + r * 1.1, cx, cy + r * 2.05);
  ctx.quadraticCurveTo(cx - r, cy + r * 1.1, cx - r, cy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(cx, cy, r * 0.4, 0, 7); ctx.fill();
  ctx.restore();
}

export async function renderRouteImage(entry, labels) {
  try {
    if (typeof document === "undefined") return null;
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load("700 40px Poppins"), document.fonts.load("500 34px Inter"), document.fonts.load("700 34px Inter")]); } catch (e) { /* system fonts */ }
    }
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = BLUE; ctx.fillRect(0, 0, W, H);
    ctx.translate(0, BAND_TOP);
    const CX = 56, CY = 52, CW = W - 112, CH = 1176, PAD = 44, IX = CX + PAD, IW = CW - PAD * 2;
    ctx.save(); ctx.shadowColor = "rgba(0,30,45,.38)"; ctx.shadowBlur = 36; ctx.shadowOffsetY = 10;
    ctx.fillStyle = PAPER; rr(ctx, CX, CY, CW, CH, 26); ctx.fill(); ctx.restore();
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";

    // ---- measure ----
    const dest = String(entry.placeName || "").trim();
    ctx.font = `700 64px ${HEAD}`;
    const destLines = dest ? wrap(ctx, dest, 600, 2) : [];
    const DLH = 76;
    const fields = [];
    if (entry.songTitle) fields.push([`♪ ${labels.songTitle}`, entry.songTitle]);
    if (entry.artist) fields.push([labels.artist, entry.artist]);
    const hasSong = fields.length > 0;
    const songH = hasSong ? 40 + fields.length * 92 - 8 + (entry.musicUrl ? 84 : 0) : 0;
    const msg = String(entry.story || "").trim();
    const hasName = !!entry.displayName;
    const sig = hasName ? 64 : 0;
    const headH = 150 + destLines.length * DLH + 34;
    const fixed = headH + (hasSong ? songH + 34 : 0) + sig;
    const room = CH - PAD * 2 - fixed - 60;
    const MF = 38, MLH = 54;
    const maxMsgLines = Math.max(2, Math.min(9, Math.floor((room - 90) / MLH)));
    ctx.font = `italic 500 ${MF}px ${SANS}`;
    const msgLines = msg ? wrap(ctx, msg, IW - 60, maxMsgLines) : [];
    const msgH = msgLines.length ? 70 + msgLines.length * MLH + 30 : 0;
    const total = fixed + msgH;
    let y = CY + PAD + Math.max(0, Math.round((CH - PAD * 2 - total) / 2) - 10);

    // ---- stamp + kicker ----
    drawStamp(ctx, IX + IW - 124, y + 6);
    drawPin(ctx, IX + 14, y + 22, 14);
    ctx.fillStyle = BLUE; ctx.font = `800 26px ${HEAD}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
    ctx.fillText(caps(labels.kicker), IX + 44, y + 38);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    // ---- destination ----
    y += 100;
    ctx.fillStyle = "rgba(42,38,32,.62)"; ctx.font = `700 22px ${SANS}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
    ctx.fillText(caps(labels.destination), IX, y);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    ctx.fillStyle = INK; ctx.font = `700 64px ${HEAD}`;
    for (const ln of destLines) { y += DLH; ctx.fillText(ln, IX, y); }
    y += 34;
    y = Math.max(y, CY + PAD + 100 + 160); // never under the stamp / postmark

    // ---- song block ----
    if (hasSong) {
      const bh = songH, by = y;
      ctx.fillStyle = "rgba(42,38,32,.07)"; rr(ctx, IX, by, IW, bh, 16); ctx.fill();
      ctx.fillStyle = BLUE; ctx.fillRect(IX, by, 8, bh);
      let fy = by + 22;
      for (const [lab, val] of fields) {
        ctx.fillStyle = "rgba(42,38,32,.62)"; ctx.font = `700 21px ${SANS}`;
        if ("letterSpacing" in ctx) ctx.letterSpacing = "1.5px";
        ctx.fillText(caps(lab), IX + 32, fy + 18);
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        ctx.fillStyle = INK;
        ctx.fillText(fit(ctx, String(val), IW - 64, 40, 700, SANS, 26), IX + 32, fy + 62); fy += 92;
      }
      if (entry.musicUrl) {
        const ly = by + bh - 70;
        ctx.strokeStyle = "rgba(42,38,32,.12)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(IX + 32, ly - 6); ctx.lineTo(IX + IW - 26, ly - 6); ctx.stroke();
        ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(IX + 58, ly + 32, 25, 0, 7); ctx.fill();
        ctx.fillStyle = PAPER; ctx.beginPath(); ctx.moveTo(IX + 50, ly + 18); ctx.lineTo(IX + 50, ly + 46); ctx.lineTo(IX + 72, ly + 32); ctx.closePath(); ctx.fill();
        ctx.fillStyle = BLUE; ctx.font = `700 30px ${SANS}`; ctx.fillText(fit(ctx, labels.listen, IW - 140, 30, 700, SANS, 22), IX + 100, ly + 43);
      }
      y = by + bh + 34;
    }

    // ---- message ----
    if (msgLines.length) {
      ctx.fillStyle = "rgba(42,38,32,.62)"; ctx.font = `700 22px ${SANS}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
      ctx.fillText(caps(labels.message), IX, y + 22);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.fillStyle = BLUE; ctx.font = `800 96px ${HEAD}`; ctx.fillText("“", IX - 4, y + 112);
      ctx.fillStyle = "#3d372e"; ctx.font = `italic 500 ${MF}px ${SANS}`;
      let my = y + 62;
      for (const ln of msgLines) { my += MLH; ctx.fillText(ln, IX + 60, my); }
      y = my + 30;
    }
    if (hasName) {
      ctx.fillStyle = BLUE; ctx.textAlign = "right"; ctx.font = `italic 600 36px ${SANS}`;
      ctx.fillText(fit(ctx, `— ${entry.displayName}`, IW, 36, 600, SANS, 22), IX + IW, y + 40); ctx.textAlign = "left";
    }

    ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.font = `600 28px ${SANS}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
    ctx.fillText("The Van Web App", W / 2, 1298);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    return await new Promise((resolve) => { try { canvas.toBlob((b) => resolve(b || null), "image/png"); } catch (e) { resolve(null); } });
  } catch (e) {
    return null;
  }
}
