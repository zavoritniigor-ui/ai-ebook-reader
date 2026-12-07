# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Встановити на телефон» (owner, 2026-12-07: «на iPhone не можна встановити її … як аплікацію, а також не супер зручно»;
js/pwa-lifecycle.js). iPhone Safari never offers «Install»: the menu row explains Share → «На Початковий екран», warns that
Safari wipes an uninstalled site's books after 7 days, and the same help comes up by itself (not more than once in 3 days,
never after «Не нагадувати»). Inside another app's browser it says to open Safari first and copies the address. On a
desktop/Android browser the row calls the browser's own install prompt. The page height follows the visible screen (dvh),
so Safari's toolbar no longer covers the bottom. iPhone meta tags and the 180 px icon are there. No network.
"""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
GOOGLE_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/380.0.0 Mobile/15E148 Safari/604.1'
TELEGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
DESKTOP_UA = c.js('navigator.userAgent')
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function' && !!window.__installHelp"


def check(name, expression, timeout=0):
    end = time.time() + timeout
    while True:
        result = c.js(expression)
        if result is True or time.time() >= end: break
        time.sleep(0.2)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def boot(ua, stored=None):
    c.call('Emulation.setUserAgentOverride', userAgent=ua, acceptLanguage='uk-UA,uk')
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    c.js("localStorage.removeItem('reader_install_hint_never'); localStorage.removeItem('reader_install_hint_last'); true")
    for k, v in (stored or {}).items(): c.js(f"localStorage.setItem({k!r}, {v!r}); true")
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)


DIALOG_OPEN = "!!document.getElementById('install-dialog').open"
ROW_SHOWN = "getComputedStyle(document.getElementById('btn-install-app')).display !== 'none'"

# 1. iPhone tags and the page height
boot(SAFARI)
check('1a iPhone meta tags and a 180 px apple-touch-icon',
      "document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content==='yes'"
      " && document.querySelector('meta[name=apple-mobile-web-app-title]')?.content==='AI Reader'"
      " && document.querySelector('link[rel=apple-touch-icon][sizes=\"180x180\"]')?.getAttribute('href')==='icons/apple-touch-icon.png'")
ok = c.call('Runtime.evaluate', expression="new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth===180&&i.naturalHeight===180);i.onerror=()=>r(false);i.src='icons/apple-touch-icon.png';})", awaitPromise=True, returnByValue=True)['result']['value']
assert ok is True, ok
print('PASS 1b the icon loads and is 180×180', flush=True)
check('1c body and workspace use the visible height (dvh), not the larger 100vh',
      "[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>r.selectorText==='body'&&/100dvh/.test(r.cssText))}catch(e){return false}})"
      " && Math.abs(document.body.getBoundingClientRect().height-innerHeight)<=1")

# 2. iPhone Safari: the help comes up by itself, with the Share steps and the 7-day warning
check('2a platform is ios and the menu row is shown', f"__installHelp.platform()==='ios' && {ROW_SHOWN}")
check('2b the reminder opens by itself a few seconds after start', DIALOG_OPEN, timeout=12)
check('2c it shows the Share steps, the 7-day warning and «Не нагадувати»',
      "(()=>{const d=document.getElementById('install-dialog');return d.querySelectorAll('ol li').length===3 && /На Початковий екран/.test(d.textContent)"
      " && !!d.querySelector('li svg.in-share') && /7 днів/.test(d.querySelector('.in-warn').textContent) && !!d.querySelector('.in-never')})()")
c.js("document.querySelector('#install-dialog .in-ok').click(); true")
check('2d «Зрозуміло» closes it', f"!{DIALOG_OPEN}")
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30); time.sleep(6.5)
check('2e reloaded right away: no second reminder within 3 days', f"!{DIALOG_OPEN}")
c.js("localStorage.setItem('reader_install_hint_last', String(Date.now()-4*24*3600*1000)); true")
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
check('2f after 3 days it reminds again', DIALOG_OPEN, timeout=12)
c.js("document.querySelector('#install-dialog .in-never').click(); true")
c.js("localStorage.setItem('reader_install_hint_last', '0'); true")
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30); time.sleep(6.5)
check('2g after «Не нагадувати» it never comes up by itself', f"!{DIALOG_OPEN} && localStorage.getItem('reader_install_hint_never')==='1'")
c.js("openFullMenu(); true"); time.sleep(0.5)
c.js("document.getElementById('btn-install-app').click(); true")
check('2h the menu row still opens it, without «Не нагадувати»', f"{DIALOG_OPEN} && !document.querySelector('#install-dialog .in-never')")
c.call('Runtime.evaluate', expression='history.back()')
check('2i Back closes the dialog', f"!{DIALOG_OPEN}", timeout=5)

# 3. Inside another app's browser: open Safari first, copy the address
for name, ua in (('Google app', GOOGLE_APP), ('Telegram', TELEGRAM)):
    boot(ua, {'reader_install_hint_never': '1'})
    check(f'3a {name}: platform is ios-inapp', "__installHelp.platform()==='ios-inapp'")
    c.js("openFullMenu(); true"); time.sleep(0.5)
    c.js("document.getElementById('btn-install-app').click(); true")
    check(f'3b {name}: says to open Safari and offers «Скопіювати адресу»',
          f"{DIALOG_OPEN} && /Safari/.test(document.getElementById('install-title').textContent) && !!document.querySelector('#install-dialog .in-copy')")

# 4. A desktop/Android browser with no install prompt: no row, no reminder
boot(DESKTOP_UA)
time.sleep(6.5)
check('4a desktop: platform other, no reminder (the row depends on the browser\'s own install prompt)', f"__installHelp.platform()==='other' && !{DIALOG_OPEN}")
c.js("window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), {prompt(){window.__prompted=1}, userChoice: Promise.resolve({outcome:'dismissed'})})); true")
check('4b the browser offers its install prompt: the row appears', ROW_SHOWN)
c.js("openFullMenu(); true"); time.sleep(0.5)
c.js("openFullMenu(); true"); time.sleep(0.5)
c.js("document.getElementById('btn-install-app').click(); true")
check('4c the row calls the browser\'s own prompt, no dialog', f"window.__prompted===1 && !{DIALOG_OPEN}")
c.call('Emulation.setUserAgentOverride', userAgent=DESKTOP_UA, acceptLanguage='uk-UA,uk')
print('ALL PASS', flush=True)
