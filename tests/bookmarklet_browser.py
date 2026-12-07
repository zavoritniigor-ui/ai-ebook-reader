# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The «Переклад» bookmark for Chrome on Android (proxy-assets/bookmarklet.js; the bookmark's code is in
extensions/mauril/README.md).

The bookmark's own line is run on a local page standing in for a Mauril lesson (its address pointed at the test
server). Checked: the panel comes (a tap on a word: translation, asked by the page itself from Google), with no request
to the owner's speech server or to a dictionary worker of the site; video subtitles become tappable text; a second tap
on the bookmark adds nothing; the scripts carry the version bookmarklet.js names; a site whose security rules refuse
scripts gets a message instead of silence; the README's bookmark points at production.
"""
import hashlib, json, os, re, time
from browser_cdp import CDP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding='utf-8').read()
loader = read('proxy-assets', 'bookmarklet.js')
version = hashlib.sha256((read('proxy-assets', 'translate.js') + read('extensions', 'mauril', 'captions.js')).encode()).hexdigest()[:12]
assert f"const VERSION = '{version}'" in loader, 'update VERSION in proxy-assets/bookmarklet.js: ' + version
readme = read('extensions', 'mauril', 'README.md')
m = re.search(r'```\n(javascript:[^\n]+)\n```', readme)
assert m, 'the bookmark line is missing from extensions/mauril/README.md'
BOOKMARK = m.group(1)
assert "'https://ai-ebook-reader.pages.dev/proxy-assets/bookmarklet.js?t='" in BOOKMARK, BOOKMARK
print('PASS 0 the loader names the scripts\' version; the README\'s bookmark loads it from production', flush=True)

BASE = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html').rsplit('/', 1)[0]
LOCAL = BOOKMARK[len('javascript:'):].replace('https://ai-ebook-reader.pages.dev/', BASE + '/')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True)
c.call('Emulation.setDeviceMetricsOverride', width=800, height=1000, deviceScaleFactor=1, mobile=True)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__errors = []; addEventListener('error', e => { if (e.message) __errors.push(e.message); });
window.__alerts = []; window.alert = m => __alerts.push(String(m));
window.__asked = []; window.__plays = [];
try { localStorage.clear(); } catch (e) {}
window.Audio = function (src) { return { src, play() { __plays.push(src); return Promise.resolve(); }, pause() {} }; };
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak() {}, cancel() {}, resume() {}, getVoices: () => [] } });
window.Translator = undefined;
const realFetch = window.fetch;
window.fetch = (input, init) => { const u = typeof input === 'string' ? input : input.url; __asked.push(u);
  if (/translate\.googleapis\.com/.test(u)) { const q = new URL(u).searchParams;
    return Promise.resolve(new Response(JSON.stringify([[['[' + q.get('tl') + '] ' + q.get('q'), q.get('q')]], null, 'fr']), { headers: { 'content-type': 'application/json' } })); }
  return realFetch(input, init); };
window.__workers = []; const W = window.Worker; window.Worker = function (u, o) { __workers.push(String(u)); return new W(u, o); };
''')


def check(name, expression, timeout=0):
    deadline = time.monotonic() + timeout
    result = c.js(expression)
    while result is not True and time.monotonic() < deadline:
        time.sleep(.15); result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({asked: __asked, errors: __errors, alerts: __alerts, workers: __workers})"))
    print('PASS', name, flush=True)


def tap_word(sel, word):
    pt = c.js(f"""(() => {{ const el = document.querySelector({json.dumps(sel)}); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {{ const i = n.data.indexOf({json.dumps(word)}); if (i >= 0) {{ const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + {len(word)});
        const b = r.getBoundingClientRect(); return {{ x: b.left + b.width / 2, y: b.top + b.height / 2 }}; }} }} return null; }})()""")
    assert pt, ('no such word', sel, word)
    c.call('Input.dispatchMouseEvent', type='mousePressed', x=pt['x'], y=pt['y'], button='left', buttons=1, clickCount=1)
    c.call('Input.dispatchMouseEvent', type='mouseReleased', x=pt['x'], y=pt['y'], button='left', buttons=0, clickCount=1)
    time.sleep(.6)


PANEL = "document.querySelector('div[data-pp]')"
SRC = f"({PANEL}?.shadowRoot.querySelector('.src').textContent || '')"
TR = f"({PANEL}?.shadowRoot.querySelector('.tr').textContent || '')"
c.call('Page.navigate', url=BASE + '/tests/fixtures/mauril/page.html')
c.wait("document.readyState === 'complete'", timeout=20)
c.js(LOCAL + '; 1')
check('1 the bookmark puts the panel\'s «⇄» on the page', "document.querySelectorAll('button[data-pp]').length === 1", timeout=10)
check('1a the scripts carry the version', f"[...document.querySelectorAll('script[data-mode=bookmarklet]')].length === 2 && [...document.querySelectorAll('script[data-mode=bookmarklet]')].every(s => s.src.endsWith('?v={version}'))")
tap_word('#q', 'chat')
check('2 a tap on a word: its translation, asked by the page from Google', f"{SRC} === 'chat' && {TR} === '[uk] chat' && __asked.some(u => u.includes('translate.googleapis.com') && u.includes('q=chat'))", timeout=3)
check("2a no request to the owner's speech server, no dictionary worker on the site's address",
      "!__asked.some(u => /api\\/speech|dict/.test(u)) && __workers.length === 0 && __plays.some(u => u.includes('translate_tts'))")
c.js(f"{PANEL}.shadowRoot.querySelector('.close').click(); 1")
c.js("""(() => { const v = document.getElementById('v'); window.__track = v.addTextTrack('subtitles', 'Français', 'fr');
  __track.addCue(new VTTCue(0, 100, "Il fait beau aujourd'hui.")); __track.mode = 'showing'; return 1; })()""")
c.wait("document.getElementById('v').readyState >= 1", timeout=10)
c.js("(v => { v.currentTime = 1; return 1; })(document.getElementById('v'))")
check('3 video subtitles become text that can be tapped', "(b => !!b && b.style.display === 'block' && b.textContent === \"Il fait beau aujourd'hui.\")(document.querySelector('[data-pp-captions]'))", timeout=5)
tap_word('[data-pp-captions]', 'beau')
check('3a ... and a tap there translates the word', f"{SRC} === 'beau'", timeout=3)
c.js(LOCAL + '; 1')
time.sleep(1.5)
check('4 a second tap on the bookmark adds nothing', "document.querySelectorAll('button[data-pp]').length === 1 && document.querySelectorAll('script[data-mode=bookmarklet]').length === 2")
check('5 no page errors', "__errors.length === 0 || JSON.stringify(__errors)")

c.call('Page.navigate', url=BASE + '/tests/fixtures/mauril/csp.html')
c.wait("document.readyState === 'complete'", timeout=20)
c.js(LOCAL + '; 1')
check('6 a site that refuses scripts: the bookmark says so instead of silence', "__alerts.length === 1 && __alerts[0].includes('Переклад')", timeout=5)
print('ALL PASS')
