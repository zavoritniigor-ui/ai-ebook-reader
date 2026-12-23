# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The Mauril browser extension (extensions/mauril/, built by tools/build_mauril_extension.py).

A local page stands in for a Mauril lesson (tests/fixtures/mauril/page.html). The extension's content scripts
(bridge.js, proxy-assets/translate.js, captions.js) run in an isolated world, as a browser runs content scripts, with
the extension's background stubbed (its answers recorded). Checked: a tap on a word opens the panel with its translation
and the offline dictionary's entry, both asked through the background (never with the page's own fetch, which Mauril's
security rules could block), and the owner's speech server is not asked; the page's scripts cannot see the bridge;
«Речення ⤢» gives the sentence; the browser-drawn subtitles of a video become a bar of real text over the video,
a tap on a word there translates it and pauses the video; subtitles turned off in the player take the bar away.
On a page of our reading proxy (which has its own panel) the extension stands aside. Also: the build puts every file
the manifest names into the extension.
"""
import json, os, subprocess, sys, time, zipfile
from browser_cdp import CDP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
build = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build_mauril_extension.py')], capture_output=True, text=True, timeout=120)
assert build.returncode == 0, build.stdout + build.stderr
manifest = json.load(open(os.path.join(ROOT, 'extensions', 'mauril', 'manifest.json'), encoding='utf-8'))
with zipfile.ZipFile(os.path.join(ROOT, 'build', 'mauril-extension.zip')) as z:
    names = set(z.namelist())
needed = set(manifest['content_scripts'][0]['js'] + manifest['background']['scripts'] + [manifest['background']['service_worker']]
             + list(manifest['icons'].values()) + ['manifest.json', 'dict/fr-uk.json'])
assert needed <= names, ('the built extension misses', needed - names)
assert manifest['content_scripts'][0]['matches'] == ['https://app.mauril.ca/*', 'https://*.banq.qc.ca/*'], 'by itself the extension runs on Mauril and BAnQ only'
# Chrome/Firefox match patterns: «*.» takes any depth of subdomain, so the library's own sign-in gateway is covered too
# (owner, 2026-12-08: PressReader at www-pressreader-com.res.banq.qc.ca, reachable only through the library).
import fnmatch
assert fnmatch.fnmatch('https://www-pressreader-com.res.banq.qc.ca/fr/magazines', 'https://*.banq.qc.ca/*')
print('PASS 0 the build packs every file the manifest names; content scripts by themselves only on Mauril and BAnQ', flush=True)

read = lambda *p: open(os.path.join(ROOT, *p), encoding='utf-8').read()
content = '\n;\n'.join(read(*p) for p in [('extensions', 'mauril', 'bridge.js'), ('proxy-assets', 'translate.js'), ('extensions', 'mauril', 'captions.js')])

# The extension's world: chrome.runtime.sendMessage answered as background.js would, every message recorded where the
# test can read it (a data attribute: the page's world shares the DOM, not the variables). Sound recorded, not played.
WORLD = r'''
const rec = (k, v) => { const d = document.documentElement; const all = JSON.parse(d.dataset[k] || '[]'); all.push(v); d.dataset[k] = JSON.stringify(all); };
globalThis.chrome = { runtime: { id: 'test', sendMessage: async msg => {
  rec('ppMsgs', msg);
  if (msg.pp === 'translate') { const q = new URL(msg.url).searchParams; return { ok: true, status: 200, data: [[['[' + q.get('tl') + '] ' + q.get('q'), q.get('q')]], null, 'fr'] }; }
  if (msg.pp === 'dict') return { entries: msg.word === 'chat' ? [{ lemma: 'chat', pos: 'N', gender: 'm', meanings: ['кіт'] }] : [] };
} } };
globalThis.Audio = function (src) { return { src, play() { rec('ppPlays', src); return Promise.resolve(); }, pause() {} }; };
Object.defineProperty(globalThis, 'speechSynthesis', { configurable: true, value: { speak() {}, cancel() {}, resume() {}, getVoices: () => [] } });
globalThis.Translator = undefined;
document.addEventListener('DOMContentLoaded', () => {
''' + content + r'''
});
'''

BASE = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html').rsplit('/', 1)[0]
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable')
c.call('Emulation.setDeviceMetricsOverride', width=412, height=860, deviceScaleFactor=1, mobile=True)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__errors = []; addEventListener('error', e => __errors.push(e.message));
window.__pageFetch = []; const f = window.fetch; window.fetch = (u, i) => { __pageFetch.push(String(u && u.url || u)); return f(u, i); };
try { localStorage.clear(); } catch (e) {}
''')
c.call('Page.addScriptToEvaluateOnNewDocument', source=WORLD, worldName='mauril-extension')
c.call('Page.navigate', url=BASE + '/tests/fixtures/mauril/page.html')
c.wait("document.readyState === 'complete' && !!document.querySelector('button[data-pp]')", timeout=20)


def pause(s): time.sleep(s)


def check(name, expression, timeout=0):
    deadline = time.monotonic() + timeout
    result = c.js(expression)
    while result is not True and time.monotonic() < deadline:
        time.sleep(.15); result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({msgs: document.documentElement.dataset.ppMsgs, fetch: __pageFetch, errors: __errors})"))
    print('PASS', name, flush=True)


PANEL = "document.querySelector('div[data-pp]')"
SHOWN = f"(p => !!p && p.style.display === 'block')({PANEL})"
SRC = f"({PANEL}?.shadowRoot.querySelector('.src').textContent || '')"
TR = f"({PANEL}?.shadowRoot.querySelector('.tr').textContent || '')"
MSGS = "JSON.parse(document.documentElement.dataset.ppMsgs || '[]')"


def word_pt(sel, word):
    pt = c.js(f"""(() => {{ const el = document.querySelector({json.dumps(sel)}); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {{ const i = n.data.indexOf({json.dumps(word)}); if (i >= 0) {{ const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + {len(word)});
        const b = r.getBoundingClientRect(); return {{ x: b.left + b.width / 2, y: b.top + b.height / 2 }}; }} }} return null; }})()""")
    assert pt, ('no such word', sel, word)
    return pt


def tap_word(sel, word):
    pt = word_pt(sel, word)
    c.call('Input.dispatchMouseEvent', type='mousePressed', x=pt['x'], y=pt['y'], button='left', buttons=1, clickCount=1)
    c.call('Input.dispatchMouseEvent', type='mouseReleased', x=pt['x'], y=pt['y'], button='left', buttons=0, clickCount=1)
    pause(.6)


check('1 the bridge lives in the extension\'s world only: the page\'s scripts cannot see it', "typeof window.__ppExtension === 'undefined'")
tap_word('#q', 'chat')
check('2 a tap on a word: the panel shows it and its translation', f"{SHOWN} && {SRC} === 'chat' && {TR} === '[uk] chat'", timeout=3)
check('2a the translation was asked through the extension background, never with the page\'s fetch',
      f"{MSGS}.some(m => m.pp === 'translate' && m.url.startsWith('https://translate.googleapis.com/translate_a/single?') && m.url.includes('q=chat'))"
      " && !__pageFetch.some(u => /translate\\.googleapis|api\\/speech/.test(u))")
check('2b the offline dictionary entry is asked through the background and shown',
      f"{MSGS}.some(m => m.pp === 'dict' && m.word === 'chat') && {PANEL}.shadowRoot.querySelector('.dict').textContent.includes('кіт')", timeout=3)
check('2c the word is read aloud (Google voice) and the owner\'s speech server is not asked',
      "JSON.parse(document.documentElement.dataset.ppPlays || '[]').some(u => u.includes('translate_tts') && u.includes('q=chat')) && !__pageFetch.length")
c.js(f"{PANEL}.shadowRoot.querySelector('.sent').click(); 1")
check('3 «Речення ⤢» translates the sentence around the word', f"{SRC} === 'Le chat dort sur le canapé.' && {TR} === '[uk] Le chat dort sur le canapé.'", timeout=3)
c.js(f"{PANEL}.shadowRoot.querySelector('.close').click(); 1")
pause(.3)
tap_word('#b', 'Continuer')
check("4 a tap on the site's own button is left to the site", f"!{SHOWN}")

# ---------------------------------------------------------------- subtitles the browser draws
c.js("""(() => { const v = document.getElementById('v'); window.__track = v.addTextTrack('subtitles', 'Français', 'fr');
  __track.addCue(new VTTCue(0, 100, "Il fait <b>beau</b> aujourd'hui. On va au parc."));
  __track.mode = 'showing'; return 1; })()""")
c.wait("document.getElementById('v').readyState >= 1", timeout=10)
c.js("(v => { v.currentTime = 1; return 1; })(document.getElementById('v'))")
BAR = "document.querySelector('[data-pp-captions]')"
check('5 browser-drawn subtitles become a bar of real text over the video (the track keeps running hidden)',
      f"!!{BAR} && {BAR}.style.display === 'block' && {BAR}.textContent === \"Il fait beau aujourd'hui. On va au parc.\" && __track.mode === 'hidden'", timeout=5)
check('5a the bar sits over the bottom of the video',
      f"(b => {{ const v = document.getElementById('v').getBoundingClientRect(), r = b.getBoundingClientRect(); return r.bottom <= v.bottom && r.top >= v.top && r.left >= v.left; }})({BAR})")
c.js("document.getElementById('v').play().then(() => 1, () => 0)")
c.wait("!document.getElementById('v').paused", timeout=5)
tap_word('[data-pp-captions]', 'beau')
check('6 a tap on a subtitle word translates it and pauses the video',
      f"{SHOWN} && {SRC} === 'beau' && {TR} === '[uk] beau' && document.getElementById('v').paused", timeout=3)
c.js(f"{PANEL}.shadowRoot.querySelector('.sent').click(); 1")
check("6a «Речення ⤢» on a subtitle gives its sentence", f"{SRC} === \"Il fait beau aujourd'hui.\"", timeout=3)
c.js(f"{PANEL}.shadowRoot.querySelector('.close').click(); 1")
c.js("__track.mode = 'disabled'; 1")
check('7 subtitles turned off in the player: no bar', f"{BAR}.style.display === 'none'", timeout=3)
c.js("__track.mode = 'showing'; 1")
check('7a ... on again: the bar is back', f"{BAR}.style.display === 'block' && __track.mode === 'hidden'", timeout=3)
check('8 no page errors', "__errors.length === 0 || JSON.stringify(__errors)")

# ---------------------------------------------------------------- a page of our reading proxy has its own panel
c.call('Page.navigate', url=BASE + '/tests/fixtures/mauril/proxied.html')
c.wait("document.readyState === 'complete' && !!document.querySelector('button[data-pp]')", timeout=20)
pause(1)
check('9 on a page of the reading proxy the extension stands aside: one panel, one «⇄» (and the page\'s own «🔗+» and «↗»), no bridge',
      "[...document.querySelectorAll('button[data-pp]')].filter(b => b.textContent === '⇄').length === 1 && document.querySelectorAll('button.pp-add-link').length <= 1 && document.querySelectorAll('button.pp-direct').length <= 1 && document.querySelectorAll('button[data-pp]:not(.pp-add-link):not(.pp-direct)').length === 1 && !document.documentElement.dataset.ppMsgs")
print('ALL PASS')
