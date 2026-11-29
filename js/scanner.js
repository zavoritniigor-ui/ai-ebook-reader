// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* Сканер документів (власник, 2026-10-30: «застосунок сканер, який з фото робить зручні формати для друку»).
 * Фото з камери чи галереї → краї аркуша (знаходяться самі, кути можна підправити пальцем) → вирівнювання перспективи →
 * покращення («Кольоровий» — білий папір без тіней, кольори тексту, печаток і маркера лишаються; «Ч/Б», «Сірий»; «Оригінал» — фото як є) → PDF (A4, Letter або за розміром фото),
 * JPG чи PNG; друк, «Поділитися», зберегти на пристрій, відкрити в читалці.
 * Обробка на пристрої або явний вибір GPU-сервера. Нічого не зберігається між сеансами. Локальний PDF складає
 * scanBuildPdf, кілька JPG/PNG пакуються в ZIP (JSZip, уже є в застосунку). */
Object.assign(I18N, {
    scanEngine: { uk: 'Де обробляти фото', en: 'Where to process photos', fr: 'Où traiter les photos', ru: 'Где обрабатывать фото', es: 'Dónde procesar las fotos' },
    scanDevice: { uk: 'На цьому пристрої', en: 'On this device', fr: 'Sur cet appareil', ru: 'На этом устройстве', es: 'En este dispositivo' },
    scanServer: { uk: 'На OCR-сервері', en: 'On the OCR server', fr: 'Sur le serveur OCR', ru: 'На OCR-сервере', es: 'En el servidor OCR' },
    scanServerPrivacy: { uk: 'Оригінали вибраних фото надсилаються через HTTPS на OCR-сервер власника Reader лише після натискання дії. Сервер повертає PDF з текстом англійською та французькою.', en: 'Selected original photos are sent over HTTPS to the Reader owner’s OCR server only when you choose an export action. It returns a PDF with English and French text.', fr: 'Les photos originales sélectionnées sont envoyées en HTTPS au serveur OCR du propriétaire de Reader uniquement lors de l’export. Il renvoie un PDF avec le texte anglais et français.', ru: 'Оригиналы выбранных фото отправляются по HTTPS на OCR-сервер владельца Reader только при экспорте. Он возвращает PDF с английским и французским текстом.', es: 'Las fotos originales seleccionadas se envían por HTTPS al servidor OCR del propietario de Reader solo al exportar. Devuelve un PDF con texto inglés y francés.' },
    scanDewarp: { uk: 'Випрямляти вигин сторінки (експериментально)', en: 'Flatten page curvature (experimental)', fr: 'Aplatir la courbure (expérimental)', ru: 'Выпрямлять изгиб страницы (экспериментально)', es: 'Aplanar la curvatura (experimental)' },
    scanServerBusy: { uk: 'OCR на сервері: сторінка {n} з {total}…', en: 'Server OCR: page {n} of {total}…', fr: 'OCR serveur : page {n} sur {total}…', ru: 'OCR на сервере: страница {n} из {total}…', es: 'OCR del servidor: página {n} de {total}…' },
    scanServerUnavailable: { uk: 'OCR-сервер ще не налаштовано. Виберіть обробку на пристрої або спробуйте пізніше.', en: 'The OCR server is not configured yet. Choose on-device processing or try later.', fr: 'Le serveur OCR n’est pas encore configuré. Choisissez le traitement local ou réessayez plus tard.', ru: 'OCR-сервер ещё не настроен. Выберите обработку на устройстве или попробуйте позже.', es: 'El servidor OCR aún no está configurado. Elija el procesamiento local o inténtelo más tarde.' },
    scanServerOffline: { uk: 'Немає зв’язку з OCR-сервером. Перевірте інтернет і чи працює сервер.', en: 'Cannot reach the OCR server. Check your internet connection and that the server is running.', fr: 'Serveur OCR inaccessible. Vérifiez Internet et que le serveur fonctionne.', ru: 'Нет связи с OCR-сервером. Проверьте интернет и работу сервера.', es: 'No se puede conectar con el servidor OCR. Compruebe Internet y que el servidor esté encendido.' },
    scanServerLimit: { uk: 'Для сервера виберіть до 20 фото, кожне до 20 МіБ.', en: 'Select up to 20 photos, each up to 20 MiB, for the server.', fr: 'Sélectionnez au plus 20 photos de 20 Mio maximum pour le serveur.', ru: 'Для сервера выберите до 20 фото, каждое до 20 МиБ.', es: 'Seleccione hasta 20 fotos de hasta 20 MiB para el servidor.' },
    scanServerRetry: { uk: 'OCR-сервер зайнятий. Спробуйте ще раз трохи пізніше.', en: 'The OCR server is busy. Try again shortly.', fr: 'Le serveur OCR est occupé. Réessayez bientôt.', ru: 'OCR-сервер занят. Попробуйте чуть позже.', es: 'El servidor OCR está ocupado. Inténtelo de nuevo en breve.' },
    scanServerImage: { uk: 'Сервер не зміг обробити фото або рамку. Перевірте формат і кути сторінки.', en: 'The server could not process a photo or its frame. Check the image format and page corners.', fr: 'Le serveur ne peut pas traiter une photo ou son cadre. Vérifiez le format et les coins.', ru: 'Сервер не смог обработать фото или рамку. Проверьте формат и углы страницы.', es: 'El servidor no pudo procesar una foto o su marco. Compruebe el formato y las esquinas.' },
    mScan: { uk: 'Сканер документів', en: 'Document scanner', fr: 'Scanner de documents', ru: 'Сканер документов', zh: '文档扫描', ko: '문서 스캐너', hi: 'दस्तावेज़ स्कैनर', ga: 'Scanóir doiciméad' },
    mScanDesc: { uk: 'Фото сторінок → PDF для друку, JPG чи PNG', en: 'Photos of pages → PDF for printing, JPG or PNG', fr: 'Photos de pages → PDF à imprimer, JPG ou PNG',
                 ru: 'Фото страниц → PDF для печати, JPG или PNG', zh: '页面照片 → 可打印的 PDF、JPG 或 PNG', ko: '페이지 사진 → 인쇄용 PDF, JPG 또는 PNG',
                 hi: 'पृष्ठों की फ़ोटो → प्रिंट के लिए PDF, JPG या PNG', ga: 'Grianghraif leathanach → PDF le priontáil, JPG nó PNG' },
    wheelScan: { uk: 'Сканер', en: 'Scanner', fr: 'Scanner', ru: 'Сканер', zh: '扫描', ko: '스캐너', hi: 'स्कैनर', ga: 'Scanóir' },
    scanTitle: { uk: '📷 Сканер документів', en: '📷 Document scanner', fr: '📷 Scanner de documents', ru: '📷 Сканер документов' },
    scanCamera: { uk: '📷 Зняти', en: '📷 Take photo', fr: '📷 Photographier', ru: '📷 Снять' },
    scanCameraNext: { uk: '📷 Наступна сторінка', en: '📷 Next page', fr: '📷 Page suivante', ru: '📷 Следующая страница' },
    scanAllFilter: { uk: 'Для всіх сторінок:', en: 'For all pages:', fr: 'Pour toutes les pages :', ru: 'Для всех страниц:' },
    scanOcr: { uk: '🔤 Розпізнати текст — PDF стане клікабельним', en: '🔤 Recognise text — the PDF becomes clickable', fr: '🔤 Reconnaître le texte — le PDF devient cliquable', ru: '🔤 Распознать текст — PDF станет кликабельным' },
    scanOcrLang: { uk: 'Мова тексту', en: 'Text language', fr: 'Langue du texte', ru: 'Язык текста' },
    scanOcrBusy: { uk: 'Розпізнавання тексту {n} з {total}…', en: 'Recognising text {n} of {total}…', fr: 'Reconnaissance du texte {n} sur {total}…', ru: 'Распознавание текста {n} из {total}…' },
    scanOcrFailed: { uk: 'Текст не розпізнано — PDF буде без нього.', en: 'Text was not recognised — the PDF will be without it.', fr: 'Texte non reconnu — le PDF sera sans texte.', ru: 'Текст не распознан — PDF будет без него.' },
    scanJpgOne: { uk: 'JPG · усі сторінки одним зображенням', en: 'JPG · all pages as one image', fr: 'JPG · toutes les pages en une image', ru: 'JPG · все страницы одним изображением' },
    scanGallery: { uk: '🖼 З галереї', en: '🖼 From gallery', fr: '🖼 Depuis la galerie', ru: '🖼 Из галереи' },
    scanCameraAsking: { uk: 'Камера не відкрилася — прошу дозвіл на камеру…', en: 'The camera did not open — asking for camera permission…', fr: 'L’appareil photo ne s’est pas ouvert — demande d’autorisation…', ru: 'Камера не открылась — запрашиваю разрешение на камеру…' },
    scanCameraAllowed: { uk: '✅ Камеру дозволено — натисніть «📷 Зняти» ще раз.', en: '✅ Camera allowed — tap «📷 Take photo» again.', fr: '✅ Appareil photo autorisé — touchez «📷 Photographier» à nouveau.', ru: '✅ Камера разрешена — нажмите «📷 Снять» ещё раз.' },
    scanCameraSilent: { uk: 'Камера не відкрилася — браузерові не дано дозволу на камеру. Android: Налаштування → Додатки → Chrome → Дозволи → Камера → Дозволити; у Chrome: ⋮ → Налаштування → Налаштування сайтів → Камера. Поки що можна зняти камерою телефона й додати кнопкою «🖼 З галереї».',
        en: 'The camera did not open — the browser has no camera permission. Android: Settings → Apps → Chrome → Permissions → Camera → Allow; in Chrome: ⋮ → Settings → Site settings → Camera. Meanwhile, take the photo with the camera app and add it with «🖼 From gallery».',
        fr: 'L’appareil photo ne s’est pas ouvert — le navigateur n’a pas l’autorisation. Android : Paramètres → Applications → Chrome → Autorisations → Appareil photo → Autoriser ; dans Chrome : ⋮ → Paramètres → Paramètres des sites → Appareil photo. En attendant, prenez la photo avec l’appareil et ajoutez-la avec «🖼 Depuis la galerie».',
        ru: 'Камера не открылась — у браузера нет разрешения на камеру. Android: Настройки → Приложения → Chrome → Разрешения → Камера → Разрешить; в Chrome: ⋮ → Настройки → Настройки сайтов → Камера. Пока можно снять камерой телефона и добавить кнопкой «🖼 Из галереи».' },
    scanEmpty: { uk: 'Зніміть сторінку або виберіть фото з галереї. Береться усе фото; рамку можна змінити, відкривши сторінку (✎).',
                 en: 'Take a photo of a page or pick photos from the gallery. The whole photo is used; open a page (✎) to change its frame.',
                 fr: 'Photographiez une page ou choisissez des photos dans la galerie. La photo entière est utilisée ; ouvrez une page (✎) pour changer son cadre.',
                 ru: 'Снимите страницу или выберите фото из галереи. Берётся всё фото; рамку можно изменить, открыв страницу (✎).' },
    scanSelectAll: { uk: '☑ Вибрати всі', en: '☑ Select all', fr: '☑ Tout sélectionner', ru: '☑ Выбрать все' },
    scanSelectNone: { uk: '☐ Зняти вибір', en: '☐ Clear selection', fr: '☐ Tout désélectionner', ru: '☐ Снять выбор' },
    scanSelected: { uk: 'Вибрано: {n} з {total}', en: 'Selected: {n} of {total}', fr: 'Sélection : {n} sur {total}', ru: 'Выбрано: {n} из {total}' },
    scanSelect: { uk: 'Вибрати сторінку', en: 'Select page', fr: 'Sélectionner la page', ru: 'Выбрать страницу' },
    scanForSelected: { uk: 'Для вибраних:', en: 'For selected:', fr: 'Pour la sélection :', ru: 'Для выбранных:' },
    scanDeleteSelected: { uk: '🗑 Вибрані', en: '🗑 Selected', fr: '🗑 Sélection', ru: '🗑 Выбранные' },
    scanNup: { uk: 'Сторінок на аркуш', en: 'Pages per sheet', fr: 'Pages par feuille', ru: 'Страниц на лист' },
    scanNupN: { uk: '{n} на аркуш', en: '{n} per sheet', fr: '{n} par feuille', ru: '{n} на лист' },
    scanPrivacy: { uk: 'Фото обробляються на цьому пристрої й нікуди не надсилаються.', en: 'Photos are processed on this device and are not sent anywhere.',
                   fr: 'Les photos sont traitées sur cet appareil et ne sont envoyées nulle part.', ru: 'Фото обрабатываются на этом устройстве и никуда не отправляются.' },
    scanProcessing: { uk: 'Обробка {n} з {total}…', en: 'Processing {n} of {total}…', fr: 'Traitement {n} sur {total}…', ru: 'Обработка {n} из {total}…' },
    scanPage: { uk: 'Сторінка {n}', en: 'Page {n}', fr: 'Page {n}', ru: 'Страница {n}' },
    scanPages: { uk: 'Сторінок: {n}', en: 'Pages: {n}', fr: 'Pages : {n}', ru: 'Страниц: {n}' },
    scanEdit: { uk: 'Обрізати й покращити', en: 'Crop and enhance', fr: 'Recadrer et améliorer', ru: 'Обрезать и улучшить' },
    scanDelete: { uk: 'Видалити сторінку', en: 'Delete page', fr: 'Supprimer la page', ru: 'Удалить страницу' },
    scanMoveLeft: { uk: 'Перемістити раніше', en: 'Move earlier', fr: 'Déplacer avant', ru: 'Переместить раньше' },
    scanMoveRight: { uk: 'Перемістити пізніше', en: 'Move later', fr: 'Déplacer après', ru: 'Переместить позже' },
    scanCorners: { uk: 'Перетягніть кути до країв аркуша', en: 'Drag the corners to the edges of the sheet', fr: 'Faites glisser les coins vers les bords de la feuille', ru: 'Перетащите углы к краям листа' },
    scanFull: { uk: 'Усе фото', en: 'Whole photo', fr: 'Photo entière', ru: 'Всё фото' },
    scanRotL: { uk: 'Повернути ліворуч', en: 'Rotate left', fr: 'Pivoter à gauche', ru: 'Повернуть влево' },
    scanRotR: { uk: 'Повернути праворуч', en: 'Rotate right', fr: 'Pivoter à droite', ru: 'Повернуть вправо' },
    scanDone: { uk: 'Готово', en: 'Done', fr: 'Terminé', ru: 'Готово' },
    scanCancel: { uk: 'Скасувати', en: 'Cancel', fr: 'Annuler', ru: 'Отмена' },
    scanFilterOrig: { uk: 'Оригінал', en: 'Original', fr: 'Original', ru: 'Оригинал' },
    scanFilterDoc: { uk: 'Кольоровий', en: 'Colour', fr: 'Couleur', ru: 'Цветной' },
    scanFilterBw: { uk: 'Ч/Б', en: 'B/W', fr: 'N/B', ru: 'Ч/Б' },
    scanFilterGray: { uk: 'Сірий', en: 'Grey', fr: 'Gris', ru: 'Серый' },
    scanFormat: { uk: 'Формат файлу', en: 'File format', fr: 'Format du fichier', ru: 'Формат файла' },
    scanPdfA4: { uk: 'PDF · A4', en: 'PDF · A4', fr: 'PDF · A4', ru: 'PDF · A4' },
    scanPdfLetter: { uk: 'PDF · Letter (США)', en: 'PDF · Letter (US)', fr: 'PDF · Letter (US)', ru: 'PDF · Letter (США)' },
    scanPdfFit: { uk: 'PDF · за розміром фото', en: 'PDF · photo size', fr: 'PDF · taille de la photo', ru: 'PDF · по размеру фото' },
    scanJpg: { uk: 'JPG (картинки)', en: 'JPG (images)', fr: 'JPG (images)', ru: 'JPG (картинки)' },
    scanPng: { uk: 'PNG (картинки)', en: 'PNG (images)', fr: 'PNG (images)', ru: 'PNG (картинки)' },
    scanPrint: { uk: '🖨 Друк', en: '🖨 Print', fr: '🖨 Imprimer', ru: '🖨 Печать' },
    scanShare: { uk: '📤 Поділитися', en: '📤 Share', fr: '📤 Partager', ru: '📤 Поделиться' },
    scanSave: { uk: '⬇ Зберегти', en: '⬇ Save', fr: '⬇ Enregistrer', ru: '⬇ Сохранить' },
    scanOpen: { uk: '📖 Відкрити в читалці', en: '📖 Open in the reader', fr: '📖 Ouvrir dans la liseuse', ru: '📖 Открыть в читалке' },
    scanClear: { uk: 'Очистити', en: 'Clear', fr: 'Effacer', ru: 'Очистить' },
    scanClearSure: { uk: 'Ще раз — і все зникне', en: 'Tap again to clear all', fr: 'Encore une fois pour tout effacer', ru: 'Ещё раз — и всё исчезнет' },
    scanSaved: { uk: 'Збережено.', en: 'Saved.', fr: 'Enregistré.', ru: 'Сохранено.' },
    scanSavedDownloads: { uk: 'Збережено в «Завантаження».', en: 'Saved to Downloads.', fr: 'Enregistré dans Téléchargements.', ru: 'Сохранено в «Загрузки».' },
    scanBadImage: { uk: 'Не вдалося відкрити фото «{name}». Спробуйте JPG або PNG.', en: 'Could not open the photo «{name}». Try JPG or PNG.',
                    fr: 'Impossible d’ouvrir la photo « {name} ». Essayez JPG ou PNG.', ru: 'Не удалось открыть фото «{name}». Попробуйте JPG или PNG.' },
    scanHeic: { uk: 'Фото «{name}» у форматі HEIC — браузер його не відкриває. У налаштуваннях камери виберіть JPEG (або «Найсумісніший»).',
                en: 'The photo «{name}» is HEIC, which the browser cannot open. Set the camera to JPEG («Most compatible»).',
                fr: 'La photo « {name} » est au format HEIC, que le navigateur ne sait pas ouvrir. Réglez l’appareil photo sur JPEG (« Le plus compatible »).',
                ru: 'Фото «{name}» в формате HEIC — браузер его не открывает. В настройках камеры выберите JPEG («Наиболее совместимый»).' },
    scanTooBig: { uk: 'Фото «{name}» не вмістилося в пам\'ять телефону навіть зменшеним. Додайте його окремо або закрийте інші вкладки й застосунки.',
                  en: 'The photo «{name}» did not fit in the phone\'s memory even reduced. Add it on its own, or close other tabs and apps.',
                  fr: 'La photo « {name} » n’a pas tenu dans la mémoire du téléphone, même réduite. Ajoutez-la seule ou fermez d’autres onglets et applis.',
                  ru: 'Фото «{name}» не поместилось в память телефона даже уменьшенным. Добавьте его отдельно или закройте другие вкладки и приложения.' },
    scanFailed: { uk: 'Не вдалося створити файл. Спробуйте ще раз.', en: 'Could not create the file. Try again.', fr: 'Impossible de créer le fichier. Réessayez.', ru: 'Не удалось создать файл. Попробуйте ещё раз.' }
});

// Фото зменшується до SCAN_WORK_SIDE перед обробкою (аркуш на фото 12 МП лишається ~250 dpi для A4), готова сторінка —
// до SCAN_OUT_SIDE (A4 при ~280 dpi). На телефоні з малою пам'яттю (navigator.deviceMemory ≤ 4 ГБ) — менше: повнорозмірне
// фото, вирівняна копія й маски разом займають сотні МБ, і браузер на другому-третьому фото серії відмовляв у полотні.
// Телефон теж: власник (2026-11-01) — «сканер лягає, коли додати багато фото». Android повідомляє deviceMemory до 8 ГБ навіть
// на телефоні, де вкладці дістається кілька сотень МБ, а в режимі «версія для комп'ютера» ще й видає себе за Linux; тож
// дотиковий екран із грубим вказівником — теж «мало пам'яті». 2600 px — це ~220 dpi для A4, розпізнавання бере 2200.
const SCAN_LOW_MEMORY = typeof navigator !== 'undefined' && ((navigator.deviceMemory > 0 && navigator.deviceMemory <= 4)
    || (navigator.maxTouchPoints > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches));
const SCAN_WORK_SIDE = SCAN_LOW_MEMORY ? 3000 : 4000;
const SCAN_OUT_SIDE = SCAN_LOW_MEMORY ? 2600 : 3300;
const SCAN_RETRY_SIDE = 2000;   // друга спроба для фото, якому не вистачило пам'яті (A4 ~170 dpi — читається й розпізнається)   // A4 при ~220 dpi — для друку й читання досить
const SCAN_FILTERS = [['doc', 'scanFilterDoc'], ['bw', 'scanFilterBw'], ['gray', 'scanFilterGray'], ['orig', 'scanFilterOrig']];
const SCAN_FORMATS = [['pdf-a4', 'scanPdfA4'], ['pdf-letter', 'scanPdfLetter'], ['pdf-fit', 'scanPdfFit'], ['jpg', 'scanJpg'], ['jpg-one', 'scanJpgOne'], ['png', 'scanPng']];
// Сторінка: { file, corners: [[x,y]×4] частки фото (ЛВ, ПВ, ПН, ЛН), rotation (0/90/180/270), filter, out: JPEG Blob, w, h, thumb: blob-URL }.
const scanState = { pages: [], busy: false, edit: null, nextId: 1, controller: null };
function scanEl(id) { return document.getElementById(id); }
function scanUsesServer() { return scanEl('scan-engine')?.value === 'server'; }
function scanWorkSide() { return scanUsesServer() ? 1000 : SCAN_WORK_SIDE; }
// З чим працюють «Для всіх», друк і збереження: позначені галочкою сторінки, а коли жодної не позначено — усі
// (власник, 2026-11-01: «обробити усі фото, лише відмітивши їх після завантаження»).
function scanTargets() { const chosen = scanState.pages.filter(p => p.selected); return chosen.length ? chosen : scanState.pages; }
function scanNup() { const v = +(scanEl('scan-nup')?.value || 1); return SCAN_NUP.includes(v) ? v : 1; }
function scanStored(key, fallback, allowed) { try { const v = localStorage.getItem(key); return allowed.some(([k]) => k === v) ? v : fallback; } catch (e) { return fallback; } }
function scanStore(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

// ---------- обробка зображення ----------
// Фото (з поворотом за EXIF) → canvas, довша сторона не більша за maxSide.
async function scanLoad(file, maxSide) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
        const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * k)); canvas.height = Math.max(1, Math.round(bitmap.height * k));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas;
    } finally { bitmap.close(); }
}
function scanLuma(data, n) {
    const out = new Uint8ClampedArray(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
    return out;
}
const SCAN_FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
// Рамка нової сторінки — усе фото (власник, 2026-11-01: «прибрати автоматичне розпізнавання країв, це не працює; має
// виділятися усе фото, а рамку я зміню, якщо захочу»). Пошук країв (маски, опукла оболонка, найбільший чотирикутник)
// прибрано разом з кнопкою «Знайти краї»: рамку тепер ставить лише сам читач у редакторі.
// Гомографія, що переводить точки прямокутника 0..w×0..h (результат) у чотирикутник на фото: розв'язок 8 рівнянь.
function scanHomography(w, h, quad) {
    const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [];
    for (let i = 0; i < 4; i++) {
        const [u, v] = src[i], [x, y] = quad[i];
        A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]);
        A.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]);
    }
    for (let c = 0; c < 8; c++) {
        let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        [A[c], A[p]] = [A[p], A[c]];
        for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    return [...A.map((row, i) => row[8] / row[i]), 1];
}
const scanDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Вирівнювання: чотирикутник аркуша → прямокутник (білінійна вибірка), розмір — за довжинами сторін аркуша на фото.
// Читаються лише пікселі прямокутника навколо аркуша (не все фото), а з release полотно фото звільняється одразу після
// цього: раніше фото, його повна копія в пам'яті JS і вирівняна сторінка жили водночас — найвищий пік пам'яті сканера.
function scanWarp(canvas, corners, release = false) {
    const quad = corners.map(([x, y]) => [x * canvas.width, y * canvas.height]);
    let ow = Math.max(scanDist(quad[0], quad[1]), scanDist(quad[3], quad[2]));
    let oh = Math.max(scanDist(quad[0], quad[3]), scanDist(quad[1], quad[2]));
    const k = Math.min(1, SCAN_OUT_SIDE / Math.max(ow, oh));
    ow = Math.max(16, Math.round(ow * k)); oh = Math.max(16, Math.round(oh * k));
    const H = scanHomography(ow, oh, quad);
    const bx = Math.max(0, Math.floor(Math.min(...quad.map(q => q[0]))) - 1), by = Math.max(0, Math.floor(Math.min(...quad.map(q => q[1]))) - 1);
    const sw = Math.min(canvas.width, Math.ceil(Math.max(...quad.map(q => q[0]))) + 2) - bx, sh = Math.min(canvas.height, Math.ceil(Math.max(...quad.map(q => q[1]))) + 2) - by;
    const src = canvas.getContext('2d', { willReadFrequently: true }).getImageData(bx, by, Math.max(1, sw), Math.max(1, sh)).data;
    if (release) canvas.width = canvas.height = 0;
    const out = new ImageData(ow, oh), d = out.data;
    for (let v = 0, o = 0; v < oh; v++) {
        for (let u = 0; u < ow; u++, o += 4) {
            const z = H[6] * u + H[7] * v + 1;
            let x = (H[0] * u + H[1] * v + H[2]) / z - .5 - bx, y = (H[3] * u + H[4] * v + H[5]) / z - .5 - by;   // у вирізаному прямокутнику
            x = x < 0 ? 0 : x > sw - 1.001 ? sw - 1.001 : x; y = y < 0 ? 0 : y > sh - 1.001 ? sh - 1.001 : y;
            const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
            const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
            for (let c = 0; c < 3; c++) {
                const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx, bot = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
                d[o + c] = top + (bot - top) * fy;
            }
            d[o + 3] = 255;
        }
    }
    return out;
}
// Яскравість «паперу» навколо кожної точки: максимум у клітинках сітки (текст темніший — він не потрапляє), згладжений.
function scanBackground(lum, w, h) {
    const cell = Math.max(8, Math.round(Math.min(w, h) / 40)), gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
    let grid = new Float32Array(gw * gh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = ((y / cell) | 0) * gw + ((x / cell) | 0), v = lum[y * w + x]; if (v > grid[g]) grid[g] = v; }
    // Максимум ще й серед сусідів (±3 клітинки, ≈⅙ сторінки): печатка, маркер чи фото на сторінці більші за клітинку, і без
    // цього їх самих було б узято за «папір» — кольори вибілювалися б (червона печатка ставала рожевою).
    const R = 3, wide = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        let m = 0;
        for (let yy = Math.max(0, gy - R); yy <= Math.min(gh - 1, gy + R); yy++) for (let xx = Math.max(0, gx - R); xx <= Math.min(gw - 1, gx + R); xx++) if (grid[yy * gw + xx] > m) m = grid[yy * gw + xx];
        wide[gy * gw + gx] = m;
    }
    grid = wide;
    for (let pass = 0; pass < 2; pass++) {
        const next = new Float32Array(gw * gh);
        for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
            let s = 0, n = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = gy + dy, xx = gx + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) { s += grid[yy * gw + xx]; n++; } }
            next[gy * gw + gx] = Math.max(grid[gy * gw + gx] * .5 + s / n * .5, 24);
        }
        grid = next;
    }
    return { grid, gw, gh, cell };
}
function scanBgAt(bg, x, y) {
    const gx = Math.min(bg.gw - 1.001, Math.max(0, x / bg.cell - .5)), gy = Math.min(bg.gh - 1.001, Math.max(0, y / bg.cell - .5));
    const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, x1 = Math.min(bg.gw - 1, x0 + 1), y1 = Math.min(bg.gh - 1, y0 + 1), g = bg.grid;
    const top = g[y0 * bg.gw + x0] * (1 - fx) + g[y0 * bg.gw + x1] * fx, bot = g[y1 * bg.gw + x0] * (1 - fx) + g[y1 * bg.gw + x1] * fx;
    return top * (1 - fy) + bot * fy;
}
// «Кольоровий» (filter 'doc'): колір кожної точки ділиться на яскравість паперу навколо неї — тіні й жовтизна зникають, фон стає білим,
// текст і кольорові позначки лишаються. «Ч/Б» — те саме, потім поріг. «Сірий» — лише яскравість.
function scanFilter(img, mode) {
    if (mode === 'orig') return img;
    const { width: w, height: h, data: d } = img, n = w * h;
    const lum = scanLuma(d, n);
    if (mode === 'gray') { for (let i = 0, j = 0; i < n; i++, j += 4) d[j] = d[j + 1] = d[j + 2] = lum[i]; return img; }
    const bg = scanBackground(lum, w, h);
    const paper = [0, 0, 0]; let papers = 0;
    for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0; x < w; x++, i++) {
            const j = i * 4, f = 255 / scanBgAt(bg, x, y);
            if (mode === 'bw') { const v = lum[i] * f; d[j] = d[j + 1] = d[j + 2] = v < 175 ? 0 : 255; continue; }
            for (let c = 0; c < 3; c++) d[j + c] = d[j + c] * f;
            if (lum[i] * f > 225) { paper[0] += d[j]; paper[1] += d[j + 1]; paper[2] += d[j + 2]; papers++; }
        }
    }
    if (mode === 'bw') return img;
    // Баланс білого: папір під жовтою лампою чи в синій тіні стає білим, а не кремовим; далі — трохи контрасту тексту.
    const gain = paper.map(s => papers ? Math.min(1.4, 255 / Math.max(1, s / papers)) : 1);
    for (let j = 0; j < d.length; j += 4) for (let c = 0; c < 3; c++) { const v = d[j + c] * gain[c]; d[j + c] = v >= 246 ? 255 : (v - 12) * 1.06; }
    return img;
}
function scanRotate(img, rotation) {
    const src = document.createElement('canvas'); src.width = img.width; src.height = img.height;
    src.getContext('2d').putImageData(img, 0, 0);
    if (!rotation) return src;
    const out = document.createElement('canvas'), turn = rotation % 180 !== 0;
    out.width = turn ? src.height : src.width; out.height = turn ? src.width : src.height;
    const ctx = out.getContext('2d');
    ctx.translate(out.width / 2, out.height / 2); ctx.rotate(rotation * Math.PI / 180); ctx.drawImage(src, -src.width / 2, -src.height / 2);
    src.width = 0;
    return out;
}
const scanBlob = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('encode')), type, quality));
// Готова сторінка: вирівняна, покращена, повернута → JPEG і мініатюра. source — уже завантажене фото (у редакторі).
// release: source більше не потрібне (додавання фото) — його полотно звільняється, щойно пікселі аркуша прочитано.
async function scanRender(page, source = null, release = false) {
    const previewOnly = scanUsesServer();
    const canvas = source || await scanLoad(page.file, scanWorkSide());
    try {
        const out = scanRotate(scanFilter(scanWarp(canvas, page.corners, release || !source), page.filter), page.rotation);
        page.out = await scanBlob(out, 'image/jpeg', page.filter === 'bw' ? 0.82 : 0.88);
        page.w = out.width; page.h = out.height;
        page.previewOnly = previewOnly;
        const k = 240 / Math.max(out.width, out.height), thumb = document.createElement('canvas');
        thumb.width = Math.max(1, Math.round(out.width * k)); thumb.height = Math.max(1, Math.round(out.height * k));
        thumb.getContext('2d').drawImage(out, 0, 0, thumb.width, thumb.height);
        if (page.thumb) URL.revokeObjectURL(page.thumb);
        page.thumb = URL.createObjectURL(await scanBlob(thumb, 'image/jpeg', 0.8));
        out.width = 0; thumb.width = 0;
    } finally { if (!source) canvas.width = 0; }
}

// ---------- PDF ----------
// Мінімальний PDF: кожна сторінка — одне JPEG-зображення (DCTDecode), уписане з полями й по центру.
// paper: 'a4' | 'letter' — орієнтація аркуша за сторінкою; 'fit' — аркуш у пропорціях фото, довша сторона як у A4.
// Кілька сторінок на аркуш (власник, 2026-11-01: «компонування щодо листка для друку — на один А4 кілька»). Для кожного
// аркуша (його nup сторінок) пробуються книжкова й альбомна орієнтація та кожна сітка стовпці×рядки = nup; береться та,
// де сторінки виходять найбільшими. nup = 1 — як раніше: майже квадратна сторінка лишається на книжковому аркуші.
const SCAN_NUP = [1, 2, 4, 6, 9];
function scanSheetLayout(pages, paper, nup) {
    const [a, b] = paper === 'letter' ? [612, 792] : [595.28, 841.89], margin = 18, gap = nup > 1 ? 12 : 0;
    let best = null;
    for (const [W, H] of [[a, b], [b, a]]) for (let cols = 1; cols <= nup; cols++) {
        if (nup % cols) continue;
        const rows = nup / cols, cw = (W - 2 * margin - gap * (cols - 1)) / cols, ch = (H - 2 * margin - gap * (rows - 1)) / rows;
        const area = pages.reduce((sum, p) => { const k = Math.min(cw / p.w, ch / p.h); return sum + p.w * k * p.h * k; }, 0);
        // Альбомний аркуш — лише коли він помітно (на 10%) краще: майже квадратна сторінка лишається на книжковому.
        if (!best || area > best.area * (W > H && best.W < best.H ? 1.1 : 1.0001)) best = { W, H, cols, rows, cw, ch, margin, gap, area };
    }
    return best;
}
// Місце кожної сторінки аркуша (у пунктах PDF, початок — лівий нижній кут): клітинки зліва направо, згори вниз, сторінка — по центру клітинки.
function scanSheetCells(sheet, paper, nup) {
    if (paper === 'fit') { const p = sheet[0], k = 841.89 / Math.max(p.w, p.h); return { W: p.w * k, H: p.h * k, cells: [{ p, k, x: 0, y: 0, dw: p.w * k, dh: p.h * k }] }; }
    const L = scanSheetLayout(sheet, paper, nup);
    return { W: L.W, H: L.H, cells: sheet.map((p, i) => {
        const col = i % L.cols, row = Math.floor(i / L.cols), k = Math.min(L.cw / p.w, L.ch / p.h), dw = p.w * k, dh = p.h * k;
        const cx = L.margin + col * (L.cw + L.gap), cyTop = L.H - L.margin - row * (L.ch + L.gap);
        return { p, k, dw, dh, x: cx + (L.cw - dw) / 2, y: cyTop - L.ch + (L.ch - dh) / 2 };
    }) };
}
async function scanBuildPdf(pages, paper, nup = 1) {
    nup = paper === 'fit' ? 1 : Math.max(1, nup | 0);
    const sheets = [];
    for (let i = 0; i < pages.length; i += nup) sheets.push(pages.slice(i, i + nup));
    const enc = new TextEncoder(), parts = [], offsets = [];
    let length = 0;
    const push = chunk => { const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk; parts.push(bytes); length += bytes instanceof Blob ? bytes.size : bytes.length; };
    const obj = (num, body) => { offsets[num] = length; push(`${num} 0 obj\n`); for (const b of [].concat(body)) push(b); push('\nendobj\n'); };
    const f = n => (Math.round(n * 100) / 100).toString();
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    // 3–6: невидимий шрифт текстового шару (якщо текст розпізнано): Type0 / Identity-H, код символу = його UTF-16, ToUnicode
    // повертає ті самі коди — PDF.js і будь-яка читалка дістають з нього текст, тож слова клікабельні й шукаються.
    // Номери об'єктів: на кожен аркуш — сторінка, її вміст і по зображенню на кожну сторінку скану.
    const FIRST = 7, nums = [];
    let next = FIRST;
    for (const sheet of sheets) { nums.push({ page: next, content: next + 1, images: sheet.map((_, j) => next + 2 + j) }); next += 2 + sheet.length; }
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${nums.map(n => `${n.page} 0 R`).join(' ')}] /Count ${sheets.length} >>`);
    obj(3, '<< /Type /Font /Subtype /Type0 /BaseFont /GlyphLessFont /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 6 0 R >>');
    obj(4, '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /GlyphLessFont /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /DW 500 /CIDToGIDMap /Identity >>');
    obj(5, '<< /Type /FontDescriptor /FontName /GlyphLessFont /Flags 5 /FontBBox [0 -200 500 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>');
    const ranges = [];
    for (let hi = 0; hi < 256; hi++) { if (hi >= 0xd8 && hi <= 0xdf) continue; const h = hi.toString(16).padStart(2, '0').toUpperCase(); ranges.push(`<${h}00> <${h}FF> <${h}00>`); }
    let bf = '';
    for (let i = 0; i < ranges.length; i += 100) { const chunk = ranges.slice(i, i + 100); bf += `${chunk.length} beginbfrange\n${chunk.join('\n')}\nendbfrange\n`; }   // не більше 100 в одному блоці
    const cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n'
        + '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' + bf
        + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
    obj(6, [`<< /Length ${cmap.length} >>\nstream\n`, cmap, '\nendstream']);
    const hex = text => { let h = ''; for (const ch of text) { const c = ch.codePointAt(0); if (c <= 0xffff && (c < 0xd800 || c > 0xdfff)) h += c.toString(16).padStart(4, '0'); } return h; };
    for (let si = 0; si < sheets.length; si++) {
        const { W, H, cells } = scanSheetCells(sheets[si], paper, nup), n = nums[si];
        let content = '', hasText = false;
        cells.forEach(({ p, k, x: ox, y: oy, dw, dh }, j) => {
            content += `${content ? '\n' : ''}q ${f(dw)} 0 0 ${f(dh)} ${f(ox)} ${f(oy)} cm /Im${j} Do Q`;
            // Невидимий текст (режим 3) точно над словами картинки: висота шрифту — висота рядка, ширина — розтягом Tz.
            const words = p.ocr && p.ocr.out === p.out ? p.ocr.words : [];
            if (!words.length) return;
            hasText = true;
            content += '\nBT 3 Tr';
            for (const wd of words) {
                const code = hex(wd.t); if (!code) continue;
                const fs = Math.max(1, (wd.ly1 - wd.ly0) * k), width = (wd.x1 - wd.x0) * k, natural = code.length / 4 * 0.5 * fs;
                const x = ox + wd.x0 * k, y = oy + dh - wd.ly1 * k + fs * 0.2;
                content += `\n/F1 ${f(fs)} Tf ${f(Math.max(1, 100 * width / natural))} Tz 1 0 0 1 ${f(x)} ${f(y)} Tm <${code}> Tj`;
            }
            content += '\nET';
        });
        const fonts = hasText ? ' /Font << /F1 3 0 R >>' : '', xobjects = n.images.map((num, j) => `/Im${j} ${num} 0 R`).join(' ');
        obj(n.page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Resources << /XObject << ${xobjects} >>${fonts} >> /Contents ${n.content} 0 R >>`);
        obj(n.content, [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
        // Сам Blob сторінки, а не його копія в пам'яті JS: на 30 сторінках це десятки МБ, і разом з готовим PDF — вдвічі більше.
        cells.forEach(({ p }, j) => obj(n.images[j], [`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.out.size} >>\nstream\n`, p.out, '\nendstream']));
    }
    const info = next;
    obj(info, '<< /Producer (AI E-book Reader scanner) >>');
    const xref = length;
    push(`xref\n0 ${info + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= info; i++) push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${info + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
}

// ---------- розпізнавання тексту (Tesseract, на пристрої) ----------
// Щоб PDF зі сканера був клікабельним, як книги з текстовим шаром: кожна сторінка розпізнається, і слова з їхніми рамками
// лягають у PDF невидимим текстом. Бібліотека й мовні дані — у vendor/tesseract-7.0.0 (завантажуються лише тут), фото
// нікуди не надсилаються. Результат кешується на сторінці, поки її зображення (page.out) те саме.
const SCAN_OCR_DIR = 'vendor/tesseract-7.0.0/', SCAN_OCR_SIDE = 2200;
const SCAN_OCR_LANGS = [['fra', 'Français'], ['eng', 'English'], ['ukr', 'Українська'], ['deu', 'Deutsch'], ['spa', 'Español']];
let scanOcrScript = null, scanOcrWorker = null, scanOcrWorkerLang = '';
function scanLoadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (!scanOcrScript) scanOcrScript = new Promise((resolve, reject) => {
        const el = document.createElement('script'); el.src = SCAN_OCR_DIR + 'tesseract.min.js';
        el.onload = resolve; el.onerror = () => { scanOcrScript = null; el.remove(); reject(new Error('ocr script')); };
        document.head.append(el);
    });
    return scanOcrScript;
}
// SIMD у WebAssembly (той самий байт-код перевірки, що в wasm-feature-detect): з ним розпізнавання помітно швидше.
function scanWasmSimd() {
    try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); }
    catch (e) { return false; }
}
async function scanOcrWorkerFor(lang) {
    await scanLoadTesseract();
    if (scanOcrWorker && scanOcrWorkerLang === lang) return scanOcrWorker;
    if (scanOcrWorker) { try { await scanOcrWorker.terminate(); } catch (e) {} scanOcrWorker = null; }
    const base = new URL(SCAN_OCR_DIR, document.baseURI).href;
    scanOcrWorker = await window.Tesseract.createWorker(lang, 1, {
        workerPath: base + 'worker.min.js', corePath: base + (scanWasmSimd() ? 'tesseract-core-simd-lstm.js' : 'tesseract-core-lstm.js'),
        langPath: base + 'lang', gzip: true, workerBlobURL: false
    });
    scanOcrWorkerLang = lang;
    return scanOcrWorker;
}
// Мова інтерфейсу — не мова сторінки: українець, що вчить французьку, фотографує французький текст, а модель ukr читає
// його кириличною кашею. Тому — мова книжки (вибрана вручну важливіша за метадані), а без неї французька модель: вона
// читає англійську так само добре, як eng, і зберігає акценти (виміряно 2026-11-27: fra 95/94, eng на французькій 88).
function scanOcrLangDefault() {
    const map = { uk: 'ukr', fr: 'fra', en: 'eng', de: 'deu', es: 'spa' };
    return map[state.bookLangManual] || map[state.bookLangMeta] || 'fra';
}
// ---------- розпізнавання тексту (PP-OCRv6, на пристрої) ----------
// Латинські мови читає PP-OCRv6 tiny (js/scan-ocr-worker.mjs, окремий модульний Worker): виміряно 2026-11-28 на 24
// сторінках Complete French і Par Ici — дотик у правильне слово на фото 94 % проти 61 % у Tesseract, на рівному скані
// 96 % проти 83 %; ціна — приблизно втричі довше на сторінку й одноразово ~10 МБ рушія та моделей. Кирилиці ця модель
// не знає, тож українську, як і раніше, читає Tesseract; він же — запасний шлях, якщо новий рушій не запуститься
// (старий браузер без модульних Worker чи WebAssembly SIMD).
const SCAN_PADDLE_WORKER = 'js/scan-ocr-worker.mjs?v=c7158a220fb9', SCAN_PADDLE_LANGS = new Set(['fra', 'eng', 'deu', 'spa']);
let scanPaddle = null, scanPaddleSeq = 0, scanPaddleBroken = false, scanPaddleWorked = false;
function scanPaddleCall(message, transfer = []) {
    if (!scanPaddle) {
        const worker = new Worker(SCAN_PADDLE_WORKER, { type: 'module' }), pending = new Map();
        const failAll = error => { for (const p of pending.values()) p.reject(error); pending.clear(); };
        worker.onmessage = ({ data }) => {
            const p = pending.get(data.id); if (!p) return;
            pending.delete(data.id); data.ok ? p.resolve(data) : p.reject(new Error(data.error));
        };
        worker.onerror = e => { e.preventDefault?.(); failAll(new Error('ocr worker: ' + (e.message || 'failed'))); };
        scanPaddle = { worker, pending, failAll };
    }
    const { worker, pending } = scanPaddle, id = ++scanPaddleSeq;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker.postMessage({ id, ...message }, transfer); });
}
function scanPaddleStop() {
    const p = scanPaddle; scanPaddle = null;
    if (p) { p.failAll(new Error('stopped')); p.worker.terminate(); }
}
// Ті самі слова, що й від Tesseract нижче: рамка слова з колонок CTC, ly0/ly1 — похила смуга рядка в точці слова.
async function scanPaddlePage(page) {
    const k = Math.min(1, SCAN_OCR_SIDE / Math.max(page.w, page.h));
    const bitmap = k < 1 ? await createImageBitmap(page.out, { resizeWidth: Math.round(page.w * k), resizeHeight: Math.round(page.h * k), resizeQuality: 'high' })
                         : await createImageBitmap(page.out);
    const back = page.w / bitmap.width;
    const { words } = await scanPaddleCall({ type: 'recognize', bitmap }, [bitmap]);
    return words.map(w => ({ t: w.t, x0: w.x0 * back, y0: w.y0 * back, x1: w.x1 * back, y1: w.y1 * back, ly0: w.ly0 * back, ly1: w.ly1 * back }));
}
// Слова сторінки з рамками в пікселях page.out; висота кожного слова — висота його рядка (рівний текстовий шар).
async function scanOcrPage(page, lang) {
    if (page.ocr && page.ocr.out === page.out && page.ocr.lang === lang) return;
    if (SCAN_PADDLE_LANGS.has(lang) && !scanPaddleBroken) {
        try { page.ocr = { out: page.out, lang, words: await scanPaddlePage(page) }; scanPaddleWorked = true; return; }
        catch (e) {
            // Рушій ні разу не запустився (немає модульних Worker, SIMD тощо) — далі все читає Tesseract. Якщо ж він уже
            // працював, Tesseract підхоплює лише цю сторінку, а наступна знову піде через PP-OCRv6 (новий Worker).
            console.warn('PP-OCRv6 failed, this page falls back to Tesseract:', e);
            if (!scanPaddleWorked && e.message !== 'stopped') scanPaddleBroken = true;   // зупинка scanOcrStop — не поломка
            scanPaddleStop();
        }
    }
    const worker = await scanOcrWorkerFor(lang);
    // Розпізнається зменшена копія (довша сторона до SCAN_OCR_SIDE, ~200 dpi для A4): текст читається так само, а на
    // телефоні це в кілька разів швидше й легше для пам'яті, ніж сторінка 3300 px. Рамки слів множаться назад.
    let image = page.out, back = 1;
    const k = SCAN_OCR_SIDE / Math.max(page.w, page.h);
    if (k < 1) {
        const bitmap = await createImageBitmap(page.out), canvas = document.createElement('canvas');
        canvas.width = Math.round(page.w * k); canvas.height = Math.round(page.h * k);
        const ctx = canvas.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
        try { image = await scanBlob(canvas, 'image/jpeg', 0.9); } finally { canvas.width = canvas.height = 0; }
        back = page.w / Math.round(page.w * k);
    }
    const { data } = await worker.recognize(image, {}, { blocks: true, text: false });
    const words = [];
    for (const block of data.blocks || []) for (const para of block.paragraphs || []) for (const line of para.lines || []) {
        const kept = (line.words || []).filter(w => (w.text || '').trim() && w.confidence >= 20);
        for (const [w, band] of scanWordBands(line, kept)) words.push({ t: w.text.trim(), x0: w.bbox.x0 * back, y0: w.bbox.y0 * back, x1: w.bbox.x1 * back, y1: w.bbox.y1 * back, ly0: band[0] * back, ly1: band[1] * back });
    }
    page.ocr = { out: page.out, lang, words };
}
// Смуга тексту (верх, низ) для кожного слова рядка. Рамка всього рядка не годиться: на фото, знятому під кутом, рядок
// похилий, його прямокутник заввишки у два-три рядки, і кожне слово текстового шару накривало сусідні рядки
// (власник, 2026-11-28, скріншот). Тому — похила лінія основи рядка в точці самого слова; висота над нею — медіана слів
// рядка (смуга однакова на весь рядок), під нею — чверть цієї висоти на хвостики j/p/q. Без лінії основи або коли вона
// не сходиться зі словом — власна рамка слова.
function scanWordBands(line, words) {
    const b = line.baseline, slope = b && b.x1 !== b.x0 ? (b.y1 - b.y0) / (b.x1 - b.x0) : null;
    const base = w => b.y0 + slope * ((w.bbox.x0 + w.bbox.x1) / 2 - b.x0);
    const own = w => [w, [w.bbox.y0, w.bbox.y1]];
    if (slope === null || !Number.isFinite(slope) || !words.length) return words.map(own);
    const above = words.map(w => base(w) - w.bbox.y0).sort((x, y) => x - y)[words.length >> 1];
    if (!(above > 0)) return words.map(own);
    return words.map(w => {
        const y = base(w), top = y - above, bottom = y + above * 0.25;
        return Math.min(bottom, w.bbox.y1) - Math.max(top, w.bbox.y0) < (w.bbox.y1 - w.bbox.y0) * 0.5 ? own(w) : [w, [top, bottom]];
    });
}
// Пам'ять WebAssembly розпізнавача лише росте й назад не віддається, тож на довгій серії робітник перезапускається кожні
// SCAN_OCR_RECYCLE сторінок, а після останньої — закривається (наступний експорт підніме його знову за секунду-дві).
const SCAN_OCR_RECYCLE = 8;
async function scanOcrStop() {
    scanPaddleStop();
    const worker = scanOcrWorker; scanOcrWorker = null; scanOcrWorkerLang = '';
    if (worker) { try { await worker.terminate(); } catch (e) {} }
}
async function scanOcrAll(lang, pages = scanState.pages) {
    try {
        for (let i = 0, done = 0; i < pages.length; i++) {
            scanStatus(t('scanOcrBusy').replace('{n}', i + 1).replace('{total}', pages.length));
            if (pages[i].ocr && pages[i].ocr.out === pages[i].out && pages[i].ocr.lang === lang) continue;
            if (done && done % SCAN_OCR_RECYCLE === 0) await scanOcrStop();
            // сторінка, яку не вдалося розпізнати, лишається без тексту; решта розпізнається далі
            try { await scanOcrPage(pages[i], lang); done++; } catch (e) { if (i === 0 && !window.Tesseract) throw e; }
        }
    } finally { await scanOcrStop(); }
}

// ---------- файли ----------
function scanBaseName() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `scan-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}
async function scanPageImage(page, type) {
    if (type === 'image/jpeg') return page.out;
    const bitmap = await createImageBitmap(page.out), canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height; canvas.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close();
    try { return await scanBlob(canvas, type); } finally { canvas.width = 0; }
}
// Усі сторінки одним довгим зображенням (одна під одною, однакової ширини, з тонким проміжком). Висота обмежена тим,
// що браузер ще може намалювати (SCAN_STITCH_MAX_SIDE): якщо сторінок багато, вони зменшуються.
const SCAN_STITCH_MAX_SIDE = 16000, SCAN_STITCH_MAX_PIXELS = 64e6;
async function scanStitch(pages) {
    const gap = 24;
    let width = Math.min(2000, Math.max(...pages.map(p => p.w)));
    const heightAt = w => pages.reduce((s, p) => s + Math.round(p.h * w / p.w), 0) + gap * (pages.length - 1);
    while (width > 300 && (heightAt(width) > SCAN_STITCH_MAX_SIDE || heightAt(width) * width > SCAN_STITCH_MAX_PIXELS)) width = Math.floor(width * .9);
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = heightAt(width);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    let y = 0;
    for (const p of pages) {
        const bitmap = await createImageBitmap(p.out), h = Math.round(p.h * width / p.w);
        ctx.drawImage(bitmap, 0, y, width, h); bitmap.close(); y += h + gap;
    }
    try { return await scanBlob(canvas, 'image/jpeg', 0.88); } finally { canvas.width = 0; }
}
// Файл у вибраному форматі: PDF — один файл; JPG/PNG — одна сторінка як є, кілька — ZIP; «одним зображенням» — склеєні.
async function scanMakeFile(format, pages = scanState.pages, nup = 1) {
    const base = scanBaseName();
    if (format.startsWith('pdf')) return new File([await scanBuildPdf(pages, format.slice(4), nup)], base + '.pdf', { type: 'application/pdf' });
    if (format === 'jpg-one') return new File([pages.length === 1 ? pages[0].out : await scanStitch(pages)], base + '.jpg', { type: 'image/jpeg' });
    const [type, ext] = format === 'png' ? ['image/png', 'png'] : ['image/jpeg', 'jpg'];
    if (pages.length === 1) return new File([await scanPageImage(pages[0], type)], `${base}.${ext}`, { type });
    const zip = new JSZip();
    for (let i = 0; i < pages.length; i++) zip.file(`${base}-${String(i + 1).padStart(2, '0')}.${ext}`, await scanPageImage(pages[i], type));
    return new File([await zip.generateAsync({ type: 'blob' })], base + '.zip', { type: 'application/zip' });
}

// ---------- вікно ----------
function scanStatus(text) { const s = scanEl('scan-status'); if (s) s.textContent = text || ''; }
function scanButton(label, onClick, cls = '') {
    const b = document.createElement('button'); b.type = 'button'; if (cls) b.className = cls;
    b.dataset.i18n = label; b.textContent = t(label); b.addEventListener('click', onClick); return b;
}
function buildScanner() {
    if (scanEl('scanner')) return;
    const modal = document.createElement('div'); modal.id = 'scanner'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'scan-title');
    const box = document.createElement('div'); box.className = 'scan-box';
    // Список сторінок
    const head = document.createElement('div'); head.className = 'scan-head';
    const title = document.createElement('h3'); title.id = 'scan-title'; title.dataset.i18n = 'scanTitle';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'close-panel-btn'; close.textContent = '✕'; close.dataset.i18nTitle = 'tClose';
    close.addEventListener('click', closeScanner);
    head.append(title, close);
    const add = document.createElement('div'); add.className = 'scan-add';
    const engineRow = document.createElement('label'); engineRow.className = 'scan-row';
    const engineLabel = document.createElement('span'); engineLabel.dataset.i18n = 'scanEngine';
    const engine = document.createElement('select'); engine.id = 'scan-engine'; engine.dataset.i18nAria = 'scanEngine';
    for (const [value, key] of [['device', 'scanDevice'], ['server', 'scanServer']]) { const o = document.createElement('option'); o.value = value; o.dataset.i18n = key; engine.append(o); }
    engine.value = scanStored('reader_scan_engine', 'device', [['device'], ['server']]);
    engine.dataset.previous = engine.value;
    engineRow.append(engineLabel, engine);
    const camera = document.createElement('input'); camera.type = 'file'; camera.accept = 'image/*'; camera.setAttribute('capture', 'environment'); camera.id = 'scan-camera-input'; camera.hidden = true;
    const gallery = document.createElement('input'); gallery.type = 'file'; gallery.accept = 'image/*'; gallery.multiple = true; gallery.id = 'scan-gallery-input'; gallery.hidden = true;
    for (const input of [camera, gallery]) input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; scanAddFiles(files, input === camera); });
    const shoot = scanButton('scanCamera', () => scanShoot(camera), 'btn-primary'); shoot.id = 'scan-shoot';
    add.append(shoot, scanButton('scanGallery', () => gallery.click()), camera, gallery);
    // Фото можна й перетягнути у вікно чи вставити (Ctrl+V) — усі одразу стають сторінками.
    modal.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); modal.classList.add('scan-dropping'); } });
    modal.addEventListener('dragleave', e => { if (e.target === modal) modal.classList.remove('scan-dropping'); });
    modal.addEventListener('drop', e => {
        e.preventDefault(); modal.classList.remove('scan-dropping');
        const files = [...(e.dataTransfer?.files || [])].filter(f => /^image\//.test(f.type));
        if (files.length && !scanState.edit) scanAddFiles(files, false);
    });
    document.addEventListener('paste', e => {
        if (!scanIsOpen() || scanState.edit) return;
        const files = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
        if (files.length) { e.preventDefault(); scanAddFiles(files, false); }
    });
    // Один фільтр на всі сторінки серії одним натиском.
    const allRow = document.createElement('div'); allRow.className = 'scan-row scan-all'; allRow.id = 'scan-all';
    const allLabel = document.createElement('span'); allLabel.id = 'scan-all-label'; allLabel.dataset.i18n = 'scanAllFilter';
    allRow.append(allLabel);
    for (const [value, key] of SCAN_FILTERS) {
        const b = scanButton(key, () => scanFilterAll(value), 'scan-all-filter'); b.dataset.filter = value; allRow.append(b);
    }
    for (const [text, key, step, id] of [['⟲', 'scanRotL', -90, 'scan-all-rotl'], ['⟳', 'scanRotR', 90, 'scan-all-rotr']]) {
        const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = text; b.dataset.i18nTitle = key; b.dataset.i18nAria = key;
        b.addEventListener('click', () => scanRotateAll(step)); allRow.append(b);
    }
    // Вибір сторінок: галочка на кожній картці, «Вибрати всі / Зняти вибір», видалити вибрані.
    const selRow = document.createElement('div'); selRow.className = 'scan-row scan-select'; selRow.id = 'scan-select-row';
    const selAll = document.createElement('button'); selAll.type = 'button'; selAll.id = 'scan-select-all';
    selAll.addEventListener('click', () => scanSelectAll(!scanState.pages.every(p => p.selected)));
    const selCount = document.createElement('span'); selCount.id = 'scan-selected';
    const selDel = document.createElement('button'); selDel.type = 'button'; selDel.id = 'scan-delete-selected'; selDel.dataset.i18n = 'scanDeleteSelected';
    selDel.addEventListener('click', scanDeleteSelected);
    selRow.append(selAll, selCount, selDel);
    const status = document.createElement('div'); status.id = 'scan-status'; status.setAttribute('aria-live', 'polite');
    const list = document.createElement('div'); list.id = 'scan-pages';
    const empty = document.createElement('p'); empty.id = 'scan-empty'; empty.dataset.i18n = 'scanEmpty';
    const out = document.createElement('div'); out.className = 'scan-out'; out.id = 'scan-out';
    const format = document.createElement('select'); format.id = 'scan-format'; format.dataset.i18nTitle = 'scanFormat';
    for (const [value, key] of SCAN_FORMATS) { const o = document.createElement('option'); o.value = value; o.dataset.i18n = key; format.append(o); }
    format.value = scanStored('reader_scan_format', 'pdf-a4', SCAN_FORMATS);
    format.addEventListener('change', () => scanStore('reader_scan_format', format.value));
    const nupSel = document.createElement('select'); nupSel.id = 'scan-nup'; nupSel.dataset.i18nTitle = 'scanNup'; nupSel.dataset.i18nAria = 'scanNup';
    for (const n of SCAN_NUP) { const o = document.createElement('option'); o.value = String(n); o.dataset.n = n; nupSel.append(o); }
    nupSel.value = String(scanStored('reader_scan_nup', '1', SCAN_NUP.map(n => [String(n)])));
    nupSel.addEventListener('change', () => scanStore('reader_scan_nup', nupSel.value));
    const actions = document.createElement('div'); actions.className = 'scan-actions';
    const clear = scanButton('scanClear', () => {
        if (clear.dataset.sure !== '1') { clear.dataset.sure = '1'; clear.textContent = t('scanClearSure'); setTimeout(() => { clear.dataset.sure = ''; clear.textContent = t('scanClear'); }, 3000); return; }
        clear.dataset.sure = ''; clear.textContent = t('scanClear'); scanClearAll();
    }, 'scan-clear');
    clear.id = 'scan-clear';
    actions.append(scanButton('scanPrint', () => scanExport('print')), scanButton('scanShare', () => scanExport('share')), scanButton('scanSave', () => scanExport('save')),
        scanButton('scanOpen', () => scanExport('open')), clear);
    for (const [i, b] of [...actions.children].entries()) b.id = ['scan-print', 'scan-share', 'scan-save', 'scan-open', 'scan-clear'][i];
    const ocrRow = document.createElement('label'); ocrRow.className = 'scan-ocr'; ocrRow.id = 'scan-ocr-row';
    const ocr = document.createElement('input'); ocr.type = 'checkbox'; ocr.id = 'scan-ocr';
    ocr.checked = (() => { try { return localStorage.getItem('reader_scan_ocr') !== '0'; } catch (e) { return true; } })();
    ocr.addEventListener('change', () => scanStore('reader_scan_ocr', ocr.checked ? '1' : '0'));
    const ocrText = document.createElement('span'); ocrText.dataset.i18n = 'scanOcr';
    const ocrLang = document.createElement('select'); ocrLang.id = 'scan-ocr-lang'; ocrLang.dataset.i18nTitle = 'scanOcrLang';
    for (const [value, name] of SCAN_OCR_LANGS) { const o = document.createElement('option'); o.value = value; o.textContent = name; ocrLang.append(o); }
    ocrLang.value = scanStored('reader_scan_ocr_lang', scanOcrLangDefault(), SCAN_OCR_LANGS);
    ocrLang.addEventListener('change', () => scanStore('reader_scan_ocr_lang', ocrLang.value));
    ocrRow.append(ocr, ocrText, ocrLang);
    const dewarpRow = document.createElement('label'); dewarpRow.className = 'scan-ocr'; dewarpRow.id = 'scan-dewarp-row';
    const dewarp = document.createElement('input'); dewarp.type = 'checkbox'; dewarp.id = 'scan-dewarp';
    const dewarpText = document.createElement('span'); dewarpText.dataset.i18n = 'scanDewarp'; dewarpRow.append(dewarp, dewarpText);
    const cancelExport = scanButton('scanCancel', () => scanState.controller?.abort()); cancelExport.id = 'scan-cancel-export'; cancelExport.hidden = true;
    const syncOcr = () => {
        const server = scanUsesServer();
        for (const o of format.options) o.disabled = server && !o.value.startsWith('pdf');
        if (server && !format.value.startsWith('pdf')) format.value = 'pdf-fit';
        ocrRow.hidden = server || !format.value.startsWith('pdf'); dewarpRow.hidden = !server;
        nupSel.hidden = format.value !== 'pdf-a4' && format.value !== 'pdf-letter';
        const privacy = scanEl('scan-privacy');
        if (privacy) { privacy.dataset.i18n = server ? 'scanServerPrivacy' : 'scanPrivacy'; privacy.textContent = t(privacy.dataset.i18n); }
    };
    engine.addEventListener('change', () => {
        if (scanState.busy) { engine.value = engine.dataset.previous; return; }
        engine.dataset.previous = engine.value; scanStore('reader_scan_engine', engine.value); syncOcr();
    });
    format.addEventListener('change', syncOcr); syncOcr();
    const fmtRow = document.createElement('div'); fmtRow.className = 'scan-format-row'; fmtRow.append(format, nupSel);
    out.append(allRow, fmtRow, ocrRow, dewarpRow, actions, cancelExport);
    const privacy = document.createElement('p'); privacy.id = 'scan-privacy'; privacy.className = 'scan-privacy'; privacy.dataset.i18n = scanUsesServer() ? 'scanServerPrivacy' : 'scanPrivacy';
    const listView = document.createElement('div'); listView.id = 'scan-list-view'; listView.className = 'scan-view';
    listView.append(engineRow, add, status, empty, selRow, list, out, privacy);
    // Редактор однієї сторінки
    const editView = document.createElement('div'); editView.id = 'scan-edit-view'; editView.className = 'scan-view'; editView.hidden = true;
    const hint = document.createElement('div'); hint.className = 'scan-hint'; hint.dataset.i18n = 'scanCorners';
    const stage = document.createElement('div'); stage.id = 'scan-stage';
    const photo = document.createElement('canvas'); photo.id = 'scan-photo';
    const outline = document.createElement('canvas'); outline.id = 'scan-outline';
    stage.append(photo, outline);
    for (let i = 0; i < 4; i++) { const h = document.createElement('div'); h.className = 'scan-handle'; h.dataset.i = i; h.setAttribute('role', 'slider'); h.setAttribute('aria-label', '↖↗↘↙'[i]); h.tabIndex = 0; stage.append(h); }
    const tools = document.createElement('div'); tools.className = 'scan-tools';
    const edges = document.createElement('div'); edges.className = 'scan-row';
    edges.append(scanButton('scanFull', () => { const e = scanState.edit; if (e) { e.corners = SCAN_FULL.map(c => c.slice()); scanDrawEditor(); } }));
    const rot = document.createElement('div'); rot.className = 'scan-row';
    const rl = document.createElement('button'); rl.type = 'button'; rl.textContent = '⟲'; rl.dataset.i18nTitle = 'scanRotL'; rl.dataset.i18nAria = 'scanRotL';
    const rr = document.createElement('button'); rr.type = 'button'; rr.textContent = '⟳'; rr.dataset.i18nTitle = 'scanRotR'; rr.dataset.i18nAria = 'scanRotR';
    rl.addEventListener('click', () => { const e = scanState.edit; if (e) { e.rotation = (e.rotation + 270) % 360; scanEditPreview(); } });
    rr.addEventListener('click', () => { const e = scanState.edit; if (e) { e.rotation = (e.rotation + 90) % 360; scanEditPreview(); } });
    rot.append(rl, rr);
    edges.append(rot);
    const filters = document.createElement('div'); filters.className = 'scan-row scan-filters'; filters.setAttribute('role', 'radiogroup');
    for (const [value, key] of SCAN_FILTERS) {
        const b = scanButton(key, () => { const e = scanState.edit; if (!e) return; e.filter = value; scanStore('reader_scan_filter', value); scanSyncFilters(); scanEditPreview(); }, 'scan-filter');
        b.dataset.filter = value; b.setAttribute('role', 'radio'); filters.append(b);
    }
    const preview = document.createElement('img'); preview.id = 'scan-preview'; preview.alt = '';
    const done = document.createElement('div'); done.className = 'scan-row scan-done';
    const cancel = scanButton('scanCancel', () => scanCloseEditor(false)); cancel.id = 'scan-edit-cancel';
    const ok = scanButton('scanDone', () => scanCloseEditor(true), 'btn-primary'); ok.id = 'scan-edit-done';
    done.append(cancel, ok);
    tools.append(edges, filters, preview, done);
    editView.append(hint, stage, tools);
    box.append(head, listView, editView); modal.append(box); document.body.append(modal);
    syncOcr();
    scanBindHandles(stage);
    window.addEventListener('resize', () => { if (scanState.edit) scanDrawEditor(); });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !scanEl('scanner')?.classList.contains('open')) return;
        e.preventDefault(); if (scanState.edit) scanCloseEditor(false); else closeScanner();
    });
    applyI18n();
}
// «📷 Зняти» на Android відкриває камеру через сам браузер. Коли браузерові (Android) чи сайтові (Chrome) не дано дозволу на
// камеру, натискання мовчки нічого не робить (власник, 2026-11-28: на планшеті «натискаю — не відбувається нічого», на
// телефоні працює). Тож якщо за SCAN_CAMERA_WAIT сторінка не втратила фокус і не пішла у фон, а вибір не з'явився й не був
// скасований, — камера не відкрилася: кажемо, де дати дозвіл, і що поки можна додати знімок з галереї. Що сталося —
// у звіті 📋 (scanCameraReport).
const SCAN_CAMERA_WAIT = 1500;
const scanCameraState = { permission: 'unknown', granted: false, lastTap: null };
function scanCameraPolicy() {
    const policy = document.permissionsPolicy || document.featurePolicy;
    try { return policy && typeof policy.allowsFeature === 'function' ? policy.allowsFeature('camera') : null; } catch (e) { return null; }
}
function scanCameraPermission() {
    try {
        navigator.permissions?.query({ name: 'camera' }).then(s => { scanCameraState.permission = s.state; }, () => { scanCameraState.permission = 'unsupported'; });
    } catch (e) { scanCameraState.permission = 'unsupported'; }
}
function scanShoot(camera) {
    const tap = { at: new Date().toISOString(), opened: null }; scanCameraState.lastTap = tap;
    const events = [[window, 'blur'], [document, 'visibilitychange'], [camera, 'change'], [camera, 'cancel']];
    const away = () => { tap.opened = true; };
    for (const [target, type] of events) target.addEventListener(type, away, { once: true });
    camera.click();
    setTimeout(() => {
        for (const [target, type] of events) target.removeEventListener(type, away);
        if (tap.opened) return;
        tap.opened = false; scanCameraPermission();
        if (scanIsOpen() && !scanState.busy) scanCameraAsk(tap);
    }, SCAN_CAMERA_WAIT);
}
// Встановлений застосунок (WebAPK) не має власних дозволів: камеру для <input capture> відкриває Chrome, і без його
// дозволу Android мовчки нічого не показує (власник, 2026-11-28, планшет: «AI Reader — немає наданих дозволів», кнопка лише
// блимає). Запит камери через getUserMedia натомість показує звичайне вікно «Дозволити?»: після згоди «📷 Зняти» працює.
// Якщо дозвіл уже дано, а камера все одно мовчить, — пояснення, де ще подивитися, без нового запиту по колу.
async function scanCameraAsk(tap) {
    if (!navigator.mediaDevices?.getUserMedia || scanCameraState.granted) { scanStatus(t('scanCameraSilent')); return; }
    scanStatus(t('scanCameraAsking'));
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        stream.getTracks().forEach(track => track.stop());
        scanCameraState.granted = true; scanCameraState.permission = 'granted'; tap.asked = 'granted';
        if (scanIsOpen()) scanStatus(t('scanCameraAllowed'));
    } catch (e) {
        tap.asked = e && e.name || 'error';
        if (scanIsOpen()) scanStatus(t('scanCameraSilent'));
    }
}
function scanCameraReport() {
    return { permission: scanCameraState.permission, policyAllows: scanCameraPolicy(), lastTap: scanCameraState.lastTap };
}
function openScanner() {
    buildScanner();
    scanCameraPermission();
    // Панель будується раз; поки людина сама не вибрала мову, вона йде за книжкою, відкритою зараз.
    scanEl('scan-ocr-lang').value = scanStored('reader_scan_ocr_lang', scanOcrLangDefault(), SCAN_OCR_LANGS);
    scanEl('scanner').classList.add('open');
    if (typeof closeFullMenu === 'function' && typeof isFullMenuOpen === 'function' && isFullMenuOpen() && state.format) closeFullMenu();
    scanRenderList();
}
function closeScanner() {
    scanState.controller?.abort();
    if (scanState.edit) scanCloseEditor(false);
    scanEl('scanner')?.classList.remove('open');
}
function scanIsOpen() { return !!scanEl('scanner')?.classList.contains('open'); }

// Чому фото не відкрилося — за першими байтами файлу: HEIC/HEIF/AVIF (камера телефона, «висока ефективність») браузер не
// декодує; справжній JPEG/PNG/WebP, який відкрився або мав відкритися, — це нестача пам'яті; решта — не зображення.
async function scanFailureKind(file, loaded) {
    let head;
    try { head = new Uint8Array(await file.slice(0, 16).arrayBuffer()); } catch (e) { return loaded ? 'memory' : 'bad'; }
    const ascii = (a, b) => String.fromCharCode(...head.slice(a, b));
    if (ascii(4, 8) === 'ftyp' && /^(hei[cxms]|hev[cx]|mif1|msf1|avif|avis)$/.test(ascii(8, 12))) return 'heic';
    const image = (head[0] === 0xff && head[1] === 0xd8) || ascii(1, 4) === 'PNG' || (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') || ascii(0, 3) === 'GIF';
    return loaded || image ? 'memory' : 'bad';
}
async function scanAddFiles(files, fromCamera) {
    if (!files.length) return;
    while (scanState.busy) await new Promise(r => setTimeout(r, 100));
    scanState.busy = true;
    const filter = scanStored('reader_scan_filter', 'doc', SCAN_FILTERS), added = [], failed = [];
    try {
        for (let i = 0; i < files.length; i++) {
            scanStatus(t('scanProcessing').replace('{n}', i + 1).replace('{total}', files.length));
            await new Promise(r => setTimeout(r, 0));   // статус устигає намалюватися
            const page = { id: scanState.nextId++, file: files[i], rotation: 0, filter, corners: null, out: null, thumb: '' };
            // Збій одного фото (браузеру забракло пам'яті на полотно, файл зіпсований) — лише це фото пропускається, решта серії
            // обробляється далі; раніше виняток виривав увесь цикл, і з кількох вибраних фото додавалось одне або жодного.
            // Перед тим як здатися, фото пробується ще раз меншим (SCAN_RETRY_SIDE) — після паузи, коли пам'ять попередніх
            // уже звільнена (власник, 2026-11-01: одне фото з серії «не вдалося відкрити», хоча це звичайний JPG).
            let ok = false, loaded = false;
            for (const side of [scanWorkSide(), Math.min(scanWorkSide(), SCAN_RETRY_SIDE)]) {
                let source;
                try { source = await scanLoad(files[i], side); loaded = true; } catch (e) { source = null; }
                if (source) {
                    try { page.corners = SCAN_FULL.map(c => c.slice()); await scanRender(page, source, true); ok = true; }
                    catch (e) { ok = false; }
                    finally { source.width = source.height = 0; }
                }
                if (ok) break;
                await new Promise(r => setTimeout(r, 400));
            }
            if (!ok) { failed.push({ name: files[i].name || '?', why: await scanFailureKind(files[i], loaded) }); continue; }
            scanState.pages.push(page); added.push(page);
            scanRenderList();
            await new Promise(r => setTimeout(r, 30));   // між фото браузер встигає звільнити пам'ять попереднього
        }
    } finally { scanState.busy = false; }
    // Кожна причина — своїм реченням: «не JPG/PNG», «HEIC з камери», «забракло пам'яті» (звичайний JPG не дасть порад про формат).
    const why = { bad: 'scanBadImage', heic: 'scanHeic', memory: 'scanTooBig' };
    scanStatus(Object.entries(why).map(([kind, key]) => { const names = failed.filter(f => f.why === kind).map(f => f.name); return names.length ? t(key).replace('{name}', names.join(', ')) : ''; })
        .filter(Boolean).join(' '));
    scanRenderList();
    // Серія: після знімка — одразу «📷 Наступна сторінка», без редактора; рамку кожної сторінки можна змінити з її картки.
}
function scanRenderList() {
    const list = scanEl('scan-pages'); if (!list) return;
    list.replaceChildren();
    scanState.pages.forEach((page, i) => {
        const card = document.createElement('div'); card.className = 'scan-card'; card.dataset.id = page.id;
        const img = document.createElement('img'); img.src = page.thumb; img.alt = t('scanPage').replace('{n}', i + 1);
        const open = document.createElement('button'); open.type = 'button'; open.className = 'scan-thumb'; open.title = t('scanEdit'); open.append(img);
        open.addEventListener('click', () => scanOpenEditor(page));
        const num = document.createElement('span'); num.className = 'scan-num'; num.textContent = i + 1;
        const pick = document.createElement('input'); pick.type = 'checkbox'; pick.className = 'scan-check'; pick.checked = !!page.selected;
        pick.title = t('scanSelect'); pick.setAttribute('aria-label', t('scanSelect') + ' ' + (i + 1));
        pick.addEventListener('change', () => { page.selected = pick.checked; card.classList.toggle('selected', pick.checked); scanSyncSelection(); });
        card.classList.toggle('selected', !!page.selected);
        const bar = document.createElement('div'); bar.className = 'scan-card-bar';
        const mk = (text, key, fn, disabled) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.title = t(key); b.setAttribute('aria-label', t(key)); b.disabled = disabled; b.addEventListener('click', fn); return b; };
        bar.append(mk('◀', 'scanMoveLeft', () => scanMove(i, -1), i === 0), mk('✎', 'scanEdit', () => scanOpenEditor(page), false),
            mk('🗑', 'scanDelete', () => scanDelete(page), false), mk('▶', 'scanMoveRight', () => scanMove(i, 1), i === scanState.pages.length - 1));
        card.append(open, num, pick, bar); list.append(card);
    });
    const has = scanState.pages.length > 0;
    const shoot = scanEl('scan-shoot'); if (shoot) { shoot.dataset.i18n = has ? 'scanCameraNext' : 'scanCamera'; shoot.textContent = t(shoot.dataset.i18n); }
    scanSyncSelection();
    scanEl('scan-empty').hidden = has;
    scanEl('scan-out').hidden = !has;
    if (has && !scanState.busy && !scanEl('scan-status').textContent) scanStatus(t('scanPages').replace('{n}', scanState.pages.length));
}
function scanSyncSelection() {
    const pages = scanState.pages, chosen = pages.filter(p => p.selected).length, targets = scanTargets();
    const row = scanEl('scan-select-row'); if (!row) return;
    row.hidden = !pages.length;
    const all = scanEl('scan-select-all'), allOn = pages.length > 0 && chosen === pages.length;
    all.dataset.i18n = allOn ? 'scanSelectNone' : 'scanSelectAll'; all.textContent = t(all.dataset.i18n);
    scanEl('scan-selected').textContent = chosen ? t('scanSelected').replace('{n}', chosen).replace('{total}', pages.length) : '';
    scanEl('scan-delete-selected').hidden = !chosen;
    const label = scanEl('scan-all-label'); label.dataset.i18n = chosen ? 'scanForSelected' : 'scanAllFilter'; label.textContent = t(label.dataset.i18n);
    const common = targets.length && targets.every(p => p.filter === targets[0].filter) ? targets[0].filter : '';
    for (const b of document.querySelectorAll('#scan-all .scan-all-filter')) b.classList.toggle('active', b.dataset.filter === common);
    for (const o of scanEl('scan-nup')?.options || []) o.textContent = t('scanNupN').replace('{n}', o.dataset.n);
}
async function scanFilterAll(filter) {
    if (!scanState.pages.length || scanState.edit) return;
    while (scanState.busy) await new Promise(r => setTimeout(r, 100));
    scanState.busy = true; scanStore('reader_scan_filter', filter);
    const todo = scanTargets().filter(p => p.filter !== filter);
    try {
        for (let i = 0; i < todo.length; i++) {
            scanStatus(t('scanProcessing').replace('{n}', i + 1).replace('{total}', todo.length));
            await new Promise(r => setTimeout(r, 0));
            todo[i].filter = filter;
            try { await scanRender(todo[i]); } catch (e) {}
            scanRenderList();
        }
    } finally { scanState.busy = false; scanStatus(''); scanRenderList(); }
}
// Поворот позначених (або всіх) сторінок одним натиском — фото, зняті боком, частіше бувають серією.
async function scanRotateAll(step) {
    if (!scanState.pages.length || scanState.edit) return;
    while (scanState.busy) await new Promise(r => setTimeout(r, 100));
    scanState.busy = true;
    const todo = scanTargets();
    try {
        for (let i = 0; i < todo.length; i++) {
            scanStatus(t('scanProcessing').replace('{n}', i + 1).replace('{total}', todo.length));
            await new Promise(r => setTimeout(r, 0));
            todo[i].rotation = (todo[i].rotation + step + 360) % 360;
            try { await scanRender(todo[i]); } catch (e) {}
            scanRenderList();
        }
    } finally { scanState.busy = false; scanStatus(''); scanRenderList(); }
}
function scanSelectAll(on) { for (const p of scanState.pages) p.selected = on; scanRenderList(); }
function scanDeleteSelected() {
    const chosen = scanState.pages.filter(p => p.selected); if (!chosen.length) return;
    for (const p of chosen) if (p.thumb) URL.revokeObjectURL(p.thumb);
    scanState.pages = scanState.pages.filter(p => !p.selected); scanStatus(''); scanRenderList();
}
function scanMove(i, step) {
    const j = i + step, p = scanState.pages;
    if (j < 0 || j >= p.length) return;
    [p[i], p[j]] = [p[j], p[i]]; scanRenderList();
}
function scanDelete(page) {
    const i = scanState.pages.indexOf(page); if (i < 0) return;
    scanState.pages.splice(i, 1); if (page.thumb) URL.revokeObjectURL(page.thumb);
    scanStatus(''); scanRenderList();
}
function scanClearAll() {
    for (const p of scanState.pages) if (p.thumb) URL.revokeObjectURL(p.thumb);
    scanState.pages = []; scanStatus(''); scanRenderList();
}

// ---------- редактор кутів ----------
async function scanOpenEditor(page) {
    if (scanState.busy) return;
    let source;
    try { source = await scanLoad(page.file, scanWorkSide()); } catch (e) { scanStatus(t('scanBadImage').replace('{name}', page.file.name || '?')); return; }
    scanState.edit = { page, source, corners: page.corners.map(c => c.slice()), rotation: page.rotation, filter: page.filter, token: 0 };
    scanEl('scan-list-view').hidden = true; scanEl('scan-edit-view').hidden = false;
    scanSyncFilters(); scanDrawEditor(); scanEditPreview();
    scanEl('scan-edit-done').focus({ preventScroll: true });
}
async function scanCloseEditor(apply) {
    const e = scanState.edit; if (!e) return;
    scanState.edit = null;
    scanEl('scan-edit-view').hidden = true; scanEl('scan-list-view').hidden = false;
    if (apply) {
        Object.assign(e.page, { corners: e.corners, rotation: e.rotation, filter: e.filter });
        scanState.busy = true; scanStatus(t('scanProcessing').replace('{n}', 1).replace('{total}', 1));
        try { await scanRender(e.page, e.source); } finally { scanState.busy = false; scanStatus(''); }
    }
    e.source.width = 0;
    scanRenderList();
}
function scanSyncFilters() {
    const e = scanState.edit; if (!e) return;
    for (const b of document.querySelectorAll('#scanner .scan-filter')) { const on = b.dataset.filter === e.filter; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); }
}
// Фото вписується в сцену; кути — маркери поверх нього; контур аркуша — на прозорому canvas над фото.
function scanDrawEditor() {
    const e = scanState.edit; if (!e) return;
    const stage = scanEl('scan-stage'), photo = scanEl('scan-photo'), outline = scanEl('scan-outline');
    const r = stage.getBoundingClientRect(), k = Math.min(r.width / e.source.width, r.height / e.source.height);
    const w = Math.max(1, Math.round(e.source.width * k)), h = Math.max(1, Math.round(e.source.height * k));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [photo, outline]) { c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.left = (r.width - w) / 2 + 'px'; c.style.top = (r.height - h) / 2 + 'px'; }
    if (photo.width !== Math.round(w * dpr) || photo.dataset.src !== String(e.page.id)) {
        photo.width = Math.round(w * dpr); photo.height = Math.round(h * dpr); photo.dataset.src = e.page.id;
        const ctx = photo.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(e.source, 0, 0, photo.width, photo.height);
    }
    outline.width = photo.width; outline.height = photo.height;
    const ctx = outline.getContext('2d'), pts = e.corners.map(([x, y]) => [x * outline.width, y * outline.height]);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, outline.width, outline.height);
    ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = '#4c8dff'; ctx.lineWidth = 2 * dpr; ctx.stroke();
    const left = (r.width - w) / 2, top = (r.height - h) / 2;
    stage.querySelectorAll('.scan-handle').forEach((hd, i) => {
        hd.style.left = (left + e.corners[i][0] * w) + 'px'; hd.style.top = (top + e.corners[i][1] * h) + 'px';
        hd.setAttribute('aria-valuetext', e.corners[i].map(v => Math.round(v * 100) + '%').join(' '));
    });
    e.box = { left: r.left + left, top: r.top + top, w, h };
}
function scanBindHandles(stage) {
    let drag = null;
    stage.addEventListener('pointerdown', ev => {
        const hd = ev.target.closest('.scan-handle'); const e = scanState.edit; if (!e) return;
        // Дотик поруч із маркером теж його бере: на телефоні 44px-зона, а не лише кружечок.
        let i = hd ? +hd.dataset.i : -1;
        if (i < 0) {
            let best = 1e9;
            e.corners.forEach(([x, y], j) => { const d = Math.hypot(e.box.left + x * e.box.w - ev.clientX, e.box.top + y * e.box.h - ev.clientY); if (d < best) { best = d; i = j; } });
            if (best > 44) return;
        }
        drag = { i, id: ev.pointerId }; stage.setPointerCapture(ev.pointerId); ev.preventDefault();
        stage.querySelectorAll('.scan-handle')[i].classList.add('dragging');
    });
    stage.addEventListener('pointermove', ev => {
        const e = scanState.edit; if (!drag || ev.pointerId !== drag.id || !e) return;
        e.corners[drag.i] = [Math.min(1, Math.max(0, (ev.clientX - e.box.left) / e.box.w)), Math.min(1, Math.max(0, (ev.clientY - e.box.top) / e.box.h))];
        scanDrawEditor();
    });
    const end = ev => {
        if (!drag || ev.pointerId !== drag.id) return;
        stage.querySelectorAll('.scan-handle')[drag.i].classList.remove('dragging'); drag = null; scanEditPreview();
    };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    stage.addEventListener('keydown', ev => {
        const hd = ev.target.closest('.scan-handle'), e = scanState.edit; if (!hd || !e) return;
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!step) return;
        ev.preventDefault(); const c = e.corners[+hd.dataset.i];
        c[0] = Math.min(1, Math.max(0, c[0] + step[0] * .005)); c[1] = Math.min(1, Math.max(0, c[1] + step[1] * .005));
        scanDrawEditor(); scanEditPreview();
    });
}
// Маленький попередній вигляд результату (зменшене фото — миттєво), щоб видно було дію фільтра й повороту.
async function scanEditPreview() {
    const e = scanState.edit; if (!e) return;
    const token = ++e.token;
    await new Promise(r => setTimeout(r, 30));
    if (scanState.edit !== e || token !== e.token) return;
    const k = 700 / Math.max(e.source.width, e.source.height), small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(e.source.width * Math.min(1, k))); small.height = Math.max(1, Math.round(e.source.height * Math.min(1, k)));
    small.getContext('2d', { willReadFrequently: true }).drawImage(e.source, 0, 0, small.width, small.height);
    const out = scanRotate(scanFilter(scanWarp(small, e.corners), e.filter), e.rotation);
    const blob = await scanBlob(out, 'image/jpeg', 0.8); out.width = 0; small.width = 0;
    if (scanState.edit !== e || token !== e.token) return;
    const img = scanEl('scan-preview'); if (img.src) URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(blob);
}

// ---------- друк, «Поділитися», зберегти, відкрити ----------
async function scanExport(action) {
    if (!scanState.pages.length || scanState.busy) return;
    const format = scanEl('scan-format').value, pages = scanTargets(), nup = scanNup();
    const server = scanUsesServer();
    scanState.busy = true; scanStatus(t('libLoading'));
    const controls = [...scanEl('scanner').querySelectorAll('button,input,select')].filter(el => !el.classList.contains('close-panel-btn') && el.id !== 'scan-cancel-export');
    const disabled = controls.map(el => el.disabled); controls.forEach(el => { el.disabled = true; });
    scanState.controller = server ? new AbortController() : null;
    scanEl('scan-cancel-export').hidden = !server;
    try {
        const target = action === 'open' && !format.startsWith('pdf') ? 'pdf-fit' : format;
        let file;
        if (server) {
            const result = await OcrClient.createPdf(pages, { paper: target === 'pdf-a4' ? 'a4' : target === 'pdf-letter' ? 'letter' : 'fit', nup: target === 'pdf-fit' ? 1 : nup, dewarp: scanEl('scan-dewarp').checked }, {
                signal: scanState.controller.signal,
                onProgress: p => scanStatus(p.stage === 'page' ? t('scanServerBusy').replace('{n}', p.n).replace('{total}', p.total) : t('libLoading'))
            });
            file = result.file;
        } else {
            // A page first added in server mode is only a preview. Re-render it from its original for local export.
            for (const page of pages) if (page.previewOnly) await scanRender(page);
            if (action === 'print') { scanPrint(format, pages, nup); scanStatus(''); return; }
            if (target.startsWith('pdf') && scanEl('scan-ocr')?.checked) {
                try { await scanOcrAll(scanEl('scan-ocr-lang').value, pages); }
                catch (e) { scanStatus(t('scanOcrFailed')); await new Promise(r => setTimeout(r, 1200)); }
            }
            file = await scanMakeFile(target, pages, target === format ? nup : 1);
        }
        scanState.controller = null;
        if (action === 'print') { scanPrintPdf(file); scanStatus(''); return; }
        if (action === 'open') { closeScanner(); scanStatus(''); await openBookFile(markShelfScan(file)); return; }
        if (action === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file], title: file.name }); scanStatus(''); return; }
            catch (e) { if (e && e.name === 'AbortError') { scanStatus(''); return; } }
        }
        scanStatus(await scanSaveFile(file));
    } catch (e) {
        const key = { too_large: 'scanServerLimit', invalid_image: 'scanServerImage', busy: 'scanServerRetry', unavailable: 'scanServerUnavailable', offline: 'scanServerOffline' }[e.code];
        scanStatus(e.name === 'AbortError' ? '' : t(key || 'scanFailed'));
    } finally {
        scanState.controller = null; scanState.busy = false;
        controls.forEach((el, i) => { el.disabled = disabled[i]; });
        scanEl('scan-cancel-export').hidden = true;
    }
}
function scanPrintPdf(file) {
    const url = URL.createObjectURL(file), frame = document.createElement('iframe');
    frame.title = t('scanPrint'); frame.style.cssText = 'position:fixed;width:1px;height:1px;border:0;left:-10000px';
    const cleanup = () => { frame.remove(); URL.revokeObjectURL(url); };
    frame.onload = () => {
        frame.contentWindow.addEventListener('afterprint', cleanup, { once: true });
        frame.contentWindow.focus(); frame.contentWindow.print();
    };
    frame.src = url; document.body.append(frame); setTimeout(cleanup, 120000);
}
async function scanSaveFile(file) {
    if (typeof window.showSaveFilePicker === 'function') {
        const ext = file.name.split('.').pop();
        let handle;
        try { handle = await window.showSaveFilePicker({ suggestedName: file.name, types: [{ description: ext.toUpperCase(), accept: { [file.type]: ['.' + ext] } }] }); }
        catch (e) { if (e && e.name === 'AbortError') return ''; handle = null; }
        if (handle) { const w = await handle.createWritable(); await w.write(file); await w.close(); return t('scanSaved'); }
    }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return t('scanSavedDownloads');
}
// Друк: аркуші розкладаються так само, як у PDF (scanSheetCells: орієнтація, сітка, поля), кожна сторінка — на своєму
// місці в мм; без A4/Letter — одна сторінка на аркуш принтера, уписана по центру.
function scanPrint(format, pages = scanState.pages, nup = 1) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;border:0;opacity:0;';
    frame.title = t('scanPrint');
    document.body.append(frame);
    const paper = format === 'pdf-a4' ? 'a4' : format === 'pdf-letter' ? 'letter' : '', mm = v => (v * 25.4 / 72).toFixed(2) + 'mm';
    const doc = frame.contentDocument;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><style>
        @page{size:auto;margin:6mm} @page port{size:${paper === 'letter' ? 'letter' : 'A4'} portrait;margin:0} @page land{size:${paper === 'letter' ? 'letter' : 'A4'} landscape;margin:0}
        html,body{margin:0;padding:0;background:#fff}
        .p{width:100%;height:100vh;display:flex;align-items:center;justify-content:center;break-after:page;page-break-after:always;overflow:hidden}
        .p img{max-width:100%;max-height:100%;object-fit:contain}
        .s{position:relative;overflow:hidden;break-after:page;page-break-after:always}.s.port{page:port}.s.land{page:land}
        .s img{position:absolute;display:block}
        .p:last-child,.s:last-child{break-after:auto;page-break-after:auto}</style></head><body></body></html>`);
    doc.close();
    const urls = [], loads = [];
    const image = (page, parent, style) => {
        const url = URL.createObjectURL(page.out); urls.push(url);
        const img = doc.createElement('img'); if (style) img.style.cssText = style;
        loads.push(new Promise(resolve => { img.onload = img.onerror = resolve; })); img.src = url; parent.append(img);
    };
    if (!paper) for (const page of pages) { const wrap = doc.createElement('div'); wrap.className = 'p'; image(page, wrap); doc.body.append(wrap); }
    else for (let i = 0; i < pages.length; i += nup) {
        const { W, H, cells } = scanSheetCells(pages.slice(i, i + nup), paper, nup);
        const sheet = doc.createElement('div'); sheet.className = 's ' + (W > H ? 'land' : 'port');
        sheet.style.cssText = `width:${mm(W)};height:${mm(H)}`;
        for (const c of cells) image(c.p, sheet, `left:${mm(c.x)};top:${mm(H - c.y - c.dh)};width:${mm(c.dw)};height:${mm(c.dh)}`);
        doc.body.append(sheet);
    }
    Promise.all(loads).then(() => {
        const cleanup = () => { try { frame.remove(); } catch (e) {} urls.forEach(u => URL.revokeObjectURL(u)); };
        frame.contentWindow.addEventListener('afterprint', cleanup, { once: true });
        setTimeout(cleanup, 120000);
        frame.contentWindow.focus(); frame.contentWindow.print();
    });
}

document.getElementById('btn-scanner')?.addEventListener('click', () => openScanner());
document.getElementById('home-scanner')?.addEventListener('click', () => openScanner());
onShelfNewScan(() => openScanner());   // кнопка «Новий скан» над списком «Скани» (js/book-shelf.js)
