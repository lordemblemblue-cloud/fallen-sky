"""Plays weapon switches mid-combo on both fused bodies in a headless browser, with the real player controller, weapon
runtime and clips, and checks what happens frame by frame. build.mjs makes the page.

    node tools/fallen-sky-combat/chain-check/build.mjs
    node tools/fallen-sky-combat/chain-check/build.mjs --root <a checkout of main> --label before     (optional)
    python3 tools/fallen-sky-combat/chain-check/check.py [--before] [--dist <folder>] [--shots <folder>]

Needs Python Playwright with Chromium, and Pillow for the pictures. Prints one line per check and exits 1 when any
fails. The pictures (one row of frames per cut-in, 1/60 s apart; with --before, the same cut-in on main above it) go to
--shots. What it cannot show: the weapon forming in the hand (the summon's effect), enemies, the camera, the game's
frame rate, and the Dagger pack's own clips (they are on the media host: Phantom Blade plays the weapon pack's cuts here).
"""
import argparse, base64, io, json, os, sys, threading, http.server
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

here = os.path.dirname(os.path.abspath(__file__))
repo = os.path.abspath(os.path.join(here, '..', '..', '..'))
ap = argparse.ArgumentParser()
ap.add_argument('--dist', default=os.path.join(here, 'dist'))
ap.add_argument('--shots', default=os.path.join(here, 'shots'))
ap.add_argument('--before', action='store_true', help='also play the bundle built with --label before, and compare')
ap.add_argument('--bodies', default='Male,Female')
args = ap.parse_args()
os.makedirs(args.shots, exist_ok=True)
public = os.path.join(repo, 'public')

class Files(http.server.SimpleHTTPRequestHandler):
    """/__check/... is the built page; everything else is the game's public folder, at the paths the game fetches."""
    def log_message(self, *a): pass
    def translate_path(self, path):
        p = path.split('?', 1)[0].split('#', 1)[0]
        if p.startswith('/__check/'):
            return os.path.join(args.dist, os.path.normpath(p[len('/__check/'):]).lstrip('/'))
        return os.path.join(public, os.path.normpath(p).lstrip('/'))
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Files)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_address[1]}'

# each cut-in: the swing on screen (kind, step), then the other weapon's swing (kind, step)
CUT_INS = [
    ('swordCombo', 0, 'bowGround', 1), ('swordCombo', 1, 'bowGround', 2), ('bowGround', 0, 'swordCombo', 1),
    ('bowGround', 2, 'swordCombo', 0), ('swordCombo', 1, 'daggerPhantom', 2), ('daggerPhantom', 1, 'swordCombo', 2),
    ('bowGround', 1, 'daggerPhantom', 2), ('daggerPhantom', 2, 'bowGround', 3), ('daggerLight', 0, 'swordCombo', 1),
    # the roughest pair measured (measure.mjs): the left arm crosses in one frame, with the old cut and with the blend
    ('swordCombo', 0, 'daggerPhantom', 1),
]
# basic clicks at the cancel points, the weapon changed between them: the count is left to the game
ROTATIONS = [
    ['sword', 'sword', 'bow', 'daggers', 'sword'],
    ['sword', 'bow', 'daggers', 'sword', 'bow', 'daggers'],
    ['bow', 'bow', 'sword', 'sword', 'daggers', 'daggers', 'bow'],
]
FRAMES, W, H, PER_ROW = 13, 300, 340, 7

results = []
def ok(name, cond, detail=''):
    results.append((name, bool(cond), detail))

def picture(data_url):
    return Image.open(io.BytesIO(base64.b64decode(data_url.split(',', 1)[1]))).convert('RGB')

def tile(rows, cells, title_of):
    """rows: [(label, result, image)] -> one sheet, PER_ROW frames a line, a title line above each block"""
    lines = (cells + PER_ROW - 1) // PER_ROW
    sheet = Image.new('RGB', (min(cells, PER_ROW) * W, len(rows) * (lines * H + 26)), (20, 22, 26))
    draw = ImageDraw.Draw(sheet)
    y = 0
    for label, result, image in rows:
        draw.text((8, y + 7), title_of(label, result), fill=(255, 207, 90))
        y += 26
        for k in range(cells):
            sheet.paste(image.crop((k * W, 0, (k + 1) * W, H)), ((k % PER_ROW) * W, y + (k // PER_ROW) * H))
        y += lines * H
    return sheet

def jump(result):
    """the largest change of a hand's speed from one frame to the next, from the click through the first 0.2 s (m/s)"""
    worst, last = 0, result['atCut']
    for f in result['frames']:
        if f['t'] > 0.2 + 1e-6: break
        worst = max(worst, abs(f['rightHand'] - last['rightHand']), abs(f['leftHand'] - last['leftHand']))
        last = f
    return worst

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    builds = (['before'] if args.before else []) + ['after']
    for body in [b for b in args.bodies.split(',') if b]:
        pages, problems = {}, []
        for build in builds:
            page = browser.new_page(viewport={'width': 900, 'height': 520})
            page.on('pageerror', lambda e, build=build: problems.append(f'{build}: {str(e)[:300]}'))
            page.on('console', lambda m, build=build: problems.append(f'{build}: console.error {m.text[:300]}') if m.type == 'error' else None)
            page.goto(f'{base}/__check/index.html?build={build}')
            page.wait_for_function('window.__chain', timeout=60000)
            info = page.evaluate(f"__chain.load('{body}')")
            pages[build] = page
            ok(f'{body} ({build}): the body, its three weapons and the clips load',
               info['weapons'] == ['sword', 'bow', 'daggers'] and all(info['kinds'].get(k) for k in ['swordCombo', 'swordTwoHand', 'bowGround', 'daggerPhantom', 'daggerLight']),
               f"{info['authored']} authored clips")
        after = pages['after']

        # ---- the count across three weapons ----
        for plan in ROTATIONS:
            name = ' > '.join(plan)
            rows = []
            for build in builds:
                r = pages[build].evaluate(f"__chain.sequence({json.dumps(plan)})")
                rows.append((build, r, picture(r['sheet'])))
            r = rows[-1][1]
            steps = [press['step'] for press in r['presses']]
            ok(f'{body}: {name}: every click swings', all(press['accepted'] for press in r['presses']), ', '.join(press['state'] for press in r['presses']))
            ok(f'{body}: {name}: the count goes on through every change of weapon', steps == list(range(1, len(plan) + 1)), str(steps))
            for n, press in enumerate(r['presses']):
                kind = {'sword': 'swordCombo', 'bow': 'bowGround', 'daggers': 'daggerPhantom'}[press['weapon']]
                if press['chainKind'] != kind:
                    ok(f'{body}: {name}: click {n + 1} swings the weapon in hand', False, f"{press['chainKind']} with the {press['weapon']}")
            if args.before:
                was = [press['step'] for press in rows[0][1]['presses']]
                ok(f'{body}: {name}: on main the count started over at the sword', was != steps, f'main {was}')
            sheet = tile(rows, len(plan), lambda label, res: f"{label}: " + '   '.join(f"{q['weapon']} {q['state']} ({q['step']})" for q in res['presses']))
            sheet.save(os.path.join(args.shots, f"{body.lower()}-count-{'-'.join(w[0] for w in plan)}.png"))

        # ---- each cut-in, frame by frame ----
        for frm, i, to, j in CUT_INS:
            rows = []
            for build in builds:
                r = pages[build].evaluate(f"__chain.transition({{from: '{frm}', i: {i}, to: '{to}', j: {j}, frames: {FRAMES}}})")
                if 'sheet' not in r:
                    ok(f'{body} ({build}): {frm} {i + 1} > {to} {j + 1} plays', False, str(r)); continue
                rows.append((build, r, picture(r['sheet'])))
            if len(rows) != len(builds): continue
            r = rows[-1][1]
            name = f"{body}: {r['outgoing']} > {r['incoming']}"
            ok(f'{name}: the contact comes when the clip says', r['contactAt'] is not None, f"{r['contactAt']} s after the click")
            if r['weightAtContact'] is not None:
                ok(f'{name}: the swing is in at its contact', r['weightAtContact'] >= 0.78, f"{round(r['weightAtContact'] * 100)}% in; blend {r['blendSeconds']} s")
            if r['blendSeconds'] is not None:
                ok(f'{name}: the blend is longer than the old 0.06 s cut and no longer than 0.16 s', 0.0667 < r['blendSeconds'] <= 0.1667 + 1e-6, f"{r['blendSeconds']} s")
            if args.before:
                b = rows[0][1]
                ok(f'{name}: the contact is where it was on main', b['contactAt'] == r['contactAt'], f"main {b['contactAt']} s, now {r['contactAt']} s")
                ok(f'{name}: the hands jump less from frame to frame than on main', jump(r) < jump(b),
                   f"main {jump(b):.1f} m/s, now {jump(r):.1f} m/s")
            sheet = tile(rows, FRAMES + 1, lambda label, res: f"{label}: {res['outgoing']} > {res['incoming']}   blend {res['blendSeconds']} s   contact {res['contactAt']} s after the click"
                         f"   largest frame-to-frame change of hand speed {jump(res):.1f} m/s")
            sheet.save(os.path.join(args.shots, f"{body.lower()}-{r['outgoing']}-{r['incoming']}.png"))
        ok(f'{body}: no page errors', not problems, '; '.join(problems[:3]))
        for page in pages.values(): page.close()
    browser.close()

width = max(len(name) for name, _, _ in results)
for name, passed, detail in results:
    print(('ok   ' if passed else 'FAIL ') + name.ljust(width) + ('  ' + detail if detail else ''))
failed = [name for name, passed, _ in results if not passed]
print(f'{len(results) - len(failed)} of {len(results)} checks passed; pictures in {args.shots}')
sys.exit(1 if failed else 0)
