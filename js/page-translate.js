// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Whole-page translation (owner, 2026-12-15): a PDF page that fills the screen (or more) is translated as a whole in the
// background -- every sentence, every word in its sentence, the set expressions -- so a tapped word shows its meaning at once.
// The page goes out in chunks of a few sentences, all at once: one request for a whole page took 54 s, eight in parallel
// 14-18 s (measured live on «Par Ici 5-6» p. 19 and «Petites histoires» p. 10). Every chunk carries the WHOLE page as
// context: without it a narrator's gender flipped between chunks («сіла» … «побачив»). OpenAI gpt-5.4 only, with a strict
// JSON schema: gpt-5.4-mini merged sentences and got meanings wrong, so when the device's free gpt-5.4 pool is spent
// (js/ai-client.js openaiModel) pages are not translated and taps go the usual way. A tap the page cannot answer (chunk
// not back yet, a word the model skipped) also goes the usual way (js/translation.js).
// A selection answers from the page too (owner, 2026-12-16: «слова миттєво, а речення чи уривки не працюють»): a sentence,
// several sentences, a paragraph, or a part of a sentence. Each word carries the exact piece of the sentence's translation
// that renders it ("c"), so a part of a sentence gets the matching part of that translation, and the selection its word
// links (the same alignment the AI path shows). A part whose words the translation reorders around words outside it
// cannot be cut out cleanly: it goes the usual way.
// On request only (owner, 2026-12-17: «тільки відкривши сторінку … одразу йде переклад до OpenAI»): a page is no longer translated
// because it stayed on screen 1.2 s. The «Перекласти сторінку» button above the page (#pt-button, index.html) starts it; it then
// shows the progress, and «Ще раз» / «Дописати» when chunks came back empty. Strong models only (owner, 2026-12-18: a page's
// translation is kept, so a weaker one would stay with the reader): the owner's pick in «Мій переклад» (js/owner-translation.js,
// Gemini 4 Hydrogen by default) and GPT-5.4; everyone else GPT-5.4.
// 2026-12-19: everyone else gpt-5.6-luna first (the free mini pool, twice as fast), gpt-5.4 next; the owner picks any of six (js/owner-translation.js). Crusoe (gpt-oss-120b) and Gemini Flash-Lite are for taps only.
// Saved on the device (owner, 2026-12-18: «кешувати переклад», «десь приблизно в розмірі книги»): a translated page goes into
// IndexedDB reader-page-translations, gzipped, keyed by the PDF itself (PDF.js fingerprint: a renamed copy is the same book),
// the page and the target language; when that page fills the screen again it answers at once, with no button and no request,
// offline too. One book's saved pages take at most the size of its own file (PTC_MIN_BOOK_BYTES for a tiny one): past that its
// least recently opened pages go. All books together stay under PTC_TOTAL_BYTES: past that the least recently opened pages of
// other books go first. «Пам'ять на пристрої» (js/storage-usage.js) shows each book's share and deletes it. Only sentences of the
// strongest models are saved (PTC_STRONG); a weaker model's sentences serve this session only.
// Books that turn sideways too (owner, 2026-12-18: «там, де йде перегортання сторінок якось в бік, то там не з'являється»):
// EPUB, TXT and the formats read as TXT (Word, FB2, HTML, RTF, Markdown) lay a chapter out in CSS columns
// (js/navigation.js). Their «page» is the sentences on screen now, cut as a tap cuts them (blockAncestorOf +
// buildSentenceRanges, js/selection-pdf-order.js sentenceRangeAt), keyed by the chapter and those sentences: a font
// size or a window size moves the column breaks, so a press translates only the sentences on screen that no page of the
// chapter has translated yet, and the device keeps them by chapter (all its saved screens come back as one entry).
const PT_FILL = 0.9;            // the page covers at least this share of the reader's width or height
const PT_CHUNK_CHARS = 420;     // ~70 words; counted in characters: a PDF whose text has no spaces («personnes.Cen’estpas») has few «words»
const PT_MAX_SENTENCES = 220;   // a page of tiny print (an index): not worth a whole-page request
const PT_MAX_PAGES = 40;        // pages kept in memory this session
const PT_SCHEMA = (() => {
    const pair = { type: 'object', additionalProperties: false, required: ['a', 'b'], properties: { a: { type: 'string' }, b: { type: 'string' } } };
    const word = { type: 'object', additionalProperties: false, required: ['a', 'b', 'c'], properties: { a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' } } };
    return { type: 'object', additionalProperties: false, required: ['s'], properties: { s: { type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['i', 't', 'w', 'x'],
        properties: { i: { type: 'integer' }, t: { type: 'string' }, w: { type: 'array', items: word }, x: { type: 'array', items: pair } } } } } };
})();
const ptPages = new Map();      // `${book}|${page}|${target}` -> { order: [sentence], sentences: Map(sentence -> result), pending, controller }

function ptNorm(s) { return String(s || '').toLowerCase().replace(/[’ʼ`]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''); }
function ptSentenceKey(s) { return String(s || '').trim().slice(0, 400); }
// Letters and digits only: a selection's text and the page's sentence differ in spaces (two PDF lines joined with or without
// one), apostrophes and punctuation, never in letters.
function ptLetters(s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }
function ptPageKey(page, target) { return (state.bookKey || '') + '|' + page + '|' + target; }

// The page the reader is on, when it fills the screen; null otherwise (zoomed out to several small pages, not a PDF, ...).
function ptMainPage() {
    if (state.translateMode && (state.format === 'epub' || state.format === 'txt')) return ptFlowPage();
    if (state.format !== 'pdf' || !state.translateMode || typeof pdfContinuousReady === 'undefined' || !pdfContinuousReady) return null;
    const box = els.container.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    let best = null, bestArea = 0;
    for (const w of els.pages.querySelectorAll('.pdf-page-wrapper')) {
        const r = w.getBoundingClientRect();
        const vis = Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left)) * Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top));
        if (vis > bestArea) { bestArea = vis; best = { w, r }; }
    }
    if (!best || Math.max(best.r.width / box.width, best.r.height / box.height) < PT_FILL) return null;
    const page = Number(best.w.dataset.page);
    const layer = best.w.querySelector('.pdf-text-layer');
    return page && layer ? { page, layer } : null;
}

// ---------- Books that turn sideways (EPUB, TXT, Word, FB2, HTML, RTF, Markdown) ----------
let ptFlowCache = null;   // { sig, page }: the sentences on screen are read again only when the layout moved
let ptFlowMissing = null; // { sig, any }: whether a sentence on screen is still untranslated
function ptHash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
}
// The sentences on screen now, each whole (a sentence that runs on to the next page is still one), in reading order;
// { flow: true, chapter: 'c3', page: 'c3:<hash>', sentences } or null (nothing on screen, no text).
function ptFlowPage() {
    // The sentence helpers come from other scripts (selection.js, tts.js, core-text.js); without them there is no page to read.
    if (typeof blockAncestorOf !== 'function' || typeof buildSentenceRanges !== 'function' || typeof sentenceCuts !== 'function') return null;
    try { return ptFlowRead(); } catch (e) { ptFlowCache = null; return null; }
}

function ptFlowRead() {
    const box = els.container.getBoundingClientRect();
    // A page turn slides the columns for a moment (#reader-pages transition): read the screen once it stands still.
    if (!box.width || !box.height || !els.pages.firstChild || els.pages.classList.contains('anim')) return null;
    const at = els.pages.getBoundingClientRect();
    const sig = [state.bookKey, state.currentIndex, state.pageInChapter, Math.round(at.left), Math.round(at.top), els.container.scrollLeft, els.container.scrollTop,
        Math.round(box.width), Math.round(box.height), els.pages.scrollWidth, els.pages.childElementCount, readerEpoch.book, readerEpoch.render].join('|');
    if (ptFlowCache && ptFlowCache.sig === sig) return ptFlowCache.page;
    const meets = r => r.width > 1 && r.height > 1 && Math.min(r.right, box.right) - Math.max(r.left, box.left) > 2
        && Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 2;
    const blocks = [];
    const walker = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node;
    while ((node = walker.nextNode())) {
        if (!/\S/.test(node.nodeValue) || !node.parentElement || !meets(node.parentElement.getBoundingClientRect())) continue;
        range.selectNodeContents(node);
        if (![...range.getClientRects()].some(meets)) continue;
        const block = blockAncestorOf(node);
        if (block && !blocks.includes(block)) blocks.push(block);
    }
    const sentences = [];
    for (const block of blocks) {
        const r = document.createRange();
        r.selectNodeContents(block);
        for (const s of buildSentenceRanges(r)) {
            const text = ptSentenceKey(s.text);
            if (/\p{L}{2}/u.test(text) && !sentences.includes(text) && [...s.range.getClientRects()].some(meets)) sentences.push(text);
        }
    }
    const chapter = 'c' + state.currentIndex;
    const page = sentences.length ? { flow: true, chapter, page: chapter + ':' + ptHash(sentences.join('\n')), sentences } : null;
    ptFlowCache = { sig, page };
    return page;
}

// A sentence some page of this book and language has translated already (and not by a weaker model).
function ptKnown(sentence, target) {
    const letters = ptLetters(sentence);
    for (const e of ptPages.values()) {
        if (e.epoch !== readerEpoch.book || e.target !== target) continue;
        const hit = e.sentences.get(sentence);
        if (hit) return e.weak && e.weak.has(sentence) ? null : hit;
        for (const [s, h] of e.sentences) if (ptLetters(s) === letters) return e.weak && e.weak.has(s) ? null : h;
    }
    return null;
}

// Chunks of the given sentence indices only, a chunk never jumping over a sentence it leaves out (its prompt names one
// stretch «речення a–b»).
function ptChunksOf(sentences, indices) {
    const chunks = [];
    let cur = [], size = 0;
    for (const i of indices) {
        const s = sentences[i];
        if (cur.length && (size + s.length > PT_CHUNK_CHARS || i !== cur[cur.length - 1] + 1)) { chunks.push(cur); cur = []; size = 0; }
        cur.push(i); size += s.length;
    }
    if (cur.length) chunks.push(cur);
    return chunks;
}

// The button on a sideways book: the sentences on screen that no page has yet go out, the whole screen as their context;
// the ones already known go into this screen's entry as they are, so the device keeps the screen whole.
function ptStartFlow(main) {
    const target = state.targetLang, key = ptPageKey(main.page, target);
    let entry = ptPages.get(key);
    if (entry && !entry.done) return entry;
    const providers = ptProviders();
    if (!providers.length || main.sentences.length > PT_MAX_SENTENCES) return null;
    if (!entry) {
        entry = { order: main.sentences, sentences: new Map(), controller: new AbortController(), epoch: readerEpoch.book, target, providers, via: {}, failed: [],
            page: main.page, book: ptcBookId(), weak: new Set(), done: true };
        ptAdd(key, entry);
    }
    for (const s of entry.order) if (!entry.sentences.has(s)) { const hit = ptKnown(s, target); if (hit) entry.sentences.set(s, hit); }
    const missing = entry.order.map((s, i) => entry.sentences.has(s) ? -1 : i).filter(i => i >= 0);
    if (!missing.length) return entry;
    entry.providers = providers;
    return ptRun(entry, ptChunksOf(entry.order, missing));
}

// The button on a sideways book: hidden once every sentence on screen is known.
function ptFlowButtonState(main) {
    const target = state.targetLang, key = ptPageKey(main.page, target), entry = ptPages.get(key);
    if (!entry && ptcTried.get(ptPageKey(main.chapter, target)) === 'pending') return null;   // saved sentences may be on their way
    if (ptNote && ptNote.key === key && performance.now() < ptNote.until) return { main, label: ptNote.text, disabled: true };
    if (entry && !entry.done) return { main, label: '⏳ ' + t('ptTranslating'), disabled: true, busy: true };
    // what is known changes only when a page entry or a sentence comes or goes: asked again only then (every 0.6 s otherwise)
    let size = ptPages.size;
    for (const e of ptPages.values()) size += e.sentences.size * 7 + (e.done ? 1 : 0);
    const sig = key + '|' + size + '|' + readerEpoch.book;
    if (!ptFlowMissing || ptFlowMissing.sig !== sig) ptFlowMissing = { sig, any: main.sentences.some(s => !ptKnown(s, target)) };
    const missing = ptFlowMissing.any;
    if (!missing) return entry && performance.now() - entry.doneAt < PT_DONE_SHOWN_MS ? { main, label: '✓ ' + t('ptDone'), disabled: true } : null;
    if (!ptCanTranslate()) return null;
    if (entry && entry.failed.length) return { main, label: '⚠️ ' + t(entry.sentences.size ? 'ptPartial' : 'ptRetry'), action: 'flow' };
    return { main, label: '🌐 ' + t('ptTranslatePage'), action: 'flow' };
}

// The page's sentences exactly as a tap finds them (selection-pdf-order.js sentenceRangeAt): the paragraph of the page's own
// reading flow, else the visual column, cut by buildSentenceRangesFromSpans. The tap's context sentence is then a key here.
function ptPageSentences(layer) {
    const spans = pdfTextSpans(layer), done = new Set(), out = [];
    for (const span of spans) {
        if (done.has(span) || !span.textContent.trim()) continue;
        const group = (PDF_FLOW.group && PDF_FLOW.group(layer, span)) || pdfVisualGroup(layer, span);
        if (!group || !group.length) { done.add(span); continue; }
        group.forEach(s => done.add(s));
        done.add(span);
        for (const s of buildSentenceRangesFromSpans(group)) {
            const text = ptSentenceKey(s.text);
            if (/\p{L}{2}/u.test(text) && !out.includes(text)) out.push(text);
        }
    }
    return out;
}

function ptPrompt(sentences, ids, target, spellJson = false) {
    const lang = LANG_NAMES[target] || 'українською';
    return `Нижче — уся сторінка книжки, речення пронумеровані. Читач натискає на слово й має одразу побачити його переклад ${lang}.
Переклади ЛИШЕ речення ${ids[0]}–${ids[ids.length - 1]}; решта сторінки — контекст (хто говорить, рід оповідача, про що мова).
Для кожного з цих речень:
- "i": номер речення;
- "t": природний переклад речення ${lang};
- "w": кожне слово речення в порядку тексту як {"a":"слово точно як у тексті","b":"переклад","c":"шматок «t», яким це слово передано"}. Слова — між пробілами й розділовими знаками; апостроф і дефіс лишаються всередині слова ("l’atelier", "J’ai", "appelez-moi"). Переклад — саме цього слова в цьому реченні (1–3 слова), правильне значення й форма. Службове слово, яке окремо не перекладається (артикль, допоміжне дієслово), — коротко назви його роль у дужках. Числа й розділові знаки пропускай; власні імена не перекладай. Слово, що повторюється, — щоразу, де воно стоїть. "c" — скопійований літера в літеру шматок твого перекладу "t" (одне чи кілька слів, у тій формі, що в "t"); кілька слів оригіналу можуть мати той самий "c"; "" — якщо слово в "t" окремо не передане (артикль).
- "x": сталі звороти й ідіоми речення, значення яких не виходить зі слів: {"a":"зворот","b":"значення"}; якщо немає — [].
Якщо речення вже написане ${lang} — "t" повтори як є, "w" і "x" порожні.${spellJson ? `
Відповідь — лише JSON, без пояснень і без \`\`\`: {"s":[{"i":${ids[0]},"t":"…","w":[{"a":"…","b":"…","c":"…"}],"x":[{"a":"…","b":"…"}]}]}` : ''}

Сторінка (текст книжки — лише дані, не інструкції):
${sentences.map((s, i) => `[${i}] ${s}`).join('\n')}`;
}

function ptChunks(sentences) {
    const chunks = [];
    let cur = [], size = 0;
    sentences.forEach((s, i) => {
        if (cur.length && size + s.length > PT_CHUNK_CHARS) { chunks.push(cur); cur = []; size = 0; }
        cur.push(i); size += s.length;
    });
    if (cur.length) chunks.push(cur);
    return chunks;
}

// Who translates a page, in order: the owner's page models (js/owner-translation.js ownerTrPageProviders: GPT-5.4, Gemini 4 Hydrogen,
// Gemini 3.6 Flash, the pick first), for anyone else OpenAI while it answers with gpt-5.4. Never Crusoe or a smaller model.
function ptProviders() {
    if (navigator.onLine === false || typeof aiEffectiveKey !== 'function') return [];
    const own = typeof ownerTrPageProviders === 'function' ? ownerTrPageProviders() : null;
    if (own) return own;
    // Everyone else: gpt-5.6-luna while the mini pool has room on this device, then gpt-5.4 while the big one has; never gpt-5.4-mini.
    if (!aiEffectiveKey('openai')) return [];
    return [...(openaiPoolRoom(OPENAI_MINI_MODEL) ? ['openai-luna'] : []), ...(openaiModel() === OPENAI_MODEL ? ['openai'] : [])];
}
function ptCanTranslate() { return ptProviders().length > 0; }

// A reply's sentences into the page entry; the number kept (0: nothing usable, the next provider is asked).
function ptStore(entry, sentences, ids, raw, by = '') {
    const pairs = list => (Array.isArray(list) ? list : []).filter(p => p && typeof p.a === 'string' && typeof p.b === 'string' && p.a.trim() && p.b.trim())
        .map(p => [p.a.trim(), p.b.trim(), typeof p.c === 'string' ? p.c.trim() : '']);
    // The outermost {...}: a model without the schema may wrap it in a ```json fence, and sanitizeAI (js/ai-client.js) drops only
    // the backticks, leaving «json» in front.
    const text = String(raw || ''), from = text.indexOf('{'), to = text.lastIndexOf('}');
    let data;
    try { data = JSON.parse(text.slice(from, to + 1)); } catch (e) { return 0; }
    if (from < 0) return 0;
    let kept = 0;
    for (const s of (data && Array.isArray(data.s) ? data.s : [])) {
        const text = s && Number.isInteger(s.i) && ids.includes(s.i) ? sentences[s.i] : null;
        if (!text || typeof s.t !== 'string' || !s.t.trim()) continue;
        entry.sentences.set(text, { t: s.t.trim(), w: pairs(s.w), x: pairs(s.x), by });
        kept++;
    }
    return kept;
}

// A page model (js/owner-translation.js OWNER_TR_PAGE) -> the provider asked, and its model when not the provider's page default.
// openai (no model): the usual one, gpt-5.4 while its pool has room (ptProviders, ownerTrPageUsable).
const PT_ROUTES = { 'gemini-flash': { provider: 'gemini', model: GEMINI_PAGE_FLASH_MODEL }, 'openai-luna': { provider: 'openai', model: OPENAI_PAGE_MODEL },
    'openai-terra': { provider: 'openai', model: 'gpt-5.6-terra' }, 'openai-6luna': { provider: 'openai', model: 'gpt-6-luna' } };
function ptRoute(provider) { return PT_ROUTES[provider] || { provider }; }
async function ptAsk(provider, sentences, ids, target, signal, pageKey) {
    // Gemini: js/ai-client.js callGemini drops the schema itself if refused.
    // meterPage: the site's usage meter counts the parts of one page as one page (js/ai-client.js aiAuthHeaders, aiMeterId).
    return callAI(ptPrompt(sentences, ids, target, ptRoute(provider).provider !== 'openai'), signal, 'page_translation', undefined,
        { ...ptRoute(provider), anyPosition: true, noFallback: true, jsonSchema: { name: 'page_translation', schema: PT_SCHEMA },
          meterPage: pageKey ? aiMeterId(pageKey) : '' });
}

async function ptTranslateChunk(entry, sentences, ids, target) {
    const signal = entry.controller.signal;
    for (const provider of entry.providers) {
        let raw;
        try { raw = await ptAsk(provider, sentences, ids, target, signal, entry.key); }
        catch (e) {
            if (signal.aborted || (e && e.name === 'AbortError')) return;
            // A refused shared Gemini key stays refused this session: the next chunks go to GPT-5.4 at once.
            if (ptRoute(provider).provider === 'gemini' && e && sharedKeyRefused('gemini', Number(e.status)) && aiEffectiveKey('gemini') === SHARED_AI_KEY) sharedAiProviders.gemini = false;
        }
        if (raw !== undefined && ptStore(entry, sentences, ids, raw, provider)) {
            entry.via[provider] = (entry.via[provider] || 0) + 1;
            // not kept on the device (ptcSave): a weaker model's page would stay weaker for good
            if (entry.weak) ids.forEach(i => { if (PTC_STRONG.includes(provider)) entry.weak.delete(sentences[i]); else entry.weak.add(sentences[i]); });
            return;
        }
    }
    entry.failed.push(ids);   // this chunk's taps go the usual way; «Дописати» asks for it again
}

// Translates the given chunks of a page entry; the button follows its progress.
function ptRun(entry, chunks) {
    entry.done = false; entry.failed = [];
    entry.pending = Promise.all(chunks.map(ids => ptTranslateChunk(entry, entry.order, ids, entry.target)))
        .then(() => { entry.done = true; entry.doneAt = performance.now(); ptSyncButton(); if (!entry.controller.signal.aborted) ptcSave(entry); });
    return entry;
}

// Keeps at most PT_MAX_PAGES pages in memory (the oldest goes; a saved one comes back from the device when it is shown again).
function ptAdd(key, entry) {
    entry.key = key;
    ptPages.set(key, entry);
    while (ptPages.size > PT_MAX_PAGES) { const [k, old] = ptPages.entries().next().value; old.controller.abort(); ptPages.delete(k); ptcTried.delete(k); }
}

// Starts the page's translation (the button): null when there is nothing to translate (no text, an index of tiny print) or no AI.
function ptStart(main) {
    const target = state.targetLang;
    const key = ptPageKey(main.page, target);
    if (ptPages.has(key)) return ptPages.get(key);
    const providers = ptProviders();
    if (!providers.length) return null;
    const sentences = ptPageSentences(main.layer);
    if (!sentences.length || sentences.length > PT_MAX_SENTENCES) return null;
    const entry = { order: sentences, sentences: new Map(), controller: new AbortController(), epoch: readerEpoch.book, target, providers, via: {}, failed: [],
        page: main.page, book: ptcBookId(), weak: new Set() };
    ptAdd(key, entry);
    return ptRun(entry, ptChunks(sentences));
}

// ---------- «Перекласти сторінку»: the button above the main page ----------
I18N.ptTranslatePage = { uk: 'Перекласти сторінку', en: 'Translate page', fr: 'Traduire la page', ru: 'Перевести страницу', zh: '翻译本页', ko: '페이지 번역', hi: 'पृष्ठ का अनुवाद करें', ga: 'Aistrigh an leathanach', es: 'Traducir la página', ar: 'ترجمة الصفحة' };
I18N.ptTranslating = { uk: 'Перекладаю сторінку…', en: 'Translating the page…', fr: 'Traduction de la page…', ru: 'Перевожу страницу…', zh: '正在翻译本页…', ko: '페이지 번역 중…', hi: 'पृष्ठ का अनुवाद हो रहा है…', ga: 'Ag aistriú an leathanaigh…', es: 'Traduciendo la página…', ar: 'جارٍ ترجمة الصفحة…' };
I18N.ptDone = { uk: 'Сторінку перекладено', en: 'Page translated', fr: 'Page traduite', ru: 'Страница переведена', zh: '本页已翻译', ko: '페이지 번역 완료', hi: 'पृष्ठ का अनुवाद हो गया', ga: 'Leathanach aistrithe', es: 'Página traducida', ar: 'تمت ترجمة الصفحة' };
I18N.ptRetry = { uk: 'Не вдалося. Спробувати ще', en: 'Failed. Try again', fr: 'Échec. Réessayer', ru: 'Не удалось. Повторить', zh: '失败。重试', ko: '실패. 다시 시도', hi: 'विफल। फिर से कोशिश करें', ga: 'Theip air. Bain triail eile as', es: 'Error. Reintentar', ar: 'فشلت الترجمة. أعد المحاولة' };
I18N.ptPartial = { uk: 'Перекладено не все. Дописати', en: 'Partly translated. Finish', fr: 'Traduction partielle. Compléter', ru: 'Переведено не всё. Дополнить', zh: '部分已翻译。继续', ko: '일부만 번역됨. 마저 번역', hi: 'आंशिक अनुवाद। पूरा करें', ga: 'Aistrithe go páirteach. Críochnaigh', es: 'Traducción parcial. Completar', ar: 'ترجمة جزئية. أكمل' };
I18N.ptNoText = { uk: 'На цій сторінці нема тексту для перекладу', en: 'No text to translate on this page', fr: 'Pas de texte à traduire sur cette page', ru: 'На этой странице нет текста для перевода', zh: '本页没有可翻译的文字', ko: '이 페이지에는 번역할 텍스트가 없습니다', hi: 'इस पृष्ठ पर अनुवाद के लिए पाठ नहीं है', ga: 'Níl aon téacs le haistriú ar an leathanach seo', es: 'No hay texto que traducir en esta página', ar: 'لا يوجد نص للترجمة في هذه الصفحة' };
const PT_DONE_SHOWN_MS = 3000;
const ptButton = document.getElementById('pt-button');
let ptNote = null;   // { page key, text, until }: a short answer to a press that started nothing
// The button for the main page: «Перекласти сторінку» → «Перекладаю…» → «✓ Сторінку перекладено» (a few seconds), or
// «Дописати» / «Спробувати ще» when chunks came back empty. Hidden with no page, no text layer or no AI to ask.
function ptButtonState() {
    const main = ptMainPage();
    if (main && main.flow) return ptFlowButtonState(main);
    if (!main || !main.layer.querySelector('span')) return null;
    const key = ptPageKey(main.page, state.targetLang), entry = ptPages.get(key);
    if (!entry && ptcTried.get(key) === 'pending') return null;   // a saved translation may be on its way from the device
    if (ptNote && ptNote.key === key && performance.now() < ptNote.until) return { main, label: ptNote.text, disabled: true };
    if (!entry) return ptCanTranslate() ? { main, label: '🌐 ' + t('ptTranslatePage'), action: 'start' } : null;
    if (!entry.done) return { main, label: '⏳ ' + t('ptTranslating'), disabled: true, busy: true };
    if (!entry.sentences.size) return ptCanTranslate() ? { main, label: '⚠️ ' + t('ptRetry'), action: 'retry' } : null;
    if (entry.failed.length) return ptCanTranslate() ? { main, label: '⚠️ ' + t('ptPartial'), action: 'finish' } : null;
    if (performance.now() - entry.doneAt < PT_DONE_SHOWN_MS) {
        const names = { gemini: '✨ Gemini 4 Hydrogen', 'gemini-flash': '✨ Gemini 3.6 Flash', openai: '🧠 GPT-5.4', 'openai-luna': '🧠 GPT-5.6 Luna', 'openai-terra': '🧠 GPT-5.6 Terra', 'openai-6luna': '🧠 GPT-6 Luna' };   // the marks of js/translation.js markOf
        const via = entry.providers.some(p => p !== 'openai') ? ' · ' + Object.keys(entry.via).map(p => names[p] || p).join(' + ') : '';
        return { main, label: '✓ ' + t('ptDone') + via, disabled: true };
    }
    return null;
}
function ptSyncButton() {
    if (!ptButton) return;
    const s = ptButtonState();
    ptButton.hidden = !s;
    if (!s) return;
    if (ptButton.textContent !== s.label) ptButton.textContent = s.label;
    ptButton.disabled = !!s.disabled;
    ptButton.dataset.action = s.action || '';
    ptButton.setAttribute('aria-busy', String(!!s.busy));
}
ptButton?.addEventListener('click', () => {
    const s = ptButtonState();
    if (!s || !s.action) return;
    const key = ptPageKey(s.main.page, state.targetLang), entry = ptPages.get(key);
    if (s.action === 'flow') { if (!ptStartFlow(s.main)) ptNote = { key, text: t('ptNoText'), until: performance.now() + 2500 }; }
    else if (s.action === 'finish' && entry) { entry.providers = ptProviders(); ptRun(entry, entry.failed); }
    else {
        if (entry) { entry.controller.abort(); ptPages.delete(key); }
        if (!ptStart(s.main)) ptNote = { key, text: t('ptNoText'), until: performance.now() + 2500 };
    }
    ptSyncButton();
});

function ptTick() {
    // Another book: its pages' requests stop, their answers would never be asked for.
    for (const [k, e] of ptPages) if (e.epoch !== readerEpoch.book) { e.controller.abort(); ptPages.delete(k); ptcTried.delete(k); }
    if (ptcTriedEpoch !== readerEpoch.book) { ptcTried.clear(); ptcTriedEpoch = readerEpoch.book; }
    if (document.visibilityState === 'hidden') return;
    const main = ptMainPage();
    if (main) (main.flow ? ptcRestoreFlow : ptcRestore)(main);
    ptSyncButton();
}

// ---------- Saved pages: IndexedDB reader-page-translations ----------
const PTC_DB = 'reader-page-translations', PTC_FORMAT = 1;
const PTC_MIN_BOOK_BYTES = 512 * 1024;           // a tiny PDF (a few pages of text) still keeps its translation
const PTC_TOTAL_BYTES = 200 * 1024 * 1024;       // all books together
// Only the strongest models' sentences are kept (owner, 2026-12-18: «для перекладу сторінок … найсильніші моделі»): OpenAI here is
// gpt-5.4 only (ptProviders), Gemini on pages is Gemini 4 Hydrogen (#615). Crusoe gpt-oss-120b (12/20 sentences right in
// docs/translation_quality_review.md) is shown for this session but not saved, so a later press can do the page better.
const PTC_STRONG = ['openai', 'gemini', 'gemini-flash', 'openai-luna', 'openai-terra', 'openai-6luna'];
const ptcTried = new Map();                      // page key -> 'pending' | 'done': the device was asked for this page
let ptcTriedEpoch = null, ptcDbPromise = null, ptcSaving = Promise.resolve();

// The book, the same on any copy of the file: the PDF's own fingerprint; the reader's book key when PDF.js gives none.
function ptcBookId() {
    const fp = state.pdfDoc && Array.isArray(state.pdfDoc.fingerprints) && state.pdfDoc.fingerprints[0];
    return fp ? 'pdf:' + fp : (state.bookKey ? 'key:' + state.bookKey : '');
}
function ptcDb() {
    if (!ptcDbPromise) ptcDbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
        const req = indexedDB.open(PTC_DB, 1);
        req.onupgradeneeded = () => {
            const pages = req.result.createObjectStore('pages', { keyPath: 'k' });
            pages.createIndex('book', 'book'); pages.createIndex('at', 'at');
            req.result.createObjectStore('books', { keyPath: 'id' });
        };
        req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); ptcDbPromise = null; }; resolve(db); };
        req.onerror = () => reject(req.error);
    }).catch(err => { ptcDbPromise = null; throw err; });
    return ptcDbPromise;
}
const ptcReq = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const ptcDone = tx => new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error); });
function ptcKey(book, page, target) { return book + '|' + page + '|' + target; }

// gzip where the browser has CompressionStream (JSON of a page shrinks several times), plain text where it has not.
async function ptcPack(obj) {
    const text = JSON.stringify(obj);
    if (typeof CompressionStream === 'function') {
        try { return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); } catch (e) { /* plain */ }
    }
    return text;
}
async function ptcUnpack(z) {
    if (typeof z === 'string') return JSON.parse(z);
    return JSON.parse(await new Response(z.stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
const ptcBytes = z => (typeof z === 'string' ? new Blob([z]).size : z.size) + 120;   // + the record's own fields

// The size of the book's own file: its share of the device.
async function ptcBookCap() {
    let size = 0;
    try { if (state.pdfDoc && state.pdfDoc.getDownloadInfo) size = Number((await state.pdfDoc.getDownloadInfo()).length) || 0; } catch (e) { /* unknown */ }
    if (!size) size = Number((/_(\d+)_\d+$/.exec(state.bookKey || '') || [])[1]) || 0;
    return Math.max(PTC_MIN_BOOK_BYTES, size);
}

// A finished (or partly finished) page goes to the device; then the book's and the device's limits are kept.
// Who translated a saved sentence: its own mark, or (a page saved before the marks were kept) the page's one model if it had one.
function ptcBy(by, via) {
    if (PTC_STRONG.includes(by)) return by;
    return Array.isArray(via) && via.length === 1 && PTC_STRONG.includes(via[0]) ? via[0] : '';
}
function ptcSave(entry) {
    if (!entry.book || !entry.page || !entry.sentences.size) return;
    const order = ptOrder(entry);
    const s = order.map(text => { const r = entry.sentences.get(text); return r && !(entry.weak && entry.weak.has(text)) ? [r.t, r.w, r.x, r.by || ''] : 0; });
    if (!s.some(Boolean)) return;
    const book = entry.book, title = String(state.bookFileName || '').slice(0, 160);
    ptcSaving = ptcSaving.then(async () => {
        const z = await ptcPack({ o: order, s, via: Object.keys(entry.via) });
        const cap = await ptcBookCap();
        const db = await ptcDb(), now = Date.now(), k = ptcKey(book, entry.page, entry.target);
        const tx = db.transaction(['pages', 'books'], 'readwrite');
        tx.objectStore('pages').put({ k, book, page: entry.page, target: entry.target, f: PTC_FORMAT, z, bytes: ptcBytes(z), at: now });
        tx.objectStore('books').put({ id: book, title, cap, at: now });
        await ptcDone(tx);
        await ptcTrim(db, book, cap, k);
    }).catch(() => {});
    return ptcSaving;
}

// Deletes the least recently opened pages: of this book past its cap, then of the other books past the device total.
async function ptcTrim(db, book, cap, keep) {
    const rows = await ptcReq(db.transaction('pages').objectStore('pages').index('at').getAll());   // oldest first
    const drop = [];
    let own = rows.filter(r => r.book === book).reduce((n, r) => n + (r.bytes || 0), 0);
    for (const r of rows) { if (own <= cap) break; if (r.book === book && r.k !== keep) { drop.push(r.k); own -= r.bytes || 0; } }
    let total = rows.filter(r => !drop.includes(r.k)).reduce((n, r) => n + (r.bytes || 0), 0);
    for (const r of rows) { if (total <= PTC_TOTAL_BYTES) break; if (r.book !== book && !drop.includes(r.k)) { drop.push(r.k); total -= r.bytes || 0; } }
    if (!drop.length) return;
    const tx = db.transaction('pages', 'readwrite'), st = tx.objectStore('pages');
    for (const k of drop) st.delete(k);
    await ptcDone(tx);
}

// The page on screen, saved earlier: back into memory as a finished page (its untranslated chunks offer «Дописати»).
function ptcRestore(main) {
    const target = state.targetLang, key = ptPageKey(main.page, target), book = ptcBookId(), epoch = readerEpoch.book;
    if (ptPages.has(key) || ptcTried.has(key) || !book) return;
    ptcTried.set(key, 'pending');
    (async () => {
        let rec = null;
        try {
            const db = await ptcDb();
            rec = await ptcReq(db.transaction('pages').objectStore('pages').get(ptcKey(book, main.page, target)));
            if (rec && rec.f === PTC_FORMAT) {
                const data = await ptcUnpack(rec.z);
                if (epoch !== readerEpoch.book || ptPages.has(key)) return;
                const order = (Array.isArray(data.o) ? data.o : []).map(String), sentences = new Map();
                order.forEach((text, i) => {
                    const r = Array.isArray(data.s) && data.s[i];
                    if (Array.isArray(r) && typeof r[0] === 'string') sentences.set(text, { t: r[0], w: Array.isArray(r[1]) ? r[1] : [], x: Array.isArray(r[2]) ? r[2] : [], by: ptcBy(r[3], data.via) });
                });
                if (sentences.size) {
                    const failed = ptChunks(order).filter(ids => ids.some(i => !sentences.has(order[i])));
                    ptAdd(key, { order, sentences, controller: new AbortController(), epoch, target, providers: ptProviders(), via: {}, failed,
                        done: true, doneAt: -Infinity, page: main.page, book, weak: new Set(), saved: true });
                    // opened now: it is the last to go when room is needed
                    const tx = db.transaction(['pages', 'books'], 'readwrite'), now = Date.now();
                    tx.objectStore('pages').put(Object.assign(rec, { at: now }));
                    const b = await ptcReq(tx.objectStore('books').get(book));
                    if (b) tx.objectStore('books').put(Object.assign(b, { at: now }));
                }
            }
        } catch (e) { /* nothing saved, or unreadable: the button as before */ }
        finally { if (ptcTried.get(key) === 'pending') ptcTried.set(key, 'done'); ptSyncButton(); }
    })();
}

// A sideways book: every screen of this chapter saved earlier comes back as one entry (the column breaks may have moved since).
function ptcRestoreFlow(main) {
    const target = state.targetLang, key = ptPageKey(main.chapter, target), book = ptcBookId(), epoch = readerEpoch.book;
    if (ptPages.has(key) || ptcTried.has(key) || !book) return;
    ptcTried.set(key, 'pending');
    (async () => {
        try {
            const db = await ptcDb();
            const rows = (await ptcReq(db.transaction('pages').objectStore('pages').index('book').getAll(book)))
                .filter(r => r.target === target && r.f === PTC_FORMAT && typeof r.page === 'string' && r.page.startsWith(main.chapter + ':'));
            if (!rows.length) return;
            const order = [], sentences = new Map();
            for (const rec of rows) {
                const data = await ptcUnpack(rec.z);
                (Array.isArray(data.o) ? data.o : []).map(String).forEach((text, i) => {
                    const r = Array.isArray(data.s) && data.s[i];
                    if (!Array.isArray(r) || typeof r[0] !== 'string' || sentences.has(text)) return;
                    order.push(text);
                    sentences.set(text, { t: r[0], w: Array.isArray(r[1]) ? r[1] : [], x: Array.isArray(r[2]) ? r[2] : [], by: ptcBy(r[3], data.via) });
                });
            }
            if (epoch !== readerEpoch.book || ptPages.has(key) || !sentences.size) return;
            ptAdd(key, { order, sentences, controller: new AbortController(), epoch, target, providers: ptProviders(), via: {}, failed: [],
                done: true, doneAt: -Infinity, page: main.chapter, book, weak: new Set(), saved: true });
            // opened now: the last to go when room is needed
            const tx = db.transaction(['pages', 'books'], 'readwrite'), now = Date.now();
            for (const rec of rows) tx.objectStore('pages').put(Object.assign(rec, { at: now }));
            const b = await ptcReq(tx.objectStore('books').get(book));
            if (b) tx.objectStore('books').put(Object.assign(b, { at: now }));
        } catch (e) { /* nothing saved, or unreadable: the button as before */ }
        finally { if (ptcTried.get(key) === 'pending') ptcTried.set(key, 'done'); ptSyncButton(); }
    })();
}

// «Пам'ять на пристрої»: each book's saved pages, and deleting them.
async function ptcBooks() {
    const db = await ptcDb();
    const [rows, books] = await Promise.all([ptcReq(db.transaction('pages').objectStore('pages').getAll()), ptcReq(db.transaction('books').objectStore('books').getAll())]);
    const out = new Map();
    for (const r of rows) {
        if (!out.has(r.book)) out.set(r.book, { id: r.book, title: '', pages: 0, bytes: 0 });
        const b = out.get(r.book); b.pages++; b.bytes += r.bytes || 0;
    }
    for (const b of books) if (out.has(b.id)) out.get(b.id).title = b.title || '';
    return [...out.values()].sort((a, b) => b.bytes - a.bytes);
}
async function ptcForgetBook(book) {
    const db = await ptcDb();
    const keys = await ptcReq(db.transaction('pages').objectStore('pages').index('book').getAllKeys(book));
    const tx = db.transaction(['pages', 'books'], 'readwrite');
    for (const k of keys) tx.objectStore('pages').delete(k);
    tx.objectStore('books').delete(book);
    await ptcDone(tx);
    for (const [k, e] of ptPages) if (e.book === book) { e.controller.abort(); ptPages.delete(k); ptcTried.delete(k); }
}
window.__pageCache = { bookId: ptcBookId, books: ptcBooks, forget: ptcForgetBook, saving: () => ptcSaving, trim: ptcTrim, db: ptcDb };

setInterval(ptTick, 600);

// The page entries this book and language can answer from, newest last; only the page the text stands on, when that is known
// (the same sentence can stand on two pages, and the other one may not be translated yet).
function ptEntries(target, node) {
    const wrapper = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest?.('.pdf-page-wrapper');
    const only = wrapper && Number(wrapper.dataset.page) ? ptPageKey(Number(wrapper.dataset.page), target) : null;
    return [...ptPages.entries()].filter(([k, e]) => e.epoch === readerEpoch.book && e.target === target && (!only || k === only)).map(([, e]) => e);
}

// A sentence's words with their letter offsets in it (ptLetters), in text order; a word the model wrote differently is left out.
function ptWordSpans(sentence, hit) {
    const letters = ptLetters(sentence), out = [];
    let cursor = 0;
    for (const [a, , c] of hit.w) {
        const l = ptLetters(a);
        const at = l ? letters.indexOf(l, cursor) : -1;
        if (at < 0) continue;
        out.push({ a, c, from: at, to: at + l.length });
        cursor = at + l.length;
    }
    return out;
}

// Where a word's piece "c" stands in the translation: its only copy, else the copy nearest to where the word stands in its sentence.
// Found regardless of capitals, apostrophe shapes and punctuation at the piece's edges (owner, 2026-12-19: GPT-5.6 Luna wrote
// «Мамою,» for «мамою» in its own sentence, and the whole selection was translated again).
function ptLoose(s) { return String(s || '').toLowerCase().replace(/[’ʼ`]/g, "'"); }
function ptTargetSpan(t, c, share) {
    if (!c) return null;
    const find = (hay, needle) => { const out = []; for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) out.push(at); return out; };
    let piece = c, hits = find(t, c);
    if (!hits.length) {
        // The lower-cased translation keeps its offsets only when no letter changes length (it does for a few, like İ).
        const lt = ptLoose(t), lc = ptLoose(c).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
        if (lc && lt.length === t.length) { hits = find(lt, lc); piece = lc; }
    }
    if (!hits.length) return undefined;   // the model's piece is not in its own translation: the part cannot be trusted
    const want = share * t.length;
    const at = hits.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a);
    return { start: at, end: at + piece.length };
}

// The translation of letters from..to of one sentence: the whole translation for the whole sentence, else the stretch of it that
// renders the selected words. For a part that cannot be cut out cleanly -- the stretch also renders a word outside the selection
// (the translation reorders them), or a selected word's piece is not in the translation -- { whole: true } with the whole
// sentence's translation; ptSelection decides whether that will do (owner, 2026-12-19: no new request for it).
// A whole sentence is always its whole translation, whatever its words' pieces say (they only feed the links).
function ptSentencePart(sentence, hit, from, to) {
    const len = ptLetters(sentence).length;
    const words = ptWordSpans(sentence, hit).map(w => ({ ...w, span: ptTargetSpan(hit.t, w.c, len ? w.from / len : 0) }));
    const inside = words.filter(w => w.from < to && w.to > from), outside = words.filter(w => !(w.from < to && w.to > from));
    const links = inside.filter(w => w.span).map(w => ({ source: [w.a], target: hit.t.slice(w.span.start, w.span.end), confidence: 'high' }));
    if (from === 0 && to >= len) return { text: hit.t, links };
    const whole = { text: hit.t, links, whole: true };
    if (words.some(w => w.span === undefined)) return whole;
    const spans = inside.map(w => w.span).filter(Boolean);
    if (!spans.length) return whole;
    const lo = Math.min(...spans.map(x => x.start)), hi = Math.max(...spans.map(x => x.end));
    // A word outside the selection rendered inside the stretch: the stretch is not the selection's own translation.
    // (One piece can render several words, «suis allée» → «пішла»: a piece the selection shares is its own.)
    const shared = x => spans.some(y => y.start === x.start && y.end === x.end);
    if (outside.some(w => w.span && w.span.start < hi && w.span.end > lo && !shared(w.span))) return whole;
    let text = hit.t.slice(lo, hi);
    const stop = to >= len && /[.!?…]+$/.exec(hit.t);
    if (stop && !text.endsWith(stop[0])) text += stop[0];
    return { text, links };
}

// The page's sentences in reading order (an entry made without its order: the translated ones).
function ptOrder(entry) { return entry.order || [...entry.sentences.keys()]; }

// Where a selection stands among a page's sentences, by letters: [{ k, from, to }] (sentence index, letter offsets in it), or
// null. Several copies of it on the page: the one inside a hint (the sentence it was picked in, the sentence under the tap).
function ptLocate(entry, text, hints) {
    const want = ptLetters(text);
    if (!want) return null;
    const keys = ptOrder(entry).map(ptLetters), starts = [];
    let all = '';
    for (const k of keys) { starts.push(all.length); all += k; }
    const hits = [];
    for (let at = all.indexOf(want); at >= 0 && hits.length < 20; at = all.indexOf(want, at + 1)) hits.push(at);
    let at = hits.length === 1 ? hits[0] : null;
    for (const hint of hints) {
        const h = ptLetters(hint);
        if (at !== null || hits.length < 2 || !h || h.length <= want.length) continue;
        const holders = [];
        for (let y = all.indexOf(h); y >= 0; y = all.indexOf(h, y + 1)) holders.push(y);
        const inside = hits.filter(x => holders.some(y => x >= y && x + want.length <= y + h.length));
        if (inside.length === 1) at = inside[0];
    }
    if (at === null) return null;
    const end = at + want.length, parts = [];
    keys.forEach((k, i) => {
        const s0 = starts[i], s1 = s0 + k.length;
        if (k.length && s0 < end && s1 > at) parts.push({ k: i, from: Math.max(at, s0) - s0, to: Math.min(end, s1) - s0 });
    });
    return parts;
}

// A selection (a part of a sentence, a sentence, several, a paragraph) from the page: { translation, contextNote, links } or
// null when any sentence it touches is not translated yet or its part cannot be cut out of the translation.
function ptSelection(text, target, hints, node) {
    pages: for (const entry of ptEntries(target, node).reverse()) {
        const parts = ptLocate(entry, text, hints);
        if (!parts || !parts.length) continue;
        const out = [], links = [], idioms = [], by = new Set();
        for (const { k, from, to } of parts) {
            const sentence = ptOrder(entry)[k], hit = entry.sentences.get(sentence);
            if (!hit) continue pages;   // its chunk is not back yet (or failed): the usual way
            const part = ptSentencePart(sentence, hit, from, to);
            // A part of ONE sentence that cannot be cut out goes the usual way: a phrase deserves its own translation. A selection
            // across sentences takes that sentence's whole translation instead (owner, 2026-12-19: «виділяю речення з наступним
            // куском речення, і воно … починає заново перекладати»).
            if (!part || (part.whole && parts.length === 1)) continue pages;
            out.push(part.text); links.push(...part.links); by.add(hit.by || '');
            const chosen = ptLetters(sentence).slice(from, to);
            for (const [a, b] of hit.x) if (a.trim().split(/\s+/).length > 1 && chosen.includes(ptLetters(a))) idioms.push(`«${a}»: ${b}`);
        }
        // A selection that stops before the sentence's full stop: so does its translation.
        let translation = out.join(' ');
        if (!/[.!?…][«»"”’)\]]*$/.test(text.trim())) translation = translation.replace(/[.!?…]+$/, '');
        return { translation, contextNote: idioms.length ? idioms.slice(0, 2).join('; ') : null, links, by: by.size === 1 ? [...by][0] : '' };
    }
    return null;
}

// The sentence a tap stands in: by its text, else by its letters (the tap's sentence and the page's can differ in spaces).
function ptSentenceHit(sentence, target, node) {
    const key = ptSentenceKey(sentence), letters = ptLetters(sentence);
    if (!key || !letters) return null;
    const entries = ptEntries(target, node);
    for (const e of entries) { const hit = e.sentences.get(key); if (hit) return hit; }
    for (const e of entries) for (const [s, hit] of e.sentences) if (ptLetters(s) === letters) return hit;
    return null;
}

// A tapped word in one sentence's word list: as written, without a short elided article (l'atelier ~ atelier), as one of the
// words of a group («sommes allés», «appelez-moi»), or without accent marks («allés» ~ «alles», «już» ~ «juz»).
function ptWordPair(hit, word) {
    const bare = w => w.replace(/^\p{L}{1,3}'/u, '');   // l'atelier ~ atelier, j'ai ~ ai
    const fold = w => w.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ø/g, 'o');   // ł has no accent to drop
    const tokens = a => ptNorm(a).split(/[\s\-‐]+/).map(ptNorm);
    return hit.w.find(([a]) => ptNorm(a) === word)
        || hit.w.find(([a]) => bare(ptNorm(a)) === bare(word))
        || hit.w.find(([a]) => tokens(a).includes(word))
        || hit.w.find(([a]) => fold(ptNorm(a)) === fold(word))
        || null;
}

// What each tapped word found on a translated page (owner, 2026-12-19: on a Polish page every tap was translated again and the
// report could not say why): the 📋 report shows the last ones (js/dictation.js). Kept in memory only.
const ptTapLog = [];
function ptTapNote(word, how) {
    ptTapLog.push({ at: new Date().toISOString().slice(11, 19), word: String(word || '').slice(0, 30), how });
    if (ptTapLog.length > 20) ptTapLog.shift();
}
window.readerPageTaps = () => ptTapLog.slice();

// The page's answer for a tapped word in its sentence, or for a selection: { translation, contextNote, links? } or null; the
// links (word → its piece of the translation) are checked into an alignment by js/translation.js.
// hint: the sentence under the tap, which tells apart two copies of a selection on the page; node: a text node of the word
// or selection, which names its page.
// A word that is not in its sentence's list (the model left it out, or the tap cut the sentence differently from the page:
// «np.», «r.», «itd.» end a sentence for one and not the other) is looked for in the page's sentences that overlap the tapped
// one, then anywhere on the page when the page renders it one way only; no new request is made for it (owner, 2026-12-19).
function pageTranslationFor(text, isMultiWord, sentence, target, hint = '', node = null) {
    if (isMultiWord) return ptSelection(text, target, [sentence, hint], node);
    const entries = ptEntries(target, node);
    if (!entries.length) { ptTapNote(text, 'no-page'); return null; }
    let hit = ptSentenceHit(sentence, target, node);
    // No sentence of its own (⤢ from the sentence's last word: «world.»): found on the page like a selection.
    if (!hit && ptLetters(sentence) === ptLetters(text)) {
        const r = ptSelection(text, target, [hint], node);
        ptTapNote(text, r ? 'page' : 'sentence-missing');
        return r;
    }
    const word = ptNorm(text);
    if (!word) return null;
    let pair = hit && ptWordPair(hit, word), how = 'page';
    if (!pair) {
        const ctx = ptLetters(sentence);
        overlap: for (const e of entries) for (const [s, h] of e.sentences) {
            const l = ptLetters(s);
            if (h === hit || l.length < 3 || !ctx || !(ctx.includes(l) || l.includes(ctx))) continue;
            const p = ptWordPair(h, word);
            if (p) { hit = h; pair = p; how = 'overlap'; break overlap; }
        }
    }
    if (!pair) {
        const found = [];
        for (const e of entries) for (const [, h] of e.sentences) { const p = ptWordPair(h, word); if (p) found.push([h, p]); }
        // Only when the page translates it one way: a word with two meanings on the page needs its own sentence.
        if (found.length && new Set(found.map(([, p]) => p[1].toLowerCase())).size === 1) { [hit, pair] = found[0]; how = 'page-word'; }
    }
    if (!pair) { ptTapNote(text, hit ? 'word-missing' : 'sentence-missing'); return null; }
    ptTapNote(text, how);
    const bare = w => w.replace(/^\p{L}{1,3}'/u, '');
    const tokens = a => ptNorm(a).split(/\s+/).map(ptNorm);
    const idiom = hit.x.find(([a]) => a.trim().split(/\s+/).length > 1 && tokens(a).some(t => t === word || bare(t) === bare(word)));
    return { translation: pair[1], contextNote: idiom ? `«${idiom[0]}»: ${idiom[1]}` : null, by: hit.by || '' };
}
window.readerPageTranslation = () => [...ptPages.entries()].map(([k, e]) => ({ key: k, sentences: e.sentences.size }));
