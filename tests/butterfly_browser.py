# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The butterfly (js/butterfly.js, owner 2026-12-10): its own animation with its own switch «Метелик», apart from the ants
and the ladybug.

After a break (screen off ≥ idleMs) a butterfly flutters in (wings beating in perspective, the path wandering) and lands,
folds its wings up, then opens them to bask; it fans, turns, walks, flutters to another spot, tastes a letter with its
proboscis. Touches: a tap buzzes and it flies off to land elsewhere; a flick sends it off that way; a held finger and it
climbs on and rides along, staying where it is put; a touch near it scares it off; enough taps and it leaves for good.
A touch on it opens no translation and turns no page; a page turn makes it take off and land again. With its switch off
(the ants' and the ladybug's switches do not matter) or with reduced motion it never comes. No console errors.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function' && !!window.__ants && !!window.__butterfly"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__antErrors = [];
    addEventListener('error', e => window.__antErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__antErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__antErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__buzz = []; Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: function (p) { window.__buzz.push(p); return true; } });""")
STATE = "window.__butterfly.state()"
SET_VIS = "Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '%s' }); document.dispatchEvent(new Event('visibilitychange')); 1"
REST = "['closed', 'bask']"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result, c.js(STATE))
    print('PASS', name, flush=True)


def touch(x, y, hold=0.0, move=None, end=True):
    c.call('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': x, 'y': y}])
    if hold: time.sleep(hold)
    if move:
        for k in range(1, 5):
            c.call('Input.dispatchTouchEvent', type='touchMove', touchPoints=[{'x': x + move[0] * k / 4, 'y': y + move[1] * k / 4}]); time.sleep(0.02)
    if end: c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])


def pos():
    return c.js("(s => [s.x, s.y])(%s)" % STATE)


def resting(name, timeout=12):
    check(name, "(s => s.here && %s.includes(s.stage))(%s)" % (REST, STATE), timeout=timeout)


def basking(name, timeout=12):
    check(name, "(s => s.here && s.stage === 'bask' && s.theta < 10)(%s)" % STATE, timeout=timeout)


TEXT = '\n\n'.join('Paragraph %d. The quiet river flows past the old mill, while children play near the bridge and the baker reads a good book.' % i
                   for i in range(1, 120))

c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); localStorage.setItem('reader_ladybug','0'); 1")
c.call('Page.reload'); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); window.confirm=()=>true; 1")
c.js("Object.assign(window.__ants.thresholds, { idleMs: 3600000, act: 'classic' }); 1")
c.js("Object.assign(window.__butterfly.cfg, { idleMs: 300, arriveDelayMs: 50, stayMs: [600000, 600000], actMs: [600000, 600000], sipAfterMs: [600000, 600000], closedMs: [700, 700], sipMs: [1500, 1500] }); 1")

# 0: its own switch, next to the ants' and the ladybug's
check('0a the menu has its own switch «Метелик» with 🦋, on', "(b => !!b && b.getAttribute('aria-checked') === 'true' && b.querySelector('.mi-chip').textContent === '🦋' && b.querySelector('.mr-title').textContent === 'Метелик' && !!document.getElementById('btn-ants') && !!document.getElementById('btn-ladybug'))(document.getElementById('btn-butterfly'))")
c.js("window.__ok = 0; openBookFile(new File([%s], 'river.txt', {type: 'text/plain', lastModified: 7})).then(() => { window.__ok = 1; }); 1" % json.dumps(TEXT))
c.wait("window.__ok === 1", timeout=30); time.sleep(1.2)
c.wait("document.body.classList.contains('immersive-mode') && window.__butterfly.blockedBy() === null", timeout=10)

# C: it comes by itself after a break, without the ants or the ladybug
c.js("document.getElementById('btn-ants').click(); 1")
check('C0 ants off, ladybug off, butterfly still allowed', "window.__ants.blockedBy() === 'off' && window.__ladybug.blockedBy() === 'off' && window.__butterfly.blockedBy() === null")
c.js(SET_VIS % 'hidden'); time.sleep(0.6); c.js(SET_VIS % 'visible')
check('C1 after a break it flutters in, up in the air', "(s => s.here && s.stage === 'fly' && s.z > 0.3)(%s)" % STATE, timeout=2)
# the wings really beat: sample the wing angle over a third of a second
c.js("window.__th = []; window.__thT = setInterval(() => { const s = window.__butterfly.state(); if (s.here && s.stage === 'fly') window.__th.push(s.theta); }, 16); 1")
time.sleep(0.4); c.js("clearInterval(window.__thT); 1")
check('C2 …its wings beat: nearly upright and out flat within a few frames', "Math.max(...window.__th) > 60 && Math.min(...window.__th) < 15 || JSON.stringify(window.__th)")
check('C3 …no ants came', "window.__ants.state().count === 0 && !window.__ladybug.state().here")
resting('C4 it lands', timeout=15)
check('C5 down on the page, wings folded up over its back (underside shows)', "(s => s.z < 0.05 && s.stage === 'closed' && s.theta > 90)(%s)" % STATE, timeout=3)
basking('C6 …then it opens them flat to bask', timeout=6)
check('C7 drawn: four wings each side group, body, clubbed antennae, a proboscis', "(el => !!el && el.querySelectorAll('.bf-side').length === 2 && el.querySelectorAll('.bf-side .bf-up > path').length >= 4 && !!el.querySelector('.bf-ant ellipse') && !!el.querySelector('.bf-prob') && !!el.querySelector('.bf-shadow'))(document.querySelector('#ants-layer .butterfly'))")

# Its real size (owner 2026-12-11: «збільшити метелика ... до розмірів реальних»): a wingspan of about 55 mm, at most 45% of
# the shorter side of the screen: about 209 px on this computer screen (1100 × 850), 347 px on a tablet but capped at 382 here.
check('C8 real size: about 5.5 cm across, the touch area grown with it', """(() => { const mm = window.matchMedia;
    const desk = window.__butterfly.realScale();
    window.matchMedia = q => ({ matches: /coarse/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
    const tab = window.__butterfly.realScale(); window.matchMedia = mm;
    const el = document.querySelector('.butterfly'), r = el.querySelector('.bf-svg').getBoundingClientRect();
    return Math.abs(desk * 70 - 209) < 1 && Math.abs(tab * 70 - 346.5) < 1 && Math.max(r.width, r.height) > 140 && el.offsetWidth === 90
        || JSON.stringify({ desk, tab, w: r.width, h: r.height, hit: el.offsetWidth }); })()""")

# A: what it does at rest
c.js("window.__butterfly.quiet(); 1")
assert c.js("window.__butterfly.act('fan')") == 'fan'
check('A fan: it closes its wings halfway and opens them again', "(s => s.stage === 'bask' && s.theta > 40)(%s)" % STATE, timeout=2)
basking('A fan: …flat again', timeout=8)
h0 = c.js("%s.heading" % STATE); assert c.js("window.__butterfly.act('turn')") == 'turn'
check('A turn: it turns on the spot', "(s => Math.abs(s.heading - %f) > 0.4)(%s)" % (h0, STATE), timeout=3)
basking('A turn: …and basks')
p0 = pos(); assert c.js("window.__butterfly.act('walk')") == 'walk'
check('A walk: wings half up, a few steps', "(s => s.stage === 'walk' && s.theta > 50)(%s)" % STATE, timeout=2)
basking('A walk: …and basks')
check('A walk: …it moved', "(s => Math.hypot(s.x - %f, s.y - %f) > 6)(%s)" % (p0[0], p0[1], STATE))
p1 = pos(); assert c.js("window.__butterfly.act('hop')") == 'hop'
check('A hop: it flies up', "(s => s.stage === 'up' || s.stage === 'fly')(%s)" % STATE, timeout=2)
resting('A hop: …and lands', timeout=15)
check('A hop: …somewhere else', "(s => Math.hypot(s.x - %f, s.y - %f) > 80)(%s)" % (p1[0], p1[1], STATE))
basking('A hop: basks')
c.js("window.__butterfly.quiet(); 1")
assert c.js("window.__butterfly.act('sip')") == 'sip'
check('A sip: it flies to a letter and uncoils its proboscis', "(s => s.stage === 'sip' && s.prob > 0.9)(%s)" % STATE, timeout=15)
basking('A sip: …then rolls it up and basks', timeout=8)
check('A sip: proboscis coiled again', "%s.prob === 0" % STATE, timeout=2)

# T: a tap: buzz, it flies off and lands elsewhere; nothing opens or turns underneath
sig = c.js("window.__ants.kit.pageSignature()")
c.js("window.__butterfly.quiet(); window.__butterfly.put(520, 420); window.__buzz.length = 0; 1")
touch(520, 420)
check('T1 the tablet buzzes', "window.__buzz.length === 1 && %s.counts.vibrations >= 1" % STATE, timeout=2)
check('T2 it flies off', "(s => (s.stage === 'up' || s.stage === 'fly') && s.why === 'tap')(%s)" % STATE, timeout=2)
resting('T3 …and lands again', timeout=15)
check('T4 …a good way off', "(s => Math.hypot(s.x - 520, s.y - 420) > 100)(%s)" % STATE)
check('T5 the tap opened no translation and turned no page', "(getComputedStyle(els.tooltip).display === 'none' || !els.tooltip.textContent.trim()) && window.__ants.kit.pageSignature() === %s" % json.dumps(sig))

# S: a finger coming down near it scares it off
basking('S0 basking')
c.js("window.__butterfly.quiet(); window.__butterfly.put(520, 420); 1")
touch(600, 420)
check('S1 a touch near it: it takes off', "(s => s.why === 'startle' && s.counts.startles === 1 && (s.stage === 'up' || s.stage === 'fly'))(%s)" % STATE, timeout=2)
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); 1")
resting('S2 …and settles again', timeout=15)

# F: a flick: off the way it was flicked
basking('F0 basking')
c.js("window.__butterfly.quiet(); window.__butterfly.put(400, 420); window.__buzz.length = 0; 1")
touch(400, 420, move=(70, 10))
check('F1 flicked: it flies', "(s => (s.stage === 'up' || s.stage === 'fly') && s.why === 'flick')(%s)" % STATE, timeout=2)
check('F2 …a buzz', "window.__buzz.length >= 1")
resting('F3 …and lands', timeout=15)
check('F4 …further along the way it was flicked', "(s => s.x - 400 > 100)(%s)" % STATE)

# P: a finger held on it: it climbs on and rides along, and stays where it is put
basking('P0 basking')
c.js("window.__butterfly.quiet(); window.__butterfly.put(500, 400); 1")
touch(500, 400, end=False)
check('P1 held: it climbs on the finger', "%s.stage === 'perch'" % STATE, timeout=3)
for k in range(1, 21):
    c.call('Input.dispatchTouchEvent', type='touchMove', touchPoints=[{'x': 500 + k * 10, 'y': 400 + k * 5}]); time.sleep(0.03)
time.sleep(0.6)
check('P2 …and rides along with it', "(s => s.stage === 'perch' && s.x > 640 && s.y > 440)(%s)" % STATE)
c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
check('P3 let go: it stays there', "(s => s.stage === 'bask' && s.x > 640)(%s)" % STATE, timeout=2)

# G: a page turn: it takes off and lands again
c.js("goNext(); 1")
check('G1 a page turn: it takes off', "(s => s.why === 'page' && (s.stage === 'up' || s.stage === 'fly'))(%s)" % STATE, timeout=3)
resting('G2 …and lands on the new page', timeout=15)

# X: tapped again and again: it leaves for good
for _ in range(10):
    s = c.js(STATE)
    if not s['here'] or s['why'] == 'touch':
        break
    if s['stage'] not in ('closed', 'bask'):
        time.sleep(0.3); continue
    c.js("window.__butterfly.put(%f, %f); 1" % (min(max(s['x'], 380), 720), min(max(s['y'], 150), 700)))
    p = pos(); touch(p[0], p[1]); time.sleep(0.4)
    check('X… settles again', "(s => !s.here || s.why === 'touch' || %s.includes(s.stage))(%s)" % (REST, STATE), timeout=15)
check('X1 enough taps: it flies off over the edge', "(s => !s.here && s.gone === 'touch')(%s)" % STATE, timeout=15)

# O: its own switch; reduced motion
c.js("document.getElementById('btn-ants').click(); 1")
c.js("document.getElementById('btn-butterfly').click(); 1")
check('O1 switch off (ants on): it never comes', "document.getElementById('btn-butterfly').getAttribute('aria-checked') === 'false' && localStorage.getItem('reader_butterfly') === '0' && window.__butterfly.come() === false && window.__ants.blockedBy() === null")
c.js("Object.assign(window.__ants.thresholds, { idleMs: 300 }); 1")
c.js(SET_VIS % 'hidden'); time.sleep(0.6); c.js(SET_VIS % 'visible')
check('O2 after a break only the ants come', "window.__ants.state().count > 0 && !%s.here" % STATE, timeout=2)
time.sleep(0.5); check('O2b …still no butterfly', "!%s.here" % STATE)
c.js("window.__ants.leave(true); 1")
c.js("document.getElementById('btn-butterfly').click(); 1")
check('O3 switch on again', "document.getElementById('btn-butterfly').getAttribute('aria-checked') === 'true' && window.__butterfly.blockedBy() === null")
c.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-reduced-motion', 'value': 'reduce'}])
check('O4 reduced motion: it never comes', "window.__butterfly.come() === false && !%s.here" % STATE)
c.call('Emulation.setEmulatedMedia', features=[])

check('Z no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
print('ALL PASS', flush=True)
