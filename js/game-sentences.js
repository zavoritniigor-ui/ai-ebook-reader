// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «РЕЧЕННЯ З КНИГИ» (owner, 2026-12-12: step 2 of the product plan, «вправи з книги в «Іграх»») ==========
// A game of the «Ігри» section (js/games.js). Its sentences are the reader's own: every word of «Мої слова» (js/my-words.js,
// IndexedDB «reader-words») keeps the sentence of the book it was translated in. Two exercises, a round of 8 sentences:
//   • «Пропущене слово» — the sentence with that word blanked out; pick it among 4 (the others are words of the same
//     language from the list, or from the other sentences). «Підказка» shows the word's saved translation. The answer counts
//     as practice of the word in «Мої слова» (myWordsPractice: a wrong first answer sends it back to box 1).
//   • «Порядок слів» — the sentence (a stretch of at most 8 words around the word when it is longer) cut into shuffled tiles;
//     tap them in order, tap a placed tile to take it back, «Перевірити». A wrong order shows the right one.
// Words due today come first, mastered words never (myWordsPracticePool). After an answer the sentence is said aloud in its
// language (speakInLang, js/tts.js). Book text goes into the page through textContent only, never as HTML. Nothing here
// makes a network or AI request (speech may use the reader's voice server). window.__sentences is the test hook.
const GX_ROUND = 8, GX_ORDER_MAX = 8, GX_ORDER_MIN = 3;
(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        gSent: L('Речення з книги', 'Sentences from your book', 'Phrases de votre livre', 'Предложения из книги', '书中的句子', '책 속 문장',
            'किताब के वाक्य', 'Abairtí ó do leabhar', 'Frases de tu libro', 'جمل من كتابك'),
        gSentDesc: L('Пропущене слово й порядок слів у реченнях, де ви перекладали слова',
            'Fill in the missing word and put the words in order, in the sentences where you looked words up',
            'Le mot manquant et l’ordre des mots, dans les phrases où vous avez traduit des mots',
            'Пропущенное слово и порядок слов в предложениях, где вы переводили слова',
            '在你查过单词的句子里填空和排序', '단어를 찾아본 문장으로 빈칸 채우기와 어순 맞추기',
            'जिन वाक्यों में आपने शब्द देखे, उनमें छूटा शब्द और शब्दों का क्रम',
            'An focal atá in easnamh agus ord na bhfocal, sna habairtí inar aistrigh tú focail',
            'La palabra que falta y el orden de las palabras, en las frases donde tradujiste palabras',
            'الكلمة الناقصة وترتيب الكلمات في الجمل التي ترجمت فيها كلمات'),
        gxGap: L('Пропущене слово', 'Missing word', 'Mot manquant', 'Пропущенное слово', '填空', '빈칸 채우기', 'छूटा शब्द', 'An focal in easnamh',
            'Palabra que falta', 'الكلمة الناقصة'),
        gxOrder: L('Порядок слів', 'Word order', 'Ordre des mots', 'Порядок слов', '词序', '어순', 'शब्दों का क्रम', 'Ord na bhfocal',
            'Orden de las palabras', 'ترتيب الكلمات'),
        gxGapAsk: L('Яке слово пропущене?', 'Which word is missing?', 'Quel mot manque ?', 'Какое слово пропущено?', '缺了哪个词？', '어떤 단어가 빠졌나요?',
            'कौन-सा शब्द छूटा है?', 'Cén focal atá in easnamh?', '¿Qué palabra falta?', 'ما الكلمة الناقصة؟'),
        gxOrderAsk: L('Складіть речення з книги', 'Put the sentence from your book back together', 'Remettez la phrase du livre dans l’ordre',
            'Соберите предложение из книги', '把书中的句子排好', '책 속 문장을 순서대로 맞추세요', 'किताब का वाक्य फिर से जोड़ें',
            'Cuir an abairt ón leabhar le chéile arís', 'Vuelve a ordenar la frase del libro', 'أعد ترتيب الجملة من الكتاب'),
        gxHint: L('Підказка', 'Hint', 'Indice', 'Подсказка', '提示', '힌트', 'संकेत', 'Leid', 'Pista', 'تلميح'),
        gxCount: L('Речень: {n}', 'Sentences: {n}', 'Phrases : {n}', 'Предложений: {n}', '句子：{n}', '문장: {n}', 'वाक्य: {n}', 'Abairtí: {n}',
            'Frases: {n}', 'الجمل: {n}'),
        gxNone: L('Поки що речень немає. Перекладайте окремі слова, коли читаєте книгу: речення, де вони стоять, стануть вправами.',
            'No sentences yet. Translate single words while you read: the sentences they stand in become exercises.',
            'Pas encore de phrases. Traduisez des mots isolés pendant la lecture : leurs phrases deviendront des exercices.',
            'Пока предложений нет. Переводите отдельные слова во время чтения: предложения с ними станут упражнениями.',
            '还没有句子。阅读时翻译单个单词，它们所在的句子就会成为练习。',
            '아직 문장이 없습니다. 읽으면서 단어를 번역하면 그 단어가 있는 문장이 연습 문제가 됩니다.',
            'अभी कोई वाक्य नहीं। पढ़ते समय अलग-अलग शब्दों का अनुवाद करें: उनके वाक्य अभ्यास बन जाएँगे।',
            'Níl abairtí ann fós. Aistrigh focail aonair agus tú ag léamh: beidh na habairtí ina bhfuil siad ina gcleachtaí.',
            'Aún no hay frases. Traduce palabras sueltas mientras lees: las frases donde están se convertirán en ejercicios.',
            'لا توجد جمل بعد. ترجم كلمات مفردة أثناء القراءة: ستصبح الجمل التي وردت فيها تمارين.'),
        gxRightOrder: L('Правильний порядок', 'The right order', 'Le bon ordre', 'Правильный порядок', '正确顺序', '올바른 순서', 'सही क्रम',
            'An t-ord ceart', 'El orden correcto', 'الترتيب الصحيح'),
        gxAgain: L('Ще раунд', 'Another round', 'Encore une manche', 'Ещё раунд', '再来一轮', '한 판 더', 'एक और दौर', 'Babhta eile', 'Otra ronda',
            'جولة أخرى'),
        gxBack: L('До вибору вправи', 'Back to the exercises', 'Retour aux exercices', 'К выбору упражнения', '返回练习', '연습 선택으로',
            'अभ्यास चुनने पर वापस', 'Ar ais chuig na cleachtaí', 'Volver a los ejercicios', 'العودة إلى التمارين'),
        gxListen: L('Послухати речення', 'Listen to the sentence', 'Écouter la phrase', 'Послушать предложение', '听句子', '문장 듣기', 'वाक्य सुनें',
            'Éist leis an abairt', 'Escuchar la frase', 'استمع إلى الجملة'),
        gxCheck: L('Перевірити', 'Check', 'Vérifier', 'Проверить', '检查', '확인', 'जाँचें', 'Seiceáil', 'Comprobar', 'تحقّق'),
        gxNext: L('Далі', 'Next', 'Suivant', 'Дальше', '下一个', '다음', 'आगे', 'Ar aghaidh', 'Siguiente', 'التالي'),
        gxRight: L('Правильно!', 'Right!', 'Bravo !', 'Правильно!', '正确！', '맞아요!', 'सही!', 'Ceart!', '¡Correcto!', 'صحيح!'),
        gxWrong: L('Правильне слово', 'The right word', 'Le bon mot', 'Правильное слово', '正确的词', '맞는 단어', 'सही शब्द', 'An focal ceart',
            'La palabra correcta', 'الكلمة الصحيحة'),
        gxDone: L('Раунд завершено', 'Round complete', 'Manche terminée', 'Раунд завершён', '本轮结束', '라운드 끝', 'दौर पूरा', 'Babhta críochnaithe',
            'Ronda terminada', 'انتهت الجولة'),
        gxScore: L('Правильно з першого разу: {n} з {total}', 'Right the first time: {n} of {total}', 'Justes du premier coup : {n} sur {total}',
            'Правильно с первого раза: {n} из {total}', '一次答对：{n}/{total}', '한 번에 맞힘: {total}개 중 {n}개', 'पहली बार में सही: {total} में से {n}',
            'Ceart an chéad uair: {n} as {total}', 'Correctas a la primera: {n} de {total}', 'صحيحة من المرة الأولى: {n} من {total}')
    });

    const WORD_RE = /[\p{L}\p{M}][\p{L}\p{M}'’\-]*/gu;
    const norm = w => String(w || '').normalize('NFC').toLocaleLowerCase().replace(/’/g, "'");
    const bare = w => norm(w).normalize('NFD').replace(/\p{M}+/gu, '');
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const say = (text, lang) => { try { if (typeof speakInLang === 'function') speakInLang(text, lang); } catch (e) { /* no voice */ } };
    const fmt = (key, vars) => Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t(key));

    // Where the word stands in its sentence: [start, end) of the letters to blank. «l'eau» blanks only «eau».
    function findWord(sentence, word) {
        const want = bare(word);
        if (!want) return null;
        for (const m of String(sentence).matchAll(WORD_RE)) {
            const tok = m[0], b = bare(tok);
            if (b === want) return [m.index, m.index + tok.length];
            const ap = tok.search(/['’][^'’]*$/);
            if (ap > 0 && bare(tok.slice(ap + 1)) === want) return [m.index + ap + 1, m.index + tok.length];
        }
        return null;
    }
    function records() {
        const all = typeof myWordsPracticePool === 'function' ? myWordsPracticePool(1e6) : [];
        return all.filter(r => r && r.sentence && r.lang && findWord(r.sentence, r.word || r.norm));
    }
    // The stretch of the sentence cut into tiles: all its words when short, else at most GX_ORDER_MAX around the word.
    function orderStretch(r) {
        const toks = String(r.sentence).split(/\s+/).filter(Boolean);
        if (toks.length < GX_ORDER_MIN) return null;
        if (toks.length <= GX_ORDER_MAX + 2) return { toks, before: false, after: false };
        const want = bare(r.word || r.norm);
        let at = toks.findIndex(x => (x.match(WORD_RE) || []).some(w => bare(w) === want || bare(w.split(/['’]/).pop()) === want));
        if (at < 0) at = 0;
        const from = Math.max(0, Math.min(at - Math.floor(GX_ORDER_MAX / 2), toks.length - GX_ORDER_MAX));
        return { toks: toks.slice(from, from + GX_ORDER_MAX), before: from > 0, after: from + GX_ORDER_MAX < toks.length };
    }
    // Three other words for «Пропущене слово»: words of the same language from the list, then from the other sentences.
    function distractors(r, all, shown) {
        const want = bare(r.word || r.norm), seen = new Set([want]), out = [];
        const take = w => { const b = bare(w); if (b.length < 2 || seen.has(b)) return; seen.add(b); out.push(w); };
        const lists = typeof myWordsPracticePool === 'function' ? myWordsPracticePool(1e6) : [];
        for (const o of shuffle(lists.filter(o => o.lang === r.lang && o.id !== r.id))) { take(o.word || o.norm); if (out.length >= 3) break; }
        if (out.length < 3) {
            const toks = [];
            for (const o of all) if (o.lang === r.lang && o.id !== r.id) for (const m of String(o.sentence).matchAll(WORD_RE)) { const w = m[0].split(/['’]/).pop(); if (w.length >= 4) toks.push(w.toLocaleLowerCase()); }
            for (const w of shuffle(toks)) { take(w); if (out.length >= 3) break; }
        }
        const cap = shown && shown[0] !== shown[0].toLocaleLowerCase();
        return out.slice(0, 3).map(w => (cap ? w.charAt(0).toLocaleUpperCase() + w.slice(1) : w));
    }
    function items(mode) {
        const all = records(), out = [];
        for (const r of all) {
            if (mode === 'gap') {
                const at = findWord(r.sentence, r.word || r.norm), shown = r.sentence.slice(at[0], at[1]);
                const others = distractors(r, all, shown);
                if (others.length < 2) continue;
                out.push({ id: r.id, lang: r.lang, sentence: r.sentence, at, answer: shown, tr: r.tr || '', options: shuffle([shown, ...others]) });
            } else {
                const st = orderStretch(r);
                if (!st) continue;
                let tiles = st.toks.map((text, i) => ({ text, i }));
                for (let k = 0; k < 5 && tiles.every((x, i) => x.i === i); k++) shuffle(tiles);
                out.push({ id: r.id, lang: r.lang, sentence: r.sentence, toks: st.toks, before: st.before, after: st.after, tiles });
            }
            if (out.length >= GX_ROUND) break;
        }
        return out;
    }

    let view = null;
    function startSentences(body) {
        const root = document.createElement('div');
        root.className = 'gp gx';
        body.appendChild(root);
        let alive = true;
        view = { mode: '', round: null };
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
        const button = (cls, text, onClick) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; };

        async function home() {
            if (typeof myWordsLoad === 'function') await myWordsLoad();
            if (!alive) return;
            view.mode = ''; view.round = null;
            const gap = items('gap').length, order = items('order').length;
            const screen = el('div', 'gx-home');
            if (!gap && !order) { screen.appendChild(el('p', 'gx-none', t('gxNone'))); root.replaceChildren(screen); return; }
            const modes = el('div', 'gx-modes');
            for (const [mode, key, n] of [['gap', 'gxGap', gap], ['order', 'gxOrder', order]]) {
                const b = button('gx-mode', null, () => play(mode));
                b.dataset.mode = mode; b.disabled = !n;
                b.append(el('span', 'gx-mode-t', t(key)), el('span', 'gx-mode-n', fmt('gxCount', { n })));
                modes.appendChild(b);
            }
            screen.appendChild(modes);
            root.replaceChildren(screen);
        }
        function play(mode) {
            const list = items(mode);
            if (!list.length) return home();
            view.mode = mode;
            view.round = { list, i: -1, first: 0, answered: false };
            next();
        }
        function frame(ask) {
            const r = view.round, card = el('div', 'gx-card');
            const bar = el('div', 'gp-progress'); bar.setAttribute('aria-hidden', 'true');
            const fill = el('span', 'gp-progress-bar'); fill.style.width = `${Math.round(100 * r.i / r.list.length)}%`; bar.appendChild(fill);
            card.append(bar, el('p', 'gx-ask', ask));
            return card;
        }
        function after(card, item, right, extra) {
            view.round.answered = true;
            if (right) view.round.first++;
            const res = el('p', 'gx-result ' + (right ? 'gx-result-right' : 'gx-result-wrong'), right ? t('gxRight') : '');
            res.setAttribute('aria-live', 'polite');
            if (extra) res.appendChild(extra);
            const acts = el('div', 'gx-actions');
            acts.append(button('gx-listen', t('gxListen'), () => say(item.sentence, item.lang)), button('gx-next', t('gxNext'), () => next()));
            card.append(res, acts);
            say(item.sentence, item.lang);
            acts.querySelector('.gx-next').focus({ preventScroll: true });
        }
        function next() {
            if (!alive) return;
            const r = view.round;
            r.i++; r.answered = false;
            if (r.i >= r.list.length) return end();
            const item = r.list[r.i];
            if (view.mode === 'gap') gapCard(item); else orderCard(item);
        }
        function gapCard(item) {
            const card = frame(t('gxGapAsk'));
            const s = el('p', 'gx-sentence'); s.lang = item.lang;
            const blank = el('span', 'gx-blank', '     ');
            s.append(document.createTextNode(item.sentence.slice(0, item.at[0])), blank, document.createTextNode(item.sentence.slice(item.at[1])));
            const hint = el('p', 'gx-hint'); hint.hidden = true; hint.textContent = item.tr;
            const hintBtn = button('gx-hint-btn', t('gxHint'), () => { hint.hidden = false; hintBtn.disabled = true; });
            if (!item.tr) hintBtn.hidden = true;
            const opts = el('div', 'gx-options');
            for (const w of item.options) {
                const b = button('gx-option', w, () => {
                    if (view.round.answered) return;
                    const right = w === item.answer;
                    opts.querySelectorAll('.gx-option').forEach(o => {
                        o.disabled = true;
                        if (o.textContent === item.answer) o.classList.add('gx-option-right');
                        else if (o === b) o.classList.add('gx-option-wrong');
                    });
                    blank.textContent = item.answer; blank.classList.add(right ? 'gx-blank-right' : 'gx-blank-wrong');
                    try { if (typeof myWordsPractice === 'function') myWordsPractice(item.id, right); } catch (e) { /* the list is unavailable */ }
                    let extra = null;
                    if (!right) { extra = el('span', 'gx-right-is'); extra.append(`${t('gxWrong')}: `, el('b', '', item.answer)); }
                    after(card, item, right, extra);
                });
                b.lang = item.lang;
                opts.appendChild(b);
            }
            card.append(s, hintBtn, hint, opts);
            root.replaceChildren(card);
        }
        function orderCard(item) {
            const card = frame(t('gxOrderAsk'));
            const line = el('div', 'gx-line'), bank = el('div', 'gx-bank');
            line.lang = bank.lang = item.lang;
            const placed = [];
            const check = button('gx-check', t('gxCheck'), () => {
                if (view.round.answered || placed.length !== item.toks.length) return;
                const right = placed.map(x => x.text).join(' ') === item.toks.join(' ');
                line.querySelectorAll('.gx-tile').forEach((b, i) => { b.disabled = true; b.classList.add(placed[i].text === item.toks[i] ? 'gx-tile-right' : 'gx-tile-wrong'); });
                bank.hidden = true; check.hidden = true;
                let extra = null;
                if (!right) {
                    extra = el('span', 'gx-right-is');
                    extra.append(`${t('gxRightOrder')}: `, el('b', '', (item.before ? '… ' : '') + item.toks.join(' ') + (item.after ? ' …' : '')));
                }
                after(card, item, right, extra);
            });
            check.disabled = true;
            const redraw = () => {
                line.replaceChildren(...placed.map((x, k) => button('gx-tile', x.text, () => { if (view.round.answered) return; placed.splice(k, 1); redraw(); })));
                bank.replaceChildren(...item.tiles.filter(x => !placed.includes(x)).map(x => button('gx-tile', x.text, () => { if (view.round.answered) return; placed.push(x); redraw(); })));
                check.disabled = placed.length !== item.toks.length;
            };
            redraw();
            const wrap = el('div', 'gx-line-wrap');
            if (item.before) wrap.appendChild(el('span', 'gx-more', '…'));
            wrap.appendChild(line);
            if (item.after) wrap.appendChild(el('span', 'gx-more', '…'));
            card.append(wrap, bank, check);
            root.replaceChildren(card);
        }
        function end() {
            const r = view.round, screen = el('div', 'gx-end');
            screen.append(el('p', 'gp-win-title gx-end-title', t('gxDone')), el('p', 'gx-end-line', fmt('gxScore', { n: r.first, total: r.list.length })));
            const acts = el('div', 'gx-actions');
            acts.append(button('gp-again gx-again', t('gxAgain'), () => play(view.mode)), button('gx-back', t('gxBack'), () => home()));
            screen.appendChild(acts);
            root.replaceChildren(screen);
            view.round = { ...r, done: true };
        }
        home();
        return { stop() { alive = false; view = null; } };
    }

    registerReaderGame({ id: 'sentences', icon: 'i-struct', chip: '#2563eb', title: 'gSent', desc: 'gSentDesc', start: startSentences });
    window.__sentences = {
        constants: { GX_ROUND, GX_ORDER_MAX, GX_ORDER_MIN },
        items: mode => items(mode).map(x => ({ ...x })),
        findWord,
        view: () => view && { mode: view.mode, i: view.round ? view.round.i : -1, n: view.round ? view.round.list.length : 0,
            cur: view.round && view.round.list[view.round.i] ? view.round.list[view.round.i].id : '', first: view.round ? view.round.first : 0, answered: !!(view.round && view.round.answered), done: !!(view.round && view.round.done) }
    };
})();
