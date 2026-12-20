// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* Сканер документів (власник, 2026-10-30: «застосунок сканер, який з фото робить зручні формати для друку»).
 * Фото з камери чи галереї → краї аркуша (знаходяться самі, кути можна підправити пальцем) → вирівнювання перспективи →
 * покращення («Кольоровий» — білий папір без тіней, кольори тексту, печаток і маркера лишаються; «Ч/Б», «Сірий»; «Оригінал» — фото як є) → PDF (A4, Letter або за розміром фото),
 * JPG чи PNG; друк, «Поділитися», зберегти на пристрій, відкрити в читалці.
 * Обробка на пристрої або явний вибір GPU-сервера. Нічого не зберігається між сеансами. Локальний PDF складає
 * scanBuildPdf, кілька JPG/PNG пакуються в ZIP (JSZip, уже є в застосунку). */
Object.assign(I18N, {
    scanEngine: { uk: 'Обробка', en: 'Processing', fr: 'Traitement', ru: 'Обработка', es: 'Procesamiento' },
    scanDevice: { uk: 'На пристрої', en: 'On this device', fr: 'Sur l’appareil', ru: 'На устройстве', es: 'En este dispositivo' },
    scanServer: { uk: 'На OCR-сервері', en: 'On the OCR server', fr: 'Sur le serveur OCR', ru: 'На OCR-сервере', es: 'En el servidor OCR' },
    scanServerShort: { uk: 'На сервері', en: 'On the server', fr: 'Sur le serveur', ru: 'На сервере', es: 'En el servidor' },
    scanEngineDeviceHint: { uk: 'без інтернету, фото нікуди не надсилаються', en: 'works offline, photos stay here', fr: 'hors ligne, les photos restent ici', ru: 'без интернета, фото никуда не отправляются', es: 'sin internet, las fotos no salen de aquí' },
    scanEngineServerHint: { uk: 'точніше розпізнає текст і вирівнює вигин сторінки', en: 'reads text more accurately and flattens curved pages', fr: 'lit le texte plus précisément et redresse les pages courbées', ru: 'точнее распознаёт текст и выпрямляет изгиб страницы', es: 'reconoce el texto con más precisión y aplana páginas curvas' },
    scanEngineServerOff: { uk: 'сервер зараз вимкнений — обробка на пристрої', en: 'the server is off now — processing on this device', fr: 'le serveur est éteint — traitement sur l’appareil', ru: 'сервер сейчас выключен — обработка на устройстве', es: 'el servidor está apagado — se procesa en este dispositivo' },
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
    scanTitle: { uk: 'Сканер документів', en: 'Document scanner', fr: 'Scanner de documents', ru: 'Сканер документов' },
    scanCamera: { uk: 'Зняти сторінку', en: 'Take a photo', fr: 'Photographier', ru: 'Снять страницу' },
    scanCameraNext: { uk: 'Сканувати далі', en: 'Keep scanning', fr: 'Continuer', ru: 'Сканировать дальше' },
    scanAllFilter: { uk: 'Для всіх сторінок', en: 'For all pages', fr: 'Pour toutes les pages', ru: 'Для всех страниц' },
    scanOcr: { uk: 'Розпізнати текст', en: 'Recognise text', fr: 'Reconnaître le texte', ru: 'Распознать текст' },
    scanOcrLang: { uk: 'Мова тексту', en: 'Text language', fr: 'Langue du texte', ru: 'Язык текста' },
    scanOcrBusy: { uk: 'Розпізнавання тексту {n} з {total}…', en: 'Recognising text {n} of {total}…', fr: 'Reconnaissance du texte {n} sur {total}…', ru: 'Распознавание текста {n} из {total}…' },
    scanOcrFailed: { uk: 'Текст не розпізнано — PDF буде без нього.', en: 'Text was not recognised — the PDF will be without it.', fr: 'Texte non reconnu — le PDF sera sans texte.', ru: 'Текст не распознан — PDF будет без него.' },
    scanJpgOne: { uk: 'JPG · усі сторінки одним зображенням', en: 'JPG · all pages as one image', fr: 'JPG · toutes les pages en une image', ru: 'JPG · все страницы одним изображением' },
    scanGallery: { uk: 'Додати з галереї', en: 'Add from gallery', fr: 'Ajouter depuis la galerie', ru: 'Добавить из галереи' },
    scanCameraAsking: { uk: 'Камера не відкрилася — прошу дозвіл на камеру…', en: 'The camera did not open — asking for camera permission…', fr: 'L’appareil photo ne s’est pas ouvert — demande d’autorisation…', ru: 'Камера не открылась — запрашиваю разрешение на камеру…' },
    scanCameraAllowed: { uk: 'Камеру дозволено — натисніть «Зняти сторінку» ще раз.', en: 'Camera allowed — tap «Take a photo» again.', fr: 'Appareil photo autorisé — touchez «Photographier» à nouveau.', ru: 'Камера разрешена — нажмите «Снять страницу» ещё раз.' },
    scanCameraSilent: { uk: 'Камера не відкрилася — браузерові не дано дозволу на камеру. Android: Налаштування → Додатки → Chrome → Дозволи → Камера → Дозволити; у Chrome: ⋮ → Налаштування → Налаштування сайтів → Камера. Поки що можна зняти камерою телефона й додати фото кнопкою «Додати з галереї».', en: 'The camera did not open — the browser has no camera permission. Android: Settings → Apps → Chrome → Permissions → Camera → Allow; in Chrome: ⋮ → Settings → Site settings → Camera. Meanwhile, take the photo with the camera app and add it with «Add from gallery».', fr: 'L’appareil photo ne s’est pas ouvert — le navigateur n’a pas l’autorisation. Android : Paramètres → Applications → Chrome → Autorisations → Appareil photo → Autoriser ; dans Chrome : ⋮ → Paramètres → Paramètres des sites → Appareil photo. En attendant, prenez la photo avec l’appareil et ajoutez-la avec «Ajouter depuis la galerie».', ru: 'Камера не открылась — у браузера нет разрешения на камеру. Android: Настройки → Приложения → Chrome → Разрешения → Камера → Разрешить; в Chrome: ⋮ → Настройки → Настройки сайтов → Камера. Пока можно снять камерой телефона и добавить фото кнопкой «Добавить из галереи».' },
    scanEmpty: { uk: 'Зніміть сторінки камерою — краї аркуша можна підправити, а текст у PDF стане клікабельним.', en: 'Photograph the pages — you can adjust the sheet edges, and the PDF text becomes clickable.', fr: 'Photographiez les pages — les bords se règlent à la main et le texte du PDF devient cliquable.', ru: 'Снимите страницы камерой — края листа можно подправить, а текст в PDF станет кликабельным.' },
    scanSelectAll: { uk: 'Вибрати всі', en: 'Select all', fr: 'Tout sélectionner', ru: 'Выбрать все' },
    scanSelectNone: { uk: 'Зняти вибір', en: 'Clear selection', fr: 'Tout désélectionner', ru: 'Снять выбор' },
    scanSelected: { uk: 'Вибрано: {n} з {total}', en: 'Selected: {n} of {total}', fr: 'Sélection : {n} sur {total}', ru: 'Выбрано: {n} из {total}' },
    scanSelect: { uk: 'Вибрати сторінку', en: 'Select page', fr: 'Sélectionner la page', ru: 'Выбрать страницу' },
    scanForSelected: { uk: 'Для вибраних', en: 'For selected', fr: 'Pour la sélection', ru: 'Для выбранных' },
    scanDeleteSelected: { uk: 'Видалити', en: 'Delete', fr: 'Supprimer', ru: 'Удалить' },
    scanNup: { uk: 'Сторінок на аркуш', en: 'Pages per sheet', fr: 'Pages par feuille', ru: 'Страниц на лист' },
    scanNupN: { uk: '{n} на аркуш', en: '{n} per sheet', fr: '{n} par feuille', ru: '{n} на лист' },
    scanPrivacy: { uk: 'Фото обробляються на пристрої й нікуди не надсилаються', en: 'Photos are processed on this device and are not sent anywhere', fr: 'Les photos sont traitées sur l’appareil et ne sont envoyées nulle part', ru: 'Фото обрабатываются на устройстве и никуда не отправляются' },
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
    scanTextReady: { uk: 'текст {n} з {total}', en: 'text {n} of {total}', fr: 'texte {n} sur {total}', ru: 'текст {n} из {total}', es: 'texto {n} de {total}' },
    scanEngineLoading: { uk: 'завантаження рушія тексту…', en: 'loading the text engine…', fr: 'chargement du moteur de texte…', ru: 'загрузка движка текста…', es: 'cargando el motor de texto…' },
    scanLedBusy: { uk: 'Текст сторінок розпізнається', en: 'Recognising the text of the pages', fr: 'Reconnaissance du texte des pages en cours', ru: 'Текст страниц распознаётся', es: 'Reconociendo el texto de las páginas' },
    scanLedDone: { uk: 'Текст усіх сторінок розпізнано', en: 'Text of every page recognised', fr: 'Texte de toutes les pages reconnu', ru: 'Текст всех страниц распознан', es: 'Texto de todas las páginas reconocido' },
    scanLedStopped: { uk: 'Розпізнавання зупинилося — решта сторінок під час збереження', en: 'Recognition stopped — the other pages are read when saving', fr: 'Reconnaissance arrêtée — les autres pages seront lues à l’enregistrement', ru: 'Распознавание остановилось — остальные страницы при сохранении', es: 'Reconocimiento detenido: las demás páginas se leen al guardar' },
    scanFindSheet: { uk: 'Краї аркуша', en: 'Sheet edges', fr: 'Bords de la feuille', ru: 'Края листа', es: 'Bordes de la hoja' },
    scanSheetNotFound: { uk: 'Краї аркуша не знайдено — підтягніть кути рукою', en: 'Sheet edges not found — drag the corners by hand', fr: 'Bords de la feuille introuvables — déplacez les coins à la main', ru: 'Края листа не найдены — подвиньте углы вручную', es: 'No se encontraron los bordes: mueve las esquinas a mano' },
    scanSkew: { uk: 'Нахил', en: 'Tilt', fr: 'Inclinaison', ru: 'Наклон', es: 'Inclinación' },
    scanSkewAuto: { uk: 'Авто', en: 'Auto', fr: 'Auto', ru: 'Авто', es: 'Automático' },
    scanSkipOcr: { uk: 'Пропустити розпізнавання тексту', en: 'Skip text recognition', fr: 'Ignorer la reconnaissance du texte', ru: 'Пропустить распознавание текста', es: 'Omitir el reconocimiento de texto' },
    scanFilterOrig: { uk: 'Оригінал', en: 'Original', fr: 'Original', ru: 'Оригинал' },
    scanFilterDoc: { uk: 'Кольоровий', en: 'Colour', fr: 'Couleur', ru: 'Цветной' },
    scanFilterBw: { uk: 'Ч/Б', en: 'B/W', fr: 'N/B', ru: 'Ч/Б' },
    scanFilterGray: { uk: 'Сірий', en: 'Grey', fr: 'Gris', ru: 'Серый' },
    scanFormat: { uk: 'Формат', en: 'Format', fr: 'Format', ru: 'Формат' },
    scanPdfA4: { uk: 'PDF · A4', en: 'PDF · A4', fr: 'PDF · A4', ru: 'PDF · A4' },
    scanPdfLetter: { uk: 'PDF · Letter (США)', en: 'PDF · Letter (US)', fr: 'PDF · Letter (US)', ru: 'PDF · Letter (США)' },
    scanPdfFit: { uk: 'PDF · за розміром фото', en: 'PDF · photo size', fr: 'PDF · taille de la photo', ru: 'PDF · по размеру фото' },
    scanJpg: { uk: 'JPG (картинки)', en: 'JPG (images)', fr: 'JPG (images)', ru: 'JPG (картинки)' },
    scanPng: { uk: 'PNG (картинки)', en: 'PNG (images)', fr: 'PNG (images)', ru: 'PNG (картинки)' },
    scanPrint: { uk: 'Друк', en: 'Print', fr: 'Imprimer', ru: 'Печать' },
    scanShare: { uk: 'Поділитися', en: 'Share', fr: 'Partager', ru: 'Поделиться' },
    scanSave: { uk: 'Зберегти на пристрій', en: 'Save to device', fr: 'Enregistrer sur l’appareil', ru: 'Сохранить на устройство' },
    scanOpen: { uk: 'Відкрити в читалці', en: 'Open in the reader', fr: 'Ouvrir dans la liseuse', ru: 'Открыть в читалке' },
    scanClear: { uk: 'Очистити все', en: 'Clear all', fr: 'Tout effacer', ru: 'Очистить всё' },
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
    scanFailed: { uk: 'Не вдалося створити файл. Спробуйте ще раз.', en: 'Could not create the file. Try again.', fr: 'Impossible de créer le fichier. Réessayez.', ru: 'Не удалось создать файл. Попробуйте ещё раз.' },
    scanEmptyTitle: { uk: 'Відскануйте документ', en: 'Scan a document', fr: 'Numérisez un document', ru: 'Отсканируйте документ' },
    scanTipText: { uk: 'Уже маєте фото документів? Зробіть із них скан.', en: 'Already have photos of documents? Turn them into a scan.', fr: 'Vous avez déjà des photos de documents ? Faites-en un scan.', ru: 'Уже есть фото документов? Сделайте из них скан.' },
    scanTipAction: { uk: 'Імпортувати з галереї →', en: 'Import from gallery →', fr: 'Importer depuis la galerie →', ru: 'Импортировать из галереи →' },
    scanPagesHead: { uk: 'Сторінки', en: 'Pages', fr: 'Pages', ru: 'Страницы' },
    scanTapHint: { uk: 'Торкніться сторінки, щоб обрізати, повернути, перезняти чи змінити порядок.', en: 'Tap a page to crop, rotate, retake or reorder it.', fr: 'Touchez une page pour la recadrer, la pivoter, la reprendre ou la déplacer.', ru: 'Коснитесь страницы, чтобы обрезать, повернуть, переснять или переставить её.' },
    scanLook: { uk: 'Вигляд сторінок', en: 'Page look', fr: 'Aspect des pages', ru: 'Вид страниц' },
    scanRotateAll: { uk: 'Повернути', en: 'Rotate', fr: 'Pivoter', ru: 'Повернуть' },
    scanFileHead: { uk: 'Файл', en: 'File', fr: 'Fichier', ru: 'Файл' },
    scanOcrDesc: { uk: 'У PDF можна шукати й копіювати', en: 'Search and copy text in the PDF', fr: 'Rechercher et copier le texte du PDF', ru: 'В PDF можно искать и копировать' },
    scanSize: { uk: 'Розмір файлу', en: 'File size', fr: 'Taille du fichier', ru: 'Размер файла' },
    scanSizeSmall: { uk: 'Менший', en: 'Smaller', fr: 'Réduite', ru: 'Меньше' },
    scanSizeNormal: { uk: 'Звичайний', en: 'Normal', fr: 'Normale', ru: 'Обычный' },
    scanSizeBest: { uk: 'Найкращий', en: 'Best', fr: 'Maximale', ru: 'Лучший' },
    scanSizeSmallHint: { uk: 'для пошти й месенджерів', en: 'for email and messengers', fr: 'pour e-mail et messageries', ru: 'для почты и мессенджеров' },
    scanSizeNormalHint: { uk: 'для друку', en: 'for printing', fr: 'pour l’impression', ru: 'для печати' },
    scanSizeBestHint: { uk: 'максимум деталей', en: 'most detail', fr: 'détails maximum', ru: 'максимум деталей' },
    scanSaveAs: { uk: 'Зберегти {fmt}', en: 'Save {fmt}', fr: 'Enregistrer {fmt}', ru: 'Сохранить {fmt}' },
    scanMoreSave: { uk: 'Інші способи зберегти', en: 'More ways to save', fr: 'Autres façons d’enregistrer', ru: 'Другие способы сохранить' },
    scanOpenDesc: { uk: 'Переклад, озвучення, пояснення слів', en: 'Translation, read-aloud, word explanations', fr: 'Traduction, lecture à voix haute, explications', ru: 'Перевод, озвучка, объяснения слов' },
    scanName: { uk: 'Назва файлу', en: 'File name', fr: 'Nom du fichier', ru: 'Название файла' },
    scanNameDefault: { uk: 'Скан', en: 'Scan', fr: 'Scan', ru: 'Скан' },
    scanMore: { uk: 'Ще', en: 'More', fr: 'Plus', ru: 'Ещё' },
    scanBack: { uk: 'Назад до сторінок', en: 'Back to pages', fr: 'Retour aux pages', ru: 'Назад к страницам' },
    scanPageOf: { uk: 'Сторінка {n} з {total}', en: 'Page {n} of {total}', fr: 'Page {n} sur {total}', ru: 'Страница {n} из {total}' },
    scanPrev: { uk: 'Попередня сторінка', en: 'Previous page', fr: 'Page précédente', ru: 'Предыдущая страница' },
    scanNext: { uk: 'Наступна сторінка', en: 'Next page', fr: 'Page suivante', ru: 'Следующая страница' },
    scanMakePage: { uk: 'Зробити сторінкою {n}', en: 'Make it page {n}', fr: 'En faire la page {n}', ru: 'Сделать страницей {n}' },
    scanCrop: { uk: 'Обрізати', en: 'Crop', fr: 'Recadrer', ru: 'Обрезать' },
    scanRotate: { uk: 'Повернути', en: 'Rotate', fr: 'Pivoter', ru: 'Повернуть' },
    scanRetake: { uk: 'Перезняти', en: 'Retake', fr: 'Reprendre', ru: 'Переснять' },
    scanLeft: { uk: 'Ліворуч', en: 'Left', fr: 'Gauche', ru: 'Влево' },
    scanRight: { uk: 'Праворуч', en: 'Right', fr: 'Droite', ru: 'Вправо' },
    scanPickMany: { uk: 'Вибрати кілька сторінок', en: 'Select several pages', fr: 'Sélectionner plusieurs pages', ru: 'Выбрать несколько страниц' },
    scanSelectDone: { uk: 'Готово', en: 'Done', fr: 'Terminé', ru: 'Готово' },
    scanLookTool: { uk: 'Вигляд', en: 'Look', fr: 'Aspect', ru: 'Вид' },
    scanThisPage: { uk: 'Ця сторінка', en: 'This page', fr: 'Cette page', ru: 'Эта страница' },
    scanOrder: { uk: 'Порядок', en: 'Order', fr: 'Ordre', ru: 'Порядок' },
    scanGalleryShort: { uk: 'Галерея', en: 'Gallery', fr: 'Galerie', ru: 'Галерея' },
    scanSaveDevice: { uk: 'На пристрій', en: 'To device', fr: 'Sur l’appareil', ru: 'На устройство' },
    scanOpenShort: { uk: 'У читалку', en: 'To reader', fr: 'Dans la liseuse', ru: 'В читалку' },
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
// view — сторінка, відкрита великою (її готове зображення показується за viewUrl); retake — сторінка, яку знімають наново.
const scanState = { pages: [], busy: false, edit: null, nextId: 1, controller: null, view: null, viewUrl: null, viewOut: null, retake: null, panel: '', selecting: false, lookScope: 'all', exporting: false, exportWaiting: false };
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
// Рамка нової сторінки — краї аркуша, лише коли пошук певен (scanDetectSheet), інакше усе фото. Старий пошук країв
// власник прибрав 2026-11-01 («це не працює; має виділятися усе фото, а рамку я зміню, якщо захочу»): той ставив рамку
// завжди, навіть помиляючись. Новий (2026-12-02, «якщо буде працювати дуже добре, то так») відмовляється за будь-якого
// сумніву, тож гірше, ніж «усе фото», не буває; рамку, як і раніше, можна змінити в редакторі («Усе фото», «Краї аркуша»).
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
// skew (градуси) — нахил рядків тексту на вирівняній сторінці: сторінка ще й повертається на −skew навколо центру, тож
// рядки стають паралельні краям екрана (власник, 2026-12-02, скриншот: рядки похилі, підсвітка речення рівна — не на
// рядку). Кути, що виходять за аркуш, — білі.
function scanWarp(canvas, corners, release = false, skew = 0) {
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
    const a = (skew || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cx = ow / 2, cy = oh / 2;
    for (let v0 = 0, o = 0; v0 < oh; v0++) {
        for (let u0 = 0; u0 < ow; u0++, o += 4) {
            let u = u0, v = v0;
            if (a) {
                const du = u0 - cx, dv = v0 - cy;
                u = cx + du * ca - dv * sa; v = cy + du * sa + dv * ca;
                if (u < 0 || v < 0 || u > ow || v > oh) { d[o] = d[o + 1] = d[o + 2] = d[o + 3] = 255; continue; }
            }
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
// Нахил рядків тексту на фото, у градусах (додатний — рядки йдуть униз праворуч), або 0, якщо впевненості немає.
// Темні точки зменшеної копії проєктуються на вертикаль під різними кутами: під кутом рядків вони збираються у вузькі
// смуги (сума квадратів гістограми найбільша). Спершу крок 0.5° у межах ±SCAN_SKEW_MAX, потім 0.1° біля найкращого.
// Фото збоку (текст вертикальний), сторінка без тексту чи з малюнком на пів аркуша не дають явного виграшу — тоді 0.
const SCAN_SKEW_MAX = 12;
// Нахил рядків уже вирізаного аркуша: на все фото — по самому фото, інакше по зменшеній вирізаній копії.
function scanSkewOf(source, corners) {
    if (corners.every((c, i) => c[0] === SCAN_FULL[i][0] && c[1] === SCAN_FULL[i][1])) return scanEstimateSkew(source);
    const k = Math.min(1, 1200 / Math.max(source.width, source.height)), small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(source.width * k)); small.height = Math.max(1, Math.round(source.height * k));
    small.getContext('2d').drawImage(source, 0, 0, small.width, small.height);
    const flat = scanRotate(scanWarp(small, corners), 0); small.width = 0;
    try { return scanEstimateSkew(flat); } finally { flat.width = 0; }
}
// Темні точки (текст) зменшеної копії: { xs, ys, w, h } або null, якщо тексту замало.
function scanInkPoints(canvas) {
    const k = Math.min(1, 900 / Math.max(canvas.width, canvas.height));
    const w = Math.max(1, Math.round(canvas.width * k)), h = Math.max(1, Math.round(canvas.height * k));
    const small = document.createElement('canvas'); small.width = w; small.height = h;
    const ctx = small.getContext('2d', { willReadFrequently: true }); ctx.drawImage(canvas, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data, lum = scanLuma(data, w * h); small.width = small.height = 0;
    // Кольорові темні точки (прожилки дерев'яного столу довкола аркуша) — не текст: їх рівномірний «шум» розмивав кут
    // у смугах, де аркуш межує зі столом. Друкований текст — сірий/чорний.
    const bg = scanBackground(lum, w, h), xs = [], ys = [];
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        if (lum[i] >= scanBgAt(bg, x, y) * 0.62) continue;
        const j = i * 4, r = data[j], g = data[j + 1], b = data[j + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 70) continue;
        xs.push(x); ys.push(y);
    }
    return xs.length < 200 ? null : { xs, ys, w, h };
}
// Оцінка кута для набору точок (індекси from..to у масивах, відсортованих за y): score(deg) — сума квадратів гістограми
// проєкцій; best — найкращий кут (0.5°, потім 0.1°), ratio — у скільки разів він кращий за 0°.
function scanAngleFit(pts, idx) {
    const { xs, ys, w, h } = pts, step = Math.max(1, Math.floor(idx.length / 60000));
    const span = Math.ceil(h + w * Math.tan(SCAN_SKEW_MAX * Math.PI / 180)) + 2, hist = new Float64Array(span * 2 + 2);
    const score = deg => {
        const t = Math.tan(deg * Math.PI / 180); hist.fill(0);
        for (let j = 0; j < idx.length; j += step) { const i = idx[j]; hist[Math.round(ys[i] - xs[i] * t) + span]++; }
        let s = 0; for (let i = 0; i < hist.length; i++) s += hist[i] * hist[i]; return s;
    };
    const flat = score(0); let best = 0, bestScore = flat;
    for (let d = -SCAN_SKEW_MAX; d <= SCAN_SKEW_MAX + 1e-9; d += 0.5) { const sc = score(d); if (sc > bestScore) { bestScore = sc; best = d; } }
    for (let d = best - 0.4; d <= best + 0.4 + 1e-9; d += 0.1) { const sc = score(d); if (sc > bestScore) { bestScore = sc; best = d; } }
    return { best: Math.round(best * 10) / 10, bestScore, ratio: bestScore / flat, score, n: idx.length };
}
const SCAN_SKEW_BANDS = 6;
// Кути рядків окремо в кожній із SCAN_SKEW_BANDS горизонтальних смуг: [{ y (середина смуги, 0..h), angle, n }] — лише
// смуги, де кут знайдено впевнено (виграш ≥ 8 % проти 0°, досить тексту). Фото аркуша під кутом (не згори) має рядки
// з різним нахилом угорі й унизу (власник, 2026-12-07: «деяка частина речень — перпендикулярно до вісі, деяка має
// досить сильний нахил»).
function scanBandAngles(pts) {
    const { ys, h } = pts, bands = [];
    for (let b = 0; b < SCAN_SKEW_BANDS; b++) {
        const y0 = h * b / SCAN_SKEW_BANDS, y1 = h * (b + 1) / SCAN_SKEW_BANDS, idx = [];
        for (let i = 0; i < ys.length; i++) if (ys[i] >= y0 && ys[i] < y1) idx.push(i);
        if (idx.length < Math.max(150, ys.length * 0.04)) continue;
        const fit = scanAngleFit(pts, idx);
        if (fit.ratio > 1.08 && Math.abs(fit.best) < SCAN_SKEW_MAX) bands.push({ y: (y0 + y1) / 2, angle: fit.best, n: idx.length, fit });
    }
    return bands;
}
function scanEstimateSkew(canvas) {
    const pts = scanInkPoints(canvas); if (!pts) return 0;
    const all = scanAngleFit(pts, pts.xs.map((_, i) => i));
    const bands = scanBandAngles(pts);
    let best = all.ratio > 1.08 ? all.best : 0;
    // Кут, за яким рівна більшість рядків: кожна впевнена смуга голосує своїм текстом (n) за кут d — тим більше, чим
    // ближче d до її найкращого кута (її score(d) / score(best)). Так кут не «розмивається» між частинами сторінки з
    // різним нахилом, а бере сторону більшої частини (власник, 2026-12-07: «золота середина»).
    if (bands.length >= 2) {
        let bestVote = -1;
        for (let d = -SCAN_SKEW_MAX + 0.5; d <= SCAN_SKEW_MAX - 0.5 + 1e-9; d += 0.1) {
            let v = 0; for (const b of bands) v += b.n * b.fit.score(d) / b.fit.bestScore;
            if (v > bestVote) { bestVote = v; best = Math.round(d * 10) / 10; }
        }
    }
    return Math.abs(best) >= 0.3 && Math.abs(best) < SCAN_SKEW_MAX ? best : 0;
}
// Перспектива по рядках тексту, коли краї аркуша не знайдено (рамка — усе фото): фото зроблене під кутом, і рядки
// внизу нахилені інакше, ніж угорі. Такі рядки сходяться в одну точку; рамка, верхній і нижній краї якої лежать на
// цих рядках, а бічні — на краях фото, після вирівнювання робить рівними ВСІ рядки, а не лише частину. Повертає таку
// рамку (частки фото, усі кути в межах фото) або null, якщо різниця нахилів мала (досить повороту) чи кути смуг не
// лягають на одну пряму (не перспектива — краще лишити все фото й поворот за більшістю рядків).
function scanTextKeystone(canvas) {
    const pts = scanInkPoints(canvas); if (!pts) return null;
    const bands = scanBandAngles(pts);
    if (bands.length < 3) return null;
    const { w, h } = pts;
    if (bands[bands.length - 1].y - bands[0].y < h * 0.4) return null;
    // нахил рядка (тангенс) — лінійний від висоти: s(y) = a + b·y (зважено за кількістю тексту смуги)
    let sw = 0, sy = 0, ss = 0, syy = 0, sys = 0;
    for (const { y, angle, n } of bands) { const s = Math.tan(angle * Math.PI / 180); sw += n; sy += n * y; ss += n * s; syy += n * y * y; sys += n * y * s; }
    const den = sw * syy - sy * sy; if (!(den > 0)) return null;
    const b = (sw * sys - sy * ss) / den, a = (ss - b * sy) / sw;
    for (const { y, angle } of bands) if (Math.abs(Math.atan(a + b * y) * 180 / Math.PI - angle) > 0.6) return null;
    const turn = Math.abs(Math.atan(a + b * h) - Math.atan(a)) * 180 / Math.PI;
    if (turn < 0.8) return null;
    // нахили відносно середнього: середній кут потім знімає звичайний поворот (scanSkewOf), а рамка — лише різницю,
    // тож для майже рівного фото вона майже прямокутна (не скошує літери)
    const mean = ss / sw, cx = w / 2, slope = y => a + b * y - mean;
    const edge = (yc, sign) => { let y = yc; for (let i = 0; i < 8; i++) y = yc + sign * Math.abs(slope(y)) * cx; return y; };
    const yt = edge(0, 1), yb = edge(h, -1), st = slope(yt), sb = slope(yb);
    const quad = [[0, yt - st * cx], [w, yt + st * cx], [w, yb + sb * cx], [0, yb - sb * cx]];
    if (quad.some(([, y]) => y < -0.5 || y > h + 0.5) || yb - yt < h * 0.5) return null;
    return quad.map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]);
}
// ---------- краї аркуша ----------
// Аркуш на фото: світлий і безбарвний на темнішому чи кольоровому столі (власник, 2026-12-02: «якщо автоматичний пошук
// країв листка буде працювати дуже добре, то так; якщо раз через раз, то не потрібно»). Тому рамка ставиться лише тоді,
// коли знахідка однозначна; інакше null — лишається все фото, як раніше, а рамку можна підтягнути рукою.
// Кроки на копії ~360 px: «папірність» точки = яскравість − 1.2 × насиченість; поріг Оцу; дірки в аркуші (текст,
// малюнки, дірки від перфоратора) заповнюються — фоном вважається лише те, що з'єднане з краєм фото; найбільша пляма —
// аркуш; кути — крайні точки по діагоналях. Перевірки: аркуш і стіл чітко різні (розрив Оцу), аркуш — від 15 до 92 %
// фото, пляма майже повністю заповнює свій чотирикутник (це прямокутний аркуш, а не відблиск чи частина столу),
// чотирикутник опуклий, із не надто гострими кутами, і не прилягає до країв фото з усіх боків.
function scanDetectSheet(canvas) {
    const k = Math.min(1, 360 / Math.max(canvas.width, canvas.height));
    const w = Math.max(8, Math.round(canvas.width * k)), h = Math.max(8, Math.round(canvas.height * k)), n = w * h;
    const small = document.createElement('canvas'); small.width = w; small.height = h;
    const cx = small.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high'; cx.drawImage(canvas, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h).data; small.width = small.height = 0;
    const score = new Uint8Array(n), hist = new Float64Array(256);
    for (let i = 0, o = 0; i < n; i++, o += 4) {
        const r = d[o], g = d[o + 1], b = d[o + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const v = Math.max(0, Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b - 1.2 * (mx - mn))));
        score[i] = v; hist[v]++;
    }
    // Поріг Оцу і наскільки два класи розділені (відношення міжкласової дисперсії до загальної).
    let sum = 0, sumSq = 0; for (let v = 0; v < 256; v++) { sum += v * hist[v]; sumSq += v * v * hist[v]; }
    const mean = sum / n, total = sumSq / n - mean * mean;
    let wB = 0, sB = 0, bestT = 0, bestVar = 0, mLo = 0, mHi = 0;
    for (let t = 0; t < 255; t++) {
        wB += hist[t]; sB += t * hist[t]; if (!wB || wB === n) continue;
        const m0 = sB / wB, m1 = (sum - sB) / (n - wB), between = wB * (n - wB) / (n * n) * (m0 - m1) ** 2;
        if (between > bestVar) { bestVar = between; bestT = t; mLo = m0; mHi = m1; }
    }
    if (!(total > 0) || bestVar / total < 0.6 || mHi - mLo < 60 || mHi < 120) return null;
    // Фон — точки нижче порогу, з'єднані з краєм фото; решта (аркуш разом із текстом і дірками) — кандидат.
    const BG = 1, SHEET = 2, mark = new Uint8Array(n), stack = [];
    const pushBg = i => { if (!mark[i] && score[i] <= bestT) { mark[i] = BG; stack.push(i); } };
    for (let x = 0; x < w; x++) { pushBg(x); pushBg((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { pushBg(y * w); pushBg(y * w + w - 1); }
    while (stack.length) {
        const i = stack.pop(), x = i % w, y = (i / w) | 0;
        if (x > 0) pushBg(i - 1); if (x < w - 1) pushBg(i + 1); if (y > 0) pushBg(i - w); if (y < h - 1) pushBg(i + w);
    }
    // Найбільша з'єднана пляма не-фону (і друга за розміром: два аркуші поруч — неоднозначно, рамки немає).
    let best = null, second = 0;
    for (let s0 = 0; s0 < n; s0++) {
        if (mark[s0]) continue;
        const comp = []; mark[s0] = SHEET; stack.push(s0);
        while (stack.length) {
            const i = stack.pop(); comp.push(i); const x = i % w, y = (i / w) | 0;
            for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !mark[j]) { mark[j] = SHEET; stack.push(j); }
        }
        if (!best || comp.length > best.length) { if (best) second = Math.max(second, best.length); best = comp; }
        else second = Math.max(second, comp.length);
    }
    if (!best || best.length < n * 0.15 || best.length > n * 0.92 || second > best.length * 0.35) return null;
    let tl = null, tr = null, br = null, bl = null;
    for (const i of best) {
        const x = i % w, y = (i / w) | 0, s = x + y, df = x - y;
        if (!tl || s < tl[2]) tl = [x, y, s]; if (!br || s > br[2]) br = [x, y, s];
        if (!tr || df > tr[2]) tr = [x, y, df]; if (!bl || df < bl[2]) bl = [x, y, df];
    }
    const rough = [tl, tr, br, bl].map(([x, y]) => [x + 0.5, y + 0.5]);
    const quad = scanFitSheetSides(best, w, h, rough) || rough;
    let area = 0, sign = 0, convex = true;
    for (let i = 0; i < 4; i++) {
        const [a0, a1] = quad[i], [b0, b1] = quad[(i + 1) % 4], [c0, c1] = quad[(i + 2) % 4];
        area += a0 * b1 - b0 * a1;
        const cross = (b0 - a0) * (c1 - b1) - (b1 - a1) * (c0 - b0);
        if (!sign) sign = Math.sign(cross); else if (Math.sign(cross) !== sign) convex = false;
        const v1 = [a0 - b0, a1 - b1], v2 = [c0 - b0, c1 - b1];
        const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
        if (Math.abs(cos) > Math.cos(55 * Math.PI / 180)) convex = false;   // кут аркуша між 55° і 125°
    }
    area = Math.abs(area) / 2;
    if (!convex || best.length < area * 0.9 || best.length > area * 1.1) return null;
    // Аркуш, що торкається всіх чотирьох країв фото, — це вже скан на все фото: рамка не потрібна.
    const edge = 2, touches = [quad.some(q => q[0] < edge), quad.some(q => q[0] > w - edge), quad.some(q => q[1] < edge), quad.some(q => q[1] > h - edge)].filter(Boolean).length;
    if (touches >= 4) return null;
    // Два кути аркуша за кадром — він обрізаний фото; рамка по видимих краях зрізала б його, тож краще все фото.
    if (quad.filter(([x, y]) => x < 0.5 || y < 0.5 || x > w - 0.5 || y > h - 0.5).length >= 2) return null;
    if (!scanSheetEdgesHold(quad, d, score, mark, w, h, bestT)) return null;
    return quad.map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]);
}
// Край рамки — справді край аркуша: уздовж кожної сторони відразу всередині — папір (вище порогу), а відразу зовні — той
// самий стіл, що й по краях фото (колір близький до середнього кольору фону). Інакше рамка пройшла по темному малюнку
// на самій сторінці, по тіні між сторінками розвороту чи по клітинках скатертини — і зрізала б вміст (перевірено на таких
// фото 2026-12-02). Зразки — у середніх 70 % кожної сторони, ≈1 % розміру від неї; поза фото зовнішні не беруться.
// Усередині папером мають бути 80 % зразків, назовні столом — 60 %.
function scanSheetEdgesHold(quad, d, score, mark, w, h, thr) {
    // Колір столу — лише зі смуги вздовж країв фото: темний малюнок на самій сторінці, що торкається її краю, теж
    // з'єднаний із фоном, але це не стіл.
    const ring = Math.max(2, Math.round(0.04 * Math.min(w, h))), table = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (x >= ring && y >= ring && x < w - ring && y < h - ring) continue;
        const i = y * w + x; if (mark[i] === 1) table.push(i * 4);
    }
    if (table.length < 20) return false;
    const mean = [0, 0, 0]; for (const o of table) { mean[0] += d[o]; mean[1] += d[o + 1]; mean[2] += d[o + 2]; }
    mean[0] /= table.length; mean[1] /= table.length; mean[2] /= table.length;
    let dev = 0; for (const o of table) dev += Math.abs(d[o] - mean[0]) + Math.abs(d[o + 1] - mean[1]) + Math.abs(d[o + 2] - mean[2]);
    const tol = Math.max(50, 2.5 * dev / table.length);
    let cx = 0, cy = 0; for (const [x, y] of quad) { cx += x / 4; cy += y / 4; }
    const off = Math.max(3, Math.round(0.011 * Math.max(w, h)));
    for (let side = 0; side < 4; side++) {
        const a = quad[side], b = quad[(side + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        let nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if ((cx - mx) * nx + (cy - my) * ny > 0) { nx = -nx; ny = -ny; }   // n — назовні
        let inOk = 0, inN = 0, outOk = 0, outN = 0;
        for (let k = 0; k <= 24; k++) {
            const t = 0.15 + 0.7 * k / 24, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
            const ix = Math.round(px - nx * off), iy = Math.round(py - ny * off);
            if (ix >= 0 && iy >= 0 && ix < w && iy < h) { inN++; if (score[iy * w + ix] > thr) inOk++; }
            const ox = Math.round(px + nx * off), oy = Math.round(py + ny * off);
            if (ox >= 0 && oy >= 0 && ox < w && oy < h) {
                const o = (oy * w + ox) * 4; outN++;
                if (Math.abs(d[o] - mean[0]) + Math.abs(d[o + 1] - mean[1]) + Math.abs(d[o + 2] - mean[2]) <= tol) outOk++;
            }
        }
        if (inN && inOk < inN * 0.8) return false;
        if (outN >= 6 && outOk < outN * 0.6) return false;   // 0.6: під аркушем може виступати стос інших аркушів
    }
    return true;
}
// Крайні точки по діагоналях — це кути, лише поки кути аркуша цілі. Зрізаний чи загнутий кут (власник, 2026-12-02: аркуш
// із відрізаним верхнім лівим кутом) зсуває таку точку всередину, і рамка зрізала б поле. Тому через межові точки кожної
// сторони проводиться пряма (найменші квадрати, двічі з відкиданням далеких точок), а кут — перетин сусідніх прямих.
// Межа фото — не край аркуша: її точки не враховуються (аркуш, що виходить за кадр, отримує кут за межами фото).
function scanFitSheetSides(comp, w, h, rough) {
    const inside = new Uint8Array(w * h); for (const i of comp) inside[i] = 1;
    const sides = [[], [], [], []];
    const lines = rough.map((a, i) => { const b = rough[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1; return { a, dx: dx / len, dy: dy / len, len }; });
    for (const i of comp) {
        const x = i % w, y = (i / w) | 0;
        if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
        if (inside[i - 1] && inside[i + 1] && inside[i - w] && inside[i + w]) continue;
        const px = x + 0.5, py = y + 0.5;
        let bestSide = -1, bestDist = Infinity;
        lines.forEach((l, s) => {
            const t = ((px - l.a[0]) * l.dx + (py - l.a[1]) * l.dy) / l.len;
            if (t < 0.08 || t > 0.92) return;   // біля кутів точка може належати обом сторонам
            const dist = Math.abs((px - l.a[0]) * l.dy - (py - l.a[1]) * l.dx);
            if (dist < bestDist) { bestDist = dist; bestSide = s; }
        });
        if (bestSide >= 0) sides[bestSide].push([px, py]);
    }
    // Сторона: спершу лише точки біля її грубого положення (інакше стос аркушів чи край кадру тягнуть пряму вбік), далі —
    // точки біля підігнаної прямої. Пряма, що відхилилася від грубої більше ніж на 15°, — не край аркуша: тоді груба лінія.
    const near = Math.max(4, 0.04 * Math.max(w, h));
    const fit = (pts, l) => {
        const asRough = { mx: l.a[0], my: l.a[1], dx: l.dx, dy: l.dy };
        let line = asRough;
        for (let pass = 0; pass < 3; pass++) {
            const res = pts.map(([x, y]) => Math.abs((x - line.mx) * line.dy - (y - line.my) * line.dx));
            let tol = near;
            if (pass) { const sorted = res.slice().sort((p, q) => p - q); tol = Math.max(1.5, Math.min(near, 2.5 * sorted[sorted.length >> 1])); }
            const use = pts.filter((_, j) => res[j] <= tol);
            if (use.length < 12) return asRough;
            let mx = 0, my = 0; for (const [x, y] of use) { mx += x; my += y; } mx /= use.length; my /= use.length;
            let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of use) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
            const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
            let dx = Math.cos(ang), dy = Math.sin(ang);
            if (dx * l.dx + dy * l.dy < 0) { dx = -dx; dy = -dy; }
            if (dx * l.dx + dy * l.dy < Math.cos(15 * Math.PI / 180)) return asRough;
            line = { mx, my, dx, dy };
        }
        return line;
    };
    const fitted = sides.map((pts, i) => fit(pts, lines[i]));
    const corners = [];
    for (let i = 0; i < 4; i++) {
        const p = fitted[(i + 3) % 4], q = fitted[i];   // кут i — між стороною перед ним і стороною після нього
        const det = p.dx * q.dy - p.dy * q.dx; if (Math.abs(det) < 1e-6) return null;
        const t = ((q.mx - p.mx) * q.dy - (q.my - p.my) * q.dx) / det;
        const c = [p.mx + p.dx * t, p.my + p.dy * t];
        if (Math.hypot(c[0] - rough[i][0], c[1] - rough[i][1]) > 0.25 * Math.max(w, h)) return null;   // прямі не про цей аркуш
        corners.push(c);
    }
    return corners;
}
const SCAN_TABLE_LO = 0.35, SCAN_TABLE_HI = 0.5;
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
    // Стіл навколо аркуша — не папір. Рамка нової сторінки — усе фото, і темний стіл бралася за «дуже темний папір»: ділення
    // на нього роздувало стіл у брудну коричнево-рожеву смугу навколо сторінки (власник, 2026-11-30: «працює некоректно»).
    // Тож клітинка, набагато темніша за папір сторінки (SCAN_TABLE_LO частки), лишається як є (ділиться на справжній папір),
    // між SCAN_TABLE_LO і SCAN_TABLE_HI — плавний перехід; тінь на самому аркуші (світліша за SCAN_TABLE_HI) вирівнюється, як і раніше.
    const sorted = Float32Array.from(grid).sort(), paperLevel = Math.max(24, sorted[Math.floor(sorted.length * .9)]);
    for (let i = 0; i < grid.length; i++) {
        const t = (grid[i] / paperLevel - SCAN_TABLE_LO) / (SCAN_TABLE_HI - SCAN_TABLE_LO);
        if (t < 1) grid[i] = t <= 0 ? paperLevel : paperLevel + (grid[i] - paperLevel) * t;
    }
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
        const out = scanRotate(scanFilter(scanWarp(canvas, page.corners, release || !source, page.skew || 0), page.filter), page.rotation);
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
    // Власний /ID у кожного PDF сканера: без нього PDF.js рахує відбиток книжки з першого кілобайта, а він однаковий у
    // сканів з тим самим числом і розміром сторінок — і розпізнаний текст (js/pdf-ocr.js) та переклади сторінок плутали книжки.
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    push(`trailer\n<< /Size ${info + 1} /Root 1 0 R /Info ${info} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
}

// ---------- розпізнавання тексту (Tesseract, на пристрої) ----------
// Щоб PDF зі сканера був клікабельним, як книги з текстовим шаром: кожна сторінка розпізнається, і слова з їхніми рамками
// лягають у PDF невидимим текстом. Бібліотека й мовні дані — у vendor/tesseract-7.0.0 (завантажуються лише тут), фото
// нікуди не надсилаються. Результат кешується на сторінці, поки її зображення (page.out) те саме.
const SCAN_OCR_DIR = 'vendor/tesseract-7.0.0/', SCAN_OCR_SIDE = 2200;
// Української немає (власник, 2026-12-02: «для української мови не потрібний рушій»): збережений раніше вибір «ukr»
// scanStored відкидає, і сторінка читається мовою за замовчуванням.
const SCAN_OCR_LANGS = [['fra', 'Français'], ['eng', 'English'], ['deu', 'Deutsch'], ['spa', 'Español']];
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
// Мова інтерфейсу — не мова сторінки: українець, що вчить французьку, фотографує французький текст. Тому — мова книжки
// (вибрана вручну важливіша за метадані), а без неї (і для української книжки) французька модель: вона читає англійську
// так само добре, як eng, і зберігає акценти (виміряно 2026-11-27: fra 95/94, eng на французькій 88).
function scanOcrLangDefault() {
    const map = { fr: 'fra', en: 'eng', de: 'deu', es: 'spa' };
    return map[state.bookLangManual] || map[state.bookLangMeta] || 'fra';
}
// ---------- розпізнавання тексту (PP-OCRv6, на пристрої) ----------
// Латинські мови читає PP-OCRv6 tiny (js/scan-ocr-worker.mjs, окремий модульний Worker): виміряно 2026-11-28 на 24
// сторінках Complete French і Par Ici — дотик у правильне слово на фото 94 % проти 61 % у Tesseract, на рівному скані
// 96 % проти 83 %; ціна — приблизно втричі довше на сторінку й одноразово ~21 МБ рушія та моделей (зберігаються на
// телефоні, js/scan-ocr-worker.mjs). Tesseract — лише запасний шлях, якщо новий рушій не запуститься (старий браузер без
// модульних Worker чи WebAssembly SIMD); української моделі немає (власник, 2026-12-02).
const SCAN_PADDLE_WORKER = 'js/scan-ocr-worker.mjs?v=0d9c4cffcc99', SCAN_PADDLE_LANGS = new Set(['fra', 'eng', 'deu', 'spa']);
let scanPaddle = null, scanPaddleSeq = 0, scanPaddleBroken = false, scanPaddleWorked = false;
// Звідки рушій узявся востаннє: stored — з телефона, downloaded — з мережі (перший раз), partly stored (📋 звіт).
let scanEngineFrom = '';
function scanStatusEngine(from) {
    scanEngineFrom = from; scanBg.loading = from === 'loading';
    scanBgTrace(from === 'loading' ? 'engine loading' : 'engine ' + from);
    scanSyncHeader();
}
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
// Розпізнавач, що перестав відповідати (телефон тихо прибив Worker через пам'ять, рушій застряг), не має вічно тримати
// «Розпізнавання тексту 2 з 5…» без кнопки «Скасувати» (власник, 2026-11-30: «кілька раз обривалося»). Тому — межа часу:
// завантаження рушія й моделей (мережа) і одна сторінка (на телефоні 5–30 с). Після неї сторінку читає запасний шлях
// або вона лишається без тексту, а збереження йде далі. Об'єкт, а не числа, щоб тести могли вкоротити межі.
const SCAN_OCR_TIMEOUT = { load: 180000, page: 120000 };
function scanWithin(promise, ms) {
    let timer;
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('ocr timeout')), ms); });
    return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
// Ті самі слова, що й від Tesseract нижче: рамка слова з колонок CTC, ly0/ly1 — похила смуга рядка в точці слова.
async function scanPaddlePage(page) {   // page: { out, w, h } — the image as it was when recognition started
    if (!scanPaddle?.loaded) {
        scanStatusEngine('loading');
        let from;
        try { ({ from } = await scanWithin(scanPaddleCall({ type: 'load' }), SCAN_OCR_TIMEOUT.load)); }
        catch (e) { scanStatusEngine('load failed: ' + (e && e.message || e)); throw e; }
        if (scanPaddle) scanPaddle.loaded = true;
        scanStatusEngine(from);
        // Рушій тепер на телефоні (js/scan-ocr-worker.mjs, кеш reader-scan-ocr): просимо браузер не чистити його за браком місця.
        if (from === 'downloaded') { try { navigator.storage?.persist?.(); } catch (e) {} }
    }
    const k = Math.min(1, SCAN_OCR_SIDE / Math.max(page.w, page.h));
    const bitmap = k < 1 ? await createImageBitmap(page.out, { resizeWidth: Math.round(page.w * k), resizeHeight: Math.round(page.h * k), resizeQuality: 'high' })
                         : await createImageBitmap(page.out);
    const back = page.w / bitmap.width;
    const { words } = await scanWithin(scanPaddleCall({ type: 'recognize', bitmap }, [bitmap]), SCAN_OCR_TIMEOUT.page);
    return words.map(w => ({ t: w.t, x0: w.x0 * back, y0: w.y0 * back, x1: w.x1 * back, y1: w.y1 * back, ly0: w.ly0 * back, ly1: w.ly1 * back }));
}
// Слова сторінки з рамками в пікселях page.out; висота кожного слова — висота його рядка (рівний текстовий шар).
async function scanOcrPage(target, lang) {
    if (target.ocr && target.ocr.out === target.out && target.ocr.lang === lang) return;
    // Знімок зображення на початку: фонове розпізнавання (scanBgOcr) може йти, поки сторінку повертають чи обрізають.
    // Тоді текст запишеться для старого зображення, не збіжеться з новим page.out і сторінка розпізнається ще раз.
    const page = { out: target.out, w: target.w, h: target.h };
    if (SCAN_PADDLE_LANGS.has(lang) && !scanPaddleBroken) {
        try { target.ocr = { out: page.out, lang, words: await scanPaddlePage(page) }; scanPaddleWorked = true; return; }
        catch (e) {
            // Рушій ні разу не запустився (немає модульних Worker, SIMD тощо) — далі все читає Tesseract. Якщо ж він уже
            // працював, Tesseract підхоплює лише цю сторінку, а наступна знову піде через PP-OCRv6 (новий Worker).
            console.warn('PP-OCRv6 failed, this page falls back to Tesseract:', e);
            if (e.message === 'stopped') throw e;   // зупинено («Пропустити розпізнавання») — Tesseract не підхоплює
            if (!scanPaddleWorked) scanPaddleBroken = true;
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
    let data;
    try { ({ data } = await scanWithin(worker.recognize(image, {}, { blocks: true, text: false }), SCAN_OCR_TIMEOUT.page)); }
    catch (e) {
        // Застряглий Tesseract закривається: наступна сторінка підніме новий, а ця лишиться без тексту (scanOcrAll).
        if (e.message === 'ocr timeout' && scanOcrWorker === worker) { scanOcrWorker = null; scanOcrWorkerLang = ''; Promise.resolve().then(() => worker.terminate()).catch(() => {}); }
        throw e;
    }
    const words = [];
    for (const block of data.blocks || []) for (const para of block.paragraphs || []) for (const line of para.lines || []) {
        const kept = (line.words || []).filter(w => (w.text || '').trim() && w.confidence >= 20);
        for (const [w, band] of scanWordBands(line, kept)) words.push({ t: w.text.trim(), x0: w.bbox.x0 * back, y0: w.bbox.y0 * back, x1: w.bbox.x1 * back, y1: w.bbox.y1 * back, ly0: band[0] * back, ly1: band[1] * back });
    }
    target.ocr = { out: page.out, lang, words };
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
async function scanOcrAll(lang, pages = scanState.pages, cancel = null) {
    try {
        for (let i = 0, done = 0; i < pages.length && !cancel?.stopped; i++) {
            scanStatus(t('scanOcrBusy').replace('{n}', i + 1).replace('{total}', pages.length));
            if (pages[i].ocr && pages[i].ocr.out === pages[i].out && pages[i].ocr.lang === lang) continue;
            if (done && done % SCAN_OCR_RECYCLE === 0) await scanOcrStop();
            // сторінка, яку не вдалося розпізнати, лишається без тексту; решта розпізнається далі
            try { await scanOcrPage(pages[i], lang); done++; scanExportStep('ocr ' + (i + 1) + '/' + pages.length); scanSyncHeader(); }
            catch (e) { if (cancel?.stopped) break; scanExportStep('ocr ' + (i + 1) + ' failed: ' + (e && e.message || e)); if (i === 0 && !window.Tesseract) throw e; }
        }
    } finally { await scanOcrStop(); }
}

// ---------- фонове розпізнавання ----------
// Текст кожної сторінки розпізнається одразу після знімка, по одній сторінці, поки людина знімає далі чи править кадр:
// на слабкому телефоні це хвилини, і раніше вони всі припадали на «У читалку» (власник, 2026-12-02, Android 10: «не міг
// перейти в рідер … мені потрібне розпізнавання тексту»). Тоді збереження бере вже готовий текст (scanOcrAll пропускає
// розпізнані сторінки). Лише для «На пристрої» і PDF з увімкненим «Текст»; не поки сканер зайнятий, не у фоні, не під
// час знімка (камера на слабкому телефоні сама потребує пам'яті).
const scanBg = { timer: 0, running: null, cancel: null, done: 0, failsInRow: 0, paused: false, loading: false };
// Рушій двічі поспіль не впорався (не відповідає, телефон прибив Worker) — фонова робота стає до наступного відкриття
// сканера, а не пробує кожну сторінку по 2–3 хвилини (власник, 2026-12-02: «завантажив 12 фото і рушій завис»).
const SCAN_BG_MAX_FAILS = 2;
// Хід фонового розпізнавання — у звіті 📋 (scanCameraReport → bgOcr): завантаження рушія, час кожної сторінки, збої.
// Зберігається між перезавантаженнями вкладки, як і хід збереження.
const SCAN_BG_TRACE_KEY = 'reader_scan_bg_trace';
function scanBgTrace(step) {
    let trace; try { trace = JSON.parse(localStorage.getItem(SCAN_BG_TRACE_KEY) || '[]'); } catch (e) { trace = []; }
    if (!Array.isArray(trace)) trace = [];
    trace.push([new Date().toISOString().slice(11, 19), step]);
    scanStore(SCAN_BG_TRACE_KEY, JSON.stringify(trace.slice(-30)));
}
function scanBgTraceReport() { try { return JSON.parse(localStorage.getItem(SCAN_BG_TRACE_KEY) || 'null'); } catch (e) { return null; } }
function scanBgOcrWanted() {
    return scanIsOpen() && !scanUsesServer() && !!scanEl('scan-ocr')?.checked && (scanEl('scan-format')?.value || '').startsWith('pdf');
}
function scanBgOcrNext(lang) {
    return scanState.pages.find(p => !p.previewOnly && p.out && !(p.ocr && p.ocr.out === p.out && p.ocr.lang === lang) && p.bgOcrFailed !== p.out);
}
function scanBgOcrKick(delay = 700) {
    clearTimeout(scanBg.timer);
    if (!scanBg.running) scanBg.timer = setTimeout(scanBgOcrRun, delay);
}
async function scanBgOcrRun() {
    if (scanBg.running) return;
    if (!scanBgOcrWanted()) { if (!scanState.exporting) scanBgOcrIdle(); return; }
    if (scanBg.paused) return;
    if (scanState.busy || scanState.edit || document.hidden) { scanBgOcrKick(1500); return; }
    const lang = scanEl('scan-ocr-lang').value, page = scanBgOcrNext(lang);
    if (!page) { scanBgOcrIdle(); return; }   // усе розпізнано: пам'ять рушія звільняється
    const cancel = scanBg.cancel = { stopped: false };
    if (scanBg.done && scanBg.done % SCAN_OCR_RECYCLE === 0) await scanOcrStop();
    const n = scanState.pages.indexOf(page) + 1, t0 = performance.now();
    const running = scanBg.running = (async () => {
        try {
            await scanOcrPage(page, lang); scanBg.done++; scanBg.failsInRow = 0;
            scanBgTrace('page ' + n + '/' + scanState.pages.length + ' ' + Math.round((performance.now() - t0) / 1000) + 's ' + (scanEngineFrom || ''));
        } catch (e) {
            if (cancel.stopped) { scanBgTrace('page ' + n + ' stopped'); return; }
            page.bgOcrFailed = page.out;   // збій — ця сторінка ще раз під час збереження
            scanBgTrace('page ' + n + ' failed after ' + Math.round((performance.now() - t0) / 1000) + 's: ' + (e && e.message || e));
            if (++scanBg.failsInRow >= SCAN_BG_MAX_FAILS) { scanBg.paused = true; scanBgTrace('paused'); scanOcrStop(); }
        }
    })();
    await running;
    if (scanBg.running === running) { scanBg.running = null; scanBg.cancel = null; }   // зупинена робота вже від'єднана
    scanSyncHeader();
    if (!cancel.stopped && !scanBg.paused) scanBgOcrKick(200);
}
// Зупинити фонову роботу; true — ще й звільнити рушій (камера, закриття сканера).
// Сторінку, яку рушій читає, чекаємо щонайбільше секунду: рушій, що перестав відповідати, не повинен тримати ні нові
// фото, ні «Пропустити» (зупинений Tesseract не завжди відхиляє свою роботу). Далі вона від'єднана; якщо все ж
// закінчиться, її текст лишається правильним (він прив'язаний до зображення, з якого читався).
async function scanBgOcrStop(release = false) {
    clearTimeout(scanBg.timer);
    const running = scanBg.running;
    if (scanBg.cancel) scanBg.cancel.stopped = true;
    scanBg.running = null; scanBg.cancel = null;
    if (release) { await scanOcrStop(); scanBg.done = 0; }
    if (running) await Promise.race([running, new Promise(r => setTimeout(r, 1000))]);
}
// Збереження чекає на сторінку, яку фонове розпізнавання вже почало (вона буде готова), і далі робить решту саме.
async function scanBgOcrSettle() {
    clearTimeout(scanBg.timer);
    if (scanBg.running) await scanBg.running;
}
// Назад з камери без знімка: сторінка або ховалась (visibilitychange), або лише втрачала фокус (камера поверх).
const scanBgOcrResume = () => { if (!document.hidden && scanIsOpen() && scanState.pages.length) scanBgOcrKick(1500); };
document.addEventListener('visibilitychange', scanBgOcrResume);
window.addEventListener('focus', scanBgOcrResume);
function scanBgOcrIdle() { if (!scanBg.running && scanBg.done) { scanBg.done = 0; scanOcrStop(); } }
function scanOcrReadyCount() {
    const lang = scanEl('scan-ocr-lang')?.value;
    return scanState.pages.filter(p => p.ocr && p.ocr.out === p.out && p.ocr.lang === lang).length;
}

// ---------- файли ----------
function scanBaseName() {
    return scanSafeName(scanEl('scan-name')?.value) || scanSafeName(scanDefaultName()) || 'scan';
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
// «Розмір файлу»: «Звичайний» — сторінки як є; «Менший» — довша сторона до SCAN_SMALL_SIDE і сильніше стиснення (пошта,
// месенджери); «Найкращий» — сторінка наново з оригіналу фото з мінімальним стисненням. Сторінки не змінюються — файл
// отримує копії; розпізнаний текст переходить на копію, рамки слів масштабуються під її розмір.
const SCAN_SMALL_SIDE = 1600;
// Сторінка, яку не вдалося перечитати, іде у файл такою, як є в сканері, — а не зриває весь документ (власник, 2026-12-02,
// Android 10, 📋: «error: 11 The source image could not be decoded» на «У читалку» з 8 сторінками). «Найкраща» перечитує
// оригінал фото з галереї, а доступ браузера до вибраного в галереї файлу на Android з часом може зникнути.
async function scanSizedPages(pages, size) {
    if (size !== 'small' && size !== 'best') return pages;
    const out = [];
    for (const [i, p] of pages.entries()) {
        let blob, w, h;
        try {
            if (size === 'best') {
                const canvas = await scanLoad(p.file, scanWorkSide());
                const img = scanRotate(scanFilter(scanWarp(canvas, p.corners, true, p.skew || 0), p.filter), p.rotation);
                try { blob = await scanBlob(img, 'image/jpeg', 0.95); w = img.width; h = img.height; } finally { img.width = 0; canvas.width = 0; }
            } else {
                const k = Math.min(1, SCAN_SMALL_SIDE / Math.max(p.w, p.h)), bitmap = await createImageBitmap(p.out), canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(p.w * k)); canvas.height = Math.max(1, Math.round(p.h * k));
                const ctx = canvas.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
                try { blob = await scanBlob(canvas, 'image/jpeg', p.filter === 'bw' ? 0.6 : 0.62); w = canvas.width; h = canvas.height; } finally { canvas.width = 0; }
            }
        } catch (e) {
            scanExportStep('size ' + size + ': page ' + (i + 1) + ' kept as it is (' + (e && e.message || e) + ')');
            out.push(p); continue;
        }
        const r = w / p.w, sc = wd => ({ t: wd.t, x0: wd.x0 * r, y0: wd.y0 * r, x1: wd.x1 * r, y1: wd.y1 * r, ly0: wd.ly0 * r, ly1: wd.ly1 * r });
        const ocr = p.ocr && p.ocr.out === p.out ? { lang: p.ocr.lang, out: blob, words: p.ocr.words.map(sc) } : null;
        out.push({ ...p, out: blob, w, h, ocr });
    }
    return out;
}
async function scanMakeFile(format, pages = scanState.pages, nup = 1) {
    const base = scanBaseName();
    scanExportStep('making ' + format + ', size ' + scanSize());
    pages = await scanSizedPages(pages, scanSize());
    if (format.startsWith('pdf')) return new File([await scanBuildPdf(pages, format.slice(4), nup)], base + '.pdf', { type: 'application/pdf' });
    if (format === 'jpg-one') return new File([pages.length === 1 ? pages[0].out : await scanStitch(pages)], base + '.jpg', { type: 'image/jpeg' });
    const [type, ext] = format === 'png' ? ['image/png', 'png'] : ['image/jpeg', 'jpg'];
    if (pages.length === 1) return new File([await scanPageImage(pages[0], type)], `${base}.${ext}`, { type });
    const zip = new JSZip();
    for (let i = 0; i < pages.length; i++) zip.file(`${base}-${String(i + 1).padStart(2, '0')}.${ext}`, await scanPageImage(pages[i], type));
    return new File([await zip.generateAsync({ type: 'blob' })], base + '.zip', { type: 'application/zip' });
}

// ---------- вікно ----------
// Напис про хід роботи. Поки йде обробка (scanState.busy), він стає карткою з відсотками на сцені, а під час збереження —
// смугою внизу замість кнопок; «2 з 5» в кінці напису дає частку. Решта (помилки, «Збережено») — рядок над кнопками.
function scanStatus(text) {
    const s = scanEl('scan-status'); if (!s) return;
    const busy = !!text && scanState.busy;
    s.textContent = text || ''; s.classList.toggle('busy', busy);
    const m = busy ? /(\d+)\D+?(\d+)\D*$/.exec(text) : null, frac = m && +m[2] ? Math.min(1, (+m[1] - 1) / +m[2]) : null;
    const show = (id, on) => {
        const box = scanEl(id); if (!box) return;
        box.hidden = !on; if (!on) return;
        scanEl(id + '-text').textContent = text;
        scanEl(id + '-pct').textContent = frac === null ? '' : Math.round(frac * 100) + '%';
        const bar = scanEl(id + '-bar'); bar.classList.toggle('indeterminate', frac === null);
        bar.firstChild.style.width = frac === null ? '' : Math.max(4, frac * 100) + '%';
        if (frac === null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    };
    show('scan-export', busy && !!scanState.exporting);
    show('scan-progress', busy && !scanState.exporting);
    scanEl('scan-foot')?.toggleAttribute('hidden', busy && !!scanState.exporting);
    scanEl('scanner')?.classList.toggle('scan-working', busy && !scanState.exporting);
}
// Іконки вікна — тонкі лінії 24×24, як у меню застосунку (замість емодзі). Будуються з опису, без innerHTML.
const SCAN_ICONS = {
    close: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
    more: [['path', { d: 'M12 5h.01M12 12h.01M12 19h.01', 'stroke-width': '3.2' }]],
    scan: [['path', { d: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16' }]],
    pencil: [['path', { d: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4' }]],
    camera: [['path', { d: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z' }], ['circle', { cx: '12', cy: '13.5', r: '3.5' }]],
    retake: [['path', { d: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9.5 13.5a2.5 2.5 0 1 0 1-2M10.5 9.8v1.8h1.8' }]],
    image: [['rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }], ['circle', { cx: '9', cy: '10', r: '1.6' }], ['path', { d: 'M21 16l-5-5-9 9' }]],
    rotl: [['path', { d: 'M4 4v6h6M4.6 15a8 8 0 1 0 1.9-8.3L4 10' }]],
    rotr: [['path', { d: 'M20 4v6h-6M19.4 15a8 8 0 1 1-1.9-8.3L20 10' }]],
    file: [['path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5' }]],
    grid: [['rect', { x: '4', y: '4', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '13', y: '4', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '4', y: '13', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '13', y: '13', width: '7', height: '7', rx: '1.5' }]],
    size: [['path', { d: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7' }]],
    text: [['path', { d: 'M5 7V5h14v2M12 5v14M9 19h6' }]],
    globe: [['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18' }]],
    phone: [['rect', { x: '7', y: '2.5', width: '10', height: '19', rx: '2.5' }], ['path', { d: 'M11 18h2' }]],
    curve: [['path', { d: 'M4 18c4-1 6-4 8-8s4-6 8-6M4 6h4M16 18h4' }]],
    lock: [['rect', { x: '5', y: '11', width: '14', height: '10', rx: '2' }], ['path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }]],
    chevR: [['path', { d: 'M9 5l7 7-7 7' }]],
    look: [['path', { d: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-8-9-8zM7.5 11h.01M10.5 7.5h.01M15 7.5h.01' }]],
    order: [['path', { d: 'M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4' }]],
    plus: [['path', { d: 'M12 5v14M5 12h14' }]],
    chevL: [['path', { d: 'M15 5l-7 7 7 7' }]],
    chevU: [['path', { d: 'M6 15l6-6 6 6' }]],
    back: [['path', { d: 'M19 12H5M11 6l-6 6 6 6' }]],
    fwd: [['path', { d: 'M5 12h14M13 6l6 6-6 6' }]],
    crop: [['path', { d: 'M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2' }]],
    trash: [['path', { d: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3' }]],
    full: [['path', { d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' }]],
    download: [['path', { d: 'M12 4v11M7 10l5 5 5-5M5 20h14' }]],
    share: [['path', { d: 'M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7' }]],
    print: [['path', { d: 'M7 9V4h10v5M7 14h10v6H7z' }], ['rect', { x: '3', y: '9', width: '18', height: '8', rx: '2' }]],
    book: [['path', { d: 'M3 5.5A1.5 1.5 0 0 1 4.5 4H10a2 2 0 0 1 2 2v14a1.5 1.5 0 0 0-1.5-1.5h-6A1.5 1.5 0 0 1 3 17zM21 5.5A1.5 1.5 0 0 0 19.5 4H14a2 2 0 0 0-2 2v14a1.5 1.5 0 0 1 1.5-1.5h6a1.5 1.5 0 0 0 1.5-1.5z' }]]
};
function scanIcon(name) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'scan-ic' })) svg.setAttribute(k, v);
    for (const [tag, attrs] of SCAN_ICONS[name]) { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); svg.append(el); }
    return svg;
}
// Невеликий конструктор розмітки: scanNode('button', { class, id, i18n, text, onclick, ...атрибути }, ...діти).
function scanNode(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'i18n') { el.dataset.i18n = v; el.textContent = t(v); }
        else if (k === 'hidden') el.hidden = true;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.filter(Boolean));
    return el;
}
const scanLabel = key => scanNode('span', { i18n: key });
// Кнопка з іконкою без напису: підказка й назва для читачів екрана — з перекладу.
function scanIconBtn(icon, key, onClick, props = {}) {
    return scanNode('button', { type: 'button', class: 'scan-ibtn', 'data-i18n-title': key, 'data-i18n-aria': key, title: t(key), 'aria-label': t(key), onclick: onClick, ...props }, scanIcon(icon));
}
function scanButton(label, onClick, cls = '') {
    return scanNode('button', { type: 'button', class: cls || null, i18n: label, onclick: onClick });
}
// Рядок налаштувань: кольорова іконка, назва, значення праворуч. Сам <select> прозорий і накриває весь рядок, тож дотик будь-де
// відкриває звичайний список вибору телефона; видно лише його поточне значення (scanSyncRowValues).
function scanSelectRow(rowId, icon, hue, labelKey, select) {
    select.classList.add('scan-row-select');
    return scanNode('label', { class: 'scan-item scan-hue-' + hue, id: rowId },
        scanNode('span', { class: 'scan-tile' }, scanIcon(icon)), scanNode('span', { class: 'scan-item-label', i18n: labelKey }),
        scanNode('span', { class: 'scan-item-value' }), scanIcon('chevR'), select);
}
function scanSwitchRow(rowId, icon, hue, labelKey, descKey, input) {
    input.type = 'checkbox'; input.className = 'scan-switch'; input.setAttribute('role', 'switch');
    return scanNode('label', { class: 'scan-item scan-hue-' + hue, id: rowId },
        scanNode('span', { class: 'scan-tile' }, scanIcon(icon)),
        scanNode('span', { class: 'scan-item-text' }, scanNode('span', { class: 'scan-item-label', i18n: labelKey }), descKey ? scanNode('span', { class: 'scan-item-desc', i18n: descKey }) : null),
        input);
}
function scanSyncRowValues() {
    for (const sel of document.querySelectorAll('#scanner .scan-row-select')) {
        const value = sel.closest('.scan-item')?.querySelector('.scan-item-value');
        if (value) value.textContent = sel.selectedOptions[0]?.textContent || '';
        sel.closest('.scan-item').hidden = sel.hidden;
    }
}
// Як вигляд виглядає — маленький аркуш у кольорах фільтра поруч із назвою.
const scanSwatch = filter => scanNode('span', { class: 'scan-sw', 'data-filter': filter, 'aria-hidden': 'true' }, scanNode('i'), scanNode('i'), scanNode('i'), scanNode('i'));
const SCAN_FILTER_ORDER = ['orig', 'doc', 'bw', 'gray'];
const SCAN_SIZES = [['small', 'scanSizeSmall', 'scanSizeSmallHint'], ['normal', 'scanSizeNormal', 'scanSizeNormalHint'], ['best', 'scanSizeBest', 'scanSizeBestHint']];
function scanSize() { return scanStored('reader_scan_size', 'normal', SCAN_SIZES); }
function scanSyncSize() {
    const size = scanSize(), hint = scanEl('scan-size-hint');
    for (const b of document.querySelectorAll('#scanner .scan-size')) { const on = b.dataset.size === size; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); }
    if (hint) { hint.dataset.i18n = SCAN_SIZES.find(s => s[0] === size)[2]; hint.textContent = t(hint.dataset.i18n); }
}
// Обробка: «На пристрої» — завжди; «На сервері» — лише коли OCR-сервер власника увімкнений (власник, 2026-11-30: «сервер
// здебільшого недоступний, тож за замовчуванням — на телефоні»). Стан сервера — короткий GET /api/ocr/health (без ШІ-токенів),
// пам'ятається хвилину. Вимкнений сервер: кнопка сіра з поясненням, а вибраний раніше сервер сам повертається на пристрій.
const scanServerCheck = { at: 0, ready: null, pending: null };
function scanServerReady() {
    if (scanServerCheck.pending) return scanServerCheck.pending;
    if (scanServerCheck.ready !== null && Date.now() - scanServerCheck.at < 60000) return Promise.resolve(scanServerCheck.ready);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000);
    scanServerCheck.pending = fetch('/api/ocr/health', { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: ctl.signal })
        .then(r => r.ok ? r.json() : null).then(j => !!j && j.status === 'ready').catch(() => false)
        .then(ready => { clearTimeout(timer); Object.assign(scanServerCheck, { at: Date.now(), ready, pending: null }); scanSyncEngine(); return ready; });
    return scanServerCheck.pending;
}
async function scanCheckServer() {
    const ready = await scanServerReady(), engine = scanEl('scan-engine');
    if (!ready && engine && engine.value === 'server' && !scanState.busy) { engine.value = 'device'; engine.dispatchEvent(new Event('change')); }
    scanSyncEngine();
}
function scanSyncEngine() {
    const engine = scanEl('scan-engine'), hint = scanEl('scan-engine-hint'); if (!engine) return;
    const off = scanServerCheck.ready === false;
    for (const b of document.querySelectorAll('#scanner .scan-engine-opt')) {
        const on = b.dataset.engine === engine.value; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on));
        if (b.dataset.engine === 'server') b.disabled = off;
    }
    if (hint) { hint.dataset.i18n = engine.value === 'server' ? 'scanEngineServerHint' : off ? 'scanEngineServerOff' : 'scanEngineDeviceHint'; hint.textContent = t(hint.dataset.i18n); }
}
// Вікно сканера (власник, 2026-11-29, макет «велика сторінка, внизу кнопки»): більшу частину екрана займає поточна
// сторінка зі стрілками ‹ › і «Сторінка 2 з 3»; під нею стрічка мініатюр, інструменти з підписами (Обрізати, Повернути,
// Вигляд, Перезняти, Порядок, Видалити), внизу «Сканувати далі» і «Зберегти PDF ▴». Хід обробки — картка з відсотками.
function buildScanner() {
    if (scanEl('scanner')) return;
    const modal = scanNode('div', { id: 'scanner', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'scan-title' });
    const box = scanNode('div', { class: 'scan-box' });
    const camera = scanNode('input', { type: 'file', accept: 'image/*', capture: 'environment', id: 'scan-camera-input', hidden: true });
    const gallery = scanNode('input', { type: 'file', accept: 'image/*', multiple: true, id: 'scan-gallery-input', hidden: true });
    for (const input of [camera, gallery]) input.addEventListener('change', () => {
        const files = [...input.files], retake = input === camera ? scanState.retake : null;
        input.value = ''; scanState.retake = null;
        scanAddFiles(files, input === camera, retake);
    });
    const pickGallery = () => gallery.click();

    // ---- верх: закрити, назва файлу, «Сторінок: 3 · PDF · A4», меню «Ще» (вибрати кілька, обробка, очистити)
    const name = scanNode('input', { id: 'scan-name', class: 'scan-name', type: 'text', maxlength: '80', autocomplete: 'off', spellcheck: 'false', 'data-i18n-aria': 'scanName', 'aria-label': t('scanName') });
    name.addEventListener('input', scanSyncHeader);
    name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
    const engine = scanNode('select', { id: 'scan-engine', 'data-i18n-aria': 'scanEngine', 'aria-label': t('scanEngine') });
    for (const [value, key] of [['device', 'scanDevice'], ['server', 'scanServer']]) engine.append(scanNode('option', { value, i18n: key }));
    engine.value = scanStored('reader_scan_engine', 'device', [['device'], ['server']]);
    engine.dataset.previous = engine.value;
    const menu = scanNode('div', { class: 'scan-menu', id: 'scan-menu', role: 'menu', hidden: true });
    const clear = scanButton('scanClear', () => {
        if (clear.dataset.sure !== '1') { clear.dataset.sure = '1'; clear.textContent = t('scanClearSure'); setTimeout(() => { clear.dataset.sure = ''; clear.textContent = t('scanClear'); }, 3000); return; }
        clear.dataset.sure = ''; clear.textContent = t('scanClear'); menu.hidden = true; scanClearAll();
    }, 'scan-menu-item scan-danger');
    clear.id = 'scan-clear'; clear.setAttribute('role', 'menuitem');
    const pickMany = scanButton('scanPickMany', () => { menu.hidden = true; scanState.selecting = true; scanRenderList(); }, 'scan-menu-item'); pickMany.id = 'scan-pick-many';
    // Обробка (пристрій / сервер) — не в меню «⋮», а першим рядком панелі «Зберегти ▴» (власник, 2026-11-30: «ніхто не
    // здогадається, що це можна зробити і на сервері, бо меню заховане за 3 крапочками»).
    menu.append(pickMany, clear);
    const moreBtn = scanIconBtn('more', 'scanMore', e => { e.stopPropagation(); menu.hidden = !menu.hidden; }, { id: 'scan-more-btn', 'aria-haspopup': 'menu' });
    document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && !moreBtn.contains(e.target)) menu.hidden = true; });
    const close = scanIconBtn('close', 'tClose', () => closeScanner(true)); close.classList.add('close-panel-btn');
    // «У читалку» — на видному місці вгорі, а не лише в панелі «Зберегти ▴» (власник, 2026-12-01: «кнопку відкрити в рідері
    // винести на видне місце»). Видно, щойно є хоч одна сторінка.
    const openTop = scanNode('button', { type: 'button', id: 'scan-open-top', class: 'scan-open-top', hidden: true, 'data-i18n-title': 'scanOpen', title: t('scanOpen'), onclick: () => scanExport('open') },
        scanIcon('book'), scanLabel('scanOpenShort'));
    const head = scanNode('header', { class: 'scan-top' }, close,
        scanNode('div', { class: 'scan-titles' },
            scanNode('h2', { id: 'scan-title', class: 'scan-sr', i18n: 'scanTitle' }),
            scanNode('label', { class: 'scan-name-box' }, name, scanIcon('pencil')),
            scanNode('span', { class: 'scan-sub-row' }, scanNode('span', { id: 'scan-sub', class: 'scan-sub' }),
                // Світлодіод розпізнавання (власник, 2026-12-02): блимає червоним, поки текст сторінок розпізнається, і світиться
                // зеленим, коли текст усіх сторінок готовий; рівний червоний — розпізнавання зупинилося після збоїв.
                scanNode('span', { id: 'scan-ocr-led', class: 'scan-led', role: 'img', hidden: true }))),
        openTop, moreBtn, menu);

    // ---- сцена: порожньо — підказка; є сторінки — поточна великою, стрілки, «Сторінка n з N», хід обробки
    const privacy = scanNode('p', { id: 'scan-privacy', class: 'scan-privacy', i18n: scanUsesServer() ? 'scanServerPrivacy' : 'scanPrivacy' });
    const empty = scanNode('div', { id: 'scan-empty', class: 'scan-empty' },
        scanNode('div', { class: 'scan-empty-art', 'aria-hidden': 'true' }, scanNode('span', { class: 'scan-empty-sheet' }, scanNode('i'), scanNode('i'), scanNode('i'), scanNode('i'), scanNode('i')), scanIcon('scan')),
        scanNode('h3', { i18n: 'scanEmptyTitle' }), scanNode('p', { i18n: 'scanEmpty' }),
        scanNode('button', { type: 'button', class: 'scan-tip', id: 'scan-tip', onclick: pickGallery },
            scanNode('span', { class: 'scan-tip-text' }, scanLabel('scanTipText'), scanNode('strong', { i18n: 'scanTipAction' })),
            scanNode('span', { class: 'scan-tip-art', 'aria-hidden': 'true' }, scanNode('i'), scanNode('i'), scanNode('b'))),
        scanNode('div', { class: 'scan-privacy-line' }, scanIcon('lock'), privacy));
    const progress = scanNode('div', { id: 'scan-progress', class: 'scan-progress', role: 'status', 'aria-live': 'polite', hidden: true },
        scanNode('div', { class: 'scan-progress-top' }, scanNode('span', { class: 'scan-spin', 'aria-hidden': 'true' }), scanNode('span', { id: 'scan-progress-text', class: 'scan-progress-text' }), scanNode('span', { id: 'scan-progress-pct', class: 'scan-progress-pct' })),
        scanNode('div', { class: 'scan-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', id: 'scan-progress-bar' }, scanNode('i')));
    const viewer = scanNode('div', { id: 'scan-viewer', class: 'scan-viewer', hidden: true },
        scanNode('div', { class: 'scan-paper-wrap' }, scanNode('img', { id: 'scan-cur-img', alt: '' }), scanNode('span', { class: 'scan-scanline', 'aria-hidden': 'true' })),
        scanNode('div', { class: 'scan-nav' },
            scanIconBtn('chevL', 'scanPrev', () => scanStepPage(-1), { id: 'scan-prev', class: 'scan-ibtn scan-nav-btn' }),
            scanNode('span', { id: 'scan-pill', class: 'scan-pill' }),
            scanIconBtn('chevR', 'scanNext', () => scanStepPage(1), { id: 'scan-next', class: 'scan-ibtn scan-nav-btn scan-nav-next' })));
    const stage = scanNode('div', { class: 'scan-view-stage', id: 'scan-view-stage' }, empty, viewer, progress);

    // ---- стрічка мініатюр (вибір — галочки на мініатюрах) і нижні панелі
    const selAll = scanNode('button', { type: 'button', id: 'scan-select-all', class: 'scan-link', onclick: () => scanSelectAll(!scanState.pages.every(p => p.selected)) });
    const selDone = scanButton('scanSelectDone', () => { scanState.selecting = false; scanSelectAll(false); }, 'scan-link scan-muted'); selDone.id = 'scan-select-done';
    const tool = (id, icon, hue, key, fn, props = {}) => scanNode('button', { type: 'button', id, class: 'scan-tool scan-hue-' + hue, onclick: fn, ...props }, scanIcon(icon), scanLabel(key));
    const selDel = tool('scan-delete-selected', 'trash', 'red', 'scanDeleteSelected', scanDeleteSelected);
    const selRow = scanNode('div', { class: 'scan-panel scan-select', id: 'scan-select-row' },
        scanNode('div', { class: 'scan-panel-head' }, scanNode('strong', { id: 'scan-selected' }), scanNode('span', { class: 'scan-panel-links' }, selAll, selDone)),
        scanNode('div', { class: 'scan-tools' },
            tool('scan-all-rotl', 'rotl', 'violet', 'scanLeft', () => scanRotateAll(-90), { 'data-i18n-title': 'scanRotL', title: t('scanRotL') }),
            tool('scan-all-rotr', 'rotr', 'violet', 'scanRight', () => scanRotateAll(90), { 'data-i18n-title': 'scanRotR', title: t('scanRotR') }),
            tool('scan-sel-look', 'look', 'teal', 'scanLookTool', () => scanShowPanel('look')),
            selDel));
    const filters = scanNode('div', { class: 'scan-looks', role: 'group' });
    for (const value of SCAN_FILTER_ORDER) {
        const key = SCAN_FILTERS.find(f => f[0] === value)[1];
        filters.append(scanNode('button', { type: 'button', class: 'scan-all-filter', 'data-filter': value, onclick: () => scanApplyLook(value) },
            scanNode('span', { class: 'scan-look-box' }, scanSwatch(value)), scanLabel(key)));
    }
    const scopeOne = scanNode('button', { type: 'button', class: 'scan-scope', 'data-scope': 'one', i18n: 'scanThisPage', onclick: () => { scanState.lookScope = 'one'; scanSyncSelection(); } });
    const scopeAll = scanNode('button', { type: 'button', class: 'scan-scope', 'data-scope': 'all', id: 'scan-all-label', i18n: 'scanAllFilter', onclick: () => { scanState.lookScope = 'all'; scanSyncSelection(); } });
    const lookPanel = scanNode('div', { class: 'scan-panel', id: 'scan-all', hidden: true }, scanNode('div', { class: 'scan-seg' }, scopeOne, scopeAll), filters);
    const orderPanel = scanNode('div', { class: 'scan-panel scan-order', id: 'scan-order-row', hidden: true },
        scanNode('button', { type: 'button', id: 'scan-move-earlier', class: 'scan-pill-btn', onclick: () => scanMovePage(-1) }, scanIcon('back'), scanNode('span')),
        scanNode('button', { type: 'button', id: 'scan-move-later', class: 'scan-pill-btn', onclick: () => scanMovePage(1) }, scanNode('span'), scanIcon('fwd')));
    const tools = scanNode('div', { class: 'scan-tools', id: 'scan-tools', role: 'toolbar' },
        tool('scan-page-crop', 'crop', 'blue', 'scanCrop', () => scanState.view && scanOpenEditor(scanState.view)),
        tool('scan-page-rotate', 'rotr', 'violet', 'scanRotate', () => scanState.view && scanRotatePage(scanState.view, 90)),
        tool('scan-look-btn', 'look', 'teal', 'scanLookTool', () => scanShowPanel(scanState.panel === 'look' ? '' : 'look')),
        tool('scan-page-retake', 'retake', 'green', 'scanRetake', () => { if (!scanState.view || scanState.busy) return; scanState.retake = scanState.view; scanShoot(camera); }),
        tool('scan-order-btn', 'order', 'orange', 'scanOrder', () => scanShowPanel(scanState.panel === 'order' ? '' : 'order')),
        tool('scan-page-delete', 'trash', 'red', 'scanDeleteSelected', () => scanState.view && scanDeletePage(scanState.view)));
    const out = scanNode('div', { class: 'scan-out', id: 'scan-out' },
        scanNode('div', { id: 'scan-pages', role: 'list', 'data-i18n-aria': 'scanPagesHead', 'aria-label': t('scanPagesHead') }), selRow, lookPanel, orderPanel, tools);

    // ---- низ: «Зняти сторінку» / «Сканувати далі» і «Зберегти PDF ▴»; під час збереження — етапи, відсотки, «Скасувати»
    const shoot = scanNode('button', { type: 'button', id: 'scan-shoot', class: 'scan-shoot', onclick: () => { scanState.retake = null; scanShoot(camera); } },
        scanIcon('camera'), scanNode('span', { id: 'scan-shoot-label', i18n: 'scanCamera' }));
    const save = scanNode('button', { type: 'button', id: 'scan-save', class: 'scan-save', onclick: () => scanExport('save') }, scanNode('span', { id: 'scan-save-label' }));
    const saveMore = scanIconBtn('chevU', 'scanMoreSave', () => scanOpenSheet(), { id: 'scan-save-more', class: 'scan-save-more', 'aria-haspopup': 'dialog' });
    const split = scanNode('div', { class: 'scan-split', id: 'scan-split' }, save, scanNode('span', { class: 'scan-split-sep', 'aria-hidden': 'true' }), saveMore);
    const cancelExport = scanButton('scanCancel', () => scanState.controller?.abort(), 'scan-cancel'); cancelExport.id = 'scan-cancel-export'; cancelExport.hidden = true;
    const skipOcr = scanButton('scanSkipOcr', () => scanState.skipOcr?.(), 'scan-cancel'); skipOcr.id = 'scan-skip-ocr'; skipOcr.hidden = true;
    const exportBox = scanNode('div', { class: 'scan-export', id: 'scan-export', hidden: true },
        scanNode('div', { class: 'scan-progress-top' }, scanNode('span', { class: 'scan-spin', 'aria-hidden': 'true' }), scanNode('span', { id: 'scan-export-text', class: 'scan-progress-text' }), scanNode('span', { id: 'scan-export-pct', class: 'scan-progress-pct' })),
        scanNode('div', { class: 'scan-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', id: 'scan-export-bar' }, scanNode('i')),
        cancelExport, skipOcr);
    const status = scanNode('div', { id: 'scan-status', class: 'scan-status', role: 'status', 'aria-live': 'polite' });
    const foot = scanNode('footer', { class: 'scan-foot', id: 'scan-foot' }, shoot, split);

    // ---- «Зберегти ▴»: файл (формат, сторінок на аркуш, розмір, текст, мова) і дії
    const format = scanNode('select', { id: 'scan-format', 'data-i18n-aria': 'scanFormat', 'aria-label': t('scanFormat') });
    for (const [value, key] of SCAN_FORMATS) format.append(scanNode('option', { value, i18n: key }));
    format.value = scanStored('reader_scan_format', 'pdf-a4', SCAN_FORMATS);
    format.addEventListener('change', () => scanStore('reader_scan_format', format.value));
    const nupSel = scanNode('select', { id: 'scan-nup', 'data-i18n-aria': 'scanNup', 'aria-label': t('scanNup') });
    for (const n of SCAN_NUP) nupSel.append(scanNode('option', { value: String(n), 'data-n': String(n) }));
    nupSel.value = String(scanStored('reader_scan_nup', '1', SCAN_NUP.map(n => [String(n)])));
    nupSel.addEventListener('change', () => { scanStore('reader_scan_nup', nupSel.value); scanSyncRowValues(); });
    const sizeSeg = scanNode('div', { class: 'scan-seg', role: 'radiogroup', 'data-i18n-aria': 'scanSize', 'aria-label': t('scanSize') });
    for (const [value, key] of SCAN_SIZES) sizeSeg.append(scanNode('button', { type: 'button', role: 'radio', class: 'scan-size', 'data-size': value, i18n: key, onclick: () => { scanStore('reader_scan_size', value); scanSyncSize(); } }));
    const sizeRow = scanNode('div', { class: 'scan-item scan-item-col scan-hue-pink', id: 'scan-size-row' },
        scanNode('div', { class: 'scan-item-line' }, scanNode('span', { class: 'scan-tile' }, scanIcon('size')), scanNode('span', { class: 'scan-item-label', i18n: 'scanSize' }), scanNode('span', { class: 'scan-item-desc', id: 'scan-size-hint' })),
        sizeSeg);
    const engineSeg = scanNode('div', { class: 'scan-seg', role: 'radiogroup', 'data-i18n-aria': 'scanEngine', 'aria-label': t('scanEngine') });
    for (const [value, key] of [['device', 'scanDevice'], ['server', 'scanServerShort']]) engineSeg.append(scanNode('button', { type: 'button', role: 'radio', class: 'scan-engine-opt', 'data-engine': value, i18n: key,
        onclick: () => { if (engine.value === value || scanState.busy) return; engine.value = value; engine.dispatchEvent(new Event('change')); } }));
    const engineRow = scanNode('div', { class: 'scan-item scan-item-col scan-hue-green', id: 'scan-engine-row' },
        scanNode('div', { class: 'scan-item-line' }, scanNode('span', { class: 'scan-tile' }, scanIcon('phone')), scanNode('span', { class: 'scan-item-label', i18n: 'scanEngine' }), scanNode('span', { class: 'scan-item-desc', id: 'scan-engine-hint' })),
        engineSeg, engine);
    engine.hidden = true;
    const ocr = scanNode('input', { id: 'scan-ocr' });
    ocr.checked = (() => { try { return localStorage.getItem('reader_scan_ocr') !== '0'; } catch (e) { return true; } })();
    ocr.addEventListener('change', () => { scanStore('reader_scan_ocr', ocr.checked ? '1' : '0'); syncOcr(); });
    const ocrLang = scanNode('select', { id: 'scan-ocr-lang', 'data-i18n-aria': 'scanOcrLang', 'aria-label': t('scanOcrLang') });
    for (const [value, label] of SCAN_OCR_LANGS) ocrLang.append(scanNode('option', { value, text: label }));
    ocrLang.value = scanStored('reader_scan_ocr_lang', scanOcrLangDefault(), SCAN_OCR_LANGS);
    ocrLang.addEventListener('change', () => { scanStore('reader_scan_ocr_lang', ocrLang.value); scanSyncRowValues(); });
    const dewarp = scanNode('input', { id: 'scan-dewarp' });
    const ocrRow = scanSwitchRow('scan-ocr-row', 'text', 'teal', 'scanOcr', 'scanOcrDesc', ocr);
    const ocrLangRow = scanSelectRow('scan-ocr-lang-row', 'globe', 'orange', 'scanOcrLang', ocrLang);
    const dewarpRow = scanSwitchRow('scan-dewarp-row', 'curve', 'teal', 'scanDewarp', null, dewarp);
    const act = (id, icon, hue, key, action) => scanNode('button', { type: 'button', id, class: 'scan-act scan-hue-' + hue, onclick: () => { scanCloseSheet(); scanExport(action); } }, scanIcon(icon), scanLabel(key));
    const sheetPrivacy = scanNode('p', { id: 'scan-sheet-privacy', class: 'scan-privacy', i18n: 'scanPrivacy' });
    const sheet = scanNode('div', { class: 'scan-sheet', id: 'scan-sheet', hidden: true },
        scanNode('div', { class: 'scan-sheet-scrim', onclick: () => scanCloseSheet() }),
        scanNode('section', { class: 'scan-sheet-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'scan-sheet-name' },
            scanNode('span', { class: 'scan-sheet-grab', 'aria-hidden': 'true' }),
            scanNode('div', { class: 'scan-sheet-head' }, scanNode('span', { class: 'scan-badge', id: 'scan-sheet-badge' }),
                scanNode('span', { class: 'scan-item-text' }, scanNode('strong', { id: 'scan-sheet-name' }), scanNode('span', { class: 'scan-item-desc', id: 'scan-sheet-desc' }))),
            scanNode('div', { class: 'scan-list' }, engineRow, scanSelectRow('scan-format-row', 'file', 'red', 'scanFormat', format), scanSelectRow('scan-nup-row', 'grid', 'violet', 'scanNup', nupSel),
                sizeRow, ocrRow, ocrLangRow, dewarpRow),
            scanNode('div', { class: 'scan-acts' }, act('scan-save-device', 'download', 'blue', 'scanSaveDevice', 'save'), act('scan-share', 'share', 'green', 'scanShare', 'share'),
                act('scan-print', 'print', 'violet', 'scanPrint', 'print'), act('scan-open', 'book', 'orange', 'scanOpenShort', 'open')),
            scanNode('div', { class: 'scan-privacy-line' }, scanIcon('lock'), sheetPrivacy)));

    const syncOcr = () => {
        const server = scanUsesServer();
        for (const o of format.options) o.disabled = server && !o.value.startsWith('pdf');
        if (server && !format.value.startsWith('pdf')) format.value = 'pdf-fit';
        ocrRow.hidden = server || !format.value.startsWith('pdf'); dewarpRow.hidden = !server;
        ocrLangRow.hidden = ocrRow.hidden || !ocr.checked; ocrLang.hidden = ocrLangRow.hidden;
        sizeRow.hidden = server;
        nupSel.hidden = format.value !== 'pdf-a4' && format.value !== 'pdf-letter';
        for (const p of [scanEl('scan-privacy'), scanEl('scan-sheet-privacy')]) if (p) { p.dataset.i18n = server ? 'scanServerPrivacy' : 'scanPrivacy'; p.textContent = t(p.dataset.i18n); }
        scanSyncEngine(); scanSyncRowValues(); scanSyncHeader();
    };
    engine.addEventListener('change', () => {
        if (scanState.busy) { engine.value = engine.dataset.previous; scanSyncRowValues(); return; }
        engine.dataset.previous = engine.value; scanStore('reader_scan_engine', engine.value); syncOcr();
    });
    format.addEventListener('change', syncOcr);

    const listView = scanNode('div', { id: 'scan-list-view', class: 'scan-view' }, head, stage, out, status, exportBox, foot, sheet, camera, gallery);

    // ---- редактор однієї сторінки (темний, як у програмах для фото)
    const hint = scanNode('div', { class: 'scan-hint', i18n: 'scanCorners' });
    const editStage = scanNode('div', { id: 'scan-stage' }, scanNode('canvas', { id: 'scan-photo' }), scanNode('canvas', { id: 'scan-outline' }), hint);
    for (let i = 0; i < 4; i++) editStage.append(scanNode('div', { class: 'scan-handle', 'data-i': String(i), role: 'slider', 'aria-label': '↖↗↘↙'[i], tabindex: '0' }));
    editStage.append(scanNode('img', { id: 'scan-preview', alt: '' }));
    const editTool = (icon, key, fn, titleKey) => scanNode('button', { type: 'button', class: 'scan-etool', onclick: fn, 'data-i18n-title': titleKey || null, title: titleKey ? t(titleKey) : null }, scanIcon(icon), scanLabel(key));
    const etools = scanNode('div', { class: 'scan-etools' },
        editTool('full', 'scanFull', () => { const e = scanState.edit; if (e) { e.corners = SCAN_FULL.map(c => c.slice()); scanDrawEditor(); scanEditPreview(); } }),
        editTool('scan', 'scanFindSheet', () => {
            const e = scanState.edit; if (!e) return;
            const sheet = scanDetectSheet(e.source);
            if (!sheet) { showToast(t('scanSheetNotFound')); return; }
            e.corners = sheet; e.skew = scanSkewOf(e.source, e.corners); scanSyncSkew(); scanDrawEditor(); scanEditPreview();
        }),
        editTool('rotl', 'scanLeft', () => { const e = scanState.edit; if (e) { e.rotation = (e.rotation + 270) % 360; scanEditPreview(); } }, 'scanRotL'),
        editTool('rotr', 'scanRight', () => { const e = scanState.edit; if (e) { e.rotation = (e.rotation + 90) % 360; scanEditPreview(); } }, 'scanRotR'));
    // «Нахил»: рядки тексту паралельно краям екрана. Сканер ставить його сам (scanEstimateSkew); тут — доточити рукою
    // або «Авто» ще раз, коли рамку змінено.
    const skew = scanNode('input', { type: 'range', id: 'scan-skew', min: String(-SCAN_SKEW_MAX), max: String(SCAN_SKEW_MAX), step: '0.1', 'data-i18n-aria': 'scanSkew', 'aria-label': t('scanSkew') });
    skew.addEventListener('input', () => { const e = scanState.edit; if (!e) return; e.skew = +skew.value; scanSyncSkew(); scanEditPreview(); });
    const skewAuto = scanButton('scanSkewAuto', () => {
        const e = scanState.edit; if (!e) return;
        e.skew = scanSkewOf(e.source, e.corners);
        scanSyncSkew(); scanEditPreview();
    }, 'scan-skew-auto'); skewAuto.id = 'scan-skew-auto';
    const skewRow = scanNode('div', { class: 'scan-skew-row' },
        scanNode('span', { class: 'scan-skew-label', i18n: 'scanSkew' }), skew, scanNode('output', { id: 'scan-skew-value', class: 'scan-skew-value' }), skewAuto);
    const editFilters = scanNode('div', { class: 'scan-efilters', role: 'radiogroup' });
    for (const value of SCAN_FILTER_ORDER) {
        const key = SCAN_FILTERS.find(f => f[0] === value)[1];
        editFilters.append(scanNode('button', { type: 'button', class: 'scan-filter', role: 'radio', 'data-filter': value,
            onclick: () => { const e = scanState.edit; if (!e) return; e.filter = value; scanStore('reader_scan_filter', value); scanSyncFilters(); scanEditPreview(); } },
            scanNode('span', { class: 'scan-efilter-box' }, scanSwatch(value)), scanLabel(key)));
    }
    const cancel = scanButton('scanCancel', () => scanCloseEditor(false), 'scan-text-btn'); cancel.id = 'scan-edit-cancel';
    const ok = scanButton('scanDone', () => scanCloseEditor(true), 'scan-done-btn'); ok.id = 'scan-edit-done';
    const editView = scanNode('div', { id: 'scan-edit-view', class: 'scan-view scan-edit', hidden: true },
        scanNode('header', { class: 'scan-edit-top' }, cancel, scanNode('h3', { i18n: 'scanEdit' }), ok), editStage, etools, skewRow, editFilters);

    box.append(listView, editView); modal.append(box); document.body.append(modal);

    // Фото можна й перетягнути у вікно чи вставити (Ctrl+V) — усі одразу стають сторінками.
    modal.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); modal.classList.add('scan-dropping'); } });
    modal.addEventListener('dragleave', e => { if (e.target === modal) modal.classList.remove('scan-dropping'); });
    modal.addEventListener('drop', e => {
        e.preventDefault(); modal.classList.remove('scan-dropping');
        const files = [...(e.dataTransfer?.files || [])].filter(f => /^image\//.test(f.type));
        if (files.length && !scanState.edit) scanAddFiles(files, false);
    });
    document.addEventListener('paste', e => {
        if (!scanIsOpen() || scanState.edit || e.target === name) return;
        const files = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
        if (files.length) { e.preventDefault(); scanAddFiles(files, false); }
    });
    // Гортання сторінки пальцем (ліворуч / праворуч) на великому зображенні.
    let swipe = null;
    viewer.addEventListener('pointerdown', e => { swipe = { x: e.clientX, y: e.clientY }; });
    viewer.addEventListener('pointerup', e => {
        if (!swipe) return; const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) scanStepPage(dx < 0 ? 1 : -1);
    });
    scanBindHandles(editStage);
    window.addEventListener('resize', () => { if (scanState.edit) scanDrawEditor(); });
    document.addEventListener('keydown', e => {
        if (!scanIsOpen() || scanState.edit) { if (e.key === 'Escape' && scanIsOpen() && scanState.edit) { e.preventDefault(); scanCloseEditor(false); } return; }
        if (e.key === 'Escape') { e.preventDefault(); closeScanner(); }
        else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !e.target.closest?.('.scan-handle')) scanStepPage(e.key === 'ArrowLeft' ? -1 : 1);
    });
    onI18nApplied(() => { if (scanEl('scanner')) { scanSyncSelection(); scanSyncSize(); scanSyncHeader(); if (scanState.view) scanRenderPage(); } });
    applyI18n();
    syncOcr(); scanSyncSize();
}
// Панель під стрічкою мініатюр: '' — інструменти; 'look' — вигляд; 'order' — порядок.
function scanShowPanel(name) {
    scanState.panel = name || '';
    scanSyncSelection();
    if (scanState.view) scanRenderPage();
}
// Вигляд: для поточної сторінки або для всіх (вибраних) — одним дотиком.
async function scanApplyLook(filter) {
    if (scanState.lookScope === 'one' && scanState.view) {
        const page = scanState.view;
        while (scanState.busy) await new Promise(r => setTimeout(r, 100));
        if (!scanState.pages.includes(page) || page.filter === filter) { scanSyncSelection(); return; }
        scanState.busy = true; scanStore('reader_scan_filter', filter);
        try { scanStatus(t('scanProcessing').replace('{n}', 1).replace('{total}', 1)); page.filter = filter; try { await scanRender(page); } catch (e) {} }
        finally { scanState.busy = false; scanStatus(''); scanRenderList(); }
        return;
    }
    return scanFilterAll(filter);
}
function scanDefaultName() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${t('scanNameDefault')} ${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function scanSafeName(text) {
    return String(text || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim();
}
function scanFormatShort(format) { return format.startsWith('pdf') ? 'PDF' : format === 'png' ? 'PNG' : 'JPG'; }
// Верх і кнопка «Зберегти …»: назва, «Сторінок: 3 · PDF · A4», формат на кнопці.
function scanSyncHeader() {
    const name = scanEl('scan-name'), format = scanEl('scan-format'); if (!name || !format) return;
    name.placeholder = scanDefaultName();
    const n = scanState.pages.length, fmt = format.selectedOptions[0]?.textContent || '';
    const ready = n && scanBgOcrWanted() ? ' · ' + (scanBg.loading ? t('scanEngineLoading') : t('scanTextReady').replace('{n}', scanOcrReadyCount()).replace('{total}', n)) : '';
    scanEl('scan-sub').textContent = n ? `${t('scanPages').replace('{n}', n)} · ${fmt}${ready}` : t('scanTitle');
    const led = scanEl('scan-ocr-led');
    if (led) {
        // Червоний блимає, лише поки є що розпізнавати; якщо решта сторінок не вдалася (без мережі, збій рушія) і фон
        // нічого не робить — рівний червоний, а не вічне блимання.
        const lang = scanEl('scan-ocr-lang')?.value, waiting = scanState.exporting || scanBg.running || scanBgOcrNext(lang);
        const state = !ready ? '' : scanOcrReadyCount() === n ? 'done' : scanBg.paused || !waiting ? 'stopped' : 'busy';
        led.hidden = !state; led.dataset.state = state;
        const key = { done: 'scanLedDone', stopped: 'scanLedStopped', busy: 'scanLedBusy' }[state];
        if (key) { led.title = t(key); led.setAttribute('aria-label', t(key)); }
    }
    scanEl('scan-save-label').textContent = t('scanSaveAs').replace('{fmt}', scanFormatShort(format.value));
}
async function scanOpenSheet() {
    // «Зберегти ▴», натиснуте, поки фото ще обробляється, відкриває панель, щойно обробка скінчиться (а не нічого).
    if (scanState.exporting) return;
    while (scanState.busy) await new Promise(r => setTimeout(r, 100));
    if (!scanState.pages.length || scanState.exporting || !scanIsOpen()) return;
    const format = scanEl('scan-format').value, pages = scanTargets().length, short = scanFormatShort(format);
    const ext = format.startsWith('pdf') ? 'pdf' : format === 'jpg-one' || pages === 1 ? (format === 'png' ? 'png' : 'jpg') : 'zip';
    scanEl('scan-sheet-badge').textContent = short;
    scanEl('scan-sheet-name').textContent = `${scanBaseName()}.${ext}`;
    scanEl('scan-sheet-desc').textContent = `${t('scanPages').replace('{n}', pages)} · ${scanEl('scan-format').selectedOptions[0]?.textContent || ''}`;
    scanEl('scan-sheet').hidden = false;
    scanCheckServer();
    scanEl('scan-save-device').focus({ preventScroll: true });
}
function scanCloseSheet() { const s = scanEl('scan-sheet'); if (s) s.hidden = true; }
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
    scanBgOcrStop(true);   // камера на слабкому телефоні потребує пам'яті; розпізнавання продовжиться після знімка
    const tap = { at: new Date().toISOString(), opened: null }; scanCameraState.lastTap = tap;
    const events = [[window, 'blur'], [document, 'visibilitychange'], [camera, 'change'], [camera, 'cancel']];
    const away = () => { tap.opened = true; };
    for (const [target, type] of events) target.addEventListener(type, away, { once: true });
    camera.click();
    setTimeout(async () => {
        // Камера, якій уже дозволено, на повільному телефоні чи планшеті може відкриватися довше за SCAN_CAMERA_WAIT. Тоді
        // не можна самим брати камеру (getUserMedia): це забирало її в програми камери, і фото з першого натискання
        // пропадало — працювало лише з другого (власник, 2026-12-01). Дозволено — просто чекаємо довше.
        if (!tap.opened && !document.hidden && await scanCameraPermissionState() === 'granted') await new Promise(r => setTimeout(r, SCAN_CAMERA_WAIT * 2));
        for (const [target, type] of events) target.removeEventListener(type, away);
        if (tap.opened || document.hidden) { tap.opened = true; return; }
        tap.opened = false;
        if (scanIsOpen() && !scanState.busy) scanCameraAsk(tap);
    }, SCAN_CAMERA_WAIT);
}
async function scanCameraPermissionState() {
    try { const s = await navigator.permissions?.query({ name: 'camera' }); scanCameraState.permission = s ? s.state : 'unsupported'; }
    catch (e) { scanCameraState.permission = 'unsupported'; }
    return scanCameraState.permission;
}
// Встановлений застосунок (WebAPK) не має власних дозволів: камеру для <input capture> відкриває Chrome, і без його
// дозволу Android мовчки нічого не показує (власник, 2026-11-28, планшет: «AI Reader — немає наданих дозволів», кнопка лише
// блимає). Запит камери через getUserMedia натомість показує звичайне вікно «Дозволити?»: після згоди «📷 Зняти» працює.
// Якщо дозвіл уже дано, а камера все одно мовчить, — пояснення, де ще подивитися, без нового запиту по колу.
async function scanCameraAsk(tap) {
    if (!navigator.mediaDevices?.getUserMedia || scanCameraState.granted || scanCameraState.permission === 'granted') { scanStatus(t('scanCameraSilent')); return; }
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
    return { permission: scanCameraState.permission, policyAllows: scanCameraPolicy(), lastTap: scanCameraState.lastTap, lastExport: scanExportReport(), ocrEngine: scanEngineFrom || null, bgOcr: scanBgTraceReport() };
}
function openScanner() {
    buildScanner();
    scanCameraPermission();
    // Панель будується раз; поки людина сама не вибрала мову, вона йде за книжкою, відкритою зараз.
    scanEl('scan-ocr-lang').value = scanStored('reader_scan_ocr_lang', scanOcrLangDefault(), SCAN_OCR_LANGS);
    scanEl('scanner').classList.add('open');
    if (scanBg.paused) { scanBg.paused = false; scanBg.failsInRow = 0; for (const p of scanState.pages) p.bgOcrFailed = null; }
    if (scanUsesServer()) scanCheckServer();   // збережений вибір «сервер», а сервер вимкнений — головна кнопка не впреться в помилку
    if (typeof closeFullMenu === 'function' && typeof isFullMenuOpen === 'function' && isFullMenuOpen() && state.format) closeFullMenu();
    scanRenderList();
}
// Закрити — крок назад: спершу меню «Ще», «Зберегти ▴», панель «Вигляд» / «Порядок» чи вибір кількох, і лише потім усе
// вікно (Escape, системне «Назад» через js/pwa-lifecycle.js). all = true — одразу все (хрестик, перехід у читалку).
function closeScanner(all = false) {
    const menu = scanEl('scan-menu'), sheet = scanEl('scan-sheet');
    if (!all && scanIsOpen() && !scanState.edit) {
        if (sheet && !sheet.hidden) { scanCloseSheet(); return; }
        if (menu && !menu.hidden) { menu.hidden = true; return; }
        if (scanState.selecting || scanState.pages.some(p => p.selected)) { scanState.selecting = false; scanSelectAll(false); return; }
        if (scanState.panel) { scanShowPanel(''); return; }
    }
    scanState.controller?.abort();
    if (scanState.edit) scanCloseEditor(false);
    scanCloseSheet(); if (menu) menu.hidden = true;
    scanState.panel = ''; scanState.selecting = false;
    scanEl('scanner')?.classList.remove('open');
    if (!scanState.exporting) scanBgOcrStop(true);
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
async function scanAddFiles(files, fromCamera, replace = null) {
    if (!files.length) return;
    // Нові фото й розпізнавання разом не вміщаються в пам'ять слабкого телефона: рушій звільняється, сторінка, яку він
    // читав, дочитається після обробки фото (scanRenderList знову запускає фонове розпізнавання).
    if (scanBg.running || scanPaddle || scanOcrWorker) { scanBgTrace('add ' + files.length + ' photos: recogniser freed'); await scanBgOcrStop(true); }
    while (scanState.busy) await new Promise(r => setTimeout(r, 100));
    scanState.busy = true;
    const filter = scanStored('reader_scan_filter', 'doc', SCAN_FILTERS), added = [], failed = [];
    try {
        for (let i = 0; i < files.length; i++) {
            scanStatus(t('scanProcessing').replace('{n}', i + 1).replace('{total}', files.length));
            await new Promise(r => setTimeout(r, 0));   // статус устигає намалюватися
            const swap = i === 0 && replace && scanState.pages.includes(replace) ? replace : null;   // «Перезняти»: на місце цієї сторінки
            // Власна копія оригіналу: на Android доступ браузера до фото з галереї зникає за кілька хвилин (власник,
            // 2026-12-02, 📋: «Найкраща» — усі 9 оригіналів «could not be decoded», хоча щойно відкрились), а оригінал ще
            // потрібен для «Найкраща», «Обрізати», «Вигляд» і повороту. Копія — Blob браузера (великий лежить на диску).
            let original = files[i];
            try { original = new File([await files[i].arrayBuffer()], files[i].name || 'photo.jpg', { type: files[i].type || 'image/jpeg', lastModified: files[i].lastModified }); }
            catch (e) { original = files[i]; }
            const page = { id: scanState.nextId++, file: original, rotation: 0, filter: swap ? swap.filter : filter, corners: null, out: null, thumb: '' };
            // Збій одного фото (браузеру забракло пам'яті на полотно, файл зіпсований) — лише це фото пропускається, решта серії
            // обробляється далі; раніше виняток виривав увесь цикл, і з кількох вибраних фото додавалось одне або жодного.
            // Перед тим як здатися, фото пробується ще раз меншим (SCAN_RETRY_SIDE) — після паузи, коли пам'ять попередніх
            // уже звільнена (власник, 2026-11-01: одне фото з серії «не вдалося відкрити», хоча це звичайний JPG).
            let ok = false, loaded = false;
            for (const side of [scanWorkSide(), Math.min(scanWorkSide(), SCAN_RETRY_SIDE)]) {
                let source;
                try { source = await scanLoad(original, side); loaded = true; } catch (e) { source = null; }
                if (source) {
                    try {
                        // Рамка — по краях аркуша, якщо їх знайдено впевнено; інакше все фото, як раніше.
                        let sheet = null; try { sheet = scanDetectSheet(source); } catch (e) { sheet = null; }
                        // Без країв аркуша — рамка за рядками тексту, якщо фото зроблене під кутом (scanTextKeystone).
                        let keystone = null; if (!sheet) try { keystone = scanTextKeystone(source); } catch (e) { keystone = null; }
                        page.corners = sheet || keystone || SCAN_FULL.map(c => c.slice()); page.sheetFound = !!sheet;
                        try { page.skew = scanSkewOf(source, page.corners); } catch (e) { page.skew = 0; }   // рядки — паралельно краям екрана
                        await scanRender(page, source, true); ok = true;
                    }
                    catch (e) { ok = false; }
                    finally { source.width = source.height = 0; }
                }
                if (ok) break;
                await new Promise(r => setTimeout(r, 400));
            }
            if (!ok) { failed.push({ name: files[i].name || '?', why: await scanFailureKind(files[i], loaded) }); continue; }
            if (swap && scanState.pages.includes(swap)) {
                page.selected = swap.selected; scanState.pages[scanState.pages.indexOf(swap)] = page;
                if (swap.thumb) URL.revokeObjectURL(swap.thumb);
                if (scanState.view === swap) scanState.view = page;
            } else {
                scanState.pages.push(page);
                // Щойно додане фото — одразу велике: раніше вигляд лишався на старій сторінці, і нове фото «не відкривалось».
                if (!added.length) scanState.view = page;
            }
            added.push(page);
            scanRenderList();
            await new Promise(r => setTimeout(r, 30));   // між фото браузер встигає звільнити пам'ять попереднього
        }
    } finally { scanState.busy = false; }
    // Кожна причина — своїм реченням: «не JPG/PNG», «HEIC з камери», «забракло пам'яті» (звичайний JPG не дасть порад про формат).
    const why = { bad: 'scanBadImage', heic: 'scanHeic', memory: 'scanTooBig' };
    scanStatus(Object.entries(why).map(([kind, key]) => { const names = failed.filter(f => f.why === kind).map(f => f.name); return names.length ? t(key).replace('{name}', names.join(', ')) : ''; })
        .filter(Boolean).join(' '));
    scanRenderList();
    if (scanState.view) scanRenderPage();
    // Серія: після знімка — одразу «📷 Наступна сторінка», без редактора; рамку кожної сторінки можна змінити з її картки.
}
function scanRenderList() {
    const list = scanEl('scan-pages'); if (!list) return;
    const pages = scanState.pages, has = pages.length > 0;
    if (scanState.view && !pages.includes(scanState.view)) scanState.view = null;
    if (!scanState.view && has) scanState.view = pages[pages.length - 1];
    if (!has) { scanState.selecting = false; scanState.panel = ''; }
    list.replaceChildren();
    pages.forEach((page, i) => {
        const card = scanNode('div', { class: 'scan-card', role: 'listitem', 'data-id': String(page.id) });
        const open = scanNode('button', { type: 'button', class: 'scan-thumb', 'aria-label': t('scanPage').replace('{n}', i + 1), onclick: () => scanState.selecting ? (pick.click()) : scanOpenPage(page) },
            scanNode('img', { src: page.thumb, alt: '' }));
        // Довгий дотик до мініатюри — режим вибору кількох сторінок (як у галереї телефона).
        let hold = null;
        open.addEventListener('pointerdown', () => { hold = setTimeout(() => { hold = 'done'; scanState.selecting = true; page.selected = true; scanRenderList(); }, 550); });
        for (const type of ['pointerup', 'pointerleave', 'pointercancel']) open.addEventListener(type, () => { if (hold && hold !== 'done') clearTimeout(hold); });
        open.addEventListener('click', e => { if (hold === 'done') { e.stopImmediatePropagation(); hold = null; } }, true);
        const pick = scanNode('input', { type: 'checkbox', class: 'scan-check', title: t('scanSelect'), 'aria-label': t('scanSelect') + ' ' + (i + 1) });
        pick.checked = !!page.selected;
        pick.addEventListener('change', () => { page.selected = pick.checked; if (pick.checked) scanState.selecting = true; card.classList.toggle('selected', pick.checked); scanSyncSelection(); });
        card.classList.toggle('selected', !!page.selected);
        card.classList.toggle('current', page === scanState.view);
        card.append(open, scanNode('span', { class: 'scan-num', text: String(i + 1) }), pick); list.append(card);
    });
    if (has) list.append(scanNode('button', { type: 'button', class: 'scan-add-tile', onclick: () => scanEl('scan-gallery-input').click() }, scanIcon('plus'), scanLabel('scanGalleryShort')));
    const label = scanEl('scan-shoot-label'); if (label) { label.dataset.i18n = has ? 'scanCameraNext' : 'scanCamera'; label.textContent = t(label.dataset.i18n); }
    scanEl('scan-foot').classList.toggle('has-pages', has);
    scanEl('scan-empty').hidden = has;
    scanEl('scan-viewer').hidden = !has;
    scanEl('scan-out').hidden = !has;
    scanEl('scan-split').hidden = !has;
    scanEl('scan-open-top').hidden = !has;
    if (!has) scanCloseSheet();
    scanSyncSelection();
    scanSyncHeader();
    if (has) scanRenderPage();
    list.querySelector('.scan-card.current')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (has) scanBgOcrKick();
}
function scanSyncSelection() {
    const pages = scanState.pages, chosen = pages.filter(p => p.selected).length, targets = scanTargets();
    const row = scanEl('scan-select-row'); if (!row) return;
    const selecting = scanState.selecting || chosen > 0;
    scanEl('scanner').classList.toggle('scan-selecting', selecting);
    row.hidden = !pages.length || !selecting;
    const all = scanEl('scan-select-all'), allOn = pages.length > 0 && chosen === pages.length;
    all.dataset.i18n = allOn ? 'scanSelectNone' : 'scanSelectAll'; all.textContent = t(all.dataset.i18n);
    scanEl('scan-selected').textContent = t('scanSelected').replace('{n}', chosen).replace('{total}', pages.length);
    scanEl('scan-delete-selected').hidden = !chosen;
    const label = scanEl('scan-all-label'); label.dataset.i18n = chosen ? 'scanForSelected' : 'scanAllFilter'; label.textContent = t(label.dataset.i18n);
    const panel = pages.length ? scanState.panel : '';
    scanEl('scan-all').hidden = panel !== 'look';
    scanEl('scan-order-row').hidden = panel !== 'order' || selecting;
    scanEl('scan-tools').hidden = selecting || panel === 'look';
    scanEl('scan-look-btn').classList.toggle('active', panel === 'look');
    scanEl('scan-order-btn').classList.toggle('active', panel === 'order');
    const scope = chosen ? 'all' : scanState.lookScope;
    for (const b of document.querySelectorAll('#scan-all .scan-scope')) { const on = b.dataset.scope === scope; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }
    const looked = scope === 'one' && scanState.view ? [scanState.view] : targets;
    const common = looked.length && looked.every(p => p.filter === looked[0].filter) ? looked[0].filter : '';
    for (const b of document.querySelectorAll('#scan-all .scan-all-filter')) { b.classList.toggle('active', b.dataset.filter === common); b.setAttribute('aria-pressed', String(b.dataset.filter === common)); }
    for (const o of scanEl('scan-nup')?.options || []) o.textContent = t('scanNupN').replace('{n}', o.dataset.n);
    scanSyncRowValues();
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
// Поворот однієї сторінки (кнопка «Повернути» на сторінці, відкритій великою).
async function scanRotatePage(page, step) {
    while (scanState.busy) await new Promise(r => setTimeout(r, 100));
    if (!scanState.pages.includes(page)) return;
    scanState.busy = true;
    try {
        scanStatus(t('scanProcessing').replace('{n}', 1).replace('{total}', 1));
        page.rotation = (page.rotation + step + 360) % 360;
        try { await scanRender(page); } catch (e) {}
    } finally { scanState.busy = false; scanStatus(''); scanRenderList(); if (scanState.view) scanRenderPage(); }
}
function scanSelectAll(on) { for (const p of scanState.pages) p.selected = on; scanRenderList(); }
function scanDeleteSelected() {
    const chosen = scanState.pages.filter(p => p.selected); if (!chosen.length) return;
    for (const p of chosen) if (p.thumb) URL.revokeObjectURL(p.thumb);
    scanState.pages = scanState.pages.filter(p => !p.selected); scanState.selecting = false; scanStatus(''); scanRenderList();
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
    scanState.pages = []; scanStatus('');
    const name = scanEl('scan-name'); if (name) name.value = '';
    scanState.view = null; scanReleaseView();
    scanRenderList();
}

// ---------- поточна сторінка великою ----------
// scanState.view — сторінка, що зараз на весь екран (мініатюра з рамкою); її готове зображення показується за viewUrl,
// посилання звільняється, щойно сторінка чи її зображення змінюються.
function scanShowView(name) {
    scanEl('scan-list-view').hidden = name !== 'list';
    scanEl('scan-edit-view').hidden = name !== 'edit';
}
function scanReleaseView() {
    if (scanState.viewUrl) URL.revokeObjectURL(scanState.viewUrl);
    scanState.viewUrl = null; scanState.viewOut = null;
    scanEl('scan-cur-img')?.removeAttribute('src');
}
function scanOpenPage(page) {
    if (!scanState.pages.includes(page)) return;
    scanState.view = page; scanRenderList();
}
function scanRenderPage() {
    const page = scanState.view, pages = scanState.pages, i = pages.indexOf(page);
    if (i < 0) return;
    const img = scanEl('scan-cur-img');
    if (scanState.viewOut !== page.out && page.out) {
        if (scanState.viewUrl) URL.revokeObjectURL(scanState.viewUrl);
        scanState.viewUrl = URL.createObjectURL(page.out); scanState.viewOut = page.out; img.src = scanState.viewUrl;
    }
    img.alt = t('scanPage').replace('{n}', i + 1);
    scanEl('scan-pill').textContent = t('scanPageOf').replace('{n}', i + 1).replace('{total}', pages.length);
    scanEl('scan-prev').disabled = i === 0; scanEl('scan-next').disabled = i === pages.length - 1;
    for (const card of document.querySelectorAll('#scan-pages .scan-card')) card.classList.toggle('current', card.dataset.id === String(page.id));
    const earlier = scanEl('scan-move-earlier'), later = scanEl('scan-move-later');
    earlier.disabled = i === 0; later.disabled = i === pages.length - 1;
    earlier.querySelector('span').textContent = t('scanMakePage').replace('{n}', Math.max(1, i));
    later.querySelector('span').textContent = t('scanMakePage').replace('{n}', Math.min(pages.length, i + 2));
}
function scanStepPage(step) {
    const i = scanState.pages.indexOf(scanState.view), next = scanState.pages[i + step];
    if (next) { scanState.view = next; scanRenderPage(); document.querySelector('#scan-pages .scan-card.current')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
}
function scanMovePage(step) {
    const i = scanState.pages.indexOf(scanState.view); if (i < 0) return;
    scanMove(i, step);
}
function scanDeletePage(page) {
    const i = scanState.pages.indexOf(page); if (i < 0 || scanState.busy) return;
    scanState.view = null;
    scanDelete(page);
    const next = scanState.pages[Math.min(i, scanState.pages.length - 1)];
    if (next) { scanState.view = next; scanRenderList(); }
}
async function scanOpenEditor(page) {
    if (scanState.busy) return;
    let source;
    try { source = await scanLoad(page.file, scanWorkSide()); } catch (e) { scanStatus(t('scanBadImage').replace('{name}', page.file.name || '?')); return; }
    scanState.edit = { page, source, corners: page.corners.map(c => c.slice()), rotation: page.rotation, filter: page.filter, skew: page.skew || 0, token: 0 };
    scanSyncSkew();
    scanShowView('edit');
    scanSyncFilters(); scanDrawEditor(); scanEditPreview();
    scanEl('scan-edit-done').focus({ preventScroll: true });
}
function scanSyncSkew() {
    const e = scanState.edit, input = scanEl('scan-skew'), out = scanEl('scan-skew-value'); if (!e || !input) return;
    input.value = String(e.skew); out.textContent = (e.skew > 0 ? '+' : '') + (Math.round(e.skew * 10) / 10).toLocaleString(undefined, { minimumFractionDigits: 1 }) + '°';
}
async function scanCloseEditor(apply) {
    const e = scanState.edit; if (!e) return;
    scanState.edit = null;
    scanShowView('list');
    if (apply) {
        Object.assign(e.page, { corners: e.corners, rotation: e.rotation, filter: e.filter, skew: e.skew });
        scanState.busy = true; scanStatus(t('scanProcessing').replace('{n}', 1).replace('{total}', 1));
        try { await scanRender(e.page, e.source); } finally { scanState.busy = false; scanStatus(''); }
    }
    e.source.width = 0;
    scanRenderList();
    if (scanState.view) scanRenderPage();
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
    const out = scanRotate(scanFilter(scanWarp(small, e.corners, false, e.skew), e.filter), e.rotation);
    const blob = await scanBlob(out, 'image/jpeg', 0.8); out.width = 0; small.width = 0;
    if (scanState.edit !== e || token !== e.token) return;
    const img = scanEl('scan-preview'); if (img.src) URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(blob);
}

// ---------- друк, «Поділитися», зберегти, відкрити ----------
async function scanExport(action) {
    // Поки щойно зняте фото ще обробляється, дія чекає на нього, а не пропадає мовчки (власник, 2026-11-30: «перейти в
    // читалку дуже часто завершується нічим»). Друге натискання під час самого збереження — ігнорується.
    if (scanState.exporting || scanState.exportWaiting) return;
    scanState.exportWaiting = true;
    try { while (scanState.busy) await new Promise(r => setTimeout(r, 100)); } finally { scanState.exportWaiting = false; }
    if (!scanState.pages.length || scanState.exporting) return;
    let openFile = null;
    const format = scanEl('scan-format').value, pages = scanTargets(), nup = scanNup();
    const server = scanUsesServer();
    scanState.busy = true; scanState.exporting = true; scanStatus(t('libLoading'));
    const controls = [...scanEl('scanner').querySelectorAll('button,input,select')].filter(el => !el.classList.contains('close-panel-btn') && el.id !== 'scan-cancel-export' && el.id !== 'scan-skip-ocr');
    scanExportBegin(action, { pages: pages.length, engine: server ? 'server' : 'device', format, ocr: !server && !!scanEl('scan-ocr')?.checked, lang: scanEl('scan-ocr-lang')?.value });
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
            // Сервер віддає PDF без назви, яку людина бачить і може змінити вгорі вікна, — файл зветься так само, як у режимі «На пристрої».
            file = new File([result.file], scanBaseName() + '.pdf', { type: 'application/pdf' });
        } else {
            // A page first added in server mode is only a preview. Re-render it from its original for local export.
            for (const page of pages) if (page.previewOnly) await scanRender(page);
            if (action === 'print') { scanPrint(format, pages, nup); scanStatus(''); return; }
            if (target.startsWith('pdf') && scanEl('scan-ocr')?.checked) {
                scanStatus(t('scanOcrBusy').replace('{n}', Math.min(pages.length, scanOcrReadyCount() + 1)).replace('{total}', pages.length));
                // На слабкому телефоні розпізнавання може йти хвилинами (власник, 2026-12-02, Android 10: «не міг перейти
                // в рідер оглянути документ після сканування»). «Пропустити» — файл одразу, з текстом лише вже розпізнаних
                // сторінок; кнопка є й поки дочікується сторінка, яку почало фонове розпізнавання.
                const cancel = { stopped: false }, skipBtn = scanEl('scan-skip-ocr');
                const skipped = new Promise(resolve => { scanState.skipOcr = () => { cancel.stopped = true; resolve('skipped'); }; });
                skipBtn.hidden = false;
                try {
                    const work = (async () => {
                        await scanBgOcrSettle();
                        scanExportStep('ready before export ' + scanOcrReadyCount() + '/' + scanState.pages.length);
                        if (!cancel.stopped) await scanOcrAll(scanEl('scan-ocr-lang').value, pages, cancel);
                    })();
                    if (await Promise.race([work, skipped]) === 'skipped') { scanExportStep('ocr skipped'); await scanBgOcrStop(true); await scanOcrStop(); }
                } catch (e) { scanExportStep('ocr failed: ' + (e && e.message || e)); scanStatus(t('scanOcrFailed')); await new Promise(r => setTimeout(r, 1200)); }
                finally { scanState.skipOcr = null; skipBtn.hidden = true; }
            }
            scanStatus(t('libLoading'));
            file = await scanMakeFile(target, pages, target === format ? nup : 1);
        }
        scanState.controller = null;
        if (action === 'print') { scanPrintPdf(file); scanStatus(''); return; }
        // Книжка відкривається вже після того, як сканер звільнився: раніше він лишався «зайнятим», доки читалка відкривала
        // PDF (на телефоні — десятки секунд), і всі його кнопки за цей час мовчки нічого не робили.
        // (Без return: return усередині try пропустив би відкриття книжки після finally.)
        scanExportStep('file ' + Math.round(file.size / 1024) + ' KB');
        if (action === 'open') { openFile = file; scanStatus(''); }
        else if (action === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file], title: file.name }); scanStatus(''); }
            catch (e) { if (e && e.name === 'AbortError') scanStatus(''); else scanStatus(await scanSaveFile(file)); }
        }
        else scanStatus(await scanSaveFile(file));
    } catch (e) {
        const key = { too_large: 'scanServerLimit', invalid_image: 'scanServerImage', busy: 'scanServerRetry', unavailable: 'scanServerUnavailable', offline: 'scanServerOffline' }[e.code];
        scanExportStep('error: ' + (e && (e.code || e.name) || '') + ' ' + (e && e.message || e));
        scanStatus(e.name === 'AbortError' ? '' : t(key || 'scanFailed'));
    } finally {
        scanState.controller = null; scanState.busy = false; scanState.exporting = false;
        scanEl('scan-export').hidden = true; scanEl('scan-foot').hidden = false;
        controls.forEach((el, i) => { el.disabled = disabled[i]; });
        scanEl('scan-cancel-export').hidden = true;
    }
    if (openFile) {
        closeScanner(true); scanExportStep('opening');
        try { await openBookFile(markShelfScan(openFile)); scanExportStep('reader: ' + (state.format || 'nothing') + ', ' + (state.totalPages || 0) + ' pages'); }
        catch (e) { scanExportStep('reader error: ' + (e && e.message || e)); throw e; }
    } else scanExportStep('done');
}
// Хід останнього збереження / «У читалку» — у звіті 📋 (scanCameraReport → lastExport). Пишеться в localStorage на кожному
// кроці, тож якщо телефон перезавантажив вкладку посеред роботи (забракло пам'яті), звіт покаже, де саме це сталося.
const SCAN_EXPORT_TRACE_KEY = 'reader_scan_export_trace';
let scanExportTrace = null;
function scanExportBegin(action, info) {
    scanExportTrace = { at: new Date().toISOString(), action, ...info, steps: [] };
    scanExportStep('start');
}
function scanExportStep(step) {
    if (!scanExportTrace) return;
    scanExportTrace.steps.push([Date.now() - Date.parse(scanExportTrace.at), step]);
    if (scanExportTrace.steps.length > 40) scanExportTrace.steps.splice(1, 1);
    scanStore(SCAN_EXPORT_TRACE_KEY, JSON.stringify(scanExportTrace));
}
function scanExportReport() {
    try { return JSON.parse(localStorage.getItem(SCAN_EXPORT_TRACE_KEY) || 'null'); } catch (e) { return null; }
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
