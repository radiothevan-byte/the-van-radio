// Node test for the global journey planner (no browser): real land mask + a
// mocked OpenRouteService. Run: node scripts/tests/test_global_planner.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { planJourney, parseOrsRoute, splitLegs } from "../../src/journeyplan.js";
import { createSeaEngine } from "../../src/seapath.js";
import { haversineKm, pathLengthKm } from "../../src/geo.js";

const polys = JSON.parse(fs.readFileSync(new URL("../../src/landmask.json", import.meta.url), "utf8"));
const sea = createSeaEngine(polys);
const ATHENS = { lat: 37.9838, lon: 23.7275 };
const PIRAEUS = { name: "Πειραιάς", lat: 37.9475, lon: 23.636 };
let fails = 0;
const ok = (c, m) => { if (c) console.log("  PASS", m); else { fails++; console.log("  FAIL", m); } };

// ---- mock ORS ---------------------------------------------------------------
// Each scenario = waypoints [[lat,lon,"road"|"ferry"]…]: the section ENDING at a
// waypoint has that type. Densified to ~20km steps so spans are realistic.
function densify(way) {
  const coords = [[way[0][0], way[0][1]]];
  const values = [];
  for (let i = 1; i < way.length; i++) {
    const [la0, lo0] = way[i - 1], [la1, lo1, type] = way[i];
    const n = Math.max(1, Math.ceil(haversineKm(la0, lo0, la1, lo1) / 20));
    const start = coords.length - 1;
    for (let k = 1; k <= n; k++) coords.push([la0 + ((la1 - la0) * k) / n, lo0 + ((lo1 - lo0) * k) / n]);
    values.push([start, coords.length - 1, type === "ferry" ? 9 : 3]);
  }
  return { coords, values };
}
const SCEN = {
  thessaloniki: [[37.9838, 23.7275], [38.9, 22.4, "road"], [40.64, 22.94, "road"]],
  istanbul: [[37.9838, 23.7275], [40.64, 22.94, "road"], [41.0, 28.98, "road"]], // incl. a bridge: still road
  kythira: [[37.9838, 23.7275], [36.9, 22.9, "road"], [36.2, 23.0, "ferry"], [36.15, 22.98, "road"]],
  rome: [[37.9838, 23.7275], [38.24, 21.73, "road"], [40.63, 17.94, "ferry"], [41.9, 12.5, "road"]],
  london: [[37.9838, 23.7275], [41.9, 12.5, "road"], [48.85, 2.35, "road"], [50.96, 1.85, "road"], [51.12, 1.32, "ferry"], [51.5, -0.12, "road"]],
  dublin: [[37.9838, 23.7275], [38.24, 21.73, "road"], [40.63, 17.94, "ferry"], [48.85, 2.35, "road"], [53.3, -4.6, "ferry"], [53.35, -6.26, "road"]],
};
function pick(d) {
  if (haversineKm(d.lat, d.lon, 40.64, 22.94) < 30) return SCEN.thessaloniki;
  if (haversineKm(d.lat, d.lon, 41.0, 28.98) < 60) return SCEN.istanbul;
  if (haversineKm(d.lat, d.lon, 36.15, 22.98) < 20) return SCEN.kythira;
  if (haversineKm(d.lat, d.lon, 41.9, 12.5) < 60) return SCEN.rome;
  if (haversineKm(d.lat, d.lon, 51.5, -0.12) < 60) return SCEN.london;
  if (haversineKm(d.lat, d.lon, 53.35, -6.26) < 60) return SCEN.dublin;
  return null;
}
let calls = 0;
const fetchImpl = async (url, init) => {
  calls++;
  const b = JSON.parse(init.body);
  assert.deepEqual(b.extra_info, ["waytype"], "request asks for waytype data");
  const [olon, olat] = b.coordinates[0], [dlon, dlat] = b.coordinates[1];
  const d = { lat: dlat, lon: dlon };
  let way = pick(d);
  // road legs to a port / from a coast point: short plain road
  if (!way && haversineKm(olat, olon, dlat, dlon) < 2500) way = [[olat, olon], [dlat, dlon, "road"]];
  if (!way) return { ok: false, status: 404, json: async () => ({ error: { code: 2009 } }) };
  const { coords, values } = densify(way);
  return { ok: true, status: 200, json: async () => ({ features: [{ geometry: { coordinates: coords.map(([la, lo]) => [lo, la]) }, properties: { extras: { waytypes: { values } } } }] }) };
};
const deps = { apiKey: "test", fetchImpl, getSea: async () => sea, homePort: PIRAEUS };
const kinds = (p) => p.legs.map((l) => l.kind).join(">");

const TESTS = [
  ["Thessaloniki", { lat: 40.64, lon: 22.94 }, "road"],
  ["Kythira", { lat: 36.15, lon: 22.98 }, "road>ferry>road"],
  ["Rome", { lat: 41.9, lon: 12.5 }, "road>ferry>road"],
  ["London", { lat: 51.5, lon: -0.12 }, "road>ferry>road"],
  ["Dublin", { lat: 53.35, lon: -6.26 }, "road>ferry>road>ferry>road"],
  ["Istanbul", { lat: 41.0, lon: 28.98 }, "road"],
  ["New York", { lat: 40.71, lon: -74.0 }, "road>symbolic>road"],
  ["Tokyo", { lat: 35.68, lon: 139.76 }, "road>symbolic>road"],
  ["Sydney", { lat: -33.87, lon: 151.21 }, "road>symbolic>road"],
  ["Honolulu", { lat: 21.31, lon: -157.86 }, "road>symbolic>road"],
  ["Mexico (inland)", { lat: 23.63, lon: -102.55 }, "road>symbolic>road"],
  ["Denver (inland)", { lat: 39.74, lon: -104.99 }, "road>symbolic>road"],
  ["Johannesburg (inland)", { lat: -26.2, lon: 28.05 }, "road>symbolic>road"],
];
for (const [name, dest, expect] of TESTS) {
  console.log(name);
  const p = await planJourney(ATHENS, { ...dest, name }, deps);
  ok(kinds(p) === expect || (p.symbolic && kinds(p).startsWith("road>symbolic")), `legs ${kinds(p)} (expected ${expect})`);
  ok(p.legs.every((l) => l.coords.length >= 2), "every leg has a path");
  ok(p.legs.every((l) => l.ready), "no indicative leg");
  // legs are connected end to start
  let contiguous = true;
  for (let i = 1; i < p.legs.length; i++) { const a = p.legs[i - 1].coords.at(-1), b = p.legs[i].coords[0]; if (haversineKm(a[0], a[1], b[0], b[1]) > 150) contiguous = false; }
  ok(contiguous, "legs are contiguous");
  // longitude continuity (no jumps > 180 anywhere)
  const all = p.legs.flatMap((l) => l.coords);
  let jump = 0; for (let i = 1; i < all.length; i++) jump = Math.max(jump, Math.abs(all[i][1] - all[i - 1][1]));
  ok(jump < 60, `no longitude wrap-around (max step ${jump.toFixed(1)}°)`);
  if (p.symbolic) {
    const s = p.legs.find((l) => l.kind === "symbolic");
    let land = 0; for (let i = 1; i < s.coords.length; i++) if (!sea.arcOpen(s.coords[i - 1], s.coords[i], 70)) land++;
    ok(land === 0, `symbolic ship never crosses land (${s.coords.length} pts, ${Math.round(pathLengthKm(s.coords))} km)`);
    ok(p.legs.every((l) => l.kind !== "ferry"), "no real-ferry leg is claimed on a symbolic route");
  }
  if (!p.symbolic && p.hasSea) ok(p.legs.filter((l) => l.kind === "ferry").every((l) => l.real), "ferry legs come from routing data");
  if (name === "Istanbul") ok(!p.hasSea, "bridge/tunnel stays on the road (no ferry)");
}

// Antimeridian: Athens → Samoa (-172°) must come out continuous (> 180°)
console.log("Antimeridian (Apia, Samoa)");
{
  const p = await planJourney(ATHENS, { lat: -13.83, lon: -171.76, name: "Apia" }, deps);
  const all = p.legs.flatMap((l) => l.coords);
  let jump = 0; for (let i = 1; i < all.length; i++) jump = Math.max(jump, Math.abs(all[i][1] - all[i - 1][1]));
  ok(p.symbolic, "intercontinental → symbolic");
  ok(jump < 60, `continuous across the 180th meridian (max step ${jump.toFixed(1)}°, max lon ${Math.max(...all.map((c) => c[1])).toFixed(0)})`);
}

// Router unreachable → honest indicative line on a mid-distance route (London-like)
console.log("Service down");
{
  const down = async () => ({ ok: false, status: 503, json: async () => ({}) });
  const p = await planJourney(ATHENS, { lat: 51.5, lon: -0.12 }, { ...deps, fetchImpl: down });
  ok(p.indicative && p.legs.length === 1 && !p.symbolic, "503 on London → indicative straight line, no symbolic ship");
  const rl = await planJourney(ATHENS, { lat: 51.5, lon: -0.12 }, { ...deps, fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }) });
  ok(rl.indicative && !rl.symbolic, "429 (rate limit) on London → indicative, no symbolic ship");
  // Far intercontinental: the ship is drawn whatever the router says (500, CORS failure, 404…)
  for (const [label, f] of [["500", async () => ({ ok: false, status: 500, json: async () => ({}) })], ["network error", async () => { throw new TypeError("Failed to fetch"); }], ["429", async () => ({ ok: false, status: 429, json: async () => ({}) })]]) {
    const q = await planJourney(ATHENS, { lat: 40.71, lon: -74.0 }, { ...deps, fetchImpl: f });
    ok(q.symbolic && q.legs.some((l) => l.kind === "symbolic" && l.ready), `New York with router ${label} → symbolic ship still shown`);
    ok(q.legs.filter((l) => l.kind !== "symbolic").every((l) => l.kind === "road"), "…only road legs besides it (dashed where the router failed)");
  }
}
// Far, same landmass (Beijing): symbolic ship to the coast + van, never a bare dashed line
console.log("Far same-continent (Beijing)");
{
  const p = await planJourney(ATHENS, { lat: 39.9, lon: 116.4, name: "Beijing" }, deps);
  ok(p.symbolic && kinds(p).includes("symbolic"), `Beijing → ${kinds(p)}`);
}
// Same landmass but router fails → no symbolic ship
console.log("Same landmass, no route");
{
  const p = await planJourney(ATHENS, { lat: 52.5, lon: 13.4, name: "Berlin" }, { ...deps, fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }) });
  ok(p.indicative && !p.symbolic, "Berlin with router refusal → indicative line only");
}
console.log(fails ? `\nFAILS ${fails}` : "\nFAILS 0", "| ORS calls:", calls);
process.exit(fails ? 1 : 0);
