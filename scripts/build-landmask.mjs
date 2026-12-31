// Build-time helper: decodes Natural Earth land (110m, public domain, via the
// npm package `world-atlas`) into plain polygon rings and writes src/landmask.json.
// Usage: node scripts/build-landmask.mjs <path to land-110m.json>
import fs from "node:fs";
const src = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const { scale, translate } = src.transform;
// Decode delta-encoded arcs.
const arcs = src.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
});
function ring(indices) {
  const pts = [];
  indices.forEach((i) => {
    const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
    a.forEach((p, k) => { if (pts.length === 0 || k > 0) pts.push(p); });
  });
  // Make longitudes continuous across the 180th meridian (Chukotka, Fiji, the
  // Aleutians…): a ring that crosses it gets longitudes beyond 180, and the
  // engine tests a point at lon, lon+360 and lon-360.
  let prev = null;
  return pts.map(([lo, la]) => {
    let x = lo;
    if (prev !== null) { while (x - prev > 180) x -= 360; while (x - prev < -180) x += 360; }
    prev = x;
    return [Math.round(x * 100) / 100, Math.round(la * 100) / 100];
  });
}
const obj = src.objects.land;
const geoms = obj.type === "GeometryCollection" ? obj.geometries : [obj];
const polys = [];
geoms.forEach((g) => {
  const list = g.type === "MultiPolygon" ? g.arcs : g.type === "Polygon" ? [g.arcs] : [];
  list.forEach((poly) => {
    const rings = poly.map(ring);
    // Antarctica is a pole-closing polygon that cannot be tested this way and
    // no sea route needs it; skip it.
    if (Math.min(...rings[0].map((p) => p[1])) < -80) return;
    polys.push(rings);
  });
});
fs.writeFileSync(new URL("../src/landmask.json", import.meta.url), JSON.stringify(polys));
console.log("polygons:", polys.length, "bytes:", fs.statSync(new URL("../src/landmask.json", import.meta.url)).size);
