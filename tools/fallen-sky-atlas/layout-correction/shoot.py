"""Headless renders for the layout correction (2026-12-05, Claude).

Usage, from the repository root (node_modules/three present):
  python3 -m http.server 8766 --bind 127.0.0.1 &
  python3 tools/fallen-sky-atlas/layout-correction/shoot.py <page> <views.json> <out folder> [width height]
<page> is "assets" (assets.html: the homesteads and bush species on a test ground), "atlas"
(../landscape-review/render.html: the whole map) or "skylands" (skylands.html: the four sky lands over the map;
LAYOUT_REVIEW_QUERY="lands=grass&atlas=0" for one land alone). Each view: {"name", "pos": [x, y, z], "look": [x, y, z]}
with optional "ground": true (y is above the ground) and, for the map, {"name", "top": true, "half", "cx", "cz"}.
Needs Python 3 with Playwright and Chrome (CHROME, default /usr/bin/google-chrome). The pictures are WebGL on
software GL under a plain sun: for comparing layouts, not the game's own look.
"""
import sys, json, base64, os, time
from playwright.sync_api import sync_playwright

page, specs, out = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
os.makedirs(out, exist_ok=True)
W = int(sys.argv[4]) if len(sys.argv) > 4 else 1600; H = int(sys.argv[5]) if len(sys.argv) > 5 else 1000
base = os.environ.get("LAYOUT_REVIEW_URL", "http://127.0.0.1:8766")
path = {"assets": "/tools/fallen-sky-atlas/layout-correction/assets.html", "atlas": "/tools/fallen-sky-atlas/landscape-review/render.html",
        "skylands": "/tools/fallen-sky-atlas/layout-correction/skylands.html"}[page]
extra = os.environ.get("LAYOUT_REVIEW_QUERY", "")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                          args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": W, "height": H})
    pg.on("pageerror", lambda e: print("pageerror", str(e)[:500]))
    pg.goto(f"{base}{path}?w={W}&h={H}{('&' + extra) if extra else ''}")
    pg.wait_for_function("window.__ready || window.__error", timeout=600000)
    if pg.evaluate("window.__error"): print("ERROR", pg.evaluate("window.__error")); sys.exit(1)
    info = pg.evaluate("window.__info || null")
    if info: print("info", json.dumps(info))
    for s in specs:
        t = time.time(); d = pg.evaluate("(s) => window.shot(s)", s)
        if d is None: pg.screenshot(path=os.path.join(out, s["name"] + ".jpg"), type="jpeg", quality=88, timeout=300000)
        else: open(os.path.join(out, s["name"] + ".jpg"), "wb").write(base64.b64decode(d.split(",")[1]))
        print("shot", s["name"], round(time.time() - t, 1), "s")
    b.close()
