# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The ants' scenes (js/ants-acts.js, owner 2026-12-07: «щоб кожного разу щось нове»).

Each visit plays one scene, never the same twice in a row. Every scene is played here to its end on a text book whose
paragraphs have full stops, commas, a dash and brackets: a bridge over an empty line, football with a full stop scored into
an «o», a word laid out of stolen letters, a comma tugged and jumping elsewhere, the queen's tribute, panic at a touch (they
come back; a second touch sends them off), a sleeper robbed of its letter, a march with one ant out of step, a seesaw on a
dash, and the repair squad that makes the page whole. What a scene leaves stays until a page turn and lets touches through
to the page; no console errors.
"""
import base64, json, os, struct, time, zlib
from browser_cdp import CDP, pdf_bytes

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



TEXT = '\n\n'.join('Paragraph %d. The quiet river flows past the old mill, while children play near the bridge — and the baker (who sings) reads a good book. Hello, ants!' % i
                   for i in range(1, 120))


def boot(clear=False):
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    if clear:
        c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
        c.call('Page.reload'); c.wait(READY, timeout=30)
    c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); window.confirm=()=>true; 1")
    c.js("Object.assign(window.__ants.thresholds, { idleMs: 400, lifetimeMs: 90000, nibbleAfterMs: [60000, 60000], thiefAfterMs: [60000, 60000] }); 1")
    c.js("localStorage.setItem('reader_ladybug', '0'); 1")   # the ladybug (tests/ladybug_browser.py) has its own switch: off here
    c.js("localStorage.setItem('reader_butterfly', '0'); 1")   # the butterfly (tests/butterfly_browser.py) too


def open_book():
    c.js("window.__ok = 0; openBookFile(new File([%s], 'river.txt', {type: 'text/plain', lastModified: 7})).then(() => { window.__ok = 1; }); 1" % json.dumps(TEXT))
    c.wait("window.__ok === 1", timeout=30); time.sleep(1.2)
    c.wait("document.body.classList.contains('immersive-mode') && window.__ants.blockedBy() === null", timeout=10)


def press(x, y):
    c.call('Input.dispatchMouseEvent', type='mousePressed', x=x, y=y, button='left', clickCount=1)
    c.call('Input.dispatchMouseEvent', type='mouseReleased', x=x, y=y, button='left', clickCount=1)


def fresh_page():
    """Turn to a fresh page: the marks of the last scene go with the old one."""
    c.js("window.__ants.leave(true); 1")
    c.wait("window.__ants.state().count === 0", timeout=8)
    c.js("goNext(); 1"); time.sleep(0.9)
    c.wait("window.__ants.bites().length === 0 && !document.querySelector('#reader-pages.anim')", timeout=5)


def play(name, timeout=60):
    c.js("window.__ants.thresholds.act = %s; 1" % json.dumps(name))
    assert c.js("window.__ants.spawn()") >= 2
    check(f'{name}: the scene starts', "window.__ants.act().name === %s || JSON.stringify(window.__ants.act())" % json.dumps(name))
    check(f'{name}: …and plays to its end', "window.__ants.act().done || JSON.stringify(window.__ants.act())", timeout=timeout)
    return c.js("window.__ants.act().info")


boot(clear=True); open_book()
check('0 all ten scenes are there, and the classic one', """(a => ['classic','bridge','ball','word','comma','queen','panic','sleeper','march','seesaw','repair'].every(n => a.includes(n)) || JSON.stringify(a))(window.__ants.acts())""")

info = play('bridge')
check('1 bridge: a chain over the empty line, at least one ant crossed it', "true" if info['crossed'] >= 1 and info['chain'] >= 2 else json.dumps(info))
fresh_page()

info = play('ball')
check('2 ball: the full stop was rolled, passed and scored into an «o»; a ball is left there, the full stop\'s place is empty', """(b => %s && b.some(x => x.overlay) && b.some(x => x.stolen && !x.overlay) && !!document.querySelector('#ants-layer .ant-ball') || JSON.stringify(b))(window.__ants.bites())""" % ('true' if info['scored'] else 'false'))
fresh_page()

info = play('word', 90)
check('3 word: a short word laid out of letters pulled from the page', "true" if info['placed'] == len(info['word']) and sorted(info['laid'].lower()) == sorted(info['word']) else json.dumps(info))
check('3b the letters lie in the empty line and their places on the page are empty', """(b => b.filter(x => x.overlay).length === %d && b.filter(x => x.stolen && !x.overlay).length === %d || JSON.stringify(b))(window.__ants.bites())""" % (len(info['word']), len(info['word'])))
fresh_page()

info = play('comma')
check('4 comma: tugged from both sides, it jumped to another place in the sentence', """(b => %s && b.some(x => x.overlay) && !!document.querySelector('#ants-layer .ant-glyph') || JSON.stringify(b))(window.__ants.bites())""" % ('true' if info['moved'] else 'false'))
fresh_page()

info = play('queen', 90)
check('5 queen: a big ant with wings, three letters brought to her', """(() => %s && !!document.querySelector('.reader-ant.ant-queen .ant-wings') && window.__ants.bites().filter(x => x.overlay).length === 3)()""" % ('true' if info['tributes'] == 3 else 'false'))
fresh_page()

# Panic: the scene is the classic visit with a different answer to a touch.
c.js("window.__ants.thresholds.act = 'panic'; 1")
assert c.js("window.__ants.spawn(3)") == 3
check('6- panic is on', "window.__ants.act().name === 'panic'")
# a touch on the empty line between two paragraphs (a touch on a word opens its translation and the side of the screen
# turns the page: either sends them off anyway; so the middle third of the screen)
spot = c.js("""(g => { const s = window.__ants.state().ants, y = Math.round((g.top + g.bottom) / 2); let best = null, far = -1;
    for (let x = Math.max(g.x1 + 10, innerWidth / 3 + 20); x < Math.min(g.x2 - 10, innerWidth * 2 / 3 - 20); x += 12) { const d = Math.min(...s.map(a => Math.hypot(a.x - x, a.y - y))); if (d > far) { far = d; best = [Math.round(x), y]; } }
    return best; })(window.__ants.kit.findGap())""")
for _ in range(20):   # findGap picks a gap at random: some lie outside the middle third of the screen
    if spot: break
    spot = c.js("""(g => { if (!g) return null; const s = window.__ants.state().ants, y = Math.round((g.top + g.bottom) / 2); let best = null, far = -1;
    for (let x = Math.max(g.x1 + 10, innerWidth / 3 + 20); x < Math.min(g.x2 - 10, innerWidth * 2 / 3 - 20); x += 12) { const d = Math.min(...s.map(a => Math.hypot(a.x - x, a.y - y))); if (d > far) { far = d; best = [Math.round(x), y]; } }
    return best; })(window.__ants.kit.findGap())""")
assert spot, 'no empty line in the middle third of the screen'
before = c.js("window.__ants.state().ants.map(a => Math.hypot(a.x - %d, a.y - %d))" % tuple(spot))
press(*spot)
check('6 a touch: they do not leave, they scatter from the finger', "(s => s.count === 3 && !s.leaving && window.__ants.act().info.fleeing === 3)(window.__ants.state())", timeout=2)
time.sleep(0.8)
after = c.js("window.__ants.state().ants.map(a => Math.hypot(a.x - %d, a.y - %d))" % tuple(spot))
check('6b …each one further from the finger than before', "true" if all(a > b for a, b in zip(after, before)) else json.dumps([before, after]))
check('6c …then, after a while, all of them calm down and run about again', "(s => s.count === 3 && window.__ants.act().info.fleeing === 0)(window.__ants.state())", timeout=10)
press(*spot)
check('6d a second touch sends them off as usual', "(s => s.count === 0)(window.__ants.state())", timeout=6)
fresh_page()

info = play('sleeper', 120)
check('7 sleeper: it fell asleep with a stolen letter, another ant took it, it woke and gave chase', "true" if info['stolen'] else json.dumps(info))
check('7b the Zzz is gone once it is awake', "!document.querySelector('#ants-layer .ant-zzz')")
fresh_page()

info = play('march', 90)
check('8 march: the column went the whole way; one ant kept falling out of step', "true" if info['progress'] >= 0.99 and info['missteps'] >= 2 else json.dumps(info))
fresh_page()

info = play('seesaw')
check('9 seesaw: the dash (or a bracket) rocked with an ant on each end', "true" if info['swings'] >= 4 else json.dumps(info))
check('9b the plank is left on the page, a little tilted', "!!document.querySelector('#ants-layer .ant-glyph') && window.__ants.bites().some(x => x.overlay)")
fresh_page()

c.js("Object.assign(window.__ants.thresholds, { chewMs: 900, nibbleFrom: 160, tussleMs: 700 }); 1")
info = play('repair', 90)
check('10 repair: there was damage, and every bite and the stolen letter\'s place were mended', "true" if info['damage'] >= 1 and info['repaired'] >= info['damage'] else json.dumps(info))
check('10b the page is whole again: nothing drawn over it', "window.__ants.bites().length === 0 && !document.querySelector('#ants-layer .ant-bite')")
fresh_page()

# A scene's marks let every touch through to the page under them (the same as a bite, whose word still translates:
# tests/idle_ants_browser.py check 22): every mark is pointer-events none and the page is the top element under it.
# Where a comma may be moved to: a space of its paragraph as the page shows it, never one of the paragraph's run-on into the
# next page of the strip, laid out but clipped away (there the comma vanished and its mark was over no page: check 11 failed
# on main 2026-12-11). Many draws, so a hidden space would come up.
check('10c a comma is only ever moved to a space the page shows', """(() => { const K = window.ReaderAnts.kit, bad = [];
    for (let k = 0; k < 40; k++) { const c = K.findGlyph(ch => ch === ',', 1); if (!c) continue;
        for (let j = 0; j < 10; j++) { const b = K.charBox(c, ch => ch === ' ', 50); if (!b) continue;
            const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            if (!top || !top.closest('#reader-pages')) bad.push([Math.round(b.left), Math.round(b.top), top ? top.tagName + '#' + top.id : null]); } }
    return bad.length === 0 || JSON.stringify(bad.slice(0, 5)); })()""")
info = play('comma')
c.js("window.__ants.leave(true); 1"); c.wait("window.__ants.state().count === 0", timeout=8)
check('11 the marks a scene leaves let touches through to the page under them', """(() => { const m = [...document.querySelectorAll('#ants-layer .ant-bite')];
    const name = e => e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/ +/).join('.') : '') : null;
    const seen = m.map(el => { const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y);
        return { mark: name(el), x: Math.round(x), y: Math.round(y), w: Math.round(r.width), h: Math.round(r.height), pe: getComputedStyle(el).pointerEvents, top: name(top),
            ok: getComputedStyle(el).pointerEvents === 'none' && !!top && !top.closest('#ants-layer') && !!top.closest('#reader-pages') }; });
    return m.length >= 2 && seen.every(s => s.ok) || JSON.stringify({ marks: seen, gone: window.__ants.biteGoneWhy(), view: [innerWidth, innerHeight] }); })()""")
fresh_page()

# Something new each time: never the same scene twice in a row.
c.js("window.__ants.thresholds.act = null; 1")
names = []
for k in range(6):
    c.js("window.__ants.spawn(); 1"); names.append(c.js("window.__ants.act().name")); c.js("window.__ants.leave(true); 1"); c.wait("window.__ants.state().count === 0", timeout=8)
check('12 a scene is chosen anew each visit and never the same twice in a row', "true" if all(a != b for a, b in zip(names, names[1:])) and len(set(names)) >= 3 else json.dumps(names))
check('13 no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
print('ALL ANT SCENE CHECKS PASSED')
