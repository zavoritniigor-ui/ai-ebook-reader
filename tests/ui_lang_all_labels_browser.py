# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Every interface text exists in every menu language (owner, 2026-12-20: the app always speaks the device's language;
AGENTS.md §10). A third of the labels had no Chinese, Korean, Hindi or Irish text and showed English there. Checked
after a full start: every I18N key has a non-empty text for every SUPPORTED_LANGUAGE_CODES language, the texts keep
the English one's {placeholders}, and a Chinese menu shows the scanner and library labels in Chinese. No network."""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
sid = c.call('Page.addScriptToEvaluateOnNewDocument', source="localStorage.setItem('reader_ui_lang','zh');")['identifier']
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && typeof applyI18n==='function' && typeof I18N_FILL==='object'", timeout=30)
time.sleep(0.5)

missing = c.js("""(() => { const out = [];
    for (const [key, e] of Object.entries(I18N)) { if (!e || typeof e !== 'object') continue;
        for (const lang of SUPPORTED_LANGUAGE_CODES) if (!e[lang] || !String(e[lang]).trim()) out.push(key + ':' + lang); }
    return out; })()""")
assert missing == [], ('texts missing (add them in every menu language, AGENTS.md §10)', len(missing), missing[:40])
print('PASS 1 every key has every menu language', flush=True)

broken = c.js("""(() => { const ph = s => (String(s).match(/\\{\\w+\\}/g) || []).sort().join(','); const out = [];
    for (const [key, e] of Object.entries(I18N)) { if (!e || typeof e !== 'object' || typeof e.en !== 'string') continue;
        for (const lang of SUPPORTED_LANGUAGE_CODES) if (typeof e[lang] === 'string' && ph(e[lang]) !== ph(e.en)) out.push(key + ':' + lang); }
    return out; })()""")
fill_broken = [k for k in broken if k.split(':')[1] in ('zh', 'ko', 'hi', 'ga')]
assert fill_broken == [], ('a text lost or gained a {placeholder}', fill_broken[:40])
print('PASS 2 the added texts keep their {placeholders}', flush=True)

got = c.js("[t('scanTitle'), t('libTitle'), t('syncTitle'), t('demoStart')]")
assert got == ['文档扫描仪', '📚 免费图书馆', '🔄 设备间同步', '开始导览'], got
print('PASS 3 a Chinese menu shows the scanner, library, sync and demo labels in Chinese', flush=True)

left = c.js("""[...document.querySelectorAll('*')].flatMap(e => ['title', 'aria-label', 'placeholder', 'alt']
    .filter(a => /[\\u0400-\\u04FF]/.test(e.getAttribute(a) || '')).map(a => (e.id || e.tagName) + '[' + a + ']'))""")
assert left == [], ('Ukrainian title / aria-label / placeholder / alt on a Chinese menu (give it data-i18n-*)', left)
print('PASS 4 no Ukrainian title, aria-label, placeholder or alt in a Chinese menu', flush=True)

c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=sid)
c.js("localStorage.removeItem('reader_ui_lang'); 1")
print('ALL PASS')
