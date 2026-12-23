// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== ПАМ'ЯТЬ НА ПРИСТРОЇ (owner, 2026-12-08: Chrome on the tablet showed 7.7 GB for the site) ==========
// «Налаштування → Застосунок → Пам'ять на пристрої» opens <dialog id="storage-dialog">: how much the site takes in all
// (navigator.storage.estimate) and how much each part of it takes, measured here:
//   books       IndexedDB reader-books (the shelf: books and scans, js/book-shelf.js)
//   audio       IndexedDB reader-book-audio (imported tracks and narrations, js/book-audio.js, js/book-speech.js)
//   pages       IndexedDB reader-page-translations (translated PDF pages kept on the device, js/page-translate.js), per book
//   ocr         IndexedDB reader-pdf-ocr (the text recognised on scanned PDF pages without a text layer, js/pdf-ocr.js)
//               and reader-pdf-save (a «Зберегти PDF з текстом» job: the original while it runs, the copy until removed, js/pdf-ocr-save.js)
//   notes       IndexedDB reader-translations, reader-words, reader-ink, reader-text-ink, reader-books-folder (the reader's own work)
//   deviceAi    Cache Storage reader-device-llm (the on-device AI model, js/device-llm.js)
//   offlineTr   Cache Storage reader-offline-translation (offline translation packages, js/offline-translate.js)
//   listen      Cache Storage reader-listen-review (the one audio file of «Повторення в навушниках», js/game-listen.js)
//   app         Cache Storage ai-reader-shell-* (the offline copy of the app itself; sw.js keeps only the current one)
//   cache       everything else in Cache Storage (scanner OCR models, a shared file, caches of older versions) + OPFS
//   other       what the browser counts and the parts above do not explain
// «Очистити кеш» deletes only the «cache» part: never a book, a translation, a note, reading progress (localStorage),
// the app's own offline copy (sw.js owns it) or a download the reader chose (AI model, offline translation, audio) —
// those have their own «Видалити» with a second tap to confirm.
// Audio of one book may sit under several copies of that book (a copied PDF gets a new lastModified and so a new book key,
// js/navigation.js bookKeyFor): «Прибрати копії» keeps one copy per book and deletes the same tracks / the same voice of
// the other copies (storageAudioDuplicates). Nothing here makes a network request. window.__storage is the test hook.

(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        mStorage: L('Пам\'ять на пристрої', 'Storage on this device', 'Stockage sur l’appareil', 'Память на устройстве', '设备存储', '기기 저장공간',
            'डिवाइस पर स्टोरेज', 'Stóras ar an ngléas', 'Almacenamiento en el dispositivo', 'التخزين على الجهاز'),
        mStorageDesc: L('Що і скільки місця займає, очистити кеш', 'What takes space and how much; clear the cache', 'Ce qui prend de la place ; vider le cache',
            'Что и сколько места занимает, очистить кэш', '查看占用空间并清除缓存', '무엇이 공간을 차지하는지 보고 캐시 지우기', 'क्या कितनी जगह लेता है; कैश साफ़ करें',
            'Cad a thógann spás; glan an taisce', 'Qué ocupa espacio y cuánto; vaciar la caché', 'ما الذي يشغل المساحة وكم؛ مسح ذاكرة التخزين المؤقت'),
        stTotal: L('Усього займає: {used}', 'Takes in all: {used}', 'Total utilisé : {used}', 'Всего занимает: {used}', '共占用：{used}', '전체 사용량: {used}',
            'कुल उपयोग: {used}', 'Iomlán in úsáid: {used}', 'Ocupa en total: {used}', 'المساحة المستخدمة إجمالًا: {used}'),
        stMeasuring: L('Рахуємо…', 'Measuring…', 'Calcul…', 'Считаем…', '正在计算…', '계산 중…', 'गिनती हो रही है…', 'Á thomhas…', 'Calculando…', 'جارٍ الحساب…'),
        stBooks: L('Книжки й скани', 'Books and scans', 'Livres et scans', 'Книги и сканы', '书籍和扫描件', '책과 스캔', 'किताबें और स्कैन', 'Leabhair agus scananna', 'Libros y escaneos', 'الكتب والمسح الضوئي'),
        stAudio: L('Аудіо до книжок і озвучення', 'Book audio and narration', 'Audio des livres et narration', 'Аудио к книгам и озвучка', '书籍音频和朗读', '책 오디오와 낭독',
            'किताबों का ऑडियो और वाचन', 'Fuaim leabhar agus scéalaíocht', 'Audio de libros y narración', 'صوت الكتب والقراءة الصوتية'),
        stLocal: L('Налаштування, позначки й статистика слів: {used} із ~5 МБ', 'Settings, places and word statistics: {used} of ~5 MB', 'Réglages, repères et statistiques de mots : {used} sur ~5 Mo',
            'Настройки, отметки и статистика слов: {used} из ~5 МБ', '设置、阅读位置和词汇统计：{used} / 约 5 MB', '설정, 읽은 위치, 단어 통계: {used} / 약 5MB', 'सेटिंग्स, स्थान और शब्द आँकड़े: {used} / ~5 MB',
            'Socruithe, áiteanna agus staitisticí focal: {used} as ~5 MB', 'Ajustes, posiciones y estadísticas de palabras: {used} de ~5 MB', 'الإعدادات والمواضع وإحصاءات الكلمات: {used} من ~5 م.ب'),
        stNotes: L('Ваші переклади й нотатки', 'Your translations and notes', 'Vos traductions et notes', 'Ваши переводы и заметки', '你的翻译和笔记', '내 번역과 메모',
            'आपके अनुवाद और नोट्स', 'D’aistriúcháin agus nótaí', 'Tus traducciones y notas', 'ترجماتك وملاحظاتك'),
        stDeviceAi: L('AI на пристрої (модель)', 'On-device AI (model)', 'IA sur l’appareil (modèle)', 'AI на устройстве (модель)', '设备端 AI（模型）', '기기 내 AI (모델)',
            'डिवाइस पर AI (मॉडल)', 'AI ar an ngléas (samhail)', 'IA en el dispositivo (modelo)', 'الذكاء الاصطناعي على الجهاز (النموذج)'),
        stPages: L('Перекладені сторінки книжок', 'Translated book pages', 'Pages de livres traduites', 'Переведённые страницы книг', '已翻译的书页',
            '번역된 책 페이지', 'किताबों के अनुवादित पृष्ठ', 'Leathanaigh leabhar aistrithe', 'Páginas de libros traducidas', 'صفحات الكتب المترجمة'),
        stPagesBook: L('{title}: {pages} стор.', '{title}: {pages} pages', '{title} : {pages} pages', '{title}: {pages} стр.', '{title}：{pages} 页', '{title}: {pages}쪽',
            '{title}: {pages} पृष्ठ', '{title}: {pages} leathanach', '{title}: {pages} págs.', '{title}: {pages} صفحة'),
        stOcr: L('Розпізнаний текст сканованих книжок', 'Text recognised in scanned books', 'Texte reconnu dans les livres scannés',
            'Распознанный текст сканированных книг', '扫描书籍中识别出的文字', '스캔한 책에서 인식한 텍스트', 'स्कैन की गई किताबों में पहचाना गया पाठ',
            'Téacs aitheanta i leabhair scanta', 'Texto reconocido en libros escaneados', 'النص المتعرَّف عليه في الكتب الممسوحة ضوئيًا'),
        stOfflineTr: L('Переклад без інтернету', 'Offline translation', 'Traduction hors ligne', 'Перевод без интернета', '离线翻译', '오프라인 번역',
            'बिना इंटरनेट अनुवाद', 'Aistriúchán as líne', 'Traducción sin conexión', 'الترجمة دون إنترنت'),
        stApp: L('Сам застосунок (для роботи без інтернету)', 'The app itself (to work offline)', 'L’application (pour fonctionner hors ligne)',
            'Само приложение (для работы без интернета)', '应用本身（离线使用）', '앱 자체 (오프라인 사용)', 'ऐप खुद (बिना इंटरनेट काम के लिए)', 'An aip féin (le hoibriú as líne)',
            'La propia aplicación (para usarla sin conexión)', 'التطبيق نفسه (للعمل دون إنترنت)'),
        stCache: L('Кеш', 'Cache', 'Cache', 'Кэш', '缓存', '캐시', 'कैश', 'Taisce', 'Caché', 'ذاكرة التخزين المؤقت'),
        stOther: L('Інше (рахує браузер)', 'Other (counted by the browser)', 'Autre (compté par le navigateur)', 'Другое (считает браузер)', '其他（浏览器统计）',
            '기타 (브라우저 집계)', 'अन्य (ब्राउज़र गिनता है)', 'Eile (comhairthe ag an mbrabhsálaí)', 'Otros (los cuenta el navegador)', 'أخرى (يحسبها المتصفح)'),
        stDupes: L('З них копії тих самих записів: {size}', 'Of that, copies of the same recordings: {size}', 'Dont copies des mêmes enregistrements : {size}',
            'Из них копии тех же записей: {size}', '其中相同录音的副本：{size}', '그중 같은 녹음의 사본: {size}', 'इनमें उन्हीं रिकॉर्डिंग की प्रतियाँ: {size}',
            'Díobh sin, cóipeanna de na taifeadtaí céanna: {size}', 'De ello, copias de las mismas grabaciones: {size}', 'منها نسخ مكررة من التسجيلات نفسها: {size}'),
        stClearCache: L('Очистити кеш', 'Clear the cache', 'Vider le cache', 'Очистить кэш', '清除缓存', '캐시 지우기', 'कैश साफ़ करें', 'Glan an taisce', 'Vaciar la caché', 'مسح ذاكرة التخزين المؤقت'),
        stClearHint: L('Книжки, переклади, нотатки й місце в книжках залишаться.', 'Books, translations, notes and reading places stay.',
            'Les livres, traductions, notes et positions de lecture restent.', 'Книги, переводы, заметки и место в книгах останутся.', '书籍、翻译、笔记和阅读位置都会保留。',
            '책, 번역, 메모, 읽던 위치는 그대로 남습니다.', 'किताबें, अनुवाद, नोट्स और पढ़ने की जगह बनी रहेंगी।', 'Fanfaidh leabhair, aistriúcháin, nótaí agus áiteanna léitheoireachta.',
            'Los libros, traducciones, notas y el punto de lectura se conservan.', 'تبقى الكتب والترجمات والملاحظات وأماكن القراءة.'),
        stCleared: L('Звільнено {size}.', 'Freed {size}.', '{size} libérés.', 'Освобождено {size}.', '已释放 {size}。', '{size} 확보했습니다.', '{size} खाली हुआ।',
            'Saoradh {size}.', 'Se liberaron {size}.', 'تم تحرير {size}.'),
        stRemove: L('Видалити', 'Delete', 'Supprimer', 'Удалить', '删除', '삭제', 'हटाएँ', 'Scrios', 'Eliminar', 'حذف'),
        stRemoveSure: L('Точно видалити?', 'Really delete?', 'Vraiment supprimer ?', 'Точно удалить?', '确定删除？', '정말 삭제할까요?', 'सच में हटाएँ?', 'Scrios i ndáiríre?',
            '¿Eliminar de verdad?', 'هل تريد الحذف فعلًا؟'),
        stDupesRemove: L('Прибрати копії', 'Remove the copies', 'Supprimer les copies', 'Убрать копии', '删除副本', '사본 삭제', 'प्रतियाँ हटाएँ', 'Bain na cóipeanna',
            'Quitar las copias', 'إزالة النسخ المكررة'),
        stAppHint: L('Цю частину застосунок тримає сам, щоб відкриватися без інтернету й встановлюватися на екран.',
            'The app keeps this part itself so it opens without internet and can be installed on the home screen.',
            'L’application garde cette partie pour s’ouvrir sans internet et s’installer sur l’écran d’accueil.',
            'Эту часть приложение держит само, чтобы открываться без интернета и устанавливаться на экран.', '应用自己保留这部分，以便离线打开并安装到主屏幕。',
            '인터넷 없이 열리고 홈 화면에 설치되도록 앱이 이 부분을 직접 보관합니다.', 'यह हिस्सा ऐप खुद रखता है ताकि बिना इंटरनेट खुले और होम स्क्रीन पर लगे।',
            'Coinníonn an aip an chuid seo ionas go n-osclóidh sí gan idirlíon agus gur féidir í a shuiteáil ar an scáileán baile.',
            'La aplicación guarda esta parte para abrirse sin internet e instalarse en la pantalla de inicio.',
            'يحتفظ التطبيق بهذا الجزء ليفتح دون إنترنت ويمكن تثبيته على الشاشة الرئيسية.'),
        stNoEstimate: L('Цей браузер не каже, скільки місця займає сайт.', 'This browser does not say how much space the site takes.',
            'Ce navigateur n’indique pas la place utilisée par le site.', 'Этот браузер не сообщает, сколько места занимает сайт.', '此浏览器不提供网站占用的空间。',
            '이 브라우저는 사이트 사용량을 알려 주지 않습니다.', 'यह ब्राउज़र नहीं बताता कि साइट कितनी जगह लेती है।', 'Ní insíonn an brabhsálaí seo cé mhéad spáis atá in úsáid ag an suíomh.',
            'Este navegador no indica cuánto espacio ocupa el sitio.', 'لا يذكر هذا المتصفح مقدار المساحة التي يشغلها الموقع.'),
    });
})();

const STORAGE_KNOWN_IDB = { 'reader-books': 'books', 'reader-page-translations': 'pages', 'reader-pdf-ocr': 'ocr', 'reader-pdf-save': 'ocr', 'reader-book-audio': 'audio', 'reader-translations': 'notes', 'reader-words': 'notes', 'reader-ink': 'notes',
    'reader-text-ink': 'notes', 'reader-books-folder': 'notes' };
const STORAGE_KEPT_CACHES = { 'reader-device-llm': 'deviceAi', 'reader-offline-translation': 'offlineTr', 'reader-listen-review': 'listen' };
const STORAGE_GROUPS = ['books', 'audio', 'pages', 'ocr', 'notes', 'deviceAi', 'offlineTr', 'listen', 'app', 'cache', 'other'];
const STORAGE_TITLES = { books: 'stBooks', audio: 'stAudio', pages: 'stPages', ocr: 'stOcr', notes: 'stNotes', deviceAi: 'stDeviceAi', offlineTr: 'stOfflineTr', listen: 'stListen', app: 'stApp', cache: 'stCache', other: 'stOther' };
const storageCacheGroup = name => STORAGE_KEPT_CACHES[name] || (name.startsWith('ai-reader-shell-') ? 'app' : 'cache');

// Bytes a stored value takes, roughly: Blobs and buffers by their size, text by its length, objects by their parts.
function storageBytes(value, depth = 0) {
    if (value == null) return 0;
    if (typeof Blob !== 'undefined' && value instanceof Blob) return value.size;
    if (value instanceof ArrayBuffer) return value.byteLength;
    if (ArrayBuffer.isView(value)) return value.byteLength;
    if (typeof value === 'string') return value.length;
    if (typeof value !== 'object') return 8;
    if (depth > 6) return 0;
    let n = 0;
    if (Array.isArray(value)) { for (const v of value) n += storageBytes(v, depth + 1); return n + value.length; }
    for (const k in value) n += k.length + storageBytes(value[k], depth + 1);
    return n;
}
function storageSize(bytes) {
    const lang = state.uiLang || 'uk', uk = /^(uk|ru)$/.test(lang);
    const units = uk ? ['Б', 'КБ', 'МБ', 'ГБ'] : ['B', 'KB', 'MB', 'GB'];
    let v = Math.max(0, bytes || 0), i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    const num = (i >= 2 ? v.toFixed(v < 10 ? 1 : 0) : Math.round(v).toString());
    return (uk || lang === 'fr' ? num.replace('.', ',') : num) + ' ' + units[i];
}

const storageIdbReq = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
// Opens only a database that exists: indexedDB.open(name) of a missing one would create an empty version 1, and the
// module that owns the name would then never get its upgrade (its stores would be missing).
async function storageIdbNames() {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return null;
    try { return (await indexedDB.databases()).map(d => d.name).filter(Boolean); } catch (e) { return null; }
}
async function storageIdbOpen(name) {
    const db = await storageIdbReq(indexedDB.open(name));
    db.onversionchange = () => db.close();   // the owning module may upgrade it while we measure
    return db;
}
// Walks every record of every store of one database with a cursor (one record in memory at a time).
async function storageIdbWalk(name, onRecord) {
    const db = await storageIdbOpen(name);
    try {
        for (const storeName of db.objectStoreNames) {
            await new Promise((resolve, reject) => {
                const req = db.transaction(storeName, 'readonly').objectStore(storeName).openCursor();
                req.onsuccess = () => { const cur = req.result; if (!cur) { resolve(); return; } onRecord(storeName, cur.value, cur.primaryKey); cur.continue(); };
                req.onerror = () => reject(req.error);
            });
        }
    } finally { db.close(); }
}
async function storageCacheSize(name) {
    let bytes = 0;
    const cache = await caches.open(name);
    for (const req of await cache.keys()) {
        const res = await cache.match(req);
        if (!res) continue;
        const len = Number(res.headers.get('content-length'));
        bytes += req.url.length + (len > 0 ? len : (await res.blob()).size);
    }
    return bytes;
}
async function storageOpfsSize() {
    if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function') return 0;
    const walk = async dir => {
        let n = 0;
        for await (const [, handle] of dir.entries()) {
            if (handle.kind === 'file') { try { n += (await handle.getFile()).size; } catch (e) { /* locked by a writer */ } }
            else n += await walk(handle);
        }
        return n;
    };
    try { return await walk(await navigator.storage.getDirectory()); } catch (e) { return 0; }
}

// The same audio stored under several copies of one book. Book keys end with the file's lastModified; a «copy» is another
// key with the same name and size. Per book the copy with the most audio is kept (then the newest); from the other copies
// only what the kept one also has is deleted (the same track id, the same narration voice), so nothing playable is lost.
const storageLooseKey = key => String(key).replace(/_\d+$/, '');
function storageAudioDuplicates(rows) {
    // rows: [{ store: 'blobs'|'tracks'|'speech', id, bookKey, part, bytes }], part = what the record is within its book
    const books = new Map();
    for (const r of rows) {
        if (!r.bookKey) continue;
        const loose = storageLooseKey(r.bookKey);
        if (!books.has(loose)) books.set(loose, new Map());
        const copies = books.get(loose);
        if (!copies.has(r.bookKey)) copies.set(r.bookKey, { bytes: 0, parts: new Set(), rows: [] });
        const copy = copies.get(r.bookKey);
        copy.bytes += r.bytes; copy.parts.add(r.store + ':' + r.part); copy.rows.push(r);
    }
    const drop = [];
    let bytes = 0;
    for (const copies of books.values()) {
        if (copies.size < 2) continue;
        const stamp = key => Number((String(key).match(/_(\d+)$/) || [])[1] || 0);
        const [keepKey] = [...copies.entries()].sort((a, b) => b[1].bytes - a[1].bytes || stamp(b[0]) - stamp(a[0]))[0];
        const kept = copies.get(keepKey).parts;
        for (const [key, copy] of copies) {
            if (key === keepKey) continue;
            for (const r of copy.rows) if (kept.has(r.store + ':' + r.part)) { drop.push(r); bytes += r.bytes; }
        }
    }
    return { rows: drop, bytes };
}
function storageAudioRow(store, value, key) {
    const id = String(value && value.id != null ? value.id : key), bookKey = value && value.bookKey;
    const part = store === 'speech' ? String(value.voice || '') : id.slice(String(bookKey).length);
    return { store, id: value && value.id != null ? value.id : key, bookKey, part, bytes: storageBytes(value) };
}

let storageLast = null;   // the last measurement, for the buttons and the tests
async function storageMeasure() {
    const groups = Object.fromEntries(STORAGE_GROUPS.map(g => [g, 0]));
    const out = { usage: null, quota: null, details: null, groups, caches: {}, idb: {}, opfs: 0, audioDupes: { rows: [], bytes: 0 }, pageBooks: [] };
    try {
        const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
        if (est) { out.usage = est.usage; out.quota = est.quota; out.details = est.usageDetails || null; }
    } catch (e) { /* unknown */ }
    if (typeof caches === 'object') {
        for (const name of await caches.keys().catch(() => [])) {
            const bytes = await storageCacheSize(name).catch(() => 0);
            out.caches[name] = bytes; groups[storageCacheGroup(name)] += bytes;
        }
    }
    const names = await storageIdbNames();
    for (const name of names || []) {
        const audio = name === 'reader-book-audio', rows = [];
        let bytes = 0;
        try {
            await storageIdbWalk(name, (store, value, key) => {
                const n = storageBytes(value) + storageBytes(key); bytes += n;
                if (audio) rows.push(storageAudioRow(store, value, key));
            });
        } catch (e) { continue; }
        out.idb[name] = bytes;
        groups[STORAGE_KNOWN_IDB[name] || 'other'] += bytes;
        if (audio) {
            // a track's description ('tracks') and its Blob ('blobs') share one id: they go together
            const byId = new Map();
            for (const r of rows) {
                if (r.store === 'speech') { byId.set('s:' + r.id, r); continue; }
                const k = 't:' + r.id, prev = byId.get(k);
                byId.set(k, prev ? Object.assign({}, prev, { bytes: prev.bytes + r.bytes, store: 'track', both: true }) : Object.assign({}, r, { store: 'track' }));
            }
            out.audioDupes = storageAudioDuplicates([...byId.values()]);
        }
    }
    out.pageBooks = typeof ptcBooks === 'function' && out.idb['reader-page-translations'] ? await ptcBooks().catch(() => []) : [];
    out.opfs = await storageOpfsSize();
    groups.cache += out.opfs;
    const measured = STORAGE_GROUPS.reduce((n, g) => n + groups[g], 0);
    if (out.usage != null) groups.other += Math.max(0, out.usage - measured);
    storageLast = out;
    return out;
}

// «Очистити кеш»: the «cache» group only (see the head of this file).
async function storageClearCache() {
    let freed = 0;
    if (typeof caches === 'object') {
        for (const name of await caches.keys().catch(() => [])) {
            if (storageCacheGroup(name) !== 'cache') continue;
            const size = storageLast && storageLast.caches[name] || 0;
            if (await caches.delete(name).catch(() => false)) freed += size;
        }
    }
    // OPFS: the downloads folder of js/publication-files.js may back a book open right now; it is emptied at the next start.
    // Anything else there is not ours to keep.
    try {
        const root = navigator.storage && navigator.storage.getDirectory ? await navigator.storage.getDirectory() : null;
        if (root) for await (const [name] of root.entries()) if (name !== 'publication-downloads') await root.removeEntry(name, { recursive: true }).catch(() => {});
    } catch (e) { /* no OPFS */ }
    return freed;
}
async function storageRemoveAudioDupes() {
    const drop = (storageLast && storageLast.audioDupes.rows) || [];
    if (!drop.length) return 0;
    const db = await storageIdbOpen('reader-book-audio');
    try {
        const stores = [...db.objectStoreNames].filter(s => ['speech', 'tracks', 'blobs'].includes(s));
        const tx = db.transaction(stores, 'readwrite');
        for (const r of drop) {
            if (r.store === 'speech') { if (stores.includes('speech')) tx.objectStore('speech').delete(r.id); continue; }
            if (stores.includes('tracks')) tx.objectStore('tracks').delete(r.id);
            if (stores.includes('blobs')) tx.objectStore('blobs').delete(r.id);
        }
        await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error); });
    } finally { db.close(); }
    if (typeof bsRefresh === 'function') bsRefresh().catch(() => {});
    return storageLast.audioDupes.bytes;
}

// ---------- the dialog ------------------------------------------------------------------------------------------------------
function storageDialog() {
    const d = document.getElementById('storage-dialog');
    if (d.dataset.built) return d;
    d.dataset.built = '1';
    d.innerHTML = '<div class="gm-head"><h2 class="gm-title" id="storage-title"></h2><button type="button" class="gm-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div>'
        + '<div class="gm-body"><p class="st-total" role="status"></p><div class="st-bar" aria-hidden="true"></div><ul class="st-list"></ul>'
        + '<button type="button" class="btn-primary st-clear"></button><p class="st-hint"></p><p class="st-done" role="status"></p></div>';
    d.setAttribute('aria-labelledby', 'storage-title');
    d.querySelector('.gm-close').addEventListener('click', () => d.close());
    d.querySelector('.st-clear').addEventListener('click', async e => {
        const btn = e.currentTarget; btn.disabled = true;
        try { const freed = await storageClearCache(); storageRender(await storageMeasure(), t('stCleared').replace('{size}', storageSize(freed))); }
        finally { btn.disabled = false; }
    });
    return d;
}
const STORAGE_COLORS = { books: '#2f6fed', audio: '#e2640f', pages: '#0f766e', ocr: '#0369a1', notes: '#1e9450', deviceAi: '#7c5cfa', offlineTr: '#0e9488', listen: '#c2410c', app: '#5b6472', cache: '#d97f00', other: '#9aa0a6' };
// A delete that cannot be undone asks for a second tap on the same button (no browser confirm()).
function storageTwoTap(label, run) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-ghost st-del'; b.textContent = label;
    b.addEventListener('click', async () => {
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = t('stRemoveSure'); return; }
        b.disabled = true;
        try { const freed = await run(); storageRender(await storageMeasure(), t('stCleared').replace('{size}', storageSize(freed))); }
        catch (e) { b.disabled = false; }
    });
    return b;
}
function storageRender(m, done = '') {
    const d = storageDialog();
    d.querySelector('.gm-title').textContent = t('mStorage');
    d.querySelector('.gm-close').setAttribute('aria-label', t('tClose'));
    d.querySelector('.st-total').textContent = m ? (m.usage != null ? t('stTotal').replace('{used}', storageSize(m.usage)) : t('stNoEstimate')) : t('stMeasuring');
    // localStorage has its own small limit, apart from the rest (owner's tablet, 2026-12-20: full while plenty of space was left)
    let local = d.querySelector('.st-local');
    if (!local) { local = document.createElement('p'); local.className = 'st-local'; d.querySelector('.st-total').after(local); }
    const ls = typeof localStorageSizes === 'function' ? localStorageSizes() : null;
    local.textContent = ls ? t('stLocal').replace('{used}', storageSize(ls.total * 2)) : '';
    d.querySelector('.st-clear').textContent = t('stClearCache');
    d.querySelector('.st-hint').textContent = t('stClearHint');
    d.querySelector('.st-done').textContent = done;
    const list = d.querySelector('.st-list'), bar = d.querySelector('.st-bar');
    list.replaceChildren(); bar.replaceChildren();
    if (!m) return;
    const total = Math.max(1, STORAGE_GROUPS.reduce((n, g) => n + m.groups[g], 0));
    for (const g of [...STORAGE_GROUPS].sort((a, b) => m.groups[b] - m.groups[a])) {
        const bytes = m.groups[g];
        if (!bytes && g !== 'cache') continue;
        const li = document.createElement('li'); li.dataset.group = g;
        const head = document.createElement('div'); head.className = 'st-row';
        const dot = document.createElement('span'); dot.className = 'st-dot'; dot.style.background = STORAGE_COLORS[g];
        const name = document.createElement('span'); name.className = 'st-name'; name.textContent = t(STORAGE_TITLES[g]);
        const size = document.createElement('span'); size.className = 'st-size'; size.textContent = storageSize(bytes);
        head.append(dot, name, size);
        if (g === 'deviceAi' && typeof deviceLlmRemove === 'function') head.append(storageTwoTap(t('stRemove'), async () => { await deviceLlmRemove(); return bytes; }));
        if (g === 'offlineTr' && typeof offlineTrForget === 'function') head.append(storageTwoTap(t('stRemove'), async () => { await offlineTrForget(); return bytes; }));
        // the recognised text of every scanned book: the pages are simply read again when the book is next opened (js/pdf-ocr.js)
        if (g === 'ocr' && typeof pdfOcrForgetAll === 'function') head.append(storageTwoTap(t('stRemove'), async () => { await pdfOcrForgetAll(); return bytes; }));
        if (g === 'listen' && typeof listenReviewForget === 'function') head.append(storageTwoTap(t('stRemove'), async () => { await listenReviewForget(); return bytes; }));
        li.append(head);
        if (g === 'app') { const p = document.createElement('p'); p.className = 'st-note'; p.textContent = t('stAppHint'); li.append(p); }
        if (g === 'audio' && m.audioDupes.bytes > 0) {
            const row = document.createElement('div'); row.className = 'st-row st-sub';
            const p = document.createElement('span'); p.className = 'st-name'; p.textContent = t('stDupes').replace('{size}', storageSize(m.audioDupes.bytes));
            row.append(p, storageTwoTap(t('stDupesRemove'), storageRemoveAudioDupes)); li.append(row);
        }
        // each book's translated pages, with its own «Видалити» (js/page-translate.js ptcForgetBook)
        if (g === 'pages' && typeof ptcForgetBook === 'function') for (const b of m.pageBooks || []) {
            const row = document.createElement('div'); row.className = 'st-row st-sub'; row.dataset.book = b.id;
            const p = document.createElement('span'); p.className = 'st-name';
            p.textContent = t('stPagesBook').replace('{title}', b.title || '—').replace('{pages}', String(b.pages)) + ' · ' + storageSize(b.bytes);
            row.append(p, storageTwoTap(t('stRemove'), async () => { await ptcForgetBook(b.id); return b.bytes; })); li.append(row);
        }
        list.append(li);
        const seg = document.createElement('span'); seg.style.background = STORAGE_COLORS[g]; seg.style.flexGrow = String(bytes / total);
        bar.append(seg);
    }
}
async function openStorageDialog() {
    const d = storageDialog();
    storageRender(null);
    if (!d.open) d.showModal();
    storageRender(await storageMeasure());
}
document.getElementById('btn-storage')?.addEventListener('click', () => openStorageDialog());
window.__storage = { measure: storageMeasure, clearCache: storageClearCache, duplicates: storageAudioDuplicates, removeDupes: storageRemoveAudioDupes,
    open: openStorageDialog, bytes: storageBytes, size: storageSize, last: () => storageLast };
