// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «Звуки й букви» (owner 2026-12-12: «потрібно придумати такі ігри, які поступово людей, які взагалі ще не вміють
// писати на французькій мові, ... ведуть в режим можливості написання»; «Так, роби» for this first level) ==========
// Level 1 of «Шлях до письма» (plan, idea 22): the very first step for someone who cannot write French yet. French only.
// Ten stages, each a small group of sounds and the letters that write them (ou · u, o · au · eau, é · è · ê, an · en · on, …,
// the letters with a hat, eu · œu). A stage opens with its letter groups and an example word each (a tap says it), then a round:
// a word is SAID (speakInLang, js/tts.js) and shown with a gap where the sound is; the reader taps which letters fill the gap
// (no keyboard needed). A wrong answer shows the right letters and the word comes back once at the end of the round.
// A round is 10 words: the stage's own words, plus up to 3 from stages already passed. 8 of 10 right the first time passes the
// stage and opens the next one (kept on the device, SO_KEY). Built-in words with a Ukrainian / English meaning, so a beginner
// needs no saved words. No network or AI request (speech may use the reader's own voice server). window.__sounds is the test hook.
(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        gSounds: L('Звуки й букви', 'Sounds and letters', 'Les sons et les lettres', 'Звуки и буквы', '声音与字母', '소리와 글자', 'ध्वनियाँ और अक्षर',
            'Fuaimeanna agus litreacha', 'Sonidos y letras', 'الأصوات والحروف'),
        gSoundsDesc: L('Перший крок до письма французькою: якими буквами пишеться кожен звук', 'First step to writing French: which letters write each sound',
            'Premier pas vers l’écrit : quelles lettres écrivent chaque son', 'Первый шаг к письму по-французски: какими буквами пишется каждый звук',
            '学写法语的第一步：每个音用哪些字母写', '프랑스어 쓰기 첫걸음: 각 소리를 어떤 글자로 쓰는지', 'फ़्रेंच लिखने की पहली सीढ़ी: हर ध्वनि किन अक्षरों से लिखी जाती है',
            'An chéad chéim chun Fraincis a scríobh: na litreacha do gach fuaim', 'Primer paso para escribir en francés: qué letras escriben cada sonido',
            'أول خطوة لكتابة الفرنسية: بأي حروف يُكتب كل صوت'),
        glStages: L('Етапи', 'Stages', 'Étapes', 'Этапы', '阶段', '단계', 'चरण', 'Céimeanna', 'Etapas', 'المراحل'),
        glStage: L('Етап {n}', 'Stage {n}', 'Étape {n}', 'Этап {n}', '第 {n} 阶段', '{n}단계', 'चरण {n}', 'Céim {n}', 'Etapa {n}', 'المرحلة {n}'),
        glLearn: L('Послухайте, як пишуться ці звуки: торкніться слова', 'Hear how these sounds are written: tap a word',
            'Écoutez comment s’écrivent ces sons : touchez un mot', 'Послушайте, как пишутся эти звуки: коснитесь слова', '听听这些音怎么写：点一个单词',
            '이 소리들을 어떻게 쓰는지 들어 보세요: 단어를 누르세요', 'सुनें ये ध्वनियाँ कैसे लिखी जाती हैं: किसी शब्द को छुएँ', 'Éist conas a scríobhtar na fuaimeanna seo: tapáil focal',
            'Escucha cómo se escriben estos sonidos: toca una palabra', 'استمع كيف تُكتب هذه الأصوات: المس كلمة'),
        glStart: L('Почати', 'Start', 'Commencer', 'Начать', '开始', '시작', 'शुरू करें', 'Tosaigh', 'Empezar', 'ابدأ'),
        glPick: L('Якими буквами пишеться пропуск?', 'Which letters fill the gap?', 'Quelles lettres remplissent le trou ?', 'Какими буквами пишется пропуск?',
            '空格里该写哪些字母？', '빈칸에 들어갈 글자는?', 'खाली जगह में कौन-से अक्षर आएँगे?', 'Cé na litreacha a líonann an bhearna?', '¿Qué letras llenan el hueco?',
            'أي حروف تملأ الفراغ؟'),
        glPassed: L('Етап пройдено! Наступний відкрито', 'Stage passed! The next one is open', 'Étape réussie ! La suivante est ouverte',
            'Этап пройден! Следующий открыт', '阶段通过！下一阶段已开放', '단계 통과! 다음 단계가 열렸어요', 'चरण पूरा! अगला खुल गया', 'Céim curtha díot! Tá an chéad cheann eile oscailte',
            '¡Etapa superada! La siguiente está abierta', 'اجتزت المرحلة! فُتحت التالية'),
        glAllPassed: L('Усі етапи пройдено! Далі гра «Як пишеться»', 'Every stage passed! Next: «How it’s spelled»', 'Toutes les étapes réussies ! Ensuite : « Comment ça s’écrit »',
            'Все этапы пройдены! Дальше игра «Как пишется»', '全部阶段通过！下一步：「怎么拼写」', '모든 단계 통과! 다음은 «철자 맞히기»', 'सभी चरण पूरे! आगे: «वर्तनी»',
            'Gach céim curtha díot! Ar aghaidh: «Conas a litrítear é»', '¡Todas las etapas superadas! Sigue: «Cómo se escribe»', 'اجتزت كل المراحل! التالي: «كيف تُكتب»'),
        glNotYet: L('Щоб пройти етап, потрібно {n} з {m} з першого разу', 'To pass the stage: {n} of {m} right the first time',
            'Pour réussir l’étape : {n} sur {m} justes du premier coup', 'Чтобы пройти этап, нужно {n} из {m} с первого раза', '一次答对 {m} 个中的 {n} 个即可通过',
            '{m}개 중 {n}개를 한 번에 맞히면 통과', 'चरण पार करने के लिए {m} में से {n} पहली बार में सही', 'Chun an chéim a chur díot: {n} as {m} ceart an chéad uair',
            'Para superar la etapa: {n} de {m} correctas a la primera', 'لاجتياز المرحلة: {n} من {m} صحيحة من أول مرة'),
        glNextStage: L('Наступний етап', 'Next stage', 'Étape suivante', 'Следующий этап', '下一阶段', '다음 단계', 'अगला चरण', 'An chéad chéim eile', 'Siguiente etapa', 'المرحلة التالية'),
        glLocked: L('Відкриється після попереднього етапу', 'Opens after the stage before', 'S’ouvre après l’étape précédente', 'Откроется после предыдущего этапа',
            '完成上一阶段后开放', '앞 단계를 마치면 열려요', 'पिछला चरण पूरा होने पर खुलेगा', 'Osclóidh sé tar éis na céime roimhe', 'Se abre tras la etapa anterior',
            'تُفتح بعد المرحلة السابقة'),
        glDone: L('пройдено', 'passed', 'réussie', 'пройден', '已通过', '통과', 'पूरा', 'curtha díot', 'superada', 'مُجتازة')
    });

    const SO_KEY = 'reader_game_sounds';
    const SO_ROUND = 10, SO_PASS = 8, SO_REVIEW = 3;
    const cfg = { nextMs: 1100 };   // a right answer moves on by itself after this pause; a wrong one waits for «Далі»

    // A word is written with its gap in brackets: 'l[ou]p' = l + ou + p. [word, Ukrainian, English].
    // opts: the letters offered for every gap of the stage; family: the offer for a gap of that letter (stage 9, the hats).
    const STAGES = [
        { opts: ['ou', 'u', 'o'], words: [['l[ou]p', 'вовк', 'wolf'], ['j[ou]r', 'день', 'day'], ['s[ou]pe', 'суп', 'soup'], ['r[ou]ge', 'червоний', 'red'],
            ['b[ou]che', 'рот', 'mouth'], ['n[ou]s', 'ми', 'we'], ['l[u]ne', 'місяць', 'moon'], ['m[u]r', 'стіна', 'wall'], ['s[u]cre', 'цукор', 'sugar'],
            ['j[u]pe', 'спідниця', 'skirt'], ['pl[u]me', 'перо', 'feather'], ['r[u]e', 'вулиця', 'street']] },
        { opts: ['o', 'au', 'eau', 'ou'], words: [['m[o]t', 'слово', 'word'], ['r[o]se', 'троянда', 'rose'], ['d[o]s', 'спина', 'back'], ['p[o]mme', 'яблуко', 'apple'],
            ['[au]to', 'машина', 'car'], ['ch[au]d', 'гарячий', 'hot'], ['j[au]ne', 'жовтий', 'yellow'], ['s[au]ce', 'соус', 'sauce'],
            ['bat[eau]', 'човен', 'boat'], ['chap[eau]', 'капелюх', 'hat'], ['cad[eau]', 'подарунок', 'gift'], ['[eau]', 'вода', 'water']] },
        { opts: ['é', 'è', 'ê', 'e'], words: [['caf[é]', 'кава', 'coffee'], ['[é]cole', 'школа', 'school'], ['[é]toile', 'зірка', 'star'], ['march[é]', 'ринок', 'market'],
            ['ann[é]e', 'рік', 'year'], ['m[è]re', 'мама', 'mother'], ['p[è]re', 'тато', 'father'], ['fr[è]re', 'брат', 'brother'], ['z[è]bre', 'зебра', 'zebra'],
            ['l[è]vre', 'губа', 'lip'], ['f[ê]te', 'свято', 'party'], ['t[ê]te', 'голова', 'head'], ['for[ê]t', 'ліс', 'forest'], ['fen[ê]tre', 'вікно', 'window'],
            ['r[ê]ve', 'мрія', 'dream']] },
        { opts: ['an', 'en', 'on', 'in'], words: [['bl[an]c', 'білий', 'white'], ['gr[an]d', 'великий', 'big'], ['d[an]se', 'танець', 'dance'], ['or[an]ge', 'апельсин', 'orange'],
            ['m[an]teau', 'пальто', 'coat'], ['d[en]t', 'зуб', 'tooth'], ['v[en]t', 'вітер', 'wind'], ['c[en]t', 'сто', 'hundred'], ['l[en]t', 'повільний', 'slow'],
            ['v[en]dredi', 'пʼятниця', 'Friday'], ['b[on]', 'добрий', 'good'], ['p[on]t', 'міст', 'bridge'], ['m[on]de', 'світ', 'world'], ['ball[on]', 'мʼяч', 'ball'],
            ['mais[on]', 'будинок', 'house']] },
        { opts: ['in', 'ain', 'ein', 'un'], words: [['lap[in]', 'кролик', 'rabbit'], ['jard[in]', 'сад', 'garden'], ['v[in]', 'вино', 'wine'], ['mat[in]', 'ранок', 'morning'],
            ['sap[in]', 'ялина', 'fir tree'], ['moul[in]', 'млин', 'mill'], ['p[ain]', 'хліб', 'bread'], ['m[ain]', 'рука', 'hand'], ['dem[ain]', 'завтра', 'tomorrow'],
            ['tr[ain]', 'потяг', 'train'], ['b[ain]', 'ванна', 'bath'], ['pl[ein]', 'повний', 'full'], ['fr[ein]', 'гальмо', 'brake'], ['c[ein]ture', 'пасок', 'belt'],
            ['p[ein]ture', 'фарба', 'paint']] },
        { opts: ['oi', 'oin', 'ou', 'o'], words: [['r[oi]', 'король', 'king'], ['m[oi]', 'я', 'me'], ['t[oi]', 'ти', 'you'], ['f[oi]s', 'раз', 'time (once)'],
            ['p[oi]sson', 'риба', 'fish'], ['v[oi]ture', 'автомобіль', 'car'], ['ét[oi]le', 'зірка', 'star'], ['c[oin]', 'куток', 'corner'], ['l[oin]', 'далеко', 'far'],
            ['p[oin]t', 'крапка', 'dot'], ['bes[oin]', 'потреба', 'need'], ['f[oin]', 'сіно', 'hay']] },
        { opts: ['ch', 'gn', 'qu', 'k'], words: [['[ch]at', 'кіт', 'cat'], ['[ch]ien', 'пес', 'dog'], ['va[ch]e', 'корова', 'cow'], ['[ch]aise', 'стілець', 'chair'],
            ['po[ch]e', 'кишеня', 'pocket'], ['monta[gn]e', 'гора', 'mountain'], ['a[gn]eau', 'ягня', 'lamb'], ['li[gn]e', 'лінія', 'line'],
            ['champi[gn]on', 'гриб', 'mushroom'], ['si[gn]e', 'знак', 'sign'], ['[qu]atre', 'чотири', 'four'], ['[qu]and', 'коли', 'when'], ['cas[qu]e', 'шолом', 'helmet'],
            ['[qu]i', 'хто', 'who'], ['musi[qu]e', 'музика', 'music']] },
        { opts: ['ç', 'c', 'ss', 's'], words: [['gar[ç]on', 'хлопчик', 'boy'], ['le[ç]on', 'урок', 'lesson'], ['fran[ç]ais', 'французький', 'French'], ['ma[ç]on', 'муляр', 'mason'],
            ['[c]erise', 'вишня', 'cherry'], ['gla[c]e', 'морозиво', 'ice cream'], ['poli[c]e', 'поліція', 'police'], ['pou[c]e', 'великий палець', 'thumb'],
            ['poi[ss]on', 'риба', 'fish'], ['cla[ss]e', 'клас', 'class'], ['mou[ss]e', 'піна', 'foam'], ['pa[ss]er', 'проходити', 'to pass'],
            ['[s]oleil', 'сонце', 'sun'], ['[s]alade', 'салат', 'salad'], ['[s]ac', 'сумка', 'bag'], ['[s]ept', 'сім', 'seven']] },
        { family: { 'à': ['à', 'a', 'â'], 'â': ['â', 'a', 'à'], 'î': ['î', 'i', 'ï'], 'ô': ['ô', 'o', 'au'], 'û': ['û', 'u', 'ù'] },
            words: [['l[à]', 'там', 'there'], ['voil[à]', 'ось', 'here it is'], ['déj[à]', 'вже', 'already'], ['p[â]te', 'тісто', 'dough'], ['ch[â]teau', 'замок', 'castle'],
                ['g[â]teau', 'торт', 'cake'], ['[â]ne', 'віслюк', 'donkey'], ['[î]le', 'острів', 'island'], ['d[î]ner', 'вечеря', 'dinner'], ['bo[î]te', 'коробка', 'box'],
                ['h[ô]tel', 'готель', 'hotel'], ['c[ô]te', 'узбережжя', 'coast'], ['dr[ô]le', 'смішний', 'funny'], ['h[ô]pital', 'лікарня', 'hospital'],
                ['s[û]r', 'певний', 'sure'], ['fl[û]te', 'флейта', 'flute'], ['go[û]t', 'смак', 'taste'], ['ao[û]t', 'серпень', 'August']] },
        { opts: ['eu', 'œu', 'ou', 'e'], words: [['f[eu]', 'вогонь', 'fire'], ['bl[eu]', 'синій', 'blue'], ['d[eu]x', 'два', 'two'], ['j[eu]', 'гра', 'game'],
            ['chev[eu]x', 'волосся', 'hair'], ['h[eu]re', 'година', 'hour'], ['c[œu]r', 'серце', 'heart'], ['s[œu]r', 'сестра', 'sister'], ['b[œu]f', 'віл', 'ox'],
            ['[œu]f', 'яйце', 'egg'], ['v[œu]', 'побажання', 'wish']] }
    ];
    // 'l[ou]p' → { word: 'loup', before: 'l', gap: 'ou', after: 'p' }
    function parse(spec) {
        const m = /^([^\[]*)\[([^\]]+)\](.*)$/.exec(spec);
        return { word: m[1] + m[2] + m[3], before: m[1], gap: m[2], after: m[3], key: spec };
    }
    // The letter groups a stage teaches, in order, each with its first word (the intro screen).
    function stageUnits(si) {
        const s = STAGES[si], seen = new Map();
        for (const w of s.words) { const p = parse(w[0]); if (!seen.has(p.gap)) seen.set(p.gap, p.word); }
        return [...seen].map(([gap, word]) => ({ gap, word }));
    }
    const stageName = si => stageUnits(si).map(u => u.gap).join(' · ');
    function offerFor(si, gap) {
        const s = STAGES[si];
        return s.family ? (s.family[gap] || [gap]).slice() : s.opts.slice();
    }

    function readProgress() {
        try { const v = JSON.parse(readStored(SO_KEY) || '{}'); return { passed: Math.max(0, Math.min(STAGES.length, Number(v.passed) || 0)) }; } catch (e) { return { passed: 0 }; }
    }
    function savePassed(n) { const p = readProgress(); if (n > p.passed) writeStored(SO_KEY, JSON.stringify({ passed: n })); }
    // Stages 0..passed are open (passed = how many are done, in order).
    const isOpen = si => si <= readProgress().passed;
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    function meaning(w) { const tl = typeof state === 'object' && state ? state.targetLang : 'uk'; return tl === 'fr' ? '' : tl === 'uk' ? w[1] : w[2]; }
    // A round: up to SO_REVIEW words of stages already passed, the rest from this stage (each letter group at least once).
    function chooseRound(si) {
        const own = shuffle(STAGES[si].words.slice());
        const units = stageUnits(si).map(u => u.gap), first = [];
        for (const g of units) { const k = own.findIndex(w => parse(w[0]).gap === g); if (k >= 0) first.push(...own.splice(k, 1)); }
        const before = [];
        for (let i = 0; i < si; i++) for (const w of STAGES[i].words) before.push({ w, si: i });
        const seen = new Set(STAGES[si].words.map(w => parse(w[0]).word));   // a word in two stages (étoile, poisson) comes once
        const review = [];
        for (const x of shuffle(before)) {
            const word = parse(x.w[0]).word;
            if (review.length >= (si ? SO_REVIEW : 0)) break;
            if (!seen.has(word)) { seen.add(word); review.push(x); }
        }
        const mine = first.concat(own).slice(0, SO_ROUND - review.length).map(w => ({ w, si }));
        return shuffle(mine.concat(review)).map(({ w, si: from }) => ({ ...parse(w[0]), tr: meaning(w), si: from }));
    }
    function say(text) { if (typeof speakInLang === 'function') { try { speakInLang(text, 'fr'); } catch (e) {} } }

    // ---------------------------------------------------------------- the game
    let view = null;   // { screen: 'stages' | 'intro' | 'round' | 'end', stage, round } (test hook reads it)
    function startSounds(body) {
        const root = document.createElement('div');
        root.className = 'gp gs gl';
        body.appendChild(root);
        let alive = true, nextTimer = 0;
        view = { screen: 'stages', stage: 0, round: null };
        const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
        const btn = (cls, text, fn) => { const b = mk('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };

        function stages() {
            clearTimeout(nextTimer);
            view = { screen: 'stages', stage: view.stage, round: null };
            const passed = readProgress().passed;
            const list = mk('ol', 'gl-stages');
            STAGES.forEach((s, si) => {
                const open = si <= passed, li = mk('li');
                const b = btn('gl-stage', '', () => intro(si));
                b.dataset.stage = String(si); b.disabled = !open;
                b.classList.toggle('is-done', si < passed); b.classList.toggle('is-now', si === passed);
                b.append(mk('span', 'gl-stage-n', fill('glStage', { n: si + 1 })), mk('span', 'gl-stage-units', stageName(si)));
                b.lastChild.lang = 'fr';
                b.append(mk('span', 'gl-stage-state', si < passed ? '✓ ' + t('glDone') : open ? '' : t('glLocked')));
                li.appendChild(b); list.appendChild(li);
            });
            root.replaceChildren(mk('h3', 'gl-title', t('glStages')), list);
        }
        function intro(si) {
            if (!isOpen(si)) return;
            view = { screen: 'intro', stage: si, round: null };
            const rows = mk('div', 'gl-units');
            for (const u of stageUnits(si)) {
                const p = parse(STAGES[si].words.find(w => parse(w[0]).gap === u.gap)[0]);
                const b = btn('gl-unit', '', () => say(p.word));
                b.dataset.gap = u.gap; b.lang = 'fr';
                const ex = mk('span', 'gl-unit-word');
                ex.append(p.before, mk('b', '', p.gap), p.after);
                b.append(mk('span', 'gl-unit-gap', u.gap), ex, mk('span', 'gl-unit-say', '🔊'));
                rows.appendChild(b);
            }
            root.replaceChildren(mk('h3', 'gl-title', fill('glStage', { n: si + 1 }) + ': ' + stageName(si)), mk('p', 'gl-learn', t('glLearn')), rows,
                btn('gp-again gl-start', t('glStart'), () => play(si)), btn('gl-back', '‹ ' + t('glStages'), stages));
        }
        function play(si) {
            const items = chooseRound(si);
            view = { screen: 'round', stage: si, round: { items, queue: items.slice(), i: -1, first: new Map(), again: new Set() } };
            root.replaceChildren();
            root.innerHTML = '<div class="gp-bar gp-bar-top"><span class="gl-head"></span><span class="gw-count"></span></div><div class="gp-progress" aria-hidden="true"><span class="gp-progress-bar"></span></div><div class="gs-card"><button type="button" class="gs-say"><span class="gs-say-icon" aria-hidden="true">🔊</span><span class="gs-say-t"></span></button><p class="gs-tr"></p><p class="gl-word" lang="fr"></p><p class="gs-q"></p><div class="gs-opts gl-opts"></div><p class="gw-result" aria-live="polite"></p><button type="button" class="gw-next" hidden></button></div>';
            root.querySelector('.gl-head').textContent = fill('glStage', { n: si + 1 }) + ': ' + stageName(si);
            root.querySelector('.gs-say-t').textContent = t('gwListen');
            root.querySelector('.gs-say').addEventListener('click', () => { const q = cur(); if (q) say(q.word); });
            root.querySelector('.gs-q').textContent = t('glPick');
            root.querySelector('.gw-next').textContent = t('gwNext');
            root.querySelector('.gw-next').addEventListener('click', next);
            next();
        }
        const cur = () => { const r = view.round; return r && r.queue[r.i]; };
        function progress() {
            const r = view.round;
            root.querySelector('.gp-progress-bar').style.width = (100 * r.first.size / r.items.length) + '%';
            root.querySelector('.gw-count').textContent = `${Math.min(r.i + 1, r.queue.length)} / ${r.queue.length}`;
        }
        function showWord(q, fillWith, cls) {
            const w = root.querySelector('.gl-word');
            const gap = mk('span', 'gl-gap' + (cls ? ' ' + cls : ''), fillWith || '?');
            w.replaceChildren(q.before, gap, q.after);
        }
        function next() {
            const r = view.round;
            if (!alive || !r) return;
            clearTimeout(nextTimer);
            r.i++;
            if (r.i >= r.queue.length) { end(); return; }
            const q = r.queue[r.i];
            q.answer = null;
            q.offer = shuffle(offerFor(q.si, q.gap));
            const tr = root.querySelector('.gs-tr');
            tr.textContent = q.tr || ''; tr.hidden = !q.tr;
            showWord(q);
            const res = root.querySelector('.gw-result');
            res.textContent = ''; res.className = 'gw-result';
            root.querySelector('.gw-next').hidden = true;
            root.querySelector('.gl-opts').replaceChildren(...q.offer.map(o => {
                const b = btn('gs-opt gl-opt', o, () => answer(o));
                b.dataset.v = o; b.lang = 'fr';
                return b;
            }));
            progress();
            say(q.word);
        }
        function answer(v) {
            const r = view.round, q = cur();
            if (!q || q.answer) return;
            const right = v === q.gap;
            q.answer = right ? 'right' : 'wrong';
            if (!r.first.has(q.key)) r.first.set(q.key, q.answer);
            root.querySelectorAll('.gl-opt').forEach(b => {
                b.disabled = true;
                if (b.dataset.v === q.gap) b.classList.add('is-right'); else if (b.dataset.v === v) b.classList.add('is-wrong');
            });
            showWord(q, q.gap, right ? 'is-right' : 'is-fixed');
            const res = root.querySelector('.gw-result');
            res.className = 'gw-result is-' + q.answer;
            if (right) { res.textContent = t('gsRight'); nextTimer = setTimeout(() => { if (view.round === r) next(); }, cfg.nextMs); }
            else {
                res.textContent = t('gsWrong') + ': ' + q.word;
                if (!r.again.has(q.key)) { r.again.add(q.key); r.queue.push({ ...q, answer: null }); }
                root.querySelector('.gw-next').hidden = false;
                root.querySelector('.gw-next').focus({ preventScroll: true });
                say(q.word);
            }
            progress();
        }
        function end() {
            const r = view.round, si = view.stage;
            const right = [...r.first.values()].filter(v => v === 'right').length, pass = right >= Math.min(SO_PASS, r.items.length);
            if (pass) savePassed(si + 1);
            view = { screen: 'end', stage: si, round: r, right, pass };
            const last = si + 1 >= STAGES.length;
            const box = mk('div', 'gs-end gl-end');
            box.append(mk('p', 'gp-win-title', pass ? t(last ? 'glAllPassed' : 'glPassed') : t('gsDone')),
                mk('p', 'gs-end-line', `${t('gwScore')}: ${right} / ${r.items.length}`));
            if (!pass) box.appendChild(mk('p', 'gs-end-work', fill('glNotYet', { n: SO_PASS, m: SO_ROUND })));
            const acts = mk('div', 'gl-end-acts');
            if (pass && !last) acts.appendChild(btn('gp-again gl-next-stage', t('glNextStage'), () => intro(si + 1)));
            acts.appendChild(btn(pass && !last ? 'gl-again-plain' : 'gp-again', t('gsAgain'), () => play(si)));
            acts.appendChild(btn('gl-back', '‹ ' + t('glStages'), stages));
            box.appendChild(acts);
            root.replaceChildren(box);
            box.querySelector('button').focus({ preventScroll: true });
        }
        const fill = (key, vars) => Object.entries(vars).reduce((s, [k, v]) => s.split('{' + k + '}').join(String(v)), t(key));
        const passed = readProgress().passed;
        if (passed < STAGES.length) intro(passed); else stages();
        return { stop() { alive = false; clearTimeout(nextTimer); view = null; } };
    }

    registerReaderGame({ id: 'sounds', icon: 'i-speak', chip: '#e0457b', title: 'gSounds', desc: 'gSoundsDesc', start: startSounds });

    window.__sounds = {
        cfg, constants: { SO_ROUND, SO_PASS, SO_REVIEW, SO_KEY, stages: STAGES.length },
        parse, stageUnits, stageName, offerFor, chooseRound, progress: readProgress,
        words: si => STAGES[si].words.map(w => parse(w[0]).word),
        view: () => view && { screen: view.screen, stage: view.stage, right: view.right, pass: view.pass,
            queue: view.round ? view.round.queue.map(q => ({ word: q.word, gap: q.gap, si: q.si, offer: (q.offer || []).slice(), answer: q.answer || '' })) : [],
            i: view.round ? view.round.i : -1 }
    };
})();
