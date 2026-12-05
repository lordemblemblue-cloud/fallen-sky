import asyncio, subprocess, sys, time, json, base64, os
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(HERE, 'shots'), exist_ok=True)
from playwright.async_api import async_playwright
plan = json.load(open(sys.argv[1]))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8773', '--bind', '127.0.0.1'], cwd=os.path.join(HERE, 'site'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
        page = await b.new_page(viewport={'width': 1280, 'height': 720})
        errs = []
        page.on('pageerror', lambda e: errs.append('[pageerror] ' + str(e)[:400]))
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}'[:300]) if m.type in ('error',) else None)
        await page.goto('http://127.0.0.1:8773/pit.html')
        await page.wait_for_function('window.__ready === true', timeout=120000)
        print('BUILD', json.dumps(await page.evaluate('window.__build()')))
        for i, s in enumerate(plan.get('shots', [])):
            url = await page.evaluate('([e,t]) => window.__shot(e,t)', [s['eye'], s['target']])
            open(os.path.join(HERE, 'shots', f'pit_{i}.jpg'), 'wb').write(base64.b64decode(url.split(',')[1]))
        print('CHECKS', json.dumps(await page.evaluate('window.__checks()'), indent=1))
        print('ERRORS', errs[:10])
        await b.close()
asyncio.run(main())
srv.terminate()
