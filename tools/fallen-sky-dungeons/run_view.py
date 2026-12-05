import asyncio, subprocess, sys, time, json, base64, os
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(HERE, 'shots'), exist_ok=True)
from playwright.async_api import async_playwright
which = sys.argv[1]
plan = json.load(open(sys.argv[2]))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8772', '--bind', '127.0.0.1'], cwd=os.path.join(HERE, 'site'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
        page = await b.new_page(viewport={'width': 1280, 'height': 720})
        errs = []
        page.on('pageerror', lambda e: errs.append('[pageerror] ' + str(e)[:400]))
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}'[:300]) if m.type in ('error', 'warning') else None)
        await page.goto('http://127.0.0.1:8772/view.html')
        await page.wait_for_function('window.__ready === true', timeout=60000)
        info = await page.evaluate(f'window.__build({json.dumps(which)})')
        print('BUILD', json.dumps(info))
        for i, s in enumerate(plan.get('shots', [])):
            url = await page.evaluate('([e,t,p]) => window.__shot(e,t,p)', [s['eye'], s['target'], s.get('player')])
            fn = os.path.join(HERE, 'shots', f'{which}_{i}.jpg')
            open(fn, 'wb').write(base64.b64decode(url.split(',')[1]))
        if plan.get('probe'):
            print('PROBE', json.dumps(await page.evaluate('(p) => window.__probe(p)', plan['probe'])))
        for w in plan.get('walks', []):
            print('WALK', w.get('name'), json.dumps(await page.evaluate('([p,s]) => window.__walk(p,s)', [w['path'], w['start']])))
        for u in plan.get('uses', []):
            print('USE', json.dumps(u), json.dumps(await page.evaluate('([x,z,y]) => window.__use(x,z,y)', u)))
        for st in plan.get('seq', []):
            if 'walk' in st:
                print('SEQ walk', st.get('name'), json.dumps(await page.evaluate('([p,s]) => window.__walk(p,s)', [st['walk'], st['start']])))
            elif 'use' in st:
                print('SEQ use', json.dumps(st['use']), json.dumps(await page.evaluate('([x,z,y]) => window.__use(x,z,y)', st['use'])))
            elif 'hint' in st:
                print('SEQ hint', json.dumps(st['hint']), json.dumps(await page.evaluate('([x,z,y]) => window.__hint(x,z,y)', st['hint'])))
            elif 'tick' in st:
                await page.evaluate('([t]) => window.__tick(t)', [st['tick']])
        for rc in plan.get('reach', []):
            print('REACH', rc.get('name'), json.dumps(await page.evaluate('([s,g,c]) => window.__reach(s,g,c)', [rc['start'], rc['goal'], rc.get('cell', 1)])))
        for r in plan.get('rays', []):
            print('RAY', json.dumps(r), json.dumps(await page.evaluate('([o,d,w]) => window.__ray(o,d,w)', r)))
        print('ERRORS', [e for e in errs if 'favicon' not in e][:12])
        await b.close()
asyncio.run(main())
srv.terminate()
