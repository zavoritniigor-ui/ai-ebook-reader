# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Ants after a break (js/ants.js, owner 2026-12-07: «для певної розваги та розслаблення»).

The page comes back after being hidden for the threshold or longer: 2–4 ants run over the book page, then walk off. Hidden
for less: none. A press on an ant (mouse or finger) holds it still and starts nothing underneath (no translation, no
selection, no page turn, no AI/translation request); let go and it runs on. A page turn, a touch elsewhere or an open
menu sends them away at once; the lifetime sends them away too; afterwards the animation loop is stopped. The switch
«🐜 Мурашки» off, «reduce motion», an AI request in progress or no open book: no ants. No console errors.
One ant (owner 2026-12-07) walks to a letter or the edge of a picture and bites a piece out of it, drawn over the page in
the page's own colour (also on a PDF page's canvas); the bite stays after the ants are chased off, until the page is drawn
again (page turn, zoom, resize, scroll); the bitten letter still translates.
More mischief (owner 2026-12-07): the nibbler takes several bites in a row; the thief (the first ant) drops its crumb,
pulls a letter out of the page and carries it off in its mandibles; the letter's place stays empty until the page is drawn again.

Real waits are short: the test hook (window.__ants.thresholds) lowers the 1-minute threshold and the 45 s lifetime.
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
    # the thief and its letter are checked on their own below (section T)
    c.js("Object.assign(window.__ants.thresholds, { idleMs: 400, lifetimeMs: %d, thiefAfterMs: [60000, 60000], act: 'classic' }); 1" % lifetime)
    c.js("localStorage.setItem('reader_ladybug', '0'); 1")   # the ladybug (tests/ladybug_browser.py) has its own switch: off here
    c.js("localStorage.setItem('reader_butterfly', '0'); 1")   # the butterfly (tests/butterfly_browser.py) too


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
check('2 hidden for less than the threshold: no ants', "(s => s.count === 0 && !s.looping)(window.__ants.state())")
c.js("window.__start = window.__ants.state().stops; 1")
c.js(SET_VIS % 'hidden'); time.sleep(0.6)
# the same script step that lights the screen: no frame, no timer in between
check('3 hidden for the threshold or longer: 2–4 ants are already on the page the moment the screen is back, mid-run', """(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'));
    const s = window.__ants.state(), els = [...document.querySelectorAll('#ants-layer .reader-ant')];
    const midStep = els.some(e => /rotate\\((?!0\\.0deg)-?\\d/.test(e.querySelector('.ant-legs').style.transform));
    return s.count >= 2 && s.count <= 4 && s.looping && els.length === s.count && els.every(e => /translate3d/.test(e.style.transform)) && midStep || JSON.stringify(s);
})()""")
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
    ISOLATED = "(s => s.findIndex((a, j) => s.every((b, m) => m === j || Math.hypot(a.x - b.x, a.y - b.y) > 70)))(window.__ants.state().ants)"
    c.wait(ISOLATED + " >= 0", timeout=8)   # two ants side by side: wait until one is alone
    i = c.js(ISOLATED)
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

# Android can report the return as «resume» (a frozen page) before «visibilitychange»: placed by the first, once.
c.js(SET_VIS % 'hidden'); time.sleep(0.6)
check('12e a frozen page coming back («resume» first): the ants are there at once, and the visibilitychange after it adds none', """(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('resume'));
    const first = [...document.querySelectorAll('#ants-layer .reader-ant')];
    document.dispatchEvent(new Event('visibilitychange'));
    const after = [...document.querySelectorAll('#ants-layer .reader-ant')];
    return first.length >= 2 && after.length === first.length && after.every((e, i) => e === first[i]) || JSON.stringify([first.length, after.length]);
})()""")
c.js("window.__ants.leave(true); 1"); gone('12f (ants gone)')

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

# ---- the nibbler: a bite out of a letter, left after the ants are gone, until the page is drawn again ----
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); Object.assign(window.__ants.thresholds, { chewMs: 900, nibbleAfterMs: [60000, 60000], nibbleFrom: 160, nibbleBites: 1, thiefAfterMs: [60000, 60000] }); 1")
time.sleep(0.3)
BITES = "window.__ants.bites()"


def nibble(kind):
    c.js("window.__ants.clearBites(); 1")
    assert c.js("window.__ants.spawn(3)") == 3
    assert c.js(f"window.__ants.nibbleNow('{kind}')") is True
    check(f'N {kind}: one ant walks to its target and bites a piece out of it (three tooth marks, crumbs)',
          "(b => b.length === 1 && b[0].stages === 3 && b[0].crumbs || JSON.stringify({ bites: b, gone: window.__ants.biteGoneWhy(), frames: window.__ants.state().frames, lastFrame: window.__ants.state().lastFrame, perfNow: performance.now(), errors: window.__antErrors, vis: document.visibilityState, hidden: document.hidden, nibbler: window.__ants.state().ants.find(a => a.nibbler) }))(window.__ants.bites())", timeout=15)
    return c.js(BITES)[0]


bite = nibble('letter')
check('20 the bite sits on the letter (its upper corner) in the colour of the paper under that letter', """(b => {
    const box = b.box, under = document.elementsFromPoint(b.x, b.y).find(e => !e.closest('#ants-layer'));
    let e = under, bg = ''; while (e && e !== document.documentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'transparent' && !/rgba\\([^)]*, (0|0?\\.\\d+)\\)$/.test(c)) { bg = c; break; } e = e.parentElement; }
    return b.kind === 'letter' && b.x >= box.x && b.x <= box.x + box.w + 1 && b.y >= box.y && b.y <= box.y + box.h && b.r >= 3
        && !!under.closest('#reader-pages') && b.color === (bg || getComputedStyle(document.body).backgroundColor) || JSON.stringify({ b, bg });
})(window.__ants.bites()[0])""")
check('20b the nibbling ant was the one without a crumb and is back to running about', "window.__ants.state().ants.some(a => a.nibbler && !a.carry && a.task === 'done')", timeout=3)
spot = c.js("""(() => { const s = window.__ants.state().ants, b = window.__ants.bites()[0]; for (let y = 200; y < innerHeight - 200; y += 30) for (let x = innerWidth / 2 - 150; x < innerWidth / 2 + 150; x += 30)
    if (s.every(a => Math.hypot(a.x - x, a.y - y) > 90) && Math.hypot(b.x - x, b.y - y) > 90) return [x, y]; return [60, 60]; })()""")
press('touch', spot[0], spot[1], 'down'); press('touch', spot[0], spot[1], 'up')
gone('21 the ants are chased off and gone, the loop stopped')
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); 1"); time.sleep(0.3)
check('21b ...and the bite is still there, letting touches through to the text under it', """(b => !b ? 'gone: ' + window.__ants.biteGoneWhy() : window.__ants.bites().length === 1 && !!document.querySelector('#ants-layer .ant-bite')
    && getComputedStyle(document.querySelector('#ants-layer .ant-bite')).pointerEvents === 'none' && !!document.elementFromPoint(b.x, b.y)?.closest('#reader-pages'))(window.__ants.bites()[0])""")
time.sleep(1)
check('21c it stays while nothing is redrawn', "window.__ants.bites().length === 1")
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); 1")
time.sleep(0.3)
press('mouse', round(bite['x']), round(bite['y']), 'down'); press('mouse', round(bite['x']), round(bite['y']), 'up')
check('22 the bitten letter still works: a tap there opens its translation', "els.tooltip.style.display === 'flex'", timeout=4)
c.js("cancelTooltipHide?.(); els.tooltip.style.display = 'none'; getSelection().removeAllRanges(); 1")
c.js("goNext(); 1")
check('23 a page turn: the bite is gone with the old page', "window.__ants.bites().length === 0 && !document.querySelector('#ants-layer .ant-bite')", timeout=2)
nibble('letter'); c.js("window.__ants.leave(true); 1"); gone('24a (ants gone)')
c.js("document.getElementById('zoom-in').click(); 1")
check('24 bigger text (the page is laid out again): the bite is gone', "window.__ants.bites().length === 0", timeout=3)
c.js("document.getElementById('zoom-out').click(); 1"); time.sleep(0.5)
nibble('letter'); c.js("window.__ants.leave(true); 1"); gone('25a (ants gone)')
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=850, deviceScaleFactor=1, mobile=False)
check('25 a new size: the bite is gone', "window.__ants.bites().length === 0", timeout=3)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False); time.sleep(0.6)
check('25b no console errors so far', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")

# ---- more mischief (owner 2026-12-07): the nibbler takes several bites, the thief pulls a letter out and carries it ----
c.js("window.__ants.thresholds.nibbleBites = 3; window.__ants.thresholds.nextBiteMs = [200, 300]; window.__ants.clearBites(); 1")
assert c.js("window.__ants.spawn(3)") == 3
assert c.js("window.__ants.nibbleNow('letter')") is True
check('M1 the nibbler bites three letters one after another, then runs about', """(b => b.length === 3 && b.every(x => x.stages === 3 && !x.stolen)
    && window.__ants.state().ants.some(a => a.nibbler && a.task === 'done') || JSON.stringify({ b, n: window.__ants.state().ants.find(a => a.nibbler) }))(window.__ants.bites())""", timeout=40)
c.js("window.__ants.thresholds.nibbleBites = 1; window.__ants.thresholds.maxFights = 0; window.__ants.clearBites(); 1")   # the fight: section F
check('T1 the thief carries a crumb before it steals', "window.__ants.state().ants.some(a => a.thief && a.carry && !a.loot)")
assert c.js("window.__ants.stealNow()") is True
check('T2 the thief pulls a letter out: it holds it, the crumb is dropped, the letter\'s place is left empty', """(b => {
    const t = window.__ants.state().ants.find(a => a.thief), el = document.querySelector('.reader-ant.looting'), loot = el && el.querySelector('.ant-loot');
    return b.length === 1 && b[0].stolen && !!t.loot && /\\p{L}/u.test(t.loot) && !t.carry && !!loot && loot.textContent === t.loot
        && !el.querySelector('.ant-crumb') && t.task === 'done' || JSON.stringify({ b, t });
})(window.__ants.bites())""", timeout=20)
check('T2b the letter it carries is 2–3 times the ant\'s size', """(() => { const el = document.querySelector('.reader-ant.looting'), l = el.querySelector('.ant-loot'), ant = +el.querySelector('.ant-svg').getAttribute('width');
    const h = l.offsetHeight;
    return h >= ant * 2 && h <= ant * 3.2 || JSON.stringify({ h, ant }); })()""")
check('T3 the empty place is the paper\'s colour over the letter, touches still go through to the text', """(b => {
    const hole = document.querySelector('#ants-layer .ant-hole'), r = hole.getBoundingClientRect(), cs = getComputedStyle(hole);
    const under = document.elementsFromPoint(b.box.x + b.box.w / 2, b.box.y + b.box.h / 2).find(e => !e.closest('#ants-layer'));
    return Math.abs(r.left - b.box.x) < 1.5 && Math.abs(r.top - b.box.y) < 1.5 && r.width >= b.box.w && cs.backgroundColor === b.color
        && cs.pointerEvents === 'none' && !!under && !!under.closest('#reader-pages') || JSON.stringify({ b, r, bg: cs.backgroundColor });
})(window.__ants.bites()[0])""")
c.js("window.__ants.leave(true); 1")
gone('T4 the thief runs off the screen with its letter')
check('T5 the place stays empty after the ants are gone', "window.__ants.bites().length === 1 && window.__ants.bites()[0].stolen")
c.js("goNext(); 1")
check('T6 a page turn: the page is whole again', "window.__ants.bites().length === 0 && !document.querySelector('#ants-layer .ant-hole')", timeout=2)
check('T7 no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")

# ---- the fight for the letter (owner 2026-12-07): some of the others, never all, chase the thief and pull the letter away ----
c.js("Object.assign(window.__ants.thresholds, { maxFights: 2, grabChance: 1, tussleMs: 700 }); window.__ants.clearBites(); 1")
assert c.js("window.__ants.spawn(4)") == 4
assert c.js("window.__ants.stealNow()") is True
check('F1 the letter is stolen and some of the others, not all, run after the thief', """(s => {
    const others = s.ants.filter(a => !a.thief), chasers = others.filter(a => a.chase);
    return s.ants.some(a => a.thief && a.loot) && chasers.length >= 1 && chasers.length < others.length || JSON.stringify(s.ants);
})(window.__ants.state())""", timeout=20)
check('F2 a chaser catches it, they tussle, and the letter changes hands', """(s => window.__ants.fights() >= 1
    && s.ants.filter(a => a.loot).length === 1 && document.querySelectorAll('#ants-layer .ant-loot').length === 1
    && (s.ants.find(a => a.loot) && !s.ants.find(a => a.loot).thief) || JSON.stringify({ f: window.__ants.fights(), a: s.ants }))(window.__ants.state())""", timeout=20)
check('F2b the robbed ant is knocked spinning for a moment', "window.__ants.state().ants.some(a => a.dizzy !== 0)", timeout=5)
check('F3 the fights stop after the limit; one letter, carried by one ant', """(s => window.__ants.fights() === 2 && s.ants.every(a => !a.chase && !a.tussling)
    && s.ants.filter(a => a.loot).length === 1 && document.querySelectorAll('#ants-layer .ant-loot').length === 1 || JSON.stringify({ f: window.__ants.fights(), a: s.ants }))(window.__ants.state())""", timeout=25)
c.js("window.__ants.leave(true); 1")
gone('F4 they all leave, the letter with them')
check('F5 no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
c.js("goNext(); 1"); time.sleep(0.5)


def png(w, h):
    raw = b''.join(b'\x00' + bytes((40 + x % 90, 120, 200 - y % 80)) * 1 for y in range(h) for x in range(1)) if False else \
        b''.join(b'\x00' + b''.join(bytes((40 + (x * 3) % 150, 110 + (y * 2) % 90, 190)) for x in range(w)) for y in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')


# ---- a picture: a bite out of its edge, in the colour of the page around it ----
HTML = ('<html><body><h1>Pictures</h1><p>The river and the mill, drawn by a child.</p><p><img src="data:image/png;base64,%s" width="320" height="220" alt="river"></p>'
        '<p>More words follow the picture here.</p>' + ''.join('<p>Line %d of the story about the river, the mill and the bridge near the village.</p>' % i for i in range(120))
        + '</body></html>') % base64.b64encode(png(320, 220)).decode()
boot(); c.js("Object.assign(window.__ants.thresholds, { chewMs: 900, nibbleAfterMs: [60000, 60000], nibbleFrom: 160, nibbleBites: 1, thiefAfterMs: [60000, 60000] }); 1")
c.js("window.__ok = 0; openBookFile(new File([%s], 'pictures.html', {type: 'text/html', lastModified: 9})).then(() => { window.__ok = 1; }); 1" % json.dumps(HTML))
c.wait("window.__ok === 1", timeout=30); time.sleep(1.2)
c.wait("document.body.classList.contains('immersive-mode') && window.__ants.blockedBy() === null && !!document.querySelector('#reader-pages img')?.complete", timeout=10)
check('26- the picture is on the first page, fully on screen', """(b => b.top > 70 && b.bottom < innerHeight - 120 && b.width >= 48 || JSON.stringify(b))(document.querySelector('#reader-pages img').getBoundingClientRect())""")
c.js("Object.assign(window.__ants.thresholds, { chewMs: 900, nibbleAfterMs: [60000, 60000], nibbleFrom: 160, nibbleBites: 1, thiefAfterMs: [60000, 60000] }); 1")
pic = nibble('image')
check('26 the bite is on the picture\'s edge, in the colour of the page next to it', """(b => {
    const im = document.querySelector('#reader-pages img').getBoundingClientRect(), on = (v, a) => Math.abs(v - a) < 1.5;
    const edge = (on(b.x, im.left) || on(b.x, im.right)) && b.y >= im.top && b.y <= im.bottom || (on(b.y, im.top) || on(b.y, im.bottom)) && b.x >= im.left && b.x <= im.right;
    return b.kind === 'image' && edge && /^rgb/.test(b.color) || JSON.stringify(b);
})(window.__ants.bites()[0])""")
c.js("window.__ants.leave(true); 1"); gone('26b ants gone')
check('26c the bitten picture stays bitten', "window.__ants.bites().length === 1")
c.js("goNext(); 1")
check('26d a page turn: gone', "window.__ants.bites().length === 0", timeout=2)
check('26e no console errors with pictures', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")

# ---- a PDF page: the letter is ink on a canvas; the bite takes the canvas pixel and the canvas's own filter ----
boot()
c.js("window.__ok = 0; openBookFile(new File([Uint8Array.from(atob(%s), ch => ch.charCodeAt(0))], 'pages.pdf', {type: 'application/pdf', lastModified: 11})).then(() => { window.__ok = 1; }); 1"
     % json.dumps(base64.b64encode(pdf_bytes()).decode()))
c.wait("window.__ok === 1", timeout=40); time.sleep(2)
c.wait("document.body.classList.contains('immersive-mode') && window.__ants.blockedBy() === null && !!document.querySelector('#reader-pages .pdf-text-layer span')", timeout=20)
c.js("Object.assign(window.__ants.thresholds, { chewMs: 900, nibbleAfterMs: [60000, 60000], nibbleFrom: 160, nibbleBites: 1, thiefAfterMs: [60000, 60000] }); 1")
nibble('letter')
check('27 on a PDF page the bite has the canvas\'s own paper colour (light) and its filter', """(b => {
    const m = /rgb\\((\\d+), (\\d+), (\\d+)\\)/.exec(b.color); const cv = document.elementsFromPoint(b.x, b.y).find(e => e.tagName === 'CANVAS');
    return !!m && +m[1] > 200 && +m[2] > 200 && +m[3] > 200 && !!cv && b.filter === getComputedStyle(cv).filter || JSON.stringify(b);
})(window.__ants.bites()[0])""")
c.js("window.__ants.leave(true); 1"); gone('27b ants gone')
check('27c the bite stays on the PDF page', "window.__ants.bites().length === 1", timeout=1)
c.js("goNext(); 1")
check('27d the next PDF page: gone', "window.__ants.bites().length === 0", timeout=4)

check('18 no console errors', "window.__antErrors.length === 0 || JSON.stringify(window.__antErrors)")
print('ALL IDLE ANTS CHECKS PASSED')
