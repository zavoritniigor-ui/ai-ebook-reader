// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== МОЇ СЛОВА (owner, 2026-12-11: step 1 of the product plan, «Мої слова» з повторенням за інтервалами) ==========
// Every word the reader translates by tapping it alone on the book page (js/translation.js calls myWordsCapture) joins a
// word list of its own, IndexedDB «reader-words»: the word, its translation as shown then, the sentence of the book it stood
// in, the book, the date. The cache of translations (js/translation.js, «reader-translations», at most 5000 entries, the
// oldest dropped) is NOT that list: a word stays here until the reader deletes it.
// The list opens from the first row of the «Ігри» menu section (js/games.js registry, the same dialog; Escape / ✕ / Android
// Back close it); the row's badge counts the words due today. «Повторити (N)» shows one card at a time: the sentence with
// the word marked, said aloud in context; «Показати переклад», then «Не знаю» / «Важко» / «Знаю».
// Review boxes (Leitner), intervals in days MW_INTERVALS = 1, 3, 7, 14, 30, 60, on the device's local calendar date:
//   «Знаю»     the next box, due after its interval; past the last box the word is learned (kept, no longer reviewed);
//   «Важко»    the same box (at least the first), due tomorrow;
//   «Не знаю»  back to the first box, due tomorrow, and shown once more at the end of this session.
// A daily goal (5 / 10 / 20 / 30 answers, 10 by default) and the days in a row it was met. The games put due words first
// (js/games.js ownPairs, through window.readerGameDueWords). The first open fills the list once from the reading statistics' single
// looked-up words that still have a saved translation (window.readerGameWords), without a sentence. Nothing here makes a
// network or AI request; nothing is synced between devices yet. window.__myWords is the test hook.

const MW_INTERVALS = [1, 3, 7, 14, 30, 60];
const MW_GOALS = [5, 10, 20, 30];
const MW_PRACTICE_SIZE = 10;   // words in one practice round
const MW_DB = 'reader-words', MW_STORE = 'w';
const MW_GOAL_KEY = 'reader_my_words_goal', MW_DAY_KEY = 'reader_my_words_day', MW_STREAK_KEY = 'reader_my_words_streak',
    MW_BACKFILL_KEY = 'reader_my_words_backfilled';
const mwCfg = { now: null };   // the test hook sets a fixed time (ms) to play several days
const mwWords = new Map();     // id → record, the whole list in memory (a few thousand words at most)
let mwLoaded = null;           // the promise of the first load

const mwNow = () => (typeof mwCfg.now === 'number' ? mwCfg.now : Date.now());
const mwPad = n => String(n).padStart(2, '0');
const mwDateOf = d => `${d.getFullYear()}-${mwPad(d.getMonth() + 1)}-${mwPad(d.getDate())}`;
const mwToday = () => mwDateOf(new Date(mwNow()));
function mwAddDays(date, n) { const [y, m, d] = String(date).split('-').map(Number); return mwDateOf(new Date(y, m - 1, d + n)); }
const mwNorm = w => String(w || '').normalize('NFC').toLocaleLowerCase().replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, '').replace(/’/g, "'");
// at least two letters (a lone «a» / «y» is no word to learn); letters, apostrophes and hyphens only
const mwIsWord = w => /^[\p{L}\p{M}][\p{L}\p{M}'’-]{1,39}$/u.test(w) && (w.match(/\p{L}/gu) || []).length >= 2;
const mwIdOf = (lang, norm) => `${lang}|${norm}`;
const mwIsDue = r => r && !r.learned && String(r.due || '') <= mwToday();

// ---------------------------------------------------------------- storage
function mwDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('no IndexedDB')); return; }
        const req = indexedDB.open(MW_DB, 1);
        req.onupgradeneeded = () => {
            const st = req.result.createObjectStore(MW_STORE, { keyPath: 'id' });
            st.createIndex('due', 'due'); st.createIndex('lang', 'lang');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('blocked'));
    });
}
async function mwTx(mode, fn) {
    const db = await mwDb();
    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction(MW_STORE, mode);
            fn(tx.objectStore(MW_STORE));
            tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
        });
    } finally { db.close(); }
}
function myWordsLoad(force = false) {
    if (mwLoaded && !force) return mwLoaded;
    mwLoaded = (async () => {
        let all = [];
        try {
            const db = await mwDb();
            all = await new Promise(resolve => {
                const req = db.transaction(MW_STORE).objectStore(MW_STORE).getAll();
                req.onsuccess = () => resolve(req.result || []); req.onerror = () => resolve([]);
            });
            db.close();
        } catch (e) { all = []; }
        mwWords.clear();
        for (const r of all) if (r && r.id) mwWords.set(r.id, r);
        mwRefreshMenu();
        return mwWords;
    })();
    return mwLoaded;
}
async function mwPut(records) {
    for (const r of records) mwWords.set(r.id, r);
    mwRefreshMenu();
    try { await mwTx('readwrite', st => { for (const r of records) st.put(r); }); } catch (e) {}
}
async function mwRemove(id) {
    mwWords.delete(id);
    mwRefreshMenu();
    try { await mwTx('readwrite', st => st.delete(id)); } catch (e) {}
}

// ---------------------------------------------------------------- capture (js/translation.js)
// The main translation as a card can hold it: the first meaning, no notes in brackets (the same rule as «Пари»).
function mwShortTranslation(s) {
    const g = window.__games && typeof window.__games.shortTranslation === 'function' ? window.__games.shortTranslation(s) : '';
    if (g) return g;
    const v = String(s || '').replace(/\s+/g, ' ').trim().split(/[;\n]/)[0].trim();
    return v.length > 60 ? v.slice(0, 59).trim() + '…' : v;
}
function mwBookTitle() {
    const name = String(state.bookFileName || '');
    return name.replace(/\.(fb2\.zip|epub|pdf|txt|docx|fb2|html?|rtf|md|markdown|cbz)$/i, '').trim().slice(0, 120);
}
// The same word again: its newest sentence, book and translation replace the old ones; its review box stays.
async function myWordsCapture({ word, src, tgt, translation, sentence, bookKey, book, phrase } = {}) {
    const norm = mwNorm(word), lang = String(src || '').slice(0, 2).toLowerCase();
    if (!mwIsWord(norm) || !/^[a-z]{2}$/.test(lang)) return null;
    const tr = mwShortTranslation(translation);
    if (!tr || mwNorm(tr) === norm) return null;
    await myWordsLoad();
    const id = mwIdOf(lang, norm), now = mwNow(), old = mwWords.get(id);
    const r = old ? { ...old } : { id, lang, norm, box: 0, due: mwToday(), learned: false, createdAt: now, reviews: 0, lapses: 0 };
    // the word as shown: a form in small letters wins over one capitalized at the start of a sentence («Beautiful»)
    const shown = String(word).trim().replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, '').slice(0, 40) || norm;
    r.word = old && old.word && old.word === old.word.toLowerCase() && shown !== shown.toLowerCase() ? old.word : shown;
    r.tgt = String(tgt || state.targetLang || '').slice(0, 8);
    r.tr = tr;
    const sent = String(sentence || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (sent) r.sentence = sent;
    // the set expression around it in this sentence («salle de classe — класна кімната»), js/translation-ai.js wordPhrase
    r.phrase = phrase && phrase.text && phrase.tr ? { text: String(phrase.text).slice(0, 80), tr: String(phrase.tr).slice(0, 80) } : null;
    const key = bookKey || state.bookKey || '';
    if (key) { r.bookKey = key; r.book = (book || mwBookTitle() || r.book || '').slice(0, 120); }
    r.updatedAt = now;
    await mwPut([r]);
    return r;
}

// Once: the words of the reading statistics translated one at a time (js/games.js readerGameWords) that still have a
// saved translation join the list, without a sentence. Never a network or AI request.
async function myWordsBackfill() {
    await myWordsLoad();
    if (readStored(MW_BACKFILL_KEY) === '1' || typeof window.readerGameWords !== 'function') return 0;
    const add = [], today = mwToday(), now = mwNow();
    for (const lang of ['fr', 'en']) {
        let list = [];
        try { list = (await window.readerGameWords(lang, 500)) || []; } catch (e) { list = []; }
        for (const p of list) {
            if (p.from !== 'word') continue;
            const norm = mwNorm(p.word), id = mwIdOf(lang, norm);
            if (!mwIsWord(norm) || mwWords.has(id) || add.some(r => r.id === id)) continue;
            add.push({ id, lang, norm, word: p.word, tr: p.tr, tgt: p.tgt || state.targetLang, box: 0, due: today, learned: false,
                createdAt: Number(p.at) || now, updatedAt: now, reviews: 0, lapses: 0, backfilled: true });
        }
    }
    writeStored(MW_BACKFILL_KEY, '1');
    if (add.length) await mwPut(add);
    return add.length;
}

// ---------------------------------------------------------------- review rules
function myWordsDue() {
    return [...mwWords.values()].filter(mwIsDue).sort((a, b) => String(a.due).localeCompare(String(b.due)) || (a.createdAt || 0) - (b.createdAt || 0));
}
// For the games (js/games.js): the normalized words of one language due today.
function myWordsDueWords(lang) {
    const out = new Set();
    for (const r of mwWords.values()) if (r.lang === lang && mwIsDue(r)) out.add(r.norm);
    return out;
}
// Right answers of a word: kept from now on; for an older record, its reviews less its «Не знаю».
const mwRightCount = r => (Number.isFinite(r.right) ? r.right : Math.max(0, (r.reviews || 0) - (r.lapses || 0)));
function mwSchedule(r, grade) {
    const n = { ...r, last: mwToday(), reviews: (r.reviews || 0) + 1, right: mwRightCount(r) + (grade === 'again' ? 0 : 1), updatedAt: mwNow() };
    if (grade === 'know') {
        const box = (r.box || 0) + 1;
        if (box > MW_INTERVALS.length) { n.learned = true; n.box = MW_INTERVALS.length; n.due = ''; }
        else { n.box = box; n.due = mwAddDays(mwToday(), MW_INTERVALS[box - 1]); }
    } else if (grade === 'hard') {
        n.box = Math.max(1, r.box || 0); n.due = mwAddDays(mwToday(), 1);
    } else {
        n.box = 1; n.due = mwAddDays(mwToday(), 1); n.lapses = (r.lapses || 0) + 1;
    }
    return n;
}
// The day's answers and the days in a row the goal was met (local dates).
function mwGoal() { const g = Number(readStored(MW_GOAL_KEY)); return MW_GOALS.includes(g) ? g : 10; }
function mwDayDone() {
    try { const v = JSON.parse(readStored(MW_DAY_KEY) || 'null'); return v && v.date === mwToday() ? Number(v.done) || 0 : 0; } catch (e) { return 0; }
}
function mwStreak() {
    try {
        const v = JSON.parse(readStored(MW_STREAK_KEY) || 'null');
        if (!v || !v.last) return 0;
        return v.last === mwToday() || v.last === mwAddDays(mwToday(), -1) ? Number(v.count) || 0 : 0;
    } catch (e) { return 0; }
}
function mwCountAnswer() {
    const done = mwDayDone() + 1, today = mwToday();
    writeStored(MW_DAY_KEY, JSON.stringify({ date: today, done }));
    if (done === mwGoal()) {   // the goal met today: the streak goes on from yesterday, or starts again
        let v = null;
        try { v = JSON.parse(readStored(MW_STREAK_KEY) || 'null'); } catch (e) { v = null; }
        const count = v && v.last === mwAddDays(today, -1) ? (Number(v.count) || 0) + 1 : v && v.last === today ? Number(v.count) || 1 : 1;
        writeStored(MW_STREAK_KEY, JSON.stringify({ last: today, count }));
    }
    return done;
}
async function myWordsAnswer(id, grade) {
    const r = mwWords.get(id);
    if (!r) return null;
    const n = mwSchedule(r, grade);
    await mwPut([n]);
    mwCountAnswer();
    return n;
}
// A practice answer («Вибери переклад», «Почуй і напиши»): a wrong one sends the word back to box 1 like «Не знаю»; a right one
// moves a word due today up like «Знаю» and leaves a word not yet due where it is. Every answer counts toward the day's goal.
async function myWordsPractice(id, correct) {
    const r = mwWords.get(id);
    if (!r) return null;
    if (!correct || mwIsDue(r)) return myWordsAnswer(id, correct ? 'know' : 'again');
    const n = { ...r, reviews: (r.reviews || 0) + 1, right: mwRightCount(r) + 1, last: mwToday(), updatedAt: mwNow() };
    await mwPut([n]);
    mwCountAnswer();
    return n;
}
// «Вже знаю» / «Повернути у вивчення»: a mastered word is never repeated (review, practice, games); back to learning it is
// new again, due today. Its counts stay.
async function myWordsSetMastered(id, on) {
    const r = mwWords.get(id);
    if (!r) return null;
    const n = on ? { ...r, learned: true, box: MW_INTERVALS.length, due: '', right: mwRightCount(r), updatedAt: mwNow() }
        : { ...r, learned: false, box: 0, due: mwToday(), right: mwRightCount(r), updatedAt: mwNow() };
    await mwPut([n]);
    return n;
}
function myWordsMasteredWords(lang) {
    const out = new Set();
    for (const r of mwWords.values()) if (r.learned && (!lang || r.lang === lang)) out.add(r.norm);
    return out;
}
// The words of a practice round: those due today first (oldest due first), then the rest, the least recently practised
// first; mastered words never. At most `size`.
function myWordsPracticePool(size = MW_PRACTICE_SIZE, lang = '') {
    const all = [...mwWords.values()].filter(r => !r.learned && (!lang || r.lang === lang));
    const due = all.filter(mwIsDue).sort((a, b) => String(a.due).localeCompare(String(b.due)) || (a.createdAt || 0) - (b.createdAt || 0));
    const rest = all.filter(r => !mwIsDue(r)).sort((a, b) => String(a.last || '').localeCompare(String(b.last || '')) || (b.createdAt || 0) - (a.createdAt || 0));
    return due.concat(rest).slice(0, size);
}
// Letters only, small, without accents: «Élève» and «eleve» compare equal (the answer still counts, with the spelling shown).
function mwBare(v) { return mwNorm(v).normalize('NFD').replace(/\p{M}+/gu, ''); }

function mwRefreshMenu() { if (typeof renderGamesMenu === 'function') { clearTimeout(mwRefreshMenu.t); mwRefreshMenu.t = setTimeout(renderGamesMenu, 30); } }

(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        mwTitle: L('Мої слова', 'My words', 'Mes mots', 'Мои слова', '我的单词', '내 단어', 'मेरे शब्द', 'Mo chuid focal', 'Mis palabras', 'كلماتي'),
        mwDesc: L('Слова, які ви перекладали, і повторення щодня', 'Words you translated, reviewed every day', 'Les mots que vous avez traduits, à revoir chaque jour',
            'Слова, которые вы переводили, и повторение каждый день', '你翻译过的单词，每天复习', '번역한 단어를 매일 복습', 'आपके अनुवाद किए शब्द, रोज़ दोहराएँ',
            'Na focail a d’aistrigh tú, le hathbhreithniú gach lá', 'Las palabras que tradujiste, repaso cada día', 'الكلمات التي ترجمتها، مراجعة كل يوم'),
        mwDueBadge: L('На сьогодні: {n}', 'Due today: {n}', 'À revoir aujourd’hui : {n}', 'На сегодня: {n}', '今天待复习：{n}', '오늘 복습: {n}', 'आज दोहराने हैं: {n}',
            'Le hathbhreithniú inniu: {n}', 'Para hoy: {n}', 'للمراجعة اليوم: {n}'),
        mwReview: L('Повторити ({n})', 'Review ({n})', 'Réviser ({n})', 'Повторить ({n})', '复习（{n}）', '복습하기 ({n})', 'दोहराएँ ({n})', 'Athbhreithnigh ({n})',
            'Repasar ({n})', 'راجع ({n})'),
        mwAllDone: L('На сьогодні все повторено', 'All reviewed for today', 'Tout est révisé pour aujourd’hui', 'На сегодня всё повторено', '今天的都复习完了',
            '오늘 복습을 모두 마쳤어요', 'आज का सब दोहरा लिया', 'Tá gach rud athbhreithnithe don lá inniu', 'Todo repasado por hoy', 'تمت مراجعة كل شيء لليوم'),
        mwToday: L('Сьогодні: {done} з {goal}', 'Today: {done} of {goal}', 'Aujourd’hui : {done} sur {goal}', 'Сегодня: {done} из {goal}', '今天：{done} / {goal}',
            '오늘: {goal}개 중 {done}개', 'आज: {goal} में से {done}', 'Inniu: {done} as {goal}', 'Hoy: {done} de {goal}', 'اليوم: {done} من {goal}'),
        mwStreak: L('Днів поспіль: {n}', 'Days in a row: {n}', 'Jours d’affilée : {n}', 'Дней подряд: {n}', '连续天数：{n}', '연속 일수: {n}', 'लगातार दिन: {n}',
            'Laethanta as a chéile: {n}', 'Días seguidos: {n}', 'أيام متتالية: {n}'),
        mwGoal: L('Ціль на день', 'Daily goal', 'Objectif du jour', 'Цель на день', '每日目标', '하루 목표', 'रोज़ का लक्ष्य', 'Sprioc an lae', 'Meta diaria', 'هدف اليوم'),
        mwSearch: L('Пошук слова', 'Search a word', 'Chercher un mot', 'Поиск слова', '搜索单词', '단어 검색', 'शब्द खोजें', 'Cuardaigh focal', 'Buscar una palabra', 'ابحث عن كلمة'),
        mwAllLangs: L('Усі мови', 'All languages', 'Toutes les langues', 'Все языки', '所有语言', '모든 언어', 'सभी भाषाएँ', 'Gach teanga', 'Todos los idiomas', 'كل اللغات'),
        mwAllBooks: L('Усі книги', 'All books', 'Tous les livres', 'Все книги', '所有书', '모든 책', 'सभी किताबें', 'Gach leabhar', 'Todos los libros', 'كل الكتب'),
        mwBookFilter: L('Книга', 'Book', 'Livre', 'Книга', '书', '책', 'किताब', 'Leabhar', 'Libro', 'الكتاب'),
        mwEmpty: L('Тут з’являться слова, які ви перекладете дотиком у книзі.', 'Words you translate by tapping them in a book will appear here.',
            'Les mots que vous traduisez en les touchant dans un livre apparaîtront ici.', 'Здесь появятся слова, которые вы переведёте касанием в книге.',
            '在书中点按翻译的单词会出现在这里。', '책에서 눌러 번역한 단어가 여기에 나타납니다.', 'किताब में छूकर अनुवाद किए शब्द यहाँ दिखेंगे।',
            'Feicfear anseo na focail a aistríonn tú trí bhaint leo i leabhar.', 'Aquí aparecerán las palabras que traduzcas tocándolas en un libro.',
            'ستظهر هنا الكلمات التي تترجمها بلمسها في كتاب.'),
        mwNoMatch: L('Нічого не знайдено', 'Nothing found', 'Aucun résultat', 'Ничего не найдено', '没有找到', '찾은 결과가 없어요', 'कुछ नहीं मिला', 'Níor aimsíodh aon rud',
            'No se encontró nada', 'لم يُعثر على شيء'),
        mwCount: L('Слів: {n}', 'Words: {n}', 'Mots : {n}', 'Слов: {n}', '单词数：{n}', '단어: {n}', 'शब्द: {n}', 'Focail: {n}', 'Palabras: {n}', 'الكلمات: {n}'),
        mwShow: L('Показати переклад', 'Show the translation', 'Afficher la traduction', 'Показать перевод', '显示译文', '번역 보기', 'अनुवाद दिखाएँ', 'Taispeáin an t-aistriúchán',
            'Mostrar la traducción', 'أظهر الترجمة'),
        mwDontKnow: L('Не знаю', 'Don’t know', 'Je ne sais pas', 'Не знаю', '不认识', '몰라요', 'नहीं पता', 'Níl a fhios agam', 'No lo sé', 'لا أعرف'),
        mwHard: L('Важко', 'Hard', 'Difficile', 'Трудно', '有点难', '어려워요', 'कठिन', 'Deacair', 'Difícil', 'صعب'),
        mwKnow: L('Знаю', 'Know it', 'Je sais', 'Знаю', '认识', '알아요', 'पता है', 'Tá a fhios agam', 'Lo sé', 'أعرف'),
        mwLevel: L('Рівень {n} з 6', 'Level {n} of 6', 'Niveau {n} sur 6', 'Уровень {n} из 6', '第 {n} 级，共 6 级', '6단계 중 {n}단계', '6 में से स्तर {n}',
            'Leibhéal {n} as 6', 'Nivel {n} de 6', 'المستوى {n} من 6'),
        mwNew: L('Нове', 'New', 'Nouveau', 'Новое', '新词', '새 단어', 'नया', 'Nua', 'Nueva', 'جديدة'),
        mwLearned: L('Засвоєно', 'Mastered', 'Maîtrisé', 'Усвоено', '已掌握', '익혔어요', 'पक्का हो गया', 'Máistrithe', 'Dominada', 'متقنة'),
        mwReps: L('Повторень: {n}, правильно: {ok}', 'Reviews: {n}, correct: {ok}', 'Révisions : {n}, justes : {ok}', 'Повторений: {n}, правильно: {ok}',
            '复习 {n} 次，答对 {ok} 次', '복습 {n}회, 정답 {ok}회', 'दोहराव: {n}, सही: {ok}', 'Athbhreithnithe: {n}, ceart: {ok}', 'Repasos: {n}, correctas: {ok}',
            'المراجعات: {n}، الصحيحة: {ok}'),
        mwMarkKnown: L('Вже знаю', 'I know it', 'Je le sais', 'Уже знаю', '我已掌握', '이미 알아요', 'मुझे आता है', 'Tá sé agam', 'Ya la sé', 'أعرفها'),
        mwUnmark: L('Повернути у вивчення', 'Back to learning', 'Remettre à apprendre', 'Вернуть в изучение', '重新学习', '다시 학습하기', 'फिर से सीखें',
            'Ar ais chun foghlama', 'Volver a aprender', 'إعادة إلى التعلّم'),
        mwStateFilter: L('Стан слова', 'Word state', 'État du mot', 'Состояние слова', '单词状态', '단어 상태', 'शब्द की स्थिति', 'Staid an fhocail', 'Estado de la palabra',
            'حالة الكلمة'),
        mwStateAll: L('Усі слова', 'All words', 'Tous les mots', 'Все слова', '全部单词', '모든 단어', 'सभी शब्द', 'Gach focal', 'Todas las palabras', 'كل الكلمات'),
        mwStateLearning: L('Вчу', 'Learning', 'En cours', 'Учу', '学习中', '학습 중', 'सीख रहा हूँ', 'Á bhfoghlaim', 'Aprendiendo', 'قيد التعلّم'),
        mwStateMastered: L('Засвоєні', 'Mastered', 'Maîtrisés', 'Усвоенные', '已掌握', '익힌 단어', 'पक्के शब्द', 'Máistrithe', 'Dominadas', 'المتقنة'),
        mwAllMastered: L('Усі слова засвоєно: нових для тренування немає', 'All words are mastered: none left to practise',
            'Tous les mots sont maîtrisés : rien à travailler', 'Все слова усвоены: тренировать нечего', '所有单词都已掌握，没有可练习的单词',
            '모든 단어를 익혔어요: 연습할 단어가 없어요', 'सभी शब्द पक्के हो गए: अभ्यास के लिए कुछ नहीं बचा', 'Tá gach focal máistrithe: níl aon cheann le cleachtadh',
            'Todas las palabras están dominadas: no queda nada por practicar', 'كل الكلمات متقنة: لا شيء للتدريب'),
        mwDelete: L('Видалити слово', 'Delete the word', 'Supprimer le mot', 'Удалить слово', '删除单词', '단어 삭제', 'शब्द हटाएँ', 'Scrios an focal', 'Eliminar la palabra', 'احذف الكلمة'),
        mwDeleted: L('Слово «{w}» видалено', 'The word «{w}» was deleted', 'Le mot « {w} » a été supprimé', 'Слово «{w}» удалено', '已删除单词“{w}”', '«{w}» 단어를 삭제했어요',
            '«{w}» शब्द हटाया गया', 'Scriosadh an focal «{w}»', 'Se eliminó la palabra «{w}»', 'حُذفت الكلمة «{w}»'),
        mwUndo: L('Повернути', 'Undo', 'Annuler', 'Вернуть', '撤销', '되돌리기', 'वापस लाएँ', 'Cealaigh', 'Deshacer', 'تراجع'),
        mwSessionDone: L('Готово! Повторено слів: {n}', 'Done! Words reviewed: {n}', 'Terminé ! Mots révisés : {n}', 'Готово! Повторено слов: {n}', '完成！复习单词：{n}',
            '완료! 복습한 단어: {n}', 'हो गया! दोहराए शब्द: {n}', 'Críochnaithe! Focail athbhreithnithe: {n}', '¡Listo! Palabras repasadas: {n}', 'تم! الكلمات التي رُوجعت: {n}'),
        mwGoalMet: L('Ціль на сьогодні виконано', 'Today’s goal is met', 'Objectif du jour atteint', 'Цель на сегодня выполнена', '今天的目标已完成', '오늘 목표 달성',
            'आज का लक्ष्य पूरा हुआ', 'Tá sprioc an lae bainte amach', 'Meta de hoy cumplida', 'تحقق هدف اليوم'),
        mwBack: L('До списку', 'Back to the list', 'Retour à la liste', 'К списку', '返回列表', '목록으로', 'सूची पर वापस', 'Ar ais go dtí an liosta', 'Volver a la lista', 'العودة إلى القائمة'),
        mwListen: L('Послухати речення', 'Listen to the sentence', 'Écouter la phrase', 'Послушать предложение', '听句子', '문장 듣기', 'वाक्य सुनें', 'Éist leis an abairt',
            'Escuchar la frase', 'استمع إلى الجملة'),
        mwProgress: L('{i} з {n}', '{i} of {n}', '{i} sur {n}', '{i} из {n}', '{i} / {n}', '{n}개 중 {i}', '{n} में से {i}', '{i} as {n}', '{i} de {n}', '{i} من {n}'),
        mwSayWord: L('Послухати слово', 'Listen to the word', 'Écouter le mot', 'Послушать слово', '听单词', '단어 듣기', 'शब्द सुनें', 'Éist leis an bhfocal',
            'Escuchar la palabra', 'استمع إلى الكلمة'),
        mwPractice: L('Тренування', 'Practice', 'Entraînement', 'Тренировка', '练习', '연습', 'अभ्यास', 'Cleachtadh', 'Práctica', 'تدريب'),
        mwPracticeHint: L('Спершу слова на сьогодні, потім решта', 'Words due today first, then the rest', 'D’abord les mots du jour, puis les autres',
            'Сначала слова на сегодня, потом остальные', '先练今天要复习的单词，再练其他单词', '오늘 복습할 단어 먼저, 그다음 나머지', 'पहले आज के शब्द, फिर बाकी',
            'Focail an lae ar dtús, ansin an chuid eile', 'Primero las palabras de hoy, luego las demás', 'كلمات اليوم أولًا، ثم البقية'),
        mwCards: L('Картки', 'Cards', 'Cartes', 'Карточки', '卡片', '카드', 'कार्ड', 'Cártaí', 'Tarjetas', 'بطاقات'),
        mwChoice: L('Вибери переклад', 'Pick the translation', 'Choisis la traduction', 'Выбери перевод', '选出翻译', '번역 고르기', 'अनुवाद चुनें',
            'Roghnaigh an t-aistriúchán', 'Elige la traducción', 'اختر الترجمة'),
        mwTyping: L('Почуй і напиши', 'Hear and write', 'Écoute et écris', 'Услышь и напиши', '听写', '듣고 쓰기', 'सुनो और लिखो', 'Éist agus scríobh',
            'Escucha y escribe', 'استمع واكتب'),
        mwNeedWords: L('Для цієї гри потрібно щонайменше 2 слова однією мовою', 'This game needs at least 2 words in one language',
            'Ce jeu demande au moins 2 mots dans une même langue', 'Для этой игры нужно минимум 2 слова на одном языке', '这个游戏至少需要同一种语言的 2 个单词',
            '이 게임에는 같은 언어의 단어가 2개 이상 필요해요', 'इस खेल के लिए एक भाषा के कम से कम 2 शब्द चाहिए', 'Teastaíonn 2 fhocal ar a laghad i dteanga amháin',
            'Este juego necesita al menos 2 palabras en un mismo idioma', 'تحتاج هذه اللعبة إلى كلمتين على الأقل بلغة واحدة'),
        mwTypeHere: L('Напишіть почуте слово', 'Write the word you heard', 'Écris le mot entendu', 'Напишите услышанное слово', '写下听到的单词',
            '들은 단어를 쓰세요', 'सुना हुआ शब्द लिखें', 'Scríobh an focal a chuala tú', 'Escribe la palabra que oíste', 'اكتب الكلمة التي سمعتها'),
        mwCheck: L('Перевірити', 'Check', 'Vérifier', 'Проверить', '检查', '확인', 'जाँचें', 'Seiceáil', 'Comprobar', 'تحقّق'),
        mwNext: L('Далі', 'Next', 'Suivant', 'Дальше', '下一个', '다음', 'आगे', 'Ar aghaidh', 'Siguiente', 'التالي'),
        mwRight: L('Правильно!', 'Correct!', 'Correct !', 'Правильно!', '正确！', '정답!', 'सही!', 'Ceart!', '¡Correcto!', 'صحيح!'),
        mwWrong: L('Правильно: {w}', 'The answer: {w}', 'La réponse : {w}', 'Правильно: {w}', '正确答案：{w}', '정답: {w}', 'सही उत्तर: {w}', 'An freagra: {w}',
            'La respuesta: {w}', 'الإجابة: {w}'),
        mwAccents: L('Правильно! Зверніть увагу на написання: {w}', 'Correct! Mind the spelling: {w}', 'Correct ! Attention à l’orthographe : {w}',
            'Правильно! Обратите внимание на написание: {w}', '正确！注意拼写：{w}', '정답! 철자를 확인하세요: {w}', 'सही! वर्तनी पर ध्यान दें: {w}',
            'Ceart! Féach ar an litriú: {w}', '¡Correcto! Atención a la ortografía: {w}', 'صحيح! انتبه إلى الإملاء: {w}'),
        mwPracticeDone: L('Готово! Правильних відповідей: {ok} з {n}', 'Done! Correct answers: {ok} of {n}', 'Terminé ! Bonnes réponses : {ok} sur {n}',
            'Готово! Правильных ответов: {ok} из {n}', '完成！答对：{ok} / {n}', '완료! 정답: {n}개 중 {ok}개', 'हो गया! सही उत्तर: {n} में से {ok}',
            'Críochnaithe! Freagraí cearta: {ok} as {n}', '¡Hecho! Respuestas correctas: {ok} de {n}', 'تم! الإجابات الصحيحة: {ok} من {n}'),
        mwCloze: L('Пропущене слово', 'Missing word', 'Le mot manquant', 'Пропущенное слово', '补全单词', '빈칸 단어', 'छूटा शब्द', 'An focal ar iarraidh',
            'La palabra que falta', 'الكلمة الناقصة'),
        mwBuild: L('Збери речення', 'Build the sentence', 'Construis la phrase', 'Собери предложение', '组句', '문장 만들기', 'वाक्य बनाओ', 'Tóg an abairt',
            'Arma la frase', 'رتّب الجملة'),
        mwDictLocked: L('«Диктант» відкриється, коли {n} слів дійдуть до рівня {level} (зараз {have})',
            '«Dictation» opens once {n} words reach level {level} (now {have})', '« Dictée » s’ouvre quand {n} mots atteignent le niveau {level} (pour l’instant {have})',
            '«Диктант» откроется, когда {n} слов дойдут до уровня {level} (сейчас {have})', '当 {n} 个单词达到第 {level} 级时开放「句子听写」（目前 {have} 个）',
            '단어 {n}개가 {level}단계에 오르면 «받아쓰기»가 열려요 (지금 {have}개)', '{n} शब्द स्तर {level} तक पहुँचने पर «श्रुतलेख» खुलेगा (अभी {have})',
            'Osclóidh «Deachtú» nuair a shroicheann {n} focal leibhéal {level} (anois {have})', '«Dictado» se abrirá cuando {n} palabras lleguen al nivel {level} (ahora {have})',
            'يُفتح «إملاء» عندما تصل {n} كلمات إلى المستوى {level} (الآن {have})'),
        mwNeedSentences: L('Для цієї гри потрібні слова з реченнями з книги', 'This game needs words saved with a sentence from a book',
            'Ce jeu demande des mots enregistrés avec une phrase d’un livre', 'Для этой игры нужны слова с предложениями из книги', '这个游戏需要带有书中句子的单词',
            '이 게임에는 책 속 문장과 함께 저장된 단어가 필요해요', 'इस खेल के लिए किताब के वाक्य वाले शब्द चाहिए', 'Teastaíonn focail le habairt as leabhar don chluiche seo',
            'Este juego necesita palabras guardadas con una frase de un libro', 'تحتاج هذه اللعبة إلى كلمات محفوظة مع جملة من كتاب'),
        mwClozeAsk: L('Яке слово пропущено?', 'Which word is missing?', 'Quel mot manque ?', 'Какое слово пропущено?', '缺了哪个单词？', '빠진 단어는 무엇일까요?',
            'कौन सा शब्द छूटा है?', 'Cén focal atá ar iarraidh?', '¿Qué palabra falta?', 'ما الكلمة الناقصة؟'),
        mwBuildAsk: L('Торкайтеся слів по порядку', 'Tap the words in order', 'Touche les mots dans l’ordre', 'Нажимайте на слова по порядку', '按顺序点单词',
            '단어를 순서대로 누르세요', 'शब्दों को क्रम से छुएँ', 'Tapáil na focail in ord', 'Toca las palabras en orden', 'المس الكلمات بالترتيب'),
        mwFirstWord: L('Підказка: перше слово', 'Hint: the first word', 'Indice : le premier mot', 'Подсказка: первое слово', '提示：第一个词', '힌트: 첫 단어',
            'संकेत: पहला शब्द', 'Leid: an chéad fhocal', 'Pista: la primera palabra', 'تلميح: الكلمة الأولى'),
        mwStartOver: L('Почати знову', 'Start over', 'Recommencer', 'Начать заново', '重新开始', '다시 하기', 'फिर से शुरू करें', 'Tosaigh arís', 'Empezar de nuevo',
            'ابدأ من جديد'),
        mwDictation: L('Диктант', 'Dictation', 'Dictée', 'Диктант', '句子听写', '받아쓰기', 'श्रुतलेख', 'Deachtú', 'Dictado', 'إملاء'),
        mwDictAsk: L('Напишіть почуте речення', 'Write the sentence you heard', 'Écris la phrase entendue', 'Напишите услышанное предложение',
            '写下听到的句子', '들은 문장을 쓰세요', 'सुना हुआ वाक्य लिखें', 'Scríobh an abairt a chuala tú', 'Escribe la frase que oíste', 'اكتب الجملة التي سمعتها'),
        mwListenAgain: L('Послухати ще раз', 'Listen again', 'Réécouter', 'Послушать ещё раз', '再听一遍', '다시 듣기', 'फिर से सुनें', 'Éist arís',
            'Escuchar de nuevo', 'استمع مرة أخرى'),
        mwWordCount: L('Слів: {n}', 'Words: {n}', 'Mots : {n}', 'Слов: {n}', '词数：{n}', '단어 수: {n}', 'शब्द: {n}', 'Focail: {n}', 'Palabras: {n}',
            'عدد الكلمات: {n}'),
        mwSteps: L('Сходинки', 'Step by step', 'Pas à pas', 'Ступеньки', '逐级练习', '단계별', 'सीढ़ी दर सीढ़ी', 'Céim ar chéim', 'Paso a paso', 'خطوة بخطوة'),
        mwStepOf: L('Сходинка {n} з 5: {name}', 'Step {n} of 5: {name}', 'Étape {n} sur 5 : {name}', 'Ступенька {n} из 5: {name}', '第 {n} 级（共 5 级）：{name}',
            '{n}/5단계: {name}', 'सीढ़ी {n}/5: {name}', 'Céim {n} as 5: {name}', 'Paso {n} de 5: {name}', 'الخطوة {n} من 5: {name}'),
        mwFrench: L('Французька', 'French', 'Français', 'Французский', '法语', '프랑스어', 'फ़्रेंच', 'Fraincis', 'Francés', 'الفرنسية'),
        mwEnglish: L('Англійська', 'English', 'Anglais', 'Английский', '英语', '영어', 'अंग्रेज़ी', 'Béarla', 'Inglés', 'الإنجليزية')
    });

    const LANG_NAMES = { fr: 'mwFrench', en: 'mwEnglish' };
    let view = null;   // the open view (test hook reads it)

    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const fill = (key, vars) => Object.entries(vars).reduce((s, [k, v]) => s.split('{' + k + '}').join(String(v)), t(key));
    const fmtDate = ms => { try { return new Date(ms).toLocaleDateString(state.uiLang || undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
    // The sentence with the word marked: text nodes and one <mark>, never HTML from the book.
    // Where the word stands in its sentence as a whole word: [start, end], or null. A plain search, no pattern built from the word.
    function mwWordAt(r) {
        const s = String(r.sentence || '');
        const w = String(r.word || r.norm || '').toLowerCase(), low = s.toLowerCase(), isLetter = ch => !!ch && /[\p{L}\p{M}]/u.test(ch);
        if (!s || !w || low.length !== s.length) return null;
        for (let i = low.indexOf(w); i !== -1; i = low.indexOf(w, i + 1)) {
            if (!isLetter(low[i - 1]) && !isLetter(low[i + w.length])) return [i, i + w.length];
        }
        return null;
    }
    function phraseNode(r) {
        const p = document.createElement('p'), b = document.createElement('b'); p.className = 'mw-phrase';
        b.lang = r.lang; b.textContent = r.phrase.text; p.append(b, ' — ' + r.phrase.tr); return p;
    }
    function sentenceNode(r, cls) {
        const p = el('p', cls);
        const s = String(r.sentence || '');
        if (!s) { p.textContent = r.word; return p; }
        const at = mwWordAt(r);
        if (!at) { p.textContent = s; return p; }
        p.append(document.createTextNode(s.slice(0, at[0])), el('mark', 'mw-mark', s.slice(at[0], at[1])), document.createTextNode(s.slice(at[1])));
        return p;
    }
    // The book sentence as tiles for «Збери речення» (owner 2026-12-12): words split at spaces, punctuation kept on its word; a long
    // sentence cut to MW_BUILD_CUT words around the learned word. { tokens, word: the index of the word's tile }, or null.
    const MW_BUILD_MAX = 10, MW_BUILD_CUT = 9;
    function mwBuildTokens(r) {
        const at = mwWordAt(r);
        if (!at) return null;
        const s = String(r.sentence), tokens = [];
        let word = -1;
        for (const m of s.matchAll(/\S+/g)) {
            if (word === -1 && m.index + m[0].length > at[0]) word = tokens.length;
            tokens.push(m[0]);
        }
        if (word === -1) return null;
        if (tokens.length <= MW_BUILD_MAX) return tokens.length >= 3 ? { tokens, word } : null;
        const from = Math.max(0, Math.min(word - Math.floor(MW_BUILD_CUT / 2), tokens.length - MW_BUILD_CUT));
        return { tokens: tokens.slice(from, from + MW_BUILD_CUT), word: word - from };
    }
    // «Пропущене слово» needs the word inside a sentence that is more than the word itself.
    function mwCanCloze(r) { const at = mwWordAt(r); return !!at && String(r.sentence).trim().length > at[1] - at[0]; }
    // «Диктант» (owner 2026-12-12): what was typed against the sentence heard, word by word. Case, punctuation and the kind of
    // apostrophe never count; a word that differs only in accents is «close» (right, with a note on the spelling, as «Почуй і напиши»).
    // { exact, close, marks: per sentence word 'ok' | 'accent' | 'miss' } -- the marks come from the longest run in common.
    const mwDictWords = v => String(v || '').split(/\s+/).map(mwNorm).filter(Boolean);
    function mwDictCheck(expected, typed) {
        const a = mwDictWords(expected), b = mwDictWords(typed);
        const bare = x => x.normalize('NFD').replace(/\p{M}+/gu, '');
        const exact = a.length === b.length && a.every((w, i) => w === b[i]);
        const close = !exact && a.length === b.length && a.every((w, i) => bare(w) === bare(b[i]));
        // longest common subsequence on the accent-free words, then 'ok' where the accents match too
        const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
        for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = bare(a[i]) === bare(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
        const marks = new Array(n).fill('miss');
        for (let i = 0, j = 0; i < n && j < m;) {
            if (bare(a[i]) === bare(b[j])) { marks[i] = a[i] === b[j] ? 'ok' : 'accent'; i++; j++; }
            else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
        }
        return { exact, close, marks };
    }
    // «Сходинки» (owner 2026-12-12): each word gets the exercise of its review box, from the easiest to the hardest. A game that
// does not fit the word (no sentence, no wrong option) gives way to the one below it; «Почуй і напиши» always fits.
const MW_STEPS = ['choice', 'cloze', 'build', 'type', 'dictation'];
// «Диктант» is the last level (owner 2026-12-12: «його можна ставити як останній рівень, оскільки на початку це все є
// безсмисленним»): the mode opens once MW_DICT_WORDS words being learned have reached level MW_DICT_LEVEL («Почуй і напиши» in
// «Сходинки»); until then its button is off and a line says how far there is to go. «Сходинки» gives it only at levels 5–6.
const MW_DICT_LEVEL = 4, MW_DICT_WORDS = 5;
function mwDictProgress() {
    let have = 0;
    for (const r of mwWords.values()) if (!r.learned && (r.box || 0) >= MW_DICT_LEVEL) have++;
    return { have, open: have >= MW_DICT_WORDS };
}
function mwStepFor(box, can) {
    const b = box || 0, want = b <= 1 ? 0 : Math.min(b - 1, MW_STEPS.length - 1);
    for (let i = want; i >= 0; i--) if (MW_STEPS[i] === 'type' || (can && can[MW_STEPS[i]])) return MW_STEPS[i];
    return 'type';
}
const MW_RTL = new Set(['ar', 'he', 'fa', 'ur']);
    let sayToken = 0;
    // The word alone (the list, the games), or the word and then its sentence (a review card).
    function sayWord(r, thenSentence) {
        if (typeof speakInLang !== 'function') return;
        const token = ++sayToken;
        const next = thenSentence && r.sentence ? () => { if (token === sayToken) { try { speakInLang(r.sentence, r.lang); } catch (e) {} } } : undefined;
        try { speakInLang(r.word, r.lang, undefined, undefined, next); } catch (e) {}
    }
    function say(r) { sayWord(r, true); }
    function saySentence(r) {
        if (typeof speakInLang !== 'function' || !r.sentence) return;
        ++sayToken;
        try { speakInLang(r.sentence, r.lang); } catch (e) {}
    }
    function stopSpeech() { sayToken++; try { if (typeof cancelSpeech === 'function') cancelSpeech(); } catch (e) {} }

    // ------------------------------------------------------------ the list
    function start(body) {
        const root = el('div', 'mw');
        body.appendChild(root);
        const filters = { q: '', lang: '', book: '', state: '' };
        let alive = true, undo = null;
        view = { mode: 'list', root, filters };

        function renderList() {
            if (!alive) return;
            stopSpeech();
            view.mode = 'list'; view.session = null; view.practice = ''; delete root.dataset.practice; delete root.dataset.step;
            root.replaceChildren();
            const all = [...mwWords.values()];
            const due = myWordsDue();
            // the day: progress toward the goal and the streak
            const head = el('div', 'mw-head');
            const goal = mwGoal(), done = mwDayDone();
            const day = el('div', 'mw-day');
            day.append(el('span', 'mw-today', fill('mwToday', { done, goal })), el('span', 'mw-streak', fill('mwStreak', { n: mwStreak() })));
            const bar = el('div', 'mw-goalbar'); bar.setAttribute('aria-hidden', 'true');
            const fillBar = el('span', 'mw-goalbar-fill'); fillBar.style.width = Math.min(100, Math.round(done / goal * 100)) + '%';
            bar.appendChild(fillBar);
            head.append(day, bar);
            const go = el('button', 'mw-review-btn', due.length ? fill('mwReview', { n: due.length }) : t('mwAllDone'));
            go.type = 'button'; go.disabled = !due.length;
            go.addEventListener('click', () => startSession());
            head.appendChild(go);
            // the daily goal
            const goalRow = el('div', 'mw-goalrow');
            const gl = el('span', 'mw-goal-label', t('mwGoal')); gl.id = 'mw-goal-label';
            const seg = el('div', 'gp-seg mw-goals'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-labelledby', 'mw-goal-label');
            for (const g of MW_GOALS) {
                const b = el('button', 'mw-goal', String(g)); b.type = 'button'; b.dataset.n = String(g);
                b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(g === goal));
                b.addEventListener('click', () => { writeStored(MW_GOAL_KEY, String(g)); renderList(); });
                seg.appendChild(b);
            }
            goalRow.append(gl, seg);
            root.append(head, goalRow);
            // practice: always open, whatever is due
            const practice = el('section', 'mw-practice'); practice.setAttribute('aria-labelledby', 'mw-practice-title');
            const pt = el('h3', 'mw-practice-title', t('mwPractice')); pt.id = 'mw-practice-title';
            practice.append(pt, el('p', 'mw-practice-note', t('mwPracticeHint')));
            const modes = el('div', 'mw-modes');
            const canChoose = choiceLangs().size > 0, learning = all.some(r => !r.learned);
            const canCloze = sentencePool('cloze', 1).length > 0, canBuild = sentencePool('build', 1).length > 0;
            const dict = mwDictProgress();
            const off = { choice: !canChoose, cloze: !canCloze, build: !canBuild, dictation: !canBuild || !dict.open };
            const dictLocked = fill('mwDictLocked', { n: MW_DICT_WORDS, level: MW_DICT_LEVEL, have: Math.min(dict.have, MW_DICT_WORDS) });
            for (const [m, key, icon] of [['cards', 'mwCards', 'i-cards'], ['choice', 'mwChoice', 'i-translate'], ['type', 'mwTyping', 'i-headphones'],
                ['cloze', 'mwCloze', 'i-pen'], ['build', 'mwBuild', 'i-struct'], ['steps', 'mwSteps', 'i-stats'], ['dictation', 'mwDictation', 'i-audio']]) {
                const b = el('button', 'mw-mode'); b.type = 'button'; b.dataset.mode = m;
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'mi'); svg.setAttribute('aria-hidden', 'true');
                const use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', '#' + icon);
                svg.appendChild(use);
                b.append(svg, el('span', '', t(key)));
                b.disabled = !learning || !!off[m];
                if (all.length && !learning) b.title = t('mwAllMastered');
                else if (all.length && m === 'choice' && off[m]) b.title = t('mwNeedWords');
                else if (all.length && m === 'dictation' && canBuild && !dict.open) b.title = dictLocked;
                else if (all.length && off[m]) b.title = t('mwNeedSentences');
                b.addEventListener('click', () => startPractice(m));
                modes.appendChild(b);
            }
            practice.appendChild(modes);
            if (learning && canBuild && !dict.open) practice.appendChild(el('p', 'mw-dict-lock', dictLocked));
            root.appendChild(practice);
            // filters
            const bar2 = el('div', 'mw-filters');
            const q = el('input', 'mw-search'); q.type = 'search'; q.placeholder = t('mwSearch'); q.setAttribute('aria-label', t('mwSearch')); q.value = filters.q;
            q.addEventListener('input', () => { filters.q = q.value; renderRows(); });
            const langs = [...new Set(all.map(r => r.lang))].sort();
            const ls = el('select', 'mw-lang'); ls.setAttribute('aria-label', t('mwAllLangs'));
            ls.appendChild(new Option(t('mwAllLangs'), ''));
            for (const l of langs) ls.appendChild(new Option(LANG_NAMES[l] ? t(LANG_NAMES[l]) : l.toUpperCase(), l));
            ls.value = langs.includes(filters.lang) ? filters.lang : '';
            ls.addEventListener('change', () => { filters.lang = ls.value; renderRows(); });
            const books = [...new Set(all.map(r => r.book).filter(Boolean))].sort((a, b) => a.localeCompare(b));
            const bs = el('select', 'mw-book'); bs.setAttribute('aria-label', t('mwBookFilter'));
            bs.appendChild(new Option(t('mwAllBooks'), ''));
            for (const b of books) bs.appendChild(new Option(b, b));
            bs.value = books.includes(filters.book) ? filters.book : '';
            bs.addEventListener('change', () => { filters.book = bs.value; renderRows(); });
            const ss = el('select', 'mw-state'); ss.setAttribute('aria-label', t('mwStateFilter'));
            for (const [v, key] of [['', 'mwStateAll'], ['learning', 'mwStateLearning'], ['mastered', 'mwStateMastered']]) ss.appendChild(new Option(t(key), v));
            ss.value = filters.state;
            ss.addEventListener('change', () => { filters.state = ss.value; renderRows(); });
            bar2.append(q, ls, bs, ss);
            root.appendChild(bar2);
            const count = el('p', 'mw-count');
            const list = el('ul', 'mw-list');
            const undoBar = el('div', 'mw-undo'); undoBar.hidden = true; undoBar.setAttribute('role', 'status');
            root.append(count, undoBar, list);

            function renderRows() {
                const qn = mwNorm(filters.q);
                const rows = [...mwWords.values()].filter(r => (!filters.lang || r.lang === filters.lang) && (!filters.book || r.book === filters.book)
                    && (!filters.state || (filters.state === 'mastered') === !!r.learned)
                    && (!qn || r.norm.includes(qn) || mwNorm(r.tr).includes(qn)))
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                count.textContent = fill('mwCount', { n: rows.length });
                list.replaceChildren();
                if (!all.length) { list.appendChild(el('li', 'mw-empty', t('mwEmpty'))); return; }
                if (!rows.length) { list.appendChild(el('li', 'mw-empty', t('mwNoMatch'))); return; }
                for (const r of rows.slice(0, 300)) {
                    const li = el('li', 'mw-row'); li.dataset.id = r.id;
                    const top = el('div', 'mw-row-top');
                    const word = el('button', 'mw-word', r.word); word.type = 'button'; word.lang = r.lang;
                    word.setAttribute('aria-label', t('mwSayWord') + ': ' + r.word);
                    word.addEventListener('click', () => sayWord(r, false));
                    const sayBtn = el('button', 'mw-say'); sayBtn.type = 'button'; sayBtn.setAttribute('aria-label', t('mwSayWord') + ': ' + r.word); sayBtn.title = t('mwSayWord');
                    sayBtn.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#i-speak"/></svg>';   // constant markup
                    sayBtn.addEventListener('click', () => sayWord(r, false));
                    top.append(sayBtn, word, el('span', 'mw-tr', r.tr));
                    const del = el('button', 'mw-del'); del.type = 'button'; del.setAttribute('aria-label', t('mwDelete') + ': ' + r.word); del.title = t('mwDelete');
                    del.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#i-close"/></svg>';   // constant markup
                    del.addEventListener('click', () => removeWord(r));
                    top.appendChild(del);
                    li.appendChild(top);
                    if (r.phrase) li.appendChild(phraseNode(r));
                    if (r.sentence) li.appendChild(sentenceNode(r, 'mw-sentence'));
                    const level = r.learned ? t('mwLearned') : r.box ? fill('mwLevel', { n: r.box }) : t('mwNew');
                    const meta = [r.book, fmtDate(r.createdAt), level].filter(Boolean).join(' · ');
                    li.appendChild(el('p', 'mw-meta', meta));
                    // the level as 6 steps, the counts, and «Вже знаю» / «Повернути у вивчення»
                    const prog = el('div', 'mw-progress');
                    const steps = el('span', 'mw-steps'); steps.setAttribute('role', 'img'); steps.setAttribute('aria-label', level);
                    const filled = r.learned ? MW_INTERVALS.length : (r.box || 0);
                    for (let k = 0; k < MW_INTERVALS.length; k++) steps.appendChild(el('span', k < filled ? 'mw-step mw-step-on' : 'mw-step'));
                    if (r.learned) li.classList.add('mw-row-mastered');
                    li.dataset.level = r.learned ? 'done' : String(r.box || 0);   // the colour of the row's edge
                    const know = el('button', 'mw-know', t(r.learned ? 'mwUnmark' : 'mwMarkKnown')); know.type = 'button';
                    know.dataset.on = r.learned ? '1' : '0';
                    know.addEventListener('click', () => myWordsSetMastered(r.id, !r.learned).then(() => renderList()));
                    prog.append(steps, el('span', 'mw-reps', fill('mwReps', { n: r.reviews || 0, ok: mwRightCount(r) })), know);
                    li.appendChild(prog);
                    list.appendChild(li);
                }
            }
            function removeWord(r) {
                if (undo) clearTimeout(undo.timer);
                mwRemove(r.id);
                undoBar.replaceChildren(el('span', '', fill('mwDeleted', { w: r.word })));
                const back = el('button', 'mw-undo-btn', t('mwUndo')); back.type = 'button';
                back.addEventListener('click', () => { clearTimeout(undo?.timer); undo = null; mwPut([r]).then(() => renderList()); });
                undoBar.appendChild(back);
                undoBar.hidden = false;
                undo = { id: r.id, timer: setTimeout(() => { undoBar.hidden = true; undo = null; }, 8000) };
                renderRows();
                // the due count on the button
                const n = myWordsDue().length;
                go.textContent = n ? fill('mwReview', { n }) : t('mwAllDone'); go.disabled = !n;
            }
            view.renderRows = renderRows;
            renderRows();
        }

        // ------------------------------------------------------------ the review session
        function startSession() {
            const queue = myWordsDue().map(r => r.id);
            if (!queue.length) return;
            const session = { queue, i: 0, total: queue.length, again: new Set(), answered: 0, revealed: false };
            view.mode = 'review'; view.session = session;
            showCard();
        }
        function showCard() {
            const s = view.session;
            if (!alive || !s) return;
            stopSpeech();
            root.replaceChildren();
            if (s.i >= s.queue.length) { showSummary(); return; }
            const r = mwWords.get(s.queue[s.i]);
            if (!r) { s.i++; showCard(); return; }
            s.revealed = false;
            const top = el('div', 'mw-rv-top');
            const back = el('button', 'mw-back', t('mwBack')); back.type = 'button';
            back.addEventListener('click', () => renderList());
            top.append(back, el('span', 'mw-rv-progress', fill('mwProgress', { i: Math.min(s.i + 1, s.queue.length), n: s.queue.length })));
            const card = el('div', 'mw-card');
            card.dataset.id = r.id;
            const cw = el('p', 'mw-card-word', r.word); cw.lang = r.lang;
            card.appendChild(cw);
            if (r.sentence) card.appendChild(sentenceNode(r, 'mw-card-sentence'));
            const listen = el('button', 'mw-listen'); listen.type = 'button'; listen.setAttribute('aria-label', t('mwListen')); listen.title = t('mwListen');
            listen.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#i-speak"/></svg>';   // constant markup
            listen.addEventListener('click', () => say(r));
            card.appendChild(listen);
            const answer = el('p', 'mw-card-tr', r.tr); answer.hidden = true;
            card.appendChild(answer);
            const show = el('button', 'mw-show', t('mwShow')); show.type = 'button';
            const grades = el('div', 'mw-grades'); grades.hidden = true;
            for (const [g, key] of [['again', 'mwDontKnow'], ['hard', 'mwHard'], ['know', 'mwKnow']]) {
                const b = el('button', 'mw-grade mw-grade-' + g, t(key)); b.type = 'button'; b.dataset.grade = g;
                b.addEventListener('click', () => grade(r, g));
                grades.appendChild(b);
            }
            show.addEventListener('click', () => { s.revealed = true; answer.hidden = false; show.hidden = true; grades.hidden = false; grades.querySelector('.mw-grade-know').focus(); });
            root.append(top, card, show, grades);
            say(r);
            show.focus();
        }
        async function grade(r, g) {
            const s = view.session;
            if (!s || s.busy) return;
            s.busy = true;
            // practice cards: a word not due today only moves back on «Не знаю»
            if (s.practice && !mwIsDue(r) && g !== 'again') await myWordsPractice(r.id, true);
            else await myWordsAnswer(r.id, g);
            s.answered++;
            // «Не знаю»: once more at the end of this session
            if (g === 'again' && !s.again.has(r.id)) { s.again.add(r.id); s.queue.push(r.id); }
            s.i++; s.busy = false;
            showCard();
        }
        // ------------------------------------------------------------ practice
        // Languages with a word still being learned and at least two different translations (the choice game needs a wrong
        // option; a mastered word may be one).
        function choiceLangs() {
            const by = new Map(), learning = new Set();
            for (const r of mwWords.values()) {
                if (!by.has(r.lang)) by.set(r.lang, new Set());
                by.get(r.lang).add(mwNorm(r.tr));
                if (!r.learned) learning.add(r.lang);
            }
            return new Set([...by].filter(([l, trs]) => trs.size > 1 && learning.has(l)).map(([l]) => l));
        }
        // Languages where «Пропущене слово» has a wrong option: at least two different words.
        function clozeLangs() {
            const by = new Map();
            for (const r of mwWords.values()) { if (!by.has(r.lang)) by.set(r.lang, new Set()); by.get(r.lang).add(r.norm); }
            return new Set([...by].filter(([, ws]) => ws.size > 1).map(([l]) => l));
        }
        // The round of a book-sentence game: due words first, as every practice round, and only words whose sentence fits the game.
        function sentencePool(mode, size = MW_PRACTICE_SIZE) {
            const langs = mode === 'cloze' ? clozeLangs() : null;
            const fits = mode === 'cloze' ? r => langs.has(r.lang) && mwCanCloze(r) : r => !!mwBuildTokens(r);
            return myWordsPracticePool(Infinity).filter(fits).slice(0, size);
        }
        function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
        function startPractice(mode) {
            let pool;
            if (mode === 'choice') {
                const ok = choiceLangs();
                pool = myWordsPracticePool(Infinity).filter(r => ok.has(r.lang)).slice(0, MW_PRACTICE_SIZE);
            } else if (mode === 'cloze' || mode === 'build' || mode === 'dictation') pool = sentencePool(mode);
            else pool = myWordsPracticePool();
            if (!pool.length) return;
            const queue = pool.map(r => r.id);
            view.session = { queue, i: 0, total: queue.length, again: new Set(), answered: 0, correct: 0, revealed: false, practice: mode };
            view.mode = 'practice'; view.practice = mode; root.dataset.practice = mode; delete root.dataset.step;   // the game's colour
            nextPractice();
        }
        function nextPractice() {
            const s = view.session;
            if (!alive || !s) return;
            if (s.practice === 'cards') showCard();
            else if (s.practice === 'choice') showChoice();
            else if (s.practice === 'cloze') showCloze();
            else if (s.practice === 'build') showBuild();
            else if (s.practice === 'dictation') showDictation();
            else if (s.practice === 'steps') showStep();
            else showTyping();
        }
        function practiceTop(s) {
            const top = el('div', 'mw-rv-top');
            const back = el('button', 'mw-back', t('mwBack')); back.type = 'button';
            back.addEventListener('click', () => renderList());
            top.append(back, el('span', 'mw-rv-progress', fill('mwProgress', { i: Math.min(s.i + 1, s.queue.length), n: s.queue.length })));
            return top;
        }
        // The answer of a choice or typing round: counted, scheduled, then a «Далі» button.
        async function practiceAnswer(r, correct, feedback, controls) {
            const s = view.session;
            if (!s || s.busy || s.revealed) return;
            s.busy = true; s.revealed = true;
            feedback.hidden = false;
            await myWordsPractice(r.id, correct);
            s.answered++;
            if (correct) s.correct++;
            else if (!s.again.has(r.id)) { s.again.add(r.id); s.queue.push(r.id); }
            s.busy = false;
            if (!alive || view.session !== s) return;
            const next = el('button', 'mw-next', t('mwNext')); next.type = 'button';
            next.addEventListener('click', () => { s.i++; nextPractice(); });
            controls.replaceChildren(next);
            next.focus();
        }
        function practiceWord() {
            const s = view.session;
            stopSpeech();
            root.replaceChildren();
            while (s.i < s.queue.length && !mwWords.has(s.queue[s.i])) s.i++;
            if (s.i >= s.queue.length) { showSummary(); return null; }
            s.revealed = false;
            return mwWords.get(s.queue[s.i]);
        }
        function speakerButton(r, cls, label, thenSentence) {
            const b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', t(label)); b.title = t(label);
            b.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#i-speak"/></svg>';   // constant markup
            b.addEventListener('click', () => sayWord(r, thenSentence));
            return b;
        }
        // «Сходинки»: the next word's exercise follows its box, so a word answered wrong comes back one step lower.
        function stepCan(r) {
            return { choice: choiceLangs().has(r.lang), cloze: clozeLangs().has(r.lang) && mwCanCloze(r), build: !!mwBuildTokens(r), dictation: !!mwBuildTokens(r) };
        }
        function showStep() {
            const s = view.session;
            while (s.i < s.queue.length && !mwWords.has(s.queue[s.i])) s.i++;
            if (s.i >= s.queue.length) { practiceWord(); return; }
            const r = mwWords.get(s.queue[s.i]), m = mwStepFor(r.box, stepCan(r));
            s.step = m; root.dataset.step = m;
            ({ choice: showChoice, cloze: showCloze, build: showBuild, type: showTyping, dictation: showDictation })[m]();
            const top = root.querySelector('.mw-rv-top');
            if (top && view.session === s && s.queue[s.i] === r.id) {
                const names = { choice: 'mwChoice', cloze: 'mwCloze', build: 'mwBuild', type: 'mwTyping', dictation: 'mwDictation' };
                top.appendChild(el('span', 'mw-ladder-label', fill('mwStepOf', { n: MW_STEPS.indexOf(m) + 1, name: t(names[m]) })));
            }
        }
        // «Вибери переклад»: the word, four translations from the same language
        function showChoice() {
            const s = view.session, r = practiceWord();
            if (!r) return;
            const card = el('div', 'mw-card'); card.dataset.id = r.id;
            const w = el('p', 'mw-card-word', r.word); w.lang = r.lang;
            card.append(w, speakerButton(r, 'mw-listen', 'mwSayWord', false));
            const seen = new Set([mwNorm(r.tr)]), others = [];
            for (const o of shuffle([...mwWords.values()].filter(o => o.lang === r.lang && o.id !== r.id))) {
                const k = mwNorm(o.tr);
                if (seen.has(k)) continue;
                seen.add(k); others.push(o);
                if (others.length === 3) break;
            }
            const feedback = el('p', 'mw-feedback'); feedback.hidden = true; feedback.setAttribute('role', 'status');
            const options = el('div', 'mw-options');
            const controls = el('div', 'mw-controls');
            const buttons = [];
            for (const o of shuffle([r, ...others])) {
                const b = el('button', 'mw-option', o.tr); b.type = 'button'; b.dataset.id = o.id;
                b.addEventListener('click', () => {
                    if (s.revealed) return;
                    const right = o.id === r.id;
                    for (const x of buttons) { x.disabled = true; if (x.dataset.id === r.id) x.classList.add('mw-option-right'); }
                    if (!right) b.classList.add('mw-option-wrong');
                    feedback.textContent = right ? t('mwRight') : fill('mwWrong', { w: r.tr });
                    feedback.classList.toggle('mw-feedback-wrong', !right);
                    practiceAnswer(r, right, feedback, controls);
                });
                buttons.push(b); options.appendChild(b);
            }
            root.append(practiceTop(s), card, options, feedback, controls);
            sayWord(r, false);
            buttons[0].focus();
        }
        // «Почуй і напиши»: the word is spoken, its translation is the hint, the user writes it
        function showTyping() {
            const s = view.session, r = practiceWord();
            if (!r) return;
            const card = el('div', 'mw-card'); card.dataset.id = r.id;
            card.append(el('p', 'mw-card-tr', r.tr), speakerButton(r, 'mw-listen mw-replay', 'mwSayWord', false));
            const form = el('form', 'mw-typeform');
            const input = el('input', 'mw-type'); input.type = 'text'; input.lang = r.lang;
            input.placeholder = t('mwTypeHere'); input.setAttribute('aria-label', t('mwTypeHere'));
            for (const [k, v] of [['autocomplete', 'off'], ['autocapitalize', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false']]) input.setAttribute(k, v);
            const check = el('button', 'mw-check', t('mwCheck')); check.type = 'submit';
            const controls = el('div', 'mw-controls');
            controls.appendChild(check);
            form.append(input, controls);
            const feedback = el('p', 'mw-feedback'); feedback.hidden = true; feedback.setAttribute('role', 'status');
            form.addEventListener('submit', e => {
                e.preventDefault();
                if (s.revealed || !input.value.trim()) return;
                const exact = mwNorm(input.value) === r.norm, close = !exact && mwBare(input.value) === mwBare(r.word);
                const right = exact || close;
                feedback.textContent = exact ? t('mwRight') : fill(close ? 'mwAccents' : 'mwWrong', { w: r.word });
                feedback.classList.toggle('mw-feedback-wrong', !right);
                input.readOnly = true;
                card.appendChild(Object.assign(el('p', 'mw-card-word', r.word), { lang: r.lang }));
                practiceAnswer(r, right, feedback, controls);
            });
            root.append(practiceTop(s), card, form, feedback);
            sayWord(r, false);
            input.focus();
        }

        // «Пропущене слово» (owner 2026-12-12): the book sentence with the word left out and its translation as the hint; four words of
        // the same language to choose from. Then the gap is filled and the whole sentence is said.
        function showCloze() {
            const s = view.session, r = practiceWord();
            if (!r) return;
            const at = mwWordAt(r);
            if (!at) { s.i++; nextPractice(); return; }
            const text = String(r.sentence);
            const card = el('div', 'mw-card'); card.dataset.id = r.id;
            const p = el('p', 'mw-card-sentence mw-cloze'); p.lang = r.lang; p.dir = MW_RTL.has(r.lang) ? 'rtl' : 'ltr';
            const gap = el('span', 'mw-gap', ' '); gap.setAttribute('aria-label', t('mwCloze'));
            p.append(document.createTextNode(text.slice(0, at[0])), gap, document.createTextNode(text.slice(at[1])));
            card.append(p, el('p', 'mw-card-tr mw-hint', r.tr));
            const seen = new Set([r.norm]), others = [];
            for (const o of shuffle([...mwWords.values()].filter(o => o.lang === r.lang && o.id !== r.id))) {
                if (seen.has(o.norm)) continue;
                seen.add(o.norm); others.push(o);
                if (others.length === 3) break;
            }
            const feedback = el('p', 'mw-feedback'); feedback.hidden = true; feedback.setAttribute('role', 'status');
            const options = el('div', 'mw-options');
            const controls = el('div', 'mw-controls');
            const buttons = [];
            for (const o of shuffle([r, ...others])) {
                const b = el('button', 'mw-option', o.word); b.type = 'button'; b.dataset.id = o.id; b.lang = r.lang;
                b.addEventListener('click', () => {
                    if (s.revealed) return;
                    const right = o.id === r.id;
                    for (const x of buttons) { x.disabled = true; if (x.dataset.id === r.id) x.classList.add('mw-option-right'); }
                    if (!right) b.classList.add('mw-option-wrong');
                    gap.textContent = text.slice(at[0], at[1]); gap.removeAttribute('aria-label');
                    gap.classList.add(right ? 'mw-gap-right' : 'mw-gap-shown');
                    feedback.textContent = right ? t('mwRight') : fill('mwWrong', { w: r.word });
                    feedback.classList.toggle('mw-feedback-wrong', !right);
                    saySentence(r);
                    practiceAnswer(r, right, feedback, controls);
                });
                buttons.push(b); options.appendChild(b);
            }
            root.append(practiceTop(s), card, el('p', 'mw-ask', t('mwClozeAsk')), options, feedback, controls);
            buttons[0].focus();
        }
        // «Збери речення» (owner 2026-12-12): the book sentence (a long one cut around the word) as shuffled tiles, tapped in order; a tap
        // on a placed tile puts it back. «Підказка: перше слово» places the first one. Then the sentence is shown and said.
        function showBuild() {
            const s = view.session, r = practiceWord();
            if (!r) return;
            const tk = mwBuildTokens(r);
            if (!tk) { s.i++; nextPractice(); return; }
            const { tokens } = tk, n = tokens.length, dir = MW_RTL.has(r.lang) ? 'rtl' : 'ltr';
            const card = el('div', 'mw-card'); card.dataset.id = r.id;
            const w = el('p', 'mw-card-word', r.word); w.lang = r.lang;
            card.append(w, el('p', 'mw-card-tr', r.tr), speakerButton(r, 'mw-listen', 'mwSayWord', false));
            const line = el('div', 'mw-build-line'); line.lang = r.lang; line.dir = dir;
            const bank = el('div', 'mw-build-bank'); bank.lang = r.lang; bank.dir = dir;
            let order = [...Array(n).keys()];
            for (let k = 0; k < 20; k++) { shuffle(order); if (order.some((v, i) => tokens[v] !== tokens[i])) break; }
            const tiles = order.map((idx, pos) => {
                const b = el('button', 'mw-tile' + (idx === tk.word ? ' mw-tile-word' : ''), tokens[idx]);
                b.type = 'button'; b.dataset.pos = String(pos);
                b.addEventListener('click', () => { if (!s.revealed) move(b); });
                return b;
            });
            bank.append(...tiles);
            const placed = [];
            const tools = el('div', 'mw-build-tools');
            const hint = el('button', 'mw-build-hint', t('mwFirstWord')); hint.type = 'button';
            const again = el('button', 'mw-build-clear', t('mwStartOver')); again.type = 'button';
            tools.append(hint, again);
            const controls = el('div', 'mw-controls');
            const check = el('button', 'mw-check', t('mwCheck')); check.type = 'button';
            controls.appendChild(check);
            const feedback = el('p', 'mw-feedback'); feedback.hidden = true; feedback.setAttribute('role', 'status');
            function refresh() { check.disabled = placed.length !== n; again.disabled = !placed.length; }
            function backToBank(b) {
                placed.splice(placed.indexOf(b), 1);
                const after = [...bank.children].find(x => +x.dataset.pos > +b.dataset.pos);
                bank.insertBefore(b, after || null);
            }
            function move(b) {
                if (b.parentNode === bank) { line.appendChild(b); placed.push(b); } else backToBank(b);
                refresh();
            }
            hint.addEventListener('click', () => {
                if (s.revealed) return;
                for (const b of placed.slice()) backToBank(b);
                const first = tiles.find(b => b.textContent === tokens[0]);
                if (first) move(first);
                hint.disabled = true;
            });
            again.addEventListener('click', () => { if (s.revealed) return; for (const b of placed.slice()) backToBank(b); refresh(); });
            check.addEventListener('click', () => {
                if (s.revealed || placed.length !== n) return;
                const right = placed.every((b, i) => b.textContent === tokens[i]);
                placed.forEach((b, i) => b.classList.add(b.textContent === tokens[i] ? 'mw-tile-right' : 'mw-tile-wrong'));
                for (const b of tiles) b.disabled = true;
                hint.disabled = again.disabled = true; tools.hidden = true;
                feedback.textContent = right ? t('mwRight') : fill('mwWrong', { w: tokens.join(' ') });
                feedback.classList.toggle('mw-feedback-wrong', !right);
                const full = sentenceNode(r, 'mw-card-sentence mw-build-full'); full.lang = r.lang; full.dir = dir;
                card.appendChild(full);
                saySentence(r);
                practiceAnswer(r, right, feedback, controls);
            });
            refresh();
            root.append(practiceTop(s), card, el('p', 'mw-ask', t('mwBuildAsk')), line, bank, tools, feedback, controls);
            (tiles[0] || check).focus();
        }

        // «Диктант» (owner 2026-12-12): the book sentence (a long one cut around the word, as in «Збери речення») is said; the user writes
        // it. The saved word's translation and the number of words are the hints. Then each word of the sentence is marked.
        function showDictation() {
            const s = view.session, r = practiceWord();
            if (!r) return;
            const tk = mwBuildTokens(r);
            if (!tk) { s.i++; nextPractice(); return; }
            const text = tk.tokens.join(' '), dir = MW_RTL.has(r.lang) ? 'rtl' : 'ltr';
            const speak = () => { if (typeof speakInLang !== 'function') return; ++sayToken; try { speakInLang(text, r.lang); } catch (e) {} };
            const card = el('div', 'mw-card'); card.dataset.id = r.id;
            const again = el('button', 'mw-dict-again'); again.type = 'button';
            again.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#i-speak"/></svg>';   // constant markup
            again.appendChild(el('span', '', t('mwListenAgain')));
            again.addEventListener('click', speak);
            card.append(again, el('p', 'mw-card-tr mw-hint', r.tr), el('p', 'mw-dict-count', fill('mwWordCount', { n: tk.tokens.length })));
            const form = el('form', 'mw-typeform');
            const input = el('textarea', 'mw-type mw-dict-input'); input.rows = 3; input.lang = r.lang; input.dir = dir;
            input.placeholder = t('mwDictAsk'); input.setAttribute('aria-label', t('mwDictAsk'));
            for (const [k, v] of [['autocomplete', 'off'], ['autocapitalize', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false']]) input.setAttribute(k, v);
            input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
            const check = el('button', 'mw-check', t('mwCheck')); check.type = 'submit';
            const controls = el('div', 'mw-controls');
            controls.appendChild(check);
            form.append(input, controls);
            const feedback = el('p', 'mw-feedback'); feedback.hidden = true; feedback.setAttribute('role', 'status');
            form.addEventListener('submit', e => {
                e.preventDefault();
                if (s.revealed || !input.value.trim()) return;
                const res = mwDictCheck(text, input.value), right = res.exact || res.close;
                feedback.textContent = res.exact ? t('mwRight') : fill(res.close ? 'mwAccents' : 'mwWrong', { w: text });
                feedback.classList.toggle('mw-feedback-wrong', !right);
                input.readOnly = true;
                const line = el('p', 'mw-card-sentence mw-dict-result'); line.lang = r.lang; line.dir = dir;
                let k = 0;
                tk.tokens.forEach((tok, i) => {
                    if (i) line.appendChild(document.createTextNode(' '));
                    const mark = mwNorm(tok) ? res.marks[k++] : 'ok';   // a lone dash or quote is never a word to write
                    line.appendChild(el('span', 'mw-dict-word mw-dict-' + mark, tok));
                });
                card.appendChild(line);
                speak();
                practiceAnswer(r, right, feedback, controls);
            });
            root.append(practiceTop(s), card, form, feedback);
            speak();
            input.focus();
        }

        function showSummary() {
            const s = view.session;
            view.mode = 'done';
            root.replaceChildren();
            const box = el('div', 'mw-summary');
            const typed = ['choice', 'type', 'cloze', 'build', 'dictation', 'steps'].includes(s.practice);
            box.appendChild(el('p', 'mw-summary-title', typed ? fill('mwPracticeDone', { ok: s.correct, n: s.answered }) : fill('mwSessionDone', { n: s.answered })));
            const goal = mwGoal(), done = mwDayDone();
            box.appendChild(el('p', 'mw-summary-line', done >= goal ? t('mwGoalMet') : fill('mwToday', { done, goal })));
            box.appendChild(el('p', 'mw-summary-line', fill('mwStreak', { n: mwStreak() })));
            const back = el('button', 'mw-review-btn', t('mwBack')); back.type = 'button';
            back.addEventListener('click', () => renderList());
            box.appendChild(back);
            root.appendChild(box);
            back.focus();
        }

        view.renderList = renderList; view.startSession = startSession; view.startPractice = startPractice;
        root.appendChild(el('p', 'mw-count', '…'));
        myWordsLoad().then(() => myWordsBackfill()).catch(() => 0).then(() => { if (alive) renderList(); });
        return { stop() { alive = false; stopSpeech(); if (undo) clearTimeout(undo.timer); view = null; } };
    }

    registerReaderGame({ id: 'words', first: true, icon: 'i-study', chip: '#f59e0b', title: 'mwTitle', desc: 'mwDesc', start,
        badge: () => myWordsDue().length || '', badgeLabel: 'mwDueBadge' });
    myWordsLoad();
    window.readerGameDueWords = myWordsDueWords;   // js/games.js puts these words first
    window.readerGameMasteredWords = myWordsMasteredWords;   // ... and leaves these out

    window.__myWords = {
        cfg: mwCfg, constants: { MW_INTERVALS, MW_GOALS, MW_DB, MW_PRACTICE_SIZE },
        ready: () => myWordsLoad(),
        reload: () => myWordsLoad(true),
        list: () => [...mwWords.values()].map(r => ({ ...r })),
        get: id => (mwWords.get(id) ? { ...mwWords.get(id) } : null),
        due: () => myWordsDue().map(r => r.id),
        dueWords: lang => [...myWordsDueWords(lang)],
        capture: myWordsCapture, answer: myWordsAnswer, practice: myWordsPractice, setMastered: myWordsSetMastered, backfill: myWordsBackfill,
        masteredWords: lang => [...myWordsMasteredWords(lang)], right: id => (mwWords.get(id) ? mwRightCount(mwWords.get(id)) : null),
        pool: n => myWordsPracticePool(n).map(r => r.id),
        buildTokens: id => (mwWords.get(id) ? mwBuildTokens(mwWords.get(id)) : null),
        dictCheck: mwDictCheck, stepFor: mwStepFor, steps: MW_STEPS.slice(),
        dictProgress: mwDictProgress, dictOpenAt: { level: MW_DICT_LEVEL, words: MW_DICT_WORDS },
        setBox: (id, box) => (mwWords.get(id) ? mwPut([{ ...mwWords.get(id), box }]) : null),
        today: mwToday, addDays: mwAddDays, goal: mwGoal, dayDone: mwDayDone, streak: mwStreak,
        view: () => view && { mode: view.mode, queue: view.session ? view.session.queue.slice() : [], i: view.session ? view.session.i : 0,
            answered: view.session ? view.session.answered : 0, revealed: view.session ? view.session.revealed : false,
            practice: view.practice || '', step: view.session ? view.session.step || '' : '', correct: view.session ? view.session.correct || 0 : 0 }
    };
})();
