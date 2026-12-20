# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Встановіть застосунок на iPhone» (js/ios-install.js, owner 2026-12-20: «тільки для iPhone … підсказка, як його можна
встановити»). The real app under an iPhone's Safari user agent: the card comes with the three steps and Apple's own names;
«Зрозуміло» hides it for good; an app's built-in browser is told to open Safari first; an Android phone, a computer and the
app already started from the Home Screen get nothing. Every text is in every menu language.
"""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109 (iPhone15,3; iOS 18_2; uk_UA)'
ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'

c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__errors = []; addEventListener('error', e => __errors.push(e.message));
addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
''')


def check(name, expression, timeout=0):
    deadline = time.monotonic() + timeout
    result = c.js(expression)
    while result is not True and time.monotonic() < deadline:
        time.sleep(.15); result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({errors: window.__errors, ua: navigator.userAgent})"))
    print('PASS', name, flush=True)


def open_as(ua, keep_storage=False):
    c.call('Emulation.setUserAgentOverride', userAgent=ua)
    c.call('Page.navigate', url=URL)
    c.wait("document.readyState==='complete' && typeof showIosInstallHint==='function'", timeout=30)
    if not keep_storage:
        c.js("localStorage.removeItem('reader_ios_install_hint'); document.getElementById('ios-install-hint')?.remove(); 1")


CARD = "document.getElementById('ios-install-hint')"

open_as(IPHONE)
c.js("showIosInstallHint(); 1")
check('1 an iPhone in Safari: the card with the title, three steps (the Share icon first) and one button, in the menu language', f"""(card => !!card
   && card.querySelector('h3').textContent === t('iosTitle') && card.querySelectorAll('li').length === 3 && !card.querySelector('.ios-install-inapp')
   && card.querySelectorAll('li')[0].textContent.includes(t('iosStep1')) && !!card.querySelector('li svg') && card.querySelectorAll('button').length === 1
   && card.querySelector('button').textContent === t('iosOk') && getComputedStyle(card).position === 'fixed')({CARD})""")
check('1b it fits the phone\'s width', f"(r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)({CARD}.getBoundingClientRect())")
open_as(IPHONE)
check('1c it comes by itself a moment after the app opens', f"!!{CARD}", timeout=6)
c.js(f"{CARD}.querySelector('.ios-install-ok').click(); 1")
check('2 «Зрозуміло» hides it and remembers that', f"!{CARD} && localStorage.getItem('reader_ios_install_hint') === '1'")
open_as(IPHONE, keep_storage=True)
time.sleep(2)
check('2b ... it does not come back on the next start', f"!{CARD} && showIosInstallHint() === null")

open_as(IPHONE_CHROME)
check('3 Chrome on an iPhone installs the same way: the same card', "iosInstallKind() === 'browser' && !!showIosInstallHint()")
open_as(INSTAGRAM)
c.js("showIosInstallHint(); 1")
check('4 an app\'s own browser (Instagram): first «open this page in Safari»', f"iosInstallKind() === 'inapp' && {CARD}.querySelector('.ios-install-inapp').textContent === t('iosInApp')")
check('4b the other built-in browsers are known too', """['FBAN/FBIOS', 'Telegram-iOS', 'Line/13.0', 'GSA/300.0', 'MicroMessenger/8.0'].every(x => iosInstallKind('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) ' + x, false) === 'inapp')""")
check('5 already started from the Home Screen: nothing', "iosInstallKind(navigator.userAgent, true) === ''")

open_as(ANDROID)
time.sleep(2)
check('6 an Android phone: nothing', f"iosInstallKind() === '' && !{CARD} && showIosInstallHint() === null")
open_as(IPAD)
check('6b an iPad: nothing (iPhone only)', f"iosInstallKind() === '' && showIosInstallHint() === null")
check('6c a computer: nothing', "iosInstallKind('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', false) === '' && iosInstallKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', false) === ''")

check('7 every text in every menu language (Arabic in js/i18n-ar.js)', """(() => { const bad = [];
   for (const k of ['iosTitle', 'iosInApp', 'iosStep1', 'iosStep2', 'iosStep3', 'iosOk']) {
     for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es']) { const v = I18N[k] && I18N[k][l]; if (!v || v === k) bad.push(k + ':' + l); }
     if (!I18N_AR[k]) bad.push(k + ':ar'); }
   return bad.length === 0 || JSON.stringify(bad); })()""")
check('7b the steps name Apple\'s own menu items', "I18N.iosStep1.en.includes('Share') && I18N.iosStep2.en.includes('Add to Home Screen') && I18N.iosStep1.uk.includes('Поділитися') && I18N.iosStep2.uk.includes('На початковий екран') && I18N.iosStep2.fr.includes('écran d\\'accueil')")
check('8 no page errors', "__errors.length === 0 || JSON.stringify(__errors)")
c.call('Emulation.setUserAgentOverride', userAgent='')
print('ALL PASS')
