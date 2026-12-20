// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* pdf-ocr-save.js — «Зберегти PDF з текстом» (власник, 2026-12-20: «Так, готуй»; «Чи не зменшиться якість сканування?»).
 *
 * Скан без текстового шару читалка розпізнає сама (js/pdf-ocr.js), але текст живе лише в її пам'яті на пристрої: переслати
 * книгу з текстом чи відкрити її в іншій програмі не можна. Ця кнопка (меню → «Книга», видно лише на скані) розпізнає
 * всі сторінки по черзі — уже розпізнані бере з пам'яті, сторінки з власним текстом пропускає — показує «сторінка n з N»
 * і «Скасувати», а потім збирає КОПІЮ того самого PDF з невидимим текстом поверх кожної сторінки.
 *
 * Якість не змінюється: копію редагує pdf-lib (vendor/pdf-lib-1.17.1.min.js, MIT, завантажується лише тут) — усі об'єкти
 * оригіналу, зокрема зображення сторінок, переписуються як є, байт у байт, нічого не перемальовується й не стискається
 * наново. До кожної сторінки додається один стиснутий потік невидимого тексту (режим 3) зі шрифтом GlyphLessFont —
 * так само, як сканер кладе текст у свої PDF (js/scanner.js scanBuildPdf), тож PDF.js і інші читалки дістають з нього
 * текст. Оригінальний файл не змінюється. Кирилиці рушій не читає. Поки йде розпізнавання, екран не гасне (Wake Lock),
 * фонова черга js/pdf-ocr.js стоїть (pdfOcr.exporting). Захищений паролем PDF не зберігається (pdf-lib не вміє
 * шифрувати наново). window.__pdfOcrSave — для тестів. */
Object.assign(I18N, {
    mPdfSaveText: { uk: 'Зберегти PDF з текстом', en: 'Save PDF with text', fr: 'Enregistrer le PDF avec le texte', ru: 'Сохранить PDF с текстом',
        zh: '保存带文字的 PDF', ko: '텍스트가 있는 PDF 저장', hi: 'पाठ सहित PDF सहेजें', ga: 'Sábháil an PDF le téacs', es: 'Guardar PDF con texto', ar: 'حفظ PDF مع النص' },
    mPdfSaveTextDesc: { uk: 'Розпізнати всі сторінки скану й зберегти копію, яку можна переслати', en: 'Recognise every page of the scan and save a copy you can share',
        fr: 'Reconnaître toutes les pages du scan et enregistrer une copie à partager', ru: 'Распознать все страницы скана и сохранить копию, которую можно переслать',
        zh: '识别扫描件的所有页面并保存可分享的副本', ko: '스캔의 모든 페이지를 인식하고 공유할 수 있는 사본 저장', hi: 'स्कैन के सभी पृष्ठ पहचानें और साझा करने योग्य प्रति सहेजें',
        ga: 'Aithin gach leathanach den scan agus sábháil cóip is féidir a roinnt', es: 'Reconocer todas las páginas del escaneo y guardar una copia para compartir',
        ar: 'التعرّف على كل صفحات المسح وحفظ نسخة يمكن مشاركتها' },
    pdfSaveNote: { uk: 'Сторінки лишаються такими самими, як в оригіналі: додається лише невидимий текст. Поки йде розпізнавання, тримайте застосунок відкритим.',
        en: 'The pages stay exactly as in the original: only invisible text is added. Keep the app open while recognition runs.',
        fr: 'Les pages restent identiques à l’original : seul un texte invisible est ajouté. Gardez l’application ouverte pendant la reconnaissance.',
        ru: 'Страницы остаются такими же, как в оригинале: добавляется только невидимый текст. Пока идёт распознавание, держите приложение открытым.',
        zh: '页面与原件完全相同：只添加不可见的文字。识别期间请保持应用打开。', ko: '페이지는 원본과 똑같이 유지되고 보이지 않는 텍스트만 추가됩니다. 인식하는 동안 앱을 열어 두세요.',
        hi: 'पृष्ठ बिल्कुल मूल जैसे रहते हैं: केवल अदृश्य पाठ जोड़ा जाता है। पहचान चलने तक ऐप खुला रखें।',
        ga: 'Fanann na leathanaigh díreach mar atá san bhunleagan: ní chuirtear leis ach téacs dofheicthe. Coinnigh an aip oscailte le linn na haitheantais.',
        es: 'Las páginas quedan igual que en el original: solo se añade texto invisible. Mantén la aplicación abierta mientras se reconoce.',
        ar: 'تبقى الصفحات كما في الأصل تمامًا: يُضاف نص غير مرئي فقط. أبقِ التطبيق مفتوحًا أثناء التعرّف.' },
    pdfSaveProgress: { uk: 'Розпізнаю сторінку {n} з {total}…', en: 'Recognising page {n} of {total}…', fr: 'Reconnaissance de la page {n} sur {total}…',
        ru: 'Распознаю страницу {n} из {total}…', zh: '正在识别第 {n} 页，共 {total} 页…', ko: '{total}쪽 중 {n}쪽 인식 중…', hi: '{total} में से पृष्ठ {n} पहचाना जा रहा है…',
        ga: 'Leathanach {n} as {total} á aithint…', es: 'Reconociendo la página {n} de {total}…', ar: 'جارٍ التعرّف على الصفحة {n} من {total}…' },
    pdfSaveBuilding: { uk: 'Збираю PDF…', en: 'Building the PDF…', fr: 'Création du PDF…', ru: 'Собираю PDF…', zh: '正在生成 PDF…', ko: 'PDF 만드는 중…',
        hi: 'PDF बनाया जा रहा है…', ga: 'An PDF á thógáil…', es: 'Creando el PDF…', ar: 'جارٍ إنشاء ملف PDF…' },
    pdfSaveReady: { uk: 'Готово: {name} · {size}', en: 'Ready: {name} · {size}', fr: 'Prêt : {name} · {size}', ru: 'Готово: {name} · {size}', zh: '完成：{name} · {size}',
        ko: '완료: {name} · {size}', hi: 'तैयार: {name} · {size}', ga: 'Réidh: {name} · {size}', es: 'Listo: {name} · {size}', ar: 'جاهز: {name} · {size}' },
    pdfSaveMissed: { uk: 'Без тексту лишилися сторінки: {pages}', en: 'Pages left without text: {pages}', fr: 'Pages restées sans texte : {pages}',
        ru: 'Без текста остались страницы: {pages}', zh: '未能添加文字的页面：{pages}', ko: '텍스트 없이 남은 페이지: {pages}', hi: 'बिना पाठ के रह गए पृष्ठ: {pages}',
        ga: 'Leathanaigh fágtha gan téacs: {pages}', es: 'Páginas que quedaron sin texto: {pages}', ar: 'صفحات بقيت دون نص: {pages}' },
    pdfSaveFile: { uk: 'Зберегти файл', en: 'Save the file', fr: 'Enregistrer le fichier', ru: 'Сохранить файл', zh: '保存文件', ko: '파일 저장', hi: 'फ़ाइल सहेजें',
        ga: 'Sábháil an comhad', es: 'Guardar el archivo', ar: 'حفظ الملف' },
    pdfSaveShare: { uk: 'Поділитися', en: 'Share', fr: 'Partager', ru: 'Поделиться', zh: '分享', ko: '공유', hi: 'साझा करें', ga: 'Roinn', es: 'Compartir', ar: 'مشاركة' },
    pdfSaveSaved: { uk: 'Збережено.', en: 'Saved.', fr: 'Enregistré.', ru: 'Сохранено.', zh: '已保存。', ko: '저장했습니다.', hi: 'सहेजा गया।', ga: 'Sábháilte.', es: 'Guardado.', ar: 'تم الحفظ.' },
    pdfSaveCancelled: { uk: 'Скасовано. Уже розпізнані сторінки збережено на пристрої.', en: 'Cancelled. The pages already recognised are kept on the device.',
        fr: 'Annulé. Les pages déjà reconnues restent sur l’appareil.', ru: 'Отменено. Уже распознанные страницы сохранены на устройстве.',
        zh: '已取消。已识别的页面保存在设备上。', ko: '취소했습니다. 이미 인식한 페이지는 기기에 남아 있습니다.', hi: 'रद्द किया गया। पहचाने जा चुके पृष्ठ डिवाइस पर रखे गए हैं।',
        ga: 'Cealaithe. Coinnítear ar an ngléas na leathanaigh atá aitheanta cheana.', es: 'Cancelado. Las páginas ya reconocidas se guardan en el dispositivo.',
        ar: 'أُلغي. الصفحات التي تم التعرّف عليها محفوظة على الجهاز.' },
    pdfSaveEncrypted: { uk: 'Цей PDF захищений паролем, тому копію з текстом зберегти не можна.', en: 'This PDF is password-protected, so a copy with text cannot be saved.',
        fr: 'Ce PDF est protégé par un mot de passe : impossible d’enregistrer une copie avec le texte.', ru: 'Этот PDF защищён паролем, поэтому копию с текстом сохранить нельзя.',
        zh: '此 PDF 受密码保护，无法保存带文字的副本。', ko: '이 PDF는 암호로 보호되어 있어 텍스트가 있는 사본을 저장할 수 없습니다.', hi: 'यह PDF पासवर्ड से सुरक्षित है, इसलिए पाठ सहित प्रति नहीं सहेजी जा सकती।',
        ga: 'Tá an PDF seo cosanta le pasfhocal, mar sin ní féidir cóip le téacs a shábháil.', es: 'Este PDF está protegido con contraseña, así que no se puede guardar una copia con texto.',
        ar: 'ملف PDF هذا محمي بكلمة مرور، لذا لا يمكن حفظ نسخة مع النص.' },
    pdfSaveFailed: { uk: 'Не вдалося зібрати PDF. Спробуйте ще раз.', en: 'The PDF could not be built. Please try again.', fr: 'Impossible de créer le PDF. Réessayez.',
        ru: 'Не удалось собрать PDF. Попробуйте ещё раз.', zh: '无法生成 PDF，请重试。', ko: 'PDF를 만들 수 없습니다. 다시 시도하세요.', hi: 'PDF नहीं बन सका। फिर से कोशिश करें।',
        ga: 'Níorbh fhéidir an PDF a thógáil. Bain triail eile as.', es: 'No se pudo crear el PDF. Inténtalo de nuevo.', ar: 'تعذّر إنشاء ملف PDF. حاول مرة أخرى.' }
});

const PDF_SAVE_LIB = 'vendor/pdf-lib-1.17.1.min.js';
const PDF_SAVE_FONT = 'ReaderOcr';
const pdfSave = { running: false, cancel: null, file: null, missed: [], wake: null };

let pdfSaveLibPromise = null;
function pdfSaveLoadLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (!pdfSaveLibPromise) pdfSaveLibPromise = new Promise((resolve, reject) => {
        const el = document.createElement('script'); el.src = PDF_SAVE_LIB;
        el.onload = () => window.PDFLib ? resolve(window.PDFLib) : reject(new Error('pdf-lib'));
        el.onerror = () => { pdfSaveLibPromise = null; el.remove(); reject(new Error('pdf-lib script')); };
        document.head.append(el);
    });
    return pdfSaveLibPromise;
}

// ---------- текст сторінок ----------
// Слова кожної сторінки: з пам'яті чи з пристрою, а нерозпізнану — рушієм. Сторінка з власним текстом — null (нічого не додаємо).
async function pdfSaveWordsOf(doc, n, cancel) {
    if (pdfOcr.mem.has(n)) return pdfOcr.mem.get(n);
    const page = await doc.getPage(n);
    let own = false;
    try { own = !pdfOcrPageLacksText((await page.getTextContent()).items); }
    finally { if (typeof pdfLoadedPages === 'undefined' || !pdfLoadedPages.has(n)) { try { page.cleanup(); } catch (e) { /* busy */ } } }
    if (own) return null;
    let words = null;
    try { words = await pdfOcrLoad(pdfOcr.book, n); } catch (e) { words = null; }
    if (words) { pdfOcr.mem.set(n, words); return words; }
    for (let attempt = 1; ; attempt++) {
        if (cancel.stopped) return null;
        try {
            const started = performance.now();
            words = await pdfOcrRecognise(doc, n);
            pdfOcrTrace('save: page ' + n + ': ' + words.length + ' words, ' + Math.round(performance.now() - started) + ' ms');
            if (pdfOcrCurrent(doc)) pdfOcrKeep(doc, n, words);
            return words;
        } catch (e) {
            const msg = e && e.message || String(e);
            pdfOcrTrace('save: page ' + n + ' failed: ' + msg);
            if (attempt >= 2) throw e;
            pdfOcrReleaseEngine();   // зупинений сканером, застряглий чи прибитий телефоном рушій — ще раз із новим
        }
    }
}
// Невидимий текст однієї сторінки — оператори PDF у тих самих точках, що й текстовий шар читалки (js/pdf-ocr.js).
function pdfSaveContent(words) {
    const f = v => (Math.round(v * 1000) / 1000).toString(), hex = text => {
        let h = '';
        for (const ch of text) { const c = ch.codePointAt(0); if (c <= 0xffff && (c < 0xd800 || c > 0xdfff)) h += c.toString(16).padStart(4, '0'); }
        return h;
    };
    let out = 'BT 3 Tr';
    for (const [str, a, b, c, d, e, g, width] of words) {
        const code = hex(str), fs = Math.hypot(c, d); if (!code || !(fs > 0)) continue;
        const natural = code.length / 4 * 0.5 * fs, tz = Math.max(1, 100 * width / natural);
        out += `\n/${PDF_SAVE_FONT} 1 Tf ${f(tz)} Tz ${f(a)} ${f(b)} ${f(c)} ${f(d)} ${f(e)} ${f(g)} Tm <${code}> Tj`;
    }
    return out + '\nET';
}
// Невидимий шрифт: Type0 / Identity-H, код символу = його UTF-16, ToUnicode повертає ті самі коди (як js/scanner.js scanBuildPdf).
function pdfSaveFont(lib, ctx) {
    const { PDFName, PDFString, PDFNumber } = lib;
    const ranges = [];
    for (let hi = 0; hi < 256; hi++) { if (hi >= 0xd8 && hi <= 0xdf) continue; const h = hi.toString(16).padStart(2, '0').toUpperCase(); ranges.push(`<${h}00> <${h}FF> <${h}00>`); }
    let bf = '';
    for (let i = 0; i < ranges.length; i += 100) { const chunk = ranges.slice(i, i + 100); bf += `${chunk.length} beginbfrange\n${chunk.join('\n')}\nendbfrange\n`; }
    const cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n'
        + '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' + bf
        + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
    const toUnicode = ctx.register(ctx.flateStream(cmap));
    const descriptor = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'GlyphLessFont', Flags: 5, FontBBox: [0, -200, 500, 800], ItalicAngle: 0,
        Ascent: 800, Descent: -200, CapHeight: 700, StemV: 80 }));
    const cid = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'GlyphLessFont',
        CIDSystemInfo: ctx.obj({ Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: PDFNumber.of(0) }),
        FontDescriptor: descriptor, DW: 500, CIDToGIDMap: 'Identity' }));
    return ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'GlyphLessFont', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: toUnicode }));
}
// Копія оригіналу + невидимий текст. Об'єкти оригіналу (зображення сторінок теж) pdf-lib переписує без змін; вміст
// кожної сторінки обгортається q … Q, щоб текст стояв у її власних координатах, хоч би що оригінал зробив з матрицею.
async function pdfSaveBuild(bytes, pageWords) {
    const lib = await pdfSaveLoadLib();
    let pdf;
    try { pdf = await lib.PDFDocument.load(bytes, { updateMetadata: false }); }
    catch (e) { if (/encrypt/i.test(e && (e.name + ' ' + e.message))) e.code = 'encrypted'; throw e; }
    if (pdf.isEncrypted) { const e = new Error('encrypted'); e.code = 'encrypted'; throw e; }
    const ctx = pdf.context, pages = pdf.getPages();
    let font = null;
    pageWords.forEach((words, i) => {
        if (!words || !words.length || !pages[i]) return;
        if (!font) font = pdfSaveFont(lib, ctx);
        const node = pages[i].node;
        node.normalize();
        node.setFontDictionary(lib.PDFName.of(PDF_SAVE_FONT), font);
        node.addContentStream(ctx.register(ctx.flateStream(pdfSaveContent(words))));
    });
    return pdf.save({ updateFieldAppearances: false });
}
function pdfSaveName() {
    const base = String(state.bookFileName || 'book.pdf').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'book';
    return base + ' (OCR).pdf';
}

// ---------- вікно ----------
function pdfSaveDialog() {
    let d = document.getElementById('pdf-save-dialog');
    if (d) return d;
    d = document.createElement('dialog'); d.id = 'pdf-save-dialog';
    d.innerHTML = '<div class="gm-head"><h2 class="gm-title" id="pdf-save-title"></h2><button type="button" class="gm-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div>'
        + '<div class="gm-body"><p class="ps-note"></p><progress class="ps-bar" max="1" value="0"></progress><p class="ps-status" role="status" aria-live="polite"></p>'
        + '<p class="ps-missed"></p><div class="ps-acts"><button type="button" class="btn-primary ps-save" hidden></button><button type="button" class="btn-ghost ps-share" hidden></button>'
        + '<button type="button" class="btn-ghost ps-cancel"></button></div></div>';
    d.setAttribute('aria-labelledby', 'pdf-save-title');
    document.body.append(d);
    d.querySelector('.gm-close').addEventListener('click', () => { pdfSaveStop(); d.close(); });
    d.querySelector('.ps-cancel').addEventListener('click', () => { if (pdfSave.running) pdfSaveStop(); else d.close(); });
    d.addEventListener('cancel', () => pdfSaveStop());
    d.querySelector('.ps-save').addEventListener('click', async () => {
        if (!pdfSave.file) return;
        try { await pdfSaveToDevice(pdfSave.file); pdfSaveStatus(t('pdfSaveSaved')); } catch (e) { pdfSaveStatus(t('pdfSaveFailed')); }
    });
    d.querySelector('.ps-share').addEventListener('click', async () => {
        if (!pdfSave.file) return;
        try { await navigator.share({ files: [pdfSave.file], title: pdfSave.file.name }); } catch (e) { /* closed by the person */ }
    });
    return d;
}
function pdfSaveStatus(text) { const d = pdfSaveDialog(); d.querySelector('.ps-status').textContent = text; }
async function pdfSaveToDevice(file) {
    if (typeof scanSaveFile === 'function') return scanSaveFile(file);
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function pdfSaveStop() { if (pdfSave.cancel) pdfSave.cancel.stopped = true; }
async function pdfSaveWakeLock(on) {
    try {
        if (on && navigator.wakeLock && !pdfSave.wake) pdfSave.wake = await navigator.wakeLock.request('screen');
        if (!on && pdfSave.wake) { const w = pdfSave.wake; pdfSave.wake = null; await w.release(); }
    } catch (e) { pdfSave.wake = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && pdfSave.running) pdfSaveWakeLock(true); });

// ---------- сама дія ----------
async function pdfSaveWithText() {
    const doc = state.pdfDoc;
    if (!doc || state.format !== 'pdf' || pdfSave.running) return;
    pdfOcrFor(doc);
    const d = pdfSaveDialog(), total = doc.numPages, cancel = { stopped: false };
    Object.assign(pdfSave, { running: true, cancel, file: null, missed: [] });
    d.querySelector('.gm-title').textContent = t('mPdfSaveText');
    d.querySelector('.gm-close').setAttribute('aria-label', t('tClose'));
    d.querySelector('.ps-note').textContent = t('pdfSaveNote');
    d.querySelector('.ps-cancel').textContent = t('cancel');
    d.querySelector('.ps-save').textContent = t('pdfSaveFile');
    d.querySelector('.ps-share').textContent = t('pdfSaveShare');
    d.querySelector('.ps-save').hidden = d.querySelector('.ps-share').hidden = true;
    d.querySelector('.ps-missed').textContent = '';
    const bar = d.querySelector('.ps-bar'); bar.max = total; bar.value = 0;
    if (!d.open) d.showModal();
    pdfOcr.exporting = true;
    pdfSaveWakeLock(true);
    try {
        // фонова черга js/pdf-ocr.js дочитує свою сторінку й стає: рушій один
        while (pdfOcr.busy) await new Promise(r => setTimeout(r, 200));
        const pageWords = [];
        for (let n = 1; n <= total; n++) {
            if (cancel.stopped) break;
            while (document.hidden && !cancel.stopped) await new Promise(r => setTimeout(r, 500));
            pdfSaveStatus(t('pdfSaveProgress').replace('{n}', n).replace('{total}', total));
            let words = null;
            try { words = await pdfSaveWordsOf(doc, n, cancel); }
            catch (e) { pdfSave.missed.push(n); words = null; }
            if (state.pdfDoc !== doc) { cancel.stopped = true; break; }
            pageWords.push(words);
            bar.value = n;
        }
        if (cancel.stopped) { pdfSaveStatus(t('pdfSaveCancelled')); return; }
        pdfSaveStatus(t('pdfSaveBuilding'));
        const bytes = await doc.getData();
        const out = await pdfSaveBuild(bytes, pageWords);
        if (cancel.stopped) { pdfSaveStatus(t('pdfSaveCancelled')); return; }
        pdfSave.file = new File([out], pdfSaveName(), { type: 'application/pdf' });
        const size = typeof storageSize === 'function' ? storageSize(pdfSave.file.size) : Math.round(pdfSave.file.size / 1024) + ' KB';
        pdfSaveStatus(t('pdfSaveReady').replace('{name}', pdfSave.file.name).replace('{size}', size));
        pdfOcrTrace('save: ' + (bytes.length || bytes.byteLength) + ' → ' + pdfSave.file.size + ' bytes, missed ' + (pdfSave.missed.join(',') || 'none'));
        if (pdfSave.missed.length) d.querySelector('.ps-missed').textContent = t('pdfSaveMissed').replace('{pages}', pdfSave.missed.join(', '));
        d.querySelector('.ps-save').hidden = false;
        d.querySelector('.ps-share').hidden = !(navigator.canShare && navigator.canShare({ files: [pdfSave.file] }));
    } catch (e) {
        pdfOcrTrace('save failed: ' + (e && e.message || e));
        pdfSaveStatus(t(e && e.code === 'encrypted' ? 'pdfSaveEncrypted' : 'pdfSaveFailed'));
    } finally {
        pdfSave.running = false; pdfSave.cancel = null;
        d.querySelector('.ps-cancel').textContent = t('tClose');
        pdfOcr.exporting = false;
        pdfSaveWakeLock(false);
        pdfOcrReleaseEngine();
        if (pdfOcr.lacking.size) pdfOcrKick();
    }
}
document.getElementById('btn-pdf-save-text')?.addEventListener('click', () => {
    if (typeof closeFullMenu === 'function') closeFullMenu();
    pdfSaveWithText();
});
window.__pdfOcrSave = { run: pdfSaveWithText, build: pdfSaveBuild, content: pdfSaveContent, state: pdfSave, stop: pdfSaveStop };
