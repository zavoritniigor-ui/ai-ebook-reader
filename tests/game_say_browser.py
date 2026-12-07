# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Вимова» game (js/game-say.js, owner 2026-12-07: «спочатку гру … перевірка вимови … тільки для розробника»).

In the «Ігри» menu for everyone; only the owner (or a trial) may check, others see why not. The game shows a sentence (French or
English; starter set, the open book's page, or the reader's «hard» ones); 🔊 asks /api/speech/speak for Microsoft's voice
first ({engine:'azure'}) and falls back to the browser's voice; 🎤 records (a stub here) and sends the WAV to /api/pronounce
with the language and the sentence; the answer colours every word (green / yellow / red, a skipped word struck out, extra
words listed), a tap on a word shows its sounds, plays the model word and the reader's own take; a low score puts the sentence
into «hard» and its weak words into the word bank («Слова»: drilled one by one, a word leaves after two 85+ in a row); the next
try shows last time → now. Live: while recording, each pause sends the audio so far (partial=1) and the words said so far take
their colour, the next word carries the cursor, words not reached yet are not «skipped». Replay lights each word as it plays.
Trial: checks left today; none left → the subscription note and the microphone is off. No console error.
"""
import json, os, subprocess, sys, time
from browser_cdp import CDP

# The server side first (functions/api/pronounce.js): CI runs this suite, and .github/ may not be changed by a PR.
_unit = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pronounce_proxy_test.mjs')], capture_output=True, text=True)
print(_unit.stdout[-600:], flush=True)
if _unit.returncode != 0:
    print(_unit.stderr[-2000:], file=sys.stderr); raise SystemExit('pronounce_proxy_test.mjs failed')

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__gameSay"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }""")
G = "window.__gameSay.game()"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; applyI18n(); 1")

# The network of this game, faked: status, the check and the voice. Every request is logged.
c.js("""(() => {
  window.__net = []; window.__said = []; window.__status = { visible: true, available: true, owner: true, trial: null, month: { usedSec: 600, freeSec: 18000 }, live: true };
  window.__reply = null;
  window.speakInLang = (text, lang) => { window.__said.push([text, lang]); };
  const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
  window.__gameSay.cfg.fetch = async (url, init = {}) => {
    const u = String(url); window.__net.push({ u, method: init.method || 'GET', body: init.body });
    if (u.startsWith('/api/speech/speak')) return new Response('no', { status: 503 });
    if (u.startsWith('/api/pronounce') && (init.method || 'GET') === 'GET') return J(window.__status);
    if (u.startsWith('/api/pronounce')) { const r = typeof window.__reply === 'function' ? window.__reply(u) : window.__reply; return J(r.body, r.status || 200); }
    return new Response('?', { status: 404 });
  };
  window.__gameSay.cfg.recorder = async () => window.__gameSay.encodeWav(new Float32Array(16000), 16000);
  return 1; })()""")

# ---------------------------------------------------------------- always in the menu; the server decides who checks
c.js("window.__status = { visible: false, available: false, owner: false, configured: true, trial: null, month: null }; openFullMenu(); 1"); time.sleep(0.3)
check('1 the row «Вимова» is in the menu for everyone, with the microphone icon', """(() => { const b = document.getElementById('btn-game-say');
  return !!b && b.querySelector('.mr-title').textContent === 'Вимова' && !!b.querySelector('use[href="#i-mic"]') && !!document.getElementById('btn-game-pairs'); })()""")
c.js("localStorage.setItem('reader_game_say_src', 'starter'); localStorage.setItem('reader_game_say_lang', 'fr'); document.getElementById('btn-game-say').click(); 1")
check('1b not the owner, no trial: listening works, the microphone is off, and it says the check is for the developer for now',
      "(() => { const n = document.querySelector('.gs-note'); return !!n && !n.hidden && n.textContent.includes('лише для розробника') && document.querySelector('.gs-mic').disabled && !document.querySelector('.gs-listen').disabled; })()", timeout=3)
c.js("document.getElementById('games-dialog').close(); window.__status = { visible: false, available: false, owner: true, configured: false, trial: null, month: null }; 1"); time.sleep(0.3)
c.js("document.getElementById('btn-game-say').click(); 1")
check('1c the owner without the Azure key on the site: the game opens and names the missing key',
      "(() => { const n = document.querySelector('.gs-note'); return !!n && n.textContent.includes('AZURE_SPEECH_KEY') && document.querySelector('.gs-mic').disabled; })()", timeout=3)
c.js("document.getElementById('games-dialog').close(); window.__status = { visible: true, available: true, owner: true, configured: true, trial: null, month: { usedSec: 600, freeSec: 18000 }, live: true }; 1"); time.sleep(0.3)
check('1d nothing was sent to the checker so far', "window.__net.filter(n => n.method === 'POST').length === 0")

# ---------------------------------------------------------------- the game
c.js("localStorage.setItem('reader_game_say_src', 'starter'); localStorage.setItem('reader_game_say_lang', 'fr'); document.getElementById('btn-game-say').click(); 1")
check('2 the game opens with a French starter sentence, its words as buttons', f"""(() => {{ const g = {G}; return !!g && g.lang === 'fr' && g.src === 'starter'
  && g.sentence === window.__gameSay.STARTER.fr[0] && document.querySelectorAll('.gs-word').length === 4; }})()""", timeout=3)
check('2b the owner sees this month\'s minutes against the free 300', "document.querySelector('.gs-note').textContent.includes('10 / 300')", timeout=3)
c.js("document.querySelector('.gs-listen').click(); 1")
check('3 🔊 asks Microsoft\'s voice first, then the browser voice when the server says no', """(() => { const s = window.__net.find(n => n.u === '/api/speech/speak');
  return !!s && JSON.parse(s.body).engine === 'azure' && JSON.parse(s.body).lang === 'fr' && window.__said.length === 1 && window.__said[0][1] === 'fr'; })()""", timeout=3)

c.js("""window.__reply = { body: { ok: true, lang: 'fr-FR', seconds: 2, trial: null, scores: { pron: 58, accuracy: 55, fluency: 80, completeness: 75, prosody: null },
  words: [ { word: 'bonjour', accuracy: 92, error: 'None', offset: 100, duration: 400, phonemes: [ { p: '', score: 95, said: '' }, { p: '', score: 88, said: '' } ] },
           { word: 'comment', accuracy: 66, error: 'Mispronunciation', offset: 600, duration: 300, phonemes: [ { p: '', score: 50, said: '' } ] },
           { word: 'allez', accuracy: 0, error: 'Omission', offset: null, duration: null, phonemes: [] },
           { word: 'euh', accuracy: null, error: 'Insertion', phonemes: [] },
           { word: 'vous', accuracy: 40, error: 'Mispronunciation', offset: 1200, duration: 300, phonemes: [] } ] } }; window.__final = window.__reply; 1""")
c.js("document.querySelector('.gs-mic').click(); 1")
check('4 🎤 sends the WAV with the language and the sentence', """(() => { const p = window.__net.find(n => n.method === 'POST' && n.u.startsWith('/api/pronounce'));
  if (!p) return false; const q = new URL(p.u, location.href).searchParams;
  return q.get('lang') === 'fr' && q.get('ref') === window.__gameSay.STARTER.fr[0] && p.body instanceof ArrayBuffer && p.body.byteLength === 44 + 32000; })()""", timeout=3)
check('5 the words are coloured by score: green, yellow, struck-out red, red', """(() => { const w = [...document.querySelectorAll('.gs-word')].map(b => (b.dataset.band || '') + (b.classList.contains('is-omitted') ? '-' : ''));
  return JSON.stringify(w) === JSON.stringify(['good', 'fair', 'bad-', 'bad']) || JSON.stringify(w); })()""", timeout=3)
check('5b the scores: pronunciation 58 first, no empty intonation box', """(() => { const s = [...document.querySelectorAll('.gs-sc')].map(x => x.dataset.k + ':' + x.querySelector('b').textContent);
  return JSON.stringify(s) === JSON.stringify(['pron:58', 'accuracy:55', 'fluency:80', 'completeness:75']) || JSON.stringify(s); })()""")
check('5c the extra word is listed', "!document.querySelector('.gs-extra').hidden && document.querySelector('.gs-extra').textContent.includes('euh')")
c.js("document.querySelectorAll('.gs-word')[0].click(); 1")
check('6 a tap on a word shows its sounds; French sounds have no names, and it says so', """(() => { const d = document.querySelector('.gs-detail');
  return !d.hidden && d.querySelectorAll('.gs-phone').length === 2 && d.querySelector('.gs-phone').textContent.includes('95') && !!d.querySelector('.gs-detail-note'); })()""")
c.js("document.querySelectorAll('.gs-word')[2].click(); 1")
check('6b the skipped word says it was skipped', "document.querySelector('.gs-detail-head').textContent.includes('Пропущене')")
check('7 a score below 70 puts the sentence into «hard»', "JSON.parse(localStorage.getItem('reader_game_say_hard')).fr[0] === window.__gameSay.STARTER.fr[0]")
check('7b its weak words go into the word bank (not the good one); the skipped one too', """(() => { const b = window.__gameSay.wordBank('fr').map(x => x.k).sort();
  return JSON.stringify(b) === JSON.stringify(['allez', 'comment', 'vous']) && window.__gameSay.wordBank('fr').every(x => x.ctx === window.__gameSay.STARTER.fr[0]) || JSON.stringify(b); })()""")
check('7c «Words to practise» lists them as chips, with the button to drill them and the count on «Слова»', """(() => {
  const c = [...document.querySelectorAll('.gs-chip')].map(x => x.textContent);
  return JSON.stringify(c) === JSON.stringify(['comment 66', 'allez', 'vous 40']) && document.querySelector('.gs-weak-head').textContent === 'Слова для тренування'
    && !document.querySelector('.gs-train').hidden && document.querySelector('.gs-train').textContent.includes('(3)')
    && document.querySelector('.gs-srcs button[data-v="words"]').textContent === 'Слова 3' && document.querySelectorAll('.gs-legend span').length === 3 || JSON.stringify(c); })()""")

# replay: the reader's recording, each word lit while it is heard; one word's stretch from the word's card
c.js("""window.__plays = []; window.__gameSay.cfg.playWav = (wav, from, to, onTick) => { const p = { bytes: wav.byteLength, from, to, onTick }; window.__plays.push(p);
  let r; p.done = new Promise(x => { r = x; }); p.stop = () => { onTick && onTick(-1); r(); }; return p; }; 1""")
check('7d «My recording» appears after the check', "!document.querySelector('.gs-replay').hidden && document.querySelector('.gs-replay').textContent.includes('Мій запис')")
c.js("document.querySelector('.gs-replay').click(); window.__plays[0].onTick(700); 1")
check('7e replay plays the whole recording and lights the word heard at 0.7 s («comment»)', """(() => { const p = window.__plays[0], lit = [...document.querySelectorAll('.gs-word.is-playing')].map(b => b.textContent);
  return p.bytes === 44 + 32000 && p.from === 0 && p.to == null && JSON.stringify(lit) === '["comment"]' || JSON.stringify([p.from, p.to, lit]); })()""")
c.js("window.__plays[0].stop(); 1")
check('7f the light goes off at the end', "document.querySelectorAll('.gs-word.is-playing').length === 0")
c.js("document.querySelectorAll('.gs-word')[0].click(); document.querySelector('.gs-say-mine').click(); 1")
check('7g the word card plays the reader\'s own «bonjour» (its stretch of the recording)', "window.__plays.length === 2 && window.__plays[1].from === 20 && window.__plays[1].to === 620 || JSON.stringify(window.__plays.map(p => [p.from, p.to]))")
c.js("window.__said = []; document.querySelector('.gs-say-model').click(); 1")
check('7h ... and the model word', "window.__said.length === 1 && window.__said[0][0] === 'Bonjour' && window.__said[0][1] === 'fr' || JSON.stringify(window.__said)", timeout=3)

# live: the words light up during the reading
c.js("""window.__liveReply = { body: { ok: true, lang: 'fr-FR', seconds: 1, scores: { pron: 70 }, words: [
    { word: 'bonjour', accuracy: 90, error: 'None', phonemes: [] }, { word: 'comment', accuracy: 64, error: 'Mispronunciation', phonemes: [] },
    { word: 'allez', accuracy: 0, error: 'Omission', phonemes: [] }, { word: 'vous', accuracy: 0, error: 'Omission', phonemes: [] } ] } };
  window.__reply = u => u.includes('partial=1') ? window.__liveReply : window.__final;
  window.__liveSeen = null;
  window.__gameSay.cfg.recorder = async ({ partial }) => {
    window.__cursor0 = [...document.querySelectorAll('.gs-word.is-next')].map(b => b.textContent);
    await partial(window.__gameSay.encodeWav(new Float32Array(8000), 16000));
    window.__liveSeen = [...document.querySelectorAll('.gs-word')].map(b => (b.dataset.band || '') + (b.classList.contains('is-omitted') ? '-' : '') + (b.classList.contains('is-next') ? '>' : ''));
    window.__liveState = window.__gameSay.game().state;
    return window.__gameSay.encodeWav(new Float32Array(16000), 16000); };
  window.__net = []; document.querySelector('.gs-mic').click(); 1""")
check('L1 recording: the cursor starts on the first word', "JSON.stringify(window.__cursor0) === '[\"Bonjour\"]' || JSON.stringify(window.__cursor0)", timeout=3)
check('L2 at a pause the audio so far is checked (partial=1)', """(() => { const p = window.__net.filter(n => n.method === 'POST');
  return p.length === 2 && p[0].u.includes('partial=1') && p[0].body.byteLength === 44 + 16000 && !p[1].u.includes('partial=1') || JSON.stringify(p.map(x => x.u)); })()""", timeout=3)
check('L3 while still recording: said words coloured, the next one has the cursor, the rest not marked skipped', """
  window.__liveState === 'recording' && JSON.stringify(window.__liveSeen) === JSON.stringify(['good', 'fair', '>', '']) || JSON.stringify([window.__liveState, window.__liveSeen])""", timeout=3)
check('L4 the final check replaces the live colours', """(() => { const w = [...document.querySelectorAll('.gs-word')].map(b => (b.dataset.band || '') + (b.classList.contains('is-omitted') ? '-' : '') + (b.classList.contains('is-next') ? '>' : ''));
  return window.__gameSay.game().state === 'done' && window.__gameSay.game().live === 1 && JSON.stringify(w) === JSON.stringify(['good', 'fair', 'bad-', 'bad']) || JSON.stringify(w); })()""", timeout=3)
c.js("""window.__gameSay.cfg.recorder = async () => window.__gameSay.encodeWav(new Float32Array(16000), 16000); 1""")

# English: names of sounds and what was said
c.js("document.querySelector('.gs-langs button[data-v=\"en\"]').click(); 1")
check('8 English mode: the English starter sentence', f"{G}.lang === 'en' && {G}.sentence === window.__gameSay.STARTER.en[0]", timeout=2)
c.js("""window.__reply = { body: { ok: true, lang: 'en-US', seconds: 2, scores: { pron: 90, accuracy: 90, fluency: 95, completeness: 100, prosody: 85 },
  words: ['good','morning','how','are','you','today'].map((w, i) => ({ word: w, accuracy: i === 1 ? 62 : 95, error: i === 1 ? 'Mispronunciation' : 'None',
    phonemes: i === 1 ? [ { p: 'm', score: 98, said: 'm' }, { p: 'ɔ', score: 45, said: 'o' } ] : [] })) } };
  document.querySelector('.gs-mic').click(); 1""")
check('8b English sounds are named and show what was heard instead', """(() => { document.querySelectorAll('.gs-word')[1].click(); const p = [...document.querySelectorAll('.gs-phone')].map(x => x.textContent);
  return p.length === 2 && p[0] === '/m/ 98' && p[1].includes('/ɔ/ 45') && p[1].includes('/o/') && !document.querySelector('.gs-detail-note') || JSON.stringify(p); })()""", timeout=3)
c.js("document.querySelector('.gs-mic').click(); 1")
check('8c the next try shows last time → now', "document.querySelector('.gs-status').textContent.includes('90 → 90')", timeout=3)

# «hard» list
c.js("document.querySelector('.gs-langs button[data-v=\"fr\"]').click(); document.querySelector('.gs-srcs button[data-v=\"hard\"]').click(); 1")
check('9 «Складні» holds the French sentence scored 58', f"{G}.src === 'hard' && {G}.sentence === window.__gameSay.STARTER.fr[0]", timeout=2)
c.js("""window.__reply = { body: { ok: true, lang: 'fr-FR', seconds: 2, scores: { pron: 91, accuracy: 91, fluency: 90, completeness: 100 }, words: [] } };
  document.querySelector('.gs-mic').click(); 1""")
check('9b scored 91 now: it leaves «hard»', "JSON.parse(localStorage.getItem('reader_game_say_hard')).fr.length === 0", timeout=3)

# «Слова»: the word bank drilled one word at a time
c.js("document.querySelector('.gs-srcs button[data-v=\"words\"]').click(); 1")
check('W1 «Слова»: one word, big, with the sentence it came from', f"""(() => {{ const g = {G}; return g.src === 'words' && g.sentence === window.__gameSay.wordBank('fr')[0].w
  && document.querySelector('.gs-sentence').classList.contains('is-word') && document.querySelectorAll('.gs-word').length === 1
  && !document.querySelector('.gs-ctx').hidden && document.querySelector('.gs-ctx').textContent.includes(window.__gameSay.STARTER.fr[0])
  && document.querySelector('.gs-count').textContent === '1 / 3'; }})()""", timeout=2)
c.js("""window.__w = window.__gameSay.game().sentence;
  window.__reply = { body: { ok: true, lang: 'fr-FR', seconds: 1, scores: { pron: 92, accuracy: 92 }, words: [ { word: window.__w, accuracy: 92, error: 'None', phonemes: [] } ] } };
  window.__net = []; document.querySelector('.gs-mic').click(); 1""")
check('W2 the word alone goes to the check as the reference', """(() => { const p = window.__net.find(n => n.method === 'POST');
  return !!p && new URL(p.u, location.href).searchParams.get('ref') === window.__w; })()""", timeout=3)
check('W3 scored 92: one more 85+ and it is mastered', "document.querySelector('.gs-status').textContent.includes('ще раз на 85+') && window.__gameSay.wordBank('fr').find(x => x.k === window.__w).streak === 1", timeout=3)
c.js("document.querySelector('.gs-mic').click(); 1")
check('W4 92 again: mastered, it leaves the bank', """document.querySelector('.gs-status').textContent.includes('засвоєне') && !window.__gameSay.wordBank('fr').some(x => x.k === window.__w)
  && window.__gameSay.wordBank('fr').length === 2 && document.querySelector('.gs-srcs button[data-v="words"]').textContent === 'Слова 2'""", timeout=3)
check('W5 a mastered word in a sentence resets nothing else; a new poor score sends a word back', """(() => {
  const o = window.__gameSay.updateWordBank('fr', [{ w: 'Bonjour', k: 'bonjour', score: 50, ctx: 'x' }, { w: 'y', k: 'y', score: 10, ctx: 'x' }]);
  return JSON.stringify(o.added) === '["bonjour"]' && window.__gameSay.wordBank('fr')[0].k === 'bonjour' && !window.__gameSay.wordBank('fr').some(x => x.k === 'y'); })()""")

# errors
c.js("window.__reply = { status: 429, body: { error: 'quota' } }; document.querySelector('.gs-srcs button[data-v=\"starter\"]').click(); document.querySelector('.gs-mic').click(); 1")
check('10 the free hours used up: says so', "document.querySelector('.gs-status').textContent.includes('закінчилися')", timeout=3)
c.js("window.__reply = { body: { ok: false, status: 'NoMatch', seconds: 1 } }; document.querySelector('.gs-mic').click(); 1")
check('10b nothing heard: asks to speak closer', "document.querySelector('.gs-status').textContent.includes('мікрофона')", timeout=3)

# ---------------------------------------------------------------- the trial
c.js("document.getElementById('games-dialog').close(); window.__status = { visible: true, available: true, owner: false, trial: { perDay: 3, left: 1 }, month: null }; 1")
time.sleep(0.3)
c.js("openFullMenu(); 1"); time.sleep(0.3)
c.js("window.__gameSay.refresh().then(() => document.getElementById('btn-game-say').click()); 1")
check('11 a trial visitor sees how many checks are left today', "document.querySelector('.gs-note') && document.querySelector('.gs-note').textContent.includes(': 1')", timeout=3)
c.js("""window.__reply = { body: { ok: true, lang: 'fr-FR', seconds: 2, trial: { perDay: 3, left: 0 }, scores: { pron: 77 }, words: [] } };
  document.querySelector('.gs-mic').click(); 1""")
check('11b the last one used: the subscription note, the microphone is off', """(() => { const n = document.querySelector('.gs-note');
  return n.classList.contains('is-over') && n.textContent.includes('підписці') && document.querySelector('.gs-mic').disabled; })()""", timeout=3)
check('13 no console error', "window.__gErrors.length === 0 || JSON.stringify(window.__gErrors)")
print('ALL GAME SAY CHECKS PASSED')
