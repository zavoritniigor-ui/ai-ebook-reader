# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Повторення в навушниках» (js/game-listen.js, owner 2026-12-08: «кешувати озвучення тих окремих слів … в один файл. І потім
в режимі з відключеним екраном прослуховувати … озвучення на українській мові і далі озвучення на французькій мові»).

The game is a row of the «Ігри» menu section. «Зібрати файл» asks the voice server (/api/speech/speak, faked here) for each
of the reader's words (window.readerGameWords, faked here): the translation with engine 'azure' (Microsoft's voice, which the
server gives to the owner only) and the word without it; the clips are joined into ONE file — Opus in WebM where the browser
has an encoder — kept in Cache Storage «reader-listen-review»; the file really decodes and plays, has the expected length,
the word list with times is kept beside it; ‹ › jump between words; Media Session gets the current word. The file is there
again after the game is reopened; «Пам'ять на пристрої» counts it apart and deletes it. Without Microsoft's voice the file
holds the words alone and says so; with no voice at all no file is made and the dialog says why. No console error.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__listen"
# The fake voice server: a WAV tone per text (its length grows with the text), the translation voice marked as Microsoft's
# when window.__azure is on; window.__speakDown answers 502.
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__speaks = []; window.__azure = true; window.__speakDown = false; window.__healthLangs = ['fr', 'en'];
    function __wav(seconds, freq) {
        const rate = 24000, n = Math.round(rate * seconds), b = new DataView(new ArrayBuffer(44 + n * 2));
        const s = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); };
        s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
        b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * freq * i / rate) * 12000), true);
        return b.buffer;
    }
    { const f = window.fetch; window.fetch = function (input, init) {
        const url = String(input && input.url || input);
        if (/\\/speak$/.test(url)) {
            const body = JSON.parse(init.body); window.__speaks.push(body);
            if (window.__speakDown) return Promise.resolve(new Response('down', { status: 502 }));
            const headers = { 'content-type': 'audio/wav' };
            if (body.engine === 'azure' && window.__azure) headers['x-speech-engine'] = 'azure';
            return Promise.resolve(new Response(__wav(0.3 + body.text.length * 0.05, body.lang === 'uk' ? 300 : 500), { headers }));
        }
        if (/\\/health$/.test(url)) return Promise.resolve(new Response(JSON.stringify({ ok: true, languages: Object.fromEntries(window.__healthLangs.map(l => [l, 'kokoro'])) }), { headers: { 'content-type': 'application/json' } }));
        return f.apply(this, arguments);
    }; }""")
S = "window.__listen.state()"
WORDS = [{'word': 'maison', 'tr': 'будинок', 'src': 'fr', 'tgt': 'uk'}, {'word': 'fenêtre', 'tr': 'вікно', 'src': 'fr', 'tgt': 'uk'},
         {'word': 'oiseau', 'tr': 'птах', 'src': 'fr', 'tgt': 'uk'}]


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
    c.js(f"window.readerGameWords = async (lang, n) => {json.dumps(WORDS)}.filter(w => w.src === lang).slice(0, n); 1")


def open_game():
    c.js("openFullMenu(); 1"); time.sleep(0.3)
    c.js("document.getElementById('btn-game-listen').click(); 1")
    c.wait("!!document.querySelector('#games-dialog .gl-wrap') && !window.__listen.state().building && document.querySelector('.gl-info').textContent !== '…'", timeout=10)


def gesture(expression):
    return c.call('Runtime.evaluate', expression=expression, userGesture=True, awaitPromise=True, returnByValue=True)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
# Every cache is dropped, not only this game's: the CI shard shares one Chrome profile, and a suite that ran earlier may
# leave a cache behind that check 5c would otherwise count as «Кеш».
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); window.__cachesGone = 0; caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => { window.__cachesGone = 1; }); 1")
c.wait("window.__cachesGone === 1", timeout=10)
time.sleep(0.5)
boot()

c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 the «Ігри» section has «Повторення в навушниках» with a description and the headphones icon',
      """(() => { const b = document.getElementById('btn-game-listen'); return !!b && b.querySelector('.mr-title').textContent === 'Повторення в навушниках'
         && b.querySelector('.mr-desc').textContent.length > 20 && !!b.querySelector('use[href="#i-headphones"]') && !!document.getElementById('i-headphones'); })()""")
check('1b every text exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['gListen','gListenDesc','glWords','glBuild','glRebuild','glDelete','glCancel','glProgress','glJoining','glReady','glNone','glStart','glPause','glPrev','glNext','glLoop','glHint','glNoTr','glNoVoice','glSkipped','glNoWords','stListen'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")
open_game()
check('2 no file yet: the dialog says so, «Зібрати файл», no player, no delete',
      f"""!{S}.hasFile && document.querySelector('.gl-build').textContent === 'Зібрати файл' && document.querySelector('.gl-player').hidden
         && document.querySelector('.gl-del').hidden && /Файлу ще немає/.test(document.querySelector('.gl-info').textContent)""")
check('2b language (French / English) and word count (20 / 40 / 60) choices, French and 40 by default',
      """JSON.stringify([...document.querySelectorAll('.gl-langs .gl-opt')].map(b => b.dataset.v + (b.getAttribute('aria-checked') === 'true' ? '*' : ''))) === '["fr*","en"]'
         && JSON.stringify([...document.querySelectorAll('.gl-sizes .gl-opt')].map(b => b.dataset.v + (b.getAttribute('aria-checked') === 'true' ? '*' : ''))) === '["20","40*","60"]'""")

# ---------------------------------------------------------------- making the file
c.js("window.__speaks = []; document.querySelector('.gl-build').click(); 1")
check('3 «Зібрати файл» makes the file: three words, the player shows', f"{S} && {S}.hasFile && {S}.items === 3 && !document.querySelector('.gl-player').hidden", timeout=30)
check('3b each word asked twice: the translation in Ukrainian with Microsoft\'s voice (engine azure), the word in French without it',
      """(() => { const s = window.__speaks; const uk = s.filter(b => b.lang === 'uk'), fr = s.filter(b => b.lang === 'fr');
         return s.length === 6 && uk.every(b => b.engine === 'azure') && fr.every(b => !b.engine)
           && JSON.stringify(uk.map(b => b.text).sort()) === JSON.stringify(['будинок','вікно','птах']) && JSON.stringify(fr.map(b => b.text).sort()) === JSON.stringify(['fenêtre','maison','oiseau']) || JSON.stringify(s); })()""")
opus = c.js("window.__listen.opusSupported()")
print('INFO opus encoder in this browser:', opus, flush=True)
check('3c the file is Opus in WebM where the browser has an encoder (WAV otherwise), and small',
      f"""(() => {{ const m = {S}.meta; return m.type === ({ 'true' if opus else 'false' } ? 'audio/webm; codecs=opus' : 'audio/wav') && m.bytes > 1000 && m.bytes < ({ 'true' if opus else 'false' } ? 120000 : 900000) || JSON.stringify(m); }})()""")
check('3d the list keeps the order and times: translation first, the next word after the pauses',
      f"""(() => {{ const it = {S}.meta.items, g = window.__listen.gaps; return JSON.stringify(it.map(i => i.word)) === '["maison","fenêtre","oiseau"]'
         && Math.abs(it[0].t - g.lead) < 0.01 && it[1].t > it[0].t + g.recall + g.repeat + g.after + 0.6 && {S}.meta.trVoice === true && {S}.meta.skipped === 0 || JSON.stringify(it); }})()""")
check('3e the file really decodes, and its length is the length the list expects',
      f"""(async () => {{ const f = await window.__listen.load(); const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await f.blob.arrayBuffer());
         return Math.abs(buf.duration - f.meta.duration) < 0.15 && f.meta.duration > 10 || [buf.duration, f.meta.duration]; }})()""")
check('3f the <audio> element reads the file and knows its length (seeking works)',
      f"""(() => {{ const a = document.querySelector('.gl-audio'); return !!a && a.readyState >= 1 && Math.abs(a.duration - {S}.meta.duration) < 0.15 || [a && a.readyState, a && a.duration]; }})()""", timeout=10)
check('3g the dialog shows the count, length and size, the first word, «Зібрати заново» and «Видалити файл»',
      """/^3 слів · 0:\\d\\d · [\\d,]+ (КБ|МБ)$/.test(document.querySelector('.gl-info').textContent) && document.querySelector('.gl-now-word').textContent === 'maison'
         && document.querySelector('.gl-now-tr').textContent === 'будинок' && document.querySelector('.gl-build').textContent === 'Зібрати заново' && !document.querySelector('.gl-del').hidden
         || document.querySelector('.gl-info').textContent""")

# ---------------------------------------------------------------- playing
r = gesture("document.querySelector('.gl-audio').muted = true; document.querySelector('.gl-play').click(); new Promise(r => setTimeout(r, 600)).then(() => 1)")
check('4 «Старт» plays (Pause on the button) and Media Session gets the current word for the lock screen and the earphones',
      f"""{S}.playing && /Пауза/.test(document.querySelector('.gl-play').textContent) && (!('mediaSession' in navigator) || (navigator.mediaSession.metadata && navigator.mediaSession.metadata.title === 'maison — будинок'))
         || [{S}.playing, navigator.mediaSession && navigator.mediaSession.metadata && navigator.mediaSession.metadata.title]""", timeout=5)
c.js("document.querySelector('.gl-next').click(); 1")
check('4b › jumps to the next word (time, word on screen, Media Session)',
      f"""(() => {{ const a = document.querySelector('.gl-audio'), it = {S}.meta.items; return Math.abs(a.currentTime - it[1].t) < 0.3 && document.querySelector('.gl-now-word').textContent === 'fenêtre'
         && (!navigator.mediaSession || navigator.mediaSession.metadata.title === 'fenêtre — вікно') || [a.currentTime, it[1].t]; }})()""", timeout=3)
c.js("document.querySelector('.gl-prev').click(); 1")
check('4c ‹ goes back a word', "document.querySelector('.gl-now-word').textContent === 'maison'", timeout=3)
check('4d «По колу» is on by default: the file plays round and round', "document.querySelector('.gl-audio').loop === true && document.querySelector('.gl-loop input').checked")
c.js("document.querySelector('.gl-play').click(); 1")
check('4e Pause stops it', f"!{S}.playing", timeout=3)

# ---------------------------------------------------------------- kept, counted, deleted
c.js("closeReaderGame(); 1"); time.sleep(0.3)
check('5 closing the game stops and drops the player', "!document.querySelector('.gl-audio') && window.__listen.state() === null")
open_game()
check('5b reopened: the same file is there, nothing asked of the voice again', f"{S}.hasFile && {S}.items === 3 && window.__speaks.length === 6", timeout=5)
check('5c «Пам\'ять на пристрої» counts the file apart, under its own name',
      """(async () => { const m = await window.__storage.measure(); return m.groups.listen > 1000 && m.groups.cache === 0 && I18N.stListen.uk.startsWith('Повторення') || JSON.stringify(m.groups); })()""")
check('5d «Очистити кеш» keeps it (it is the reader\'s own download, with its own «Видалити»)',
      "(async () => { await window.__storage.clearCache(); return !!(await window.__listen.load()); })()")
c.js("closeReaderGame(); 1"); time.sleep(0.2)
c.js("openStorageDialog(); 1")
check('5e the storage dialog lists it with «Видалити»; two taps delete it',
      "(() => { const li = document.querySelector('#storage-dialog li[data-group=\"listen\"]'); return !!li && !!li.querySelector('.st-del'); })()", timeout=10)
c.js("document.querySelector('#storage-dialog li[data-group=\"listen\"] .st-del').click(); document.querySelector('#storage-dialog li[data-group=\"listen\"] .st-del').click(); 1")
check('5f ... and the file is gone', "(async () => !(await window.__listen.load()) && !document.querySelector('#storage-dialog li[data-group=\"listen\"]'))()", timeout=10)
c.js("document.getElementById('storage-dialog').close(); 1")

# ---------------------------------------------------------------- without Microsoft's voice / without any voice
c.js("window.__azure = false; window.__speaks = []; 1")
open_game()
c.js("document.querySelector('.gl-build').click(); 1")
check('6 no Microsoft voice (not the owner) and the computer speaks only fr/en: the file holds the words alone and says so',
      f"""{S} && {S}.hasFile && {S}.meta.trVoice === false && {S}.items === 3 && /тільки для власника/.test(document.querySelector('.gl-note').textContent)
         && {S}.meta.items[0].t === window.__listen.gaps.lead""", timeout=30)
c.js("window.__speakDown = true; document.querySelector('.gl-del').click(); 1")
time.sleep(0.3)
c.js("document.querySelector('.gl-build').click(); 1")
check('7 no voice at all: no file, and the dialog says to turn the voice computer on',
      f"!{S}.building && !{S}.hasFile && /увімкніть комп’ютер/.test(document.querySelector('.gl-note').textContent)", timeout=60)
c.js("window.readerGameWords = async () => []; 1")
c.js("document.querySelector('.gl-build').click(); 1")
check('7b no words of the reader yet: the dialog says how to get them', "/перекладайте слова/.test(document.querySelector('.gl-note').textContent)", timeout=10)
check('8 no console error', "window.__gErrors.length === 0 || window.__gErrors.join(' | ')")
print('ALL PASS', flush=True)
