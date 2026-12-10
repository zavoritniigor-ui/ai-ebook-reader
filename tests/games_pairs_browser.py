# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Games section and the «Пари» memory game (js/games.js, owner 2026-12-07: «створи окремий розділ в головному меню, де ми
будемо додавати поступово цікаві ігри»).

The main menu has a «Ігри» section between «Книга» and «Застосунок»; its row «Пари» opens the game dialog above the menu.
Two modes, French and English words (owner, 2026-12-07), at least 8 pairs (8/10/12); a French / English card says its
word aloud when it turns up (🔊 switch). Without saved translations the game uses the starter words and says so. With the reader's own saved word translations
(IndexedDB «reader-translations», the same records js/translation.js writes) of the words in the reading statistics tapped one
at a time (js/learning-stats.js, source word_tap) — the pairs are those words in the current
translation language; phrases, other target languages and long answers are left out. Cards start face down; a word and its
own translation stay open, a wrong pair turns back; all pairs found: the result with moves and time, «Play again» deals
again; the pair count and the language are kept. Escape and Android Back close only the game. No network request, no console error.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__games"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
P = "window.__games.pairs()"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def boot():
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; applyI18n(); 1")


def open_game():
    c.js("openFullMenu(); 1"); time.sleep(0.3)
    c.js("document.getElementById('btn-game-pairs').click(); 1")
    c.wait("!!window.__games.pairs() && window.__games.pairs().cards.length > 0", timeout=10)


def solve(wrong_first=False):
    """Plays the whole game through the cards themselves (clicks)."""
    cards = c.js(P)['cards']
    if wrong_first:
        a = 0; b = next(i for i, x in enumerate(cards) if x['pair'] != cards[0]['pair'])
        c.js(f"document.querySelectorAll('.gp-card')[{a}].click(); document.querySelectorAll('.gp-card')[{b}].click(); 1")
    for pair in sorted({x['pair'] for x in cards}):
        i, j = [k for k, x in enumerate(cards) if x['pair'] == pair]
        c.js(f"document.querySelectorAll('.gp-card')[{i}].click(); document.querySelectorAll('.gp-card')[{j}].click(); 1")


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); indexedDB.deleteDatabase('reader-translations'); 1")
time.sleep(0.5)
boot()

c.js("window.__fetches = 0; window.__said = []; window.speakInLang = (text, lang) => { window.__said.push([text, lang]); }; 1")
# ---------------------------------------------------------------- the menu section
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 the main menu has a «Ігри» section between «Книга» and «Застосунок»',
      "JSON.stringify([...document.querySelectorAll('#menu-main .menu-section-title')].map(h => h.textContent)) === JSON.stringify(['Книга','Ігри','Застосунок']) || JSON.stringify([...document.querySelectorAll('#menu-main .menu-section-title')].map(h => h.textContent))")
check('1b ... with one row per registered game: «Пари», a title and a description, no emoji, an icon and a chevron',
      """(() => { const r = document.querySelectorAll('#menu-games .menu-row'); const b = document.getElementById('btn-game-pairs');
         return r.length === window.__games.list().length && b.querySelector('.mr-title').textContent === 'Пари' && b.querySelector('.mr-desc').textContent.length > 10
           && !/\\p{Extended_Pictographic}/u.test(b.textContent) && !!b.querySelector('svg.mi use[href="#i-cards"]') && !!b.querySelector('.mi-chev'); })()""")
check('1c the row follows the menu language', "(() => { state.uiLang = 'en'; applyI18n(); const ok = document.querySelector('#btn-game-pairs .mr-title').textContent === 'Pairs' && document.getElementById('ms-games').textContent === 'Games'; state.uiLang = 'uk'; applyI18n(); return ok && document.querySelector('#btn-game-pairs .mr-title').textContent === 'Пари'; })()")
check('1d every games text exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['mSecGames','gPairs','gPairsDesc','gpMoves','gpTime','gpPairs','gpOwn','gpStarter','gpWin','gpBest','gpAgain','gpMatch','gpCard','gpLang','gpFrench','gpEnglish','gpSound','gpTopUp'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")

# ---------------------------------------------------------------- starter words
c.js("document.getElementById('btn-game-pairs').click(); 1")
c.wait("!!window.__games.pairs() && window.__games.pairs().cards.length > 0", timeout=10)
check('2 the game opens in a dialog above the menu, titled «Пари»', """(() => { const d = document.getElementById('games-dialog'); const r = d.getBoundingClientRect();
     const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return d.open && d.contains(hit) && d.querySelector('.gm-title').textContent === 'Пари' && isFullMenuOpen(); })()""")
check('2b no saved translations: the starter words, and the game says so; at least 8 pairs (only 8, 10, 12 offered), French by default',
      f"(p => p.own === 0 && p.size === 8 && p.cards.length === 16 && p.lang === 'fr')({P}) && document.querySelector('.gp-source').textContent === t('gpStarter') && [...document.querySelectorAll('.gp-size')].map(b => b.dataset.n).join() === '8,10,12'")
check('2b2 two language modes: French and English', "[...document.querySelectorAll('.gp-lang')].map(b => b.textContent + ':' + b.getAttribute('aria-checked')).join() === 'Французька:true,Англійська:false'")
check('2c all cards face down, each word once with its translation', f"""(p => p.cards.every(x => !x.up && !x.done) && [...Array(p.size).keys()].every(i => p.cards.filter(x => x.pair === i).map(x => x.kind).sort().join() === 'tr,word'))({P})""")
check('2c2 every place on the table has its own coloured back with a sign: no two places alike, neighbours never share a colour or a sign',
      f"""(p => {{ const b = p.cards.map(x => x.back); const signs = [...document.querySelectorAll('.gp-back')].map(e => e.dataset.sign);
          return b.every(Boolean) && signs.every(Boolean) && new Set(b).size >= 6 && new Set(b.map((c, i) => c + signs[i])).size === b.length
          && b.every((c, i) => (i % 4 === 3 || (c !== b[i + 1] && signs[i] !== signs[i + 1])) && (i + 4 >= b.length || (c !== b[i + 4] && signs[i] !== signs[i + 4]))) || JSON.stringify([b, signs]); }})({P})""")
check('2d the cards fit the phone screen width in 4 columns, each at least 64 px tall',
      "(() => { const cs = [...document.querySelectorAll('.gp-card')].map(e => e.getBoundingClientRect()); return cs.every(r => r.left >= 0 && r.right <= innerWidth && r.height >= 64) && new Set(cs.map(r => Math.round(r.left))).size === 4; })()")

# ---------------------------------------------------------------- play
cards = c.js(P)['cards']
w = next(i for i, x in enumerate(cards) if x['kind'] == 'word'); tr = next(i for i, x in enumerate(cards) if x['kind'] == 'tr' and x['pair'] != cards[w]['pair'])
c.js(f"window.__said = []; document.querySelectorAll('.gp-card')[{w}].click(); 1")
check('2e a French card says its word aloud in French when it turns up', f"JSON.stringify(window.__said) === JSON.stringify([[{P}.cards[{w}].text, 'fr']])")
c.js(f"document.querySelectorAll('.gp-card')[{tr}].click(); 1")
check('2f a translation card says nothing', "window.__said.length === 1")
c.js("document.querySelector('.gp-sound').click(); 1")
check('2g the 🔊 switch turns the voice off, kept on this device', "document.querySelector('.gp-sound').getAttribute('aria-pressed') === 'false' && localStorage.getItem('reader_game_pairs_sound') === '0'")
c.js(f"document.querySelectorAll('.gp-card')[{w}].click(); 1")
check('2h ... then no word is said', "window.__said.length === 1")
c.js("document.querySelector('.gp-sound').click(); document.querySelector('.gp-again').click(); 1")
time.sleep(0.2)
cards = c.js(P)['cards']
b = next(i for i, x in enumerate(cards) if x['pair'] != cards[0]['pair'])
c.js(f"document.querySelectorAll('.gp-card')[0].click(); document.querySelectorAll('.gp-card')[{b}].click(); 1")
check('3 two cards of different pairs: both open, one move counted', f"(p => p.cards[0].up && p.cards[{b}].up && p.moves === 1 && p.matched === 0)({P}) && document.querySelector('.gp-moves').textContent === '1'")
check('3a ... marked as a wrong pair while they are open', f"(p => p.cards[0].miss && p.cards[{b}].miss)({P})")
time.sleep(1.5)
check('3b ... and they stay open (owner: they closed «тут же», too fast to read) until the next tap', f"(p => p.cards[0].up && p.cards[{b}].up && p.cards[0].miss && p.open.length === 2)({P})")
check('3c the open card shows its text to screen readers, a closed one does not', f"(p => {{ const e = document.querySelectorAll('.gp-card'); const k = p.cards.findIndex(x => !x.up); return e[0].getAttribute('aria-label') === p.cards[0].text && e[k].getAttribute('aria-label') !== p.cards[k].text; }})({P})")
x = next(i for i, y in enumerate(cards) if i not in (0, b) and y['pair'] != cards[0]['pair'])
c.js(f"document.querySelectorAll('.gp-card')[{x}].click(); 1")
check('3c2 the next tap: the wrong pair turns back, the mark gone, and the tapped card opens; no move counted yet', f"(p => !p.cards[0].up && !p.cards[{b}].up && !p.cards[0].miss && !p.cards[{b}].miss && p.cards[{x}].up && JSON.stringify(p.open) === '[{x}]' && p.moves === 1)({P})")
c.js(f"document.querySelectorAll('.gp-card')[0].click(); document.querySelectorAll('.gp-card')[0].click(); 1")
check('3d a tap on one of a wrong pair: the pair closes and that card opens again', f"(p => p.cards[0].up && !p.cards[{x}].up && JSON.stringify(p.open) === '[0]' && p.moves === 2)({P})")
c.js("window.__games.cfg.mismatchMs = 300; 1")
c.js(f"document.querySelectorAll('.gp-card')[{x}].click(); 1")
check('3e with cfg.mismatchMs > 0 a wrong pair turns back by itself', f"(p => !p.cards[0].up && !p.cards[{x}].up && p.open.length === 0 && p.moves === 3)({P})", timeout=3)
c.js("window.__games.cfg.mismatchMs = 0; 1")
mate = next(i for i, y in enumerate(cards) if i != 0 and y['pair'] == cards[0]['pair'])
c.js(f"document.querySelectorAll('.gp-card')[0].click(); document.querySelectorAll('.gp-card')[{mate}].click(); 1")
check('4 a word and its own translation stay open as a found pair', f"(p => p.cards[0].done && p.cards[{mate}].done && p.matched === 1)({P})")
time.sleep(1.2)
check('4a the progress bar shows one pair found', f"(p => Math.abs(parseFloat(document.querySelector('.gp-progress-bar').style.width) - 100 / p.size) < 0.01)({P})")
check('4b the found pair stays open on the table, both cards in one colour with the number 1 (owner: «позначали, що вони з однієї пари»)',
      f"""(p => p.cards[0].up && p.cards[{mate}].up && p.cards[0].mark === '1' && p.cards[{mate}].mark === '1' && p.cards[0].pairColor && p.cards[0].pairColor === p.cards[{mate}].pairColor
          && p.cards.filter(x => x.mark).length === 2
          && (e => getComputedStyle(e).opacity === '1' && getComputedStyle(e, '::after').content === '"1"')(document.querySelectorAll('.gp-card')[0]))({P})""")
check('4c a tap on a found card opens nothing and counts no move', f"(() => {{ document.querySelectorAll('.gp-card')[0].click(); const p = {P}; return p.open.length === 0 && p.moves === 4 && p.cards[0].up; }})()")
solve()
check('5 all pairs found: the result shows moves and time, and «Play again»', f"(p => p.ended && p.matched === p.size)({P}) && !document.querySelector('.gp-win').hidden && /\\d+:\\d\\d/.test(document.querySelector('.gp-win-line').textContent)", timeout=3)
check('5a every card is still open at the end, each pair with its own number', f"(p => p.cards.every(x => x.up && x.done) && new Set(p.cards.map(x => x.mark)).size === p.size)({P})")
check('5c the result lists every pair: number, word and translation, in the order found', f"""(p => {{ const li = [...document.querySelectorAll('.gp-list > li')];
          return li.length === p.size && li.every((e, k) => {{ const n = e.querySelector('.gp-list-n').textContent, w = e.querySelector('.gp-list-w').textContent, t = e.querySelector('.gp-list-t').textContent;
            const word = p.cards.find(x => x.kind === 'word' && x.mark === n), tr = p.cards.find(x => x.kind === 'tr' && x.mark === n);
            return n === String(k + 1) && word && tr && word.text === w && tr.text === t; }}) && document.querySelector('.gp-list-title').textContent.length > 0; }})({P})""")
c.js("window.__said = []; document.querySelector('.gp-list-w').click(); 1")
check('5d a word in the list says itself aloud', "window.__said.length === 1 && window.__said[0][1] === 'fr'")
check('5b the best result is kept per language and pair count', "(b => b && b['fr:8'] && b['fr:8'].moves >= 8)(JSON.parse(localStorage.getItem('reader_game_pairs_best')))")
c.js("document.querySelector('.gp-again').click(); 1")
check('6 «Play again» deals a new face-down table', f"(p => !p.ended && p.moves === 0 && p.cards.every(x => !x.up))({P}) && document.querySelector('.gp-win').hidden")
c.js("document.querySelector('.gp-size[data-n=\"12\"]').click(); 1")
check('7 the pair count: 12 pairs = 24 cards, kept on this device', f"(p => p.size === 12 && p.cards.length === 24)({P}) && localStorage.getItem('reader_game_pairs_size') === '12' && document.querySelector('.gp-size[data-n=\"12\"]').getAttribute('aria-checked') === 'true'")
check('7b 24 cards still fit the phone screen: inside the width, at least 52 px tall', "[...document.querySelectorAll('.gp-card')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 52; })")
check('7b2 every word fits inside its card frame on a phone (no word cut in the middle)', "(() => { const bad = []; document.querySelectorAll('.gp-card').forEach(card => { const f = card.querySelector('.gp-front'), x = f.querySelector('.gp-txt');\n           const cs = getComputedStyle(f), w = f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);\n           if (!x || x.offsetWidth > w + 0.5 || x.offsetHeight > h + 0.5 || parseFloat(getComputedStyle(x).fontSize) < 9) bad.push(x ? x.textContent + ':' + x.offsetWidth + '/' + w : 'no text'); }); return bad.length === 0 || bad.join(); })()")
c.js("document.querySelector('.gp-lang[data-lang=\"en\"]').click(); 1")
check('7c English mode: English words with their translations, kept on this device', f"(p => p && p.lang === 'en' && p.size === 12 && p.cards.filter(x => x.kind === 'word').every(x => /^[a-z]+$/.test(x.text)))({P}) && localStorage.getItem('reader_game_pairs_lang') === 'en'", timeout=5)
c.js("window.__said = []; (i => document.querySelectorAll('.gp-card')[i].click())(window.__games.pairs().cards.findIndex(x => x.kind === 'word')); 1")
check('7d ... and an English card is said in English', "window.__said.length === 1 && window.__said[0][1] === 'en'")
c.js("document.querySelector('.gp-lang[data-lang=\"fr\"]').click(); 1")
check('7e back to French', f"(p => p && p.lang === 'fr')({P})", timeout=5)

# ---------------------------------------------------------------- closing
c.call('Input.dispatchKeyEvent', type='keyDown', key='Escape', code='Escape', windowsVirtualKeyCode=27)
c.call('Input.dispatchKeyEvent', type='keyUp', key='Escape', code='Escape', windowsVirtualKeyCode=27)
check('8 Escape closes the game, the menu stays open; the game stops', "!document.getElementById('games-dialog').open && isFullMenuOpen() && window.__games.pairs() === null", timeout=2)
open_game()
check('8b the game is the top layer for Android Back', "topOpenOverlay() === 'games'")
c.js("closeTopOverlay('games'); 1")
check('8c ... and Back closes it', "!document.getElementById('games-dialog').open", timeout=2)

# ---------------------------------------------------------------- the reader's own words
OWN = [("fr>uk|maison@la maison est belle", {"translation": "будинок", "html": "будинок <span class=\"tt-note\">⚡</span>"}),
       ("fr>uk|chien@le chien dort", "собака <span class=\"tt-note\">G</span><div class=\"tt-extra\"><div class=\"tt-sense\">пес, псина</div></div>"),
       ("fr>uk|lune@la lune brille", {"translation": "місяць", "html": "місяць"}),
       ("fr>uk|pomme@une pomme rouge", {"translation": "яблуко (фрукт)", "html": "яблуко"}),
       ("fr>uk|voiture@sa voiture", {"translation": "автомобіль", "html": "автомобіль"}),
       ("fr>uk|a@il a faim", {"translation": "має", "html": "має"}),                                        # a lone letter
       ("fr>uk|extraordinaire@un jour extraordinaire", {"translation": "надзвичайний", "html": "надзвичайний"}),
       ("fr>uk|malheureusement@malheureusement non", {"translation": "на жаль", "html": "на жаль"}),
       ("fr>en|arbre@un arbre", {"translation": "tree", "html": "tree"}),                                   # another target language
       ("complete-v2|fr>uk|il fait beau@il fait beau", {"translation": "гарна погода", "html": "гарна погода"}),  # a phrase
       ("fr>uk|long@un long mot", {"translation": "дуже довгий опис того що це слово означає в реченні", "html": "x"}),  # too long
       ("fr>uk|jardin@le jardin", {"translation": "сад", "html": "сад"}),                                   # translated, not in the statistics
       ("fr>uk|bonheur@le bonheur", {"translation": "щастя", "html": "щастя"})]                             # only inside a phrase translation
# The reading statistics (js/learning-stats.js) of two books: the words tapped one at a time ('word_tap') are the game's words.
TAP = lambda w, at, src='word_tap': {"word": w, "normalized": w, "lang": "fr", "cefr": "unknown", "sources": [src], "at": at}
STATS = {"reader_learning_stats_v1:book-a": {"version": 1, "scopes": {"pdf:0": {"p0:maison": TAP("maison", 10), "p0:chien": TAP("chien", 11), "p0:lune": TAP("lune", 12),
             "p0:a": TAP("a", 13), "p0:long": TAP("long", 14), "p0:bonheur": TAP("bonheur", 15, "phrase_translation"),
             "p0:dans": TAP("dans", 16, "sentence_translation"), "p0:chemin": TAP("chemin", 17, "sentence_translation"),
             "p0:quelque": TAP("quelque", 18, "sentence_translation"), "p0:inconnu": TAP("inconnu", 19, "sentence_translation")}}},
         "reader_learning_stats_v1:book-b": {"version": 1, "scopes": {"epub:3": {"e3:pomme": TAP("pomme", 20), "e3:voiture": TAP("voiture", 21), "e3:arbre": TAP("arbre", 22)},
             "epub:4": {"e4:extraordinaire": TAP("extraordinaire", 23), "e4:malheureusement": TAP("malheureusement", 24)}}}}
c.js("(s => { Object.keys(localStorage).filter(k => k.startsWith('reader_learning_stats_v1:')).forEach(k => localStorage.removeItem(k)); for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); return 1; })(%s)" % json.dumps(STATS))
# The offline dictionary (js/offline-dict.js) as if installed: «chemin» is a noun, «quelque» a determiner, «inconnu» unknown.
c.js("""window.offlineDictLoad = async () => ({ fake: 1 });
    window.offlineDictLookup = (d, w) => ({ chemin: [{ pos: 'N', meanings: [{ uk: 'шлях|дорога' }] }], quelque: [{ pos: 'DET', meanings: [{ uk: 'якийсь' }] }] })[w] || []; 1""")
# Only these saved translations: in CI the browser profile is shared by the suites of a shard, and an earlier suite
# may leave its own translations (and statistics) behind, which would then become pairs (CI shard 1, 9e).
c.js("window.__cleared = 0; state.translationCache = {}; (() => { const r = indexedDB.deleteDatabase('reader-translations'); r.onsuccess = r.onerror = r.onblocked = () => { window.__cleared = 1; }; })(); 1")
c.wait("window.__cleared === 1", timeout=10)
c.js("""window.__seeded = 0; (() => { const req = indexedDB.open('reader-translations', 1);
    req.onupgradeneeded = () => { const st = req.result.createObjectStore('tr', { keyPath: 'k' }); st.createIndex('at', 'at'); };
    req.onsuccess = () => { const db = req.result, tx = db.transaction('tr', 'readwrite'), st = tx.objectStore('tr');
        %s.forEach(([k, v], i) => st.put({ k, v, q: 'ai', at: 1000 + i })); tx.oncomplete = () => { db.close(); window.__seeded = 1; }; }; })(); 1""" % json.dumps(OWN))
c.wait("window.__seeded === 1", timeout=10)
c.js("state.targetLang = 'uk'; 1")
open_game()
check('9 own words: the 7 single looked-up words, then 2 words of translated sentences (one with a saved translation, one from the offline dictionary)',
      f"""(p => {{ const pairs = p.cards.filter(x => x.kind === 'word').map(x => x.text + '=' + p.cards.find(y => y.pair === x.pair && y.kind === 'tr').text);
          return p.own === 9 && ['bonheur=щастя','chemin=шлях','chien=собака','lune=місяць','maison=будинок','pomme=яблуко','voiture=автомобіль','extraordinaire=надзвичайний','malheureusement=на жаль'].every(x => pairs.includes(x)) || JSON.stringify(pairs); }})({P})""")
check('9a other target languages, phrases, lone letters and long answers are left out; the 3 missing pairs come from the starter words without repeating a word or a translation',
      f"(p => p.size === 12 && !p.cards.some(x => ['tree', 'il fait beau', 'гарна погода', 'long', 'a', 'має'].includes(x.text)) && new Set(p.cards.map(x => x.text.toLowerCase())).size === 24)({P})")
# «jardin» is also one of the starter words (js/games.js) that randomly fill the 3 missing pairs, so the table may show it
# from there: that it is NOT taken from the saved translations is checked by 9f's exact readerGameWords() list.
check('9e a function word (dans, quelque) and a sentence word without any translation (inconnu) stay out',
      f"(p => !p.cards.some(x => ['dans', 'quelque', 'якийсь', 'inconnu'].includes(x.text)))({P})")
c.js("window.__rgw = null; readerGameWords('fr').then(l => { window.__rgw = l.map(x => x.word + ':' + x.from).join(','); }); 1")
check('9f readerGameWords() gives other games the same list: single words first (latest first), then sentence words', "window.__rgw === 'malheureusement:word,extraordinaire:word,voiture:word,pomme:word,lune:word,chien:word,maison:word,chemin:sentence,bonheur:sentence' || window.__rgw", timeout=5)
check('9c long words (extraordinaire, malheureusement) fit inside their frames too', "(() => { const bad = []; document.querySelectorAll('.gp-card').forEach(card => { const f = card.querySelector('.gp-front'), x = f.querySelector('.gp-txt');\n           const cs = getComputedStyle(f), w = f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);\n           if (!x || x.offsetWidth > w + 0.5 || x.offsetHeight > h + 0.5 || parseFloat(getComputedStyle(x).fontSize) < 9) bad.push(x ? x.textContent + ':' + x.offsetWidth + '/' + w : 'no text'); }); return bad.length === 0 || bad.join(); })()")
c.call('Emulation.setDeviceMetricsOverride', width=320, height=640, deviceScaleFactor=1, mobile=True); time.sleep(0.5)
check('9d ... on a small 320 px phone as well', "(() => { const bad = []; document.querySelectorAll('.gp-card').forEach(card => { const f = card.querySelector('.gp-front'), x = f.querySelector('.gp-txt');\n           const cs = getComputedStyle(f), w = f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);\n           if (!x || x.offsetWidth > w + 0.5 || x.offsetHeight > h + 0.5 || parseFloat(getComputedStyle(x).fontSize) < 9) bad.push(x ? x.textContent + ':' + x.offsetWidth + '/' + w : 'no text'); }); return bad.length === 0 || bad.join(); })()")
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True); time.sleep(0.3)
check('9b the game says how many words are single looked-up ones, how many come from sentences, and that the rest are starter words', "document.querySelector('.gp-source').textContent === t('gpOwn') + ': 7 · ' + t('gpFromSentences') + ': 2 · ' + t('gpTopUp')")
solve(wrong_first=True)
check('10 an own-words game keeps its best result', f"(p => p.ended)({P}) && (b => b && b['fr:12'] && b['fr:12'].moves === 13)(JSON.parse(localStorage.getItem('reader_game_pairs_best')))", timeout=3)
c.js("closeReaderGame(); 1")
check('11 no network request and no console error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
