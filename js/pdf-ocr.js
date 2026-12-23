// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* pdf-ocr.js — текст сторінок PDF, у яких немає текстового шару (власник, 2026-12-20: «щоб застосунок бачив, що тут
 * немає текстового шару, і проганяв сторінку, яка відкрита, і кілька сторінок вперед і назад»).
 *
 * Скан підручника без тексту раніше треба було окремо проганяти через «Сканер документів». Тепер читалка сама:
 *  - помічає сторінку без тексту (у PDF.js на ній майже немає літер, PDF_OCR_MIN_CHARS);
 *  - розпізнає її тим самим рушієм, що й сканер (js/scanner.js scanOcrPage: PP-OCRv6 на пристрої, Tesseract — запасний),
 *    по одній сторінці: спершу відкриту, далі дві вперед і дві назад (PDF_OCR_AROUND) — це саме ті сторінки, які
 *    читалка й так тримає намальованими (js/pdf-continuous.js PDF_RENDER_BUFFER); сторінки, від яких людина вже
 *    відгорнула далі, з черги випадають;
 *  - кладе слова з їхніми рамками в текстовий шар як звичайний текст PDF (pdfOcrLayerContent), тож дотик до слова,
 *    переклад речення й сторінки, читання вголос працюють, як на книзі з текстом;
 *  - зберігає розпізнане на пристрої (IndexedDB reader-pdf-ocr, по книзі й сторінці, стиснуте): наступного разу
 *    сторінка відкривається одразу з текстом. Усі книжки разом — до PDF_OCR_TOTAL_BYTES; коли більше, першими
 *    видаляються книжки, які відкривали найдавніше (власник погодився на межу 100 МБ, 2026-12-20). Скільки займає
 *    і «Видалити» — у «Пам'ять на пристрої» (js/storage-usage.js);
 *  - визначає мову книжки з розпізнаного тексту, коли власного тексту в PDF немає (pdf-render.js detectPdfBookLang
 *    його не має з чого взяти), щоб голос і переклад знали мову.
 * Нічого не надсилається з пристрою й нічого не коштує. Кирилиці рушій не читає (української моделі немає, власник
 * 2026-12-02). Розпізнавання стоїть, поки застосунок у фоні, поки відкритий сканер (той самий рушій) і поки сторінку
 * масштабують пальцями. Рушій закривається, коли черга порожня, і перезапускається кожні SCAN_OCR_RECYCLE сторінок —
 * як у сканері, щоб телефон не тримав його пам'ять. Хід роботи — у звіті 📋 (pdfOcrReport). window.__pdfOcr — для тестів.
 *
 * Класичний <script src>, одразу після js/pdf-render.js; функції js/scanner.js, js/pdf-continuous.js і js/lang-detect.js
 * викликаються лише під час роботи. */
Object.assign(I18N, {
    pdfOcrBusy: { uk: 'Розпізнаю текст сторінки…', en: 'Recognising the text of this page…', fr: 'Reconnaissance du texte de la page…',
        ru: 'Распознаю текст страницы…', zh: '正在识别本页文字…', ko: '이 페이지의 텍스트를 인식하는 중…', hi: 'इस पृष्ठ का पाठ पहचाना जा रहा है…',
        ga: 'Téacs an leathanaigh seo á aithint…', es: 'Reconociendo el texto de la página…', ar: 'جارٍ التعرّف على نص هذه الصفحة…' },
    pdfOcrWaiting: { uk: 'Текст сторінки розпізнається по черзі', en: 'The text of this page is recognised in turn', fr: 'Le texte de cette page sera reconnu à son tour',
        ru: 'Текст страницы распознаётся по очереди', zh: '本页文字将依次识别', ko: '이 페이지의 텍스트는 차례대로 인식됩니다', hi: 'इस पृष्ठ का पाठ बारी से पहचाना जाएगा',
        ga: 'Aithneofar téacs an leathanaigh seo ina sheal', es: 'El texto de esta página se reconocerá por turno', ar: 'سيُتعرَّف على نص هذه الصفحة بالدور' }
});

const PDF_OCR_DB = 'reader-pdf-ocr', PDF_OCR_FORMAT = 1;
const PDF_OCR_MIN_CHARS = 10;                       // менше літер на сторінці — це скан без текстового шару
const PDF_OCR_AROUND = 2;                           // скільки сторінок уперед і назад від відкритої
const PDF_OCR_TOTAL_BYTES = 100 * 1024 * 1024;      // розпізнаний текст усіх книжок разом
const PDF_OCR_SIDE = 2200;                          // довша сторона зображення сторінки для рушія (~200 dpi для A4)
const PDF_OCR_PAGE_FAILS = 2, PDF_OCR_FAILS_IN_ROW = 3;
const PDF_OCR_FONT = 'reader-ocr';
const PDF_OCR_STYLE = { fontFamily: 'sans-serif', ascent: 0.8, descent: -0.2, vertical: false };

const pdfOcr = {
    doc: null, book: '', mem: new Map(),            // сторінка → елементи текстового шару ([] — розпізнано, тексту немає)
    lacking: new Set(), fails: new Map(), busy: 0, running: null, failsInRow: 0, stopped: false, sinceRecycle: 0, exporting: false,
    lang: '', langText: '', langPages: new Set(), touched: false, trace: [], dbBroken: false, ready: Promise.resolve()
};

function pdfOcrTrace(step) {
    pdfOcr.trace.push([new Date().toISOString().slice(11, 19), step]);
    if (pdfOcr.trace.length > 40) pdfOcr.trace.splice(0, pdfOcr.trace.length - 40);
}
// Нова книжка — все з початку; робота, що йде для старої, побачить зміну й нічого не запише.
function pdfOcrFor(doc) {
    if (pdfOcr.doc === doc) return;
    Object.assign(pdfOcr, { doc, book: '', mem: new Map(), lacking: new Set(), fails: new Map(), failsInRow: 0, stopped: false,
        lang: '', langText: '', langPages: new Set(), touched: false });
    try { pdfOcr.book = typeof ptcBookId === 'function' ? ptcBookId() : ''; } catch (e) { pdfOcr.book = ''; }
    if (!pdfOcr.book && state.bookKey) pdfOcr.book = 'key:' + state.bookKey;
    // Відбиток PDF.js без /ID у файлі — це MD5 першого кілобайта, однаковий у різних сканів з тим самим числом і розміром
    // сторінок; розмір файлу до нього розводить такі книжки (pdfOcrBookId). Хто читає чи пише pdfOcr.book, чекає pdfOcr.ready.
    const base = pdfOcr.book;
    pdfOcr.ready = pdfOcrBookId(doc, base).then(id => { if (pdfOcr.doc === doc) pdfOcr.book = id; });
    document.body.classList.remove('pdf-scan');   // «Зберегти PDF з текстом» — лише для скану (js/pdf-ocr-save.js)
}
async function pdfOcrBookId(doc, base) {
    if (!base || !base.startsWith('pdf:')) return base;
    try { const info = await doc.getDownloadInfo(); return info && info.length ? base + '|' + info.length : base; } catch (e) { return base; }
}
function pdfOcrCurrent(doc) { return !!doc && pdfOcr.doc === doc && state.pdfDoc === doc && state.format === 'pdf'; }

// Чи є на сторінці власний текст: PDF.js дає елементи з рядками; у скані без шару їх немає або там кілька знаків.
function pdfOcrPageLacksText(items) {
    let n = 0;
    for (const it of items || []) { if (typeof it?.str === 'string') n += it.str.replace(/\s+/g, '').length; if (n >= PDF_OCR_MIN_CHARS) return false; }
    return true;
}

// ---------- збереження на пристрої ----------
let pdfOcrDbPromise = null;
function pdfOcrDb() {
    if (pdfOcr.dbBroken) return Promise.reject(new Error('no db'));
    if (!pdfOcrDbPromise) pdfOcrDbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
        let req;
        try { req = indexedDB.open(PDF_OCR_DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = () => {
            const pages = req.result.createObjectStore('pages', { keyPath: 'k' });
            pages.createIndex('book', 'book');
            req.result.createObjectStore('books', { keyPath: 'id' });
        };
        req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); pdfOcrDbPromise = null; }; resolve(db); };
        req.onerror = () => reject(req.error);
    }).catch(err => { pdfOcrDbPromise = null; pdfOcr.dbBroken = true; throw err; });
    return pdfOcrDbPromise;
}
const pdfOcrReq = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const pdfOcrDone = tx => new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error); });
const pdfOcrKey = (book, page) => book + '|' + page;
async function pdfOcrPack(obj) {
    const text = JSON.stringify(obj);
    if (typeof CompressionStream === 'function') {
        try { return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); } catch (e) { /* plain */ }
    }
    return text;
}
async function pdfOcrUnpack(z) {
    if (typeof z === 'string') return JSON.parse(z);
    return JSON.parse(await new Response(z.stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
const pdfOcrBytes = z => (typeof z === 'string' ? new Blob([z]).size : z.size) + 80;

async function pdfOcrLoad(book, page) {
    if (!book) return null;
    const db = await pdfOcrDb();
    const row = await pdfOcrReq(db.transaction('pages').objectStore('pages').get(pdfOcrKey(book, page)));
    if (!row || row.f !== PDF_OCR_FORMAT) return null;
    const data = await pdfOcrUnpack(row.z);
    return Array.isArray(data.w) ? data.w : null;
}
// Книжку щойно відкрили: вона «свіжа» для межі місця (першими видаляються ті, що відкривали найдавніше).
async function pdfOcrTouchBook(book) {
    try {
        const db = await pdfOcrDb(), tx = db.transaction('books', 'readwrite'), st = tx.objectStore('books');
        const row = await pdfOcrReq(st.get(book));
        if (row) { row.at = Date.now(); st.put(row); }
        await pdfOcrDone(tx);
    } catch (e) { /* not stored yet */ }
}
async function pdfOcrSave(book, page, words, bookTitle = state.bookFileName) {   // bookTitle: фонове збереження іншої книжки (js/pdf-ocr-save.js)
    if (!book) return;
    const z = await pdfOcrPack({ w: words }), bytes = pdfOcrBytes(z), k = pdfOcrKey(book, page);
    const title = String(bookTitle || '').slice(0, 160);
    const db = await pdfOcrDb(), tx = db.transaction(['pages', 'books'], 'readwrite');
    const pages = tx.objectStore('pages'), books = tx.objectStore('books');
    const old = await pdfOcrReq(pages.get(k)), row = await pdfOcrReq(books.get(book)) || { id: book, title, bytes: 0, pages: 0 };
    pages.put({ k, book, page, f: PDF_OCR_FORMAT, z, bytes, at: Date.now() });
    row.bytes = Math.max(0, (row.bytes || 0) - (old ? old.bytes || 0 : 0) + bytes);
    row.pages = (row.pages || 0) + (old ? 0 : 1); row.at = Date.now(); if (title) row.title = title;
    books.put(row);
    await pdfOcrDone(tx);
    await pdfOcrTrim(db, book);
}
async function pdfOcrDropBook(db, book) {
    const tx = db.transaction(['pages', 'books'], 'readwrite');
    const index = tx.objectStore('pages').index('book');
    await new Promise((resolve, reject) => {
        const cur = index.openKeyCursor(IDBKeyRange.only(book));
        cur.onsuccess = () => { const c = cur.result; if (!c) { resolve(); return; } tx.objectStore('pages').delete(c.primaryKey); c.continue(); };
        cur.onerror = () => reject(cur.error);
    });
    tx.objectStore('books').delete(book);
    await pdfOcrDone(tx);
}
// Понад межу — цілими книжками, від тієї, яку відкривали найдавніше; книжку, що відкрита зараз, не чіпаємо.
async function pdfOcrTrim(db, keep, cap = PDF_OCR_TOTAL_BYTES) {
    const rows = (await pdfOcrReq(db.transaction('books').objectStore('books').getAll())).sort((a, b) => (a.at || 0) - (b.at || 0));
    let total = rows.reduce((n, r) => n + (r.bytes || 0), 0);
    for (const r of rows) {
        if (total <= cap) break;
        if (r.id === keep) continue;
        await pdfOcrDropBook(db, r.id); total -= r.bytes || 0;
        pdfOcrTrace('dropped an older book: ' + Math.round((r.bytes || 0) / 1024) + ' KB');
    }
}
// Для «Пам'ять на пристрої»: книжки з розпізнаним текстом і «Видалити» для всього.
async function pdfOcrBooks() {
    const db = await pdfOcrDb();
    return (await pdfOcrReq(db.transaction('books').objectStore('books').getAll())).map(r => ({ id: r.id, title: r.title || '', pages: r.pages || 0, bytes: r.bytes || 0 }));
}
async function pdfOcrForgetAll() {
    const db = await pdfOcrDb(), tx = db.transaction(['pages', 'books'], 'readwrite');
    tx.objectStore('pages').clear(); tx.objectStore('books').clear();
    await pdfOcrDone(tx);
    pdfOcr.mem.clear(); pdfOcr.lacking.clear();
}

// ---------- слова → текстовий шар ----------
// Слова рушія (пікселі зображення сторінки) → точки PDF через той самий viewport, з якого малювали: так і повернута
// сторінка (/Rotate), і сторінка з незвичним MediaBox отримують шар точно над словами. Висота шрифту — смуга рядка
// (ly0…ly1), основа — на п'ятій її частині від низу, ширина — ширина слова: так само, як сканер кладе невидимий текст у
// свій PDF (js/scanner.js scanBuildPdf), тож PDF.js будує однакові span-и. Збережено: [текст, a, b, c, d, e, f, ширина].
function pdfOcrWordsToItems(words, viewport) {
    const out = [], r = v => Math.round(v * 100) / 100;
    for (const w of words) {
        const text = String(w.t || '').trim();
        if (!text) continue;
        const top = Number.isFinite(w.ly0) ? w.ly0 : w.y0, bottom = Number.isFinite(w.ly1) ? w.ly1 : w.y1, h = bottom - top;
        if (!(h > 0) || !(w.x1 > w.x0)) continue;
        const base = bottom - h * 0.2;
        const [lx, ly] = viewport.convertToPdfPoint(w.x0, base), [rx, ry] = viewport.convertToPdfPoint(w.x1, base);
        const [tx, ty] = viewport.convertToPdfPoint(w.x0, base - h);
        const width = Math.hypot(rx - lx, ry - ly), fs = Math.hypot(tx - lx, ty - ly);
        if (!(width > 0) || !(fs > 0)) continue;
        out.push([text, r((rx - lx) / width * fs), r((ry - ly) / width * fs), r((tx - lx)), r((ty - ly)), r(lx), r(ly), r(width)]);
    }
    return out;
}
// Елементи textContent для pdfjsLib.TextLayer: слово за словом, пропуск між словами одного рядка — окремим « »,
// останнє слово рядка — з hasEOL (так PDF.js сам подає текст сканів зі шаром, і решта читалки його так читає).
function pdfOcrItems(words) {
    const items = [];
    for (let i = 0; i < words.length; i++) {
        const [str, a, b, c, d, e, f, width] = words[i], fs = Math.hypot(c, d) || 1, next = words[i + 1];
        // наступне слово в тому самому рядку: майже та сама основа (уздовж висоти) і стоїть далі за напрямком письма
        let sameLine = false, gap = 0;
        if (next) {
            const ux = a / fs, uy = b / fs, vx = c / fs, vy = d / fs, dx = next[5] - e, dy = next[6] - f;
            const along = dx * ux + dy * uy, across = dx * vx + dy * vy;
            sameLine = Math.abs(across) < fs * 0.5 && along > width * 0.5;
            gap = along - width;
        }
        items.push({ str, dir: 'ltr', width, height: fs, transform: [a, b, c, d, e, f], fontName: PDF_OCR_FONT, hasEOL: !sameLine });
        if (sameLine && gap > 0) items.push({ str: ' ', dir: 'ltr', width: gap, height: fs, transform: [a, b, c, d, e + a / fs * width, f + b / fs * width], fontName: PDF_OCR_FONT, hasEOL: false });
    }
    return items;
}
function pdfOcrContent(textContent, words) {
    return { items: pdfOcrItems(words), styles: Object.assign({}, textContent && textContent.styles, { [PDF_OCR_FONT]: PDF_OCR_STYLE }), lang: null };
}

// Викликає js/pdf-render.js для кожної намальованої сторінки: що класти в текстовий шар. Сторінка з власним текстом —
// як є. Без тексту — розпізнане раніше (з пам'яті чи з пристрою) або, поки його немає, порожній шар і сторінка в черзі.
async function pdfOcrLayerContent(pageNum, textContent, isWanted = () => true) {
    const doc = state.pdfDoc;
    if (!doc || !textContent) return textContent;
    pdfOcrFor(doc);
    if (!pdfOcrPageLacksText(textContent.items)) return textContent;
    document.body.classList.add('pdf-scan');
    if (!pdfOcr.mem.has(pageNum)) {
        let words = null;
        await pdfOcr.ready;
        if (!pdfOcrCurrent(doc)) return textContent;
        try { words = await pdfOcrLoad(pdfOcr.book, pageNum); } catch (e) { words = null; }
        if (!pdfOcrCurrent(doc)) return textContent;
        if (words) {
            pdfOcr.mem.set(pageNum, words); pdfOcrNoteLang(pageNum, words);
            if (!pdfOcr.touched) { pdfOcr.touched = true; pdfOcrTouchBook(pdfOcr.book); }
        }
    }
    const words = pdfOcr.mem.get(pageNum);
    if (words) { pdfOcr.lacking.delete(pageNum); return words.length ? pdfOcrContent(textContent, words) : textContent; }
    if (isWanted()) { pdfOcr.lacking.add(pageNum); pdfOcrKick(); }
    return textContent;
}

// Позначка на сторінці, поки її текст розпізнається або чекає черги (js/pdf-render.js кличе після кожного малювання).
function pdfOcrDecorate(pageNum, wrapperEl) {
    if (!wrapperEl) return;
    let badge = wrapperEl.querySelector(':scope > .pdf-ocr-badge');
    const show = pdfOcrCurrent(state.pdfDoc) && !pdfOcr.stopped && (pdfOcr.busy === pageNum || (pdfOcr.lacking.has(pageNum) && pdfOcrInWindow(pageNum)));
    if (!show) { if (badge) badge.remove(); return; }
    if (!badge) {
        badge = document.createElement('div'); badge.className = 'pdf-ocr-badge';
        badge.setAttribute('role', 'status'); badge.setAttribute('aria-live', 'polite');
        wrapperEl.append(badge);
    }
    const busy = pdfOcr.busy === pageNum;
    badge.classList.toggle('busy', busy);
    badge.textContent = t(busy ? 'pdfOcrBusy' : 'pdfOcrWaiting');
}
function pdfOcrDecorateAll() {
    if (typeof pdfPageWrappers === 'undefined') return;
    for (const n of new Set([...pdfOcr.lacking, pdfOcr.busy])) if (n && pdfPageWrappers[n] && pdfPageWrappers[n].dataset.rendered) pdfOcrDecorate(n, pdfPageWrappers[n]);
    document.querySelectorAll('.pdf-ocr-badge').forEach(b => { const w = b.parentElement, n = w && pdfPageWrappers.indexOf(w); if (n > 0) pdfOcrDecorate(n, w); });
}

// ---------- черга ----------
function pdfOcrActivePage() { return (typeof pdfActivePage !== 'undefined' && pdfActivePage) || state.currentIndex || 1; }
function pdfOcrInWindow(n) { const d = n - pdfOcrActivePage(); return d >= -PDF_OCR_AROUND && d <= PDF_OCR_AROUND; }
// Спершу відкрита сторінка, далі вперед (+1, +2), потім назад (−1, −2): читають уперед.
function pdfOcrNext() {
    const cur = pdfOcrActivePage();
    let best = 0, bestRank = Infinity;
    for (const n of pdfOcr.lacking) {
        if (pdfOcr.mem.has(n) || !pdfOcrInWindow(n)) continue;
        const d = n - cur, rank = d >= 0 ? d : PDF_OCR_AROUND - d;
        if (rank < bestRank) { best = n; bestRank = rank; }
    }
    return best;
}
function pdfOcrKick() {
    if (pdfOcr.running || pdfOcr.stopped) { pdfOcrDecorateAll(); return; }
    pdfOcr.running = pdfOcrRun().catch(e => pdfOcrTrace('stopped: ' + (e && e.message || e))).finally(() => { pdfOcr.running = null; pdfOcr.busy = 0; pdfOcrDecorateAll(); });
}
const pdfOcrSleep = ms => new Promise(r => setTimeout(r, ms));
// Не заважати: застосунок у фоні, фонове збереження читає свою сторінку (pdfOcr.exporting, js/pdf-ocr-save.js; воно ж
// пропускає цю чергу вперед між своїми сторінками), відкритий сканер (він сам користується рушієм), пальці масштабують сторінку.
function pdfOcrMustWait() {
    return document.hidden || pdfOcr.exporting || (typeof scanIsOpen === 'function' && scanIsOpen()) || (typeof pdfSuppressActiveTracking !== 'undefined' && pdfSuppressActiveTracking);
}
function pdfOcrScannerLang() {
    const lang = (typeof explicitBookLang === 'function' && explicitBookLang()) || state.bookLangAuto || '';
    return { en: 'eng', fr: 'fra', de: 'deu', es: 'spa' }[lang] || 'fra';   // PP-OCRv6 — одна модель для всієї латиниці; мова — для запасного Tesseract
}
function pdfOcrReleaseEngine() {
    if (typeof scanIsOpen === 'function' && scanIsOpen()) return;   // сканер користується тим самим рушієм
    if (typeof scanOcrStop === 'function') scanOcrStop().catch(() => {});
    pdfOcr.sinceRecycle = 0;
}
async function pdfOcrRun() {
    let didWork = false;
    try {
        for (;;) {
            if (pdfOcr.stopped || !state.pdfDoc || state.format !== 'pdf') return;
            if (pdfOcrMustWait()) { await pdfOcrSleep(1000); continue; }
            const n = pdfOcrNext();
            if (!n) return;
            if (typeof scanOcrPage !== 'function') { pdfOcr.stopped = true; pdfOcrTrace('no engine in this build'); return; }
            didWork = true;
            await pdfOcrPage(state.pdfDoc, n);
        }
    } finally {
        if (didWork) pdfOcrReleaseEngine();
    }
}
// Одна сторінка: малюємо її окремо (довша сторона PDF_OCR_SIDE, без фільтрів екрана), розпізнаємо, кладемо в пам'ять і
// на пристрій, і, якщо сторінка на екрані, малюємо її ще раз — уже з текстовим шаром.
async function pdfOcrPage(doc, n) {
    pdfOcr.busy = n; pdfOcrDecorateAll();
    const started = performance.now();
    let words = null;
    try {
        words = await pdfOcrRecognise(doc, n);
        if (!pdfOcrCurrent(doc)) return;
        pdfOcr.failsInRow = 0;
        pdfOcrTrace('page ' + n + ': ' + words.length + ' words, ' + Math.round(performance.now() - started) + ' ms');
    } catch (e) {
        const msg = e && e.message || String(e);
        if (!pdfOcrCurrent(doc)) return;
        if (msg === 'stopped') { pdfOcrTrace('page ' + n + ': engine stopped by the scanner, later'); await pdfOcrSleep(1500); return; }
        const fails = (pdfOcr.fails.get(n) || 0) + 1;
        pdfOcr.fails.set(n, fails); pdfOcr.failsInRow++;
        pdfOcrTrace('page ' + n + ' failed: ' + msg);
        if (fails >= PDF_OCR_PAGE_FAILS) { pdfOcr.lacking.delete(n); pdfOcr.mem.set(n, []); }   // цієї сторінки більше не пробуємо до нового відкриття
        // рушій не працює зовсім (немає WebAssembly, не завантажився без мережі) — до наступного відкриття книжки
        if (pdfOcr.failsInRow >= PDF_OCR_FAILS_IN_ROW) { pdfOcr.stopped = true; pdfOcrTrace('stopped after ' + pdfOcr.failsInRow + ' failures in a row'); }
        return;
    } finally {
        if (pdfOcr.busy === n) pdfOcr.busy = 0;
    }
    pdfOcrKeep(doc, n, words);
    pdfOcrDecorateAll();
}
// Рушій читає одну сторінку: слова в точках PDF ([текст, a, b, c, d, e, f, ширина]). Помилка рушія — далі тому, хто кликав.
// intent 'print' — фонове збереження (js/pdf-ocr-save.js): PDF.js малює без requestAnimationFrame, тож і тоді, коли
// застосунок у фоні, а браузер ще не заморозив сторінку.
async function pdfOcrRecognise(doc, n, intent = 'display') {
    if (typeof scanOcrPage !== 'function') throw new Error('no engine in this build');
    if (pdfOcr.sinceRecycle >= (typeof SCAN_OCR_RECYCLE !== 'undefined' ? SCAN_OCR_RECYCLE : 8)) pdfOcrReleaseEngine();
    const image = await pdfOcrImage(doc, n, intent);
    const target = { out: image.blob, w: image.w, h: image.h };
    await scanOcrPage(target, pdfOcrScannerLang());
    pdfOcr.sinceRecycle++;
    return pdfOcrWordsToItems((target.ocr && target.ocr.words) || [], image.viewport);
}
// Розпізнане: у пам'ять, на пристрій, у мову книжки; сторінка на екрані малюється ще раз уже з текстом.
function pdfOcrKeep(doc, n, words) {
    pdfOcr.mem.set(n, words); pdfOcr.lacking.delete(n);
    pdfOcrNoteLang(n, words);
    pdfOcrSave(pdfOcr.book, n, words).catch(e => pdfOcrTrace('page ' + n + ' not stored: ' + (e && e.message || e)));
    pdfOcrRefreshPage(doc, n);
}
async function pdfOcrImage(doc, n, intent = 'display') {
    const page = await doc.getPage(n);
    const natural = page.getViewport({ scale: 1 }), k = Math.min(4, PDF_OCR_SIDE / Math.max(natural.width, natural.height));
    const viewport = page.getViewport({ scale: k }), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width)); canvas.height = Math.max(1, Math.round(viewport.height));
    try {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, intent }).promise;
        const blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('encode')), 'image/jpeg', 0.92));
        return { blob, w: canvas.width, h: canvas.height, viewport };
    } finally {
        canvas.width = canvas.height = 0;
        // сторінка, якої немає на екрані, віддає пам'ять (як js/pdf-render.js detectPdfBookLang)
        if (doc !== state.pdfDoc || typeof pdfLoadedPages === 'undefined' || !pdfLoadedPages.has(n)) { try { page.cleanup(); } catch (e) { /* busy */ } }
    }
}
// Сторінка на екрані малюється ще раз — тепер її текстовий шар бере розпізнані слова (pdfOcrLayerContent).
function pdfOcrRefreshPage(doc, n) {
    if (!pdfOcrCurrent(doc) || typeof updatePdfRenderWindow !== 'function') return;
    if (!pdfRenderedPages.has(n) && !pdfWantedPages.has(n)) return;
    if (pdfSuppressActiveTracking) { setTimeout(() => pdfOcrRefreshPage(doc, n), 500); return; }
    pdfRenderedPages.delete(n);
    updatePdfRenderWindow(pdfOcrActivePage());
}

// ---------- мова книжки ----------
// PDF без тексту не дає detectPdfBookLang нічого: мова береться з розпізнаних сторінок (коли їх вистачає на 20+ слів).
function pdfOcrNoteLang(n, words) {
    if (pdfOcr.lang || pdfOcr.langPages.has(n) || !words.length) return;
    pdfOcr.langPages.add(n);
    pdfOcr.langText += words.map(w => w[0]).join(' ') + '\n';
    if (typeof bookLangFromSample !== 'function' || typeof setAutoBookLang !== 'function') return;
    const code = bookLangFromSample(pdfOcr.langText.slice(0, 8000));
    if (!code) return;
    pdfOcr.lang = code; pdfOcrTrace('book language from the recognised text: ' + code);
    if (!state.bookLangAuto) setAutoBookLang(code);
}
// Мова, яку дали розпізнані сторінки цієї книжки ('' — ще немає): detectPdfBookLang не стирає її порожньою відповіддю.
function pdfOcrBookLang() { return pdfOcrCurrent(state.pdfDoc) ? pdfOcr.lang : ''; }

// Застосунок повернувся з фону, сканер закрився — черга йде далі.
document.addEventListener('visibilitychange', () => { if (!document.hidden && pdfOcr.lacking.size) pdfOcrKick(); });

function pdfOcrReport() {
    return { book: pdfOcrCurrent(state.pdfDoc), lacking: [...pdfOcr.lacking], busy: pdfOcr.busy, recognised: [...pdfOcr.mem.keys()].filter(n => pdfOcr.mem.get(n).length),
        stopped: pdfOcr.stopped, lang: pdfOcr.lang, trace: pdfOcr.trace.slice(-20) };
}
Object.assign(pdfPageTextHooks, { layerContent: pdfOcrLayerContent, decorate: pdfOcrDecorate, bookLang: pdfOcrBookLang });   // js/pdf-render.js
window.__pdfOcr = { state: pdfOcr, lacksText: pdfOcrPageLacksText, toItems: pdfOcrWordsToItems, items: pdfOcrItems, next: pdfOcrNext,
    books: pdfOcrBooks, forgetAll: pdfOcrForgetAll, trim: (cap) => pdfOcrDb().then(db => pdfOcrTrim(db, pdfOcr.book, cap)), report: pdfOcrReport };
