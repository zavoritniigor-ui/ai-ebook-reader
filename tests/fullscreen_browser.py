# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""No full screen (owner, 2026-12-16: «більше заважає, ніж допомагає»; js/pwa-lifecycle.js).

The reader never enters full screen: no «На весь екран» switch, a tap leaves the system bars where they are, whatever the old
version remembered. The old remembered choice is dropped. A page left full screen by the old version leaves it, while a part
of the page that a player puts in full screen (a video) is left alone. No network.
"""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=412, height=915, deviceScaleFactor=1, mobile=True)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function'"


def check(name, expression, timeout=0):
    end = time.time() + timeout
    while True:
        result = c.js(expression)
        if result is True or time.time() >= end: break
        time.sleep(0.2)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def tap(x=200, y=300):
    for kind in ('mousePressed', 'mouseReleased'):
        c.call('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', clickCount=1)


def gesture(expression):   # as a real tap: the call carries a user gesture
    c.call('Runtime.evaluate', expression=expression, userGesture=True, awaitPromise=True)


c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=c.old_defaults)   # the app's real defaults
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
# What the old version left behind: full screen wanted (its default) and remembered.
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); localStorage.setItem('reader_fullscreen','1'); 1")
c.call('Page.reload'); c.wait(READY, timeout=30); time.sleep(0.4)
check('1 no full-screen switch in the page and no texts for it', "!document.getElementById('btn-fullscreen') && !document.getElementById('i-fullscreen') && !('mFullscreen' in I18N) && !('mFullscreenDesc' in I18N)")
check('2 the old remembered choice is dropped', "localStorage.getItem('reader_fullscreen') === null")
tap(); time.sleep(0.6)
check('3 the first tap leaves the system bars: no full screen', "!document.fullscreenElement")
tap(); time.sleep(0.6)
check('4 ... nor any later tap', "!document.fullscreenElement")
gesture("document.documentElement.requestFullscreen()")
check('5 (setup) the page in full screen, as the old version left it', "document.fullscreenElement === document.documentElement", timeout=3)
c.js("leaveAppFullscreen(); 1")
check('6 the app leaves a whole-page full screen', "!document.fullscreenElement", timeout=3)
gesture("(() => { const v = document.createElement('div'); v.id = 'fs-test-player'; document.body.appendChild(v); return v.requestFullscreen(); })()")
check('7 (setup) a player element in full screen', "document.fullscreenElement && document.fullscreenElement.id === 'fs-test-player'", timeout=3)
c.js("leaveAppFullscreen(); 1"); time.sleep(0.6)
check('8 ... is left alone', "document.fullscreenElement && document.fullscreenElement.id === 'fs-test-player'")
c.js("document.exitFullscreen(); document.getElementById('fs-test-player').remove(); 1")
print('ALL FULLSCREEN CHECKS PASSED')
