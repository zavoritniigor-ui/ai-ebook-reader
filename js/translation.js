// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* translation.js — переклад слова/фрагмента у спливаючій підказці й у панелях AI:
 * вирівнювання оригінал↔переклад (alignmentHits/validateAlignment/installAlignment/
 * flashAlignment/alignmentSourceAt через CSS Custom Highlight API), головний
 * обробник тапу/виділення (handleWordOrSelection — дістає й показує переклад,
 * а також підключає кнопки підказки: озвучення, розбір, AI/Ask, розгортання —
 * самі ці функції лишаються в інших модулях, викликаються лише з onclick, тобто
 * відкладено, а не одразу під час завантаження), mainTranslationText/
 * buildTranslationExtras, локальний перекладач Chrome (Translator API, офлайн),
 * розпізнавання англійських фразових дієслів для якості перекладу, і переклад
 * прямо в панелях AI (translatePanelPoint, кнопка "Перекласти").
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Завантажується одразу
 * після js/selection.js: залежить від її sentenceRangeAt/paragraphRangeAt/
 * selectRangeAndTranslate/wordToSentenceEndRangeAt/showSelectionHighlight (уже
 * визначені раніше) та від js/tts.js (speakText/speakInLang/setSpeakSide/
 * stopTooltipSpeech, теж уже завантажені). aiTranslateText/machineTranslate
 * (js/ai-client.js) та startAiTask (поки що в index.html, Крок 8) —
 * форвард-виклики лише всередині callback'ів/async-функцій, це безпечно, бо
 * викликаються не одразу — той самий механізм, що вже описаний у
 * js/pdf-render.js для pdfAnchor. selection.js, зі свого боку, так само
 * форвард-викликає handleWordOrSelection із цього файлу (визначений нижче за
 * документом, ніж її власний тег) — теж лише всередині callback'ів.
 */

// Meaning links name words of both texts; where each one stands is found here, never guessed from positions. A model copies a
// word as it sees it, so a piece is matched letter for letter but blind to case, to the kind of apostrophe (’ ʼ ') and of space
// (the French no-break and thin spaces), and only as whole words (never «а» inside «на»). A word that stands twice is found
// twice: the first link takes its first free copy, the next link the next one (owner, 2026-12-18: «щоб кожне слово з
// перекладу могло підсвітитися»; before, a word that stood twice, «dort … dort», lost its links on both sides).
const alignmentLetter = c => !!c && /[\p{L}\p{N}]/u.test(c);
const alignmentSpace = c => /[\s\u00a0\u202f]/u.test(c);
const alignmentApostrophe = c => /['’ʼ`]/.test(c);
// Every place where a piece stands in a text, as { start, end }. Compared letter by letter, without a RegExp built from the
// model's words: a space run matches any space run, an apostrophe any apostrophe, a letter the same letter in any case.
function alignmentHits(text, piece) {
    const units = [];
    for (const ch of typeof piece === 'string' ? piece.trim() : '') {
        if (alignmentSpace(ch)) { if (units.at(-1) !== ' ') units.push(' '); }
        else units.push(alignmentApostrophe(ch) ? "'" : ch.toLowerCase());
    }
    const hits = [];
    if (!units.length || typeof text !== 'string') return hits;
    const first = units[0], last = units.at(-1), wordStart = alignmentLetter(first), wordEnd = alignmentLetter(last);
    for (let i = 0; i < text.length; i++) {
        if (wordStart && alignmentLetter(text[i - 1])) continue;
        let j = i, ok = true;
        for (const unit of units) {
            if (unit === ' ') {
                if (!alignmentSpace(text[j])) { ok = false; break; }
                while (j < text.length && alignmentSpace(text[j])) j++;
                continue;
            }
            const ch = [...text.slice(j, j + 2)][0];
            if (ch === undefined || (unit === "'" ? !alignmentApostrophe(ch) : ch.toLowerCase() !== unit)) { ok = false; break; }
            j += ch.length;
        }
        if (ok && !(wordEnd && alignmentLetter(text[j]))) hits.push({ start: i, end: j });
    }
    return hits;
}
const spansMeet = (a, b) => a.start < b.end && b.start < a.end;
// Longer selections are translated without word links (several parts of js/translation-ai.js ALIGN_CHUNK_CHARS at once).
const ALIGN_MAX_CHARS = 3000;
// A link as the model gives it: the short pair ["source", "target"] (the source side may be a list of words that stand apart,
// ne … pas) or the older object { source: [...], target, confidence }.
function alignmentLinkIn(link) {
    if (Array.isArray(link) && link.length >= 2) return { source: Array.isArray(link[0]) ? link[0] : [link[0]], target: link[1] };
    if (link && typeof link === 'object' && !Array.isArray(link)) {
        if (link.confidence !== undefined && link.confidence !== 'high') return null;
        return { source: Array.isArray(link.source) ? link.source : [link.source], target: link.target };
    }
    return null;
}
function validateAlignment(source, translation, links) {
    if (!Array.isArray(links)) return [];
    const valid = [], usedSource = [];
    // Words, not sentences (owner, 2026-10-26): a link of a whole sentence or clause would light up everything at once.
    const words = piece => (String(piece).match(/[\p{L}\p{N}]+/gu) || []).length;
    for (const raw of links.slice(0, 160)) {
        const link = alignmentLinkIn(raw);
        if (!link || !link.source.length || link.source.length > 6 || typeof link.target !== 'string') continue;
        if (link.source.reduce((n, piece) => n + words(piece), 0) > 6 || words(link.target) > 6) continue;
        // Each source word belongs to one link: its first copy that no earlier link took.
        const sourceSpans = [];
        for (const piece of link.source) {
            const span = alignmentHits(source, piece).find(h => !usedSource.some(u => spansMeet(u, h)) && !sourceSpans.some(u => spansMeet(u, h)));
            if (!span) { sourceSpans.length = 0; break; }
            sourceSpans.push(span);
        }
        if (!sourceSpans.length) continue;
        const hits = alignmentHits(translation, link.target);
        if (!hits.length) continue;
        // One translated word can render several source words («suis allée» → «пішла»): the link right before with the same
        // word, its source next to this one, shares it; else the first free copy; else a copy an earlier link holds is shared.
        const prev = valid.at(-1), key = link.target.trim().toLowerCase();
        const near = prev && prev.key === key && !/[\p{L}\p{N}]/u.test(source.slice(Math.max(...prev.source.map(s => s.end)), Math.min(...sourceSpans.map(s => s.start))));
        let owner = near ? prev : null, target = null;
        if (!owner) target = hits.find(h => !valid.some(v => spansMeet(v.target, h)));
        if (!owner && !target) owner = valid.find(v => hits.some(h => h.start === v.target.start && h.end === v.target.end)) || null;
        if (!owner && !target) continue;
        usedSource.push(...sourceSpans);
        if (owner) owner.source.push(...sourceSpans);
        else valid.push({ source: sourceSpans, target, key });
    }
    return valid.map(({ source: s, target }) => ({ source: s.sort((a, b) => a.start - b.start), target }));
}
function rangeAtTextOffsets(root, start, end) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange(); let offset = 0, began = false, node;
    while (node = walker.nextNode()) {
        const next = offset + node.length;
        if (!began && start < next) { range.setStart(node, Math.max(0, start-offset)); began = true; }
        if (began && end <= next) { range.setEnd(node, end-offset); return range; }
        offset = next;
    }
    return null;
}
let activeAlignment = null, alignmentTimer, lastReaderHelpContext = null;
const alignmentFlash = document.createElement('div'); alignmentFlash.id = 'alignment-flash';
alignmentFlash.setAttribute('aria-hidden', 'true'); document.body.appendChild(alignmentFlash);
function clearAlignmentFlash() {
    clearTimeout(alignmentTimer); alignmentFlash.replaceChildren();
    els.ttTranslation.querySelectorAll('.alignment-active').forEach(el => el.classList.remove('alignment-active'));
}
function clearAlignment() { activeAlignment = null; clearAlignmentFlash(); }
// Where each letter of the translated source stands on the page. The source is the text the reader picked, and it is
// not always a copy of the page's text: a PDF selection joins its text-layer pieces with spaces (js/selection-highlight.js),
// while the page has no space between two lines or two OCR words; the same sentence can also stand twice on the page.
// So letters are matched, not spaces, and the occurrence the reader picked wins over the others.
const alignmentSkip = ch => /[\s\u00ad\u200b]/u.test(ch);
function alignmentLetters(segments) {
    const text = [], pos = [];
    for (const { node, start, end } of segments) {
        const value = node.nodeValue || '';
        for (let i = Math.max(0, start); i < Math.min(end, value.length); i++) if (!alignmentSkip(value[i])) { text.push(value[i]); pos.push({ node, offset: i }); }
    }
    return { text: text.join(''), pos };
}
function alignmentTextSegments(root, range = null) {
    const segments = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let node;
    while (node = walker.nextNode()) {
        if (range) {
            try { if (!range.intersectsNode(node)) continue; } catch (e) { continue; }
            segments.push({ node, start: node === range.startContainer ? range.startOffset : 0, end: node === range.endContainer ? range.endOffset : node.length });
        } else segments.push({ node, start: 0, end: node.length });
    }
    return segments;
}
// One page position per source character (null for spaces), or null when the source's letters are not there.
function alignmentSourceMap(source, root, picked = null, near = null) {
    const letters = [], index = [];
    for (let i = 0; i < source.length; i++) if (!alignmentSkip(source[i])) { index[i] = letters.length; letters.push(source[i]); }
    const wanted = letters.join('');
    if (!wanted || !root?.isConnected) return null;
    const build = (found, at) => [...source].map((ch, i) => index[i] === undefined ? null : found.pos[at + index[i]]);
    // 1. The reader's own selection: its PDF pieces, or the text nodes of its range.
    const pieces = picked?._pdfPieces?.filter(p => p.node?.isConnected && root.contains(p.node));
    const own = [];
    if (pieces?.length) own.push(pieces);
    try { if (picked && root.contains(picked.startContainer) && !picked.collapsed) own.push(alignmentTextSegments(picked.commonAncestorContainer.nodeType === Node.TEXT_NODE ? picked.commonAncestorContainer.parentNode : picked.commonAncestorContainer, picked)); } catch (e) {}
    const found = alignmentLetters(alignmentTextSegments(root));
    const hits = []; for (let at = found.text.indexOf(wanted); at >= 0 && hits.length < 50; at = found.text.indexOf(wanted, at + 1)) hits.push(at);
    for (const segments of own) {
        const mine = alignmentLetters(segments), at = mine.text.indexOf(wanted);
        if (at < 0) continue;
        const map = build(mine, at), first = map.find(Boolean);
        // Where it stands among the page's letters: after a redraw, the copy nearest to it is the one.
        map.at = hits.find(h => found.pos.slice(h, h + wanted.length).some(p => p.node === first?.node && p.offset === first.offset));
        return map;
    }
    // 2. The whole page: the occurrence that holds the tapped word, else the one nearest to where it was, else the only one.
    if (!hits.length) return null;
    const anchor = picked?.startContainer?.nodeType === Node.TEXT_NODE ? picked.startContainer : near?.node || null;
    let best = hits.find(at => found.pos.slice(at, at + wanted.length).some(p => p.node === anchor || anchor?.contains?.(p.node)));
    if (best === undefined && hits.length === 1) best = hits[0];
    if (best === undefined && Number.isFinite(near?.at)) best = hits.reduce((a, b) => Math.abs(b - near.at) < Math.abs(a - near.at) ? b : a);
    if (best === undefined) return null;
    const map = build(found, best); map.at = best;
    return map;
}
// The map is still true when every mapped letter is still the same letter in the same, still attached, text node.
function alignmentMapLive(map, source) {
    return !!map && map.every((p, i) => !p || (p.node.isConnected && p.node.nodeValue?.[p.offset] === source[i]));
}
function sourceAlignmentRanges(link) {
    if (!activeAlignment?.root.isConnected) return [];
    const a = activeAlignment;
    if (!alignmentMapLive(a.map, a.source)) {
        // The page was redrawn (zoom, a new text layer) or the selection mark was taken off: find the same words again.
        const first = a.map?.find(Boolean);
        a.map = alignmentSourceMap(a.source, a.root, null, { node: first?.node?.isConnected ? first.node : null, at: a.map?.at });
        if (!a.map) return [];
    }
    return link.source.map(span => {
        const inside = a.map.slice(span.start, span.end).filter(Boolean);
        if (!inside.length) return null;
        try {
            const range = document.createRange();
            range.setStart(inside[0].node, inside[0].offset);
            range.setEnd(inside.at(-1).node, inside.at(-1).offset + 1);
            return range;
        } catch (e) { return null; }
    }).filter(Boolean);
}
function installAlignment(source, result, root) {
    if (!result.alignment?.length || !root?.isConnected) return;
    const picked = state.lastSelectedRange || null;
    const map = alignmentSourceMap(source, root, picked, { node: state.lastWordNode || null });
    if (!map) return;
    activeAlignment = { source, root, links: result.alignment, map };
    const fragment = document.createDocumentFragment(); let cursor = 0;
    const ordered = result.alignment.map((link,index) => ({ ...link, index })).sort((a,b) => a.target.start-b.target.start);
    for (const link of ordered) {
        fragment.append(document.createTextNode(result.translation.slice(cursor, link.target.start)));
        const span = document.createElement('span'); span.className = 'alignment-word';
        span.dataset.alignment = link.index; span.tabIndex = 0; span.setAttribute('role','button');
        span.textContent = result.translation.slice(link.target.start, link.target.end);
        span.title = link.source.map(part => source.slice(part.start,part.end)).join(' … ');
        fragment.append(span); cursor = link.target.end;
    }
    fragment.append(document.createTextNode(result.translation.slice(cursor)));
    const note = document.createElement('span'); note.className = 'tt-note';
    note.innerHTML = ' ' + (result.mark || '⚡');   // the provider that really answered (the mark is built from constants and an escaped i18n text)
    // A set expression the selection holds (js/page-translate.js), kept beside the linked words.
    const extra = [];
    if (result.contextNote) { const cx = document.createElement('span'); cx.className = 'tt-context'; cx.textContent = `(${result.contextNote})`; extra.push(document.createTextNode(' '), cx); }
    els.ttTranslation.replaceChildren(fragment, ...extra, note);
}
function flashAlignment(index) {
    const link = activeAlignment?.links[index]; if (!link) return;
    const ranges = sourceAlignmentRanges(link); if (!ranges.length) return;
    clearAlignmentFlash(); cancelTooltipHide();
    const button = els.ttTranslation.querySelector(`[data-alignment="${index}"]`);
    button?.classList.add('alignment-active');
    for (const range of ranges) for (const rect of range.getClientRects()) {
        if (!rect.width || !rect.height) continue;
        const mark = document.createElement('i');
        Object.assign(mark.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
        alignmentFlash.append(mark);
    }
    alignmentTimer = setTimeout(clearAlignmentFlash, 1000);
}
function alignmentSourceAt(x,y) {
    if (!activeAlignment || els.tooltip.style.display !== 'flex' || state.inkMode || document.body.classList.contains('region-mode')) return null;
    const hit = document.elementFromPoint(x,y);
    if (!hit || !activeAlignment.root.contains(hit)) return null;
    for (let i=0; i<activeAlignment.links.length; i++) {
        const ranges = sourceAlignmentRanges(activeAlignment.links[i]);
        if (ranges.some(range => [...range.getClientRects()].some(r => x>=r.left && x<=r.right && y>=r.top && y<=r.bottom))) return i;
    }
    return null;
}
els.ttTranslation.addEventListener('click', e => {
    const word = e.target.closest('[data-alignment]');
    if (word) { e.stopPropagation(); flashAlignment(Number(word.dataset.alignment)); }
});
els.ttTranslation.addEventListener('keydown', e => {
    const word = e.target.closest('[data-alignment]');
    if (word && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flashAlignment(Number(word.dataset.alignment)); }
});
document.addEventListener('click', e => {
    if (state.suppressNextClick || (state.format === 'pdf' && pdfBlockClick)) return;
    const index = alignmentSourceAt(e.clientX,e.clientY);
    if (index !== null) { e.preventDefault(); e.stopPropagation(); flashAlignment(index); }
}, true);
document.addEventListener('scroll', clearAlignmentFlash, true);
window.addEventListener('resize', clearAlignmentFlash);

// The same full-source contract applies to browser/device/offline engines,
// some of which otherwise silently trim their input to 2,000/4,000 chars.
async function translateCompleteSelection(text, translate, signal) {
    const translated = [];
    for (const chunk of translationChunks(text)) {
        if (signal?.aborted) return null;
        const result = await translate(chunk);
        if (!result) return null;
        translated.push(result);
    }
    if (signal?.aborted) return null;
    return translated.join('\n\n');
}

async function handleWordOrSelection(text, clientX, clientY, anchorRect, helpContext = null, helpSource = null) {
    const cleanText = text.trim(); if (!cleanText) return;
    // A bilingual PDF drag's own study-language-only text (js/selection.js), if any — read and
    // cleared HERE so it is consumed exactly once, regardless of which tooltip button (if any)
    // the learner ends up pressing, and can never leak into a later, unrelated tap/selection.
    const grammarSourceOverride = state.lastGrammarSourceText;
    state.lastGrammarSourceText = null;
    // A dragged part of a sentence: the sentence it stands in (js/selection.js), read once like the override above.
    const selectionContext = state.selectionContext || '';
    state.selectionContext = '';
    clearAlignment();
    const isMultiWord = cleanText.split(/\s+/).length > 1;
    const lookupNode = state.lastSelectedRange?.startContainer || state.lastWordNode;
    const lookupRoot = [els.pages, els.askContent, els.grammarContent].find(root => lookupNode && root.contains(lookupNode)) || els.pages;
    // Normal callers resolve the span before highlighting mutates it. This fallback
    // keeps direct/future translation entry points on the same centralized API.
    if (!helpContext) {
        const selected = state.lastSelectedRange;
        const readerTarget = selected && els.pages.contains(selected.startContainer) && els.pages.contains(selected.endContainer)
            ? selected : state.lastWordNode && els.pages.contains(state.lastWordNode) ? state.lastWordNode : null;
        if (readerTarget) helpContext = recordHelpForSpan(readerTarget, helpSource || (isMultiWord ? 'phrase_translation' : 'word_tap'));
    }
    if (helpContext) lastReaderHelpContext = helpContext;
    const task = beginAsyncTask('lookup');
    structToken++; cancelAsyncTasks(['structure', 'structureDeep']);
    if (els.ttStructHost) els.ttStructHost.replaceChildren();
    // Only the selected words are translated, in the sense they have in their sentence.
    const contextSentence = selectionContext || state.ctxSentence;
    const targetLang = state.targetLang;
    // Контекст для кнопок "AI"/"Ask" беремо ОДРАЗУ тут, поки clientX/clientY ще
    // відповідають реальному положенню тексту на екрані — а не пізніше, у самих
    // onclick, де це були б stale screen-координати з моменту тапу. Якщо між тапом і
    // натисканням кнопки сторінка встигла проскролитись/перезумитись/перерендеритись
    // (найпомітніше — Ctrl+колесо: transform застосовується одразу, а renderPdfPage
    // лише за 220мс), повторний sentenceRangeAt(тими самими x,y) поцілив би вже в інший
    // фрагмент тексту. Рядок-текст, на відміну від координат чи Range, лишається
    // коректним незалежно від того, що станеться з DOM/зумом далі.
    let tapContextSentence = '';
    try {
        const r = sentenceRangeAt(clientX, clientY);
        if (r) tapContextSentence = r.toString().trim().slice(0, 400);
    } catch (e) {}
    let tapContextParagraph = '';
    try {
        const pr = paragraphRangeAt(clientX, clientY);
        if (pr) tapContextParagraph = pr.toString().trim().slice(0, 1000);
    } catch (e) {}
    // Переклад кількох слів або цілого речення читається довше, тому таке вікно НЕ
    // закривається саме — воно лишається, доки не тапнути наступне слово чи вбік.
    state.tooltipPersistent = isMultiWord;
    state.speakResume = null;      // нове слово — стара позиція вже не має сенсу
    // Автоозвучення йде тією стороною, чий динамік натискали останнім: оригінал —
    // одразу, переклад — після того, як він надійде (нижче).
    // A word or sentence the book's own narration plays is not read again by the system voice (js/book-speech.js).
    // The mark belongs to this one call: it is cleared here, so a later lookup from another path is read as usual.
    const bookSpeaks = state.bookSpeechTap;
    state.bookSpeechTap = false;
    // ...and its 🔊 plays that narration again (the same word said alone, the same passage), not the system voice.
    const bookReplay = bookSpeaks && typeof bsTakeReplay === 'function' ? bsTakeReplay() : null;
    if (state.autoSpeak && state.speakSide === 'original' && !bookSpeaks) speakText(cleanText, 'orig');
    updateSpeakSideUI();
    
    // Спочатку заповнюємо вміст, і ЛИШЕ ПОТІМ міряємо. Раніше розмір знімався, поки
    // у вікні ще стояло "Переклад...", тому довгий переклад речення розсовував вікно
    // вже після позиціонування — і воно виїжджало за край екрана.
    els.ttOriginal.textContent = cleanText;
    els.ttOriginal.title = cleanText;
    els.ttOriginal.setAttribute('aria-label', cleanText);
    els.ttTranslation.textContent = t('translating');
    if (typeof clearDictionaries === 'function') clearDictionaries();
    els.tooltip.style.visibility = 'hidden';
    els.tooltip.style.display = 'flex';
    positionTooltip(clientX, clientY, anchorRect);
    els.tooltip.style.visibility = 'visible';
    state.tooltipAnchor = { clientX, clientY, anchorRect };
    if (typeof showBookMarkForTap === 'function') showBookMarkForTap();   // у виділеному місці — його нотатка (js/book-marks.js)
    // No auto-close countdown while the translation is loading: AI/network latency must not eat the reader's time.
    // Single words start the usual countdown only once a translation is actually on screen (below).
    cancelTooltipHide();
    state.tooltipLoading = true;

    // Динамік оригіналу: озвучує оригінал і робить його активною стороною.
    // Динамік оригіналу — перемикач: клац читає, повторний клац зупиняє, наступний
    // продовжує з місця зупинки.
    // Sound on/off lives on these speakers too (owner, 2026-12-08: «вимикати у вікні перекладу кнопкою динаміка … перекреслено»):
    // crossed out = off, a tap turns it on and reads; a tap on the active side's speaker while nothing is playing turns it
    // off (crossed out). While off, a tapped word asks no voice at all (state.autoSpeak above).
    const speakerTap = (side, speakingKey) => {
        if (!state.autoSpeak) { setAutoSpeak(true); return 'read'; }
        if (state.speakingSide === speakingKey) return 'stop';
        if (state.speakSide === side) { setAutoSpeak(false); return 'muted'; }
        return 'read';
    };
    els.ttReplayBtn.onclick = (e) => {
        e.stopPropagation();
        cancelTooltipHide();
        // The book's own narration (a local file, no request) keeps 🔊 as its replay button; a crossed-out 🔊 turns sound on first.
        if (bookReplay) {
            if (!state.autoSpeak) setAutoSpeak(true);
            if (state.speakingSide) stopTooltipSpeech();   // the translation being read by the system voice
            if (bsReplay(bookReplay)) return;
        }
        const tap = speakerTap('original', 'orig');
        if (tap === 'muted') return;
        if (tap === 'stop') { stopTooltipSpeech(); return; }
        setSpeakSide('original');
        const r = state.speakResume;
        const from = (r && r.side === 'orig' && r.pos < cleanText.length - 1) ? r.pos : 0;
        state.speakResume = null;
        speakText(cleanText, 'orig', from);
    };
    // Динамік перекладу: озвучує переклад ОБРАНОЮ мовою і робить його активною стороною.
    els.ttSpeakTranslation.onclick = (e) => {
        e.stopPropagation();
        cancelTooltipHide();
        const tap = speakerTap('translation', 'tr');
        if (tap === 'muted') return;
        if (tap === 'stop') { stopTooltipSpeech(); return; }
        setSpeakSide('translation');
        const txt = mainTranslationText();
        const r2 = state.speakResume;
        const from2 = (r2 && r2.side === 'tr' && r2.pos < txt.length - 1) ? r2.pos : 0;
        state.speakResume = null;
        speakInLang(txt, state.targetLang, 'tr', from2);
    };
    // Кнопка розширення: слово → речення → абзац (альтернатива утриманню пальця).
    // Кнопка виділення: 1-е натискання — від слова ДО КІНЦЯ РЕЧЕННЯ (до крапки),
    // 2-е — усе речення повністю, 3-є — весь абзац.
    els.ttExpandBtn.onclick = (e) => {
        e.stopPropagation();
        cancelTooltipHide();
        const p = state.lastTapPoint;
        if (!p) return;
        if (state.expandLevel === 0) {
            state.expandLevel = 1;
            selectRangeAndTranslate(wordToSentenceEndRangeAt(p.x, p.y), p.x, p.y, 'phrase_translation');
        } else if (state.expandLevel === 1) {
            state.expandLevel = 2;
            selectRangeAndTranslate(sentenceRangeAt(p.x, p.y), p.x, p.y, 'sentence_translation');
        } else {
            state.expandLevel = 3;
            selectRangeAndTranslate(paragraphRangeAt(p.x, p.y), p.x, p.y, 'paragraph_translation');
        }
    };

    // Розбір речення: частини фарбуються прямо в тексті, легенда — у вікні підказки (js/sentence-structure.js).
    els.ttStructBtn.onclick = (e) => {
        e.stopPropagation();
        cancelTooltipHide();
        state.tooltipPersistent = true;   // як і для «Граматики»: вікно й підсвітка лишаються, поки читач їх не закриє
        if (helpContext) recordHelpForSpan(helpContext, 'grammar');
        analyzeSentenceInText(state.ctxSentence || cleanText);
    };
    // 🎤 «Вимова» (js/game-say.js): this word or selection read aloud from the book, its words coloured on the page.
    if (typeof sayBindTooltip === 'function') sayBindTooltip(cleanText);

    els.ttAiBtn.onclick = (e) => {
        e.stopPropagation();
        cancelTooltipHide();
        // Keep the popup (source + translation) and the green selection while Grammar works (P1-3); the
        // drawer itself still opens only when the learner opens it (#119 contract: analysis runs behind the
        // closed drawer, the tab turns ready).
        state.tooltipPersistent = true;
        if (helpContext) recordHelpForSpan(helpContext, 'grammar');
        const grammarText = (grammarSourceOverride && grammarSourceOverride !== cleanText) ? grammarSourceOverride : cleanText;
        state.lastGrammarSentence = (tapContextSentence && tapContextSentence !== grammarText) ? tapContextSentence : '';
        startAiTask(grammarText, 'grammar');
    };
    els.ttAskBtn.onclick = (e) => {
        e.stopPropagation();
        cancelTooltipHide();
        els.tooltip.style.display = 'none';
        if (helpContext) recordHelpForSpan(helpContext, 'ask_ai');
        // Те саме речення-контекст, що й для граматики (з моменту тапу, не stale-координат).
        state.lastGrammarSentence = (tapContextSentence && tapContextSentence !== cleanText) ? tapContextSentence : '';
        state.lastAskParagraph = tapContextParagraph;
        // Пріоритет — мовний розбір: саме він потрібен найчастіше. Енциклопедичне
        // пояснення лишається окремою кнопкою в самій панелі, за запитом.
        // An explicit selection action: this IS the new context a typed follow-up question may use.
        state.lastAskContext = cleanText;
        startAiTask(cleanText, 'level');
    };

    // Мова оригіналу — за САМИМ фрагментом і його контекстом, а не за сторінкою.
    // У двомовній книзі (і в панелі AI, де текст може бути іншою мовою) сторінка не
    // показник: французьке "par" на англійській сторінці перекладалось як англійське.
    const srcCode = langForText(cleanText).slice(0, 2);
    // Ключ кешу містить і мову ОРИГІНАЛУ. Без цього слово, перекладене раз в
    // англійській книзі, поверталося з того ж кешу у французькій — саме тому
    // "car" (фр. "оскільки") показувалось як "автомобіль", і саме з другого разу.
    // Переклад слова тепер залежить від речення, тому в ключ кешу входить і контекст:
    // "fait" у різних реченнях — це різні значення, і одне не має підміняти інше.
    const ctxKey = isMultiWord ? (selectionContext ? '@' + selectionContext.slice(0, 80).toLowerCase() : '') : '@' + (contextSentence || '').slice(0, 80).toLowerCase();
    // v3 (2026-12-18): a selection saved before every word got its link is asked once more, with the links.
    const cacheKey = (isMultiWord ? 'complete-v3|' : '') + srcCode + '>' + state.targetLang + '|' + (isMultiWord ? cleanText : cleanText.toLowerCase()) + ctxKey;
    const myLookup = ++state.lookupToken;   // щоб пізня відповідь не перебила новий тап
    // Free dictionaries for a word, by themselves (js/dictionaries.js): asked at once, beside the translation -- never after
    // it (the dictionary meanings from machine translation can take long or never answer).
    if (!isMultiWord && typeof appendDictionaries === 'function') appendDictionaries(cleanText, srcCode, myLookup, task.signal);

    let alignmentResult = null;
    let translated = true;   // false only when no translation arrived (the error text is shown instead)
    if (!state.translationCache[cacheKey]) {
        const stored = await readStoredTranslation(cacheKey);   // переклад з попередніх запусків
        if (myLookup !== state.lookupToken || !task.current()) return;
        if (stored) state.translationCache[cacheKey] = stored;
    }
    // The page this word or selection stands on was already translated as a whole (js/page-translate.js): its answer, at once.
    const pagePre = !state.translationCache[cacheKey] && lookupRoot === els.pages && typeof pageTranslationFor === 'function'
        ? pageTranslationFor(cleanText, isMultiWord, contextSentence || cleanText, targetLang, tapContextSentence, lookupNode) : null;
    if (state.translationCache[cacheKey]) {
        const cached = state.translationCache[cacheKey];
        els.ttTranslation.innerHTML = typeof cached === 'string' ? cached : cached.html;
        alignmentResult = typeof cached === 'object' ? cached : null;
    } else if (pagePre) {
        // The mark of the model that translated this sentence of the page (js/page-translate.js ptStore): ✨ Gemini, 🧠 GPT-5.4.
        // A page saved before the marks were kept, or a selection over sentences of both, shows 🧠 as before.
        const pageMark = /^gemini/.test(pagePre.by || '') ? '✨' : '🧠';
        const html = escapeHtml(pagePre.translation) + (pagePre.contextNote ? ` <span class="tt-context">(${escapeHtml(pagePre.contextNote)})</span>` : '') + ` <span class="tt-note">${pageMark}</span>`;
        els.ttTranslation.innerHTML = html;
        // A selection's word links, as the AI path gives them (installed below).
        const pageLinks = pagePre.links ? validateAlignment(cleanText, pagePre.translation, pagePre.links) : [];
        alignmentResult = pageLinks.length ? { translation: pagePre.translation, alignment: pageLinks, contextNote: pagePre.contextNote, mark: pageMark } : null;
        state.translationCache[cacheKey] = alignmentResult ? { ...alignmentResult, html } : html;
        storeTranslation(cacheKey, state.translationCache[cacheKey], 'ai');
    } else {
        // Groq відповідає настільки швидко, що змагатися з машинним перекладом
        // немає сенсу: онлайн усе перекладає AI — і слова, і речення. Машинний
        // лишається виключно як запасний варіант, коли немає мережі або ключа.
        let html = null, quality = null;   // звідки переклад: 'ai' | 'mt' | 'local' | 'device' (офлайн-пакет) — від цього залежить, чи його зберігати
        // МИТТЄВИЙ ШАР (лише слова): локальна модель Chrome перекладає без мережі й показується ОДРАЗУ; щойно приходить AI
        // (за маршрутизацією завдань — Groq), він замінює її. Запускається тут же, в обробнику тапу: створення моделі
        // ('downloadable') вимагає жесту користувача, а фонове «розігрівання» його не має — тому раніше локальний
        // переклад на комп'ютері практично ніколи не вмикався.
        let aiDone = false;
        if (!isMultiWord) {
            waitForResult(translateCompleteSelection(cleanText, part => translateLocally(part, srcCode, targetLang), task.signal), task.signal, 8000).then(local => {
                if (!local || aiDone || myLookup !== state.lookupToken || !task.current()) return;
                els.ttTranslation.innerHTML = escapeHtml(local) + ' <span class="tt-note">⌂</span>';
                const a = state.tooltipAnchor; if (a) positionTooltip(a.clientX, a.clientY, a.anchorRect);
            }).catch(() => {});
        }
        // Мережа, що лише здається живою (Wi-Fi без інтернету), тримала б читача до тайм-ауту AI: через кілька секунд відповідає встановлений
        // офлайн-пакет (js/offline-translate.js), а пізня відповідь AI його замінює. Без пакета offlineTranslate одразу повертає null.
        // The preview's job is kept: when the AI then fails, the main path below takes its answer instead of translating again.
        let previewWord = null, previewSentence = null;
        const previewTimer = setTimeout(async () => {
            // a word: its meaning in this sentence (js/offline-translate.js offlineTranslateWord), a phrase: as it is
            const word = !isMultiWord ? await (previewWord = offlineTranslateWord(cleanText, contextSentence, srcCode, targetLang, task.signal)) : null;
            const local = word ? null : isMultiWord ? await (previewSentence = translateCompleteSelection(cleanText, part => offlineTranslateSentence(part, srcCode, targetLang, task.signal), task.signal)) : null;   // with the pack's dictionary, if any
            if (!(word || local) || aiDone || myLookup !== state.lookupToken || !task.current()) return;
            els.ttTranslation.innerHTML = word ? offlineTrWordHtml(word) : escapeHtml(local) + ' <span class="tt-note">⌂</span>';
            const a = state.tooltipAnchor; if (a) positionTooltip(a.clientX, a.clientY, a.anchorRect);
        }, OFFLINE_TR_PREVIEW_MS);
        // Онлайн: спершу Groq (відповідає за секунду-дві, ⚡). OpenAI (🧠) питаємо ЛИШЕ тоді, коли Groq не дав придатної відповіді
        // (помилка, тайм-аут, порожньо) — чекати на повільний OpenAI при кожному тапі було задовго.
        const probe = navigator.onLine ? ensureSharedAiProviders() : null;   // the site's shared Groq must be known before the order is chosen
        if (probe) await probe;
        const providers = navigator.onLine && aiAvailable() ? translationProviders() : [];
        const askProvider = (p, info) => aiTranslateText(cleanText, srcCode, task.signal, targetLang, contextSentence, isMultiWord && cleanText.length <= ALIGN_MAX_CHARS, p || null, info);
        // 🧠 mini: OpenAI's smaller model answered -- this device used up the day's free pool of the big one (js/ai-client.js, openaiModel).
        // ⚡: the fast gpt-oss-120b, from Groq or (the owner's keys) Crusoe directly or through OpenRouter -- the same model, the same mark.
        // ✦: Gemini (the owner's own order, js/owner-translation.js); « 5.2»: the owner's GPT-5.2.
        // One mark per provider (js/owner-translation.js OWNER_TR_MARKS): 🧠 GPT-5.4, 💡 GPT-5.2, 🚀 Crusoe, ✨ Gemini, ⚡ Groq.
        const markOf = (p, model) => p === 'crusoe' ? '🚀' : p === 'gemini' ? '✨' : p === 'groq' || p === 'openrouter' ? '⚡'
            : p === 'openai' && /^gpt-5\.2/.test(model || '') ? '💡' : '🧠' + (p === 'openai' && /mini/.test(model || '') ? ' mini' : '');
        const answered = {};   // who REALLY answered: a refused shared Groq key is repeated on the shared OpenAI inside the request, the mark must follow
        let ai = await askProvider(providers[0] || null, answered);   // без ключа aiTranslateText сама повертає null
        let aiMark = markOf(answered.provider || providers[0], answered.model), aiBy = answered.provider || providers[0];
        // The next provider ONLY when the ones before gave no usable answer (the owner: in their own order, «Мій переклад»).
        for (const p of providers.slice(1)) {
            if (ai || myLookup !== state.lookupToken || !task.current()) break;
            const next = {}; ai = await askProvider(p, next); aiBy = next.provider || p; aiMark = markOf(aiBy, next.model);
        }
        // OpenAI's mark after Groq refused for a quota (HTTP 429): say so, or the reader takes it for broken routing.
        if (ai && providers[0] === 'groq' && aiBy === 'openai' && groqLimitedRecently()) aiMark += ' · ' + escapeHtml(t('aiNoteGroqLimit'));
        aiDone = true;
        clearTimeout(previewTimer);
        if (myLookup !== state.lookupToken || !task.current()) return;
        const renderAi = (result, mark) => {
            const al = typeof result === 'object' ? { ...result, mark } : null;   // the mark travels with the cached alignment, which paints its own
            return { al, html: escapeHtml(al ? result.translation : result) +
                (al?.contextNote ? ` <span class="tt-context">(${escapeHtml(al.contextNote)})</span>` : '') + ` <span class="tt-note">${mark}</span>`
                    + (al?.phrase ? `<div class="tt-extra tt-phrase"><b>${escapeHtml(al.phrase.text)}</b> — ${escapeHtml(al.phrase.tr)}</div>` : '') };
        };
        if (ai) {
            const main = renderAi(ai, aiMark);
            alignmentResult = main.al;
            html = main.html;
            els.ttTranslation.innerHTML = html;
            // Dictionary additions must not delay completion, speech or caching of the AI answer.
            // A later tap owns the popup: a late dictionary response must never overwrite it.
            if (!isMultiWord) {
                machineTranslate(cleanText, srcCode, false, task.signal, targetLang).then(m => {
                    if (!m.extras || myLookup !== state.lookupToken || !task.current()) return;
                    const enriched = main.html + m.extras;
                    els.ttTranslation.innerHTML = enriched;
                    state.translationCache[cacheKey] = main.al ? { ...main.al, html: enriched } : enriched;
                    storeTranslation(cacheKey, state.translationCache[cacheKey], 'ai');
                    const a = state.tooltipAnchor; if (a) positionTooltip(a.clientX, a.clientY, a.anchorRect);
                }).catch(() => {});
            }
            quality = 'ai';
        } else if (isMultiWord) {
            // Речення й фрази онлайн — лише через AI (машинний переклад Google не бачить контексту). Без AI (офлайн, без ключа чи AI не відповів)
            // перекладає локальна модель Chrome на пристрої (⌂), а де її нема (Android) — встановлений офлайн-пакет; якщо немає й його —
            // показуємо причину.
            let local = null, mark = '⌂';
            try { local = await waitForResult(translateCompleteSelection(cleanText, part => translateLocally(part, srcCode, targetLang), task.signal), task.signal, 20000); } catch (e) { if (e && e.name === 'AbortError') return; }
            if (local) quality = 'local';
            else {
                // The AI on the device (js/device-llm.js) sees the context and translates better than the offline pack, which is the last resort.
                try { local = await translateCompleteSelection(cleanText, part => deviceLlmTranslate(part, srcCode, targetLang, selectionContext, task.signal), task.signal); } catch (e) { if (e && e.name === 'AbortError') return; }
                if (local) { quality = 'device'; mark = t('dlMark'); }
                else if ((local = await (previewSentence || translateCompleteSelection(cleanText, part => offlineTranslateSentence(part, srcCode, targetLang, task.signal), task.signal)))) quality = 'device';
            }
            if (myLookup !== state.lookupToken || !task.current()) return;
            if (local) html = escapeHtml(local) + ` <span class="tt-note">${escapeHtml(mark)}</span>`;
            else {
                els.ttTranslation.textContent = !aiAvailable() ? t('sentenceNeedsAi') : (!navigator.onLine ? t('sentenceNeedsOnline') : t('sentenceAiFailed'));
                translated = false;
                offlineTrSuggest(srcCode, targetLang);
            }
        } else {
            try {
                const m = await machineTranslate(cleanText, srcCode, isMultiWord, task.signal, targetLang);
                if (myLookup !== state.lookupToken || !task.current()) return;
                html = m.html; quality = 'mt';
            } catch (e) {
                // Ні мережі, ні моделі Chrome: слово перекладає AI на пристрої (з контекстом речення), інакше встановлений офлайн-пакет.
                if (e && e.name === 'AbortError') return;
                let local = null, mark = '⌂';
                try { local = await deviceLlmTranslate(cleanText, srcCode, targetLang, contextSentence, task.signal); } catch (err) { if (err && err.name === 'AbortError') return; }
                let word = null;
                if (local) mark = t('dlMark');
                else word = await (previewWord || offlineTranslateWord(cleanText, contextSentence, srcCode, targetLang, task.signal));   // the word as meant in its sentence
                if (myLookup !== state.lookupToken || !task.current()) return;
                if (word) { html = offlineTrWordHtml(word); quality = 'device'; }
                else if (local) { html = escapeHtml(local) + ` <span class="tt-note">${escapeHtml(mark)}</span>`; quality = 'device'; }
                else { els.ttTranslation.textContent = e.message || t('error'); translated = false; offlineTrSuggest(srcCode, targetLang); }
            }
        }
        if (!task.current()) return;
        if (html) {
            els.ttTranslation.innerHTML = html;
            if (quality !== 'device') {   // грубіший переклад офлайн-пакета не запам'ятовується: наступний тап онлайн знову питає AI
                state.translationCache[cacheKey] = alignmentResult ? { ...alignmentResult, html } : html;
                storeTranslation(cacheKey, state.translationCache[cacheKey], quality);
            }
        }
    }
    if (task.current() && alignmentResult) installAlignment(cleanText, alignmentResult, lookupRoot);
    // Якщо активна сторона — переклад, озвучуємо його саме зараз: раніше тексту
    // ще не існувало, бо він приходить із мережі.
    if (state.autoSpeak && task.current() && els.tooltip.style.display !== 'none' && state.speakSide === 'translation') speakInLang(mainTranslationText(), targetLang, 'tr');
    // Переклад прийшов і змінив розмір вікна — розміщуємо його заново вже за
    // фактичними розмірами, інакше довгий текст виштовхував би вікно за край.
    const a = state.tooltipAnchor;
    if (a) positionTooltip(a.clientX, a.clientY, a.anchorRect);
    // Для одного слова відлік починається лише тоді, коли переклад справді з'явився на екрані
    // (не від відкриття вікна). Для речення таймера немає взагалі — вікно лишається відкритим.
    // A failed lookup keeps its error visible until dismissed; a popup the reader already closed gets no timer.
    if (myLookup !== state.lookupToken) return;
    state.tooltipLoading = false;
    if (!isMultiWord && translated && els.tooltip.style.display !== 'none') scheduleTooltipHide();
    // «Мої слова» (js/my-words.js): one word tapped on the book page joins the reader's word list, with the sentence it stands in.
    if (!isMultiWord && translated && lookupRoot === els.pages && state.bookKey && typeof myWordsCapture === 'function') {
        try { Promise.resolve(myWordsCapture({ word: cleanText, src: srcCode, tgt: targetLang, translation: mainTranslationText(), sentence: tapContextSentence || contextSentence || '', phrase: alignmentResult && alignmentResult.phrase })).catch(() => {}); } catch (e) {}
    }


}

// Лише основний переклад, без переліку значень і службової позначки — саме його
// озвучуємо, інакше динамік зачитував би весь словниковий список.
function mainTranslationText() {
    const clone = els.ttTranslation.cloneNode(true);
    clone.querySelectorAll('.tt-extra, .tt-note, .tt-ai-line').forEach(n => n.remove());
    return clone.textContent.trim();
}

// Розбирає додаткові секції відповіді перекладача: для окремого слова — словникову
// статтю (усі значення за частинами мови), для фрагмента — альтернативні варіанти.
// Саме брак переліку значень і робив переклад окремого слова неоднозначним.
// Той самий переклад, якщо збігаються слова (без регістру й розділових знаків) на ≥ 50% за Жаккаром.
function isNearDuplicateTranslation(a, b) {
    const words = v => new Set(String(v || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
    const x = words(a), y = words(b);
    if (!x.size || !y.size) return x.size === y.size;
    let shared = 0;
    for (const w of x) if (y.has(w)) shared++;
    return shared / (x.size + y.size - shared) >= 0.5;
}

function buildTranslationExtras(data, mainTranslation) {
    const main = (mainTranslation || '').trim().toLowerCase();
    let out = '';

    // data[1] — словникова стаття: [частина мови, [значення...], ...]
    const dict = Array.isArray(data[1]) ? data[1] : null;
    if (dict && dict.length) {
        const rows = [];
        dict.forEach(entry => {
            const pos = entry && entry[0];
            const terms = Array.isArray(entry && entry[1]) ? entry[1] : [];
            const list = terms.filter(term => typeof term === 'string' && term.trim() && term.trim().toLowerCase() !== main).slice(0, 6);
            if (list.length) rows.push(`<div class="tt-sense"><span class="tt-pos">${escapeHtml(pos || '')}</span> ${escapeHtml(list.join(', '))}</div>`);
        });
        if (rows.length) out += `<div class="tt-extra">${rows.join('')}</div>`;
        return out;
    }

    // data[5] — альтернативні переклади фрагмента
    let alts = [];
    try {
        (data[5] || []).forEach(seg => {
            (seg[2] || []).forEach(a => { if (a && a[0]) alts.push(a[0]); });
        });
    } catch (e) {}
    // Альтернативи речення часто лише переставляють розділові знаки чи міняють одне слово ("думати" / "вважати"):
    // це той самий переклад, а не «ще один варіант», тож показуємо лише справді відмінні від основного й одне від одного.
    const kept = [];
    for (const a of new Set(alts)) if (!isNearDuplicateTranslation(a, main) && !kept.some(k => isNearDuplicateTranslation(a, k))) kept.push(a);
    alts = kept.slice(0, 2);
    if (alts.length) out += `<div class="tt-extra"><div class="tt-sense"><span class="tt-pos">${t('more')}</span> ${escapeHtml(alts.join(' · '))}</div></div>`;
    return out;
}

// ========== ЗБЕРЕЖЕНІ ПЕРЕКЛАДИ (між запусками) ==========
// Кеш у пам'яті (state.translationCache) жив лише до закриття застосунку, тож те саме слово в тому самому реченні
// після перезапуску знову йшло в мережу. Тепер готовий результат (той самий об'єкт, що й у пам'яті) лежить і в IndexedDB
// під тим самим ключем (мова оригіналу > мова перекладу | текст @ речення). Зберігаються лише переклади AI ('ai') і
// машинні ('mt'); локальна модель Chrome (⌂) і так миттєва. Машинний береться зі сховища лише коли AI зараз недоступний —
// інакше один збій AI назавжди закріпив би слабший переклад. Не більше TR_STORE_MAX записів (найдавніші йдуть першими).
// Помилки сховища тихі: переклад працює як раніше.
// Скидання кешу в пам'яті (cancelAIRequests після зміни ключа AI; тести) — свідомий «чистий старт»: до наступного запуску
// збережені переклади теж не читаються й не пишуться (порівнюється сам об'єкт кешу, створений при старті).
const TR_DB = 'reader-translations', TR_STORE = 'tr', TR_STORE_MAX = 5000, trStartCache = state.translationCache;
let trDbPromise = null, trWrites = 0;
function trStoreActive() { return state.translationCache === trStartCache; }
function trDb() {
    if (!trDbPromise) trDbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
        const req = indexedDB.open(TR_DB, 1);
        req.onupgradeneeded = () => { const st = req.result.createObjectStore(TR_STORE, { keyPath: 'k' }); st.createIndex('at', 'at'); };
        // Іншій вкладці/оновленню (або видаленню бази) не заважаємо: закриваємо з'єднання, наступне звернення відкриє нове.
        req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); trDbPromise = null; }; resolve(db); };
        req.onerror = () => reject(req.error);
    }).catch(err => { trDbPromise = null; throw err; });
    return trDbPromise;
}
function validStoredTranslation(v) {
    return typeof v === 'string' ? v : (v && typeof v === 'object' && typeof v.html === 'string' ? v : null);
}
// Збережений переклад або null; не чекає довше за 300 мс (повільний диск не має гальмувати тап).
async function readStoredTranslation(key) {
    if (!trStoreActive()) return null;
    try {
        const entry = await waitForResult(trDb().then(db => new Promise((resolve) => {
            const req = db.transaction(TR_STORE).objectStore(TR_STORE).get(key);
            req.onsuccess = () => resolve(req.result || null); req.onerror = () => resolve(null);
        })), null, 300);
        if (!entry || (entry.q !== 'ai' && navigator.onLine && aiAvailable())) return null;
        return validStoredTranslation(entry.v);
    } catch (e) { return null; }
}
function storeTranslation(key, value, quality) {
    if ((quality !== 'ai' && quality !== 'mt') || !trStoreActive()) return;
    const v = validStoredTranslation(value);
    if (!v) return;
    trDb().then(db => {
        const tx = db.transaction(TR_STORE, 'readwrite');
        tx.objectStore(TR_STORE).put({ k: key, v, q: quality, at: Date.now() });
        if (++trWrites % 50 === 1) pruneStoredTranslations(db);
    }).catch(() => {});
}
function pruneStoredTranslations(db) {
    try {
        const st = db.transaction(TR_STORE, 'readwrite').objectStore(TR_STORE);
        const count = st.count();
        count.onsuccess = () => {
            let extra = count.result - TR_STORE_MAX;
            if (extra <= 0) return;
            st.index('at').openCursor().onsuccess = (e) => { const cur = e.target.result; if (cur && extra-- > 0) { cur.delete(); cur.continue(); } };
        };
    } catch (e) {}
}

// ========== ЛОКАЛЬНИЙ ПЕРЕКЛАДАЧ CHROME (офлайн, без ключа) ==========
// Chrome має вбудовану модель перекладу, що працює прямо на пристрої. Важливо:
// вона доступна ЛИШЕ в Chrome на комп'ютері — на Android та iOS її немає. Тому це
// додатковий прошарок: де він є, працює миттєво й офлайн; де немає — усе як раніше.
const localTranslators = new Map();     // 'fr>uk' → Promise<Translator>
function localTranslationSupported() { return typeof self !== 'undefined' && 'Translator' in self; }

// showProgress: чи писати відсоток завантаження в els.progress — це той самий
// елемент, що й "сторінка X з Y". Годиться лише коли користувач АКТИВНО чекає на
// переклад (справжній виклик з translateLocally); тихий фоновий "розігрів" з
// warmLocalTranslator() нижче не повинен на мить підмінювати індикатор читання
// довільним відсотком завантаження мовного пакета, поки людина просто читає.
async function getLocalTranslator(src, tgt, showProgress = false) {
    if (!localTranslationSupported() || src === tgt) return null;
    const key = `${src}>${tgt}`;
    if (localTranslators.has(key)) return localTranslators.get(key);

    const epoch = readerEpoch.book;
    const p = (async () => {
        try {
            const availability = await Translator.availability({ sourceLanguage: src, targetLanguage: tgt });
            if (availability === 'unavailable') return null;
            // 'downloadable' — мовний пакет ще не завантажений; показуємо поступ,
            // бо перше завантаження може тривати помітно довго.
            return await Translator.create({
                sourceLanguage: src, targetLanguage: tgt,
                monitor(m) {
                    if (!showProgress) return;
                    m.addEventListener('downloadprogress', (e) => {
                        if (epoch !== readerEpoch.book) return;
                        const pct = Math.round((e.loaded || 0) * 100);
                        els.progress.textContent = `${t('loading')} ${pct}%`;
                    });
                }
            });
        } catch (e) { return null; }
    })();
    localTranslators.set(key, p);
    p.then(tr => { if (!tr && localTranslators.get(key) === p) localTranslators.delete(key); });
    return p;
}

// Переклад локальною моделлю. Повертає рядок або null, якщо недоступно.
async function translateLocally(text, src, tgt) {
    try {
        const tr = await getLocalTranslator(src, tgt, true);
        if (!tr) return null;
        const out = await tr.translate(text);
        return (out || '').trim() || null;
    } catch (e) { return null; }
}
// Заздалегідь запускає завантаження мовного пакета — щоб офлайн-переклад
// (Translator API) справді був готовий, коли зникне мережа. Без цього
// getLocalTranslator() практично ніколи не викликався, поки був онлайн: коли є
// ключ AI й мережа, aiTranslateText() завжди встигає першим, і machineTranslate/
// translateLocally узагалі не доходили до виконання — а самé завантаження
// моделі теж потребує мережі, тому "перший офлайн-переклад" завжди програвав.
// Викликається після updateSourceLang() (js/lang-detect.js, onSourceLangSet нижче; щоразу коли визначається
// мова книги/розділу) і зі зміни цільової мови (js/main.js) — двох єдиних місць,
// де відомі ОБИДВІ мови пари заздалегідь. Fire-and-forget: результат не потрібен,
// важливо лише дати старт завантаженню якомога раніше.
function warmLocalTranslator(srcLang, tgtLang) {
    if (!localTranslationSupported() || !navigator.onLine) return;
    const src = (srcLang || '').slice(0, 2), tgt = (tgtLang || '').slice(0, 2);
    if (!src || !tgt || src === tgt) return;
    getLocalTranslator(src, tgt).catch(() => {});
}

// ========== ФРАЗОВІ ДІЄСЛОВА (англійська) ==========
// Найслабше місце англійської: значення конструкції не виводиться зі слів. Тап на
// "up" у "give up" давав "вгору" — безглуздо. Тут знаходимо всю конструкцію навколо
// тапнутого слова й перекладаємо саме її.
const PHRASAL_VERBS = {
    back: ['up','down','off','out','away'],
    break: ['down','up','in','out','into','off','through'],
    bring: ['up','back','about','in','out','down','along','over'],
    call: ['off','back','up','on','out','for','in'],
    carry: ['on','out','off','over'],
    check: ['in','out','up','on','off'],
    clean: ['up','out','off'],
    come: ['back','in','out','up','across','along','over','down','apart','about','round','by','through'],
    cut: ['off','out','down','back','up','in'],
    do: ['up','over','without','away'],
    draw: ['up','on','out','back'],
    drop: ['off','out','in','by'],
    end: ['up'],
    fall: ['apart','behind','through','out','back','over','for','down'],
    figure: ['out'],
    fill: ['in','out','up'],
    find: ['out'],
    get: ['up','out','in','on','off','away','back','over','through','along','by','around','into','rid'],
    give: ['up','in','out','back','away','off'],
    go: ['on','out','back','over','through','up','down','off','away','ahead','along','by','for'],
    grow: ['up','into','out'],
    hand: ['in','out','over','down'],
    hang: ['on','up','out','around','over'],
    hold: ['on','up','back','out','off','down'],
    keep: ['on','up','out','away','off','back'],
    knock: ['out','down','over','off'],
    let: ['down','in','out','off'],
    look: ['up','after','for','into','out','over','forward','down','around','through','back'],
    make: ['up','out','off','over','for'],
    move: ['on','in','out','over','back'],
    pass: ['out','away','on','by','up'],
    pay: ['off','back','for','up'],
    pick: ['up','out','on'],
    point: ['out'],
    pull: ['over','up','out','off','through','down','apart'],
    put: ['on','off','up','out','down','away','back','through','together','aside'],
    run: ['out','into','over','away','through','up','down','off'],
    set: ['up','off','out','down','aside','back'],
    settle: ['down','in','for'],
    show: ['up','off','around'],
    shut: ['down','up','off'],
    sit: ['down','up','back','through'],
    sort: ['out'],
    stand: ['up','out','by','for','back'],
    start: ['over','out','up'],
    stay: ['up','out','in','away','behind'],
    take: ['off','on','out','up','over','back','down','in','apart','after','away'],
    talk: ['about','over','into','out','through','down'],
    think: ['about','over','through','up','of'],
    throw: ['away','out','up','off'],
    try: ['on','out'],
    turn: ['on','off','up','down','out','over','into','around','back','away'],
    wake: ['up'],
    watch: ['out','over'],
    work: ['out','on','off','through','up'],
    write: ['down','up','off','out']
};
const PHRASAL_PARTICLES = new Set(
    Object.values(PHRASAL_VERBS).reduce((a, b) => a.concat(b), [])
);
// Неправильні форми найпоширеніших дієслів — без них "gave up" не розпізналось би.
const IRREGULAR_TO_BASE = {
    gave:'give', given:'give', took:'take', taken:'take', came:'come', went:'go', gone:'go',
    got:'get', gotten:'get', made:'make', ran:'run', run:'run', brought:'bring', thought:'think',
    put:'put', set:'set', cut:'cut', let:'let', shut:'shut', held:'hold', kept:'keep',
    found:'find', fell:'fall', fallen:'fall', broke:'break', broken:'break', drew:'draw', drawn:'draw',
    grew:'grow', grown:'grow', threw:'throw', thrown:'throw', wrote:'write', written:'write',
    woke:'wake', woken:'wake', stood:'stand', sat:'sit', paid:'pay', hung:'hang',
    knocked:'knock', showed:'show', shown:'show'
};
// Можливі початкові форми слова: knows→know, running→run, tried→try тощо.
function verbBaseForms(w) {
    const s = w.toLowerCase();
    const out = new Set([s]);
    if (IRREGULAR_TO_BASE[s]) out.add(IRREGULAR_TO_BASE[s]);
    if (s.endsWith('ies') && s.length > 4) out.add(s.slice(0, -3) + 'y');
    if (s.endsWith('es') && s.length > 3) out.add(s.slice(0, -2));
    if (s.endsWith('s') && s.length > 2) out.add(s.slice(0, -1));
    if (s.endsWith('ied') && s.length > 4) out.add(s.slice(0, -3) + 'y');
    if (s.endsWith('ed') && s.length > 3) { out.add(s.slice(0, -2)); out.add(s.slice(0, -1)); }
    if (s.endsWith('ing') && s.length > 4) {
        out.add(s.slice(0, -3));
        out.add(s.slice(0, -3) + 'e');
        // running → run (подвоєна приголосна)
        const st = s.slice(0, -3);
        if (st.length > 2 && st[st.length - 1] === st[st.length - 2]) out.add(st.slice(0, -1));
    }
    return [...out];
}
// Шукає фразове дієслово навколо тапнутого слова в межах його речення.
// Повертає початкову форму конструкції ("give up") або null.
function detectPhrasalVerb(word, sentenceText) {
    if (!sentenceText || !word) return null;
    const tokens = sentenceText.split(/[^A-Za-z']+/).filter(Boolean);
    const lw = word.toLowerCase();

    for (let i = 0; i < tokens.length; i++) {
        if (tokens[i].toLowerCase() !== lw) continue;

        // Випадок 1: тапнули саме дієслово — шукаємо частку далі.
        for (const base of verbBaseForms(tokens[i])) {
            const particles = PHRASAL_VERBS[base];
            if (!particles) continue;
            // Дозволяємо до двох слів між дієсловом і часткою: "give it up".
            for (let gap = 1; gap <= 3 && i + gap < tokens.length; gap++) {
                const cand = tokens[i + gap].toLowerCase();
                if (particles.includes(cand)) return `${base} ${cand}`;
                if (gap === 1 && PHRASAL_PARTICLES.has(cand)) break; // інша частка — не наш випадок
            }
        }

        // Випадок 2: тапнули частку — шукаємо дієслово позаду.
        if (PHRASAL_PARTICLES.has(lw)) {
            for (let back = 1; back <= 3 && i - back >= 0; back++) {
                for (const base of verbBaseForms(tokens[i - back])) {
                    const particles = PHRASAL_VERBS[base];
                    if (particles && particles.includes(lw)) return `${base} ${lw}`;
                }
            }
        }
    }
    return null;
}

// ========== ПЕРЕКЛАД ПРЯМО В ПАНЕЛІ AI ==========
// Розбір пропонує спрощені варіанти французькою, і їх теж треба вміти перекласти.
// Тому тап по слову в самій панелі працює так само, як у тексті книги.
function panelStudyLang(root) {
    if (!root) return '';
    if (root.id === 'practice-panel' || root.closest?.('#practice-panel')) {
        const s = typeof getCurrentPracticeSession === 'function' ? getCurrentPracticeSession() : null;
        return s?.reading?.language || s?.sourceLanguage || '';
    }
    if (root.id === 'rules-content' || root.closest?.('#rules-panel')) {
        return (typeof rulesState !== 'undefined' && rulesState?.lang) || '';
    }
    if (root.id === 'grammar-content' || root.closest?.('#grammar-panel')) {
        return (typeof grammarContext !== 'undefined' && grammarContext?.sourceLanguage) || '';
    }
    if (root.id === 'ask-content' || root.closest?.('#ask-panel')) {
        return (typeof rulesStudyLang === 'function' && rulesStudyLang(state.lastAskContext || '')) || '';
    }
    return '';
}
function translatePanelPoint(e, root, { keepNative = false } = {}) {
    state.tooltipFromRules = !!root && root.id === 'rules-content';
    if (root.closest('.loading')) return;
    const control = e.target.closest('button, a, input, select, textarea');
    const selection = window.getSelection();
    let text = '', range = null;
    if (selection?.rangeCount && !selection.isCollapsed) {
        const selected = selection.getRangeAt(0);
        if (root.contains(selected.startContainer) && root.contains(selected.endContainer)) {
            range = selected.cloneRange(); text = range.toString().trim();
        }
    }
    if (control && !(range && root.id === 'practice-panel' && control.matches('.practice-target'))) return;
    const practiceParts = range && root.id === 'practice-panel' ? practiceTextRanges(range, root) : [];
    if (practiceParts.length) text = practiceParts.map(part => part.toString()).join(' ').trim();
    // A displayed conjugated form/cell is a useful phrase, not separate words.
    const phrase = e.target.closest('.verb-forme, .grammar-grid-value, .grammar-focus-pattern, td');
    if (!text && phrase && root.contains(phrase) && phrase.textContent.trim().length <= 120) {
        range = document.createRange(); range.selectNodeContents(phrase); text = range.toString().trim();
    }
    let host = e.target.closest('.verb-forme, .grammar-grid-value, .grammar-focus-pattern, .lvl-block, tr, p, li, .verb-head, .verb-card, .practice-sentence-text, .practice-rule-note, .practice-sentence, .practice-paragraph') || e.target;
    if (host.matches?.('.practice-sentence, .practice-paragraph')) host = host.querySelector('.practice-sentence-text') || host;
    state.ctxSentence = (host.textContent || '').trim().slice(0, 400);
    state.ctxPanelLang = panelStudyLang(root);
    if (!text) text = selectWordAtPoint(e.clientX, e.clientY);
    if (!text) return;
    state.lastSelectedRange = range;
    state.lastSelectionText = range ? text : null;
    state.lastTapPoint = { x: e.clientX, y: e.clientY }; state.expandLevel = 0;
    // keepNative (виділення пальцем із ручками): нативне виділення НЕ знімаємо, щоб читач міг тягнути ручки далі — від слова до
    // речення; вікно просто оновлюється, коли виділення розширилось.
    if (range) {
        state.lastWordNode = null;
        if (!keepNative) {
            showSelectionHighlight(range);
            if (practiceParts.length && typeof Highlight !== 'undefined' && window.CSS?.highlights) {
                CSS.highlights.set(SEL_HL_NAME, new Highlight(...practiceParts));
            }
            selection?.removeAllRanges();
        }
        state.lastSelectionText = text;
    }
    handleWordOrSelection(text, e.clientX, e.clientY, range?.getBoundingClientRect());
}
els.askContent.addEventListener('click', e => translatePanelPoint(e, els.askContent));
els.grammarContent.addEventListener('click', e => translatePanelPoint(e, els.grammarContent));
// Вікно Правил: тап/клік по слову в теорії чи таблиці відмінювання теж перекладає його (раніше працювало лише виділення).
// Керуючі елементи (теми, секції, картки збігів) лишаються клікабельними як були.
const rulesContentEl = document.getElementById('rules-content');
if (rulesContentEl) rulesContentEl.addEventListener('click', e => {
    if (e.target.closest('.rules-match, summary, .rules-section-title, .rules-topic, .rules-back')) return;
    translatePanelPoint(e, rulesContentEl);
});

// Будь-яка взаємодія з книгою — новий контекст: підказка, відкрита потім, уже не «належить» вікну Правил.
els.mainArea.addEventListener('pointerdown', () => { state.tooltipFromRules = false; state.ctxPanelLang = ''; }, true);

// Practice: тап по слову, яке не є ціллю вправи, відкриває те саме вікно перекладу (ціль, як і раніше, веде в Граматику).
function wirePracticePanelTranslate(panel) {
    if (!panel || panel.dataset.translateWired) return;
    panel.dataset.translateWired = '1';
    panel.addEventListener('click', e => { if (!e.target.closest('.practice-target')) translatePanelPoint(e, panel); });
    wirePracticeTextSelection(panel);
}
// Only the generated prose, excluding sentence action icons and expanded translations.
function practiceTextRanges(range, panel) {
    const parts = [];
    for (const host of panel.querySelectorAll('.practice-sentence-text')) {
        if (!range.intersectsNode(host)) continue;
        const part = document.createRange(); part.selectNodeContents(host);
        if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset);
        if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset);
        if (!part.collapsed && part.toString().trim()) parts.push(part);
    }
    return parts;
}
// Practice's targets are real buttons: native mouse selection cannot start on
// them. Keep a plain click as Grammar, and build word-aligned ranges for drags.
function wirePracticeTextSelection(panel) {
    let drag = null, suppressClick = false;
    function boundsAt(x, y) {
        const caret = caretRangeAt(x, y);
        if (!caret || caret.startContainer.nodeType !== Node.TEXT_NODE) return null;
        const host = caret.startContainer.parentElement?.closest('.practice-sentence-text');
        if (!host || !panel.contains(host)) return null;
        const bounds = reflowWordBounds(caret.startContainer, caret.startOffset);
        if (!bounds || !host.contains(bounds.node) || !host.contains(bounds.endNode || bounds.node)) return null;
        const range = rangeBetweenWords(bounds, bounds);
        return range && isPointInRects(x, y, range.getClientRects(), 2) ? bounds : null;
    }
    function cancel() {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        delete panel.dataset.textSelecting;
        if (moved) window.getSelection()?.removeAllRanges();
    }
    panel.addEventListener('pointerdown', e => {
        suppressClick = false;
        if (e.pointerType === 'touch') { cancel(); return; }
        if (e.button !== 0 || !e.target.closest('.practice-sentence-text')) return;
        dismissReaderPopup();
        const anchor = boundsAt(e.clientX, e.clientY);
        if (!anchor) return;
        drag = { anchor, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, range: null };
        e.preventDefault();
    });
    document.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (panel.hidden || panel.inert || !panel.contains(drag.anchor.node)) { cancel(); return; }
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        const end = boundsAt(e.clientX, e.clientY);
        if (!end) return;
        const range = rangeBetweenWords(drag.anchor, end);
        if (!range) return;
        drag.moved = true; drag.range = range;
        panel.dataset.textSelecting = '1';
        clearTimeout(panelSelectionTimer);
        if (!panel.hasPointerCapture(e.pointerId)) panel.setPointerCapture(e.pointerId);
        const selection = window.getSelection();
        selection.removeAllRanges(); selection.addRange(range);
        e.preventDefault();
    });
    document.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (panel.hidden || panel.inert || !panel.contains(drag.anchor.node)) { cancel(); return; }
        const selected = drag;
        drag = null;
        delete panel.dataset.textSelecting;
        if (!selected.moved || !selected.range) return;
        suppressClick = true;
        const selection = window.getSelection();
        selection.removeAllRanges(); selection.addRange(selected.range);
        const host = selected.range.startContainer.parentElement.closest('.practice-sentence-text');
        translatePanelPoint({ target: host, clientX: e.clientX, clientY: e.clientY }, panel);
        e.preventDefault();
    });
    panel.addEventListener('click', e => {
        if (!suppressClick || e.detail === 0) return;
        suppressClick = false;
        e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    // Android can deliver pen gestures as touch events too. Block their native
    // pan while the pen selects; ordinary finger scrolling has no active drag.
    panel.addEventListener('touchmove', e => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
    document.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
}
window.wirePracticePanelTranslate = wirePracticePanelTranslate;

// Виділення тексту в самих панелях (Граматика, Запитай AI, Practice) — слово, речення чи абзац — теж відкриває вікно перекладу.
// На дотик нативне виділення (довге натискання + ручки) НЕ породжує click, тож слухаємо selectionchange і чекаємо, поки
// читач закінчить рухати ручки; миша/перо дають click, який обробляє translatePanelPoint (воно ж знімає виділення).
const PANEL_SELECTION_SETTLE_MS = 450;
let panelSelectionTimer = 0;
function panelRootForRange(range) {
    const roots = [els.askContent, els.grammarContent, document.getElementById('practice-panel'), document.getElementById('rules-content')];
    return roots.find(r => r && r.contains(range.startContainer) && r.contains(range.endContainer)) || null;
}
document.addEventListener('selectionchange', () => {
    clearTimeout(panelSelectionTimer);
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return;
    const root = panelRootForRange(sel.getRangeAt(0));
    if (!root || root.dataset.textSelecting === '1') return;
    const snapshot = sel.toString();
    panelSelectionTimer = setTimeout(() => {
        const now = window.getSelection();
        if (!now || !now.rangeCount || now.isCollapsed || now.toString() !== snapshot) return;
        const range = now.getRangeAt(0), root = panelRootForRange(range);
        if (!root || !snapshot.trim()) return;
        const rect = range.getBoundingClientRect();
        const anchor = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
        translatePanelPoint({ target: anchor || root, clientX: rect.left + rect.width / 2, clientY: rect.bottom }, root, { keepNative: true });
    }, PANEL_SELECTION_SETTLE_MS);
});

// The short reason beside OpenAI's mark when Groq refused for a quota (see groqNoteLimit in js/ai-client.js).
Object.assign(I18N, {
    aiNoteGroqLimit: { uk: 'ліміт Groq', en: 'Groq limit', fr: 'limite Groq', ru: 'лимит Groq', zh: 'Groq 限额', ko: 'Groq 한도', hi: 'Groq सीमा', ga: 'teorainn Groq' }
});

// Every time the page/chapter language is known (js/lang-detect.js), warm the local translator for the pair.
onSourceLangSet(lang => warmLocalTranslator(lang, state.targetLang));

// The help the reader last asked for belongs to the book it was asked in: a new book starts without it.
onBookOpening(() => { lastReaderHelpContext = null; });
