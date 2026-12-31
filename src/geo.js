// Small geographic helpers shared by the global route planner and the maps.
// Everything here is pure (no DOM, no Leaflet) so it can be unit-tested in Node.

const R_EARTH_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function haversineKm(aLat, aLon, bLat, bLon) {
  const dLat = rad(bLat - aLat);
  const dLon = rad(bLon - aLon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(x)));
}

// Length (km) of a [lat, lon] polyline.
export function pathLengthKm(coords) {
  let sum = 0;
  for (let i = 1; i < coords.length; i++) sum += haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  return sum;
}

// Normalises a longitude difference to (-180, 180].
export function lonDelta(fromLon, toLon) {
  let d = (toLon - fromLon) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

// Makes a path's longitudes continuous: a path that crosses the 180th meridian
// (…178, 179, -179…) becomes (…178, 179, 181…), so it is drawn as ONE line
// instead of being wrapped across the whole map. `startLon` lets consecutive
// legs continue from where the previous leg ended.
export function unwrapPath(coords, startLon) {
  if (!coords || !coords.length) return coords || [];
  const out = [];
  let prev = Number.isFinite(startLon) ? startLon : coords[0][1];
  coords.forEach(([lat, lon], i) => {
    const ref = i === 0 && !Number.isFinite(startLon) ? lon : prev;
    const unwrapped = ref + lonDelta(ref, lon);
    out.push([lat, unwrapped]);
    prev = unwrapped;
  });
  return out;
}

// Great-circle intermediate points (n segments), longitudes unwrapped relative
// to the start so the result is continuous across the antimeridian.
export function greatCircle(aLat, aLon, bLat, bLon, n = 32) {
  const d = haversineKm(aLat, aLon, bLat, bLon) / R_EARTH_KM;
  if (d < 1e-9) return [[aLat, aLon]];
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(rad(aLat)) * Math.cos(rad(aLon)) + B * Math.cos(rad(bLat)) * Math.cos(rad(bLon));
    const y = A * Math.cos(rad(aLat)) * Math.sin(rad(aLon)) + B * Math.cos(rad(bLat)) * Math.sin(rad(bLon));
    const z = A * Math.sin(rad(aLat)) + B * Math.sin(rad(bLat));
    pts.push([deg(Math.atan2(z, Math.sqrt(x * x + y * y))), deg(Math.atan2(y, x))]);
  }
  return unwrapPath(pts, aLon);
}

// Interpolates a point at fraction t (0–1) along a path (planar in lat/lon,
// which is what the maps draw). Longitudes are expected to be unwrapped.
export function pointAlong(coords, t) {
  if (!coords || coords.length < 2) return coords ? coords[0] : null;
  const dists = [0];
  for (let i = 1; i < coords.length; i++) {
    dists.push(dists[i - 1] + Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]));
  }
  const target = Math.min(1, Math.max(0, t)) * dists[dists.length - 1];
  for (let i = 1; i < dists.length; i++) {
    if (dists[i] >= target) {
      const segT = dists[i] > dists[i - 1] ? (target - dists[i - 1]) / (dists[i] - dists[i - 1]) : 0;
      return [
        coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * segT,
        coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * segT,
      ];
    }
  }
  return coords[coords.length - 1];
}

// Extent of a set of [lat, lon] points → [[south, west], [north, east]].
export function boundsOf(coords) {
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  coords.forEach(([la, lo]) => { s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, lo); e = Math.max(e, lo); });
  return [[s, w], [n, e]];
}
