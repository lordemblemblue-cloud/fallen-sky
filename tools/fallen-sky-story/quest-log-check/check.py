"""Plays the intro in a headless browser and checks what the player sees in the Quest Logbook, the HUD quest
tracker and the story overlay. The page is built by build.mjs (the real components, runtime and quest store).

    python3 tools/fallen-sky-story/quest-log-check/check.py [--dist <folder>] [--shots <folder>]

Needs Python Playwright with Chromium. Prints one line per check and exits 1 when any fails. The screenshots
show the logbook and the tracker; the story overlay is styled by the game's Tailwind build, which this page
does not have, so the overlay is checked by its elements and not shown.
"""
import argparse, functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

here = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('--dist', default=os.path.join(here, 'dist'))
ap.add_argument('--shots', default=os.path.join(here, 'shots'))
args = ap.parse_args()
os.makedirs(args.shots, exist_ok=True)
out = args.shots

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_address[1]}/index.html'

results = []
def ok(name, cond, detail=''):
    results.append((name, bool(cond), detail))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
    pg.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text[:300]) if m.type == 'error' else None)
    pg.goto(url)
    pg.wait_for_function('window.__harness')
    H = lambda js: pg.evaluate(js)
    # ---- M01 on the road ----
    st = H("__harness.step('start')")
    H("__harness.tracker()")
    t = pg.inner_text('#hud')
    ok('M01 is in the HUD tracker from the start', 'The Journey Home' in t and 'Follow the road home.' in t, t.replace('\n', ' | '))
    H("__harness.step('m01_light')")
    pg.wait_for_timeout(100)
    t = pg.inner_text('#hud')
    ok('tracker follows the story (the light has fallen)', 'Find where the light fell, when ready.' in t, t.replace('\n', ' | '))
    pg.screenshot(path=out + '/01-tracker-m01.png')
    # ---- M02, two steps done ----
    st = H("__harness.step('m02_mid')")
    ok('M01 paid once on completion', st['paid'] == ['M01:5'] and st['sheet']['level'] == 2, json.dumps(st['paid']))
    H("__harness.unmount('hud')")  # in the game the tracker is hidden while the logbook is open
    H("__harness.logbook()")
    pg.wait_for_timeout(200)
    text = pg.inner_text('#logbook')
    flat = ' '.join(text.split())
    ok('logbook lists the active chapter under Main Story', 'The Broken Seal' in flat and 'Main Story' in flat, flat[:300])
    ok('logbook shows the place instead of a quest giver', 'Location:' in flat and 'Lunar Clearing' in flat and 'Quest Giver' not in flat)
    ok('logbook shows the campaign name', 'The Threads of Our Pain' in flat)
    ok('done and reached steps are listed', all(s in flat for s in ['Find the source of the light.', 'Look closer at the edge of the light.', 'Tell her if anything moves.']))
    ok('the step not reached yet is not listed', 'Stand behind her' not in flat)
    ok('the reward is listed', '7' in flat and 'Experience' in flat)
    ok('a story chapter has no Abandon button', pg.locator('#logbook button.axe-quest-abandon').count() == 0)
    ok('the chapter is the tracked quest', 'Currently Tracked' in flat)
    done_rows = pg.locator('#logbook .axe-quest-objective .axe-quest-check.is-done').count()
    all_rows = pg.locator('#logbook .axe-quest-objective').count()
    ok('two of three listed steps are ticked', (done_rows, all_rows) == (2, 3), f'{done_rows}/{all_rows}')
    pg.screenshot(path=out + '/02-logbook-m02-active.png')
    # the Completed tab
    pg.get_by_role('button', name='Completed', exact=True).first.click()
    pg.wait_for_timeout(150)
    flat = ' '.join(pg.inner_text('#logbook').split())
    ok('Completed tab holds M01 with its reward and place', 'The Journey Home' in flat and 'Opening Forest Road' in flat and 'Completed' in flat and '5' in flat, flat[:260])
    ok('a completed chapter lists all its steps', all(s in flat for s in ['Follow the road home.', 'Keep to the road.', 'Find where the light fell, when ready.']))
    pg.screenshot(path=out + '/03-logbook-m01-completed.png')
    # the Story section filter
    pg.get_by_role('button', name='Story', exact=True).first.click()
    pg.get_by_role('button', name='All', exact=True).first.click()
    pg.wait_for_timeout(150)
    flat = ' '.join(pg.inner_text('#logbook').split())
    ok('the Story section shows both chapters', 'The Journey Home' in flat and 'The Broken Seal' in flat)
    H("__harness.unmount('logbook')")
    H("__harness.tracker()")
    # ---- the fight ----
    H("__harness.overlay()")
    H("__harness.step('fight')")
    H("__harness.step('fight_talk')")
    pg.wait_for_timeout(100)
    ok('before the fight they talk: conversation mode', pg.locator('[data-threads-conversation="true"]').count() == 1 and pg.locator('[data-testid="threads-line"]').count() == 1)
    ok('the HUD is hidden during the conversation', not pg.locator('.jade-quest-tracker').is_visible())
    st = H("__harness.step('fight_stage2')")
    pg.wait_for_timeout(100)
    ok('a line in the fight is a caption', pg.locator('[data-testid="threads-fight-line"]').count() == 1 and pg.locator('[data-threads-conversation="true"]').count() == 0, json.dumps(st['ui'].get('line')))
    ok('the HUD stays during a fight line', pg.locator('.jade-quest-tracker').is_visible())
    ok('the fight caption does not take clicks', pg.evaluate("getComputedStyle(document.querySelector('[data-testid=\"threads-fight-line\"]')).pointerEvents") == 'none')
    notice = pg.locator('[data-testid="threads-notice"]')
    ok('the stage card is on screen', notice.count() == 1 and 'Stage 2 of 3' in notice.inner_text(), notice.inner_text() if notice.count() else '')
    ok('the overlay leaves the objective to the tracker', pg.locator('[data-testid="threads-objective"]').count() == 0)
    t = pg.inner_text('#hud')
    ok('tracker shows the fight chapter', 'The Fractured Beast' in t and 'Keep the creature away from the woman.' in t, t.replace('\n', ' | '))
    pg.screenshot(path=out + '/04-fight-stage2.png')
    # ---- the end ----
    st = H("__harness.step('done')")
    ok('all three paid once, level 5', st['paid'] == ['M01:5', 'M02:7', 'M03:36'] and st['sheet'] == {'level': 5, 'xp': 0}, json.dumps([st['paid'], st['sheet']]))
    ok('all three completed in the log', st['log']['completedIds'] == ['M01', 'M02', 'M03'] and st['log']['acceptedIds'] == [])
    pg.wait_for_timeout(100)
    ok('tracker is empty of the story', pg.locator('.jade-quest-tracker').count() == 0)
    H("__harness.unmount('overlay')")
    H("__harness.logbook()")
    pg.get_by_role('button', name='Completed', exact=True).first.click()
    pg.wait_for_timeout(150)
    pg.locator('#logbook button.axe-quest-entry', has_text='The Fractured Beast').first.click()
    pg.wait_for_timeout(150)
    flat = ' '.join(pg.inner_text('#logbook').split())
    ok('the fight chapter shows both its steps and 36 experience', 'Keep the creature away from the woman.' in flat and 'Stay close.' in flat and '36' in flat)
    ok('the logbook holds the three completed chapters', all(s in flat for s in ['The Journey Home', 'The Broken Seal', 'The Fractured Beast']))
    pg.screenshot(path=out + '/05-logbook-all-completed.png')
    ok('no page errors', not errors, ' || '.join(errors[:4]))
    b.close()
bad = [r for r in results if not r[1]]
for name, good, detail in results:
    print(('PASS ' if good else 'FAIL ') + name + ((' :: ' + detail) if (detail and not good) else ''))
print(f'{len(results) - len(bad)}/{len(results)} passed')
sys.exit(1 if bad else 0)
