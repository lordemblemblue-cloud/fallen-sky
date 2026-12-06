"""Shots of the sky-land features from tools/skyland-lookdev/features.html (serve the repo root on 8770 first).
  python3 tools/skyland-lookdev/shoot.py <out.jpg>"""
import sys, base64, io, json
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
out = sys.argv[1]
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
except Exception: font = None
SHOTS = [
  ('Kazehana — Grand Archipelago Loop Coaster', 'ride', {'id': 'snow', 'track': 0, 'seconds': 6}),
  ('Kazehana — Interior Sanctuary Express', 'ride', {'id': 'snow', 'track': 1, 'seconds': 4, 'side': 3}),
  ('Sirocco — coaster A', 'ride', {'id': 'sand', 'track': 0, 'seconds': 5}),
  ('Sirocco — coaster B', 'ride', {'id': 'sand', 'track': 1, 'seconds': 7, 'side': -3}),
]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.on('pageerror', lambda e: print('pageerror', str(e)[:300]))
    pg.on('console', lambda m: print('console', m.text[:200]) if 'notice' in m.text else None)
    pg.goto('http://127.0.0.1:8770/tools/skyland-lookdev/features.html'); pg.wait_for_function('window.__ready || window.__error', timeout=600000)
    if pg.evaluate('window.__error'): print(pg.evaluate('window.__error')); sys.exit(1)
    extra = json.loads(sys.argv[2]) if len(sys.argv) > 2 else []
    tiles = []
    for label, kind, args in SHOTS + [tuple(x) for x in extra]:
        r = pg.evaluate(f'(a) => window.stage.{kind}(a)', args)
        im = Image.open(io.BytesIO(base64.b64decode(r['img'].split(',')[1])))
        d = ImageDraw.Draw(im); d.rectangle((0, 0, 960, 34), fill=(0, 0, 0)); d.text((10, 5), label + (f"  ·  {r['speed']:.0f} m/s" if r.get('speed') else '') + (f"  ·  {r['prompt']}" if r.get('prompt') else ''), fill=(255, 225, 120), font=font)
        tiles.append(im); print('shot', label, flush=True)
    cols = 2; rows = (len(tiles) + 1) // 2
    sheet = Image.new('RGB', (960 * cols, 540 * rows))
    for i, t in enumerate(tiles): sheet.paste(t, ((i % cols) * 960, (i // cols) * 540))
    sheet.save(out, quality=86); b.close()
