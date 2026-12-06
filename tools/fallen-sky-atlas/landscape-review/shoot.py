"""Headless renders of the owner atlas for landscape review (2026-12-04, Claude).

Usage (from the repository root, with node_modules/three installed):
  python3 -m http.server 8765 --bind 127.0.0.1 &
  python3 tools/fallen-sky-atlas/landscape-review/shoot.py tools/fallen-sky-atlas/landscape-review/views.json out/ [width height]

Needs Python 3 with Playwright and a Chrome/Chromium (path: CHROME env var, default /usr/bin/google-chrome).
Renders with WebGL on SwiftShader, not the game's WebGPU renderer: use it to compare layouts, not final looks.
Each view: {"name", "top": true, "half": metres} for a top-down map, or {"name", "pos": [x,y,z], "look": [x,y,z]}
with optional "ground": true (y values are above the terrain) and "fog": [near, far].
"""
import sys, json, base64, os, time
from playwright.sync_api import sync_playwright

specs = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1600; H = int(sys.argv[4]) if len(sys.argv) > 4 else 1000
base = os.environ.get("ATLAS_REVIEW_URL", "http://127.0.0.1:8765")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                          args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": W, "height": H})
    pg.on("pageerror", lambda e: print("pageerror", str(e)[:500]))
    mode = os.environ.get("ATLAS_REVIEW_RENDERER", "")  # "webgpu": three's WebGPURenderer on its WebGL2 backend
    pg.on("console", lambda m: print("console", m.type, m.text[:300]) if m.type in ("error", "warning") and mode else None)
    pg.goto(f"{base}/tools/fallen-sky-atlas/landscape-review/{os.environ.get('ATLAS_REVIEW_PAGE', 'render.html')}?w={W}&h={H}" + (f"&renderer={mode}" if mode else "") + os.environ.get("ATLAS_REVIEW_QUERY", ""))
    pg.wait_for_function("window.__ready || window.__error", timeout=600000)
    if pg.evaluate("window.__error"): print("ERROR", pg.evaluate("window.__error")); sys.exit(1)
    print("atlas build ms", round(pg.evaluate("window.__buildMs")), "renderer", pg.evaluate("window.__renderer"))
    for s in specs:
        t = time.time(); d = pg.evaluate("(s) => window.shot(s)", s)
        if d is None: pg.screenshot(path=os.path.join(out, s["name"] + ".jpg"), type="jpeg", quality=85, timeout=300000)
        else: open(os.path.join(out, s["name"] + ".jpg"), "wb").write(base64.b64decode(d.split(",")[1]))
        print("shot", s["name"], round(time.time() - t, 1), "s", json.dumps(pg.evaluate("window.__last || null"))[:400])
    b.close()
