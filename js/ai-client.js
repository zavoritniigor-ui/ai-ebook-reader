// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* Shared AI client: one explicitly selected BYOK provider for text and images.
 * Existing features keep callAI/callAIVision and their task/epoch protections.
 * No retries through another provider. No credentials or raw errors are logged.
 * Task-specific OpenAI profiles optimize latency per workload.
 * Real streaming for Ask AI and Language Level via Server-Sent Events with incremental rendering.
 */
// OpenAI's FREE daily token pools (project «Ebok rider», the project of the site's key; reset 00:00 UTC): up to 250K tokens a day across the big models
// (gpt-5.4 …) and, counted SEPARATELY, 2.5M across the mini/nano ones; beyond that, and for any other model, OpenAI bills -- it does NOT refuse, so
// the app has to count itself (openaiModel). Measured 2026-10-18 on production, French → Ukrainian, the app's own prompts: gpt-5.4 translates words and
// sentences as well as gpt-5.6-luna (used before; billed, in neither pool) in the same ~0.9 s and keeps grammar notes in the menu language (luna wrote some
// in French and Russian); gpt-5.4-mini is faster (~0.7 s) but weaker (souvenir → «сувенір», car → «тому», wrong lemmas in grammar); gpt-5.4-nano worse
// still (pêche «рибальство» → «персик»). So: gpt-5.4 first, gpt-5.4-mini once the big pool is used up.
const OPENAI_MODEL = 'gpt-5.4';
const OPENAI_MINI_MODEL = 'gpt-5.4-mini';
// Centralized default: "low" for ordinary reader workloads.
const OPENAI_REASONING_EFFORT = 'low';
const GROQ_MODEL = 'openai/gpt-oss-120b';
const GEMINI_MODEL = 'gemini-3.6-flash';
// The owner's own Gemini key on the site (functions/api/ai.js GEMINI_API_KEY, owner only; owner 2026-12-18): taps on the fastest, cheapest
// Flash-Lite ($0.30 in / $2.50 out per million tokens, thinking «minimal» by default), whole pages on Gemini 4 Hydrogen ($1.50 / $7.50, out
// 2026-11-12, the Flash successor; the owner chose it on 2026-12-18) with thinking «low» (ai.google.dev, Gemini models and pricing pages, read
// 2026-12-18). One constant per use: changing a model is one line. An own Gemini key keeps GEMINI_MODEL for everything, as before.
const GEMINI_TAP_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_PAGE_MODEL = 'gemini-4-hydrogen';
// The owner's cheaper page choice (owner, 2026-12-19: GPT-5.4, Hydrogen or Flash for a whole page): Gemini 3.6 Flash, no thinking
// tokens -- measured 2026-12-19 on a literary page: no wrong meanings where Flash-Lite broke words and punctuation (js/page-translate.js).
const GEMINI_PAGE_FLASH_MODEL = 'gemini-3.6-flash';
const GROQ_VISION_MODEL = 'qwen/qwen3.8-27b';   // qwen3.6 was withdrawn by Groq (404): every photo check silently went to OpenAI
// The same gpt-oss-120b through OpenRouter (functions/api/ai.js: the site's OPENROUTER_API_KEY, Crusoe first, owner only; owner 2026-12-16):
// paid per token but cheap, and no daily cap like Groq's free plan. Text only (no picture model on that key).
const OPENROUTER_MODEL = 'openai/gpt-oss-120b';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
// And the same gpt-oss-120b straight from Crusoe (functions/api/ai.js: the site's CRUSOE_API_KEY, owner only; owner 2026-12-17 «Хочу напряму Crusoe»):
// Crusoe's own OpenAI-compatible endpoint, no OpenRouter in between. Text only. When its key is there it goes first; OpenRouter and Groq stay behind it.
const CRUSOE_MODEL = 'openai/gpt-oss-120b';
const CRUSOE_URL = 'https://api.inference.crusoecloud.com/v1/chat/completions';

// ---- OpenAI pool accounting ------------------------------------------------------------------------------------------------
// Tokens this device spent today (UTC) on each pool model, from the usage OpenAI reports with every reply (also a cut-off or refused-as-invalid one: it
// was paid for). Only THIS device's requests are seen (a tablet and a PC each count their own); the owner chose to switch at 100% of a pool.
const OPENAI_POOL_TOKENS = { [OPENAI_MODEL]: 250000, [OPENAI_MINI_MODEL]: 2500000 };
// The models that share each pool (help.openai.com «What models are included in this offer?», read 2026-12-19): the big pool's
// gpt-5.4 and gpt-6-luna, the mini pool's gpt-5.4-mini, gpt-5.6-luna and gpt-5.6-terra. A model outside both is not counted.
const OPENAI_POOL_OF = { 'gpt-5.4': OPENAI_MODEL, 'gpt-6-luna': OPENAI_MODEL,
    'gpt-5.4-mini': OPENAI_MINI_MODEL, 'gpt-5.6-luna': OPENAI_MINI_MODEL, 'gpt-5.6-terra': OPENAI_MINI_MODEL };
// Whole pages for everyone (owner, 2026-12-19: «для звичайних давай найшвидшу»): gpt-5.6-luna from the mini pool -- measured
// 2026-12-19 on two book pages: every sentence, twice as fast as gpt-5.4, meanings on a par (js/page-translate.js ptProviders).
const OPENAI_PAGE_MODEL = 'gpt-5.6-luna';
// Ask AI, the grammar breakdown and the grammar rules (owner, 2026-12-19: «постав GPT Sol або Terra … як для мене, так і для остальних»):
// gpt-5.6-terra for everyone, the owner too (Crusoe / Groq no longer answer these). Terra counts in the free mini pool
// (OPENAI_POOL_OF) and costs $2 in / $12 out per million past it, less than gpt-5.4 ($2.5 / $15); gpt-5.6-sol is in the big pool
// with gpt-5.4 and costs about twice Terra. While the mini pool has room on this device; then the usual model (openaiModel).
// A Terra request the API refuses (HTTP error) is asked once more on the usual model (callOpenAI).
const OPENAI_STUDY_MODEL = 'gpt-5.6-terra';
const AI_STUDY_TASKS = new Set(['ask', 'grammar', 'grammar_analysis', 'grammar_paradigm', 'grammar_lookup', 'sentence_structure', 'structure_deep',
    'rules_search', 'rules_explain']);
const OPENAI_POOL_SHARE = 1;   // owner's choice 2026-10-18: switch only when the whole pool is spent
const OPENAI_POOL_STORAGE = 'reader_openai_pool_usage';
function openaiPoolUsage() {
    const day = new Date().toISOString().slice(0, 10);
    let u = null;
    try { u = JSON.parse(readStored(OPENAI_POOL_STORAGE) || 'null'); } catch (e) { u = null; }
    if (!u || u.day !== day || typeof u.used !== 'object' || !u.used) u = { day, used: {} };
    return u;
}
function openaiNoteUsage(model, usage) {
    const tokens = usage ? Number(usage.total_tokens) || (Number(usage.input_tokens) || 0) + (Number(usage.output_tokens) || 0) : 0;
    const pool = OPENAI_POOL_OF[model];
    if (!pool || !(tokens > 0)) return;
    const u = openaiPoolUsage();
    u.used[pool] = (Number(u.used[pool]) || 0) + tokens;
    // Not writeStored: a full storage must not raise its alert on every AI reply; the count is a best effort.
    try { localStorage.setItem(OPENAI_POOL_STORAGE, JSON.stringify(u)); } catch (e) { /* not counted */ }
}
// The model an OpenAI request uses now: the big pool's gpt-5.4 while it has room, then the mini pool's gpt-5.4-mini (also once both are used up: it
// is then billed, and the cheaper of the two).
function openaiModel() {
    const used = openaiPoolUsage().used;
    return (Number(used[OPENAI_MODEL]) || 0) < OPENAI_POOL_TOKENS[OPENAI_MODEL] * OPENAI_POOL_SHARE ? OPENAI_MODEL : OPENAI_MINI_MODEL;
}
// A pool (OPENAI_MODEL or OPENAI_MINI_MODEL) still has free room on this device today.
function openaiPoolRoom(pool) { return (Number(openaiPoolUsage().used[pool]) || 0) < OPENAI_POOL_TOKENS[pool] * OPENAI_POOL_SHARE; }
// The model for an OpenAI request of task (no model asked for): Terra for the study tasks while the mini pool has room, else the usual one.
let openaiStudyRefused = false;   // Terra refused by the API this session (not offered to this key): the usual model
function openaiStudyModel(task) {
    return AI_STUDY_TASKS.has(task) && !openaiStudyRefused && openaiPoolRoom(OPENAI_MINI_MODEL) ? OPENAI_STUDY_MODEL : null;
}
function openaiPoolReport() {
    const u = openaiPoolUsage();
    return { day: u.day, model: openaiModel(), used: Object.assign({}, u.used), pools: Object.assign({}, OPENAI_POOL_TOKENS) };
}
window.readerOpenaiPools = openaiPoolReport;

// Task-specific OpenAI profiles: optimize reasoning effort, max_output_tokens, and streaming per workload
const OPENAI_TASK_PROFILES = {
    translation: { reasoning: 'none', max_output_tokens: 128, stream: false },
    grammar: { reasoning: 'none', max_output_tokens: 700, stream: false },
    ask: { reasoning: 'low', max_output_tokens: 1200, stream: true },
    // Redesigned Grammar panel (Verbs/Adjectives): one structured multi-item JSON
    // analysis, plus a small targeted per-lemma conjugation/agreement lookup.
    // The per-request budget is set by grammarProfile() (grammar-svo.js) from the size of the text; this is only the fallback.
    grammar_analysis: { reasoning: 'low', max_output_tokens: 3000, stream: false },
    grammar_paradigm: { reasoning: 'none', max_output_tokens: 250, stream: false },
    // Grammar lookup: a verb/adjective typed by the learner (usually in their own language) -> its lemma + one paradigm.
    grammar_lookup: { reasoning: 'none', max_output_tokens: 500, stream: false },
    // Grammar rules panel (js/grammar-rules.js): find a rule's occurrences in the visible page text; explain one by theory.
    rules_search: { reasoning: 'low', max_output_tokens: 3000, stream: false },
    rules_explain: { reasoning: 'low', max_output_tokens: 900, stream: false },
    // Sentence breakdown painted in the text (js/sentence-structure.js): parts of ONE sentence, then one part in depth.
    sentence_structure: { reasoning: 'none', max_output_tokens: 2800, stream: false },
    structure_deep: { reasoning: 'none', max_output_tokens: 900, stream: false },
    // Practice reading: per-word example sentences + connected paragraphs, each with its own
    // annotated targets — several minutes of material, so by far the largest structured reply.
    practice_reading: { reasoning: 'low', max_output_tokens: 8000, stream: false },
    // Proofreading of a generated Practice reading (js/practice-session.js reviewPracticeReading): only the sentences with a grammar error come back.
    practice_review: { reasoning: 'low', max_output_tokens: 3000, stream: false },
    // A few sentences of a page that fills the screen, every word in its sentence (js/page-translate.js): ~1K tokens out per chunk.
    page_translation: { reasoning: 'none', max_output_tokens: 6000, stream: false },
    language_level: { reasoning: 'low', max_output_tokens: 800, stream: true },
    vision: { reasoning: 'low', max_output_tokens: 1200, stream: false },
    default: { reasoning: 'low', max_output_tokens: 4096, stream: false }
};

// A long structured reply cannot fit the 45s default of fetchWithTimeout; per-task overrides (ms).
const AI_TASK_TIMEOUT_MS = { practice_reading: 150000, rules_search: 90000, page_translation: 90000 };
function aiTaskTimeout(task) { return AI_TASK_TIMEOUT_MS[task] || 45000; }

// ===== Typed provider errors and the development diagnostics =====================================================
// Every failure carries a machine-readable `reason` so the cause is knowable — the learner still sees ONE simple,
// localised, retryable message. reason: network | timeout | http | provider_error | envelope_invalid | empty_reply |
// truncated | blocked. A truncated reply keeps whatever text arrived in `partial` so a structured caller (Grammar,
// Practice) can recover the complete items before the cut instead of losing everything.
class AiRequestError extends Error {
    constructor(message, reason, details = {}) {
        super(message);
        this.name = 'AiRequestError';
        this.reason = reason;
        Object.assign(this, details);
    }
}
// Diagnostics never contain a prompt or a key. They are kept in memory only (a bounded ring), are always readable
// through readerAiDiagnostics(), and are shown next to an error only when the developer switch is on:
//   localStorage.reader_ai_debug = '1'   or   ?aiDebug=1 in the URL.
const AI_DIAG_MAX = 40;
const aiDiagnostics = [];
function aiDebugEnabled() {
    try { return readStored('reader_ai_debug') === '1' || /(?:^|[?&])aiDebug=1(?:&|$)/.test(location.search); } catch (e) { return false; }
}
function redactAiText(value, max = 300) {
    let s = String(value == null ? '' : value);
    for (const k of [state.apiKey, state.groqKey, state.openaiKey]) if (k && String(k).length >= 8) s = s.split(String(k)).join('[key]');
    s = s.replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9]{16,})\b/g, '[key]');
    return s.length > max ? s.slice(0, max) + '…' : s;
}
function recordAiDiagnostic(entry) {
    const e = Object.assign({ at: new Date().toISOString() }, entry);
    delete e.prompt; delete e.key; delete e.apiKey;
    // Developer switch only: the FULL raw reply and the analysed text, so a failing response can be copied out and replayed as a
    // regression test (tests/live_responses/). Never the prompt, never a key.
    if (e.capture) {
        if (!aiDebugEnabled()) delete e.capture;
        else e.capture = { sourceLanguage: e.capture.sourceLanguage, mode: e.capture.mode, text: redactAiText(e.capture.text, 20000), raw: redactAiText(e.capture.raw, 60000) };
    }
    for (const k of ['rawHead', 'rawTail', 'providerMessage', 'message']) if (typeof e[k] === 'string') e[k] = redactAiText(e[k], 300);
    aiDiagnostics.push(e);
    if (aiDiagnostics.length > AI_DIAG_MAX) aiDiagnostics.shift();
    if (aiDebugEnabled()) { try { console.warn('[reader-ai]', e.task, e.outcome, e.reason || '', e.provider || '', e.model || ''); } catch (err) { /* console unavailable */ } }
    return e;
}
function readerAiDiagnostics() { return aiDiagnostics.map(e => Object.assign({}, e)); }
window.readerAiDiagnostics = readerAiDiagnostics;
// Which provider answered each request and how fast (success AND failure) -- the diagnostics report shows it, so «everything goes through
// OpenAI and is slow» can be checked on the learner's own device. Never a prompt, never a key.
const aiRequestLog = [];
function recordAiRequest(entry) {
    aiRequestLog.push(Object.assign({ at: new Date().toISOString() }, entry));
    if (aiRequestLog.length > AI_DIAG_MAX) aiRequestLog.shift();
}
function readerAiRequests() { return aiRequestLog.map(e => Object.assign({}, e)); }
window.readerAiRequests = readerAiRequests;
// Head/tail excerpts of a raw model reply for the diagnostics (bounded; redacted on record).
function aiRawExcerpts(raw) {
    const text = String(raw == null ? '' : raw);
    return { rawChars: text.length, rawHead: text.slice(0, 240), rawTail: text.length > 240 ? text.slice(-240) : '' };
}
function providerErrorText(body) {
    try { const j = JSON.parse(body); const m = j?.error?.message || j?.error?.status || j?.message; if (m) return String(m); } catch (e) { /* not JSON */ }
    return String(body || '').slice(0, 200);
}

// Development-only latency tracking (no keys or user text logged)
const latencyStats = new Map();
function trackLatency(task, firstTokenMs, totalMs) {
    if (!latencyStats.has(task)) latencyStats.set(task, []);
    latencyStats.get(task).push({ firstToken: firstTokenMs, total: totalMs, timestamp: Date.now() });
}
function getLatencyStats(task) {
    const samples = latencyStats.get(task) || [];
    if (!samples.length) return null;
    const firstTokens = samples.map(s => s.firstToken);
    const totals = samples.map(s => s.total);
    const avg = (arr) => arr.reduce((a,b) => a+b, 0) / arr.length;
    return {
        task, samples: samples.length,
        firstTokenMs: { avg: Math.round(avg(firstTokens)), min: Math.min(...firstTokens), max: Math.max(...firstTokens) },
        totalMs: { avg: Math.round(avg(totals)), min: Math.min(...totals), max: Math.max(...totals) }
    };
}
function getAllLatencyStats() {
    return Array.from(latencyStats.keys()).map(task => getLatencyStats(task)).filter(Boolean);
}

const AI_PROVIDERS = {
    openai: { name: 'OpenAI', key: 'openaiKey', storage: 'reader_openai_key', input: 'openai-key-input' },
    groq: { name: 'Groq', key: 'groqKey', storage: 'reader_groq_key', input: 'groq-key-input' },
    gemini: { name: 'Gemini', key: 'apiKey', storage: 'reader_gemini_key', input: 'api-key-input' }
};
// Providers used ONLY through the site's key (/api/ai): no own-key field in the key dialog (js/ui-tooltip.js walks AI_PROVIDERS).
const AI_SHARED_ONLY_PROVIDERS = { openrouter: { name: 'OpenRouter' }, crusoe: { name: 'Crusoe' } };
const isAiProvider = p => typeof p === 'string' && (Object.hasOwn(AI_PROVIDERS, p) || Object.hasOwn(AI_SHARED_ONLY_PROVIDERS, p));
const aiProviderName = p => (Object.hasOwn(AI_PROVIDERS, p) ? AI_PROVIDERS[p] : Object.hasOwn(AI_SHARED_ONLY_PROVIDERS, p) ? AI_SHARED_ONLY_PROVIDERS[p] : { name: 'AI' }).name;
// The fast first provider: gpt-oss-120b straight from Crusoe when the site gives this device that key (the owner), else through OpenRouter
// (also the owner's key), else Groq; null = none. Neither Crusoe nor OpenRouter has a picture model here, so a photo question keeps Groq's.
const AI_FAST_PROVIDERS = new Set(['crusoe', 'openrouter', 'groq']);
function aiFastProvider(task) {
    if (task !== 'vision') for (const p of ['crusoe', 'openrouter']) if (aiEffectiveKey(p)) return p;
    return aiEffectiveKey('groq') ? 'groq' : null;
}
const aiRequests = new Set();
function aiProviderKey(provider = state.activeAiProvider) {
    return Object.hasOwn(AI_PROVIDERS, provider) ? state[AI_PROVIDERS[provider].key] : '';
}
// ---- Shared key (functions/api/ai.js) --------------------------------------------------------------------------------
// For people without their own key: when the site has a shared key configured (Cloudflare Pages secret GROQ_API_KEY /
// OPENAI_API_KEY), the request goes to /api/ai and the SERVER adds the key -- it never reaches the browser. SHARED_AI_KEY is
// only a marker "via the server", not a key. An own key always wins; the key dialog shows only own keys (aiProviderKey).
const SHARED_AI_KEY = '\u0000shared';
const sharedAiProviders = { groq: false, openai: false, openrouter: false, crusoe: false, gemini: false };
// The site showed this device one of its owner-only keys (functions/api/ai.js OWNER_ONLY): it is the owner's. Kept apart from the
// flags above, which a refused key turns off for the session. Only a hint for the app's own menus: the server checks every request itself.
let sharedAiOwner = false;
function aiEffectiveKey(provider) {
    return aiProviderKey(provider) || (sharedAiProviders[provider] === true ? SHARED_AI_KEY : '');
}
function aiEndpoint(provider, key, url) { return key === SHARED_AI_KEY ? `/api/ai?provider=${provider}` : url; }
// Through the site (functions/api/ai.js) a request also says what it is for, so the usage meter (functions/_meter.js) counts it in the
// right allowance: X-AI-Task (a tap's translation, a page, anything else) and, for a page, X-AI-Page -- a short number made from the
// page's own key (aiMeterId), so the parts of one page count once. Never sent to a provider with an own key.
function aiAuthHeaders(provider, key, task, options) {
    if (key === SHARED_AI_KEY) {
        const h = { 'X-AI-Task': /^[a-z_]{1,32}$/.test(task || '') ? task : 'default' };
        if (options && /^[0-9a-f]{16}$/.test(options.meterPage || '')) h['X-AI-Page'] = options.meterPage;
        return h;
    }
    return provider === 'gemini' ? { 'x-goog-api-key': key } : { Authorization: `Bearer ${key}` };
}
// A short fixed number for any text (two 32-bit FNV-1a hashes): the same page always gives the same number, and the page's key itself
// (the book's fingerprint, the page) never leaves the device.
function aiMeterId(text) {
    let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
    for (const ch of String(text)) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x01000193) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
    return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
// ---- The site's usage meter (functions/_meter.js, functions/api/meter.js) ---------------------------------------------------
// Only when the site has its D1 database: a visitor's free allowance (word taps and other AI requests a day, whole pages once) and the
// owner's spend. Without it /api/meter answers {metered:false} and nothing here shows.
Object.assign(I18N, {
    aiMeterTaps: { uk: 'Безкоштовні переклади на сьогодні закінчилися. Нові будуть о {time}.', en: 'Free translations for today are used up. New ones come at {time}.',
        fr: 'Les traductions gratuites du jour sont épuisées. Les nouvelles arrivent à {time}.', ru: 'Бесплатные переводы на сегодня закончились. Новые будут в {time}.',
        es: 'Las traducciones gratuitas de hoy se han agotado. Las nuevas llegan a las {time}.', ar: 'نفدت الترجمات المجانية لليوم. تأتي ترجمات جديدة عند {time}.' },
    aiMeterPages: { uk: 'Безкоштовні переклади цілих сторінок закінчилися. Слова й речення перекладаються далі.', en: 'Free whole-page translations are used up. Words and sentences still translate.',
        fr: 'Les traductions gratuites de pages entières sont épuisées. Les mots et les phrases se traduisent toujours.', ru: 'Бесплатные переводы целых страниц закончились. Слова и предложения переводятся дальше.',
        es: 'Las traducciones gratuitas de páginas completas se han agotado. Las palabras y frases se siguen traduciendo.', ar: 'نفدت ترجمات الصفحات الكاملة المجانية. ما زالت الكلمات والجمل تُترجم.' },
    aiMeterOther: { uk: 'Безкоштовні AI-запити на сьогодні закінчилися. Нові будуть о {time}.', en: 'Free AI requests for today are used up. New ones come at {time}.',
        fr: "Les requêtes IA gratuites du jour sont épuisées. Les nouvelles arrivent à {time}.", ru: 'Бесплатные AI-запросы на сегодня закончились. Новые будут в {time}.',
        es: 'Las solicitudes de IA gratuitas de hoy se han agotado. Las nuevas llegan a las {time}.', ar: 'نفدت طلبات الذكاء الاصطناعي المجانية لليوم. تأتي طلبات جديدة عند {time}.' },
    aiMeterPaused: { uk: 'Безкоштовний AI на сьогодні вичерпано. Знову буде о {time}.', en: 'Free AI is used up for today. It is back at {time}.',
        fr: "L'IA gratuite est épuisée pour aujourd'hui. Elle revient à {time}.", ru: 'Бесплатный AI на сегодня исчерпан. Снова будет в {time}.',
        es: 'La IA gratuita se ha agotado por hoy. Vuelve a las {time}.', ar: 'نفد الذكاء الاصطناعي المجاني لهذا اليوم. يعود عند {time}.' },
    aiMeterOwnKey: { uk: 'Або додайте свій ключ AI у меню «AI та офлайн-переклад».', en: 'Or add your own AI key under «AI and offline translation» in the menu.',
        fr: "Ou ajoutez votre propre clé IA dans le menu « IA et traduction hors ligne ».", ru: 'Или добавьте свой ключ AI в меню «AI и офлайн-перевод».',
        es: 'O añade tu propia clave de IA en el menú «IA y traducción sin conexión».', ar: 'أو أضف مفتاح الذكاء الاصطناعي الخاص بك من القائمة.' },
    aiMeterLeft: { uk: 'Безкоштовно сьогодні: {taps} з {tapsMax} перекладів слів, {other} з {otherMax} інших AI-запитів. Цілих сторінок: {pages} з {pagesMax}.',
        en: 'Free today: {taps} of {tapsMax} word translations, {other} of {otherMax} other AI requests. Whole pages: {pages} of {pagesMax}.',
        fr: "Gratuit aujourd'hui : {taps} sur {tapsMax} traductions de mots, {other} sur {otherMax} autres requêtes IA. Pages entières : {pages} sur {pagesMax}.",
        ru: 'Бесплатно сегодня: {taps} из {tapsMax} переводов слов, {other} из {otherMax} других AI-запросов. Целых страниц: {pages} из {pagesMax}.',
        es: 'Gratis hoy: {taps} de {tapsMax} traducciones de palabras, {other} de {otherMax} otras solicitudes de IA. Páginas completas: {pages} de {pagesMax}.',
        ar: 'مجانًا اليوم: {taps} من {tapsMax} ترجمات كلمات، و{other} من {otherMax} طلبات أخرى. الصفحات الكاملة: {pages} من {pagesMax}.' }
});
// The next 00:00 UTC (when the daily allowance comes back) in the learner's own clock.
function aiMeterResetTime() {
    const now = new Date(), next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    try { return next.toLocaleTimeString(state.uiLang || 'uk', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return '00:00 UTC'; }
}
function aiMeterLimitError(provider, reason) {
    const key = reason === 'taps' ? 'aiMeterTaps' : reason === 'pages' ? 'aiMeterPages' : reason === 'other' ? 'aiMeterOther' : 'aiMeterPaused';
    const text = t(key).replace('{time}', aiMeterResetTime()) + (aiProviderKey(provider) ? '' : ' ' + t('aiMeterOwnKey'));
    return new AiRequestError(text, 'limit', { status: 402, meterReason: /^[a-z_]{1,20}$/.test(reason || '') ? reason : 'limit' });
}
// The line in the key dialog (js/ui-tooltip.js updateSiteKeyBox): what this device has left today. Hidden for the owner (no limits) and
// when the site has no meter.
async function aiMeterShowLeft(el) {
    if (!el) return;
    let data = null;
    try { const res = await fetch('/api/meter', { cache: 'no-store' }); if (res.ok) data = await res.json(); } catch (e) { data = null; }
    const s = data && data.metered && !data.owner && data.status;
    if (!s) { el.hidden = true; return; }
    const left = x => Math.max(0, (Number(x.limit) || 0) - (Number(x.used) || 0));
    el.textContent = s.paused || !s.free ? t('aiMeterPaused').replace('{time}', aiMeterResetTime())
        : t('aiMeterLeft').replace('{taps}', left(s.taps)).replace('{tapsMax}', s.taps.limit).replace('{other}', left(s.other))
            .replace('{otherMax}', s.other.limit).replace('{pages}', left(s.pages)).replace('{pagesMax}', s.pages.limit);
    el.hidden = false;
}
let sharedAiProbeAnswered = false, sharedAiProbeAt = 0, sharedAiProbePromise = null, sharedAiProbeWaited = false;
async function loadSharedAiProviders() {
    sharedAiProbeAt = Date.now();
    try {
        const res = await fetch('/api/ai', { cache: 'no-store' });
        sharedAiProbeAnswered = true;      // the site ANSWERED (even «no such function here»): asking again would not change it
        if (!res.ok) return;
        const data = await res.json();
        // format === false: the site's secret does not even look like that provider's key (e.g. an OpenAI key stored as
        // GROQ_API_KEY) -- every request would fail, so that shared provider is not used at all.
        const usable = p => !!data && data[p] === true && !(data.format && data.format[p] === false);
        sharedAiProviders.groq = usable('groq');
        sharedAiProviders.openai = usable('openai');
        sharedAiProviders.openrouter = usable('openrouter');
        sharedAiProviders.crusoe = usable('crusoe');
        sharedAiProviders.gemini = usable('gemini');
        // Only the owner's device is offered Crusoe or Gemini (functions/api/ai.js OWNER_ONLY); a site with just a shared Groq
        // says nothing about the owner, so it must not switch on the owner's own order (js/owner-translation.js).
        sharedAiOwner = ['crusoe', 'gemini'].some(p => !!data && data[p] === true);
    } catch (e) { /* offline / no server function (local test server): own keys only */ }
}
// The site's shared keys are learned once at start. When that probe could not reach the site (the app was opened offline, a flaky
// connection) the shared Groq stayed «unknown» for the whole session and every request went to the slower own OpenAI key. So it is
// repeated when the connection comes back and before a request -- at most every 20 s, never holding a request longer than 2.5 s.
// Returns a promise to wait for, or null when there is nothing to wait for (the usual case: callers must not yield for nothing).
function ensureSharedAiProviders(force = false) {
    if (sharedAiProbeAnswered || navigator.onLine === false) return null;
    if (!sharedAiProbePromise) {
        if (!force && sharedAiProbeAt && Date.now() - sharedAiProbeAt < 20000) return null;
        sharedAiProbeWaited = false;
        sharedAiProbePromise = loadSharedAiProviders().finally(() => { sharedAiProbePromise = null; });
    } else if (sharedAiProbeWaited) return null;   // one request was already held for this probe: a hung one must not hold more
    return Promise.race([sharedAiProbePromise, new Promise(resolve => setTimeout(() => { sharedAiProbeWaited = true; resolve(); }, 2500))]);
}
window.addEventListener('online', () => { ensureSharedAiProviders(true); });
function sharedAiProvider(preferred) {
    return [preferred, 'openai', 'groq'].find(p => p && sharedAiProviders[p] === true) || null;
}
function aiAvailable() { return !!aiEffectiveKey(aiProviderForTask('default')); }
// A text request can be answered: by the cloud AI, or by the model installed on the device (js/device-llm.js) when there is none.
function aiCanAnswer() { return aiAvailable() || (typeof deviceLlmReady === 'function' && deviceLlmReady()); }
// ---- Task routing --------------------------------------------------------------------------------------------------
// With routing 'auto' (default) EVERY request goes to Groq first (answers in a second or two), IF a Groq key is stored or the
// site has a shared one -- whatever other keys the learner saved; OpenAI is only the backup: when Groq does not answer (network
// error, timeout, refusal, empty / cut-off reply) the same request is repeated once on OpenAI (requestAI). Waiting for OpenAI on
// every request was too slow.
// No usable Groq key at all: the request goes where it went before -- OpenAI for the deeper tasks below, else the ACTIVE provider.
// Routing 'off': the single active provider, no fallback.
const AI_ROUTE_OPENAI_TASKS = new Set(['grammar', 'grammar_analysis', 'grammar_paradigm', 'grammar_lookup', 'practice_reading', 'practice_review', 'sentence_structure', 'structure_deep',
    'rules_search', 'rules_explain', 'language_level', 'ask']);
function aiProviderForTask(task) {
    const active = state.activeAiProvider;
    if (state.aiRouting === 'off') return aiProviderKey(active) ? active : sharedAiProvider(active) || active;
    // EVERY task starts on Groq whenever a Groq key can be used -- the learner's own OR the site's shared one. Own OpenAI / Gemini
    // keys do not take requests away from it: they are only the backup (aiBackupProvider). (A saved OpenAI key used to win here:
    // with no own Groq key every grammar / breakdown / Ask request went to OpenAI and was slow, although the site has a Groq key.)
    // gpt-oss-120b from Crusoe (directly, else through OpenRouter) takes Groq's place when the site offers it to this device (the owner's keys).
    // Ask AI, the grammar breakdown and the rules go to OpenAI (GPT-5.6 Terra, openaiStudyModel) whenever OpenAI can be used -- unless the
    // learner saved an own Groq key: that one is their own choice and keeps the first place.
    if (AI_STUDY_TASKS.has(task) && aiEffectiveKey('openai') && !aiProviderKey('groq')) return 'openai';
    const fast = aiFastProvider(task);
    if (fast) return fast;
    const wanted = AI_ROUTE_OPENAI_TASKS.has(task) ? 'openai' : null;
    const own = wanted && aiProviderKey(wanted) ? wanted : active;
    // No own key for it: the shared server key, Groq first; none -> the active one (asks for a key).
    return aiProviderKey(own) ? own : sharedAiProvider('groq') || own;
}
// Where a request goes when Groq (or OpenRouter in its place) did not answer: OpenAI (own or shared key), else the active provider; null = nowhere.
// OpenRouter already moves to another provider of the same model itself when Crusoe is down, so its own failure (no credit, outage) goes to OpenAI.
function aiBackupProvider(provider) {
    if (state.aiRouting === 'off' || !AI_FAST_PROVIDERS.has(provider)) return null;
    if (aiEffectiveKey('openai')) return 'openai';
    const active = state.activeAiProvider;
    return active !== 'groq' && aiEffectiveKey(active) ? active : null;
}
// Every provider to try, in order, after the first one failed. Crusoe directly: first the same gpt-oss-120b elsewhere -- OpenRouter, else Groq
// (not while Groq is known to refuse) -- and only then OpenAI. Groq / OpenRouter first: just the backup above.
function aiBackupProviders(provider) {
    const chain = [];
    if (state.aiRouting !== 'off' && provider === 'crusoe') {
        const same = ['openrouter', 'groq'].find(p => aiEffectiveKey(p) && !(p === 'groq' && groqCoolingDown()));
        if (same) chain.push(same);
    }
    const last = aiBackupProvider(provider);
    if (last && !chain.includes(last)) chain.push(last);
    return chain;
}
// Which providers translate a tapped fragment, in order: the first is asked, each next ONLY if the ones before gave no usable answer.
// The owner's own settings (js/owner-translation.js, «Мій переклад») register here: this file never names that one.
// { tapProviders(): string[]|null, openaiModel(task): string|null, openaiRefused(model) }
let aiOwnerTranslation = null;
function registerOwnerTranslation(hooks) { aiOwnerTranslation = hooks; }
function translationProviders() {
    // The owner's own order (js/owner-translation.js, «Мій переклад» in «Від розробника»): each next one only when the ones before failed.
    const own = aiOwnerTranslation ? aiOwnerTranslation.tapProviders() : null;
    if (own && own.length) return own;
    if (state.aiRouting === 'off') { const p = aiProviderForTask('translation'); return aiEffectiveKey(p) ? [p] : []; }
    const first = aiProviderForTask('translation');
    if (!aiEffectiveKey(first)) return [];
    return [first, ...aiBackupProviders(first)];
}
function missingAiKey(provider = state.activeAiProvider) {
    return t('aiAddKey').replace('{provider}', aiProviderName(provider));
}
function cancelAIRequests() {
    for (const controller of aiRequests) controller.abort();
    cancelAsyncTasks();
    state.lookupToken++;
    state.translationCache = {};
}
function aiHttpError(provider, status, providerMessage = '', rate = null) {
    const key = status === 401 || status === 403 ? 'aiAuthError' : status === 429 ? 'aiRateError' : 'aiRequestError';
    return new AiRequestError(t(key).replace('{provider}', aiProviderName(provider)), 'http', { status, providerMessage, rate });
}
// What a 429 says: WHICH limit was hit (RPM/RPD requests, TPM/TPD tokens per minute/day), its numbers and when to come back. Through the site's
// /api/ai it arrives ready as {rate:{...}}; with an own key it is the provider's own text ("... on tokens per minute (TPM): Limit 8000, Used 6905,
// Requested 1500. Please try again in 5.25s"). The `retry-after` header (seconds) wins when the browser may read it. Numbers only -- never the text.
function aiRateDetails(bodyText, retryAfterHeader) {
    let rate = {}, message = String(bodyText || '');
    try {
        const j = JSON.parse(message);
        if (j && typeof j.rate === 'object' && j.rate) {
            for (const k of ['limit', 'used', 'requested', 'retryAfterSec']) if (Number.isFinite(j.rate[k])) rate[k] = j.rate[k];
            if (/^(RPM|RPD|TPM|TPD)$/.test(j.rate.kind)) rate.kind = j.rate.kind;
            message = '';
        } else if (j && j.error && typeof j.error.message === 'string') message = j.error.message;
    } catch (e) { /* not JSON: the text itself */ }
    const limit = /\b(RPM|RPD|TPM|TPD)\)?:\s*Limit (\d+),\s*Used (\d+),\s*Requested (\d+)/.exec(message);
    // Four known fields set one by one (no Object.assign of anything derived from the parsed reply into `rate`).
    if (limit) { rate.kind = limit[1]; rate.limit = Number(limit[2]); rate.used = Number(limit[3]); rate.requested = Number(limit[4]); }
    const wait = /try again in ((?:\d+h)?(?:\d+m(?!s))?(?:\d+(?:\.\d+)?s)?(?:\d+(?:\.\d+)?ms)?)/i.exec(message);
    if (wait && wait[1]) rate.retryAfterSec = Math.round([...wait[1].matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)].reduce((sum, [, n, unit]) => sum + Number(n) * { h: 3600, m: 60, s: 1, ms: 0.001 }[unit], 0) * 100) / 100;
    const header = retryAfterHeader == null ? NaN : Number(retryAfterHeader);
    if (header >= 0 && header < 86400) rate.retryAfterSec = header;
    return Object.keys(rate).length ? rate : null;
}
// A refused HTTP reply → AiRequestError. The provider's own explanation (e.g. "max_output_tokens too small") is kept for the
// developer diagnostics only; a 429 also carries which limit was hit and when to come back.
async function aiResponseError(provider, res) {
    let providerMessage = '', rate = null;
    try {
        const text = await res.text();
        // The site's usage meter (functions/_meter.js): this device's free allowance is used up. Not a provider failure: no other
        // provider is tried and the shared key stays on; the learner sees what ran out and when it comes back.
        if (res.status === 402) {
            let j = null;
            try { j = JSON.parse(text); } catch (e) { /* not the meter's */ }
            if (j && j.error === 'limit') return aiMeterLimitError(provider, j.reason);
        }
        providerMessage = providerErrorText(text);
        if (res.status === 429) rate = aiRateDetails(text, res.headers.get('retry-after'));
    } catch (e) { /* body unreadable */ }
    return aiHttpError(provider, res.status, providerMessage, rate);
}
async function aiJsonRequest(provider, key, url, body, signal, timeoutMs, task, options) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, aiAuthHeaders(provider, key, task, options));
    url = aiEndpoint(provider, key, url);
    let res;
    try { res = await fetchWithTimeout(url, { method: 'POST', headers, body: JSON.stringify(body), signal }, timeoutMs); }
    catch (err) {
        if (signal.aborted || err.name === 'AbortError') throw new DOMException('Cancelled', 'AbortError');
        // Never relay error.message to the learner: a provider/browser may echo credentials.
        throw new AiRequestError(t('aiNetworkError'), err && err.reason === 'timeout' ? 'timeout' : 'network');
    }
    if (!res.ok) throw await aiResponseError(provider, res);
    try {
        const data = await res.json();
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
        return data;
    }
    catch (_) { throw new AiRequestError(t('aiInvalidResponse'), 'envelope_invalid'); }
}

// Streaming fetch with proper timeout and signal handling (for SSE responses).
// Does NOT buffer the body; returns raw Response for stream reading.
async function fetchStreamingWithTimeout(url, options = {}, timeoutMs = 30000) {
    const { method = 'POST', headers = {}, body, signal } = options;
    const controller = new AbortController();
    let timeoutId = null;

    const onAbort = () => { controller.abort(); if (timeoutId) clearTimeout(timeoutId); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const res = await fetch(url, { method, headers, body, signal: controller.signal });
        clearTimeout(timeoutId);
        return res;
    } catch (err) {
        clearTimeout(timeoutId);
        throw err;
    }
}

// Parse OpenAI Responses API SSE stream. Returns accumulated text and first-token time.
// Handles chunk boundaries correctly: keeps incomplete lines in buffer.
// Calls onDelta(delta, accumulated) for each text delta, allowing incremental UI updates.
// A stream can stall AFTER its headers arrived (a mobile connection that freezes mid-answer): the request-level
// timeout is already over by then, so every read gets its own idle limit -- otherwise the spinner never ends.
const AI_STREAM_IDLE_MS = 30000;
function readWithIdleTimeout(reader, idleMs) {
    let timer;
    const idle = new Promise((_, reject) => { timer = setTimeout(() => {
        // Reject BEFORE cancelling: cancel() settles the pending read as {done:true}, which would otherwise win the race
        // and turn a stalled answer into a "complete" one.
        reject(new AiRequestError(t('aiNetworkError'), 'timeout'));
        try { reader.cancel().catch(() => {}); } catch (e) {}
    }, idleMs); });
    return Promise.race([reader.read(), idle]).finally(() => clearTimeout(timer));
}
async function parseOpenAIStream(reader, signal, onDelta, idleMs = AI_STREAM_IDLE_MS) {
    const decoder = new TextDecoder();
    let buffer = '';
    let firstTokenTime = null;
    let result = '';
    let sawValidEvent = false;
    const startTime = performance.now();
    let finished = false, usage = null;
    // The stream's own end state: a cut-off ("incomplete", usually the token cap) or a failure is NOT a complete answer.
    const terminal = data => {
        if (data.response && data.response.usage && typeof data.response.usage === 'object') usage = data.response.usage;   // a cut-off reply was paid for too
        if (data.type === 'response.incomplete') {
            const why = data.response && data.response.incomplete_details && data.response.incomplete_details.reason;
            throw new AiRequestError(t('aiInvalidResponse'), why === 'content_filter' ? 'blocked' : 'truncated', { partial: result, providerMessage: why || 'incomplete', usage });
        }
        if (data.type === 'response.failed' || data.type === 'error') {
            const err = data.response && data.response.error || data.error || data;
            throw new AiRequestError(t('aiInvalidResponse'), 'provider_error', { providerMessage: providerErrorText(JSON.stringify({ error: err })) });
        }
        if (data.type === 'response.completed') finished = true;   // output_text.done ends one content part, not the reply
    };

    while (!finished) {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

        const { done, value } = await readWithIdleTimeout(reader, idleMs);
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // keep incomplete line for next iteration

        for (const line of lines) {
            if (!line.trim()) continue;
            if (!line.startsWith('data: ')) continue;

            let data;
            try { data = JSON.parse(line.slice(6)); } catch (_) { continue; }   // skip malformed JSON lines
            {
                sawValidEvent = true;  // Successfully parsed a valid SSE event

                // Handle text deltas (OpenAI Responses API format)
                if (data.type === 'response.output_text.delta') {
                    if (!firstTokenTime) firstTokenTime = performance.now() - startTime;
                    const text = data.delta;
                    if (typeof text === 'string') {
                        result += text;
                        if (onDelta) onDelta(text, result);
                    }
                }

                terminal(data);
                if (finished) break;
            }
        }
    }
    if (finished) { try { reader.cancel().catch(() => {}); } catch (e) {} }

    // Process any remaining buffer
    if (buffer.trim() && buffer.trim().startsWith('data: ')) {
        try {
            const data = JSON.parse(buffer.slice(6));
            sawValidEvent = true;
            if (data.type === 'response.output_text.delta' && typeof data.delta === 'string') {
                if (!firstTokenTime) firstTokenTime = performance.now() - startTime;
                result += data.delta;
                if (onDelta) onDelta(data.delta, result);
            }
            terminal(data);
        } catch (err) { if (err instanceof AiRequestError) throw err; }
    }

    // Validate that we received at least one valid SSE event
    if (!sawValidEvent) throw new Error('No valid SSE events received');

    // Return accumulated result (may be empty, which triggers aiEmptyResponse in requestAI)
    return { result, firstTokenTime, usage };
}

async function callOpenAI(prompt, dataUrl, key, signal, task = 'default', onDelta, options = {}) {
    const profile = OPENAI_TASK_PROFILES[task] || OPENAI_TASK_PROFILES.default;
    const input = dataUrl ? [{ role: 'user', content: [
        { type: 'input_text', text: prompt },
        { type: 'input_image', image_url: dataUrl }
    ] }] : prompt;

    const startTime = performance.now();
    let firstTokenTime = null;
    let result = '';
    // The owner's choice of GPT model for taps (js/owner-translation.js): GPT-5.2 if they picked it; refused once (not offered to this
    // key, a field it does not take), the tap is asked again on the usual model and 5.2 is not tried again this session.
    const ownerModel = !options.model && aiOwnerTranslation ? aiOwnerTranslation.openaiModel(task) : null;
    if (ownerModel) {
        try { return await callOpenAI(prompt, dataUrl, key, signal, task, onDelta, Object.assign({}, options, { model: ownerModel })); }
        catch (err) {
            if (!(err && err.reason === 'http' && (Number(err.status) === 400 || Number(err.status) === 404))) throw err;
            aiOwnerTranslation.openaiRefused(ownerModel);
        }
    }
    // Ask AI, the grammar breakdown and the rules: GPT-5.6 Terra (OPENAI_STUDY_MODEL). The model itself refused (not offered to this key:
    // 403 / 404, or the site's «bad model»), the same request is asked once more on the usual model and Terra is not tried again this
    // session. Any other failure (the key, the limit, an outage, a bad field) is the request's own and is not repeated.
    const studyModel = !options.model && !ownerModel ? openaiStudyModel(task) : null;
    if (studyModel) {
        try { return await callOpenAI(prompt, dataUrl, key, signal, task, onDelta, Object.assign({}, options, { model: studyModel })); }
        catch (err) {
            const status = Number(err && err.status);
            const refused = err && err.reason === 'http' && (status === 403 || status === 404 || (status === 400 && /bad model|model_not_found/i.test(String(err.providerMessage || ''))));
            if (!refused) throw err;
            openaiStudyRefused = true;
        }
    }
    const model = options.model || openaiModel();
    if (options.meta) options.meta.model = model;

    if (profile.stream) {
        // Real streaming for Ask AI and Language Level
        const body = {
            model, input, store: false, max_output_tokens: profile.max_output_tokens,
            reasoning: { effort: profile.reasoning }, stream: true
        };
        const headers = Object.assign({ 'Content-Type': 'application/json' }, aiAuthHeaders('openai', key, task, options));
        try {
            const res = await fetchStreamingWithTimeout(aiEndpoint('openai', key, 'https://api.openai.com/v1/responses'),
                { method: 'POST', headers, body: JSON.stringify(body), signal }, 30000);
            if (!res.ok) throw await aiResponseError('openai', res);

            const reader = res.body?.getReader();
            if (!reader) throw new Error(t('aiInvalidResponse'));

            let streamed;
            try { streamed = await parseOpenAIStream(reader, signal, onDelta); }
            catch (err) { if (err && err.usage) openaiNoteUsage(model, err.usage); throw err; }
            const { result: parsed, firstTokenTime: ftt, usage } = streamed;
            openaiNoteUsage(model, usage);
            result = parsed;
            firstTokenTime = ftt;
        } catch (err) {
            if (signal?.aborted || err.name === 'AbortError') throw new DOMException('Cancelled', 'AbortError');
            // Malformed SSE response (no valid events) or other parsing errors
            if (err.message && err.message.includes('No valid SSE')) throw new Error(t('aiInvalidResponse'));
            // Re-throw HTTP errors (401/429/etc) from aiHttpError. Convert network errors (TypeError) to generic message.
            if (err instanceof TypeError) throw new Error(t('aiNetworkError'));
            throw err; // Re-throw other errors as-is
        }
    } else {
        // Non-streaming response (translations, grammar, conjugation)
        const body = {
            model, input, store: false, max_output_tokens: options.maxOutputTokens || profile.max_output_tokens,
            reasoning: { effort: profile.reasoning }
        };
        // options.jsonSchema {name, schema}: the reply is guaranteed to be JSON of that shape (Structured Outputs).
        if (options.jsonSchema) body.text = { format: { type: 'json_schema', name: options.jsonSchema.name, strict: true, schema: options.jsonSchema.schema } };
        const data = await aiJsonRequest('openai', key, 'https://api.openai.com/v1/responses', body, signal, options.timeoutMs || aiTaskTimeout(task), task, options);
        openaiNoteUsage(model, data.usage);   // before any check below: a cut-off or an error reply was paid for too
        const meta = options.meta || {};
        meta.model = typeof data.model === 'string' ? data.model : model;
        meta.finish = data.status || null;
        if (data.usage && typeof data.usage === 'object') meta.usage = { in: data.usage.input_tokens, out: data.usage.output_tokens, reasoning: data.usage.output_tokens_details?.reasoning_tokens };
        // REST output may contain reasoning/tool items before assistant messages.
        result = (Array.isArray(data.output) ? data.output : [])
            .filter(item => item?.type === 'message' && item.role === 'assistant')
            .flatMap(item => Array.isArray(item.content) ? item.content : [])
            .filter(part => part?.type === 'output_text' && typeof part.text === 'string')
            .map(part => part.text).join('\n');
        const hasError = data.error && (typeof data.error !== 'object' || Object.keys(data.error).length);
        if (hasError) throw new AiRequestError(t('aiInvalidResponse'), 'provider_error', { providerMessage: providerErrorText(JSON.stringify({ error: data.error })), meta });
        if (data.status && data.status !== 'completed') {
            // "incomplete" is a TRUNCATED reply (usually max_output_tokens — and the budget also pays for reasoning), not an
            // invalid one. What arrived is kept so a structured caller can recover the complete items before the cut.
            const why = data.incomplete_details && data.incomplete_details.reason;
            meta.finishReason = why || null;
            if (data.status === 'incomplete') throw new AiRequestError(t('aiInvalidResponse'), why === 'content_filter' ? 'blocked' : 'truncated', { partial: result, providerMessage: why || 'incomplete', meta });
            throw new AiRequestError(t('aiInvalidResponse'), 'provider_error', { providerMessage: String(data.status), meta });
        }
        firstTokenTime = performance.now() - startTime;
    }

    const totalTime = performance.now() - startTime;
    trackLatency(task, firstTokenTime, totalTime);
    return result;
}
function dataUrlMime(u) { const m = /^data:([^;]+);/.exec(u); return m ? m[1] : 'image/jpeg'; }
// Gemini refused the extra fields below once (HTTP 400): later requests go without them (the page prompt spells its JSON out anyway).
let geminiPlainRequests = false;
async function callGemini(prompt, dataUrl, key, signal, task, options = {}) {
    const parts = [{ text: prompt }];
    if (dataUrl) parts.push({ inline_data: { mime_type: dataUrlMime(dataUrl), data: dataUrl.split(',')[1] } });
    const shared = key === SHARED_AI_KEY;
    const model = options.model || (shared && task === 'translation' ? GEMINI_TAP_MODEL : shared && task === 'page_translation' ? GEMINI_PAGE_MODEL : GEMINI_MODEL);
    const body = { contents: [{ parts }] };
    // Through the site the model travels in the body: the server puts it into Google's address (functions/api/ai.js).
    if (shared) body.model = model;
    // A page translation (js/page-translate.js): JSON of the page schema, and little thinking -- the model thinks more by default,
    // and thinking is billed as output.
    const extra = {};
    if (options.jsonSchema) Object.assign(extra, { responseMimeType: 'application/json', responseJsonSchema: options.jsonSchema.schema });
    if (task === 'page_translation') extra.thinkingConfig = { thinkingLevel: 'low' };
    const withExtra = Object.keys(extra).length > 0 && !geminiPlainRequests;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, timeout = options.timeoutMs || aiTaskTimeout(task);
    let data;
    try { data = await aiJsonRequest('gemini', key, url, withExtra ? Object.assign({}, body, { generationConfig: extra }) : body, signal, timeout, task, options); }
    catch (err) {
        if (!(withExtra && err && err.reason === 'http' && Number(err.status) === 400)) throw err;
        geminiPlainRequests = true;
        data = await aiJsonRequest('gemini', key, url, body, signal, timeout, task, options);
    }
    const meta = options.meta || {};
    const cand = Array.isArray(data.candidates) ? data.candidates[0] : null;
    const finish = cand && cand.finishReason;
    meta.model = typeof data.modelVersion === 'string' ? data.modelVersion : model;
    meta.finish = finish || null;
    if (data.usageMetadata && typeof data.usageMetadata === 'object') meta.usage = { in: data.usageMetadata.promptTokenCount, out: data.usageMetadata.candidatesTokenCount, reasoning: data.usageMetadata.thoughtsTokenCount };
    // Thought summaries (if the model returns any) are not part of the answer.
    const result = cand && cand.content && cand.content.parts;
    const text = Array.isArray(result) ? result.filter(part => typeof part?.text === 'string' && !part.thought).map(part => part.text).join('\n') : '';
    const blockReason = data.promptFeedback && data.promptFeedback.blockReason;
    if (blockReason) throw new AiRequestError(t('aiEmptyResponse'), 'blocked', { providerMessage: String(blockReason), meta });
    if (finish === 'MAX_TOKENS') throw new AiRequestError(t('aiInvalidResponse'), 'truncated', { partial: text, providerMessage: 'MAX_TOKENS', meta });
    if (!text && finish && finish !== 'STOP') throw new AiRequestError(t('aiEmptyResponse'), 'blocked', { providerMessage: String(finish), meta });
    return text;
}
const GROQ_TASK_PROFILES = {
    translation: { max_completion_tokens: 256 },
    grammar: { max_completion_tokens: 700 },
    ask: { max_completion_tokens: 1200 },
    conjugation: { max_completion_tokens: 200 },
    language_level: { max_completion_tokens: 800 },
    vision: { max_completion_tokens: 700 },
    default: { max_completion_tokens: 2048 }
};
// gpt-oss counts its hidden reasoning in max_completion_tokens: a task without its own Groq profile gets the OpenAI budget plus
// this headroom, so a long structured reply (grammar, rules, practice) is not cut off.
const GROQ_REASONING_HEADROOM = 1024;
function groqMaxTokens(task, options) {
    if (options.maxOutputTokens) return options.maxOutputTokens + GROQ_REASONING_HEADROOM;
    if (GROQ_TASK_PROFILES[task]) return GROQ_TASK_PROFILES[task].max_completion_tokens;
    const openai = OPENAI_TASK_PROFILES[task];
    return openai ? Math.max(GROQ_TASK_PROFILES.default.max_completion_tokens, openai.max_output_tokens + GROQ_REASONING_HEADROOM) : GROQ_TASK_PROFILES.default.max_completion_tokens;
}
// ---- Groq limit cooldown ---------------------------------------------------------------------------------------------------
// Groq's FREE plan gives gpt-oss-120b 200000 tokens a DAY (about 290 word translations: ~580 prompt + ~100 answer tokens each), 8000 a minute and 1000
// requests a day. When a limit refuses (HTTP 429) every further request is refused too until it lifts, and each costs a wasted round trip before the
// backup answers. So after a 429 the request goes straight to the backup for as long as the limit says it will refuse (its retryAfterSec: at least 3 s,
// at most 10 min), and js/translation.js says WHY the answer carries OpenAI's mark. Other Groq models are NOT a way round it -- measured on the same
// 40 French words: gpt-oss-20b and qwen3.8-27b write Russian words into Ukrainian («дети», «несмотря на», «инакше»; one even drops a Chinese character into
// a sentence), llama-3.3-70b answers 404; only gpt-oss-120b (and OpenAI) translate acceptably. A paid Groq plan (no daily cap) is the real remedy.
let groqCooldownUntil = 0, groqLimitedAt = 0, groqLimitLiftsAt = 0;
function groqNoteLimit(err) {
    const wait = err && err.rate && Number.isFinite(err.rate.retryAfterSec) ? err.rate.retryAfterSec : 20;
    groqLimitedAt = Date.now();
    groqCooldownUntil = groqLimitedAt + Math.min(Math.max(wait, 3), 600) * 1000;
    groqLimitLiftsAt = groqLimitedAt + Math.max(wait, 0) * 1000;   // uncapped: a daily limit can say hours (the rules panel tells the user)
}
const groqCoolingDown = () => Date.now() < groqCooldownUntil;
// Seconds until the last Groq limit lifts (0 = not limited): js/grammar-rules.js waits a short one out and names a long one.
const groqLimitRemainingSec = () => Math.max(0, Math.ceil((Math.max(groqCooldownUntil, groqLimitLiftsAt) - Date.now()) / 1000));
const groqLimitedRecently = () => Date.now() - groqLimitedAt < 60000;   // for the note beside the backup's mark
// With OpenAI as a backup, Groq is not waited for as long as a slow provider would be: past this it counts as "not answering".
const GROQ_FIRST_TIMEOUT_MS = { translation: 3000, practice_reading: 60000, practice_review: 20000, rules_search: 30000, grammar_analysis: 30000, sentence_structure: 30000 };
function groqFirstTimeout(task) { return GROQ_FIRST_TIMEOUT_MS[task] || 20000; }
// OpenRouter adds its own hop (~0.1-0.3 s) and Crusoe is a little slower than Groq: a word gets one more second before the backup is asked.
// Crusoe directly is about as fast as Crusoe through OpenRouter (~230 tokens/s), so it gets the same extra second.
const OPENROUTER_FIRST_TIMEOUT_MS = { translation: 4000 };
function fastFirstTimeout(provider, task) { return (provider === 'openrouter' || provider === 'crusoe') && OPENROUTER_FIRST_TIMEOUT_MS[task] || groqFirstTimeout(task); }

// Groq streams like OpenAI for the reading tasks that show their answer as it is written (Ask AI, language level: the task's
// OpenAI profile has stream:true). Before 2026-10-31 only OpenAI streamed, and since every request starts on Groq the reader
// stared at a spinner until the whole answer (up to 1200 tokens) was ready. Chat Completions SSE:
// data: {"choices":[{"delta":{"content":"…"},"finish_reason":null}]} … data: [DONE]. Accumulated text goes to onDelta.
async function parseGroqStream(reader, signal, onDelta, idleMs = AI_STREAM_IDLE_MS) {
    const decoder = new TextDecoder();
    const started = performance.now();
    let buffer = '', result = '', finish = null, usage = null, firstTokenMs = null, sawEvent = false, done = false, via = null;
    const take = (line) => {
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload) return;
        if (payload === '[DONE]') { done = true; sawEvent = true; return; }
        let data;
        try { data = JSON.parse(payload); } catch (_) { return; }
        sawEvent = true;
        if (data.error) throw new AiRequestError(t('aiInvalidResponse'), 'provider_error', { providerMessage: providerErrorText(JSON.stringify({ error: data.error })), partial: result });
        const choice = Array.isArray(data.choices) ? data.choices[0] : null;
        const piece = choice && choice.delta && typeof choice.delta.content === 'string' ? choice.delta.content : '';
        if (piece) {
            if (firstTokenMs === null) firstTokenMs = Math.round(performance.now() - started);
            result += piece;
            if (onDelta) onDelta(piece, result);
        }
        if (choice && choice.finish_reason) finish = choice.finish_reason;
        const u = data.usage || (data.x_groq && data.x_groq.usage);
        if (u && typeof u === 'object') usage = u;
        if (!via && typeof data.provider === 'string') via = data.provider;   // OpenRouter: which provider really served it (Crusoe…)
    };
    while (!done) {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        const { done: ended, value } = await readWithIdleTimeout(reader, idleMs);
        if (ended) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) { take(line.trim()); if (done) break; }
    }
    if (buffer.trim()) take(buffer.trim());
    if (done) { try { reader.cancel().catch(() => {}); } catch (e) {} }
    if (!sawEvent) throw new AiRequestError(t('aiInvalidResponse'), 'envelope_invalid', { providerMessage: 'no SSE events' });
    // A stream that ended without [DONE] and without a finish reason was cut by the connection, not completed.
    if (!done && !finish) throw new AiRequestError(t('aiNetworkError'), 'network', { partial: result, providerMessage: 'stream ended early' });
    return { result, finish, usage, firstTokenMs, via };
}
async function callGroq(prompt, dataUrl, key, signal, task = 'default', options = {}, onDelta) {
    const profile = GROQ_TASK_PROFILES[task] || GROQ_TASK_PROFILES.default;
    const body = dataUrl ? {
        model: GROQ_VISION_MODEL, reasoning_format: 'hidden', max_completion_tokens: profile.max_completion_tokens,
        messages: [{ role: 'user', content: [
            { type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }
        ] }]
    } : {
        model: GROQ_MODEL, reasoning_format: 'hidden', reasoning_effort: 'low', max_completion_tokens: groqMaxTokens(task, options),
        messages: [{ role: 'user', content: prompt }]
    };
    const meta = options.meta || {};
    if (!dataUrl && onDelta && (OPENAI_TASK_PROFILES[task] || {}).stream) return callGroqStreaming(body, key, signal, task, options, onDelta, meta);
    const data = await aiJsonRequest('groq', key, 'https://api.groq.com/openai/v1/chat/completions', body, signal, options.timeoutMs || aiTaskTimeout(task), task, options);
    return groqResultFromJson(data, meta, dataUrl ? GROQ_VISION_MODEL : GROQ_MODEL);
}
// gpt-oss-120b through OpenRouter: the same Chat Completions as Groq, with OpenRouter's own names -- max_tokens for the budget (it also counts the
// hidden reasoning, like Groq's max_completion_tokens) and reasoning:{effort, exclude} for Groq's reasoning_effort / reasoning_format:'hidden'.
// The provider routing (Crusoe first, price cap) is added by the server, never here.
async function callOpenRouter(prompt, key, signal, task = 'default', options = {}, onDelta) {
    const body = { model: OPENROUTER_MODEL, max_tokens: groqMaxTokens(task, options), reasoning: { effort: 'low', exclude: true },
        messages: [{ role: 'user', content: prompt }] };
    const meta = options.meta || {};
    if (onDelta && (OPENAI_TASK_PROFILES[task] || {}).stream) return callGroqStreaming(body, key, signal, task, options, onDelta, meta, 'openrouter');
    const data = await aiJsonRequest('openrouter', key, OPENROUTER_URL, body, signal, options.timeoutMs || aiTaskTimeout(task), task, options);
    return groqResultFromJson(data, meta, OPENROUTER_MODEL);
}
// gpt-oss-120b straight from Crusoe: plain OpenAI Chat Completions. Crusoe sets gpt-oss's reasoning level in the system prompt («Reasoning: low»,
// crusoe.ai/models/gpt-oss-120b); reasoning_effort says the same in the OpenAI field. Low, as on Groq and OpenRouter. The hidden reasoning comes
// apart from the answer (not in content), and max_tokens counts it too.
async function callCrusoe(prompt, key, signal, task = 'default', options = {}, onDelta) {
    const body = { model: CRUSOE_MODEL, max_tokens: groqMaxTokens(task, options), reasoning_effort: 'low',
        messages: [{ role: 'system', content: 'Reasoning: low' }, { role: 'user', content: prompt }] };
    // options.jsonSchema: the OpenAI-compatible Chat Completions field. (Whole pages no longer go to Crusoe: js/page-translate.js
    // ptProviders keeps them on the strong models, since a page's translation is kept.)
    if (options.jsonSchema) body.response_format = { type: 'json_schema', json_schema: { name: options.jsonSchema.name, strict: true, schema: options.jsonSchema.schema } };
    const meta = options.meta || {};
    // A stream tells its token count only when asked (OpenAI's stream_options; only beside stream:true, which callGroqStreaming adds).
    if (onDelta && (OPENAI_TASK_PROFILES[task] || {}).stream) return callGroqStreaming(Object.assign({}, body, { stream_options: { include_usage: true } }), key, signal, task, options, onDelta, meta, 'crusoe');
    const data = await aiJsonRequest('crusoe', key, CRUSOE_URL, body, signal, options.timeoutMs || aiTaskTimeout(task), task, options);
    return groqResultFromJson(data, meta, CRUSOE_MODEL);
}
const FAST_URLS = { groq: 'https://api.groq.com/openai/v1/chat/completions', openrouter: OPENROUTER_URL, crusoe: CRUSOE_URL };
const FAST_MODELS = { groq: GROQ_MODEL, openrouter: OPENROUTER_MODEL, crusoe: CRUSOE_MODEL };
const aiViaName = v => typeof v === 'string' && /^[A-Za-z0-9 ._()-]{1,40}$/.test(v) ? v : undefined;
function groqResultFromJson(data, meta, model) {
    const choice = Array.isArray(data.choices) ? data.choices[0] : null;
    meta.model = typeof data.model === 'string' ? data.model : model;
    if (aiViaName(data.provider)) meta.via = aiViaName(data.provider);
    meta.finish = (choice && choice.finish_reason) || null;
    if (data.usage && typeof data.usage === 'object') meta.usage = { in: data.usage.prompt_tokens, out: data.usage.completion_tokens, reasoning: data.usage.completion_tokens_details?.reasoning_tokens };
    const content = choice && choice.message ? choice.message.content : undefined;
    if (meta.finish === 'length') throw new AiRequestError(t('aiInvalidResponse'), 'truncated', { partial: typeof content === 'string' ? content : '', providerMessage: 'length', meta });
    return content;
}
// The request-level timeout covers only the wait for the reply to start (groqFirstTimeout while a backup is ready); once text
// flows, each read has its own idle limit (AI_STREAM_IDLE_MS). A reply that is not an event stream (a proxy or provider that
// ignored stream:true, a test stub) is read as an ordinary completion.
async function callGroqStreaming(body, key, signal, task, options, onDelta, meta, provider = 'groq') {
    const url = aiEndpoint(provider, key, FAST_URLS[provider] || FAST_URLS.groq);
    const model = FAST_MODELS[provider] || GROQ_MODEL;
    const headers = Object.assign({ 'Content-Type': 'application/json' }, aiAuthHeaders(provider, key, task, options));
    let res;
    try {
        res = await fetchStreamingWithTimeout(url, { method: 'POST', headers, body: JSON.stringify(Object.assign({}, body, { stream: true })), signal }, options.timeoutMs || aiTaskTimeout(task));
    } catch (err) {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        // fetchStreamingWithTimeout aborts its own controller on the timeout: an AbortError the caller did not ask for is a timeout.
        throw new AiRequestError(t('aiNetworkError'), err && err.name === 'AbortError' ? 'timeout' : 'network');
    }
    if (!res.ok) throw await aiResponseError(provider, res);
    if (!/text\/event-stream/i.test(res.headers.get('content-type') || '')) {
        let data;
        try { data = await res.json(); if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(); }
        catch (_) { throw new AiRequestError(t('aiInvalidResponse'), 'envelope_invalid'); }
        const text = groqResultFromJson(data, meta, model);
        if (typeof text === 'string' && text && onDelta) onDelta(text, text);
        return text;
    }
    const reader = res.body && res.body.getReader();
    if (!reader) throw new AiRequestError(t('aiInvalidResponse'), 'envelope_invalid');
    let streamed;
    try { streamed = await parseGroqStream(reader, signal, onDelta); }
    catch (err) {
        if (signal?.aborted || (err && err.name === 'AbortError')) throw new DOMException('Cancelled', 'AbortError');
        throw err;
    }
    meta.model = model;
    if (aiViaName(streamed.via)) meta.via = aiViaName(streamed.via);
    meta.finish = streamed.finish;
    meta.firstTokenMs = streamed.firstTokenMs;
    if (streamed.usage) meta.usage = { in: streamed.usage.prompt_tokens, out: streamed.usage.completion_tokens, reasoning: streamed.usage.completion_tokens_details?.reasoning_tokens };
    if (streamed.finish === 'length') throw new AiRequestError(t('aiInvalidResponse'), 'truncated', { partial: streamed.result, providerMessage: 'length', meta });
    return streamed.result;
}
// options (all optional): { maxOutputTokens, timeoutMs, meta } — meta is filled with { provider, model, finish, usage, elapsedMs, rawChars }.
function callAI(prompt, signal, task = 'default', onDelta, options) { return requestAI(prompt, null, signal, task, onDelta, options); }
function callAIVision(prompt, dataUrl, signal, options) { return requestAI(prompt, dataUrl, signal, 'vision', undefined, options); }
// Groq first (routing 'auto'): when Groq gives no usable answer the same request is repeated ONCE on the backup provider
// (aiBackupProvider: OpenAI). A caller that chose the provider itself (options.provider -- translation) runs its own order.
// Shared key only: when the shared provider refuses (bad key, quota, provider outage), the request is repeated ONCE on the
// other shared provider, so visitors keep working.
// 402: OpenRouter's (or Crusoe's) «no credit left on the key».
const SHARED_FALLBACK_STATUS = s => s === 401 || s === 402 || s === 403 || s === 429 || s >= 500;
const sharedKeyRefused = (provider, status) => status === 401 || status === 403 || ((provider === 'openrouter' || provider === 'crusoe') && status === 402);
// The on-device model (js/device-llm.js) answers when no cloud AI can: offline or without any key at once, otherwise after Groq
// and its backup both failed. Not for a picture (it reads text only) and not for a caller that chose its provider itself
// (translation runs its own order and asks the device in js/translation.js).
async function requestAI(prompt, dataUrl, signal, task = 'default', onDelta, options = {}) {
    const device = !dataUrl && !options.provider && typeof deviceLlmReady === 'function' && deviceLlmReady();
    if (device && (navigator.onLine === false || !aiAvailable())) return requestDeviceAI(prompt, signal, task, onDelta, options);
    try { return await requestCloudAI(prompt, dataUrl, signal, task, onDelta, options); }
    catch (err) {
        if (!device || signal?.aborted || !err || err.name === 'AbortError') throw err;
        return requestDeviceAI(prompt, signal, task, onDelta, options);
    }
}
async function requestDeviceAI(prompt, signal, task, onDelta, options) {
    const meta = options.meta || (options.meta = {});
    for (const k of Object.keys(meta)) delete meta[k];
    Object.assign(meta, { provider: 'device', model: DEVICE_LLM_CATALOG.model.name, task });
    const started = performance.now();
    try {
        const text = sanitizeAI(await deviceLlmGenerate(prompt, signal, { task, onDelta }));
        meta.elapsedMs = Math.round(performance.now() - started);
        meta.rawChars = text.length;
        recordAiRequest({ task, provider: 'device', model: meta.model, ok: true, ms: meta.elapsedMs });
        return text;
    } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        meta.elapsedMs = Math.round(performance.now() - started);
        recordAiRequest({ task, provider: 'device', model: meta.model, ok: false, reason: err && err.deviceLlm || 'error', ms: meta.elapsedMs });
        throw new AiRequestError(err && err.deviceLlm === 'too long' ? t('dlTooLong') : t('offTestFail').replace('{why}', err && err.message || '—'), 'device', { providerMessage: err && err.message });
    }
}
async function requestCloudAI(prompt, dataUrl, signal, task = 'default', onDelta, options = {}) {
    const probe = ensureSharedAiProviders();
    if (probe) await probe;   // only while the site's shared keys are still unknown; otherwise the request starts at once, as always
    const forced = isAiProvider(options.provider) ? options.provider : null;
    const provider = forced || aiProviderForTask(task);
    const backups = forced ? [] : aiBackupProviders(provider), backup = backups[0] || null;
    const meta = options.meta || (options.meta = {});   // one meta object for the caller, whichever provider answers
    // Translation selects its providers itself, but its forced Groq attempt still needs a short deadline
    // when a backup exists. Keep that deadline on the first attempt only; OpenAI retains its own budget.
    const translationBackup = forced && task === 'translation' && AI_FAST_PROVIDERS.has(provider) && aiBackupProvider(provider);
    // A word forced onto Crusoe: js/translation.js asks the same model elsewhere (OpenRouter / Groq) itself next, so no jump to OpenAI in here.
    const translationChain = forced && task === 'translation' && provider === 'crusoe' && aiBackupProviders(provider).length > 0;
    const first = (backup || translationBackup) && !options.timeoutMs ? Object.assign({}, options, { timeoutMs: fastFirstTimeout(provider, task) }) : options;
    try {
        if (provider === 'groq' && !dataUrl && groqCoolingDown()) {   // known to refuse for a while: no round trip, the backup answers at once
            recordAiRequest({ task, provider, ok: false, reason: 'cooldown', status: 429, skipped: true, ms: 0 });
            throw new AiRequestError(t('aiRateError').replace('{provider}', AI_PROVIDERS.groq.name), 'http', { status: 429, skipped: true });
        }
        return await requestAIOnce(prompt, dataUrl, signal, task, onDelta, first);
    } catch (err) {
        if (signal?.aborted || !err || err.name === 'AbortError') throw err;
        if (provider === 'groq' && !dataUrl && err.reason === 'http' && Number(err.status) === 429 && !err.skipped) groqNoteLimit(err);
        // The site's free limit (reason 'limit', functions/_meter.js) is the same on every provider of the site: no backup is tried.
        if (backup && err.reason && err.reason !== 'limit') {
            // A refused shared Crusoe / OpenRouter / Groq key stays refused for this session: later requests start on the next one at once.
            if (sharedKeyRefused(provider, err.status) && aiEffectiveKey(provider) === SHARED_AI_KEY) sharedAiProviders[provider] = false;
            // Each backup in turn (Crusoe first: OpenRouter or Groq, then OpenAI); a fast one gets the short deadline while another waits behind it.
            for (let i = 0; ; i++) {
                const next = backups[i], more = i < backups.length - 1;
                for (const k of Object.keys(meta)) delete meta[k];
                const opts = Object.assign({}, options, { provider: next },
                    more && AI_FAST_PROVIDERS.has(next) && !options.timeoutMs ? { timeoutMs: fastFirstTimeout(next, task) } : {});
                try { return await requestAIOnce(prompt, dataUrl, signal, task, onDelta, opts); }
                catch (e) {
                    if (!more || signal?.aborted || !e || e.name === 'AbortError' || !e.reason) throw e;
                    if (next === 'groq' && !dataUrl && e.reason === 'http' && Number(e.status) === 429) groqNoteLimit(e);
                    if (sharedKeyRefused(next, e.status) && aiEffectiveKey(next) === SHARED_AI_KEY) sharedAiProviders[next] = false;
                }
            }
        }
        const other = AI_FAST_PROVIDERS.has(provider) ? 'openai' : provider === 'openai' ? 'groq' : null;
        // options.noFallback: the request only makes sense on its own provider (a page translation needs OpenAI's JSON schema).
        if (translationChain && sharedKeyRefused(provider, err.status) && aiEffectiveKey(provider) === SHARED_AI_KEY) sharedAiProviders[provider] = false;
        const fallback = !options.noFallback && !translationChain && err.reason === 'http' && SHARED_FALLBACK_STATUS(Number(err.status))
            && aiEffectiveKey(provider) === SHARED_AI_KEY && other && aiEffectiveKey(other) === SHARED_AI_KEY;
        if (!fallback) throw err;
        // A refused key stays refused: later requests go straight to the other provider for this session.
        if (sharedKeyRefused(provider, err.status)) sharedAiProviders[provider] = false;
        return requestAIOnce(prompt, dataUrl, signal, task, onDelta, Object.assign({}, options, { provider: other }));
    }
}
async function requestAIOnce(prompt, dataUrl, signal, task = 'default', onDelta, options = {}) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    // options.provider: a caller-chosen provider (translation asks Groq and OpenAI separately); otherwise the task routing decides.
    const forced = isAiProvider(options.provider) ? options.provider : null;
    const provider = forced || aiProviderForTask(task), key = aiEffectiveKey(provider);
    if (!key) throw new Error(missingAiKey(provider));
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    aiRequests.add(controller);
    const position = () => JSON.stringify([readerEpoch.book, state.currentIndex, state.pageInChapter]);
    const startedAt = position();
    // options.anyPosition: the answer is about data captured with the request (a page crop), not about the page the
    // reader is on now -- scrolling meanwhile must not discard it.
    const current = () => !controller.signal.aborted && provider === (forced || aiProviderForTask(task)) && key === aiEffectiveKey(provider) && (options.anyPosition || startedAt === position());
    const meta = options.meta || (options.meta = {});
    meta.provider = provider; meta.task = task;
    meta.maxOutputTokens = options.maxOutputTokens || (provider === 'openai' ? (OPENAI_TASK_PROFILES[task] || OPENAI_TASK_PROFILES.default).max_output_tokens : null);
    const started = performance.now();
    try {
        let out;
        switch (provider) {
            case 'openai': out = await callOpenAI(prompt, dataUrl, key, controller.signal, task, onDelta, options); break;
            case 'groq': out = await callGroq(prompt, dataUrl, key, controller.signal, task, options, onDelta); break;
            case 'openrouter': out = await callOpenRouter(prompt, key, controller.signal, task, options, onDelta); break;
            case 'crusoe': out = await callCrusoe(prompt, key, controller.signal, task, options, onDelta); break;
            case 'gemini': out = await callGemini(prompt, dataUrl, key, controller.signal, task, options); break;
        }
        if (!current()) throw new DOMException('Cancelled', 'AbortError');
        if (out != null && typeof out !== 'string') throw new AiRequestError(t('aiInvalidResponse'), 'envelope_invalid', { providerMessage: 'non-string content' });
        const text = sanitizeAI(out);
        if (!text) throw new AiRequestError(t('aiEmptyResponse'), 'empty_reply');
        meta.elapsedMs = Math.round(performance.now() - started);
        meta.rawChars = text.length;
        recordAiRequest(Object.assign({ task, provider, model: meta.model, shared: key === SHARED_AI_KEY, ok: true, ms: meta.elapsedMs }, meta.firstTokenMs != null ? { firstMs: meta.firstTokenMs } : {}, meta.via ? { via: meta.via } : {}));
        return text;
    } catch (err) {
        if (!current()) throw new DOMException('Cancelled', 'AbortError');
        meta.elapsedMs = Math.round(performance.now() - started);
        recordAiRequest({ task, provider, model: meta.model, shared: key === SHARED_AI_KEY, ok: false, reason: err && err.reason || 'error', status: err && err.status, ...(err && err.rate ? { rate: err.rate } : {}), ms: meta.elapsedMs });
        // The provider-level cause, recorded once here. (Validation failures are recorded by the caller that validates.)
        recordAiDiagnostic(Object.assign({ task, outcome: 'error', phase: 'provider', reason: err && err.reason || 'error', provider, model: meta.model,
            httpStatus: err && err.status, rate: err && err.rate || undefined, providerMessage: err && err.providerMessage, finish: meta.finish, usage: meta.usage, maxOutputTokens: meta.maxOutputTokens,
            elapsedMs: meta.elapsedMs }, err && err.partial !== undefined ? aiRawExcerpts(err.partial) : {}));
        throw err;
    } finally {
        signal?.removeEventListener('abort', abort);
        aiRequests.delete(controller);
    }
}

function sanitizeAI(text) {
    if (!text) return '';
    let s = String(text);
    // Формат harmony (gpt-oss): усе до "assistantfinal" — це чернетка.
    const fin = s.lastIndexOf('assistantfinal');
    if (fin !== -1) s = s.slice(fin + 'assistantfinal'.length);
    // Службові маркери каналів
    // Канал "analysis" — це чернетка цілком, разом із її вмістом до <|end|>.
    s = s.replace(/<\|channel\|>\s*analysis\s*<\|message\|>[\s\S]*?(?:<\|end\|>|<\|start\|>|$)/gi, '')
         .replace(/<\|channel\|>[\s\S]*?<\|message\|>/g, '')
         .replace(/<\|[a-z_]+\|>/gi, '');
    // Теги міркування різних моделей
    s = s.replace(/<think>[\s\S]*?<\/think>/gi, '')
         .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
         .replace(/^\s*<think>[\s\S]*$/i, '');
    // Розділ "analysis ... final" без тегів
    s = s.replace(/^\s*analysis[\s\S]*?(?=final\b)/i, '').replace(/^\s*final\b[:.]?\s*/i, '');
    return s.replace(/```html|```/g, '').trim();
}
ensureSharedAiProviders(true);
