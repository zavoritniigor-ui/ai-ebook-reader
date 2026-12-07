// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== ІГРИ (owner, 2026-12-07: «окремий розділ в головному меню, де ми будемо додавати поступово цікаві ігри») ==========
// The «Ігри» section of the main menu lists every game registered with registerReaderGame(); a tap opens the game in one
// modal <dialog id="games-dialog"> (Escape / ✕ / Android Back close it). A new game is one registerReaderGame({ id, icon,
// chip, title, desc, start(body) }) call plus its I18N keys: the menu row, the dialog head and closing come from here.
//
// First game, «Пари» (memory): the cards lie face down; two taps turn two cards; a word and its translation stay open,
// anything else turns back. The pairs are the reader's OWN translated words (the saved single-word translations of
// js/translation.js: IndexedDB «reader-translations», plus this session's memory cache) into the current translation
// language; with fewer than GP_MIN_OWN of them a small built-in starter set is used and the game says so.
// Nothing here makes a network or AI request. window.__games is the test hook.
const READER_GAMES = [];
function registerReaderGame(game) { if (game && game.id && !READER_GAMES.some(g => g.id === game.id)) READER_GAMES.push(game); renderGamesMenu(); }
function renderGamesMenu() {
    const section = document.getElementById('menu-games');
    if (!section) return;
    section.querySelectorAll('.menu-row[data-game]').forEach(r => r.remove());
    for (const g of READER_GAMES) {
        const row = document.createElement('button');
        row.type = 'button'; row.className = 'menu-row'; row.id = 'btn-game-' + g.id; row.dataset.game = g.id;
        row.setAttribute('aria-labelledby', `mr-game-${g.id}-t`); row.setAttribute('aria-describedby', `mr-game-${g.id}-d`);
        // constant markup; the texts go in through textContent
        row.innerHTML = `<span class="mi-chip"><svg class="mi" aria-hidden="true"><use href="#${g.icon}"/></svg></span><span class="mr-text"><span class="mr-title" id="mr-game-${g.id}-t"></span><span class="mr-desc" id="mr-game-${g.id}-d"></span></span><svg class="mi-chev" aria-hidden="true"><use href="#i-chev"/></svg>`;
        row.querySelector('.mi-chip').style.setProperty('--chip', g.chip);
        row.querySelector('.mr-title').textContent = t(g.title);
        row.querySelector('.mr-desc').textContent = t(g.desc);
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
        gpOwn: L('Ваші перекладені слова', 'Words you translated', 'Les mots que vous avez traduits', 'Ваши переведённые слова',
            '你翻译过的单词', '번역해 본 단어', 'आपके अनुवाद किए शब्द', 'Focail a d’aistrigh tú', 'Palabras que tradujiste', 'كلمات ترجمتها'),
        gpStarter: L('Стартові слова: торкайтеся слів у книзі — гра візьме ваші', 'Starter words: tap words in a book and the game will use yours',
            'Mots de départ : touchez des mots dans un livre, le jeu prendra les vôtres', 'Стартовые слова: касайтесь слов в книге — игра возьмёт ваши',
            '入门单词：在书中点按单词，游戏就会用你的单词', '기본 단어: 책에서 단어를 눌러 보면 게임이 그 단어를 씁니다',
            'शुरुआती शब्द: किताब में शब्दों को छुएँ, खेल आपके शब्द लेगा', 'Focail tosaigh: bain le focail i leabhar agus úsáidfidh an cluiche iad',
            'Palabras de inicio: toca palabras en un libro y el juego usará las tuyas', 'كلمات البداية: المس كلمات في كتاب وستستخدمها اللعبة'),
        gpWin: L('Усі пари знайдено!', 'All pairs found!', 'Toutes les paires trouvées !', 'Все пары найдены!', '全部配对成功！',
            '모든 짝을 찾았어요!', 'सारी जोड़ियाँ मिल गईं!', 'Fuarthas na péirí go léir!', '¡Todas las parejas encontradas!', 'وجدت كل الأزواج!'),
        gpBest: L('Найкраще', 'Best', 'Record', 'Лучший', '最佳', '최고', 'सर्वश्रेष्ठ', 'Is fearr', 'Mejor', 'الأفضل'),
        gpAgain: L('Ще раз', 'Play again', 'Rejouer', 'Ещё раз', '再玩一次', '다시 하기', 'फिर से', 'Arís', 'Otra vez', 'مرة أخرى'),
        gpMatch: L('Пара', 'Pair', 'Paire', 'Пара', '配对', '짝', 'जोड़ी', 'Péire', 'Pareja', 'زوج'),
        gpCard: L('Закрита картка', 'Face-down card', 'Carte retournée', 'Закрытая карточка', '背面朝上的卡片', '뒤집힌 카드',
            'उल्टा पत्ता', 'Cárta bunoscionn', 'Carta boca abajo', 'بطاقة مقلوبة')
    });

    const GP_SIZES = [4, 6, 8];               // pairs on the table: 8, 12 or 16 cards (4 columns)
    const GP_MIN_OWN = 4;                     // fewer own words than this: the starter set
    const GP_POOL = 60;                       // the newest this many own words are the pool a game draws from
    const GP_SIZE_KEY = 'reader_game_pairs_size', GP_BEST_KEY = 'reader_game_pairs_best';
    const cfg = { mismatchMs: 950 };

    // Starter words: {lang: word} rows; a game uses the book's language (fr when unknown) → the translation language.
    const STARTER = [
        { fr: 'maison', en: 'house', uk: 'будинок', ru: 'дом', es: 'casa', de: 'Haus' },
        { fr: 'livre', en: 'book', uk: 'книга', ru: 'книга', es: 'libro', de: 'Buch' },
        { fr: 'arbre', en: 'tree', uk: 'дерево', ru: 'дерево', es: 'árbol', de: 'Baum' },
        { fr: 'soleil', en: 'sun', uk: 'сонце', ru: 'солнце', es: 'sol', de: 'Sonne' },
        { fr: 'eau', en: 'water', uk: 'вода', ru: 'вода', es: 'agua', de: 'Wasser' },
        { fr: 'pain', en: 'bread', uk: 'хліб', ru: 'хлеб', es: 'pan', de: 'Brot' },
        { fr: 'chien', en: 'dog', uk: 'собака', ru: 'собака', es: 'perro', de: 'Hund' },
        { fr: 'chat', en: 'cat', uk: 'кіт', ru: 'кот', es: 'gato', de: 'Katze' },
        { fr: 'mer', en: 'sea', uk: 'море', ru: 'море', es: 'mar', de: 'Meer' },
        { fr: 'ville', en: 'city', uk: 'місто', ru: 'город', es: 'ciudad', de: 'Stadt' },
        { fr: 'ami', en: 'friend', uk: 'друг', ru: 'друг', es: 'amigo', de: 'Freund' },
        { fr: 'nuit', en: 'night', uk: 'ніч', ru: 'ночь', es: 'noche', de: 'Nacht' },
        { fr: 'fleur', en: 'flower', uk: 'квітка', ru: 'цветок', es: 'flor', de: 'Blume' },
        { fr: 'pomme', en: 'apple', uk: 'яблуко', ru: 'яблоко', es: 'manzana', de: 'Apfel' },
        { fr: 'route', en: 'road', uk: 'дорога', ru: 'дорога', es: 'camino', de: 'Straße' },
        { fr: 'lune', en: 'moon', uk: 'місяць', ru: 'луна', es: 'luna', de: 'Mond' },
        { fr: 'fenêtre', en: 'window', uk: 'вікно', ru: 'окно', es: 'ventana', de: 'Fenster' },
        { fr: 'oiseau', en: 'bird', uk: 'птах', ru: 'птица', es: 'pájaro', de: 'Vogel' }
    ];

    const lc = s => String(s || '').toLocaleLowerCase();
    const isWord = w => /^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,29}$/u.test(w);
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
    // 'fr>uk|maison@context' → { src: 'fr', tgt: 'uk', word: 'maison' }; phrases ('complete-v2|…') are not words.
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
    // The reader's own pairs into the translation language, newest first, one per word and per translation.
    async function ownPairs() {
        const tgt = state.targetLang;
        const entries = (await readSavedTranslations()).map(e => ({ k: e.k, v: e.v, at: e.at || 0 }));
        const mem = state.translationCache && typeof state.translationCache === 'object' ? state.translationCache : {};
        for (const k of Object.keys(mem)) entries.push({ k, v: mem[k], at: Date.now() });
        entries.sort((a, b) => b.at - a.at);
        const out = [], words = new Set(), trs = new Set();
        for (const e of entries) {
            const key = parseKey(e.k);
            if (!key || key.tgt !== tgt || key.src === tgt || words.has(key.word)) continue;
            let tr = '';
            try { tr = shortTranslation(plainTranslation(e.v)); } catch (err) { tr = ''; }
            if (!tr || lc(tr) === lc(key.word) || trs.has(lc(tr))) continue;
            words.add(key.word); trs.add(lc(tr));
            out.push({ word: key.word, tr, src: key.src });
            if (out.length >= GP_POOL * 3) break;
        }
        // Several book languages: the current book's first, then the most frequent one.
        const count = {};
        out.forEach(p => { count[p.src] = (count[p.src] || 0) + 1; });
        const book = typeof pageLang === 'function' && state.format ? String(pageLang()).slice(0, 2) : '';
        const src = (count[book] || 0) >= GP_MIN_OWN ? book : Object.keys(count).sort((a, b) => count[b] - count[a])[0];
        return out.filter(p => p.src === src).slice(0, GP_POOL);
    }
    function starterPairs() {
        const tgt = STARTER[0][state.targetLang] ? state.targetLang : 'en';
        const book = typeof pageLang === 'function' && state.format ? String(pageLang()).slice(0, 2) : 'fr';
        const src = STARTER[0][book] && book !== tgt ? book : (tgt === 'fr' ? 'en' : 'fr');
        return STARTER.map(r => ({ word: r[src], tr: r[tgt], src }));
    }
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    function readBest() { try { const v = JSON.parse(readStored(GP_BEST_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
    const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

    let game = null;   // the running game (test hook reads it)
    function startPairs(body) {
        const root = document.createElement('div');
        root.className = 'gp';
        root.innerHTML = `<div class="gp-bar"><div class="gp-sizes" role="radiogroup"></div><div class="gp-stats"><span class="gp-stat"><span class="gp-k gp-k-moves"></span> <b class="gp-moves">0</b></span><span class="gp-stat"><span class="gp-k gp-k-time"></span> <b class="gp-time">0:00</b></span></div></div><p class="gp-source"></p><div class="gp-grid"></div><div class="gp-win" hidden><p class="gp-win-title"></p><p class="gp-win-line"></p><button type="button" class="gp-again"></button></div><p class="gm-sr gp-live" aria-live="polite"></p>`;
        body.appendChild(root);
        const $ = s => root.querySelector(s);
        $('.gp-sizes').setAttribute('aria-label', t('gpPairs'));
        $('.gp-k-moves').textContent = t('gpMoves');
        $('.gp-k-time').textContent = t('gpTime');
        $('.gp-again').textContent = t('gpAgain');
        let size = Number(readStored(GP_SIZE_KEY)) || 6;
        if (!GP_SIZES.includes(size)) size = 6;
        for (const n of GP_SIZES) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'gp-size'; b.setAttribute('role', 'radio'); b.dataset.n = n;
            b.textContent = String(n);
            b.setAttribute('aria-label', `${t('gpPairs')}: ${n}`);
            b.addEventListener('click', () => { size = n; writeStored(GP_SIZE_KEY, String(n)); deal(); });
            $('.gp-sizes').appendChild(b);
        }
        $('.gp-again').addEventListener('click', () => deal());
        let pool = null, starter = false, tick = 0, alive = true;

        function stopClock() { clearInterval(tick); tick = 0; }
        function showTime() { if (game) $('.gp-time').textContent = fmtTime((game.endedAt || Date.now()) - (game.startedAt || Date.now())); }
        function deal() {
            if (!alive || !pool) return;
            stopClock();
            clearTimeout(game?.flipBack);
            root.querySelectorAll('.gp-size').forEach(b => b.setAttribute('aria-checked', String(Number(b.dataset.n) === size)));
            const n = Math.min(size, pool.length);
            const chosen = shuffle(pool.slice()).slice(0, n);
            const cards = shuffle(chosen.flatMap((p, i) => [{ pair: i, kind: 'word', text: p.word, lang: p.src }, { pair: i, kind: 'tr', text: p.tr, lang: state.targetLang }]));
            game = { size: n, pairs: chosen, cards, open: [], matched: new Set(), moves: 0, startedAt: 0, endedAt: 0, flipBack: 0, starter };
            const grid = $('.gp-grid');
            grid.replaceChildren();
            grid.dataset.count = String(cards.length);
            cards.forEach((c, i) => {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'gp-card'; b.dataset.i = i; b.dataset.kind = c.kind;
                b.innerHTML = '<span class="gp-inner"><span class="gp-face gp-back" aria-hidden="true"></span><span class="gp-face gp-front"></span></span>';
                const front = b.querySelector('.gp-front');
                front.textContent = c.text; front.lang = c.lang;
                b.setAttribute('aria-label', t('gpCard'));
                b.addEventListener('click', () => flip(i));
                c.el = b;
                grid.appendChild(b);
            });
            $('.gp-moves').textContent = '0'; $('.gp-time').textContent = '0:00';
            $('.gp-win').hidden = true; grid.hidden = false;
        }
        function setUp(c, up) {
            c.el.classList.toggle('is-up', up);
            c.el.setAttribute('aria-label', up ? c.text : t('gpCard'));
        }
        function flip(i) {
            const g = game, c = g && g.cards[i];
            if (!c || g.matched.has(c.pair)) return;
            // A tap does not wait for a wrong pair to turn back: both close now, and the tapped card opens (even one of the two).
            if (g.open.length === 2) { clearTimeout(g.flipBack); g.open.forEach(j => setUp(g.cards[j], false)); g.open = []; }
            if (g.open.includes(i)) return;
            if (!g.startedAt) { g.startedAt = Date.now(); tick = setInterval(showTime, 1000); }
            setUp(c, true);
            g.open.push(i);
            if (g.open.length < 2) return;
            g.moves++;
            $('.gp-moves').textContent = String(g.moves);
            const [a, b] = g.open.map(j => g.cards[j]);
            if (a.pair === b.pair && a.kind !== b.kind) {
                g.matched.add(a.pair); g.open = [];
                [a, b].forEach(x => { x.el.classList.add('is-done'); x.el.setAttribute('aria-disabled', 'true'); });
                const p = g.pairs[a.pair];
                $('.gp-live').textContent = `${t('gpMatch')}: ${p.word} — ${p.tr}`;
                if (g.matched.size === g.pairs.length) win();
            } else {
                g.flipBack = setTimeout(() => { if (game !== g) return; g.open.forEach(j => setUp(g.cards[j], false)); g.open = []; }, cfg.mismatchMs);
            }
        }
        function win() {
            const g = game;
            g.endedAt = Date.now(); stopClock(); showTime();
            const ms = g.endedAt - g.startedAt, best = readBest(), prev = best[g.size];
            const better = !g.starter && (!prev || g.moves < prev.moves || (g.moves === prev.moves && ms < prev.ms));
            if (better) { best[g.size] = { moves: g.moves, ms }; writeStored(GP_BEST_KEY, JSON.stringify(best)); }
            const b = best[g.size];
            $('.gp-win-title').textContent = t('gpWin');
            $('.gp-win-line').textContent = `${t('gpMoves')}: ${g.moves} · ${t('gpTime')}: ${fmtTime(ms)}` + (b ? ` · ${t('gpBest')}: ${b.moves} / ${fmtTime(b.ms)}` : '');
            setTimeout(() => { if (game === g && alive) { $('.gp-win').hidden = false; $('.gp-again').focus({ preventScroll: true }); } }, 500);
        }
        ownPairs().catch(() => []).then(own => {
            if (!alive) return;
            starter = own.length < GP_MIN_OWN;
            pool = starter ? starterPairs() : own;
            $('.gp-source').textContent = starter ? t('gpStarter') : `${t('gpOwn')}: ${own.length}`;
            root.querySelectorAll('.gp-size').forEach(b => { b.disabled = Number(b.dataset.n) > pool.length && Number(b.dataset.n) !== GP_SIZES[0]; });
            deal();
        });
        return { stop() { alive = false; stopClock(); clearTimeout(game?.flipBack); game = null; } };
    }

    registerReaderGame({ id: 'pairs', icon: 'i-cards', chip: '#8b5cf6', title: 'gPairs', desc: 'gPairsDesc', start: startPairs });
    onI18nApplied(renderGamesMenu);

    window.__games = {
        cfg, constants: { GP_SIZES, GP_MIN_OWN, GP_POOL },
        list: () => READER_GAMES.map(g => g.id),
        pairs: () => game && { size: game.size, moves: game.moves, starter: game.starter, matched: game.matched.size,
            open: game.open.slice(), ended: !!game.endedAt,
            cards: game.cards.map(c => ({ pair: c.pair, kind: c.kind, text: c.text, up: c.el.classList.contains('is-up'), done: c.el.classList.contains('is-done') })) },
        shortTranslation, parseKey
    };
})();
