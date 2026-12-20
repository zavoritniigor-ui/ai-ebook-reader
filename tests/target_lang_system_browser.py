# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The translation language starts as the device's language (owner, 2026-12-20): English and French devices used to get
Ukrainian. Now the first device language the app translates into wins, English and French included; none -> English;
the reader's choice is kept. The free library's Wikisource / Internet Archive first book language follows the menu
language when the source has it, else French (it was Ukrainian for everyone). No network."""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
script_id = None


def load(languages, stored=None):
    global script_id
    if script_id:
        c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
    src = "Object.defineProperty(navigator,'languages',{get:()=>%s,configurable:true});localStorage.removeItem('reader_ui_lang');" % languages
    src += ("localStorage.setItem('reader_target_lang','%s');" % stored) if stored else "localStorage.removeItem('reader_target_lang');"
    script_id = c.call('Page.addScriptToEvaluateOnNewDocument', source=src)['identifier']
    c.call('Page.navigate', url=URL)
    c.wait("document.readyState==='complete' && typeof applyI18n==='function'", timeout=30)
    time.sleep(0.3)


def expect(name, languages, want, stored=None):
    load(languages, stored)
    got = c.js("[state.targetLang, document.getElementById('target-lang').value]")
    assert got == [want, want], (name, got)
    print('PASS', name, flush=True)


expect('1 Chinese device -> Chinese', '["zh-CN","zh"]', 'zh')
expect('2 English device -> English', '["en-US"]', 'en')
expect('3 French device -> French', '["fr-CA","en-US"]', 'fr')
expect('4 German device -> German (translation-only language)', '["de-DE"]', 'de')
expect('5 Japanese then Russian -> Russian', '["ja-JP","ru-RU"]', 'ru')
expect('6 no supported language -> English, not Ukrainian', '["ja-JP","th-TH"]', 'en')
expect('7 Ukrainian device -> Ukrainian', '["uk-UA"]', 'uk')
expect('8 the reader\'s choice is kept', '["zh-CN"]', 'es', stored='es')

load('["zh-CN"]')
assert c.js("[libraryDeviceLang(LIBRARY_WS_LANGS, 'fr'), libraryDeviceLang(LIBRARY_IA_LANGS, 'fre')]") == ['fr', 'fre']
load('["ru-RU"]')
assert c.js("[libraryDeviceLang(LIBRARY_WS_LANGS, 'fr'), libraryDeviceLang(LIBRARY_IA_LANGS, 'fre')]") == ['fr', 'rus']
load('["uk-UA"]')
assert c.js("[libraryDeviceLang(LIBRARY_WS_LANGS, 'fr'), libraryDeviceLang(LIBRARY_IA_LANGS, 'fre')]") == ['uk', 'ukr']
print('PASS 9 library first book language follows the menu language, else French', flush=True)

c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
c.js("localStorage.removeItem('reader_ui_lang'); localStorage.removeItem('reader_target_lang'); 1")
print('ALL PASS')
