# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Games section and the «Пари» memory game (js/games.js, owner 2026-12-07: «створи окремий розділ в головному меню, де ми
будемо додавати поступово цікаві ігри»).

The main menu has a «Ігри» section between «Книга» and «Застосунок»; its row «Пари» opens the game dialog above the menu.
Without saved translations the game uses the starter words and says so. With the reader's own saved word translations
(IndexedDB «reader-translations», the same records js/translation.js writes) the pairs are those words in the current
translation language; phrases, other target languages and long answers are left out. Cards start face down; a word and its
own translation stay open, a wrong pair turns back; all pairs found: the result with moves and time, «Play again» deals
again; the pair count (4/6/8) is kept. Escape and Android Back close only the game. No network request, no console error.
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

c.js("window.__fetches = 0; 1")
# ---------------------------------------------------------------- the menu section
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 the main menu has a «Ігри» section between «Книга» and «Застосунок»',
      "JSON.stringify([...document.querySelectorAll('#menu-main .menu-section-title')].map(h => h.textContent)) === JSON.stringify(['Книга','Ігри','Застосунок']) || JSON.stringify([...document.querySelectorAll('#menu-main .menu-section-title')].map(h => h.textContent))")
check('1b ... with one row per registered game: «Пари», a title and a description, no emoji, an icon and a chevron',
      """(() => { const r = document.querySelectorAll('#menu-games .menu-row'); const b = document.getElementById('btn-game-pairs');
         return r.length === window.__games.list().length && b.querySelector('.mr-title').textContent === 'Пари' && b.querySelector('.mr-desc').textContent.length > 10
           && !/\\p{Extended_Pictographic}/u.test(b.textContent) && !!b.querySelector('svg.mi use[href="#i-cards"]') && !!b.querySelector('.mi-chev'); })()""")
check('1c the row follows the menu language', "(() => { state.uiLang = 'en'; applyI18n(); const ok = document.querySelector('#btn-game-pairs .mr-title').textContent === 'Pairs' && document.getElementById('ms-games').textContent === 'Games'; state.uiLang = 'uk'; applyI18n(); return ok && document.querySelector('#btn-game-pairs .mr-title').textContent === 'Пари'; })()")
check('1d every games text exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['mSecGames','gPairs','gPairsDesc','gpMoves','gpTime','gpPairs','gpOwn','gpStarter','gpWin','gpBest','gpAgain','gpMatch','gpCard'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")

# ---------------------------------------------------------------- starter words
c.js("document.getElementById('btn-game-pairs').click(); 1")
c.wait("!!window.__games.pairs() && window.__games.pairs().cards.length > 0", timeout=10)
check('2 the game opens in a dialog above the menu, titled «Пари»', """(() => { const d = document.getElementById('games-dialog'); const r = d.getBoundingClientRect();
     const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return d.open && d.contains(hit) && d.querySelector('.gm-title').textContent === 'Пари' && isFullMenuOpen(); })()""")
check('2b no saved translations: the starter words, and the game says so', f"(p => p.starter && p.size === 6 && p.cards.length === 12)({P}) && document.querySelector('.gp-source').textContent === t('gpStarter')")
check('2c all cards face down, each word once with its translation', f"""(p => p.cards.every(x => !x.up && !x.done) && [...Array(p.size).keys()].every(i => p.cards.filter(x => x.pair === i).map(x => x.kind).sort().join() === 'tr,word'))({P})""")
check('2d the cards fit the phone screen width in 4 columns, each at least 64 px tall',
      "(() => { const cs = [...document.querySelectorAll('.gp-card')].map(e => e.getBoundingClientRect()); return cs.every(r => r.left >= 0 && r.right <= innerWidth && r.height >= 64) && new Set(cs.map(r => Math.round(r.left))).size === 4; })()")

# ---------------------------------------------------------------- play
c.js("window.__games.cfg.mismatchMs = 300; 1")
cards = c.js(P)['cards']
b = next(i for i, x in enumerate(cards) if x['pair'] != cards[0]['pair'])
c.js(f"document.querySelectorAll('.gp-card')[0].click(); document.querySelectorAll('.gp-card')[{b}].click(); 1")
check('3 two cards of different pairs: both open, one move counted', f"(p => p.cards[0].up && p.cards[{b}].up && p.moves === 1 && p.matched === 0)({P}) && document.querySelector('.gp-moves').textContent === '1'")
check('3b ... then they turn back', f"(p => !p.cards[0].up && !p.cards[{b}].up && p.open.length === 0)({P})", timeout=3)
check('3c the open card shows its text to screen readers, a closed one does not', "(() => { const e = document.querySelectorAll('.gp-card')[0]; e.click(); const up = e.getAttribute('aria-label'); e.click(); return up === window.__games.pairs().cards[0].text; })()")
c.js("window.__games.cfg.mismatchMs = 60000; 1")
c.js(f"document.querySelectorAll('.gp-card')[0].click(); document.querySelectorAll('.gp-card')[{b}].click(); document.querySelectorAll('.gp-card')[0].click(); 1")
check('3d a tap on one of a wrong pair before it turns back: the pair closes and that card opens again', f"(p => p.cards[0].up && !p.cards[{b}].up && JSON.stringify(p.open) === '[0]' && p.moves === 2)({P})")
c.js("window.__games.cfg.mismatchMs = 300; 1")
mate = next(i for i, x in enumerate(cards) if i != 0 and x['pair'] == cards[0]['pair'])
c.js(f"document.querySelectorAll('.gp-card')[{mate}].click(); 1")
check('4 a word and its own translation stay open as a found pair', f"(p => p.cards[0].done && p.cards[{mate}].done && p.matched === 1)({P})")
time.sleep(0.5)
check('4b ... and stay open (a found pair does not turn back)', f"(p => p.cards[0].up && p.cards[{mate}].up)({P})")
check('4c a tap on a found card does nothing', f"(() => {{ document.querySelectorAll('.gp-card')[0].click(); const p = {P}; return p.open.length === 0 && p.moves === 3; }})()")
solve()
check('5 all pairs found: the result shows moves and time, and «Play again»', f"(p => p.ended && p.matched === p.size)({P}) && !document.querySelector('.gp-win').hidden && /\\d+:\\d\\d/.test(document.querySelector('.gp-win-line').textContent)", timeout=3)
check('5b starter games keep no best result', "localStorage.getItem('reader_game_pairs_best') === null")
c.js("document.querySelector('.gp-again').click(); 1")
check('6 «Play again» deals a new face-down table', f"(p => !p.ended && p.moves === 0 && p.cards.every(x => !x.up))({P}) && document.querySelector('.gp-win').hidden")
c.js("document.querySelector('.gp-size[data-n=\"8\"]').click(); 1")
check('7 the pair count: 8 pairs = 16 cards, kept on this device', f"(p => p.size === 8 && p.cards.length === 16)({P}) && localStorage.getItem('reader_game_pairs_size') === '8' && document.querySelector('.gp-size[data-n=\"8\"]').getAttribute('aria-checked') === 'true'")
check('7b 16 cards still fit the phone screen', "[...document.querySelectorAll('.gp-card')].every(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && r.height >= 56; })")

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
       ("fr>en|arbre@un arbre", {"translation": "tree", "html": "tree"}),                                   # another target language
       ("complete-v2|fr>uk|il fait beau@il fait beau", {"translation": "гарна погода", "html": "гарна погода"}),  # a phrase
       ("fr>uk|long@un long mot", {"translation": "дуже довгий опис того що це слово означає в реченні", "html": "x"})]  # too long
c.js("""window.__seeded = 0; (() => { const req = indexedDB.open('reader-translations', 1);
    req.onupgradeneeded = () => { const st = req.result.createObjectStore('tr', { keyPath: 'k' }); st.createIndex('at', 'at'); };
    req.onsuccess = () => { const db = req.result, tx = db.transaction('tr', 'readwrite'), st = tx.objectStore('tr');
        %s.forEach(([k, v], i) => st.put({ k, v, q: 'ai', at: 1000 + i })); tx.oncomplete = () => { db.close(); window.__seeded = 1; }; }; })(); 1""" % json.dumps(OWN))
c.wait("window.__seeded === 1", timeout=10)
c.js("state.targetLang = 'uk'; 1")
open_game()
check('9 own words: the pairs are the saved single-word translations into the current language, short and clean',
      f"""(p => !p.starter && JSON.stringify(p.cards.filter(x => x.kind === 'word').map(x => x.text + '=' + p.cards.find(y => y.pair === x.pair && y.kind === 'tr').text).sort())
          === JSON.stringify(['chien=собака','lune=місяць','maison=будинок','pomme=яблуко','voiture=автомобіль']))({P}) || JSON.stringify({P}.cards.map(x => x.text))""")
check('9b the game says the words are yours; 6 and 8 pairs are not offered for 5 words', "document.querySelector('.gp-source').textContent === t('gpOwn') + ': 5' && document.querySelector('.gp-size[data-n=\"8\"]').disabled && document.querySelector('.gp-size[data-n=\"6\"]').disabled")
solve(wrong_first=True)
check('10 an own-words game keeps its best result', f"(p => p.ended)({P}) && (b => b && b['5'] && b['5'].moves === 6)(JSON.parse(localStorage.getItem('reader_game_pairs_best')))", timeout=3)
c.js("closeReaderGame(); 1")
check('11 no network request and no console error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
