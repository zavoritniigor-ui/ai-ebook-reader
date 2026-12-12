# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Звуки й букви» (js/game-sounds.js, owner 2026-12-12: games that lead someone who cannot write French yet, step by step,
to writing; «Так, роби» for this first level of «Шлях до письма»).

French only, 10 stages of sounds and the letters that write them. A stage opens with its letter groups and an example word
each (a tap says it), then a round of 10: a word is said aloud and shown with a gap; the reader taps the letters for the gap.
A wrong answer shows the right letters and the word comes back at the end of the round. 8 of 10 right the first time passes
the stage and opens the next one (localStorage). From stage 2 a round mixes in up to 3 words of earlier stages.
No network request, no console error.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__sounds"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
V = "window.__sounds.view()"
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
    c.js("document.getElementById('btn-game-sounds').click(); 1")
    c.wait("!!window.__sounds.view()", timeout=10)


def answer(right=True):
    q = c.js(CUR)
    v = q['gap'] if right else next(o for o in q['offer'] if o != q['gap'])
    c.js("[...document.querySelectorAll('.gl-opt')].find(b => b.dataset.v === %s).click(); 1" % json.dumps(v))
    return q


def play_round(wrong=0):
    """Answers the whole round: the first `wrong` words wrong, everything else right (a word that comes back is answered right)."""
    missed = 0
    for _ in range(40):
        if c.js(f"{V}.screen") != 'round':
            break
        q = c.js(CUR)
        if q['answer']:
            time.sleep(0.05); continue
        answer(right=missed >= wrong)
        if missed < wrong:
            missed += 1
            c.js("document.querySelector('.gw-next').click(); 1")
        time.sleep(0.12)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
time.sleep(0.3)
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; state.targetLang='uk'; applyI18n(); 1")
c.js("window.__fetches = 0; window.__said = []; window.speakInLang = (text, lang) => { window.__said.push([text, lang]); }; window.__sounds.cfg.nextMs = 60; 1")

# ---------------------------------------------------------------- the word lists (pure functions)
check('0 a word with its gap: l[ou]p is l + ou + p', "JSON.stringify(window.__sounds.parse('l[ou]p')) === JSON.stringify({word:'loup',before:'l',gap:'ou',after:'p',key:'l[ou]p'})")
check('0b 10 stages; the first teaches ou · u, the second o · au · eau, the last eu · œu',
      "(S => S.constants.stages === 10 && S.stageName(0) === 'ou · u' && S.stageName(1) === 'o · au · eau' && S.stageName(9) === 'eu · œu')(window.__sounds)")
check('0c every stage has at least 10 words, every gap is among its own options, no word twice in a stage',
      """(S => { const bad = []; for (let i = 0; i < 10; i++) { const w = S.words(i); if (w.length < 10 || new Set(w).size !== w.length) bad.push('n' + i);
         for (const u of S.stageUnits(i)) if (!S.offerFor(i, u.gap).includes(u.gap) || S.offerFor(i, u.gap).length < 3) bad.push(i + u.gap); } return bad.length === 0 || bad.join(); })(window.__sounds)""")
check('0d a round of the first stage: 10 of its own words, each letter group at least once',
      "(r => r.length === 10 && r.every(q => q.si === 0) && ['ou','u'].every(g => r.some(q => q.gap === g)))(window.__sounds.chooseRound(0))")
check('0e a later round mixes in up to 3 earlier words and never the same word twice',
      "(r => r.length === 10 && r.filter(q => q.si < 5).length === 3 && new Set(r.map(q => q.word)).size === 10)(window.__sounds.chooseRound(5))")

# ---------------------------------------------------------------- the menu row
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 the «Ігри» section has a «Звуки й букви» row with a description, an icon and no emoji',
      """(b => !!b && b.querySelector('.mr-title').textContent === 'Звуки й букви' && b.querySelector('.mr-desc').textContent.length > 10
         && !/\\p{Extended_Pictographic}/u.test(b.textContent) && !!b.querySelector('svg.mi use[href="#i-speak"]'))(document.getElementById('btn-game-sounds'))""")
check('1b every text of the game exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['gSounds','gSoundsDesc','glStages','glStage','glLearn','glStart','glPick','glPassed','glAllPassed','glNotYet','glNextStage','glLocked','glDone'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")
c.js("typeof closeFullMenu === 'function' && closeFullMenu(); 1")

# ---------------------------------------------------------------- the first stage
open_game()
check('2 a new player starts on the first stage\'s letters: ou and u, each with an example word', f"{V}.screen === 'intro' && {V}.stage === 0 && [...document.querySelectorAll('.gl-unit')].map(b => b.dataset.gap).join() === 'ou,u'")
c.js("document.querySelector('.gl-unit').click(); 1")
check('2b a tap on an example says the word in French', "window.__said.length === 1 && window.__said[0][1] === 'fr' && window.__said[0][0].includes('ou')")
c.js("document.querySelector('.gl-start').click(); 1")
check('3 «Почати»: the word is said, shown with a gap, its Ukrainian meaning under it, and the letters as buttons',
      f"""(q => {V}.screen === 'round' && q && window.__said.at(-1)[0] === q.word && document.querySelector('.gl-gap').textContent === '?'
         && document.querySelector('.gl-word').textContent.replace('?', q.gap) === q.word && document.querySelector('.gs-tr').textContent.length > 1
         && [...document.querySelectorAll('.gl-opt')].map(b => b.dataset.v).sort().join() === 'o,ou,u')({CUR})""")
q = answer(right=False)
check('4 a wrong answer: the right letters in the gap, red/green buttons, the word said again, «Далі» waits, the word comes back at the end',
      f"""(v => document.querySelector('.gl-gap').textContent === {json.dumps(q['gap'])} && !!document.querySelector('.gl-opt.is-wrong')
         && document.querySelector('.gl-opt.is-right').dataset.v === {json.dumps(q['gap'])} && !document.querySelector('.gw-next').hidden
         && v.queue.length === 11 && v.queue[10].word === {json.dumps(q['word'])} && window.__said.at(-1)[0] === {json.dumps(q['word'])})({V})""")
c.js("document.querySelector('.gw-next').click(); 1")
check('4b «Далі» goes to the next word', f"{V}.i === 1")
answer(right=True)
check('5 a right answer: «Правильно!» and the next word comes by itself', f"{V}.i === 2", timeout=3)
check('5b the options and the word fit the phone screen', "[...document.querySelectorAll('.gl-opt, .gs-say, .gl-word')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })")
c.js("closeReaderGame(); 1"); time.sleep(0.3)

# ---------------------------------------------------------------- not passed, then passed
open_game(); c.js("document.querySelector('.gl-start').click(); 1"); c.wait(f"{V}.screen === 'round'", timeout=5)
play_round(wrong=3)
check('6 7 of 10: not passed, it says 8 of 10 are needed, the next stage stays closed',
      f"{V}.screen === 'end' && {V}.right === 7 && !{V}.pass && document.querySelector('.gs-end-work').textContent.includes('8') && window.__sounds.progress().passed === 0", timeout=3)
c.js("document.querySelector('.gl-end .gp-again').click(); 1")
check('6b «Ще раунд» starts the same stage again', f"{V}.screen === 'round' && {V}.stage === 0", timeout=3)
play_round(wrong=2)
check('7 8 of 10: the stage is passed and kept on the device', f"{V}.screen === 'end' && {V}.pass && window.__sounds.progress().passed === 1 && JSON.parse(localStorage.getItem('reader_game_sounds')).passed === 1", timeout=3)
c.js("document.querySelector('.gl-next-stage').click(); 1")
check('8 «Наступний етап» opens stage 2: o, au, eau', f"{V}.screen === 'intro' && {V}.stage === 1 && [...document.querySelectorAll('.gl-unit')].map(b => b.dataset.gap).join() === 'o,au,eau'")
c.js("document.querySelector('.gl-back').click(); 1")
check('9 the stages list: stage 1 done, stage 2 open, the rest closed', """(b => b.length === 10 && b[0].classList.contains('is-done') && !b[1].disabled && b[1].classList.contains('is-now') && b.slice(2).every(x => x.disabled))([...document.querySelectorAll('.gl-stage')])""")
c.js("closeReaderGame(); 1"); time.sleep(0.3)
open_game()
check('9b coming back opens the next stage to learn', f"{V}.screen === 'intro' && {V}.stage === 1")
c.js("document.querySelector('.gl-start').click(); 1")
check('9c stage 2 mixes in 3 words of stage 1', f"(v => v.screen === 'round' && v.queue.filter(q => q.si === 0).length === 3)({V})", timeout=3)

# ---------------------------------------------------------------- the hats stage, French, closing
c.js("localStorage.setItem('reader_game_sounds', JSON.stringify({ passed: 8 })); closeReaderGame(); 1"); time.sleep(0.3)
open_game(); c.js("document.querySelector('.gl-start').click(); 1"); c.wait(f"{V}.screen === 'round'", timeout=5)
check('10 the stage of letters with a hat offers each its own family: ô with o and au, û with u and ù; the buttons follow it',
      f"""(S => S.offerFor(8, 'ô').sort().join() === 'au,o,ô' && S.offerFor(8, 'û').sort().join() === 'u,ù,û' && S.offerFor(8, 'î').length === 3
         && (q => document.querySelectorAll('.gl-opt').length === S.offerFor(q.si, q.gap).length)({CUR}))(window.__sounds)""")
c.js("closeReaderGame(); state.targetLang = 'fr'; 1"); time.sleep(0.3)
open_game(); c.js("document.querySelector('.gl-start').click(); 1"); c.wait(f"{V}.screen === 'round'", timeout=5)
check('10b a French-speaking reader sees no translation', "document.querySelector('.gs-tr').hidden")
c.call('Input.dispatchKeyEvent', type='keyDown', key='Escape', code='Escape', windowsVirtualKeyCode=27)
c.call('Input.dispatchKeyEvent', type='keyUp', key='Escape', code='Escape', windowsVirtualKeyCode=27)
check('11 Escape closes the game and stops it', f"!document.getElementById('games-dialog').open && {V} === null", timeout=2)
check('12 no network request and no console error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
