// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== Ігри на зміну основи дієслів -er (owner 2026-12-14: «Додай ігри на такі теми», with a whiteboard photo) ==========
// French -er verbs whose stem changes before a mute e (the endings -e, -es, -ent of je, tu, il/elle/on, ils/elles), while
// nous and vous keep the infinitive's stem. The five rules of the board:
//   1 -eler → -ell- [ɛl]   appeler → j’appelle        (exceptions geler, peler, modeler, congeler: il gèle — rule 3)
//   2 -eter → -ett- [ɛt]   jeter → tu jettes          (exceptions acheter, racheter: il achète — rule 3)
//   3 e + consonant + er → è   promener → elle promène, lever → on lève
//   4 é + consonant + er → è   espérer → ils espèrent
//   5 -oyer / -uyer → -oi- / -ui-   nettoyer → elles nettoient, appuyer → il appuie
// Two games in «Ігри», built-in verbs with a Ukrainian / English meaning, no network or AI request:
//  • «Вибери правильну форму» (verbForm): a pronoun and an infinitive; pick the right spelling among 3 (the stem left as it
//    is, the consonant doubled, è where it does not belong; for nous/vous the changed stem). The form is said aloud
//    (speakInLang) and the rule shown. Four stages (-eler/-eter; e/é → è; -oyer/-uyer; all together with the exceptions),
//    a round of 8, 6 right the first time opens the next stage (kept on the device, VF_KEY). A wrong form comes back at the
//    end of the round.
//  • «Розклади дієслова» (verbSort): an infinitive; pick which of the 5 changes it takes. The answer shows its je form.
//    Rounds of 10 with at least 2 exceptions; the best score is kept (VS_KEY).
// Both have «Відкрити правило»: the Présent topic of the French rules (its «spelling changes» line), js/grammar-rules.js.
// Shares the look and texts of the other word games (gs… / gw… / gl… keys of game-spell.js and game-sounds.js).
// window.__verbs is the test hook.
(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        gVerbForm: L('Вибери правильну форму', 'Pick the right form', 'Choisis la bonne forme', 'Выбери правильную форму', '选出正确形式', '알맞은 형태 고르기',
            'सही रूप चुनो', 'Roghnaigh an fhoirm cheart', 'Elige la forma correcta', 'اختر الصيغة الصحيحة'),
        gVerbFormDesc: L('Дієслова на -er, у яких основа змінюється перед німим e: appeler → j’appelle', '-er verbs whose stem changes before a mute e: appeler → j’appelle',
            'Les verbes en -er dont le radical change devant un e muet : appeler → j’appelle', 'Глаголы на -er, у которых основа меняется перед немым e: appeler → j’appelle',
            '在不发音的 e 前词干会变化的 -er 动词：appeler → j’appelle', '묵음 e 앞에서 어간이 바뀌는 -er 동사: appeler → j’appelle',
            '-er क्रियाएँ जिनका मूल मूक e से पहले बदलता है: appeler → j’appelle', 'Briathra -er a athraíonn a bhfréamh roimh e balbh: appeler → j’appelle',
            'Verbos en -er cuya raíz cambia ante una e muda: appeler → j’appelle', 'أفعال ‎-er يتغير جذرها قبل e الصامتة: appeler → j’appelle'),
        gVerbSort: L('Розклади дієслова', 'Sort the verbs', 'Classe les verbes', 'Разложи глаголы', '给动词分类', '동사 분류하기', 'क्रियाएँ छाँटो', 'Sórtáil na briathra',
            'Clasifica los verbos', 'صنّف الأفعال'),
        gVerbSortDesc: L('Визначте, за яким із 5 правил змінюється основа дієслова', 'Tell which of the 5 rules changes the verb’s stem',
            'Trouvez laquelle des 5 règles change le radical du verbe', 'Определите, по какому из 5 правил меняется основа глагола', '判断动词词干按 5 条规则中的哪一条变化',
            '동사 어간이 5가지 규칙 중 어느 것에 따라 바뀌는지 맞히세요', 'बताओ कि 5 में से किस नियम से क्रिया का मूल बदलता है', 'Aithin cé acu de na 5 riail a athraíonn fréamh an bhriathair',
            'Indica cuál de las 5 reglas cambia la raíz del verbo', 'حدّد أيّ القواعد الخمس تغيّر جذر الفعل'),
        gvQ: L('Як пишеться?', 'How is it spelled?', 'Comment ça s’écrit ?', 'Как пишется?', '怎么拼写？', '어떻게 쓰나요?', 'कैसे लिखते हैं?', 'Conas a litrítear é?',
            '¿Cómo se escribe?', 'كيف تُكتب؟'),
        gvSortQ: L('Що стається з основою перед німим e?', 'What happens to the stem before a mute e?', 'Que devient le radical devant un e muet ?',
            'Что происходит с основой перед немым e?', '在不发音的 e 前，词干怎么变？', '묵음 e 앞에서 어간은 어떻게 바뀌나요?', 'मूक e से पहले मूल का क्या होता है?',
            'Cad a tharlaíonn don fhréamh roimh e balbh?', '¿Qué le pasa a la raíz ante una e muda?', 'ماذا يحدث للجذر قبل e الصامتة؟'),
        gvR1: L('-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]',
            '-eler → -ell- [ɛl]', '-eler → -ell- [ɛl]', 'مضاعفة l: ‎-eler → -ell- [ɛl]'),
        gvR2: L('-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]',
            '-eter → -ett- [ɛt]', '-eter → -ett- [ɛt]', 'مضاعفة t: ‎-eter → -ett- [ɛt]'),
        gvR3: L('e + приголосна + er → è', 'e + consonant + er → è', 'e + consonne + er → è', 'e + согласная + er → è', 'e + 辅音 + er → è', 'e + 자음 + er → è',
            'e + व्यंजन + er → è', 'e + consan + er → è', 'e + consonante + er → è', '‎e + حرف ساكن + er → è'),
        gvR4: L('é + приголосна + er → è', 'é + consonant + er → è', 'é + consonne + er → è', 'é + согласная + er → è', 'é + 辅音 + er → è', 'é + 자음 + er → è',
            'é + व्यंजन + er → è', 'é + consan + er → è', 'é + consonante + er → è', '‎é + حرف ساكن + er → è'),
        gvR5: L('-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui',
            '-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui', '-oyer / -uyer → oi / ui', 'y تصبح i: ‎-oyer / -uyer → oi / ui'),
        gvRuleN: L('Правило {n}', 'Rule {n}', 'Règle {n}', 'Правило {n}', '规则 {n}', '규칙 {n}', 'नियम {n}', 'Riail {n}', 'Regla {n}', 'القاعدة {n}'),
        gvKeep: L('nous і vous зберігають основу інфінітива', 'nous and vous keep the infinitive’s stem', 'nous et vous gardent le radical de l’infinitif',
            'nous и vous сохраняют основу инфинитива', 'nous 和 vous 保留不定式的词干', 'nous와 vous는 부정사 어간을 그대로 씁니다', 'nous और vous इनफ़िनिटिव का मूल रखते हैं',
            'Coinníonn nous agus vous fréamh an fhorainm', 'nous y vous conservan la raíz del infinitivo', 'nous وvous تحتفظان بجذر المصدر'),
        gvExc: L('Виняток: {v} пишеться з è, як у правилі 3', 'Exception: {v} takes è, as in rule 3', 'Exception : {v} prend un è, comme la règle 3',
            'Исключение: {v} пишется с è, как в правиле 3', '例外：{v} 写成 è，和规则 3 一样', '예외: {v}는 규칙 3처럼 è로 씁니다', 'अपवाद: {v} में नियम 3 की तरह è लगता है',
            'Eisceacht: glacann {v} le è, mar a dhéantar i riail 3', 'Excepción: {v} lleva è, como en la regla 3', 'استثناء: ‎{v} يُكتب بـ è كما في القاعدة 3'),
        gvRule: L('Відкрити правило', 'Open the rule', 'Voir la règle', 'Открыть правило', '查看规则', '규칙 보기', 'नियम खोलो', 'Oscail an riail', 'Ver la regla', 'افتح القاعدة'),
        gvS1: L('-eler і -eter', '-eler and -eter', '-eler et -eter', '-eler и -eter', '-eler 和 -eter', '-eler와 -eter', '-eler और -eter', '-eler agus -eter', '-eler y -eter',
            '‎-eler و‎-eter'),
        gvS2: L('e і é → è', 'e and é → è', 'e et é → è', 'e и é → è', 'e 和 é → è', 'e와 é → è', 'e और é → è', 'e agus é → è', 'e y é → è', '‎e وé → è'),
        gvS3: L('-oyer і -uyer', '-oyer and -uyer', '-oyer et -uyer', '-oyer и -uyer', '-oyer 和 -uyer', '-oyer와 -uyer', '-oyer और -uyer', '-oyer agus -uyer', '-oyer y -uyer',
            '‎-oyer و‎-uyer'),
        gvS4: L('усе разом із винятками', 'all together, with exceptions', 'tout ensemble, avec les exceptions', 'всё вместе с исключениями', '全部混合，含例外',
            '모두 함께, 예외 포함', 'सब एक साथ, अपवादों सहित', 'iad go léir le chéile, le heisceachtaí', 'todo junto, con excepciones', 'الكل معًا مع الاستثناءات'),
        gvAllPassed: L('Усі етапи пройдено! Спробуйте гру «Розклади дієслова»', 'Every stage passed! Try «Sort the verbs»', 'Toutes les étapes réussies ! Essayez « Classe les verbes »',
            'Все этапы пройдены! Попробуйте игру «Разложи глаголы»', '全部阶段通过！试试「给动词分类」', '모든 단계 통과! «동사 분류하기»도 해 보세요',
            'सभी चरण पूरे! «क्रियाएँ छाँटो» आज़माएँ', 'Gach céim curtha díot! Bain triail as «Sórtáil na briathra»', '¡Todas las etapas superadas! Prueba «Clasifica los verbos»',
            'اجتزت كل المراحل! جرّب «صنّف الأفعال»'),
        gvBest: L('Найкраще', 'Best', 'Record', 'Лучший', '最佳', '최고', 'सर्वश्रेष्ठ', 'Is fearr', 'Mejor', 'الأفضل')
    });

    const VF_KEY = 'reader_game_verb_forms', VS_KEY = 'reader_game_verb_sort';
    const VF_ROUND = 8, VF_PASS = 6, VS_ROUND = 10, VS_MIN_EXC = 2;
    const cfg = { nextMs: 1400 };
    // [infinitive, change, Ukrainian, English, exception of (rule 1 or 2: an -eler / -eter verb that takes è instead)]
    // change: 'l' rule 1, 't' rule 2, 'e' rule 3, 'é' rule 4, 'y' rule 5.
    const VERBS = [
        ['appeler', 'l', 'кликати, дзвонити', 'call'], ['rappeler', 'l', 'передзвонювати', 'call back'], ['épeler', 'l', 'називати по буквах', 'spell'],
        ['renouveler', 'l', 'поновлювати', 'renew'], ['ficeler', 'l', 'перев’язувати шнурком', 'tie up'],
        ['jeter', 't', 'кидати', 'throw'], ['rejeter', 't', 'відкидати', 'reject'], ['projeter', 't', 'планувати', 'plan'],
        ['feuilleter', 't', 'гортати', 'leaf through'], ['cacheter', 't', 'запечатувати', 'seal'],
        ['promener', 'e', 'вигулювати', 'walk (a dog)'], ['lever', 'e', 'піднімати', 'raise'], ['mener', 'e', 'вести', 'lead'], ['amener', 'e', 'приводити', 'bring'],
        ['emmener', 'e', 'забирати з собою', 'take along'], ['peser', 'e', 'важити', 'weigh'], ['semer', 'e', 'сіяти', 'sow'], ['enlever', 'e', 'знімати', 'take off'],
        ['acheter', 'e', 'купувати', 'buy', 2], ['racheter', 'e', 'докуповувати', 'buy more', 2], ['geler', 'e', 'замерзати', 'freeze', 1],
        ['congeler', 'e', 'заморожувати', 'deep-freeze', 1], ['peler', 'e', 'чистити від шкірки', 'peel', 1], ['modeler', 'e', 'ліпити', 'model', 1],
        ['espérer', 'é', 'сподіватися', 'hope'], ['préférer', 'é', 'віддавати перевагу', 'prefer'], ['répéter', 'é', 'повторювати', 'repeat'],
        ['céder', 'é', 'поступатися', 'give way'], ['compléter', 'é', 'доповнювати', 'complete'], ['posséder', 'é', 'володіти', 'own'],
        ['célébrer', 'é', 'святкувати', 'celebrate'], ['considérer', 'é', 'вважати', 'consider'], ['sécher', 'é', 'сушити', 'dry'], ['inquiéter', 'é', 'турбувати', 'worry'],
        ['nettoyer', 'y', 'прибирати', 'clean'], ['envoyer', 'y', 'надсилати', 'send'], ['employer', 'y', 'використовувати', 'use'], ['tutoyer', 'y', 'звертатися на «ти»', 'say tu to'],
        ['noyer', 'y', 'топити', 'drown'], ['appuyer', 'y', 'натискати', 'press'], ['essuyer', 'y', 'витирати', 'wipe'], ['ennuyer', 'y', 'набридати', 'bore']
    ].map(([inf, type, uk, en, exc]) => ({ inf, type, uk, en, exc: exc || 0 }));
    const TYPES = ['l', 't', 'e', 'é', 'y'];
    const ruleOf = v => TYPES.indexOf(v.type) + 1;
    const STAGES = [
        { name: 'gvS1', pick: v => (v.type === 'l' || v.type === 't') && !v.exc, both: 4 },
        { name: 'gvS2', pick: v => (v.type === 'e' || v.type === 'é') && !v.exc, both: 4 },
        { name: 'gvS3', pick: v => v.type === 'y', both: 4 },
        { name: 'gvS4', pick: () => true, both: 3, exc: 2 }
    ];
    // Persons: the endings, and whether the ending is a mute e (-e, -es, -ent) — only then does the stem change.
    const PERSONS = [['je', 'e', 1], ['tu', 'es', 1], ['il', 'e', 1], ['elle', 'e', 1], ['on', 'e', 1], ['nous', 'ons', 0], ['vous', 'ez', 0], ['ils', 'ent', 1], ['elles', 'ent', 1]]
        .map(([p, end, mute]) => ({ p, end, mute: !!mute }));
    const person = p => PERSONS.find(x => x.p === p);
    const stemOf = v => v.inf.slice(0, -2);
    const lastTo = (s, from, to) => { const i = s.lastIndexOf(from); return i < 0 ? s : s.slice(0, i) + to + s.slice(i + from.length); };
    // The stem before a mute e.
    function changedStem(v) {
        const s = stemOf(v);
        if (v.type === 'l' || v.type === 't') return s + s.slice(-1);
        if (v.type === 'e') return lastTo(s, 'e', 'è');
        if (v.type === 'é') return lastTo(s, 'é', 'è');
        return s.slice(0, -1) + 'i';
    }
    function form(v, p) { const ps = person(p); return (ps.mute ? changedStem(v) : stemOf(v)) + ps.end; }
    // «j’» before a vowel (none of these verbs starts with an h).
    function withPronoun(p, f) { return p === 'je' && /^[aeiouyéèêâîôû]/.test(f) ? 'j’' + f : p + ' ' + f; }
    // Wrong spellings a learner writes: the stem left as it is, the consonant doubled, è where the verb wants a double
    // consonant, é in place of è; for nous / vous the changed stem.
    function wrongForms(v, p) {
        const ps = person(p), s = stemOf(v), right = form(v, p), out = [];
        const add = f => { if (f && f !== right && !out.includes(f)) out.push(f); };
        if (ps.mute) {
            add(s + ps.end);
            if (v.type === 'l' || v.type === 't') add(lastTo(s, 'e', 'è') + ps.end);
            if (v.type === 'e') { add(s + s.slice(-1) + ps.end); add(lastTo(s, 'e', 'é') + ps.end); }
            if (v.type === 'é') { add(lastTo(s, 'é', 'e') + ps.end); add(lastTo(s, 'é', 'ê') + ps.end); }
            if (v.type === 'y') { add(s.slice(0, -1) + 'ï' + ps.end); add(s.slice(0, -1) + 'ill' + ps.end); }
        } else {
            add(changedStem(v) + ps.end);
            if (v.type === 'l' || v.type === 't') add(lastTo(s, 'e', 'è') + ps.end);
            if (v.type === 'e') add(s + s.slice(-1) + ps.end);
            if (v.type === 'é') add(lastTo(s, 'é', 'e') + ps.end);
            if (v.type === 'y') add(s.slice(0, -1) + 'ï' + ps.end);
        }
        return out;
    }
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    const rand = a => a[Math.floor(Math.random() * a.length)];
    function options(v, p) { return shuffle([form(v, p)].concat(shuffle(wrongForms(v, p)).slice(0, 2))); }
    function meaning(v) { const tl = typeof state === 'object' && state ? state.targetLang : 'uk'; return tl === 'fr' ? '' : tl === 'uk' ? v.uk : v.en; }
    // A round: VF_ROUND questions of the stage's verbs (no verb twice while the list lasts); every `both`-th asks nous / vous;
    // the last stage has at least `exc` exceptions.
    function chooseFormRound(si) {
        const st = STAGES[si], pool = shuffle(VERBS.filter(st.pick));
        let verbs = pool.slice(0, VF_ROUND);
        if (st.exc) {
            const excs = shuffle(pool.filter(v => v.exc)).slice(0, st.exc);
            verbs = excs.concat(pool.filter(v => !excs.includes(v))).slice(0, VF_ROUND);
        }
        while (verbs.length < VF_ROUND) verbs.push(rand(pool));
        return shuffle(verbs).map((v, i) => {
            const p = i % st.both === st.both - 1 ? rand(['nous', 'vous']) : rand(PERSONS.filter(x => x.mute)).p;
            return { key: v.inf + '|' + p, v, p, right: form(v, p), offer: options(v, p), tr: meaning(v) };
        });
    }
    function chooseSortRound() {
        const excs = shuffle(VERBS.filter(v => v.exc)).slice(0, VS_MIN_EXC);
        const rest = shuffle(VERBS.filter(v => !excs.includes(v)));
        // every rule at least once
        const each = TYPES.map(tp => rest.find(v => v.type === tp && !v.exc));
        const more = rest.filter(v => !each.includes(v)).slice(0, VS_ROUND - excs.length - each.length);
        return shuffle(excs.concat(each, more)).map(v => ({ key: v.inf, v, tr: meaning(v) }));
    }
    function readJSON(key) { try { return JSON.parse(readStored(key) || '{}') || {}; } catch (e) { return {}; } }
    function readProgress() { return { passed: Math.max(0, Math.min(STAGES.length, Number(readJSON(VF_KEY).passed) || 0)) }; }
    function savePassed(n) { if (n > readProgress().passed) writeStored(VF_KEY, JSON.stringify({ passed: n })); }
    function readBest() { return Math.max(0, Math.min(VS_ROUND, Number(readJSON(VS_KEY).best) || 0)); }
    function saveBest(n) { if (n > readBest()) writeStored(VS_KEY, JSON.stringify({ best: n })); }
    function say(text) { if (typeof speakInLang === 'function') { try { speakInLang(text, 'fr'); } catch (e) {} } }
    const fill = (key, vars) => Object.entries(vars).reduce((s, [k, val]) => s.split('{' + k + '}').join(String(val)), t(key));
    const ruleLabel = n => fill('gvRuleN', { n }) + ': ' + t('gvR' + n);
    // The Présent topic of the French rules, with its spelling-changes line: shown to read, with no search of the page
    // (the panel's own «Знайти» searches the book when the reader wants it).
    function openPresentRule() {
        const topic = typeof grammarRuleTopic === 'function' ? grammarRuleTopic('fr', 'present') : null;
        if (!topic || typeof openRulesPanel !== 'function' || typeof rulesState !== 'object') return false;
        if (typeof closeReaderGame === 'function') closeReaderGame();
        rulesState.token++;
        if (typeof clearRuleHighlights === 'function') clearRuleHighlights();
        Object.assign(rulesState, { lang: 'fr', topic, matches: [], status: 'idle' });
        openRulesPanel();
        return true;
    }

    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (cls, text, fn) => { const b = mk('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const ruleBtn = () => btn('gl-again-plain gv-rule', t('gvRule'), openPresentRule);
    const CARD = '<div class="gp-bar gp-bar-top"><button type="button" class="gl-back gv-back"></button><span class="gw-count"></span></div><p class="gl-head gv-head"></p><div class="gp-progress" aria-hidden="true"><span class="gp-progress-bar"></span></div><div class="gs-card"><p class="gv-prompt" lang="fr"></p><p class="gs-tr"></p><p class="gs-q"></p><div class="gv-opts"></div><p class="gw-result" aria-live="polite"></p><p class="gv-answer" lang="fr" hidden></p><p class="gv-note" hidden></p><div class="gv-acts"><button type="button" class="gw-next" hidden></button></div></div>';

    // ---------------------------------------------------------------- «Вибери правильну форму»
    let formView = null;
    function startForms(body) {
        const root = mk('div', 'gp gs gl gv');
        body.appendChild(root);
        let alive = true, nextTimer = 0;
        const $ = s => root.querySelector(s);
        function stages() {
            clearTimeout(nextTimer);
            formView = { screen: 'stages', stage: formView ? formView.stage : 0, round: null };
            const passed = readProgress().passed, list = mk('ol', 'gl-stages');
            STAGES.forEach((s, si) => {
                const open = si <= passed, li = mk('li'), b = btn('gl-stage', '', () => play(si));
                b.dataset.stage = String(si); b.disabled = !open;
                b.classList.toggle('is-done', si < passed); b.classList.toggle('is-now', si === passed);
                b.append(mk('span', 'gl-stage-n', fill('glStage', { n: si + 1 })), mk('span', 'gl-stage-units', t(s.name)),
                    mk('span', 'gl-stage-state', si < passed ? '✓ ' + t('glDone') : open ? '' : t('glLocked')));
                li.appendChild(b); list.appendChild(li);
            });
            const acts = mk('div', 'gl-end-acts'); acts.appendChild(ruleBtn());
            root.replaceChildren(mk('h3', 'gl-title', t('glStages')), list, acts);
        }
        function play(si) {
            if (si > readProgress().passed) return;
            clearTimeout(nextTimer);
            const items = chooseFormRound(si);
            formView = { screen: 'round', stage: si, round: { items, queue: items.slice(), i: -1, first: new Map(), again: new Set() } };
            root.innerHTML = CARD;
            $('.gv-back').textContent = '‹ ' + t('glStages'); $('.gv-back').addEventListener('click', stages);
            $('.gv-head').textContent = fill('glStage', { n: si + 1 }) + ': ' + t(STAGES[si].name);
            $('.gs-q').textContent = t('gvQ');
            $('.gw-next').textContent = t('gwNext'); $('.gw-next').addEventListener('click', next);
            $('.gv-acts').appendChild(ruleBtn());
            next();
        }
        const cur = () => { const r = formView && formView.round; return r && r.queue[r.i]; };
        function progress() {
            const r = formView.round;
            $('.gp-progress-bar').style.width = (100 * r.first.size / r.items.length) + '%';
            $('.gw-count').textContent = `${Math.min(r.i + 1, r.queue.length)} / ${r.queue.length}`;
        }
        function next() {
            const r = formView && formView.round;
            if (!alive || !r) return;
            clearTimeout(nextTimer);
            r.i++;
            if (r.i >= r.queue.length) { end(); return; }
            const q = r.queue[r.i];
            q.answer = null;
            $('.gv-prompt').replaceChildren(mk('span', 'gv-pron', q.p), document.createTextNode(' + '), mk('b', 'gv-inf', q.v.inf));
            const tr = $('.gs-tr'); tr.textContent = q.tr || ''; tr.hidden = !q.tr;
            const res = $('.gw-result'); res.textContent = ''; res.className = 'gw-result';
            $('.gv-answer').hidden = true; $('.gv-note').hidden = true; $('.gw-next').hidden = true;
            $('.gv-opts').replaceChildren(...q.offer.map(f => { const b = btn('gs-opt gv-opt', withPronoun(q.p, f), () => pick(f)); b.dataset.v = f; return b; }));
            progress();
        }
        function pick(f) {
            const r = formView.round, q = cur();
            if (!q || q.answer) return;
            const right = f === q.right;
            q.answer = right ? 'right' : 'wrong';
            if (!r.first.has(q.key)) r.first.set(q.key, q.answer);
            root.querySelectorAll('.gv-opt').forEach(b => {
                b.disabled = true;
                if (b.dataset.v === q.right) b.classList.add('is-right'); else if (b.dataset.v === f) b.classList.add('is-wrong');
            });
            const full = withPronoun(q.p, q.right);
            say(full);
            const ps = person(q.p), note = $('.gv-note');
            note.textContent = ps.mute ? (q.v.exc ? fill('gvExc', { v: q.v.inf }) : ruleLabel(ruleOf(q.v))) : t('gvKeep');
            note.hidden = false;
            const res = $('.gw-result'); res.className = 'gw-result is-' + q.answer;
            if (right) { res.textContent = t('gsRight'); nextTimer = setTimeout(() => { if (formView && formView.round === r) next(); }, cfg.nextMs); }
            else {
                res.textContent = t('gsWrong') + ':';
                const a = $('.gv-answer'); a.textContent = full; a.hidden = false;
                if (!r.again.has(q.key)) { r.again.add(q.key); r.queue.push({ ...q, answer: null, offer: options(q.v, q.p) }); }
                $('.gw-next').hidden = false;
                $('.gw-next').focus({ preventScroll: true });
            }
            progress();
        }
        function end() {
            const r = formView.round, si = formView.stage;
            const right = [...r.first.values()].filter(v => v === 'right').length, pass = right >= VF_PASS;
            if (pass) savePassed(si + 1);
            formView = { screen: 'end', stage: si, round: r, right, pass };
            const last = si + 1 >= STAGES.length, box = mk('div', 'gs-end gl-end');
            box.append(mk('p', 'gp-win-title', pass ? t(last ? 'gvAllPassed' : 'glPassed') : t('gsDone')), mk('p', 'gs-end-line', `${t('gwScore')}: ${right} / ${r.items.length}`));
            if (!pass) box.appendChild(mk('p', 'gs-end-work', fill('glNotYet', { n: VF_PASS, m: VF_ROUND })));
            const acts = mk('div', 'gl-end-acts');
            if (pass && !last) acts.appendChild(btn('gp-again gl-next-stage', t('glNextStage'), () => play(si + 1)));
            acts.appendChild(btn(pass && !last ? 'gl-again-plain' : 'gp-again', t('gsAgain'), () => play(si)));
            acts.appendChild(ruleBtn());
            acts.appendChild(btn('gl-back', '‹ ' + t('glStages'), stages));
            box.appendChild(acts);
            root.replaceChildren(box);
            box.querySelector('button').focus({ preventScroll: true });
        }
        formView = { screen: 'stages', stage: 0, round: null };
        const passed = readProgress().passed;
        if (passed < STAGES.length) play(passed); else stages();
        return { stop() { alive = false; clearTimeout(nextTimer); formView = null; } };
    }

    // ---------------------------------------------------------------- «Розклади дієслова»
    let sortView = null;
    function startSort(body) {
        const root = mk('div', 'gp gs gl gv gv-sort');
        body.appendChild(root);
        let alive = true, nextTimer = 0;
        const $ = s => root.querySelector(s);
        function play() {
            clearTimeout(nextTimer);
            const items = chooseSortRound();
            sortView = { screen: 'round', round: { items, i: -1, right: 0 } };
            root.innerHTML = CARD;
            $('.gv-back').remove();
            $('.gv-head').textContent = t('gVerbSortDesc');
            $('.gs-q').textContent = t('gvSortQ');
            $('.gw-next').textContent = t('gwNext'); $('.gw-next').addEventListener('click', next);
            $('.gv-acts').appendChild(ruleBtn());
            next();
        }
        const cur = () => { const r = sortView && sortView.round; return r && r.items[r.i]; };
        function next() {
            const r = sortView && sortView.round;
            if (!alive || !r) return;
            clearTimeout(nextTimer);
            r.i++;
            if (r.i >= r.items.length) { end(); return; }
            const q = r.items[r.i];
            q.answer = null;
            $('.gv-prompt').replaceChildren(mk('b', 'gv-inf', q.v.inf));
            const tr = $('.gs-tr'); tr.textContent = q.tr || ''; tr.hidden = !q.tr;
            const res = $('.gw-result'); res.textContent = ''; res.className = 'gw-result';
            $('.gv-answer').hidden = true; $('.gv-note').hidden = true; $('.gw-next').hidden = true;
            $('.gv-opts').replaceChildren(...TYPES.map((tp, i) => { const b = btn('gs-opt gv-opt gv-rule-opt', ruleLabel(i + 1), () => pick(tp)); b.dataset.v = tp; b.lang = 'fr'; return b; }));
            $('.gp-progress-bar').style.width = (100 * r.i / r.items.length) + '%';
            $('.gw-count').textContent = `${r.i + 1} / ${r.items.length}`;
        }
        function pick(tp) {
            const r = sortView.round, q = cur();
            if (!q || q.answer) return;
            const right = tp === q.v.type;
            q.answer = right ? 'right' : 'wrong';
            if (right) r.right++;
            root.querySelectorAll('.gv-opt').forEach(b => {
                b.disabled = true;
                if (b.dataset.v === q.v.type) b.classList.add('is-right'); else if (b.dataset.v === tp) b.classList.add('is-wrong');
            });
            const je = withPronoun('je', form(q.v, 'je')), nous = withPronoun('nous', form(q.v, 'nous'));
            say(je);
            const a = $('.gv-answer'); a.textContent = `${q.v.inf} → ${je}, ${nous}`; a.hidden = false;
            const note = $('.gv-note'); note.textContent = q.v.exc ? fill('gvExc', { v: q.v.inf }) : ruleLabel(ruleOf(q.v)); note.hidden = false;
            const res = $('.gw-result'); res.className = 'gw-result is-' + q.answer; res.textContent = right ? t('gsRight') : t('gsWrong') + ':';
            $('.gw-next').hidden = false;
            if (!right) $('.gw-next').focus({ preventScroll: true });
        }
        function end() {
            const r = sortView.round;
            saveBest(r.right);
            sortView = { screen: 'end', round: r, right: r.right };
            const box = mk('div', 'gs-end gl-end');
            box.append(mk('p', 'gp-win-title', t('gsDone')), mk('p', 'gs-end-line', `${t('gwScore')}: ${r.right} / ${r.items.length}`),
                mk('p', 'gs-end-line gv-best', `${t('gvBest')}: ${readBest()} / ${VS_ROUND}`));
            const acts = mk('div', 'gl-end-acts');
            acts.append(btn('gp-again', t('gsAgain'), play), ruleBtn());
            box.appendChild(acts);
            root.replaceChildren(box);
            box.querySelector('button').focus({ preventScroll: true });
        }
        play();
        return { stop() { alive = false; clearTimeout(nextTimer); sortView = null; } };
    }

    registerReaderGame({ id: 'verbForm', icon: 'i-struct', chip: '#7c3aed', title: 'gVerbForm', desc: 'gVerbFormDesc', start: startForms });
    registerReaderGame({ id: 'verbSort', icon: 'i-struct', chip: '#b45309', title: 'gVerbSort', desc: 'gVerbSortDesc', start: startSort });

    window.__verbs = {
        cfg, constants: { VF_ROUND, VF_PASS, VS_ROUND, VS_MIN_EXC, VF_KEY, VS_KEY, stages: STAGES.length },
        verbs: () => VERBS.map(v => ({ ...v })), form, withPronoun, wrongForms, options, changedStem, chooseFormRound, chooseSortRound,
        progress: readProgress, best: readBest, openPresentRule,
        formView: () => formView && { screen: formView.screen, stage: formView.stage, right: formView.right, pass: formView.pass, i: formView.round ? formView.round.i : -1,
            queue: formView.round ? formView.round.queue.map(q => ({ inf: q.v.inf, p: q.p, right: q.right, offer: q.offer.slice(), exc: q.v.exc, answer: q.answer || '' })) : [] },
        sortView: () => sortView && { screen: sortView.screen, right: sortView.round.right, i: sortView.round.i,
            items: sortView.round.items.map(q => ({ inf: q.v.inf, type: q.v.type, exc: q.v.exc, answer: q.answer || '' })) }
    };
})();
