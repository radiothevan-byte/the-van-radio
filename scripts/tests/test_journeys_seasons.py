"""Journeys screen: hero = latest Special Journey, category cards, sections Season 2 / Season 1 / Special Journeys, filtering, SJ share id. Local harness."""
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4173"
fails = 0
def check(name, cond):
    global fails
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails += 1
def csv(rows): return "\n".join(",".join('"%s"' % c for c in r) for r in rows)
HEAD = ["Title", "Date", "Description", "Audio URL", "Image URL", "Publish Date"]
ROWS = [HEAD,
  ["Journey #1", "2026-01-10", "d", "https://a/1.mp3", "", ""],
  ["Journey #19", "2026-06-06", "d", "https://a/19.mp3", "", ""],
  ["Journey #20", "2026-09-12", "d", "https://a/20.mp3", "", ""],
  ["Journey #25", "2026-11-28", "d", "https://a/25.mp3", "", ""],
  ["Journey #28", "2026-12-19", "d", "https://a/28.mp3", "", ""],
  ["SJ– Μικροί συνοδηγοί", "2026-12-27", "d", "https://a/sj.mp3", "", ""]]
def new(b, rows, lang="el"):
    ctx = b.new_context(viewport={"width": 390, "height": 844}); ctx.add_init_script(f"try{{localStorage.setItem('tvr_lang','{lang}')}}catch(e){{}}")
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    def h(r):
        u = r.request.url
        if u.startswith(BASE) or u.startswith("data:"): return r.continue_()
        if "gviz" in u and "sheet=Journey" in u: return r.fulfill(status=200, content_type="text/csv", headers={"Access-Control-Allow-Origin": "*"}, body=csv(rows))
        return r.abort()
    pg.route("**/*", h); return ctx, pg, errs
with sync_playwright() as p:
    b = p.chromium.launch(); ctx, pg, errs = new(b, ROWS)
    pg.goto(BASE + "/journeys"); pg.wait_for_timeout(1500)
    txt = pg.locator(".view").inner_text()
    check("hero is the latest SPECIAL journey with the web-app note", "LATEST SPECIAL JOURNEY" in txt and pg.locator(".hero-title").inner_text().startswith("SJ") and "Αποκλειστικά στο web app" in pg.locator(".hero-date").inner_text())
    check("Greek subtitle", "οργανωμένες ανά σεζόν" in txt and "Επιλογή κατηγορίας" in txt)
    chips = pg.locator(".jcat-label").all_inner_texts()
    check("cards: All, Season 2, Season 1, Special Journeys", chips == ["All", "Season 2", "Season 1", "Special Journeys"] and "Οι διαδρομές συνεχίζονται" in txt and "Οι πρώτες μας διαδρομές" in txt)
    heads = pg.locator(".jgroup .section-title").all_inner_texts()
    check("All: sections Season 2, Season 1, Special Journeys", heads == ["Season 2", "Season 1", "Special Journeys"])
    s2 = pg.locator(".jgroup").nth(0).locator(".ep-title").all_inner_texts()
    check("Season 2 = #20,#25,#28 newest first", s2 == ["Journey #28", "Journey #25", "Journey #20"])
    s1 = pg.locator(".jgroup").nth(1).locator(".ep-title").all_inner_texts()
    check("Season 1 = #19,#1", s1 == ["Journey #19", "Journey #1"])
    imgs = pg.locator(".jcat-ic img").evaluate_all("els=>els.map(e=>[e.getAttribute('src'),e.naturalWidth])")
    check("Season 2 / Season 1 / Special cards use the supplied icons (loaded)", [i[0] for i in imgs] == ["/journeys-art/season2.png", "/journeys-art/season1.png", "/journeys-art/special.png"] and all(i[1] > 100 for i in imgs))
    pg.screenshot(path="/tmp/journeys_all.png")
    pg.locator(".jcat", has_text="Season 1").click(); pg.wait_for_timeout(300)
    check("Season 1 card filters", pg.locator(".jgroup").count() == 1 and pg.locator(".jgroup .ep-title").all_inner_texts() == ["Journey #19", "Journey #1"] and pg.locator(".jcat-active .jcat-label").inner_text() == "Season 1")
    pg.locator(".jcat-special").click(); pg.wait_for_timeout(300)
    check("Special card filters", pg.locator(".jgroup .ep-title").all_inner_texts() == ["SJ– Μικροί συνοδηγοί"])
    pg.screenshot(path="/tmp/journeys_sj.png")
    pg.locator(".jgroup .ep-clickable").first.click(); pg.wait_for_timeout(500)
    check("special journey opens its detail", "SJ" in pg.locator("body").inner_text())
    check("no page errors", not errs); ctx.close()
    # EN
    ctx, pg, errs = new(b, ROWS, "en"); pg.goto(BASE + "/journeys"); pg.wait_for_timeout(1500)
    t = pg.locator(".view").inner_text(); check("English texts", "organised by season" in t and "Exclusive to the web app" in t and "Choose a category" in t); ctx.close()
    # no special journey: classic hero, no Special card
    ctx, pg, errs = new(b, ROWS[:-1]); pg.goto(BASE + "/journeys"); pg.wait_for_timeout(1500)
    check("no SJ: 'LATEST JOURNEY' hero (#28) and no Special card", "LATEST JOURNEY" in pg.locator(".hero-badge").inner_text() and pg.locator(".hero-title").inner_text() == "Journey #28" and pg.locator(".jcat-special").count() == 0 and not errs); ctx.close()
    # deep link of the special journey's numeric id (1001)
    ctx, pg, errs = new(b, ROWS); pg.goto(BASE + "/journey/1001"); pg.wait_for_timeout(1800)
    check("/journey/1001 opens the Special Journey", "SJ" in pg.locator("body").inner_text() and not errs); ctx.close()
    # sheet "Season" column: numbers override the rule, "Special" marks a special journey by hand
    HEAD2 = HEAD + ["Season"]
    R2 = [HEAD2, ["Journey #1", "2026-01-10", "d", "https://a/1.mp3", "", "", "1"], ["Journey #30", "2026-12-30", "d", "https://a/30.mp3", "", "", "3"],
          ["Journey #31", "2026-12-31", "d", "https://a/31.mp3", "", "", "Special"], ["SJ– Άλλο", "2026-12-27", "d", "https://a/sj.mp3", "", "", "Special"]]
    ctx, pg, errs = new(b, R2); pg.goto(BASE + "/journeys"); pg.wait_for_timeout(1500)
    heads = pg.locator(".jgroup .section-title").all_inner_texts()
    check("Season column: Season 3 / Season 1 / Special (manual 'Special' honoured)", heads == ["Season 3", "Season 1", "Special Journeys"] and sorted(pg.locator(".jgroup").nth(2).locator(".ep-title").all_inner_texts()) == ["Journey #31", "SJ– Άλλο"] and not errs); ctx.close(); b.close()
print("FAILS", fails)
