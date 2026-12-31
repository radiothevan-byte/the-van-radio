// Global journey planner: turns "origin → destination" into an ordered list of
// legs — road, ferry, or symbolic sea — using ROUTING DATA, not a hard-coded
// list of ports.
//
//  * Road legs come from OpenRouteService (driving-car). The request asks for
//    the per-section "waytype"; sections the router itself marks as FERRY become
//    ferry legs (so a real road+ferry route such as Athens → Dublin switches
//    Van → Ferry → Van on its own, and several switches in one route work).
//    Bridges and road tunnels are ordinary road sections, so they never get a
//    ferry.
//  * When the router finds no road/ferry connection at all (different
//    continents, e.g. Athens → New York) a SYMBOLIC sea leg is drawn over open
//    water only (see seapath.js) and labelled as symbolic — never as a real
//    ferry link.
//  * If the service is unreachable we say so (indicative straight line) instead
//    of pretending the route is real.
import { haversineKm, pathLengthKm, unwrapPath } from "./geo.js";

export const ORS_URL = "https://api.openrouteservice.org/v2/directions/driving-car/geojson";
const WAYTYPE_FERRY = 9; // OpenRouteService waytype value for ferries
const MIN_FERRY_KM = 1.5; // shorter "ferry" runs are routing noise, keep them as road
const DIRECT_SYMBOLIC_KM = 5000; // farther than any road+ferry route the free router accepts
const SYMBOLIC_MIN_KM = 1500; // below this a failed route stays a plain indicative line
const CACHE_PREFIX = "van.route.v2:";
const CACHE_TTL_MS = 30 * 24 * 3600 * 1000;
const NO_ROUTE_TTL_MS = 7 * 24 * 3600 * 1000;
const MIN_GAP_MS = 350; // stay well inside the free tier's per-minute limit

// Douglas–Peucker on [lat, lon] (iterative) — keeps long cached routes small.
export function simplify(coords, tol = 0.0015) {
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    const [ay, ax] = coords[a];
    const [by, bx] = coords[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [py, px] = coords[i];
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return coords.filter((_, i) => keep[i]);
}

function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || Date.now() - v.ts > (v.kind === "no_route" ? NO_ROUTE_TTL_MS : CACHE_TTL_MS)) return null;
    return v;
  } catch (e) { return null; }
}
function writeCache(key, value) {
  try {
    const s = JSON.stringify({ ...value, ts: Date.now() });
    if (s.length < 400000) localStorage.setItem(CACHE_PREFIX + key, s);
  } catch (e) { /* storage full or unavailable: caching is optional */ }
}
const cacheKey = (o, d, radiuses) => [o.lat, o.lon, d.lat, d.lon].map((n) => Number(n).toFixed(4)).join(",") + (radiuses ? "r" + radiuses[0] : "");

// One request at a time with a small gap; after a 429 pause for a minute so we
// respect the free tier instead of hammering it.
let queue = Promise.resolve();
let pausedUntil = 0;
/** Test hook: forget the rate-limit pause. */
export function resetRouterState() { pausedUntil = 0; }
function enqueue(fn) {
  const run = queue.then(() => fn());
  queue = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, MIN_GAP_MS)));
  return run;
}

// Parses an ORS geojson answer into { coords, ferrySpans:[[from,to],…] }.
export function parseOrsRoute(data) {
  const feat = data && data.features && data.features[0];
  const raw = feat && feat.geometry && feat.geometry.coordinates;
  if (!raw || raw.length < 2) return null;
  const coords = raw.map(([lon, lat]) => [lat, lon]);
  const values = (feat.properties && feat.properties.extras && feat.properties.extras.waytypes && feat.properties.extras.waytypes.values) || [];
  const spans = [];
  values.forEach(([a, b, v]) => {
    if (v !== WAYTYPE_FERRY) return;
    const last = spans[spans.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else spans.push([a, b]);
  });
  const ferrySpans = spans.filter(([a, b]) => pathLengthKm(coords.slice(a, b + 1)) >= MIN_FERRY_KM);
  return { coords, ferrySpans };
}

// Cuts one routed path into road / ferry legs that share their boundary points.
export function splitLegs(coords, ferrySpans) {
  const legs = [];
  let cursor = 0;
  ferrySpans.forEach(([a, b]) => {
    if (a > cursor) legs.push({ kind: "road", coords: coords.slice(cursor, a + 1), ready: true });
    legs.push({ kind: "ferry", coords: coords.slice(a, b + 1), ready: true, real: true });
    cursor = b;
  });
  if (cursor < coords.length - 1 || !legs.length) legs.push({ kind: "road", coords: coords.slice(cursor), ready: true });
  return legs;
}

// Result: { ok:true, coords, ferrySpans } | { ok:false, kind:"no_route"|"unavailable" }
export async function fetchRoute(origin, dest, { apiKey, fetchImpl, retryWideSnap = true, extraWide = false, diag } = {}) {
  const note = (what) => { if (diag) diag.push(what); };
  if (!apiKey || String(apiKey).includes("PASTE_")) return { ok: false, kind: "unavailable" };
  const f = fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!f) return { ok: false, kind: "unavailable" };

  async function request(radiuses) {
    const key = cacheKey(origin, dest, radiuses);
    const hit = readCache(key);
    if (hit) return hit.kind === "no_route" ? { ok: false, kind: "no_route" } : { ok: true, coords: hit.coords, ferrySpans: hit.ferrySpans };
    if (Date.now() < pausedUntil) { note("HTTP 429 (paused)"); return { ok: false, kind: "unavailable" }; }
    return enqueue(async () => {
      try {
        const body = { coordinates: [[origin.lon, origin.lat], [dest.lon, dest.lat]], extra_info: ["waytype"] };
        if (radiuses) body.radiuses = radiuses;
        const res = await f(ORS_URL, {
          method: "POST",
          headers: { Authorization: apiKey, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.status === 429) { pausedUntil = Date.now() + 60000; note("HTTP 429"); return { ok: false, kind: "unavailable" }; }
        if (res.status >= 500) { note("HTTP " + res.status); return { ok: false, kind: "unavailable" }; }
        if (!res.ok) {
          note("HTTP " + res.status);
          // 400/404 with a routing error code = the router looked and found nothing
          writeCache(key, { kind: "no_route" });
          return { ok: false, kind: "no_route" };
        }
        const parsed = parseOrsRoute(await res.json());
        if (!parsed) return { ok: false, kind: "no_route" };
        // Only very long international routes are thinned (≈90 m tolerance);
        // everything else — every Greek route — keeps the router's full detail.
        const big = parsed.coords.length > 4000 && pathLengthKm(parsed.coords) > 1200;
        const coords = big ? simplify(parsed.coords, 0.0008) : parsed.coords;
        // spans are indices into the ORIGINAL coords; remap onto the simplified ones
        let ferrySpans = parsed.ferrySpans;
        if (coords !== parsed.coords && ferrySpans.length) {
          const want = new Set();
          ferrySpans.forEach(([a, b]) => { want.add(parsed.coords[a].join()); want.add(parsed.coords[b].join()); });
          const pos = new Map();
          coords.forEach((c, i) => { const k = c.join(); if (want.has(k)) pos.set(k, i); });
          ferrySpans = ferrySpans.map(([a, b]) => [pos.get(parsed.coords[a].join()), pos.get(parsed.coords[b].join())]).filter(([a, b]) => a != null && b != null);
        }
        const out = { ok: true, coords, ferrySpans };
        writeCache(key, { kind: "route", coords, ferrySpans });
        return out;
      } catch (err) {
        note("network");
        return { ok: false, kind: "unavailable" };
      }
    });
  }

  const first = await request(null);
  if (first.ok || first.kind === "unavailable" || !retryWideSnap) return first;
  const second = await request([3000, 3000]);
  // Shore points taken from a coarse land mask can sit several km from the
  // nearest road: one last, wider attempt (only asked for by those callers).
  if (second.ok || second.kind === "unavailable" || !extraWide) return second;
  // radiuses -1 = no snapping limit (shore points from a coarse mask)
  return request([-1, -1]);
}

// Safety net for routers that route over a ferry without flagging it: ferry
// geometry is a few long straight strokes over open water (roads have a point
// every few hundred metres), so a stroke of 4 km or more whose sample points
// lie on water per the land mask is a ferry.
export async function ferrySpansByGeometry(coords, getSea) {
  const long = [];
  for (let i = 1; i < coords.length; i++) {
    if (haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]) >= 4) long.push(i);
  }
  if (!long.length || !getSea) return [];
  const sea = await getSea();
  const spans = [];
  long.forEach((i) => {
    const [a, b] = [coords[i - 1], coords[i]];
    let wet = 0;
    [0.25, 0.5, 0.75].forEach((f) => { if (sea.isOcean(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)) wet++; });
    if (wet < 2) return;
    const last = spans[spans.length - 1];
    if (last && i - 1 - last[1] <= 3) last[1] = i; else spans.push([i - 1, i]);
  });
  return spans.filter(([a, b]) => pathLengthKm(coords.slice(a, b + 1)) >= MIN_FERRY_KM);
}

const straight = (a, b) => [[a.lat, a.lon], [b.lat, b.lon]];

// Chains legs end-to-end and unwraps longitudes so a route crossing the 180th
// meridian is one continuous line (never wrapped around the whole map).
function chain(legs) {
  let lon = null;
  return legs.map((leg) => {
    const coords = unwrapPath(leg.coords, lon);
    lon = coords[coords.length - 1][1];
    return { ...leg, coords };
  });
}

/**
 * planJourney(origin, dest, deps)
 *   deps.apiKey      OpenRouteService key
 *   deps.fetchImpl   fetch (injectable for tests)
 *   deps.getSea      () => Promise<sea engine>  (lazy; only symbolic journeys load it)
 *   deps.homePort    {lat, lon, name} — departure harbour for symbolic crossings
 *                    from the origin (the existing Athens → Piraeus logic)
 * → { legs:[{kind:"road"|"ferry"|"symbolic", coords, ready, real?, symbolic?}],
 *     symbolic, hasSea, indicative, status }
 */
export async function planJourney(origin, dest, deps = {}) {
  const diag = [];
  const common = { apiKey: deps.apiKey, fetchImpl: deps.fetchImpl, diag };
  const km = haversineKm(origin.lat, origin.lon, dest.lat, dest.lon);
  const routeLegs = async (r) => {
    let spans = r.ferrySpans;
    if (!spans.length && deps.getSea && pathLengthKm(r.coords) > 100) {
      try { spans = await ferrySpansByGeometry(r.coords, deps.getSea); } catch (e) { spans = []; }
    }
    return splitLegs(r.coords, spans);
  };
  const done = (legs, extra = {}) => {
    const l = chain(legs);
    return {
      legs: l,
      symbolic: l.some((x) => x.kind === "symbolic"),
      hasSea: l.some((x) => x.kind !== "road"),
      indicative: l.some((x) => !x.ready),
      status: l.every((x) => x.ready) ? "ready" : "unavailable",
      diag: [...new Set(diag)],
      ...extra,
    };
  };

  // Symbolic crossing: head road leg (origin → home harbour), the sea leg over
  // open water, then a tail road leg from the shore to the destination. Road
  // pieces that the router cannot give stay honest dashed lines (ready:false).
  async function symbolicPlan(sameLandAllowed) {
    try {
      const sea = await deps.getSea();
      const homeId = sea.landmassOf(origin.lat, origin.lon);
      const destId = sea.landmassOf(dest.lat, dest.lon);
      if (!sameLandAllowed && homeId !== -1 && destId !== -1 && homeId === destId) return null;
      const home = deps.homePort || origin;
      const crossing = sea.coastalSeaPath([home.lat, home.lon], dest.lat, dest.lon);
      if (!crossing) return null;
      const legs = [];
      if (haversineKm(origin.lat, origin.lon, home.lat, home.lon) >= 1) {
        const l1 = await fetchRoute(origin, home, { ...common, retryWideSnap: true });
        if (l1.ok) (await routeLegs(l1)).forEach((x) => legs.push(x));
        else legs.push({ kind: "road", coords: straight(origin, home), ready: false });
      }
      legs.push({ kind: "symbolic", coords: crossing.path, ready: true, symbolic: true });
      const tail = { lat: crossing.port.lat, lon: crossing.port.lon };
      if (haversineKm(tail.lat, tail.lon, dest.lat, dest.lon) > 3) {
        const l3 = await fetchRoute(tail, dest, { ...common, retryWideSnap: true, extraWide: true });
        if (l3.ok) (await routeLegs(l3)).forEach((x) => legs.push(x));
        else legs.push({ kind: "road", coords: straight(tail, dest), ready: false });
      }
      return done(legs);
    } catch (err) {
      console.error("Symbolic sea route unavailable:", err);
      return null;
    }
  }

  // A short sea hop the router could not give us (no ferry in its data, or the
  // service failed): road to the coast, a ship over the gap (labelled
  // symbolic — it is not from routing data), road on the other side.
  async function crossingPlan() {
    try {
      const sea = await deps.getSea();
      const c = sea.crossingNear(origin, dest);
      if (!c) return null;
      const legs = [];
      const a = { lat: c.from.lat, lon: c.from.lon };
      const l1 = await fetchRoute(origin, a, { ...common, retryWideSnap: true, extraWide: true });
      if (l1.ok) (await routeLegs(l1)).forEach((x) => legs.push(x));
      else legs.push({ kind: "road", coords: straight(origin, a), ready: false });
      legs.push({ kind: "symbolic", coords: c.path, ready: true, symbolic: true });
      const b = { lat: c.to.lat, lon: c.to.lon };
      if (!c.inWater && haversineKm(b.lat, b.lon, dest.lat, dest.lon) > 3) {
        const l3 = await fetchRoute(b, dest, { ...common, retryWideSnap: true, extraWide: true });
        if (l3.ok) (await routeLegs(l3)).forEach((x) => legs.push(x));
        else legs.push({ kind: "road", coords: straight(b, dest), ready: false });
      }
      return done(legs);
    } catch (err) {
      console.error("Sea crossing unavailable:", err);
      return null;
    }
  }

  // Beyond the router's own distance limit (~6000 km of road) there is no
  // routable road/ferry link, so the journey goes straight to the symbolic
  // crossing (ship to the nearest coast, van for the rest) instead of
  // depending on how the router words its refusal. Always labelled symbolic.
  if (km > DIRECT_SYMBOLIC_KM && deps.getSea) {
    const sym = await symbolicPlan(true);
    if (sym) return sym;
  }

  const r = await fetchRoute(origin, dest, { ...common, retryWideSnap: true });
  if (r.ok) return done(await routeLegs(r));

  // No real route (no link in the router's data, or the service failed): use
  // the land mask to put the ship where there is sea — a short hop if the
  // destination is just across the water, else the symbolic world crossing.
  if (deps.getSea) {
    const hop = await crossingPlan();
    if (hop) return hop;
    if (km >= SYMBOLIC_MIN_KM) {
      const sym = await symbolicPlan(false);
      if (sym) return sym;
    }
  }
  return done([{ kind: "road", coords: straight(origin, dest), ready: false }], { status: "unavailable" });
}
