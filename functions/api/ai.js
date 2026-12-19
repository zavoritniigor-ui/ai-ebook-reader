// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/ai — спільний ключ AI для тих, хто не ввів власного (js/ai-client.js, SHARED_AI_KEY).
// Ключі лежать ЛИШЕ в секретах Cloudflare Pages (Settings → Variables and Secrets: GROQ_API_KEY, OPENAI_API_KEY, OPENROUTER_API_KEY,
// CRUSOE_API_KEY) і ніколи
// не потрапляють у браузер, у репозиторій чи в код застосунку.
//   GET                          -> {"groq":bool,"openai":bool,"openrouter":bool,"crusoe":bool,"format":{...}} — які спільні ключі налаштовані
//                                   (gemini теж, лише власнику) і чи вони схожі на ключ свого провайдера (gsk_… / sk-… / sk-or-v1-…); самих ключів не розкриває
//   POST ?provider=groq|openai|openrouter|crusoe -> тіло запиту провайдера (те саме, що застосунок надсилає напряму з власним ключем);
//                                   відповідь провайдера (JSON або потік SSE) передається як є
// НЕ відкритий проксі: лише запити зі сторінок самого застосунку (Origin), лише моделі застосунку, обмежені розмір запиту й
// бюджет відповіді, грубе обмеження частоти на IP (у межах одного екземпляра функції). Ліміт витрат варто поставити й у
// кабінеті провайдера — це єдиний справжній запобіжник від рахунку.
// Власник (functions/_owner.js; пароль у схованому полі «Від розробника») — без обмежень сервера: без обмеження частоти,
// будь-яка модель, бюджет відповіді такий, як просить застосунок (власник, 2026-11-23). Решта — як раніше.
// Лічильник (functions/_meter.js, власник 2026-12-18): коли до проєкту під'єднано базу D1 (DB), кожен пристрій отримує номер у cookie,
// а відвідувача спершу перевіряє ліміт (402 {error:'limit', reason}), і після відповіді записує її ціну з usage провайдера. Власника
// лише записує, ніколи не зупиняє. Без DB — усе як раніше.
import { isOwner } from '../_owner.js';
import { metered, deviceOf, meterCheck, meterRecord, parseUsage, estimateUsage } from '../_meter.js';
const URLS = { groq: 'https://api.groq.com/openai/v1/chat/completions', openai: 'https://api.openai.com/v1/responses',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions', crusoe: 'https://api.inference.crusoecloud.com/v1/chat/completions',
    gemini: 'https://generativelanguage.googleapis.com/v1beta/models/' };
const SECRETS = { groq: 'GROQ_API_KEY', openai: 'OPENAI_API_KEY', openrouter: 'OPENROUTER_API_KEY', crusoe: 'CRUSOE_API_KEY', gemini: 'GEMINI_API_KEY' };
// Gemini (owner, 2026-12-18): the owner's own Google AI Studio key, for the owner's translation only (js/owner-translation.js). Google's native
// generateContent API: the model is in the URL, not the body, so the app sends it as body.model and the proxy moves it into the path
// (only a plain «gemini-…» name; nothing else can reach the URL). Key in the x-goog-api-key header (ai.google.dev/api).
const GEMINI_MODEL_RE = /^gemini-[a-z0-9.-]{1,60}$/;
// Ті самі моделі, що в js/ai-client.js (GROQ_MODEL, GROQ_VISION_MODEL, OPENAI_MODEL) — змінюючи там, змініть і тут. Groq рахує ліміти
// ОКРЕМО на кожну модель, тому до списку входять і запасні моделі Groq (js/ai-client.js, GROQ_LADDER); qwen3.6 з Groq прибрали (404).
// gpt-5.4 / gpt-5.4-mini / gpt-5.4-nano — моделі з безкоштовних денних пулів OpenAI проєкту «Ebok rider» (250K і 2.5M токенів на добу).
// gpt-5.6-luna (з 2026-12-19 — сторінки для всіх, js/ai-client.js OPENAI_PAGE_MODEL) тепер у малому пулі 2.5M (довідка OpenAI,
// оновлена в липні 2026; раніше, у жовтні, її там не було). Лічильник (functions/_meter.js) рахує її за ціною gpt-5.4 ('*').
const MODELS = { groq: new Set(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3.8-27b']),
    // gpt-5.6-luna: whole pages (js/ai-client.js OPENAI_PAGE_MODEL); gpt-5.6-terra: Ask AI, grammar, rules (OPENAI_STUDY_MODEL)
    openai: new Set(['gpt-5.4', 'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-5.6-luna', 'gpt-5.6-terra']),
    openrouter: new Set(['openai/gpt-oss-120b']), crusoe: new Set(['openai/gpt-oss-120b']), gemini: new Set() };   // gemini: owner only, any gemini-* model
// OpenRouter (owner, 2026-12-16): the same gpt-oss-120b as on Groq, but PAID per token through one OpenRouter key, served first by Crusoe
// ($0.05 in / $0.25 out per million tokens, ~230 tokens/s on OpenRouter's page, 2026-12-16) -- Groq would not move the owner off its free plan.
// The routing is set HERE, never taken from the request: Crusoe first; when it is down OpenRouter may use another provider of the same model,
// but only one at most $0.40 in / $0.80 out per million (Groq and Cerebras fit; nothing dearer), and slow ones (under 150 tokens/s) go last.
// Field names: openrouter.ai/docs (provider routing; provider slug «crusoe»).
const OPENROUTER_ROUTING = { order: ['crusoe'], allow_fallbacks: true, max_price: { prompt: 0.4, completion: 0.8 }, preferred_min_throughput: 150 };
// Crusoe directly (owner, 2026-12-17: «Хочу напряму Crusoe»): the same gpt-oss-120b from Crusoe's own Managed Inference (Intelligence Foundry),
// OpenAI-compatible Chat Completions, no OpenRouter in between ($0.05 in / $0.25 out per million tokens on crusoe.ai, 2026-12-17). One key,
// CRUSOE_API_KEY, paid per token from the Crusoe account's credit. Field names: docs.crusoecloud.com (serverless inference) and crusoe.ai/models.
const MAX_BODY_BYTES = 6 * 1024 * 1024;   // запит із вирізаним фрагментом сторінки (data URL) буває кілька МБ
const MAX_OUTPUT_TOKENS = 16000;
const RATE_WINDOW_MS = 60000, RATE_MAX = 40;
const hits = new Map();
// Ключ, вставлений із телефона, часто має пробіл чи перенесення рядка на краю — провайдер тоді відповідає 401.
const secret = (env, provider) => String(env[SECRETS[provider]] || '').trim();
// Crusoe does not publish its key's shape: only «one long token, no spaces», and not another provider's key pasted into the wrong secret.
// Gemini the same way (owner, 2026-12-18: the site's working Google key was reported «not a Gemini key», so the app hid Gemini and
// pages went to OpenAI): Google's keys are not only «AIza…» letters and digits, a newer key carries dots too.
const KEY_FORMAT = { groq: /^gsk_[A-Za-z0-9]{20,}$/, openai: /^sk-[A-Za-z0-9_-]{20,}$/, openrouter: /^sk-or-v1-[A-Za-z0-9]{20,}$/,
    crusoe: /^(?!gsk_|sk-)[\x21-\x7e]{20,}$/, gemini: /^(?!gsk_|sk-)[\x21-\x7e]{30,}$/ };

function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
const ALLOWED_HOSTS = ['ai-ebook-reader.uk', 'ai-ebook-reader.pages.dev'];
// The app's own hosts. The backend refuses to serve any other deployment (a copied site), so a pirated copy has no
// working shared AI key even on its own Cloudflare. Add a host here if the app gets a new domain.
function allowedHost(h) {
    return !!h && (ALLOWED_HOSTS.includes(h) || h.endsWith('.ai-ebook-reader.pages.dev') || h === 'localhost' || h === '127.0.0.1');
}
function sameOrigin(request, url) {
    if (!allowedHost(url.hostname)) return false;   // this deployment must be one of the app's own hosts
    const origin = request.headers.get('origin');
    if (origin) { try { return allowedHost(new URL(origin).hostname); } catch (e) { return false; } }
    // Без Origin (деякі браузери для same-origin) — дивимось Referer; без обох — відмова: так ходять скрипти, не застосунок.
    const referer = request.headers.get('referer');
    try { return !!referer && allowedHost(new URL(referer).hostname); } catch (e) { return false; }
}
function rateLimited(ip) {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
    list.push(now); hits.set(ip, list);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > RATE_WINDOW_MS) hits.delete(k);
    return list.length > RATE_MAX;
}

// Відповідь 429 від Groq каже, КОТРИЙ ліміт вичерпано і коли повертатись: "...on tokens per minute (TPM): Limit 8000, Used 7000, Requested 1500.
// Please try again in 5.25s". Застосунку (і діагностиці) потрібні лише ці числа; решту тексту провайдера не пересилаємо: там назва акаунта.
const RATE_RE = /\b(RPM|RPD|TPM|TPD)\)?:\s*Limit (\d+),\s*Used (\d+),\s*Requested (\d+)/;
const WAIT_RE = /try again in ((?:\d+h)?(?:\d+m(?!s))?(?:\d+(?:\.\d+)?s)?(?:\d+(?:\.\d+)?ms)?)/i;
function rateDetails(upstream, text) {
    const rate = {};
    const limit = RATE_RE.exec(text);
    if (limit) Object.assign(rate, { kind: limit[1], limit: Number(limit[2]), used: Number(limit[3]), requested: Number(limit[4]) });
    const header = upstream.headers.get('retry-after');
    let wait = header === null ? NaN : Number(header);
    if (!(wait >= 0)) {
        const m = WAIT_RE.exec(text);
        wait = m && m[1] ? [...m[1].matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)].reduce((sum, [, n, unit]) => sum + Number(n) * { h: 3600, m: 60, s: 1, ms: 0.001 }[unit], 0) : NaN;
    }
    if (wait >= 0 && wait < 86400) rate.retryAfterSec = Math.round(wait * 100) / 100;
    return Object.keys(rate).length ? rate : undefined;
}

// The site's Groq key is for the owner only (owner, 2026-12-15): Groq's free plan now gives 100 requests a DAY per account, a few
// minutes of reading, so sharing it with visitors only empties it. Everyone else is told there is no shared Groq key, so the app
// never tries it for them and goes to OpenAI; a request sent anyway is refused like one with no key.
// OpenRouter and Crusoe are the owner's too: they are PAID keys, and the Origin check can be faked, so a stranger's script could spend it. Visitors keep
// the free OpenAI pools. (To share it later, take it out of this set -- and set a credit limit on the key in OpenRouter first.)
const OWNER_ONLY = new Set(['groq', 'openrouter', 'crusoe', 'gemini']);
const sharedKey = (env, provider, owner) => owner || !OWNER_ONLY.has(provider) ? secret(env, provider) : '';
export async function onRequestGet({ request, env }) {
    const owner = request ? await isOwner(request, env) : false;
    const keys = Object.fromEntries(Object.keys(SECRETS).map(p => [p, sharedKey(env, p, owner)]));
    return json({ ...Object.fromEntries(Object.entries(keys).map(([p, k]) => [p, !!k])),
        format: Object.fromEntries(Object.entries(keys).map(([p, k]) => [p, KEY_FORMAT[p].test(k)])) });
}

export async function onRequestPost({ request, env, waitUntil }) {
    const url = new URL(request.url);
    const provider = url.searchParams.get('provider') || '';
    if (!Object.hasOwn(URLS, provider)) return json({ error: 'bad provider' }, 400);
    const key = secret(env, provider);
    if (!key) return json({ error: 'no shared key' }, 503);
    if (!sameOrigin(request, url)) return json({ error: 'forbidden' }, 403);
    const owner = await isOwner(request, env);
    if (!sharedKey(env, provider, owner)) return json({ error: 'no shared key' }, 503);
    if (!owner && rateLimited(request.headers.get('cf-connecting-ip') || 'unknown')) return json({ error: 'rate limited' }, 429);
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) return json({ error: 'too large' }, 413);
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'too large' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch (e) { return json({ error: 'bad json' }, 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.model !== 'string' || (!owner && !MODELS[provider].has(body.model))) return json({ error: 'bad model' }, 400);
    // Бюджет відповіді — не більший за найбільший, що його просить застосунок; без нього провайдер узяв би свій максимум.
    if (provider === 'gemini' && !GEMINI_MODEL_RE.test(body.model)) return json({ error: 'bad model' }, 400);
    if (!owner) {
        const budgetField = provider === 'openai' ? 'max_output_tokens' : provider === 'openrouter' || provider === 'crusoe' ? 'max_tokens' : 'max_completion_tokens';
        const budget = Number(body[budgetField]);
        body[budgetField] = Number.isFinite(budget) && budget > 0 ? Math.min(Math.floor(budget), MAX_OUTPUT_TOKENS) : 2048;
    }
    for (const k of ['tools', 'tool_choice', 'n', 'background', 'previous_response_id', 'conversation']) delete body[k];
    if (provider === 'openai') body.store = false;
    if (provider === 'openrouter') {
        body.provider = OPENROUTER_ROUTING;            // never the request's own: it could pick a dear provider or switch off the price cap
        for (const k of ['reasoning_format', 'models', 'route', 'plugins', 'transforms']) delete body[k];   // Groq-only field; OpenRouter's model fallbacks / plugins (web search is billed)
    }
    const model = body.model;
    let meter = null;
    if (metered(env)) {
        const device = deviceOf(request);
        meter = { device: device.id, setCookie: device.setCookie };
        if (!owner) {
            let verdict;
            try { verdict = await meterCheck(env, request, device.id, request.headers.get('x-ai-task') || '', request.headers.get('x-ai-page') || ''); }
            catch (e) { return withCookie(json({ error: 'meter' }, 503), meter); }   // a meter that cannot count lets no spending through
            if (!verdict.ok) return withCookie(json({ error: 'limit', reason: verdict.reason }, 402), meter);
        }
    }
    let target = URLS[provider], auth = { authorization: `Bearer ${key}` };
    if (provider === 'gemini') {
        target += `${body.model}:${body.stream === true ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
        auth = { 'x-goog-api-key': key };
        for (const k of ['model', 'stream', 'cachedContent']) delete body[k];   // the model is in the URL; Gemini refuses unknown fields
    }
    if (provider === 'crusoe') for (const k of ['reasoning_format', 'provider', 'models', 'route', 'plugins', 'transforms']) delete body[k];   // Groq's / OpenRouter's own fields
    const upstream = await fetch(target, {
        method: 'POST', body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', ...auth }
    });
    // Тіло помилки провайдера не пересилаємо: воно може містити подробиці акаунта. Лише статус — застосунок покаже своє повідомлення.
    // Крім того — лише машинний код помилки (insufficient_quota, unsupported_parameter…) і назва поля, якщо вони мають вигляд коду: без них
    // відмову нової моделі (непідтримуваний параметр) не відрізнити від вичерпаної квоти.
    if (!upstream.ok) {
        let rate, code, param;
        try {
            const text = (await upstream.text()).slice(0, 4000);
            if (upstream.status === 429) rate = rateDetails(upstream, text);
            const err = JSON.parse(text).error || {};
            if (/^[a-z_]{1,64}$/.test(err.code || '')) code = err.code;
            if (/^[A-Za-z_.]{1,64}$/.test(err.param || '')) param = err.param;
        } catch (e) { /* the body is optional */ }
        return json({ error: 'upstream', status: upstream.status, ...(rate ? { rate } : {}), ...(code ? { code } : {}), ...(param ? { param } : {}) },
            upstream.status === 429 ? 429 : upstream.status >= 500 ? 502 : upstream.status);
    }
    const headers = { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (!meter || !upstream.body) return withCookie(new Response(upstream.body, { status: 200, headers }), meter);
    // The reply goes to the app as it comes (a stream stays a stream); a copy is read to the end for its usage, after the reply.
    const [toApp, toMeter] = upstream.body.tee();
    const record = (async () => {
        try {
            const text = await new Response(toMeter).text();
            await meterRecord(env, { device: meter.device, owner, provider, model, usage: parseUsage(text) || estimateUsage(raw, text) });
        } catch (e) { /* not counted: the reply itself is already on its way */ }
    })();
    if (typeof waitUntil === 'function') waitUntil(record);
    return withCookie(new Response(toApp, { status: 200, headers }), meter);
}
function withCookie(res, meter) {
    if (meter && meter.setCookie) res.headers.append('set-cookie', meter.setCookie);
    return res;
}
