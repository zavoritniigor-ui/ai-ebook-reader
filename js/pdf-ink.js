// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* pdf-ink.js — письмо поверх сторінки PDF: canvas-шар ПЕР сторінка (клас
 * .ink-layer + data-page, а не єдиний #ink-layer — continuous-scroll рендерить
 * кілька сторінок одночасно), штрихи у ВІДНОСНИХ координатах (0..1, не в
 * пікселях), збереження/завантаження (saveInk/loadInk через state.ink, ключ —
 * inkPageKey(pageNum)), перемальовування (redrawInk(canvas, pageNum)),
 * малювання пером/пальцем/мишею (bindInkCanvas(canvas, pageNum)/inkPoint),
 * гумка (inkEraseAt), товщина/колір (updateInkWidth/updateInkTools) і кнопки
 * інструментів (перо/гумка/колір/undo/очистити/готово) — усі діють на
 * "активну" сторінку письма (activeInkPage), тобто ту, на якій востаннє
 * почався штрих.
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Завантажується одразу
 * після js/ai-client.js. inkDrawing/inkCurrent — власний глобальний стан цього
 * файлу (не спільний з іншими модулями попри те, що js/pdf-zoom-pan.js читає
 * їх усередині cancelPdfInteraction/touch-жестів — лише forward-посилання
 * всередині callback'ів, той самий безпечний механізм, що вже описаний для
 * pdfAnchor).
 */

// ========== ПИСЬМО ПОВЕРХ СТОРІНКИ (per-page canvases) ==========
// Штрихи зберігаються у ВІДНОСНИХ координатах (0..1, не в пікселях): сторінку
// можна масштабувати й перевідкривати — написане лишається на своєму місці й
// не розмивається, бо перемальовується заново у поточній роздільності.
let inkActivePage = 0; // last page a stroke was drawn/erased on — toolbar (undo/clear/done) targets this
// Text books (js/text-ink.js) have ONE writing layer over the shown page, page key TEXT_INK_PAGE.
const TEXT_INK_PAGE = 'text';
const inkOnText = () => !!state.format && state.format !== 'pdf';
function activeInkPage() { return inkOnText() ? TEXT_INK_PAGE : (inkActivePage || state.currentIndex); }
function activeInkCanvas() {
    if (inkOnText()) return typeof textInkCanvas === 'function' ? textInkCanvas() : null;
    const w = typeof pdfPageWrappers !== 'undefined' ? pdfPageWrappers[activeInkPage()] : null;
    return w ? w.querySelector('.ink-layer') : null;
}
function inkPageKey(pageNum) { return String(pageNum ?? activeInkPage()); }
function inkStrokes(pageNum) {
    const key = inkPageKey(pageNum);
    if (!state.ink[key]) state.ink[key] = [];
    return state.ink[key];
}
// Історія операцій для Undo/Redo: кожна операція — draw, erase або clear, ключ per-сторінка.
// Ownership boundary: history, active page and canvas handlers belong to ONE document — the one
// whose ink loadInk() last loaded (inkOwner). Page keys alone repeat across books ("3" in A is
// "3" in B), so loadInk() starts a fresh history and every op/canvas/save is checked against
// inkOwner: a stale op from book A can never mutate or persist into book B.
let inkHistory = {}, inkRedoStack = {}, inkOwner = null;
// The page a touch gesture started on, as it was BEFORE the gesture (see rollbackInkGesture).
let inkGestureSnapshot = null;
function inkHistoryKey(pageNum) { return 'history_' + inkPageKey(pageNum); }
function getInkHistory(pageNum) {
    const key = inkHistoryKey(pageNum);
    if (!inkHistory[key]) inkHistory[key] = [];
    return inkHistory[key];
}
function getInkRedoStack(pageNum) {
    const key = inkHistoryKey(pageNum);
    if (!inkRedoStack[key]) inkRedoStack[key] = [];
    return inkRedoStack[key];
}
// ---- Storage: IndexedDB, one record per page, compact ------------------------------------------------------------
// Textbooks collect a LOT of handwriting. All of a book's ink used to be one JSON string in localStorage (≈5 MB for the
// whole app, ~40 bytes per point): past the quota every later stroke was silently lost on the next launch. Now each page
// is its own IndexedDB record ['<bookKey>', '<page>'] (hundreds of MB available), points packed as a Uint16Array
// (0..65535 of the page width/height, 4 bytes per point). Coordinates are quantised to that grid when drawn
// (inkPoint), so what is on screen is exactly what is stored. localStorage ink from older versions is moved over once.
const INK_DB = 'reader-ink', INK_STORE = 'pages', INK_Q = 65535;
let inkDbPromise = null, inkDbBroken = false;
function inkDb() {
    if (inkDbBroken || typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!inkDbPromise) {
        inkDbPromise = new Promise(resolve => {
            let req;
            try { req = indexedDB.open(INK_DB, 1); } catch (e) { inkDbBroken = true; resolve(null); return; }
            req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(INK_STORE)) req.result.createObjectStore(INK_STORE); };
            req.onsuccess = () => {
                const db = req.result;
                db.onversionchange = () => { db.close(); inkDbPromise = null; };
                resolve(db);
            };
            // Not for good: a later save opens it again (a failed open is often a passing state: low space, a blocked tab).
            req.onerror = req.onblocked = () => { inkDbPromise = null; resolve(null); };
        });
    }
    return inkDbPromise;
}
const inkQ = v => Math.round(Math.min(1, Math.max(0, v)) * INK_Q) / INK_Q;
// Stylus pressure (0..1) is kept on a 1/255 grid: a third number in a point, one byte per point in storage (`q`).
// Strokes from a finger or a mouse have no pressure (two-number points, no `q`), as in older versions.
const inkPressureQ = v => Math.round(Math.min(1, Math.max(0, v)) * 255) / 255;
const inkHasPressure = st => st.p.length > 0 && st.p.every(pt => typeof pt[2] === 'number');
function encodeInkPage(strokes) {
    return (strokes || []).filter(st => st && Array.isArray(st.p) && st.p.length).map(st => {
        const flat = new Uint16Array(st.p.length * 2);
        st.p.forEach((pt, i) => { flat[2 * i] = Math.round(inkQ(pt[0]) * INK_Q); flat[2 * i + 1] = Math.round(inkQ(pt[1]) * INK_Q); });
        const rec = { c: st.c, w: st.w, p: flat };
        if (st.m) rec.m = 1;   // a marker (highlighter) stroke
        if (inkHasPressure(st)) rec.q = Uint8Array.from(st.p, pt => Math.round(inkPressureQ(pt[2]) * 255));
        return rec;
    });
}
function decodeInkPage(records) {
    return (Array.isArray(records) ? records : []).map(r => {
        const p = [];
        const flat = r && r.p;
        if (flat && typeof flat.length === 'number' && !Array.isArray(flat)) {
            const q = r.q && r.q.length * 2 === flat.length ? r.q : null;
            for (let i = 0; i + 1 < flat.length; i += 2) p.push(q ? [flat[i] / INK_Q, flat[i + 1] / INK_Q, q[i / 2] / 255] : [flat[i] / INK_Q, flat[i + 1] / INK_Q]);
        }
        else if (Array.isArray(flat)) flat.forEach(pt => p.push(typeof pt[2] === 'number' ? [inkQ(pt[0]), inkQ(pt[1]), inkPressureQ(pt[2])] : [inkQ(pt[0]), inkQ(pt[1])]));   // plain arrays (legacy / fallback)
        return r.m ? { c: r.c, w: r.w, m: 1, p } : { c: r.c, w: r.w, p };
    }).filter(st => st.p.length);
}
const inkBookRange = bookKey => IDBKeyRange.bound([bookKey, ''], [bookKey, '￿']);
// Every page of a book, decoded: { '<page>': strokes }.
async function readInkPages(bookKey) {
    const db = await inkDb();
    if (!db || !bookKey) return null;
    return new Promise(resolve => {
        const out = {};
        try {
            const req = db.transaction(INK_STORE, 'readonly').objectStore(INK_STORE).openCursor(inkBookRange(bookKey));
            req.onsuccess = () => { const cur = req.result; if (!cur) { resolve(out); return; } out[cur.key[1]] = decodeInkPage(cur.value); cur.continue(); };
            req.onerror = () => resolve(null);
        } catch (e) { resolve(null); }
    });
}
// Writes the given pages ({page: strokes}; an empty page is deleted); replaceAll also deletes this book's other pages.
async function writeInkPages(bookKey, pages, replaceAll = false) {
    const db = await inkDb();
    if (!db) return false;
    return new Promise(resolve => {
        try {
            const tx = db.transaction(INK_STORE, 'readwrite'), store = tx.objectStore(INK_STORE);
            if (replaceAll) {
                const keysReq = store.getAllKeys(inkBookRange(bookKey));
                keysReq.onsuccess = () => { for (const k of keysReq.result) if (!pages[k[1]] || !pages[k[1]].length) store.delete(k); };
            }
            for (const [page, strokes] of Object.entries(pages)) {
                const enc = encodeInkPage(strokes);
                if (enc.length) store.put(enc, [bookKey, String(page)]); else store.delete([bookKey, String(page)]);
            }
            tx.oncomplete = () => resolve(true);
            tx.onerror = tx.onabort = () => resolve(false);
        } catch (e) { resolve(false); }
    });
}
// Ink never goes to localStorage. That store is the ~5 MB that settings, reading places and highlights share; a page of
// handwriting as JSON takes hundreds of KB there, so a fallback write of a whole book's ink filled it and every later
// setting was lost (owner, 2026-12-18: «Браузер не зміг зберегти налаштування…» on the tablet with a handwritten scan).
// When IndexedDB refuses a write (low space on the device), the ink stays on screen, the reader is told once, and the
// next save writes the whole book again, so nothing written meanwhile is left out once there is room.
let inkSaveFailed = false, inkSaveFailNotified = false;
function inkSaveFailedNow(failed) {
    inkSaveFailed = failed;
    if (!failed) { inkSaveFailNotified = false; return; }
    if (inkSaveFailNotified) return;
    inkSaveFailNotified = true;
    if (typeof showToast === 'function') showToast(t('inkNotSaved'));
}
let inkSaveChain = Promise.resolve();
// saveInk(page): persists that page of the CURRENT book. saveInk() with no page: the whole in-memory ink of this book
// (pages that are no longer there are deleted). Saves run one after another, so an older write never lands last.
function saveInk(pageNum) {
    if (inkOnText()) { if (typeof saveTextInk === 'function') saveTextInk(); return inkSaveChain; }   // js/text-ink.js
    if (!state.bookKey || inkOwner !== state.bookKey) return inkSaveChain; // in-memory ink is not this book's
    const bookKey = state.bookKey, page = pageNum === undefined ? null : inkPageKey(pageNum);
    // Never before this book's stored ink has been read: a page written now would replace the strokes it already had.
    // The pages are taken at write time, after the load merged everything in.
    inkSaveChain = inkSaveChain.then(() => inkLoadPromise).then(async () => {
        if (inkOwner !== bookKey || state.bookKey !== bookKey) return;
        const whole = page === null || inkSaveFailed;   // after a failed write: every page, not only this one
        const pages = {};
        if (whole) for (const [p, strokes] of Object.entries(state.ink)) pages[p] = (strokes || []).slice();
        else pages[page] = (state.ink[page] || []).slice();
        const ok = await writeInkPages(bookKey, pages, whole);
        if (inkOwner === bookKey && state.bookKey === bookKey) inkSaveFailedNow(!ok);
    }).catch(() => {});
    return inkSaveChain;
}
// Waits for every queued write (tests; the app never needs to).
function inkSaved() { return inkSaveChain; }
// For tests and diagnostics: what is actually stored for a book, as JSON ({page: strokes}).
async function readStoredInk(bookKey) {
    await inkSaveChain;
    const pages = await readInkPages(bookKey);
    if (pages) return JSON.stringify(pages);
    try { return readStored('ink_' + bookKey); } catch (e) { return null; }
}
// Ink that older versions kept in localStorage ('ink_' + bookKey) used to move to IndexedDB only when its book was opened
// again; a book never reopened kept filling the ~5 MB that settings need. At startup every such key is moved now: the
// pages IndexedDB does not have yet are written there (a page it has is newer and stays), and only after that write has
// succeeded is the localStorage key removed. A key that cannot be read or written stays for the next start: nothing is
// dropped. The open book's own keys are left to loadInk, which merges them into what is on screen.
async function migrateLegacyInk() {
    let keys = [];
    try { keys = Object.keys(localStorage).filter(k => k.startsWith('ink_reader_bookmark_')); } catch (e) { return 0; }
    let moved = 0;
    for (const key of keys) {
        const bookKey = key.slice(4);
        if (bookKey === state.bookKey || bookKey === state.oldBookKey) continue;
        let legacy;
        try { legacy = JSON.parse(readStored(key) || 'null'); } catch (e) { continue; }
        if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) continue;
        const have = await readInkPages(bookKey);
        if (!have) return moved;   // IndexedDB is not available now: try again at the next start
        const missing = {};
        for (const [page, strokes] of Object.entries(legacy)) if (!have[page] || !have[page].length) missing[page] = decodeInkPage(strokes);
        for (const page of Object.keys(missing)) if (!missing[page].length) delete missing[page];
        if (Object.keys(missing).length && !(await writeInkPages(bookKey, missing))) continue;
        try { localStorage.removeItem(key); moved++; } catch (e) {}
    }
    return moved;
}
// Runs in the same queue as saves, so it never races a save of the open book.
function migrateLegacyInkLater() {
    inkSaveChain = inkSaveChain.then(() => migrateLegacyInk()).catch(() => 0);
    return inkSaveChain;
}
window.addEventListener('load', () => setTimeout(migrateLegacyInkLater, 1500));
let inkLoadPromise = Promise.resolve();
function loadInk() {
    state.ink = {};
    inkOwner = state.bookKey || null;
    inkHistory = {}; inkRedoStack = {}; inkActivePage = 0; inkGestureSnapshot = null;
    inkDrawing = false; inkCurrent = null; inkPointerId = null; inkTouchPan = null; inkEraseBefore = null;
    updateInkTools();
    if (typeof loadTextInk === 'function') loadTextInk();   // the same book's handwriting in text books (js/text-ink.js)
    if (!state.bookKey) { inkLoadPromise = Promise.resolve(); return; }
    const bookKey = state.bookKey, oldKey = state.oldBookKey;
    inkLoadPromise = (async () => {
        // 1) what older versions kept in localStorage (this book's key, or the key it had before)
        let legacy = {}, legacyKey = null;
        for (const k of [bookKey, oldKey]) {
            if (!k) continue;
            try { const raw = readStored('ink_' + k); if (raw) { legacy = JSON.parse(raw) || {}; legacyKey = k; break; } } catch (e) { /* unreadable: ignore */ }
        }
        // 2) IndexedDB (this key; else records still under the book's previous key)
        let pages = await readInkPages(bookKey);
        if (pages && !Object.keys(pages).length && oldKey) {
            const old = await readInkPages(oldKey);
            if (old && Object.keys(old).length) { pages = old; if (await writeInkPages(bookKey, old)) await writeInkPages(oldKey, {}, true); }
        }
        const loaded = {};
        for (const [page, strokes] of Object.entries(legacy)) loaded[page] = decodeInkPage(strokes);
        if (pages) Object.assign(loaded, pages);           // IndexedDB is newer than any leftover localStorage copy
        if (pages && legacyKey) {
            const missing = {};
            for (const page of Object.keys(legacy)) if (!pages[page]) missing[page] = loaded[page];
            if (!Object.keys(missing).length || await writeInkPages(bookKey, missing)) { try { localStorage.removeItem('ink_' + legacyKey); } catch (e) {} }
        }
        if (inkOwner !== bookKey || state.bookKey !== bookKey) return;   // another book was opened meanwhile
        // Strokes drawn while the stored ink was still loading are kept, on top of it.
        for (const [page, strokes] of Object.entries(loaded)) state.ink[page] = strokes.concat(state.ink[page] || []);
        if (typeof redrawAllVisibleInk === 'function') redrawAllVisibleInk();
    })().catch(() => {});
}
// Gives a page's ink canvas its full-size buffer (it is created empty while the page has no ink; js/pdf-render.js).
function ensureInkCanvas(cv) {
    if (cv && cv.width === 0 && Number(cv.dataset.fullWidth) > 0) { cv.width = Number(cv.dataset.fullWidth); cv.height = Number(cv.dataset.fullHeight); }
    return cv;
}
function redrawInk(cv, pageNum) {
    cv ??= activeInkCanvas(); pageNum ??= activeInkPage();
    if (!cv) return;
    const strokesHere = state.ink[inkPageKey(pageNum)];
    if (cv.width === 0 && !(strokesHere && strokesHere.length)) return;   // nothing to draw on an unallocated layer
    ensureInkCanvas(cv);
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    const list = state.ink[inkPageKey(pageNum)] || [];
    // Marker strokes first: the pen's writing stays on top of the highlighting.
    for (const st of list) if (st.m) inkDrawStroke(ctx, st, cv.width, cv.height);
    for (const st of list) if (!st.m) inkDrawStroke(ctx, st, cv.width, cv.height);
}
// ---- One stroke on the canvas: smooth curves, width from the stylus pressure ----------------------------------------
// The line runs through the MIDPOINTS of consecutive points with the points themselves as control points (quadratic
// curves), so a fast stroke is round instead of a polyline with corners. Segment k of an n-point stroke: 0 = from the
// first point to the first midpoint, 1..n-2 = midpoint to midpoint around point k, n-1 = last midpoint to the last point.
// A stroke with pressure is drawn segment by segment, each as wide as the pressure there (averaged with its neighbours,
// so the width changes smoothly); pressure 0.5 = the width set on the slider.
const inkPressureWidth = pr => 0.35 + 1.3 * pr;
function inkSegmentWidth(st, k, W) {
    const p = st.p, n = p.length, pr = i => p[Math.max(0, Math.min(n - 1, i))][2];
    if (typeof pr(k) !== 'number') return st.w * W;
    return st.w * W * inkPressureWidth((pr(k - 1) + 2 * pr(k) + pr(k + 1)) / 4);
}
// Draws segments from..to-1 (to ≤ n). While a stroke is being written, segments up to n-2 are final (each needs the next
// point), so the live drawing adds only those and the last one is drawn when the stroke ends.
function inkDrawSegments(ctx, st, from, to, W, H) {
    const p = st.p, n = p.length;
    const pt = k => [p[k][0] * W, p[k][1] * H];
    const mid = k => [(p[k][0] + p[k + 1][0]) / 2 * W, (p[k][1] + p[k + 1][1]) / 2 * H];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = st.c;
    for (let k = Math.max(0, from); k < Math.min(to, n); k++) {
        ctx.lineWidth = inkSegmentWidth(st, k, W);
        ctx.beginPath();
        if (k === 0) { ctx.moveTo(...pt(0)); ctx.lineTo(...(n > 1 ? mid(0) : pt(0))); }
        else if (k === n - 1) { ctx.moveTo(...mid(k - 1)); ctx.lineTo(...pt(k)); }
        else { ctx.moveTo(...mid(k - 1)); ctx.quadraticCurveTo(...pt(k), ...mid(k)); }
        ctx.stroke();
    }
}
function inkDrawDot(ctx, st, W, H) {
    ctx.fillStyle = st.c;
    ctx.beginPath(); ctx.arc(st.p[0][0] * W, st.p[0][1] * H, inkSegmentWidth(st, 0, W) / 2, 0, Math.PI * 2); ctx.fill();
}
// A marker stroke: see-through, one path (overlaps inside the stroke do not darken), one width, no pressure.
const INK_MARKER_ALPHA = 0.35, INK_MARKER_SCALE = 6;
function inkDrawStroke(ctx, st, W, H) {
    const p = st.p, n = p ? p.length : 0;
    if (!n) return;
    if (st.m) {
        ctx.save(); ctx.globalAlpha = INK_MARKER_ALPHA;
        const flat = { c: st.c, w: st.w, p: p.map(pt => [pt[0], pt[1]]) };
        if (n === 1) inkDrawDot(ctx, flat, W, H); else inkDrawPath(ctx, flat, W, H);
        ctx.restore();
        return;
    }
    if (n === 1) { inkDrawDot(ctx, st, W, H); return; }
    if (inkHasPressure(st)) { inkDrawSegments(ctx, st, 0, n, W, H); return; }
    inkDrawPath(ctx, st, W, H);
}
// No pressure: one path, one width.
function inkDrawPath(ctx, st, W, H) {
    const p = st.p, n = p.length;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = st.c; ctx.lineWidth = st.w * W;
    ctx.beginPath();
    ctx.moveTo(p[0][0] * W, p[0][1] * H);
    ctx.lineTo((p[0][0] + p[1][0]) / 2 * W, (p[0][1] + p[1][1]) / 2 * H);
    for (let k = 1; k < n - 1; k++) ctx.quadraticCurveTo(p[k][0] * W, p[k][1] * H, (p[k][0] + p[k + 1][0]) / 2 * W, (p[k][1] + p[k + 1][1]) / 2 * H);
    ctx.lineTo(p[n - 1][0] * W, p[n - 1][1] * H);
    ctx.stroke();
}
// Redraws every currently-rendered page's ink layer — used after a document-
// wide change (e.g. zoom re-render) where several pages' canvases were
// recreated at once.
function redrawAllVisibleInk() {
    if (typeof pdfPageWrappers === 'undefined') return;
    pdfPageWrappers.forEach((w, n) => {
        if (!w) return;
        const cv = w.querySelector('.ink-layer');
        if (cv) redrawInk(cv, n);
    });
}

// A second finger landed while the first one was drawing/erasing: that touch was the start of a pinch, not ink. The
// page the gesture STARTED on gets its strokes back exactly as they were (it used to be the previously active page,
// so one page's handwriting could land on another and the current page's was lost).
function rollbackInkGesture() {
    const snap = inkGestureSnapshot;
    inkGestureSnapshot = null;
    inkDrawing = false; inkCurrent = null;
    if (!snap || snap.owner !== inkOwner) return;   // a snapshot from another document never lands here (saveInk guards the book)
    state.ink[snap.page] = snap.strokes;
    const w = typeof pdfPageWrappers !== 'undefined' ? pdfPageWrappers[Number(snap.page)] : null;
    const cv = w && w.querySelector('.ink-layer');
    if (cv) redrawInk(cv, Number(snap.page));
    saveInk(Number(snap.page));
}
let inkDrawing = false, inkCurrent = null;
// The stroke being written: its pointer type, the canvas box at its start (the page does not move while a stroke is
// written: the layer has touch-action:none), how many of its segments are already on the canvas, and whether this
// gesture erases (the eraser tool, or a stylus's eraser end / side button).
let inkPointerType = '', inkStrokeRect = null, inkDrawnSegments = 0, inkErasing = false, inkPaintFrame = 0;
function inkPoint(e, cv, r) {
    r ??= cv.getBoundingClientRect();
    const pt = [inkQ((e.clientX - r.left) / r.width), inkQ((e.clientY - r.top) / r.height)];
    if (e.pointerType === 'pen') pt.push(inkPressureQ(e.pressure > 0 ? e.pressure : 0.5));
    return pt;
}
// ---- Stylus and palm ----------------------------------------------------------------------------------------------
// Once a stylus has written here, only the stylus writes (auto-detected, remembered on this device): a finger scrolls the
// page, two fingers zoom, and a palm resting on the screen while writing does nothing — before, it drew, or (as the start
// of a pinch) cancelled the stroke being written. The ☝️ button lets a finger write again.
let inkPenSeen = readStored('reader_ink_pen_seen') === '1';
let inkFingerWrites = !inkPenSeen || readStored('reader_ink_finger') === '1';
let inkPenUpAt = -1e9, inkTouchPan = null;
const INK_PALM_GRACE_MS = 400;   // a palm still on the screen just after the stylus lifted is not a gesture either
// True while a stylus is writing (or just lifted): fingers then do not draw, scroll or zoom (js/pdf-zoom-pan.js asks).
function inkPenBusy() {
    return !!state.inkMode && ((inkDrawing && inkPointerType === 'pen') || performance.now() - inkPenUpAt < INK_PALM_GRACE_MS);
}
function inkNotePen() {
    if (inkPenSeen) return;
    inkPenSeen = true; inkFingerWrites = false;
    writeStored('reader_ink_pen_seen', '1'); writeStored('reader_ink_finger', '0');
    updateInkTools();
    if (typeof showToast === 'function') showToast(t('inkPenFound'));
}
// The newest finished segments of the stroke being written, once per frame (not the whole page on every move).
function paintInkStroke() {
    inkPaintFrame = 0;
    if (!inkDrawing) return;
    const cv = activeInkCanvas();
    if (!cv || !cv.width) return;
    // The partial eraser and the see-through marker (its own overlaps must not darken) redraw the page.
    if (inkErasing || (inkCurrent && inkCurrent.m)) { redrawInk(cv, activeInkPage()); return; }
    if (!inkCurrent) return;
    const upTo = inkCurrent.p.length - 1;
    if (upTo > inkDrawnSegments) {
        inkDrawSegments(cv.getContext('2d'), inkCurrent, inkDrawnSegments, upTo, cv.width, cv.height);
        inkDrawnSegments = upTo;
    }
}
const inkWidth = document.getElementById('ink-width');
inkWidth.value = readStoredNumber('reader_ink_width', 1.5, .5, 6);
function updateInkWidth() {
    document.getElementById('ink-width-value').value = inkWidth.value;
    writeStored('reader_ink_width', inkWidth.value);
}
inkWidth.oninput = updateInkWidth; updateInkWidth();
let inkPointerId = null;
// Helper: точка до лінійного відрізка (не просто до точок)
function distanceToSegment(pt, p1, p2) {
    const x = pt[0], y = pt[1];
    const x1 = p1[0], y1 = p1[1], x2 = p2[0], y2 = p2[1];
    const dx = x2 - x1, dy = y2 - y1;
    let t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t));
    const closestX = x1 + t * dx, closestY = y1 + t * dy;
    return Math.sqrt((x - closestX) ** 2 + (y - closestY) ** 2);
}
// Bound once per rendered canvas (continuous mode re-creates canvases as
// pages enter/leave the render window, so this is called per page-render,
// not once globally — cv.dataset.bound still prevents double-binding the
// SAME canvas instance).
function bindInkCanvas(cv, pageNum) {
    if (!cv || cv.dataset.bound) return;
    cv.dataset.bound = '1';
    const owner = inkOwner; // a canvas left over from a previous book must never draw into this one
    cv.addEventListener('pointerdown', (e) => {
        if (owner !== inkOwner || !state.inkMode) return;
        const pen = e.pointerType === 'pen';
        if (e.pointerType === 'touch' && (!inkFingerWrites || inkPenBusy())) {
            // A finger scrolls the page (the layer is touch-action:none, so the browser does not); a palm while the
            // stylus writes does nothing at all.
            e.preventDefault();
            if (!inkFingerWrites && !inkPenBusy() && !inkTouchPan) inkTouchPan = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
            return;
        }
        if (inkDrawing || (!pen && pdfPointers.size > 1)) return;
        if (pen) { inkNotePen(); inkTouchPan = null; }
        ensureInkCanvas(cv);
        inkActivePage = pageNum;
        inkPointerId = e.pointerId;
        inkPointerType = e.pointerType;
        inkStrokeRect = cv.getBoundingClientRect();
        // A second finger (pinch / palm) turns this into a zoom gesture: rollbackInkGesture() restores THIS page.
        inkGestureSnapshot = { page: inkPageKey(pageNum), owner, strokes: inkStrokes(pageNum).slice() };
        e.preventDefault();
        cv.setPointerCapture(e.pointerId);
        inkDrawing = true;
        inkErasing = state.inkErase || (pen && (e.buttons & 34) !== 0);   // 32 = eraser end, 2 = the stylus side button
        if (inkErasing) {
            inkEraseBefore = state.inkEraseWhole ? null : inkStrokes(pageNum).slice(); inkEraseChanged = false;
            inkEraseLast = null;
            inkEraseAlong(inkPoint(e, cv, inkStrokeRect), cv, pageNum);
            return;
        }
        const marker = !!state.inkMarker;
        const pt = inkPoint(e, cv, inkStrokeRect);
        const w = Number(inkWidth.value) * (marker ? INK_MARKER_SCALE : 1) / inkStrokeRect.width;
        inkCurrent = marker ? { c: state.inkMarkerColor, w, m: 1, p: [pt.slice(0, 2)] } : { c: state.inkColor, w, p: [pt] };   // field order = decodeInkPage
        inkStrokes(pageNum).push(inkCurrent);
        inkDrawnSegments = 0;
        if (marker) redrawInk(cv, pageNum); else inkDrawDot(cv.getContext('2d'), inkCurrent, cv.width, cv.height);
        getInkRedoStack(pageNum).length = 0;
    });
    cv.addEventListener('pointermove', (e) => {
        if (owner !== inkOwner || !state.inkMode) return;
        if (inkTouchPan && inkTouchPan.id === e.pointerId) {
            const dx = e.clientX - inkTouchPan.x, dy = e.clientY - inkTouchPan.y;
            inkTouchPan.x = e.clientX; inkTouchPan.y = e.clientY;
            if (inkOnText()) return;   // a text page does not scroll: the swipe turns it when the finger lifts
            if (inkPenBusy() || pdfPointers.size > 1 || pdfGesture?.multi) return;   // two fingers: js/pdf-zoom-pan.js zooms
            els.container.scrollLeft -= dx; els.container.scrollTop -= dy;
            return;
        }
        if (!inkDrawing || inkPointerId !== e.pointerId || (inkPointerType !== 'pen' && pdfPointers.size > 1)) return;
        const r = inkStrokeRect || cv.getBoundingClientRect();
        // Every point the device reported since the last event (a stylus gives 120–240 per second, events come per frame).
        const all = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
        for (const ev of all.length ? all : [e]) {
            const pt = inkPoint(ev, cv, r);
            if (inkErasing) { inkEraseAlong(pt, cv, pageNum); continue; }
            const last = inkCurrent.p[inkCurrent.p.length - 1];
            if (Math.hypot((pt[0] - last[0]) * r.width, (pt[1] - last[1]) * r.height) < 0.5) continue;   // < half a pixel apart
            inkCurrent.p.push(inkCurrent.m ? pt.slice(0, 2) : pt);
        }
        if (!inkPaintFrame) inkPaintFrame = requestAnimationFrame(paintInkStroke);
    });
    const finishStroke = (e) => {
        if (owner !== inkOwner) return;
        if (inkTouchPan && inkTouchPan.id === e.pointerId) {
            const pan = inkTouchPan; inkTouchPan = null;
            if (inkOnText() && e.type === 'pointerup' && !inkPenBusy() && typeof textInkSwipe === 'function') textInkSwipe(e.clientX - pan.x0, e.clientY - pan.y0);
            return;
        }
        if (e.pointerId !== inkPointerId || !inkDrawing) return;
        if (inkCurrent && inkCurrent.p.length > 0) {
            getInkHistory(pageNum).push({ type: 'draw', stroke: inkCurrent, owner });
            const hist = getInkHistory(pageNum);
            if (hist.length > 50) hist.shift();
        }
        if (inkErasing && inkEraseBefore && inkEraseChanged) {
            // The whole partial-eraser gesture is one step for Undo / Redo.
            inkPushHistory(pageNum, { type: 'replace', before: inkEraseBefore, after: inkStrokes(pageNum).slice(), owner });
            getInkRedoStack(pageNum).length = 0;
        }
        inkEraseBefore = null; inkEraseChanged = false;
        if (inkPointerType === 'pen') inkPenUpAt = performance.now();
        if (inkPaintFrame) { cancelAnimationFrame(inkPaintFrame); inkPaintFrame = 0; }
        inkDrawing = false; inkCurrent = null; inkErasing = false; inkStrokeRect = null;
        redrawInk(cv, pageNum); saveInk(pageNum); updateInkTools();
    };
    cv.addEventListener('contextmenu', e => { if (state.inkMode) e.preventDefault(); });   // the side button erases, no menu
    cv.addEventListener('pointerup', finishStroke);
    cv.addEventListener('pointercancel', finishStroke);
    cv.addEventListener('lostpointercapture', finishStroke);
}
function inkPushHistory(pageNum, op) {
    const hist = getInkHistory(pageNum);
    hist.push(op);
    if (hist.length > 50) hist.shift();
}
// ---- Partial eraser: removes only the part of a line under it ------------------------------------------------------
// The eraser is a circle (INK_ERASER_PX CSS pixels, plus half the line's width). Segments that pass under it are first
// filled in with points (a stroke drawn fast has points far apart), then the points under the circle are dropped and
// what is left falls apart into separate strokes of the same colour, width and pressure. A gesture is one Undo step
// ('replace': the page's strokes before and after). The whole-stroke eraser (inkEraseAt) is the second eraser mode.
// Розмір гумки — повзунок 🧽 на панелі (власник, 2026-12-03: «гумка не має регулювання радіусу стирання»), пам'ятається.
let INK_ERASER_PX = readStoredNumber('reader_ink_eraser_px', 10, 4, 40);
let inkEraseBefore = null, inkEraseChanged = false, inkEraseLast = null;
// The eraser works along its whole path: a fast rub reports points far apart and would jump over a line between them.
function inkEraseAlong(pt, cv, pageNum) {
    const r = inkStrokeRect || cv.getBoundingClientRect(), from = inkEraseLast || pt;
    const n = Math.ceil(Math.hypot((pt[0] - from[0]) * r.width, (pt[1] - from[1]) * r.height) / (INK_ERASER_PX / 2));
    if (inkEraseLast && !n) return;   // the eraser has not moved
    if (!inkEraseLast) inkEraseHit(pt, cv, pageNum);
    else for (let i = 1; i <= n; i++) inkEraseHit([from[0] + (pt[0] - from[0]) * i / n, from[1] + (pt[1] - from[1]) * i / n], cv, pageNum);
    inkEraseLast = pt;
}
function inkEraseHit(pt, cv, pageNum) {
    if (state.inkEraseWhole || !inkEraseBefore) { inkEraseAt(pt, cv, pageNum); return; }
    const r = inkStrokeRect || cv.getBoundingClientRect(), W = r.width, H = r.height;
    const px = q => [(q[0] - pt[0]) * W, (q[1] - pt[1]) * H];
    const dist = q => Math.hypot(...px(q));
    const segDist = (a, b) => {
        const [ax, ay] = px(a), [bx, by] = px(b), dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
        return Math.hypot(ax + t * dx, ay + t * dy);
    };
    const list = inkStrokes(pageNum), out = [];
    let changed = false;
    for (const st of list) {
        const R = INK_ERASER_PX + st.w * W / 2;
        const p = st.p;
        if (!p.some((q, i) => dist(q) < R || (i && segDist(p[i - 1], q) < R))) { out.push(st); continue; }
        const dense = [p[0]];
        for (let i = 1; i < p.length; i++) {
            const a = p[i - 1], b = p[i];
            const len = Math.hypot((b[0] - a[0]) * W, (b[1] - a[1]) * H);
            if (len > R / 3 && segDist(a, b) < R) {
                const n = Math.ceil(len / (R / 3));
                for (let j = 1; j < n; j++) {
                    const f = j / n, q = [inkQ(a[0] + (b[0] - a[0]) * f), inkQ(a[1] + (b[1] - a[1]) * f)];
                    if (typeof a[2] === 'number' && typeof b[2] === 'number') q.push(inkPressureQ(a[2] + (b[2] - a[2]) * f));
                    dense.push(q);
                }
            }
            dense.push(b);
        }
        const pieces = [];
        let run = [];
        for (const q of dense) {
            if (dist(q) < R) { if (run.length) pieces.push(run); run = []; }
            else run.push(q);
        }
        if (run.length) pieces.push(run);
        changed = true;
        for (const piece of pieces) if (piece.length > 1) out.push({ ...st, p: piece });   // a lone leftover point is dropped
    }
    if (!changed) return;
    state.ink[inkPageKey(pageNum)] = out;
    inkEraseChanged = true;
    if (!inkPaintFrame) inkPaintFrame = requestAnimationFrame(paintInkStroke);
}
// Гумка стирає штрих цілком — перевіряє відстань як до точок, так і до сегментів лінії
function inkEraseAt(pt, cv, pageNum) {
    const list = inkStrokes(pageNum);
    const R = INK_ERASER_PX / ((inkStrokeRect || cv.getBoundingClientRect()).width || 500);   // розмір гумки, у частках ширини сторінки
    for (let i = list.length - 1; i >= 0; i--) {
        const stroke = list[i];
        let erased = false;
        if (stroke.p.some(p => Math.abs(p[0] - pt[0]) < R && Math.abs(p[1] - pt[1]) < R)) erased = true;
        if (!erased && stroke.p.length > 1) {
            for (let j = 0; j < stroke.p.length - 1; j++) {
                if (distanceToSegment(pt, stroke.p[j], stroke.p[j + 1]) < R) { erased = true; break; }
            }
        }
        if (erased) {
            const erasedStroke = list.splice(i, 1)[0];
            redrawInk(cv, pageNum); saveInk(pageNum);
            getInkHistory(pageNum).push({ type: 'erase', stroke: erasedStroke, index: i, owner: inkOwner });
            const hist = getInkHistory(pageNum);
            if (hist.length > 50) hist.shift();
            getInkRedoStack(pageNum).length = 0;
            return;
        }
    }
}

document.getElementById('btn-ink').onclick = () => {
    if (!state.format || state.format === 'cbz') { showToast(t('inkNeedsBook')); return; }
    exitRegionMode();
    state.inkMode = true;
    document.body.classList.add('ink-mode', 'immersive-mode');
    if (inkOnText()) { if (typeof enterTextInk === 'function') enterTextInk(); }
    else document.querySelectorAll('.pdf-page-wrapper .ink-layer').forEach(cv => { ensureInkCanvas(cv); bindInkCanvas(cv, Number(cv.dataset.page)); });
    updateInkTools();
};
function updateInkTools() {
    document.getElementById('ink-pen').classList.toggle('active', !state.inkErase && !state.inkMarker);
    document.getElementById('ink-marker').classList.toggle('active', !state.inkErase && !!state.inkMarker);
    const eraser = document.getElementById('ink-erase');
    eraser.classList.toggle('active', !!state.inkErase);
    eraser.classList.toggle('whole', !!state.inkEraseWhole);
    eraser.title = t(state.inkEraseWhole ? 'inkEraseWhole' : 'inkErasePart');
    const finger = document.getElementById('ink-finger');
    finger.hidden = !inkPenSeen;
    finger.classList.toggle('active', inkFingerWrites);
    finger.setAttribute('aria-pressed', String(inkFingerWrites));
    document.getElementById('ink-prev').hidden = document.getElementById('ink-next').hidden = !inkOnText();
    const colour = state.inkMarker && !state.inkErase ? state.inkMarkerColor : state.inkColor;
    document.querySelectorAll('.ink-color').forEach(b => b.classList.toggle('active', b.dataset.c === colour));
    // Повзунок на панелі — товщина пера, а з гумкою — розмір гумки (кружок показує його).
    document.getElementById('ink-width-label').hidden = !!state.inkErase;
    document.getElementById('ink-eraser-label').hidden = !state.inkErase;
    document.getElementById('ink-undo').disabled = !getInkHistory(activeInkPage()).length;
    document.getElementById('ink-redo').disabled = !getInkRedoStack(activeInkPage()).length;
}
// Pen and marker each remember their own colour on this device.
state.inkColor = readStored('reader_ink_color') || state.inkColor;
state.inkMarkerColor = readStored('reader_ink_marker_color') || state.inkMarkerColor;
// Дотик до кнопки панелі діє, коли палець піднявся на ній, навіть якщо трохи ковзнув: Chrome сприймав ковзання як
// прокрутку й губив click — «перемикання між гумкою та олівцем іноді не спрацьовує» (власник, 2026-12-03; відтворено:
// палець зсунувся на 25 px — нічого). Панель має touch-action: none, тож дотик не стає прокруткою; click лишається для
// клавіатури, а після дотику не повторює дію.
function inkToolTap(el, fn) {
    let down = null, justTapped = false;
    let timer = 0;
    el.addEventListener('pointerdown', e => { down = e.pointerId; justTapped = false; clearTimeout(timer); });
    el.addEventListener('pointerup', e => {
        if (down !== e.pointerId) return;
        // click, що йде слідом за цим дотиком, не повторює дію; дотик, що ковзнув, click не дає — тоді лише 0.4 с
        down = null; justTapped = true; clearTimeout(timer); timer = setTimeout(() => { justTapped = false; }, 400);
        fn(e);
    });
    el.addEventListener('pointercancel', () => { down = null; });
    el.addEventListener('click', e => { if (justTapped) { justTapped = false; return; } fn(e); });
}
inkToolTap(document.getElementById('ink-pen'), () => { state.inkErase = false; state.inkMarker = false; updateInkTools(); });
inkToolTap(document.getElementById('ink-marker'), () => { state.inkErase = false; state.inkMarker = true; updateInkTools(); });
// 🧽 switches between the eraser and the pen (or marker) it replaced: a second tap goes back to writing (owner
// 2026-12-01: «немає перемикання між губкою та олівцем» — the second tap used to change the eraser kind instead).
// Holding 🧽 switches what it removes: only the part under it, or whole strokes.
const inkEraseBtn = document.getElementById('ink-erase');
let inkEraseHold = null;
function toggleInkEraseWhole() {
    state.inkEraseWhole = !state.inkEraseWhole;
    writeStored('reader_ink_erase_whole', state.inkEraseWhole ? '1' : '0');
    state.inkErase = true; updateInkTools();
    showToast(t(state.inkEraseWhole ? 'inkEraseWhole' : 'inkErasePart'));
}
// Утримання — 0.8 с: повільний дотик (0.55–0.8 с) раніше перемикав вид гумки замість повернення до олівця.
const INK_ERASE_HOLD_MS = 800;
let inkEraseHintShown = false;
inkEraseBtn.addEventListener('pointerdown', () => { clearTimeout(inkEraseHold); inkEraseHold = setTimeout(() => { inkEraseHold = 'done'; toggleInkEraseWhole(); }, INK_ERASE_HOLD_MS); });
inkEraseBtn.addEventListener('pointercancel', () => { if (inkEraseHold !== 'done') { clearTimeout(inkEraseHold); inkEraseHold = null; } });
inkEraseBtn.addEventListener('contextmenu', e => e.preventDefault());
inkToolTap(inkEraseBtn, () => {
    if (inkEraseHold === 'done') { inkEraseHold = null; return; }   // the hold already switched the kind
    clearTimeout(inkEraseHold); inkEraseHold = null;
    state.inkErase = !state.inkErase;
    // Підказка — лише вперше за сеанс: при кожному перемиканні вона на 3.5 с закривала повзунок розміру гумки.
    if (state.inkErase && !inkEraseHintShown) { inkEraseHintShown = true; showToast(t(state.inkEraseWhole ? 'inkEraseWhole' : 'inkErasePart')); }
    updateInkTools();
});
const inkEraserSize = document.getElementById('ink-eraser-size');
inkEraserSize.value = String(INK_ERASER_PX);
function updateInkEraserSize() {
    INK_ERASER_PX = Math.max(4, Math.min(40, Number(inkEraserSize.value) || 10));
    writeStored('reader_ink_eraser_px', String(INK_ERASER_PX));
    const dot = document.getElementById('ink-eraser-dot'), d = Math.min(36, INK_ERASER_PX * 2);   // кружок розміром із гумку
    dot.style.width = dot.style.height = d + 'px';
    dot.style.margin = (36 - d) / 2 + 'px';   // місце під кружок стале (36 px), тож панель не міняє ширини й повзунок не їде під пальцем
}
inkEraserSize.oninput = updateInkEraserSize; updateInkEraserSize();
state.inkEraseWhole = readStored('reader_ink_erase_whole') === '1';
document.getElementById('ink-finger').onclick = () => {
    inkFingerWrites = !inkFingerWrites; inkTouchPan = null;
    writeStored('reader_ink_finger', inkFingerWrites ? '1' : '0');
    updateInkTools();
};
document.querySelectorAll('.ink-color').forEach(b => {
    inkToolTap(b, () => {
        if (state.inkMarker) { state.inkMarkerColor = b.dataset.c; writeStored('reader_ink_marker_color', b.dataset.c); }
        else { state.inkColor = b.dataset.c; writeStored('reader_ink_color', b.dataset.c); }
        state.inkErase = false; updateInkTools();
    });
});
inkToolTap(document.getElementById('ink-undo'), () => {
    const pageNum = activeInkPage();
    const hist = getInkHistory(pageNum);
    if (hist.length === 0) return;
    const op = hist.pop();
    if (op.owner !== inkOwner || inkOwner !== state.bookKey) return; // never replay another book's op
    const list = inkStrokes(pageNum);

    if (op.type === 'draw') {
        // By identity, else by content (a pinch rollback restores a structuredClone of the page's strokes).
        // Not found: never splice(-1) — that would delete an unrelated stroke.
        let at = list.indexOf(op.stroke);
        if (at < 0) { const sig = JSON.stringify(op.stroke); at = list.findIndex(st => JSON.stringify(st) === sig); }
        if (at < 0) return;
        list.splice(at, 1);
        getInkRedoStack(pageNum).push({ type: 'draw', stroke: op.stroke, index: at, owner: inkOwner });
    } else if (op.type === 'erase') {
        list.splice(op.index, 0, op.stroke);
        getInkRedoStack(pageNum).push({ type: 'erase', stroke: op.stroke, index: op.index, owner: inkOwner });
    } else if (op.type === 'clear') {
        state.ink[inkPageKey(pageNum)] = op.strokes || [];
        getInkRedoStack(pageNum).push({ type: 'clear', strokes: op.strokes, owner: inkOwner });
    } else if (op.type === 'replace') {
        state.ink[inkPageKey(pageNum)] = op.before.slice();
        getInkRedoStack(pageNum).push({ type: 'replace', before: op.before, after: op.after, owner: inkOwner });
    }
    const redo = getInkRedoStack(pageNum);
    if (redo.length > 50) redo.shift();

    redrawInk(activeInkCanvas(), pageNum); saveInk(pageNum); updateInkTools();
});
// Redo (↷): the step Undo took back, done again; a new stroke or erase empties it.
inkToolTap(document.getElementById('ink-redo'), () => {
    const pageNum = activeInkPage();
    const redo = getInkRedoStack(pageNum);
    if (!redo.length) return;
    const op = redo.pop();
    if (op.owner !== inkOwner || inkOwner !== state.bookKey) return; // never replay another book's op
    const list = inkStrokes(pageNum), key = inkPageKey(pageNum);
    if (op.type === 'draw') {
        list.splice(Math.min(op.index ?? list.length, list.length), 0, op.stroke);
        inkPushHistory(pageNum, { type: 'draw', stroke: op.stroke, owner: inkOwner });
    } else if (op.type === 'erase') {
        const at = list.indexOf(op.stroke);
        if (at < 0) return;
        list.splice(at, 1);
        inkPushHistory(pageNum, { type: 'erase', stroke: op.stroke, index: at, owner: inkOwner });
    } else if (op.type === 'clear') {
        state.ink[key] = [];
        inkPushHistory(pageNum, { type: 'clear', strokes: op.strokes, owner: inkOwner });
    } else if (op.type === 'replace') {
        state.ink[key] = op.after.slice();
        inkPushHistory(pageNum, { type: 'replace', before: op.before, after: op.after, owner: inkOwner });
    }
    redrawInk(activeInkCanvas(), pageNum); saveInk(pageNum); updateInkTools();
});
document.getElementById('ink-clear').onclick = () => {
    if (!confirm(t('clearPageAsk'))) return;
    const pageNum = activeInkPage();
    const clearedStrokes = inkStrokes(pageNum);
    getInkHistory(pageNum).push({ type: 'clear', strokes: clearedStrokes.slice(), owner: inkOwner });
    const hist = getInkHistory(pageNum);
    if (hist.length > 50) hist.shift();
    state.ink[inkPageKey(pageNum)] = [];
    getInkRedoStack(pageNum).length = 0;
    redrawInk(activeInkCanvas(), pageNum); saveInk(pageNum); updateInkTools();
};
document.getElementById('ink-done').onclick = () => {
    state.inkMode = false;
    document.body.classList.remove('ink-mode');
};
