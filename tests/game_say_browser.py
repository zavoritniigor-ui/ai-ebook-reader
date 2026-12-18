# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Вимова» on the book's page (js/game-say.js, owner 2026-12-07: «переносимо цю гру на сторінки книжки … маленьке віконечко»).

A tap on a word in the book opens the translation popup; its 🎤 is there only when the server says this device may check (the
owner). «речення ⤢» grows the selection to the sentence; 🎤 closes the popup and opens a small window at the edge of the
screen, away from the passage: 🔊 asks Microsoft's voice (Québec by default for French, {accent:'CA'}), 🎤 records (a stub
here) and sends the WAV to /api/pronounce with lang=fr-ca and the passage; the answer colours every word in the book
(CSS Custom Highlight API, the page text untouched), a skipped word struck out; the window has NO text (owner: «читати … на
сторінках підручника, не в вікні … не насипом … по одному»): it steps through the words that need work one at a time (‹ word % ›,
underlined in the book) with their sounds, the model, the reader's own take and «Перечитати» (the word alone; its colour in the
book follows). Stopping early: the words after the last one heard are «not read», not skipped. Live: at a pause the
words said so far take their colour, the next one is underlined in the book. Replay lights the word heard, in the book too.
Québec / France switch (remembered, France → lang=fr, no accent). A long passage is cut into parts (‹ 1 / N ›). × or Esc closes
the window and takes the colours off the book. The old menu game is gone, its stored lists are removed. No console error.
"""
import base64, json, os, subprocess, sys, time
from browser_cdp import CDP

# The server side first (functions/api/pronounce.js, functions/api/speech): CI runs this suite, and .github/ may not be changed by a PR.
_unit = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pronounce_proxy_test.mjs')], capture_output=True, text=True)
print(_unit.stdout[-600:], flush=True)
if _unit.returncode != 0:
    print(_unit.stderr[-2000:], file=sys.stderr); raise SystemExit('pronounce_proxy_test.mjs failed')

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function' && !!window.__say"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }""")
SENT = "Bonjour, comment allez-vous ?"
BOOK = "# Lecture\n\n" + SENT + "\n\nLa petite fille est heureuse dans le jardin.\n\nGood morning, how are you today?\n"
P = "window.__say.panel()"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def click_xy(x, y):
    for kind in ('mousePressed', 'mouseReleased'):
        c.call('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', clickCount=1)


def tap_word(w):
    pos = c.js(r"""(() => { const w = %s; const walker = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n;
      while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf(w); if (i !== -1) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length);
        const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } } return null; })()""" % json.dumps(w))
    assert pos, ('word not on the page', w)
    click_xy(pos['x'], pos['y'])
    c.wait("els.tooltip.style.display === 'flex'", timeout=8)


def click_el(sel):
    b = c.js("(b => b && ({x: b.left + b.width / 2, y: b.top + b.height / 2}))(document.querySelector(%s)?.getBoundingClientRect())" % json.dumps(sel))
    assert b, ('no element', sel)
    click_xy(b['x'], b['y'])


HL = """(name => CSS.highlights.has(name) ? [...CSS.highlights.get(name)].map(r => r.toString()) : [])"""

c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("""localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); localStorage.setItem('reader_game_say_words', '{}');
  localStorage.setItem('reader_game_say_hard', '{}'); localStorage.setItem('reader_game_say_src', 'book'); 1""")
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
check('0 the old game\'s stored lists are removed', "['reader_game_say_words','reader_game_say_hard','reader_game_say_src'].every(k => localStorage.getItem(k) === null)")
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; applyI18n(); 1")
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('0b no «Вимова» row in the menu any more (the games menu still opens its other games)', "!document.getElementById('btn-game-say') && !!document.getElementById('btn-game-pairs')")
c.js("typeof closeFullMenu === 'function' ? closeFullMenu() : document.getElementById('menu-backdrop')?.click(); 1"); time.sleep(0.3)

# The network of this module, faked: status, the check and the voice. Every request is logged.
c.js("""(() => {
  window.__net = []; window.__said = [];
  window.__reply = null;
  window.speakInLang = (text, lang) => { window.__said.push([text, lang]); };
  const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
  window.__say.cfg.fetch = async (url, init = {}) => {
    const u = String(url); window.__net.push({ u, method: init.method || 'GET', body: init.body });
    if (u.startsWith('/api/speech/speak')) return new Response('no', { status: 503 });
    if (u.startsWith('/api/pronounce') && (init.method || 'GET') === 'GET') return J({ visible: false, available: false, owner: false, configured: true });
    if (u.startsWith('/api/pronounce')) { const r = typeof window.__reply === 'function' ? window.__reply(u) : window.__reply; return J(r.body, r.status || 200); }
    return new Response('?', { status: 404 });
  };
  window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(16000), 16000);
  window.__say.setStatus({ visible: false, available: false, owner: false, configured: true, trial: null, month: null });
  return 1; })()""")

b64 = base64.b64encode(BOOK.encode()).decode()
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'lecture.md',{lastModified:%d}))" % (json.dumps(b64), int(time.time())))
c.wait("els.pages.textContent.includes('comment allez')", timeout=20)
time.sleep(0.8)
if not c.js('state.translateMode'):
    c.js('els.translateBtn.click()'); time.sleep(0.3)
c.js("state.targetLang='uk'; window.translateText && (window.__tr = 1); 1")

# ---------------------------------------------------------------- the button: only where the server allows a check
tap_word('comment')
check('1 not the owner: no 🎤 in the popup', "document.getElementById('tt-say-btn').hidden === true")
c.js("""window.__say.setStatus({ visible: true, available: true, owner: true, configured: true, trial: null, month: { usedSec: 600, freeSec: 18000 }, live: true }); 1""")
check('1b the owner: 🎤 in the popup for a French word', "!document.getElementById('tt-say-btn').hidden && document.getElementById('tt-say-btn').getBoundingClientRect().width > 0")
c.js("els.ttExpandBtn.click(); 1"); time.sleep(0.4)
c.js("els.ttExpandBtn.click(); 1")
c.wait("els.ttOriginal.textContent.trim() === %s" % json.dumps(SENT), timeout=8)
check('1c «речення ⤢» grew the selection to the sentence; 🎤 still there', "!document.getElementById('tt-say-btn').hidden")
click_el('#tt-say-btn')
check('2 🎤 opens the window for the sentence; the popup is gone', f"""(() => {{ const p = {P}; return !!p && p.ref === {json.dumps(SENT)} && p.lang === 'fr' && p.book === true
  && p.parts === 1 && els.tooltip.style.display === 'none' && !!document.getElementById('say-panel'); }})()""", timeout=3)
check('2b French: Québec by default, the Québec / France switch is shown', f"{P}.accent === 'ca' && !document.querySelector('.sp-accent').hidden && document.querySelector('.sp-accent [aria-checked=\"true\"]').textContent === 'Квебек'")
check('2c the window does not cover the passage, is small and has no text of the passage in it',
      """(() => { const r = document.getElementById('say-panel').getBoundingClientRect(); const w = document.querySelectorAll('#say-panel .gs-word, #say-panel .sp-text').length;
  let s = null; const walker = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n;
  while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf('Bonjour'); if (i !== -1) { const x = document.createRange(); x.setStart(n, i); x.setEnd(n, i + 7); s = x.getBoundingClientRect(); break; } }
  return !!s && (r.top >= s.bottom || r.bottom <= s.top) && r.width <= 440 && w === 0 || JSON.stringify([r, s, w]); })()""")
check('2d the owner sees this month\'s minutes against the free 300', "document.querySelector('#say-panel .gs-note').textContent.includes('10 / 300')")
c.js("document.querySelector('#say-panel .gs-listen').click(); 1")
check('3 🔊 asks Microsoft\'s Québec voice first, then the browser voice when the server says no', """(() => { const s = window.__net.find(n => n.u === '/api/speech/speak');
  if (!s) return false; const b = JSON.parse(s.body); return b.engine === 'azure' && b.lang === 'fr' && b.accent === 'CA' && window.__said.length === 1 && window.__said[0][1] === 'fr'; })()""", timeout=3)

c.js("""window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 2, trial: null, scores: { pron: 58, accuracy: 55, fluency: 80, completeness: 75, prosody: null },
  words: [ { word: 'bonjour', accuracy: 92, error: 'None', offset: 100, duration: 400, phonemes: [ { p: '', score: 95, said: '' }, { p: '', score: 88, said: '' } ] },
           { word: 'comment', accuracy: 66, error: 'Mispronunciation', offset: 600, duration: 300, phonemes: [ { p: '', score: 50, said: '' } ] },
           { word: 'allez', accuracy: 0, error: 'Omission', offset: null, duration: null, phonemes: [] },
           { word: 'euh', accuracy: null, error: 'Insertion', phonemes: [] },
           { word: 'vous', accuracy: 40, error: 'Mispronunciation', offset: 1200, duration: 300, phonemes: [] } ] } }; window.__final = window.__reply; 1""")
c.js("window.__say.cfg.live = false; document.querySelector('#say-panel .gs-mic').click(); 1")
check('4 🎤 sends the WAV with lang=fr-ca and the sentence', f"""(() => {{ const p = window.__net.find(n => n.method === 'POST' && n.u.startsWith('/api/pronounce'));
  if (!p) return false; const q = new URL(p.u, location.href).searchParams;
  return q.get('lang') === 'fr-ca' && q.get('ref') === {json.dumps(SENT)} && p.body instanceof ArrayBuffer && p.body.byteLength === 44 + 32000; }})()""", timeout=3)
check('5 the window steps through the words that need work, one at a time, the WORST first (skipped = 0)', f"""(() => {{ const p = {P};
  return p.state === 'done' && JSON.stringify(p.weak) === JSON.stringify(['allez', 'vous 40%', 'comment 66%']) && p.shown === 'allez'
    && document.querySelector('#say-panel .sp-wtext').textContent === 'allez' && document.querySelector('#say-panel .sp-wscore').textContent === 'Пропущене слово'
    && document.querySelector('#say-panel .sp-wcount').textContent === '1 / 3' || JSON.stringify(p); }})()""", timeout=3)
check('5b the BOOK: each word under its colour, the skipped one struck out', f"""(() => {{ const h = {HL};
  return JSON.stringify([h('say-good'), h('say-fair'), h('say-omit'), h('say-bad')]) === JSON.stringify([['Bonjour'], ['comment'], ['allez'], ['vous']]) || JSON.stringify([h('say-good'), h('say-fair'), h('say-omit'), h('say-bad')]); }})()""")
check('5c the book text itself is not rewrapped', "els.pages.textContent.includes(%s)" % json.dumps(SENT))
check('5d the scores: pronunciation 58 first, no empty intonation box; the extra word listed', """(() => { const s = [...document.querySelectorAll('#say-panel .gs-sc')].map(x => x.dataset.k + ':' + x.querySelector('b').textContent);
  return JSON.stringify(s) === JSON.stringify(['pron:58%', 'accuracy:55%', 'fluency:80%', 'completeness:75%']) && document.querySelector('#say-panel .gs-extra').textContent.includes('euh') || JSON.stringify(s); })()""")
check('5e the word shown is underlined in the book', f"JSON.stringify({HL}('say-sel')) === JSON.stringify(['allez'])")
c.js("document.querySelector('#say-panel .sp-wnext').click(); 1")
check('5e2 › the next word: «vous» 40%, underlined in the book', f"{P}.shown === 'vous' && document.querySelector('#say-panel .sp-wscore').textContent === '40%' && JSON.stringify({HL}('say-sel')) === JSON.stringify(['vous'])")
c.js("document.querySelector('#say-panel .sp-wprev').click(); document.querySelector('#say-panel .sp-wprev').click(); 1")
check('5e3 ‹ back to the first; it cannot go before it', f"{P}.shown === 'allez' && document.querySelector('#say-panel .sp-wprev').disabled")
c.js("document.querySelector('#say-panel .sp-wnext').click(); document.querySelector('#say-panel .sp-wnext').click(); 1")
check('5e4 the third: «comment» 66%', f"{P}.shown === 'comment'")
check('5f the minutes used grow by the seconds Azure heard', "document.querySelector('#say-panel .gs-note').textContent.includes('10 / 300')")

# a word: sounds, model, own take, re-read
c.js("""window.__plays = []; window.__say.cfg.playWav = (wav, from, to, onTick) => { const p = { bytes: wav.byteLength, from, to, onTick }; window.__plays.push(p);
  let r; p.done = new Promise(x => { r = x; }); p.stop = () => { onTick && onTick(-1); r(); }; return p; }; 1""")
check('6 under the word: its sounds (French: not named, and it says so), the model, my version, «Перечитати»', """(() => { const d = document.querySelector('#say-panel .gs-detail');
  return !d.hidden && d.querySelectorAll('.gs-phone').length === 1 && d.querySelector('.gs-phone').textContent.includes('50%') && !!d.querySelector('.gs-detail-note')
    && !!d.querySelector('.gs-reread') && !!d.querySelector('.gs-say-mine'); })()""")
c.js("document.querySelector('#say-panel .gs-say-mine').click(); 1")
check('6b the reader\'s own «comment» (its stretch of the recording)', "window.__plays.length === 1 && window.__plays[0].from === 520 && window.__plays[0].to === 1020 || JSON.stringify(window.__plays.map(p => [p.from, p.to]))")
c.js("window.__plays[0].stop(); 1"); time.sleep(0.2)
c.js("document.querySelector('#say-panel .gs-replay').click(); window.__plays[1].onTick(700); 1")
check('7 «My recording» lights the word heard at 0.7 s («comment») in the book', f"JSON.stringify({HL}('say-play')) === JSON.stringify(['comment']) || JSON.stringify({HL}('say-play'))")
c.js("window.__plays[1].stop(); 1")
check('7b the light goes off at the end', f"{HL}('say-play').length === 0")

c.js("""window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 1, scores: { pron: 92, accuracy: 92 }, words: [ { word: 'vous', accuracy: 92, error: 'None', phonemes: [] } ] } };
  window.__net = []; document.querySelector('#say-panel .sp-wprev').click(); document.querySelector('#say-panel .gs-reread').click(); 1""")
check('8 «Перечитати»: the word alone, a way back to the passage, the word marked in the book', f"""(() => {{ const p = {P};
  return p.word === 'vous' && p.ref === 'vous' && !document.querySelector('#say-panel .sp-word-mode').hidden && document.querySelector('#say-panel .sp-word-big').textContent === 'vous'
    && JSON.stringify({HL}('say-sel')) === '["vous"]'; }})()""")
check('8b «🎤 Перечитати» records at once (no second tap): the word alone goes to the check', """(() => { const p = window.__net.find(n => n.method === 'POST'); return !!p && new URL(p.u, location.href).searchParams.get('ref') === 'vous'; })()""", timeout=3)
check('8c scored 92: «vous» turns green in the book', f"(() => {{ const h = {HL}; return h('say-good').includes('vous') && !h('say-bad').includes('vous') || JSON.stringify([h('say-good'), h('say-bad')]); }})()", timeout=3)
c.js("document.querySelector('#say-panel .sp-back').click(); 1")
check('8d back to the passage: «vous» stays in the list with ✓ (92%), the head counts it', f"""(() => {{ const p = {P}; return document.querySelector('#say-panel .sp-word-mode').hidden
  && JSON.stringify(p.weak) === JSON.stringify(['allez', 'vous 92%', 'comment 66%']) && p.shown === 'vous' && document.querySelector('#say-panel .sp-wscore').textContent === '92% ✓'
  && document.querySelector('#say-panel .gs-weak-head').textContent.includes('✓ виправлено 1 / 3') || JSON.stringify([p.weak, p.shown, document.querySelector('#say-panel .gs-weak-head').textContent]); }})()""")
c.js("window.__net = []; document.querySelector('#say-panel .gs-say-slow').click(); 1")
check('8e 🐢 Повільно: the word in Microsoft\'s voice, slowly', """(() => { const s = window.__net.find(n => n.u === '/api/speech/speak'); if (!s) return false; const b = JSON.parse(s.body);
  return b.text === 'vous' && b.slow === true && b.accent === 'CA'; })()""", timeout=3)

# live: the words light up during the reading, in the book too
c.js("""window.__liveReply = { body: { ok: true, lang: 'fr-CA', seconds: 1, scores: { pron: 70 }, words: [
    { word: 'bonjour', accuracy: 90, error: 'None', phonemes: [] }, { word: 'comment', accuracy: 64, error: 'Mispronunciation', phonemes: [] },
    { word: 'allez', accuracy: 0, error: 'Omission', phonemes: [] }, { word: 'vous', accuracy: 0, error: 'Omission', phonemes: [] } ] } };
  window.__reply = u => u.includes('partial=1') ? window.__liveReply : window.__final;
  window.__say.cfg.live = true;
  window.__say.cfg.recorder = async ({ partial }) => {
    window.__cursor0 = """ + HL + """('say-next');
    await partial(window.__say.encodeWav(new Float32Array(8000), 16000));
    window.__liveBook = [""" + HL + """('say-good'), """ + HL + """('say-fair'), """ + HL + """('say-next'), """ + HL + """('say-omit')];
    window.__liveState = window.__say.panel().state;
    return window.__say.encodeWav(new Float32Array(16000), 16000); };
  window.__net = []; document.querySelector('#say-panel .gs-mic').click(); 1""")
check('L1 recording: the cursor starts on the first word in the book', "JSON.stringify(window.__cursor0) === '[\"Bonjour\"]' || JSON.stringify(window.__cursor0)", timeout=3)
check('L2 at a pause the audio so far is checked (partial=1), then the whole', """(() => { const p = window.__net.filter(n => n.method === 'POST');
  return p.length === 2 && p[0].u.includes('partial=1') && !p[1].u.includes('partial=1') || JSON.stringify(p.map(x => x.u)); })()""", timeout=3)
check('L3 while still recording: words said coloured in the book, the next one underlined, the rest not marked skipped', """
  window.__liveState === 'recording'
  && JSON.stringify(window.__liveBook) === JSON.stringify([['Bonjour'], ['comment'], ['allez'], []]) || JSON.stringify([window.__liveState, window.__liveBook])""", timeout=3)
check('L4 the final check replaces the live colours', f"""(() => {{ const h = {HL};
  return {P}.state === 'done' && {P}.live === 1 && JSON.stringify([h('say-good'), h('say-fair'), h('say-omit'), h('say-bad')]) === JSON.stringify([['Bonjour'], ['comment'], ['allez'], ['vous']]) && h('say-next').length === 0 || JSON.stringify(h('say-omit')); }})()""", timeout=3)
# stopping early: the rest was not read, not skipped
c.js("""window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 1, scores: { pron: 40, accuracy: 85, completeness: 40 }, words: [
    { word: 'bonjour', accuracy: 90, error: 'None', phonemes: [] }, { word: 'comment', accuracy: 62, error: 'Mispronunciation', phonemes: [] },
    { word: 'allez', accuracy: 0, error: 'Omission', phonemes: [] }, { word: 'vous', accuracy: 0, error: 'Omission', phonemes: [] } ] } };
  window.__say.cfg.live = false; document.querySelector('#say-panel .gs-mic').click(); 1""")
check('S1 stopped after «comment»: «allez vous» are not read (no strike, not to practise), the window says where it stopped', f"""(() => {{ const h = {HL}, p = {P};
  return p.state === 'done' && h('say-omit').length === 0 && !h('say-bad').includes('vous') && JSON.stringify(p.weak) === JSON.stringify(['comment 62%'])
    && document.querySelector('#say-panel .gs-weak-head').textContent.includes('Прочитано до «comment»') || JSON.stringify([h('say-omit'), p.weak]); }})()""", timeout=3)
c.js("window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(16000), 16000); window.__say.cfg.live = false; 1")

# Québec / France
c.js("document.querySelector('#say-panel .sp-accent [data-v=\"fr\"]').click(); window.__net = []; window.__reply = window.__final; document.querySelector('#say-panel .gs-mic').click(); 1")
check('9 France: lang=fr, remembered', """(() => { const p = window.__net.find(n => n.method === 'POST'); return !!p && new URL(p.u, location.href).searchParams.get('lang') === 'fr'
  && localStorage.getItem('reader_say_accent') === 'fr' && window.__say.panel().accent === 'fr'; })()""", timeout=3)
c.js("window.__net = []; document.querySelector('#say-panel .gs-listen').click(); 1")
check('9b ... and the voice without the Québec accent', """(() => { const s = window.__net.find(n => n.u === '/api/speech/speak'); return !!s && !('accent' in JSON.parse(s.body)); })()""", timeout=3)

# errors
c.js("window.__reply = { status: 429, body: { error: 'quota' } }; document.querySelector('#say-panel .gs-mic').click(); 1")
check('10 the free hours used up: says so', "document.querySelector('#say-panel .gs-status').textContent.includes('закінчилися')", timeout=3)
c.js("window.__reply = { body: { ok: false, status: 'NoMatch', seconds: 1 } }; document.querySelector('#say-panel .gs-mic').click(); 1")
check('10b nothing heard: asks to speak closer', "document.querySelector('#say-panel .gs-status').textContent.includes('мікрофона')", timeout=3)

# close
c.js("document.querySelector('#say-panel .sp-close').click(); 1")
check('11 × closes the window and takes the colours off the book', f"!document.getElementById('say-panel') && ['say-good','say-fair','say-bad','say-omit','say-next','say-play','say-sel'].every(n => !CSS.highlights.has(n)) && {P} === null")

# English: no accent switch
tap_word('morning')
c.js("els.ttExpandBtn.click(); 1"); time.sleep(0.4); c.js("els.ttExpandBtn.click(); 1")
c.wait("els.ttOriginal.textContent.trim() === 'Good morning, how are you today?'", timeout=8)
click_el('#tt-say-btn')
check('12 English: no Québec / France switch; lang=en', f"(() => {{ const p = {P}; return !!p && p.lang === 'en' && document.querySelector('.sp-accent').hidden; }})()", timeout=3)
c.js("""window.__net = []; window.__reply = { body: { ok: true, lang: 'en-US', seconds: 2, scores: { pron: 90, accuracy: 90, fluency: 95, completeness: 100, prosody: 85 },
  words: ['good','morning','how','are','you','today'].map((w, i) => ({ word: w, accuracy: i === 1 ? 62 : 95, error: i === 1 ? 'Mispronunciation' : 'None',
    phonemes: i === 1 ? [ { p: 'm', score: 98, said: 'm' }, { p: 'ɔ', score: 45, said: 'o' } ] : [] })) } };
  document.querySelector('#say-panel .gs-mic').click(); 1""")
check('12b lang=en goes to the check', """(() => { const p = window.__net.find(n => n.method === 'POST'); return !!p && new URL(p.u, location.href).searchParams.get('lang') === 'en'; })()""", timeout=3)
check('12c English: the weak «morning» shown, its sounds named with what was heard instead', """(() => { const p = [...document.querySelectorAll('#say-panel .gs-phone')].map(x => x.textContent);
  if (window.__say.panel().shown !== 'morning') return 'shown ' + window.__say.panel().shown;
  return p.length === 2 && p[0] === '/m/ 98%' && p[1].includes('/ɔ/ 45%') && p[1].includes('/o/') && !document.querySelector('#say-panel .gs-detail-note') || JSON.stringify(p); })()""", timeout=3)
c.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1")
check('12d Esc closes the window', "!document.getElementById('say-panel')")

# at most the five worst words of a reading, worst first
c.js("""window.__say.open('Un deux trois quatre cinq six sept.', 'fr'); window.__say.cfg.live = false;
  window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(16000), 16000);
  window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 2, scores: { pron: 30 }, words:
    ['un','deux','trois','quatre','cinq','six','sept'].map((w, i) => ({ word: w, accuracy: [50, 10, 40, 20, 60, 30, 5][i], error: 'Mispronunciation', phonemes: [] })) } };
  document.querySelector('#say-panel .gs-mic').click(); 1""")
check('P1 seven poor words: only the five worst to practise, the worst first', f"JSON.stringify({P}.weak) === JSON.stringify(['sept 5%', 'deux 10%', 'quatre 20%', 'six 30%', 'trois 40%']) || JSON.stringify({P} && {P}.weak)", timeout=3)
c.js("window.__say.close(); 1")

# a long passage: parts of at most 220 characters, cut at sentence ends
check('13 a long passage is cut into parts at sentence ends, nothing lost', """(() => { const s = 'Une phrase assez longue pour remplir une partie entière du texte. '.repeat(9).trim();
  const parts = window.__say.splitPassage(s); const back = parts.map(p => p.text).join(' ');
  return parts.length >= 3 && parts.every(p => p.text.length <= 220 && /\\.$/.test(p.text)) && back === s || JSON.stringify(parts.map(p => p.text.length)); })()""")
check('13b one sentence longer than a part is cut at a comma or a space', """(() => { const s = ('mot, ' + 'autre mot '.repeat(30)).repeat(2).trim();
  const parts = window.__say.splitPassage(s); return parts.length >= 2 && parts.every(p => p.text.length <= 220 && p.text.length > 0) || JSON.stringify(parts.map(p => p.text.length)); })()""")
c.js("window.__say.open('Une phrase assez longue pour remplir une partie entière du texte. '.repeat(9).trim(), 'fr'); 1")
check('13c the window shows ‹ 1 / N › and the first part goes to the check', f"""(() => {{ const p = {P}; return p.parts >= 3 && p.part === 0 && !document.querySelector('#say-panel .gs-nav').hidden
  && document.querySelector('#say-panel .gs-count').textContent === 'Частина 1 / ' + p.parts && p.book === false; }})()""")
c.js("document.querySelector('#say-panel .gs-next').click(); 1")
check('13d › goes to the next part', f"{P}.part === 1 && document.querySelector('#say-panel .gs-count').textContent.startsWith('Частина 2 / ')")
c.js("window.__say.close(); 1")

# a phone
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
time.sleep(0.4)
c.js("window.__say.open(%s, 'fr'); 1" % json.dumps(SENT))
check('14 on a phone the window fits the screen width', "(r => r.left >= 0 && r.right <= innerWidth && r.width >= 300)(document.getElementById('say-panel').getBoundingClientRect())")
c.js("window.__say.close(); 1")
# the take: Azure gets the 16 kHz WAV, «Мій запис» plays the full-quality one; the microphone without the browser's voice filters
c.js("""window.__say.open(%s, 'fr'); window.__say.cfg.live = false;
  window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 1, scores: { pron: 90 }, words: [] } };
  window.__say.cfg.recorder = async () => ({ wav: window.__say.encodeWav(new Float32Array(16000), 16000), play: window.__say.encodeWav(new Float32Array(48000), 48000) });
  window.__net = []; window.__plays = []; document.querySelector('#say-panel .gs-mic').click(); 1""" % json.dumps(SENT))
c.wait("window.__say.panel().state === 'done'", timeout=5)
c.js("document.querySelector('#say-panel .gs-replay').click(); 1")
check('16 Azure gets the 16 kHz take, «Мій запис» plays the full-quality one', """(() => { const p = window.__net.find(n => n.method === 'POST');
  return !!p && p.body.byteLength === 44 + 32000 && window.__plays.length === 1 && window.__plays[0].bytes === 44 + 96000 || JSON.stringify([p && p.body.byteLength, window.__plays.map(x => x.bytes)]); })()""")
c.js("""window.__say.cfg.recorder = null; window.__gum = null;
  navigator.mediaDevices.getUserMedia = async c => { window.__gum = c; throw new Error('denied'); };
  document.querySelector('#say-panel .gs-mic').click(); 1""")
check('16b the microphone is asked WITHOUT noise suppression, echo cancellation and auto gain (they made the take sound muffled)', """(() => { const a = window.__gum && window.__gum.audio;
  return !!a && a.noiseSuppression === false && a.echoCancellation === false && a.autoGainControl === false
    && document.querySelector('#say-panel .gs-status').textContent.includes('мікрофона') || JSON.stringify(window.__gum); })()""", timeout=3)
c.js("window.__say.close(); 1")
c.js("""(async () => { const n = 48000, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 440 * i / 48000);
  const y = await window.__say.resample16k(x, 48000); let p = 0; for (let i = 2000; i < 14000; i++) p = Math.max(p, Math.abs(y[i]));
  window.__rs = [y.length, Math.round(p * 100) / 100]; })(); 1""")
check('16c 48 kHz → 16 kHz by the browser\'s resampler: one second is 16000 samples, a 440 Hz tone keeps its level', "!!window.__rs && window.__rs[0] === 16000 && window.__rs[1] >= 0.45 && window.__rs[1] <= 0.55 || JSON.stringify(window.__rs)", timeout=5)
# owner's 📋 report 2026-12-08: fast taps on 🔊 played over each other, a voice arriving after 🎤 went into the take, a 0.9 s take scored 0
c.js("""window.__say.open('Tu as peut-être rempli le mauvais formulaire.', 'fr'); window.__say.cfg.live = false; window.__said = [];
  const f0 = window.__say.cfg.fetch; window.__f0 = f0;
  window.__say.cfg.fetch = async (url, init = {}) => { if (String(url).startsWith('/api/speech/speak')) { await new Promise(r => setTimeout(r, 300)); return new Response('no', { status: 503 }); } return f0(url, init); };
  const b = document.querySelector('#say-panel .gs-listen'); b.click(); b.click(); b.click(); 1""")
check('V1 three fast taps on 🔊: the sentence is said once, not three voices at once', "window.__said.length === 1 || JSON.stringify(window.__said)", timeout=3)
time.sleep(0.5)
check('V1b ... and no more after a moment', "window.__said.length === 1 || JSON.stringify(window.__said)")
c.js("""window.__said = []; window.__net = []; window.__reply = window.__final;
  window.__say.cfg.recorder = () => new Promise(r => setTimeout(() => r(window.__say.encodeWav(new Float32Array(32000), 16000)), 600));
  document.querySelector('#say-panel .gs-listen').click(); document.querySelector('#say-panel .gs-mic').click(); 1""")
check('V2 🔊 then 🎤 at once: the model voice never plays into the recording', "window.__net.some(n => n.method === 'POST') && window.__said.length === 0 || JSON.stringify([window.__said, window.__net.map(n => n.u)])", timeout=4)
c.js("""window.__say.cfg.fetch = window.__f0; window.__net = [];
  window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(14400), 16000);
  document.querySelector('#say-panel .gs-mic').click(); 1""")
check('V3 a 0.9 s take is not sent (Azure would give 0%) and the window says how to record', """(() => { const st = document.querySelector('#say-panel .gs-status').textContent;
  return st.includes('закороткий') && !window.__net.some(n => n.method === 'POST') && !document.querySelector('#say-panel .gs-mic').disabled || st; })()""", timeout=3)
check('V4 the speech detector has its settings (a comment had swallowed them: no pause, no auto-stop, no live check)', "window.__say.cfg.silenceRms === 0.012 && window.__say.cfg.minSpeechMs === 400")
c.js("window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(16000), 16000); window.__say.close(); 1")
# owner's 📋 report 2026-12-08: the «Як пишеться» game had overwritten four of the window's texts («Послухати ще раз» did not fit,
# «Правильно з першого разу» under the main score); Azure heard none of the words and the window showed four 0% and «skipped» words
check('W1 the window keeps its own texts (no other game overwrites them)', "I18N.gsListen.uk === 'Слухати' && I18N.gsScore.uk !== 'Правильно з першого разу' && I18N.gsNext.uk !== 'Далі' && !!I18N.gwListen && !!I18N.gwScore")
c.js("""window.__say.open('perd sa place de leader du marché', 'fr'); window.__say.cfg.live = false; window.__net = [];
  window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 5, recognized: 'Bonjour tout le monde.', scores: { pron: 0, accuracy: 0, fluency: 0, completeness: 0 },
    words: 'perd sa place de leader du marché'.split(' ').map(w => ({ word: w, accuracy: 0, error: 'Omission', phonemes: [] })) } };
  window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(32000), 16000);
  document.querySelector('#say-panel .gs-mic').click(); 1""")
check('W2 Azure heard none of the words: no 0% boxes and no «skipped» list, the window says what Azure heard', """(() => { const st = document.querySelector('#say-panel .gs-status').textContent;
  return st.includes('не впізнав') && st.includes('Bonjour tout le monde') && document.querySelector('#say-panel .gs-result').hidden && !document.querySelector('#say-panel .gs-replay').hidden || st; })()""", timeout=3)
check('W3 the 📋 report keeps what Azure heard', "window.sayReport().steps.some(x => x[1] === 'check' && x[2] && x[2].heard === 'Bonjour tout le monde.')")
c.js("window.__say.close(); 1")
# the real capture path with a synthetic microphone (a 300 Hz tone): read on the audio thread, nothing lost
c.js("""(async () => { const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.frequency.value = 300; osc.connect(dst); osc.start();
  const gum = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => dst.stream;
  try { window.__readyHit = false; const r = await window.__say.startMic(null, null, () => { window.__readyHit = true; }); await new Promise(x => setTimeout(x, 1500)); r.stop();
    const t = await r.done; window.__cap = { info: t.info, bytes: t.wav.byteLength }; } catch (e) { window.__cap = { error: String(e) }; }
  navigator.mediaDevices.getUserMedia = gum; })(); 1""")
check('M1 the microphone is read by the audio worklet, the whole take arrives, «Говоріть» waits for the first sound', """(() => { const c = window.__cap; if (!c) return false; const i = c.info || {};
  return i.via === 'worklet' && i.audioMs > 1000 && i.audioMs >= i.ranMs * 0.8 && window.__readyHit && c.bytes > 44 + 32000 || JSON.stringify(c); })()""", timeout=8)
# owner, 2026-12-18: «якщо якийсь звук в слові був вимовлений неправильно … виділенням іншим кольором звуку»: Azure scores each French
# sound but names none; js/say-letters.js finds each sound's letters from how many sounds the word had. The letters of a badly said
# sound get their own colour in the book, and the window shows the word's sentence with them, its sounds labelled by their letters.
LETTERS = "La petite fille est heureuse dans le jardin."
c.js("""(() => { const walker = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n;
  while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf(%s); if (i !== -1) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + %d);
    window.__say.open(%s, 'fr', r); return 1; } } return 0; })()""" % (json.dumps(LETTERS), len(LETTERS), json.dumps(LETTERS)))
c.js("""window.__say.cfg.live = false; window.__net = [];
  const ph = (...s) => s.map(x => ({ p: '', score: x, said: '' }));
  window.__reply = { body: { ok: true, lang: 'fr-CA', seconds: 3, scores: { pron: 80, accuracy: 78, fluency: 90, completeness: 100 }, words: [
    { word: 'La', accuracy: 96, error: 'None', phonemes: ph(96, 95) }, { word: 'petite', accuracy: 92, error: 'None', phonemes: ph(90, 92, 94, 90, 93) },
    { word: 'fille', accuracy: 55, error: 'Mispronunciation', phonemes: ph(95, 35, 90) }, { word: 'est', accuracy: 94, error: 'None', phonemes: ph(94) },
    { word: 'heureuse', accuracy: 68, error: 'Mispronunciation', phonemes: ph(90, 90, 55, 92) }, { word: 'dans', accuracy: 95, error: 'None', phonemes: ph(95, 95) },
    { word: 'le', accuracy: 96, error: 'None', phonemes: ph(96, 96) }, { word: 'jardin', accuracy: 93, error: 'None', phonemes: ph(93, 92, 95, 94, 91) } ] } };
  window.__final = window.__reply;
  window.__say.cfg.recorder = async () => window.__say.encodeWav(new Float32Array(32000), 16000);
  document.querySelector('#say-panel .gs-mic').click(); 1""")
check('L1 the BOOK: the letters of the badly said sounds in their own colour («i» of fille, the second «eu» of heureuse)',
      f"JSON.stringify({HL}('say-sound')) === JSON.stringify(['i', 'eu']) || JSON.stringify({HL}('say-sound'))", timeout=3)
check('L1b the right «eu»: the second one of «heureuse»', """(() => { const r = [...CSS.highlights.get('say-sound')][1]; const t = r.startContainer.nodeValue;
  return t.slice(r.startOffset - 4, r.endOffset + 2) === 'heureuse' || t.slice(r.startOffset - 4, r.endOffset + 2); })()""")
check('L2 the window: the word\'s sentence, every word in its colour, the bad sound\'s letters marked', """(() => { const s = document.querySelector('#say-panel .gs-detail .gs-sentence');
  if (!s) return 'no sentence'; const shown = s.querySelector('.gs-sw.is-shown'), marks = [...s.querySelectorAll('mark.gs-sound-bad')].map(m => m.textContent);
  return s.textContent === %s && shown && shown.textContent === 'fille' && shown.dataset.band === 'bad' && JSON.stringify(marks) === '["i","eu"]'
    && s.querySelectorAll('.gs-sw[data-band="good"]').length === 6 || JSON.stringify([s.textContent, marks]); })()""" % json.dumps(LETTERS))
check('L3 the sounds are labelled by their letters (f · i · ll), not «Звук 1, 2, 3», and no «not named» note', """(() => { const d = document.querySelector('#say-panel .gs-detail');
  const p = [...d.querySelectorAll('.gs-phone')].map(x => x.textContent.trim());
  return JSON.stringify(p) === JSON.stringify(['f 95%', 'i 35%', 'll 90%']) && !d.querySelector('.gs-detail-note') || JSON.stringify(p); })()""")
c.js("document.querySelector('#say-panel .sp-wnext').click(); 1")
check('L4 › «heureuse»: eu · r · eu · s, the second «eu» weak', """(() => { const p = [...document.querySelectorAll('#say-panel .gs-phone')].map(x => x.textContent.trim());
  return JSON.stringify(p) === JSON.stringify(['eu 90%', 'r 90%', 'eu 55%', 's 92%']) || JSON.stringify(p); })()""")
c.js("window.__say.close(); 1")
check('L5 closing the window takes the letters\' colour off the book too', "!CSS.highlights.has('say-sound')")
check('R1 the 📋 report carries «Вимова»: status, the button, and the steps (open, taps, the check)', """(() => { const r = window.sayReport(), w = r.steps.map(x => x[1]);
  return r.status.available === true && ['shown', 'hidden'].includes(r.button) && w.includes('open') && w.includes('tap') && w.includes('mic start') && (w.includes('mic failed') || w.includes('check')) || JSON.stringify(r); })()""")
check('15 no console error', "window.__gErrors.length === 0 || JSON.stringify(window.__gErrors)")
print('ALL GAME SAY CHECKS PASSED')
