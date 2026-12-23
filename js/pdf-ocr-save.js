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
 * текст. Оригінальний файл не змінюється. Кирилиці рушій не читає. Захищений паролем PDF не зберігається (pdf-lib не вміє
 * шифрувати наново).
 *
 * Збереження — фонова справа застосунку, не відкритої книжки (власник, 2026-12-20, 22:06: «щоб воно працювало у фоні…
 * коли застосунок працює в будь-якому іншому режимі… щоб початок та закінчення фіксувалося, або якісь переривання…
 * і при наступному вході в застосунок, щоб воно автоматично продовжилось»):
 *  - справа читає свій примірник PDF з оригіналу, покладеного на пристрій (IndexedDB reader-pdf-save), тож інша книжка,
 *    «Посилання» чи меню її не зупиняють; значок унизу екрана показує «n з N», дотик відкриває вікно з журналом;
 *  - журнал: початок, кінець, кожен вихід застосунку у фон чи вимкнення екрана й повернення (з часом і сторінкою),
 *    перезапуск застосунку (коли востаннє працювало й з якої сторінки далі), сторінки, яких не вдалося прочитати;
 *  - після кожної сторінки справа записана: наступного відкриття застосунку вона продовжується сама з наступної
 *    сторінки (pdfSaveResume), готова копія чекає на «Зберегти файл» / «Поділитися», доки її не приберуть;
 *  - коли застосунок у фоні, справа не стоїть сама: браузер на комп'ютері дає їй іти далі, а Android, який заморожує
 *    сховану сторінку, зупиняє її сам до повернення (вебзастосунок цього не обійде) — журнал показує, як було насправді;
 *  - рушій один: сторінки відкритої книжки біля читача (js/pdf-ocr.js) і сканер ідуть першими, справа — між ними;
 *  - поки застосунок на екрані, екран не гасне (Wake Lock). window.__pdfOcrSave — для тестів. */
Object.assign(I18N, {
    mPdfSaveText: { uk: 'Зберегти PDF з текстом', en: 'Save PDF with text', fr: 'Enregistrer le PDF avec le texte', ru: 'Сохранить PDF с текстом',
        zh: '保存带文字的 PDF', ko: '텍스트가 있는 PDF 저장', hi: 'पाठ सहित PDF सहेजें', ga: 'Sábháil an PDF le téacs', es: 'Guardar PDF con texto', ar: 'حفظ PDF مع النص' },
    mPdfSaveTextDesc: { uk: 'Розпізнати всі сторінки скану й зберегти копію, яку можна переслати', en: 'Recognise every page of the scan and save a copy you can share',
        fr: 'Reconnaître toutes les pages du scan et enregistrer une copie à partager', ru: 'Распознать все страницы скана и сохранить копию, которую можно переслать',
        zh: '识别扫描件的所有页面并保存可分享的副本', ko: '스캔의 모든 페이지를 인식하고 공유할 수 있는 사본 저장', hi: 'स्कैन के सभी पृष्ठ पहचानें और साझा करने योग्य प्रति सहेजें',
        ga: 'Aithin gach leathanach den scan agus sábháil cóip is féidir a roinnt', es: 'Reconocer todas las páginas del escaneo y guardar una copia para compartir',
        ar: 'التعرّف على كل صفحات المسح وحفظ نسخة يمكن مشاركتها' },
    pdfSaveNote: { uk: 'Сторінки лишаються такими самими, як в оригіналі: додається лише невидимий текст. Збереження йде, поки застосунок відкритий, навіть коли ви читаєте іншу книжку чи відкрили інший розділ. Якщо вийти із застосунку або вимкнути екран, телефон його призупиняє; коли ви повернетеся, воно продовжиться саме.',
        en: 'The pages stay exactly as in the original: only invisible text is added. Saving goes on while the app is open, even when you read another book or open another section. If you leave the app or turn the screen off, the phone pauses it; it carries on by itself when you come back.',
        fr: 'Les pages restent identiques à l’original : seul un texte invisible est ajouté. L’enregistrement continue tant que l’application est ouverte, même si vous lisez un autre livre ou ouvrez une autre section. Si vous quittez l’application ou éteignez l’écran, le téléphone le met en pause ; il reprend tout seul à votre retour.',
        ru: 'Страницы остаются такими же, как в оригинале: добавляется только невидимый текст. Сохранение идёт, пока приложение открыто, даже если вы читаете другую книгу или открыли другой раздел. Если выйти из приложения или выключить экран, телефон его приостанавливает; когда вы вернётесь, оно продолжится само.',
        zh: '页面与原件完全相同：只添加不可见的文字。只要应用开着，保存就会继续，即使您在读另一本书或打开了其他栏目。如果离开应用或关闭屏幕，手机会暂停它；回来后会自动继续。',
        ko: '페이지는 원본과 똑같이 유지되고 보이지 않는 텍스트만 추가됩니다. 앱이 열려 있는 동안에는 다른 책을 읽거나 다른 메뉴를 열어도 저장이 계속됩니다. 앱을 나가거나 화면을 끄면 휴대폰이 일시 중지하며, 돌아오면 저절로 이어집니다.',
        hi: 'पृष्ठ बिल्कुल मूल जैसे रहते हैं: केवल अदृश्य पाठ जोड़ा जाता है। ऐप खुला रहने तक सहेजना चलता रहता है, चाहे आप दूसरी किताब पढ़ें या कोई और भाग खोलें। ऐप छोड़ने या स्क्रीन बंद करने पर फ़ोन इसे रोक देता है; लौटने पर यह अपने आप जारी रहता है।',
        ga: 'Fanann na leathanaigh díreach mar atá san bhunleagan: ní chuirtear leis ach téacs dofheicthe. Leanann an sábháil ar aghaidh fad atá an aip oscailte, fiú má léann tú leabhar eile nó má osclaíonn tú cuid eile. Má fhágann tú an aip nó má mhúchann tú an scáileán, cuireann an fón ar sos í; leanann sí ar aghaidh léi féin nuair a fhilleann tú.',
        es: 'Las páginas quedan igual que en el original: solo se añade texto invisible. El guardado sigue mientras la aplicación esté abierta, aunque leas otro libro o abras otra sección. Si sales de la aplicación o apagas la pantalla, el teléfono lo pausa; continúa solo cuando vuelves.',
        ar: 'تبقى الصفحات كما في الأصل تمامًا: يُضاف نص غير مرئي فقط. يستمر الحفظ ما دام التطبيق مفتوحًا، حتى إن قرأت كتابًا آخر أو فتحت قسمًا آخر. إذا غادرت التطبيق أو أطفأت الشاشة، يوقفه الهاتف مؤقتًا؛ ويستأنف من تلقاء نفسه عند عودتك.' },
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
        ga: 'Níorbh fhéidir an PDF a thógáil. Bain triail eile as.', es: 'No se pudo crear el PDF. Inténtalo de nuevo.', ar: 'تعذّر إنشاء ملف PDF. حاول مرة أخرى.' },
    // фонове збереження: значок унизу екрана, журнал і «Прибрати» (власник, 2026-12-20, 22:06)
    pdfSaveChip: { uk: 'PDF з текстом: {n} з {total}', en: 'PDF with text: {n} of {total}', fr: 'PDF avec texte : {n} sur {total}', ru: 'PDF с текстом: {n} из {total}',
        zh: '带文字的 PDF：{n}/{total}', ko: '텍스트 PDF: {n}/{total}', hi: 'पाठ सहित PDF: {total} में से {n}', ga: 'PDF le téacs: {n} as {total}', es: 'PDF con texto: {n} de {total}', ar: 'PDF مع النص: {n} من {total}' },
    pdfSaveChipDone: { uk: 'PDF з текстом готовий', en: 'PDF with text is ready', fr: 'Le PDF avec texte est prêt', ru: 'PDF с текстом готов', zh: '带文字的 PDF 已就绪',
        ko: '텍스트 PDF 준비 완료', hi: 'पाठ सहित PDF तैयार है', ga: 'Tá an PDF le téacs réidh', es: 'El PDF con texto está listo', ar: 'ملف PDF مع النص جاهز' },
    pdfSaveChipFailed: { uk: 'PDF з текстом не зібрано', en: 'PDF with text not built', fr: 'PDF avec texte non créé', ru: 'PDF с текстом не собран', zh: '未能生成带文字的 PDF',
        ko: '텍스트 PDF를 만들지 못함', hi: 'पाठ सहित PDF नहीं बना', ga: 'Níor tógadh an PDF le téacs', es: 'No se creó el PDF con texto', ar: 'لم يُنشأ PDF مع النص' },
    pdfSaveBusyOther: { uk: 'Зараз зберігається «{title}». Іншу книжку можна зберегти, коли це завершиться.', en: '“{title}” is being saved now. You can save another book when it finishes.',
        fr: '« {title} » est en cours d’enregistrement. Vous pourrez enregistrer un autre livre ensuite.', ru: 'Сейчас сохраняется «{title}». Другую книгу можно сохранить, когда это закончится.',
        zh: '正在保存“{title}”。完成后才能保存另一本书。', ko: '지금 “{title}”을(를) 저장 중입니다. 끝나면 다른 책을 저장할 수 있습니다.', hi: '“{title}” अभी सहेजी जा रही है। यह पूरा होने पर दूसरी किताब सहेज सकते हैं।',
        ga: 'Tá “{title}” á shábháil anois. Is féidir leabhar eile a shábháil nuair a bheidh sé críochnaithe.', es: 'Ahora se está guardando «{title}». Podrás guardar otro libro cuando termine.',
        ar: 'يجري الآن حفظ «{title}». يمكنك حفظ كتاب آخر عند انتهائه.' },
    pdfSaveClear: { uk: 'Прибрати', en: 'Remove', fr: 'Retirer', ru: 'Убрать', zh: '移除', ko: '지우기', hi: 'हटाएँ', ga: 'Bain', es: 'Quitar', ar: 'إزالة' },
    pdfSaveLogTitle: { uk: 'Журнал', en: 'Log', fr: 'Journal', ru: 'Журнал', zh: '记录', ko: '기록', hi: 'लॉग', ga: 'Logáil', es: 'Registro', ar: 'السجل' },
    pdfSaveLogStart: { uk: 'Почато: {total} стор.', en: 'Started: {total} pages', fr: 'Commencé : {total} pages', ru: 'Начато: {total} стр.', zh: '开始：共 {total} 页',
        ko: '시작: {total}쪽', hi: 'शुरू: {total} पृष्ठ', ga: 'Tosaithe: {total} leathanach', es: 'Iniciado: {total} páginas', ar: 'بدأ: {total} صفحة' },
    pdfSaveLogHidden: { uk: 'Застосунок пішов у фон або вимкнувся екран (сторінка {n})', en: 'The app went to the background or the screen turned off (page {n})',
        fr: 'L’application est passée en arrière-plan ou l’écran s’est éteint (page {n})', ru: 'Приложение ушло в фон или выключился экран (страница {n})',
        zh: '应用转入后台或屏幕已关闭（第 {n} 页）', ko: '앱이 백그라운드로 가거나 화면이 꺼졌습니다 ({n}쪽)', hi: 'ऐप पृष्ठभूमि में गया या स्क्रीन बंद हुई (पृष्ठ {n})',
        ga: 'Chuaigh an aip sa chúlra nó múchadh an scáileán (leathanach {n})', es: 'La aplicación pasó a segundo plano o se apagó la pantalla (página {n})',
        ar: 'انتقل التطبيق إلى الخلفية أو انطفأت الشاشة (الصفحة {n})' },
    pdfSaveLogVisible: { uk: 'Застосунок знову на екрані (сторінка {n})', en: 'The app is back on screen (page {n})', fr: 'L’application est de retour à l’écran (page {n})',
        ru: 'Приложение снова на экране (страница {n})', zh: '应用回到屏幕上（第 {n} 页）', ko: '앱이 다시 화면에 표시됨 ({n}쪽)', hi: 'ऐप फिर से स्क्रीन पर है (पृष्ठ {n})',
        ga: 'Tá an aip ar an scáileán arís (leathanach {n})', es: 'La aplicación vuelve a estar en pantalla (página {n})', ar: 'عاد التطبيق إلى الشاشة (الصفحة {n})' },
    pdfSaveLogRestart: { uk: 'Застосунок закрили або телефон його вивантажив (востаннє працював о {time}). Продовжую зі сторінки {n}',
        en: 'The app was closed or the phone unloaded it (last active at {time}). Carrying on from page {n}',
        fr: 'L’application a été fermée ou le téléphone l’a déchargée (dernière activité à {time}). Reprise à la page {n}',
        ru: 'Приложение закрыли или телефон его выгрузил (последний раз работало в {time}). Продолжаю со страницы {n}',
        zh: '应用被关闭或被手机卸载（最后运行于 {time}）。从第 {n} 页继续', ko: '앱이 닫혔거나 휴대폰이 앱을 내렸습니다 (마지막 작업 {time}). {n}쪽부터 이어서 진행',
        hi: 'ऐप बंद किया गया या फ़ोन ने उसे हटा दिया (आख़िरी बार {time} पर चला)। पृष्ठ {n} से जारी',
        ga: 'Dúnadh an aip nó dhíluchtaigh an fón í (gníomhach go deireanach ag {time}). Ag leanúint ó leathanach {n}',
        es: 'La aplicación se cerró o el teléfono la descargó (última actividad a las {time}). Sigo desde la página {n}',
        ar: 'أُغلق التطبيق أو أزاله الهاتف من الذاكرة (آخر نشاط عند {time}). أتابع من الصفحة {n}' },
    pdfSaveLogPageFailed: { uk: 'Сторінку {n} не вдалося розпізнати', en: 'Page {n} could not be recognised', fr: 'La page {n} n’a pas pu être reconnue',
        ru: 'Страницу {n} не удалось распознать', zh: '第 {n} 页无法识别', ko: '{n}쪽을 인식하지 못했습니다', hi: 'पृष्ठ {n} पहचाना नहीं जा सका',
        ga: 'Níorbh fhéidir leathanach {n} a aithint', es: 'No se pudo reconocer la página {n}', ar: 'تعذّر التعرّف على الصفحة {n}' },
    pdfSaveLogDone: { uk: 'Завершено: {size}', en: 'Finished: {size}', fr: 'Terminé : {size}', ru: 'Завершено: {size}', zh: '完成：{size}', ko: '완료: {size}',
        hi: 'पूरा: {size}', ga: 'Críochnaithe: {size}', es: 'Terminado: {size}', ar: 'اكتمل: {size}' },
    pdfSaveLogCancelled: { uk: 'Скасовано', en: 'Cancelled', fr: 'Annulé', ru: 'Отменено', zh: '已取消', ko: '취소됨', hi: 'रद्द किया गया', ga: 'Cealaithe', es: 'Cancelado', ar: 'أُلغي' }
});

const PDF_SAVE_LIB = 'vendor/pdf-lib-1.17.1.min.js';
const PDF_SAVE_FONT = 'ReaderOcr';
const PDF_SAVE_DB = 'reader-pdf-save';          // справа, що йде: 'job' (опис і журнал) і 'files' (оригінал 'src', готова копія 'out')
const PDF_SAVE_BIG = 16 * 1024 * 1024;          // більший оригінал PDF.js читає шматками, як js/pdf-render.js initPdf
const PDF_SAVE_LOG_MAX = 300;
// job — справа, яка переживає перезапуск: { id, book, title, name, total, next, missed, state: running|done|failed, reason, log, seen, size }
const pdfSave = { job: null, src: null, file: null, running: null, ending: null, cancel: null, building: false, wake: null, opened: null, cancelled: false, lastLog: null };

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

// ---------- справа на пристрої ----------
// Опис справи малий і пишеться після кожної сторінки; файли — окремо й лише двічі (оригінал на початку, копія в кінці).
let pdfSaveDbPromise = null;
function pdfSaveDb() {
    if (!pdfSaveDbPromise) pdfSaveDbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
        let req;
        try { req = indexedDB.open(PDF_SAVE_DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = () => { req.result.createObjectStore('job', { keyPath: 'id' }); req.result.createObjectStore('files'); };
        req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); pdfSaveDbPromise = null; }; resolve(db); };
        req.onerror = () => reject(req.error);
    }).catch(err => { pdfSaveDbPromise = null; throw err; });
    return pdfSaveDbPromise;
}
async function pdfSaveTx(stores, mode, work) {
    const db = await pdfSaveDb(), tx = db.transaction(stores, mode);
    work(tx);
    await pdfOcrDone(tx);
}
const pdfSaveGet = (store, key) => pdfSaveDb().then(db => pdfOcrReq(db.transaction(store).objectStore(store).get(key)));
const pdfSavePutFile = (key, blob) => pdfSaveTx(['files'], 'readwrite', tx => { tx.objectStore('files').put(blob, key); });
const pdfSaveDropFile = key => pdfSaveTx(['files'], 'readwrite', tx => { tx.objectStore('files').delete(key); });
const pdfSaveForget = () => pdfSaveTx(['job', 'files'], 'readwrite', tx => { tx.objectStore('job').clear(); tx.objectStore('files').clear(); });
// Опис справи — після кожної сторінки й кожного запису журналу. Скасовану (pdfSave.job уже інша) більше не пишемо.
function pdfSaveRemember(job = pdfSave.job) {
    if (!job || pdfSave.job !== job) return;
    const row = Object.assign({}, job, { log: job.log.slice(), missed: job.missed.slice() });
    pdfSaveTx(['job'], 'readwrite', tx => { tx.objectStore('job').put(row); }).catch(e => pdfOcrTrace('save: job not stored: ' + (e && e.message || e)));
}
// Журнал: початок, кінець, кожен вихід у фон і повернення, перезапуск застосунку, сторінка, яку не вдалося прочитати.
function pdfSaveLog(e, extra = {}) {
    const job = pdfSave.job; if (!job) return;
    job.log.push(Object.assign({ at: Date.now(), e }, extra));
    if (job.log.length > PDF_SAVE_LOG_MAX) job.log.splice(1, job.log.length - PDF_SAVE_LOG_MAX);   // перший запис — початок
    job.seen = Date.now();
    pdfSaveRemember(job);
    pdfSaveShow();
}

// ---------- окремий документ справи ----------
// Справа читає свій примірник PDF (з оригіналу, збереженого на пристрої), тож інша відкрита книжка, «Посилання» чи
// меню їй не заважають, а після перезапуску застосунку вона продовжує, не відкриваючи книжку на екрані.
async function pdfSaveOpenDoc(src) {
    if (!window.pdfjsLib) throw new Error('no pdf.js');
    const options = { wasmUrl: new URL('vendor/pdfjs-6.3.289/wasm/', document.baseURI).href };
    if (src.size > PDF_SAVE_BIG) {
        const range = new pdfjsLib.PDFDataRangeTransport(src.size, new Uint8Array(), true);
        range.requestDataRange = (begin, end) => { src.slice(begin, end).arrayBuffer().then(data => range.onDataRange(begin, new Uint8Array(data))).catch(() => {}); };
        Object.assign(options, { range, rangeChunkSize: 256 * 1024, disableAutoFetch: true, disableStream: true });
    } else options.data = new Uint8Array(await src.arrayBuffer());
    const task = pdfjsLib.getDocument(options);
    try { return { task, doc: await task.promise }; }
    catch (e) { task.destroy().catch(() => {}); throw e; }
}

// ---------- текст сторінок ----------
// Чи справа — про книжку, відкриту на екрані: тоді розпізнане йде й у її текстовий шар (pdfOcrKeep).
const pdfSaveOnScreen = job => !!job && pdfOcr.book === job.book && pdfOcrCurrent(state.pdfDoc);
// Рушій один: сторінки відкритої книжки біля читача (черга js/pdf-ocr.js) і сканер ідуть першими.
async function pdfSaveWaitTurn(cancel) {
    for (;;) {
        if (cancel.stopped) return;
        const scanner = typeof scanIsOpen === 'function' && scanIsOpen();
        const reader = !!pdfOcr.busy || (!document.hidden && !pdfOcr.stopped && pdfOcrCurrent(state.pdfDoc) && !!pdfOcrNext());
        if (!scanner && !reader) return;
        if (reader && !pdfOcr.running && !pdfOcr.busy) pdfOcrKick();
        await pdfOcrSleep(500);
    }
}
// Слова сторінки: з пам'яті відкритої книжки, з пристрою, а нерозпізнану — рушієм. Сторінка з власним текстом — null.
async function pdfSaveWordsOf(job, doc, n, cancel) {
    if (pdfSaveOnScreen(job) && pdfOcr.mem.has(n)) return pdfOcr.mem.get(n);
    const page = await doc.getPage(n);
    let own = false;
    try { own = !pdfOcrPageLacksText((await page.getTextContent()).items); }
    finally { try { page.cleanup(); } catch (e) { /* busy */ } }
    if (own) return null;
    let words = null;
    try { words = await pdfOcrLoad(job.book, n); } catch (e) { words = null; }
    if (words) { if (pdfSaveOnScreen(job)) pdfOcr.mem.set(n, words); return words; }
    for (let attempt = 1; ; ) {
        await pdfSaveWaitTurn(cancel);
        if (cancel.stopped) return null;
        if (pdfSaveOnScreen(job) && pdfOcr.mem.has(n)) return pdfOcr.mem.get(n);   // черга читача встигла сама
        pdfOcr.exporting = true;
        try {
            const started = performance.now();
            words = await pdfOcrRecognise(doc, n, 'print');
            pdfOcrTrace('save: page ' + n + ': ' + words.length + ' words, ' + Math.round(performance.now() - started) + ' ms');
        } catch (e) {
            const msg = e && e.message || String(e);
            pdfOcrTrace('save: page ' + n + ' failed: ' + msg);
            if (msg !== 'stopped' && ++attempt > 2) throw e;   // 'stopped' — рушій забрав сканер: ця спроба не рахується
            pdfOcrReleaseEngine();   // застряглий чи прибитий телефоном рушій — ще раз із новим
            continue;
        } finally { pdfOcr.exporting = false; }
        if (pdfSaveOnScreen(job)) pdfOcrKeep(state.pdfDoc, n, words);
        else pdfOcrSave(job.book, n, words, job.title).catch(e => pdfOcrTrace('save: page ' + n + ' not stored: ' + (e && e.message || e)));
        return words;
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

// ---------- сама справа ----------
// По сторінці від job.next; після кожної справа записана, тож перезапуск продовжує з наступної. Потім — копія.
// Поки застосунок у фоні, справа не чекає: браузер, який ще не заморозив сторінку, дає їй іти далі; телефон, що
// заморозив, зупиняє все сам — і тоді журнал має вихід у фон і повернення (або перезапуск) з часом і сторінкою.
function pdfSaveRun() {
    const job = pdfSave.job;
    if (pdfSave.running || !job || job.state !== 'running' || !pdfSave.src) return pdfSave.running;
    const cancel = { stopped: false };
    pdfSave.cancel = cancel;
    pdfSave.running = (async () => {
        let opened = null;
        if (pdfSave.ending) await pdfSave.ending.catch(() => {});   // скасована справа дочитує свою сторінку: рушій один
        if (cancel.stopped) return;
        pdfSaveWakeLock(true);
        try {
            opened = await pdfSaveOpenDoc(pdfSave.src);
            const doc = opened.doc;
            if (doc.numPages !== job.total) job.total = doc.numPages;
            while (job.next <= job.total) {
                if (cancel.stopped) return;
                const n = job.next;
                pdfSaveShow();
                try { await pdfSaveWordsOf(job, doc, n, cancel); }
                catch (e) { if (!job.missed.includes(n)) job.missed.push(n); pdfSaveLog('pageFailed', { n }); }
                if (cancel.stopped) return;
                job.next = n + 1; job.seen = Date.now();
                pdfSaveRemember(job); pdfSaveShow();
            }
            pdfSave.building = true; pdfSaveShow();
            const pageWords = [];
            for (let n = 1; n <= job.total; n++) {
                if (cancel.stopped) return;
                pageWords.push(job.missed.includes(n) ? null : await pdfSaveWordsOf(job, doc, n, cancel).catch(() => null));
            }
            const bytes = new Uint8Array(await pdfSave.src.arrayBuffer());
            const out = await pdfSaveBuild(bytes, pageWords);
            if (cancel.stopped) return;
            const file = new File([out], job.name, { type: 'application/pdf' });
            pdfSave.file = file; job.state = 'done'; job.size = file.size;
            try { await pdfSavePutFile('out', file); await pdfSaveDropFile('src'); } catch (e) { pdfOcrTrace('save: file not stored: ' + (e && e.message || e)); }
            pdfSave.src = null;
            pdfSaveLog('done', { size: file.size });
            pdfOcrTrace('save: ' + bytes.length + ' → ' + file.size + ' bytes, missed ' + (job.missed.join(',') || 'none'));
        } catch (e) {
            if (cancel.stopped) return;
            pdfOcrTrace('save failed: ' + (e && e.message || e));
            job.state = 'failed'; job.reason = e && e.code === 'encrypted' ? 'encrypted' : 'failed';
            pdfSave.src = null;
            pdfSaveDropFile('src').catch(() => {});
            pdfSaveLog(job.reason);
        } finally {
            pdfSave.building = false;
            if (pdfSave.cancel === cancel) { pdfSave.running = null; pdfSave.cancel = null; }
            if (opened) opened.task.destroy().catch(() => {});
            pdfSaveWakeLock(false);
            pdfOcrReleaseEngine();
            if (pdfOcr.lacking.size) pdfOcrKick();
            pdfSaveShow();
        }
    })();
    return pdfSave.running;
}
// Кнопка в меню: нова справа для відкритого скану, або вікно справи, що вже йде (чи готова) — тієї самої чи іншої книжки.
async function pdfSaveWithText() {
    const doc = state.pdfDoc;
    if (!doc || state.format !== 'pdf') return;
    pdfOcrFor(doc);
    await pdfOcr.ready;
    if (state.pdfDoc !== doc) return;
    const old = pdfSave.job;
    if (old && (old.state === 'running' || (old.state === 'done' && old.book === pdfOcr.book))) { pdfSaveOpen(); return; }
    const src = pdfSave.opened && pdfSave.opened.doc === doc ? pdfSave.opened.file : new Blob([await doc.getData()], { type: 'application/pdf' });
    if (state.pdfDoc !== doc || (pdfSave.job && pdfSave.job.state === 'running')) return;
    pdfSave.job = null; pdfSave.file = null; pdfSave.cancelled = false;
    try { await pdfSaveForget(); } catch (e) { /* no storage: the job runs in memory only */ }
    const job = { id: 'current', book: pdfOcr.book, title: String(state.bookFileName || '').slice(0, 160), name: pdfSaveName(), total: doc.numPages, next: 1,
        missed: [], state: 'running', reason: '', log: [], seen: Date.now(), size: 0 };
    pdfSave.job = job; pdfSave.src = src;
    pdfSaveLog('start', { total: job.total });
    pdfSaveOpen();
    try { await pdfSavePutFile('src', src); }
    catch (e) { pdfOcrTrace('save: original not stored, no resume after a restart: ' + (e && e.message || e)); }
    pdfSaveRun();
}
// «Скасувати»: справа зупиняється, оригінал і журнал з пристрою зникають; уже розпізнані сторінки лишаються (reader-pdf-ocr).
async function pdfSaveStop() {
    const job = pdfSave.job;
    if (!job || job.state !== 'running') return;
    pdfSaveLog('cancelled');
    if (pdfSave.cancel) pdfSave.cancel.stopped = true;
    pdfSave.lastLog = job.log.slice();
    pdfSave.job = null; pdfSave.src = null; pdfSave.file = null; pdfSave.cancelled = true;
    // справа стоїть одразу; сторінку, яку рушій уже читає, вона дочитує сама (нова справа чекає на неї, pdfSave.ending)
    if (pdfSave.running) pdfSave.ending = pdfSave.running.finally(() => { if (pdfSave.ending === ending) pdfSave.ending = null; });
    const ending = pdfSave.ending;
    pdfSave.running = null; pdfSave.cancel = null;
    pdfSaveShow();
    try { await pdfSaveForget(); } catch (e) { /* nothing stored */ }
}
// «Прибрати» готову (чи невдалу) справу: готова копія з пристрою зникає.
async function pdfSaveClear() {
    if (!pdfSave.job || pdfSave.job.state === 'running') return;
    pdfSave.job = null; pdfSave.file = null; pdfSave.src = null; pdfSave.cancelled = false; pdfSave.lastLog = null;
    try { await pdfSaveForget(); } catch (e) { /* nothing stored */ }
    const d = document.getElementById('pdf-save-dialog'); if (d && d.open) d.close();
    pdfSaveShow();
}
// Застосунок відкрили знову: незавершена справа продовжується сама, готова чекає на «Зберегти файл».
async function pdfSaveResume() {
    if (pdfSave.job) return;
    let job = null;
    try { job = await pdfSaveGet('job', 'current'); } catch (e) { return; }
    if (!job || pdfSave.job) return;
    job.log = job.log || []; job.missed = job.missed || [];
    pdfSave.job = job;
    if (job.state === 'done') {
        try { pdfSave.file = await pdfSaveGet('files', 'out'); } catch (e) { pdfSave.file = null; }
        if (!pdfSave.file) { pdfSave.job = null; pdfSaveForget().catch(() => {}); }
        else if (!(pdfSave.file instanceof File)) pdfSave.file = new File([pdfSave.file], job.name, { type: 'application/pdf' });
        pdfSaveShow(); return;
    }
    if (job.state !== 'running') { pdfSaveShow(); return; }
    try { pdfSave.src = await pdfSaveGet('files', 'src'); } catch (e) { pdfSave.src = null; }
    if (!pdfSave.src) { job.state = 'failed'; job.reason = 'failed'; pdfSaveLog('failed'); return; }
    pdfSaveLog('restart', { n: job.next, last: job.seen });
    pdfSaveRun();
}

// ---------- вікно й значок ----------
const pdfSaveFill = (key, values) => Object.entries(values).reduce((s, [k, v]) => s.split('{' + k + '}').join(String(v)), t(key));
const pdfSaveSizeText = bytes => typeof storageSize === 'function' ? storageSize(bytes) : Math.round(bytes / 1024) + ' KB';
function pdfSaveTime(at) {
    const d = new Date(at), lang = state.uiLang || 'uk';
    let time;
    try { time = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }); } catch (e) { time = d.toTimeString().slice(0, 5); }
    if (d.toDateString() === new Date().toDateString()) return time;
    try { return d.toLocaleDateString(lang, { day: 'numeric', month: 'short' }) + ' ' + time; } catch (e) { return time; }
}
function pdfSaveLogText(r) {
    switch (r.e) {
        case 'start': return pdfSaveFill('pdfSaveLogStart', { total: r.total });
        case 'hidden': return pdfSaveFill('pdfSaveLogHidden', { n: r.n });
        case 'visible': return pdfSaveFill('pdfSaveLogVisible', { n: r.n });
        case 'restart': return pdfSaveFill('pdfSaveLogRestart', { time: pdfSaveTime(r.last || r.at), n: r.n });
        case 'pageFailed': return pdfSaveFill('pdfSaveLogPageFailed', { n: r.n });
        case 'done': return pdfSaveFill('pdfSaveLogDone', { size: pdfSaveSizeText(r.size || 0) });
        case 'cancelled': return t('pdfSaveLogCancelled');
        case 'saved': return t('pdfSaveSaved');
        case 'encrypted': return t('pdfSaveEncrypted');
        default: return t('pdfSaveFailed');
    }
}
function pdfSaveDialog() {
    let d = document.getElementById('pdf-save-dialog');
    if (d) return d;
    d = document.createElement('dialog'); d.id = 'pdf-save-dialog';
    d.innerHTML = '<div class="gm-head"><h2 class="gm-title" id="pdf-save-title"></h2><button type="button" class="gm-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div>'
        + '<div class="gm-body"><p class="ps-other"></p><p class="ps-note"></p><progress class="ps-bar" max="1" value="0"></progress><p class="ps-status" role="status" aria-live="polite"></p>'
        + '<p class="ps-missed"></p><div class="ps-acts"><button type="button" class="btn-primary ps-save" hidden></button><button type="button" class="btn-ghost ps-share" hidden></button>'
        + '<button type="button" class="btn-ghost ps-clear" hidden></button><button type="button" class="btn-ghost ps-cancel"></button></div>'
        + '<h3 class="ps-log-title"></h3><ol class="ps-log"></ol></div>';
    d.setAttribute('aria-labelledby', 'pdf-save-title');
    document.body.append(d);
    // закрити вікно — не зупинити справу: вона йде далі, а значок унизу показує, скільки зроблено
    d.querySelector('.gm-close').addEventListener('click', () => d.close());
    d.querySelector('.ps-cancel').addEventListener('click', () => { if (pdfSave.job && pdfSave.job.state === 'running') pdfSaveStop(); else d.close(); });
    d.querySelector('.ps-clear').addEventListener('click', () => pdfSaveClear());
    d.querySelector('.ps-save').addEventListener('click', async () => {
        if (!pdfSave.file) return;
        try { await pdfSaveToDevice(pdfSave.file); pdfSaveLog('saved'); pdfSaveStatusText = t('pdfSaveSaved'); } catch (e) { pdfSaveStatusText = t('pdfSaveFailed'); }
        pdfSaveShow();
    });
    d.querySelector('.ps-share').addEventListener('click', async () => {
        if (!pdfSave.file) return;
        try { await navigator.share({ files: [pdfSave.file], title: pdfSave.file.name }); } catch (e) { /* closed by the person */ }
    });
    d.addEventListener('close', () => { pdfSaveStatusText = ''; });
    return d;
}
let pdfSaveStatusText = '';   // «Збережено.» після кнопки — поверх «Готово: …», доки вікно відкрите
function pdfSaveOpen() {
    const d = pdfSaveDialog();
    pdfSaveStatusText = '';
    pdfSaveShow();
    if (!d.open) d.showModal();
}
function pdfSaveShow() {
    pdfSaveChip();
    const d = document.getElementById('pdf-save-dialog');
    if (!d) return;
    const job = pdfSave.job, q = sel => d.querySelector(sel);
    q('.gm-title').textContent = t('mPdfSaveText');
    q('.gm-close').setAttribute('aria-label', t('tClose'));
    q('.ps-note').textContent = t('pdfSaveNote');
    q('.ps-save').textContent = t('pdfSaveFile');
    q('.ps-share').textContent = t('pdfSaveShare');
    q('.ps-clear').textContent = t('pdfSaveClear');
    q('.ps-log-title').textContent = t('pdfSaveLogTitle');
    const running = !!job && job.state === 'running', done = !!job && job.state === 'done';
    q('.ps-cancel').textContent = running ? t('cancel') : t('tClose');
    // відкрито з іншої книжки, поки зберігається ця
    let ocrBook = '';
    try { ocrBook = pdfOcrCurrent(state.pdfDoc) ? pdfOcr.book : ''; } catch (e) { ocrBook = ''; }
    q('.ps-other').textContent = running && ocrBook && ocrBook !== job.book ? pdfSaveFill('pdfSaveBusyOther', { title: job.title }) : '';
    const bar = q('.ps-bar');
    bar.max = job ? Math.max(1, job.total) : 1;
    bar.value = job ? (done ? job.total : Math.min(job.total, job.next - 1)) : 0;
    let status = '';
    if (!job) status = pdfSave.cancelled ? t('pdfSaveCancelled') : '';
    else if (running) status = pdfSave.building ? t('pdfSaveBuilding') : pdfSaveFill('pdfSaveProgress', { n: Math.min(job.next, job.total), total: job.total });
    else if (done) status = pdfSaveStatusText || pdfSaveFill('pdfSaveReady', { name: job.name, size: pdfSaveSizeText(job.size || (pdfSave.file && pdfSave.file.size) || 0) });
    else status = t(job.reason === 'encrypted' ? 'pdfSaveEncrypted' : 'pdfSaveFailed');
    if (q('.ps-status').textContent !== status) q('.ps-status').textContent = status;
    q('.ps-missed').textContent = job && job.missed.length && !running ? pdfSaveFill('pdfSaveMissed', { pages: job.missed.join(', ') }) : '';
    q('.ps-save').hidden = !(done && pdfSave.file);
    q('.ps-share').hidden = !(done && pdfSave.file && navigator.canShare && navigator.canShare({ files: [pdfSave.file] }));
    q('.ps-clear').hidden = !job || running;
    const log = job ? job.log : (pdfSave.lastLog || []);
    const items = log.slice().reverse().map(r => { const li = document.createElement('li'); li.dataset.e = r.e; li.textContent = pdfSaveTime(r.at) + ' · ' + pdfSaveLogText(r); return li; });
    q('.ps-log').replaceChildren(...items);
    q('.ps-log-title').hidden = !items.length;
}
// Значок унизу екрана — у будь-якому розділі застосунку, поки справа йде або готова копія чекає; дотик відкриває вікно.
function pdfSaveChip() {
    let chip = document.getElementById('pdf-save-chip');
    const job = pdfSave.job;
    if (!job) { if (chip) chip.hidden = true; return; }
    if (!chip) {
        chip = document.createElement('button'); chip.type = 'button'; chip.id = 'pdf-save-chip';
        chip.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#i-scan"/></svg><span></span>';
        chip.addEventListener('click', () => pdfSaveOpen());
        document.body.append(chip);
    }
    const text = job.state === 'running' ? pdfSaveFill('pdfSaveChip', { n: Math.min(job.next, job.total), total: job.total })
        : t(job.state === 'done' ? 'pdfSaveChipDone' : 'pdfSaveChipFailed');
    chip.hidden = false;
    chip.classList.toggle('busy', job.state === 'running');
    chip.classList.toggle('failed', job.state === 'failed');
    if (chip.lastChild.textContent !== text) chip.lastChild.textContent = text;
}
async function pdfSaveToDevice(file) {
    if (typeof scanSaveFile === 'function') return scanSaveFile(file);
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function pdfSaveWakeLock(on) {
    try {
        if (on && navigator.wakeLock && !pdfSave.wake && !document.hidden) pdfSave.wake = await navigator.wakeLock.request('screen');
        if (!on && pdfSave.wake) { const w = pdfSave.wake; pdfSave.wake = null; await w.release(); }
    } catch (e) { pdfSave.wake = null; }
}
// Вихід у фон і повернення — у журнал (з номером сторінки, щоб було видно, чи справа йшла, поки застосунок був схований).
document.addEventListener('visibilitychange', () => {
    const job = pdfSave.job;
    if (!job || job.state !== 'running') return;
    if (document.hidden) { pdfSaveLog('hidden', { n: job.next }); pdfSave.wake = null; return; }
    pdfSaveLog('visible', { n: job.next });
    if (pdfSave.running) pdfSaveWakeLock(true); else pdfSaveRun();
});
// Книжку відкрили: її файл — оригінал для справи (без зайвої копії в пам'яті, як дав би doc.getData()).
onBookOpened(file => { pdfSave.opened = state.format === 'pdf' && state.pdfDoc ? { file, doc: state.pdfDoc } : null; });
// мова меню змінилася — значок і вікно новою мовою
onI18nApplied(pdfSaveShow);
if (document.readyState === 'complete') setTimeout(pdfSaveResume, 1500);
else addEventListener('load', () => setTimeout(pdfSaveResume, 1500), { once: true });

document.getElementById('btn-pdf-save-text')?.addEventListener('click', () => {
    if (typeof closeFullMenu === 'function') closeFullMenu();
    pdfSaveWithText();
});
function pdfSaveReport() {
    const job = pdfSave.job;
    return job ? { state: job.state, next: job.next, total: job.total, missed: job.missed, running: !!pdfSave.running, log: job.log.slice(-12).map(r => [new Date(r.at).toISOString().slice(11, 19), r.e, r.n || '']) } : null;
}
window.__pdfOcrSave = { run: pdfSaveWithText, build: pdfSaveBuild, content: pdfSaveContent, state: pdfSave, stop: pdfSaveStop, clear: pdfSaveClear, resume: pdfSaveResume, report: pdfSaveReport };
