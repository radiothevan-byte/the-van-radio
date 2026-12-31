"""Global Atlas: Pick the Route end to end for the mandatory test routes (mock OpenRouteService,
mock Nominatim, real land mask for symbolic sea crossings). Local harness (http://127.0.0.1:4173).
Usage: python3 test_global_route_flow.py [name ...]"""
import json, math, sys
from playwright.sync_api import sync_playwright
import os
BASE = os.environ.get("BASE", "http://127.0.0.1:4173")
fails = []
def check(c, m):
    print(("PASS " if c else "FAIL ") + m, flush=True)
    if not c: fails.append(m)
def hav(a, b, c, d):
    R = 6371; p = math.pi / 180
    x = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 2 * R * math.asin(math.sqrt(x))
# ---- mock ORS: waypoints [lat, lon, type]; the section ENDING at a waypoint has that type
ATH = [37.9838, 23.7275]
SCEN = {
    "thess": [ATH, [38.9, 22.4, "road"], [40.64, 22.94, "road"]],
    "istanbul": [ATH, [40.64, 22.94, "road"], [41.0, 28.98, "road"]],
    "kythira": [ATH, [36.9, 22.9, "road"], [36.2, 23.0, "ferry"], [36.15, 22.98, "road"]],
    "rome": [ATH, [38.24, 21.73, "road"], [40.63, 17.94, "ferry"], [41.9, 12.5, "road"]],
    "london": [ATH, [41.9, 12.5, "road"], [48.85, 2.35, "road"], [50.96, 1.85, "road"], [51.12, 1.32, "ferry"], [51.5, -0.12, "road"]],
    "dublin": [ATH, [38.24, 21.73, "road"], [40.63, 17.94, "ferry"], [48.85, 2.35, "road"], [53.3, -4.6, "ferry"], [53.35, -6.26, "road"]],
}
def pick(lat, lon):
    for k, (la, lo, r) in {"thess": (40.64, 22.94, 30), "istanbul": (41.0, 28.98, 60), "kythira": (36.15, 22.98, 20), "rome": (41.9, 12.5, 60), "london": (51.5, -0.12, 60), "dublin": (53.35, -6.26, 60)}.items():
        if hav(lat, lon, la, lo) < r: return SCEN[k]
    return None
def ors(r):
    if os.environ.get("ORS_FAIL"): return r.fulfill(status=int(os.environ["ORS_FAIL"]), content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body='{}')
    b = json.loads(r.request.post_data); (olon, olat), (dlon, dlat) = b["coordinates"]
    way = pick(dlat, dlon)
    if not way and hav(olat, olon, dlat, dlon) < 1500: way = [[olat, olon], [dlat, dlon, "road"]]
    if not way: return r.fulfill(status=404, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body='{"error":{"code":2009}}')
    coords, vals = [[way[0][1], way[0][0]]], []
    for i in range(1, len(way)):
        a, c = way[i - 1], way[i]; n = max(1, math.ceil(hav(a[0], a[1], c[0], c[1]) / (25 if len(c) > 2 and c[2] == 'ferry' else 2))); s = len(coords) - 1
        for k in range(1, n + 1): coords.append([a[1] + (c[1] - a[1]) * k / n, a[0] + (c[0] - a[0]) * k / n])
        vals.append([s, len(coords) - 1, 9 if len(c) > 2 and c[2] == "ferry" else 3])
    body = {"features": [{"geometry": {"coordinates": coords}, "properties": {"extras": {"waytypes": {"values": vals}}}}]}
    return r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(body))
PLACES = {"Θεσσαλονίκη": (40.64, 22.94), "Κύθηρα": (36.15, 22.98), "Κρήτη": (35.24, 24.81), "Ρώμη": (41.9, 12.5), "Λονδίνο": (51.5, -0.12), "Δουβλίνο": (53.35, -6.26),
          "Κωνσταντινούπολη": (41.0, 28.98), "Νέα Υόρκη": (40.71, -74.0), "Τόκιο": (35.68, 139.76), "Σίδνεϊ": (-33.87, 151.21), "Χονολουλού": (21.31, -157.86), "Απία": (-13.83, -171.76), "Μεξικό": (23.63, -102.55)}
posts = []
def handler(r):
    u = r.request.url; H = {"Access-Control-Allow-Origin": "*"}
    if u.startswith(BASE): return r.continue_()
    if "api.openrouteservice.org" in u:
        if r.request.method == "OPTIONS": return r.fulfill(status=204, headers={**H, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST"})
        return ors(r)
    if "nominatim.openstreetmap.org/search" in u:
        for name, (la, lo) in PLACES.items():
            if name in __import__("urllib.parse").parse.unquote(u):
                return r.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps([{"display_name": name + ", test", "lat": str(la), "lon": str(lo), "name": name}]))
        return r.fulfill(status=200, content_type="application/json", headers=H, body="[]")
    if "script.google.com" in u or "script.googleusercontent.com" in u:
        if r.request.method == "POST": posts.append(json.loads(r.request.post_data))
        return r.fulfill(status=200, content_type="text/plain", headers=H, body="ok")
    if "action=promotions" in u: return r.fulfill(status=200, content_type="application/json", headers=H, body='{"ok":true,"promotions":[]}')
    return r.abort()
OBS = """
window.__log=[];let last='';
setInterval(()=>{const h=document.querySelector('.route-step-heading,.route-ferry-message,.route-arrived');
 if(!h)return;const txt=h.innerText.trim().slice(0,60);
 const ferry=document.querySelectorAll('.route-leaflet-ferry').length;
 const van=[...document.querySelectorAll('.route-leaflet-van-img')].filter(e=>!e.closest('.route-leaflet-ferry')).length;
 const f=document.querySelector('.route-leaflet-ferry'),m=document.querySelector('.route-leaflet-map');
 let inside=true; if(f&&m){const a=f.getBoundingClientRect(),b=m.getBoundingClientRect();inside=a.left>=b.left-60&&a.right<=b.right+60&&a.top>=b.top-60&&a.bottom<=b.bottom+60;}
 const key=txt+'|'+ferry+'|'+van+'|'+inside; if(key!==last){last=key;window.__log.push({txt,ferry,van,inside,badge:(document.querySelector('.route-map-badge')||{innerText:''}).innerText});}},60);
"""
ROUTES = [  # name, search text, expected vehicles in order (collapsed), expect badge fragment on the preview
    ("Athens → Thessaloniki", "Θεσσαλονίκη", ["van"], None),
    ("Athens → Kythira", "Κύθηρα", ["van", "ferry", "van"], "πλοίο"),
    ("Athens → Crete (existing island flow)", "Κρήτη", ["van", "ferry", "van"], "πλοίο"),
    ("Athens → Rome", "Ρώμη", ["van", "ferry", "van"], "πλοίο"),
    ("Athens → London", "Λονδίνο", ["van", "ferry", "van"], "πλοίο"),
    ("Athens → Dublin", "Δουβλίνο", ["van", "ferry", "van", "ferry", "van"], "πλοίο"),
    ("Athens → Istanbul", "Κωνσταντινούπολη", ["van"], None),
    ("Athens → New York", "Νέα Υόρκη", ["van", "ferry", "van"], "Συμβολική"),
    ("Athens → Tokyo", "Τόκιο", ["van", "ferry", "van"], "Συμβολική"),
    ("Athens → Sydney", "Σίδνεϊ", ["van", "ferry", "van"], "Συμβολική"),
    ("Athens → Honolulu", "Χονολουλού", ["van", "ferry", "van"], "Συμβολική"),
    ("Athens → Mexico (inland, ~700 km from the sea)", "Μεξικό", ["van", "ferry", "van"], "Συμβολική"),
    ("Athens → Apia (crosses the 180th meridian)", "Απία", ["van", "ferry"], "Συμβολική"),
]
only = set(sys.argv[1:])
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, query, expect, badge in ROUTES:
        if only and not any(o.lower() in name.lower() for o in only): continue
        print("==", name, flush=True)
        slow = name.endswith(("New York", "Dublin"))
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="no-preference" if slow else "reduce")
        ctx.add_init_script("localStorage.setItem('tvr_lang','el')"); ctx.add_init_script(OBS)
        pg = ctx.new_page(); pg.route("**/*", handler); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/route"); pg.wait_for_timeout(500)
        pg.locator("[data-row=destination]").click(); pg.wait_for_selector(".route-sheet")
        pg.fill(".route-search-input", query); pg.keyboard.press("Enter"); pg.wait_for_selector(".route-search-result", timeout=8000)
        pg.locator(".route-search-result").first.click(); pg.wait_for_timeout(300)
        pg.locator(".route-sheet-done").click(); pg.wait_for_timeout(300)
        # wait for the planner to finish (badge 'calc' disappears)
        for _ in range(60):
            if "υπολογ" not in (pg.locator(".route-map-badge").first.inner_text() if pg.locator(".route-map-badge").count() else "").lower(): break
            pg.wait_for_timeout(250)
        pg.wait_for_timeout(300)
        bt = pg.locator(".route-map-badge").first.inner_text() if pg.locator(".route-map-badge").count() else ""
        if badge: check(badge in bt, f"preview badge mentions '{badge}' → «{bt[:70]}»")
        else: check(bt == "", f"plain road: no sea badge «{bt}»")
        pg.locator("[data-row=genre]").click(); pg.wait_for_selector(".route-sheet"); pg.locator(".route-genre-card").first.click(); pg.wait_for_timeout(150)
        pg.locator("[data-row=name]").click(); pg.wait_for_selector(".route-sheet"); pg.locator(".route-sheet .route-input").fill("Νίκος"); pg.locator(".route-sheet-done").click()
        pg.locator("[data-row=song]").click(); pg.wait_for_selector(".route-sheet"); ins = pg.locator(".route-sheet .route-input"); ins.nth(0).fill("Τίτλος"); ins.nth(1).fill("Καλλιτέχνης"); pg.locator(".route-sheet-done").click()
        n0 = len(posts)
        pg.locator(".route-send-btn").click()
        pg.wait_for_selector(".route-arrived", timeout=120000); pg.wait_for_timeout(300)
        log = pg.evaluate("window.__log")
        veh = []
        for e in log:
            v = "ferry" if e["ferry"] else ("van" if e["van"] else None)
            if v and (not veh or veh[-1] != v): veh.append(v)
        check(veh == expect, f"vehicle sequence {veh} (expected {expect})")
        check(all(e.get("inside", True) for e in log), "vehicle icon stays inside the map view while it moves")
        mixed = [e for e in log if e["ferry"] and e["van"]]
        check(not mixed, "van and ferry never shown at the same time (ferry carries the van inside its own icon)")
        if len(expect) > 1:
            heads = " | ".join(e["txt"] for e in log)
            check("Λύνουμε κάβους" in heads or "Προς το λιμάνι" in heads, "boarding / port messages shown")
            if "Δουβλίνο" in query: check(heads.count("Λύνουμε κάβους") >= 2, "two sea crossings → two boardings in one route")
            if badge == "Συμβολική":
                check(any("Συμβολική" in e["badge"] for e in log if e["ferry"]), "symbolic badge visible while the ship sails")
            elif expect != ["van"]:
                check(any(e["badge"] for e in log if e["ferry"]), "ferry badge (indicative / not a real timetable) visible")
        check(len(posts) == n0 + 1 and posts[-1]["destination_name"].startswith(query[:3]) , "one submission with the destination")
        check("ΕΦΤΑΣΕΣ" in pg.locator(".route-arrived").inner_text(), "arrival screen shown")
        check(not errs, f"no page errors {errs[:1]}")
        ctx.close()
    b.close()
print("FAILS", fails) if fails else print("ALL PASS"); sys.exit(1 if fails else 0)
