// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «Склади слово» (owner 2026-12-13: «Так, роби» for level 2 of «Шлях до письма», plan idea 22) ==========
// After «Звуки й букви» (js/game-sounds.js) the reader knows which letters write a sound; here they build whole words from
// syllables. French only. A word is SAID (speakInLang) and shown as empty slots, one per syllable; below are the word's
// syllables plus 2–3 sound-alike look-alikes (bateau → «tau», «to»; maison → «mè»). A tap on a piece puts it in the next
// empty slot, a tap on a filled slot gives the piece back. When every slot is filled the word is checked: right → said and on to
// the next word; wrong → the right syllables are shown, the word is said again and comes back at the end of the round.
// Four stages (two syllables; two syllables with letter groups; three syllables; long words). A round is 8 words;
// 6 of 8 right the first time passes the stage and opens the next one (kept on the device, SY_KEY). Built-in words with a
// Ukrainian / English meaning, no network or AI request. Shares the stage-list look and texts of «Звуки й букви» (gl… keys,
// so this file loads after game-sounds.js). window.__syll is the test hook.
(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        gSyll: L('Склади слово', 'Build the word', 'Construis le mot', 'Сложи слово', '拼出单词', '단어 만들기', 'शब्द बनाओ', 'Tóg an focal', 'Arma la palabra', 'كوّن الكلمة'),
        gSyllDesc: L('Почуйте французьке слово й складіть його зі складів', 'Hear a French word and build it from its syllables',
            'Écoutez un mot et construisez-le avec ses syllabes', 'Услышьте французское слово и сложите его из слогов', '听一个法语单词，用音节把它拼出来',
            '프랑스어 단어를 듣고 음절로 만들어 보세요', 'फ़्रेंच शब्द सुनें और उसे अक्षरों के टुकड़ों से बनाएँ', 'Éist le focal Fraincise agus tóg é as a shiollaí',
            'Escucha una palabra en francés y ármala con sus sílabas', 'استمع إلى كلمة فرنسية وكوّنها من مقاطعها'),
        gyPick: L('Торкайтеся складів по черзі', 'Tap the syllables in order', 'Touchez les syllabes dans l’ordre', 'Касайтесь слогов по очереди',
            '按顺序点击音节', '음절을 차례로 누르세요', 'अक्षर-खंडों को क्रम से छुएँ', 'Tapáil na siollaí in ord', 'Toca las sílabas en orden', 'المس المقاطع بالترتيب'),
        gyUndo: L('Торкніться складу в слові, щоб прибрати його', 'Tap a syllable in the word to take it back', 'Touchez une syllabe du mot pour la retirer',
            'Коснитесь слога в слове, чтобы убрать его', '点击单词中的音节可以撤回', '단어 속 음절을 누르면 되돌릴 수 있어요', 'हटाने के लिए शब्द में किसी खंड को छुएँ',
            'Tapáil siolla san fhocal chun é a bhaint', 'Toca una sílaba de la palabra para quitarla', 'المس مقطعًا في الكلمة لإزالته'),
        gyS1: L('два склади', 'two syllables', 'deux syllabes', 'два слога', '两个音节', '두 음절', 'दो खंड', 'dhá shiolla', 'dos sílabas', 'مقطعان'),
        gyS2: L('два склади з буквосполученнями', 'two syllables with letter groups', 'deux syllabes avec groupes de lettres', 'два слога с буквосочетаниями',
            '带字母组合的两个音节', '글자 묶음이 있는 두 음절', 'अक्षर-समूहों वाले दो खंड', 'dhá shiolla le grúpaí litreacha', 'dos sílabas con grupos de letras', 'مقطعان مع مجموعات حروف'),
        gyS3: L('три склади', 'three syllables', 'trois syllabes', 'три слога', '三个音节', '세 음절', 'तीन खंड', 'trí shiolla', 'tres sílabas', 'ثلاثة مقاطع'),
        gyS4: L('довгі слова', 'long words', 'mots longs', 'длинные слова', '长单词', '긴 단어', 'लंबे शब्द', 'focail fhada', 'palabras largas', 'كلمات طويلة'),
        gyAllPassed: L('Усі етапи пройдено! Далі гра «Як пишеться»', 'Every stage passed! Next: «How it’s spelled»', 'Toutes les étapes réussies ! Ensuite : « Comment ça s’écrit »',
            'Все этапы пройдены! Дальше игра «Как пишется»', '全部阶段通过！下一步：「怎么拼写」', '모든 단계 통과! 다음은 «철자 맞히기»', 'सभी चरण पूरे! आगे: «वर्तनी»',
            'Gach céim curtha díot! Ar aghaidh: «Conas a litrítear é»', '¡Todas las etapas superadas! Sigue: «Cómo se escribe»', 'اجتزت كل المراحل! التالي: «كيف تُكتب»')
    });

    const SY_KEY = 'reader_game_syllables';
    const SY_ROUND = 8, SY_PASS = 6;
    const cfg = { nextMs: 1200 };
    // [syllables split by «|», Ukrainian, English]
    const STAGES = [
        { name: 'gyS1', words: [['ma|man', 'мама', 'mum'], ['pa|pa', 'тато', 'dad'], ['bé|bé', 'немовля', 'baby'], ['ba|teau', 'човен', 'boat'],
            ['gâ|teau', 'торт', 'cake'], ['cha|peau', 'капелюх', 'hat'], ['ca|deau', 'подарунок', 'gift'], ['la|pin', 'кролик', 'rabbit'],
            ['jar|din', 'сад', 'garden'], ['ca|fé', 'кава', 'coffee'], ['vé|lo', 'велосипед', 'bike'], ['ro|bot', 'робот', 'robot']] },
        { name: 'gyS2', words: [['mai|son', 'будинок', 'house'], ['pois|son', 'риба', 'fish'], ['gar|çon', 'хлопчик', 'boy'], ['mou|ton', 'вівця', 'sheep'],
            ['cou|teau', 'ніж', 'knife'], ['oi|seau', 'птах', 'bird'], ['sou|ris', 'миша', 'mouse'], ['voi|ture', 'автомобіль', 'car'],
            ['mon|tagne', 'гора', 'mountain'], ['prin|temps', 'весна', 'spring'], ['pou|let', 'курча', 'chicken'], ['cui|sine', 'кухня', 'kitchen']] },
        { name: 'gyS3', words: [['cho|co|lat', 'шоколад', 'chocolate'], ['té|lé|phone', 'телефон', 'phone'], ['a|ni|mal', 'тварина', 'animal'],
            ['ca|na|pé', 'диван', 'sofa'], ['é|lé|phant', 'слон', 'elephant'], ['pa|ra|pluie', 'парасолька', 'umbrella'], ['ca|ra|mel', 'карамель', 'caramel'],
            ['dé|jeu|ner', 'обід', 'lunch'], ['é|cu|reuil', 'білка', 'squirrel'], ['pa|pil|lon', 'метелик', 'butterfly'], ['sa|me|di', 'субота', 'Saturday'],
            ['ma|ga|sin', 'магазин', 'shop']] },
        { name: 'gyS4', words: [['or|di|na|teur', 'комп’ютер', 'computer'], ['hé|li|cop|tère', 'гелікоптер', 'helicopter'], ['ré|fri|gé|ra|teur', 'холодильник', 'fridge'],
            ['té|lé|vi|sion', 'телевізор', 'television'], ['u|ni|ver|si|té', 'університет', 'university'], ['cal|cu|la|trice', 'калькулятор', 'calculator'],
            ['dic|tion|naire', 'словник', 'dictionary'], ['coc|ci|nelle', 'сонечко', 'ladybird'], ['pa|ra|chute', 'парашут', 'parachute'],
            ['mé|di|ca|ment', 'ліки', 'medicine'], ['ap|par|te|ment', 'квартира', 'flat']] }
    ];
    // Sound-alike spellings: the same sound written another way (what «Звуки й букви» taught). The first rule that fits is used.
    const ALIKE = [
        [/eau/, ['au', 'o']], [/au/, ['eau', 'o']], [/ai/, ['è', 'é', 'ei']], [/ei/, ['ai', 'è']], [/oi/, ['oa', 'ua']], [/ou/, ['u', 'o']],
        [/ain/, ['in', 'ein']], [/in/, ['ain', 'un']], [/an/, ['en', 'am']], [/en/, ['an', 'em']], [/on/, ['om', 'an']], [/ph/, ['f']],
        [/ç/, ['ss', 's']], [/ss/, ['s', 'ç']], [/gn/, ['ni']], [/ch/, ['sh']], [/c(?=[ei])/, ['s']], [/qu/, ['k']],
        [/é$/, ['er', 'ez', 'è']], [/é/, ['è', 'e']], [/è/, ['ai', 'é']], [/ê/, ['è', 'ai']], [/â/, ['a']], [/eu/, ['œu', 'e']],
        [/u/, ['ou']], [/o/, ['au', 'ô']], [/[tdsx]$/, ['']], [/a/, ['â', 'e']], [/i/, ['y', 'ie']], [/e$/, ['é']], [/f/, ['ph']], [/s/, ['z', 'ss']]
    ];
    function alikes(syl) {
        const out = [];
        for (const [re, reps] of ALIKE) {
            if (!re.test(syl)) continue;
            for (const r of reps) { const v = syl.replace(re, r); if (v && v !== syl && !out.includes(v)) out.push(v); }
            if (out.length) break;
        }
        return out;
    }
    function parse(w) { return { word: w[0].replace(/\|/g, ''), parts: w[0].split('|'), uk: w[1], en: w[2], key: w[0] }; }
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    // The pieces offered for a word: its syllables (a repeated one twice) + up to 3 look-alikes, never one of its own syllables.
    function pieces(parts) {
        const extra = [], own = new Set(parts);
        for (const p of shuffle(parts.slice())) {
            const v = alikes(p).filter(x => !own.has(x) && !extra.includes(x));
            if (v.length) extra.push(v[Math.floor(Math.random() * v.length)]);
            if (extra.length >= (parts.length > 2 ? 3 : 2)) break;
        }
        return shuffle(parts.concat(extra));
    }
    function readProgress() {
        try { const v = JSON.parse(readStored(SY_KEY) || '{}'); return { passed: Math.max(0, Math.min(STAGES.length, Number(v.passed) || 0)) }; } catch (e) { return { passed: 0 }; }
    }
    function savePassed(n) { if (n > readProgress().passed) writeStored(SY_KEY, JSON.stringify({ passed: n })); }
    function meaning(q) { const tl = typeof state === 'object' && state ? state.targetLang : 'uk'; return tl === 'fr' ? '' : tl === 'uk' ? q.uk : q.en; }
    function chooseRound(si) { return shuffle(STAGES[si].words.slice()).slice(0, SY_ROUND).map(w => { const q = parse(w); return { ...q, tr: meaning(q), offer: pieces(q.parts) }; }); }
    function say(text) { if (typeof speakInLang === 'function') { try { speakInLang(text, 'fr'); } catch (e) {} } }

    let view = null;
    function startSyllables(body) {
        const root = document.createElement('div');
        root.className = 'gp gs gl gy';
        body.appendChild(root);
        let alive = true, nextTimer = 0;
        const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
        const btn = (cls, text, fn) => { const b = mk('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
        const fill = (key, vars) => Object.entries(vars).reduce((s, [k, v]) => s.split('{' + k + '}').join(String(v)), t(key));
        const stageTitle = si => fill('glStage', { n: si + 1 }) + ': ' + t(STAGES[si].name);

        function stages() {
            clearTimeout(nextTimer);
            view = { screen: 'stages', stage: view ? view.stage : 0, round: null };
            const passed = readProgress().passed, list = mk('ol', 'gl-stages');
            STAGES.forEach((s, si) => {
                const open = si <= passed, li = mk('li'), b = btn('gl-stage', '', () => play(si));
                b.dataset.stage = String(si); b.disabled = !open;
                b.classList.toggle('is-done', si < passed); b.classList.toggle('is-now', si === passed);
                b.append(mk('span', 'gl-stage-n', fill('glStage', { n: si + 1 })), mk('span', 'gl-stage-units gy-stage-name', t(s.name)),
                    mk('span', 'gl-stage-state', si < passed ? '✓ ' + t('glDone') : open ? '' : t('glLocked')));
                li.appendChild(b); list.appendChild(li);
            });
            root.replaceChildren(mk('h3', 'gl-title', t('glStages')), list);
        }
        function play(si) {
            if (si > readProgress().passed) return;
            clearTimeout(nextTimer);
            const items = chooseRound(si);
            view = { screen: 'round', stage: si, round: { items, queue: items.slice(), i: -1, first: new Map(), again: new Set() } };
            root.innerHTML = '<div class="gp-bar gp-bar-top"><button type="button" class="gl-back gy-back"></button><span class="gw-count"></span></div><p class="gl-head gy-head"></p><div class="gp-progress" aria-hidden="true"><span class="gp-progress-bar"></span></div><div class="gs-card"><button type="button" class="gs-say"><span class="gs-say-icon" aria-hidden="true">🔊</span><span class="gs-say-t"></span></button><p class="gs-tr"></p><div class="gy-slots" lang="fr"></div><p class="gs-q"></p><div class="gy-tiles" lang="fr"></div><p class="gw-result" aria-live="polite"></p><p class="gy-right" lang="fr" hidden></p><button type="button" class="gw-next" hidden></button></div>';
            const $ = s => root.querySelector(s);
            $('.gy-back').textContent = '‹ ' + t('glStages'); $('.gy-back').addEventListener('click', stages);
            $('.gy-head').textContent = stageTitle(si);
            $('.gs-say-t').textContent = t('gwListen');
            $('.gs-say').addEventListener('click', () => { const q = cur(); if (q) say(q.word); });
            $('.gw-next').textContent = t('gwNext'); $('.gw-next').addEventListener('click', next);
            next();
        }
        const cur = () => { const r = view && view.round; return r && r.queue[r.i]; };
        function progress() {
            const r = view.round;
            root.querySelector('.gp-progress-bar').style.width = (100 * r.first.size / r.items.length) + '%';
            root.querySelector('.gw-count').textContent = `${Math.min(r.i + 1, r.queue.length)} / ${r.queue.length}`;
        }
        function next() {
            const r = view.round;
            if (!alive || !r) return;
            clearTimeout(nextTimer);
            r.i++;
            if (r.i >= r.queue.length) { end(); return; }
            const q = r.queue[r.i];
            q.answer = null; q.slots = q.parts.map(() => -1);   // slot → index in q.offer, -1 = empty
            const tr = root.querySelector('.gs-tr'); tr.textContent = q.tr || ''; tr.hidden = !q.tr;
            root.querySelector('.gs-q').textContent = t('gyPick');
            const res = root.querySelector('.gw-result'); res.textContent = ''; res.className = 'gw-result';
            root.querySelector('.gy-right').hidden = true;
            root.querySelector('.gw-next').hidden = true;
            draw(); progress(); say(q.word);
        }
        function draw() {
            const q = cur(), used = new Set(q.slots.filter(x => x >= 0)), done = !!q.answer;
            root.querySelector('.gy-slots').replaceChildren(...q.slots.map((ti, si) => {
                const b = btn('gy-slot' + (ti < 0 ? ' is-empty' : ''), ti < 0 ? '' : q.offer[ti], () => take(si));
                b.dataset.slot = String(si); b.disabled = done || ti < 0;
                if (done) b.classList.add(q.offer[ti] === q.parts[si] ? 'is-right' : 'is-wrong');
                return b;
            }));
            root.querySelector('.gy-tiles').replaceChildren(...q.offer.map((p, ti) => {
                const b = btn('gs-opt gy-tile', p, () => put(ti));
                b.dataset.v = p; b.dataset.i = String(ti); b.disabled = done || used.has(ti);
                b.classList.toggle('is-used', used.has(ti));
                return b;
            }));
            if (!done && q.slots.some(x => x >= 0)) root.querySelector('.gs-q').textContent = t('gyUndo');
        }
        function put(ti) {
            const q = cur();
            if (!q || q.answer || q.slots.includes(ti)) return;
            const free = q.slots.indexOf(-1);
            if (free < 0) return;
            q.slots[free] = ti;
            if (q.slots.indexOf(-1) < 0) check(); else draw();
        }
        function take(si) { const q = cur(); if (!q || q.answer) return; q.slots[si] = -1; draw(); }
        function check() {
            const r = view.round, q = cur();
            const right = q.slots.every((ti, i) => q.offer[ti] === q.parts[i]);
            q.answer = right ? 'right' : 'wrong';
            if (!r.first.has(q.key)) r.first.set(q.key, q.answer);
            draw();
            const res = root.querySelector('.gw-result');
            res.className = 'gw-result is-' + q.answer;
            say(q.word);
            if (right) { res.textContent = t('gsRight'); nextTimer = setTimeout(() => { if (view && view.round === r) next(); }, cfg.nextMs); }
            else {
                res.textContent = t('gsWrong') + ':';
                const rt = root.querySelector('.gy-right'); rt.textContent = q.parts.join(' · '); rt.hidden = false;
                if (!r.again.has(q.key)) { r.again.add(q.key); r.queue.push({ ...q, answer: null, offer: pieces(q.parts) }); }
                root.querySelector('.gw-next').hidden = false;
                root.querySelector('.gw-next').focus({ preventScroll: true });
            }
            progress();
        }
        function end() {
            const r = view.round, si = view.stage;
            const right = [...r.first.values()].filter(v => v === 'right').length, pass = right >= SY_PASS;
            if (pass) savePassed(si + 1);
            view = { screen: 'end', stage: si, round: r, right, pass };
            const last = si + 1 >= STAGES.length, box = mk('div', 'gs-end gl-end');
            box.append(mk('p', 'gp-win-title', pass ? t(last ? 'gyAllPassed' : 'glPassed') : t('gsDone')), mk('p', 'gs-end-line', `${t('gwScore')}: ${right} / ${r.items.length}`));
            if (!pass) box.appendChild(mk('p', 'gs-end-work', fill('glNotYet', { n: SY_PASS, m: SY_ROUND })));
            const acts = mk('div', 'gl-end-acts');
            if (pass && !last) acts.appendChild(btn('gp-again gl-next-stage', t('glNextStage'), () => play(si + 1)));
            acts.appendChild(btn(pass && !last ? 'gl-again-plain' : 'gp-again', t('gsAgain'), () => play(si)));
            acts.appendChild(btn('gl-back', '‹ ' + t('glStages'), stages));
            box.appendChild(acts);
            root.replaceChildren(box);
            box.querySelector('button').focus({ preventScroll: true });
        }
        const passed = readProgress().passed;
        view = { screen: 'stages', stage: 0, round: null };
        if (passed < STAGES.length) play(passed); else stages();
        return { stop() { alive = false; clearTimeout(nextTimer); view = null; } };
    }

    registerReaderGame({ id: 'syllables', icon: 'i-struct', chip: '#0e9488', title: 'gSyll', desc: 'gSyllDesc', start: startSyllables });

    window.__syll = {
        cfg, constants: { SY_ROUND, SY_PASS, SY_KEY, stages: STAGES.length },
        alikes, pieces, parse, chooseRound, progress: readProgress,
        words: si => STAGES[si].words.map(w => parse(w)),
        view: () => view && { screen: view.screen, stage: view.stage, right: view.right, pass: view.pass, i: view.round ? view.round.i : -1,
            queue: view.round ? view.round.queue.map(q => ({ word: q.word, parts: q.parts.slice(), offer: q.offer.slice(), slots: (q.slots || []).slice(), answer: q.answer || '' })) : [] }
    };
})();
