// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* pdf-render.js — рендер PDF.js: initPdf (відкриття документа, тепер будує
 * безкінечний вертикальний скрол через setupContinuousPdf з js/pdf-continuous.js
 * замість однієї сторінки) і renderPdfPageInto — рендер ОДНІЄЇ конкретної
 * сторінки В ЗАДАНУ обгортку (canvas + текстовий шар + шар посилань + шар
 * письма), придатний для виклику для БУДЬ-ЯКОЇ сторінки, а не лише "поточної" —
 * основа віртуалізації в pdf-continuous.js. Старий скрубер (повзунок сторінок)
 * лишається другорядною навігацією через navigateToPdfPage.
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Залежить від core.js
 * (state/els/readerEpoch/pdfTasks/invalidateSelection) та js/pdf-continuous.js
 * (setupContinuousPdf/navigateToPdfPage — forward-виклики лише всередині
 * callback'ів, той самий безпечний механізм, що вже описаний у цьому файлі
 * раніше для pdfAnchor).
 */

async function initPdf(file, epoch = readerEpoch.book) {
    if (!window.pdfjsLib) throw new Error('Не завантажено бібліотеку PDF. Перевірте з’єднання та оновіть сторінку.');
    if (typeof resetPdfPageLabels === 'function') resetPdfPageLabels();
    if (typeof pdfContrastReset === 'function') pdfContrastReset();
    const options = { wasmUrl: new URL('vendor/pdfjs-6.3.289/wasm/', document.baseURI).href };
    // A Blob/File is already backed by disk. Ask only for the byte ranges PDF.js
    // needs instead of copying a large publication into one contiguous buffer.
    if (file.size > 16 * 1024 * 1024) {
        let cancelled = false;
        const range = new pdfjsLib.PDFDataRangeTransport(file.size, new Uint8Array(), true);
        range.requestDataRange = (begin, end) => {
            file.slice(begin, end).arrayBuffer().then(data => {
                if (!cancelled && epoch === readerEpoch.book) range.onDataRange(begin, new Uint8Array(data));
            }).catch(err => {
                if (!cancelled && epoch === readerEpoch.book) {
                    showReaderError(err);
                    loading.destroy().catch(() => {});
                }
            });
        };
        range.abort = () => { cancelled = true; };
        Object.assign(options, { range, rangeChunkSize: 256 * 1024, disableAutoFetch: true, disableStream: true });
    } else {
        let cancelled = false;
        const reading = { destroy: async () => { cancelled = true; } };
        pdfTasks.loading = reading;
        try { options.data = await file.arrayBuffer(); }
        finally { if (pdfTasks.loading === reading) pdfTasks.loading = null; }
        if (cancelled || epoch !== readerEpoch.book) return;
    }
    const loading = pdfjsLib.getDocument(options);
    pdfTasks.loading = loading;
    let doc;
    try { doc = await loading.promise; }
    catch (err) { if (pdfTasks.loading === loading) pdfTasks.loading = null; throw err; }
    if (epoch !== readerEpoch.book) { await loading.destroy(); return; }
    pdfLoadedPages.clear();   // the previous document's page objects are gone with it
    state.pdfDoc = doc; state.totalPages = doc.numPages;
    // The narration and the dialogue tracks are looked for in the remembered folder as soon as the book is known, not after
    // its first page is drawn: a big PDF on a tablet can take long to draw, and the narration waited for it (js/book-speech.js).
    if (typeof bfAutoImportFromFolder === 'function') setTimeout(() => { if (epoch === readerEpoch.book) bfAutoImportFromFolder(); }, 0);
    // the audio dialog opened while the PDF was loading counts the book's marks now (js/book-audio.js)
    // the marks of every page: for the dialog's status, and for a book with tracks (its table decides what a mark plays)
    if (typeof baScanMarks === 'function' && (document.getElementById('book-audio-dialog')?.open || (typeof bookAudio !== 'undefined' && bookAudio.tracks.length)))
        setTimeout(() => { if (epoch === readerEpoch.book) baScanMarks(); }, 0);
    const bm = loadBookmark();
    const startPage = (bm && bm.format === 'pdf' && bm.currentIndex >= 1 && bm.currentIndex <= state.totalPages) ? bm.currentIndex : 1;
    await setupContinuousPdf(doc, startPage, bm);
    if (epoch !== readerEpoch.book) return;
    enterMobileFullScreenIfNeeded();
    setTimeout(() => { if (epoch === readerEpoch.book) detectPdfBookLang(doc, epoch); }, 0);   // after the first page is drawn
}

// The book's language from its own text (js/lang-detect.js bookLangFromSample): a few pages spread over the book, read
// once after opening, so the cover and the publisher's page do not decide it alone. A page the view is not showing gives
// its memory back at once (as the page-label scan does, js/pdf-outline.js).
// What js/pdf-ocr.js adds to a page (it fills these in; this file never names it, so the two do not use each other):
// layerContent(pageNum, textContent, isWanted) → the textContent the text layer takes (the recognised words of a scan);
// decorate(pageNum, wrapperEl) → its «Розпізнаю текст сторінки…» badge; bookLang() → the language its pages gave.
const pdfPageTextHooks = { layerContent: null, decorate: null, bookLang: null };
const PDF_LANG_SAMPLE_PAGES = 8, PDF_LANG_SAMPLE_CHARS = 8000;
async function detectPdfBookLang(doc, epoch) {
    const isCurrent = () => epoch === readerEpoch.book && state.pdfDoc === doc && state.format === 'pdf';
    const n = doc.numPages, pages = new Set();
    for (let i = 0; i < Math.min(n, PDF_LANG_SAMPLE_PAGES); i++)
        pages.add(n <= PDF_LANG_SAMPLE_PAGES ? i + 1 : 1 + Math.round((n - 1) * (i + 0.5) / PDF_LANG_SAMPLE_PAGES));
    let text = '';
    for (const p of pages) {
        if (!isCurrent()) return;
        if (text.length >= PDF_LANG_SAMPLE_CHARS) break;
        try {
            const page = await doc.getPage(p);
            if (!isCurrent()) return;
            text += (await page.getTextContent()).items.map(item => item.str).join(' ') + '\n';
            if (typeof pdfWantedPages === 'undefined' || !pdfWantedPages.has(p)) page.cleanup();
        } catch (e) { /* a broken page: the others still count */ }
    }
    if (!isCurrent()) return;
    // A scan without a text layer gives nothing here: the language the recognised pages gave stays (js/pdf-ocr.js).
    const code = bookLangFromSample(text);
    if (code || !pdfPageTextHooks.bookLang || !pdfPageTextHooks.bookLang()) setAutoBookLang(code);
}

// Renders ONE page into a GIVEN wrapper element — page-agnostic, callable for
// any page number, any number of times concurrently for different pages. This
// is the primitive continuous scroll's virtualization window calls for every
// page that enters the render buffer; it does NOT touch state.currentIndex,
// scroll position, or the bookmark — pdf-continuous.js owns those concerns.
// `isWanted()` lets the caller cancel mid-flight if the page scrolls back out
// of the render window before this finishes (same epoch/cancellation shape as
// the rest of the reader, just parameterized per page instead of per document).
// Lightweight in-flight counter — the old single pdfTasks.render/text flags
// no longer mean "is anything rendering" once multiple pages can render
// concurrently; this replaces that role for callers (tests, "is the reader
// busy" UI) that need to know when the virtualization window has settled.
let pdfInFlightRenders = 0;
// A page that is no longer on screen gives its memory back. PDF.js keeps every rendered page's decoded images (a scanned
// book page: several to tens of MB, JPEG 2000 / JBIG2) and parsed content until page.cleanup(); nothing called it, so
// a scanned book grew by ~100+ MB per jump until the tablet killed the tab (a white page). cleanup() waits by itself
// while that page still has a render in progress; a page that comes back is simply parsed again.
// Only pages this view actually rendered (pdfLoadedPages): asking PDF.js for a page that was merely scrolled past would
// make it parse that page just to clean it.
const pdfLoadedPages = new Map();   // pageNum -> PDFPageProxy, for the current document
function releasePdfPage(doc, pageNum) {
    const page = pdfLoadedPages.get(pageNum);
    if (!page || doc !== state.pdfDoc) return;
    pdfLoadedPages.delete(pageNum);
    try { page.cleanup(); } catch (e) { /* busy or destroyed: nothing to free now */ }
}
async function renderPdfPageInto(pageNum, wrapperEl, scale, isWanted) {
    if (document.hidden || !state.pdfDoc || pageNum < 1 || pageNum > state.totalPages) return false;
    pdfInFlightRenders++;
    try {
        return await renderPdfPageIntoImpl(pageNum, wrapperEl, scale, isWanted);
    } finally {
        pdfInFlightRenders--;
    }
}
// isWanted() alone only stops THIS call from touching the DOM once it's
// already finished a step — it does nothing to stop pdf.js from spending
// real CPU/time finishing a text-layer or canvas rasterization nobody wants
// anymore. Rapid repeated re-render requests for the SAME page (a fast zoom
// drag, or updatePdfRenderWindow being called many times before any one
// settles) would otherwise stack up several full in-flight renders per page
// before any of them naturally resolve — wasted work, and each one briefly
// builds (and only eventually discards) a full canvas+text-layer+link-layer+
// ink-layer DOM subtree. pdfPageActiveTask tracks whichever pdf.js task is
// currently running for a given page so a superseding request can cancel it
// immediately via cancelPdfPageRenderTask() instead of letting it run to
// completion first.
const pdfPageActiveTask = new Map(); // pageNum -> {cancel()}
function cancelPdfPageRenderTask(pageNum) {
    const t = pdfPageActiveTask.get(pageNum);
    if (!t) return;
    pdfPageActiveTask.delete(pageNum);
    t.cancel();
}
function pdfPagesWithActiveRenderTask() { return [...pdfPageActiveTask.keys()]; }
async function renderPdfPageIntoImpl(pageNum, wrapperEl, scale, isWanted) {
    const activeTask = { current: null, cancel() { try { this.current?.cancel(); } catch (e) {} } };
    pdfPageActiveTask.set(pageNum, activeTask);
    try {
        const page = await state.pdfDoc.getPage(pageNum);
        pdfLoadedPages.set(pageNum, page);
        if (!isWanted()) return false;
        const vp = page.getViewport({ scale });
        wrapperEl.style.width = `${vp.width}px`;
        wrapperEl.style.height = `${vp.height}px`;
        // dataset.scale stores the MULTIPLIER (state.pdfScale, relative to
        // fit — e.g. 1 = 100% of fit-width), NOT the absolute combined scale
        // passed to getViewport(). pdfBaseScale() in pdf-zoom-pan.js reads
        // this to compute the next zoom gesture relative to "what's on
        // screen now" — storing the absolute value here double-counts
        // fit-scale on every subsequent zoom settle (compounding runaway).
        wrapperEl.dataset.scale = state.pdfScale;
        wrapperEl.dataset.naturalWidth = page.getViewport({ scale: 1 }).width;
        wrapperEl.dataset.naturalHeight = page.getViewport({ scale: 1 }).height;

        const c = document.createElement('canvas'); c.className = 'pdf-canvas';
        // Щільність пікселів екрана (на телефонах зазвичай 2–3). Без цього canvas
        // малювався в CSS-пікселях і потім розтягувався на втричі щільніший екран —
        // саме через це схеми й текст виглядали розмитими.
        const outputScale = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(8_000_000 / (vp.width * vp.height)), 8192 / Math.max(vp.width, vp.height));
        c.width = Math.floor(vp.width * outputScale);
        c.height = Math.floor(vp.height * outputScale);
        c.style.width = `${vp.width}px`;
        c.style.height = `${vp.height}px`;

        const tl = document.createElement('div'); tl.className = 'pdf-text-layer';
        // ОБОВ'ЯЗКОВО: pdfjsLib.TextLayer (PDF.js 6.x) сам виставляє на контейнері лише
        // --min-font-size, а на кожному span — --font-height; решту (--total-scale-factor,
        // --scale-round-*) в офіційному в'юері дає web/pdf_viewer.css, якого ми не
        // підключаємо, тому виставляємо тут самі.
        tl.style.setProperty('--scale-factor', vp.scale);
        tl.style.setProperty('--total-scale-factor', vp.scale);
        tl.style.setProperty('--scale-round-x', '1px');
        tl.style.setProperty('--scale-round-y', '1px');

        let textTask = null, textItems = null;
        try {
            const textContent = await page.getTextContent();
            textItems = textContent.items;
            if (!isWanted()) return false;
            if (!state.pdfPageLabels && typeof recordPdfPageLabel === 'function' && typeof extractPrintedPageLabel === 'function') {
                if (!state.pdfPrintedPageLabels || state.pdfPrintedPageLabels[pageNum] === undefined) {
                    const label = extractPrintedPageLabel(textContent.items, page.getViewport({ scale: 1 }));
                    recordPdfPageLabel(pageNum, label);
                }
            }
            if (!isWanted()) return false;
            // A scanned page without its own text gets the words recognised on the device (js/pdf-ocr.js), or joins the queue
            // for them. Only the text layer takes them: contrast, page labels and audio marks keep the PDF's own items.
            const layerContent = pdfPageTextHooks.layerContent ? await pdfPageTextHooks.layerContent(pageNum, textContent, isWanted) : textContent;
            if (!isWanted()) return false;
            const textLayer = new pdfjsLib.TextLayer({ textContentSource: layerContent, container: tl, viewport: vp });
            textTask = textLayer; activeTask.current = textLayer;
            try { await textLayer.render(); } finally { if (textTask === textLayer) textTask = null; if (activeTask.current === textLayer) activeTask.current = null; }
            if (!isWanted()) return false;
            // Each item's font on its span (pdf-flow.js tells a bold heading or instruction from the text under it).
            // TextLayer keeps one span per item that has a string, in the order of the items.
            if (layerContent === textContent) try {
                const divs = textLayer.textDivs, strItems = textContent.items.filter(item => item.str !== undefined);
                if (divs && divs.length === strItems.length) divs.forEach((d, k) => { if (strItems[k].fontName) d.dataset.font = strItems[k].fontName; });
            } catch (e) { /* fonts are a hint; the flow works without them */ }
            tl.style.width = `${vp.rotation % 180 === 0 ? vp.width : vp.height}px`;
            tl.style.height = `${vp.rotation % 180 === 0 ? vp.height : vp.width}px`;
        } catch (err) {
            if (!isWanted()) return false;
            tl.replaceChildren();
            console.warn('PDF text layer unavailable for page', pageNum, err);
        }

        const renderTask = page.render({
            canvasContext: c.getContext('2d'),
            viewport: vp,
            transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null
        });
        activeTask.current = renderTask;
        try { await renderTask.promise; } catch (err) {
            if (err.name === 'RenderingCancelledException') return false;
            throw err;
        } finally { if (activeTask.current === renderTask) activeTask.current = null; }
        if (!isWanted()) return false;

        // Бліді скани (js/pdf-contrast.js): рівні рахуються по зменшеній копії щойно намальованого
        // полотна й лягають CSS-фільтром. Пікселі полотна не змінюються, тому текстовий шар,
        // виділення слів і рукописний шар бачать ту саму картинку, що й до цього.
        try { if (typeof pdfContrastFor === 'function') c.style.filter = pdfContrastFor(c, textItems); } catch (e) { /* контраст ніколи не ламає показ сторінки */ }

        // Native PDF link annotations — clickable overlay from real annotation
        // rects, never a visually-detected link (see js/pdf-outline.js).
        let linkLayer = null;
        try { linkLayer = await buildPdfLinkLayer(page, vp); } catch (e) { /* annotations optional */ }
        if (!isWanted()) return false;

        let audioLayer = null;
        try { if (typeof buildPdfAudioLayer === 'function') audioLayer = buildPdfAudioLayer(textItems, vp, pageNum); } catch (e) { /* audio marks optional */ }

        const ink = document.createElement('canvas');
        ink.className = 'ink-layer'; ink.dataset.page = pageNum;
        // The full-size ink buffer (as big as the page canvas) only when the page has handwriting or the pen is out:
        // otherwise every page on screen paid double canvas memory for nothing. ensureInkCanvas() sizes it on demand.
        ink.dataset.fullWidth = c.width; ink.dataset.fullHeight = c.height;
        const hasInk = state.inkMode || (state.ink && state.ink[String(pageNum)] && state.ink[String(pageNum)].length);
        ink.width = hasInk ? c.width : 0; ink.height = hasInk ? c.height : 0;
        ink.style.width = `${vp.width}px`; ink.style.height = `${vp.height}px`;

        wrapperEl.replaceChildren(c, tl, ...(linkLayer ? [linkLayer] : []), ...(audioLayer ? [audioLayer] : []), ink);
        wrapperEl.classList.remove('pdf-placeholder');
        wrapperEl.dataset.rendered = '1';
        redrawInk(ink, pageNum); bindInkCanvas(ink, pageNum);
        if (pdfPageTextHooks.decorate) pdfPageTextHooks.decorate(pageNum, wrapperEl);   // «Розпізнаю текст сторінки…» (js/pdf-ocr.js)
        try { if (typeof attachPdfQrLayer === 'function') attachPdfQrLayer(pageNum, wrapperEl, c); } catch (e) { /* QR codes optional (js/pdf-qr.js) */ }
        if (typeof restorePdfSelection === 'function') {
            restorePdfSelection(pageNum, wrapperEl);
        }
        return true;
    } catch (err) {
        if (err.name === 'RenderingCancelledException' || err.name === 'AbortException') return false;
        if (!isWanted()) return false;
        console.warn('PDF page render failed', pageNum, err);
        return false;
    } finally {
        if (pdfPageActiveTask.get(pageNum) === activeTask) pdfPageActiveTask.delete(pageNum);
    }
}

const pdfPageRange = document.getElementById('pdf-page-range');
let scrubDragging = false, scrubTimer, scrubPendingPage = null;
// «p. 72 (74)» — the label beside the page slider for physical page n (also the slider's aria-valuetext).
function pdfScrubLabel(n) {
    const bookLabel = typeof pdfBookPageLabel === 'function' ? pdfBookPageLabel(n) : null;
    const hasBookScheme = state.pdfPageLabels || (state.pdfLabelToPhysical && state.pdfLabelToPhysical.size > 0);
    if (bookLabel !== null) return { text: `p. ${bookLabel} (${n})`, aria: `Page ${bookLabel}, physical ${n} of ${state.totalPages}` };
    if (hasBookScheme && (state.pdfPageLabels || state.pdfPrintedPageLabels?.[n] === null)) return { text: `— (${n})`, aria: `Unnumbered, physical ${n} of ${state.totalPages}` };
    return { text: String(n), aria: `${n} / ${state.totalPages}` };
}
function showPdfScrubLabel(n) {
    const l = pdfScrubLabel(n);
    document.getElementById('pdf-page-preview').value = l.text;
    pdfPageRange.setAttribute('aria-valuetext', l.aria);
}
// Власник (2026-12-10, планшет): «під час переміщення повзунків сильне шарпання». Число біля повзунка міняло ширину з кожним
// кроком («p. 9 (11)» → «p. 10 (12)»), ряд перекладався, і сама доріжка їхала вбік під пальцем — палець опинявся над іншою
// сторінкою, число мінялося знову… Тому розгорнутий повзунок наперед тримає місце під найдовший підпис цієї книги.
let scrubLabelKey = '';
function reserveScrubLabelSpace() {
    const scrubber = document.getElementById('pdf-scrubber'), out = document.getElementById('pdf-page-preview');
    if (!scrubber || !out || scrubber.classList.contains('collapsed')) return;
    const min = Number(pdfPageRange.min), max = Number(pdfPageRange.max);
    const key = [state.bookKey, state.format, state.totalPages, state.totalPagesInChapter, min, max, scrubber.className, document.body.className, innerWidth, innerHeight].join('|');
    if (key === scrubLabelKey) return;
    const labelAt = state.format === 'pdf' ? v => pdfScrubLabel(v).text
        : (typeof textScrubLabel === 'function' ? v => textScrubLabel(v) : null);
    if (!labelAt || !(max > min)) return;
    const stride = Math.max(1, Math.floor((max - min) / 600)), seen = new Set();
    for (let v = min; v <= max; v += stride) seen.add(labelAt(v));
    seen.add(labelAt(max));
    // Найдовші за кількістю знаків (цифри однакової ширини — tabular-nums), кілька — з запасом на ширші літери.
    const longest = [...seen].sort((a, b) => b.length - a.length).slice(0, 4);
    const keep = out.value;
    scrubber.style.removeProperty('--scrub-label-w'); scrubber.style.removeProperty('--scrub-label-h');
    let w = 0, h = 0;
    for (const text of longest) { out.value = text; const r = out.getBoundingClientRect(); w = Math.max(w, r.width); h = Math.max(h, r.height); }
    out.value = keep;
    scrubber.style.setProperty('--scrub-label-w', Math.ceil(w) + 'px');
    scrubber.style.setProperty('--scrub-label-h', Math.ceil(h) + 'px');
    scrubLabelKey = key;
}
function updatePdfScrubber() {
    // Текстові формати (EPUB/FB2/DOCX/TXT/MD/HTML) мають той самий повзунок, але по всій книзі (js/navigation.js).
    if (state.format !== 'pdf') { if (typeof updateTextScrubber === 'function') updateTextScrubber(); return; }
    document.getElementById('pdf-scrubber').classList.toggle('available', state.totalPages > 1);
    // Поки палець тягне повзунок, фонове оновлення (сторінка домалювалась, спостерігач назвав іншу) не смикає його назад.
    if (scrubDragging) return;
    pdfPageRange.min = 1; pdfPageRange.step = 1; pdfPageRange.max = state.totalPages; pdfPageRange.value = state.currentIndex;
    showPdfScrubLabel(state.currentIndex);
    reserveScrubLabelSpace();
}
function commitPdfScrub() {
    clearTimeout(scrubTimer);
    if (state.format !== 'pdf') { if (typeof commitTextScrub === 'function') commitTextScrub(Number(pdfPageRange.value)); return; }
    const page = Number(pdfPageRange.value);
    if (!document.hidden && state.format === 'pdf' && page !== state.currentIndex && page !== scrubPendingPage) {
        scrubPendingPage = page;
        // Instant, not smooth: a scrubber release can jump 100+ pages away —
        // smoothly animating through every intermediate page would both look
        // wrong and (worse) have the IntersectionObserver keep reporting
        // whatever page the animation is currently passing, overwriting the
        // target for as long as the multi-second scroll is still in transit.
        navigateToPdfPage(page, { instant: true });
        scrubPendingPage = null;
    }
}
pdfPageRange.addEventListener('pointerdown', e => {
    scrubDragging = true; clearTimeout(scrubTimer); reserveScrubLabelSpace();
    try { pdfPageRange.setPointerCapture(e.pointerId); } catch (_) {}
});
pdfPageRange.addEventListener('input', () => {
    if (state.format !== 'pdf') { if (typeof previewTextScrub === 'function') previewTextScrub(Number(pdfPageRange.value)); return; }
    showPdfScrubLabel(Number(pdfPageRange.value));
});
// Повзунок сторінок сам згортається в овальну кнопку з номером сторінки після SCRUBBER_IDLE_MS простою; тап по ній розгортає його.
const SCRUBBER_IDLE_MS = 3000;
const pdfScrubberEl = document.getElementById('pdf-scrubber');
let scrubCollapseTimer = 0;
function armScrubberCollapse() {
    clearTimeout(scrubCollapseTimer);
    scrubCollapseTimer = setTimeout(() => {
        if (scrubDragging) { armScrubberCollapse(); return; }
        if (document.activeElement === pdfPageRange) pdfPageRange.blur();
        pdfScrubberEl.classList.add('collapsed');
    }, SCRUBBER_IDLE_MS);
}
function expandPdfScrubber() { pdfScrubberEl.classList.remove('collapsed'); reserveScrubLabelSpace(); armScrubberCollapse(); }
pdfScrubberEl.addEventListener('pointerdown', e => {
    if (pdfScrubberEl.classList.contains('collapsed')) { e.preventDefault(); expandPdfScrubber(); }
    else armScrubberCollapse();
});
pdfScrubberEl.addEventListener('keydown', e => {
    if (pdfScrubberEl.classList.contains('collapsed') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); expandPdfScrubber(); }
    else armScrubberCollapse();
});
pdfPageRange.addEventListener('input', armScrubberCollapse);
pdfPageRange.addEventListener('pointerup', () => { scrubDragging = false; commitPdfScrub(); armScrubberCollapse(); });
pdfPageRange.addEventListener('pointercancel', () => { scrubDragging = false; clearTimeout(scrubTimer); updatePdfScrubber(); });
pdfPageRange.addEventListener('change', () => {
    if (!scrubDragging) { clearTimeout(scrubTimer); scrubTimer = setTimeout(commitPdfScrub, 180); }
});
