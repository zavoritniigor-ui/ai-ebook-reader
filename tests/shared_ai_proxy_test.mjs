// Unit test of the shared-AI-key proxy (functions/api/ai.js) with the provider mocked: forwards only the app's own requests,
// adds the server key, caps the reply budget, never returns key or provider account details. Run: node tests/shared_ai_proxy_test.mjs
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';
const { onRequestGet, onRequestPost } = await loadFunction('api/ai.js');
let sent = null;
globalThis.fetch = async (url, opt) => { sent = { url, opt, body: JSON.parse(opt.body) }; return new Response(JSON.stringify({ ok: 1 }), { headers: { 'content-type': 'application/json' } }); };
const O = 'https://ai-ebook-reader.pages.dev';
const OWNER = await ownerCookie();
const req = (q, body, h = { origin: O }) => new Request(O + '/api/ai' + q, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h), body: typeof body === 'string' ? body : JSON.stringify(body) });
const OPENAI_KEY = 'sk-proj-abcdefghijklmnopqrstuvwxyz';
const env = { GROQ_API_KEY: ' gsk_TESTabcdefghijklmnopqrstuvwxyz\n', OPENAI_API_KEY: OPENAI_KEY, OWNER_KEY };
const asOwnerH = { origin: O, cookie: OWNER };
const get = async (e, h) => JSON.stringify(await (await onRequestGet({ request: new Request(O + '/api/ai', { headers: h || {} }), env: e })).json());
const ok = (name, cond) => { if (!cond) { console.log('FAIL', name); process.exit(1); } console.log('PASS', name); };
// The site's Groq key is the owner's only (Groq's free plan: 100 requests a day per account): a visitor is told it does not exist.
ok('GET for a visitor: Groq is not shared, OpenAI is (no key values)', await get(env) === '{"groq":false,"openai":true,"openrouter":false,"crusoe":false,"gemini":false,"format":{"groq":false,"openai":true,"openrouter":false,"crusoe":false,"gemini":false}}');
ok('GET without a request at all: the visitor\'s view', JSON.stringify(await (await onRequestGet({ env })).json()) === '{"groq":false,"openai":true,"openrouter":false,"crusoe":false,"gemini":false,"format":{"groq":false,"openai":true,"openrouter":false,"crusoe":false,"gemini":false}}');
ok('GET for the owner: both shared keys', await get(env, { cookie: OWNER }) === '{"groq":true,"openai":true,"openrouter":false,"crusoe":false,"gemini":false,"format":{"groq":true,"openai":true,"openrouter":false,"crusoe":false,"gemini":false}}');
ok('a made-up owner cookie sees no Groq', (await get(env, { cookie: 'reader_owner=' + '0'.repeat(64) })).startsWith('{"groq":false'));
ok('an OpenAI key stored as GROQ_API_KEY is reported as the wrong format', JSON.parse(await get({ ...env, GROQ_API_KEY: OPENAI_KEY }, { cookie: OWNER })).format.groq === false);
sent = null;
let r = await onRequestPost({ request: req('?provider=groq', { model: 'openai/gpt-oss-120b' }), env });
ok('a visitor\'s Groq request: 503 like no key, nothing sent to Groq', r.status === 503 && !sent);
r = await onRequestPost({ request: req('?provider=groq', { model: 'openai/gpt-oss-120b', messages: [] }, asOwnerH), env });
ok('the owner\'s Groq request is forwarded with the server key (spaces/newline around it trimmed)', r.status === 200 && sent.url.includes('api.groq.com') && sent.opt.headers.authorization === 'Bearer gsk_TESTabcdefghijklmnopqrstuvwxyz');
r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4', max_output_tokens: 99999, input: 'x', tools: [1] }), env });
ok('a visitor\'s OpenAI request is forwarded with the server key', r.status === 200 && sent.url.includes('api.openai.com') && sent.opt.headers.authorization === 'Bearer ' + OPENAI_KEY);
ok('reply budget is capped, tools dropped', sent.body.max_output_tokens === 16000 && !('tools' in sent.body));
ok('reply body is passed through', JSON.stringify(await r.json()) === '{"ok":1}');
sent = null;
r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }), env: { ...env, OPENAI_API_KEY: '' } }); ok('provider without a shared key -> 503, nothing sent', r.status === 503 && !sent);
r = await onRequestPost({ request: req('?provider=openai', { model: 'llama-huge' }), env }); ok('other models refused', r.status === 400 && !sent);
r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }, { origin: 'https://evil.example' }), env }); ok('foreign Origin refused', r.status === 403 && !sent);
r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }, {}), env }); ok('no Origin/Referer refused', r.status === 403 && !sent);
r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }, { referer: O + '/index.html' }), env }); ok('same-site Referer accepted', r.status === 200);
r = await onRequestPost({ request: req('?provider=x', {}), env }); ok('unknown provider refused', r.status === 400);
r = await onRequestPost({ request: req('?provider=openai', 'not json'), env }); ok('bad JSON refused', r.status === 400);
globalThis.fetch = async () => new Response('{"error":{"message":"account org-123 quota"}}', { status: 401 });
r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }), env }); const t = await r.text(); ok('provider error: status only, no account details', r.status === 401 && !t.includes('org-123'));
// Groq's 429 names the limit that was hit and when to come back: that (and nothing else of its text) reaches the app.
const GROQ_429 = (kind, what, wait) => `{"error":{"message":"Rate limit reached for model \`openai/gpt-oss-120b\` in organization \`org_01secretaccount\` service tier \`on_demand\` on ${what} (${kind}): Limit 8000, Used 6905, Requested 1500. Please try again in ${wait}. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing","type":"tokens","code":"rate_limit_exceeded"}}`;
const limited = async (body, headers = {}, status = 429) => {
    globalThis.fetch = async () => new Response(body, { status, headers });
    const res = await onRequestPost({ request: req('?provider=groq', { model: 'openai/gpt-oss-120b' }, { ...asOwnerH, 'cf-connecting-ip': '8.8.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) }), env });
    return { status: res.status, text: await res.text() };
};
let lim = await limited(GROQ_429('TPM', 'tokens per minute', '5.25s'), { 'retry-after': '2' });
let json = JSON.parse(lim.text);
ok('a 429 passes on WHICH limit, its numbers and the wait (the retry-after header wins over the text)', lim.status === 429 && json.error === 'upstream' && json.status === 429
    && JSON.stringify(json.rate) === '{"kind":"TPM","limit":8000,"used":6905,"requested":1500,"retryAfterSec":2}');
ok('... and nothing else of the provider text: no account name, no upgrade link', !lim.text.includes('org_01') && !lim.text.includes('console.groq.com') && !lim.text.includes('Rate limit reached'));
for (const [wait, seconds] of [['5.25s', 5.25], ['2m3.5s', 123.5], ['16m33.552s', 993.55], ['450ms', 0.45], ['1h2m3s', 3723], ['59s', 59]]) {
    lim = await limited(GROQ_429('RPD', 'requests per day', wait));
    ok(`the wait written as "${wait}" is ${seconds} s and the limit is the daily request one`, JSON.parse(lim.text).rate.retryAfterSec === seconds && JSON.parse(lim.text).rate.kind === 'RPD');
}
lim = await limited('quota exceeded', {}, 429);
ok('a 429 whose text cannot be read has no rate details, the status is still 429', lim.status === 429 && JSON.parse(lim.text).rate === undefined);
lim = await limited(GROQ_429('TPM', 'tokens per minute', '3s'), {}, 500);
ok('a 500 gets no rate details even if the text looks like a 429', lim.status === 502 && JSON.parse(lim.text).rate === undefined);
lim = await limited('{"error":{"message":"model not found"}}', {}, 404);
ok('a 404 keeps its status and shows no provider text', lim.status === 404 && !lim.text.includes('model not found'));
for (const model of ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'qwen/qwen3.8-27b']) {
    sent = null; globalThis.fetch = async (url, opt) => { sent = { url, opt, body: JSON.parse(opt.body) }; return new Response('{}'); };
    r = await onRequestPost({ request: req('?provider=groq', { model }, { ...asOwnerH, 'cf-connecting-ip': '7.7.7.7' }), env });
    ok(`the owner: ${model} reaches Groq (Groq keeps a separate limit per model)`, r.status === 200 && sent.body.model === model);
    sent = null; r = await onRequestPost({ request: req('?provider=groq', { model }, { origin: O, 'cf-connecting-ip': '7.7.7.7' }), env });
    ok(`a visitor: ${model} does not`, r.status === 503 && !sent);
}
for (const model of ['gpt-5.4', 'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-5.6-luna', 'gpt-5.6-terra']) {
    sent = null; globalThis.fetch = async (url, opt) => { sent = { url, opt, body: JSON.parse(opt.body) }; return new Response('{}'); };
    r = await onRequestPost({ request: req('?provider=openai', { model, max_output_tokens: 300 }, { origin: O, 'cf-connecting-ip': '6.6.6.6' }), env: { OPENAI_API_KEY: 'sk-proj-abcdefghijklmnopqrstuvwxyz' } });
    ok(`OpenAI ${model} is allowed`, r.status === 200 && sent.url.includes('api.openai.com') && sent.body.model === model && sent.body.store === false);
}
for (const model of ['gpt-5.5', 'gpt-4o', 'o3']) {   // gpt-5.6-luna is allowed now: in the free mini pool (help.openai.com, read 2026-12-19)
    sent = null; r = await onRequestPost({ request: req('?provider=openai', { model }, { origin: O, 'cf-connecting-ip': '6.6.6.6' }), env: { OPENAI_API_KEY: 'sk-proj-abcdefghijklmnopqrstuvwxyz' } });
    ok(`OpenAI ${model} is not allowed`, r.status === 400 && !sent);
}
const openaiErr = async (body, status) => {
    globalThis.fetch = async () => new Response(body, { status });
    const res = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4-mini' }, { origin: O, 'cf-connecting-ip': '5.5.5.' + Math.floor(Math.random() * 250) }), env: { OPENAI_API_KEY: 'sk-proj-abcdefghijklmnopqrstuvwxyz' } });
    return { status: res.status, text: await res.text() };
};
let oe = await openaiErr('{"error":{"message":"Unsupported value: \'reasoning.effort\' does not support \'none\' with this model. org-SECRET","type":"invalid_request_error","param":"reasoning.effort","code":"unsupported_value"}}', 400);
ok('an OpenAI 400 passes its machine code and parameter, not its text', oe.status === 400 && JSON.parse(oe.text).code === 'unsupported_value' && JSON.parse(oe.text).param === 'reasoning.effort' && !oe.text.includes('org-SECRET') && !oe.text.includes('Unsupported'));
oe = await openaiErr('{"error":{"message":"You exceeded your current quota, org-SECRET","type":"insufficient_quota","code":"insufficient_quota"}}', 429);
ok('an OpenAI quota refusal says insufficient_quota', oe.status === 429 && JSON.parse(oe.text).code === 'insufficient_quota' && !oe.text.includes('org-SECRET'));
oe = await openaiErr('{"error":{"message":"x","code":"Has Spaces <b>org-1</b>","param":"a b"}}', 400);
ok('a code or param that does not look like one is dropped', oe.status === 400 && JSON.parse(oe.text).code === undefined && JSON.parse(oe.text).param === undefined);
globalThis.fetch = async () => new Response('{}');
let last; for (let i = 0; i < 45; i++) last = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }, { origin: O, 'cf-connecting-ip': '9.9.9.9' }), env });
ok('more than 40 requests a minute from one IP -> 429', last.status === 429);
sent = null; globalThis.fetch = async (url, opt) => { sent = { url }; return new Response('{}'); };
r = await onRequestPost({ request: new Request('https://pirate.example/api/ai?provider=openai', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://pirate.example', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ model: 'gpt-5.4' }) }), env });
ok('a copied deployment on a foreign host is refused (the shared key never reaches a pirate copy)', r.status === 403 && !sent);
// ---- the owner (functions/_owner.js): the same app, without the server's limits; everyone else exactly as above
const oenv = env;
const asOwner = (body, h = {}) => onRequestPost({ request: req('?provider=groq', body, { origin: O, cookie: OWNER, 'cf-connecting-ip': '9.9.9.9', ...h }), env: oenv });
globalThis.fetch = async (url, opt) => { sent = { url, body: JSON.parse(opt.body) }; return new Response('{}'); };
let st = new Set(); for (let i = 0; i < 60; i++) st.add((await asOwner({ model: 'openai/gpt-oss-120b' })).status);
ok('the owner: no rate limit (60 requests a minute from the IP that strangers already used up)', st.size === 1 && st.has(200));
sent = null; r = await asOwner({ model: 'llama-huge', max_completion_tokens: 99999 });
ok('the owner: any model, and the reply budget the app asked for', r.status === 200 && sent.body.model === 'llama-huge' && sent.body.max_completion_tokens === 99999);
sent = null; r = await onRequestPost({ request: req('?provider=openai', { model: 'gpt-5.4' }, { origin: O, cookie: 'reader_owner=' + '0'.repeat(64), 'cf-connecting-ip': '9.9.9.9' }), env: oenv });
ok('a made-up owner cookie gets the usual limits (still rate limited)', r.status === 429 && !sent);
sent = null; r = await onRequestPost({ request: req('?provider=groq', { model: 'openai/gpt-oss-120b' }, { origin: 'https://evil.example', cookie: OWNER }), env: oenv });
ok('the owner\'s cookie from another site\'s page is refused (Origin still checked)', r.status === 403 && !sent);
const noOwnerEnv = { ...env, OWNER_KEY: '' };
sent = null; r = await onRequestPost({ request: req('?provider=openai', { model: 'llama-huge' }, { origin: O, cookie: OWNER, 'cf-connecting-ip': '4.4.4.4' }), env: noOwnerEnv });
ok('no OWNER_KEY on the site: nobody is the owner, the usual model list holds', r.status === 400 && !sent);
sent = null; r = await onRequestPost({ request: req('?provider=groq', { model: 'openai/gpt-oss-120b' }, { origin: O, cookie: OWNER, 'cf-connecting-ip': '4.4.4.4' }), env: noOwnerEnv });
ok('... and the site\'s Groq key serves nobody', r.status === 503 && !sent);
// ---- OpenRouter (owner, 2026-12-16): gpt-oss-120b with Crusoe first, the owner's paid key only ----
const ORKEY = 'sk-or-v1-' + 'a1'.repeat(32);
const orEnv = { ...env, OPENROUTER_API_KEY: ' ' + ORKEY + '\n' };
ok('GET for a visitor: no OpenRouter even when the site has its key', JSON.parse(await get(orEnv)).openrouter === false);
ok('GET for the owner: OpenRouter, and its key looks like one', JSON.parse(await get(orEnv, { cookie: OWNER })).openrouter === true && JSON.parse(await get(orEnv, { cookie: OWNER })).format.openrouter === true);
ok('a Groq key stored as OPENROUTER_API_KEY is reported as the wrong format', JSON.parse(await get({ ...orEnv, OPENROUTER_API_KEY: 'gsk_TESTabcdefghijklmnopqrstuvwxyz' }, { cookie: OWNER })).format.openrouter === false);
globalThis.fetch = async (url, opt) => { sent = { url, opt, body: JSON.parse(opt.body) }; return new Response('{"choices":[]}', { headers: { 'content-type': 'application/json' } }); };
sent = null; r = await onRequestPost({ request: req('?provider=openrouter', { model: 'openai/gpt-oss-120b', max_tokens: 300 }, { origin: O, 'cf-connecting-ip': '3.3.3.1' }), env: orEnv });
ok('a visitor\'s OpenRouter request: 503 like no key, nothing is spent', r.status === 503 && !sent);
sent = null; r = await onRequestPost({ request: req('?provider=openrouter', { model: 'openai/gpt-oss-120b', max_tokens: 300, messages: [],
    provider: { order: ['cerebras'], allow_fallbacks: true }, reasoning_format: 'hidden', models: ['openai/gpt-5.5'], plugins: [{ id: 'web' }], tools: [1] }, asOwnerH), env: orEnv });
ok('the owner\'s request goes to OpenRouter with the server key (trimmed)', r.status === 200 && sent.url === 'https://openrouter.ai/api/v1/chat/completions' && sent.opt.headers.authorization === 'Bearer ' + ORKEY);
ok('... routed by the SERVER: Crusoe first, fallbacks allowed under the price cap, slow ones last', JSON.stringify(sent.body.provider) === '{"order":["crusoe"],"allow_fallbacks":true,"max_price":{"prompt":0.4,"completion":0.8},"preferred_min_throughput":150}');
ok('... the request\'s own routing, model fallbacks, plugins, tools and Groq\'s reasoning_format are dropped', !('models' in sent.body) && !('plugins' in sent.body) && !('tools' in sent.body) && !('reasoning_format' in sent.body) && sent.body.max_tokens === 300);
// Without the owner there is no OpenRouter at all; were it ever shared, its budget field would be capped like the others (max_tokens).
sent = null; r = await onRequestPost({ request: req('?provider=openrouter', { model: 'openai/gpt-oss-120b' }, asOwnerH), env });
ok('no OPENROUTER_API_KEY on the site: 503, nothing sent (the app then stays on Groq)', r.status === 503 && !sent);
globalThis.fetch = async () => new Response('{"error":{"code":402,"message":"Insufficient credits. Account user_SECRET","metadata":{"limit_source":"key"}}}', { status: 402 });
r = await onRequestPost({ request: req('?provider=openrouter', { model: 'openai/gpt-oss-120b' }, asOwnerH), env: orEnv }); const ot = await r.text();
ok('OpenRouter out of credit: 402 reaches the app, no account details', r.status === 402 && JSON.parse(ot).status === 402 && !ot.includes('SECRET') && !ot.includes('Insufficient'));
// ---- Crusoe directly (owner, 2026-12-17): the same gpt-oss-120b from Crusoe's own endpoint, the owner's paid key only ----
const CRKEY = 'cr-TEST' + 'b2'.repeat(24);
const crEnv = { ...env, CRUSOE_API_KEY: ' ' + CRKEY + '\n' };
ok('GET for a visitor: no Crusoe even when the site has its key', JSON.parse(await get(crEnv)).crusoe === false);
ok('GET for the owner: Crusoe, and its key looks like one', JSON.parse(await get(crEnv, { cookie: OWNER })).crusoe === true && JSON.parse(await get(crEnv, { cookie: OWNER })).format.crusoe === true);
ok('a Groq or OpenRouter key stored as CRUSOE_API_KEY is reported as the wrong format',
    JSON.parse(await get({ ...crEnv, CRUSOE_API_KEY: 'gsk_TESTabcdefghijklmnopqrstuvwxyz' }, { cookie: OWNER })).format.crusoe === false
    && JSON.parse(await get({ ...crEnv, CRUSOE_API_KEY: ORKEY }, { cookie: OWNER })).format.crusoe === false
    && JSON.parse(await get({ ...crEnv, CRUSOE_API_KEY: 'short key' }, { cookie: OWNER })).format.crusoe === false);
globalThis.fetch = async (url, opt) => { sent = { url, opt, body: JSON.parse(opt.body) }; return new Response('{"choices":[]}', { headers: { 'content-type': 'application/json' } }); };
sent = null; r = await onRequestPost({ request: req('?provider=crusoe', { model: 'openai/gpt-oss-120b', max_tokens: 300 }, { origin: O, 'cf-connecting-ip': '3.3.3.2' }), env: crEnv });
ok('a visitor\'s Crusoe request: 503 like no key, nothing is spent', r.status === 503 && !sent);
sent = null; r = await onRequestPost({ request: req('?provider=crusoe', { model: 'openai/gpt-oss-120b', max_tokens: 300, reasoning_effort: 'low', messages: [],
    provider: { order: ['x'] }, reasoning_format: 'hidden', models: ['openai/gpt-5.5'], plugins: [{ id: 'web' }], tools: [1] }, asOwnerH), env: crEnv });
ok('the owner\'s request goes straight to Crusoe with the server key (trimmed)', r.status === 200 && sent.url === 'https://api.inference.crusoecloud.com/v1/chat/completions' && sent.opt.headers.authorization === 'Bearer ' + CRKEY);
ok('... with OpenRouter\'s and Groq\'s own fields and tools dropped, reasoning_effort and the budget kept', !('provider' in sent.body) && !('models' in sent.body) && !('plugins' in sent.body)
    && !('tools' in sent.body) && !('reasoning_format' in sent.body) && sent.body.reasoning_effort === 'low' && sent.body.max_tokens === 300);
sent = null; r = await onRequestPost({ request: req('?provider=crusoe', { model: 'openai/gpt-oss-120b' }, asOwnerH), env });
ok('no CRUSOE_API_KEY on the site: 503, nothing sent (the app then stays on OpenRouter or Groq)', r.status === 503 && !sent);
globalThis.fetch = async () => new Response('{"error":{"code":"insufficient_balance","message":"Account org_SECRET has no credit"}}', { status: 402 });
r = await onRequestPost({ request: req('?provider=crusoe', { model: 'openai/gpt-oss-120b' }, asOwnerH), env: crEnv }); const ct = await r.text();
ok('Crusoe out of credit: 402 reaches the app with its code, no account details', r.status === 402 && JSON.parse(ct).status === 402 && JSON.parse(ct).code === 'insufficient_balance' && !ct.includes('SECRET'));
// ---- Gemini (owner, 2026-12-18): the owner's own Google AI Studio key, native generateContent, owner only ----
const GMKEY = 'AIzaTEST' + 'c3'.repeat(16);
const gmEnv = { ...env, GEMINI_API_KEY: ' ' + GMKEY + '\n' };
ok('GET for a visitor: no Gemini even when the site has its key', JSON.parse(await get(gmEnv)).gemini === false && JSON.parse(await get(gmEnv)).format.gemini === false);
ok('GET for the owner: Gemini, and its key looks like one', JSON.parse(await get(gmEnv, { cookie: OWNER })).gemini === true && JSON.parse(await get(gmEnv, { cookie: OWNER })).format.gemini === true);
ok('an OpenAI key stored as GEMINI_API_KEY is reported as the wrong format', JSON.parse(await get({ ...gmEnv, GEMINI_API_KEY: OPENAI_KEY }, { cookie: OWNER })).format.gemini === false);
ok('a Google key with dots (newer format) still looks like a Gemini key', JSON.parse(await get({ ...gmEnv, GEMINI_API_KEY: 'AQ.Ab8RN6' + 'k_x-'.repeat(10) }, { cookie: OWNER })).format.gemini === true);
ok('a Groq key stored as GEMINI_API_KEY is reported as the wrong format', JSON.parse(await get({ ...gmEnv, GEMINI_API_KEY: 'gsk_' + 'a'.repeat(40) }, { cookie: OWNER })).format.gemini === false);
ok('a short scrap stored as GEMINI_API_KEY is reported as the wrong format', JSON.parse(await get({ ...gmEnv, GEMINI_API_KEY: 'AIza123' }, { cookie: OWNER })).format.gemini === false);
globalThis.fetch = async (url, opt) => { sent = { url, opt, body: JSON.parse(opt.body) }; return new Response('{"candidates":[]}', { headers: { 'content-type': 'application/json' } }); };
const gmBody = { model: 'gemini-3.5-flash-lite', contents: [{ parts: [{ text: 'x' }] }], generationConfig: { maxOutputTokens: 300 }, tools: [1] };
sent = null; r = await onRequestPost({ request: req('?provider=gemini', gmBody, { origin: O, 'cf-connecting-ip': '3.3.3.3' }), env: gmEnv });
ok('a visitor\'s Gemini request: 503 like no key, nothing is spent', r.status === 503 && !sent);
sent = null; r = await onRequestPost({ request: req('?provider=gemini', gmBody, { origin: O, cookie: 'reader_owner=' + '0'.repeat(64), 'cf-connecting-ip': '3.3.3.4' }), env: gmEnv });
ok('a made-up owner cookie gets no Gemini either', r.status === 503 && !sent);
sent = null; r = await onRequestPost({ request: req('?provider=gemini', gmBody, asOwnerH), env: gmEnv });
ok('the owner\'s request goes to Google with the model in the URL and the key in x-goog-api-key (trimmed)', r.status === 200
    && sent.url === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent' && sent.opt.headers['x-goog-api-key'] === GMKEY && !sent.opt.headers.authorization);
ok('... with model and tools taken out of the body, the rest kept', !('model' in sent.body) && !('tools' in sent.body) && sent.body.generationConfig.maxOutputTokens === 300);
sent = null; r = await onRequestPost({ request: req('?provider=gemini', { ...gmBody, model: 'gemini-3.6-flash', stream: true }, asOwnerH), env: gmEnv });
ok('a streamed request goes to streamGenerateContent with SSE', r.status === 200 && sent.url.endsWith('/gemini-3.6-flash:streamGenerateContent?alt=sse') && !('stream' in sent.body));
for (const model of ['../../files', 'gemini-x/../y', 'gpt-5.4', 'gemini-3.6-flash:generateContent?key=1', 'tunedModels/x']) {
    sent = null; r = await onRequestPost({ request: req('?provider=gemini', { ...gmBody, model }, asOwnerH), env: gmEnv });
    ok(`the owner cannot steer the Google URL with model ${model}`, r.status === 400 && !sent);
}
sent = null; r = await onRequestPost({ request: req('?provider=gemini', gmBody, asOwnerH), env });
ok('no GEMINI_API_KEY on the site: 503, nothing sent', r.status === 503 && !sent);
globalThis.fetch = async () => new Response('{"error":{"code":429,"message":"Quota exceeded for project 123SECRET","status":"RESOURCE_EXHAUSTED"}}', { status: 429 });
r = await onRequestPost({ request: req('?provider=gemini', gmBody, asOwnerH), env: gmEnv }); const gt = await r.text();
ok('Gemini quota refusal: 429 reaches the app, no project details', r.status === 429 && !gt.includes('SECRET'));
console.log('ALL SHARED AI PROXY CHECKS PASSED');
// The owner's sign-in (functions/_owner.js, functions/api/owner.js) is checked here too: CI runs this file (.github is protected).
await import('./owner_gate_test.mjs');
// The usage meter (functions/_meter.js, used by functions/api/ai.js and functions/api/meter.js) is checked here too, for the same reason.
await import('./usage_meter_test.mjs');
