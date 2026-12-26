"""Van Atlas "Pick the Route": share button (picture + link fallback), /route/<id> deep link, and the
destination / name / message block in the song player. Local harness (http://127.0.0.1:4173)."""
import json, io, base64
from playwright.sync_api import sync_playwright
from PIL import Image
BASE = "http://127.0.0.1:4173"
fails = []
def check(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: fails.append(m)
HDR = "Submission ID,Destination,Latitude,Longitude,Music Genre,Song Title,Artist,Music URL,User Message,Created At,Status,User Name"
def q(v): return '"' + str(v).replace('"', '""') + '"'
LONGMSG = "Θέλω να πάμε μαζί εκεί, με ανοιχτά παράθυρα και το τραγούδι στη διαπασών, να δούμε την Πάρο στο ηλιοβασίλεμα. " * 3
ROWS = [
    ["RS-1", "Πάρος", "37.08", "25.15", "Rock", "Είναι ωραία στον παράδεισο", "Τρύπες", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", LONGMSG, "2026-12-01", "Approved", "Νίκος"],
    ["RS-2", "Μήλος", "36.72", "24.42", "Pop", "Άλλο τραγούδι", "Άλλος", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "Μήνυμα χωρίς όνομα", "2026-12-02", "Approved", ""],
]
CSV = "\n".join([HDR] + [",".join(q(c) for c in r) for r in ROWS])
SHARE_JS = """
window.__calls=[];
navigator.canShare=(d)=>!!(d&&d.files&&d.files.length)||!!(d&&d.url);
navigator.share=async(d)=>{const rec={title:d.title,text:d.text,url:d.url,files:[]};
  for(const f of (d.files||[])){rec.files.push({name:f.name,type:f.type,size:f.size,data:await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(f)})});}
  window.__calls.push(rec);};
"""
NOSHARE_JS = "try{delete navigator.share;Object.defineProperty(navigator,'share',{value:undefined,configurable:true});window.__clip=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async(t)=>{window.__clip.push(t)}},configurable:true});}catch(e){}"
def handler(r):
    u = r.request.url; H = {"Access-Control-Allow-Origin": "*"}
    if u.startswith(BASE) or u.startswith("data:"): return r.continue_()
    if "gviz" in u and "Route%20Submissions" in u: return r.fulfill(status=200, content_type="text/csv", headers=H, body=CSV)
    if "approved_postcards" in u: return r.fulfill(status=200, content_type="application/json", headers=H, body='{"ok":true,"postcards":[]}')
    if "action=promotions" in u: return r.fulfill(status=200, content_type="application/json", headers=H, body='{"ok":true,"promotions":[]}')
    if "script.google.com" in u or "script.googleusercontent.com" in u: return r.fulfill(status=200, content_type="application/json", headers=H, body='{"ok":true,"routes":[]}')
    return r.abort()
def new(b, share=True, w=390, lang="el"):
    ctx = b.new_context(viewport={"width": w, "height": 844}); ctx.add_init_script(f"try{{localStorage.setItem('tvr_lang','{lang}')}}catch(e){{}}" + (SHARE_JS if share else NOSHARE_JS))
    pg = ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e))); pg.route("**/*", handler); return ctx, pg
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (390, 320):
        ctx, pg = new(b, w=w); pg.goto(BASE + "/route/RS-1"); pg.wait_for_timeout(1500)
        card = pg.locator(".atlas-shared .atlas-entry-card")
        check(card.count() == 1 and "Pick the Route" in card.inner_text(), f"{w}px /route/RS-1 opens the shared route card")
        check("Κοινοποιημένος προορισμός" in pg.locator(".atlas-shared").inner_text(), "shared heading says destination, not postcard")
        check("— Νίκος" in card.inner_text(), "card shows the user's name")
        btns = card.locator(".atlas-entry-actions .atlas-entry-save").evaluate_all("els=>els.map(e=>e.getAttribute('aria-label')||'')")
        check(len(btns) == 2 and btns[0] == "Μοιράσου", f"actions: share icon + heart {btns}")
        check(pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, f"{w}px no horizontal overflow")
        card.locator(".atlas-entry-actions .atlas-entry-save").nth(0).click(); pg.wait_for_timeout(1200)
        c = pg.evaluate("window.__calls"); check(len(c) == 1 and len(c[0]["files"]) == 1, "share button shares the picture")
        if len(c) == 1 and c[0]["files"]:
            f = c[0]["files"][0]
            check(f["type"] == "image/png" and f["size"] > 15000 and "route" in f["name"], f"PNG file {f['name']} {f['size']}")
            check("/route/RS-1" in c[0]["text"], "caption carries the /route link")
            im = Image.open(io.BytesIO(base64.b64decode(f["data"].split(",", 1)[1]))); check(im.size == (1080, 1920), f"image 1080x1920 {im.size}")
            if w == 390: im.save("share_route.png")
        gap = pg.evaluate("()=>{const a=[...document.querySelectorAll('.atlas-shared .atlas-entry-actions .atlas-entry-icon')].map(e=>e.getBoundingClientRect());return a.length==2?a[1].left-a[0].right:-1}")
        check(0 <= gap <= 16, f"share icon sits right next to the heart (gap {gap}px)")
        pg.evaluate("window.__calls=[]")
        # ---- player block ----
        card.locator(".atlas-entry-link").click(); pg.wait_for_timeout(900)
        blk = pg.locator(".sp-sheet .sp-route")
        check(blk.count() == 1, "player shows the route info block")
        if blk.count():
            tx = blk.inner_text()
            check("Πάρος" in tx and "Νίκος" in tx and "Πάρο στο ηλιοβασίλεμα" in tx, "player block: destination + name + message")
            below = pg.evaluate("""()=>{const r=document.querySelector('.sp-route').getBoundingClientRect(), c=document.querySelector('.sp-actions').getBoundingClientRect(); return r.top>=c.bottom}""")
            check(below, "block sits below the player controls and buttons")
            check(pg.evaluate("(()=>{const s=document.querySelector('.sp-sheet');return s.scrollWidth<=s.clientWidth+1})()"), "player sheet: no horizontal overflow")
            if w == 390:
                pg.evaluate("document.querySelector('.sp-route').scrollIntoView({block:'center'})"); pg.screenshot(path="route_player_390.png")
        pg.locator(".sp-sheet .sp-share").click(); pg.wait_for_timeout(1200)
        c = pg.evaluate("window.__calls")
        check(len(c) == 1 and len(c[0]["files"]) == 1 and c[0]["files"][0]["type"] == "image/png", "player share button shares the route picture")
        if c: check("/route/RS-1" in c[0]["text"] and "youtube" not in c[0]["text"].lower() and "Song of the Day" not in c[0]["text"], f"caption = app link, not YouTube / Song of the Day: {c[0]['text']!r}")
        check(not pg.errs, "no page errors " + str(pg.errs)); ctx.close()
    # route without a name: no byline / no "— " in player, still fine
    ctx, pg = new(b); pg.goto(BASE + "/route/RS-2"); pg.wait_for_timeout(1500)
    card = pg.locator(".atlas-shared .atlas-entry-card"); check(card.count() == 1 and "—" not in (card.locator(".atlas-entry-byline").inner_text() if card.locator(".atlas-entry-byline").count() else ""), "old row without a name: no byline")
    card.locator(".atlas-entry-actions .atlas-entry-save").nth(0).click(); pg.wait_for_timeout(1000)
    c = pg.evaluate("window.__calls"); check(len(c) == 1 and len(c[0]["files"]) == 1, "no-name route still produces the picture")
    if c and c[0]["files"]: Image.open(io.BytesIO(base64.b64decode(c[0]["files"][0]["data"].split(",", 1)[1]))).save("share_route_noname.png")
    card.locator(".atlas-entry-link").click(); pg.wait_for_timeout(700)
    check(pg.locator(".sp-route .sp-route-name").count() == 0 and pg.locator(".sp-route .sp-route-msg").count() == 1, "player: no name line when the row has none")
    ctx.close()
    # no file-share support -> plain link (clipboard)
    ctx, pg = new(b, share=False); pg.goto(BASE + "/route/RS-1"); pg.wait_for_timeout(1500)
    pg.locator(".atlas-shared .atlas-entry-actions .atlas-entry-save").nth(0).click(); pg.wait_for_timeout(900)
    clip = pg.evaluate("window.__clip||[]"); check(len(clip) == 1 and clip[0].endswith("/route/RS-1"), f"fallback copies the link {clip}")
    check(pg.locator(".atlas-shared .atlas-entry-note").count() == 1, "'link copied' note shown")
    pg.locator(".atlas-shared .atlas-entry-link").click(); pg.wait_for_timeout(700)
    pg.locator(".sp-sheet .sp-share").click(); pg.wait_for_timeout(700)
    clip = pg.evaluate("window.__clip||[]"); check(len(clip) == 2 and clip[1].endswith("/route/RS-1"), f"player share without file support copies the app link {clip}")
    ctx.close()
    # ?r= fallback + English
    ctx, pg = new(b, lang="en"); pg.goto(BASE + "/?r=RS-1"); pg.wait_for_timeout(1500)
    check("Shared destination" in pg.locator(".atlas-shared").inner_text(), "?r= fallback works; English heading")
    ctx.close()
    # tapping share the moment the card appears (picture still rendering) still shares the PICTURE
    ctx, pg = new(b); pg.goto(BASE + "/route/RS-1"); pg.wait_for_selector(".atlas-shared .atlas-route-share")
    pg.locator(".atlas-shared .atlas-route-share").click(); pg.wait_for_timeout(3000)
    c = pg.evaluate("window.__calls"); check(len(c) == 1 and len(c[0]["files"]) == 1, f"early tap still shares the picture ({len(c)} calls)")
    ctx.close()
    # native share without file support: the text itself carries destination, song, message and name
    ctx = b.new_context(viewport={"width": 390, "height": 844}); ctx.add_init_script("window.__calls=[];navigator.canShare=()=>false;navigator.share=async(d)=>{window.__calls.push({title:d.title,text:d.text,url:d.url})};")
    pg = ctx.new_page(); pg.route("**/*", handler); pg.goto(BASE + "/route/RS-1"); pg.wait_for_timeout(1500)
    pg.locator(".atlas-shared .atlas-route-share").click(); pg.wait_for_timeout(800)
    c = pg.evaluate("window.__calls"); tx = c[0]["text"] if c else ""
    check("Πάρος" in tx and "Νίκος" in tx and "ηλιοβασίλεμα" in tx and "Τρύπες" in tx and (c and c[0]["url"].endswith("/route/RS-1")), f"link-only share text has all the details: {tx[:80]!r}")
    ctx.close()
    # saved route song keeps name/message for the My Van player
    ctx, pg = new(b); pg.goto(BASE + "/route/RS-1"); pg.wait_for_timeout(1500)
    pg.locator(".atlas-shared .atlas-entry-actions .atlas-entry-save").nth(1).click(); pg.wait_for_timeout(300)
    st = pg.evaluate("JSON.parse(localStorage.getItem('tvr_my_van_songs')||'[]')")
    check(len(st) == 1 and st[0].get("name") == "Νίκος" and "Πάρο" in st[0].get("message", ""), "saved song keeps name + message")
    pg.goto(BASE + "/myvan"); pg.wait_for_timeout(1000)
    pg.locator(".myvan-tab", has_text="Songs").click(); pg.wait_for_timeout(400)
    if pg.locator(".myvan-song-link").count():
        pg.locator(".myvan-song-link").first.click(); pg.wait_for_timeout(700)
        check(pg.locator(".sp-sheet .sp-route").count() == 1, "My Van player also shows the route info")
    else: check(False, "My Van song link present")
    ctx.close()
    # a song saved by an older version (no name / message stored) is completed from the live list
    ctx, pg = new(b)
    pg.goto(BASE + "/"); pg.evaluate("""localStorage.setItem('tvr_my_van_songs', JSON.stringify([{id:'route-RS-1',title:'Είναι ωραία στον παράδεισο',artist:'Τρύπες',musicUrl:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',placeName:'Πάρος'}]))""")
    pg.goto(BASE + "/myvan"); pg.wait_for_timeout(1000)
    pg.locator(".myvan-tab", has_text="Songs").click(); pg.wait_for_timeout(1200)
    pg.locator(".myvan-song-link").first.click(); pg.wait_for_timeout(700)
    tx = pg.locator(".sp-sheet .sp-route").inner_text() if pg.locator(".sp-sheet .sp-route").count() else ""
    check("Πάρος" in tx and "Νίκος" in tx and "ηλιοβασίλεμα" in tx, f"old saved song gets name + message from the live list: {tx[:60]!r}")
    ctx.close(); b.close()
print("\nALL PASS" if not fails else f"\nFAILS {len(fails)}")
