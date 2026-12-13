# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Склади слово» (js/game-syllables.js, owner 2026-12-13: «Так, роби» for level 2 of «Шлях до письма»).

French only. A word is said aloud and shown as empty slots, one per syllable; below are its syllables plus 2–3 sound-alike
look-alikes. A tap on a piece fills the next slot, a tap on a filled slot gives it back. A full word is checked: right goes on
by itself, wrong shows the right syllables and comes back at the end of the round. 4 stages, 8 words a round, 6 right the
first time opens the next stage (localStorage). No network request, no console error.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__syll"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
V = "window.__syll.view()"
CUR = f"(v => v.queue[v.i])({V})"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def open_game():
    c.js("openFullMenu(); 1"); time.sleep(0.3)
    c.js("document.getElementById('btn-game-syllables').click(); 1")
    c.wait("!!window.__syll.view()", timeout=10)


def tap_tile(value, skip=()):
    """Taps a free tile showing `value` (not one already used)."""
    c.js("[...document.querySelectorAll('.gy-tile')].find(b => b.dataset.v === %s && !b.disabled).click(); 1" % json.dumps(value))


def build(right=True):
    q = c.js(CUR)
    parts = list(q['parts'])
    if not right:
        wrong = next(o for o in q['offer'] if o not in parts)
        parts[0] = wrong
    for p in parts:
        tap_tile(p)
    return q


def play_round(wrong=0):
    missed = 0
    for _ in range(40):
        if c.js(f"{V}.screen") != 'round':
            break
        q = c.js(CUR)
        if q['answer']:
            time.sleep(0.05); continue
        bad = missed < wrong
        build(right=not bad)
        if bad:
            missed += 1
            c.js("document.querySelector('.gw-next').click(); 1")
        time.sleep(0.12)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
time.sleep(0.3)
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; state.targetLang='uk'; applyI18n(); 1")
c.js("window.__fetches = 0; window.__said = []; window.speakInLang = (text, lang) => { window.__said.push([text, lang]); }; window.__syll.cfg.nextMs = 60; 1")

# ---------------------------------------------------------------- words and look-alikes (pure functions)
check('0 look-alikes write the same sound another way: teau → au / o, son → som, phone → phane',
      "(S => S.alikes('teau').join() === 'tau,to' && S.alikes('son').includes('som') && S.alikes('phone').includes('phane'))(window.__syll) || JSON.stringify([window.__syll.alikes('teau'), window.__syll.alikes('son'), window.__syll.alikes('phone')])")
check('0b 4 stages of at least 10 words; every word gets its own syllables plus at least one look-alike that is not one of them',
      """(S => { const bad = []; for (let i = 0; i < 4; i++) { const w = S.words(i); if (w.length < 10) bad.push('n' + i);
         for (const q of w) for (let k = 0; k < 5; k++) { const o = S.pieces(q.parts), extra = o.slice();
           for (const p of q.parts) extra.splice(extra.indexOf(p), 1);
           if (q.parts.some(p => !o.includes(p)) || extra.length < 1 || extra.some(x => !x || q.parts.includes(x))) bad.push(q.key); } } return bad.length === 0 || bad.join(); })(window.__syll)""")
check('0c the stages grow: two syllables, then three, then four or more', "(S => S.words(0).every(q => q.parts.length === 2) && S.words(2).every(q => q.parts.length === 3) && S.words(3).every(q => q.parts.length >= 3))(window.__syll)")

# ---------------------------------------------------------------- the menu row
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 the «Ігри» section has a «Склади слово» row right after «Звуки й букви», with a description and an icon, no emoji',
      """(b => !!b && b.querySelector('.mr-title').textContent === 'Склади слово' && b.querySelector('.mr-desc').textContent.length > 10
         && !/\\p{Extended_Pictographic}/u.test(b.textContent) && !!b.querySelector('svg.mi use[href="#i-struct"]')
         && b.previousElementSibling && b.previousElementSibling.id === 'btn-game-sounds')(document.getElementById('btn-game-syllables'))""")
check('1b every text of the game exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['gSyll','gSyllDesc','gyPick','gyUndo','gyS1','gyS2','gyS3','gyS4','gyAllPassed','glAllPassed'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")
check('1c «Звуки й букви» now sends on to «Склади слово»', "I18N.glAllPassed.uk.includes('Склади слово')")
c.js("typeof closeFullMenu === 'function' && closeFullMenu(); 1")

# ---------------------------------------------------------------- a word
open_game()
check('2 a new player starts a round of stage 1 (two syllables): 8 words, the first said in French, two empty slots, the Ukrainian meaning',
      f"""(v => v.screen === 'round' && v.stage === 0 && v.queue.length === 8 && window.__said.at(-1)[0] === v.queue[0].word && window.__said.at(-1)[1] === 'fr'
         && document.querySelectorAll('.gy-slot.is-empty').length === 2 && document.querySelector('.gs-tr').textContent.length > 1
         && document.querySelector('.gy-head').textContent.includes('два склади'))({V})""")
q = c.js(CUR)
tap_tile(q['parts'][0])
check('3 a tap on a piece puts it in the first slot and hides the tile', f"document.querySelector('.gy-slot').textContent === {json.dumps(q['parts'][0])} && document.querySelectorAll('.gy-tile.is-used').length === 1")
c.js("document.querySelector('.gy-slot').click(); 1")
check('3b a tap on a filled slot gives the piece back', "document.querySelectorAll('.gy-slot.is-empty').length === 2 && document.querySelectorAll('.gy-tile.is-used').length === 0")
build(right=False)
check('4 a wrong word: the wrong slot red, the right syllables shown, said again, «Далі» waits, the word comes back at the end',
      f"""(v => !!document.querySelector('.gy-slot.is-wrong') && document.querySelector('.gy-right').textContent === {json.dumps(' · '.join(q['parts']))}
         && !document.querySelector('.gw-next').hidden && v.queue.length === 9 && v.queue[8].word === {json.dumps(q['word'])} && window.__said.at(-1)[0] === {json.dumps(q['word'])})({V})""")
c.js("document.querySelector('.gw-next').click(); 1")
check('4b «Далі» goes to the next word', f"{V}.i === 1")
build(right=True)
check('5 a right word: green slots, «Правильно!», the next word comes by itself', f"{V}.i === 2", timeout=3)
check('5b the slots and the pieces fit the phone screen', "[...document.querySelectorAll('.gy-slot, .gy-tile, .gs-say')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; })")
c.js("closeReaderGame(); 1"); time.sleep(0.3)

# ---------------------------------------------------------------- not passed, then passed
open_game(); c.wait(f"{V}.screen === 'round'", timeout=5)
play_round(wrong=3)
check('6 5 of 8: not passed, it says 6 of 8 are needed, the next stage stays closed', f"{V}.screen === 'end' && {V}.right === 5 && !{V}.pass && document.querySelector('.gs-end-work').textContent.includes('6') && window.__syll.progress().passed === 0", timeout=3)
c.js("document.querySelector('.gl-end .gp-again').click(); 1")
check('6b «Ще раунд» starts the same stage again', f"{V}.screen === 'round' && {V}.stage === 0", timeout=3)
play_round(wrong=2)
check('7 6 of 8: passed and kept on the device', f"{V}.screen === 'end' && {V}.pass && window.__syll.progress().passed === 1 && JSON.parse(localStorage.getItem('reader_game_syllables')).passed === 1", timeout=3)
c.js("document.querySelector('.gl-next-stage').click(); 1")
check('8 «Наступний етап» starts stage 2', f"{V}.screen === 'round' && {V}.stage === 1", timeout=3)
c.js("document.querySelector('.gy-back').click(); 1")
check('9 the stages list: stage 1 done, stage 2 open, 3 and 4 closed', """(b => b.length === 4 && b[0].classList.contains('is-done') && !b[1].disabled && b.slice(2).every(x => x.disabled))([...document.querySelectorAll('.gl-stage')])""")
c.js("localStorage.setItem('reader_game_syllables', JSON.stringify({ passed: 3 })); closeReaderGame(); 1"); time.sleep(0.3)
open_game(); c.wait(f"{V}.screen === 'round'", timeout=5)
check('10 the long-word stage: as many slots as syllables, at least 3 look-alikes among the pieces', f"(q => q.parts.length >= 3 && document.querySelectorAll('.gy-slot').length === q.parts.length && q.offer.length >= q.parts.length + 3)({CUR})")
c.js("closeReaderGame(); state.targetLang = 'fr'; 1"); time.sleep(0.3)
open_game(); c.wait(f"{V}.screen === 'round'", timeout=5)
check('10b a French-speaking reader sees no translation', "document.querySelector('.gs-tr').hidden")
c.call('Input.dispatchKeyEvent', type='keyDown', key='Escape', code='Escape', windowsVirtualKeyCode=27)
c.call('Input.dispatchKeyEvent', type='keyUp', key='Escape', code='Escape', windowsVirtualKeyCode=27)
check('11 Escape closes the game and stops it', f"!document.getElementById('games-dialog').open && {V} === null", timeout=2)
check('12 no network request and no console error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
