# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Як пишеться» spelling game (js/game-spell.js, owner 2026-12-08: «гра для запам'ятовування написання слів, для написання
правильно звуків … як для англійської, так і для французької»), step 1 of the approved plan.

The «Ігри» menu has a «Як пишеться» row. A round is 10 words; each word is said aloud (speakInLang) and is either a
«choose» task (the right spelling among look-alikes that sound the same; never a real lexicon word) or dictation (typed;
accents only = «accent», half a mistake, letters marked orange; a wrong letter red). A wrong word comes back at the end of
the round; words keep a box on the device: box 0–1 = choose, from box 2 = dictation; mistakes come first in the next round.
Words: the reader's own looked-up words of that language (reader-translations), topped up with tricky starter words.
French and English modes. No network request, no console error.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__spell"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
R = "window.__spell.round()"
CUR = f"(r => r.queue[r.i])({R})"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def open_game():
    c.js("openFullMenu(); 1"); time.sleep(0.3)
    c.js("document.getElementById('btn-game-spell').click(); 1")
    c.wait("!!window.__spell.round() && window.__spell.round().i === 0", timeout=10)


def answer(right=True, typed=None):
    """Answers the current task through the page itself (a click on an option, or typing + «Перевірити»)."""
    q = c.js(CUR)
    if q['kind'] == 'choose':
        v = q['word'] if right else q['choices'][0]
        c.js("[...document.querySelectorAll('.gs-opt')].find(b => b.dataset.v === %s).click(); 1" % json.dumps(v))
    else:
        v = typed if typed is not None else (q['word'] if right else q['word'][:-1] + 'zz')
        c.js("(i => { i.value = %s; document.querySelector('.gs-check').click(); })(document.querySelector('.gs-input')); 1" % json.dumps(v))
    return q


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); indexedDB.deleteDatabase('reader-translations'); 1")
time.sleep(0.5)
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; applyI18n(); 1")
c.js("window.__fetches = 0; window.__said = []; window.speakInLang = (text, lang) => { window.__said.push([text, lang]); }; window.__spell.cfg.nextMs = 60; 1")

# ---------------------------------------------------------------- the look-alikes and the check (pure functions)
check('0 French look-alikes sound the same and are never the word or a real word',
      """(() => { const S = window.__spell, a = S.lookAlikes('bateau', 'fr'), b = S.lookAlikes('parler', 'fr'), c = S.lookAlikes('fenêtre', 'fr');
         return a.includes('batau') && a.includes('bato') && !a.includes('bateau') && b.includes('parlez') && c.includes('fenetre') && c.includes('fenaitre')
           && !a.concat(b, c).some(w => ['bateau','parler','fenêtre','parlé'].includes(w)) || JSON.stringify([a, b, c]); })()""")
check('0b French letter groups: eau, ai, on, ill, tion are one unit each',
      "JSON.stringify([window.__spell.units('bateau','fr'), window.__spell.units('maison','fr'), window.__spell.units('fille','fr'), window.__spell.units('question','fr')]) === JSON.stringify([['b','a','t','eau'],['m','ai','s','on'],['f','ill','e'],['qu','e','s','tion']])")
check('0c English look-alikes: phone → fone, friend → freind, laugh → laf',
      "window.__spell.lookAlikes('phone','en').includes('fone') && window.__spell.lookAlikes('friend','en').includes('freind') && window.__spell.lookAlikes('laugh','en').includes('laf')")
check('0d dictation check: same = right, accents only = accent, else wrong; the right word marked letter by letter',
      """(S => S.grade('Fenêtre ', 'fenêtre') === 'right' && S.grade('fenetre', 'fenêtre') === 'accent' && S.grade('fenaitre', 'fenêtre') === 'wrong'
         && S.marks('fenetre', 'fenêtre').map(x => x.m).join() === 'ok,ok,ok,accent,ok,ok,ok' && S.marks('batau', 'bateau').map(x => x.m).join() === 'ok,ok,ok,bad,ok,ok')(window.__spell)""")
check('0e words to spell: an elided l’ is dropped, a capital only at the start is lowered, names in capitals and compounds are skipped',
      "JSON.stringify([\"l'eau\", 'Bonjour', 'PARIS', 'arc-en-ciel', 'ça'].map(window.__spell.spellWord)) === JSON.stringify(['eau', 'bonjour', '', '', ''])")

# ---------------------------------------------------------------- the menu row
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 the «Ігри» section has a «Як пишеться» row with a description, an icon and no emoji',
      """(b => !!b && b.querySelector('.mr-title').textContent === 'Як пишеться' && b.querySelector('.mr-desc').textContent.length > 10
         && !/\\p{Extended_Pictographic}/u.test(b.textContent) && !!b.querySelector('svg.mi use[href="#i-pen"]'))(document.getElementById('btn-game-spell'))""")
check('1b every text of the game exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['gSpell','gSpellDesc','gsListen','gsChoose','gsType','gsCheck','gsNext','gsRight','gsAccent','gsWrong','gsYour','gsDone','gsScore','gsWork','gsAgain','gsWord','gsAnswer'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")
c.js("typeof closeFullMenu === 'function' && closeFullMenu(); 1")

# ---------------------------------------------------------------- a round of starter words
open_game()
check('2 a French round of 10 starter words; the game says they are starter words', f"(r => r.lang === 'fr' && r.words.length === 10 && r.own === 0)({R}) && document.querySelector('.gp-source').textContent === t('gpStarter')")
check('2b new words start as «choose»: the word and 2–3 look-alikes as buttons, said aloud in French',
      f"""(q => q.kind === 'choose' && q.choices.length >= 2 && document.querySelectorAll('.gs-opt').length === q.choices.length + 1
         && [...document.querySelectorAll('.gs-opt')].some(b => b.dataset.v === q.word) && window.__said.some(s => s[0] === q.word && s[1] === 'fr'))({CUR})""")
c.js("window.__said = []; document.querySelector('.gs-say').click(); 1")
check('2c «Послухати ще раз» says the word again', f"window.__said.length === 1 && window.__said[0][0] === {CUR}.word")
q = answer(right=False)
check('3 a wrong choice: crossed out in red, the right one green, «Правильно так», «Далі» waits; the word comes back at the end',
      f"""(r => document.querySelector('.gs-opt.is-wrong') && document.querySelector('.gs-opt.is-right').dataset.v === {json.dumps(q['word'])}
         && document.querySelector('.gs-result').classList.contains('is-wrong') && !document.querySelector('.gs-next').hidden
         && r.queue.length === 11 && r.queue[10].word === {json.dumps(q['word'])} && r.i === 0)({R})""")
c.js("document.querySelector('.gs-next').click(); 1")
check('3b «Далі» goes to the next word', f"{R}.i === 1")
answer(right=True)
check('4 a right choice: «Правильно!» and the next word comes by itself', f"{R}.i === 2", timeout=3)
boxes = c.js("JSON.parse(localStorage.getItem('reader_game_spell_boxes'))")
check('4b the boxes are kept: the wrong word back in box 0 with a mistake, the right one in box 1',
      "(b => b['fr:%s'].b === 0 && b['fr:%s'].w === 1 && Object.values(b).some(r => r.b === 1))(JSON.parse(localStorage.getItem('reader_game_spell_boxes')))" % (q['word'], q['word']))
for _ in range(30):
    r = c.js(R)
    if not r or c.js("!document.querySelector('.gs-end').hidden"):
        break
    answer(right=True)
    time.sleep(0.15)
    if not c.js("document.querySelector('.gs-next').hidden"):
        c.js("document.querySelector('.gs-next').click(); 1")
check('5 the round ends: 11 tasks (the wrong word once more), score 9 of 10 right the first time, the missed word in the list',
      f"!document.querySelector('.gs-end').hidden && {R}.queue.length === 11 && document.querySelector('.gs-end-line').textContent.endsWith('9 / 10') && document.querySelector('.gs-end-w').textContent === {json.dumps(q['word'])}", timeout=3)
c.js("window.__said = []; document.querySelector('.gs-end-w').click(); 1")
check('5b a tap on a missed word says it', f"window.__said.length === 1 && window.__said[0][0] === {json.dumps(q['word'])}")
c.js("document.querySelector('.gs-again').click(); 1")
check('6 «Ще раунд»: the missed word comes first in the next round', f"{R}.words.includes({json.dumps(q['word'])}) && {R}.i === 0", timeout=3)

# ---------------------------------------------------------------- dictation
c.js("""(() => { const b = {}; window.__spell.round().words.forEach(w => { b['fr:' + w] = { b: 2, n: 3, w: 0, t: 1 }; }); localStorage.setItem('reader_game_spell_boxes', JSON.stringify(b)); })();
        document.querySelector('.gs-end') && (document.querySelector('.gs-end').hidden = true); 1""")
c.js("closeReaderGame(); 1"); time.sleep(0.3)
open_game()
check('7 from box 2 a word is dictation: a text field in French, French accent keys', f"(q => q.kind === 'type')({CUR}) && document.querySelector('.gs-input').lang === 'fr' && document.querySelectorAll('.gs-key').length >= 10")
c.js("document.querySelector('.gs-input').value = 'a'; document.querySelector('.gs-input').setSelectionRange(1, 1); document.querySelector('.gs-key').click(); 1")
check('7b an accent key puts its letter at the cursor', "document.querySelector('.gs-input').value === 'aé'")
word = c.js(CUR)['word']
plain = c.js("(w => w.normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''))(%s)" % json.dumps(word))
if plain != word:
    answer(typed=plain)
    check('8 accents left out: «Майже», orange letters, the box stays', f"document.querySelector('.gs-result').classList.contains('is-accent') && !!document.querySelector('.gs-l.is-accent') && !document.querySelector('.gs-l.is-bad')")
else:
    answer(typed=word[:-1])
    check('8 a missing letter: red letter in the right spelling, «ви написали»', "!!document.querySelector('.gs-l.is-bad') && document.querySelector('.gs-yours').textContent.length > 3")
c.js("document.querySelector('.gs-next').click(); 1")
answer(right=False)
check('8b a wrong word: red letters and your answer under it', "!!document.querySelector('.gs-l.is-bad') && document.querySelector('.gs-yours').textContent.includes('zz')")
c.js("document.querySelector('.gs-next').click(); 1")
i = c.js(R)['i']
answer(right=True)
check('8c the right word typed: «Правильно!» and on to the next', f"{R}.i === {i + 1}", timeout=3)

# ---------------------------------------------------------------- English, and the reader's own words
c.js("document.querySelector('.gp-lang[data-lang=\"en\"]').click(); 1")
check('9 English mode: English words said in English, the choice kept', f"(r => r && r.lang === 'en' && r.words.every(w => /^[a-z]+$/.test(w)))({R}) && localStorage.getItem('reader_game_spell_lang') === 'en' && window.__said.at(-1)[1] === 'en'", timeout=5)
OWN = [("fr>uk|maison@la maison est belle", {"translation": "будинок", "html": "будинок"}),
       ("fr>uk|l'oiseau@l'oiseau chante", {"translation": "птах", "html": "птах"}),
       ("fr>uk|Château@Château de Versailles", {"translation": "замок", "html": "замок"}),
       ("fr>en|grenouille@une grenouille", {"translation": "frog", "html": "frog"}),
       ("fr>uk|a@il a faim", {"translation": "має", "html": "має"}),
       ("complete-v2|fr>uk|il fait beau@il fait beau", {"translation": "гарна погода", "html": "гарна погода"})]
c.js("""window.__seeded = 0; (() => { const req = indexedDB.open('reader-translations', 1);
    req.onupgradeneeded = () => { const st = req.result.createObjectStore('tr', { keyPath: 'k' }); st.createIndex('at', 'at'); };
    req.onsuccess = () => { const db = req.result, tx = db.transaction('tr', 'readwrite'), st = tx.objectStore('tr');
        %s.forEach(([k, v], i) => st.put({ k, v, q: 'ai', at: 1000 + i })); tx.oncomplete = () => { db.close(); window.__seeded = 1; }; }; })(); 1""" % json.dumps(OWN))
c.wait("window.__seeded === 1", timeout=10)
c.js("localStorage.removeItem('reader_game_spell_boxes'); state.targetLang = 'uk'; document.querySelector('.gp-lang[data-lang=\"fr\"]').click(); 1")
check('10 own words: the 4 looked-up French words (any translation language, l’ dropped) are in the round first; phrases and lone letters are not',
      f"(r => r && r.lang === 'fr' && r.own === 4 && ['maison','oiseau','château','grenouille'].every(w => r.words.includes(w)) && !r.words.some(w => ['a','il fait beau'].includes(w)) || JSON.stringify(r))({R})", timeout=5)
check('10b the game says how many words are the reader\'s', "document.querySelector('.gp-source').textContent === t('gpOwn') + ': 4 · ' + t('gpTopUp')")
check('10c a Ukrainian translation is shown as a hint for an own word', """(q => q.word !== 'maison' || document.querySelector('.gs-tr').textContent === 'будинок')(window.__spell.round().queue[window.__spell.round().i])""")
check('10d the options fit the phone screen', "[...document.querySelectorAll('.gs-opt, .gs-say')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; })")

# ---------------------------------------------------------------- closing
c.call('Input.dispatchKeyEvent', type='keyDown', key='Escape', code='Escape', windowsVirtualKeyCode=27)
c.call('Input.dispatchKeyEvent', type='keyUp', key='Escape', code='Escape', windowsVirtualKeyCode=27)
check('11 Escape closes the game and stops it', f"!document.getElementById('games-dialog').open && {R} === null", timeout=2)
check('12 no network request and no console error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
