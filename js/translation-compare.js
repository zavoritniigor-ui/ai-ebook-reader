// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== THE OWNER'S TRANSLATION COMPARISON (owner, 2026-12-18) ==========
// «Від розробника» on the owner's devices only (js/developer.js shows the box when /api/usage answers, which it does for the owner
// alone). The same cases as docs/translation_quality_review.md (tools/uk_translation_review.py: 20 tapped words with their sentence,
// 20 hard sentences, 5 foreign quotes, then the 8 cases that were unstable on 2026-11-26 asked three more times) are translated by the
// app's own aiTranslateText() several ways at once: gpt-oss-120b from Crusoe with reasoning low (what the reader uses) and medium,
// OpenAI, and Google Gemini when this device has its own Gemini key. Each answer keeps its model, time and tokens (reasoning included).
// Crusoe gets 30 s here instead of the reader's 4 s, so its real time is measured; the summary counts the answers over 4 s, which the
// reader would have dropped for the backup. Nothing is stored or sent anywhere but the AI request itself: the result is text to copy.

Object.assign(I18N, {
    cmpTitle: { uk: '🧪 Порівняти переклад', en: '🧪 Compare translation' },
    cmpHint: { uk: 'Ті самі 45 випадків, що й у перевірці 26 листопада, і 8 нестабільних ще тричі: 69 запитів на кожен спосіб. Crusoe з міркуваннями low і medium, OpenAI, а також Google Gemini, якщо на цьому пристрої є ваш ключ Gemini. Займає кілька хвилин. Crusoe ≈ 3 ¢, OpenAI ≈ 10 ¢.',
        en: 'The same 45 cases as the 26 November review, and the 8 unstable ones three more times: 69 requests per way. Crusoe with reasoning low and medium, OpenAI, and Google Gemini when this device has your Gemini key. Takes a few minutes. Crusoe ≈ 3 ¢, OpenAI ≈ 10 ¢.' },
    cmpStart: { uk: 'Почати', en: 'Start' },
    cmpStop: { uk: 'Зупинити', en: 'Stop' },
    cmpCopy: { uk: '📋 Скопіювати результат', en: '📋 Copy the result' },
    cmpCopied: { uk: 'Скопійовано. Надішліть це розробнику.', en: 'Copied. Send it to the developer.' },
    cmpCopyManual: { uk: 'Не вдалося скопіювати: виділіть текст нижче й скопіюйте його самі.', en: 'Could not copy: select the text below and copy it yourself.' },
    cmpProbe: { uk: 'Перевіряю, чи відповідає Crusoe…', en: 'Checking whether Crusoe answers…' },
    cmpProgress: { uk: 'Готово {done} з {total}', en: '{done} of {total} done' },
    cmpDone: { uk: 'Готово: {total} запитів.', en: 'Done: {total} requests.' },
    cmpStopped: { uk: 'Зупинено після {done} з {total}.', en: 'Stopped after {done} of {total}.' },
    cmpNoCrusoe: { uk: 'Сайт не дав цьому пристрою ключ Crusoe: у Cloudflare немає секрету CRUSOE_API_KEY, або цей пристрій не власник. Порівняння без Crusoe не має сенсу.',
        en: 'The site gave this device no Crusoe key: Cloudflare has no CRUSOE_API_KEY secret, or this device is not the owner. A comparison without Crusoe makes no sense.' },
    cmpProbeFail: { uk: 'Ключ Crusoe є, але Crusoe не відповів на пробний запит ({why}). Можливо, ключ неправильний або закінчився кредит.',
        en: 'The Crusoe key is there, but Crusoe did not answer a test request ({why}). The key may be wrong or the credit used up.' },
    cmpProbeOk: { uk: 'Crusoe відповідає: «{tr}» за {ms} мс.', en: 'Crusoe answers: «{tr}» in {ms} ms.' },
});

const CMP_TIMEOUT_MS = 30000;
const CMP_READER_LIMIT_MS = 4000;   // js/ai-client.js OPENROUTER_FIRST_TIMEOUT_MS.translation: a slower Crusoe word goes to the backup
const CMP_CRUSOE_PRICE = { in: 0.05, out: 0.25 };   // USD per million tokens, crusoe.ai (2026-12-17)
const CMP_WORDS = [
    ["Nous attendons dans la file pour la carte d'étudiant.", 'file'],
    ['Le samedi, ma mère fait le ménage et mon père fait la cuisine.', 'ménage'],
    ["Il fait beau aujourd'hui, alors nous allons à la plage.", 'beau'],
    ["Je me suis rendu compte que j'avais oublié mon cahier.", 'rendu'],
    ['Les enfants ont besoin de dormir huit heures par nuit.', 'besoin'],
    ['Il y a une boulangerie en face de la gare.', 'face'],
    ['Nos voisins pendent la crémaillère samedi soir.', 'crémaillère'],
    ['Elle a pris le train de huit heures pour aller au travail.', 'pris'],
    ["Après l'école, Paul fait ses devoirs dans sa chambre.", 'devoirs'],
    ['Mon frère cherche un emploi dans une grande entreprise.', 'emploi'],
    ['Tu peux me donner un coup de main avec ces valises ?', 'coup'],
    ['Ma grand-mère se lève tôt et se promène dans le jardin.', 'lève'],
    ['Nous avons rendez-vous devant le musée à dix heures.', 'rendez-vous'],
    ['Le professeur pose une question et les élèves lèvent la main.', 'pose'],
    ["Il pleut, mais j'ai oublié mon parapluie à la maison.", 'oublié'],
    ['Cette robe coûte les yeux de la tête !', 'yeux'],
    ["Je n'ai pas le temps de prendre le petit-déjeuner.", 'temps'],
    ["Ils se sont mariés l'été dernier dans un petit village.", 'été'],
    ['Pierre est tombé amoureux de sa voisine.', 'tombé'],
    ['À la fin du cours, nous rangeons nos livres dans le cartable.', 'rangeons'],
];
const CMP_SENTENCES = [
    'Cette robe coûte les yeux de la tête !', 'Tu peux me donner un coup de main avec ces valises ?', 'Nos voisins pendent la crémaillère samedi soir.',
    "Je me suis rendu compte que j'avais oublié mon cahier.", 'Il nous a posé un lapin pour la troisième fois.', 'Il pleuvait des cordes quand nous sommes sortis.',
    "Ils ont fait la grasse matinée jusqu'à midi.", 'Nous avons du pain sur la planche cette semaine.', "Elle s'est levée du pied gauche ce matin.",
    'Mon grand-père a vendu la mèche au dîner.', 'Nous allons prendre le taureau par les cornes.', "Petit à petit, l'oiseau fait son nid.",
    "Il fallut que nous partissions avant l'aube.", "Qu'il fût roi ou mendiant, il riait de la même façon.", "S'ils avaient su, ils seraient restés chez eux.",
    'Plus il parlait, moins on le comprenait.', "C'est ouf, j'ai kiffé ce concert !", 'Les poules du couvent couvent leurs œufs.',
    'Tu me casses les pieds avec tes questions !', 'Rarement ai-je vu une mer aussi calme.',
];
const CMP_QUOTES = [
    ['Was ist das?', 'The German boy pointed at the machine and asked: "Was ist das?"'],
    ['Muchas gracias', 'She smiled, said "Muchas gracias", and closed the door.'],
    ['Che sarà, sarà', 'His grandmother only shrugged and said "Che sarà, sarà".'],
    ["Wie geht's dir?", 'He leaned over the fence and called out "Wie geht\'s dir?"'],
    ['Dziękuję bardzo', 'The old man took the bread and whispered "Dziękuję bardzo".'],
];
// Unstable on 2026-11-26 (docs/translation_quality_review.md §4): asked three more times, so each gets four answers per way.
const CMP_REPEAT = ['Cette robe coûte les yeux de la tête !', "Elle s'est levée du pied gauche ce matin.", 'Tu me casses les pieds avec tes questions !',
    'Nous allons prendre le taureau par les cornes.', "Qu'il fût roi ou mendiant, il riait de la même façon.", 'pose', 'pris', 'crémaillère'];
const CMP_REPEAT_TIMES = 3;

function cmpWays() {
    const ways = [{ id: 'crusoe-low', provider: 'crusoe', effort: 'low', label: 'Crusoe low' },
        { id: 'crusoe-medium', provider: 'crusoe', effort: 'medium', label: 'Crusoe medium' },
        { id: 'openai', provider: 'openai', label: 'OpenAI' }];
    if (aiEffectiveKey('gemini')) ways.push({ id: 'gemini', provider: 'gemini', label: 'Google Gemini' });
    return ways;
}
function cmpPlan() {
    const words = CMP_WORDS.map(([ctx, text]) => ({ kind: 'word', text, ctx, src: 'fr' }));
    const sentences = CMP_SENTENCES.map(text => ({ kind: 'sentence', text, ctx: null, src: 'fr' }));
    // srcCode as the reader's page would pass it, a wrong guess included: the prompt only calls the language «likely».
    const quotes = CMP_QUOTES.map(([text, ctx]) => ({ kind: 'quote', text, ctx, src: typeof langForText === 'function' ? String(langForText(text) || 'en').slice(0, 2) : 'en' }));
    const plan = words.concat(sentences, quotes);
    for (let r = 1; r <= CMP_REPEAT_TIMES; r++) for (const text of CMP_REPEAT) {
        const base = plan.find(c => c.text === text && (c.kind === 'word') === !/\s/.test(text));
        if (base) plan.push(Object.assign({}, base, { repeat: r }));
    }
    return plan;
}
async function cmpAsk(c, way, signal) {
    const info = { timeoutMs: CMP_TIMEOUT_MS };
    if (way.effort) info.reasoningEffort = way.effort;
    const started = performance.now();
    let out = null;
    try { out = await aiTranslateText(c.text, c.src, signal, 'uk', c.ctx, false, way.provider, info); }
    catch (e) { info.error = info.error || (e && (e.reason || e.name)) || 'error'; }
    const tr = out == null ? null : typeof out === 'string' ? out : out.translation || null;
    const note = out && typeof out === 'object' ? out.contextNote || out.context || null : null;
    return { tr, note, model: info.model || null, ms: info.ms != null ? info.ms : Math.round(performance.now() - started),
        usage: info.usage || null, error: tr ? null : info.error || (signal.aborted ? 'stopped' : 'no answer') };
}

const cmpRun = { running: false, controller: null, results: [], ways: [], plan: [], probe: '' };
const cmpFmt = (text, vars) => Object.keys(vars).reduce((s, k) => s.split('{' + k + '}').join(vars[k]), text);
function cmpMedian(list) {
    if (!list.length) return null;
    const s = list.slice().sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
function cmpSummary(way) {
    const answers = cmpRun.results.map(r => r.by[way.id]).filter(Boolean);
    const ok = answers.filter(a => a.tr), times = ok.map(a => a.ms);
    const sum = k => answers.reduce((n, a) => n + (a.usage && Number(a.usage[k]) || 0), 0);
    const tin = sum('in'), tout = sum('out'), reason = sum('reasoning');
    const models = [...new Set(answers.map(a => a.model).filter(Boolean))].join(', ') || '—';
    const cost = way.provider === 'crusoe' ? ' · ≈ $' + ((tin * CMP_CRUSOE_PRICE.in + tout * CMP_CRUSOE_PRICE.out) / 1e6).toFixed(4) : '';
    return `${way.label} (${models}): ${ok.length}/${answers.length} відповідей · медіана ${cmpMedian(times) ?? '—'} мс · найдовше ${times.length ? Math.max(...times) : '—'} мс`
        + ` · понад 4 с: ${times.filter(ms => ms > CMP_READER_LIMIT_MS).length} · токени вх ${tin} / вих ${tout} (з них міркування ${reason})${cost}`;
}
function cmpCell(a) {
    if (!a) return '';
    if (!a.tr) return `✗ ${a.error} [${a.ms} мс]`;
    const u = a.usage ? `, ${a.usage.out ?? '?'} ток` + (a.usage.reasoning ? `, міркування ${a.usage.reasoning}` : '') : '';
    return a.tr + (a.note ? ` (${a.note})` : '') + ` [${a.ms} мс${u}]`;
}
function cmpReport() {
    const lines = ['Порівняння перекладу FR→UK · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC · версія ' + (typeof devAppVersion === 'function' ? devAppVersion() : '?')];
    if (cmpRun.probe) lines.push(cmpRun.probe);
    lines.push('');
    for (const way of cmpRun.ways) lines.push(cmpSummary(way));
    lines.push('', ['#', 'вид', 'текст', 'речення'].concat(cmpRun.ways.map(w => w.label)).join('\t'));
    cmpRun.results.forEach((r, i) => {
        const c = r.case, kind = c.kind + (c.repeat ? ' повтор ' + c.repeat : '');
        lines.push([i + 1, kind, c.text, c.kind === 'sentence' ? '' : c.ctx || ''].concat(cmpRun.ways.map(w => cmpCell(r.by[w.id]))).join('\t'));
    });
    return lines.join('\n');
}
function cmpRender(box, status) {
    if (status != null) box.querySelector('.cmp-status').textContent = status;
    const table = box.querySelector('.cmp-table');
    const head = document.createElement('tr');
    for (const h of ['', ...cmpRun.ways.map(w => w.label)]) { const th = document.createElement('th'); th.textContent = h; head.appendChild(th); }
    const rows = [head];
    for (const r of cmpRun.results) {
        const tr = document.createElement('tr'), first = document.createElement('td');
        first.textContent = r.case.text + (r.case.kind === 'word' ? ' · ' + r.case.ctx : '') + (r.case.repeat ? ' (' + r.case.repeat + ')' : '');
        tr.appendChild(first);
        for (const w of cmpRun.ways) { const td = document.createElement('td'); td.textContent = cmpCell(r.by[w.id]); if (r.by[w.id] && !r.by[w.id].tr) td.className = 'cmp-fail'; tr.appendChild(td); }
        rows.push(tr);
    }
    table.replaceChildren(...rows);
    table.hidden = cmpRun.results.length === 0;
    box.querySelector('.cmp-summary').textContent = cmpRun.results.length ? cmpRun.ways.map(cmpSummary).join('\n') : '';
    box.querySelector('.cmp-copy').hidden = cmpRun.running || cmpRun.results.length === 0;
    box.querySelector('.cmp-start').hidden = cmpRun.running;
    box.querySelector('.cmp-stop').hidden = !cmpRun.running;
}
async function cmpStart(box) {
    if (cmpRun.running) return;
    const controller = new AbortController();
    Object.assign(cmpRun, { running: true, controller, results: [], probe: '' });
    box.querySelector('.cmp-text').hidden = true;
    cmpRender(box, t('cmpProbe'));
    try {
        const probe = typeof ensureSharedAiProviders === 'function' ? ensureSharedAiProviders() : null;
        if (probe) await probe;
        if (!aiEffectiveKey('crusoe')) { cmpRun.probe = t('cmpNoCrusoe'); return; }
        const first = await cmpAsk({ kind: 'word', text: 'Bonjour', ctx: 'Bonjour, Marie !', src: 'fr' }, { provider: 'crusoe', effort: 'low' }, controller.signal);
        if (!first.tr) { cmpRun.probe = cmpFmt(t('cmpProbeFail'), { why: first.error }); return; }
        cmpRun.probe = cmpFmt(t('cmpProbeOk'), { tr: first.tr, ms: first.ms });
        cmpRun.ways = cmpWays(); cmpRun.plan = cmpPlan();
        const total = cmpRun.plan.length * cmpRun.ways.length;
        for (const c of cmpRun.plan) {
            if (controller.signal.aborted) break;
            const answers = await Promise.all(cmpRun.ways.map(w => cmpAsk(c, w, controller.signal)));
            if (controller.signal.aborted) break;
            const by = {};
            cmpRun.ways.forEach((w, i) => { by[w.id] = answers[i]; });
            cmpRun.results.push({ case: c, by });
            cmpRender(box, cmpRun.probe + '\n' + cmpFmt(t('cmpProgress'), { done: cmpRun.results.length * cmpRun.ways.length, total }));
        }
    } finally {
        const total = cmpRun.plan.length * cmpRun.ways.length, done = cmpRun.results.length * cmpRun.ways.length;
        cmpRun.running = false;
        const end = !cmpRun.results.length ? '' : '\n' + (done < total ? cmpFmt(t('cmpStopped'), { done, total }) : cmpFmt(t('cmpDone'), { total }));
        cmpRender(box, cmpRun.probe + end);
    }
}
async function cmpCopy(box) {
    const text = cmpReport(), area = box.querySelector('.cmp-text');
    area.value = text;
    try { await navigator.clipboard.writeText(text); box.querySelector('.cmp-status').textContent = t('cmpCopied'); area.hidden = true; }
    catch (e) { box.querySelector('.cmp-status').textContent = t('cmpCopyManual'); area.hidden = false; area.select(); }
}
// Called by js/developer.js once the server has said this device is the owner.
function cmpShow(dialog) {
    const box = dialog.querySelector('.dev-compare');
    if (!box) return;
    if (!box.firstChild) {
        box.innerHTML = '<p class="cmp-title"></p><p class="cmp-hint"></p><div class="cmp-buttons"><button type="button" class="btn-primary cmp-start"></button>'
            + '<button type="button" class="cmp-stop" hidden></button><button type="button" class="cmp-copy" hidden></button></div>'
            + '<p class="cmp-status"></p><p class="cmp-summary"></p><div class="cmp-scroll"><table class="cmp-table" hidden></table></div>'
            + '<textarea class="cmp-text" readonly hidden></textarea>';
        box.querySelector('.cmp-start').addEventListener('click', () => cmpStart(box));
        box.querySelector('.cmp-stop').addEventListener('click', () => { if (cmpRun.controller) cmpRun.controller.abort(); });
        box.querySelector('.cmp-copy').addEventListener('click', () => cmpCopy(box));
    }
    box.querySelector('.cmp-title').textContent = t('cmpTitle');
    box.querySelector('.cmp-hint').textContent = t('cmpHint');
    box.querySelector('.cmp-start').textContent = t('cmpStart');
    box.querySelector('.cmp-stop').textContent = t('cmpStop');
    box.querySelector('.cmp-copy').textContent = t('cmpCopy');
    cmpRender(box, null);
    box.hidden = false;
}
