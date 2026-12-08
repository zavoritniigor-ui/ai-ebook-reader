// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «Як пишеться» (owner, 2026-12-08: «гра для запам'ятовування написання слів, для написання правильно звуків,
// оскільки в французькій мові кілька букв можуть мати різні звуки в різних умовах»; French and English) ==========
// A round is 10 words. Each word is SAID (speakInLang, js/tts.js: Kokoro / the reader's voice) and the reader either
//   • «Почуй і обери» — picks the right spelling among 3–4 that sound alike (bateau / batau / batô / bateaux), or
//   • «Диктант» — types the word; a wrong letter group is shown in red, a missing or wrong accent (é è ê …) only in orange
//     and counts as half a mistake.
// The words are the reader's OWN looked-up words of that language (the saved single-word translations of js/translation.js:
// IndexedDB «reader-translations», the same source as «Пари» in js/games.js), topped up from a built-in list of tricky words.
// Repetition: every word has a box (0–5, localStorage SP_BOX_KEY). A mistake puts it back to 0 and it comes again later in
// the same round; low boxes come first in the next rounds; box 0–1 is asked as «choose», from box 2 on as dictation.
// Look-alike spellings come from sound groups of letters (SP_GROUPS: the same sound written another way, such as
// eau/au/o/ô, ain/ein/in, é/er/ez/ai, ph/f, ss/ç/c, doubled consonants, silent final letters); a look-alike that is a real
// word of the CEFR lexicon (js/cefr-lexicon-data.js) is never offered. No network or AI request (speech may use the voice server).
// Step 1 of the owner's plan; the sound-by-sound tasks and «Ваші пастки» come next. window.__spell is the test hook.
(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        gSpell: L('Як пишеться', 'How it’s spelled', 'Comment ça s’écrit', 'Как пишется', '怎么拼写', '철자 맞히기', 'वर्तनी', 'Conas a litrítear é', 'Cómo se escribe', 'كيف تُكتب'),
        gSpellDesc: L('Почуйте слово й оберіть або напишіть, як воно пишеться', 'Hear a word, then pick or type how it is spelled',
            'Écoutez un mot, puis choisissez ou tapez son orthographe', 'Услышьте слово и выберите или напишите, как оно пишется',
            '听一个单词，然后选出或写出它的拼法', '단어를 듣고 철자를 고르거나 입력하세요', 'शब्द सुनें, फिर उसकी वर्तनी चुनें या लिखें',
            'Éist le focal, ansin roghnaigh nó clóscríobh a litriú', 'Escucha una palabra y elige o escribe cómo se escribe',
            'استمع إلى كلمة ثم اختر أو اكتب طريقة كتابتها'),
        gwListen: L('Послухати ще раз', 'Listen again', 'Réécouter', 'Послушать ещё раз', '再听一遍', '다시 듣기', 'फिर से सुनें', 'Éist arís', 'Escuchar otra vez', 'استمع مرة أخرى'),
        gsChoose: L('Яке написання правильне?', 'Which spelling is right?', 'Quelle orthographe est la bonne ?', 'Какое написание правильное?',
            '哪种拼法是对的？', '어느 철자가 맞나요?', 'कौन-सी वर्तनी सही है?', 'Cén litriú atá ceart?', '¿Qué escritura es la correcta?', 'أي كتابة هي الصحيحة؟'),
        gsType: L('Напишіть почуте слово', 'Type the word you hear', 'Écrivez le mot entendu', 'Напишите услышанное слово',
            '写出你听到的单词', '들은 단어를 입력하세요', 'सुना हुआ शब्द लिखें', 'Clóscríobh an focal a chloiseann tú', 'Escribe la palabra que oyes', 'اكتب الكلمة التي تسمعها'),
        gsCheck: L('Перевірити', 'Check', 'Vérifier', 'Проверить', '检查', '확인', 'जाँचें', 'Seiceáil', 'Comprobar', 'تحقّق'),
        gwNext: L('Далі', 'Next', 'Suivant', 'Дальше', '下一个', '다음', 'आगे', 'Ar aghaidh', 'Siguiente', 'التالي'),
        gsRight: L('Правильно!', 'Right!', 'Bravo !', 'Правильно!', '正确！', '맞아요!', 'सही!', 'Ceart!', '¡Correcto!', 'صحيح!'),
        gwAccent: L('Майже: перевірте знаки над буквами', 'Almost: check the accents', 'Presque : vérifiez les accents', 'Почти: проверьте знаки над буквами',
            '差一点：注意重音符号', '거의 맞아요: 악센트를 확인하세요', 'लगभग: अक्षरों के ऊपर के चिह्न देखें', 'Beagnach: seiceáil na síntí',
            'Casi: revisa los acentos', 'تقريبًا: تحقّق من علامات الحروف'),
        gsWrong: L('Правильно так', 'It is spelled', 'Ça s’écrit', 'Правильно так', '正确拼法', '맞는 철자', 'सही वर्तनी', 'Litrítear é', 'Se escribe', 'تُكتب هكذا'),
        gsYour: L('ви написали', 'you wrote', 'vous avez écrit', 'вы написали', '你写的是', '입력한 답', 'आपने लिखा', 'scríobh tú', 'escribiste', 'كتبتَ'),
        gsDone: L('Раунд завершено', 'Round complete', 'Manche terminée', 'Раунд завершён', '本轮结束', '라운드 끝', 'दौर पूरा', 'Babhta críochnaithe', 'Ronda terminada', 'انتهت الجولة'),
        gwScore: L('Правильно з першого разу', 'Right the first time', 'Justes du premier coup', 'Правильно с первого раза', '一次答对',
            '한 번에 맞힘', 'पहली बार में सही', 'Ceart an chéad uair', 'Correctas a la primera', 'صحيحة من أول مرة'),
        gsWork: L('Над цими словами ще попрацюємо', 'These words will come back', 'Ces mots reviendront', 'К этим словам ещё вернёмся',
            '这些单词还会再出现', '이 단어들은 다시 나와요', 'ये शब्द फिर आएँगे', 'Tiocfaidh na focail seo ar ais', 'Estas palabras volverán', 'ستعود هذه الكلمات'),
        gsAgain: L('Ще раунд', 'Another round', 'Encore une manche', 'Ещё раунд', '再来一轮', '한 판 더', 'एक और दौर', 'Babhta eile', 'Otra ronda', 'جولة أخرى'),
        gsWord: L('Слово', 'Word', 'Mot', 'Слово', '单词', '단어', 'शब्द', 'Focal', 'Palabra', 'كلمة'),
        gsAnswer: L('Ваша відповідь', 'Your answer', 'Votre réponse', 'Ваш ответ', '你的答案', '내 답', 'आपका उत्तर', 'Do fhreagra', 'Tu respuesta', 'إجابتك')
    });

    const SP_LANGS = ['fr', 'en'];
    const SP_ROUND = 10;                      // words in a round (owner's plan, 2026-12-08)
    const SP_POOL = 80;                       // the newest this many own words are the pool a round draws from
    const SP_BOX_MAX = 5, SP_TYPE_FROM = 2;   // box 0–1: «choose»; from box 2: dictation
    const SP_BOX_KEY = 'reader_game_spell_boxes', SP_LANG_KEY = 'reader_game_spell_lang';
    // nextMs: a right answer moves on by itself after this pause; a wrong one waits for «Далі».
    const cfg = { nextMs: 1100 };
    const FR_ACCENTS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'û', 'ù', 'œ'];

    // Tricky words for a reader with too few own words: [word, uk, ru, translation into the other game language].
    const STARTER = {
        fr: [['beaucoup', 'багато', 'много', 'a lot'], ['oiseau', 'птах', 'птица', 'bird'], ['maison', 'будинок', 'дом', 'house'],
            ['château', 'замок', 'замок', 'castle'], ['fenêtre', 'вікно', 'окно', 'window'], ['pain', 'хліб', 'хлеб', 'bread'],
            ['temps', 'час', 'время', 'time'], ['enfant', 'дитина', 'ребёнок', 'child'], ['hiver', 'зима', 'зима', 'winter'],
            ['heureux', 'щасливий', 'счастливый', 'happy'], ['garçon', 'хлопчик', 'мальчик', 'boy'], ['pharmacie', 'аптека', 'аптека', 'pharmacy'],
            ['champignon', 'гриб', 'гриб', 'mushroom'], ['fille', 'дівчинка', 'девочка', 'girl'], ['ville', 'місто', 'город', 'city'],
            ['cerise', 'вишня', 'вишня', 'cherry'], ['gentil', 'добрий', 'добрый', 'kind'], ['chaussure', 'черевик', 'ботинок', 'shoe'],
            ['cœur', 'серце', 'сердце', 'heart'], ['bateau', 'човен', 'лодка', 'boat'], ['chaud', 'гарячий', 'горячий', 'hot'],
            ['poisson', 'риба', 'рыба', 'fish'], ['écrire', 'писати', 'писать', 'to write'], ['froid', 'холодний', 'холодный', 'cold'],
            ['nuit', 'ніч', 'ночь', 'night'], ['montagne', 'гора', 'гора', 'mountain'], ['soleil', 'сонце', 'солнце', 'sun'],
            ['question', 'питання', 'вопрос', 'question'], ['toujours', 'завжди', 'всегда', 'always'], ['heure', 'година', 'час', 'hour']],
        en: [['knight', 'лицар', 'рыцарь', 'chevalier'], ['phone', 'телефон', 'телефон', 'téléphone'], ['write', 'писати', 'писать', 'écrire'],
            ['friend', 'друг', 'друг', 'ami'], ['believe', 'вірити', 'верить', 'croire'], ['receive', 'отримувати', 'получать', 'recevoir'],
            ['island', 'острів', 'остров', 'île'], ['autumn', 'осінь', 'осень', 'automne'], ['beautiful', 'гарний', 'красивый', 'beau'],
            ['thought', 'думка', 'мысль', 'pensée'], ['people', 'люди', 'люди', 'gens'], ['language', 'мова', 'язык', 'langue'],
            ['answer', 'відповідь', 'ответ', 'réponse'], ['listen', 'слухати', 'слушать', 'écouter'], ['weight', 'вага', 'вес', 'poids'],
            ['enough', 'досить', 'достаточно', 'assez'], ['school', 'школа', 'школа', 'école'], ['science', 'наука', 'наука', 'science'],
            ['laugh', 'сміятися', 'смеяться', 'rire'], ['daughter', 'донька', 'дочь', 'fille'], ['guess', 'вгадувати', 'угадывать', 'deviner'],
            ['business', 'справа', 'дело', 'affaires'], ['because', 'тому що', 'потому что', 'parce que'], ['through', 'крізь', 'сквозь', 'à travers'],
            ['kitchen', 'кухня', 'кухня', 'cuisine'], ['often', 'часто', 'часто', 'souvent'], ['night', 'ніч', 'ночь', 'nuit'],
            ['sleep', 'спати', 'спать', 'dormir'], ['address', 'адреса', 'адрес', 'adresse'], ['tomorrow', 'завтра', 'завтра', 'demain']]
    };

    // ---------------------------------------------------------------- look-alike spellings
    // Letter groups in reading order, longest first: a word is cut into these (anything else is one letter).
    const SP_UNITS = {
        fr: ['eaux', 'tion', 'eau', 'aux', 'ain', 'aim', 'ein', 'oin', 'ill', 'œu', 'au', 'ai', 'ei', 'oi', 'ou', 'eu', 'an', 'am', 'en', 'em',
            'in', 'im', 'on', 'om', 'un', 'um', 'ch', 'ph', 'gn', 'qu', 'ss', 'll', 'mm', 'nn', 'tt', 'pp', 'rr', 'ff', 'er', 'ez', 'et'],
        en: ['ough', 'augh', 'eigh', 'tion', 'sion', 'igh', 'tch', 'ee', 'ea', 'ie', 'ei', 'ai', 'ay', 'oa', 'ow', 'ou', 'oo', 'ew', 'ue',
            'eo', 'gu', 'ch', 'sh', 'th', 'ph', 'wh', 'wr', 'kn', 'mb', 'ck', 'qu', 'ss', 'll', 'tt', 'pp', 'ff', 'rr', 'mm', 'nn', 'dd', 'cc', 'gh',
            'er', 'ir', 'ur', 'or', 'ey']
    };
    const VOWELS = /[aeiouyéèêëàâîïôûùœ]/;
    // The same sound written another way: unit → its look-alikes (ctx = where the unit stands: 'start', 'end', 'mid',
    // next = the letter after it). A function may return [] when the context does not fit.
    const SP_GROUPS = {
        fr: {
            eau: () => ['au', 'o', 'ô'], au: c => c.end ? ['eau', 'ot', 'o'] : ['eau', 'o', 'ô'], o: c => c.end ? ['eau', 'au', 'ot'] : ['au', 'ô'], 'ô': () => ['o', 'au'],
            eaux: () => ['aux', 'eau', 'os'], aux: () => ['eaux', 'os', 'au'],
            ain: () => ['ein', 'in', 'un'], ein: () => ['ain', 'in'], in: c => c.next === 'p' || c.next === 'b' ? [] : ['ain', 'ein'], aim: () => ['ain', 'in'],
            an: c => c.next && /[pb]/.test(c.next) ? [] : ['en'], en: c => c.next && /[pb]/.test(c.next) ? [] : ['an'], am: () => ['em', 'an'], em: () => ['am', 'en'],
            'é': c => c.end ? ['er', 'ez', 'ée', 'et'] : ['è', 'ê', 'e', 'ai'], er: c => c.end ? ['é', 'ez', 'et'] : [], ez: c => c.end ? ['er', 'é', 'ais'] : [],
            et: c => c.end ? ['ai', 'é', 'è'] : [], 'è': () => ['é', 'ê', 'ai'], 'ê': () => ['è', 'é', 'ai', 'e'], ai: c => c.end ? ['ais', 'é', 'et'] : ['è', 'ê', 'ei'],
            ei: () => ['ai', 'è'], oi: () => ['oa', 'oua'], oin: () => ['ouin', 'oain'], 'œu': () => ['eu', 'oeu'], eu: c => c.end ? ['eux', 'œu'] : ['œu'],
            ill: c => c.start ? [] : ['il', 'y', 'ye'], gn: () => ['ni', 'nj'], ph: () => ['f'], f: c => c.prevVowel && !c.end ? ['ff', 'ph'] : ['ph'], ff: () => ['f', 'ph'],
            qu: () => ['k', 'c'], c: c => c.next && /[eiy]/.test(c.next) ? ['s', 'ss'] : c.next && /[aouclr]/.test(c.next) ? ['qu', 'k'] : [],
            'ç': () => ['ss', 's', 'c'], ss: () => ['s', 'ç', 'c'], s: c => c.end ? ['', 't', 'x'] : c.prevVowel && c.next && VOWELS.test(c.next) ? ['z', 'ss'] : [],
            g: c => c.next && /[ei]/.test(c.next) ? ['j'] : [], j: c => c.next && /[ei]/.test(c.next) ? ['g'] : [],
            tion: c => /s$/.test(c.prev) ? [] : ['sion', 'ssion', 'cion'], t: c => c.end ? ['', 'd', 's'] : c.prevVowel && c.next && VOWELS.test(c.next) ? ['tt'] : [],
            d: c => c.end ? ['', 't', 's'] : [], x: c => c.end ? ['s', ''] : [], h: c => c.start ? [''] : [],
            l: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['ll'] : [], ll: () => ['l'], m: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['mm'] : [], mm: () => ['m'],
            n: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['nn'] : [], nn: () => ['n'], tt: () => ['t'], pp: () => ['p'], rr: () => ['r'],
            p: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['pp'] : [], r: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['rr'] : [],
            e: c => c.end ? [''] : [], 'â': () => ['a'], 'î': () => ['i'], 'û': () => ['u'], ou: () => ['oo', 'u']
        },
        en: {
            ee: () => ['ea', 'ie', 'ei'], ea: () => ['ee', 'e', 'ie'], ie: c => c.end ? ['y', 'ey'] : ['ei', 'ee', 'ea'], ei: () => ['ie', 'ee', 'ea'],
            ai: () => ['ay', 'ei', 'a'], ay: c => c.end ? ['ai', 'ey', 'eigh'] : ['ai'], eigh: () => ['ay', 'ai', 'ei'], igh: () => ['i', 'y', 'ie', 'eigh'],
            oa: () => ['o', 'ow', 'oe'], ow: c => c.end ? ['oe', 'ough', 'ou'] : ['ou', 'oa'], ou: () => ['ow', 'oo', 'u'], oo: () => ['u', 'ew', 'ou'],
            ew: () => ['oo', 'ue', 'u'], ue: () => ['ew', 'oo'], ough: () => ['ow', 'uff', 'aw', 'o'], augh: () => ['aw', 'af', 'ough'],
            ph: () => ['f'], f: c => c.prevVowel && !c.end ? ['ff', 'ph'] : ['ph'], ff: () => ['f'], gh: c => c.end ? ['f', 'ff', ''] : [''],
            ck: () => ['k', 'c'], k: c => c.end ? ['ck', 'c'] : c.next && /[aou]/.test(c.next) ? ['c'] : [], c: c => c.next && /[eiy]/.test(c.next) ? ['s', 'ss'] : c.next && /[aou]/.test(c.next) ? ['k'] : [],
            qu: () => ['kw'], wr: () => ['r'], kn: () => ['n'], mb: c => c.end ? ['m'] : [], wh: () => ['w', 'h'], tch: () => ['ch'], ch: c => c.end ? ['tch'] : [],
            ss: c => c.end ? ['s'] : ['s', 'c'], s: c => c.next === 'l' && !c.start ? [''] : c.prevVowel && c.next && /[eiy]/.test(c.next) ? ['c', 'ss'] : [],
            eo: () => ['ee', 'ea', 'e'], gu: c => c.start ? [] : ['gw', 'g'],
            er: () => ['ir', 'ur', 'or'], ir: () => ['er', 'ur'], ur: () => ['er', 'ir'], or: c => c.end ? ['er', 'ar'] : [],
            tion: () => ['sion', 'shun', 'cion'], sion: () => ['tion', 'shun'], y: c => c.end ? ['ie', 'ey', 'i'] : [], ey: c => c.end ? ['y', 'ie'] : [],
            e: c => c.end ? [''] : [], ll: () => ['l'], tt: () => ['t'], pp: () => ['p'], rr: () => ['r'], mm: () => ['m'], nn: () => ['n'], dd: () => ['d'], cc: () => ['c', 'k'],
            l: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['ll'] : [], t: c => c.prev === 's' && c.next === 'e' ? [''] : c.prevVowel && c.next && VOWELS.test(c.next) ? ['tt'] : [],
            p: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['pp'] : [], d: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['dd'] : [],
            r: c => c.prevVowel && c.next && VOWELS.test(c.next) ? ['rr'] : [], h: c => c.start ? [''] : []
        }
    };
    // 'bateau' → ['b','a','t','eau']: longest known letter group first.
    function units(word, lang) {
        const list = SP_UNITS[lang] || [], out = [];
        for (let i = 0; i < word.length;) {
            const u = list.find(x => word.startsWith(x, i)) || word[i];
            out.push(u); i += u.length;
        }
        return out;
    }
    let lexicon = null;   // lang → Set of the CEFR lexicon words (a look-alike that is a real word is never offered)
    function realWords(lang) {
        if (!lexicon) lexicon = {};
        if (!lexicon[lang]) {
            const set = new Set();
            const lex = typeof CEFR_LEXICON === 'object' && CEFR_LEXICON ? CEFR_LEXICON[lang] : null;
            if (lex) for (const lv of Object.keys(lex)) String(lex[lv] || '').split(' ').forEach(w => { if (w) set.add(w.toLocaleLowerCase()); });
            lexicon[lang] = set;
        }
        return lexicon[lang];
    }
    // Every spelling that differs from the word in ONE letter group and could sound the same; then, when those are too
    // few, in two. Never the word itself, never a real word of the lexicon, never shorter than 2 letters.
    function lookAlikes(word, lang) {
        const w = word.toLocaleLowerCase(), us = units(w, lang), groups = SP_GROUPS[lang] || {}, real = realWords(lang);
        const one = new Map();   // spelling → place of the change
        us.forEach((u, i) => {
            const f = groups[u];
            if (!f) return;
            const prev = us[i - 1] || '', next = (us[i + 1] || '')[0] || '';
            const ctx = { start: i === 0, end: i === us.length - 1, next, prev, prevVowel: !!prev && VOWELS.test(prev[prev.length - 1]) };
            for (const alt of f(ctx) || []) {
                if (alt === u) continue;
                const v = us.slice(0, i).join('') + alt + us.slice(i + 1).join('');
                if (!one.has(v)) one.set(v, i);
            }
        });
        const ok = v => v && v !== w && v.length >= 2 && !real.has(v);
        let out = [...one.keys()].filter(ok);
        if (out.length < 3) {
            const two = new Set();
            for (const a of out) for (const b of lookAlikes1(a, lang)) if (ok(b) && b !== w && !out.includes(b)) two.add(b);
            out = out.concat([...two]);
        }
        return out;
    }
    function lookAlikes1(word, lang) {   // one change only (the second step of lookAlikes)
        const us = units(word, lang), groups = SP_GROUPS[lang] || {}, out = [];
        us.forEach((u, i) => {
            const f = groups[u];
            if (!f) return;
            const prev = us[i - 1] || '', next = (us[i + 1] || '')[0] || '';
            for (const alt of f({ start: i === 0, end: i === us.length - 1, next, prev, prevVowel: !!prev && VOWELS.test(prev[prev.length - 1]) }) || [])
                if (alt !== u) out.push(us.slice(0, i).join('') + alt + us.slice(i + 1).join(''));
        });
        return out;
    }
    // 3 look-alikes (fewer when the word has fewer), changes in different places first so the choice is not one letter only.
    function pickChoices(word, lang) {
        const all = shuffle(lookAlikes(word, lang));
        return all.slice(0, 3);
    }

    // ---------------------------------------------------------------- dictation check
    const bare = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
    const norm = s => String(s || '').normalize('NFC').toLocaleLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
    // 'right' | 'accent' (only accents differ: half a mistake) | 'wrong'
    function grade(typed, word) {
        const a = norm(typed), b = norm(word);
        if (a === b) return 'right';
        return a && bare(a) === bare(b) ? 'accent' : 'wrong';
    }
    // The right spelling letter by letter: 'ok', 'accent' (same letter, other accent) or 'bad' (missing or wrong), by the
    // longest common subsequence of the accent-free letters.
    function marks(typed, word) {
        const a = [...norm(typed)], b = [...norm(word)], A = a.map(bare), B = b.map(bare);
        const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
        for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        const out = b.map(ch => ({ ch, m: 'bad' }));
        for (let i = 0, j = 0; i < n && j < m;) {
            if (A[i] === B[j]) { out[j].m = a[i] === b[j] ? 'ok' : 'accent'; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
        }
        return out;
    }

    // ---------------------------------------------------------------- the words
    const lc = s => String(s || '').toLocaleLowerCase();
    // A word to spell: letters only (an elided «l'», «d'», «qu'» in front is dropped), 3–24 letters; a capital only at the
    // start (a sentence start) is lowered, a name in capitals inside is not a word to spell.
    function spellWord(raw) {
        let w = String(raw || '').normalize('NFC').trim().replace(/[’`]/g, "'");
        w = w.replace(/^(?:[ldjmnstc]|qu|jusqu|lorsqu|puisqu)'/i, '');
        if (!/^[\p{L}]{3,24}$/u.test(w)) return '';
        const low = lc(w);
        return w === low || w === w[0] + low.slice(1) ? low : '';
    }
    function plainTranslation(v) {
        if (v && typeof v === 'object' && typeof v.translation === 'string') return v.translation;
        const html = typeof v === 'string' ? v : (v && typeof v.html === 'string' ? v.html : '');
        if (!html) return '';
        const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
        doc.querySelectorAll('.tt-extra, .tt-note, .tt-context, .tt-ai-line').forEach(n => n.remove());
        return doc.body.textContent || '';
    }
    const shortTr = s => { const v = String(s || '').replace(/\s+/g, ' ').trim().split(/[;(\[\n/]|\s[—–-]\s/)[0].trim(); return v.length <= 40 ? v : ''; };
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
    // The reader's own looked-up words of the language, newest first (any translation language: the spelling is the game).
    // When js/games.js offers readerGameWords (the words of the reading statistics, shared with «Пари»), those are used.
    async function ownWords(src) {
        if (typeof readerGameWords === 'function') {
            const out = [], seen = new Set();
            for (const p of (await readerGameWords(src, SP_POOL)) || []) {
                const word = spellWord(p && p.word);
                if (!word || seen.has(word)) continue;
                seen.add(word);
                const tr = shortTr(p.tr);
                out.push({ word, tr: lc(tr) === word ? '' : tr, lang: src });
            }
            if (out.length) return out;
        }
        const entries = (await readSavedTranslations()).map(e => ({ k: e.k, v: e.v, at: e.at || 0 }));
        const mem = state.translationCache && typeof state.translationCache === 'object' ? state.translationCache : {};
        for (const k of Object.keys(mem)) entries.push({ k, v: mem[k], at: Date.now() });
        entries.sort((a, b) => b.at - a.at);
        const out = [], seen = new Set();
        for (const e of entries) {
            const m = /^([a-z]{2,3})>([a-z]{2,3}(?:-[a-z]+)?)\|([^@]+)@?/i.exec(String(e.k || ''));
            if (!m || m[1].toLowerCase() !== src) continue;
            const word = spellWord(m[3]);
            if (!word || seen.has(word)) continue;
            seen.add(word);
            let tr = '';
            try { tr = m[2].toLowerCase() === state.targetLang ? shortTr(plainTranslation(e.v)) : ''; } catch (err) { tr = ''; }
            out.push({ word, tr: lc(tr) === word ? '' : tr, lang: src });
            if (out.length >= SP_POOL) break;
        }
        return out;
    }
    function starterWords(src, own) {
        const have = new Set(own.map(w => w.word)), other = src === 'fr' ? 'en' : 'fr';
        const col = state.targetLang === 'uk' ? 1 : state.targetLang === 'ru' ? 2 : state.targetLang === other ? 3 : 0;
        return STARTER[src].filter(r => !have.has(r[0])).map(r => ({ word: r[0], tr: col ? r[col] : '', lang: src, starter: true }));
    }
    function readBoxes() { try { const v = JSON.parse(readStored(SP_BOX_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
    function saveBox(lang, word, result) {
        const all = readBoxes(), key = lang + ':' + word, r = all[key] || { b: 0, n: 0, w: 0, t: 0 };
        r.n++; r.t = Date.now();
        if (result === 'right') r.b = Math.min(SP_BOX_MAX, r.b + 1);
        else if (result === 'wrong') { r.b = 0; r.w++; }
        else r.w += 0.5;   // accents only: the box stays
        all[key] = r;
        // keep the store small: the 600 most recent words
        const keys = Object.keys(all);
        if (keys.length > 600) keys.sort((x, y) => all[x].t - all[y].t).slice(0, keys.length - 600).forEach(k => delete all[k]);
        writeStored(SP_BOX_KEY, JSON.stringify(all));
        return r;
    }
    // The round: words with mistakes and a low box first, then own words not yet played, then the rest by box and age;
    // the starter words only fill what is missing.
    function chooseRound(pool, lang) {
        const boxes = readBoxes(), rec = w => boxes[lang + ':' + w.word];
        const rank = w => { const r = rec(w); if (!r) return w.starter ? 3 : 1; return r.w > 0 && r.b < 3 ? 0 : 2; };
        const sorted = shuffle(pool.slice()).sort((a, b) => rank(a) - rank(b) || ((rec(a)?.b || 0) - (rec(b)?.b || 0)) || ((rec(a)?.t || 0) - (rec(b)?.t || 0)));
        return sorted.slice(0, SP_ROUND).map(w => ({ ...w, box: rec(w)?.b || 0 }));
    }
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    function defaultLang() {
        const stored = readStored(SP_LANG_KEY);
        if (SP_LANGS.includes(stored)) return stored;
        const book = typeof pageLang === 'function' && state.format ? String(pageLang()).slice(0, 2) : '';
        return SP_LANGS.includes(book) ? book : 'fr';
    }
    function say(text, lang) { if (typeof speakInLang === 'function') { try { speakInLang(text, lang); } catch (e) {} } }

    // ---------------------------------------------------------------- the game
    let round = null;   // the running round (test hook reads it)
    function startSpell(body) {
        const root = document.createElement('div');
        root.className = 'gp gs';
        root.innerHTML = `<div class="gp-bar gp-bar-top"><div class="gp-langs gp-seg" role="radiogroup"></div><span class="gw-count"></span></div><p class="gp-source"></p><div class="gp-progress" aria-hidden="true"><span class="gp-progress-bar"></span></div><div class="gs-card"><button type="button" class="gs-say"><span class="gs-say-icon" aria-hidden="true">🔊</span><span class="gs-say-t"></span></button><p class="gs-tr"></p><p class="gs-q"></p><div class="gs-task"></div><p class="gw-result" aria-live="polite"></p><button type="button" class="gw-next" hidden></button></div><div class="gs-end" hidden><p class="gp-win-title gs-end-title"></p><p class="gs-end-line"></p><p class="gs-end-work"></p><ul class="gs-end-list"></ul><button type="button" class="gp-again gs-again"></button></div>`;
        body.appendChild(root);
        const $ = s => root.querySelector(s);
        let lang = defaultLang(), alive = true, loads = 0, pool = null, ownCount = 0, nextTimer = 0;
        $('.gp-langs').setAttribute('aria-label', t('gpLang'));
        for (const l of SP_LANGS) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'gp-lang'; b.setAttribute('role', 'radio'); b.dataset.lang = l;
            b.textContent = t(l === 'fr' ? 'gpFrench' : 'gpEnglish');
            b.addEventListener('click', () => { if (lang === l) return; lang = l; writeStored(SP_LANG_KEY, l); load(); });
            $('.gp-langs').appendChild(b);
        }
        $('.gs-say-t').textContent = t('gwListen');
        $('.gs-say').addEventListener('click', () => { const q = round?.queue[round.i]; if (q) say(q.word, q.lang); });
        $('.gw-next').textContent = t('gwNext');
        $('.gw-next').addEventListener('click', () => next());
        $('.gs-again').textContent = t('gsAgain');
        $('.gs-again').addEventListener('click', () => deal());

        function deal() {
            if (!alive || !pool) return;
            clearTimeout(nextTimer);
            root.querySelectorAll('.gp-lang').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lang === lang)));
            const words = chooseRound(pool, lang);
            const own = words.filter(w => !w.starter).length;
            $('.gp-source').textContent = ownCount ? `${t('gpOwn')}: ${ownCount}` + (own < words.length ? ` · ${t('gpTopUp')}` : '') : t('gpStarter');
            round = { lang, words, queue: words.map(w => ({ ...w })), i: -1, first: new Map(), again: new Set(), log: [], own };
            $('.gs-end').hidden = true; $('.gs-card').hidden = false;
            next();
        }
        function progress() {
            const r = round, done = r.first.size;
            $('.gp-progress-bar').style.width = (r.words.length ? 100 * done / r.words.length : 0) + '%';
            $('.gw-count').textContent = `${Math.min(r.i + 1, r.queue.length)} / ${r.queue.length}`;
        }
        function next() {
            const r = round;
            if (!r || !alive) return;
            clearTimeout(nextTimer);
            r.i++;
            if (r.i >= r.queue.length) { end(); return; }
            const q = r.queue[r.i];
            // box 0–1 → choose among look-alikes (when the word has at least 2), from box 2 on → dictation
            q.choices = q.box < SP_TYPE_FROM ? pickChoices(q.word, q.lang) : [];
            q.kind = q.choices.length >= 2 ? 'choose' : 'type';
            q.answer = null;
            $('.gs-tr').textContent = q.tr || '';
            $('.gs-tr').hidden = !q.tr;
            $('.gw-result').textContent = ''; $('.gw-result').className = 'gw-result';
            $('.gw-next').hidden = true;
            root.querySelectorAll('.gs-show, .gs-yours').forEach(n => n.remove());
            const task = $('.gs-task');
            task.replaceChildren();
            task.dataset.kind = q.kind;
            if (q.kind === 'choose') {
                $('.gs-q').textContent = t('gsChoose');
                const opts = shuffle([q.word, ...q.choices]);
                const list = document.createElement('div');
                list.className = 'gs-opts';
                for (const o of opts) {
                    const b = document.createElement('button');
                    b.type = 'button'; b.className = 'gs-opt'; b.textContent = o; b.lang = q.lang; b.dataset.v = o;
                    b.addEventListener('click', () => answerChoice(o));
                    list.appendChild(b);
                }
                task.appendChild(list);
            } else {
                $('.gs-q').textContent = t('gsType');
                const form = document.createElement('form');
                form.className = 'gs-form';
                form.innerHTML = '<input class="gs-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button type="submit" class="gs-check"></button>';
                const input = form.querySelector('.gs-input');
                input.lang = q.lang; input.setAttribute('aria-label', t('gsAnswer'));
                form.querySelector('.gs-check').textContent = t('gsCheck');
                form.addEventListener('submit', e => { e.preventDefault(); answerTyped(input.value); });
                task.appendChild(form);
                // French letters with accents, for a keyboard that has none at hand: a tap puts the letter at the cursor.
                if (q.lang === 'fr') {
                    const keys = document.createElement('div');
                    keys.className = 'gs-keys';
                    for (const ch of FR_ACCENTS) {
                        const k = document.createElement('button');
                        k.type = 'button'; k.className = 'gs-key'; k.textContent = ch; k.lang = 'fr';
                        k.addEventListener('pointerdown', e => e.preventDefault());   // the field keeps focus and its cursor
                        k.addEventListener('click', () => {
                            if (q.answer) return;
                            const s = input.selectionStart ?? input.value.length, e2 = input.selectionEnd ?? s;
                            input.value = input.value.slice(0, s) + ch + input.value.slice(e2);
                            input.setSelectionRange(s + ch.length, s + ch.length); input.focus({ preventScroll: true });
                        });
                        keys.appendChild(k);
                    }
                    task.appendChild(keys);
                }
                setTimeout(() => { if (round === r && r.queue[r.i] === q) input.focus({ preventScroll: true }); }, 0);
            }
            progress();
            say(q.word, q.lang);
        }
        function settle(q, result, given) {
            q.answer = { result, given };
            const r = round;
            if (!r.first.has(q.word)) r.first.set(q.word, result);
            r.log.push({ word: q.word, kind: q.kind, result, given });
            const rec = saveBox(q.lang, q.word, result);
            // a mistake: the word comes back once more at the end of this round (as dictation if it was a choice already right)
            if (result === 'wrong' && !r.again.has(q.word)) { r.again.add(q.word); r.queue.push({ ...q, box: rec.b, choices: [], answer: null }); }
            const res = $('.gw-result');
            res.className = 'gw-result is-' + result;
            if (result === 'right') { res.textContent = t('gsRight'); nextTimer = setTimeout(() => { if (round === r) next(); }, cfg.nextMs); }
            else { res.textContent = result === 'accent' ? t('gwAccent') : t('gsWrong'); $('.gw-next').hidden = false; $('.gw-next').focus({ preventScroll: true }); }
            progress();
        }
        function answerChoice(v) {
            const q = round?.queue[round.i];
            if (!q || q.answer) return;
            const right = v === q.word;
            root.querySelectorAll('.gs-opt').forEach(b => {
                b.disabled = true;
                if (b.dataset.v === q.word) b.classList.add('is-right');
                else if (b.dataset.v === v) b.classList.add('is-wrong');
            });
            settle(q, right ? 'right' : 'wrong', v);
            if (!right) say(q.word, q.lang);
        }
        function answerTyped(v) {
            const q = round?.queue[round.i];
            if (!q || q.answer || !norm(v)) return;
            const result = grade(v, q.word);
            const input = root.querySelector('.gs-input');
            input.readOnly = true;
            root.querySelector('.gs-check').disabled = true;
            root.querySelectorAll('.gs-key').forEach(k => { k.disabled = true; });
            settle(q, result, v);
            if (result !== 'right') {
                // the right spelling, its letters coloured: red = missing or wrong, orange = the accent
                const show = document.createElement('p');
                show.className = 'gs-show'; show.lang = q.lang;
                for (const x of marks(v, q.word)) { const s = document.createElement('span'); s.textContent = x.ch; s.className = 'gs-l is-' + x.m; show.appendChild(s); }
                const yours = document.createElement('p');
                yours.className = 'gs-yours'; yours.textContent = `${t('gsYour')}: ${v.trim()}`;
                $('.gw-result').after(show, yours);   // under «Правильно так»
                say(q.word, q.lang);
            }
        }
        function end() {
            const r = round;
            const right = [...r.first.values()].filter(v => v === 'right').length;
            $('.gs-card').hidden = true; $('.gs-end').hidden = false;
            $('.gp-progress-bar').style.width = '100%';
            $('.gs-end-title').textContent = t('gsDone');
            $('.gs-end-line').textContent = `${t('gwScore')}: ${right} / ${r.words.length}`;
            const miss = r.words.filter(w => r.first.get(w.word) && r.first.get(w.word) !== 'right');
            $('.gs-end-work').textContent = miss.length ? t('gsWork') : '';
            $('.gs-end-list').replaceChildren(...miss.map(w => {
                const li = document.createElement('li'), b = document.createElement('button');
                b.type = 'button'; b.className = 'gs-end-w'; b.textContent = w.word; b.lang = w.lang;
                b.addEventListener('click', () => say(w.word, w.lang));
                li.appendChild(b);
                if (w.tr) li.appendChild(document.createTextNode(' — ' + w.tr));
                return li;
            }));
            $('.gs-again').focus({ preventScroll: true });
        }
        function load() {
            const my = ++loads, src = lang;
            ownWords(src).catch(() => []).then(own => {
                if (!alive || my !== loads) return;
                pool = own.concat(starterWords(src, own));
                ownCount = own.length;
                deal();
            });
        }
        load();
        return { stop() { alive = false; clearTimeout(nextTimer); round = null; } };
    }

    registerReaderGame({ id: 'spell', icon: 'i-pen', chip: '#0e9488', title: 'gSpell', desc: 'gSpellDesc', start: startSpell });

    window.__spell = {
        cfg, constants: { SP_ROUND, SP_LANGS, SP_TYPE_FROM, SP_BOX_KEY },
        units, lookAlikes, grade, marks, spellWord,
        round: () => round && { lang: round.lang, i: round.i, own: round.own, words: round.words.map(w => w.word),
            queue: round.queue.map(q => ({ word: q.word, kind: q.kind || '', choices: (q.choices || []).slice(), answer: q.answer ? q.answer.result : '' })) }
    };
})();
