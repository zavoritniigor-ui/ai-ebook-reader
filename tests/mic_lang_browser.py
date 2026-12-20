# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Voice input follows the device's language (owner, 2026-12-20). The microphone used to start on Ukrainian on every
device and forget the reader's pick. Now: the reader's pick is kept; otherwise the menu language (= the device's
language unless chosen); English when the microphone list lacks it; Spanish is in the list. No network."""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
script_id = None


def load(languages, mic=None, clear=True):
    global script_id
    if script_id:
        c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
    src = "Object.defineProperty(navigator,'languages',{get:()=>%s,configurable:true});" % languages
    if clear:
        src += "localStorage.removeItem('reader_ui_lang');" + (("localStorage.setItem('reader_mic_lang','%s');" % mic) if mic else "localStorage.removeItem('reader_mic_lang');")
    script_id = c.call('Page.addScriptToEvaluateOnNewDocument', source=src)['identifier']
    c.call('Page.navigate', url=URL)
    c.wait("document.readyState==='complete' && typeof applyI18n==='function' && window.__i18nApplied !== false", timeout=30)
    time.sleep(0.3)


def mic():
    return c.js("document.getElementById('mic-lang').value")


load('["zh-CN","zh"]'); assert mic() == 'zh-CN', mic(); print('PASS 1 Chinese device -> Chinese microphone', flush=True)
load('["ja-JP"]'); assert mic() == 'en-US', mic(); print('PASS 2 language without a menu -> English microphone', flush=True)
load('["es-MX","es"]'); assert mic() == 'es-ES', mic(); print('PASS 3 Spanish is in the list', flush=True)
load('["uk-UA"]'); assert mic() == 'uk-UA', mic(); print('PASS 4 Ukrainian device -> Ukrainian microphone', flush=True)
# the reader's own pick is kept on the device and wins over the device language
load('["zh-CN"]')
c.js("(() => { const s = document.getElementById('mic-lang'); s.value = 'fr-FR'; s.dispatchEvent(new Event('change')); return 1; })()")
load('["zh-CN"]', clear=False); assert mic() == 'fr-FR', mic(); print('PASS 5 own pick kept after a restart', flush=True)
# without a pick, a new menu language moves the microphone with it
load('["en-US"]')
c.js("(() => { const s = document.getElementById('ui-lang'); s.value = 'ko'; s.dispatchEvent(new Event('change')); return 1; })()")
time.sleep(0.2); assert mic() == 'ko-KR', mic(); print('PASS 6 new menu language moves the microphone', flush=True)
c.js("localStorage.removeItem('reader_ui_lang'); localStorage.removeItem('reader_mic_lang'); 1")
c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=script_id)
print('ALL PASS')
