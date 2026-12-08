# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The ladybug (js/ladybug.js, owner 2026-12-08).

Along with the ants a seven-spot ladybug now and then flies in: it lands (big, near the eye, down to its own size), folds its
wings, crawls about the page, nibbles a letter or a picture (the bite stays until the page is drawn again), and flies off over
an edge of the screen. A finger on it: navigator.vibrate is called (Android; iPhone has none) and it opens its wings and flies
off at once, and the touch opens nothing underneath. A page turn sends it off too; with the switch off or reduced motion it
never comes. No console errors.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function' && !!window.__ants && !!window.__ladybug"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__antErrors = [];
    addEventListener('error', e => window.__antErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__antErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__antErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__buzz = []; Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: function (p) { window.__buzz.push(p); return true; } });""")
STATE = "window.__ladybug.state()"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result, c.js(STATE))
    print('PASS', name, flush=True)


TEXT = '\n\n'.join('Paragraph %d. The quiet river flows past the old mill, while children play near the bridge and the baker reads a good book.' % i
                   for i in range(1, 120))


def boot():
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
    c.call('Page.reload'); c.wait(READY, timeout=30)
    c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); window.confirm=()=>true; 1")
    c.js("Object.assign(window.__ants.thresholds, { idleMs: 3600000, lifetimeMs: 90000, nibbleAfterMs: [60000, 60000], thiefAfterMs: [60000, 60000], act: 'classic' }); 1")
    c.js("Object.assign(window.__ladybug.cfg, { chance: 0, stayMs: [90000, 90000], nibbleAfterMs: [90000, 90000], chewMs: 900, landMs: 700 }); 1")


def open_book():
    c.js("window.__ok = 0; openBookFile(new File([%s], 'river.txt', {type: 'text/plain', lastModified: 7})).then(() => { window.__ok = 1; }); 1" % json.dumps(TEXT))
    c.wait("window.__ok === 1", timeout=30); time.sleep(1.2)
    c.wait("document.body.classList.contains('immersive-mode') && window.__ants.blockedBy() === null", timeout=10)


boot(); open_book()

# L: it lands and crawls
assert c.js("window.__ladybug.come()") is True
check('L1 it flies in, big (near the eye), wings open', "(s => s.here && s.stage === 'land' && s.scale > 1.2 && s.wings === 1)(%s)" % STATE)
check('L2 it lands: own size, wings folded, crawling', "(s => s.here && s.stage === 'crawl' && s.scale === 1 && s.wings === 0)(%s)" % STATE, timeout=5)
p0 = c.js("(s => [s.x, s.y])(%s)" % STATE); time.sleep(2.5)
check('L3 it crawls over the page, inside the screen', "(s => s.stage !== 'land' && Math.hypot(s.x - %f, s.y - %f) > 8 && s.x >= 0 && s.y >= 0 && s.x <= innerWidth && s.y <= innerHeight)(%s)" % (p0[0], p0[1], STATE), timeout=6)
check('L4 it is drawn: red wing cases with seven spots, legs, antennae', "(el => !!el && el.querySelectorAll('.lb-ely').length === 2 && el.querySelectorAll('.lb-ely circle').length === 6 && el.querySelectorAll('.lb-legs path').length === 6 && !!el.querySelector('.lb-antennae'))(document.querySelector('#ants-layer .ladybug'))")

# N: it nibbles a letter, the bite stays
c.js("window.__ants.clearBites(); window.__ladybug.nibbleNow('letter'); 1")
check('N1 it goes to a letter and chews it', "%s.stage === 'chew'" % STATE, timeout=25)
check('N2 …the bite is left on the page', "%s.bites >= 1 && window.__ants.bites().length >= 1" % STATE, timeout=5)

# T: a finger on it: buzz, wings open, off over the edge; nothing opens underneath
c.js("window.__ladybug.cfg.nibbles = 0; 1")
check('T0 back to crawling', "%s.stage === 'crawl'" % STATE, timeout=5)
r = c.js("(s => [s.x, s.y])(%s)" % STATE)
c.call('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': r[0], 'y': r[1]}])
c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
check('T1 the tablet buzzes', "window.__buzz.length === 1 && %s.vibrations === 1" % STATE, timeout=2)
check('T2 it opens its wings and takes off', "(s => !s.here || (s.why === 'touch' && (s.stage === 'open' || s.stage === 'fly')))(%s)" % STATE, timeout=2)
check('T3 …and is gone over the edge of the screen', "(s => !s.here && s.gone === 'touch' && !document.querySelector('.ladybug'))(%s)" % STATE, timeout=8)
check('T4 the touch opened no translation and turned no page', "(getComputedStyle(els.tooltip).display === 'none' || !els.tooltip.textContent.trim()) && window.__ants.bites().length >= 1")

# P: a page turn sends it off
assert c.js("window.__ladybug.come()") is True
check('P0 another one lands', "%s.stage === 'crawl'" % STATE, timeout=5)
c.js("goNext(); 1")
check('P1 a page turn: it flies off', "(s => !s.here ? s.gone === 'page' : s.why === 'page')(%s)" % STATE, timeout=3)
check('P2 …and is gone', "!%s.here" % STATE, timeout=8)

# A: it comes with the ants (chance), and flies off when they are sent off
c.js("window.__ladybug.cfg.chance = 1; 1")
assert c.js("window.__ants.spawn()") >= 1
check('A1 with the ants comes a ladybug', "%s.here" % STATE, timeout=2)
check('A1b it lands', "%s.stage === 'crawl'" % STATE, timeout=5)
c.js("window.__ants.leave(true); 1")
check('A2 the ants are sent off: it flies off too', "!%s.here" % STATE, timeout=10)

# O: switch off, reduced motion
c.js("document.getElementById('btn-ants').click(); 1")
check('O1 switch off: it never comes', "window.__ladybug.come() === false && !%s.here" % STATE)
c.js("document.getElementById('btn-ants').click(); 1")
c.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-reduced-motion', 'value': 'reduce'}])
check('O2 reduced motion: it never comes', "window.__ladybug.come() === false && !%s.here" % STATE)
c.call('Emulation.setEmulatedMedia', features=[])

check('Z no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
print('ALL PASS', flush=True)
