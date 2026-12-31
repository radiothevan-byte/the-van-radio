// Symbolic sea routes for journeys that have no real road/ferry link
// (e.g. Athens → New York). There is no hard-coded list of Greek (or any)
// ports here: the path is found on a lattice of OCEAN cells derived from a
// bundled land mask (Natural Earth 110m, public domain), so a symbolic ship
// can never sail across land. A handful of world-scale sea gateways (straits
// and canals that a coarse mask cannot represent) are added as explicit
// links. Nothing here is a real ferry timetable — callers label it as a
// symbolic musical route.
import { haversineKm, lonDelta, greatCircle, unwrapPath } from "./geo.js";

const STEP = 2; // lattice spacing in degrees
const LAT_MIN = -78;
const LAT_MAX = 72; // keeps symbolic ships out of the (ice-bound) Arctic Ocean

// Straits & canals too narrow for a 110m mask / 2° lattice. Each chain is a
// centre line; its two ends link to the nearest ocean lattice nodes.
const GATEWAYS = [
  // Gibraltar
  [[36.05, -6.4], [35.95, -5.6], [36.05, -4.8]],
  // Suez Canal → Red Sea → Bab-el-Mandeb → Gulf of Aden
  [[31.9, 32.3], [31.3, 32.35], [30.0, 32.55], [28.5, 33.0], [27.3, 34.0], [25.0, 35.2], [22.0, 37.2], [19.0, 38.8], [16.0, 40.3], [13.5, 42.2], [12.6, 43.3], [12.2, 45.0]],
  // Strait of Malacca → Singapore Strait
  [[6.5, 97.0], [5.0, 98.8], [3.0, 100.5], [2.0, 101.9], [1.2, 103.7], [1.5, 105.5]],
  // Panama Canal
  [[10.2, -79.9], [9.3, -79.9], [9.0, -79.6], [8.0, -79.3]],
];

export function createSeaEngine(polys) {
  // ---- land mask ----
  const polygons = polys.map((rings, id) => {
    let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
    rings[0].forEach(([lo, la]) => { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); });
    return { id, rings, bbox: [w, s, e, n] };
  });
  function inRing(ring, lon, lat) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  // Id of the landmass containing the point, or -1 for water.
  function landIdAt(lat, lon) {
    let base = lon;
    while (base > 180) base -= 360;
    while (base < -180) base += 360;
    for (const p of polygons) {
      const [w, s, e, n] = p.bbox;
      if (lat < s || lat > n) continue;
      // rings that cross the antimeridian carry longitudes beyond ±180
      for (const lo of [base, base + 360, base - 360]) {
        if (lo < w || lo > e) continue;
        if (!inRing(p.rings[0], lo, lat)) continue;
        let inHole = false;
        for (let k = 1; k < p.rings.length; k++) if (inRing(p.rings[k], lo, lat)) { inHole = true; break; }
        if (!inHole) return p.id;
      }
    }
    return -1;
  }
  const isOcean = (lat, lon) => landIdAt(lat, lon) === -1;

  // Landmass a point belongs to; coastal points that the coarse mask puts a
  // little offshore are matched to the nearest landmass within ~0.6°.
  function landmassOf(lat, lon) {
    const direct = landIdAt(lat, lon);
    if (direct !== -1) return direct;
    for (const r of [0.15, 0.3, 0.6]) {
      for (let a = 0; a < 360; a += 30) {
        const id = landIdAt(lat + r * Math.sin((a * Math.PI) / 180), lon + r * Math.cos((a * Math.PI) / 180));
        if (id !== -1) return id;
      }
    }
    return -1;
  }

  // ---- ocean lattice (lazy) ----
  const cols = 360 / STEP;
  const rows = Math.floor((LAT_MAX - LAT_MIN) / STEP) + 1;
  let oceanGrid = null;
  const nodeLat = (r) => LAT_MIN + r * STEP;
  const nodeLon = (c) => -180 + c * STEP;
  function ensureGrid() {
    if (oceanGrid) return;
    oceanGrid = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) oceanGrid[r * cols + c] = isOcean(nodeLat(r), nodeLon(c)) ? 1 : 0;
  }
  const idx = (r, c) => r * cols + ((c + cols) % cols);

  // Is the straight segment between two nearby points open water? (sampled)
  function segmentOpen(aLat, aLon, bLat, bLon, skipKm = 0) {
    const dLon = lonDelta(aLon, bLon);
    const len = haversineKm(aLat, aLon, bLat, bLon);
    const n = Math.max(2, Math.ceil(len / 25));
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const d = f * len;
      if (skipKm && (d < skipKm || len - d < skipKm)) continue;
      if (!isOcean(aLat + (bLat - aLat) * f, aLon + dLon * f)) return false;
    }
    return true;
  }

  // Same test along the great-circle arc that will actually be drawn.
  function arcOpen(a, b, skipKm = 0) {
    const len = haversineKm(a[0], a[1], b[0], b[1]);
    const pts = greatCircle(a[0], a[1], b[0], b[1], Math.max(2, Math.ceil(len / 25)));
    for (let i = 0; i < pts.length; i++) {
      const d = (i / (pts.length - 1)) * len;
      if (skipKm && (d < skipKm || len - d < skipKm)) continue;
      if (!isOcean(pts[i][0], pts[i][1])) return false;
    }
    return true;
  }

  // Graph: lattice nodes 0..cols*rows-1, then one extra node per gateway point.
  let gwNodes = null; // [{lat, lon, links: [{to, km}]}]
  function ensureGateways() {
    if (gwNodes) return;
    ensureGrid();
    gwNodes = [];
    GATEWAYS.forEach((chain) => {
      const first = gwNodes.length;
      chain.forEach(([lat, lon], i) => {
        gwNodes.push({ lat, lon, links: [] });
        if (i > 0) {
          const a = gwNodes[first + i - 1];
          const b = gwNodes[first + i];
          const km = haversineKm(a.lat, a.lon, b.lat, b.lon);
          a.links.push({ to: cols * rows + first + i, km });
          b.links.push({ to: cols * rows + first + i - 1, km });
        }
      });
      [first, gwNodes.length - 1].forEach((gi) => {
        const g = gwNodes[gi];
        // link to the nearest few open-water lattice nodes
        const cand = [];
        for (let r = 0; r < rows; r++) {
          if (Math.abs(nodeLat(r) - g.lat) > 4.5) continue;
          for (let c = 0; c < cols; c++) {
            if (!oceanGrid[idx(r, c)]) continue;
            if (Math.abs(lonDelta(nodeLon(c), g.lon)) > 4.5) continue;
            cand.push({ r, c, km: haversineKm(g.lat, g.lon, nodeLat(r), nodeLon(c)) });
          }
        }
        cand.sort((x, y) => x.km - y.km);
        cand.slice(0, 3).forEach((k) => {
          const li = idx(k.r, k.c);
          g.links.push({ to: li, km: k.km });
          gwNodes[gi]._back = gwNodes[gi]._back || [];
          gwNodes[gi]._back.push({ lattice: li, to: cols * rows + gi, km: k.km });
        });
      });
    });
  }
  const gwBack = new Map(); // lattice node → links to gateway nodes
  function buildGwBack() {
    gwBack.clear();
    gwNodes.forEach((g, gi) => (g._back || []).forEach((b) => {
      if (!gwBack.has(b.lattice)) gwBack.set(b.lattice, []);
      gwBack.get(b.lattice).push({ to: cols * rows + gi, km: b.km });
    }));
  }

  const edgeCache = new Map();
  function edgeOpen(a, b) {
    const key = a < b ? a * 1e6 + b : b * 1e6 + a;
    let v = edgeCache.get(key);
    if (v === undefined) {
      const ar = Math.floor(a / cols), ac = a % cols, br = Math.floor(b / cols), bc = b % cols;
      v = segmentOpen(nodeLat(ar), nodeLon(ac), nodeLat(br), nodeLon(bc));
      edgeCache.set(key, v);
    }
    return v;
  }

  function nodePos(i) {
    if (i >= cols * rows) { const g = gwNodes[i - cols * rows]; return [g.lat, g.lon]; }
    return [nodeLat(Math.floor(i / cols)), nodeLon(i % cols)];
  }
  function neighbours(i) {
    const out = [];
    if (i >= cols * rows) {
      gwNodes[i - cols * rows].links.forEach((l) => out.push(l));
      return out;
    }
    const r = Math.floor(i / cols), c = i % cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr;
        if (nr < 0 || nr >= rows) continue;
        const j = idx(nr, c + dc);
        if (!oceanGrid[j]) continue;
        if (!edgeOpen(i, j)) continue;
        const [la1, lo1] = nodePos(i);
        const [la2, lo2] = nodePos(j);
        out.push({ to: j, km: haversineKm(la1, lo1, la2, lo2) });
      }
    }
    (gwBack.get(i) || []).forEach((l) => out.push(l));
    return out;
  }

  // Nearest open-water lattice nodes to a point, reachable by a straight line
  // that is open water except within `skipKm` of the point itself (the coast).
  function anchorsFor(lat, lon, count = 4) {
    ensureGateways();
    const cand = [];
    for (let r = 0; r < rows; r++) {
      if (Math.abs(nodeLat(r) - lat) > 8) continue;
      for (let c = 0; c < cols; c++) {
        if (!oceanGrid[idx(r, c)]) continue;
        if (Math.abs(lonDelta(nodeLon(c), lon)) > 8) continue;
        cand.push({ i: idx(r, c), km: haversineKm(lat, lon, nodeLat(r), nodeLon(c)) });
      }
    }
    cand.sort((a, b) => a.km - b.km);
    const ok = [];
    for (const k of cand) {
      const [nla, nlo] = nodePos(k.i);
      if (arcOpen([lat, lon], [nla, nlo], 25)) ok.push(k);
      if (ok.length >= count) break;
    }
    return ok;
  }

  // A* from `from` to `to` (both [lat, lon]); returns unwrapped [lat, lon][]
  // starting and ending exactly at the given points, or null.
  function seaPath(from, to) {
    ensureGateways();
    buildGwBack();
    const starts = anchorsFor(from[0], from[1]);
    const ends = anchorsFor(to[0], to[1]);
    if (!starts.length || !ends.length) return null;
    const endKm = new Map(ends.map((e) => [e.i, e.km]));
    const N = cols * rows + gwNodes.length;
    const g = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    // tiny binary heap
    const heap = [];
    const push = (node, f) => { heap.push([f, node]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const h = (i) => { const [la, lo] = nodePos(i); return haversineKm(la, lo, to[0], to[1]); };
    starts.forEach((s) => { g[s.i] = s.km; push(s.i, s.km + h(s.i)); });
    let best = null, bestCost = Infinity;
    while (heap.length) {
      const [f, u] = pop();
      if (f >= bestCost) break;
      if (done[u]) continue;
      done[u] = 1;
      if (endKm.has(u)) {
        const total = g[u] + endKm.get(u);
        if (total < bestCost) { bestCost = total; best = u; }
      }
      neighbours(u).forEach(({ to: v, km }) => {
        const nd = g[u] + km;
        if (nd < g[v]) { g[v] = nd; prev[v] = u; push(v, nd + h(v)); }
      });
    }
    if (best === null) return null;
    const nodes = [];
    for (let u = best; u !== -1; u = prev[u]) nodes.push(u);
    nodes.reverse();
    const pts = [from, ...nodes.map(nodePos), to];
    return smooth(unwrapPath(pts, from[1]));
  }

  // Drop lattice nodes that are not needed (open water between their
  // neighbours) so the symbolic line is not a staircase, then round the
  // corners with great-circle sampling.
  function smooth(path) {
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      while (j > i + 1) {
        if (arcOpen(path[i], path[j], 25) && !crossesGateway(path[i], path[j])) break;
        j--;
      }
      out.push(path[j]);
      i = j;
    }
    // densify with great circles so the line curves the way a real sea route does
    const dense = [];
    for (let k = 0; k < out.length - 1; k++) {
      const seg = greatCircle(out[k][0], out[k][1], out[k + 1][0], out[k + 1][1], Math.max(2, Math.ceil(haversineKm(out[k][0], out[k][1], out[k + 1][0], out[k + 1][1]) / 150)));
      seg.forEach((p, m) => { if (k === 0 || m > 0) dense.push(p); });
    }
    return unwrapPath(dense, path[0][1]);
  }
  // Shortcuts must not jump over a gateway centre line (they would cut the
  // corner across land, which the open-water test would already reject, but a
  // canal is not "open water" to the mask, so keep its nodes).
  function crossesGateway(a, b) {
    return GATEWAYS.some((chain) => chain.some(([la, lo]) => {
      const dAB = haversineKm(a[0], a[1], b[0], b[1]);
      return haversineKm(a[0], a[1], la, lo) + haversineKm(la, lo, b[0], b[1]) < dAB + 20 && dAB > 0 && haversineKm(la, lo, a[0], a[1]) > 5;
    }));
  }

  // Open-water points near a destination, nearest first. A point that the mask
  // already shows as water (a tiny island, a harbour) is its own candidate.
  // Inland destinations (Mexico City, Denver, Nairobi…) widen the search up to
  // ~15° so the ship goes to the nearest coast and the van drives the rest.
  function offshoreCandidates(lat, lon, limit = 8) {
    if (isOcean(lat, lon)) return [{ lat, lon, km: 0, inWater: true }];
    const out = [];
    for (let r = 0.05; r <= 15 && out.length < limit; r += r < 3 ? 0.05 : 0.25) {
      for (let a = 0; a < 360 && out.length < limit; a += 15) {
        const la = lat + r * Math.sin((a * Math.PI) / 180);
        if (la < -78 || la > 72) continue;
        const lo = lon + (r * Math.cos((a * Math.PI) / 180)) / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        if (!isOcean(la, lo)) continue;
        const km = haversineKm(lat, lon, la, lo);
        if (out.some((c) => haversineKm(c.lat, c.lon, la, lo) < 150)) continue;
        out.push({ lat: la, lon: lo, km, inWater: false });
      }
    }
    return out;
  }

  // Symbolic sea path from a departure point to the sea next to a
  // destination. Up to three nearby coast points are tried; the one with the
  // shortest ship + drive wins (so Mexico City picks the Gulf coast, not a
  // Pacific port that would need the Panama Canal).
  function coastalSeaPath(from, destLat, destLon) {
    const cands = offshoreCandidates(destLat, destLon, 14)
      .map((c) => ({ c, est: haversineKm(from[0], from[1], c.lat, c.lon) + 1.4 * c.km }))
      .sort((a, b) => a.est - b.est)
      .slice(0, 3);
    let best = null;
    for (const { c } of cands) {
      const path = seaPath(from, [c.lat, c.lon]);
      if (!path) continue;
      const cost = pathKm(path) + 1.4 * c.km;
      if (!best || cost < best.cost) best = { path, port: c, cost };
    }
    if (!best) return null;
    // Walk from the offshore point toward the destination to the last water
    // point before land (the shore): that is where the ship docks and the van
    // takes over, so the road leg starts next to a real road, not out at sea.
    const port = { ...best.port };
    if (!port.inWater) {
      const total = haversineKm(port.lat, port.lon, destLat, destLon);
      const dLon = lonDelta(port.lon, destLon);
      let last = [port.lat, port.lon];
      for (let d = 4; d < total; d += 4) {
        const f = d / total;
        const la = port.lat + (destLat - port.lat) * f, lo = port.lon + dLon * f;
        if (!isOcean(la, lo)) break;
        last = [la, lo];
      }
      if (haversineKm(last[0], last[1], port.lat, port.lon) > 1) {
        best.path = unwrapPath([...best.path, last], best.path[0][1]);
        port.lat = last[0]; port.lon = last[1];
      }
    }
    return { path: best.path, port };
  }
  function pathKm(p) { let t = 0; for (let i = 1; i < p.length; i++) t += haversineKm(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]); return t; }

  // Short sea hop between two landmasses (Calais → Dover, Peloponnese →
  // Kythira): the coast point of the ORIGIN's landmass nearest to the
  // destination, and the matching shore (or the island itself when the mask is
  // too coarse to show it). Used when the router gives no real ferry link.
  function crossingNear(origin, dest, maxGapKm = 450) {
    const oId = landmassOf(origin.lat, origin.lon);
    if (oId === -1) return null;
    const direct = landIdAt(dest.lat, dest.lon);
    if (direct === oId) return null;
    const nearest = (ring, lat, lon) => {
      let best = null;
      ring.forEach(([lo, la]) => {
        const d = haversineKm(lat, lon, la, lo);
        if (!best || d < best.d) best = { lat: la, lon: ((lo + 540) % 360) - 180, d };
      });
      return best;
    };
    const u = nearest(polygons[oId].rings[0], dest.lat, dest.lon);
    let v;
    let inWater = false;
    if (direct === -1) {
      // The mask shows open water at the destination: a small island it is too
      // coarse to draw — unless it is simply a coastal point of the mainland.
      if (u.d < 25) return null;
      v = { lat: dest.lat, lon: dest.lon };
      inWater = true;
    } else {
      v = nearest(polygons[direct].rings[0], u.lat, u.lon);
    }
    const gap = haversineKm(u.lat, u.lon, v.lat, v.lon);
    if (gap > maxGapKm || gap < 1) return null;
    if (!arcOpen([u.lat, u.lon], [v.lat, v.lon], Math.min(25, gap / 3))) return null;
    return { from: u, to: v, inWater, path: greatCircle(u.lat, u.lon, v.lat, v.lon, Math.max(2, Math.ceil(gap / 15))), gapKm: gap };
  }

  return { crossingNear, landIdAt, landmassOf, isOcean, seaPath, coastalSeaPath, offshoreCandidates, segmentOpen, arcOpen };
}

let enginePromise = null;
// Lazily loads the bundled mask (only intercontinental journeys ever need it).
export function getSeaEngine() {
  if (!enginePromise) {
    enginePromise = import("./landmask.json").then((m) => createSeaEngine(m.default || m));
  }
  return enginePromise;
}
