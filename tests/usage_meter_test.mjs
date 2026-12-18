// Unit test of the usage meter (functions/_meter.js) through the shared-AI-key proxy (functions/api/ai.js) and /api/meter, on a real
// SQLite standing in for Cloudflare D1 (tests/d1_fake.mjs), with the provider mocked. Run: node tests/usage_meter_test.mjs (CI runs it from
// tests/shared_ai_proxy_test.mjs: .github is protected).
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';
import { fakeD1 } from './d1_fake.mjs';
const { onRequestPost } = await loadFunction('api/ai.js');
const meterApi = await loadFunction('api/meter.js');
const M = await loadFunction('_meter.js');
const ok = (name, cond) => { if (!cond) { console.log('FAIL', name); process.exit(1); } console.log('PASS', name); };

const O = 'https://ai-ebook-reader.pages.dev';
const OWNER = await ownerCookie();
const OPENAI_KEY = 'sk-proj-abcdefghijklmnopqrstuvwxyz';
const CRUSOE_KEY = 'crusoe-abcdefghijklmnopqrstuvwxyz0123';
// A reply of OpenAI's Responses API with its usage: 1000 tokens in (200 of them cached), 100 out.
const USAGE = { input_tokens: 1000, input_tokens_details: { cached_tokens: 200 }, output_tokens: 100, total_tokens: 1100 };
let calls = 0, replyText = JSON.stringify({ output_text: 'bonjour', usage: USAGE }), replyType = 'application/json';
globalThis.fetch = async () => { calls++; return new Response(replyText, { headers: { 'content-type': replyType } }); };
const waits = [];
// The proxy's per-IP rate limit lives in the module, shared with the other proxy tests that run before this one: this run's IPs are its own.
const RUN = 'run' + Math.floor(Math.random() * 1e9) + '-';
const post = async (env, { task = 'translation', page = '', cookie = '', ip = '1.2.3.4', provider = 'openai', model = 'gpt-5.4', stream = false } = {}) => {
    const h = { origin: O, 'content-type': 'application/json', 'cf-connecting-ip': RUN + ip, 'x-ai-task': task };
    if (page) h['x-ai-page'] = page;
    if (cookie) h.cookie = cookie;
    const res = await onRequestPost({ env, waitUntil: p => waits.push(p),
        request: new Request(O + '/api/ai?provider=' + provider, { method: 'POST', headers: h, body: JSON.stringify({ model, input: 'x', stream }) }) });
    const text = await res.text();
    await Promise.all(waits.splice(0));
    return { status: res.status, text, json: (() => { try { return JSON.parse(text); } catch (e) { return null; } })(), cookie: res.headers.get('set-cookie') || '' };
};
const deviceCookie = r => (/reader_device=([0-9a-f]{32})/.exec(r.cookie) || [])[0] || '';
const meterGet = async (env, cookie = '') => (await meterApi.onRequestGet({ env, request: new Request(O + '/api/meter', { headers: cookie ? { cookie } : {} }) })).json();

// ---- No D1 bound: exactly as before ----
const plain = { OPENAI_API_KEY: OPENAI_KEY, OWNER_KEY };
let r = await post(plain);
ok('no DB: the request goes through, no device cookie, no counting', r.status === 200 && r.cookie === '' && calls === 1);
for (let i = 0; i < 8; i++) r = await post(plain);
ok('no DB: no free limit at all', r.status === 200);
ok('/api/meter without a DB says so', JSON.stringify(await meterGet(plain)) === '{"metered":false}');

// ---- With D1 ----
const env = { OPENAI_API_KEY: OPENAI_KEY, CRUSOE_API_KEY: CRUSOE_KEY, OWNER_KEY, DB: await fakeD1() };
calls = 0;
r = await post(env);
const dev = deviceCookie(r);
ok('a new visitor gets a device number cookie (HttpOnly, Secure) and an answer', r.status === 200 && !!dev && /HttpOnly/.test(r.cookie) && /Secure/.test(r.cookie) && r.json.output_text === 'bonjour');
for (let i = 0; i < 4; i++) r = await post(env, { cookie: dev });
ok('five translation taps a day pass, the cookie is not set again', r.status === 200 && r.cookie === '' && calls === 5);
r = await post(env, { cookie: dev });
ok('the sixth tap is refused before the provider: 402 limit/taps', r.status === 402 && r.json.error === 'limit' && r.json.reason === 'taps' && calls === 5);
r = await post(env, { cookie: dev, task: 'ask' });
ok('other AI requests have their own allowance', r.status === 200);
let s = await meterGet(env, dev);
ok('/api/meter shows this device what is left', s.metered && !s.owner && s.status.taps.used === 5 && s.status.taps.limit === 5 && s.status.other.used === 1 && s.status.pages.used === 0);

// Pages: three once per device; the parts of one page count once.
const pages = ['a1b2c3d4e5f60718', 'b1b2c3d4e5f60718', 'c1b2c3d4e5f60718', 'd1b2c3d4e5f60718'];
for (const p of pages.slice(0, 3)) for (let part = 0; part < 3; part++) r = await post(env, { cookie: dev, task: 'page_translation', page: p });
ok('three pages, each in three parts, all pass', r.status === 200);
r = await post(env, { cookie: dev, task: 'page_translation', page: pages[3] });
ok('a fourth page is refused: limit/pages', r.status === 402 && r.json.reason === 'pages');
r = await post(env, { cookie: dev, task: 'page_translation', page: pages[0] });
ok('a part of a page already counted still passes («Дописати»)', r.status === 200);

// Cost: priced from the provider's own usage.
ok('cost of one gpt-5.4 reply: 800×2.5 + 200×0.25 + 100×15 micro-dollars', M.costMicro('openai', 'gpt-5.4', M.parseUsage(replyText)) === 2000 + 50 + 1500);
ok('an unknown model is priced like the dearest of its provider', M.costMicro('openai', 'gpt-9', { input: 1e6, output: 0 }) === 2.5e6);
ok('Gemini usage is read', JSON.stringify(M.parseUsage('{"usageMetadata":{"promptTokenCount":10,"candidatesTokenCount":5,"thoughtsTokenCount":2}}')) === '{"input":10,"output":7,"cached":0}');
ok('Chat Completions usage is read', M.parseUsage('{"usage":{"prompt_tokens":7,"completion_tokens":3}}').output === 3);
const sse = 'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"hi"}\n\nevent: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":40,"output_tokens":9}}}\n\n';
ok('an OpenAI event stream: the usage of response.completed', JSON.stringify(M.parseUsage(sse)) === '{"input":40,"output":9,"cached":0}');
ok('a stream without usage: estimated, pictures left out', M.estimateUsage('abcd'.repeat(10) + 'data:image/png;base64,' + 'A'.repeat(4000), 'x'.repeat(8)).input === 10);

// A streamed reply reaches the app whole and is counted.
replyText = sse; replyType = 'text/event-stream';
const dev2 = deviceCookie(await post(env, { ip: '5.6.7.8', task: 'ask', stream: true }));
r = await post(env, { cookie: dev2, task: 'ask', stream: true });
ok('a stream passes through unchanged', r.status === 200 && r.text === sse);
replyText = JSON.stringify({ output_text: 'bonjour', usage: USAGE }); replyType = 'application/json';

// Money: a device's own day, then all visitors together.
const env2 = { ...env, DB: await fakeD1() };
replyText = JSON.stringify({ output_text: 'x', usage: { input_tokens: 0, output_tokens: 16000 } });   // 16000 × $15/M = $0.24 a reply
const rich = deviceCookie(await post(env2, { task: 'ask', ip: '9.9.9.9' }));
r = await post(env2, { cookie: rich, task: 'ask', ip: '9.9.9.9' });
r = await post(env2, { cookie: rich, task: 'ask', ip: '9.9.9.9' });
ok('a device past its money for today is refused: limit/device', r.status === 402 && r.json.reason === 'device');
replyText = JSON.stringify({ output_text: 'x', usage: { input_tokens: 0, output_tokens: 34000 } });   // $0.51
await post(env2, { task: 'ask', ip: '9.9.9.8' });
r = await post(env2, { task: 'ask', ip: '9.9.9.7' });
ok('past the visitors\' money for the day nobody free goes on: limit/global', r.status === 402 && r.json.reason === 'global');
replyText = JSON.stringify({ output_text: 'bonjour', usage: USAGE });

// The owner: never stopped, always recorded.
calls = 0;
for (let i = 0; i < 12; i++) r = await post(env2, { cookie: OWNER, task: 'translation' });
ok('the owner is never limited, even past the global money', r.status === 200 && calls === 12);
r = await post(env2, { cookie: OWNER, provider: 'crusoe', model: 'openai/gpt-oss-120b' });
ok('the owner\'s Crusoe request goes through too', r.status === 200);
const own = await meterGet(env2, OWNER);
ok('/api/meter shows the owner the spend: owner and visitors apart, by model', own.owner === true && own.spend.today.owner > 0 && own.spend.today.visitors >= 0.5
    && own.spend.models.some(m => m.owner && m.provider === 'crusoe') && own.spend.models.some(m => !m.owner && m.model === 'gpt-5.4'));
ok('the owner\'s spend does not count toward the visitors\' limit', Math.abs(own.spend.today.owner - 12 * 0.00355 - M.costMicro('crusoe', '*', { input: 1000, cached: 200, output: 100 }) / 1e6) < 1e-9);

// New devices from one network: only the first NEW_DEVICES_PER_IP of a day get the free allowance.
const env3 = { ...env, DB: await fakeD1() };
for (let i = 0; i < M.NEW_DEVICES_PER_IP; i++) r = await post(env3, { ip: '7.7.7.7' });
ok(`${M.NEW_DEVICES_PER_IP} new devices from one IP pass`, r.status === 200);
r = await post(env3, { ip: '7.7.7.7' });
ok('one more new device from that IP today: limit/new_device', r.status === 402 && r.json.reason === 'new_device');
r = await post(env3, { ip: '7.7.7.8' });
ok('another IP is not affected', r.status === 200);

// A broken database stops visitors (never lets spending through uncounted), not the owner.
const broken = { ...env, DB: { prepare() { throw new Error('D1 down'); }, batch() { throw new Error('D1 down'); } } };
calls = 0;
r = await post(broken);
ok('database down: a visitor gets 503 meter, nothing sent to the provider', r.status === 503 && r.json.error === 'meter' && calls === 0);
r = await post(broken, { cookie: OWNER });
ok('database down: the owner still gets the answer', r.status === 200 && calls === 1);
ok('no IP is stored, only a hash', !JSON.stringify(await env3.DB.prepare('SELECT * FROM meter_device').all()).includes('7.7.7.7'));
