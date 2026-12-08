// Unit test of /api/pronounce (functions/api/pronounce.js): who may check (the owner; others only within the trial), what
// goes to Azure (the key, the language, the base64 parameters, the WAV), and what comes back to the «Вимова» game.
// Also: /api/speech/speak with {engine:'azure'} tries Microsoft's voice first, for the owner only.
// Run: node tests/pronounce_proxy_test.mjs
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';

const ok = (name, cond, extra = '') => { if (!cond) { console.error('FAIL', name, extra); process.exit(1); } console.log('PASS', name); };
const api = await loadFunction('api/pronounce.js');
const OWNER = await ownerCookie();
const O = 'https://ai-ebook-reader.uk';
function kv() { const m = new Map(); return { m, async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, String(v)); } }; }
const baseEnv = (extra = {}) => ({ OWNER_KEY, AZURE_SPEECH_KEY: 'azure-test-key', AZURE_SPEECH_REGION: 'westeurope', ...extra });
function wav(seconds = 2) {
    const n = Math.round(seconds * 16000), b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); w(8, 'WAVE'); w(12, 'fmt '); w(36, 'data');
    return b;
}
const AZURE_OK = { RecognitionStatus: 'Success', DisplayText: 'Bonjour le monde.', NBest: [{ Display: 'Bonjour le monde.',
    PronunciationAssessment: { AccuracyScore: 81.4, FluencyScore: 90, CompletenessScore: 100, PronScore: 84.6 },
    Words: [
        { Word: 'bonjour', Offset: 1000000, Duration: 4500000, PronunciationAssessment: { AccuracyScore: 95, ErrorType: 'None' }, Phonemes: [{ Phoneme: '', PronunciationAssessment: { AccuracyScore: 97 } }, { Phoneme: '', PronunciationAssessment: { AccuracyScore: 92 } }] },
        { Word: 'le', PronunciationAssessment: { AccuracyScore: 0, ErrorType: 'Omission' } },
        { Word: 'monde', PronunciationAssessment: { AccuracyScore: 52, ErrorType: 'Mispronunciation' }, Phonemes: [{ Phoneme: 'm', PronunciationAssessment: { AccuracyScore: 40, NBestPhonemes: [{ Phoneme: 'n', Score: 80 }] } }] }
    ] }] };
let sent = null, azureReply = () => new Response(JSON.stringify(AZURE_OK), { headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init) => { sent = { url: String(url), init }; return azureReply(); };
const get = (headers = {}, env = baseEnv()) => api.onRequestGet({ request: new Request(O + '/api/pronounce', { headers }), env }).then(r => r.json());
const post = ({ headers = {}, env = baseEnv(), body = wav(), lang = 'fr', ref = 'Bonjour le monde.' } = {}) =>
    api.onRequestPost({ request: new Request(`${O}/api/pronounce?lang=${lang}&ref=${encodeURIComponent(ref)}`, { method: 'POST',
        headers: { origin: O, 'content-type': 'audio/wav', 'cf-connecting-ip': '203.0.113.7', ...headers }, body }), env });

// ---- who sees and who may check
let s = await get({ cookie: OWNER });
ok('GET for the owner: visible and available, no trial', s.visible && s.available && s.owner && s.trial === null);
ok('... live checks while speaking: on for the owner', s.live === true);
s = await get();
ok('GET for anyone else, no trial switched on: hidden', !s.visible && !s.available && !s.owner && !s.live);
s = await get({}, baseEnv({ PRONOUNCE_TRIAL_PER_DAY: '3', SYNC: kv() }));
ok('GET with the trial on: visible, 3 left today', s.visible && s.available && s.trial.perDay === 3 && s.trial.left === 3);
s = await get({ cookie: OWNER }, { OWNER_KEY });
ok('no Azure key on the site: hidden even for the owner', !s.visible && !s.configured);
let r = await post();
ok('a check by a visitor without the trial: 403 owner_only, Azure not asked', r.status === 403 && (await r.json()).error === 'owner_only');
sent = null;
r = await post({ headers: { cookie: OWNER, origin: 'https://evil.example' } });
ok('from another site\'s page: refused', r.status === 403 && sent === null);

// ---- the owner's check
sent = null;
r = await post({ headers: { cookie: OWNER } });
let d = await r.json();
ok('the owner\'s check: 200 and the shaped result', r.status === 200 && d.ok && d.lang === 'fr-FR' && d.scores.pron === 85 && d.scores.accuracy === 81 && d.words.length === 3, JSON.stringify(d));
ok('... word timings in ms from the start of the recording (Azure: 100-ns ticks); none for a skipped word',
    d.words[0].offset === 100 && d.words[0].duration === 450 && d.words[1].offset === null, JSON.stringify(d.words[0]));
ok('... words: error types and sounds come through', d.words[1].error === 'Omission' && d.words[2].error === 'Mispronunciation' && d.words[2].phonemes[0].said === 'n' && d.words[0].phonemes.length === 2);
ok('... sent to the region\'s speech host, fr-FR, detailed', sent.url.startsWith('https://westeurope.stt.speech.microsoft.com/') && /language=fr-FR/.test(sent.url) && /format=detailed/.test(sent.url));
const h = new Headers(sent.init.headers);
ok('... with the key from the secret (never from the browser)', h.get('ocp-apim-subscription-key') === 'azure-test-key');
const params = JSON.parse(Buffer.from(h.get('pronunciation-assessment'), 'base64').toString('utf8'));
ok('... parameters: the sentence, 100-point, phonemes, miscue', params.ReferenceText === 'Bonjour le monde.' && params.GradingSystem === 'HundredMark' && params.Granularity === 'Phoneme' && params.EnableMiscue === 'True' && !params.PhonemeAlphabet);
ok('... the seconds billed', d.seconds === 2);
await post({ headers: { cookie: OWNER }, lang: 'en', ref: 'Good morning, café!' });
const pe = JSON.parse(Buffer.from(new Headers(sent.init.headers).get('pronunciation-assessment'), 'base64').toString('utf8'));
ok('English: en-US with IPA names and what was said instead; non-ASCII text survives base64', /language=en-US/.test(sent.url) && pe.PhonemeAlphabet === 'IPA' && pe.NBestPhonemeCount === 3 && pe.ReferenceText === 'Good morning, café!');
r = await post({ headers: { cookie: OWNER }, lang: 'fr-ca', ref: 'Je demeure à Montréal.' }); d = await r.json();
ok('Québec French (lang=fr-ca): scored against fr-CA', r.status === 200 && d.lang === 'fr-CA' && /language=fr-CA/.test(sent.url), sent.url);
await post({ headers: { cookie: OWNER }, lang: 'FR' });
ok('... plain fr (any case) stays fr-FR', /language=fr-FR/.test(sent.url), sent.url);

// ---- live (partial=1): the owner only, never a trial check
const post2 = (q, headers, env) => api.onRequestPost({ request: new Request(`${O}/api/pronounce?lang=fr&ref=Bonjour&${q}`, { method: 'POST',
    headers: { origin: O, 'content-type': 'audio/wav', 'cf-connecting-ip': '203.0.113.50', ...headers }, body: wav() }), env });
sent = null;
r = await post2('partial=1', {}, baseEnv({ PRONOUNCE_TRIAL_PER_DAY: '3', SYNC: kv() }));
ok('a live check by a trial visitor: 403, Azure not asked', r.status === 403 && sent === null);
r = await post2('partial=1', { cookie: OWNER }, baseEnv());
ok('a live check by the owner: answered', r.status === 200 && (await r.json()).ok);
let n429 = 0;
azureReply = () => (++n429 === 1 ? new Response('busy', { status: 429 }) : new Response(JSON.stringify(AZURE_OK), { headers: { 'content-type': 'application/json' } }));
r = await post({ headers: { cookie: OWNER } });
ok('Azure busy for a moment (free tier: one at a time): one retry, then the answer', r.status === 200 && n429 === 2);
azureReply = () => new Response(JSON.stringify(AZURE_OK), { headers: { 'content-type': 'application/json' } });

// ---- bad input
r = await post({ headers: { cookie: OWNER }, lang: 'de' });
ok('a language other than fr/en: 400', r.status === 400);
r = await post({ headers: { cookie: OWNER }, ref: 'x'.repeat(401) });
ok('a reference over 400 characters: 400', r.status === 400);
r = await post({ headers: { cookie: OWNER }, body: new Uint8Array(20000) });
ok('not a WAV: 400', r.status === 400 && (await r.json()).error === 'bad_audio');
r = await post({ headers: { cookie: OWNER }, body: wav(31) });
ok('over 30 seconds: 413', r.status === 413);
azureReply = () => new Response('quota', { status: 429 });
r = await post({ headers: { cookie: OWNER } });
ok('Azure out of free hours: 429 quota', r.status === 429 && (await r.json()).error === 'quota');
azureReply = () => new Response(JSON.stringify({ RecognitionStatus: 'NoMatch' }), { headers: { 'content-type': 'application/json' } });
r = await post({ headers: { cookie: OWNER } });
d = await r.json();
ok('nothing heard: ok false, NoMatch', r.status === 200 && d.ok === false && d.status === 'NoMatch');
azureReply = () => new Response(JSON.stringify(AZURE_OK), { headers: { 'content-type': 'application/json' } });

// ---- the trial
const store = kv(), tEnv = baseEnv({ PRONOUNCE_TRIAL_PER_DAY: '2', PRONOUNCE_TRIAL_MONTH_MIN: '1', SYNC: store });
r = await post({ env: tEnv }); d = await r.json();
ok('trial check 1: allowed, 1 left', r.status === 200 && d.trial.left === 1, JSON.stringify(d));
r = await post({ env: tEnv }); d = await r.json();
ok('trial check 2: allowed, 0 left', r.status === 200 && d.trial.left === 0);
r = await post({ env: tEnv });
ok('trial check 3 the same day: 403 trial_over', r.status === 403 && (await r.json()).error === 'trial_over');
r = await post({ env: tEnv, headers: { 'cf-connecting-ip': '198.51.100.4' } });
ok('another visitor still has checks', r.status === 200);
ok('the visitor\'s IP is never stored, only a hash', [...store.m.keys()].every(k => !k.includes('203.0.113.7') && !k.includes('198.51.100.4')));
const s2 = kv(), mEnv = baseEnv({ PRONOUNCE_TRIAL_PER_DAY: '50', PRONOUNCE_TRIAL_MONTH_MIN: '1', SYNC: s2 });
for (let i = 0; i < 2; i++) await post({ env: mEnv, body: wav(30), headers: { 'cf-connecting-ip': '192.0.2.' + i } });
r = await post({ env: mEnv, headers: { 'cf-connecting-ip': '192.0.2.99' } });
ok('the trial\'s shared monthly minutes used up: nobody else on the trial', r.status === 403);
r = await post({ env: mEnv, headers: { cookie: OWNER } });
ok('... the owner still checks', r.status === 200);
s = await get({ cookie: OWNER }, mEnv);
ok('the owner sees this month\'s seconds against the free 5 hours', s.month && s.month.usedSec >= 62 && s.month.freeSec === 18000, JSON.stringify(s));

// ---- the voice: Microsoft first for the owner when asked
const speech = await loadFunction('api/speech/[[path]].js');
let calls = [];
globalThis.fetch = async (url) => { calls.push(String(url)); return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } }); };
const say = (headers, body) => speech.onRequest({ request: new Request(O + '/api/speech/speak', { method: 'POST', headers: { origin: O, 'content-type': 'application/json', ...headers }, body }),
    env: { SPEECH_TUNNEL_URL: 'https://tunnel.example', SPEECH_TOKEN: 't', OWNER_KEY, AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' }, params: { path: ['speak'] } });
r = await say({ cookie: OWNER }, '{"text":"bonjour tout le monde","lang":"fr","engine":"azure"}');
ok('owner + engine azure: Microsoft\'s voice first', r.headers.get('x-speech-engine') === 'azure' && calls[0].includes('tts.speech.microsoft.com'), calls.join());
let ssml = '';
globalThis.fetch = async (url, init) => { calls.push(String(url)); ssml = String(init && init.body || ''); return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } }); };
calls = [];
r = await say({ cookie: OWNER }, '{"text":"je demeure à Montréal","lang":"fr","engine":"azure","accent":"CA"}');
ok('accent CA: a Québec voice, Québec French in the SSML', r.headers.get('x-speech-voice') === 'fr-CA-SylvieNeural' && ssml.includes('xml:lang="fr-CA"'), ssml);
r = await say({ cookie: OWNER }, '{"text":"je demeure à Paris","lang":"fr","engine":"azure"}');
ok('... no accent: the usual French voice', r.headers.get('x-speech-voice') === 'fr-FR-DeniseNeural', r.headers.get('x-speech-voice'));
r = await say({ cookie: OWNER }, '{"text":"grenouille","lang":"fr","engine":"azure","accent":"CA","slow":true}');
ok('slow: the word at a slower rate (prosody in the SSML), the Québec voice kept', ssml.includes('<prosody rate="-35%">grenouille</prosody>') && r.headers.get('x-speech-voice') === 'fr-CA-SylvieNeural', ssml);
r = await say({ cookie: OWNER }, '{"text":"grenouille","lang":"fr","engine":"azure","accent":"CA"}');
ok('... not slow: no prosody', !ssml.includes('prosody'), ssml);
calls = [];
r = await say({}, '{"text":"bonjour encore une fois","lang":"fr","engine":"azure"}');
ok('anyone else asking for azure: our own computer first as usual', calls[0].startsWith('https://tunnel.example'), calls.join());
calls = [];
globalThis.fetch = async (url) => { calls.push(String(url)); return String(url).includes('microsoft') ? new Response('quota', { status: 429 }) : new Response(new Uint8Array([1]), { headers: { 'content-type': 'audio/wav' } }); };
r = await say({ cookie: OWNER }, '{"text":"une phrase nouvelle","lang":"fr","engine":"azure"}');
ok('Microsoft\'s month used up: falls through to our own computer', r.status === 200 && calls.some(u => u.startsWith('https://tunnel.example')), calls.join());
console.log('ALL PRONOUNCE CHECKS PASSED');
