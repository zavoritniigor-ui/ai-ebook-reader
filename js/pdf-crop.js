// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* pdf-crop.js — виділення області сторінки PDF (пером/мишею/пальцем) і перевірка
 * вправи через AI vision: regionStart/regionBox — стан обведення (region-mode),
 * exitRegionMode виходить без захоплення, cropPdfRegion вирізає саме обведену
 * ділянку з canvas сторінки, openCropPreview/closeCropPreview показують/ховають
 * попередній перегляд (Save PNG / Share / Copy PNG / надіслати AI), і
 * checkExerciseImage надсилає обрізане зображення на перевірку.
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Завантажується одразу
 * після js/pdf-ink.js. checkExerciseImage викликає callAIVision (js/ai-client.js,
 * завантажується пізніше за цей файл) — forward-виклик лише всередині async-
 * функції, викликається виключно з крoп-флоу, тому лишається тут, а не в
 * ai-client.js (той самий підхід, що вже описаний для pdfAnchor).
 */

// ========== ВИДІЛЕННЯ ОБЛАСТІ СТОРІНКИ Й ПЕРЕВІРКА ЧЕРЕЗ AI ==========
// Обводиш пером (або мишею чи пальцем) фрагмент вправи — програма вирізає саме цю
// ділянку зі сторінки PDF. Надсилання AI — лише окрема явна дія після preview.
const regionOverlay = document.getElementById('region-overlay');
const regionBox = document.getElementById('region-box');
let regionStart = null;
document.getElementById('region-cancel').onclick = exitRegionMode;

document.getElementById('btn-region').onclick = () => {
    if (!state.format) { showToast(t('noBook')); return; }
    // PDF — вирізане зображення; текстові книги (EPUB, FB2, TXT, HTML…) — текст усередині рамки стає звичайним виділенням
    // (раніше тут була лише підказка «працює в PDF», а книги з бібліотеки здебільшого EPUB).
    document.getElementById('region-hint').textContent = t(state.format === 'pdf' ? 'regionHint' : 'regionHintText');
    state.inkMode = false; document.body.classList.remove('ink-mode');
    document.body.classList.add('region-mode');
    if (state.format === 'pdf') probeCropLens();
    document.body.classList.add('immersive-mode');   // прибираємо меню з дороги
};
function exitRegionMode() {
    document.body.classList.remove('region-mode');
    regionBox.style.display = 'none';
    regionStart = null;
}
// Escape або тап поза межами — вихід без захоплення.
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('region-mode')) exitRegionMode();
});
regionOverlay.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || regionStart || pdfPointers.size > 1) return;
    regionStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    regionBox.style.display = 'block';
    regionBox.style.left = e.clientX + 'px'; regionBox.style.top = e.clientY + 'px';
    regionBox.style.width = '0px'; regionBox.style.height = '0px';
    regionOverlay.setPointerCapture(e.pointerId);
    e.preventDefault();
});
regionOverlay.addEventListener('pointermove', (e) => {
    if (!regionStart || regionStart.id !== e.pointerId) return;
    const x = Math.min(e.clientX, regionStart.x), y = Math.min(e.clientY, regionStart.y);
    regionBox.style.left = x + 'px'; regionBox.style.top = y + 'px';
    regionBox.style.width = Math.abs(e.clientX - regionStart.x) + 'px';
    regionBox.style.height = Math.abs(e.clientY - regionStart.y) + 'px';
});
regionOverlay.addEventListener('pointerup', async (e) => {
    if (!regionStart || regionStart.id !== e.pointerId) return;
    const rect = {
        left: Math.min(e.clientX, regionStart.x), top: Math.min(e.clientY, regionStart.y),
        width: Math.abs(e.clientX - regionStart.x), height: Math.abs(e.clientY - regionStart.y)
    };
    if (state.format !== 'pdf') {
        exitRegionMode();
        if (rect.width < 20 || rect.height < 20) return;   // випадковий тап
        const range = textRangeInRect(rect);
        if (!range || !selectRangeAndTranslate(range, rect.left + rect.width / 2, rect.top + rect.height / 2, 'phrase_translation')) showToast(t('regionNoText'));
        return;
    }
    // Resolve WHICH page the frame was drawn on — continuous scroll can have several pages on screen at once. By geometry:
    // the region overlay lies over the pages, so elementFromPoint only ever found the overlay, and every frame went to
    // the «current» page; a frame on the next or previous page then gave «Не вдалося вирізати цю ділянку» (owner,
    // 2026-12-10: «не в всіх частинах підручника можна його зробити»).
    const startWrapper = pdfWrapperForRect(rect);
    exitRegionMode();
    if (rect.width < 20 || rect.height < 20) return;   // випадковий тап
    const dataUrl = cropPdfRegion(rect, startWrapper);
    if (!dataUrl) { showToast(t('regionFail')); return; }
    openCropPreview(dataUrl, pdfTextInRect(rect, startWrapper));
});

// The rendered page that holds most of the frame (a frame across two pages goes to the one with the larger share).
function pdfWrapperForRect(rect) {
    let best = null, bestArea = 0;
    for (const w of els.pages.querySelectorAll('.pdf-page-wrapper')) {
        const canvas = w.querySelector('canvas.pdf-canvas');
        if (!canvas) continue;
        const b = canvas.getBoundingClientRect();
        const iw = Math.min(b.right, rect.left + rect.width) - Math.max(b.left, rect.left);
        const ih = Math.min(b.bottom, rect.top + rect.height) - Math.max(b.top, rect.top);
        if (iw > 0 && ih > 0 && iw * ih > bestArea) { best = w; bestArea = iw * ih; }
    }
    return best;
}

// Текст PDF усередині рамки (для «Пошук в інтернеті»): з текстового шару сторінки беремо лише символи, центр яких
// у рамці, по шматку з кожного вузла в порядку шару. Скан без текстового шару дає '' — тоді шукаємо за зображенням.
function pdfTextInRect(rect, wrapper) {
    // The same page cropPdfRegion falls back to when the gesture's start point found none (the region overlay covers it).
    const layer = (wrapper || pdfPageWrappers?.[state.currentIndex])?.querySelector('.pdf-text-layer');
    if (!layer) return '';
    const right = rect.left + rect.width, bottom = rect.top + rect.height;
    const inside = b => { const x = b.left + b.width / 2, y = b.top + b.height / 2; return b.width > 0 && x >= rect.left && x <= right && y >= rect.top && y <= bottom; };
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    const r = document.createRange(), parts = [];
    let node;
    while ((node = walker.nextNode())) {
        if (!node.nodeValue.trim()) continue;
        r.selectNodeContents(node);
        const b = r.getBoundingClientRect();
        if (!(b.left < right && b.right > rect.left && b.top < bottom && b.bottom > rect.top)) continue;
        let first = -1, last = -1;
        for (let i = 0; i < node.length; i++) {
            if (/\s/.test(node.nodeValue[i])) continue;
            r.setStart(node, i); r.setEnd(node, i + 1);
            if (!inside(r.getBoundingClientRect())) continue;
            if (first < 0) first = i;
            last = i;
        }
        if (first >= 0) parts.push(node.nodeValue.slice(first, last + 1));
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}

// Текст книги всередині рамки: від першого до останнього символу, центр якого лежить у ній (лише видима сторінка).
function textRangeInRect(rect) {
    const right = rect.left + rect.width, bottom = rect.top + rect.height;
    const inside = b => { const x = b.left + b.width / 2, y = b.top + b.height / 2; return b.width > 0 && x >= rect.left && x <= right && y >= rect.top && y <= bottom; };
    const touches = b => b.width > 0 && b.left < right && b.right > rect.left && b.top < bottom && b.bottom > rect.top;
    const walker = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    let first = null, last = null, node;
    while ((node = walker.nextNode())) {
        if (!node.nodeValue.trim()) continue;
        r.selectNodeContents(node);
        if (![...r.getClientRects()].some(touches)) continue;
        for (let i = 0; i < node.length; i++) {
            if (/\s/.test(node.nodeValue[i])) continue;
            r.setStart(node, i); r.setEnd(node, i + 1);
            if (!inside(r.getBoundingClientRect())) continue;
            if (!first) first = { node, i };
            last = { node, i };
        }
    }
    if (!first) return null;
    const range = document.createRange();
    range.setStart(first.node, first.i); range.setEnd(last.node, last.i + 1);
    return range;
}
regionOverlay.addEventListener('pointercancel', () => { regionStart = null; regionBox.style.display = 'none'; });
const cropDialog = document.getElementById('crop-dialog');
Object.assign(I18N, {
    // Додається перед текстом фрагмента в пошуку Google (власник, 2026-11-28): Google одразу пояснює, і мовою меню.
    cropExplainQuery: { uk: 'Поясни, що це означає:', en: 'Explain what this means:', fr: 'Explique ce que cela signifie :', ru: 'Объясни, что это значит:',
        zh: '请解释这是什么意思：', ko: '이것이 무슨 뜻인지 설명해 주세요:', hi: 'समझाइए कि इसका क्या अर्थ है:', ga: 'Mínigh cad is brí leis seo:', es: 'Explica qué significa esto:' },
    regionHintText: { uk: 'Обведіть фрагмент сторінки — текст у ньому виділиться', en: 'Draw around part of the page — its text gets selected', fr: 'Entourez une partie de la page — son texte sera sélectionné',
                      ru: 'Обведите фрагмент страницы — текст в нём выделится', es: 'Rodea una parte de la página: su texto quedará seleccionado' },
    regionNoText: { uk: 'У цій рамці немає тексту книги.', en: 'There is no book text inside this frame.', fr: 'Aucun texte du livre dans ce cadre.', ru: 'В этой рамке нет текста книги.', es: 'No hay texto del libro en este recuadro.' },
    cropAttached: { uk: 'Фрагмент сторінки додано. Поставте запитання й натисніть ➤', en: 'Page crop attached. Ask your question and press ➤', fr: 'Extrait de page joint. Posez votre question et appuyez sur ➤', ru: 'Фрагмент страницы добавлен. Задайте вопрос и нажмите ➤', zh: '已附加页面片段。请输入问题并按 ➤', ko: '페이지 조각을 첨부했습니다. 질문을 입력하고 ➤ 를 누르세요', hi: 'पृष्ठ का अंश जोड़ा गया। अपना प्रश्न लिखें और ➤ दबाएँ', ga: 'Tá blúire den leathanach ceangailte. Cuir do cheist agus brúigh ➤' },
    cropRemove: { uk: 'Прибрати зображення', en: 'Remove image', fr: "Retirer l'image", ru: 'Убрать изображение', zh: '移除图片', ko: '이미지 제거', hi: 'छवि हटाएँ', ga: 'Bain an íomhá' },
    cropAskPlaceholder: { uk: 'Запитання про зображення (порожнє — перевірити вправу)', en: 'Question about the image (empty = check the exercise)', fr: "Question sur l'image (vide = vérifier l'exercice)", ru: 'Вопрос об изображении (пусто — проверить упражнение)', zh: '关于图片的问题（留空 = 检查练习）', ko: '이미지에 대한 질문 (비우면 = 연습 확인)', hi: 'छवि के बारे में प्रश्न (खाली = अभ्यास जाँचें)', ga: 'Ceist faoin íomhá (folamh = seiceáil an cleachtadh)' },
    shareNeedsHttps: { uk: 'Поділитися можна лише на сторінці https://. Скористайтеся Save PNG.', en: 'Sharing needs the https:// page. Use Save PNG.', fr: 'Le partage nécessite la page https://. Utilisez Save PNG.', ru: 'Поделиться можно только на странице https://. Используйте Save PNG.' },
    shareUnsupported: { uk: 'Цей браузер не має системного меню «Поділитися». Скористайтеся Save PNG або Copy image.', en: 'This browser has no system Share menu. Use Save PNG or Copy image.', fr: "Ce navigateur n'a pas de menu Partager. Utilisez Save PNG ou Copy image.", ru: 'В этом браузере нет системного меню «Поделиться». Используйте Save PNG или Copy image.' },
    shareFilesUnsupported: { uk: 'Цей браузер не може поділитися зображенням. Скористайтеся Save PNG або Copy image.', en: 'This browser cannot share images. Use Save PNG or Copy image.', fr: "Ce navigateur ne peut pas partager d'images. Utilisez Save PNG ou Copy image.", ru: 'Этот браузер не может поделиться изображением. Используйте Save PNG или Copy image.' },
    cropWebSearch: { uk: 'Пошук в інтернеті', en: 'Search the web', fr: 'Rechercher sur le web', ru: 'Поиск в интернете', zh: '网络搜索', ko: '웹 검색', hi: 'वेब पर खोजें', ga: 'Cuardaigh an gréasán', es: 'Buscar en la web' },
    cropImageSearchPaste: { uk: 'Google шукатиме за всім фрагментом. Зображення скопійовано: у вкладці Google вставте його в рядок пошуку (Ctrl+V) і, якщо треба, допишіть запитання.', en: 'Google will search with the whole crop. The image is copied: paste it into the search box in the Google tab (Ctrl+V) and add a question if you like.', fr: "Google cherchera avec tout l'extrait. L'image est copiée : collez-la dans la barre de recherche de l'onglet Google (Ctrl+V) et ajoutez une question si besoin.", ru: 'Google будет искать по всему фрагменту. Изображение скопировано: во вкладке Google вставьте его в строку поиска (Ctrl+V) и при желании допишите вопрос.', zh: 'Google 将按整个片段搜索。图片已复制：在 Google 标签页的搜索框中粘贴（Ctrl+V），需要时再补充问题。', ko: 'Google이 조각 전체로 검색합니다. 이미지를 복사했습니다: Google 탭의 검색창에 붙여넣고(Ctrl+V) 필요하면 질문을 덧붙이세요.', hi: 'Google पूरे अंश से खोजेगा। छवि कॉपी हो गई: Google टैब के खोज बॉक्स में चिपकाएँ (Ctrl+V) और चाहें तो प्रश्न जोड़ें।', ga: 'Cuardóidh Google leis an mblúire ar fad. Tá an íomhá cóipeáilte: greamaigh i mbosca cuardaigh an chluaisín Google í (Ctrl+V) agus cuir ceist leis más mian leat.', es: 'Google buscará con todo el fragmento. La imagen está copiada: pégala en el cuadro de búsqueda de la pestaña de Google (Ctrl+V) y añade una pregunta si quieres.' },
    cropImageSearchShare: { uk: 'Google шукатиме за всім фрагментом. Відкриваємо «Поділитися»: виберіть у ньому Google або Google Lens, там можна дописати запитання.', en: 'Google will search with the whole crop. Opening Share: choose Google or Google Lens there; you can add a question in it.', fr: "Google cherchera avec tout l'extrait. Ouverture du partage : choisissez Google ou Google Lens ; vous pourrez y ajouter une question.", ru: 'Google будет искать по всему фрагменту. Открываем «Поделиться»: выберите в нём Google или Google Lens, там можно дописать вопрос.', zh: 'Google 将按整个片段搜索。正在打开分享：请选择 Google 或 Google 智能镜头，可在其中补充问题。', ko: 'Google이 조각 전체로 검색합니다. 공유를 엽니다: Google 또는 Google 렌즈를 선택하세요. 거기서 질문을 덧붙일 수 있습니다.', hi: 'Google पूरे अंश से खोजेगा। शेयर खुल रहा है: वहाँ Google या Google Lens चुनें, उसमें प्रश्न जोड़ सकते हैं।', ga: 'Cuardóidh Google leis an mblúire ar fad. Osclaítear Roinn: roghnaigh Google nó Google Lens ann; is féidir ceist a chur leis ansin.', es: 'Google buscará con todo el fragmento. Se abre Compartir: elige Google o Google Lens; allí puedes añadir una pregunta.' },
    cropImageSearchNoClipboard: { uk: 'У фрагменті немає тексту, а цей браузер не копіює зображення. Збережіть PNG і завантажте його в Google Lens.', en: 'The crop has no text and this browser cannot copy an image. Save the PNG and upload it to Google Lens.', fr: "L'extrait n'a pas de texte et ce navigateur ne copie pas les images. Enregistrez le PNG et chargez-le dans Google Lens.", ru: 'Во фрагменте нет текста, а этот браузер не копирует изображения. Сохраните PNG и загрузите его в Google Lens.', zh: '片段中没有文字，且此浏览器无法复制图片。请保存 PNG 并上传到 Google 智能镜头。', ko: '조각에 텍스트가 없고 이 브라우저는 이미지를 복사하지 못합니다. PNG를 저장해 Google 렌즈에 올리세요.', hi: 'अंश में पाठ नहीं है और यह ब्राउज़र छवि कॉपी नहीं करता। PNG सहेजें और Google Lens में अपलोड करें।', ga: 'Níl téacs sa bhlúire agus ní féidir leis an mbrabhsálaí seo íomhá a chóipeáil. Sábháil an PNG agus uaslódáil go Google Lens é.', es: 'El fragmento no tiene texto y este navegador no copia imágenes. Guarda el PNG y súbelo a Google Lens.' },
    cropLensOpening: { uk: "Відкриваємо Google Lens з усім фрагментом…", en: "Opening Google Lens with the whole crop…", fr: "Ouverture de Google Lens avec tout l'extrait…", ru: "Открываем Google Lens со всем фрагментом…", zh: "正在用整个片段打开 Google 智能镜头…", ko: "조각 전체로 Google 렌즈를 엽니다…", hi: "पूरे अंश के साथ Google Lens खोल रहे हैं…", ga: "Google Lens á oscailt leis an mblúire ar fad…", es: "Abriendo Google Lens con todo el fragmento…" },
    cropLensFailed: { uk: "Не вдалося передати фрагмент у Google Lens. Спробуйте ще раз.", en: "Could not send the crop to Google Lens. Try again.", fr: "Impossible d'envoyer l'extrait à Google Lens. Réessayez.", ru: "Не удалось передать фрагмент в Google Lens. Попробуйте ещё раз.", zh: "无法将片段发送到 Google 智能镜头。请重试。", ko: "조각을 Google 렌즈로 보내지 못했습니다. 다시 시도하세요.", hi: "अंश Google Lens को नहीं भेजा जा सका। फिर से कोशिश करें।", ga: "Níorbh fhéidir an blúire a sheoladh chuig Google Lens. Bain triail eile as.", es: "No se pudo enviar el fragmento a Google Lens. Inténtalo de nuevo." },
    cropQrFound: { uk: 'QR-код у фрагменті:', en: 'QR code in the crop:', fr: "Code QR dans l'extrait :", ru: 'QR-код во фрагменте:', zh: '片段中的二维码：', ko: '조각의 QR 코드:', hi: 'अंश में QR कोड:', ga: 'Cód QR sa bhlúire:', es: 'Código QR en el fragmento:' },
    webSearchBlocked: { uk: 'Браузер заблокував нову вкладку. Дозвольте спливні вікна для цього сайту.', en: 'The browser blocked the new tab. Allow pop-ups for this site.', fr: "Le navigateur a bloqué le nouvel onglet. Autorisez les pop-ups pour ce site.", ru: 'Браузер заблокировал новую вкладку. Разрешите всплывающие окна для этого сайта.', zh: '浏览器拦截了新标签页。请允许此网站的弹出窗口。', ko: '브라우저가 새 탭을 막았습니다. 이 사이트의 팝업을 허용하세요.', hi: 'ब्राउज़र ने नया टैब रोका। इस साइट के लिए पॉप-अप की अनुमति दें।', ga: 'Chuir an brabhsálaí bac ar an gcluaisín nua. Ceadaigh preabfhuinneoga don suíomh seo.', es: 'El navegador bloqueó la pestaña nueva. Permite las ventanas emergentes para este sitio.' },
    shareFailed: { uk: 'Не вдалося поділитися', en: 'Sharing failed', fr: 'Échec du partage', ru: 'Не удалось поделиться', zh: '分享失败', ko: '공유하지 못했습니다', hi: 'साझा नहीं हो सका', ga: 'Theip ar an gcomhroinnt' },
});
let cropData = null, cropBlob = null, cropText = '', cropScan = null;
function closeCropPreview() {
    cropDialog.close(); cropData = null; cropBlob = null; cropText = ''; cropScan = null;
    document.getElementById('crop-preview').removeAttribute('src');
}
function openCropPreview(dataUrl, text = '') {
    cropData = dataUrl; cropText = text;
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), c => c.charCodeAt(0));
    cropBlob = new Blob([bytes], { type: 'image/png' });
    cropScan = scanCropCode(cropBlob);   // read a QR code in the background while the reader looks at the preview
    probeCropLens();
    document.getElementById('crop-preview').src = dataUrl;
    document.getElementById('crop-status').textContent = '';
    cropDialog.showModal();
    document.getElementById('crop-cancel').focus();
}
const cropFile = () => new File([cropBlob], `pdf-page-${state.currentIndex}.png`, { type: 'image/png' });
document.getElementById('crop-cancel').onclick = closeCropPreview;
cropDialog.addEventListener('cancel', e => { e.preventDefault(); closeCropPreview(); });
document.getElementById('crop-save').onclick = () => {
    if (!cropBlob) return;
    const url = URL.createObjectURL(cropBlob), a = document.createElement('a');
    a.href = url; a.download = cropFile().name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
document.getElementById('crop-share').onclick = async () => {
    if (!cropBlob) return;
    const files = [cropFile()];
    const status = document.getElementById('crop-status');
    status.textContent = '';
    // The OS share sheet lists the apps that accept images (including AI apps, if installed); the page never
    // chooses or enumerates them. share() runs synchronously inside the click: the File is built from a Blob made
    // when the preview opened, so the tap's user activation is still valid.
    const reason = !window.isSecureContext ? 'shareNeedsHttps' : !navigator.share ? 'shareUnsupported'
        : !navigator.canShare?.({ files }) ? 'shareFilesUnsupported' : null;
    if (reason) { status.textContent = t(reason); return; }
    try { await navigator.share({ files }); }
    catch (e) { if (e.name !== 'AbortError') status.textContent = `${t('shareFailed')} (${e.name}: ${e.message})`; }
};
document.getElementById('crop-copy').onclick = async () => {
    if (!cropBlob) return;
    try {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('Copy image недоступний. Скористайтеся Save PNG.');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': cropBlob })]);
        document.getElementById('crop-status').textContent = '✓ Copied';
    } catch (e) { document.getElementById('crop-status').textContent = e.message; }
};
// «Пошук в інтернеті» для фрагмента сторінки (власник, 2026-11-20: замість «Запитати Gemini», і те саме для
// фрагмента, вкладеного в «Запитай AI»). Шукаємо ТЕКСТ фрагмента — той, що в рамці на текстовому шарі PDF, — тим самим
// пошуком Google, що й кнопка в панелі «Запитай AI» (webSearchQuery/webSearchUrl, js/grammar-svo.js). З 2026-12-10
// (власник: Google має бачити ВЕСЬ вирізаний фрагмент) шукаємо за зображенням завжди, коли браузер може його передати;
// текст — лише запасний шлях. Сторінка не може сама вкласти файл у чужий сайт (Google Lens відхиляє такі завантаження),
// тож копіюємо PNG і відкриваємо Google, де його вставляють (Ctrl+V); без буфера обміну — системне «Поділитися»
// (на Android там є Google / Google Lens), інакше — Save PNG. Вкладку відкриваємо СИНХРОННО в тому ж дотику: після
// await браузер вважає її непроханою й блокує. Без 'noopener' у window.open: з ним виклик завжди повертає null і
// заблоковану вкладку не відрізнити від відкритої; opener обнуляємо самі.
const IMAGE_SEARCH_URL = 'https://www.google.com/';
// QR-код у фрагменті (власник, 2026-11-20: «QR-код вирізав, а пошук за ним не відбувається»): читаємо його, щойно
// відкрився попередній перегляд, щоб дотик до кнопки лишався синхронним. BarcodeDetector є в Chrome на Android,
// ChromeOS і macOS; деінде — jsQR (vendor/, Apache-2.0), який підвантажується лише тут. Посилання http(s) з коду
// відкриваємо, будь-який інший вміст шукаємо як текст; інші схеми (javascript:, intent:…) ніколи не відкриваються.
const JSQR_SRC = 'vendor/jsqr-1.4.0.js';
let jsqrLoading = null;
function loadJsQr() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    return jsqrLoading ||= new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = JSQR_SRC; s.async = true;
        s.onload = () => window.jsQR ? resolve(window.jsQR) : reject(new Error('jsQR missing'));
        s.onerror = () => { jsqrLoading = null; reject(new Error('jsQR failed to load')); };
        document.head.append(s);
    });
}
async function readCropCode(blob) {
    const bmp = await createImageBitmap(blob);
    try {
        if ('BarcodeDetector' in window) {
            try {
                const codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(bmp);
                return codes.find(c => c.rawValue)?.rawValue || '';
            } catch (e) { /* no QR support in this detector: jsQR below */ }
        }
        const jsQR = await loadJsQr();
        const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
        const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0, w, h);
        return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data || '';
    } finally { bmp.close?.(); }
}
function scanCropCode(blob) {
    const scan = { done: false, code: '' };
    scan.promise = readCropCode(blob).catch(() => '').then(code => { scan.code = String(code || '').trim(); scan.done = true; });
    return scan;
}
// One tap, the whole picture (owner, 2026-12-10, functions/api/crop-image.js): for the owner the crop is kept on our
// server for a few minutes and Google Lens opens it by its address. Whether this browser may do that is asked once,
// when the crop tool is first used, so the tap itself stays synchronous (the tab is opened inside it).
let cropLens = null;   // null: not asked yet; false / true
function probeCropLens() {
    if (cropLens !== null) return;
    cropLens = false;
    fetch('/api/crop-image', { cache: 'no-store', credentials: 'same-origin' })
        .then(r => r.ok ? r.json() : null).then(j => { cropLens = !!j?.available; }).catch(() => {});
}
function cropLensId() { return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); }
function searchCropInLens(blob, say) {
    const id = cropLensId();
    if (!openSearchTab(`/api/crop-image?go=${id}&hl=${encodeURIComponent(state.uiLang || 'uk')}`)) { say(t('webSearchBlocked')); return; }
    say(t('cropLensOpening'));
    fetch(`/api/crop-image?id=${id}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': blob.type || 'image/png' }, body: blob })
        .then(r => { if (!r.ok) throw new Error(String(r.status)); })
        .catch(() => say(t('cropLensFailed')));
}
function openSearchTab(url) {
    if (typeof rememberReadingSpot === 'function') rememberReadingSpot();   // back to this page even if the tab is reloaded (js/book-shelf.js)
    const tab = window.open(url, '_blank');
    if (tab) try { tab.opener = null; } catch (e) { /* cross-origin already: nothing to cut */ }
    return !!tab;
}
// Текст фрагмента шукається як прохання пояснити (власник, 2026-11-28: «щоб Google одразу пояснював, про що йде мова, і
// видавав результат на тій мові, якій я очікую»): «Поясни, що це означає: …» мовою меню застосунку, і hl= — мова відповіді
// Google. QR-код шукається як є (там пояснення не просили).
function cropExplainUrl(text) {
    const q = t('cropExplainQuery') + ' ' + webSearchQuery(text);
    return 'https://www.google.com/search?q=' + encodeURIComponent(q) + '&hl=' + encodeURIComponent(state.uiLang || 'uk');
}
function searchCropOnWeb(text, blob, say, scan) {
    // The code is read when the preview opens; a tap that comes first waits for it (well inside the tap's activation).
    if (scan && !scan.done) { scan.promise.then(() => searchCropOnWeb(text, blob, say, scan)); return; }
    const code = scan?.code || '';
    if (code) {
        const link = /^https?:\/\/\S+$/i.test(code) ? code : '';
        say(`${t('cropQrFound')} ${code.length > 200 ? code.slice(0, 200) + '…' : code}`);
        if (!openSearchTab(link || webSearchUrl(code))) say(t('webSearchBlocked'));
        return;
    }
    // The whole crop goes to Google as a PICTURE (owner, 2026-12-10: «в пошук попадає тільки текст і то не весь … Потрібно,
    // щоб Гугл бачив весь вирізаний скриншот»): the text layer gives only the characters whose centre is inside the frame,
    // without the pictures, layout and cut words around them. The crop's text is searched only where no picture can be
    // handed over (no share sheet with files and no image clipboard).
    // A phone or tablet has no «paste an image» on google.com, but its share sheet has Google Lens («Search image»):
    // a touch screen goes there first (by the pointer, not the user agent — the owner's phone runs in desktop mode).
    if (blob && cropLens === true) { searchCropInLens(blob, say); return; }
    const query = webSearchQuery(text);
    const files = blob ? [new File([blob], `pdf-page-${state.currentIndex}.png`, { type: 'image/png' })] : [];
    const canShareImage = !!blob && window.isSecureContext && !!navigator.share && !!navigator.canShare?.({ files });
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    const canCopy = !!blob && window.isSecureContext && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined';
    if (canShareImage && (touch || !canCopy)) {
        say(t('cropImageSearchShare'));
        // Підпис іде разом із картинкою: застосунки, що приймають і текст (Gemini, ChatGPT…), одразу отримують прохання
        // пояснити; Google Lens бере лише зображення.
        const shared = { files, text: t('cropExplainQuery').replace(/\s*[:：]\s*$/, '') };
        navigator.share(navigator.canShare(shared) ? shared : { files }).catch(e => { if (e.name !== 'AbortError') say(`${t('shareFailed')} (${e.name})`); });
        return;
    }
    if (canCopy) {
        const opened = openSearchTab(IMAGE_SEARCH_URL);
        say(t(opened ? 'cropImageSearchPaste' : 'webSearchBlocked'));
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            .catch(() => say(t('cropImageSearchNoClipboard')));
        return;
    }
    if (query) { if (!openSearchTab(cropExplainUrl(query))) say(t('webSearchBlocked')); return; }
    if (blob) say(t('cropImageSearchNoClipboard'));
}
document.getElementById('crop-web-search').onclick = () => {
    if (!cropBlob) return;
    const status = document.getElementById('crop-status');
    status.textContent = '';
    searchCropOnWeb(cropText, cropBlob, msg => { status.textContent = msg; }, cropScan);
};
// 🔎 у панелі «Запитай AI», поки там вкладено фрагмент: шукаємо його, а не попередній текст панелі.
// Після відповіді фрагмент уже не вкладений, але панель досі про нього: 🔎 так само просить Google пояснити його текст.
let askAnsweredCropText = '', askAnsweredCrop = null;
registerAskWebSearchSource(() => {
    if (!askAttachment) {
        if (!askAnsweredCropText || askSearchText !== askAnsweredCropText) return false;
        searchCropOnWeb(askAnsweredCropText, askAnsweredCrop?.blob || null, showToast, askAnsweredCrop?.scan || null);
        return true;
    }
    searchCropOnWeb(askAttachment.text, askAttachment.blob, showToast, askAttachment.scan);
    return true;
});
document.getElementById('crop-ai').onclick = () => {
    if (!cropData || document.hidden) return;
    // No key: say so here and keep the dialog (and the crop) instead of attaching something that cannot be sent.
    if (!aiAvailable()) { document.getElementById('crop-status').textContent = t('needKey'); return; }
    const preview = document.getElementById('crop-preview');
    if (!preview.complete || !preview.naturalWidth) return;
    const canvas = document.createElement('canvas');
    const k = Math.min(1, 1000 / Math.max(preview.naturalWidth, preview.naturalHeight));
    canvas.width = Math.round(preview.naturalWidth*k); canvas.height = Math.round(preview.naturalHeight*k);
    canvas.getContext('2d').drawImage(preview, 0, 0, canvas.width, canvas.height);
    // Attach, don't ask yet: the crop dialog is modal, so anything shown in Ask AI while it stays open (spinner,
    // errors) was invisible behind it. Close it, show the crop in Ask AI and let the reader ask their question.
    const data = canvas.toDataURL('image/jpeg', .85);
    const extra = { text: cropText, blob: cropBlob, scan: cropScan };
    closeCropPreview();
    attachToAsk(data, extra);
};

// ========== КРОП ЯК ВКЛАДЕННЯ ДО "ЗАПИТАЙ AI" ==========
// One attachment at a time: a new crop replaces it, ✕ or closing Ask AI removes it, a successful answer consumes
// it (it is never sent again with a later question); on an error it stays for a retry.
let askAttachment = null;
function renderAskAttachment() {
    const box = document.getElementById('ask-attachment');
    box.hidden = !askAttachment;
    document.getElementById('ask-attachment-img').src = askAttachment ? askAttachment.dataUrl : '';
    document.getElementById('ask-attachment-label').textContent = askAttachment ? t('cropAttached') : '';
    document.getElementById('ask-attachment-remove').setAttribute('aria-label', t('cropRemove'));
    els.askInput.placeholder = askAttachment ? t('cropAskPlaceholder') : t('ask');
}
function attachToAsk(dataUrl, { text = '', blob = null, scan = null } = {}) {
    askAttachment = { dataUrl, text, blob, scan };
    renderAskAttachment();
    els.askPanel.classList.add('expanded');
    // A collapsed panel turns visible only once its slide-in (visibility transition) starts, a few frames later;
    // until then the input cannot take focus. Try each frame until it does (bounded).
    let frames = 0;
    const focusInput = () => {
        els.askInput.focus();
        if (document.activeElement !== els.askInput && askAttachment && ++frames < 30) requestAnimationFrame(focusInput);
    };
    focusInput();
}
function clearAskAttachment() { if (!askAttachment) return; askAttachment = null; renderAskAttachment(); }
document.getElementById('ask-attachment-remove').onclick = () => { clearAskAttachment(); els.askInput.focus(); };
new MutationObserver(() => { if (!els.askPanel.classList.contains('expanded')) clearAskAttachment(); })
    .observe(els.askPanel, { attributes: true, attributeFilter: ['class'] });
// Send in Ask AI while a crop is attached: the question and the image go together. No question = the existing
// exercise check.
// Idempotent while its request runs: ➤ is a submit button whose form submit clicks ➤ again, and Enter both
// clicks it and submits -- the text-only path is protected by its emptied input, but an empty question is
// valid here (= exercise check), so the second activation would send a second vision request.
function sendAskAttachment(question) {
    if (!askAttachment || askAttachment.sending) return;
    if (!aiAvailable()) { showToast(t('needKey')); els.askInput.focus(); return; }
    stopDictation();
    els.askInput.value = '';
    askAttachment.sending = true;
    if (askAttachment.text) { askSearchText = askAnsweredCropText = askAttachment.text; askAnsweredCrop = { blob: askAttachment.blob, scan: askAttachment.scan }; }   // 🔎 after the answer still searches this crop
    checkExerciseImage(askAttachment.dataUrl, question);
}

// Вирізає ділянку з полотна сторінки PDF у власній роздільності полотна,
// а не екрана — тому дрібний рукописний текст лишається читабельним.
// `pageWrapper` — обгортка сторінки, на якій почався жест (continuous scroll
// рендерить кілька сторінок одночасно, тому querySelector-по-першій-сторінці
// вже недостатній); якщо не визначено, беремо активну сторінку як і раніше.
function cropPdfRegion(rect, pageWrapper) {
    // Fall back to the currently VISIBLE page (state.currentIndex), not
    // activeInkPage() — that tracks "last page ink was drawn on" for the ink
    // undo/clear toolbar, a different page entirely once the reader has
    // since scrolled/jumped elsewhere without drawing again.
    const wrapper = pageWrapper || pdfPageWrappers?.[state.currentIndex] || els.pages.querySelector('.pdf-page-wrapper');
    const canvas = wrapper?.querySelector('canvas.pdf-canvas');
    if (!canvas) return null;
    const cr = canvas.getBoundingClientRect();
    const kx = canvas.width / cr.width, ky = canvas.height / cr.height;
    const sx = Math.max(0, (rect.left - cr.left) * kx);
    const sy = Math.max(0, (rect.top - cr.top) * ky);
    const sw = Math.min(canvas.width, (rect.left + rect.width - cr.left) * kx) - sx;
    const sh = Math.min(canvas.height, (rect.top + rect.height - cr.top) * ky) - sy;
    if (sw < 5 || sh < 5) return null;
    // Обмежуємо буфер експорту, зберігаючи достатню якість для дрібного письма.
    const MAX_SIDE = 2400; // Bound export memory while preserving small handwriting.
    const k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const out = document.createElement('canvas');
    out.width = Math.round(sw * k); out.height = Math.round(sh * k);
    const octx = out.getContext('2d');
    octx.imageSmoothingQuality = 'high';
    octx.fillStyle = '#fff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    // Накладаємо написане від руки — саме воно й має піти на перевірку разом із вправою.
    const ink = wrapper.querySelector('.ink-layer');
    if (ink && ink.width === canvas.width) {
        octx.drawImage(ink, sx, sy, sw, sh, 0, 0, out.width, out.height);
    }
    // PNG без втрат також підтримується ClipboardItem.
    return out.toDataURL('image/png');
}

async function checkExerciseImage(dataUrl, question = '') {
    const task = beginAsyncTask('ask');
    const requestId = ++askRequestSeq;   // panel ownership, see settleCancelledAskRequest (js/grammar-svo.js)
    // Retry resends the same question with the same image, once: the attachment counts as sending again.
    const retry = () => {
        if (askAttachment && askAttachment.dataUrl === dataUrl) askAttachment.sending = true;
        checkExerciseImage(dataUrl, question);
    };
    cancelAsyncTasks(['panelTranslate']);
    els.askPanel.classList.remove('loading', 'ready');
    const langName = explainLangName();
    els.askPanel.classList.add('expanded', 'loading');
    els.askContent.replaceChildren(askRequestView(requestId, aiLoadingHtml(t(question ? 'generating' : 'checking'), question)));
    // Запит навмисно короткий: кожен зайвий рядок інструкції — це витрачені токени,
    // а їхній ліміт тут головне обмеження.
    const prompt = question
        ? `${question}\n\nЗображення — фрагмент сторінки книги, яку читає користувач. Відповідай ${langName}, HTML без markdown, стисло.${languageNormNote(langName)}`
        : `Вправа з підручника, відповіді вписані учнем. Відповідай ${langName}, HTML без markdown.${languageNormNote(langName)}
Для кожної відповіді один рядок: відповідь — ✅ або ❌ — правильний варіант і правило (3–5 слів).
Наприкінці: <b>підсумок</b> N/M. Нерозбірливе познач як «?». Без вступу й без повторення завдання.`;
    try {
        const out = await callAIVision(prompt, dataUrl, task.signal, { anyPosition: true });
        if (!task.current()) { settleCancelledCrop(); return; }
        els.askPanel.classList.remove('loading'); els.askPanel.classList.add('ready');
        els.askContent.innerHTML = safeHtml(out, true);
        if (askAttachment && askAttachment.dataUrl === dataUrl) clearAskAttachment();   // answered: not re-sent later
    } catch (err) {
        if (isAskAbort(err, task)) { settleCancelledCrop(); return; }
        els.askPanel.classList.remove('loading');
        if (askAttachment && askAttachment.dataUrl === dataUrl) askAttachment.sending = false;
        // The attachment stays; Retry resends the same question with the same image.
        els.askContent.replaceChildren(aiErrorView(err.message || t('error'), retry, err));
    }
    // Cancelled: leave "generating" (unless a newer Ask request owns the panel); the crop stays attached and can
    // be sent again -- by Retry or by Send.
    function settleCancelledCrop() {
        if (settleCancelledAskRequest(task, requestId, retry) && askAttachment && askAttachment.dataUrl === dataUrl) askAttachment.sending = false;
    }
}
