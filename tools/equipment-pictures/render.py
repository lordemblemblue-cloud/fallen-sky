"""Render every equipment picture (2026-12-05).

From the repository root, with node_modules/three present:
  python3 -m http.server 8767 --bind 127.0.0.1 &
  python3 tools/equipment-pictures/render.py [out folder for the full-size set] [--only <id prefix>]
The catalogue comes from catalog.mjs (node). Writes the game's icons to public/game3d/gear-icons/<id>.webp (256 px, framed) and, in the out folder
(default /tmp/equipment-pictures), the owner's set: framed/<id>.png and clear/<id>.png at 512 px,
sheets/<group>.jpg contact sheets, and index.csv (every picture: id, label, group, kind, rarity,
band, set, game path). Needs Python 3 with Playwright and Pillow, and Chrome (CHROME).
"""
import sys, os, io, json, base64, csv, time, subprocess
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
if only in args: args.remove(only)
out = os.path.abspath(args[0]) if args else '/tmp/equipment-pictures'
game = os.path.join(root, 'public', 'game3d', 'gear-icons')
base = os.environ.get('PICTURES_URL', 'http://127.0.0.1:8767')

def decode(data_url):
    return Image.open(io.BytesIO(base64.b64decode(data_url.split(',', 1)[1]))).convert('RGBA')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                          args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 600, 'height': 600})
    pg.on('pageerror', lambda e: print('pageerror', str(e)[:400]))
    pg.goto(f'{base}/tools/equipment-pictures/render.html')
    pg.wait_for_function('window.__ready || window.__error', timeout=300000)
    if pg.evaluate('window.__error'): print('ERROR', pg.evaluate('window.__error')); sys.exit(1)
    catalog = json.loads(subprocess.run(['node', os.path.join(root, 'tools', 'equipment-pictures', 'catalog.mjs')], capture_output=True, text=True, check=True).stdout)
    pg.evaluate('(list) => window.setCatalog(list)', catalog)
    t0 = time.time(); done = 0
    for entry in catalog:
        if only and not entry['id'].startswith(only): continue
        r = pg.evaluate('(id) => window.renderPicture(id)', entry['id'])
        framed, clear = decode(r['framed']), decode(r['clear'])
        for folder, image in (('framed', framed), ('clear', clear)):
            path = os.path.join(out, folder, entry['id'] + '.png'); os.makedirs(os.path.dirname(path), exist_ok=True); image.save(path, optimize=True)
        icon = os.path.join(game, entry['id'] + '.webp'); os.makedirs(os.path.dirname(icon), exist_ok=True)
        framed.resize((256, 256), Image.LANCZOS).save(icon, 'WEBP', quality=86, method=6)
        done += 1
    b.close()
print('rendered', done, 'pictures in', round(time.time() - t0), 's')

# index and contact sheets for the owner
os.makedirs(os.path.join(out, 'sheets'), exist_ok=True)
with open(os.path.join(out, 'index.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(['picture', 'label', 'group', 'kind', 'rarity', 'band', 'set', 'game path'])
    for e in catalog: w.writerow([e['id'] + '.png', e['label'], e['group'], e['kind'], e['rarity'], e['band'], e['setLabel'], e['url']])
groups = {}
for e in catalog: groups.setdefault(e['group'] if e['group'] not in ('look', 'codex') else e['group'] + '-' + e['rarity'], []).append(e)
for name, entries in groups.items():
    entries = [e for e in entries if os.path.exists(os.path.join(out, 'framed', e['id'] + '.png'))]
    if not entries: continue
    cell, cols = 200, 8; rows = (len(entries) + cols - 1) // cols
    sheet = Image.new('RGB', (cell * cols, (cell + 34) * rows), (18, 16, 22)); d = ImageDraw.Draw(sheet)
    for i, e in enumerate(entries):
        im = Image.open(os.path.join(out, 'framed', e['id'] + '.png')).convert('RGBA').resize((cell - 10, cell - 10), Image.LANCZOS)
        x, y = (i % cols) * cell, (i // cols) * (cell + 34); sheet.paste(im, (x + 5, y + 5), im)
        label = e['label'] if len(e['label']) <= 30 else e['label'][:29] + '…'; d.text((x + 6, y + cell - 2), label, fill=(230, 226, 240))
    sheet.save(os.path.join(out, 'sheets', name + '.jpg'), quality=86)
print('sheets', sorted(groups))
