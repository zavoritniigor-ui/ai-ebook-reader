# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The translation panel on link pages (proxy-assets/translate.js) speaks the device's language (owner, 2026-12-20):
it was Ukrainian for everyone, with Ukrainian as the translation language. Now its labels follow the app's menu
language, else the device's, else English; its translation language is its own pick, else the app's, else the
device's, else English. A local page stands in for a proxied one (tests/fixtures/proxy/page.html); Google stubbed."""
import os, re, time
from browser_cdp import CDP

BASE = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html').rsplit('/', 1)[0]
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)
script_id = None
PANEL = "document.querySelector('div[data-pp]').shadowRoot"
STUB = r"""window.__tr = []; const realFetch = window.fetch;
window.fetch = (input, init) => { const u = typeof input === 'string' ? input : input.url;
  if (/translate\.googleapis\.com/.test(u)) { const q = new URL(u); __tr.push(q.searchParams.get('tl'));
    return Promise.resolve(new Response(JSON.stringify([[['[' + q.searchParams.get('tl') + '] ' + q.searchParams.get('q'), 'x']], null, 'fr']), { headers: { 'content-type': 'application/json' } })); }
  return Promise.resolve(new Response('{}', { status: 404 })); };
try { delete window.Translator; } catch (e) {} window.Translator = undefined;
window.speechSynthesis = undefined;"""


def open_panel(languages, stored=None):
    global script_id
    if script_id:
        c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
    src = "Object.defineProperty(navigator,'languages',{get:()=>%s,configurable:true});" % languages
    src += "for (const k of ['reader_ui_lang','reader_target_lang','pp_target_lang']) localStorage.removeItem(k);"
    for k, v in (stored or {}).items():
        src += "localStorage.setItem('%s','%s');" % (k, v)
    script_id = c.call('Page.addScriptToEvaluateOnNewDocument', source=src + STUB)['identifier']
    c.call('Page.navigate', url=BASE + '/tests/fixtures/proxy/page.html')
    c.wait("document.readyState === 'complete'", timeout=20)
    c.js("window.postMessage({ pp: 'translate', text: 'Bonjour', sentence: 'Bonjour tout le monde.' }, location.origin); 1")
    c.wait(f"!!document.querySelector('div[data-pp]') && {PANEL}.querySelector('.tr').textContent.length > 0", timeout=10)


def labels():
    return c.js(f"""(() => {{ const r = {PANEL}; return [r.querySelector('.sent').textContent, r.querySelector('.auto').textContent,
        r.querySelector('.tl').getAttribute('aria-label'), r.querySelector('.search').getAttribute('aria-label'),
        r.querySelector('.close').getAttribute('aria-label'), r.querySelector('.auto').title, r.querySelector('.tl').value]; }})()""")


CYR = re.compile('[\u0400-\u04FF]')

open_panel('["zh-CN","zh"]')
got = labels()
assert got[0] == '句子 ⤢' and got[2] == '翻译语言' and got[-1] == 'zh' and not any(CYR.search(x) for x in got), got
assert c.js("__tr.includes('zh-CN')"), c.js("__tr")
print('PASS 1 Chinese device: Chinese labels, translation into Chinese', flush=True)

open_panel('["ja-JP"]')
got = labels()
assert got[0] == 'Sentence ⤢' and got[-1] == 'en' and not any(CYR.search(x) for x in got), got
print('PASS 2 language the panel lacks: English labels, translation into English', flush=True)

open_panel('["en-US"]', stored={'reader_ui_lang': 'es', 'reader_target_lang': 'ko'})
got = labels()
assert got[0] == 'Frase ⤢' and got[-1] == 'ko', got
print("PASS 3 the app's own menu and translation languages win over the device's", flush=True)

open_panel('["zh-CN"]', stored={'pp_target_lang': 'de'})
assert labels()[-1] == 'de'
print("PASS 4 the panel's own pick is kept", flush=True)

open_panel('["ar-SA"]')
assert c.js(f"{PANEL}.querySelector('.box').getAttribute('dir')") == 'rtl'
assert labels()[0] == 'الجملة ⤢'
print('PASS 5 Arabic: labels from the right', flush=True)

open_panel('["uk-UA"]')
assert labels()[0] == 'Речення ⤢' and labels()[-1] == 'uk'
print('PASS 6 Ukrainian device: as before', flush=True)

c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
c.js("for (const k of ['reader_ui_lang','reader_target_lang','pp_target_lang']) localStorage.removeItem(k); 1")
print('ALL PASS')
