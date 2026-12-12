# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Речення з книги» (js/game-sentences.js, owner 2026-12-12: step 2 of the product plan, exercises from the book in «Ігри»).

The sentences are those of «Мої слова» (each word keeps the book sentence it was translated in). «Пропущене слово»: the
sentence with the word blanked out, 4 options (or 3) from words of the same language, «Підказка» shows the translation, the
answer counts as practice of the word; a language with too few other words is left out of it. «Порядок слів»: the sentence
cut into shuffled tiles (at most 8 words around the word in a long one, «…» marks the cut), tap them in order, «Перевірити»,
a wrong order shows the right one. A round of at most 8; the end shows how many were right the first time. Mastered words
never come. After each answer the sentence is said in its language. No network request, no error, Escape closes.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__myWords && !!window.__sentences"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
W, S = "window.__myWords", "window.__sentences"


def pause(s): time.sleep(s)


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def run(expression, timeout=10):
    """Runs an async expression and waits for it."""
    c.js("window.__done = 0; window.__out = null; Promise.resolve(%s).then(v => { window.__out = v; window.__done = 1; }, e => { window.__out = String(e); window.__done = 2; }); 1" % expression)
    c.wait("window.__done !== 0", timeout=timeout)
    return c.js("window.__out")


# ---------------------------------------------------------------- a clean start
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("""localStorage.clear(); localStorage.setItem('reader_onboarding_done', '1'); window.__del = 0;
    (() => { let n = 0; for (const db of ['reader-words', 'reader-translations']) { const r = indexedDB.deleteDatabase(db); r.onsuccess = r.onerror = r.onblocked = () => { if (++n === 2) window.__del = 1; }; } })(); 1""")
c.wait("window.__del === 1", timeout=10)
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
run(W + ".ready()")
c.js("""showUpdateBanner = () => {}; document.getElementById('sw-update-banner')?.remove(); state.uiLang = 'uk'; applyI18n();
    window.__said = []; speakInLang = (text, lang, side, offset, onEnd) => { window.__said.push([text, lang]); if (onEnd) setTimeout(onEnd, 0); }; 1""")

c.js("openFullMenu(); 1"); pause(0.3)
check('1 «Речення з книги» is a row of the «Ігри» section, with a title, a description, an icon, a chevron, no emoji',
      """(() => { const b = document.getElementById('btn-game-sentences'); return !!b && !!b.closest('#menu-games')
           && b.querySelector('.mr-title').textContent === 'Речення з книги' && b.querySelector('.mr-desc').textContent.length > 10
           && !!b.querySelector('svg.mi use[href="#i-struct"]') && !!b.querySelector('.mi-chev') && !/\\p{Extended_Pictographic}/u.test(b.textContent); })()""")
check('1b every text of the game exists in the 10 menu languages', """(() => { const keys = Object.keys(I18N).filter(k => /^gx[A-Z]/.test(k) || /^gSent/.test(k)), bad = [];
         for (const k of keys) for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k][l]) bad.push(k + ':' + l);
         return (bad.length === 0 && keys.length >= 16) || bad.join() || keys.length; })()""")
c.js("document.getElementById('btn-game-sentences').click(); 1")
check('2 with no sentence yet it says how to get them', "(() => { const d = document.getElementById('games-dialog'); const p = d.querySelector('.gx-none'); return d.open && d.dataset.game === 'sentences' && !!p && p.textContent.includes('Перекладайте'); })()", timeout=3)
c.js("closeReaderGame(); 1"); pause(0.2)

# ---------------------------------------------------------------- the reader's words with their sentences
WORDS = [
    ('river', 'річка', 'She sat on the bank of the river.'),
    ('weather', 'погода', 'The weather is beautiful today.'),
    ('company', 'компанія', 'He will run the company next year.'),
    ('garden', 'сад', 'Our garden is full of roses in June.'),
    ('bridge', 'міст', 'They crossed the old bridge at night.'),
    ('window', 'вікно', 'Please open the window, it is too warm in here and everyone is tired after the long and busy day.'),
]
for w, tr, s in WORDS:
    run(W + ".capture(%s)" % json.dumps({'word': w, 'src': 'en', 'tgt': 'uk', 'translation': tr, 'sentence': s, 'bookKey': 'b1', 'book': 'Little Book'}, ensure_ascii=False))
run(W + ".capture(%s)" % json.dumps({'word': 'eau', 'src': 'fr', 'tgt': 'uk', 'translation': 'вода', 'sentence': "Il boit l'eau froide du puits.", 'bookKey': 'b2', 'book': 'Livre'}, ensure_ascii=False))
run(W + ".capture(%s)" % json.dumps({'word': 'lune', 'src': 'fr', 'tgt': 'uk', 'translation': 'місяць', 'sentence': 'La lune brille sur la mer.', 'bookKey': 'b2', 'book': 'Livre'}, ensure_ascii=False))
mastered = run(W + ".capture(%s)" % json.dumps({'word': 'candle', 'src': 'en', 'tgt': 'uk', 'translation': 'свічка', 'sentence': 'She lit a candle in the dark room.', 'bookKey': 'b1'}, ensure_ascii=False))
run(W + ".setMastered(%s, true)" % json.dumps(mastered['id']))

check('3 the word is found in its sentence, also after an elided article (only «eau» of «l\'eau» is blanked)',
      """(() => { const s = "Il boit l'eau froide du puits.", a = %s.findWord(s, 'eau'), b = %s.findWord('The Weather is fine.', 'weather');
         return s.slice(a[0], a[1]) === 'eau' && 'The Weather is fine.'.slice(b[0], b[1]) === 'Weather'; })()""" % (S, S))
check('4 «Пропущене слово»: eight sentences (six English, two French), each blank is the word, 3–4 options of its language with it among them, no elided article offered, never the mastered word',
      """(() => { const it = %s.items('gap'); return it.length === 8 && it.filter(x => x.lang === 'fr').length === 2 && it.every(x => x.sentence.slice(x.at[0], x.at[1]) === x.answer
           && !x.options.some(o => /['’]/.test(o))
           && x.options.length >= 3 && x.options.length <= 4 && x.options.includes(x.answer) && new Set(x.options.map(o => o.toLowerCase())).size === x.options.length)
           && !it.some(x => /candle/.test(x.sentence)) || JSON.stringify(it); })()""" % S)
check('5 «Порядок слів»: all eight sentences (French too), a long one cut to 8 words around its word with the cut marked, never the mastered word',
      """(() => { const it = %s.items('order'), long = it.find(x => /window/.test(x.sentence));
         return it.length === 8 && !it.some(x => /candle/.test(x.sentence)) && it.every(x => x.tiles.length === x.toks.length && x.toks.length >= 3 && x.toks.length <= 10)
           && long.toks.length === 8 && long.toks.some(t => /window/.test(t)) && long.after === true && it.filter(x => x.lang === 'fr').length === 2 || JSON.stringify(it.map(x => x.toks)); })()""" % S)

# ---------------------------------------------------------------- the game screen
c.js("window.__gErrors = []; window.__fetches = 0; openReaderGame('sentences'); 1")
check('6 two exercises with their counts', """(() => { const b = [...document.querySelectorAll('#games-dialog .gx-mode')];
         return b.length === 2 && b[0].dataset.mode === 'gap' && b[0].textContent.includes('Пропущене слово') && b[0].textContent.includes('8')
           && b[1].dataset.mode === 'order' && b[1].textContent.includes('Порядок слів') && b[1].textContent.includes('8') && !b[0].disabled && !b[1].disabled; })()""", timeout=3)

# «Пропущене слово»
c.js("document.querySelector('#games-dialog .gx-mode[data-mode=\"gap\"]').click(); 1")
CUR = "(() => { const v = %s.view(); return v; })()" % S
check('7 a card: the question, the sentence with a blank instead of the word, 3–4 options, a hint', """(() => { const d = document.getElementById('games-dialog');
         const s = d.querySelector('.gx-sentence'), o = d.querySelectorAll('.gx-option'), blank = s && s.querySelector('.gx-blank');
         return !!s && !!blank && o.length >= 3 && d.querySelector('.gx-ask').textContent === 'Яке слово пропущене?' && %s.view().mode === 'gap' && %s.view().i === 0
           && !!d.querySelector('.gx-hint-btn') && d.querySelector('.gx-hint').hidden; })()""" % (S, S), timeout=3)
# which word is it: read the word from the list through the sentence on the card
c.js("window.__cur = %s.get(%s.view().cur); 1" % (W, S))
c.js("document.querySelector('#games-dialog .gx-hint-btn').click(); 1")
check('8 «Підказка» shows the word\'s translation', "(() => { const h = document.querySelector('#games-dialog .gx-hint'); return !h.hidden && h.textContent === window.__cur.tr; })()")
before = c.js("window.__cur.reviews || 0")
c.js("""(() => { const want = window.__cur.word.toLowerCase(); const o = [...document.querySelectorAll('#games-dialog .gx-option')].find(b => b.textContent.toLowerCase() !== want); o.click(); window.__wrong = o.textContent; })(); 1""")
check('9 a wrong pick: it turns red, the right word green and in the blank, «Правильне слово» says it, the sentence is said, the word counts as practised',
      """(() => { const d = document.getElementById('games-dialog'), o = [...d.querySelectorAll('.gx-option')];
         const wrong = o.find(b => b.textContent === window.__wrong), right = o.find(b => b.textContent.toLowerCase() === window.__cur.word.toLowerCase());
         const r = %s.get(window.__cur.id);
         return wrong.classList.contains('gx-option-wrong') && right.classList.contains('gx-option-right') && o.every(b => b.disabled)
           && d.querySelector('.gx-blank').classList.contains('gx-blank-wrong') && d.querySelector('.gx-blank').textContent.toLowerCase() === window.__cur.word.toLowerCase()
           && d.querySelector('.gx-result').textContent.includes('Правильне слово') && window.__said.some(s => s[0] === window.__cur.sentence && s[1] === window.__cur.lang)
           && r.reviews === %d + 1 && r.box === 1 && %s.view().first === 0; })()""" % (W, before, W, S), timeout=3)
c.js("document.querySelector('#games-dialog .gx-next').click(); 1")


def answer_gap_right():
    c.js("""(() => { const r = %s.get(%s.view().cur);
        [...document.querySelectorAll('#games-dialog .gx-option')].find(b => b.textContent.toLowerCase() === r.word.toLowerCase()).click(); })(); 1""" % (W, S))


answer_gap_right()
check('10 a right pick: green, «Правильно!», the blank filled, one right the first time', """(() => { const d = document.getElementById('games-dialog');
         return !!d.querySelector('.gx-option-right') && !d.querySelector('.gx-option-wrong') && d.querySelector('.gx-result').textContent === 'Правильно!'
           && d.querySelector('.gx-blank').classList.contains('gx-blank-right') && %s.view().first === 1 && %s.view().i === 1; })()""" % (S, S), timeout=3)
for k in range(6):
    c.js("document.querySelector('#games-dialog .gx-next').click(); 1"); pause(0.1)
    answer_gap_right(); pause(0.1)
c.js("document.querySelector('#games-dialog .gx-next').click(); 1")
check('11 the end of the round: 7 of 8 right the first time, another round or back to the exercises', """(() => { const d = document.getElementById('games-dialog');
         return d.querySelector('.gx-end-title').textContent === 'Раунд завершено' && d.querySelector('.gx-end-line').textContent === 'Правильно з першого разу: 7 з 8'
           && !!d.querySelector('.gx-again') && !!d.querySelector('.gx-back') && %s.view().done; })()""" % S, timeout=3)

# «Порядок слів»
c.js("document.querySelector('#games-dialog .gx-back').click(); 1")
check('12 back to the two exercises', "document.querySelectorAll('#games-dialog .gx-mode').length === 2", timeout=3)
c.js("document.querySelector('#games-dialog .gx-mode[data-mode=\"order\"]').click(); 1")
check('13 a card: an empty answer line, all the tiles below, «Перевірити» waits for every tile', """(() => { const d = document.getElementById('games-dialog');
         return d.querySelector('.gx-ask').textContent === 'Складіть речення з книги' && d.querySelectorAll('.gx-line .gx-tile').length === 0
           && d.querySelectorAll('.gx-bank .gx-tile').length >= 3 && d.querySelector('.gx-check').disabled; })()""", timeout=3)
ITEM = """(() => { const bank = [...document.querySelectorAll('#games-dialog .gx-bank .gx-tile')].map(b => b.textContent).sort().join('|');
    return %s.items('order').find(x => x.toks.slice().sort().join('|') === bank); })()""" % S
c.js("window.__it = %s; 1" % ITEM)
c.js("""(() => { const it = window.__it; const first = [...document.querySelectorAll('#games-dialog .gx-bank .gx-tile')].find(b => b.textContent === it.toks[1]); first.click(); })(); 1""")
check('14 a tapped tile moves to the line; a tapped placed tile goes back', """(() => { const d = document.getElementById('games-dialog');
         const ok1 = d.querySelectorAll('.gx-line .gx-tile').length === 1; d.querySelector('.gx-line .gx-tile').click();
         return ok1 && d.querySelectorAll('.gx-line .gx-tile').length === 0 && d.querySelectorAll('.gx-bank .gx-tile').length === window.__it.toks.length; })()""")
c.js("""(() => { for (const w of window.__it.toks) { const b = [...document.querySelectorAll('#games-dialog .gx-bank .gx-tile')].find(x => x.textContent === w); b.click(); } })(); 1""")
check('15 every tile placed in order: «Перевірити» works, all green, «Правильно!», the sentence is said', """(() => { const d = document.getElementById('games-dialog');
         const ok0 = !d.querySelector('.gx-check').disabled; d.querySelector('.gx-check').click();
         const t = [...d.querySelectorAll('.gx-line .gx-tile')];
         return ok0 && t.length === window.__it.toks.length && t.every(b => b.classList.contains('gx-tile-right') && b.disabled)
           && d.querySelector('.gx-result').textContent === 'Правильно!' && window.__said.some(s => s[0] === window.__it.sentence); })()""", timeout=3)
c.js("document.querySelector('#games-dialog .gx-next').click(); 1")
c.js("window.__it = %s; 1" % ITEM)
c.js("""(() => { for (const w of window.__it.toks.slice().reverse()) { const b = [...document.querySelectorAll('#games-dialog .gx-bank .gx-tile')].find(x => x.textContent === w); b.click(); } document.querySelector('#games-dialog .gx-check').click(); })(); 1""")
check('16 a wrong order: red tiles where it differs, «Правильний порядок» shows the sentence', """(() => { const d = document.getElementById('games-dialog'), it = window.__it;
         const res = d.querySelector('.gx-result').textContent;
         return !!d.querySelector('.gx-tile-wrong') && res.includes('Правильний порядок') && res.includes(it.toks.join(' ')) && %s.view().first === 1; })()""" % S, timeout=3)

# a phone: everything stays inside the card
c.js("document.querySelector('#games-dialog .gx-next').click(); 1")
c.call('Emulation.setDeviceMetricsOverride', width=360, height=740, deviceScaleFactor=2, mobile=True); pause(0.4)
check('17 on a phone the tiles and the line stay inside the card', """(() => { const card = document.querySelector('#games-dialog .gx-card').getBoundingClientRect();
         return [...document.querySelectorAll('#games-dialog .gx-tile, #games-dialog .gx-line, #games-dialog .gx-check')].every(e => { const r = e.getBoundingClientRect(); return r.left >= card.left - 0.5 && r.right <= card.right + 0.5; }); })()""")
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False); pause(0.2)

c.call('Input.dispatchKeyEvent', type='keyDown', key='Escape', code='Escape', windowsVirtualKeyCode=27)
c.call('Input.dispatchKeyEvent', type='keyUp', key='Escape', code='Escape', windowsVirtualKeyCode=27)
check('18 Escape closes the game', "!document.getElementById('games-dialog').open && window.__sentences.view() === null", timeout=3)
check('19 the game makes no network request and logs no error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
