# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The ladybug (js/ladybug.js, owner 2026-12-08): its own animation with its own switch «Сонечко», apart from the ants.

After a break (screen off ≥ idleMs) a seven-spot ladybug flies in and lands; it crawls, cleans its antennae, airs its wings,
looks about, hops a short flight, nibbles a letter (the bite stays). Touches: a tap buzzes the tablet (navigator.vibrate) and
it runs; a flick sends it flying the way it was flicked, and it lands again; a held finger makes it play dead, and it comes
to and runs; a touch near it startles it; enough taps and it flies off for good. A touch on it opens no translation and
turns no page; a page turn makes it fly up and land again. With its switch off (the ants' switch does not matter) or with
reduced motion it never comes. No console errors.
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
SET_VIS = "Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '%s' }); document.dispatchEvent(new Event('visibilitychange')); 1"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result, c.js(STATE))
    print('PASS', name, flush=True)


def touch(x, y, hold=0.0, move=None):
    c.call('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': x, 'y': y}])
    if hold: time.sleep(hold)
    if move:
        for k in range(1, 5):
            c.call('Input.dispatchTouchEvent', type='touchMove', touchPoints=[{'x': x + move[0] * k / 4, 'y': y + move[1] * k / 4}]); time.sleep(0.02)
    c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])


def pos():
    return c.js("(s => [s.x, s.y])(%s)" % STATE)


def crawling(name, timeout=8):
    check(name, "%s.stage === 'crawl'" % STATE, timeout=timeout)


TEXT = '\n\n'.join('Paragraph %d. The quiet river flows past the old mill, while children play near the bridge and the baker reads a good book.' % i
                   for i in range(1, 120))

c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); localStorage.setItem('reader_butterfly','0'); 1")   # the butterfly: its own test
c.call('Page.reload'); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); window.confirm=()=>true; 1")
c.js("Object.assign(window.__ants.thresholds, { idleMs: 3600000, act: 'classic' }); 1")
c.js("Object.assign(window.__ladybug.cfg, { idleMs: 300, stayMs: [600000, 600000], nibbleAfterMs: [600000, 600000], habitMs: [600000, 600000], chewMs: 900, landMs: 700, deadMs: [1500, 1500] }); 1")

# 0: its own switch, next to the ants'
check('0a the menu has its own switch «Сонечко» with 🐞, on', "(b => !!b && b.getAttribute('aria-checked') === 'true' && b.querySelector('.mi-chip').textContent === '🐞' && b.querySelector('.mr-title').textContent === 'Сонечко' && !!document.getElementById('btn-ants'))(document.getElementById('btn-ladybug'))")
c.js("window.__ok = 0; openBookFile(new File([%s], 'river.txt', {type: 'text/plain', lastModified: 7})).then(() => { window.__ok = 1; }); 1" % json.dumps(TEXT))
c.wait("window.__ok === 1", timeout=30); time.sleep(1.2)
c.wait("document.body.classList.contains('immersive-mode') && window.__ladybug.blockedBy() === null", timeout=10)

# C: it comes by itself after a break, without the ants
c.js("document.getElementById('btn-ants').click(); 1")
check('C0 ants off, ladybug still allowed', "window.__ants.blockedBy() === 'off' && window.__ladybug.blockedBy() === null")
c.js(SET_VIS % 'hidden'); time.sleep(0.6); c.js(SET_VIS % 'visible')
check('C1 after a break it flies in by itself, big (near the eye), wings open', "(s => s.here && s.stage === 'air' && s.scale > 1.1 && s.wings === 1)(%s)" % STATE, timeout=2)
check('C2 …no ants came', "window.__ants.state().count === 0")
crawling('C3 it lands: own size, wings folded, crawling')
check('C4 own size, wings folded', "(s => s.scale === 1 && s.wings === 0)(%s)" % STATE)
p0 = pos(); time.sleep(2.5)
check('C5 it crawls over the page', "(s => Math.hypot(s.x - %f, s.y - %f) > 8)(%s)" % (p0[0], p0[1], STATE), timeout=6)
check('C6 drawn: red wing cases with seven spots, six legs, antennae', "(el => !!el && el.querySelectorAll('.lb-ely').length === 2 && el.querySelectorAll('.lb-ely circle').length === 6 && el.querySelectorAll('.lb-legs path').length === 6 && !!el.querySelector('.lb-antennae'))(document.querySelector('#ants-layer .ladybug'))")

# H: its habits
c.js("window.__ladybug.quiet(); 1")
for name, seen in [('groom', "s.stage === 'groom'"), ('peek', "s.stage === 'peek' && s.wings > 0.05"), ('look', "s.stage === 'look'")]:
    crawling(f'H {name}: crawling first')
    assert c.js("window.__ladybug.habit(%s)" % json.dumps(name)) == name
    check(f'H {name}: it does it', "(s => %s)(%s)" % (seen, STATE), timeout=2)
    crawling(f'H {name}: …and crawls on', timeout=6)
p1 = pos(); assert c.js("window.__ladybug.habit('hop')") == 'hop'
check('H hop: a short flight, wings open', "(s => (s.stage === 'lift' || s.stage === 'air') && s.why === 'hop')(%s)" % STATE, timeout=2)
crawling('H hop: …and down again')
check('H hop: …somewhere else', "(s => Math.hypot(s.x - %f, s.y - %f) > 60)(%s)" % (p1[0], p1[1], STATE))

# N: it nibbles a letter, the bite stays
c.js("window.__ants.clearBites(); window.__ladybug.nibbleNow('letter'); 1")
check('N1 it goes to a letter and chews it', "%s.stage === 'chew'" % STATE, timeout=30)
check('N2 …the bite is left on the page', "%s.bites >= 1 && window.__ants.bites().length >= 1" % STATE, timeout=5)
crawling('N3 crawling again')

# T: a tap: buzz, it runs; nothing opens or turns underneath
sig = c.js("window.__ants.kit.pageSignature()")
c.js("window.__ladybug.put(520, 420); window.__buzz.length = 0; 1")
touch(520, 420)
check('T1 the tablet buzzes', "window.__buzz.length === 1 && %s.counts.vibrations >= 1" % STATE, timeout=2)
check('T2 it runs away', "%s.stage === 'run'" % STATE, timeout=2)
crawling('T3 …then crawls on')
check('T4 it ran off a good way', "(s => Math.hypot(s.x - 520, s.y - 420) > 40)(%s)" % STATE)
check('T5 the tap opened no translation and turned no page', "(getComputedStyle(els.tooltip).display === 'none' || !els.tooltip.textContent.trim()) && window.__ants.kit.pageSignature() === %s" % json.dumps(sig))

# V: Chrome refuses vibrate() on the first touch of a fresh page until the finger lifts: the buzz is tried again then
c.js("""window.__ladybug.put(520, 420); window.__buzz.length = 0; window.__refuse = 1;
  Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: function (p) { window.__buzz.push(p); if (window.__refuse) { window.__refuse--; return false; } return true; } }); 1""")
v0 = c.js("%s.counts.vibrations" % STATE)
touch(520, 420)
check('V1 a refused buzz on touch-down is tried again when the finger lifts', "window.__buzz.length === 2 && %s.counts.vibrations === %d && %s.counts.refused >= 1" % (STATE, v0 + 1, STATE), timeout=2)
crawling('V2 crawling again')

# S: a touch near it startles it
c.js("window.__ladybug.put(520, 420); 1")
touch(585, 420)
check('S1 a touch near it: it runs', "%s.stage === 'run' && %s.counts.startles === 1" % (STATE, STATE), timeout=2)
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); 1")
crawling('S2 …and calms down')

# F: a flick: it flies off the way it was flicked and lands again
c.js("window.__ladybug.put(400, 420); window.__buzz.length = 0; 1")
touch(400, 420, move=(70, 10))
check('F1 flicked: wings open, it flies', "(s => (s.stage === 'lift' || s.stage === 'air') && s.why === 'flick')(%s)" % STATE, timeout=2)
check('F2 …a buzz', "window.__buzz.length >= 1")
crawling('F3 …and lands again')
check('F4 …further along the way it was flicked', "(s => s.here && s.x - 400 > 100)(%s)" % STATE)

# D: a held finger: it plays dead; let go, it lies still, then comes to and runs
c.js("window.__ladybug.put(520, 420); 1")
c.call('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': 520, 'y': 420}])
check('D1 held: it plays dead, legs tucked in', "(s => s.stage === 'dead' && s.tuck > 0.9)(%s)" % STATE, timeout=3)
c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
time.sleep(0.8)
check('D2 let go: still «dead» a while', "%s.stage === 'dead'" % STATE)
check('D3 …then it comes to and runs', "%s.stage === 'run'" % STATE, timeout=4)
crawling('D4 crawling again')

# P: a page turn: up it goes and lands again
c.js("goNext(); 1")
check('P1 a page turn: it flies up', "(s => s.why === 'page' && (s.stage === 'lift' || s.stage === 'air'))(%s)" % STATE, timeout=3)
crawling('P2 …and lands again on the new page')

# X: tapped again and again: it has had enough and flies off for good
for _ in range(8):
    s = c.js(STATE)
    if not s['here'] or s['stage'] in ('open', 'fly'):
        break
    c.js("window.__ladybug.put(%f, %f); 1" % (min(max(s['x'], 380), 720), min(max(s['y'], 150), 700)))
    p = pos(); touch(p[0], p[1]); time.sleep(0.3)
check('X1 enough taps: it flies off over the edge', "(s => !s.here && s.gone === 'touch')(%s)" % STATE, timeout=8)

# O: its own switch; reduced motion
c.js("document.getElementById('btn-ants').click(); 1")
c.js("document.getElementById('btn-ladybug').click(); 1")
check('O1 switch off (ants on): it never comes', "document.getElementById('btn-ladybug').getAttribute('aria-checked') === 'false' && localStorage.getItem('reader_ladybug') === '0' && window.__ladybug.come() === false && window.__ants.blockedBy() === null")
c.js("Object.assign(window.__ants.thresholds, { idleMs: 300 }); 1")
c.js(SET_VIS % 'hidden'); time.sleep(0.6); c.js(SET_VIS % 'visible')
check('O2 after a break only the ants come', "window.__ants.state().count > 0 && !%s.here" % STATE, timeout=2)
time.sleep(0.5); check('O2b …still no ladybug', "!%s.here" % STATE)
c.js("window.__ants.leave(true); 1")
c.js("document.getElementById('btn-ladybug').click(); 1")
check('O3 switch on again', "document.getElementById('btn-ladybug').getAttribute('aria-checked') === 'true' && window.__ladybug.blockedBy() === null")
c.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-reduced-motion', 'value': 'reduce'}])
check('O4 reduced motion: it never comes', "window.__ladybug.come() === false && !%s.here" % STATE)
c.call('Emulation.setEmulatedMedia', features=[])

# Its real size (owner 2026-12-11: «збільшити ... сонечко до розмірів реальних»): about 7 mm, which is 44 px on a phone or
# tablet (coarse pointer) and no smaller than before (30 px) on a computer screen.
check('R1 real size: about 7 mm on a tablet, not smaller than before on a computer', """(() => { const mm = window.matchMedia;
    const desk = window.__ladybug.realScale();
    window.matchMedia = q => ({ matches: /coarse/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
    const tab = window.__ladybug.realScale(); window.matchMedia = mm;
    return desk === 1 && Math.abs(tab * 30 - 44.1) < 0.5 || JSON.stringify({ desk, tab }); })()""")
check('Z no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
print('ALL PASS', flush=True)
