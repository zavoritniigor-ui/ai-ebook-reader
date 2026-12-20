# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The menu is in the device's language from the first moment (owner, 2026-12-20: a Chinese phone showed the Ukrainian
menu while the app was loading). js/boot-lang.js picks the language in <head> and hides the Ukrainian labels of
index.html until they are translated; js/core-i18n.js translates most of them as soon as it loads. Checked here:
the boot list equals the menu languages, a page whose last scripts never arrive still shows no Ukrainian label,
a normal start ends with every label shown, Ukrainian hides nothing, and the storage warning follows the menu. No network."""
import os, re, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
script_id = None

VISIBLE_CYRILLIC = """(() => [...document.querySelectorAll('[data-i18n]')].filter(el => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none' && /[\\u0400-\\u04FF]/.test(el.textContent);
}).map(el => el.dataset.i18n))()"""


def load(languages, stored=None, blocked=None, ready="typeof applyI18n==='function' && window.__i18nApplied"):
    global script_id
    if script_id:
        c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
    src = "Object.defineProperty(navigator,'languages',{get:()=>%s,configurable:true});" % languages
    src += ("localStorage.setItem('reader_ui_lang','%s');" % stored) if stored else "localStorage.removeItem('reader_ui_lang');"
    script_id = c.call('Page.addScriptToEvaluateOnNewDocument', source=src)['identifier']
    c.call('Network.setBlockedURLs', urls=blocked or [])
    c.call('Page.navigate', url=URL)
    c.wait("document.readyState==='complete' && " + ready, timeout=40)
    time.sleep(0.3)


# 1. js/boot-lang.js keeps its own copy of the menu languages: it must be the same list
load('["en-US"]')
boot = open(os.path.join(ROOT, 'js', 'boot-lang.js'), encoding='utf-8').read()
boot_langs = re.findall(r"'([a-z]{2})'", re.search(r"MENU_LANGS = \[([^\]]*)\]", boot).group(1))
assert boot_langs == c.js('SUPPORTED_LANGUAGE_CODES'), (boot_langs, c.js('SUPPORTED_LANGUAGE_CODES'))
print('PASS 1 boot list equals the menu languages', flush=True)

# 2. the last scripts never arrive (slow or broken network): still no Ukrainian label on a Chinese device
load('["zh-CN","zh"]', blocked=['*js/main.js*', '*js/pwa-lifecycle.js*'], ready="typeof applyI18nEarly==='function'")
got = c.js("[document.documentElement.lang, document.documentElement.classList.contains('i18n-pending')]")
assert got == ['zh', False], got
assert c.js(VISIBLE_CYRILLIC) == [], c.js(VISIBLE_CYRILLIC)
assert c.js("document.querySelector('[data-i18n=\"mSettings\"]') ? /[\\u4e00-\\u9fff]/.test(document.querySelector('[data-i18n=\"mSettings\"]').textContent) : true"), 'menu label not Chinese'
print('PASS 2 without the last scripts: Chinese, nothing hidden, nothing Ukrainian', flush=True)

# 3. a normal start on a Chinese device: every label shown, in Chinese or English, none in Ukrainian
load('["zh-CN","zh"]')
assert c.js("[document.documentElement.lang, document.documentElement.classList.contains('i18n-pending')]") == ['zh', False]
assert c.js(VISIBLE_CYRILLIC) == [], c.js(VISIBLE_CYRILLIC)
print('PASS 3 normal start: Chinese, nothing hidden', flush=True)

# 4. Ukrainian chosen: the labels are already right, nothing is hidden at any moment
load('["fr-FR"]', stored='uk')
assert c.js("[document.documentElement.lang, state.uiLang]") == ['uk', 'uk']
assert c.js("getComputedStyle(document.querySelector('[data-i18n]')).visibility") == 'visible'
print('PASS 4 Ukrainian chosen: nothing hidden', flush=True)

# 5. the warning when the browser cannot store data follows the menu language
load('["ko-KR"]')
msg = c.js("""(() => { let said = ''; const a = window.alert; window.alert = m => { said = m; };
    const s = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); };
    try { storageWarningShown = false; writeStored('reader_probe', '1'); } finally { Storage.prototype.setItem = s; window.alert = a; }
    return said; })()""")
assert msg and re.search('[\uac00-\ud7a3]', msg) and not re.search('[\u0400-\u04FF]', msg), msg
print('PASS 5 storage warning in Korean', flush=True)

c.call('Network.setBlockedURLs', urls=[])
c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
c.js("localStorage.removeItem('reader_ui_lang'); 1")
print('ALL PASS')
