# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Ants after a break (js/ants.js, owner 2026-12-07: «для певної розваги та розслаблення»).

The page comes back after being hidden for the threshold or longer: 2–4 ants run over the book page, then walk off. Hidden
for less: none. A press on an ant (mouse or finger) holds it still and starts nothing underneath (no translation, no
selection, no page turn, no AI/translation request); let go and it runs on. A page turn, a touch elsewhere or an open
menu sends them away at once; the lifetime sends them away too; afterwards the animation loop is stopped. The switch
«🐜 Мурашки» off, «reduce motion», an AI request in progress or no open book: no ants. No console errors.

Real waits are short: the test hook (window.__ants.thresholds) lowers the 1-minute threshold and the 45 s lifetime.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function' && !!window.__ants"
# Every error the page reports, kept from the first line of the page on.
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__antErrors = [];
    addEventListener('error', e => window.__antErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__antErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__antErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }""")
SET_VIS = "Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '%s' }); document.dispatchEvent(new Event('visibilitychange')); 1"
STATE = "window.__ants.state()"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result, c.js(STATE))
    print('PASS', name, flush=True)


TEXT = '\n\n'.join('Paragraph %d. The quiet river flows past the old mill while children play near the bridge and the baker sings.' % i
                   for i in range(1, 160))


def boot(clear=False):
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    if clear:
        c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
        c.call('Page.reload'); c.wait(READY, timeout=30)
    c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); window.confirm=()=>true; 1")
    fast()


def fast(lifetime=20000):
    c.js("Object.assign(window.__ants.thresholds, { idleMs: 400, lifetimeMs: %d, spawnDelayMs: 50 }); 1" % lifetime)


def open_book():
    c.js("window.__ok = 0; openBookFile(new File([%s], 'river.txt', {type: 'text/plain', lastModified: 7})).then(() => { window.__ok = 1; }); 1" % json.dumps(TEXT))
    c.wait("window.__ok === 1", timeout=30); time.sleep(1.2)
    c.wait("document.body.classList.contains('immersive-mode') && window.__ants.blockedBy() === null", timeout=10)


def away(seconds):
    """The screen goes off / the app goes to the background for `seconds`, then it is back."""
    c.js(SET_VIS % 'hidden'); time.sleep(seconds); c.js(SET_VIS % 'visible')


def ants():
    return c.js(STATE)['ants']


def press(kind, x, y, phase):
    if kind == 'mouse':
        c.call('Input.dispatchMouseEvent', type='mousePressed' if phase == 'down' else 'mouseReleased', x=x, y=y, button='left', clickCount=1)
    else:
        c.call('Input.dispatchTouchEvent', type='touchStart' if phase == 'down' else 'touchEnd', touchPoints=[dict(x=x, y=y, id=3)] if phase == 'down' else [])


def gone(name):
    check(name, "(s => s.count === 0 && !s.looping)(window.__ants.state())", timeout=6)


boot(clear=True)
check('0 the threshold is one named constant of 1 minute, the lifetime ~45 s, at most 4 ants, each 48 px to touch',
      "(k => k.ANTS_IDLE_MS === 60000 && k.ANTS_LIFETIME_MS === 45000 && k.ANTS_MAX === 4 && k.HIT >= 44)(window.__ants.constants)")
fast()
away(0.6)
time.sleep(0.4)
check('1 without an open book (start screen): no ants', "window.__ants.state().count === 0 && window.__ants.blockedBy() === 'no-book'")
open_book()
check('1b the switch «🐜 Мурашки» is on by default (the ant is its icon, the title has no emoji like every menu row)',
      "(b => b.getAttribute('aria-checked') === 'true' && b.querySelector('.mi-chip').textContent === '🐜' && b.querySelector('.mr-title').textContent === 'Мурашки')(document.getElementById('btn-ants'))")

away(0.05)
time.sleep(0.5)
check('2 hidden for less than the threshold: no ants', "(s => s.count === 0 && !s.looping && !s.pendingSpawn)(window.__ants.state())")
c.js("window.__start = window.__ants.state().stops; 1")
away(0.6)
check('3 hidden for the threshold or longer: 2–4 ants appear and run', "(s => s.count >= 2 && s.count <= 4 && s.looping)(window.__ants.state())", timeout=3)
check('3b each ant is small but takes a ≥ 44×44 touch area, the layer itself lets touches through', """(() => {
    const layer = document.getElementById('ants-layer'), all = [...layer.querySelectorAll('.reader-ant')];
    return getComputedStyle(layer).pointerEvents === 'none' && all.every(a => { const s = a.querySelector('svg');
        return a.offsetWidth >= 44 && a.offsetHeight >= 44 && Number(s.getAttribute('width')) <= 22 && getComputedStyle(a).pointerEvents === 'auto'; });
})()""")
check('3c at least one carries a crumb', "window.__ants.state().ants.some(a => a.carry) && !!document.querySelector('.reader-ant .ant-crumb')")
c.js("window.__p0 = window.__ants.state().ants.map(a => [a.x, a.y]); 1")
check('4 the ants run about', "window.__ants.state().ants.some((a, i) => Math.hypot(a.x - window.__p0[i][0], a.y - window.__p0[i][1]) > 10)", timeout=3)
check('4b they stay inside the visible screen', "window.__ants.state().ants.every(a => a.x >= 0 && a.y >= 0 && a.x <= innerWidth && a.y <= innerHeight)")
c.call('Emulation.setDeviceMetricsOverride', width=600, height=900, deviceScaleFactor=1, mobile=False)
time.sleep(0.5)
check('4c the screen turns (narrower): they are still all inside it', "window.__ants.state().ants.every(a => a.x >= 0 && a.y >= 0 && a.x <= innerWidth && a.y <= innerHeight)")
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
time.sleep(0.5)

# A press on an ant: nothing underneath reacts. Study mode is on (a tap on a word would translate it) and every request is counted.
c.js("""state.translateMode = true; window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }
    window.__page = [state.currentIndex, state.pageInChapter].join('|'); 1""")
for n, kind in enumerate(('mouse', 'touch')):
    # the ant pressed is the one with no other ant within reach (two ants crossing: the press may land on the other one)
    i = c.js("(s => { const k = s.findIndex((a, j) => s.every((b, m) => m === j || Math.hypot(a.x - b.x, a.y - b.y) > 70)); return k < 0 ? 0 : k; })(window.__ants.state().ants)")
    a = ants()[i]
    x, y = round(a['x']), round(a['y'])
    press(kind, x, y, 'down')
    check(f'5{"ab"[n]} {kind}: pressing an ant holds it (only that one)', f"window.__ants.state().ants[{i}].held === true && window.__ants.state().ants.filter(a => a.held).length === 1")
    held = ants()[i]; time.sleep(0.6); still = ants()[i]
    assert abs(held['x'] - still['x']) < 0.01 and abs(held['y'] - still['y']) < 0.01, (held, still)
    print(f'PASS 6{"ab"[n]} {kind}: while held it does not move', flush=True)
    press(kind, x, y, 'up')
    check(f'7{"ab"[n]} {kind}: let go, it runs on', f"window.__ants.state().ants[{i}].held === false")
    check(f'7{"ab"[n]}2 {kind}: it moves again', f"Math.hypot(window.__ants.state().ants[{i}].x - {still['x']}, window.__ants.state().ants[{i}].y - {still['y']}) > 5", timeout=3)
    check(f'8{"ab"[n]} {kind}: no translation, no selection, no page turn, no request, the ants stay', """(() => {
        const s = window.__ants.state();
        return window.__fetches === 0 && els.tooltip.style.display !== 'flex' && String(getSelection()).trim() === ''
            && [state.currentIndex, state.pageInChapter].join('|') === window.__page && s.count >= 2 && !s.leaving && topOpenOverlay() === null;
    })()""")

# A touch elsewhere: they leave quickly, then the loop stops.
c.js("window.__ants.thresholds.lifetimeMs = 20000; 1")
spot = c.js("""(() => { const s = window.__ants.state().ants; for (let y = 120; y < innerHeight - 120; y += 40) for (let x = 120; x < innerWidth - 120; x += 40)
    if (s.every(a => Math.hypot(a.x - x, a.y - y) > 90)) return [x, y]; return [60, 60]; })()""")
press('touch', spot[0], spot[1], 'down'); press('touch', spot[0], spot[1], 'up')
check('9 a touch elsewhere: the ants walk off (not vanish)', "window.__ants.state().leaving && window.__ants.state().count > 0", timeout=1)
gone('9b and are gone; the animation loop stopped')
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); 1")
time.sleep(0.3)

# A page turn.
check('10a ants back by the hook', "window.__ants.spawn(3) === 3 && window.__ants.state().looping")
c.js("goNext(); 1")
check('10b a page turn: they walk off', "window.__ants.state().leaving", timeout=1)
gone('10c and are gone; the loop stopped')

# A menu opened.
c.js("window.__ants.spawn(2); 1")
c.js("document.getElementById('menu-handle').click(); 1")
check('11a the menu opens: they walk off', "window.__ants.state().leaving || window.__ants.state().count === 0", timeout=2)
gone('11b and are gone; the loop stopped')
c.js("closeFullMenu(); 1"); time.sleep(0.6)
c.wait("window.__ants.blockedBy() === null", timeout=5)

# The lifetime.
fast(lifetime=1200)
away(0.6)
check('12a after a break they come', "window.__ants.state().count >= 2", timeout=3)
check('12b after their lifetime they walk off by themselves', "window.__ants.state().leaving", timeout=3)
gone('12c and are gone; the loop stopped')
check('12d the loop really stopped: no frames are requested any more', "(s => !s.looping && s.stops > window.__start)(window.__ants.state())")
fast()

# Hidden while they run: removed, no frames in the background.
away(0.6)
check('13a they came again', "window.__ants.state().count >= 2", timeout=3)
c.js(SET_VIS % 'hidden')
check('13b the page is hidden: no ants and no animation loop', "(s => s.count === 0 && !s.looping)(window.__ants.state())")
c.js(SET_VIS % 'visible')
time.sleep(0.3)

# An AI request in progress.
c.js("window.__busy = new AbortController(); aiRequests.add(window.__busy); 1")
away(0.6); time.sleep(0.4)
check('14 an AI request in progress: no ants', "window.__ants.state().count === 0 && window.__ants.blockedBy() === 'ai-busy'")
c.js("aiRequests.delete(window.__busy); 1")

# The switch off: kept, and nothing happens.
c.js("document.getElementById('btn-ants').click(); 1")
check('15a the switch turns off', "document.getElementById('btn-ants').getAttribute('aria-checked') === 'false' && localStorage.getItem('reader_ants') === '0'")
away(0.6); time.sleep(0.4)
check('15b switched off: no ants', "window.__ants.state().count === 0 && window.__ants.spawn(3) === 0")
boot()
check('15c the choice survives a restart', "document.getElementById('btn-ants').getAttribute('aria-checked') === 'false' && window.__ants.blockedBy() === 'off'")
c.js("document.getElementById('btn-ants').click(); 1")
check('15d and turns back on', "document.getElementById('btn-ants').getAttribute('aria-checked') === 'true' && localStorage.getItem('reader_ants') === '1'")
open_book()

# Reduce motion.
c.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-reduced-motion', 'value': 'reduce'}])
away(0.6); time.sleep(0.4)
check('16 «reduce motion»: no ants', "window.__ants.state().count === 0 && window.__ants.blockedBy() === 'reduced-motion'")
c.call('Emulation.setEmulatedMedia', features=[])
away(0.6)
check('16b without it they come again', "window.__ants.state().count >= 2", timeout=3)

# Control: with no ant in the way, the same kind of tap on a word does translate — the checks above are not empty.
c.js("window.__ants.leave(true); 1")
gone('17a ants gone')
word = c.js("""(() => { const it = document.createTreeWalker(document.getElementById('reader-pages'), NodeFilter.SHOW_TEXT); let n;
    while ((n = it.nextNode())) for (let i = n.nodeValue.indexOf('quiet'); i >= 0; i = n.nodeValue.indexOf('quiet', i + 1)) {
        const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 5);
        const b = r.getBoundingClientRect(); if (b.width && b.left > 20 && b.right < innerWidth - 20 && b.top > 40 && b.bottom < innerHeight - 120)
            return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; } return null; })()""")
assert word, 'no visible word'
press('mouse', word[0], word[1], 'down'); press('mouse', word[0], word[1], 'up')
check('17b control: a tap on a word without an ant opens its translation', "els.tooltip.style.display === 'flex'", timeout=4)

check('18 no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
print('ALL IDLE ANTS CHECKS PASSED')
