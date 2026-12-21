// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* learning-stats.js — compact current-page reading/vocabulary statistics.
 *
 * The source model is deliberately position-based rather than DOM-wrapper-based:
 * help is stored against stable word occurrences inside a PDF page or a
 * reflowable chapter/block.  The current-page view is then derived from live
 * geometry, so page turns and book changes cannot mix records and a font-size
 * reflow can still reconnect a saved tap to the same source word.
 *
 * Data stays in localStorage. CEFR lookup is conservative and synchronous: the
 * EN/FR lexicon (js/cefr-lexicon-data.js, CEFR-J / FLELex) plus a small reviewed starter list is cached; anything not in it is stored
 * as "unknown". Opening the popover never makes an AI/network request.
 */

const LEARNING_STATS_VERSION = 1;
const LEARNING_STATS_PREFIX = 'reader_learning_stats_v1:';
// v2: великий словник рівнів (js/cefr-lexicon-data.js) — старий кеш зберігав «unknown» для слів, які тепер відомі.
const CEFR_CACHE_KEY = 'reader_cefr_cache_v2';
const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unknown'];
const LEARNING_HELP_SOURCES = new Set(['word_tap', 'phrase_translation', 'sentence_translation', 'paragraph_translation', 'ask_ai', 'grammar']);
const READING_BLOCK_TAGS = new Set('ADDRESS ARTICLE ASIDE BLOCKQUOTE DIV DL FIELDSET FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION TABLE TD TH TR UL'.split(' '));

// Approximate learner vocabulary bands only where a reviewed local entry exists.
// Inflected/unknown words intentionally remain unclassified instead of being guessed.
const CEFR_WORDS = (() => {
    const out = { en: Object.create(null), fr: Object.create(null) };
    const add = (lang, level, words) => words.split(/\s+/).filter(Boolean).forEach(word => { out[lang][word] = level; });
    add('en', 'A1', 'a an and answer apple ask be book boy cat child city class come day do eat family father friend girl go good have hello help here home house i in is it know like live look make man mother my name new no not of on one open page read school see she speak study teacher text the this time to two want we what where who woman word work write yes you your');
    add('en', 'A2', 'about after again always arrive because before begin believe better bring buy call change country different early easy enough every explain feel find first food give important last learn leave little love mean money more most need never next often old only other people place play problem remember right same say sentence should sometimes start still than thing think together understand use usually very wait way week well without world would');
    add('en', 'B1', 'although already approach available choice compare condition decide describe develop difference during education environment experience however improve include information instead language likely manage opinion perhaps provide reason relationship result since situation suggest though through while');
    add('en', 'B2', 'achieve acknowledge acquire adapt adequate assume benefit complex consequence considerable contrast contribute despite establish evidence factor furthermore impact indicate issue maintain occur perspective require significant specific therefore whereas');
    add('en', 'C1', 'albeit ambiguous coherent compelling comprehensive convey crucial elaborate enhance facilitate framework imply inherent insight nevertheless notion perceive prevalent reinforce subtle undergo');
    add('en', 'C2', 'abstruse albeit apocryphal cogent conundrum deleterious dichotomy ephemeral equivocal fastidious idiosyncratic ineffable intransigent perspicacious ubiquitous');
    add('fr', 'A1', 'à ai aime aller ami an ans appartement après au avec avoir beau bon bonjour ça chat chez comment dans de des deux école elle en enfant est et être famille femme fille garçon habiter ici il je jour la le les livre maison mais maman manger merci mon ne non nous où oui page parler père petit pour professeur qui rue salut se suis sur texte tu un une vous vouloir');
    add('fr', 'A2', 'alors apprendre arriver assez aussi avant beaucoup besoin bien chercher choisir commencer comprendre connaître continuer demander devoir dire donner encore entrer faire facile finir fois grand heure important jamais laisser lire maintenant même mettre monde nouveau parce penser personne pouvoir prendre problème quand regarder rester savoir seulement sortir souvent temps toujours trouver venir voir vrai');
    add('fr', 'B1', 'ailleurs améliorer atteindre aucun cependant changement comprendre condition décider décrire devenir différence durant empêcher expérience expliquer pourtant puisque raison relation résultat réussir sans sembler situation tandis utiliser');
    add('fr', 'B2', 'aboutir adapter avantage conséquence considérable contribuer davantage malgré néanmoins objectif permettre perspective preuve produire représenter résoudre spécifique tandis valeur');
    add('fr', 'C1', 'ambigu cohérent contraignant crucial élaborer enjeu faciliter inhérent néanmoins notion pertinent prépondérant renforcer subtil');
    add('fr', 'C2', 'abscons apocryphe circonspect délétère dichotomie éphémère équivoque idiosyncrasique ineffable ubiquitaire');
    // Великий словник (CEFR-J + Octanove для англійської, FLELex для французької) має пріоритет; вбудований список вище лише
    // доповнює його словами, яких там нема.
    if (typeof CEFR_LEXICON === 'object' && CEFR_LEXICON) {
        for (const lang of ['en', 'fr']) for (const level of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
            (CEFR_LEXICON[lang]?.[level] || '').split(' ').forEach(word => { if (word) out[lang][word] = level; });
    }
    return out;
})();

let learningStatsBook = { version: LEARNING_STATS_VERSION, scopes: {} };
let cefrCache = readLearningJson(CEFR_CACHE_KEY, {});
let readingStatsFrame = 0;

function readLearningJson(key, fallback) {
    try {
        const value = JSON.parse(readStored(key) || 'null');
        return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
    } catch (e) { return fallback; }
}
function learningStatsStorageKey() { return state.bookKey ? LEARNING_STATS_PREFIX + state.bookKey : null; }
function loadLearningStatsForBook() {
    const key = learningStatsStorageKey();
    const value = key ? readLearningJson(key, null) : null;
    learningStatsBook = value && value.version === LEARNING_STATS_VERSION && value.scopes && typeof value.scopes === 'object'
        ? value : { version: LEARNING_STATS_VERSION, scopes: {} };
    trimLearningStatsToBudget();   // once a book opens: cheap enough here, not on every tap
    closeReadingStats();
    refreshReadingStats();
}
function saveLearningStatsForBook() {
    const key = learningStatsStorageKey();
    if (!key) return;
    // Bound retained history so one unusually large textbook cannot exhaust the origin quota.
    const scopes = Object.entries(learningStatsBook.scopes);
    let total = scopes.reduce((sum, [, taps]) => sum + Object.keys(taps || {}).length, 0);
    if (total > 2500) {
        const oldest = [];
        for (const [scope, taps] of scopes) for (const [id, tap] of Object.entries(taps || {})) oldest.push({ scope, id, at: tap.at || 0 });
        oldest.sort((a, b) => a.at - b.at);
        for (const item of oldest.slice(0, total - 2500)) delete learningStatsBook.scopes[item.scope][item.id];
    }
    learningStatsBook.savedAt = Date.now();
    writeStored(key, JSON.stringify(learningStatsBook));
}
// The words tapped in every book together take at most LEARNING_STATS_BUDGET characters of localStorage (owner's tablet,
// 2026-12-20: up to 2 500 taps a book, about half a megabyte each, filled the site's ~5 MB and nothing else could be saved
// any more — settings, the reading place, links). Over it, the books opened longest ago lose their word statistics first;
// the open book never does. Also the freer for a full localStorage (js/core.js onStorageFull).
const LEARNING_STATS_BUDGET = 1500000;
function learningStatsOthers() {
    const out = [], own = learningStatsStorageKey();
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith(LEARNING_STATS_PREFIX) || k === own) continue;
            const raw = localStorage.getItem(k) || '';
            let at = 0;
            try { const v = JSON.parse(raw); at = Number(v.savedAt) || 0;
                if (!at) for (const taps of Object.values(v.scopes || {})) for (const tap of Object.values(taps || {})) at = Math.max(at, Number(tap && tap.at) || 0); } catch (e) {}
            out.push({ k, at, size: k.length + raw.length });
        }
    } catch (e) {}
    return out.sort((a, b) => a.at - b.at);
}
function trimLearningStatsToBudget() {
    const others = learningStatsOthers();
    let total = others.reduce((n, o) => n + o.size, 0);
    try { const own = learningStatsStorageKey(); if (own) total += (localStorage.getItem(own) || '').length; } catch (e) {}
    for (const o of others) { if (total <= LEARNING_STATS_BUDGET) break; try { localStorage.removeItem(o.k); total -= o.size; } catch (e) {} }
}
onStorageFull(() => {
    const oldest = learningStatsOthers()[0];
    if (oldest) { try { localStorage.removeItem(oldest.k); return true; } catch (e) { return false; } }
    try { if (localStorage.getItem(CEFR_CACHE_KEY) !== null) { localStorage.removeItem(CEFR_CACHE_KEY); cefrCache = {}; return true; } } catch (e) {}
    return false;
});

function learningSourceScope() {
    if (!state.bookKey || !state.format) return null;
    return state.format === 'pdf' ? `pdf:${state.currentIndex}` : `${state.format}:${state.currentIndex}`;
}
function normalizedLearningWord(word) {
    return String(word || '').normalize('NFKC').toLocaleLowerCase().replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, '');
}
function textNodeBlock(node) {
    let el = node.parentElement;
    while (el && el !== els.pages) {
        if (READING_BLOCK_TAGS.has(el.tagName)) return el;
        el = el.parentElement;
    }
    return els.pages;
}
function pdfTextItem(node, root) {
    let el = node.parentElement;
    while (el && el.parentElement !== root) el = el.parentElement;
    return el;
}
function readableTextModel() {
    // Continuous scroll can have several pages' text layers in the DOM at
    // once — target the ACTIVE page specifically, not just the first match.
    // Falls back to a plain search of els.pages when no page wrapper exists
    // for the current index (e.g. a test harness or other caller that sets
    // state.format='pdf' and injects a text layer directly without going
    // through the real continuous-scroll setup).
    const root = state.format === 'pdf'
        ? (pdfPageWrappers?.[state.currentIndex]?.querySelector('.pdf-text-layer') || els.pages.querySelector('.pdf-text-layer'))
        : els.pages;
    if (!root || !state.bookKey || !state.format) return { text: '', segments: [], root };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            // Whitespace-only inline nodes are source separators, not chrome. Dropping
            // them joins "one <em>two</em>" into "onetwo" and shifts every later ID.
            if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
            const parent = node.parentElement;
            if (!parent || parent.closest('[hidden],[aria-hidden="true"]')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    let text = '', lastChar = '', previous = null, node;
    const segments = [];
    while ((node = walker.nextNode())) {
        const value = node.nodeValue || '';
        const itemBoundary = state.format === 'pdf'
            ? previous && pdfTextItem(previous, root) !== pdfTextItem(node, root)
            : previous && textNodeBlock(previous) !== textNodeBlock(node);
        // Останній символ — з окремої змінної: /\s$/ чи slice(-1) на тексті, що росте, щоразу склеює весь розділ
        // (квадратичний час: 80 мс на кожен тап у великому розділі бібліотечної книги).
        if (itemBoundary && !/\s/u.test(lastChar) && !/^\s/u.test(value)) text += ' ';
        const start = text.length;
        text += value;
        if (value) lastChar = value[value.length - 1];
        segments.push({ node, start, end: text.length });
        previous = node;
    }
    return { text, segments, root };
}

function vocabularyTokens(text, lang = pageLang().slice(0, 2)) {
    const tokens = [];
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        let segmenter;
        try { segmenter = new Intl.Segmenter(LANGUAGE_CONFIG[lang]?.locale || lang || 'en', { granularity: 'word' }); } catch (e) {}
        if (segmenter) {
            const parts = Array.from(segmenter.segment(text));
            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                if (!part.isWordLike) continue;
                let word = part.segment, end = part.index + part.segment.length;
                // Segmenters disagree about apostrophes and hyphens. Join only an
                // adjacent word-separator-word chain so Latin contractions/compounds
                // have the same identity in every supported browser.
                while (i + 2 < parts.length && /^[\u002d'\u2019\u02bc]$/u.test(parts[i + 1].segment) &&
                    parts[i + 1].index === end && parts[i + 2].isWordLike && parts[i + 2].index === end + 1) {
                    word += parts[i + 1].segment + parts[i + 2].segment;
                    end = parts[i + 2].index + parts[i + 2].segment.length;
                    i += 2;
                }
                tokens.push({ word, start: part.index, end });
            }
        }
    }
    if (!tokens.length) {
        const re = /[\p{L}\p{M}]+(?:['’ʼ-][\p{L}\p{M}]+)*/gu;
        let match;
        while ((match = re.exec(text))) tokens.push({ word: match[0], start: match.index, end: match.index + match[0].length });
    }
    return tokens.filter(token => {
        const word = normalizedLearningWord(token.word);
        return word && word.length <= 40 && !/(.)\1{4,}/u.test(word) &&
            /^[\p{L}\p{M}]+(?:['’ʼ-][\p{L}\p{M}]+)*$/u.test(word);
    });
}
// НАВМИСНО не за перетином з els.container.getBoundingClientRect() (поточним
// видимим вікном): "поточна сторінка" для нерозгорнутих форматів (EPUB/DOCX/TXT) —
// це CSS-колонка з фіксованим горизонтальним зсувом (state.pageInChapter *
// columnStep()), а НЕ те, що зараз потрапляє у видиму область екрана. Якщо
// сторінка вища за контейнер (збільшений шрифт, специфічний масштаб) і всередині
// неї можливий вертикальний скрол, перевірка "потрапляє у viewport" змінювала
// відповідь залежно від поточної позиції прокрутки — і статистика "скидалась"
// чи "стрибала", коли просто гортали в межах ТІЄЇ Ж сторінки, а не переходили на
// іншу. pageIndexForRange() (js/tts.js) — той самий обчислений (не спостережний)
// індекс сторінки, яким уже користується автогортання під час читання вголос:
// повертає ЛОГІЧНИЙ номер колонки з урахуванням поточного transform-зсуву, а не
// поточної прокрутки, тож відповідь стабільна незалежно від того, де саме зараз
// прокручено чи яке слово востаннє чіпали.
function tokenIsOnCurrentPage(pieces) {
    if (!pieces.length) return false;
    if (state.format === 'pdf') return true;
    for (const piece of pieces) {
        try {
            const range = document.createRange();
            range.setStart(piece.node, piece.start); range.setEnd(piece.node, piece.end);
            if (pageIndexForRange(range) === state.pageInChapter) return true;
        } catch (e) {}
    }
    return false;
}
// Розбір розділу на слова кешується: великий розділ бібліотечної книги (Pride and Prejudice — 130 тис. знаків, ~23 тис. слів)
// розбирався заново при КОЖНОМУ тапі й гортанні, а ще кожне слово міряло своє положення на екрані — вікно перекладу
// з'являлося через 0,5 с на комп'ютері й через кілька секунд на планшеті. Кеш дійсний, доки текстові вузли розділу ті самі.
let vocabularyModelCache = null;
function cachedVocabularyModel() {
    const root = state.format === 'pdf' ? null : els.pages;
    const c = vocabularyModelCache;
    if (root && c && c.root === root && c.bookKey === state.bookKey && c.lang === pageLang().slice(0, 2) &&
        c.textLength === root.textContent.length && c.model.segments.every(s => s.node.isConnected && s.node.nodeValue.length === s.end - s.start)) return c;
    const model = readableTextModel();
    const lang = pageLang().slice(0, 2);
    // Тап обгортає слово в <span> — вузли інші, а текст той самий: тоді розбиття на слова береться з кешу.
    const tokens = c && c.root === root && c.lang === lang && c.model.text === model.text ? c.tokens : vocabularyTokens(model.text, lang);
    const fresh = { root, bookKey: state.bookKey, lang, textLength: root ? root.textContent.length : 0, model, tokens };
    vocabularyModelCache = root ? fresh : null;
    return fresh;
}
// Шматки тексту слова — двійковим пошуком по сегментах (вони йдуть за зростанням start), а не перебором усіх.
function piecesForTokenFast(model, token) {
    const segs = model.segments;
    let lo = 0, hi = segs.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (segs[mid].end <= token.start) lo = mid + 1; else hi = mid; }
    const pieces = [];
    for (let i = lo; i < segs.length && segs[i].start < token.end; i++) {
        const seg = segs[i], from = Math.max(token.start, seg.start), to = Math.min(token.end, seg.end);
        if (to > from) pieces.push({ node: seg.node, start: from - seg.start, end: to - seg.start });
    }
    return pieces;
}
// Текстові вузли, частина яких може бути на поточній сторінці: колонки, які займають рядки вузла (getClientRects),
// перетинають поточну. Вузлів у розділі в десятки разів менше, ніж слів, тож точна перевірка кожного слова
// (tokenIsOnCurrentPage) лишається лише для слів цих вузлів. Вузол без розміру лишається: його слова тоді
// перевіряються як і раніше.
function segmentsTouchingCurrentPage(model) {
    const page = state.pageInChapter, step = columnStep();
    if (!(step > 0)) return null;
    const originX = els.container.getBoundingClientRect().left - page * step;
    const columnOf = x => Math.max(0, Math.floor((x - originX) / step));
    const range = document.createRange();
    return model.segments.map(seg => {
        try {
            range.selectNodeContents(seg.node);
            const rects = [...range.getClientRects()].filter(b => b.width || b.height);
            return !rects.length || rects.some(b => columnOf(b.left) <= page && columnOf(b.right) >= page);
        } catch (e) { return true; }
    });
}
function currentPageVocabulary() {
    const { model, tokens } = cachedVocabularyModel();
    const scope = learningSourceScope();
    const touching = state.format !== 'pdf' && tokens.length > 200 && typeof columnStep === 'function' ? segmentsTouchingCurrentPage(model) : null;
    const words = [];
    let seg = 0;
    for (const token of tokens) {
        if (touching) {
            while (seg < model.segments.length && model.segments[seg].end <= token.start) seg++;
            let near = false;
            for (let i = seg; i < model.segments.length && model.segments[i].start < token.end; i++) if (touching[i]) { near = true; break; }
            if (!near) continue;
        }
        const pieces = piecesForTokenFast(model, token);
        if (!tokenIsOnCurrentPage(pieces)) continue;
        const normalized = normalizedLearningWord(token.word);
        words.push({ ...token, normalized, id: `${token.start}:${normalized}`, pieces });
    }
    return { model, scope, words };
}

// Рівень слова за локальним словником; проста словозміна (books → book, parlées → parlé) теж знаходиться.
// Невідоме слово лишається 'unknown' — рівень ніколи не вгадується.
const CEFR_SUFFIXES = {
    en: [["'s", ''], ['ies', 'y'], ['ves', 'f'], ['ves', 'fe'], ['es', ''], ['s', ''], ['ied', 'y'], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', ''],
        ['ier', 'y'], ['iest', 'y'], ['er', ''], ['est', ''], ['ily', 'y'], ['ly', '']],
    fr: [['issons', 'ir'], ['issez', 'ir'], ['issent', 'ir'], ['issait', 'ir'], ['issaient', 'ir'], ['erons', 'er'], ['eront', 'er'], ['erait', 'er'],
        ['eraient', 'er'], ['erai', 'er'], ['era', 'er'], ['aient', 'er'], ['ait', 'er'], ['ais', 'er'], ['ais', 'oir'], ['ait', 'oir'], ['aient', 'oir'], ['ais', 're'], ['ait', 're'], ['ons', 'er'], ['ez', 'er'], ['ent', 'er'],
        ['ées', 'er'], ['és', 'er'], ['ée', 'er'], ['é', 'er'], ['es', 'er'], ['e', 'er'], ['ent', 're'], ['it', 'ir'], ['is', 'ir'], ['ie', 'ir'],
        ['aux', 'al'], ['euses', 'eux'], ['euse', 'eux'], ['ives', 'if'], ['ive', 'if'], ['ères', 'er'], ['ère', 'er'], ['es', ''], ['s', ''], ['x', ''], ['e', '']]
};
// Rules («ending>replacement») that only inflect a noun or adjective (number, gender): the form is the same word as its base.
const CEFR_SAME_WORD_ENDINGS = {
    en: new Set(["'s>", 'ies>y', 'ves>f', 'ves>fe', 'es>', 's>']),
    fr: new Set(['aux>al', 'euses>eux', 'euse>eux', 'ives>if', 'ive>if', 'ères>er', 'ère>er', 'es>', 's>', 'x>', 'e>'])
};
const CEFR_IRREGULAR = { en: { children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse',
    was: 'be', were: 'be', is: 'be', are: 'be', am: 'be', been: 'be', has: 'have', had: 'have', did: 'do', does: 'do', went: 'go', gone: 'go',
    said: 'say', made: 'make', took: 'take', taken: 'take', came: 'come', saw: 'see', seen: 'see', knew: 'know', known: 'know', got: 'get',
    gave: 'give', given: 'give', found: 'find', thought: 'think', told: 'tell', became: 'become', left: 'leave', felt: 'feel', brought: 'bring',
    began: 'begin', begun: 'begin', kept: 'keep', held: 'hold', wrote: 'write', written: 'write', stood: 'stand', heard: 'hear', meant: 'mean',
    met: 'meet', ran: 'run', paid: 'pay', sat: 'sit', spoke: 'speak', spoken: 'speak', lay: 'lie', led: 'lead', read: 'read', grew: 'grow',
    lost: 'lose', fell: 'fall', sent: 'send', built: 'build', understood: 'understand', drew: 'draw', broke: 'break', spent: 'spend',
    better: 'good', best: 'good', worse: 'bad', worst: 'bad' },
    fr: { est: 'être', suis: 'être', es: 'être', sommes: 'être', êtes: 'être', sont: 'être', était: 'être', étaient: 'être', été: 'être', sera: 'être',
    ai: 'avoir', as: 'avoir', a: 'avoir', avons: 'avoir', avez: 'avoir', ont: 'avoir', avait: 'avoir', avaient: 'avoir', eu: 'avoir', aura: 'avoir',
    vais: 'aller', vas: 'aller', va: 'aller', allons: 'aller', allez: 'aller', vont: 'aller', fait: 'faire', fais: 'faire', faisons: 'faire', font: 'faire',
    peut: 'pouvoir', peux: 'pouvoir', pouvons: 'pouvoir', peuvent: 'pouvoir', pu: 'pouvoir', veut: 'vouloir', veux: 'vouloir', veulent: 'vouloir',
    voulu: 'vouloir', doit: 'devoir', dois: 'devoir', doivent: 'devoir', dû: 'devoir', dit: 'dire', dis: 'dire', disent: 'dire', vu: 'voir', vois: 'voir',
    voit: 'voir', voient: 'voir', sait: 'savoir', sais: 'savoir', savent: 'savoir', su: 'savoir', pris: 'prendre', prend: 'prendre', prennent: 'prendre',
    mis: 'mettre', met: 'mettre', venu: 'venir', vient: 'venir', viens: 'venir', viennent: 'venir', yeux: 'œil', ma: 'mon', mes: 'mon', ta: 'ton', tes: 'ton', sa: 'son', ses: 'son', nos: 'notre', vos: 'votre', leurs: 'leur',
    avais: 'avoir', avions: 'avoir', aviez: 'avoir', étais: 'être', étions: 'être', étiez: 'être', croyais: 'croire', croyait: 'croire',
    voyais: 'voir', voyait: 'voir', faisais: 'faire', faisait: 'faire', disais: 'dire', disait: 'dire', belle: 'beau', nouvelle: 'nouveau',
    vieille: 'vieux', bonne: 'bon', grande: 'grand', petite: 'petit', toute: 'tout', tous: 'tout', toutes: 'tout' }
};
// Словоформа отримує найлегший із рівнів: сама форма (якщо вона є в словнику) і її лема (неправильна форма чи перше
// збіжне закінчення): «times» — B2 як прийменник, але A1 як «time»; «bonne» — B2 як «служниця», але A1 як «bon».
function lexiconCefrLevel(normalized, lang) {
    const lexicon = CEFR_WORDS[lang];
    if (!lexicon || !normalized) return 'unknown';
    // Елізія й апостроф: l'amour → amour, qu'il → il, aujourd’hui лишається як є (є в словнику цілим).
    const plain = normalized.replace(/’/g, "'");
    if (lang === 'fr' && !lexicon[normalized]) {
        const m = plain.match(/^(?:l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu)'(.+)$/);
        if (m && m[1]) return lexiconCefrLevel(m[1], lang);
    }
    const found = [lexicon[normalized]];
    const listed = !!lexicon[normalized];
    const irregular = CEFR_IRREGULAR[lang]?.[plain];
    if (irregular) found.push(lexicon[irregular] || (irregular === 'œil' ? lexicon.oeil : undefined));
    else for (const [suffix, repl] of CEFR_SUFFIXES[lang] || []) {
        // A form the lexicon lists itself keeps its own level, except for a plural / feminine ending (times → time,
        // maisons → maison: the same word). A derivation is another word with its own level (lately B1, not late A1;
        // hardly, shortly), and a verb ending on a listed word is mostly a false match (shed → she, seed → see,
        // former → form) — linguistic review, 2026-11-15.
        if (listed && !CEFR_SAME_WORD_ENDINGS[lang]?.has(suffix + '>' + repl)) continue;
        if (normalized.length > suffix.length + 1 && normalized.endsWith(suffix)) {
            const base = normalized.slice(0, -suffix.length) + repl;
            if (lexicon[base]) { found.push(lexicon[base]); break; }
        }
    }
    const levels = found.filter(Boolean).map(level => CEFR_LEVELS.indexOf(level)).filter(n => n >= 0);
    return levels.length ? CEFR_LEVELS[Math.min(...levels)] : 'unknown';
}
// Без запису в кеш: статистика по рівнях проглядає ВСІ слова сторінки при кожному оновленні.
function peekCefrLevel(normalized, lang) {
    const cached = cefrCache[`${lang}:${normalized}`];
    return CEFR_LEVELS.includes(cached) ? cached : lexiconCefrLevel(normalized, lang);
}
function cachedCefrLevel(word, lang) {
    const normalized = normalizedLearningWord(word);
    const key = `${lang}:${normalized}`;
    if (Object.prototype.hasOwnProperty.call(cefrCache, key)) return CEFR_LEVELS.includes(cefrCache[key]) ? cefrCache[key] : 'unknown';
    const level = lexiconCefrLevel(normalized, lang);
    cefrCache[key] = level;
    const entries = Object.entries(cefrCache);
    if (entries.length > 2000) cefrCache = Object.fromEntries(entries.slice(-2000));
    writeStored(CEFR_CACHE_KEY, JSON.stringify(cefrCache));
    return level;
}

function rangesOverlap(range, piece) {
    try {
        const pieceRange = document.createRange();
        pieceRange.setStart(piece.node, piece.start); pieceRange.setEnd(piece.node, piece.end);
        return range.compareBoundaryPoints(Range.END_TO_START, pieceRange) < 0 &&
            range.compareBoundaryPoints(Range.START_TO_END, pieceRange) > 0;
    } catch (e) { return false; }
}
function occurrenceTouchesSpan(occurrence, span) {
    if (!span) return false;
    if (span.nodeType) return occurrence.pieces.some(piece =>
        span === piece.node || (span.nodeType === Node.ELEMENT_NODE && span.contains(piece.node)));
    const explicitPieces = Array.isArray(span._pdfPieces) ? span._pdfPieces : null;
    if (explicitPieces) return occurrence.pieces.some(piece => explicitPieces.some(selected =>
        selected.node === piece.node && selected.start < piece.end && selected.end > piece.start));
    return span.startContainer ? occurrence.pieces.some(piece => rangesOverlap(span, piece)) : false;
}
function statsForOccurrenceIds(scope, occurrenceIds) {
    const ids = new Set(occurrenceIds);
    const records = scope ? learningStatsBook.scopes[scope] || {} : {};
    const tapped = [];
    for (const id of ids) {
        const record = records[id];
        if (record?.normalized) tapped.push({ ...record, cefr: CEFR_LEVELS.includes(record.cefr) ? record.cefr : 'unknown' });
    }
    const total = ids.size, helped = tapped.length;
    const helpPercent = total ? helped * 100 / total : 0;
    const independent = Math.max(0, total - helped);
    const distribution = Object.fromEntries(CEFR_LEVELS.map(level => [level, 0]));
    for (const record of tapped) distribution[record.cefr || 'unknown']++;
    // Розуміння за рівнями: для кожного рівня — скільки слів сторінки до нього належить і скільки з них прочитано без допомоги.
    const pageLangCode = (typeof pageLang === 'function' ? pageLang() : 'en').slice(0, 2);
    const levels = Object.fromEntries(CEFR_LEVELS.map(level => [level, { total: 0, helped: 0, readingPercent: 0 }]));
    for (const id of ids) {
        const record = records[id];
        // Збережений при натисканні рівень беремо, якщо він відомий; «unknown» (старий малий словник) перевіряємо наново.
        const stored = record?.normalized && CEFR_LEVELS.includes(record.cefr) && record.cefr !== 'unknown' ? record.cefr : null;
        const level = stored || peekCefrLevel(String(id).slice(String(id).indexOf(':') + 1), (record?.lang || pageLangCode).slice(0, 2));
        levels[level].total++;
        if (record?.normalized) levels[level].helped++;
    }
    for (const level of CEFR_LEVELS) {
        const l = levels[level];
        l.readingPercent = l.total ? (l.total - l.helped) * 100 / l.total : 0;
    }
    return { total, helped, independent, helpPercent,
        readingPercent: total ? independent * 100 / total : 0, distribution, levels, tapped };
}

// The only write API for learning help. `span` may be a reader DOM Range/node or
// the stable descriptor returned by an earlier call (used by delayed Ask/Grammar).
function recordHelpForSpan(span, sourceType = 'phrase_translation') {
    if (!state.bookKey || !span) return null;
    if (span.bookKey && span.bookKey !== state.bookKey) return null;
    const source = LEARNING_HELP_SOURCES.has(sourceType) ? sourceType : 'phrase_translation';
    let scope, pageWords, occurrenceIds;
    if (span.scope && Array.isArray(span.occurrences) && Array.isArray(span.pageOccurrenceIds)) {
        scope = span.scope;
        pageWords = span.occurrences;
        occurrenceIds = span.pageOccurrenceIds;
    } else {
        const page = currentPageVocabulary();
        scope = page.scope;
        pageWords = page.words.filter(occurrence => occurrenceTouchesSpan(occurrence, span));
        occurrenceIds = page.words.map(occurrence => occurrence.id);
    }
    if (!scope || !pageWords.length) return null;

    const records = learningStatsBook.scopes[scope] || (learningStatsBook.scopes[scope] = {});
    const addedOccurrenceIds = [];
    let changed = false;
    for (const occurrence of pageWords) {
        let record = records[occurrence.id];
        if (!record) {
            const lang = langForText(occurrence.word).slice(0, 2);
            record = records[occurrence.id] = {
                word: occurrence.word.slice(0, 80), normalized: occurrence.normalized, lang,
                cefr: cachedCefrLevel(occurrence.word, lang), sources: [source], at: Date.now()
            };
            addedOccurrenceIds.push(occurrence.id); changed = true;
        } else {
            const sources = Array.isArray(record.sources) ? record.sources : [];
            if (!sources.includes(source)) { record.sources = [...sources, source]; changed = true; }
        }
    }
    if (changed) saveLearningStatsForBook();
    refreshReadingStats();
    const stats = statsForOccurrenceIds(scope, occurrenceIds);
    const descriptor = {
        bookKey: state.bookKey, scope, occurrences: pageWords.map(({ id, word, normalized }) => ({ id, word, normalized })),
        pageOccurrenceIds: occurrenceIds, matchedOccurrenceIds: pageWords.map(word => word.id),
        addedOccurrenceIds, sourceType: source,
        stats: { total: stats.total, helped: stats.helped, independent: stats.independent,
            readingPercent: stats.readingPercent, helpPercent: stats.helpPercent }
    };
    return descriptor;
}

function calculateCurrentPageStats() {
    const page = currentPageVocabulary();
    return statsForOccurrenceIds(page.scope, page.words.map(word => word.id));
}
// The CEFR level of the page being read, by lexical coverage: the lowest level such that the words up to it make at least
// 95 % of the page's words of known level (the coverage at which a text is read with understanding — Laufer 1989, Nation
// 2006). null with too few levelled words to tell. Practice material is pitched at it (it used to be A2–B1 for everyone,
// linguistic review 2026-11-15).
const PAGE_LEVEL_COVERAGE = 0.95, PAGE_LEVEL_MIN_WORDS = 30;
function currentPageCefrLevel() {
    try {
        const levels = calculateCurrentPageStats().levels;
        const order = CEFR_LEVELS.filter(level => level !== 'unknown');
        const total = order.reduce((sum, level) => sum + levels[level].total, 0);
        if (total < PAGE_LEVEL_MIN_WORDS) return null;
        let covered = 0;
        for (const level of order) { covered += levels[level].total; if (covered >= total * PAGE_LEVEL_COVERAGE) return level; }
        return order[order.length - 1];
    } catch (e) { return null; }   // no book or page laid out yet: no estimate, practice keeps its default
}

Object.assign(I18N, {
    statsKnownSelf: { uk: 'Знали самі', en: 'Knew yourself', fr: 'Compris seul', ru: 'Знали сами', zh: '自己读懂', ko: '스스로 이해', hi: 'खुद समझे', ga: 'Thuig tú féin' },
    statsTranslated: { uk: 'Перекладали', en: 'Looked up', fr: 'Traduits', ru: 'Переводили', zh: '查过', ko: '찾아본 단어', hi: 'अनुवाद देखा', ga: 'Aistrithe' },
    statsKnownOf: { uk: '{a} з {b} слів', en: '{a} of {b} words', fr: '{a} sur {b} mots', ru: '{a} из {b} слов', zh: '{b} 个词中的 {a} 个', ko: '{b}개 중 {a}개', hi: '{b} में से {a} शब्द', ga: '{a} as {b} focal' },
    statsOf: { uk: '{a} з {b}', en: '{a} of {b}', fr: '{a} sur {b}', ru: '{a} из {b}', zh: '{a}/{b}', ko: '{a}/{b}', hi: '{b} में {a}', ga: '{a} as {b}' },
    statsTranslatedWords: { uk: 'Перекладені слова', en: 'Words you looked up', fr: 'Mots traduits', ru: 'Переведённые слова', zh: '查过的词', ko: '찾아본 단어', hi: 'अनुवाद देखे गए शब्द', ga: 'Focail a d’aistrigh tú' },
    statsByLevel: { uk: 'За рівнями — скільки слів знали самі', en: 'By level — words you knew yourself', fr: 'Par niveau — mots compris seul', ru: 'По уровням — сколько слов знали сами', zh: '按级别——自己读懂的词', ko: '수준별 — 스스로 이해한 단어', hi: 'स्तर के अनुसार — खुद समझे शब्द', ga: 'De réir leibhéil — focail a thuig tú féin' },
    statsKnownLevelHint: { uk: '{p}% слів цього рівня ви знали самі', en: 'You knew {p}% of this level’s words yourself', fr: 'Vous avez compris seul {p} % des mots de ce niveau', ru: '{p}% слов этого уровня вы знали сами', zh: '此级别 {p}% 的词你自己读懂了', ko: '이 수준 단어의 {p}%를 스스로 이해했습니다', hi: 'इस स्तर के {p}% शब्द आप खुद समझे', ga: 'Thuig tú féin {p}% d’fhocail an leibhéil seo' },
});
// Розуміння за рівнями A1–C2 (+ «Інше» — слова, яких нема в словнику рівнів): рядок на рівень, у якому є слова сторінки, —
// смужка «частка слів, які знали самі» і «N з M» (користувач: «88% 8 сл.» і «0% 1 сл.» читались незрозуміло).
function renderCefrDistribution(stats) {
    const bar = document.getElementById('reading-stats-cefr-bar');
    const list = document.getElementById('reading-stats-cefr-list');
    if (!bar || !list) return;
    bar.replaceChildren(); list.replaceChildren();
    for (const level of CEFR_LEVELS) {
        const l = stats.levels[level];
        if (!l.total) continue;
        const row = document.createElement('div');
        row.className = 'cefr-row'; row.dataset.level = level;
        const name = document.createElement('b');
        name.textContent = level === 'unknown' ? t('statsUnknownShort') : level;
        if (level === 'unknown') name.title = t('statsUnknown');
        const track = document.createElement('span'); track.className = 'cefr-track';
        const fill = document.createElement('span'); fill.className = `cefr-fill cefr-${level.toLowerCase()}`;
        fill.style.width = `${l.readingPercent}%`;
        track.appendChild(fill);
        const count = document.createElement('span'); count.className = 'cefr-count';
        count.textContent = t('statsOf').replace('{a}', l.total - l.helped).replace('{b}', l.total);
        row.append(name, track, count);
        row.title = t('statsKnownLevelHint').replace('{p}', Math.round(l.readingPercent));
        list.appendChild(row);
    }
    bar.classList.add('empty'); bar.hidden = true;
}
// Перекладені на цій сторінці слова (кожне один раз), найскладніші першими, з кольоровою позначкою рівня.
function renderTappedWords(stats) {
    const box = document.getElementById('stats-tapped-box'), list = document.getElementById('stats-tapped-list');
    if (!box || !list) return;
    list.replaceChildren();
    const seen = new Set(), order = level => { const i = CEFR_LEVELS.indexOf(level); return level === 'unknown' ? -1 : i; };
    const words = stats.tapped.filter(r => !seen.has(r.normalized) && seen.add(r.normalized)).sort((a, b) => order(b.cefr) - order(a.cefr));
    for (const r of words.slice(0, 40)) {
        const chip = document.createElement('span'); chip.className = 'stats-word';
        const dot = document.createElement('i'); dot.className = `cefr-${r.cefr.toLowerCase()}`;
        chip.title = r.cefr === 'unknown' ? t('statsUnknown') : r.cefr;
        chip.append(dot, document.createTextNode(r.word));
        list.appendChild(chip);
    }
    box.hidden = !words.length;
}
function displayedLearningPercent(value) {
    return `${Math.round(value)}%`;
}
function updateReadingStatsNow() {
    readingStatsFrame = 0;
    const button = document.getElementById('reading-stats-button');
    const popover = document.getElementById('reading-stats-popover');
    if (!button || !popover) return;
    const stats = calculateCurrentPageStats();
    const value = document.getElementById('reading-stats-value');
    value.textContent = stats.total ? displayedLearningPercent(stats.readingPercent) : '—';
    button.style.setProperty('--coverage', `${stats.readingPercent * 3.6}deg`);
    button.disabled = !state.bookKey || !stats.total;
    button.setAttribute('aria-label', `${t('statsReading')}: ${displayedLearningPercent(stats.readingPercent)}`);
    document.getElementById('stats-reading-pct').textContent = displayedLearningPercent(stats.readingPercent);
    document.getElementById('stats-known-of').textContent = t('statsKnownOf').replace('{a}', stats.independent).replace('{b}', stats.total);
    document.getElementById('stats-helped').textContent = String(stats.helped);
    document.getElementById('reading-stats-ring').style.setProperty('--coverage', `${stats.readingPercent * 3.6}deg`);
    renderTappedWords(stats);
    renderCefrDistribution(stats);
}
function refreshReadingStats() {
    cancelAnimationFrame(readingStatsFrame);
    readingStatsFrame = requestAnimationFrame(updateReadingStatsNow);
}
function closeReadingStats() {
    const button = document.getElementById('reading-stats-button');
    const popover = document.getElementById('reading-stats-popover');
    if (!button || !popover) return;
    popover.hidden = true; button.setAttribute('aria-expanded', 'false');
}

const readingStatsButton = document.getElementById('reading-stats-button');
const readingStatsPopover = document.getElementById('reading-stats-popover');
readingStatsButton?.addEventListener('click', event => {
    event.stopPropagation();
    const opening = readingStatsPopover.hidden;
    readingStatsPopover.hidden = !opening;
    readingStatsButton.setAttribute('aria-expanded', String(opening));
    if (opening) updateReadingStatsNow();
});
document.addEventListener('pointerdown', event => {
    if (!readingStatsPopover?.hidden && !event.target.closest('.reading-stats-control')) closeReadingStats();
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeReadingStats(); });
refreshReadingStats();
onI18nApplied(refreshReadingStats);   // написи після зміни мови (applyI18n, js/core-i18n.js)

// Every page turn in a text book refreshes the statistics of what is on it (js/navigation.js).
onTextPageShown(() => refreshReadingStats());
