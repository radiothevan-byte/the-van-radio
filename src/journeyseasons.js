// Journeys are grouped as in the app's Journeys screen: Season 2, Season 1 and Special Journeys.
// The sheet has no season column (an optional "Season" / "Type" column is honoured when it exists), so:
//   - a title that starts with "SJ" (or says "Special Journey") is a Special Journey (they have no #number),
//   - otherwise Journey #1–#19 are Season 1 and #20 onwards Season 2.
// A Special Journey gets a stable numeric id (1001, 1002 … in date order) so /journey/<id> share links keep working.
export const SEASON2_START = 20;
export const SPECIAL_ID_BASE = 1000;

export function isSpecialTitle(title) {
  return /^\s*SJ\b/i.test(title || "") || /special\s+journey/i.test(title || "");
}

// kind: "special" | "season"; season: 1 | 2 (0 for special)
export function classifyJourney(title, num, sheetSeason, sheetType) {
  const special = /special|sj/i.test(String(sheetType || "")) || /special/i.test(String(sheetSeason || "")) || isSpecialTitle(title);
  if (special) return { kind: "special", season: 0 };
  const s = parseInt(String(sheetSeason || "").replace(/\D/g, ""), 10);
  if (s >= 1) return { kind: "season", season: s };
  return { kind: "season", season: num >= SEASON2_START ? 2 : 1 };
}

// groups for the screen: newest first inside each group; Season 2, Season 1, Special Journeys
export function groupJourneys(journeys) {
  const by = (f) => journeys.filter(f).sort((a, b) => b.date.localeCompare(a.date));
  const seasons = [...new Set(journeys.filter((j) => j.kind !== "special").map((j) => j.season))].sort((a, b) => b - a);
  const groups = seasons.map((s) => ({ key: `s${s}`, label: `Season ${s}`, items: by((j) => j.kind !== "special" && j.season === s) }));
  const sp = by((j) => j.kind === "special");
  if (sp.length) groups.push({ key: "sj", label: "Special Journeys", items: sp });
  return groups;
}
