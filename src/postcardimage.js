// Renders a postcard (a photo card + the written back side with stamp, postmark and address lines) to a PNG so it can be
// shared as a picture (Instagram Stories/Feed, WhatsApp status, etc.) through the native share
// sheet. Pure canvas — no dependencies. Resolves to a Blob, or null when it cannot be drawn
// (e.g. the photo host sends no CORS headers); callers then fall back to the plain link share.
// 9:16 so an Instagram/WhatsApp Story fills the screen with no bars; the card sits in the centre 4:5 band, so a Feed crop keeps it whole.
import { LOGO_NOBG_B64 } from "./brandlogo.js";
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

export function drawStamp(ctx, x, y) {
  const w = 120, h = 148;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(0.05); ctx.translate(-w / 2, -h / 2);
  ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#fffaf0"; ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = PAPER; // perforation holes
  for (let i = 0; i <= w; i += 15) { ctx.beginPath(); ctx.arc(i, 0, 5, 0, 7); ctx.arc(i, h, 5, 0, 7); ctx.fill(); }
  for (let j = 0; j <= h; j += 15) { ctx.beginPath(); ctx.arc(0, j, 5, 0, 7); ctx.arc(w, j, 5, 0, 7); ctx.fill(); }
  const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#39ACD0"); g.addColorStop(1, BLUE);
  ctx.fillStyle = g; ctx.fillRect(11, 11, w - 22, h - 22);
  ctx.strokeStyle = "rgba(255,250,240,.75)"; ctx.lineWidth = 2; ctx.strokeRect(17, 17, w - 34, h - 34);
  // the brand van (same outline as the Home tab icon), 24x24 viewBox scaled up
  ctx.save();
  ctx.translate(w / 2 - 33, 34); ctx.scale(66 / 24, 66 / 24);
  ctx.strokeStyle = "#fffaf0"; ctx.lineWidth = 1.7; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const d of ["M6 4.2h9.5", "M7.8 4.2v1.8M13.7 4.2v1.8", "M3 17.4V8.6A2.6 2.6 0 0 1 5.6 6h9.5a2.6 2.6 0 0 1 2.1 1.1l2.7 3.7a2.6 2.6 0 0 1 .5 1.5v5.1", "M3 17.4h1.6M8.6 17.4h6.8M19.4 17.4h1.5", "M3 12.2h16.9M9.9 6v6.2M14.7 6v6.2"]) ctx.stroke(new Path2D(d));
  for (const cx of [6.6, 17.4]) { ctx.beginPath(); ctx.arc(cx, 17.4, 2, 0, 7); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = "#fffaf0"; ctx.font = `800 17px ${HEAD}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
  ctx.fillText("THE VAN", w / 2 + 1, h - 34);
  ctx.restore();
  // postmark
  ctx.save();
  ctx.translate(x - 62, y + 76); ctx.rotate(-0.17);
  ctx.strokeStyle = "rgba(42,38,32,.42)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(60, 56, 46, 0, 7); ctx.stroke();
  ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.arc(60, 56, 32, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  for (const dy of [26, 56, 86]) { ctx.beginPath(); ctx.moveTo(112, dy); ctx.quadraticCurveTo(124, dy - 9, 136, dy); ctx.quadraticCurveTo(148, dy + 9, 160, dy); ctx.quadraticCurveTo(172, dy - 9, 184, dy); ctx.stroke(); }
  ctx.restore();
}


// ---- postcard art helpers -------------------------------------------------------------
const CREAM = "#f6eedb", INK_PEN = "#1f3350", CORAL = "#e2563c";

function seeded(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

// card stock: warm paper with a little grain and soft edge shading
function paperFill(ctx, w, h, r) {
  const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#f9f2e1"); g.addColorStop(1, "#efe4cb");
  ctx.fillStyle = g; rr(ctx, 0, 0, w, h, r); ctx.fill();
  ctx.save(); rr(ctx, 0, 0, w, h, r); ctx.clip();
  const rnd = seeded(7);
  for (let i = 0; i < 1400; i++) { ctx.fillStyle = rnd() > 0.5 ? "rgba(120,90,40,.07)" : "rgba(255,255,255,.35)"; ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  const e = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
  e.addColorStop(0, "rgba(120,90,40,0)"); e.addColorStop(1, "rgba(120,90,40,.16)");
  ctx.fillStyle = e; ctx.fillRect(0, 0, w, h); ctx.restore();
}

function airmailTile() {
  const t = document.createElement("canvas"); t.width = 56; t.height = 56; const c = t.getContext("2d");
  c.fillStyle = CREAM; c.fillRect(0, 0, 56, 56);
  const bands = [["#39ACD0", 0], [CREAM, 14], [CORAL, 28], [CREAM, 42]];
  for (const [col, off] of bands) { c.fillStyle = col; c.beginPath(); c.moveTo(off, 0); c.lineTo(off + 14, 0); c.lineTo(off + 14 - 56, 56); c.lineTo(off - 56, 56); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(off + 56, 0); c.lineTo(off + 70, 0); c.lineTo(off + 14, 56); c.lineTo(off, 56); c.closePath(); c.fill(); }
  return t;
}

function airmailBorder(ctx, w, h, r, th) {
  ctx.save();
  ctx.fillStyle = ctx.createPattern(airmailTile(), "repeat");
  rr(ctx, 0, 0, w, h, r); ctx.rect(th, th, w - th * 2, h - th * 2); ctx.fill("evenodd");
  ctx.restore();
}

function withCard(ctx, cx, cy, w, h, angle, draw, shadow = true) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.translate(-w / 2, -h / 2);
  if (shadow) { ctx.save(); ctx.shadowColor = "rgba(0,28,42,.45)"; ctx.shadowBlur = 34; ctx.shadowOffsetY = 14; ctx.fillStyle = "#000"; rr(ctx, 0, 0, w, h, 8); ctx.fill(); ctx.restore(); }
  draw(w, h); ctx.restore();
}

function tape(ctx, x, y, angle) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = "rgba(255,210,63,.78)"; ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.moveTo(-70, -22); for (let i = 0; i <= 4; i++) ctx.lineTo(-70 + (i % 2 ? 4 : 0), -22 + i * 11); ctx.lineTo(70, 22); for (let i = 4; i >= 0; i--) ctx.lineTo(70 - (i % 2 ? 4 : 0), 22 - i * 11); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPin(ctx, cx, cy, r, col, hole) {
  ctx.save(); ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.quadraticCurveTo(cx + r, cy + r * 1.1, cx, cy + r * 2.05); ctx.quadraticCurveTo(cx - r, cy + r * 1.1, cx - r, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(cx, cy, r * 0.4, 0, 7); ctx.fill(); ctx.restore();
}

export async function renderPostcardImage(entry, labels) {
  try {
    if (typeof document === "undefined") return null;
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load(`700 40px Poppins`), document.fonts.load(`800 40px Poppins`), document.fonts.load(`500 34px Inter`), document.fonts.load(`italic 500 34px Inter`), document.fonts.load(`700 34px Inter`)]); } catch (e) { /* system fonts */ }
    }
    const hasPhoto = !!entry.photoUrl;
    const [img, logo] = await Promise.all([hasPhoto ? loadImage(entry.photoUrl) : null, loadImage(LOGO_NOBG_B64)]);
    if (hasPhoto && !img) return null; // photo not drawable (no CORS) -> caller falls back to the link
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // brand-blue backdrop with a soft light, like a table top
    ctx.fillStyle = BLUE; ctx.fillRect(0, 0, W, H);
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 100, W * 0.5, H * 0.45, 1100);
    bg.addColorStop(0, "rgba(120,215,245,.30)"); bg.addColorStop(1, "rgba(0,40,60,.28)"); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.translate(0, BAND_TOP); // everything below is laid out for a 1080x1350 band
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";

    // ---- sizes ----
    const BW = 920;
    let fw = 0, fh = 0, ph = 0, pw = 0;
    const B = 22;
    if (img) {
      const s = Math.min(836 / img.naturalWidth, 480 / img.naturalHeight);
      pw = Math.round(img.naturalWidth * s); ph = Math.round(img.naturalHeight * s);
      fw = pw + B * 2; fh = ph + B * 2 + 12;
    }
    let BH;
    if (img) BH = Math.max(560, Math.min(660, 1262 - (48 + fh + 4)));
    else { // no photo: the card is only as tall as its message needs (landscape like a real postcard when short)
      ctx.font = `700 44px ${HEAD}`; const pn = entry.placeName ? wrap(ctx, String(entry.placeName), 438, 2).length : 0;
      ctx.font = `italic 500 31px ${SANS}`; const mn = entry.story ? wrap(ctx, entry.story, 438, 16).length : 0;
      BH = Math.max(640, Math.min(1010, 150 + pn * 54 + 26 + mn * 46 + (entry.displayName ? 74 : 20) + 80));
    }
    const frontTop = 48, frontCy = frontTop + fh / 2;
    const backTop = img ? frontTop + fh + 4 : (1270 - BH) / 2;
    const backCy = backTop + BH / 2;

    // ---- back of the postcard (drawn first: the photo card lies on top of it) ----
    withCard(ctx, W / 2 + (img ? 12 : 0), backCy, BW, BH, img ? 0.028 : -0.012, (w, h) => {
      paperFill(ctx, w, h, 8);
      ctx.save(); rr(ctx, 0, 0, w, h, 8); ctx.clip(); airmailBorder(ctx, w, h, 8, 15); ctx.restore();
      const PADX = 52, DIV = Math.round(w * 0.57), TOP = 56;
      // divider
      ctx.strokeStyle = "rgba(31,51,80,.38)"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(DIV, TOP + 6); ctx.lineTo(DIV, h - 56); ctx.stroke();

      // left: greeting + message + signature (pen ink)
      const LW = DIV - PADX - 34;
      ctx.fillStyle = "rgba(31,51,80,.6)"; ctx.font = `700 19px ${SANS}`; if ("letterSpacing" in ctx) ctx.letterSpacing = "2.5px";
      ctx.fillText(String(labels.greeting || "").normalize("NFD").replace(/[\u0300-\u0344]/g, "").toUpperCase(), PADX, TOP + 26);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      let y = TOP + 26;
      if (entry.placeName) {
        ctx.font = `700 44px ${HEAD}`;
        const pl = wrap(ctx, String(entry.placeName), LW, 2); ctx.fillStyle = INK_PEN;
        for (const ln of pl) { y += 54; ctx.fillText(ln, PADX, y); }
      }
      y += 26;
      const sigH = entry.displayName ? 74 : 20;
      const LH = 46, avail = h - 60 - sigH - y - 24;
      const lines = entry.story ? (() => { ctx.font = `italic 500 31px ${SANS}`; return wrap(ctx, entry.story, LW, Math.max(2, Math.min(img ? 9 : 16, Math.floor(avail / LH)))); })() : [];
      ctx.fillStyle = INK_PEN; ctx.font = `italic 500 31px ${SANS}`;
      for (const ln of lines) { y += LH; ctx.fillText(ln, PADX, y); }
      if (entry.displayName) {
        ctx.save(); ctx.fillStyle = INK_PEN; ctx.font = `italic 600 34px ${SANS}`;
        ctx.fillText(fit(ctx, `— ${entry.displayName}`, LW, 34, 600, SANS, 22), PADX, h - 66); ctx.restore();
      }

      // right: stamp + postmark, address lines (place / song), listen, logo
      const RX = DIV + 40, RW = w - RX - 50;
      drawStamp(ctx, w - 50 - 124, TOP - 12);
      const lineYs = [TOP + 198, TOP + 254, TOP + 310, TOP + 366];
      ctx.strokeStyle = "rgba(31,51,80,.34)"; ctx.lineWidth = 2;
      for (const ly of lineYs) { ctx.beginPath(); ctx.moveTo(RX, ly); ctx.lineTo(RX + RW, ly); ctx.stroke(); }
      const addr = [];
      if (entry.songTitle) addr.push([`♪ ${entry.songTitle}`, `600 31px ${SANS}`, 31, 600, SANS]);
      if (entry.artist) addr.push([entry.artist, `500 29px ${SANS}`, 29, 500, SANS]);
      ctx.fillStyle = INK_PEN;
      addr.slice(0, 4).forEach(([txt, , size, wt, fam], i) => { ctx.fillText(fit(ctx, txt, RW - 6, size, wt, fam, 20), RX + 4, lineYs[i] - 12); });
      if (entry.musicUrl) { // the "listen" call sits on the last address line
        const ly = lineYs[3] - 28;
        ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(RX + 22, ly, 22, 0, 7); ctx.fill();
        ctx.fillStyle = CREAM; ctx.beginPath(); ctx.moveTo(RX + 15, ly - 12); ctx.lineTo(RX + 15, ly + 12); ctx.lineTo(RX + 34, ly); ctx.closePath(); ctx.fill();
        ctx.fillStyle = BLUE; ctx.font = `700 27px ${SANS}`; ctx.fillText(fit(ctx, labels.listen, RW - 66, 27, 700, SANS, 20), RX + 58, ly + 9);
      }
      if (logo) { const lh = 66, lw = lh * logo.naturalWidth / logo.naturalHeight; ctx.globalAlpha = 0.95; ctx.drawImage(logo, w - 54 - lw, h - 52 - lh, lw, lh); ctx.globalAlpha = 1; }
    });

    // ---- front of the postcard: the photo with a white border, held by tape ----
    if (img) {
      withCard(ctx, W / 2 - 8, frontCy, fw, fh, -0.032, (w, h) => {
        ctx.fillStyle = "#fffdf6"; rr(ctx, 0, 0, w, h, 6); ctx.fill();
        ctx.fillStyle = "#e4ded1"; ctx.fillRect(B, B, pw, ph);
        ctx.drawImage(img, B, B, pw, ph);
        ctx.save(); const sh = ctx.createLinearGradient(0, B, 0, B + ph); sh.addColorStop(0, "rgba(255,255,255,.10)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.10)"); ctx.fillStyle = sh; ctx.fillRect(B, B, pw, ph); ctx.restore();
        if (entry.placeName) { // printed caption on the white bottom edge, like a real card front
          ctx.fillStyle = "rgba(42,38,32,.55)"; ctx.font = `700 15px ${SANS}`; if ("letterSpacing" in ctx) ctx.letterSpacing = "3px"; ctx.textAlign = "right";
          ctx.fillText(fit(ctx, String(entry.placeName).normalize("NFD").replace(/[\u0300-\u0344]/g, "").toUpperCase(), w * 0.6, 15, 700, SANS, 12), w - B, h - 12);
          if ("letterSpacing" in ctx) ctx.letterSpacing = "0px"; ctx.textAlign = "left";
        }
      });
      tape(ctx, W / 2 - 8 - fw / 2 + 70, frontTop + 8, -0.62);
      tape(ctx, W / 2 - 8 + fw / 2 - 70, frontTop + 6, 0.55);
    }

    ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = `600 28px ${SANS}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
    ctx.fillText("The Van Web App", W / 2, 1316);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    return await new Promise((resolve) => { try { canvas.toBlob((b) => resolve(b || null), "image/png"); } catch (e) { resolve(null); } });
  } catch (e) {
    return null; // tainted canvas / any drawing error -> link share fallback
  }
}
