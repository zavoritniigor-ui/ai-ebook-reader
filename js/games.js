// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== ІГРИ (owner, 2026-12-07: «окремий розділ в головному меню, де ми будемо додавати поступово цікаві ігри») ==========
// The «Ігри» section of the main menu lists every game registered with registerReaderGame(); a tap opens the game in one
// modal <dialog id="games-dialog"> (Escape / ✕ / Android Back close it). A new game is one registerReaderGame({ id, icon,
// chip, title, desc, start(body), visible?() }) call plus its I18N keys: the menu row, the dialog head and closing come from here.
//
// First game, «Пари» (memory): the cards lie face down; two taps turn two cards; a word and its translation stay open,
// anything else turns back. Two language modes, French and English (owner, 2026-12-07); at least 8 pairs (8 / 10 / 12).
// The pairs are the words of the reader's reading statistics (js/learning-stats.js) that were translated one word at a
// time, for review (owner, 2026-12-08), each with the translation saved then (js/translation.js: IndexedDB
// «reader-translations», plus this session's memory cache) into the current translation language, topped up from a
// built-in starter set when there are too few; the game says how many come from the statistics.
// A French or English card says its word aloud when it turns up (speakInLang, js/tts.js; a 🔊 switch turns it off).
// Nothing here makes a network or AI request (speech may use the reader's own voice server). window.__games is the test hook.
const READER_GAMES = [];
// first: true puts the row at the top of the section («Мої слова», js/my-words.js: the word list every game draws from).
function registerReaderGame(game) {
    if (game && game.id && !READER_GAMES.some(g => g.id === game.id)) { if (game.first) READER_GAMES.unshift(game); else READER_GAMES.push(game); }
    renderGamesMenu();
}
function renderGamesMenu() {
    const section = document.getElementById('menu-games');
    if (!section) return;
    section.querySelectorAll('.menu-row[data-game]').forEach(r => r.remove());
    for (const g of READER_GAMES) {
        if (typeof g.visible === 'function' && !g.visible()) continue;   // a game only some may play (js/game-say.js)
        const row = document.createElement('button');
        row.type = 'button'; row.className = 'menu-row'; row.id = 'btn-game-' + g.id; row.dataset.game = g.id;
        row.setAttribute('aria-labelledby', `mr-game-${g.id}-t`); row.setAttribute('aria-describedby', `mr-game-${g.id}-d`);
        // constant markup; the texts go in through textContent
        row.innerHTML = `<span class="mi-chip"><svg class="mi" aria-hidden="true"><use href="#${g.icon}"/></svg></span><span class="mr-text"><span class="mr-title" id="mr-game-${g.id}-t"></span><span class="mr-desc" id="mr-game-${g.id}-d"></span></span><svg class="mi-chev" aria-hidden="true"><use href="#i-chev"/></svg>`;
        row.querySelector('.mi-chip').style.setProperty('--chip', g.chip);
        row.querySelector('.mr-title').textContent = t(g.title);
        row.querySelector('.mr-desc').textContent = t(g.desc);
        // badge(): a short count beside the title, e.g. the words due today (js/my-words.js); '' or 0 shows none.
        const badge = typeof g.badge === 'function' ? String(g.badge() || '') : '';
        if (badge && badge !== '0') {
            const b = document.createElement('span');
            b.className = 'mr-badge'; b.id = `mr-game-${g.id}-b`; b.textContent = badge;
            if (g.badgeLabel) b.setAttribute('aria-label', t(g.badgeLabel).replace('{n}', badge));
            row.querySelector('.mi-chev').before(b);
        }
        row.addEventListener('click', () => openReaderGame(g.id));
        section.appendChild(row);
    }
}
let gamesCurrent = null;
function gamesDialog() {
    let d = document.getElementById('games-dialog');
    if (d.dataset.built) return d;
    d.dataset.built = '1';
    d.innerHTML = `<div class="gm-head"><h2 class="gm-title" id="games-title"></h2><button type="button" class="gm-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div><div class="gm-body"></div>`;
    d.setAttribute('aria-labelledby', 'games-title');
    d.querySelector('.gm-close').addEventListener('click', () => d.close());
    // The close event comes a moment later: a game opened again in between keeps running (it already stopped the old one).
    d.addEventListener('close', () => { if (d.open) return; if (gamesCurrent?.stop) gamesCurrent.stop(); gamesCurrent = null; d.querySelector('.gm-body').replaceChildren(); });
    return d;
}
function openReaderGame(id) {
    const game = READER_GAMES.find(g => g.id === id);
    if (!game) return;
    const d = gamesDialog();
    if (gamesCurrent?.stop) gamesCurrent.stop();
    d.dataset.game = id;
    d.querySelector('.gm-title').textContent = t(game.title);
    d.querySelector('.gm-close').setAttribute('aria-label', t('tClose'));
    const body = d.querySelector('.gm-body');
    body.replaceChildren();
    if (!d.open) d.showModal();
    gamesCurrent = game.start(body) || null;
}
function closeReaderGame() { const d = document.getElementById('games-dialog'); if (d?.open) d.close(); }

(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        mSecGames: L('Ігри', 'Games', 'Jeux', 'Игры', '游戏', '게임', 'खेल', 'Cluichí', 'Juegos', 'ألعاب'),
        gPairs: L('Пари', 'Pairs', 'Paires', 'Пары', '配对', '짝 맞추기', 'जोड़ियाँ', 'Péirí', 'Parejas', 'أزواج'),
        gPairsDesc: L('Знайдіть слово і його переклад серед закритих карток', 'Find a word and its translation among face-down cards',
            'Trouvez un mot et sa traduction parmi les cartes retournées', 'Найдите слово и его перевод среди закрытых карточек',
            '在背面朝上的卡片中找出单词和它的译文', '뒤집힌 카드 속에서 단어와 그 번역을 찾으세요', 'उल्टे पत्तों में शब्द और उसका अनुवाद खोजें',
            'Aimsigh focal agus a aistriúchán i measc cártaí bunoscionn', 'Encuentra una palabra y su traducción entre cartas boca abajo',
            'اعثر على الكلمة وترجمتها بين البطاقات المقلوبة'),
        gpMoves: L('Ходи', 'Moves', 'Coups', 'Ходы', '步数', '시도', 'चालें', 'Bearta', 'Jugadas', 'المحاولات'),
        gpTime: L('Час', 'Time', 'Temps', 'Время', '时间', '시간', 'समय', 'Am', 'Tiempo', 'الوقت'),
        gpPairs: L('Пар', 'Pairs', 'Paires', 'Пар', '对数', '짝', 'जोड़ियाँ', 'Péirí', 'Parejas', 'أزواج'),
        gpOwn: L('Слова з вашої статистики', 'Words from your statistics', 'Mots de vos statistiques', 'Слова из вашей статистики',
            '你统计中的单词', '내 통계의 단어', 'आपके आँकड़ों के शब्द', 'Focail ó do staitisticí', 'Palabras de tus estadísticas', 'كلمات من إحصاءاتك'),
        gpStarter: L('Стартові слова: торкайтеся слів у книзі — гра візьме ваші', 'Starter words: tap words in a book and the game will use yours',
            'Mots de départ : touchez des mots dans un livre, le jeu prendra les vôtres', 'Стартовые слова: касайтесь слов в книге — игра возьмёт ваши',
            '入门单词：在书中点按单词，游戏就会用你的单词', '기본 단어: 책에서 단어를 눌러 보면 게임이 그 단어를 씁니다',
            'शुरुआती शब्द: किताब में शब्दों को छुएँ, खेल आपके शब्द लेगा', 'Focail tosaigh: bain le focail i leabhar agus úsáidfidh an cluiche iad',
            'Palabras de inicio: toca palabras en un libro y el juego usará las tuyas', 'كلمات البداية: المس كلمات في كتاب وستستخدمها اللعبة'),
        gpWin: L('Усі пари знайдено!', 'All pairs found!', 'Toutes les paires trouvées !', 'Все пары найдены!', '全部配对成功！',
            '모든 짝을 찾았어요!', 'सारी जोड़ियाँ मिल गईं!', 'Fuarthas na péirí go léir!', '¡Todas las parejas encontradas!', 'وجدت كل الأزواج!'),
        gpList: L('Ваші пари', 'Your pairs', 'Vos paires', 'Ваши пары', '你的配对', '찾은 짝', 'आपकी जोड़ियाँ', 'Do phéirí', 'Tus parejas', 'أزواجك'),
        gpFromSentences: L('з перекладених речень', 'from translated sentences', 'des phrases traduites', 'из переведённых предложений', '来自翻译过的句子',
            '번역한 문장에서', 'अनुवादित वाक्यों से', 'ó abairtí aistrithe', 'de frases traducidas', 'من جمل مترجمة'),
        gpBest: L('Найкраще', 'Best', 'Record', 'Лучший', '最佳', '최고', 'सर्वश्रेष्ठ', 'Is fearr', 'Mejor', 'الأفضل'),
        gpAgain: L('Ще раз', 'Play again', 'Rejouer', 'Ещё раз', '再玩一次', '다시 하기', 'फिर से', 'Arís', 'Otra vez', 'مرة أخرى'),
        gpLang: L('Мова слів', 'Word language', 'Langue des mots', 'Язык слов', '单词语言', '단어 언어', 'शब्दों की भाषा', 'Teanga na bhfocal', 'Idioma de las palabras', 'لغة الكلمات'),
        gpFrench: L('Французька', 'French', 'Français', 'Французский', '法语', '프랑스어', 'फ़्रेंच', 'Fraincis', 'Francés', 'الفرنسية'),
        gpEnglish: L('Англійська', 'English', 'Anglais', 'Английский', '英语', '영어', 'अंग्रेज़ी', 'Béarla', 'Inglés', 'الإنجليزية'),
        gpSound: L('Озвучувати слова', 'Say the words aloud', 'Prononcer les mots', 'Озвучивать слова', '朗读单词', '단어 읽어 주기', 'शब्द बोलकर सुनाएँ', 'Abair na focail os ard', 'Pronunciar las palabras', 'نطق الكلمات'),
        gpTopUp: L('решту додано зі стартових', 'the rest are starter words', 'le reste vient des mots de départ', 'остальное из стартовых', '其余为入门单词', '나머지는 기본 단어', 'बाकी शुरुआती शब्द हैं', 'focail tosaigh an chuid eile', 'el resto son palabras de inicio', 'الباقي من كلمات البداية'),
        gpMatch: L('Пара', 'Pair', 'Paire', 'Пара', '配对', '짝', 'जोड़ी', 'Péire', 'Pareja', 'زوج'),
        gpCard: L('Закрита картка', 'Face-down card', 'Carte retournée', 'Закрытая карточка', '背面朝上的卡片', '뒤집힌 카드',
            'उल्टा पत्ता', 'Cárta bunoscionn', 'Carta boca abajo', 'بطاقة مقلوبة')
    });

    const GP_SIZES = [8, 10, 12];             // pairs on the table: 16, 20 or 24 cards (4 columns); owner: «не менше 8 пар»
    const GP_LANGS = ['fr', 'en'];            // the two modes: the language of the word cards
    const GP_POOL = 60;                       // the newest this many own words are the pool a game draws from
    const GP_SIZE_KEY = 'reader_game_pairs_size', GP_BEST_KEY = 'reader_game_pairs_best';
    const GP_LANG_KEY = 'reader_game_pairs_lang', GP_SOUND_KEY = 'reader_game_pairs_sound';   // sound: '0' = off
    // mismatchMs 0: a wrong pair stays open until the next tap (owner, 2026-12-08: the words closed «тут же», too fast to read
    // and remember); a number > 0 turns it back by itself after that many ms. winMs: the pause before the result shows.
    const cfg = { mismatchMs: 0, winMs: 700 };
    // Card backs (owner, 2026-12-08: «кольори, щоб допомагало запам'ятовувати рамки із словом, які закрилися»): each place on the
    // table has its own colour and sign, unrelated to the word under it, so «the word was on the orange star» is easy to remember.
    // Colour and sign are chosen apart: no two of the 24 places share both, and neighbours (left/right, up/down) never share
    // a colour or a sign (place i, row r of a 4-column table: colour (3i + r) % 8, sign (5i + 2r) % 8).
    const GP_COLORS = ['#ef6c57', '#f2a93b', '#e9c84a', '#5bbf72', '#3fb3c9', '#5b8def', '#9a6cf0', '#e2679f'];
    const GP_SIGNS = ['●', '▲', '■', '★', '◆', '♥', '✚', '☾'];
    const backOf = i => { const r = Math.floor(i / 4); return [GP_COLORS[(i * 3 + r) % 8], GP_SIGNS[(i * 5 + r * 2) % 8]]; };

    // Starter words: {lang: word} rows; the mode's language → the translation language (every translation language has its column).
    const STARTER = [
        { fr: 'maison', en: 'house', uk: 'будинок', ru: 'дом', es: 'casa', de: 'Haus', zh: '房子', ko: '집', hi: 'घर', ga: 'teach', ar: 'بيت', fa: 'خانه' },
        { fr: 'livre', en: 'book', uk: 'книга', ru: 'книга', es: 'libro', de: 'Buch', zh: '书', ko: '책', hi: 'किताब', ga: 'leabhar', ar: 'كتاب', fa: 'کتاب' },
        { fr: 'arbre', en: 'tree', uk: 'дерево', ru: 'дерево', es: 'árbol', de: 'Baum', zh: '树', ko: '나무', hi: 'पेड़', ga: 'crann', ar: 'شجرة', fa: 'درخت' },
        { fr: 'soleil', en: 'sun', uk: 'сонце', ru: 'солнце', es: 'sol', de: 'Sonne', zh: '太阳', ko: '해', hi: 'सूरज', ga: 'grian', ar: 'شمس', fa: 'خورشید' },
        { fr: 'eau', en: 'water', uk: 'вода', ru: 'вода', es: 'agua', de: 'Wasser', zh: '水', ko: '물', hi: 'पानी', ga: 'uisce', ar: 'ماء', fa: 'آب' },
        { fr: 'pain', en: 'bread', uk: 'хліб', ru: 'хлеб', es: 'pan', de: 'Brot', zh: '面包', ko: '빵', hi: 'रोटी', ga: 'arán', ar: 'خبز', fa: 'نان' },
        { fr: 'chien', en: 'dog', uk: 'собака', ru: 'собака', es: 'perro', de: 'Hund', zh: '狗', ko: '개', hi: 'कुत्ता', ga: 'madra', ar: 'كلب', fa: 'سگ' },
        { fr: 'chat', en: 'cat', uk: 'кіт', ru: 'кот', es: 'gato', de: 'Katze', zh: '猫', ko: '고양이', hi: 'बिल्ली', ga: 'cat', ar: 'قطة', fa: 'گربه' },
        { fr: 'mer', en: 'sea', uk: 'море', ru: 'море', es: 'mar', de: 'Meer', zh: '海', ko: '바다', hi: 'समुद्र', ga: 'farraige', ar: 'بحر', fa: 'دریا' },
        { fr: 'ville', en: 'city', uk: 'місто', ru: 'город', es: 'ciudad', de: 'Stadt', zh: '城市', ko: '도시', hi: 'शहर', ga: 'cathair', ar: 'مدينة', fa: 'شهر' },
        { fr: 'ami', en: 'friend', uk: 'друг', ru: 'друг', es: 'amigo', de: 'Freund', zh: '朋友', ko: '친구', hi: 'दोस्त', ga: 'cara', ar: 'صديق', fa: 'دوست' },
        { fr: 'nuit', en: 'night', uk: 'ніч', ru: 'ночь', es: 'noche', de: 'Nacht', zh: '夜晚', ko: '밤', hi: 'रात', ga: 'oíche', ar: 'ليل', fa: 'شب' },
        { fr: 'fleur', en: 'flower', uk: 'квітка', ru: 'цветок', es: 'flor', de: 'Blume', zh: '花', ko: '꽃', hi: 'फूल', ga: 'bláth', ar: 'زهرة', fa: 'گل' },
        { fr: 'pomme', en: 'apple', uk: 'яблуко', ru: 'яблоко', es: 'manzana', de: 'Apfel', zh: '苹果', ko: '사과', hi: 'सेब', ga: 'úll', ar: 'تفاحة', fa: 'سیب' },
        { fr: 'route', en: 'road', uk: 'дорога', ru: 'дорога', es: 'camino', de: 'Straße', zh: '路', ko: '길', hi: 'सड़क', ga: 'bóthar', ar: 'طريق', fa: 'جاده' },
        { fr: 'lune', en: 'moon', uk: 'місяць', ru: 'луна', es: 'luna', de: 'Mond', zh: '月亮', ko: '달', hi: 'चाँद', ga: 'gealach', ar: 'قمر', fa: 'ماه' },
        { fr: 'fenêtre', en: 'window', uk: 'вікно', ru: 'окно', es: 'ventana', de: 'Fenster', zh: '窗户', ko: '창문', hi: 'खिड़की', ga: 'fuinneog', ar: 'نافذة', fa: 'پنجره' },
        { fr: 'oiseau', en: 'bird', uk: 'птах', ru: 'птица', es: 'pájaro', de: 'Vogel', zh: '鸟', ko: '새', hi: 'चिड़िया', ga: 'éan', ar: 'طائر', fa: 'پرنده' },
        { fr: 'porte', en: 'door', uk: 'двері', ru: 'дверь', es: 'puerta', de: 'Tür', zh: '门', ko: '문', hi: 'दरवाज़ा', ga: 'doras', ar: 'باب', fa: 'در' },
        { fr: 'table', en: 'table', uk: 'стіл', ru: 'стол', es: 'mesa', de: 'Tisch', zh: '桌子', ko: '탁자', hi: 'मेज़', ga: 'bord', ar: 'طاولة', fa: 'میز' },
        { fr: 'main', en: 'hand', uk: 'рука', ru: 'рука', es: 'mano', de: 'Hand', zh: '手', ko: '손', hi: 'हाथ', ga: 'lámh', ar: 'يد', fa: 'دست' },
        { fr: 'cheval', en: 'horse', uk: 'кінь', ru: 'лошадь', es: 'caballo', de: 'Pferd', zh: '马', ko: '말', hi: 'घोड़ा', ga: 'capall', ar: 'حصان', fa: 'اسب' },
        { fr: 'neige', en: 'snow', uk: 'сніг', ru: 'снег', es: 'nieve', de: 'Schnee', zh: '雪', ko: '눈', hi: 'बर्फ़', ga: 'sneachta', ar: 'ثلج', fa: 'برف' },
        { fr: 'pluie', en: 'rain', uk: 'дощ', ru: 'дождь', es: 'lluvia', de: 'Regen', zh: '雨', ko: '비', hi: 'बारिश', ga: 'báisteach', ar: 'مطر', fa: 'باران' },
        { fr: 'jardin', en: 'garden', uk: 'сад', ru: 'сад', es: 'jardín', de: 'Garten', zh: '花园', ko: '정원', hi: 'बगीचा', ga: 'gairdín', ar: 'حديقة', fa: 'باغ' },
        { fr: 'lait', en: 'milk', uk: 'молоко', ru: 'молоко', es: 'leche', de: 'Milch', zh: '牛奶', ko: '우유', hi: 'दूध', ga: 'bainne', ar: 'حليب', fa: 'شیر' },
        { fr: 'école', en: 'school', uk: 'школа', ru: 'школа', es: 'escuela', de: 'Schule', zh: '学校', ko: '학교', hi: 'स्कूल', ga: 'scoil', ar: 'مدرسة', fa: 'مدرسه' },
        { fr: 'enfant', en: 'child', uk: 'дитина', ru: 'ребёнок', es: 'niño', de: 'Kind', zh: '孩子', ko: '아이', hi: 'बच्चा', ga: 'páiste', ar: 'طفل', fa: 'کودک' },
        { fr: 'voiture', en: 'car', uk: 'автомобіль', ru: 'машина', es: 'coche', de: 'Auto', zh: '汽车', ko: '자동차', hi: 'गाड़ी', ga: 'carr', ar: 'سيارة', fa: 'ماشین' },
        { fr: 'montagne', en: 'mountain', uk: 'гора', ru: 'гора', es: 'montaña', de: 'Berg', zh: '山', ko: '산', hi: 'पहाड़', ga: 'sliabh', ar: 'جبل', fa: 'کوه' },
        { fr: 'étoile', en: 'star', uk: 'зірка', ru: 'звезда', es: 'estrella', de: 'Stern', zh: '星星', ko: '별', hi: 'तारा', ga: 'réalta', ar: 'نجمة', fa: 'ستاره' },
        { fr: 'poisson', en: 'fish', uk: 'риба', ru: 'рыба', es: 'pez', de: 'Fisch', zh: '鱼', ko: '물고기', hi: 'मछली', ga: 'iasc', ar: 'سمكة', fa: 'ماهی' },
        { fr: 'forêt', en: 'forest', uk: 'ліс', ru: 'лес', es: 'bosque', de: 'Wald', zh: '森林', ko: '숲', hi: 'जंगल', ga: 'foraois', ar: 'غابة', fa: 'جنگل' },
        { fr: 'cœur', en: 'heart', uk: 'серце', ru: 'сердце', es: 'corazón', de: 'Herz', zh: '心', ko: '마음', hi: 'दिल', ga: 'croí', ar: 'قلب', fa: 'قلب' },
        { fr: 'feu', en: 'fire', uk: 'вогонь', ru: 'огонь', es: 'fuego', de: 'Feuer', zh: '火', ko: '불', hi: 'आग', ga: 'tine', ar: 'نار', fa: 'آتش' },
        { fr: 'clé', en: 'key', uk: 'ключ', ru: 'ключ', es: 'llave', de: 'Schlüssel', zh: '钥匙', ko: '열쇠', hi: 'चाबी', ga: 'eochair', ar: 'مفتاح', fa: 'کلید' }
    ];

    const lc = s => String(s || '').toLocaleLowerCase();
    // at least two letters: a lone letter («o», «a») is no word to learn and its saved «translation» is noise (owner's screenshot, 2026-12-08)
    const isWord = w => /^[\p{L}\p{M}][\p{L}\p{M}'’-]{1,29}$/u.test(w) && (w.match(/[\p{L}]/gu) || []).length >= 2;
    // The plain main translation of a saved value: the AI's own text, or the popup HTML (parsed inert) without its notes and extras.
    function plainTranslation(v) {
        if (v && typeof v === 'object' && typeof v.translation === 'string') return v.translation;
        const html = typeof v === 'string' ? v : (v && typeof v.html === 'string' ? v.html : '');
        if (!html) return '';
        const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
        doc.querySelectorAll('.tt-extra, .tt-note, .tt-context, .tt-ai-line').forEach(n => n.remove());
        return doc.body.textContent || '';
    }
    // A card holds a short answer: the first meaning, no notes in brackets, at most 3 words / 26 characters.
    function shortTranslation(s) {
        let v = String(s || '').replace(/\s+/g, ' ').trim();
        v = v.split(/[;(\[\n/]|\s[—–-]\s/)[0].trim();
        if (v.length > 18 && v.includes(',')) v = v.split(',')[0].trim();
        v = v.replace(/^[«"“„'‘]+|[»"”'’.,:!?…]+$/g, '').trim();
        return v && v.length <= 26 && v.split(' ').length <= 3 ? v : '';
    }
    // 'fr>uk|maison@context' → { src: 'fr', tgt: 'uk', word: 'maison' }; phrases ('complete-v3|…') are not words.
    function parseKey(k) {
        const m = /^([a-z]{2,3})>([a-z]{2,3}(?:-[a-z]+)?)\|([^@]+)@?/i.exec(String(k || ''));
        if (!m) return null;
        const word = m[3].trim();
        return isWord(word) ? { src: m[1].toLowerCase(), tgt: m[2].toLowerCase(), word } : null;
    }
    function readSavedTranslations() {
        return new Promise(resolve => {
            if (typeof indexedDB === 'undefined') { resolve([]); return; }
            let done = false;
            const finish = v => { if (!done) { done = true; resolve(v); } };
            setTimeout(() => finish([]), 1500);
            try {
                const req = indexedDB.open('reader-translations', 1);
                req.onupgradeneeded = () => { const st = req.result.createObjectStore('tr', { keyPath: 'k' }); st.createIndex('at', 'at'); };
                req.onerror = () => finish([]);
                req.onsuccess = () => {
                    const db = req.result;
                    try {
                        const all = db.transaction('tr').objectStore('tr').getAll();
                        all.onsuccess = () => { finish(all.result || []); db.close(); };
                        all.onerror = () => { finish([]); db.close(); };
                    } catch (e) { finish([]); db.close(); }
                };
            } catch (e) { finish([]); }
        });
    }
    // The words of the reading statistics (js/learning-stats.js, every book): normalized word → { at: latest help, single: it
    // was translated one word at a time (source 'word_tap'), langs }. Owner, 2026-12-08: «для ігри пари слів потрібно
    // використовувати ті слова, які попали в статистику, з яких піднімався переклад з окремих слів. Це для повторення слів.»
    function statsWords() {
        const prefix = typeof LEARNING_STATS_PREFIX === 'string' ? LEARNING_STATS_PREFIX : 'reader_learning_stats_v1:';
        const out = new Map();
        const take = book => {
            for (const recs of Object.values(book?.scopes || {})) for (const r of Object.values(recs || {})) {
                if (!r || !r.normalized || !Array.isArray(r.sources)) continue;
                const w = lc(r.normalized), at = Number(r.at) || 0, single = r.sources.includes('word_tap');
                const e = out.get(w) || { at: 0, single: false, langs: new Set() };
                e.at = Math.max(e.at, at); e.single = e.single || single;
                if (r.lang) e.langs.add(String(r.lang).slice(0, 2));
                out.set(w, e);
            }
        };
        let keys = [];
        try { keys = Object.keys(localStorage).filter(k => k.startsWith(prefix)); } catch (e) {}
        for (const k of keys) { try { take(JSON.parse(readStored(k) || 'null')); } catch (e) {} }
        if (typeof learningStatsBook === 'object') take(learningStatsBook);   // the open book, in case it is not saved yet
        return out;
    }
    // A word of a translated sentence has no translation of its own: the reader's saved one when the word was also looked up
    // elsewhere, otherwise the offline dictionary's first meaning (js/offline-dict.js, only when installed; never a network
    // request). The dictionary also tells function words («le», «dans», «qui») apart: those are no words to learn.
    async function sentenceDict(src, tgt) {
        if (typeof offlineDictLoad !== 'function' || typeof offlineDictLookup !== 'function') return null;
        try { return await offlineDictLoad(src, tgt); } catch (e) { return null; }
    }
    function dictMeaning(d, word) {
        let entries = [];
        try { entries = offlineDictLookup(d, word) || []; } catch (e) { return { skip: false, tr: '' }; }
        const content = typeof OFFLINE_DICT_CONTENT !== 'undefined' ? OFFLINE_DICT_CONTENT : ['N', 'V', 'A', 'ADV'];
        const own = entries.filter(e => content.includes(e.pos));
        if (entries.length && !own.length) return { skip: true, tr: '' };
        for (const e of own) for (const m of e.meanings) {
            const tr = shortTranslation(String(m.uk || '').split(/[,|]/)[0]);
            if (tr) return { skip: false, tr };
        }
        return { skip: false, tr: '' };
    }
    const GP_FUNCTION_WORDS = new Set(('le la les un une des du de au aux et ou mais donc car ni que qui quoi dont où ce cet cette ces il elle ils elles on je tu nous vous '
        + 'me te se lui leur y en ne pas plus son sa ses mon ma mes ton ta tes notre nos votre vos est sont été être avoir ai as a ont dans sur sous par pour avec sans '
        + 'the an and or but of to in on at by for with from as is are was were be been it its he she they we you his her their our this that these those not no do does did '
        + 'have has had will would can could shall should may might must than then there here which who whom whose what when where why how').split(' '));
    // The reader's own pairs into the translation language, latest first, one per word and per translation:
    // first the words of the statistics translated one at a time (with the translation saved then); when those are too few
    // for a table, the words of translated sentences and phrases (owner, 2026-12-08: «якщо статистика із окремими словами
    // замала для гри, то використовувати вже слова із перекладених речень»).
    async function ownPairs(src, limit = GP_POOL) {
        const tgt = state.targetLang, stats = statsWords();
        const entries = (await readSavedTranslations()).map(e => ({ k: e.k, v: e.v, at: e.at || 0 }));
        const mem = state.translationCache && typeof state.translationCache === 'object' ? state.translationCache : {};
        for (const k of Object.keys(mem)) entries.push({ k, v: mem[k], at: Date.now() });
        entries.sort((a, b) => b.at - a.at);
        const saved = new Map();   // word → its newest saved translation into tgt
        for (const e of entries) {
            const key = parseKey(e.k);
            if (!key || key.src !== src || key.tgt !== tgt || saved.has(lc(key.word))) continue;
            let tr = '';
            try { tr = shortTranslation(plainTranslation(e.v)); } catch (err) { tr = ''; }
            if (tr && lc(tr) !== lc(key.word)) saved.set(lc(key.word), { word: key.word, tr });
        }
        const out = [], words = new Set(), trs = new Set();
        // Words of «Мої слова» (js/my-words.js) due for review today come first, the newest first among them; the rest keep
        // the owner's order above. Only the order changes: the words are still the statistics' single looked-up words.
        // (a registration hook: js/my-words.js sets window.readerGameDueWords, so this file does not depend on it)
        const due = typeof window.readerGameDueWords === 'function' ? window.readerGameDueWords(src) : new Set();
        // A word mastered there is not played again (owner 2026-12-11: «Після досягнення рівня засвоєння слово більше не повторювати»).
        const mastered = typeof window.readerGameMasteredWords === 'function' ? window.readerGameMasteredWords(src) : new Set();
        const add = (word, tr, at, from) => {
            if (words.has(lc(word)) || trs.has(lc(tr)) || mastered.has(lc(word))) return;
            words.add(lc(word)); trs.add(lc(tr));
            out.push({ word, tr, src, tgt, at, from, sentence: from === 'sentence', due: due.has(lc(word)) });
        };
        const byTime = [...stats.entries()].sort((a, b) => b[1].at - a[1].at);
        const singlesOrder = due.size ? byTime.filter(([w]) => due.has(w)).concat(byTime.filter(([w]) => !due.has(w))) : byTime;
        for (const [w, e] of singlesOrder) {
            if (out.length >= limit) break;
            const s = e.single && saved.get(w);
            if (s) add(s.word, s.tr, e.at, 'word');
        }
        const singles = out.length;
        if (singles < Math.max(...GP_SIZES)) {
            let d;   // loaded only when needed
            for (const [w, e] of byTime) {
                if (out.length >= limit) break;
                if (e.single || words.has(w) || !isWord(w) || GP_FUNCTION_WORDS.has(w) || w.length < 3) continue;
                if (e.langs.size && !e.langs.has(src)) continue;
                const s = saved.get(w);
                if (s) { add(s.word, s.tr, e.at, 'sentence'); continue; }
                if (d === undefined) d = await sentenceDict(src, tgt);
                if (!d) continue;
                const m = dictMeaning(d, w);
                if (!m.skip && m.tr && lc(m.tr) !== w) add(w, m.tr, e.at, 'sentence');
            }
        }
        return out;
    }
    // For other games (js/game-spell.js): the reader's own words of a language, newest first, as [{ word, tr, src, tgt, at,
    // from: 'word' | 'sentence' }] — the same list «Пари» plays with.
    window.readerGameWords = (src, limit) => ownPairs(src, limit).then(list => list.map(({ sentence, due, ...p }) => p)).catch(() => []);
    // Starter pairs of the mode's language, without a word or a translation the reader's own pairs already hold.
    function starterPairs(src, own) {
        const tgt = STARTER[0][state.targetLang] && state.targetLang !== src ? state.targetLang : (src === 'en' ? 'fr' : 'en');   // never Ukrainian by default (owner, 2026-12-20)
        const words = new Set(own.map(p => lc(p.word))), trs = new Set(own.map(p => lc(p.tr)));
        return STARTER.map(r => ({ word: r[src], tr: r[tgt], src, tgt, starter: true })).filter(p => !words.has(lc(p.word)) && !trs.has(lc(p.tr)));
    }
    function defaultLang() {
        const stored = readStored(GP_LANG_KEY);
        if (GP_LANGS.includes(stored)) return stored;
        const book = typeof pageLang === 'function' && state.format ? String(pageLang()).slice(0, 2) : '';
        return GP_LANGS.includes(book) ? book : 'fr';
    }
    const soundOn = () => readStored(GP_SOUND_KEY) !== '0';
    function sayWord(c) {
        if (!soundOn() || c.kind !== 'word' || typeof speakInLang !== 'function') return;
        try { speakInLang(c.text, c.lang); } catch (e) {}
    }
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    function readBest() { try { const v = JSON.parse(readStored(GP_BEST_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
    const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

    const GP_MIN_FONT = 9, GP_WHOLE_FONT = 11;
    // offsetWidth/offsetHeight ignore the card's flip transform, so a face-down card is measured like an open one.
    // First the whole word, smaller down to GP_WHOLE_FONT; a word still too long («malheureusement» on a 12-pair phone table)
    // is then hyphenated (.gp-break) and made smaller again, down to GP_MIN_FONT.
    function fitText(front) {
        const txt = front.firstElementChild;
        if (!txt) return;
        txt.style.fontSize = ''; txt.classList.remove('gp-break');
        const cs = getComputedStyle(front);
        const w = front.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const h = front.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        if (w <= 0 || h <= 0) return;
        const base = parseFloat(getComputedStyle(txt).fontSize);
        const over = () => txt.offsetWidth > w || txt.offsetHeight > h;
        const shrink = min => { let size = base; while (over() && size - 0.5 >= min) { size -= 0.5; txt.style.fontSize = size + 'px'; } };
        shrink(GP_WHOLE_FONT);
        if (!over()) return;
        txt.style.fontSize = ''; txt.classList.add('gp-break');
        shrink(GP_MIN_FONT);
    }
    let game = null;   // the running game (test hook reads it)
    function startPairs(body) {
        const root = document.createElement('div');
        root.className = 'gp';
        root.innerHTML = `<div class="gp-bar gp-bar-top"><div class="gp-langs gp-seg" role="radiogroup"></div><button type="button" class="gp-sound" aria-pressed="true"></button></div><div class="gp-bar"><div class="gp-sizes gp-seg" role="radiogroup"></div><div class="gp-stats"><span class="gp-stat"><span class="gp-k gp-k-moves"></span> <b class="gp-moves">0</b></span><span class="gp-stat"><span class="gp-k gp-k-time"></span> <b class="gp-time">0:00</b></span></div></div><p class="gp-source"></p><div class="gp-progress" aria-hidden="true"><span class="gp-progress-bar"></span></div><div class="gp-grid"></div><div class="gp-confetti" aria-hidden="true"></div><div class="gp-win" hidden><p class="gp-win-title"></p><p class="gp-win-line"></p><p class="gp-list-title"></p><ol class="gp-list"></ol><button type="button" class="gp-again"></button></div><p class="gm-sr gp-live" aria-live="polite"></p>`;
        body.appendChild(root);
        const $ = s => root.querySelector(s);
        $('.gp-sizes').setAttribute('aria-label', t('gpPairs'));
        $('.gp-k-moves').textContent = t('gpMoves');
        $('.gp-k-time').textContent = t('gpTime');
        $('.gp-again').textContent = t('gpAgain');
        let size = Number(readStored(GP_SIZE_KEY)) || GP_SIZES[0];
        if (!GP_SIZES.includes(size)) size = GP_SIZES[0];
        let lang = defaultLang();
        $('.gp-langs').setAttribute('aria-label', t('gpLang'));
        for (const l of GP_LANGS) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'gp-lang'; b.setAttribute('role', 'radio'); b.dataset.lang = l;
            b.textContent = t(l === 'fr' ? 'gpFrench' : 'gpEnglish');
            b.addEventListener('click', () => { if (lang === l) return; lang = l; writeStored(GP_LANG_KEY, l); load(); });
            $('.gp-langs').appendChild(b);
        }
        const sound = $('.gp-sound');
        const syncSound = () => { sound.setAttribute('aria-pressed', String(soundOn())); sound.textContent = soundOn() ? '🔊' : '🔇'; sound.setAttribute('aria-label', t('gpSound')); sound.title = t('gpSound'); };
        sound.addEventListener('click', () => { writeStored(GP_SOUND_KEY, soundOn() ? '0' : '1'); syncSound(); });
        syncSound();
        for (const n of GP_SIZES) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'gp-size'; b.setAttribute('role', 'radio'); b.dataset.n = n;
            b.textContent = String(n);
            b.setAttribute('aria-label', `${t('gpPairs')}: ${n}`);
            b.addEventListener('click', () => { size = n; writeStored(GP_SIZE_KEY, String(n)); deal(); });
            $('.gp-sizes').appendChild(b);
        }
        $('.gp-again').addEventListener('click', () => deal());
        let pool = null, ownCount = 0, tick = 0, alive = true, loads = 0;

        function stopClock() { clearInterval(tick); tick = 0; }
        function showTime() { if (game) $('.gp-time').textContent = fmtTime((game.endedAt || Date.now()) - (game.startedAt || Date.now())); }
        function deal() {
            if (!alive || !pool) return;
            stopClock();
            clearTimeout(game?.flipBack);
            root.querySelectorAll('.gp-size').forEach(b => b.setAttribute('aria-checked', String(Number(b.dataset.n) === size)));
            root.querySelectorAll('.gp-lang').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lang === lang)));
            const n = Math.min(size, pool.length);
            // The reader's own words first (a random choice among them), the starter words only fill what is missing.
            // Single looked-up words first, then words of translated sentences, the starter words only fill what is missing.
            // Words due for review in «Мої слова» (js/my-words.js) go on the table before the other single looked-up words.
            const own = shuffle(pool.filter(p => !p.starter && !p.sentence && p.due)).concat(shuffle(pool.filter(p => !p.starter && !p.sentence && !p.due)),
                shuffle(pool.filter(p => p.sentence)));
            const extra = shuffle(pool.filter(p => p.starter));
            const chosen = own.slice(0, n).concat(extra.slice(0, Math.max(0, n - own.length)));
            const fromSent = chosen.filter(p => p.sentence).length, single = chosen.filter(p => !p.starter && !p.sentence).length;
            $('.gp-source').textContent = ownCount ? `${t('gpOwn')}: ${single}` + (fromSent ? ` · ${t('gpFromSentences')}: ${fromSent}` : '')
                + (ownCount < n ? ` · ${t('gpTopUp')}` : '') : t('gpStarter');
            const cards = shuffle(chosen.flatMap((p, i) => [{ pair: i, kind: 'word', text: p.word, lang: p.src }, { pair: i, kind: 'tr', text: p.tr, lang: p.tgt || state.targetLang }]));
            game = { size: n, lang, pairs: chosen, cards, open: [], matched: new Set(), found: [], moves: 0, startedAt: 0, endedAt: 0, flipBack: 0,
                own: chosen.filter(p => !p.starter).length };
            const grid = $('.gp-grid');
            grid.replaceChildren();
            grid.dataset.count = String(cards.length);
            cards.forEach((c, i) => {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'gp-card'; b.dataset.i = i; b.dataset.kind = c.kind;
                b.innerHTML = '<span class="gp-inner"><span class="gp-face gp-back" aria-hidden="true"></span><span class="gp-face gp-front"></span></span>';
                const [color, sign] = backOf(i), back = b.querySelector('.gp-back');
                back.style.setProperty('--gp-back', color); back.dataset.sign = sign;
                const front = b.querySelector('.gp-front'), txt = document.createElement('span');
                txt.className = 'gp-txt'; txt.textContent = c.text; front.lang = c.lang;
                front.appendChild(txt);
                b.setAttribute('aria-label', t('gpCard'));
                b.addEventListener('click', () => flip(i));
                c.el = b;
                grid.appendChild(b);
            });
            $('.gp-moves').textContent = '0'; $('.gp-time').textContent = '0:00';
            $('.gp-win').hidden = true; grid.hidden = false;
            $('.gp-confetti').replaceChildren();
            progress();
            fitAll();
        }
        // Every word inside its card's frame (owner, 2026-12-07: «на телефоні слова не видаються в рамку»): a word is never cut
        // in the middle; a text too wide or too tall for its card gets a smaller font, down to GP_MIN_FONT.
        function fitAll() { root.querySelectorAll('.gp-front').forEach(fitText); }
        const onResize = () => { if (alive) fitAll(); };
        window.addEventListener('resize', onResize);
        root._unbind = () => window.removeEventListener('resize', onResize);
        function progress() { const g = game; $('.gp-progress-bar').style.width = (g && g.pairs.length ? 100 * g.matched.size / g.pairs.length : 0) + '%'; }
        function setUp(c, up) {
            c.el.classList.toggle('is-up', up);
            c.el.setAttribute('aria-label', up ? c.text : t('gpCard'));
        }
        function flip(i) {
            const g = game, c = g && g.cards[i];
            if (!c) return;
            // A found pair stays open on the table; a tap on it only says the word again.
            if (g.matched.has(c.pair)) { sayWord(c); return; }
            // A wrong pair stays open until the next tap: then both close, and the tapped card opens (even one of the two).
            if (g.open.length === 2) closeMiss(g);
            if (g.open.includes(i)) return;
            if (!g.startedAt) { g.startedAt = Date.now(); tick = setInterval(showTime, 1000); }
            setUp(c, true);
            sayWord(c);
            g.open.push(i);
            if (g.open.length < 2) return;
            g.moves++;
            $('.gp-moves').textContent = String(g.moves);
            const [a, b] = g.open.map(j => g.cards[j]);
            if (a.pair === b.pair && a.kind !== b.kind) {
                g.matched.add(a.pair); g.open = [];
                g.found.push(a.pair);
                // The found pair stays open and both cards wear the same mark (owner, 2026-12-08: «щоб квадратики не зникали, а
                // залишалися відкритими, але якось позначали, що вони з однієї пари»): the pair's colour around the card and its
                // number in the corner (1 = found first). 12 pairs share 8 colours, so the number tells two pairs of one colour apart.
                const mark = g.found.length, color = GP_COLORS[(mark - 1) % GP_COLORS.length];
                [a, b].forEach(x => {
                    x.el.classList.add('is-done'); x.el.setAttribute('aria-disabled', 'true');
                    x.el.style.setProperty('--gp-pair', color); x.el.dataset.mark = String(mark);
                    x.el.setAttribute('aria-label', `${x.text} (${mark})`);
                });
                progress();
                const p = g.pairs[a.pair];
                $('.gp-live').textContent = `${t('gpMatch')}: ${p.word} — ${p.tr}`;
                if (g.matched.size === g.pairs.length) win();
            } else {
                [a, b].forEach(x => x.el.classList.add('is-miss'));
                if (cfg.mismatchMs > 0) g.flipBack = setTimeout(() => { if (game === g) closeMiss(g); }, cfg.mismatchMs);
            }
        }
        function closeMiss(g) {
            clearTimeout(g.flipBack);
            g.open.forEach(j => { setUp(g.cards[j], false); g.cards[j].el.classList.remove('is-miss'); });
            g.open = [];
        }
        function win() {
            const g = game;
            g.endedAt = Date.now(); stopClock(); showTime();
            const key = g.lang + ':' + g.size, ms = g.endedAt - g.startedAt, best = readBest(), prev = best[key];
            if (!prev || g.moves < prev.moves || (g.moves === prev.moves && ms < prev.ms)) { best[key] = { moves: g.moves, ms }; writeStored(GP_BEST_KEY, JSON.stringify(best)); }
            const b = best[key];
            $('.gp-win-title').textContent = t('gpWin');
            $('.gp-win-line').textContent = `${t('gpMoves')}: ${g.moves} · ${t('gpTime')}: ${fmtTime(ms)}` + (b ? ` · ${t('gpBest')}: ${b.moves} / ${fmtTime(b.ms)}` : '');
            // Every pair once more, in the order found, with the mark it wore on the table: the word, then its translation.
            const list = $('.gp-list');
            list.replaceChildren(...g.found.map((pi, k) => {
                const p = g.pairs[pi], li = document.createElement('li');
                li.style.setProperty('--gp-pair', GP_COLORS[k % GP_COLORS.length]);
                const num = document.createElement('span'), w = document.createElement('button'), tr = document.createElement('span');
                num.className = 'gp-list-n'; num.textContent = String(k + 1);
                w.type = 'button'; w.className = 'gp-list-w'; w.textContent = p.word; w.lang = p.src;
                w.addEventListener('click', () => sayWord({ kind: 'word', text: p.word, lang: p.src }));
                tr.className = 'gp-list-t'; tr.textContent = p.tr; tr.lang = p.tgt || state.targetLang;
                li.append(num, w, document.createTextNode(' — '), tr);
                return li;
            }));
            $('.gp-list-title').textContent = t('gpList');
            setTimeout(() => { if (game === g && alive) { $('.gp-win').hidden = false; confetti(); $('.gp-again').focus({ preventScroll: true }); } }, cfg.winMs);
        }
        // A short burst of coloured pieces over the table at the end (none with «reduce motion»).
        function confetti() {
            if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const box = $('.gp-confetti');
            box.replaceChildren();
            for (let k = 0; k < 36; k++) {
                const piece = document.createElement('i');
                piece.style.left = Math.random() * 100 + '%';
                piece.style.background = GP_COLORS[k % GP_COLORS.length];
                piece.style.animationDelay = (Math.random() * 0.35).toFixed(2) + 's';
                piece.style.setProperty('--gp-dx', (Math.random() * 80 - 40).toFixed(0) + 'px');
                piece.style.setProperty('--gp-rot', (Math.random() * 720 - 360).toFixed(0) + 'deg');
                box.appendChild(piece);
            }
            setTimeout(() => box.replaceChildren(), 2200);
        }
        function load() {
            const my = ++loads, src = lang;
            ownPairs(src).catch(() => []).then(own => {
                if (!alive || my !== loads) return;
                pool = own.concat(starterPairs(src, own));
                ownCount = own.length;
                deal();
            });
        }
        load();
        return { stop() { alive = false; root._unbind(); stopClock(); clearTimeout(game?.flipBack); game = null; } };
    }

    registerReaderGame({ id: 'pairs', icon: 'i-cards', chip: '#8b5cf6', title: 'gPairs', desc: 'gPairsDesc', start: startPairs });
    onI18nApplied(renderGamesMenu);

    window.__games = {
        cfg, constants: { GP_SIZES, GP_LANGS, GP_POOL },
        list: () => READER_GAMES.filter(g => typeof g.visible !== 'function' || g.visible()).map(g => g.id),
        pairs: () => game && { size: game.size, lang: game.lang, own: game.own, moves: game.moves, matched: game.matched.size,
            open: game.open.slice(), ended: !!game.endedAt,
            cards: game.cards.map(c => ({ pair: c.pair, kind: c.kind, text: c.text, up: c.el.classList.contains('is-up'), done: c.el.classList.contains('is-done'),
                mark: c.el.dataset.mark || '', pairColor: c.el.style.getPropertyValue('--gp-pair'), miss: c.el.classList.contains('is-miss'), back: c.el.querySelector('.gp-back').style.getPropertyValue('--gp-back') })) },
        shortTranslation, parseKey
    };
})();
