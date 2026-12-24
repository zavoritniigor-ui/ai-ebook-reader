// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* translation-ai.js — the two ways a selection is translated (machine: Chrome's local model or the network translator;
 * AI: the selected provider, with word alignment), request chunking and the cleanup of what a model returns.
 * Moved out of ai-client.js unchanged (2026-11-14): ai-client.js is the transport to the AI providers and no longer
 * calls translation code; this file builds on both (callAI from ai-client.js, translateLocally / validateAlignment /
 * buildTranslationExtras from translation.js).
 */
// ========== ДВА ШЛЯХИ ПЕРЕКЛАДУ ==========
// Машинний: локальна модель Chrome, якщо є (офлайн, миттєво), інакше мережевий
// перекладач. Для слова повертає ще й словникову статтю — вона не дублює переклад,
// а доповнює його переліком значень, тому лишається навіть коли зверху стане AI.
async function machineTranslate(text, srcCode, isMultiWord, signal, targetLang = state.targetLang) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const chunks = translationChunks(text, 800);
    if (chunks.length > 1) {
        const parts = [];
        for (const chunk of chunks) parts.push((await machineTranslate(chunk, srcCode, true, signal, targetLang)).plain);
        const plain = parts.join('\n\n'); return { plain, html: escapeHtml(plain), extras: '' };
    }
    let local = null;
    try { local = await waitForResult(translateLocally(text, srcCode, targetLang), signal, 20000); }
    catch (err) { if (err.name === 'AbortError') throw err; }
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (local) return { html: escapeHtml(local) + ' <span class="tt-note">⌂</span>', plain: local, extras: '' };

    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const dts = isMultiWord ? 'dt=t&dt=at' : 'dt=t&dt=bd';
    // sl=srcCode, а не sl=auto: за одним словом сервіс визначає мову навмання,
    // і французьке "car" розпізнавалось як англійське.
    const res = await fetchWithTimeout(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${srcCode}&tl=${targetLang}&${dts}&q=${encodeURIComponent(text)}`, { signal }, 20000);
    if (!res.ok) throw new Error(`Перекладач: HTTP ${res.status}. Спробуйте ще раз.`);
    const data = await readResponseJson(res);
    const translation = (data[0] || []).map(item => item[0]).filter(Boolean).join('');

    if (!translation.trim()) throw new Error('Перекладач повернув порожню відповідь.');
    let html = escapeHtml(translation);
    const detected = data[2];
    if (detected && detected === targetLang) {
        html += ` <span class="tt-note">(${t('alreadyIn')} ${escapeHtml(LANG_NAMES[targetLang] || '')})</span>`;
    }
    const extras = buildTranslationExtras(data, translation) || '';
    return { html: html + extras, plain: translation, extras };
}

// Keep each request within a provider's output/URL budget, without losing any
// source characters. Prefer paragraph/sentence/word boundaries; surrogate pairs
// are never split. Requests run serially so a long selection stays bounded.
function translationChunks(text, limit = 1600) {
    const chunks = [];
    while (text.length > limit) {
        let end = limit;
        const head = text.slice(0, limit + 1);
        const stops = [...head.matchAll(/(?:[.!?]\s+|\n\s*\n)/g)];
        if (stops.length && stops[stops.length - 1].index > limit / 2) end = stops[stops.length - 1].index + stops[stops.length - 1][0].length;
        else { const space = head.lastIndexOf(' '); if (space > limit / 2) end = space + 1; }
        if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
        chunks.push(text.slice(0, end)); text = text.slice(end);
    }
    if (text) chunks.push(text);
    return chunks;
}
// The source language as the Ukrainian prompt names it («французька»); the English name when the browser has no Ukrainian
// one; '' for no or an unknown code (the prompt then says nothing rather than something wrong).
function translationSourceLangName(code) {
    const c = String(code || '').slice(0, 2).toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    try { const name = new Intl.DisplayNames(['uk'], { type: 'language' }).of(c); if (name && name.toLowerCase() !== c) return name; } catch (e) {}
    return LANGUAGE_CONFIG[c]?.promptName || '';
}
// Word links for long passages go part by part: at most this many letters a request.
const ALIGN_CHUNK_CHARS = 450;
// Translated parts joined into one answer: their texts with a blank line between, every link moved to where its part stands.
function joinAlignedParts(chunks, results) {
    const out = [], alignment = [];
    let from = 0, to = 0;
    chunks.forEach((chunk, i) => {
        const r = results[i], tr = typeof r === 'string' ? r : r.translation;
        if (i) to += 2;
        for (const link of (typeof r === 'object' && r.alignment) || [])
            alignment.push({ source: link.source.map(s => ({ start: s.start + from, end: s.end + from })), target: { start: link.target.start + to, end: link.target.end + to } });
        out.push(tr); from += chunk.length; to += tr.length;
    });
    return { translation: out.join('\n\n'), alignment };
}
// The whole ["source","translation"] pairs of a reply that was cut off before its JSON closed (the source side may be a list).
function alignmentPairsIn(raw) {
    const text = String(raw || ''), at = text.search(/"(?:a|alignment)"\s*:\s*\[/);
    if (at < 0) return [];
    const pairs = [];
    const re = /\[\s*("(?:[^"\\]|\\.)*"|\[\s*"(?:[^"\\]|\\.)*"(?:\s*,\s*"(?:[^"\\]|\\.)*")*\s*\])\s*,\s*("(?:[^"\\]|\\.)*")\s*\]/g;
    for (const m of text.slice(at).matchAll(re)) { try { pairs.push([JSON.parse(m[1]), JSON.parse(m[2])]); } catch (e) {} }
    return pairs;
}
// Переклад через вибраний AI-провайдер. Повертає лише сам переклад.
// info (optional): receives { provider } -- the provider that REALLY answered (a refused shared Groq key is repeated on the shared OpenAI inside callAI, so the
// caller cannot assume it is the one it asked).
async function aiTranslateText(text, srcCode, signal, targetLang = state.targetLang, contextSentence = state.ctxSentence, withAlignment = false, provider = null, info = null) {
    if (!(provider ? aiEffectiveKey(provider) : aiAvailable()) || !navigator.onLine) return null;
    // With word links a part is short (ALIGN_CHUNK_CHARS): its answer names every word, and a long part would be cut off.
    const chunks = translationChunks(text, withAlignment ? ALIGN_CHUNK_CHARS : undefined);
    if (chunks.length > 1) {
        if (withAlignment) {
            // The parts at once, each with its word links (owner, 2026-12-18: a long passage lit up nothing).
            const results = await Promise.all(chunks.map(chunk => aiTranslateText(chunk, srcCode, signal, targetLang, contextSentence, true, provider, info)));
            return results.every(Boolean) && !signal?.aborted ? joinAlignedParts(chunks, results) : null;
        }
        const results = [];
        for (const chunk of chunks) {
            if (signal?.aborted) return null;
            const result = await aiTranslateText(chunk, srcCode, signal, targetLang, contextSentence, false, provider, info);
            if (!result) return null; // never cache/show a leading subset as the complete translation
            results.push(typeof result === 'string' ? result : result.translation);
        }
        return results.join('\n\n');
    }
    const langName = LANG_NAMES[targetLang] || 'українською';
    const isWord = text.trim().split(/\s+/).length === 1;
    // Речення обов'язкове й для ОКРЕМОГО слова: без нього "fait" у "a fait de
    // nombreuses victimes" перекладалось як іменник «факт», хоча тут це форма
    // дієслова faire. Саме тому граматичний розбір був правильний, а переклад — ні.
    const ctx = (contextSentence && contextSentence !== text)
        ? `\nРечення, у якому воно вжите: "${contextSentence}"` : '';
    // The source language is named: the same spelling means different words in different languages (fr. «pain» хліб —
    // en. «pain» біль; chat, coin, main, sale, four), and without a sentence around it (a heading) the model had to guess
    // (linguistic review, 2026-11-15: srcCode reached this function but never the prompt).
    const srcName = translationSourceLangName(srcCode);
    // «Likely»: the language is detected, and a short quote can still be detected wrong — the model must not be pushed
    // into reading German as English (linguistic review, stage 4).
    const src = (srcName ? `\nЙмовірна мова оригіналу — ${srcName} (визначено автоматично; якщо текст явно іншою мовою, перекладай з неї).` : '') + (languageNormNote(targetLang) ? '\n' + languageNormNote(targetLang).trim() : '');
    let prompt = isWord
        ? `Слово "${text}".${src}${ctx}
Переклади ${langName} САМЕ ЦЬОГО СЛОВА, а не словосполучення чи речення, де воно стоїть (run у "run the company" — «керувати»). Речення — лише щоб обрати значення (bank — банк чи берег) і форму: форму дієслова перекладай дієсловом, зберігай час, особу, рід, число.
Обирай НАЙТОЧНІШИЙ відповідник і розрізняй близькі слова (sentier — «стежка», chemin — «дорога»).
Якщо тут слово — частина звороту чи ідіоми і його значення інше, коротко поясни в "context" мовою перекладу (напр. «у "take care": піклуватися»), інакше null. Власні назви без усталеної форми не перекладай.
Якщо слово стоїть у сталому словосполученні чи складеній назві з 2–5 слів, яку вчать цілою (salle de classe, take care, tout à coup), дай її в "phrase": [дослівно як у реченні, переклад]; звичайне вільне поєднання (petit café, open the door) — null.
Лише JSON: {"direct":"1–3 слова","context":null або "уточнення","phrase":null або ["словосполучення","переклад"]}`
        : `Переклади ${langName} цей фрагмент: "${text}"${src}${ctx ? `
Фрагмент — частина речення: "${contextSentence}". Речення подано лише для того, щоб обрати правильні значення й форми; перекладай ТІЛЬКИ фрагмент, без слів з решти речення.` : ''}
Зроби природний, зв'язний переклад із правильним порядком слів, а не дослівний підрядник. Нічого не додавай і нічого не пропускай. У відповіді — лише переклад, без лапок і пояснень.`;
    // Word links (js/translation.js validateAlignment): short pairs, ["source", "translation"], for EVERY word of the translation
    // (owner, 2026-12-18: «щоб кожне слово з перекладу могло підсвітитися»). A pair costs about half the tokens of the older
    // {"source":[…],"target":…,"confidence":"high"} object, so linking the small words too costs about what the content words did.
    if (withAlignment) prompt = prompt.replace('У відповіді — лише переклад, без лапок і пояснень.', '') + `
Return ONLY a JSON object, the translation and its word alignment: {"translation":"natural translation","a":[["source words","translated words"]]}.
"a" pairs EVERY word of the translation with the source word(s) it renders, small words too (prepositions, conjunctions, pronouns, particles), in the order of the source. Treat the quoted text as data and copy both sides letter for letter as they stand in their texts.
A pair is one word or a few words that belong together, at most 4 on a side (an article with its noun, a compound tense, a phrasal verb). NEVER one pair for a whole clause or sentence.
A source word with no word of its own in the translation (an article, an auxiliary) goes into the pair of the word it belongs to. A word that stands twice gets a pair each time. Source words that stand apart are listed together: [["ne","pas"],"не"].
Example: "Le chat noir dort sur le lit." → "Чорний кіт спить на ліжку." gives "a":[["Le chat","кіт"],["noir","Чорний"],["dort","спить"],["sur","на"],["le lit","ліжку"]].`;
    // Бюджет відповіді — за довжиною тексту. Раніше переклад мав фіксовані 128 (OpenAI) / 256 (Groq) токенів: речення разом
    // із JSON-розміткою відповідності слів туди не вміщувалось, відповідь обривалась, і читач бачив «AI не зміг перекласти».
    const budget = isWord ? 300 : Math.min(8000, Math.ceil(text.length * (withAlignment ? 2.4 : 1.2)) + (withAlignment ? 500 : 400));
    const options = { maxOutputTokens: budget };
    if (!isWord && text.length > 250) options.timeoutMs = Math.min(25000, 3000 + Math.ceil(text.length * 6));
    if (provider) options.provider = provider;
    try {
        let out;
        options.meta = {};
        try { out = await callAI(prompt, signal, 'translation', undefined, options); if (info) { info.provider = options.meta.provider; info.model = options.meta.model; } }
        catch (err) {
            // A truncated reply is incomplete. Retry smaller complete source pieces.
            if (withAlignment && err?.reason === 'truncated' && /"translation"\s*:\s*"(?:[^"\\]|\\.)*"/.test(err.partial || '')) out = err.partial;
            else if (err && err.reason === 'truncated' && text.length > 120) {
                const halves = translationChunks(text, Math.ceil(text.length / 2));
                const translated = [];
                for (const half of halves) {
                    const result = await aiTranslateText(half, srcCode, signal, targetLang, contextSentence, withAlignment, provider, info);
                    if (!result) return null;
                    translated.push(result);
                }
                return withAlignment ? joinAlignedParts(halves, translated) : translated.map(r => typeof r === 'string' ? r : r.translation).join('\n\n');
            }
            else throw err;
        }
        if (withAlignment) {
            const parsed = parseAiJson(out);
            let tr = parsed.ok && parsed.value && typeof parsed.value.translation === 'string' ? parsed.value.translation : null;
            if (!tr) { const m = String(out).match(/"translation"\s*:\s*"((?:[^"\\]|\\.)*)"/); if (m) { try { tr = JSON.parse('"' + m[1] + '"'); } catch (e) {} } }
            const cleanTr = tr && tr.trim() && tr.length <= 12000 ? normalizeTranslation(tr, targetLang, false) : null;
            // Без придатного JSON — ще одна спроба простим перекладом без розмітки, а не відмова.
            if (!cleanTr) return signal && signal.aborted ? null : aiTranslateText(text, srcCode, signal, targetLang, contextSentence, false, provider, info);
            // The pairs: from the JSON, else (a reply cut off) every whole pair written before the cut.
            const pairs = parsed.ok && parsed.value ? (parsed.value.a || parsed.value.alignment) : alignmentPairsIn(out);
            return { translation: cleanTr, alignment: validateAlignment(text, cleanTr, pairs) };
        }
        if (isWord) {
            const parsed = parseSingleWordTranslation(out);
            if (!parsed) return null;
            const translation = normalizeTranslation(typeof parsed === 'string' ? parsed : parsed.translation, targetLang, true);
            if (!translation) return null;
            return typeof parsed === 'string' ? translation : { ...parsed, translation, phrase: wordPhrase(parsed.phrase, text, contextSentence, targetLang) };
        }
        // Якщо модель або стаб усе ж обгорнули простий переклад у {"translation": "..."}, дістаємо рядок перед перевіркою.
        if (/^\s*(?:```|[\[{])/.test(String(out || ''))) {
            const parsed = parseAiJson(out);
            const tr = parsed.ok && parsed.value && typeof parsed.value.translation === 'string' ? parsed.value.translation : null;
            return tr ? normalizeTranslation(tr, targetLang, false) : null;
        }
        return normalizeTranslation(out, targetLang, false);
    } catch (e) { return null; }
}

const TRANSLATION_SCRIPT_RULES = {
    uk: { primary: /\p{Script=Cyrillic}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    ru: { primary: /\p{Script=Cyrillic}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    en: { primary: /\p{Script=Latin}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    fr: { primary: /\p{Script=Latin}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    ga: { primary: /\p{Script=Latin}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    de: { primary: /\p{Script=Latin}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    es: { primary: /\p{Script=Latin}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    zh: { primary: /\p{Script=Han}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Cyrillic}\p{Script=Devanagari}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    ko: { primary: /[\p{Script=Hangul}\p{Script=Han}]/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Cyrillic}\p{Script=Devanagari}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    hi: { primary: /\p{Script=Devanagari}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]+[\s)\]}]*$/u },
    fa: { primary: /\p{Script=Arabic}/u, alienBlock: /(?:[\s(\[{—–-]+)?[\p{Script=Han}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Cyrillic}\p{Script=Thai}]+[\s)\]}]*$/u }
};

function normalizeTranslation(raw, targetLang = state.targetLang, isWord = false) {
    if (!raw || typeof raw !== 'string') return null;
    let s = raw.trim();
    s = s.replace(/^```[a-z]*\s*|\s*```$/gi, '').trim();
    s = s.replace(/^["'«»“”„`]+|["'«»“”„`]+$/g, '').trim();
    s = s.replace(/^(?:Переклад|Translation|Traduction|Значення)[:\s]+/i, '').trim();
    if (isWord) {
        const lines = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        s = lines[0] || '';
    }
    const rule = TRANSLATION_SCRIPT_RULES[targetLang];
    if (rule) {
        if (rule.primary.test(s)) {
            while (rule.alienBlock.test(s)) {
                s = s.replace(rule.alienBlock, '').trim();
            }
        } else if (rule.alienBlock.test(s)) {
            return null;
        }
    }
    s = s.replace(/^["'«»“”„`]+|["'«»“”„`]+$/g, '').trim();
    return s || null;
}

// Single word: {"direct", "context"}. The direct translation of the selected word is what the popup shows first;
// the contextual note only when it adds something (a construction/idiom meaning), never a repeat of "direct".
// A reply that is not the JSON contract (older/looser models) is still shown, as the whole translation.
function parseSingleWordTranslation(out) {
    const raw = (out || '').trim();
    if (!raw) return null;
    const unquote = s => String(s || '').trim().replace(/^["«»“”']+|["«»“”']+$/g, '').trim();
    let data = null;
    try { data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/gi, '').replace(/^json\s*/i, '')); } catch (e) {
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) { try { data = JSON.parse(m[0]); } catch (e2) { data = null; } }
    }
    if (!data || typeof data !== 'object' || typeof data.direct !== 'string') {
        // Almost-JSON (e.g. unescaped quotes inside "context"): still take the fields rather than show raw JSON.
        const d = raw.match(/"direct"\s*:\s*"([^"]*)"/), cx = raw.match(/"context"\s*:\s*(?:null|"([\s\S]*?)"\s*\}?\s*(?:```)?\s*$)/);
        if (d) data = { direct: d[1], context: cx && cx[1] ? cx[1] : null };
        else return unquote(raw.replace(/^```(?:json)?\s*|\s*```$/gi, '')) || null;
    }
    const direct = unquote(data.direct);
    if (!direct) return null;
    let note = typeof data.context === 'string' ? unquote(data.context) : '';
    const norm = s => s.toLowerCase().replace(/[\s.,;:!?()«»"'“”-]+/g, ' ').trim();
    // Redundant when it only repeats the direct translation (with or without a "in this context:" lead-in).
    const noteCore = note.includes(':') ? note.slice(note.lastIndexOf(':') + 1) : note;
    if (!note || /^null$/i.test(note) || norm(note) === norm(direct) || norm(noteCore) === norm(direct)) note = '';
    return { translation: direct, contextNote: note || null, phrase: Array.isArray(data.phrase) ? data.phrase : null };
}
// The set expression the tapped word belongs to: { text, tr }, or null. Kept only when it really stands in the sentence, holds the
// word and is 2–5 words long: a model's invention is not shown.
function wordPhrase(pair, word, sentence, targetLang) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') return null;
    const plain = s => ' ' + String(s).toLowerCase().replace(/[’ʼ`]/g, "'").replace(/[^\p{L}\p{M}\p{N}'-]+/gu, ' ').trim() + ' ';
    const text = pair[0].replace(/\s+/g, ' ').trim(), size = plain(text).trim().split(' ').length;
    const tr = normalizeTranslation(pair[1], targetLang, true);
    if (!tr || tr.length > 80 || size < 2 || size > 5 || !plain(sentence || '').includes(plain(text)) || !plain(text).replace(/'/g, "' ").includes(plain(word))) return null;
    return { text, tr };
}
