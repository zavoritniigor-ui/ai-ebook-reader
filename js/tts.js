// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* tts.js — читання вголос: спливаюча підказка (stopTooltipSpeech/updateSpeakerIcons/
 * bindUtterance/speakText/speakInLang), яка сторона озвучується (setSpeakSide/
 * updateSpeakSideUI), і сам плеєр читання сторінки/виділення (buildSentenceRanges,
 * підсвітка речення через CSS Custom Highlight API, пауза/продовження/крок, кнопки
 * керування — startTTS/stopGlobalTTS/pauseTTS/resumeTTS/stepSentence — та перемикач
 * "два голоси по черзі").
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Вибір/якість голосів
 * (voiceQualityScore/pickBestVoice/pickVoicePair/loadVoices/voices/ttsSynth тощо)
 * навмисно лишається в js/core.js (перенесено туди механічним розрізом Кроку 1,
 * рухати вдруге ризиковано без користі) — цей файл лише споживає їх як глобали.
 * Залежить також від js/lang-detect.js (pageLang/buildLanguageSegments/
 * voiceForLangCode/voiceForText) та від columnStep/goToPageInChapter, що поки що
 * лишаються в index.html (navigation.js, Крок 9) — виклики всередині функцій, це
 * безпечно, бо на момент фактичного виклику (взаємодія користувача) всі класичні
 * <script> вже виконались.
 */

// Хто зараз озвучується у вікні перекладу: 'orig' | 'tr' | null. Потрібно, щоб
// повторне натискання того самого динаміка зупиняло відтворення.
function stopTooltipSpeech() {
    // Запам'ятовуємо, де саме зупинились, щоб наступне натискання продовжило звідти.
    if (state.speakingSide) {
        state.speakResume = { side: state.speakingSide, pos: (state.speakBase || 0) + (state.speakPos || 0) };
    }
    state.speakingId = -1;      // знецінюємо поточну фразу, щоб її onend нічого не скинув
    state.ttsGen++;             // і щоб вона не зрушила чергу читання вголос
    cancelSpeech();
    state.speakingSide = null;
    updateSpeakerIcons();
}
function updateSpeakerIcons() {
    // The popup's speakers are line icons (data-icon = what the press will do: 'speak', or 'stop' while that side is being read).
    // Sound off («Озвучувати переклад», owner 2026-12-08): both speakers crossed out; a tap turns it back on and reads.
    const idle = state.autoSpeak ? 'speak' : 'speak-off';
    if (els.ttReplayBtn) setIconButton(els.ttReplayBtn, state.speakingSide === 'orig' ? 'stop' : idle);
    if (els.ttSpeakTranslation) setIconButton(els.ttSpeakTranslation, state.speakingSide === 'tr' ? 'stop' : idle);
    [[els.ttReplayBtn, 'tSpeakOrig'], [els.ttSpeakTranslation, 'tSpeakTr']].forEach(([b, key]) => {
        if (!b) return;
        const k = state.autoSpeak ? key : 'tSpeakMuted';
        b.dataset.i18nTitle = k; b.dataset.i18nAria = k;
        if (typeof t === 'function') { b.title = t(k); b.setAttribute('aria-label', t(k)); }
    });
    const origEl = document.getElementById('tt-original');
    if (origEl) {
        if (state.speakingSide === 'orig' && origEl.parentElement) {
            const containerW = origEl.parentElement.clientWidth;
            if (origEl.scrollWidth > containerW + 2) {
                origEl.style.setProperty('--ticker-container-w', `${containerW}px`);
                origEl.classList.add('speaking-ticker');
            } else {
                origEl.classList.remove('speaking-ticker');
            }
        } else {
            origEl.classList.remove('speaking-ticker');
        }
    }
}
// Кожна фраза має власний номер. Без нього onend від ПОПЕРЕДНЬОЇ, обірваної через
// cancel(), приходив із запізненням, бачив ту саму сторону ('orig') і скидав щойно
// виставлену позначку — через це кнопка зупинки для оригіналу не спрацьовувала.
let utterSeq = 0;
// Скільки чекати між cancel() і наступним speak() (мс). На Android/Chrome негайний
// speak() одразу після cancel() інколи встигає заграти РАЗОМ із "хвостом" щойно
// скасованої фрази — почута людиною як той самий голос, що звучить двічі з
// мілісекундною затримкою (саме так і був описаний цей дефект). Коротка затримка дає
// платформі дійсно зупинити попередню фразу, перш ніж почати нову — непомітна для
// вуха пауза, зате без накладання. Використовується скрізь, де новий speak() іде
// одразу за cancel() (speakText/speakInLang нижче, stepSentence(), і проба голосу в
// js/main.js) — саме ці місця, а НЕ ланцюжок speakSegment→onend→speakSegment у
// speakCurrentSentence(), бо там speak() нового відрізка йде без жодного cancel().
const TTS_CANCEL_SPEAK_DELAY_MS = 80;
// Idle synthesizer: speak NOW, inside the tap. Every tap used to send one or two cancel() (= Android
// TextToSpeech.stop()) and then speak() from an 80 ms timer, even when nothing was playing: the first
// request after load could be dropped (silent first tap) and a stop() still being processed by the engine
// could cut the head of the new audio (clipped first syllable). Only a busy synthesizer is cancelled, and
// only then does the next speak() wait out the rest of TTS_CANCEL_SPEAK_DELAY_MS.
let lastSpeechCancelAt = -Infinity;
// Lifecycle trace for on-device diagnosis (`ttsTrace` in the console): did the engine start, end, fail?
// With Web Speech the audio never reaches the page, so this is what distinguishes "engine dropped the
// request" (no start) from "platform output lost the audio" (start + end, nothing heard).
const ttsTrace = [];
function traceTts(event, text) {
    ttsTrace.push({ t: Math.round(performance.now()), event, text: text ? String(text).slice(0, 40) : '' });
    if (ttsTrace.length > 60) ttsTrace.shift();
}
// Google Translate's voice when the device's own cannot speak (owner's phone, 2026-11-22: Android 10, every utterance
// «synthesis-failed» even after the retry, the local server unreachable — no sound at all). The failed phrase is read
// by Google (an <audio>, ≤ 180 characters a piece; CSP media-src allows translate.googleapis.com), and reading aloud
// goes on from its end as if the device had spoken it. After such a failure the device is not asked again this session.
const GOOGLE_VOICE_ERRORS = new Set(['synthesis-failed', 'synthesis-unavailable', 'language-unavailable', 'voice-unavailable', 'no-start']);
let googleVoiceAudio = null, systemVoiceBroken = false;
function stopGoogleVoice() {
    if (!googleVoiceAudio) return;
    try { googleVoiceAudio.pause(); } catch (e) {}
    googleVoiceAudio = null;
}
function googleVoiceChunks(text) {
    const out = []; let rest = String(text).replace(/\s+/g, ' ').trim();
    while (rest.length > 180) {
        let cut = Math.max(rest.lastIndexOf('. ', 180), rest.lastIndexOf(', ', 180), rest.lastIndexOf('; ', 180));
        if (cut < 60) cut = rest.lastIndexOf(' ', 180);
        if (cut < 60) cut = 180;
        out.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
    return out;
}
// onDone after the last piece; onFail when Google's voice cannot play either (offline, refused).
function speakWithGoogleVoice(text, lang, gen, onDone, onFail) {
    if (navigator.onLine === false) { onFail(); return; }
    stopGoogleVoice();
    const chunks = googleVoiceChunks(text), tl = String(lang || 'fr').slice(0, 2).toLowerCase();
    let i = 0, failed = false;
    const fail = () => { if (failed) return; failed = true; googleVoiceAudio = null; traceTts('google-failed', text); onFail(); };
    const next = () => {
        if (gen !== state.ttsGen || failed) return;
        if (i >= chunks.length) { googleVoiceAudio = null; traceTts('google-end', text); onDone(); return; }
        const a = new Audio(`https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunks[i++])}`);
        googleVoiceAudio = a;
        a.onended = next;
        a.onerror = fail;
        const played = a.play();
        if (played && played.catch) played.catch(fail);
    };
    traceTts('google', text);
    next();
}
function cancelSpeech(force) {
    stopGoogleVoice();
    stopLocalSpeech();   // локальний голос (js/local-speech.js) зупиняється разом із браузерним
    if (!ttsSynth || !(force || ttsSynth.speaking || ttsSynth.pending || ttsSynth.paused)) return false;
    ttsSynth.cancel();
    lastSpeechCancelAt = performance.now();
    traceTts('cancel');
    return true;
}
// An utterance the engine never starts (dropped first request) or that fails with a transient audio error
// is spoken once more -- the "second tap" the reader otherwise had to do by hand. Other errors are logged,
// never swallowed.
const TTS_START_TIMEOUT_MS = 2500;
const TTS_RETRYABLE_ERRORS = new Set(['audio-busy', 'audio-hardware', 'synthesis-failed', 'synthesis-unavailable']);
function startUtterance(u, gen, mayRetry = true) {
    if (typeof pauseBookAudio === 'function') pauseBookAudio();
    const wait = lastSpeechCancelAt + TTS_CANCEL_SPEAK_DELAY_MS - performance.now();
    if (wait > 0) setTimeout(() => { if (gen === state.ttsGen) speakWithRecovery(u, gen, mayRetry); }, wait);
    else speakWithRecovery(u, gen, mayRetry);
}
// Chrome on Android can leave the engine WEDGED -- typically after the app was in the background or a phone call /
// recording took the audio: still "paused" (cancel() does not clear that) or "speaking" with nothing playing. Every
// later speak() then queued behind it and the app stayed silent until it was restarted.
function unwedgeSynth(hard) {
    if (!ttsSynth) return;
    if (hard) {
        traceTts('unwedge');
        try { ttsSynth.cancel(); } catch (e) {}
        lastSpeechCancelAt = performance.now();
    }
    try { if (hard || ttsSynth.paused) ttsSynth.resume(); } catch (e) {}
}
// Utterances in flight stay referenced: Chrome can garbage-collect one held only by the engine queue, and then its
// end/error never fire (the speaker button stays on ■, reading aloud stops).
const liveUtterances = new Set();
let ttsNoSoundShown = false;
function speakWithRecovery(u, gen, mayRetry) {
    const onEnd = u.onend, onError = u.onerror;
    const viaGoogle = (e) => speakWithGoogleVoice(u.text, u.lang, gen, () => { if (onEnd) onEnd.call(u, {}); }, () => { if (onError) onError.call(u, e || { error: 'google-failed' }); });
    if (systemVoiceBroken) { viaGoogle(); return; }   // the device failed earlier this session: straight to Google
    let started = false, settled = false, watchdog = 0;
    const done = () => { settled = true; clearTimeout(watchdog); liveUtterances.delete(u); };
    const retry = (why) => {
        done();
        traceTts('retry:' + why, u.text);
        const again = new SpeechSynthesisUtterance(u.text);
        if (u.voice) again.voice = u.voice;
        again.lang = u.lang; again.rate = u.rate;
        again.onboundary = u.onboundary; again.onend = onEnd; again.onerror = onError;
        unwedgeSynth(true);   // the dropped request may still sit in the queue; a paused/stuck engine is released
        startUtterance(again, gen, false);
    };
    u.onstart = () => { started = true; clearTimeout(watchdog); traceTts('start', u.text); };
    u.onend = (e) => {
        if (settled) return;
        done(); traceTts('end', u.text);
        if (onEnd) onEnd.call(u, e);
    };
    u.onerror = (e) => {
        if (settled) return;
        const error = e && e.error;
        if (mayRetry && !started && gen === state.ttsGen && TTS_RETRYABLE_ERRORS.has(error)) { retry(error); return; }
        done(); traceTts('error:' + error, u.text);
        if (GOOGLE_VOICE_ERRORS.has(error) && gen === state.ttsGen) {
            if (error !== 'no-start') systemVoiceBroken = true;
            viaGoogle(e);
            return;
        }
        if (error !== 'interrupted' && error !== 'canceled') console.warn('[tts] speech failed:', error, u.text.slice(0, 60));
        if (onError) onError.call(u, e);
    };
    // Not started in time: once more after releasing the engine (it may report "speaking" while nothing plays --
    // that used to block the retry). Still nothing the second time: release it again, end this phrase (so the
    // buttons and the read-aloud queue are not left waiting) and say once why there is no sound.
    watchdog = setTimeout(() => {
        if (settled || started || gen !== state.ttsGen) return;
        if (mayRetry) { retry('no-start'); return; }
        traceTts('no-sound', u.text);
        unwedgeSynth(true);
        if (!ttsNoSoundShown) { ttsNoSoundShown = true; showToast(t('ttsNoSound')); }
        u.onerror({ error: 'no-start' });
    }, TTS_START_TIMEOUT_MS);
    if (ttsSynth.paused) { traceTts('resume-paused'); unwedgeSynth(false); }
    liveUtterances.add(u);
    traceTts('speak', u.text);
    try { ttsSynth.speak(u); } catch (err) { u.onerror({ error: 'synthesis-failed' }); }
}
// Back from the background with nothing of ours playing: release an engine left paused or "speaking" in silence.
function releaseIdleSynth() {
    if (!ttsSynth || document.hidden || isSpeakingGlobal || state.speakingSide) return;
    if (ttsSynth.paused || ttsSynth.speaking || ttsSynth.pending) unwedgeSynth(true);
}
document.addEventListener('visibilitychange', releaseIdleSynth);
window.addEventListener('pageshow', releaseIdleSynth);
// Узгоджує utterance.lang із САМИМ ГОЛОСОМ, а не з нашою власною канонічною назвою
// мови ('fr-FR'/'uk-UA' тощо): якщо голос уже вибрано, синтезатор орієнтується САМЕ
// на utterance.voice, а utterance.lang, що йому суперечить (ми ставимо канонічне
// 'fr-FR', а реальний обраний голос насправді має власний .lang 'fr-CA' чи якийсь
// інший варіант, бо pickBestVoice/voiceForLangCode шукають голос лише за ПРЕФІКСОМ
// мови, не за точним її кодом) — на Android це відомий спосіб заплутати міст до
// системного синтезатора: він намагається задовольнити ОБИДВІ вказівки одразу (і
// голос, і lang) і в підсумку озвучує фразу ДВІЧІ — той самий голос ніби з луною,
// майже без затримки між копіями. Саме це описав користувач, і саме тому окремий
// TTS_CANCEL_SPEAK_DELAY_MS вище (для cancel()+speak() поспіль) не усував ефект:
// причина цього дефекту геть інша, і трапляється й там, де жодного cancel() перед
// speak() немає (сам ланцюжок speakSegment у speakCurrentSentence()). Коли голосу
// нема (voice===null) — синтезатор сам підбирає системний голос САМЕ ЗА
// utterance.lang, тому в цьому єдиному випадку лишаємо нашу канонічну назву мови.
function setUtteranceVoice(u, lang, voice) {
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    else u.lang = lang;
}
// onEnd (optional): an extra completion hook alongside the built-in cleanup below — added for
// Practice's own per-sentence speaker buttons (js/practice-worksheet.js togglePracticeSpeak), so a
// THIRD consumer (beyond the tooltip's 'orig'/'tr' sides) can reset its own UI on natural completion
// without a second TTS implementation or polling; existing callers omit it and are unaffected.
function bindUtterance(u, side, fullText, offset, onEnd) {
    if (!side) return;
    const myId = ++utterSeq;
    state.speakingId = myId;
    state.speakingSide = side;
    state.speakBase = offset || 0;   // з якого символу почали цю фразу
    state.speakPos = 0;
    updateSpeakerIcons();
    // onboundary дає позицію вимовленого слова — саме за нею продовжуємо з місця,
    // де зупинились, а не з початку довгого речення.
    u.onboundary = (e) => {
        if (state.speakingId !== myId) return;
        if (typeof e.charIndex === 'number') state.speakPos = e.charIndex;
    };
    let completed = false;
    const handleEnd = () => {
        if (completed) return;
        completed = true;
        if (state.speakingId !== myId) return;   // це відгомін старої фрази
        state.speakingSide = null;
        state.speakResume = null;                // дочитали до кінця
        updateSpeakerIcons();
        if (onEnd) onEnd();
    };
    u.onend = handleEnd;
    u.onerror = handleEnd;
}
function speakText(text, side, offset, onEnd) {
    state.ttsGen++;    // наш cancel не має рухати чергу читання вголос
    const gen = state.ttsGen;
    cancelSpeech();
    const { lang, voice } = voiceForText(text);
    const browserSpeak = (fromOffset = offset) => {
        const u = new SpeechSynthesisUtterance(fromOffset ? text.slice(fromOffset) : text);
        setUtteranceVoice(u, lang, voice); u.rate = 0.95;
        bindUtterance(u, side, text, fromOffset, onEnd);
        // Одразу, якщо синтезатор вільний; після справжнього cancel() — лише залишок TTS_CANCEL_SPEAK_DELAY_MS.
        // Перевірка gen: якщо за цей час фразу вже скасували (ще один tap, stopTooltipSpeech) — не озвучуємо.
        startUtterance(u, gen);
    };
    // Локальний голос (js/local-speech.js), якщо він увімкнений; 'fr-FR' → 'fr'. Інакше браузерний.
    if (!speakViaLocal(text, lang.slice(0, 2).toLowerCase(), side, offset, onEnd, gen, browserSpeak)) browserSpeak();
}
// Озвучення ЗАДАНОЮ мовою — для перекладу, бо його мову ми знаємо точно й вона не
// залежить від мови книги (автовизначення тут дало б хибний голос).
const LANG_TAGS = Object.fromEntries(Object.entries(LANGUAGE_CONFIG).map(([code, config]) => [code, config.locale]));
function speakInLang(text, langCode, side, offset, onEnd) {
    if (!text) return;
    state.ttsGen++;
    const gen = state.ttsGen;
    cancelSpeech();
    const browserSpeak = (fromOffset = offset) => {
        const u = new SpeechSynthesisUtterance(fromOffset ? text.slice(fromOffset) : text);
        const voice = voices.find(v => v.voiceURI === state.selectedVoiceURIByLang[langCode]) || pickBestVoice(langCode, voices);
        // Голосів у системі багато, а цієї мови немає (ірландська майже скрізь, хінді/корейська без мовного пакета):
        // синтезатор прочитав би текст ЧУЖИМ голосом — звучить жахливо. Краще чесно сказати, що голос треба встановити.
        if (!voice && voices.length) {
            const name = document.querySelector(`#target-lang option[value="${langCode}"]`)?.textContent || langCode;
            showToast(t('noVoiceForLang').replace('{lang}', name));
            if (onEnd) onEnd();
            return;
        }
        setUtteranceVoice(u, LANG_TAGS[langCode] || langCode, voice);
        u.rate = 0.95;
        bindUtterance(u, side, text, fromOffset, onEnd);
        startUtterance(u, gen);
    };
    // Локальний голос (js/local-speech.js) для en/fr, якщо увімкнений; інакше браузерний.
    if (!speakViaLocal(text, langCode, side, offset, onEnd, gen, browserSpeak)) browserSpeak();
}

// ========== ЯКА СТОРОНА ОЗВУЧУЄТЬСЯ (оригінал чи переклад) ==========
// Активною стає та, чий динамік натиснули останнім, і надалі саме вона озвучується
// автоматично при кожному новому слові. Вибір зберігається між сеансами.
function setSpeakSide(side) {
    state.speakSide = side;
    writeStored('reader_speak_side', side);
    updateSpeakSideUI();
}
// The translation's 🔊 makes the translation the side read aloud only while that window is open: once it closes (✕, the
// auto-hide timer, a tap beside it, Back -- every path hides it), the next lookup reads the book's language again (owner's rule).
new MutationObserver(() => {
    if (state.speakSide === 'translation' && els.tooltip.style.display === 'none') setSpeakSide('original');
}).observe(els.tooltip, { attributes: true, attributeFilter: ['style'] });
if (state.speakSide === 'translation') setSpeakSide('original');   // the window is closed when the app starts
function updateSpeakSideUI() {
    els.ttReplayBtn.classList.toggle('speak-active', state.speakSide === 'original');
    els.ttSpeakTranslation.classList.toggle('speak-active', state.speakSide === 'translation');
    els.ttReplayBtn.setAttribute('aria-pressed', String(state.speakSide === 'original'));
    els.ttSpeakTranslation.setAttribute('aria-pressed', String(state.speakSide === 'translation'));
}

// ========== ЧИТАННЯ ВГОЛОС: межі, синхронна підсвітка, пауза/продовження ==========
// Якщо перед натисканням "Читати" є активне виділення тексту — читаємо тільки його
// (тобто: виділив пальцем/мишею від початку сторінки до потрібного місця — межі задані).
// Немає виділення — читаємо всю поточну сторінку.
//
// Підсвітка речення, що зараз звучить, зроблена через CSS Custom Highlight API
// (CSS.highlights) — це НЕ змінює DOM (на відміну від обгортання слів у <span>), тому не
// може пошкодити структуру тексту чи збити нумерацію сторінок. Якщо браузер застарілий і
// API недоступне — читання й пауза все одно працюють, просто без візуальної підсвітки.
const TTS_HL_NAME = 'tts-current';
function ttsHighlightSupported() { return typeof Highlight !== 'undefined' && window.CSS && CSS.highlights; }
function setTtsHighlight(range) {
    if (!ttsHighlightSupported()) return;
    try { CSS.highlights.set(TTS_HL_NAME, new Highlight(range)); } catch (e) {}
}
function clearTtsHighlight() {
    if (ttsHighlightSupported()) CSS.highlights.delete(TTS_HL_NAME);
}

const TTS_BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'DT', 'DD', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'CAPTION', 'FIGCAPTION']);
// Containers (div, section) are not boundaries: a PDF page is one div, and a sentence goes on across pages.
// The nearest block element around a text node (within the read range's root): two text nodes in different blocks never
// share a sentence.
function ttsBlockOf(node, root) {
    for (let el = node.parentElement; el && el !== root; el = el.parentElement) if (TTS_BLOCK_TAGS.has(el.tagName)) return el;
    return root;
}
// Розбиває довільний Range на послідовність речень, кожне зі своїм Range —
// без жодної мутації DOM (ніяких обгорток/розрізання текстових вузлів).
function buildSentenceRanges(range) {
    const root = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer : range.commonAncestorContainer.parentNode;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            if (!node.nodeValue) return NodeFilter.FILTER_SKIP;
            return range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
    });
    // Спершу — плоский рядок усього діапазону (межа речення залежить від сусідніх символів, що можуть бути в іншому
    // вузлі: «Mr.</i> Smith»), потім межі за спільним правилом sentenceCuts (core.js).
    const parts = [];
    let node;
    while (node = walker.nextNode()) {
        const from = (node === range.startContainer) ? range.startOffset : 0;
        const to = (node === range.endContainer) ? range.endOffset : node.nodeValue.length;
        if (to > from) parts.push({ node, from, to });
    }
    // The spoken string, char by char: each real character keeps its node/offset (the highlight Range); a PDF adds a space
    // between text-layer items on different lines or far apart. Range text over a PDF text layer has NO separator between
    // items at all, so read-aloud got «À laprochaine !», «français etallemand», «bientôt !Salut !» and the voice spoke
    // each glued pair as one unknown word in every language (owner, 2026-12-20: Polish read «некоректно»). Same rule as the
    // sentence a tap finds (pdfSpansContinueWord, js/selection-pdf-order.js). A word hyphenated at the end of a line
    // («po-» / «czątkach») is spoken whole: its hyphen becomes a soft hyphen, which no voice reads and which is dropped below.
    const chars = [];
    let prevSpan = null;
    for (const part of parts) {
        const span = ttsPdfSpanOf(part.node);
        if (span && prevSpan && span !== prevSpan && chars.length) {
            const last = chars.at(-1);
            if (!/\s/.test(last.ch) && !/^\s/.test(part.node.nodeValue[part.from]) && !ttsPdfContinuesWord(prevSpan, span)) {
                const before = chars.at(-2);
                if (last.ch === '-' && before && /\p{L}/u.test(before.ch) && /^\p{Ll}/u.test(part.node.nodeValue.slice(part.from))) last.ch = '­';
                else chars.push({ node: last.node, i: last.i, ch: ' ', separator: true });
            }
        }
        for (let i = part.from; i < part.to; i++) chars.push({ node: part.node, i, ch: part.node.nodeValue[i], part });
        if (span) prevSpan = span;
    }
    const joined = chars.map(c => c.ch).join('');
    const cuts = sentenceCuts(joined);
    // The end of a block (heading, paragraph, list item, table cell) ends the sentence even without a full stop: a chapter
    // heading «II» was read together with the paragraph after it as one «sentence» («II I think that…», one highlight
    // over both — owner's screenshot, 2026-11-15).
    let prevBlock = null, prevNode = null;
    for (let k = 0; k < chars.length; k++) {
        if (chars[k].separator || chars[k].node === prevNode) continue;
        prevNode = chars[k].node;
        const block = ttsBlockOf(prevNode, root);
        if (prevBlock && block !== prevBlock) {
            let j = k - 1; while (j >= 0 && /\s/.test(joined[j])) j--;
            if (j >= 0) cuts.add(j);
        }
        prevBlock = block;
    }
    const sentences = [];
    const spoken = (text) => text.replace(/­/g, '').trim();
    let buffer = '', startNode = null, startOffset = 0, lastNode = null, lastOffset = 0;
    for (let pos = 0; pos < chars.length; pos++) {
        const { node, i, ch, separator } = chars[pos];
        if (buffer === '' && separator) continue;
        if (buffer === '') { startNode = node; startOffset = i; }
        buffer += ch;
        if (!separator) { lastNode = node; lastOffset = i + 1; }
        const atSentenceEnd = cuts.has(pos);
        const atRangeEnd = !separator && i === chars[pos].part.to - 1 && node === range.endContainer;
        if (atSentenceEnd || atRangeEnd) {
            const trimmed = spoken(buffer);
            if (trimmed) {
                const r = document.createRange();
                r.setStart(startNode, startOffset);
                r.setEnd(lastNode, lastOffset);
                sentences.push({ text: trimmed, range: r });
            }
            buffer = ''; startNode = null;
        }
    }
    if (spoken(buffer) && startNode && lastNode) {
        const tail = document.createRange();
        tail.setStart(startNode, startOffset); tail.setEnd(lastNode, lastOffset);
        sentences.push({ text: spoken(buffer), range: tail });
    }
    return sentences;
}
// Whether the next PDF item merely continues this one's word: js/selection-pdf-order.js gives its rule (pdfSpansContinueWord)
// here at load, so read-aloud and a tapped sentence space PDF text alike without the two files calling each other.
let ttsPdfContinuesWord = null;
function registerTtsPdfWordRule(rule) { ttsPdfContinuesWord = rule; }
// The PDF text-layer item a text node belongs to (null outside a PDF text layer: EPUB, Word, TXT keep their own spaces).
function ttsPdfSpanOf(node) {
    const el = node.parentElement;
    if (!el || !ttsPdfContinuesWord || !el.closest('.pdf-text-layer')) return null;
    return el.closest('.pdf-text-layer > span, .markedContent > span') || el.closest('span');
}

// Визначає, на яку "сторінку" (колонку) припадає цей Range, з урахуванням поточного
// transform-зсуву — щоб під час читання гортати сторінки автоматично слідом за текстом.
function pageIndexForRange(range) {
    try {
        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) return state.pageInChapter;
        const containerRect = els.container.getBoundingClientRect();
        const currentShift = state.pageInChapter * columnStep();
        const untransformedLeft = (rect.left - containerRect.left) + currentShift;
        return Math.max(0, Math.floor(untransformedLeft / columnStep()));
    } catch (e) { return state.pageInChapter; }
}

let isSpeakingGlobal = false;
function updateTtsButtons() {
    if (!isSpeakingGlobal) {
        setMenuRowTitle(els.ttsBtn, t('mRead')); els.ttsBtn.classList.remove('tts-active');
        els.ttsStopBtn.style.display = 'none';
    } else if (state.ttsPaused) {
        setMenuRowTitle(els.ttsBtn, t('mResume')); els.ttsBtn.classList.remove('tts-active');
        els.ttsStopBtn.style.display = '';
    } else {
        setMenuRowTitle(els.ttsBtn, t('mPause')); els.ttsBtn.classList.add('tts-active');
        els.ttsStopBtn.style.display = '';
    }
    // Плаваюче керування поверх тексту — тільки поки читання активне.
    document.body.classList.toggle('tts-active-ui', isSpeakingGlobal);
    if (els.ttsToggle) els.ttsToggle.textContent = state.ttsPaused ? '▶' : '❚❚';
}
function stopGlobalTTS() {
    state.ttsGen++;
    isSpeakingGlobal = false; state.ttsPaused = false;
    cancelSpeech();
    clearTtsHighlight();
    state.ttsQueue = []; state.ttsIndex = 0;
    updateTtsButtons();
}
function pauseTTS() {
    state.ttsGen++;                 // обриваємо своє речення, не рухаючи чергу
    // speechSynthesis.pause()/resume() відомі своєю ненадійністю на Android/Chrome
    // (часто просто не спрацьовують), тому пауза реалізована надійніше: зупиняємо
    // мовлення повністю (cancel), запам'ятовуючи індекс поточного речення, і при
    // продовженні просто починаємо те саме речення заново.
    state.ttsPaused = true;
    cancelSpeech();
    updateTtsButtons();
}
function resumeTTS() {
    state.ttsPaused = false;
    updateTtsButtons();
    speakCurrentSentence();
}
function speakCurrentSentence() {
    if (!isSpeakingGlobal || state.ttsPaused) return;
    if (state.ttsIndex >= state.ttsQueue.length) { stopGlobalTTS(); return; }
    const item = state.ttsQueue[state.ttsIndex];
    setTtsHighlight(item.range);
    if (state.format !== 'pdf') {
        const targetPage = pageIndexForRange(item.range);
        if (targetPage !== state.pageInChapter) goToPageInChapter(targetPage);
    }
    if (typeof markReadingPoint === 'function') markReadingPoint(item.range);
    // Речення саме собі контекст: у двомовній книзі сусідні речення можуть бути
    // різними мовами, тому кожне озвучується власною.
    state.ctxSentence = item.text;
    // Речення може бути мовно неоднорідним (двомовна книга: пояснення однією мовою
    // й приклад чи слово — іншою). Ділимо його на впорядковані відрізки однієї мови
    // й читаємо їх один за одним окремими голосами, без розриву самого читання —
    // підсвітка й перегортання сторінки лишаються на рівні цілого речення.
    const segments = buildLanguageSegments(item.text, pageLang().slice(0, 2));
    // Синтезатор мовлення один на всю сторінку, тому cancel() з ІНШОГО місця (напр.
    // з вікна перекладу) обриває поточну фразу й викликає onend — і читання самовільно
    // йшло далі. Покоління дозволяє відрізнити природне завершення від чужого обриву.
    const gen = ++state.ttsGen;
    // Чергування "два голоси" — за НОМЕРОМ речення (не відрізка й не лічильником
    // викликів), тому крок стрілками назад-вперед лишає той самий голос, а кожен
    // мовний відрізок усередині речення чергується у своєму власному пулі голосів.
    const sentenceIndex = state.ttsIndex;

    const advanceSentence = () => {
        if (gen !== state.ttsGen || !isSpeakingGlobal || state.ttsPaused) return;
        state.ttsIndex++;
        if (state.ttsIndex >= state.ttsQueue.length) {
            stopGlobalTTS();
            return;
        }
        // Microtask queueing ensures call stack stays flat even across many fast/empty sentences
        queueMicrotask(() => {
            if (gen === state.ttsGen && isSpeakingGlobal && !state.ttsPaused) {
                speakCurrentSentence();
            }
        });
    };

    let segIdx = 0;
    const playNextSegment = () => {
        while (segIdx < segments.length) {
            if (gen !== state.ttsGen || !isSpeakingGlobal || state.ttsPaused) return;
            const seg = segments[segIdx++];
            const text = seg.text ? seg.text.trim() : '';
            if (!text) continue; // Loop iteratively instead of recursing on empty segments
            // The FR/EN segmenter can label Cyrillic as English. Share the script-language
            // guard already used by popup speech, for both server and browser voices.
            const langCode = cyrillicLang(text)?.slice(0, 2) || seg.lang;

            let handled = false;
            const onSegmentDone = () => {
                if (handled) return;
                handled = true;
                if (gen !== state.ttsGen || !isSpeakingGlobal || state.ttsPaused) return;
                // Schedule continuation asynchronously to guard against synchronous onerror loops
                queueMicrotask(() => {
                    if (gen === state.ttsGen && isSpeakingGlobal && !state.ttsPaused) {
                        playNextSegment();
                    }
                });
            };

            const browserSpeak = () => {
                if (gen !== state.ttsGen || !isSpeakingGlobal || state.ttsPaused) return;
                const utterance = new SpeechSynthesisUtterance(text);
                const { lang, voice } = voiceForLangCode(langCode);
                let chosen = voice;
                if (state.altVoices) {
                    const pair = pickVoicePair(langCode);
                    if (pair) chosen = pair[sentenceIndex % 2];
                }
                setUtteranceVoice(utterance, lang, chosen);
                utterance.rate = 0.95;
                utterance.onend = onSegmentDone;
                utterance.onerror = onSegmentDone;
                startUtterance(utterance, gen);
            };
            // Pages and selections share the same local/server path as popup speech.
            // Audio has no word boundaries: retain the existing sentence highlight.
            if (!speakViaLocal(text, langCode, null, 0, onSegmentDone, gen, browserSpeak)) browserSpeak();
            return;
        }

        advanceSentence();
    };

    playNextSegment();
}
// Крок по реченнях. Під час читання — переходить і читає далі з нового речення.
// На паузі — лише переносить підсвітку (і гортає сторінку, якщо треба), не озвучуючи.
function stepSentence(delta) {
    if (!isSpeakingGlobal || !state.ttsQueue.length) return;
    const next = state.ttsIndex + delta;
    if (next < 0 || next >= state.ttsQueue.length) return;
    state.ttsIndex = next;
    const item = state.ttsQueue[next];
    setTtsHighlight(item.range);
    if (state.format !== 'pdf') {
        const targetPage = pageIndexForRange(item.range);
        if (targetPage !== state.pageInChapter) goToPageInChapter(targetPage);
    }
    if (!state.ttsPaused) {
        state.ttsGen++;             // поточну фразу обриваємо свідомо
        const gen = state.ttsGen;
        cancelSpeech();
        // Затримка перед новим speakCurrentSentence() — див. TTS_CANCEL_SPEAK_DELAY_MS.
        setTimeout(() => { if (gen === state.ttsGen) speakCurrentSentence(); }, TTS_CANCEL_SPEAK_DELAY_MS);
    }
}

function startTTS() {
    let range;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed && els.pages.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        range = sel.getRangeAt(0).cloneRange();
        sel.removeAllRanges();
    } else {
        if (!els.pages.textContent.trim()) return;
        range = document.createRange();
        range.selectNodeContents(els.pages);
    }
    const queue = buildSentenceRanges(range);
    if (!queue.length) return;
    stopTooltipSpeech(); // cancel any popup audio or pending server request before taking over
    state.ttsQueue = queue; state.ttsIndex = 0; state.ttsPaused = false;
    isSpeakingGlobal = true;
    updateTtsButtons();
    speakCurrentSentence();
}
// ========== ДВА ГОЛОСИ ПО ЧЕРЗІ ==========
function updateAltVoicesBtn() {
    setMenuSwitch(els.altVoicesBtn, state.altVoices);
}
els.altVoicesBtn.onclick = () => {
    state.altVoices = !state.altVoices;
    writeStored('reader_alt_voices', state.altVoices ? '1' : '0');
    updateAltVoicesBtn();
    if (state.altVoices) {
        // Попереджаємо одразу, якщо чергувати нема чим — інакше різниці не було б чути.
        const pair = pickVoicePair('fr');
        if (!pair || pair[0].name === pair[1].name) {
            showToast(t('oneVoice'));
        }
    }
};
updateAltVoicesBtn();

els.ttsBtn.onclick = () => {
    if (!isSpeakingGlobal) {
        startTTS();
        // Меню одразу згортається — читання йде по чистому тексту, а керування
        // лишається на плаваючих кнопках унизу.
        if (isSpeakingGlobal) document.body.classList.add('immersive-mode');
    }
    else if (state.ttsPaused) resumeTTS();
    else pauseTTS();
};
els.ttsStopBtn.onclick = stopGlobalTTS;

// Плаваюче керування поверх тексту
els.ttsToggle.onclick = (e) => {
    e.stopPropagation();
    if (!isSpeakingGlobal) return;
    state.ttsPaused ? resumeTTS() : pauseTTS();
};
els.ttsPrev.onclick = (e) => { e.stopPropagation(); stepSentence(-1); };
els.ttsNext.onclick = (e) => { e.stopPropagation(); stepSentence(1); };

Object.assign(I18N, {
    ttsNoSound: { uk: 'Звук не запускається. Перевірте гучність мультимедіа та «Синтез мовлення» в налаштуваннях Android (рушій Google, мова встановлена).', en: 'Speech does not start. Check the media volume and Text-to-speech in the Android settings (Google engine, language installed).', fr: 'La synthèse vocale ne démarre pas. Vérifiez le volume multimédia et la synthèse vocale dans les réglages Android (moteur Google, langue installée).', ru: 'Звук не запускается. Проверьте громкость мультимедиа и «Синтез речи» в настройках Android (движок Google, язык установлен).', zh: '语音无法播放。请检查媒体音量以及 Android 设置中的“文字转语音”（Google 引擎、已安装语言）。', ko: '음성이 재생되지 않습니다. 미디어 볼륨과 Android 설정의 텍스트 음성 변환(Google 엔진, 언어 설치)을 확인하세요.', hi: 'आवाज़ शुरू नहीं हो रही। मीडिया वॉल्यूम और Android सेटिंग्स में टेक्स्ट-टू-स्पीच (Google इंजन, भाषा इंस्टॉल) जाँचें।', ga: 'Ní thosaíonn an chaint. Seiceáil airde na meán agus Téacs-go-caint i socruithe Android (inneall Google, teanga suiteáilte).' },
    noVoiceForLang: { uk: 'На цьому пристрої немає голосу для мови «{lang}». Встановіть його в системних налаштуваннях синтезу мовлення.', en: 'This device has no voice for «{lang}». Install one in the system text-to-speech settings.', fr: 'Cet appareil n’a pas de voix pour «{lang}». Installez-en une dans les réglages de synthèse vocale du système.', ru: 'На этом устройстве нет голоса для языка «{lang}». Установите его в системных настройках синтеза речи.', zh: '此设备没有“{lang}”的语音。请在系统的文字转语音设置中安装。', ko: '이 기기에는 «{lang}» 음성이 없습니다. 시스템 텍스트 음성 변환 설정에서 설치하세요.', hi: 'इस डिवाइस पर «{lang}» की आवाज़ नहीं है। सिस्टम की टेक्स्ट-टू-स्पीच सेटिंग में इसे इंस्टॉल करें।', ga: 'Níl guth don teanga «{lang}» ar an ngléas seo. Suiteáil ceann i socruithe téacs-go-caint an chórais.' }
});
onI18nApplied(() => { updateAltVoicesBtn(); updateTtsButtons(); });   // написи після зміни мови (applyI18n, js/core-i18n.js)

// The reader picked another language for the book (js/lang-detect.js): reading on in the old voice would be wrong.
onBookLangChosen(() => { if (isSpeakingGlobal) stopGlobalTTS(); });

// «Озвучувати переклад» in «Налаштування» → «Голос» (owner, 2026-12-08: «якщо вимкнено звук не посилати запит до азур для
// озвучення перекладу»). A web page cannot read the device's volume or mute switch, so this switch is the way to say
// "no sound": a tapped word or its translation is then not read aloud by itself and no voice (Kokoro, Azure, browser)
// is asked for; the popup's 🔊 still reads on demand.
Object.assign(I18N, {
    mAutoSpeak: { uk: 'Озвучувати переклад', en: 'Read translations aloud', fr: 'Lire les traductions à voix haute', ru: 'Озвучивать перевод', zh: '朗读翻译', ko: '번역 소리 내어 읽기', hi: 'अनुवाद बोलकर पढ़ें', ga: 'Léigh aistriúcháin os ard', es: 'Leer las traducciones en voz alta' },
    mAutoSpeakDesc: { uk: 'Слово читається вголос одразу; вимкніть — і голос звучить лише після 🔊', en: 'A tapped word is read aloud at once; off: the voice only plays after 🔊', fr: 'Le mot touché est lu tout de suite ; désactivé : la voix seulement après 🔊', ru: 'Слово сразу читается вслух; выключите — и голос звучит только после 🔊', zh: '点按的词会立即朗读；关闭后仅在点 🔊 时发声', ko: '누른 단어를 바로 읽습니다. 끄면 🔊를 눌러야만 소리가 납니다', hi: 'छुआ गया शब्द तुरंत पढ़ा जाता है; बंद करने पर आवाज़ सिर्फ़ 🔊 के बाद', ga: 'Léitear an focal láithreach; as: ní sheinntear an guth ach tar éis 🔊', es: 'La palabra tocada se lee enseguida; desactivado: la voz solo suena tras 🔊' }
});
Object.assign(I18N, {
    tSpeakMuted: { uk: 'Звук вимкнено: торкніться, щоб увімкнути й озвучити', en: 'Sound off: tap to turn it on and speak', fr: 'Son coupé : touchez pour le réactiver et lire', ru: 'Звук выключен: нажмите, чтобы включить и озвучить', zh: '声音已关闭：点按以开启并朗读', ko: '소리 꺼짐: 눌러서 켜고 읽기', hi: 'आवाज़ बंद: चालू करके सुनने के लिए टैप करें', ga: 'Fuaim as: tapáil chun í a chur ar siúl agus léamh', es: 'Sonido apagado: toca para activarlo y leer' }
});
// One state, two places: the switch in «Налаштування» → «Голос» and the popup's speakers (crossed out when off).
function setAutoSpeak(on) {
    state.autoSpeak = !!on;
    writeStored('reader_auto_speak', state.autoSpeak ? '1' : '0');
    if (!state.autoSpeak && state.speakingSide) stopTooltipSpeech();
    const btn = document.getElementById('btn-auto-speak');
    if (btn) setMenuSwitch(btn, state.autoSpeak);
    updateSpeakerIcons();
}
(function initAutoSpeakSwitch() {
    const btn = document.getElementById('btn-auto-speak');
    if (btn) btn.onclick = () => setAutoSpeak(!state.autoSpeak);
    setAutoSpeak(state.autoSpeak);
})();
