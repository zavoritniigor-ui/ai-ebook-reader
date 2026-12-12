# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Мої слова» (js/my-words.js, owner 2026-12-11: step 1 of the product plan, a word list with spaced review).

A word tapped alone on the book page and translated joins the list (IndexedDB «reader-words») with its translation, the
sentence it stood in, the book and the date; the same word again keeps one record (its newest sentence, its review box).
The list is the first row of the «Ігри» menu section with a badge of the words due today; it opens in the games dialog:
progress toward the daily goal, the streak, «Повторити (N)», the goal 5/10/20/30, search, language and book filters, delete
with undo. Review cards: the sentence with the word marked, said aloud; «Показати переклад»; «Не знаю» / «Важко» / «Знаю»
move the word between boxes of 1, 3, 7, 14, 30, 60 days («Не знаю» once more at the end of the session; past the last box
the word is learned). The goal counts answers per local day; met on days in a row, the streak grows. The games put due
words first (window.readerGameDueWords). The first open fills the list once from the reading statistics. Escape closes it.
Then (owner 2026-12-11: «немає озвучення цього слова… Немає ніякого режиму гри»): 🔊 on every row and a tap on the word say
the word; review cards say the word, then the sentence; «Тренування», open whatever is due, has «Картки», «Вибери переклад»
(four translations from the same language) and «Почуй і напиши» (accents alone forgiven); answers count for the day and a
wrong one sends the word back to box 1, a right one moves only a word due today.
Then (owner 2026-12-11: repetitions and mastery, 6 levels kept): each row shows its level as 6 steps and «Повторень: N,
правильно: M»; «Вже знаю» masters a word at once and «Повернути у вивчення» undoes it; a mastered word is never repeated in
review, practice or the games; a filter «Усі слова / Вчу / Засвоєні».
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__myWords && typeof handleWordOrSelection==='function'"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
W = "window.__myWords"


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
c.js("showUpdateBanner = () => {}; document.getElementById('sw-update-banner')?.remove(); state.uiLang = 'uk'; applyI18n(); 1")

c.js("openFullMenu(); 1"); pause(0.3)
check('1 «Мої слова» is the first row of the «Ігри» section, with a title, a description, an icon, a chevron, no emoji',
      """(() => { const rows = [...document.querySelectorAll('#menu-games .menu-row')]; const b = document.getElementById('btn-game-words');
         return rows[0] === b && b.querySelector('.mr-title').textContent === 'Мої слова' && b.querySelector('.mr-desc').textContent.length > 10
           && !!b.querySelector('svg.mi use[href="#i-study"]') && !!b.querySelector('.mi-chev') && !/\\p{Extended_Pictographic}/u.test(b.textContent)
           && !!document.getElementById('btn-game-pairs'); })()""")
check('1b no badge while no word is due', "!document.getElementById('mr-game-words-b')")
check('1c every «Мої слова» text exists in the 10 menu languages', """(() => { const bad = []; for (const k of Object.keys(I18N).filter(k => k.startsWith('mw')))
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k][l]) bad.push(k + ':' + l); return (bad.length === 0 && Object.keys(I18N).filter(k => k.startsWith('mw')).length > 25) || bad.join(); })()""")
check('1d the row follows the menu language', "(() => { state.uiLang = 'en'; applyI18n(); const ok = document.querySelector('#btn-game-words .mr-title').textContent === 'My words'; state.uiLang = 'uk'; applyI18n(); return ok; })()")
c.js("closeFullMenu ? closeFullMenu() : null; 1")

# ---------------------------------------------------------------- a word tapped in the book
TEXT = "She sat on the bank of the river. The weather is beautiful today. He will run the company next year."
c.js(r"""(() => {
  state.translateMode = true; state.format = 'txt'; state.bookKey = 'my-words-book'; state.bookFileName = 'Little Book.txt'; state.targetLang = 'uk';
  document.body.classList.add('immersive-mode'); speakText = () => {}; window.__said = []; speakInLang = (text, lang, side, offset, onEnd) => { window.__said.push([text, lang]); if (onEnd) setTimeout(onEnd, 0); }; aiAvailable = () => true;
  const p = document.createElement('p'); p.textContent = %s; p.style.cssText = 'margin:200px 40px;font-size:20px;line-height:1.7;max-width:760px';
  els.pages.replaceChildren(p); window.__p = p;
  window.__prompts = []; window.__reply = () => '';
  callAI = async (prompt, signal, task) => { __prompts.push({task, prompt}); return __reply(prompt); };
  machineTranslate = async () => ({html: '', extras: ''});
  return true; })()""" % json.dumps(TEXT))
WORD = r"""((w) => { const walker = document.createTreeWalker(__p, NodeFilter.SHOW_TEXT); let n;
  while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf(w); if (i !== -1) {
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length); const b = r.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2}; } }
  return null; })"""


def tap(word, reply):
    c.js("els.ttCloseBtn?.click(); els.tooltip.style.display = 'none'; state.translationCache = {}; __prompts = []; state.tooltipJustClosed = false; state.touchJustCommitted = 0; 1")
    pause(0.3)
    c.js("window.__reply = () => %s; 1" % json.dumps(reply, ensure_ascii=False))
    p = c.js(WORD + "(%s)" % json.dumps(word))
    for kind in ('mousePressed', 'mouseReleased'):
        c.call('Input.dispatchMouseEvent', type=kind, x=p['x'], y=p['y'], button='left', clickCount=1)


tap('beautiful', '{"direct":"красивий","context":null}')
check('2 a word tapped alone and translated joins the list: word, translation, its sentence, the book, new and due today',
      f"""(l => l.length === 1 && (r => r.word === 'beautiful' && r.norm === 'beautiful' && r.lang === 'en' && r.tr === 'красивий' && r.tgt === 'uk'
          && r.sentence.includes('The weather is beautiful today') && r.book === 'Little Book' && r.bookKey === 'my-words-book' && r.box === 0 && r.due === {W}.today()
          && r.createdAt > 0)(l[0]) || JSON.stringify(l))({W}.list())""", timeout=8)
check('2b ... kept in IndexedDB «reader-words» (read again from storage)', f"window.__ok = null; {W}.reload().then(() => {{ window.__ok = {W}.list().length === 1; }}); true")
check('2c', "window.__ok === true", timeout=5)
run(W + ".capture({ word: 'Beautiful', src: 'en', tgt: 'uk', translation: 'гарний; красивий', sentence: 'What a beautiful morning.' })")
check('3 the same word again: still one record, with the newest sentence and translation; a capital at a sentence start does not replace the small-letter form', f"(l => l.length === 1 && l[0].sentence === 'What a beautiful morning.' && l[0].tr === 'гарний' && l[0].word === 'beautiful' || JSON.stringify(l))({W}.list())")
check('3b a lone letter or a word translated as itself is not added', f"({W}.capture({{ word: 'a', src: 'en', translation: 'один' }}), true)")
run(W + ".capture({ word: 'river', src: 'en', tgt: 'uk', translation: 'ріка', sentence: 'river' })")
check('3c', f"{W}.list().length === 2")
run(W + ".capture({ word: 'maison', src: 'fr', tgt: 'uk', translation: 'будинок', sentence: 'La maison est grande.', bookKey: 'b2', book: 'Livre B' })")
run(W + ".capture({ word: 'rare', src: 'en', tgt: 'uk', translation: 'rare' })")
check('3d 3 words now (a word whose translation is itself stays out)', f"{W}.list().length === 3 && {W}.due().length === 3")

c.js("openFullMenu(); 1"); pause(0.3)
check('4 the menu row shows the 3 words due today in a badge with an accessible name', "(b => !!b && b.textContent === '3' && b.getAttribute('aria-label') === 'На сьогодні: 3')(document.getElementById('mr-game-words-b'))", timeout=3)

# ---------------------------------------------------------------- the list
c.js("document.getElementById('btn-game-words').click(); 1")
c.wait(f"!!{W}.view() && {W}.view().mode === 'list' && document.querySelectorAll('.mw-row').length > 0", timeout=10)
check('5 the list opens in the games dialog above the menu, titled «Мої слова»', "(() => { const d = document.getElementById('games-dialog'); return d.open && d.querySelector('.gm-title').textContent === 'Мої слова' && isFullMenuOpen(); })()")
check('5b the backfill ran once (statistics have no words here), the 3 words are listed newest first, with the review button',
      "localStorage.getItem('reader_my_words_backfilled') === '1' && [...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join() === 'maison,river,beautiful' && document.querySelector('.mw-review-btn').textContent === 'Повторити (3)' || [...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join()")
check('5c a row: word, translation, the sentence with the word marked (text, no HTML), the book, the date and «Нове»',
      """(r => r.querySelector('.mw-tr').textContent === 'будинок' && r.querySelector('.mw-sentence mark.mw-mark').textContent === 'maison'
          && r.querySelector('.mw-sentence').textContent === 'La maison est grande.' && r.querySelector('.mw-meta').textContent.startsWith('Livre B · ') && r.querySelector('.mw-meta').textContent.endsWith('Нове'))(document.querySelector('.mw-row'))""")
check('5d the day: 0 of 10, streak 0, goal 10 chosen among 5/10/20/30',
      "document.querySelector('.mw-today').textContent === 'Сьогодні: 0 з 10' && document.querySelector('.mw-streak').textContent === 'Днів поспіль: 0' && [...document.querySelectorAll('.mw-goal')].map(b => b.dataset.n + ':' + b.getAttribute('aria-checked')).join() === '5:false,10:true,20:false,30:false'")
c.js("(q => { q.value = 'mais'; q.dispatchEvent(new Event('input')); })(document.querySelector('.mw-search')); 1")
check('6 search by the word', "[...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join() === 'maison' && document.querySelector('.mw-count').textContent === 'Слів: 1'")
c.js("(q => { q.value = 'ріка'; q.dispatchEvent(new Event('input')); })(document.querySelector('.mw-search')); 1")
check('6b ... or by the translation', "[...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join() === 'river'")
c.js("(q => { q.value = ''; q.dispatchEvent(new Event('input')); })(document.querySelector('.mw-search')); (s => { s.value = 'fr'; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-lang')); 1")
check('6c filter by language', "[...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join() === 'maison' && [...document.querySelector('.mw-lang').options].map(o => o.textContent).join() === 'Усі мови,Англійська,Французька'")
c.js("(s => { s.value = ''; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-lang')); (s => { s.value = 'Little Book'; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-book')); 1")
check('6d filter by book (river was added while Little Book was open too)', "[...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join() === 'river,beautiful' || [...document.querySelectorAll('.mw-row .mw-word')].map(e => e.textContent).join()")
c.js("(s => { s.value = ''; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-book')); 1")
c.js("document.querySelector('.mw-row[data-id=\"en|river\"] .mw-del').click(); 1")
check('7 delete: the word leaves the list and storage, an undo bar says which word', f"!document.querySelector('.mw-row[data-id=\"en|river\"]') && !{W}.get('en|river') && !document.querySelector('.mw-undo').hidden && document.querySelector('.mw-undo').textContent.includes('river') && document.querySelector('.mw-review-btn').textContent === 'Повторити (2)'")
c.js("document.querySelector('.mw-undo-btn').click(); 1")
check('7b undo brings it back', f"!!document.querySelector('.mw-row[data-id=\"en|river\"]') && !!{W}.get('en|river')", timeout=3)

# ---------------------------------------------------------------- review
c.js("window.__said = []; document.querySelector('.mw-review-btn').click(); 1")
check('8 «Повторити»: the cards of the 3 due words, oldest due first; the card shows the sentence with the word marked and says the word, then the sentence, in its language',
      f"""(v => v.mode === 'review' && v.queue.length === 3 && v.i === 0 && document.querySelector('.mw-rv-progress').textContent === '1 з 3'
          && (id => {{ const r = {W}.get(id); return JSON.stringify(window.__said.slice(0, 2)) === JSON.stringify(r.sentence ? [[r.word, r.lang], [r.sentence, r.lang]] : [[r.word, r.lang]]); }})(v.queue[0])
          && document.querySelector('.mw-card-tr').hidden && document.querySelector('.mw-grades').hidden)({W}.view())""", timeout=2)
q = c.js(W + ".view().queue")
c.js("document.querySelector('.mw-show').click(); 1")
check('8b «Показати переклад» shows it and the three answers', "!document.querySelector('.mw-card-tr').hidden && !document.querySelector('.mw-grades').hidden && [...document.querySelectorAll('.mw-grade')].map(b => b.textContent).join() === 'Не знаю,Важко,Знаю'")
c.js("document.querySelector('.mw-grade-know').click(); 1")
check('9 «Знаю»: box 1, due in 1 day', f"(r => r.box === 1 && r.due === {W}.addDays({W}.today(), 1) && !r.learned)({W}.get({json.dumps(q[0])}))", timeout=3)
c.wait(f"{W}.view().i === 1 && document.querySelector('.mw-card')?.dataset.id === {json.dumps(q[1])}", timeout=5)
c.js("document.querySelector('.mw-show').click(); document.querySelector('.mw-grade-hard').click(); 1")
check('9b «Важко»: stays in (at least) box 1, due tomorrow', f"(r => r.box === 1 && r.due === {W}.addDays({W}.today(), 1))({W}.get({json.dumps(q[1])}))", timeout=3)
c.wait(f"{W}.view().i === 2 && document.querySelector('.mw-card')?.dataset.id === {json.dumps(q[2])}", timeout=5)
c.js("document.querySelector('.mw-show').click(); document.querySelector('.mw-grade-again').click(); 1")
check('9c «Не знаю»: box 1, due tomorrow, counted as a lapse, and shown once more at the end of this session',
      f"(r => r.box === 1 && r.due === {W}.addDays({W}.today(), 1) && r.lapses === 1)({W}.get({json.dumps(q[2])})) && (v => v.queue.length === 4 && v.queue[3] === {json.dumps(q[2])} && v.i === 3)({W}.view())", timeout=3)
c.wait(f"{W}.view().i === 3 && document.querySelector('.mw-card')?.dataset.id === {json.dumps(q[2])} && document.querySelector('.mw-rv-progress').textContent === '4 з 4'", timeout=5)
c.js("document.querySelector('.mw-show').click(); document.querySelector('.mw-grade-again').click(); 1")
check('9d ... only once: a second «Не знаю» does not add it again; the session ends with a summary',
      f"(v => v.mode === 'done' && v.queue.length === 4 && v.answered === 4)({W}.view()) && document.querySelector('.mw-summary-title').textContent === 'Готово! Повторено слів: 4'", timeout=3)
check('9e the day counts 4 answers; nothing due any more today', f"{W}.dayDone() === 4 && {W}.due().length === 0")
c.js("document.querySelector('.mw-summary .mw-review-btn').click(); 1")
check('9f back to the list: «На сьогодні все повторено», 4 of 10, the bar filled 40 %',
      "document.querySelector('.mw-review-btn').textContent === 'На сьогодні все повторено' && document.querySelector('.mw-review-btn').disabled && document.querySelector('.mw-today').textContent === 'Сьогодні: 4 з 10' && document.querySelector('.mw-goalbar-fill').style.width === '40%'", timeout=3)
c.js("openFullMenu(); 1")
check('9g the menu badge is gone', "!document.getElementById('mr-game-words-b')", timeout=3)

# ---------------------------------------------------------------- the boxes over the days
run(W + ".capture({ word: 'lune', src: 'fr', tgt: 'uk', translation: 'місяць', sentence: 'La lune brille.' })")
boxes = run("""(async () => { const out = []; for (let k = 0; k < 7; k++) { const r = await %s.answer('fr|lune', 'know'); out.push([r.box, r.due, r.learned]); } return out; })()""" % W)
today = c.js(W + ".today()")
dues = [c.js(f"{W}.addDays({json.dumps(today)}, {d})") for d in (1, 3, 7, 14, 30, 60)]
assert [b[0] for b in boxes] == [1, 2, 3, 4, 5, 6, 6], boxes
assert [b[1] for b in boxes[:6]] == dues, (boxes, dues)
assert boxes[6][2] is True and boxes[6][1] == '', boxes
print('PASS 10 «Знаю» each time: boxes 1..6 due after 1, 3, 7, 14, 30, 60 days, then learned (kept, never due)', flush=True)
check('10b a learned word stays in the list, never due', f"(r => r.learned && !{W}.due().includes('fr|lune'))({W}.get('fr|lune'))")
check('10c the date moves by calendar days across months', f"{W}.addDays('2026-12-30', 3) === '2027-01-02' && {W}.addDays('2027-03-01', -1) === '2027-02-28'")

# ---------------------------------------------------------------- goal and streak (fake days)
c.js(f"localStorage.removeItem('reader_my_words_day'); localStorage.removeItem('reader_my_words_streak'); localStorage.setItem('reader_my_words_goal', '5'); {W}.cfg.now = new Date(2027, 0, 10, 12).getTime(); 1")
run("(async () => { for (let k = 0; k < 5; k++) await %s.answer('en|river', 'hard'); return 1; })()" % W)
check('11 the goal of 5 met on day 1: streak 1', f"{W}.dayDone() === 5 && {W}.streak() === 1 && {W}.goal() === 5")
c.js(f"{W}.cfg.now = new Date(2027, 0, 11, 9).getTime(); 1")
check('11b next day: the day count starts at 0, the streak still shows 1', f"{W}.dayDone() === 0 && {W}.streak() === 1")
run("(async () => { for (let k = 0; k < 6; k++) await %s.answer('en|river', 'hard'); return 1; })()" % W)
check('11c met again: streak 2 (answers past the goal do not add more)', f"{W}.streak() === 2 && {W}.dayDone() === 6")
c.js(f"{W}.cfg.now = new Date(2027, 0, 13, 9).getTime(); 1")
check('11d a day skipped: the streak is 0', f"{W}.streak() === 0")
c.js(f"{W}.cfg.now = new Date(2027, 0, 12, 9).getTime(); 1")
check('11e the words due by then are due (river and the two from the session, not the learned one)', f"{W}.due().length === 3 && {W}.due().includes('en|river') && !{W}.due().includes('fr|lune')")
c.js(f"{W}.cfg.now = null; 1")

# ---------------------------------------------------------------- the games put due words first
TAPW = lambda w, at: {"word": w, "normalized": w, "lang": "en", "cefr": "unknown", "sources": ["word_tap"], "at": at}
STATS = {"reader_learning_stats_v1:my-words-stats": {"version": 1, "scopes": {"txt:0": {"p0:garden": TAPW("garden", 20), "p0:window": TAPW("window", 10)}}}}
c.js("(s => { for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); return 1; })(%s)" % json.dumps(STATS))
OWN = [("en>uk|garden@a garden", {"translation": "сад", "html": "сад"}), ("en>uk|window@the window", {"translation": "вікно", "html": "вікно"})]
c.js("""window.__seeded = 0; (() => { const req = indexedDB.open('reader-translations', 1);
    req.onupgradeneeded = () => { const st = req.result.createObjectStore('tr', { keyPath: 'k' }); st.createIndex('at', 'at'); };
    req.onsuccess = () => { const db = req.result, tx = db.transaction('tr', 'readwrite'), st = tx.objectStore('tr');
        %s.forEach(([k, v], i) => st.put({ k, v, q: 'ai', at: 1000 + i })); tx.oncomplete = () => { db.close(); window.__seeded = 1; }; }; })(); 1""" % json.dumps(OWN))
c.wait("window.__seeded === 1", timeout=10)
order = run("readerGameWords('en', 60).then(l => l.map(x => x.word).filter(w => ['garden', 'window'].includes(w)).join())")
assert order == 'garden,window', order
print('PASS 12 without due words the games keep the newest first (garden, window)', flush=True)
run(W + ".capture({ word: 'window', src: 'en', tgt: 'uk', translation: 'вікно', sentence: 'Open the window.' })")
order = run("readerGameWords('en', 60).then(l => l.map(x => x.word).filter(w => ['garden', 'window'].includes(w)).join())")
assert order == 'window,garden', order
print('PASS 12b a word due in «Мої слова» comes first in the games (window before garden)', flush=True)
check('12c ... and the list the games get carries no extra fields', "window.__k = null; readerGameWords('en', 60).then(l => { window.__k = Object.keys(l[0]).sort().join(); }); true")
check('12d', "window.__k === 'at,from,src,tgt,tr,word' || window.__k", timeout=5)

# ---------------------------------------------------------------- storage, closing
check("13 «Пам'ять на пристрої» counts reader-words with the reader's own work", "STORAGE_KNOWN_IDB['reader-words'] === 'notes'")
c.js("window.__gErrors = []; window.__fetches = 0; document.getElementById('btn-game-words').click(); 1")
c.wait(f"!!{W}.view() && {W}.view().mode === 'list'", timeout=10)

# ---------------------------------------------------------------- sound in the list (owner 2026-12-11: «немає озвучення цього слова»)
check('16 every row has a speaker button and the word itself is a button', "[...document.querySelectorAll('.mw-row')].every(li => !!li.querySelector('button.mw-say svg use[href=\"#i-speak\"]') && li.querySelector('.mw-word').tagName === 'BUTTON')")
c.js("window.__said = []; document.querySelector('.mw-row[data-id=\"en|window\"] .mw-say').click(); document.querySelector('.mw-row[data-id=\"fr|maison\"] .mw-word').click(); 1")
check('16b 🔊 says the word alone in its language; a tap on the word does the same', "JSON.stringify(window.__said) === JSON.stringify([['window', 'en'], ['maison', 'fr']]) || JSON.stringify(window.__said)", timeout=2)

# ---------------------------------------------------------------- practice (owner 2026-12-11: «Немає ніякого режиму гри»)
run(W + ".capture({ word: 'été', src: 'fr', tgt: 'uk', translation: 'літо', sentence: \"L'été est chaud.\" })")
c.js("closeReaderGame(); 1")
c.wait("!document.getElementById('games-dialog').open && !document.querySelector('#games-dialog .mw')", timeout=5)
c.js("openFullMenu(); document.getElementById('btn-game-words').click(); 1")
c.wait(f"!!{W}.view() && {W}.view().mode === 'list' && !!document.querySelector('.mw-row[data-id=\"fr|été\"]')", timeout=10)
check('17 «Тренування» is open with seven games while words exist, whatever is due; «Диктант» last and closed at first',
      "document.querySelector('.mw-practice-title').textContent === 'Тренування' && [...document.querySelectorAll('.mw-mode')].map(b => b.textContent + ':' + b.disabled).join() === 'Картки:false,Вибери переклад:false,Почуй і напиши:false,Пропущене слово:false,Збери речення:false,Сходинки:false,Диктант:true' && !!document.querySelector('.mw-dict-lock')")
check('17b colour: each game its own colour, the word and its translation in their colours (owner: «Додай кольорів щоб було не так сіре»)',
      """(() => { const col = e => getComputedStyle(e).color; const icons = [...document.querySelectorAll('.mw-mode .mi')].map(col);
         const w = document.querySelector('.mw-row .mw-word'), tr = document.querySelector('.mw-row .mw-tr');
         return new Set(icons).size === 7 && col(w) !== col(tr) && col(w) !== getComputedStyle(document.body).color
           && getComputedStyle(document.querySelector('.mw-row')).borderInlineStartWidth === '5px'; })()""")
# On a phone with large text the three games stay inside their panel (owner 2026-12-11, a phone screenshot: «Hear and write»
# ran off the right edge): the panel is made narrow and the text big, and every game's button must fit, its label wrapped.
check('17c a narrow phone with large text: the seven games fit inside the panel',
      """(() => { const p = document.querySelector('.mw-practice'), m = document.querySelector('.mw-modes');
         const bs = [...m.children]; p.style.width = '250px'; bs.forEach(b => { b.style.fontSize = '22px'; });
         const pr = p.getBoundingClientRect(), ok = bs.length === 7 && bs.every(b => { const r = b.getBoundingClientRect(); return r.left >= pr.left - 0.5 && r.right <= pr.right + 0.5 && b.scrollWidth <= b.clientWidth + 1; });
         const why = JSON.stringify({ panel: [pr.left, pr.right], tiles: bs.map(b => { const r = b.getBoundingClientRect(), s = b.querySelector('span').getBoundingClientRect(); return [b.textContent, r.left, r.right, b.scrollWidth, b.clientWidth, s.width]; }) });
         p.style.width = ''; bs.forEach(b => { b.style.fontSize = ''; }); return ok || why; })()""")
d0 = c.js(W + ".dayDone()")
# «Вибери переклад»
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"choice\"]').click(); 1")
check('18 «Вибери переклад»: words due today first (window, then été), never the mastered lune, the word said, options from the same language with the right one among them',
      f"""(v => v.mode === 'practice' && v.practice === 'choice' && v.queue[0] === 'en|window' && v.queue[1] === 'fr|été' && v.queue.length === 5 && !v.queue.includes('fr|lune')
          && document.querySelector('.mw-card-word').textContent === 'window'
          && [...document.querySelectorAll('.mw-option')].length === 3 && !!document.querySelector('.mw-option[data-id=\"en|window\"]')
          && [...document.querySelectorAll('.mw-option')].every(b => {W}.get(b.dataset.id).lang === 'en')
          && JSON.stringify(window.__said[0]) === JSON.stringify(['window', 'en']))({W}.view())""", timeout=2)
c.js("document.querySelector('.mw-option[data-id=\"en|window\"]').click(); 1")
check('18b the right answer: green, «Правильно!», the due word moves up a box like «Знаю», the day counts it, «Далі» appears',
      f"""(v => v.answered === 1 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно!'
          && document.querySelector('.mw-option[data-id=\"en|window\"]').classList.contains('mw-option-right') && !!document.querySelector('.mw-next')
          && (r => r.box === 1 && r.due === {W}.addDays({W}.today(), 1))({W}.get('en|window')) && {W}.dayDone() === {d0} + 1""", timeout=3)
c.js("document.querySelector('.mw-next').click(); 1")
c.wait(f"{W}.view().i === 1 && document.querySelector('.mw-card')?.dataset.id === 'fr|été'", timeout=5)
c.js("document.querySelector('.mw-option:not([data-id=\"fr|été\"])').click(); 1")
check('18c a wrong answer: red, the right one shown, the word back to box 1 like «Не знаю», once more at the end of the round',
      f"""(v => v.answered === 2 && v.correct === 1 && v.queue.length === 6 && v.queue[5] === 'fr|été')({W}.view())
          && document.querySelector('.mw-feedback').textContent === 'Правильно: літо' && !!document.querySelector('.mw-option-wrong')
          && document.querySelector('.mw-option[data-id=\"fr|été\"]').classList.contains('mw-option-right')
          && (r => r.box === 1 && r.lapses === 1)({W}.get('fr|été')) && {W}.dayDone() === {d0} + 2""", timeout=3)
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list'", timeout=3)
# «Почуй і напиши»
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"type\"]').click(); 1")
q = c.js(W + ".view().queue")
check('19 «Почуй і напиши»: the word is said, not shown; its translation is the hint',
      f"""(v => v.practice === 'type' && !document.querySelector('.mw-card-word') && !!document.querySelector('.mw-type')
          && (r => document.querySelector('.mw-card-tr').textContent === r.tr && JSON.stringify(window.__said[0]) === JSON.stringify([r.word, r.lang]))({W}.get(v.queue[0])))({W}.view())""", timeout=2)
c.js(f"window.__said = []; document.querySelector('.mw-replay').click(); 1")
check('19b the speaker says it again', f"JSON.stringify(window.__said[0]) === JSON.stringify((r => [r.word, r.lang])({W}.get({json.dumps(q[0])})))", timeout=2)
w0 = c.js(f"{W}.get({json.dumps(q[0])}).word")
c.js("document.querySelector('.mw-type').value = %s; document.querySelector('.mw-check').click(); 1" % json.dumps(w0.upper()))
check('19c the word written (any case): «Правильно!», the word shown', f"(v => v.answered === 1 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно!' && document.querySelector('.mw-card-word').textContent === {json.dumps(w0)}", timeout=3)
c.js("document.querySelector('.mw-next').click(); 1")
c.wait(f"{W}.view().i === 1 && document.querySelector('.mw-card')?.dataset.id === {json.dumps(q[1])}", timeout=5)
c.js("document.querySelector('.mw-type').value = 'zzzz'; document.querySelector('.mw-check').click(); 1")
check('19d a wrong word: the right spelling, counted wrong', f"(v => v.answered === 2 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно: ' + {W}.get({json.dumps(q[1])}).word", timeout=3)
run("(async () => { const r = await %s.capture({ word: 'élève', src: 'fr', tgt: 'uk', translation: 'учень', sentence: 'Un élève lit.' }); return 1; })()" % W)
c.js("document.querySelector('.mw-back').click(); document.querySelector('.mw-mode[data-mode=\"type\"]').click(); 1")
check('19e a new word is due, so it comes first', f"{W}.view().queue[0] === 'fr|élève'", timeout=3)
c.js("document.querySelector('.mw-type').value = 'eleve'; document.querySelector('.mw-check').click(); 1")
check('19f only the accents differ: counted right, with the spelling shown', "document.querySelector('.mw-feedback').textContent === 'Правильно! Зверніть увагу на написання: élève' && !document.querySelector('.mw-feedback').classList.contains('mw-feedback-wrong')", timeout=3)
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list'", timeout=3)
# «Картки»
before = c.js(f"(id => {W}.get(id))({W}.pool(10)[0])")
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"cards\"]').click(); 1")
check('20 «Картки»: the cards of the round, the word said and then its sentence',
      f"""(v => v.practice === 'cards' && v.queue[0] === {json.dumps(before['id'])} && document.querySelector('.mw-card')?.dataset.id === v.queue[0]
          && (r => JSON.stringify(window.__said.slice(0, 2)) === JSON.stringify(r.sentence ? [[r.word, r.lang], [r.sentence, r.lang]] : [[r.word, r.lang]]))({W}.get(v.queue[0])))({W}.view())""", timeout=2)
c.js("document.querySelector('.mw-show').click(); document.querySelector('.mw-grade-know').click(); 1")
check('20b «Знаю» on a word not due today keeps its box (no jumping ahead) but counts for the day',
      f"(r => r.box === {before['box']} && r.due === {json.dumps(before['due'])} && r.reviews === {before.get('reviews', 0)} + 1)({W}.get({json.dumps(before['id'])})) && {W}.view().answered === 1", timeout=3)
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list'", timeout=3)

# ---------------------------------------------------------------- the book sentence (owner 2026-12-12: «Так, обидві»: «Пропущене слово»
# and «Збери речення» in «Тренування»; due words first, never a mastered word, a word without a sentence left out)
run(W + ".capture({ word: 'fox', src: 'en', tgt: 'uk', translation: 'лисиця', sentence: 'The quick brown fox jumps over the lazy dog near the old river bank today.' })")
check('24 the tiles of a sentence: punctuation stays on its word; a long sentence is cut to 9 words around the word; a sentence that is only the word has none',
      f"""JSON.stringify({W}.buildTokens('fr|maison')) === JSON.stringify({{ tokens: ['La', 'maison', 'est', 'grande.'], word: 1 }})
          && JSON.stringify({W}.buildTokens('en|fox')) === JSON.stringify({{ tokens: ['The', 'quick', 'brown', 'fox', 'jumps', 'over', 'the', 'lazy', 'dog'], word: 3 }})
          && {W}.buildTokens('en|river') === null || JSON.stringify([{W}.buildTokens('fr|maison'), {W}.buildTokens('en|fox'), {W}.buildTokens('en|river')])""")
c.js("document.querySelector('.mw-back')?.click(); 1")
c.js("closeReaderGame(); openFullMenu(); document.getElementById('btn-game-words').click(); 1")
c.wait(f"!!{W}.view() && {W}.view().mode === 'list' && !!document.querySelector('.mw-row[data-id=\"en|fox\"]')", timeout=10)
d0 = c.js(W + ".dayDone()")
# «Пропущене слово»
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"cloze\"]').click(); 1")
check('25 «Пропущене слово»: the book sentence with a gap, the translation as the hint, four words of the same language, nothing said yet; never the mastered word or a word without a sentence',
      f"""(v => v.mode === 'practice' && v.practice === 'cloze' && v.queue.includes('en|fox') && !v.queue.includes('en|river') && !v.queue.includes('fr|lune')
          && (r => {{ const p = document.querySelector('.mw-cloze'), gap = p.querySelector('.mw-gap');
              return p.textContent.replace('\\u00a0', '') === r.sentence.replace(r.word, '') && !p.textContent.includes(r.word) && !!gap
                && document.querySelector('.mw-hint').textContent === r.tr && document.querySelector('.mw-ask').textContent === 'Яке слово пропущено?'
                && document.querySelectorAll('.mw-option').length === Math.min(4, new Set({W}.list().filter(o => o.lang === r.lang).map(o => o.norm)).size) && !!document.querySelector('.mw-option[data-id="' + r.id + '"]')
                && [...document.querySelectorAll('.mw-option')].every(b => {W}.get(b.dataset.id).lang === r.lang && b.textContent === {W}.get(b.dataset.id).word); }})({W}.get(v.queue[0]))
          && window.__said.length === 0)({W}.view()) || JSON.stringify({{ v: {W}.view(), p: document.querySelector('.mw-cloze')?.textContent, hint: document.querySelector('.mw-hint')?.textContent,
             options: [...document.querySelectorAll('.mw-option')].map(b => b.dataset.id + ':' + b.textContent), said: window.__said }})""", timeout=2)
c0 = c.js(W + ".view().queue[0]")
c.js("document.querySelector('.mw-option[data-id=%s]').click(); 1" % json.dumps(c0))
check('25b the right word: the gap filled and green, «Правильно!», the whole sentence said in its language, not due again today, the day counts it',
      f"""(v => v.answered === 1 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно!'
          && (r => (g => g.textContent.toLowerCase() === r.word && g.classList.contains('mw-gap-right'))(document.querySelector('.mw-gap'))
              && JSON.stringify(window.__said[0]) === JSON.stringify([r.sentence, r.lang]) && r.box >= 1 && r.due > {W}.today())({W}.get({json.dumps(c0)})) && {W}.dayDone() === {d0} + 1 && !!document.querySelector('.mw-next')""", timeout=3)
c.js("document.querySelector('.mw-next').click(); 1")
c.wait(f"{W}.view().i === 1 && !!document.querySelector('.mw-cloze')", timeout=5)
q1 = c.js(W + ".view().queue[1]")
c.js("document.querySelector('.mw-option:not([data-id=%s])').click(); 1" % json.dumps(q1))
check('25c a wrong word: red, the right one shown in the gap and among the words, the word back to box 1, once more at the end',
      f"""(v => v.answered === 2 && v.correct === 1 && v.queue[v.queue.length - 1] === {json.dumps(q1)})({W}.view())
          && document.querySelector('.mw-feedback').textContent === 'Правильно: ' + {W}.get({json.dumps(q1)}).word && !!document.querySelector('.mw-option-wrong')
          && (g => g.classList.contains('mw-gap-shown') && g.textContent.toLowerCase() === {W}.get({json.dumps(q1)}).word.toLowerCase())(document.querySelector('.mw-gap'))
          && {W}.get({json.dumps(q1)}).box === 1""", timeout=3)
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list'", timeout=3)
# «Збери речення»
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"build\"]').click(); 1")
check('26 «Збери речення»: the word and its translation, the sentence as shuffled tiles, an empty line, «Перевірити» off until every tile is placed; never a word without a sentence',
      f"""(v => v.practice === 'build' && v.queue.length >= 3 && !v.queue.includes('en|river') && !v.queue.includes('fr|lune')
          && (tk => {{ const tiles = [...document.querySelectorAll('.mw-build-bank .mw-tile')].map(b => b.textContent);
              return tiles.length === tk.tokens.length && tiles.slice().sort().join('|') === tk.tokens.slice().sort().join('|') && tiles.join('|') !== tk.tokens.join('|')
                && document.querySelectorAll('.mw-build-line .mw-tile').length === 0 && document.querySelector('.mw-check').disabled
                && document.querySelector('.mw-card-word').textContent === {W}.get(v.queue[0]).word
                && document.querySelectorAll('.mw-tile-word').length === 1 && document.querySelector('.mw-tile-word').textContent === tk.tokens[tk.word]; }})({W}.buildTokens(v.queue[0])))({W}.view())""", timeout=2)
PLACE = """(tokens => { for (const w of tokens) [...document.querySelectorAll('.mw-build-bank .mw-tile')].find(b => b.textContent === w).click(); return 1; })"""
b0 = c.js(W + ".view().queue[0]")
tk0 = c.js(f"{W}.buildTokens({json.dumps(b0)}).tokens")
c.js(PLACE + "(%s)" % json.dumps(tk0[:2]))
c.js("document.querySelector('.mw-build-line .mw-tile:last-child').click(); 1")
check('26b a placed tile tapped goes back to the bank, to the place it had', f"document.querySelectorAll('.mw-build-line .mw-tile').length === 1 && document.querySelector('.mw-build-line .mw-tile').textContent === {json.dumps(tk0[0])} && [...document.querySelectorAll('.mw-build-bank .mw-tile')].map(b => +b.dataset.pos).every((p, i, a) => !i || a[i - 1] < p)")
c.js(PLACE + "(%s)" % json.dumps(tk0[1:]))
check('26c every tile placed: «Перевірити» on', "!document.querySelector('.mw-check').disabled && document.querySelectorAll('.mw-build-bank .mw-tile').length === 0")
c.js("document.querySelector('.mw-check').click(); 1")
check('26d the right order: «Правильно!», every tile green, the whole sentence shown with the word marked and said, counted right',
      f"""(v => v.answered === 1 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно!'
          && [...document.querySelectorAll('.mw-build-line .mw-tile')].every(b => b.classList.contains('mw-tile-right') && b.disabled)
          && (r => document.querySelector('.mw-build-full').textContent === r.sentence && !!document.querySelector('.mw-build-full mark.mw-mark')
              && JSON.stringify(window.__said.at(-1)) === JSON.stringify([r.sentence, r.lang]))({W}.get({json.dumps(b0)}))
          && document.querySelector('.mw-build-tools').hidden && !!document.querySelector('.mw-next')""", timeout=3)
c.js("document.querySelector('.mw-next').click(); 1")
c.wait(f"{W}.view().i === 1 && !!document.querySelector('.mw-build-bank')", timeout=5)
b1 = c.js(W + ".view().queue[1]")
tk1 = c.js(f"{W}.buildTokens({json.dumps(b1)}).tokens")
c.js("document.querySelector('.mw-build-bank .mw-tile').click(); document.querySelector('.mw-build-hint').click(); 1")
check('27 «Підказка: перше слово» puts back what was placed and places the first word', f"[...document.querySelectorAll('.mw-build-line .mw-tile')].map(b => b.textContent).join('|') === {json.dumps(tk1[0])} && document.querySelector('.mw-build-hint').disabled")
c.js("document.querySelector('.mw-build-clear').click(); 1")
check('27b «Почати знову» empties the line', "document.querySelectorAll('.mw-build-line .mw-tile').length === 0 && document.querySelector('.mw-build-clear').disabled")
wrong = tk1[1:] + tk1[:1]
c.js(PLACE + "(%s)" % json.dumps(wrong))
c.js("document.querySelector('.mw-check').click(); 1")
check('27c a wrong order: the right sentence shown, the misplaced tiles red, the word back to box 1',
      f"""(v => v.answered === 2 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно: ' + {json.dumps(' '.join(tk1))}
          && document.querySelector('.mw-feedback').classList.contains('mw-feedback-wrong') && !!document.querySelector('.mw-tile-wrong') && {W}.get({json.dumps(b1)}).box === 1""", timeout=3)
check('27d no error so far', "window.__gErrors.length === 0 || JSON.stringify(window.__gErrors)")
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list'", timeout=3)
# «Диктант» is the last level (owner 2026-12-12: «його можна ставити як останній рівень»): it opens once 5 words being
# learned have reached level 4; until then the button is off and a line says how far there is to go
check('27e «Диктант» still closed: its button off with the reason, a line under the games says how far there is to go',
      f"""(p => !p.open && document.querySelector('.mw-mode[data-mode="dictation"]').disabled
            && document.querySelector('.mw-dict-lock').textContent === '«Диктант» відкриється, коли 5 слів дійдуть до рівня 4 (зараз ' + Math.min(p.have, 5) + ')'
            && document.querySelector('.mw-mode[data-mode="dictation"]').title === document.querySelector('.mw-dict-lock').textContent)({W}.dictProgress())""")
lift = c.js(f"{W}.pool(50).slice(0, 5)")
assert len(lift) == 5, lift
for wid in lift:
    run(f"{W}.setBox({json.dumps(wid)}, 4)")
c.js("closeReaderGame(); 1")
c.wait("!document.getElementById('games-dialog').open && !document.querySelector('#games-dialog .mw')", timeout=5)
c.js("openFullMenu(); document.getElementById('btn-game-words').click(); 1")
c.wait(f"!!{W}.view() && {W}.view().mode === 'list'", timeout=10)
check('27f five words at level 4: «Диктант» opens and the line is gone',
      f"""{W}.dictProgress().open && !document.querySelector('.mw-mode[data-mode="dictation"]').disabled && !document.querySelector('.mw-dict-lock')""", timeout=3)
# «Диктант» (owner 2026-12-12, «Так, усі три»): the book sentence said, written by the user, each word marked
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"dictation\"]').click(); 1")
d0w = c.js(W + ".view().queue[0]")
dt0 = c.js(f"{W}.buildTokens({json.dumps(d0w)}).tokens")
check('28 «Диктант»: the sentence (cut as in «Збери речення») is said, the translation and the number of words are the hints, an empty box; never a word without a sentence',
      f"""(v => v.practice === 'dictation' && v.queue.length >= 3 && !v.queue.includes('en|river') && !v.queue.includes('fr|lune'))({W}.view())
          && (r => JSON.stringify(window.__said.at(-1)) === JSON.stringify([{json.dumps(' '.join(dt0))}, r.lang])
              && document.querySelector('.mw-card .mw-hint').textContent === r.tr)({W}.get({json.dumps(d0w)}))
          && document.querySelector('.mw-dict-count').textContent === 'Слів: {len(dt0)}'
          && document.querySelector('textarea.mw-dict-input').value === '' && !!document.querySelector('.mw-dict-again')""", timeout=2)
c.js("window.__said = []; document.querySelector('.mw-dict-again').click(); 1")
check('28b «Послухати ще раз» says the sentence again', f"JSON.stringify(window.__said.at(-1)?.[0]) === {json.dumps(json.dumps(' '.join(dt0)))}", timeout=2)
typed0 = ' '.join(dt0).lower().replace(',', '').replace('.', '').replace('!', '').replace('?', '')
c.js("(i => { i.value = %s; })(document.querySelector('.mw-dict-input')); document.querySelector('.mw-check').click(); 1" % json.dumps(typed0))
check('28c written right (case and punctuation never count): «Правильно!», every word green, the sentence said, counted right',
      f"""(v => v.answered === 1 && v.correct === 1)({W}.view()) && document.querySelector('.mw-feedback').textContent === 'Правильно!'
          && document.querySelectorAll('.mw-dict-result .mw-dict-word').length === {len(dt0)}
          && [...document.querySelectorAll('.mw-dict-result .mw-dict-word')].every(w => w.classList.contains('mw-dict-ok'))
          && document.querySelector('.mw-dict-input').readOnly && !!document.querySelector('.mw-next')""", timeout=3)
c.js("document.querySelector('.mw-next').click(); 1")
c.wait(f"{W}.view().i === 1 && !!document.querySelector('.mw-dict-input') && !document.querySelector('.mw-dict-input').readOnly", timeout=5)
d1w = c.js(W + ".view().queue[1]")
dt1 = c.js(f"{W}.buildTokens({json.dumps(d1w)}).tokens")
c.js("(i => { i.value = %s; })(document.querySelector('.mw-dict-input')); document.querySelector('.mw-check').click(); 1" % json.dumps(' '.join(dt1[1:])))
check('28d a word left out: the whole sentence shown, the missing word marked, the word back to box 1, once more at the end',
      f"""(v => v.answered === 2 && v.correct === 1 && v.queue[v.queue.length - 1] === {json.dumps(d1w)})({W}.view())
          && document.querySelector('.mw-feedback').textContent === 'Правильно: ' + {json.dumps(' '.join(dt1))}
          && document.querySelector('.mw-dict-result .mw-dict-word').classList.contains('mw-dict-miss') && {W}.get({json.dumps(d1w)}).box === 1""", timeout=3)
check('28e the comparison: accents only = close with the word marked, the kind of apostrophe never counts, a missing word marked',
      f"""(a => a.close && !a.exact && a.marks.join() === 'accent,ok')({W}.dictCheck("L'été arrive.", "l'ete arrive"))
          && {W}.dictCheck("L’homme marche — vite.", "l'homme marche vite").exact
          && {W}.dictCheck('The cat sat on the mat.', 'the cat on a mat').marks.join() === 'ok,ok,miss,ok,miss,ok'""")
check('28f no error so far', "window.__gErrors.length === 0 || JSON.stringify(window.__gErrors)")
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list'", timeout=3)
# «Сходинки» (owner 2026-12-12, «Так, роби «Сходинки»»): each word gets the exercise of its level, easiest first
c.js("window.__said = []; document.querySelector('.mw-mode[data-mode=\"steps\"]').click(); 1")
STEP_DOM = ("({ choice: () => !!document.querySelector('.mw-options .mw-option'), cloze: () => !!document.querySelector('.mw-gap'),"
            " build: () => !!document.querySelector('.mw-build-bank'), type: () => !!document.querySelector('input.mw-type'),"
            " dictation: () => !!document.querySelector('textarea.mw-dict-input') })")
NAMES = "({ choice: 'Вибери переклад', cloze: 'Пропущене слово', build: 'Збери речення', type: 'Почуй і напиши', dictation: 'Диктант' })"
check('29 «Сходинки»: the practice round of every word being learned, the first word in the game of its step, labelled «Сходинка N з 5»',
      f"""(v => v.practice === 'steps' && v.queue.join() === {W}.pool().join() && {W}.steps.includes(v.step)
            && {STEP_DOM}[v.step]() && document.querySelector('.mw').dataset.step === v.step
            && document.querySelector('.mw-ladder-label').textContent === 'Сходинка ' + ({W}.steps.indexOf(v.step) + 1) + ' з 5: ' + {NAMES}[v.step]
            && ({W}.get(v.queue[0]).box > 1 || v.step === 'choice' || v.step === 'type'))({W}.view())""", timeout=3)
check('29b the ladder: levels 0-1 «Вибери переклад», 2 «Пропущене слово», 3 «Збери речення», 4 «Почуй і напиши», 5-6 «Диктант»; a game that does not fit gives way to the one below',
      f"""(f => {{ const all = {{ choice: true, cloze: true, build: true, dictation: true }};
            return [0, 1, 2, 3, 4, 5, 6].map(b => f(b, all)).join() === 'choice,choice,cloze,build,type,dictation,dictation'
              && [0, 2, 3, 5].map(b => f(b, {{}})).join() === 'type,type,type,type'
              && f(3, {{ choice: true, cloze: true }}) === 'cloze' && f(5, {{ choice: true }}) === 'type' && f(2, {{ choice: true }}) === 'choice'; }})({W}.stepFor)""")
c.js("document.querySelector('.mw-back').click(); 1")
c.wait(f"{W}.view().mode === 'list' && !document.querySelector('.mw').dataset.step && !document.querySelector('.mw').dataset.practice", timeout=3)
check('29c no error so far', "window.__gErrors.length === 0 || JSON.stringify(window.__gErrors)")

# ---------------------------------------------------------------- repetitions and mastery (owner 2026-12-11: «До слів потрібно додати
# повторення та рівень засвоєння. Після досягнення рівня засвоєння слово більше не повторювати»; 6 levels kept)
check('21 every row shows its level as 6 steps and its counts; the mastered word is marked, with «Повернути у вивчення»',
      f"""[...document.querySelectorAll('.mw-row')].every(li => li.querySelectorAll('.mw-steps .mw-step').length === 6
            && (r => li.querySelector('.mw-reps').textContent === 'Повторень: ' + (r.reviews || 0) + ', правильно: ' + {W}.right(r.id)
              && li.querySelectorAll('.mw-step-on').length === (r.learned ? 6 : r.box || 0) && li.classList.contains('mw-row-mastered') === !!r.learned
              && li.querySelector('.mw-know').textContent === (r.learned ? 'Повернути у вивчення' : 'Вже знаю'))({W}.get(li.dataset.id)))
          && document.querySelector('.mw-row[data-id=\"fr|lune\"] .mw-meta').textContent.endsWith('Засвоєно')""")
c.js("(s => { s.value = 'mastered'; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-state')); 1")
check('21b the filter «Засвоєні» lists only the mastered word', "[...document.querySelectorAll('.mw-row')].map(li => li.dataset.id).join() === 'fr|lune'")
c.js("(s => { s.value = 'learning'; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-state')); 1")
check('21c ... «Вчу» lists the others', "document.querySelectorAll('.mw-row').length > 3 && !document.querySelector('.mw-row[data-id=\"fr|lune\"]')")
c.js("(s => { s.value = ''; s.dispatchEvent(new Event('change')); })(document.querySelector('.mw-state')); 1")
c.js("document.querySelector('.mw-row[data-id=\"en|window\"] .mw-know').click(); 1")
check('22 «Вже знаю» masters the word at once: never due, out of practice, and out of the games',
      f"(r => r.learned && r.box === 6 && r.due === '')({W}.get('en|window')) && !{W}.due().includes('en|window') && !{W}.pool(50).includes('en|window') && {W}.masteredWords('en').includes('window')"
      f" && document.querySelector('.mw-row[data-id=\"en|window\"]').classList.contains('mw-row-mastered')", timeout=3)
words = run("readerGameWords('en', 60).then(l => l.map(x => x.word).join())")
assert 'window' not in words.split(',') and 'garden' in words.split(','), words
print('PASS 22b the games no longer play the mastered word (garden still there)', flush=True)
c.js("document.querySelector('.mw-row[data-id=\"en|window\"] .mw-know').click(); 1")
check('22c «Повернути у вивчення»: new again, due today, back in practice', f"(r => !r.learned && r.box === 0 && r.due === {W}.today())({W}.get('en|window')) && {W}.due().includes('en|window') && {W}.pool(50).includes('en|window')", timeout=3)
words = run("readerGameWords('en', 60).then(l => l.map(x => x.word).join())")
assert 'window' in words.split(','), words
print('PASS 22d ... and in the games again', flush=True)
r0 = c.js(f"{W}.right('en|window')")
run(W + ".answer('en|window', 'again')")
check('23 «Не знаю» adds a review but not a right answer', f"{W}.right('en|window') === {r0}")
run(W + ".answer('en|window', 'know')")
check('23b «Знаю» adds a right answer', f"{W}.right('en|window') === {r0} + 1")
c.js("closeReaderGame(); 1")
c.wait("!document.getElementById('games-dialog').open && !document.querySelector('#games-dialog .mw')", timeout=5)
c.js("window.__fetches = 0; openFullMenu(); document.getElementById('btn-game-words').click(); 1")   # the games above may load a dictionary; check 15 is about the list
c.wait(f"!!{W}.view() && {W}.view().mode === 'list'", timeout=10)
c.call('Input.dispatchKeyEvent', type='keyDown', key='Escape', code='Escape', windowsVirtualKeyCode=27)
c.call('Input.dispatchKeyEvent', type='keyUp', key='Escape', code='Escape', windowsVirtualKeyCode=27)
check('14 Escape closes the list', "!document.getElementById('games-dialog').open", timeout=3)
check('15 the list itself makes no network request and logs no error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
print('ALL PASS')
