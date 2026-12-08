# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Local speech engine (js/local-speech.js) wired into speakText/speakInLang.

The local server is replaced by an in-page stub (window.fetch for http://127.0.0.1:8880): /health answers,
/speak returns a short silent WAV or a configured failure. Asserts that:
- with the flag off (default) nothing is requested and the browser voice speaks as before;
- with the flag on and the server healthy, a French/English phrase is sent to /speak with the
  right lang code and played through an Audio element, NOT through speechSynthesis;
- the translation speaker's onEnd fires when the audio ends;
- a server error after the request falls back to speechSynthesis for the same phrase;
- stopping during the request (stopTooltipSpeech) prevents playback;
- an unsupported language (de) never reaches the local server.
Run with the app served on READER_TEST_URL (see tests/README.md).
"""
import os
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP()
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__speakCalls = []; window.__systemLangs = []; window.__localCalls = []; window.__played = []; window.__ended = [];
window.__localErrors = []; addEventListener('error', e => __localErrors.push(e.message));
window.__localMode = 'ok'; // ok | fail | slow | hang
window.__audioMode = 'ok'; window.__fastTimeout = false;
window.__browserDelay = 30; window.__browserCancels = 0;
const originalTimeout = window.setTimeout;
window.setTimeout = (fn, ms, ...args) => originalTimeout(fn, __fastTimeout && ms === 20000 ? 80 : ms, ...args);
window.__healthy = true;
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.startsWith('http://127.0.0.1:8880')) return realFetch(input, init);
  if (url.endsWith('/health')) return new Response(JSON.stringify({ok: true}), {status: __healthy ? 200 : 503});
  const body = JSON.parse(init.body);
  __localCalls.push(body);
  if (__localMode === 'fail') return new Response('{"error":"boom"}', {status: 500});
  const ignoreAbort = __localMode === 'late';
  const delay = __localMode === 'hang' ? 60000 : ['slow', 'late'].includes(__localMode) ? 400 : 20;
  await new Promise((resolve, reject) => {
    const t = setTimeout(resolve, delay);
    init.signal && !ignoreAbort && init.signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); });
  });
  return new Response(silentWav(), {status: 200, headers: {'Content-Type': 'audio/wav'}});
};
function silentWav() {
  const n = 2400, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const s = (o, str) => [...str].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  s(36, 'data'); v.setUint32(40, n * 2, true);
  return new Blob([buf], {type: 'audio/wav'});
}
const origPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  __played.push(this.src.slice(0, 5));
  if (__audioMode === 'hold') return Promise.resolve();
  if (__audioMode === 'fail') {
    queueMicrotask(() => this.onerror && this.onerror(new Event('error')));
    return Promise.reject(new Error('test decode error'));
  }
  return origPlay.call(this);
};
const synth = {
  speaking: false, pending: false, paused: false, onvoiceschanged: null, _cur: null,
  getVoices: () => [{voiceURI: 'fr-fr', name: 'French', lang: 'fr-FR', localService: true},
                    {voiceURI: 'en-us', name: 'English', lang: 'en-US', localService: true},
                    {voiceURI: 'uk-ua', name: 'Ukrainian', lang: 'uk-UA', localService: true}],
  addEventListener() {}, cancel() { __browserCancels++; clearTimeout(this._timer); this.speaking = false; this.pending = false; },
  speak(u) {
    __speakCalls.push(u.text); __systemLangs.push(u.lang); this.speaking = true;
    this._timer = setTimeout(() => { this.speaking = false; if (u.onend) u.onend({}); }, __browserDelay);
  }
};
Object.defineProperty(window, 'speechSynthesis', {configurable: true, value: synth});
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; this.rate = 1; } };
localStorage.setItem('reader_local_speech', '1');
''')
c.call('Page.navigate', url=URL)
try:
    c.wait("document.readyState==='complete' && !document.body.inert && typeof speakInLang==='function' && typeof speakViaLocal==='function'", timeout=30)
except TimeoutError:
    print('Startup diagnostics:', c.js('({url:location.href,ready:document.readyState,inert:document.body.inert,speech:typeof speakViaLocal,errors:window.__localErrors})'))
    raise


def pause(s): c.js(f'new Promise(r => setTimeout(r, {int(s * 1000)}))')


failures = []


def check(name, expression):
    result = c.js(expression)
    print(('PASS ' if result else 'FAIL ') + name)
    if not result:
        failures.append(name)


def user_gesture():
    # Headless Chrome blocks audio.play() until the user has interacted with the page.
    c.call('Input.dispatchMouseEvent', type='mousePressed', x=5, y=5, button='left', clickCount=1)
    c.call('Input.dispatchMouseEvent', type='mouseReleased', x=5, y=5, button='left', clickCount=1)


def reset():
    user_gesture()
    c.js('__speakCalls.length = 0; __systemLangs.length = 0; __localCalls.length = 0; __played.length = 0; __ended.length = 0; __localMode = "ok"; __audioMode = "ok"; __fastTimeout = false; __browserDelay = 30; __browserCancels = 0; __healthy = true; localSpeechHealth = {at: 0, ok: false}; stopTooltipSpeech(); true')
    c.js('refreshLocalSpeech(); true'); pause(0.3)


# 1. Health is advisory and fetched in the background.
reset()
c.js('refreshLocalSpeech(); true'); pause(0.3)
check('health cached as ok', 'localSpeechHealth.ok === true')

# 2. French phrase goes to the local server and plays through Audio, not speechSynthesis.
reset()
c.js('speakInLang("Bonjour, je lis ce livre.", "fr", "translation", 0, () => __ended.push("fr")); true')
pause(0.8)
check('fr sent to /speak with lang fr', '__localCalls.some(b => b.lang === "fr" && b.text.startsWith("Bonjour"))')
check('fr played via audio element', '__played.length >= 1')
check('fr did not use speechSynthesis', '__speakCalls.length === 0')
check('fr onEnd fired on audio end', '__ended.includes("fr")')

# 3. English phrase through speakText (the tooltip speaker path).
reset()
c.js('speakText("This is an English test sentence.", "original", 0, null); true')
pause(0.8)
check('en sent to /speak with lang en', '__localCalls.some(b => b.lang === "en")')
check('en did not use speechSynthesis', '__speakCalls.length === 0')

# 4. Ukrainian always uses the system voice, without any server request.
reset()
c.js('speakInLang("Привіт, це тест українського голосу.", "uk", "translation", 0, null); true')
pause(0.8)
check('Ukrainian popup uses system voice without contacting server', '__localCalls.length === 0 && __played.length === 0 && __systemLangs.join() === "uk-UA"')

# 5. Unsupported language never reaches the local server.
reset()
c.js('speakInLang("Guten Tag.", "de", "translation", 0, null); true')
pause(0.5)
check('de never sent to local server', '__localCalls.length === 0')

# 6. Server error after the request falls back to speechSynthesis for the same phrase.
reset()
c.js('__localMode = "fail"; speakInLang("Bonjour le monde.", "fr", "translation", 0, null); true')
pause(0.8)
check('failed local request falls back to browser voice', '__speakCalls.includes("Bonjour le monde.")')
check('failed local request did not play audio', '__played.length === 0')

# 7. Stopping while the request is in flight prevents playback.
reset()
c.js('__localMode = "slow"; speakInLang("Bonjour, arrêt pendant le chargement.", "fr", "translation", 0, null); true')
pause(0.1)
c.js('stopTooltipSpeech(); true')
pause(0.8)
check('stop during request: no audio played', '__played.length === 0')

# 8. Flag off: nothing reaches the local server, browser voice speaks as before.
reset()
c.js('localStorage.setItem("reader_local_speech", "0"); localSpeechHealth = {at: 0, ok: false}; speakInLang("Bonjour.", "fr", "translation", 0, null); true')
pause(0.6)
check('flag off: no local request', '__localCalls.length === 0')
check('flag off: browser voice speaks', '__speakCalls.includes("Bonjour.")')
c.js('localStorage.setItem("reader_local_speech", "1"); true')

# 9. First tap uses the server even while health is unknown/unavailable.
reset()
c.js('localSpeechHealth = {at: 0, ok: false}; __healthy = false; speakInLang("Bonjour, première lecture.", "fr", "tr"); true')
pause(0.7)
check('first tap requests server before health succeeds', '__localCalls.length === 1 && __played.length === 1 && __speakCalls.length === 0')


def page(text):
    c.js('stopGlobalTTS(); true')
    reset()
    import json
    c.js("state.format = 'pdf'; state.sourceLang = 'fr-FR'; state.altVoices = false; els.pages.innerHTML = '<p></p>'; els.pages.firstChild.textContent = " + json.dumps(text) + "; window.getSelection().removeAllRanges(); true")


# The real startTTS range builder, per-sentence highlight and audio completion chain.
page('Bonjour les amis. Nous lisons un livre.')
c.js('startTTS(); true')
c.wait('__localCalls.length === 2 && !isSpeakingGlobal', timeout=8)
check('whole page reads both sentences locally in order', '__localCalls.map(x => x.text).join("|") === "Bonjour les amis.|Nous lisons un livre." && __speakCalls.length === 0')
check('page completion releases audio and highlight', 'localSpeechAudio === null && (!ttsHighlightSupported() || !CSS.highlights.has(TTS_HL_NAME))')

page('Bonjour les amis. Nous lisons un livre.')
c.js("const n = els.pages.firstChild.firstChild; const r = document.createRange(); r.setStart(n, 18); r.setEnd(n, n.length); window.getSelection().addRange(r); startTTS(); true")
c.wait('__localCalls.length === 1 && !isSpeakingGlobal', timeout=8)
check('selected text reads only its own range through server', '__localCalls.length === 1 && __localCalls[0].text === "Nous lisons un livre." && __speakCalls.length === 0')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__localMode = "slow"; startTTS(); true')
pause(0.1)
c.js('pauseTTS(); true')
pause(0.6)
check('pause cancels pending server response without advancing', 'isSpeakingGlobal && state.ttsPaused && state.ttsIndex === 0 && __played.length === 0 && __speakCalls.length === 0')
c.js('__localMode = "ok"; resumeTTS(); true')
c.wait('__localCalls.length === 3 && !isSpeakingGlobal', timeout=8)
check('resume restarts paused sentence then completes page', '__localCalls[0].text === __localCalls[1].text && __played.length === 2 && __speakCalls.length === 0')

page('Bonjour les amis. Nous lisons un livre. Une belle journée.')
c.js('__localMode = "slow"; startTTS(); true')
pause(0.1)
c.js('stepSentence(1); stepSentence(1); true')
pause(0.8)
check('rapid next discards superseded server speech', '__localCalls.length === 2 && __localCalls[1].text === "Une belle journée." && __played.length === 1 && __speakCalls.length === 0')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__localMode = "slow"; startTTS(); true')
pause(0.1)
c.js('stopGlobalTTS(); true')
pause(0.6)
check('stop prevents late audio, fallback and queue continuation', '!isSpeakingGlobal && __played.length === 0 && __localCalls.length === 1 && __speakCalls.length === 0')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__audioMode = "fail"; startTTS(); true')
c.wait('__speakCalls.length === 2 && !isSpeakingGlobal', timeout=8)
check('decode error plus play rejection falls back once per sentence, without skipping', '__speakCalls.join("|") === "Bonjour les amis.|Nous lisons un livre." && __localCalls.length === 2')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__fastTimeout = true; __localMode = "hang"; startTTS(); true')
c.wait('__speakCalls.length === 2 && !isSpeakingGlobal', timeout=8)
check('hung speech request falls back and offline queue avoids repeated waits', '__localCalls.length === 1 && __played.length === 0 && __speakCalls.join("|") === "Bonjour les amis.|Nous lisons un livre."')
c.js('__fastTimeout = false; true')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__localMode = "slow"; startTTS(); true')
pause(0.1)
c.js('document.getElementById("btn-local-speech").click(); true')
c.wait('__speakCalls.length === 2 && !isSpeakingGlobal', timeout=8)
check('turning local voice off restarts current sentence via browser and finishes queue', '!localSpeechEnabled() && __localCalls.length === 1 && __played.length === 0 && __speakCalls.join("|") === "Bonjour les amis.|Nous lisons un livre."')
c.js('localStorage.setItem("reader_local_speech", "1"); true')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__audioMode = "hold"; startTTS(); true')
c.wait('localSpeechAudio !== null', timeout=5)
c.js('window.__oldEnd = localSpeechAudio.onended; pauseTTS(); __oldEnd(); true')
pause(0.4)
check('late ended event after pause cannot move sentence or restart speech', 'state.ttsPaused && state.ttsIndex === 0 && __localCalls.length === 1 && __speakCalls.length === 0 && localSpeechAudio === null')
c.js('stopGlobalTTS(); true')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__localMode = "slow"; speakInLang("Un ancien message.", "fr", "tr"); startTTS(); true')
c.wait('__localCalls.length === 3 && !isSpeakingGlobal', timeout=8)
check('starting page cancels previous popup audio and keeps reading queue intact', '__played.length === 2 && __speakCalls.length === 0 && state.speakingSide === null')

page('Bonjour les amis. Nous lisons un livre.')
c.js('__localMode = "fail"; __browserDelay = 500; startTTS(); true')
c.wait('__speakCalls.length === 1 && speechSynthesis.speaking', timeout=5)
c.js('document.getElementById("btn-local-speech").click(); true')
c.wait('!isSpeakingGlobal', timeout=8)
check('disabling local voice during browser fallback cancels it before restarting, without queued duplicate', '__browserCancels === 1 && __speakCalls.join("|") === "Bonjour les amis.|Bonjour les amis.|Nous lisons un livre." && !speechSynthesis.speaking && __played.length === 0')

# Cyrillic text must not inherit the FR/EN segmenter's English fallback.
c.js('localStorage.setItem("reader_local_speech", "1"); true')
page('Перевіряємо серверне читання українського речення.')
c.js('startTTS(); true')
c.wait('__speakCalls.length === 1 && !isSpeakingGlobal', timeout=8)
check('Ukrainian page uses Ukrainian system voice even with French book prior', '__localCalls.length === 0 && __played.length === 0 && __systemLangs.join() === "uk-UA"')

page('Skip this sentence. Перевіряємо виділене українське речення.')
c.js('(()=>{ const textNode = els.pages.firstChild.firstChild; const selected = document.createRange(); selected.setStart(textNode,20); selected.setEnd(textNode,textNode.length); window.getSelection().addRange(selected); startTTS(); return true; })()')
c.wait('__speakCalls.length === 1 && !isSpeakingGlobal', timeout=8)
check('selected Ukrainian text uses exact range and Ukrainian system voice without server', '__localCalls.length === 0 && __systemLangs.join() === "uk-UA" && __speakCalls[0] === "Перевіряємо виділене українське речення."')

# Real pointer clicks: selected glyphs -> contextual language -> exact server payload.
def tap_word(markup, expected_text, expected_lang):
    import json
    c.js('stopGlobalTTS(); dismissReaderPopup(); true')
    reset()
    c.js("state.format='txt'; state.sourceLang='fr-FR'; state.bookKey='word-speech-audit'; state.translateMode=true; state.speakSide='original'; state.ctxPanelLang=''; state.ctxSentence=''; aiTranslateText=async()=> 'meaning'; machineTranslate=async()=>({html:'meaning',extras:''}); els.pages.innerHTML=" + json.dumps('<p style="margin:180px 40px;font-size:24px;line-height:1.8">' + markup + '</p>') + "; window.getSelection().removeAllRanges(); true")
    point = c.js('(()=>{const r=els.pages.querySelector("[data-word-target]").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()')
    for kind in ['mousePressed', 'mouseReleased']:
        c.call('Input.dispatchMouseEvent', type=kind, x=point['x'], y=point['y'], button='left', clickCount=1)
    c.wait('__localCalls.length === 1', timeout=6)
    pause(.5)
    got = c.js('({selected:els.ttOriginal.textContent,payload:__localCalls[0],played:__played.length,system:__speakCalls})')
    assert got['selected'].replace('\u00ad','') == expected_text, got
    assert got['payload'] == {'text': expected_text, 'lang': expected_lang}, got
    assert got['played'] == 1 and not got['system'], got
    print('PASS pointer word / server:', expected_text, expected_lang, flush=True)


tap_word('The cartoon is funny, mais je reste <span data-word-target>car</span> il pleut.', 'car', 'fr')
tap_word('The test is simple, il <span data-word-target>est</span> facile.', 'est', 'fr')
tap_word('This conversation is long, mais <span data-word-target>on</span> parle français.', 'on', 'fr')
tap_word('The chat is ready, mais le <span data-word-target>chat</span> est ici.', 'chat', 'fr')
tap_word('The <span data-word-target>chat</span> is ready, mais le chat est ici.', 'chat', 'en')
tap_word('Nous voulons étu<strong data-word-target>di</strong>er ensemble.', 'étudier', 'fr')
tap_word('Nous aimons in\u00adter<strong data-word-target>national</strong> ensemble.', 'international', 'fr')
tap_word('Nous apprenons l’<strong data-word-target>anglais</strong> ensemble.', 'l’anglais', 'fr')
c.js('dismissReaderPopup(); true')

# «Озвучувати переклад» off (owner, 2026-12-08): a tapped word and its translation ask no voice at all, 🔊 still reads.
import json as _json
def tap_silent(side):
    c.js('stopGlobalTTS(); dismissReaderPopup(); true')
    reset()
    c.js("state.format='txt'; state.sourceLang='fr-FR'; state.bookKey='word-speech-audit'; state.translateMode=true; state.speakSide=" + _json.dumps(side) + "; state.ctxPanelLang=''; state.ctxSentence=''; aiTranslateText=async()=> 'meaning'; machineTranslate=async()=>({html:'meaning',extras:''}); els.pages.innerHTML=" + _json.dumps('<p style="margin:180px 40px;font-size:24px;line-height:1.8">Le <span data-word-target>chat</span> dort.</p>') + "; window.getSelection().removeAllRanges(); true")
    point = c.js('(()=>{const r=els.pages.querySelector("[data-word-target]").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()')
    for kind in ['mousePressed', 'mouseReleased']:
        c.call('Input.dispatchMouseEvent', type=kind, x=point['x'], y=point['y'], button='left', clickCount=1)
    c.wait('els.ttOriginal.textContent.includes("chat") && !els.ttTranslation.textContent.includes("…") && els.ttTranslation.textContent.length > 0', timeout=6)
    pause(.6)
c.js("document.getElementById('btn-auto-speak').click(); true")
check('switch «Озвучувати переклад» off: stored and shown off', "state.autoSpeak === false && localStorage.getItem('reader_auto_speak') === '0' && document.getElementById('btn-auto-speak').getAttribute('aria-checked') === 'false'")
tap_silent('original')
check('auto-speak off: a tapped word asks no voice (no server, no browser voice)', '__localCalls.length === 0 && __played.length === 0 && __speakCalls.length === 0')
tap_silent('translation')
check('auto-speak off: its translation is not read either', '__localCalls.length === 0 && __played.length === 0 && __speakCalls.length === 0')
check('auto-speak off: both popup speakers are crossed out', "els.ttReplayBtn.dataset.icon === 'speak-off' && els.ttSpeakTranslation.dataset.icon === 'speak-off'")
c.js('els.ttReplayBtn.click(); true')
c.wait('__localCalls.length === 1', timeout=6)
check('the crossed-out 🔊 turns the sound back on and reads the word', '__localCalls[0].text === "chat" && state.autoSpeak === true && localStorage.getItem("reader_auto_speak") === "1"')
check('... and the settings switch follows', "document.getElementById('btn-auto-speak').getAttribute('aria-checked') === 'true'")
c.wait('state.speakingSide === null', timeout=6)
c.js("state.speakSide = 'original'; els.ttReplayBtn.click(); true")
check('a tap on the active 🔊 while quiet turns the sound off (crossed out), the switch follows', "state.autoSpeak === false && els.ttReplayBtn.dataset.icon === 'speak-off' && document.getElementById('btn-auto-speak').getAttribute('aria-checked') === 'false'")
c.js("document.getElementById('btn-auto-speak').click(); localStorage.removeItem('reader_auto_speak'); true")
check('switch back on: speakers no longer crossed out', "state.autoSpeak === true && els.ttReplayBtn.dataset.icon === 'speak'")
c.js('dismissReaderPopup(); true')

reset()
c.js('__localMode="late"; speakText("Bonjour", "orig", 0, ()=>__ended.push("old")); true')
pause(.05)
c.js('__localMode="ok"; speakText("Merci", "orig", 0, ()=>__ended.push("new")); true')
pause(.8)
check('rapid word change discards late old server audio and old completion callback', '__localCalls.length === 2 && __localCalls[1].text === "Merci" && __played.length === 1 && __ended.join() === "new" && __speakCalls.length === 0')

# Long full-page selection (> 1,000 chars) via speakText chunks by sentence, prefetches, and never falls back to system voice.
reset()
c.js('''(() => {
  const s = "Bonjour à tous, aujourd'hui nous allons écouter les dialogues de la première station du manuel. ";
  const fullPage = Array.from({length: 14}, (_, i) => `Phrase ${i + 1}: ` + s).join('');
  speakText(fullPage, "orig", 0, () => __ended.push("pageDone"));
  return true;
})()''')
c.wait('__ended.includes("pageDone")', timeout=10)
check('long page selection (>1200 chars) split into chunks <= 260 chars and played locally without system voice',
      '__localCalls.length >= 5 && __localCalls.every(b => b.lang === "fr" && b.text.length <= 260) && __played.length === __localCalls.length && __speakCalls.length === 0 && state.speakingSide === null')

# On by default since 2026-12-03, but with nothing stored a phrase goes to the server only after /health answered.
c.js('stopGlobalTTS(); localStorage.removeItem("reader_local_speech"); localSpeechHealth = {at: Date.now(), ok: false}; true')
check('nothing stored: the local voice is on by default, yet a phrase waits for the server to answer first', 'localSpeechEnabled() && localSpeechReady("fr") === false')
c.js('localSpeechHealth = {at: Date.now(), ok: true}; true')
check('... once /health has answered, the phrase goes to the server', 'localSpeechReady("fr") === true')
c.js('localStorage.setItem("reader_local_speech", "0"); true')
check('switched off ("0"): never the server, even when it answers', 'localSpeechEnabled() === false && localSpeechReady("fr") === false')

# Suites share browser storage: leave no stored choice behind for subsequent suites.
c.js('stopGlobalTTS(); localStorage.removeItem("reader_local_speech"); true')

print('FAILURES: %d' % len(failures))
if failures:
    raise SystemExit(1)
