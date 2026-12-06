"""Before/after sheets of the owner monsters from tools/monster-lookdev/lookdev.html.
  python3 tools/monster-lookdev/shoot.py <out dir> <species,...> [modes: idle,move,attack,dying] [upgrades: 0,1]
Serve the repository root on 8770 first (tools/trailer: python3 /tmp/serve_ts.py 8770)."""
import sys, os, base64
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
species = sys.argv[2].split(',')
modes = (sys.argv[3] if len(sys.argv) > 3 else 'idle,attack').split(',')
ups = (sys.argv[4] if len(sys.argv) > 4 else '0,1').split(',')
TIMES = {'idle': 1.2, 'move': 0.9, 'attack': 0.55, 'dying': 0.8, 'hit': 0.6}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 960, 'height': 720})
    pg.on('pageerror', lambda e: print('pageerror', str(e)[:300]))
    pg.goto('http://127.0.0.1:8770/tools/monster-lookdev/lookdev.html')
    pg.wait_for_function('window.__ready || window.__error', timeout=300000)
    if pg.evaluate('window.__error'): print(pg.evaluate('window.__error')); sys.exit(1)
    for sp in species:
        tiles = []
        for up in ups:
            for mode in modes:
                for yaw in (0.6, 2.4):
                    d = pg.evaluate('(a) => window.stage.shot(a)', {'species': sp, 'upgrade': int(up), 'mode': mode, 't': TIMES.get(mode, 1), 'yaw': yaw})
                    path = os.path.join(out, f'{sp}_{up}_{mode}_{yaw}.jpg'); open(path, 'wb').write(base64.b64decode(d.split(',')[1]))
                    tiles.append((f'{sp} {"after" if up == "1" else "before"} {mode}', path))
        cols = len(modes) * 2
        im = Image.new('RGB', (cols * 480, len(ups) * 360))
        for i, (label, path) in enumerate(tiles):
            t = Image.open(path).resize((480, 360)); ImageDraw.Draw(t).text((8, 8), label, fill=(255, 230, 0)); im.paste(t, ((i % cols) * 480, (i // cols) * 360))
        im.save(os.path.join(out, f'sheet_{sp}.jpg'), quality=85); print('sheet', sp, flush=True)
    b.close()
