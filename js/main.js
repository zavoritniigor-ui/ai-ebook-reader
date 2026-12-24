// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* main.js — фінальне складання: усе, що лишилось після Кроків 1-17 і не належить
 * жодному окремому фіче-модулю. Загальні налаштування читалки (мова інтерфейсу/
 * тема/цільова мова перекладу/вибір голосу — відновлення збереженого стану й
 * onchange-обробники), перемикач режиму "Вивчення", кнопки Ask-панелі (мікрофон/
 * відправити), кросмодульний диспетчер завантаження файлу книги (визначає формат
 * за розширенням і викликає initEpub/initPdf/initTxt/initRichDoc з відповідного
 * модуля — саме ця функція названа в MODULARIZATION_PLAN.md як головна
 * відповідальність main.js), кнопки масштабу/навігації, і стартові виклики, що
 * мають виконатись ОСТАННІМИ (updateDictationUI/applyI18n — після того, як усі
 * функції з усіх інших модулів вже визначені).
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Завантажується
 * передостаннім, одразу після js/onboarding.js і перед js/pwa-lifecycle.js —
 * НАВМИСНО не раніше: applyI18n() усередині викликає updateAltVoicesBtn/
 * updateTtsButtons (js/tts.js), updateProgressText (js/navigation.js),
 * updateDictationUI (js/dictation.js) — усі як ТОП-РІВНЕВІ негайні виклики, тому
 * цей файл мусить завантажуватись після них усіх. Це та сама позиція, де раніше
 * фізично стояв бекстрап-блок у монолітному index.html — переміщення файлу
 * раніше відтворило б інцидент Кроків 1-3 (ReferenceError на щось із пізнішого
 * модуля).
 *
 * Решта коду тут — лише реєстрація onchange/onclick-обробників, а не негайні
 * виклики: порядок їхньої реєстрації відносно решти застосунку не впливає на
 * поведінку, бо document.body.inert (js/pwa-lifecycle.js) блокує будь-яку
 * взаємодію користувача, доки не завершиться завантаження геть усіх скриптів.
 */

const APP_SHARE_URL = 'https://ai-ebook-reader.uk';
const bookTitleBar = document.getElementById('book-title-bar');
function setBookTitle(fileName) {
    const title = String(fileName || '').replace(/\.(fb2\.zip|epub|pdf|txt|docx|fb2|html?|rtf|md|markdown|cbz)$/i, '').trim();
    if (!bookTitleBar) return;
    bookTitleBar.textContent = title;
    bookTitleBar.title = title;
    bookTitleBar.setAttribute('aria-label', title ? (t('bookTitleLabel') + ': ' + title) : '');
    bookTitleBar.hidden = !title;
}

function openAppShare() {
    const modal = document.getElementById('app-share-modal');
    if (!modal) return;
    modal.hidden = false;
    const status = document.getElementById('app-share-status');
    if (status) status.textContent = '';
    const closeBtn = document.getElementById('app-share-close');
    if (closeBtn) closeBtn.focus();
}

function closeAppShare() {
    const modal = document.getElementById('app-share-modal');
    if (modal) modal.hidden = true;
    const trigger = document.getElementById('btn-share-app');
    if (trigger && !trigger.hidden && typeof trigger.focus === 'function') {
        try { trigger.focus(); } catch {}
    }
}

const btnShareApp = document.getElementById('btn-share-app');
if (btnShareApp) btnShareApp.addEventListener('click', openAppShare);

const btnShareClose = document.getElementById('app-share-close');
if (btnShareClose) btnShareClose.addEventListener('click', closeAppShare);

const shareModal = document.getElementById('app-share-modal');
if (shareModal) {
    shareModal.addEventListener('click', e => {
        if (e.target && e.target.id === 'app-share-modal') closeAppShare();
    });
}

const btnShareCopy = document.getElementById('app-share-copy');
if (btnShareCopy) {
    btnShareCopy.addEventListener('click', async () => {
        const statusEl = document.getElementById('app-share-status');
        try {
            await navigator.clipboard.writeText(APP_SHARE_URL);
            if (statusEl) statusEl.textContent = t('shareAppCopied');
        } catch {
            const urlEl = document.getElementById('app-share-url');
            if (urlEl) {
                const range = document.createRange();
                range.selectNodeContents(urlEl);
                const sel = getSelection();
                if (sel) {
                    sel.removeAllRanges();
                    sel.addRange(range);
                }
            }
            if (statusEl) statusEl.textContent = t('shareAppCopied');
        }
    });
}

const btnShareNative = document.getElementById('app-share-native');
if (btnShareNative) {
    btnShareNative.addEventListener('click', async () => {
        if (!navigator.share) {
            const copyBtn = document.getElementById('app-share-copy');
            if (copyBtn) copyBtn.click();
            return;
        }
        try {
            await navigator.share({ title: 'AI Ebook Reader', text: t('shareAppTitle'), url: APP_SHARE_URL });
        } catch (e) {
            const statusEl = document.getElementById('app-share-status');
            if (e && e.name !== 'AbortError' && statusEl) {
                statusEl.textContent = e.message || t('shareAppTitle');
            }
        }
    });
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        const m = document.getElementById('app-share-modal');
        if (m && !m.hidden) closeAppShare();
    }
});

// Мова інтерфейсу: застосовуємо збережений вибір і перемальовуємо всі написи.
els.uiLang.value = state.uiLang;
els.uiLang.onchange = (e) => {
    state.uiLang = e.target.value;
    writeStored('reader_ui_lang', state.uiLang);
    document.documentElement.lang = state.uiLang;
    applyI18n();
    if (state.bookFileName) setBookTitle(state.bookOwnTitle || state.bookFileName);
};

// Тема оформлення й режим "Вивчення" — теж переживають перезапуск/повернення з
// фону, а не скидаються щоразу до світлої теми й вимкненого режиму.
(() => {
    applyThemeChoice(readStored('reader_theme'));
})();
if (state.translateMode) {
    setMenuSwitch(els.translateBtn, true);
    els.container.classList.add('mode-translate'); document.body.classList.add('mode-translate-on');
}

els.targetLang.value = state.targetLang;
els.targetLang.onchange = (e) => {
    state.targetLang = e.target.value;
    cancelAsyncTasks(); invalidateSelection();
    [els.askPanel, els.grammarPanel].forEach(panel => {
        if (panel.classList.contains('loading')) panel.querySelector('.panel-content').textContent = t('selectFirst');
        panel.classList.remove('loading');
    });
    els.grammarContent.querySelectorAll('.verb-focus').forEach(n => n.remove());
    writeStored('reader_target_lang', state.targetLang);
    // Кеш не скидаємо: ключі містять мову, тому переклади різними мовами не змішуються
    // і при поверненні до попередньої мови показуються миттєво.
    // Нова цільова мова — новий напрямок пари для локального перекладача; той самий
    // "розігрів" мовного пакета, що й у updateSourceLang() (js/lang-detect.js).
    warmLocalTranslator(pageLang(), state.targetLang);
};


// РЕЖИМ ВИВЧЕННЯ ТА ZERO-MEMORY
els.translateBtn.onclick = () => {
    state.translateMode = !state.translateMode;
    setMenuSwitch(els.translateBtn, state.translateMode);
    if (state.translateMode) { els.container.classList.add('mode-translate'); document.body.classList.add('mode-translate-on'); }
    else { els.container.classList.remove('mode-translate'); document.body.classList.remove('mode-translate-on'); }
    // Back to the page so the next tap can be a word -- a moment later, so the switch is seen to move first.
    setTimeout(() => document.body.classList.add('immersive-mode'), 350);
    writeStored('reader_translate_mode', state.translateMode ? '1' : '0');
};

// ========== ВИЗНАЧЕННЯ СЛОВА ПІД КУРСОРОМ/ТАПОМ (той самий спосіб, що й нативний
// подвійний клік у браузері та більшість читалок і словникових розширень) ==========
// Замість ручного підрахунку меж слова через regex (що ламається на дефісах, апострофах,
// не-латиниці тощо) використовуємо справжній Selection API: ставимо курсор у точку кліку,
// а тоді Selection.modify() розширює виділення до меж слова так само, як це робить сам
// браузер при подвійному кліку. Це коректно працює й у PDF-шарі тексту, до якого
// pdfjsLib.TextLayer застосовує CSS-трансформації (scaleX/rotate) — бо Selection API
// завжди звіряється з реально відмальованою геометрією, а не з "плоскою" розкладкою.

els.micBtn.onclick = toggleDictation;
// Send while dictating: finish recognition first -- the last spoken words are still interim and would be dropped
// (audit A11) -- then send exactly what is in the field. Without dictation, or without AI, Send is unchanged.
function sendAskFromField() {
    const q = els.askInput.value.trim();
    if (askAttachment) { sendAskAttachment(q); return; }
    if (!q) return;
    if (!aiCanAnswer()) { showToast(t('needKey')); els.askInput.focus(); return; }
    stopDictation();
    els.askInput.value = "";
    // One-shot: a context set by an earlier explicit selection (ttAskBtn/btn-explain/btn-lang-level)
    // is used for THIS question only, then cleared -- an unrelated LATER question must never inherit
    // a stale passage (startAiTask itself no longer re-remembers it; see the note there).
    const context = state.lastAskContext;
    state.lastAskContext = '';
    startAiTask(context, 'ask', q);
}
els.askSendBtn.onclick = () => {
    if (dictationBusy() && aiAvailable() && !(askAttachment && askAttachment.sending)) { finishDictationThen(sendAskFromField); return; }
    sendAskFromField();
};
els.askInput.addEventListener('keypress', (e) => { if(e.key === 'Enter') els.askSendBtn.click(); });

// ПАРСЕРИ ФОРМАТІВ
// Reflowable formats still use bounded whole-file parsers/ZIP validation.
// PDFs use disk-backed byte ranges (pdf-render.js), so they have no 300 MiB cap.
const MAX_BOOK_FILE_BYTES = 300 * 1024 * 1024;
// Єдина точка входу "відкрити книгу файлом" — скид усього стану читання й
// диспетчер форматів за розширенням, окремо від самого обробника <input
// type=file> нижче.
async function openBookFile(file) {
    if (!file) return;
    const isDemo = !!file.__readerDemo;
    for (const listener of BOOK_OPENING) listener(file);   // e.g. js/demo-textbook.js ends a running tour
    state.demoMode = isDemo;
    stopDictation(); stopOnboarding();
    if (file.size > MAX_BOOK_FILE_BYTES && !/\.pdf$/i.test(file.name || '')) { showReaderError(new Error(t('fileTooLarge'))); return; }
    let bundleError = null;   // розпакування архіву не вдалося: помилку покаже звичайний шлях нижче, після скидання стану читання
    if (!isDemo) {
        try {
            const inner = await resolveBookBundle(file);
            if (inner === false) return;
            if (inner && inner.saveAll) { for (const saver of BOOK_BUNDLE_SAVERS) await saver(inner.folder, inner.files, inner.titles); return; }
            if (inner) file = inner;
        } catch (err) { bundleError = err; }
    }
    const epoch = ++readerEpoch.book; ++readerEpoch.render;
    clearTimeout(wheelZoomTimer); clearTimeout(resizeTimer);
    clearLongPress(); clearTimeout(touchSelTimer);
    dragSel = null; state.dragRange = null; state.touchSelecting = false;
    isPanning = false; inkDrawing = false; inkCurrent = null; regionStart = null;
    cancelPdfInteraction(); closeCropPreview(); pdfTasks.text?.cancel(); pdfTasks.text = null; state.pdfZoom = 1;
    // Every opening fits the screen (owner, 2026-12-20): the chosen fit, never the last book's pinch zoom.
    if (!file.__readerDemo) { state.pdfFit = pdfFitChoice(); state.pdfScale = 1; const fitSel = document.getElementById('pdf-fit'); if (fitSel) fitSel.value = state.pdfFit; }
    cancelAsyncTasks(); invalidateSelection();
    stopGlobalTTS(); stopTooltipSpeech();
    cancelPdfRender();
    pdfTasks.render?.cancel(); pdfTasks.render = null;
    if (pdfTasks.loading) { pdfTasks.loading.destroy().catch(() => {}); pdfTasks.loading = null; }
    else if (state.pdfDoc) state.pdfDoc.loadingTask.destroy().catch(() => {});
    // Continuous PDF viewer: stop the previous document's observers before
    // its wrapper elements are wiped below — an IntersectionObserver whose
    // targets are already removed from the DOM is harmless, but disconnecting
    // explicitly avoids a stray callback referencing the old page count.
    pdfContinuousReady = false;
    pdfPageObserver?.disconnect(); pdfPageObserver = null;
    pdfThumbObserver?.disconnect(); pdfThumbObserver = null;
    document.getElementById('pdf-thumb-list').replaceChildren();
    document.getElementById('pdf-outline-list').replaceChildren();
    setPdfSidebarMode('thumbnails');
    state.pdfDoc = null; state.pdfOutline = null; state.epubZip = null; state.spine = []; state.txtLines = [];
    if (typeof resetPdfPageLabels === 'function') resetPdfPageLabels();
    state.bookTextOffset = null; state.blockWeights = null;
    state.bookLangMeta = ''; state.bookLangAuto = ''; state.sourceLang = null;
    state.totalPages = 0; state.pageInChapter = 0; state.totalPagesInChapter = 1;
    state.currentIndex = 0; state.lastAskContext = ''; state.lastGrammarSentence = ''; state.lastAskParagraph = ''; state.lastGrammarSourceText = null;
    state.inkMode = false; setPageArrows(false);
    document.body.classList.remove('ink-mode', 'region-mode', 'pdf-pannable', 'pdf-dragging');
    els.askPanel.classList.remove('loading', 'ready'); els.grammarPanel.classList.remove('loading', 'ready');
    showPanelEmpty(els.askContent, 'askHint', 'sparkle'); showPanelEmpty(els.grammarContent, 'grammarHint', 'grammar');
    setPanelSubtitle('ask-subtitle', ''); setPanelSubtitle('grammar-subtitle', '');
    document.getElementById('grammar-controls-bar').replaceChildren();
    if (typeof resetGrammarState === 'function') resetGrammarState(); // no stale analysis/cache across books (section 18)
    els.toc.replaceChildren(); state.epubToc = null;   // зміст попередньої книги (js/formats.js readEpubToc)
    els.pages.innerHTML = `<div style="text-align:center;">${t('loading')}</div>`;
    document.body.classList.add('immersive-mode');   // the menu (a drawer over the page) gives way to the book on every screen
    state.bookKey = bookKeyFor(file);
    state.bookFileName = file.name || ''; state.bookOwnTitle = '';
    setBookTitle(state.bookFileName);
    state.oldBookKey = oldBookKeyFor(file);
    if (typeof onBookAudioBookChanged === 'function') onBookAudioBookChanged();
    if (typeof applySyncedBook === 'function') applySyncedBook(state.bookKey);   // місце/нотатки з іншого пристрою (js/sync.js)
    state.bookLangManual = normalizeBookLang(readStored(BOOK_LANG_STORE + state.bookKey));
    syncBookLangSelect();
    loadLearningStatsForBook();
    state.docChapters = null;
    loadInk();
    const ext = /\.fb2\.zip$/i.test(file.name) ? 'fb2.zip' : file.name.split('.').pop().toLowerCase();
    state.bookOpening = true;   // saveBookmark мовчить, доки місце читання не відновлено (js/navigation.js)
    try {
        if (bundleError) throw bundleError;
        if (ext === 'epub') { state.format = 'epub'; document.body.classList.remove('pdf-mode'); await initEpub(file, epoch); }
        else if (ext === 'pdf') { state.format = 'pdf'; document.body.classList.add('pdf-mode'); await initPdf(file, epoch); }
        else if (ext === 'txt') { state.format = 'txt'; document.body.classList.remove('pdf-mode'); await initTxt(file, epoch); }
        else if (ext === 'cbz') { state.format = 'cbz'; document.body.classList.remove('pdf-mode'); await initCbz(file, epoch); }
        // Формати, що зводяться до готового HTML: Word, FictionBook, веб-сторінка, RTF.
        else if (['docx', 'fb2', 'fb2.zip', 'md', 'markdown', 'html', 'htm', 'rtf'].includes(ext)) {
            state.format = 'txt'; document.body.classList.remove('pdf-mode');
            await initRichDoc(file, ext, epoch);
        }
        else throw new Error(t('unsupportedFormat'));
        if (epoch === readerEpoch.book) { state.bookOpening = false; saveBookmark(); }
        const ownTitle = await readBookOwnTitle(file, ext);
        if (ownTitle && epoch === readerEpoch.book) { state.bookOwnTitle = ownTitle; setBookTitle(ownTitle); }
        if (epoch === readerEpoch.book) {
            setPageArrows(true);
            if (file.__bundleAudio && file.__bundleAudio.length && typeof importBookAudio === 'function') importBookAudio(file.__bundleAudio);   // аудіо з архіву
            for (const listener of BOOK_OPENED) { if (epoch !== readerEpoch.book) break; listener(file); }   // «Мої книги», the book's narration
        }
    } catch (err) {
        if (epoch !== readerEpoch.book) return;
        state.bookOpening = false;
        state.format = null; state.totalPages = 0; els.toc.replaceChildren();
        setPageArrows(false);
        showReaderError(err);
    }
}
// Стрілки ‹ › у нижніх кутах (index.html .page-arrow): є лише з відкритою книгою; видно — коли сховано смугу «◀ сторінка ▶».
function setPageArrows(on) { document.getElementById('page-arrows').hidden = !on; }
document.getElementById('page-arrow-prev').onclick = (e) => { e.stopPropagation(); goPrev(); };
document.getElementById('page-arrow-next').onclick = (e) => { e.stopPropagation(); goNext(); };
// 🤖 і ✨ у нижньому ряду: та сама дія й той самий колір стану (loading/ready), що в бічних язичків панелей.
for (const [id, panel, tab] of [['row-ask', els.askPanel, els.askTab], ['row-grammar', els.grammarPanel, els.grammarTab]]) {
    const button = document.getElementById(id);
    button.onclick = (e) => { e.stopPropagation(); tab.click(); };
    const sync = () => { button.classList.toggle('loading', panel.classList.contains('loading')); button.classList.toggle('ready', panel.classList.contains('ready')); };
    new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ['class'] });
    sync();
}
els.upload.addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    e.target.value = ''; // Permit retrying the same file after an error.
    await openBookFile(file);
});

// Text formats: A-/A+ step the reader font within READER_FONT_MIN..READER_FONT_MAX (js/core.js) and are disabled at
// the limit. In PDF mode the same buttons zoom the page (setPdfScale has its own range), so they stay enabled there;
// the body's pdf-mode class switches with the format, so the observer below keeps the disabled state right.
const zoomInBtn = document.getElementById('zoom-in'), zoomOutBtn = document.getElementById('zoom-out');
function updateFontSizeControls() {
    const text = !document.body.classList.contains('pdf-mode');
    zoomInBtn.disabled = text && state.fontSize >= READER_FONT_MAX;
    zoomOutBtn.disabled = text && state.fontSize <= READER_FONT_MIN;
}
function setReaderFontSize(size) {
    const next = clampReaderFontSize(size);
    if (next !== state.fontSize) {
        state.fontSize = next;
        writeStored('reader_font_size', state.fontSize);
        els.pages.style.fontSize = `${state.fontSize}px`;
        repaginateBook();
    }
    updateFontSizeControls();
    syncZoomPill();
}
zoomInBtn.onclick = () => { if (state.format === 'pdf') setPdfScale(pdfBaseScale()*state.pdfZoom * 1.25); else setReaderFontSize(state.fontSize + READER_FONT_STEP); };
zoomOutBtn.onclick = () => { if (state.format === 'pdf') setPdfScale(pdfBaseScale()*state.pdfZoom / 1.25); else setReaderFontSize(state.fontSize - READER_FONT_STEP); };
// «− 70% +» in the corner of a computer's screen (index.html #zoom-pill): the same two buttons as the «Aa» sheet, always at hand.
function syncZoomPill() {
    const pill = document.getElementById('zoom-pill'), pdf = state.format === 'pdf';
    pill.hidden = !state.format || state.format === 'cbz';
    if (pill.hidden) return;
    document.getElementById('zp-value').textContent = pdf ? Math.round(pdfBaseScale() * state.pdfZoom * 100) + '%' : 'Aa ' + state.fontSize;
    document.getElementById('zp-in').disabled = !pdf && zoomInBtn.disabled;
    document.getElementById('zp-out').disabled = !pdf && zoomOutBtn.disabled;
}
document.getElementById('zp-in').addEventListener('click', () => zoomInBtn.click());
document.getElementById('zp-out').addEventListener('click', () => zoomOutBtn.click());
document.getElementById('zp-value').addEventListener('click', () => {
    if (state.format !== 'pdf') { setReaderFontSize(18); return; }
    const fit = document.getElementById('pdf-fit'); fit.value = 'auto'; fit.dispatchEvent(new Event('change', { bubbles: true }));
});
document.addEventListener('reader-zoom', syncZoomPill);
addEventListener('resize', () => setTimeout(syncZoomPill, 300));
onBookOpened(syncZoomPill);
new MutationObserver(updateFontSizeControls).observe(document.body, { attributes: true, attributeFilter: ['class'] });
updateFontSizeControls();
// The menu's own «Тема» row (Settings → Застосунок) drives the same #theme-select, so the theme is saved and synced one way;
// applyThemeChoice (js/core-state.js) keeps both lists on the choice, however it was made (the «Aa» sheet, sync from another device).
(() => {
    const menuTheme = document.getElementById('menu-theme');
    if (!menuTheme) return;
    menuTheme.addEventListener('change', () => {
        const select = document.getElementById('theme-select');
        select.value = menuTheme.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    });
})();
document.getElementById('theme-select').onchange = (e) => {
    applyThemeChoice(e.target.value);
    writeStored('reader_theme', themeChoice);
};

// ВИГЛЯД ТЕКСТУ КНИГИ: шрифт, міжрядковий інтервал, поля, вирівнювання (списки) і переноси слів (перемикач). Значення —
// назви варіантів із TEXT_LAYOUT (js/core.js), а не готовий CSS. Кожна зміна переразбиває книгу тим самим шляхом, що й
// A−/A+: repaginateBook() тримає читача на тому ж місці тексту за символьним відступом, бо нова верстка дає інші сторінки.
// Рядки меню приховані в режимі PDF (у нього власна фіксована верстка), але синхронізація з іншого пристрою може прийти
// при відкритому PDF — тому переразбиття лише для тексту, що переливається.
const TEXT_LAYOUT_CONTROLS = { font: 'text-font', line: 'text-line', margin: 'text-margin', align: 'text-align' };
function syncTextLayoutControls() {
    for (const [name, id] of Object.entries(TEXT_LAYOUT_CONTROLS)) {
        const select = document.getElementById(id);
        if (select) select.value = textLayoutChoice(name);
    }
    const hyph = document.getElementById('btn-hyphens');
    if (hyph) hyph.setAttribute('aria-checked', String(textLayoutChoice('hyphens') === 'auto'));
}
function setTextLayout(name, value) {
    if (!Object.prototype.hasOwnProperty.call(TEXT_LAYOUT[name].values, value) || value === textLayoutChoice(name)) { syncTextLayoutControls(); return; }
    writeStored(TEXT_LAYOUT[name].key, value);
    applyTextLayout();
    syncTextLayoutControls();
    if (state.format && state.format !== 'pdf') repaginateBook();
}
for (const [name, id] of Object.entries(TEXT_LAYOUT_CONTROLS)) {
    const select = document.getElementById(id);
    if (select) select.onchange = (e) => setTextLayout(name, e.target.value);
}
// Контраст сторінки PDF (js/pdf-contrast.js). Зміна не перемальовує сторінки: фільтр перераховується
// на вже готових полотнах, тому вибір видно одразу навіть на великій книзі.
const pdfContrastSelect = document.getElementById('pdf-contrast');
if (pdfContrastSelect) {
    pdfContrastSelect.value = pdfContrastChoice();
    pdfContrastSelect.onchange = (e) => {
        const value = PDF_CONTRAST_MODES.includes(e.target.value) ? e.target.value : 'auto';
        writeStored(PDF_CONTRAST_KEY, value);
        pdfContrastSelect.value = value;
        pdfContrastRefreshRendered();
    };
}
const hyphensBtn = document.getElementById('btn-hyphens');
if (hyphensBtn) hyphensBtn.onclick = () => setTextLayout('hyphens', textLayoutChoice('hyphens') === 'auto' ? 'manual' : 'auto');
syncTextLayoutControls();


document.getElementById('prev-btn').onclick = goPrev; document.getElementById('next-btn').onclick = goNext;

updateDictationUI();

// Застосовуємо мову інтерфейсу на старті — уже після того, як усі функції визначені.
document.documentElement.lang = state.uiLang;
applyI18n();

// Обробники кнопок, що раніше стояли атрибутами onclick/onsubmit в index.html: CSP забороняє вбудовані скрипти
// ('unsafe-inline'), тож навіть помилка в очищенні HTML не дасть виконати чужий onclick. Функції шукаються в момент
// натискання. «Оновити» й «Вийти» підключає js/pwa-lifecycle.js, де ці дії живуть.
document.getElementById('btn-ai-key').addEventListener('click', () => openKeySettings());
document.querySelectorAll('[data-close-panel]').forEach(btn => btn.addEventListener('click', () => document.getElementById(btn.dataset.closePanel).classList.remove('expanded')));
document.getElementById('ask-chat-form').addEventListener('submit', e => { e.preventDefault(); els.askSendBtn.click(); });
document.getElementById('settings-modal').addEventListener('click', e => { if (e.target === e.currentTarget) closeKeySettings(); });
document.querySelectorAll('[data-close-settings]').forEach(btn => btn.addEventListener('click', () => closeKeySettings()));
document.getElementById('api-keys-form').addEventListener('submit', e => { e.preventDefault(); saveApiKey(); });
document.getElementById('btn-use-site-key').addEventListener('click', () => useSiteAiKey());
