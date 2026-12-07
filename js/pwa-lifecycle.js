// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* pwa-lifecycle.js — життєвий цикл встановленого PWA: фонова активність
 * (stopBackgroundActivity — один рубильник для TTS/озвучення/мікрофона/AI-
 * запитів/рендеру PDF, викликається і з подій видимості, і з кнопки "Вийти"),
 * збереження стану ДО можливого вивантаження сторінки Android (persistCriticalState),
 * standalone-детекція (isStandalonePwa), кнопка "Вийти із застосунку" (exitApp,
 * showToast — window.close() дозволений лише для вкладок, відкритих скриптом,
 * тому чесна спроба плюс fallback-повідомлення), стек оверлеїв для системного
 * Android Back (OVERLAY_LAYERS/topOpenOverlay/countOpenOverlays/closeTopOverlay/
 * syncOverlayHistory — фіктивні записи в історії браузера, по одному на кожен
 * відкритий шар), банер "доступна нова версія" (showUpdateBanner), реєстрація
 * service worker (лише на http(s)-origin, після 'load'), і зняття body.inert
 * (вхід вмикається лише після повного завантаження застосунку — класичні
 * <script> віддають callback'и раніше, ніж встигає домовантажитись PDF.js-модуль).
 *
 * Класичний <script src>, НЕ ES-модуль — див. js/core.js. Завантажується
 * останнім, після js/onboarding.js — саме тому MutationObserver тут може прямо
 * (без forward-виклику в колбеку) звертатись до cropDialog (js/pdf-crop.js) в
 * масиві спостережуваних елементів: усі інші класичні <script> вже виконались
 * на момент, коли цей файл завантажується. swRegistration/OVERLAY_LAYERS/
 * overlayHistoryDepth/suppressPopstate/updateBannerShown — власний стан лише
 * цього файлу, ніде більше не читається й не пишеться. js/dictation.js
 * forward-викликає showToast() лише всередині власних callback'ів
 * (recognition.onerror/onend) — та сама безпечна схема, що вже описана для
 * pdfAnchor.
 */

// ========== PWA: ЖИТТЄВИЙ ЦИКЛ ЗАСТОСУНКУ ==========
// Встановлений PWA поводиться як застосунок лише почасти: Android/Chrome самі
// вирішують, коли заморозити чи вивантажити сторінку у фоні, і жодного API "закрити
// застосунок" для вікна, відкритого з ярлика (а не через window.open), браузер
// свідомо не дає — обійти це неможливо, і ми навіть не намагаємось. Нижче — усе,
// що дійсно в наших руках: вчасно зупинити фонову активність, надійно зберегти
// стан і чесно сказати користувачу, коли системного способу "закрити" немає.
function isStandalonePwa() {
    return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true;
}

// Один рубильник для всього, що не має сенсу продовжувати поза екраном: TTS,
// озвучення у вікні перекладу, мікрофон, активні AI-запити, рендер PDF-сторінки.
// Викликається і з подій видимості, і з кнопки "Вийти" — тому кожен крок тут
// навмисно самодостатній і безпечний при повторному виклику.
function stopBackgroundActivity() {
    cancelDragSelection();
    if (pdfTasks.loading && !state.pdfDoc) {
        ++readerEpoch.book;
        pdfTasks.loading.destroy().catch(() => {}); pdfTasks.loading = null;
        state.format = null; state.totalPages = 0;
        if (typeof setPageArrows === 'function') setPageArrows(false);
        els.pages.textContent = 'Відкриття PDF скасовано. Відкрийте файл повторно.';
    }
    cancelPdfInteraction(); cancelPdfRender();
    clearTimeout(resizeTimer); clearTimeout(scrubTimer); scrubDragging = false;
    regionStart = null; regionBox.style.display = 'none';
    saveInk();
    if (isSpeakingGlobal) stopGlobalTTS();
    stopTooltipSpeech();
    if (typeof pauseBookAudio === 'function') pauseBookAudio();
    document.getElementById('demo-tour-player')?.pause();
    stopDictation(); clearAlignment(); stopOnboarding();
    cancelAsyncTasks();
    pdfTasks.render?.cancel(); pdfTasks.render = null;
}
// Усе, що варто мати збереженим ДО того, як Android може вивантажити сторінку з
// пам'яті. Дешево й безпечно викликати повторно — просто перезаписує ті самі ключі.
function persistCriticalState() {
    try {
        if (state.format === 'pdf') {
            state.pdfScale = pdfBaseScale()*state.pdfZoom;
            if (Math.abs(state.pdfZoom-1) > .001) state.pdfFit = 'free';
            persistPdfZoom(); saveInk();
        }
        saveBookmark();
        if (typeof retryPracticeSave === 'function') retryPracticeSave(); // last chance for a Practice save that failed earlier
        writeStored('reader_theme', document.body.getAttribute('data-theme') || 'light');
        writeStored('reader_font_size', state.fontSize);
        if (!state.demoMode) writeStored('reader_pdf_scale', state.pdfScale);   // the tour's own zoom is not the reader's
        writeStored('reader_translate_mode', state.translateMode ? '1' : '0');
    } catch (e) {}
}

// ===== Service worker: реєстрація й виявлення оновлень (нижче, після load) =====
// swRegistration потрібен і для банера "нова версія" (через controllerchange),
// і для throttled перевірки оновлень при поверненні з фону.
let swRegistration = null;
let lastSwUpdateCheck = 0;
// Не частіше ніж раз на хвилину (sw.js крихітний, запит дешевий) — щоб про нову версію
// дізнаватись швидко: при поверненні з фону, фокусі, появі мережі й раз на 5 хв, поки застосунок відкритий.
const SW_UPDATE_THROTTLE_MS = 60 * 1000;
const SW_UPDATE_INTERVAL_MS = 5 * 60 * 1000;
function checkForSwUpdate() {
    if (!swRegistration || document.visibilityState !== 'visible' || navigator.onLine === false) return;
    const now = Date.now();
    if (now - lastSwUpdateCheck < SW_UPDATE_THROTTLE_MS) return;
    lastSwUpdateCheck = now;
    swRegistration.update().catch(() => {});
}

// visibilitychange — головний, найнадійніший сигнал "застосунок пішов у фон" і на
// Android, і на десктопі (на відміну від застарілого й ненадійного на мобільних
// beforeunload, який тут свідомо НЕ використовується).
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { persistCriticalState(); stopBackgroundActivity(); }
    else if (document.visibilityState === 'visible' && swRegistration) {
        // Повернення з фону — нагода дізнатись про оновлення, АЛЕ без примусового
        // reload: якщо нова версія знайдеться й активується, користувач дізнається
        // про це банером (нижче), а не миттєвим непроханим перезавантаженням.
        checkForSwUpdate();
    }
});
// pagehide — "останній шанс" зберегти стан, якщо сторінку зараз вивантажать із
// пам'яті (а не просто згорнуть): на відміну від beforeunload, спрацьовує надійно
// й на мобільних браузерах.
window.addEventListener('pagehide', () => { persistCriticalState(); stopBackgroundActivity(); });
// pageshow з persisted===true означає відновлення з bfcache — сам скрипт при цьому
// ПОВТОРНО НЕ виконується (тож нема ризику задвоїти обробники чи service worker),
// тут лише легка звірка кнопок TTS, без жодного нового мережевого запиту.
window.addEventListener('pageshow', (e) => { if (e.persisted) updateTtsButtons(); });
// Page Lifecycle API: Chrome/Android можуть "заморозити" фонову вкладку ще до
// повного вивантаження — де це підтримується, реагуємо так само, як на приховання.
if ('onfreeze' in document) {
    document.addEventListener('freeze', () => { persistCriticalState(); stopBackgroundActivity(); });
}

// ===== Кнопка "Вийти із застосунку" =====
// window.close() браузер дозволяє лише для вкладок, відкритих СКРИПТОМ
// (window.open). Для головного вікна встановленого PWA, запущеного з ярлика на
// екрані, Android/Chrome це свідомо забороняють — жодного легального обхідного
// шляху не існує. Тому: чесно пробуємо, а якщо за секунду сторінка й далі видима —
// прямо кажемо, що закрити застосунок може лише сама система.
// Закрити встановлений PWA з коду не можна, але мета кнопки — щоб наступне відкриття було вже НОВОЮ версією. Тому «Вихід»
// спершу перевіряє оновлення: якщо воно є (чи вже скачане), застосунок одразу перезавантажується в нову версію — виходити
// «в диспетчер вікон» заради оновлення не треба. Якщо оновлень нема — зберігаємо стан і пробуємо window.close().
// Повертає true — нова версія активувалась (час перезапускатись); false — оновлень нема; 'failed' — не вдалося перевірити чи
// докачати. Раніше чекали лише 8 с ЗАГАЛОМ: нова версія — це ~50 файлів (~6 МБ), і на телефоні їх докачування тривало довше, тож
// 🔄 казала «у вас остання версія», а оновлення ставало за хвилину саме (користувач: «не завжди спрацьовує»). Тепер: до 15 с на
// саму перевірку, а коли нова версія вже качається — до 2 хв, з повідомленням «Завантажую оновлення…».
const SW_CHECK_TIMEOUT_MS = 15000, SW_INSTALL_TIMEOUT_MS = 120000;
function activatePendingSwUpdate({ onDownloading } = {}) {
    return new Promise(async resolve => {
        if (navigator.onLine === false || !('serviceWorker' in navigator)) { resolve(false); return; }
        let reg = swRegistration;
        // Натиснули, поки застосунок ще не зареєстрував service worker (одразу після запуску) — беремо наявну реєстрацію.
        if (!reg) { try { reg = await navigator.serviceWorker.getRegistration(); } catch (e) {} if (reg) swRegistration = reg; }
        if (!reg) { resolve(false); return; }
        let done = false, tracked = null, timer = 0;
        const finish = (v) => { if (done) return; done = true; navigator.serviceWorker.removeEventListener('controllerchange', onChange); clearTimeout(timer); resolve(v); };
        const onChange = () => finish(true);
        navigator.serviceWorker.addEventListener('controllerchange', onChange);
        timer = setTimeout(() => finish('failed'), SW_CHECK_TIMEOUT_MS);
        const track = (worker) => {
            if (!worker || tracked === worker) return;
            tracked = worker;
            clearTimeout(timer); timer = setTimeout(() => finish('failed'), SW_INSTALL_TIMEOUT_MS);
            if (onDownloading) onDownloading();
            const onState = () => {
                if (worker.state === 'redundant') finish('failed');                       // докачування не вдалося (мережа обірвалась)
                else if (worker.state === 'activated') setTimeout(() => finish(true), 1500);   // controllerchange зазвичай приходить раніше
            };
            worker.addEventListener('statechange', onState);
            onState();
        };
        if (reg.installing) track(reg.installing);
        reg.update().then(() => {
            const worker = reg.installing || reg.waiting;
            if (worker) track(worker);
            else if (!tracked) finish(false);
        }).catch(() => { if (!tracked) finish('failed'); });
    });
}
let exitInProgress = false;
async function exitApp() {
    if (exitInProgress) return;
    exitInProgress = true;
    persistCriticalState();
    stopBackgroundActivity();
    let updated = updateBannerShown;      // нова версія вже скачана й чекає на перезавантаження
    if (!updated) {
        showToast(t('exitChecking'));
        try { updated = await activatePendingSwUpdate({ onDownloading: () => showToast(t('updateDownloading')) }); } catch (e) {}
    }
    if (updated === true) {
        showToast(t('exitUpdated'));
        persistCriticalState();
        setTimeout(() => location.reload(), 700);
        return;
    }
    exitInProgress = false;
    try { window.close(); } catch (e) {}
    setTimeout(() => {
        if (document.visibilityState !== 'hidden') showToast(t('exitFallback'));
    }, 400);
}
// Кнопка 🔄 у шапці: перевіряє оновлення й, якщо воно є (чи вже скачане), одразу перезапускає застосунок у новій версії.
let updateInProgress = false;
async function updateApp() {
    if (updateInProgress) return;
    if (navigator.onLine === false) { showToast(t('updateOffline')); return; }
    updateInProgress = true;
    persistCriticalState();
    let updated = updateBannerShown;
    if (!updated) {
        showToast(t('exitChecking'));
        try { updated = await activatePendingSwUpdate({ onDownloading: () => showToast(t('updateDownloading')) }); } catch (e) { updated = 'failed'; }
    }
    updateInProgress = false;
    if (updated === true) {
        showToast(t('exitUpdated'));
        persistCriticalState();
        setTimeout(() => location.reload(), 700);
    } else showToast(t(updated === 'failed' ? 'updateFailed' : 'updateLatest'));
}
Object.assign(I18N, {
    updateDownloading: { uk: 'Знайдено нову версію — завантажую…', en: 'New version found — downloading…', fr: 'Nouvelle version trouvée — téléchargement…', ru: 'Найдена новая версия — загружаю…', zh: '发现新版本——正在下载…', ko: '새 버전 발견 — 다운로드 중…', hi: 'नया संस्करण मिला — डाउनलोड हो रहा है…', ga: 'Leagan nua aimsithe — á íoslódáil…' },
    updateFailed: { uk: 'Не вдалося перевірити чи завантажити оновлення. Спробуйте ще раз.', en: 'Could not check or download the update. Please try again.', fr: 'Impossible de vérifier ou de télécharger la mise à jour. Réessayez.', ru: 'Не удалось проверить или загрузить обновление. Попробуйте ещё раз.', zh: '无法检查或下载更新，请重试。', ko: '업데이트를 확인하거나 다운로드할 수 없습니다. 다시 시도하세요.', hi: 'अपडेट जाँचा या डाउनलोड नहीं हो सका। फिर प्रयास करें।', ga: 'Níorbh fhéidir an nuashonrú a sheiceáil ná a íoslódáil. Bain triail eile as.' },
});
// showToast — у js/core-i18n.js (ним користуються майже всі модулі; тут він створював взаємні залежності).
// Кнопка потрібна лише в реально встановленому standalone-застосунку: у звичайній
// вкладці браузера користувач і так закриває її звичним чином.
if (document.getElementById('btn-exit-app')) {
    const updateExitBtnVisibility = () => { document.getElementById('btn-exit-app').style.display = isStandalonePwa() ? '' : 'none'; };
    updateExitBtnVisibility();
    // isStandalonePwa() визнає standalone/fullscreen/minimal-ui рівнозначними, але раніше
    // на "change" слухався лише display-mode:standalone — якщо холодний старт з ярлика на
    // Android на мить осідав у minimal-ui/fullscreen і лише згодом переходив у справжній
    // standalone (або навпаки), кнопка не оновлювалась до перезавантаження сторінки.
    // Слухаємо всі три display-mode-запити, які реально перевіряє сама функція.
    ['standalone', 'fullscreen', 'minimal-ui'].forEach(mode => {
        window.matchMedia(`(display-mode: ${mode})`).addEventListener('change', updateExitBtnVisibility);
    });
}

// ===== «Встановити на телефон» (owner, 2026-12-07: «на iPhone не можна встановити її … як аплікацію») =====
// iPhone/iPad never offer «Install»: the only way is Share → «На Початковий екран» (Safari; since iOS 16.4 also Chrome,
// Firefox, Edge). Inside other apps' browsers (Google app, Telegram, Instagram, Facebook…) that item does not exist at all,
// so there the dialog says to open the page in Safari first. Safari also wipes a site's data (books, translations) after
// 7 days without a visit, unless the site is on the Home Screen: on iPhone the dialog says so, and comes up by itself once
// every few days until the reader is installed or the reader says «Не нагадувати». Android/desktop Chrome: the menu row
// calls the browser's own install prompt when it has one, otherwise shows where the browser keeps «Install».
// window.__installHelp is the test hook (tests/install_help_browser.py).
const INSTALL_NEVER_KEY = 'reader_install_hint_never', INSTALL_LAST_KEY = 'reader_install_hint_last';
const INSTALL_REMIND_MS = 3 * 24 * 60 * 60 * 1000;
Object.assign(I18N, {
    mInstall: { uk: 'Встановити на телефон', en: 'Install on your phone', fr: 'Installer sur le téléphone', ru: 'Установить на телефон', es: 'Instalar en el teléfono', zh: "安装到手机", ko: "휴대폰에 설치", hi: "फ़ोन पर इंस्टॉल करें", ga: "Suiteáil ar an bhfón" },
    mInstallDesc: { uk: 'Значок на екрані, як у звичайної аплікації', en: 'An icon on your screen, like any app', fr: "Une icône sur l'écran, comme une vraie appli", ru: 'Значок на экране, как у обычного приложения', es: 'Un icono en la pantalla, como cualquier app', zh: "像普通应用一样在屏幕上显示图标", ko: "일반 앱처럼 화면에 아이콘", hi: "किसी भी ऐप की तरह स्क्रीन पर आइकन", ga: "Deilbhín ar an scáileán, cosúil le haip ar bith" },
    instTitle: { uk: 'Встановити читалку на iPhone', en: 'Install the reader on your iPhone', fr: "Installer la liseuse sur l'iPhone", ru: 'Установить читалку на iPhone', es: 'Instalar el lector en el iPhone', zh: "在 iPhone 上安装阅读器", ko: "iPhone에 리더 설치", hi: "iPhone पर रीडर इंस्टॉल करें", ga: "Suiteáil an léitheoir ar an iPhone" },
    instStep1: { uk: 'Натисніть «Поділитися» {share} внизу або вгорі екрана. Якщо його не видно, спершу натисніть «•••».', en: 'Tap Share {share} at the bottom or top of the screen. If you cannot see it, tap «•••» first.', fr: "Touchez Partager {share} en bas ou en haut de l'écran. S'il n'apparaît pas, touchez d'abord «•••».", ru: 'Нажмите «Поделиться» {share} внизу или вверху экрана. Если его не видно, сначала нажмите «•••».', es: 'Toca Compartir {share} abajo o arriba de la pantalla. Si no lo ves, toca primero «•••».', zh: "点按屏幕底部或顶部的“共享”{share}。如果看不到，先点按“•••”。", ko: "화면 아래나 위의 ‘공유’ {share}를 탭하세요. 보이지 않으면 먼저 ‘•••’를 탭하세요.", hi: "स्क्रीन के नीचे या ऊपर «शेयर» {share} पर टैप करें। न दिखे तो पहले «•••» पर टैप करें।", ga: "Tapáil Comhroinn {share} ag bun nó ag barr an scáileáin. Mura bhfeiceann tú é, tapáil «•••» ar dtús." },
    instStep2: { uk: 'Прогорніть список і виберіть «На Початковий екран» (англійською «Add to Home Screen»).', en: 'Scroll the list and choose «Add to Home Screen».', fr: "Faites défiler et choisissez « Sur l'écran d'accueil ».", ru: 'Пролистайте список и выберите «На экран «Домой»».', es: 'Desplázate y elige «Añadir a pantalla de inicio».', zh: "向下滚动并选择“添加到主屏幕”。", ko: "목록을 스크롤해 ‘홈 화면에 추가’를 선택하세요.", hi: "सूची स्क्रॉल करें और «होम स्क्रीन में जोड़ें» चुनें।", ga: "Scrollaigh an liosta agus roghnaigh «Add to Home Screen»." },
    instStep3: { uk: 'Натисніть «Додати». Читалка з\'явиться серед ваших аплікацій — відкривайте її звідти.', en: 'Tap «Add». The reader appears among your apps: open it from there.', fr: "Touchez « Ajouter ». La liseuse apparaît parmi vos applis : ouvrez-la depuis là.", ru: 'Нажмите «Добавить». Читалка появится среди ваших приложений — открывайте её оттуда.', es: 'Toca «Añadir». El lector aparece entre tus apps: ábrelo desde ahí.', zh: "点按“添加”。阅读器会出现在你的应用中，从那里打开它。", ko: "‘추가’를 탭하세요. 리더가 앱 사이에 나타나며 거기서 열면 됩니다.", hi: "«जोड़ें» पर टैप करें। रीडर आपके ऐप्स में दिखेगा — वहीं से खोलें।", ga: "Tapáil «Add». Beidh an léitheoir i measc d'aipeanna: oscail as sin é." },
    instInAppTitle: { uk: 'Спершу відкрийте читалку в Safari', en: 'First open the reader in Safari', fr: "Ouvrez d'abord la liseuse dans Safari", ru: 'Сначала откройте читалку в Safari', es: 'Primero abre el lector en Safari', zh: "请先在 Safari 中打开阅读器", ko: "먼저 Safari에서 리더를 여세요", hi: "पहले रीडर को Safari में खोलें", ga: "Oscail an léitheoir in Safari ar dtús" },
    instInApp1: { uk: 'Цей браузер усередині іншої аплікації не вміє ставити сайти на екран телефона.', en: 'This browser inside another app cannot put sites on your Home Screen.', fr: "Ce navigateur intégré à une autre appli ne peut pas ajouter de sites à l'écran d'accueil.", ru: 'Этот браузер внутри другого приложения не умеет ставить сайты на экран телефона.', es: 'Este navegador dentro de otra app no puede poner sitios en la pantalla de inicio.', zh: "其他应用内置的浏览器无法把网站添加到主屏幕。", ko: "다른 앱 안의 브라우저는 사이트를 홈 화면에 추가할 수 없습니다.", hi: "किसी दूसरे ऐप के अंदर का यह ब्राउज़र साइटों को होम स्क्रीन पर नहीं रख सकता।", ga: "Ní féidir leis an mbrabhsálaí seo, taobh istigh d'aip eile, suíomhanna a chur ar an scáileán baile." },
    instInApp2: { uk: 'Натисніть «Скопіювати адресу», відкрийте Safari, вставте адресу в рядок угорі й перейдіть.', en: 'Tap «Copy address», open Safari, paste it into the address bar and go.', fr: "Touchez « Copier l'adresse », ouvrez Safari, collez-la dans la barre d'adresse et validez.", ru: 'Нажмите «Скопировать адрес», откройте Safari, вставьте адрес в строку вверху и перейдите.', es: 'Toca «Copiar dirección», abre Safari, pégala en la barra de direcciones y entra.', zh: "点按“复制地址”，打开 Safari，粘贴到地址栏并前往。", ko: "‘주소 복사’를 탭하고 Safari를 열어 주소창에 붙여넣고 이동하세요.", hi: "«पता कॉपी करें» पर टैप करें, Safari खोलें, पता बार में चिपकाएँ और जाएँ।", ga: "Tapáil «Cóipeáil an seoladh», oscail Safari, greamaigh sa bharra seoltaí é agus téigh ann." },
    instInApp3: { uk: 'У Safari знову відкрийте меню → «Встановити на телефон».', en: 'In Safari open the menu again → «Install on your phone».', fr: "Dans Safari, rouvrez le menu → « Installer sur le téléphone ».", ru: 'В Safari снова откройте меню → «Установить на телефон».', es: 'En Safari abre el menú otra vez → «Instalar en el teléfono».', zh: "在 Safari 中再次打开菜单 → “安装到手机”。", ko: "Safari에서 메뉴를 다시 열고 → ‘휴대폰에 설치’.", hi: "Safari में फिर से मेनू खोलें → «फ़ोन पर इंस्टॉल करें»।", ga: "In Safari oscail an roghchlár arís → «Suiteáil ar an bhfón»." },
    instCopy: { uk: 'Скопіювати адресу', en: 'Copy address', fr: "Copier l'adresse", ru: 'Скопировать адрес', es: 'Copiar dirección', zh: "复制地址", ko: "주소 복사", hi: "पता कॉपी करें", ga: "Cóipeáil an seoladh" },
    instCopied: { uk: 'Адресу скопійовано', en: 'Address copied', fr: 'Adresse copiée', ru: 'Адрес скопирован', es: 'Dirección copiada', zh: "地址已复制", ko: "주소를 복사했습니다", hi: "पता कॉपी हो गया", ga: "Cóipeáladh an seoladh" },
    instWarn: { uk: 'Поки читалку не встановлено, iPhone може сам стерти ваші книжки й переклади, якщо не відкривати її 7 днів. Встановлену — не стирає.', en: 'Until the reader is installed, your iPhone may erase your books and translations if you do not open it for 7 days. Once installed, it does not.', fr: "Tant que la liseuse n'est pas installée, l'iPhone peut effacer vos livres et traductions après 7 jours sans l'ouvrir. Installée, elle est protégée.", ru: 'Пока читалка не установлена, iPhone может сам стереть ваши книги и переводы, если не открывать её 7 дней. Установленную — не стирает.', es: 'Mientras el lector no esté instalado, el iPhone puede borrar tus libros y traducciones si no lo abres en 7 días. Instalado, no.', zh: "在安装阅读器之前，如果 7 天未打开，iPhone 可能会自行删除你的书和翻译。安装后不会。", ko: "리더를 설치하기 전에는 7일 동안 열지 않으면 iPhone이 책과 번역을 지울 수 있습니다. 설치하면 지워지지 않습니다.", hi: "जब तक रीडर इंस्टॉल नहीं है, 7 दिन न खोलने पर iPhone आपकी किताबें और अनुवाद मिटा सकता है। इंस्टॉल होने पर नहीं।", ga: "Go dtí go mbeidh an léitheoir suiteáilte, féadfaidh an iPhone do leabhair agus d'aistriúcháin a scriosadh mura n-osclaíonn tú é ar feadh 7 lá. Nuair atá sé suiteáilte, ní dhéanfaidh." },
    instOtherTitle: { uk: 'Встановити читалку', en: 'Install the reader', fr: 'Installer la liseuse', ru: 'Установить читалку', es: 'Instalar el lector', zh: "安装阅读器", ko: "리더 설치", hi: "रीडर इंस्टॉल करें", ga: "Suiteáil an léitheoir" },
    instOther1: { uk: 'Відкрийте меню браузера (⋮ або ⋯).', en: 'Open the browser menu (⋮ or ⋯).', fr: 'Ouvrez le menu du navigateur (⋮ ou ⋯).', ru: 'Откройте меню браузера (⋮ или ⋯).', es: 'Abre el menú del navegador (⋮ o ⋯).', zh: "打开浏览器菜单（⋮ 或 ⋯）。", ko: "브라우저 메뉴(⋮ 또는 ⋯)를 여세요.", hi: "ब्राउज़र मेनू खोलें (⋮ या ⋯)।", ga: "Oscail roghchlár an bhrabhsálaí (⋮ nó ⋯)." },
    instOther2: { uk: 'Виберіть «Встановити застосунок» або «Додати на головний екран».', en: 'Choose «Install app» or «Add to Home screen».', fr: "Choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».", ru: 'Выберите «Установить приложение» или «Добавить на главный экран».', es: 'Elige «Instalar aplicación» o «Añadir a pantalla de inicio».', zh: "选择“安装应用”或“添加到主屏幕”。", ko: "‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요.", hi: "«ऐप इंस्टॉल करें» या «होम स्क्रीन में जोड़ें» चुनें।", ga: "Roghnaigh «Install app» nó «Add to Home screen»." },
    instOk: { uk: 'Зрозуміло', en: 'Got it', fr: 'Compris', ru: 'Понятно', es: 'Entendido', zh: "知道了", ko: "확인", hi: "समझ गया", ga: "Tuigim" },
    instNever: { uk: 'Не нагадувати', en: 'Do not remind me', fr: 'Ne plus rappeler', ru: 'Не напоминать', es: 'No recordar', zh: "不再提醒", ko: "다시 알리지 않기", hi: "याद न दिलाएँ", ga: "Ná meabhraigh dom" },
});
function installPlatform() {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!ios) return 'other';
    // Other apps' built-in browsers: no «Add to Home Screen» in their menus (Google app, Facebook, Instagram, Telegram, LINE…).
    if (/GSA\/|FBAN|FBAV|Instagram|Telegram|Line\/|Snapchat|LinkedInApp|Twitter|MicroMessenger/i.test(ua) || !/Safari\//.test(ua)) return 'ios-inapp';
    return 'ios';
}
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstallPrompt = e; updateInstallRow(); });
window.addEventListener('appinstalled', () => { deferredInstallPrompt = null; updateInstallRow(); });
function updateInstallRow() {
    const row = document.getElementById('btn-install-app');
    if (!row) return;
    // Shown wherever installing makes sense: on any iPhone/iPad, and wherever the browser offers its install prompt.
    const show = !isStandalonePwa() && (installPlatform() !== 'other' || !!deferredInstallPrompt);
    row.style.display = show ? '' : 'none';
}
function installHelpDialog(auto) {
    const d = document.getElementById('install-dialog');
    if (!d) return null;
    const platform = installPlatform();
    const body = document.createElement('div'); body.className = 'in-body';
    const h = document.createElement('h2'); h.id = 'install-title';
    const ol = document.createElement('ol');
    const step = (key) => {
        const li = document.createElement('li');
        const parts = t(key).split('{share}');
        li.append(parts[0]);
        if (parts.length > 1) {
            li.insertAdjacentHTML('beforeend', '<svg class="in-share" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>');
            li.append(parts[1]);
        }
        ol.appendChild(li);
    };
    const actions = document.createElement('div'); actions.className = 'in-actions';
    const button = (key, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = t(key); b.addEventListener('click', fn); actions.appendChild(b); return b; };
    if (platform === 'ios-inapp') {
        h.textContent = t('instInAppTitle');
        ['instInApp1', 'instInApp2', 'instInApp3'].forEach(step);
        button('instCopy', 'in-copy', async () => {
            const url = new URL('./', location.href).href;
            try { await navigator.clipboard.writeText(url); showToast(t('instCopied')); } catch (e) { showToast(url); }
        });
    } else if (platform === 'ios') {
        h.textContent = t('instTitle');
        ['instStep1', 'instStep2', 'instStep3'].forEach(step);
    } else {
        h.textContent = t('instOtherTitle');
        ['instOther1', 'instOther2'].forEach(step);
    }
    body.append(h, ol);
    if (platform !== 'other') { const w = document.createElement('p'); w.className = 'in-warn'; w.textContent = t('instWarn'); body.appendChild(w); }
    if (auto) button('instNever', 'in-never', () => { writeStored(INSTALL_NEVER_KEY, '1'); d.close(); });
    button('instOk', 'in-ok', () => d.close());
    body.appendChild(actions);
    d.replaceChildren(body);
    return d;
}
function openInstallHelp(auto) {
    if (!auto && deferredInstallPrompt && installPlatform() === 'other') {
        const p = deferredInstallPrompt; deferredInstallPrompt = null;
        try { p.prompt(); p.userChoice?.finally?.(updateInstallRow); } catch (e) {}
        return;
    }
    const d = installHelpDialog(auto);
    if (!d) return;
    writeStored(INSTALL_LAST_KEY, String(Date.now()));
    if (!d.open) d.showModal();
}
// The reminder on iPhone/iPad: a few seconds after start, only when nothing else is on screen (welcome video, demo, a dialog).
function maybeRemindInstall() {
    if (window.__readerNoInstallHint || isStandalonePwa() || installPlatform() === 'other' || readStored(INSTALL_NEVER_KEY) === '1') return;
    if (Date.now() - (Number(readStored(INSTALL_LAST_KEY)) || 0) < INSTALL_REMIND_MS) return;
    let tries = 0;
    const attempt = () => {
        const welcome = document.getElementById('app-welcome');
        const busy = (welcome && !welcome.hidden) || topOpenOverlay() || document.querySelector('dialog[open]') || document.body.inert;
        if (!busy) { openInstallHelp(true); return; }
        if (++tries < 30) setTimeout(attempt, 2000);
    };
    setTimeout(attempt, 4000);
}
document.getElementById('btn-install-app')?.addEventListener('click', () => { if (typeof closeFullMenu === 'function' && state.format) closeFullMenu(); openInstallHelp(false); });
updateInstallRow();
['standalone', 'fullscreen', 'minimal-ui'].forEach(mode => window.matchMedia(`(display-mode: ${mode})`).addEventListener('change', updateInstallRow));
window.addEventListener('load', maybeRemindInstall, { once: true });
window.__installHelp = { platform: installPlatform, open: openInstallHelp, remind: maybeRemindInstall, row: updateInstallRow };

// ===== Кнопка/жест "Назад" Android: закриваємо верхній відкритий шар, а не весь
// застосунок =====
// Без цього системний Back під час відкритої панелі/спливайки одразу виходив би із
// PWA — саме та "неправильна" поведінка, яку тут і виправляємо. Черга пріоритету —
// від найвищого шару (модалка) до найглибшого (бічна панель зі змістом книги).
const OVERLAY_LAYERS = [
    { name: 'scanner', test: () => typeof scanIsOpen === 'function' && scanIsOpen() },
    { name: 'demo', test: () => !document.getElementById('demo-tour')?.hidden },
    { name: 'library', test: () => !!document.getElementById('library-modal')?.classList.contains('open') },
    { name: 'quickMenu', test: () => !document.getElementById('quick-menu').hidden },
    { name: 'bookAudio', test: () => !!document.getElementById('book-audio-dialog')?.open },
    { name: 'games', test: () => !!document.getElementById('games-dialog')?.open },
    { name: 'install', test: () => !!document.getElementById('install-dialog')?.open },
    { name: 'crop', test: () => cropDialog.open },
    { name: 'modal', test: () => document.getElementById('settings-modal').style.display === 'flex' },
    // The main menu is a drawer over the book: Back closes it (with no book open it is the start screen, not a layer).
    { name: 'menu', test: () => !!state.format && !document.body.classList.contains('immersive-mode') },
    { name: 'region', test: () => document.body.classList.contains('region-mode') },
    { name: 'ink', test: () => document.body.classList.contains('ink-mode') },
    { name: 'tooltip', test: () => els.tooltip.style.display === 'flex' },
    { name: 'ask', test: () => els.askPanel.classList.contains('expanded') },
    { name: 'rules', test: () => document.getElementById('rules-panel').classList.contains('expanded') },
    { name: 'grammar', test: () => els.grammarPanel.classList.contains('expanded') },
    { name: 'nav', test: () => !els.sidebar.classList.contains('collapsed') }
];
function topOpenOverlay() { for (const l of OVERLAY_LAYERS) if (l.test()) return l.name; return null; }
function countOpenOverlays() { return OVERLAY_LAYERS.reduce((n, l) => n + (l.test() ? 1 : 0), 0); }
function closeTopOverlay(name) {
    switch (name) {
        case 'scanner': if (scanState.edit) scanCloseEditor(false); else closeScanner(); break;
        case 'demo': closeDemoTextbook?.(); break;
        case 'library': closeLibrary(); break;
        case 'quickMenu': quickMenu.close(); break;
        case 'bookAudio': document.getElementById('book-audio-dialog')?.close(); break;
        case 'games': closeReaderGame(); break;
        case 'install': document.getElementById('install-dialog')?.close(); break;
        case 'crop': closeCropPreview(); break;
        case 'modal': closeKeySettings(); break;
        case 'menu': closeFullMenu(); break;
        case 'region': exitRegionMode(); break;
        case 'ink': state.inkMode = false; document.body.classList.remove('ink-mode'); break;
        case 'tooltip': cancelTooltipHide(); els.tooltip.style.display = 'none'; break;
        case 'ask': els.askPanel.classList.remove('expanded'); break;
        case 'rules': minimizeRulesPanel(); break;
        case 'grammar': els.grammarPanel.classList.remove('expanded'); break;
        case 'nav': els.sidebar.classList.add('collapsed'); break;
    }
}
// Тримаємо в історії браузера рівно стільки "фіктивних" записів, скільки зараз
// відкрито шарів — тоді системний Back послідовно закриває їх один за одним, і лише
// коли нічого не відкрито, поводиться як завжди (згортає/закриває застосунок).
let overlayHistoryDepth = 0, suppressPopstate = false;
function syncOverlayHistory() {
    if (suppressPopstate) return;
    const n = countOpenOverlays();
    while (overlayHistoryDepth < n) {
        overlayHistoryDepth++;
        history.pushState({ readerOverlay: overlayHistoryDepth }, '');
    }
    if (n < overlayHistoryDepth) {
        if (history.state && history.state.readerOverlay) {
            overlayHistoryDepth--;
            suppressPopstate = true;
            history.back();
        } else {
            overlayHistoryDepth = n;
        }
    }
}
window.addEventListener('popstate', () => {
    if (suppressPopstate) {
        suppressPopstate = false;
        overlayHistoryDepth = (history.state && history.state.readerOverlay) || 0;
        syncOverlayHistory();
        return;
    }
    const top = topOpenOverlay();
    if (top) { closeTopOverlay(top); overlayHistoryDepth = Math.max(0, overlayHistoryDepth - 1); }
});
try {
    const overlayObserver = new MutationObserver(syncOverlayHistory);
    [document.getElementById('quick-menu'), document.getElementById('book-audio-dialog'), document.getElementById('games-dialog'), document.getElementById('install-dialog'), cropDialog, document.body, els.tooltip, els.askPanel, els.grammarPanel, document.getElementById('rules-panel'), document.getElementById('demo-tour'), els.sidebar, document.getElementById('settings-modal'), document.getElementById('library-modal')]
        .forEach((el) => el && overlayObserver.observe(el, { attributes: true, attributeFilter: ['class', 'style', 'open', 'hidden'] }));
} catch (e) {}

// Ненав'язлива persistent-смуга "доступна нова версія". На відміну від toast сама
// не ховається — висить, доки не оновити. Показуємо рівно один раз за сеанс.
let updateBannerShown = false;
function showUpdateBanner() {
    if (updateBannerShown) return;
    updateBannerShown = true;
    const bar = document.createElement('div');
    bar.id = 'sw-update-banner';
    const label = document.createElement('span');
    label.textContent = t('updateAvailable');
    const btn = document.createElement('button');
    btn.className = 'btn-primary';
    btn.textContent = t('updateReload');
    btn.onclick = () => {
        // Спершу зберігаємо все критичне (книга/сторінка/масштаб/тема/режим), і
        // лише ПОТІМ перезавантажуємось — інакше оновлення "з'їло" б поточну
        // позицію читання.
        persistCriticalState();
        location.reload();
    };
    bar.appendChild(label); bar.appendChild(btn);
    document.body.appendChild(bar);
}

// PWA: реєструємо service worker лише на справжньому http(s)-походженні —
// під file:// (як під час локальної розробки з диска) браузер узагалі не
// дає його зареєструвати, тож перевіряємо протокол заздалегідь, аби не
// засмічувати консоль очікуваною помилкою. Реєстрація — після повного
// завантаження сторінки, щоб не забирати час у першого рендеру й читання.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // clients.claim() also sends controllerchange on the first installation.
    // Only replacing an existing controller means an update is available.
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        const isUpdate = hadController;
        hadController = !!navigator.serviceWorker.controller;
        if (isUpdate && hadController) showUpdateBanner();
    });
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').then((registration) => {
            swRegistration = registration;
            checkForSwUpdate();
            setInterval(checkForSwUpdate, SW_UPDATE_INTERVAL_MS);
            window.addEventListener('focus', checkForSwUpdate);
            window.addEventListener('online', checkForSwUpdate);
        }).catch(() => {});
    });
}
// «Поділитися → AI Reader» (share_target у manifest.webmanifest; приймає sw.js або functions/share-target.js).
// Файл книги відкривається одразу (lastModified 0 — та сама книга, надіслана ще раз, має той самий ключ і відкривається
// на своєму місці); текст — у вікні перекладу посеред екрана, з тими самими кнопками (Запитай AI, Граматика…).
Object.assign(I18N, {
    shareNoFile: { uk: 'Застосунок ще не встановився до кінця — файл не дійшов. Поділіться ним ще раз.', en: 'The app was not fully installed yet, so the file did not arrive. Share it once more.',
                   fr: "L'application n'était pas encore complètement installée : le fichier n'est pas arrivé. Partagez-le encore une fois.", ru: 'Приложение ещё не установилось до конца — файл не дошёл. Поделитесь им ещё раз.',
                   es: 'La aplicación aún no estaba instalada del todo y el archivo no llegó. Compártelo otra vez.' },
    shareReceiveFailed: { uk: 'Не вдалося прийняти те, чим ви поділилися.', en: 'Could not receive what you shared.', fr: "Impossible de recevoir ce que vous avez partagé.",
                   ru: 'Не удалось принять то, чем вы поделились.', es: 'No se pudo recibir lo que compartiste.' }
});
async function receiveSharedContent() {
    const params = new URLSearchParams(location.search);
    const kind = params.get('shared');
    if (!kind) return;
    try { history.replaceState(null, '', location.pathname); } catch (e) {}   // перезавантаження не відкриває те саме вдруге
    let file = null, text = kind === 'text' ? (params.get('text') || '').trim() : '';
    if (kind === 'nofile') { showToast(t('shareNoFile')); return; }
    if (kind === 'error') { showToast(t('shareReceiveFailed')); return; }
    if (kind === '1' && typeof caches !== 'undefined') {
        try {
            const cache = await caches.open('reader-share');
            const fileRes = await cache.match(new URL('__share/file', location.href).href);
            const textRes = await cache.match(new URL('__share/text', location.href).href);
            if (fileRes) {
                let name = 'book'; try { name = decodeURIComponent(fileRes.headers.get('x-name') || 'book'); } catch (e) {}
                const blob = await fileRes.blob();
                file = new File([blob], name, { type: fileRes.headers.get('content-type') || blob.type, lastModified: 0 });
            }
            if (textRes) text = (await textRes.text()).trim();
            await caches.delete('reader-share');
        } catch (e) { showToast(t('shareReceiveFailed')); return; }
    }
    if (file) { await openBookFile(file); return; }
    if (text) {
        state.ctxSentence = text.length <= 400 ? text : '';
        handleWordOrSelection(text, Math.round(innerWidth / 2), Math.round(innerHeight / 3));
    }
}
window.addEventListener('load', () => { setTimeout(receiveSharedContent, 0); }, { once: true });

// Classic files expose callbacks before later files/module PDF.js finish.
// Enable input only after the entire application has initialized: DOMContentLoaded comes after every classic script and
// every module script (PDF.js included). Waiting for window «load» also waited for every image and icon of the page: on a
// slow or broken network the page stayed inert, its buttons visible but dead (owner 2026-12-02: «відкрив папку з сканами
// і на протискання не було нічого ні відкрити, ні удалити»). «load» stays as a fallback.
const enablePageInput = () => { document.body.inert = false; };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enablePageInput, { once: true }); else enablePageInput();
window.addEventListener('load', enablePageInput, { once: true });

// The menu's «Оновити» and «Вийти» (moved from js/main.js, 2026-11-14: the actions live here).
document.getElementById('btn-update-app').addEventListener('click', () => updateApp());
document.getElementById('btn-exit-app').addEventListener('click', () => exitApp());

// ---------- Full screen on phones and tablets (owner, 2026-11-15: «відкривався на весь екран … при цьому легко переходив
// в режим з доступними системними кнопками») ----------
// The switch «На весь екран» (the «Aa» sheet) is the reader's wish, remembered; on by default on every device (2026-12-03). A browser
// enters full screen only from a gesture, so a wished-for full screen starts at the first tap (and again at the first tap
// after the system took it away — the Back gesture, a file picker). The system bars stay one swipe away: Android shows
// them over the page for a moment on a swipe from the edge. The switch off keeps them for good. iPhone Safari cannot
// hide them at all: no switch there.
const FULLSCREEN_KEY = 'reader_fullscreen';
const fullscreenBtn = document.getElementById('btn-fullscreen');
const fullscreenRoot = document.documentElement;
const fullscreenSupported = !!(fullscreenRoot.requestFullscreen || fullscreenRoot.webkitRequestFullscreen);
function fullscreenActive() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function fullscreenWanted() {
    const stored = readStored(FULLSCREEN_KEY);
    return stored !== '0';   // on unless switched off, on every device (owner, 2026-12-03)
}
function enterFullscreen() {
    const request = fullscreenRoot.requestFullscreen || fullscreenRoot.webkitRequestFullscreen;
    try { const pending = request.call(fullscreenRoot, { navigationUI: 'hide' }); pending?.catch?.(() => {}); } catch (e) {}
}
function exitFullscreen() {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try { const pending = exit?.call(document); pending?.catch?.(() => {}); } catch (e) {}
}
function syncFullscreenSwitch() { setMenuSwitch(fullscreenBtn, fullscreenActive() || (fullscreenSupported && fullscreenWanted())); }
if (fullscreenBtn) fullscreenBtn.hidden = !fullscreenSupported;
// The first tap after launch (or after the system left full screen) enters it when the reader wants it.
// click: it carries the user's gesture on every device (a mouse's gesture is its press, a finger's its lift).
document.addEventListener('click', (e) => {
    if (!fullscreenSupported || fullscreenActive() || !fullscreenWanted()) return;
    if (e.target.closest?.('#btn-fullscreen')) return;   // the switch decides for itself
    enterFullscreen();
}, { capture: true });
fullscreenBtn?.addEventListener('click', () => {
    const on = !(fullscreenActive() || fullscreenWanted());
    writeStored(FULLSCREEN_KEY, on ? '1' : '0');
    if (on) enterFullscreen(); else exitFullscreen();
    syncFullscreenSwitch();
});
document.addEventListener('fullscreenchange', syncFullscreenSwitch);
document.addEventListener('webkitfullscreenchange', syncFullscreenSwitch);
syncFullscreenSwitch();
Object.assign(I18N, {
    mFullscreen: { uk: 'На весь екран', en: 'Full screen', fr: 'Plein écran', ru: 'На весь экран', zh: '全屏', ko: '전체 화면', hi: 'पूर्ण स्क्रीन', ga: 'Lánscáileán' },
    mFullscreenDesc: { uk: 'Без рядка стану й системних кнопок; вони з’являються, якщо провести пальцем від краю', en: 'No status bar or system buttons; swipe from the edge to show them', fr: 'Sans barre d’état ni boutons système ; balayez depuis le bord pour les afficher', ru: 'Без строки состояния и системных кнопок; они появляются, если провести пальцем от края', zh: '隐藏状态栏和系统按钮；从屏幕边缘滑动即可显示', ko: '상태 표시줄과 시스템 버튼 없이; 가장자리에서 밀면 나타납니다', hi: 'स्टेटस बार और सिस्टम बटन के बिना; किनारे से स्वाइप करने पर दिखते हैं', ga: 'Gan barra stádais ná cnaipí córais; svaidhpeáil ón imeall chun iad a thaispeáint' }
});
applyI18n();
