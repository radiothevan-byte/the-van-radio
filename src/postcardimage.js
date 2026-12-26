// Renders a postcard share picture (title, the user's photo as a taped print, stamp, details, the whole story) to a PNG so it can be
// shared as a picture (Instagram Stories/Feed, WhatsApp status, etc.) through the native share
// sheet. Pure canvas — no dependencies. Resolves to a Blob, or null when it cannot be drawn
// (e.g. the photo host sends no CORS headers); callers then fall back to the plain link share.
// 9:16 so an Instagram/WhatsApp Story fills the screen with no bars; the card sits in the centre 4:5 band, so a Feed crop keeps it whole.
export const W = 1080, H = 1920, BAND = 1350, BAND_TOP = (H - BAND) / 2;
export const PAPER = "#f3efe6", INK = "#2a2620", BLUE = "#2C86A6";
export const SANS = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
export const HEAD = "Poppins, Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function wrap(ctx, text, maxW, maxLines) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ");
  const lines = []; let cur = ""; let cut = false;
  for (let i = 0; i < words.length; i++) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxW || !cur) { cur = test; continue; }
    lines.push(cur); cur = words[i];
    if (lines.length === maxLines) { cut = true; break; }
  }
  if (!cut && cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; cut = true; }
  if (cut || (lines.length === maxLines && words.join(" ").length > lines.join(" ").length)) {
    let last = lines[maxLines - 1] || "";
    while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1).trimEnd();
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}

export function fit(ctx, text, maxW, size, weight, family, min) {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW || s <= min) break;
    s -= 2;
  }
  let t = text;
  while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
  return t === text ? text : t.trimEnd() + "…";
}

import { seeded, rrPath, perforatedPath, agedPaper, airmailTile, drawPinIcon, drawNoteIcon, drawPersonIcon, capsGr, setLS, brushStroke, probe } from "./shareart.js";

const NAVY = "#1b2e4b", RED = "#b0302a", TAPE = "rgba(214,190,140,.88)";
const MAXH = H - 64; // tallest picture we draw (the card grows with the story, never cuts it)

function tapePiece(ctx, x, y, angle, w = 120, h = 40) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = TAPE; ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); for (let i = 1; i <= 4; i++) ctx.lineTo(-w / 2 + (i % 2 ? 4 : 0), -h / 2 + (h * i) / 4);
  ctx.lineTo(w / 2, h / 2); for (let i = 3; i >= 0; i--) ctx.lineTo(w / 2 - (i % 2 ? 4 : 0), h / 2 - (h * i) / 4); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function postmarkWaves(ctx, x, y) {
  ctx.save(); ctx.strokeStyle = "rgba(27,46,75,.55)"; ctx.lineWidth = 3; ctx.lineCap = "round";
  for (let k = 0; k < 4; k++) { const yy = y + k * 17; ctx.beginPath(); ctx.moveTo(x, yy); for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(x + i * 36 + 9, yy - 9, x + i * 36 + 18, yy), ctx.quadraticCurveTo(x + i * 36 + 27, yy + 9, x + i * 36 + 36, yy); ctx.stroke(); }
  ctx.restore();
}
function postmarkRound(ctx, cx, cy, r, mountain) {
  ctx.save(); ctx.strokeStyle = "rgba(27,46,75,.5)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r - 10, 0, 7); ctx.stroke();
  if (mountain) { ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy + r * 0.32); ctx.lineTo(cx - r * 0.12, cy - r * 0.28); ctx.lineTo(cx + r * 0.1, cy + r * 0.02); ctx.lineTo(cx + r * 0.3, cy - r * 0.18); ctx.lineTo(cx + r * 0.58, cy + r * 0.32); ctx.stroke(); }
  else { for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(cx - r * 0.6, cy + k * 14 - 6); for (let i = 0; i < 3; i++) ctx.quadraticCurveTo(cx - r * 0.6 + i * 26 + 7, cy + k * 14 - 14, cx - r * 0.6 + i * 26 + 13, cy + k * 14 - 6), ctx.quadraticCurveTo(cx - r * 0.6 + i * 26 + 20, cy + k * 14 + 2, cx - r * 0.6 + i * 26 + 26, cy + k * 14 - 6); ctx.stroke(); } }
  ctx.restore();
}

export async function renderPostcardImage(entry, labels, _try = 0) {
  try {
    if (typeof document === "undefined") return null;
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load(`700 40px Poppins`), document.fonts.load(`800 40px Poppins`), document.fonts.load(`600 34px Inter`), document.fonts.load(`italic 600 34px Inter`)]); } catch (e) { /* system fonts */ }
    }
    const hasPhoto = !!entry.photoUrl;
    const [photo, title, vanImg] = await Promise.all([hasPhoto ? loadImage(entry.photoUrl) : null, loadImage("/share-art/postcards-title.png"), loadImage("/share-art/van-stamp.jpg")]);
    if (hasPhoto && !photo) return null; // photo not drawable (no CORS) -> caller falls back to the link
    const measure = document.createElement("canvas").getContext("2d");
    if (!measure) return null;

    // ---------------- layout (card coordinates; the card is CW wide) ----------------
    const CW = W - 112, PADX = 58, STRIPE = 30;
    const INFO_W_SPLIT = 330; // width of the details column next to the photo
    const rows = [];
    if (entry.placeName) rows.push({ key: "dest", icon: "pin", label: labels.destination, value: String(entry.placeName), lines: 3 });
    if (entry.songTitle) rows.push({ key: "song", icon: "note", label: labels.songLabel, value: String(entry.songTitle), lines: 2 });
    if (entry.artist) rows.push({ key: "artist", icon: "person", label: labels.artist, value: String(entry.artist), lines: 2 });
    const RL = 38; // value line height
    const infoW = hasPhoto ? INFO_W_SPLIT : CW - PADX * 2;
    measure.font = `600 31px ${SANS}`;
    for (const r of rows) r.wrapped = wrap(measure, r.value, infoW - 56, r.lines);
    const rowH = (r) => 20 + 26 + r.wrapped.length * RL + 26;
    const infoH = rows.reduce((a, r) => a + rowH(r), 0);

    // photo print
    let fw = 0, fh = 0, pw = 0, ph = 0; const B = 20;
    if (photo) {
      const sc = Math.min(400 / photo.naturalWidth, 400 / photo.naturalHeight);
      pw = Math.round(photo.naturalWidth * sc); ph = Math.round(photo.naturalHeight * sc); fw = pw + B * 2; fh = ph + B * 2 + 16;
    }
    const TOPH = 300; // title banner + stamp area
    const midH = Math.max(hasPhoto ? fh + 50 : 0, infoH + 10, rows.length ? 120 : 0);

    // story: shrink the type until the whole text fits the tallest picture
    const story = String(entry.story || "").trim();
    const QX = PADX + 62, QW = CW - QX - PADX;
    let sf = 35, lines = [], LH = 0;
    const storyBlock = () => {
      if (!story) return 0;
      measure.font = `italic 600 ${sf}px ${SANS}`; lines = wrap(measure, story, QW, 999); LH = Math.round(sf * 1.46);
      return 120 + lines.length * LH + (entry.displayName ? 84 : 30);
    };
    let sh = storyBlock();
    const storyTop = TOPH + 40 + midH + 24, fixedH = storyTop + 60;
    while (story && fixedH + sh > MAXH && sf > 22) { sf -= 1; sh = storyBlock(); }
    const CH = Math.max(1040, fixedH + sh);

    // ---------------- canvas ----------------
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true }); if (!ctx) return null; // software canvas: no GPU-memory drops
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    const bg = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 1250); bg.addColorStop(0, "#3a5a82"); bg.addColorStop(1, "#1a2e49");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const rn = seeded(5); for (let i = 0; i < 5000; i++) { ctx.fillStyle = rn() > 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)"; ctx.fillRect(rn() * W, rn() * H, 2, 2); }

    const CX = 56, CY = Math.max(32, Math.round((H - CH) / 2));
    ctx.save(); ctx.translate(CX, CY);

    // card: aged paper + airmail stripe border
    ctx.save(); ctx.shadowColor = "rgba(0,10,30,.55)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; ctx.fillStyle = "#e9d6ac"; rr(ctx, 0, 0, CW, CH, 44); ctx.fill(); ctx.restore();
    ctx.save(); const card = new Path2D(); rrPath(card, 0, 0, CW, CH, 44); ctx.clip(card);
    agedPaper(ctx, 0, 0, CW, CH, 21);
    const stripes = new Path2D(); rrPath(stripes, 0, 0, CW, CH, 44); rrPath(stripes, STRIPE, STRIPE, CW - STRIPE * 2, CH - STRIPE * 2, 22);
    ctx.fillStyle = ctx.createPattern(airmailTile(), "repeat"); ctx.fill(stripes, "evenodd");
    ctx.strokeStyle = "rgba(90,60,25,.35)"; ctx.lineWidth = 2; const inner = new Path2D(); rrPath(inner, STRIPE, STRIPE, CW - STRIPE * 2, CH - STRIPE * 2, 22); ctx.stroke(inner);
    ctx.restore();

    // --- title banner (stamp-like label) with the lettering from the brand art ---
    const bx = 62, by = 60, bw = 482, bh = 230;
    ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); ctx.rotate(-0.012); ctx.translate(-bw / 2, -bh / 2);
    ctx.save(); ctx.shadowColor = "rgba(60,35,10,.35)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4; ctx.fillStyle = "#f0dfb8"; ctx.fill(perforatedPath(0, 0, bw, bh, 7, 19), "evenodd"); ctx.restore();
    ctx.strokeStyle = "rgba(176,48,42,.55)"; ctx.lineWidth = 2.5; ctx.strokeRect(16, 16, bw - 32, bh - 32);
    if (title) { const tw = bw - 62, th = tw * title.naturalHeight / title.naturalWidth; ctx.drawImage(title, 31, (bh - th) / 2 + 2, tw, th); }
    else { ctx.fillStyle = NAVY; ctx.font = `800 52px ${HEAD}`; ctx.fillText("Postcards", 40, 100); ctx.fillText("from the Road", 40, 160); }
    ctx.restore();

    // --- postmarks + stamp with the van ---
    postmarkWaves(ctx, 556, 112); postmarkRound(ctx, 640, 210, 56, true);
    const sx = CW - STRIPE - 26 - 200, sy = 52, sw = 200, shh = 232;
    ctx.save(); ctx.translate(sx + sw / 2, sy + shh / 2); ctx.rotate(0.04); ctx.translate(-sw / 2, -shh / 2);
    ctx.save(); ctx.shadowColor = "rgba(60,35,10,.4)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5; ctx.fillStyle = "#f7ecd0"; ctx.fill(perforatedPath(0, 0, sw, shh, 7, 20), "evenodd"); ctx.restore();
    const pxm = 18, pyt = 18, pwd = sw - pxm * 2, pht = shh - pyt * 2;
    if (vanImg) { const sc = Math.max(pwd / vanImg.naturalWidth, pht / vanImg.naturalHeight); const dw = vanImg.naturalWidth * sc, dh = vanImg.naturalHeight * sc; ctx.save(); ctx.beginPath(); ctx.rect(pxm, pyt, pwd, pht); ctx.clip(); ctx.drawImage(vanImg, pxm + (pwd - dw) / 2, pyt + (pht - dh) / 2, dw, dh); ctx.restore(); }
    else { ctx.fillStyle = "#2C86A6"; ctx.fillRect(pxm, pyt, pwd, pht); }
    ctx.strokeStyle = "rgba(255,250,235,.8)"; ctx.lineWidth = 2; ctx.strokeRect(pxm + 5, pyt + 5, pwd - 10, pht - 10);
    ctx.restore();

    // --- photo print + details ---
    const my = TOPH + 40;
    if (photo) {
      const pcx = PADX + 236, pcy = my + fh / 2 + 4;
      ctx.save(); ctx.translate(pcx, pcy); ctx.rotate(-0.055); ctx.translate(-fw / 2, -fh / 2);
      ctx.save(); ctx.shadowColor = "rgba(40,25,5,.45)"; ctx.shadowBlur = 20; ctx.shadowOffsetY = 9; ctx.fillStyle = "#f6efdc"; rr(ctx, 0, 0, fw, fh, 5); ctx.fill(); ctx.restore();
      ctx.fillStyle = "#d9d2c0"; ctx.fillRect(B, B, pw, ph); ctx.drawImage(photo, B, B, pw, ph);
      ctx.strokeStyle = "rgba(90,60,25,.25)"; ctx.lineWidth = 2; ctx.strokeRect(B, B, pw, ph);
      tapePiece(ctx, 20, 8, -0.7, 130, 42); tapePiece(ctx, fw - 16, fh - 6, -0.7, 130, 42);
      ctx.restore();
    }
    if (rows.length) {
      const ix = hasPhoto ? CW - STRIPE - 34 - INFO_W_SPLIT : PADX;
      if (hasPhoto) { ctx.strokeStyle = "rgba(27,46,75,.55)"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ix - 28, my + 6); ctx.lineTo(ix - 28, my + Math.max(infoH, fh) - 6); ctx.stroke(); }
      let y = my;
      rows.forEach((r, i) => {
        const iy = y + 20 + 22;
        if (r.icon === "pin") drawPinIcon(ctx, ix + 14, iy - 10, 12, RED, "#f3e6c8"); else if (r.icon === "note") drawNoteIcon(ctx, ix, iy - 28, 30, RED); else drawPersonIcon(ctx, ix + 1, iy - 28, 28, RED);
        ctx.fillStyle = NAVY; ctx.font = `700 19px ${SANS}`; setLS(ctx, "2.4px"); ctx.fillText(capsGr(r.label), ix + 48, iy - 6); setLS(ctx, "0px");
        ctx.font = `600 31px ${SANS}`; let vy = iy + 34;
        for (const ln of r.wrapped) { ctx.fillText(ln, ix + 48, vy); vy += RL; }
        y += rowH(r);
        if (i < rows.length - 1) { ctx.save(); ctx.strokeStyle = "rgba(27,46,75,.5)"; ctx.lineWidth = 2; ctx.setLineDash([3, 9]); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ix, y - 6); ctx.lineTo(ix + infoW, y - 6); ctx.stroke(); ctx.restore(); }
      });
    }

    // --- the whole story ---
    if (story) {
      let y = storyTop;
      ctx.fillStyle = NAVY; ctx.font = `800 36px ${HEAD}`; setLS(ctx, "3px"); ctx.fillText(capsGr(labels.story), PADX, y + 38); setLS(ctx, "0px");
      const hw = measure.measureText ? (() => { measure.font = `800 36px ${HEAD}`; if ("letterSpacing" in measure) measure.letterSpacing = "3px"; const v = measure.measureText(capsGr(labels.story)).width; if ("letterSpacing" in measure) measure.letterSpacing = "0px"; return v; })() : 300;
      brushStroke(ctx, PADX - 6, PADX + hw + 10, y + 58, 9, RED, 6);
      ctx.fillStyle = NAVY; ctx.font = `800 96px ${HEAD}`; ctx.fillText("“", PADX - 4, y + 160);
      ctx.font = `italic 600 ${sf}px ${SANS}`; let ty = y + 96;
      for (const ln of lines) { ty += LH; ctx.fillText(ln, QX, ty); }
      if (entry.displayName) {
        ctx.textAlign = "right"; ctx.font = `italic 700 36px ${SANS}`; const nm = fit(ctx, `— ${entry.displayName}`, CW - PADX * 2 - 40, 36, 700, SANS, 22);
        ctx.fillText(nm, CW - PADX - 6, ty + 62); const nw = ctx.measureText(nm).width; ctx.textAlign = "left";
        brushStroke(ctx, CW - PADX - 6 - nw - 10, CW - PADX, ty + 76, 6, RED, 5);
      }
    }
    // the story is the last heavy part: prove its first line is really there, otherwise draw again
    if (story) {
      const pi = probe(ctx, QX, storyTop + 96 + LH - sf, 170, sf);
      if (pi && pi.dark < 15) { canvas.width = 0; return _try < 2 ? renderPostcardImage(entry, labels, _try + 1) : null; }
    }
    ctx.restore();

    // brand line under the card when there is room
    if (CY + CH + 58 < H) { ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.font = `600 26px ${SANS}`; setLS(ctx, "2px"); ctx.fillText("The Van Web App", W / 2, CY + CH + 52); setLS(ctx, "0px"); }

    return await new Promise((resolve) => { try { canvas.toBlob((b) => { canvas.width = 0; resolve(b || null); }, "image/png"); } catch (e) { resolve(null); } });
  } catch (e) {
    return null; // tainted canvas / any drawing error -> link share fallback
  }
}
