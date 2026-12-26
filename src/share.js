// Native share sheet when the browser has one, otherwise copy the link.
// Resolves to "shared" | "copied" | "cancelled" | "failed". Never throws.
export async function shareLink({ title, text, url }) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title, text, url });
      return "shared";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled"; // person closed the share sheet
    // any other share error: fall through to copying the link
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      return "copied";
    }
  } catch (e) { /* try the legacy path */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = url;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok ? "copied" : "failed";
  } catch (e) {
    return "failed";
  }
}

// Can this browser hand an image FILE to the native share sheet? (Mobile Chrome/Safari yes; most desktops no.)
export function canShareImages() {
  try {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
    return navigator.canShare({ files: [new File([new Blob(["x"], { type: "image/png" })], "postcard.png", { type: "image/png" })] });
  } catch (e) { return false; }
}

// Share a picture through the native sheet (the link goes in the caption, since some apps drop `url`
// when a file is attached). Resolves to "shared" | "cancelled" | "failed". Never throws.
// Call it straight from the click with an already-rendered blob so the browser still sees the tap.
export async function shareImage({ blob, filename, title, text, url }) {
  try {
    if (!blob) return "failed";
    const file = new File([blob], filename || "postcard.png", { type: "image/png" });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) return "failed";
    await navigator.share({ files: [file], title, text: url ? `${text} ${url}` : text });
    return "shared";
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
    return "failed";
  }
}

// Absolute, shareable links. Journey ids are the numbers from "#N" in the sheet.
export function journeyShareUrl(id) {
  return `${window.location.origin}/journey/${encodeURIComponent(id)}`;
}
export function postcardShareUrl(id) {
  return `${window.location.origin}/postcard/${encodeURIComponent(id)}`;
}
export function routeShareUrl(id) {
  return `${window.location.origin}/route/${encodeURIComponent(id)}`;
}

// Labels for the share pictures, in the current language (t = the app's translate function).
export function shareLabels(t) {
  return {
    songTitle: t("pc.songTitlePh"), songLabel: t("share.songLabel"), artist: t("pc.artistPh"), listen: t("atlas.listen").replace(/\s*↗\s*$/, ""),
    kicker: "Pick the Route", greeting: t("share.greeting"), destination: t("route.destinationLabel"), message: t("route.messageLabel"), story: t("share.storyLabel"), from: t("share.fromLabel"),
  };
}

// ---- share pictures: rendered once per entry, shared by the card and the player ----
// The picture is warmed up while a card / player is open, and a share tap that comes before it is ready
// simply waits for it (instead of falling back to a bare link that would carry none of the entry's details).
const shareImgCache = new Map();
let shareImgQueue = Promise.resolve();
export function getShareImage(kind, entry, labels, render, urgent = false) {
  const key = [kind, entry.id, entry.photoUrl, entry.story, entry.placeName, entry.songTitle, entry.artist, entry.displayName, labels && labels.kicker, labels && labels.message].join("\u0001");
  let task = shareImgCache.get(key);
  if (!task) {
    task = { run: null, p: null };
    // each picture is drawn once; run() starts it right away (a share tap), the queue reaches it later otherwise
    task.run = () => (task.started || (task.started = Promise.resolve().then(() => render(entry, labels)).catch(() => null)));
    // warm-ups go one at a time: several 1080x1920 canvases at once can exhaust a phone's graphics memory
    task.p = shareImgQueue.then(() => task.run());
    shareImgQueue = task.p.then(() => null, () => null);
    shareImgCache.set(key, task);
    if (shareImgCache.size > 8) shareImgCache.delete(shareImgCache.keys().next().value);
    task.p.then((b) => { if (!b && shareImgCache.get(key) === task) shareImgCache.delete(key); });
  }
  return urgent ? task.run() : task.p;
}

// Plain-text version of an entry, for the link fallback (so the message and name are never lost).
export function entryShareText(entry, intro) {
  const lines = [];
  if (entry.placeName) lines.push(`📍 ${entry.placeName}`);
  const song = [entry.songTitle, entry.artist].filter(Boolean).join(" — ");
  if (song) lines.push(`🎵 ${song}`);
  if (entry.story) lines.push(`“${entry.story}”`);
  if (entry.displayName) lines.push(`— ${entry.displayName}`);
  if (intro) lines.push("", intro);
  return lines.join("\n");
}
