// Unit test of the owner's hidden sign-in: functions/_owner.js (who is the owner) and functions/api/owner.js (signing a
// device in and out). Run: node tests/owner_gate_test.mjs
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';

const ok = (name, cond, extra = '') => { if (!cond) { console.error('FAIL', name, extra); process.exit(1); } console.log('PASS', name); };
const gate = await loadFunction('_owner.js');
const env = { OWNER_KEY };
const OWNER = await ownerCookie();
const O = 'https://ai-ebook-reader.uk';

// ---- who is the owner
const req = (headers = {}) => new Request(O + '/api/ai', { headers });
ok('the cookie from /api/owner is the owner', await gate.isOwner(req({ cookie: 'a=1; ' + OWNER + '; b=2' }), env));
ok('no cookie: not the owner', !(await gate.isOwner(req(), env)));
ok('the password itself as a cookie is not the owner (the cookie carries a signature)', !(await gate.isOwner(req({ cookie: 'reader_owner=' + OWNER_KEY }), env)));
ok('the cookie never holds the password', !OWNER.includes(OWNER_KEY));
ok('a short OWNER_KEY (< 16 characters) is not used at all', !gate.ownerConfigured({ OWNER_KEY: 'short' }) && !(await gate.ownerToken({ OWNER_KEY: 'short' })));
ok('no OWNER_KEY: nobody is the owner, whatever the cookie', !(await gate.isOwner(req({ cookie: OWNER }), {})));
ok('a new OWNER_KEY signs every device out', !(await gate.isOwner(req({ cookie: OWNER }), { OWNER_KEY: 'another-password-0123456789' })));
const c = gate.ownerCookieHeader('v');
ok('the cookie: HttpOnly, Secure, SameSite=Strict, 400 days', /HttpOnly/.test(c) && /Secure/.test(c) && /SameSite=Strict/.test(c) && /Max-Age=34560000/.test(c), c);

// ---- /api/owner
const api = await loadFunction('api/owner.js');
const post = (body, headers = { origin: O }, e = env) => api.onRequestPost({ request: new Request(O + '/api/owner', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env: e });
let r = await api.onRequestGet({ request: req(), env });
ok('GET: not the owner yet, a password is set on the site', JSON.stringify(await r.json()) === '{"owner":false,"configured":true}');
r = await api.onRequestGet({ request: req({ cookie: OWNER }), env });
ok('GET with the cookie: the owner', (await r.json()).owner === true);
r = await post({ action: 'login', key: OWNER_KEY });
ok('the right password: the owner\'s cookie', r.status === 200 && (await r.json()).owner === true && r.headers.get('set-cookie').startsWith(OWNER + ';'));
r = await post({ action: 'login', key: '  ' + OWNER_KEY + '\n' });
ok('spaces around a pasted password do not matter', r.status === 200);
r = await post({ action: 'login', key: OWNER_KEY + 'x' });
ok('a wrong password: 403, no cookie', r.status === 403 && !r.headers.has('set-cookie'));
r = await post({ action: 'login', key: OWNER_KEY }, { origin: 'https://evil.example' });
ok('from another site\'s page: refused', r.status === 403 && !r.headers.has('set-cookie'));
r = await post({ action: 'login', key: OWNER_KEY }, {});
ok('without Origin (a script, not the app): refused', r.status === 403 && !r.headers.has('set-cookie'));
r = await post({ action: 'login', key: OWNER_KEY }, { origin: O }, {});
ok('no OWNER_KEY on the site: says so, no cookie', r.status === 503 && (await r.json()).configured === false && !r.headers.has('set-cookie'));
r = await post({ action: 'logout' });
ok('sign out removes the cookie', r.status === 200 && /reader_owner=;.*Max-Age=0/.test(r.headers.get('set-cookie')));
r = await post({ action: 'other' });
ok('an unknown action: 400', r.status === 400);
// ---- the voice: the owner's requests reach the computer marked, so its per-person limit skips them
const speech = await loadFunction('api/speech/[[path]].js');
let toPc = null;
globalThis.fetch = async (url, init) => { toPc = new Headers(init.headers); return new Response(new Uint8Array([82, 73, 70, 70]), { headers: { 'content-type': 'audio/wav' } }); };
const say = headers => speech.onRequest({ request: new Request(O + '/api/speech/speak', { method: 'POST', headers: { origin: O, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9', ...headers }, body: '{"text":"bonjour","lang":"fr"}' }),
    env: { SPEECH_TUNNEL_URL: 'https://tunnel.example', SPEECH_TOKEN: 't', OWNER_KEY }, params: { path: ['speak'] } });
r = await say({ cookie: OWNER });
ok('the owner\'s request reaches the computer marked X-Speech-Owner: 1 (with the token and the IP as before)', r.status === 200 && toPc.get('x-speech-owner') === '1' && toPc.get('x-speech-token') === 't' && toPc.get('x-client-ip') === '203.0.113.9');
r = await say({});
ok('anyone else\'s request carries no such mark', r.status === 200 && !toPc.has('x-speech-owner'));
r = await say({ 'x-speech-owner': '1' });
ok('a visitor\'s own «X-Speech-Owner» header is not passed on', r.status === 200 && !toPc.has('x-speech-owner'));
// ---- the owner's voice on the reading proxy's host (functions/api/voice-pass.js, owner 2026-12-20)
const W = 'https://web.ai-ebook-reader.uk';
const VOICE = `${gate.VOICE_COOKIE}=${await gate.voiceToken(env)}`;
const pass = await gate.voicePass(env);
ok('a fresh pass is valid', await gate.voicePassValid(env, pass));
ok('a pass is not valid after two minutes', !(await gate.voicePassValid(env, pass, Date.now() + gate.VOICE_PASS_MS + 1000)));
ok('a forged or altered pass is not valid', !(await gate.voicePassValid(env, pass.slice(0, -1) + (pass.endsWith('0') ? '1' : '0'))) && !(await gate.voicePassValid(env, 'x')) && !(await gate.voicePassValid(env, '')));
ok('a pass made far in the future is not valid', !(await gate.voicePassValid(env, await gate.voicePass(env, Date.now() + 3600000))));
ok('a new OWNER_KEY makes old passes invalid', !(await gate.voicePassValid({ OWNER_KEY: 'another-password-0123456789' }, pass)));
ok('the voice cookie is not the owner (no AI, no limits lifted)', !(await gate.isOwner(req({ cookie: VOICE }), env)) && await gate.isVoiceOwner(req({ cookie: VOICE }), env));
ok('the owner\'s cookie value under the voice name is not the voice', !(await gate.isVoiceOwner(req({ cookie: gate.VOICE_COOKIE + '=' + OWNER.split('=')[1] }), env)));
const vc = gate.voiceCookieHeader('v');
ok('the voice cookie: only /api/speech, HttpOnly, Secure', /Path=\/api\/speech;/.test(vc) && /HttpOnly/.test(vc) && /Secure/.test(vc), vc);
const vp = await loadFunction('api/voice-pass.js');
const PAGE = '/p/francaisfacile.rfi.fr/fr/exercices/a1/?x=1';
const open = (origin, query, headers = {}) => vp.onRequestGet({ request: new Request(origin + '/api/voice-pass?' + query, { headers }), env });
r = await open(O, 'to=' + encodeURIComponent(PAGE), { cookie: OWNER });
let loc = new URL(r.headers.get('location'));
ok('the owner, from the app: 302 to the proxy\'s host with a pass and the page', r.status === 302 && loc.origin === W && loc.pathname === '/api/voice-pass'
    && await gate.voicePassValid(env, loc.searchParams.get('p')) && loc.searchParams.get('to') === PAGE && !r.headers.has('set-cookie'), r.headers.get('location'));
r = await open(W, loc.search.slice(1));
ok('the proxy\'s host turns the pass into the voice cookie and opens the page', r.status === 302 && r.headers.get('location') === PAGE && r.headers.get('set-cookie').startsWith(VOICE + ';'));
r = await open(O, 'to=' + encodeURIComponent(PAGE));
loc = new URL(r.headers.get('location'));
ok('a visitor: to the proxy\'s host with the app it came from (for «🔗+»), no pass, no cookie here', r.status === 302 && loc.origin === W && loc.pathname === '/api/voice-pass'
    && !loc.searchParams.has('p') && loc.searchParams.get('app') === O && loc.searchParams.get('to') === PAGE && !r.headers.has('set-cookie'), r.headers.get('location'));
r = await open(W, loc.search.slice(1));
ok('there: the reader_app cookie (readable by the panel, whole host) and the page', r.status === 302 && r.headers.get('location') === PAGE
    && /^reader_app=https%3A%2F%2F/.test(r.headers.get('set-cookie')) && /Path=\/;/.test(r.headers.get('set-cookie')) && !/HttpOnly/.test(r.headers.get('set-cookie')), r.headers.get('set-cookie'));
// json=1 (owner, 2026-12-20: ✕ over a site closed the installed app): the same address as JSON, for the app to open outside itself.
r = await open(O, 'json=1&to=' + encodeURIComponent(PAGE), { cookie: OWNER });
let j = await r.json(); loc = new URL(j.to);
ok('json=1, the owner: the address with a valid pass as JSON (no redirect)', r.status === 200 && !r.headers.has('location') && loc.origin === W
    && await gate.voicePassValid(env, loc.searchParams.get('p')) && loc.searchParams.get('to') === PAGE && r.headers.get('cache-control') === 'no-store', JSON.stringify(j));
r = await open(O, 'json=1&to=' + encodeURIComponent(PAGE));
j = await r.json(); loc = new URL(j.to);
ok('json=1, a visitor: the proxy\'s address, no pass', r.status === 200 && loc.origin === W && !loc.searchParams.has('p') && loc.searchParams.get('to') === PAGE, JSON.stringify(j));
r = await open(O, 'json=1&to=' + encodeURIComponent('/p/www.wordreference.com/x'));
ok('json=1, a visitor, a site off the list: still 404', r.status === 404);
r = await open(W, 'app=' + encodeURIComponent('https://evil.example') + '&to=' + encodeURIComponent(PAGE));
ok('another «app» is never kept: the page opens without a cookie', r.status === 302 && r.headers.get('location') === PAGE && !r.headers.has('set-cookie'));
r = await open(W, 'app=' + encodeURIComponent(O) + '&to=' + encodeURIComponent('/p/www.wordreference.com/x'));
ok('the app cookie opens no site off the list for a visitor (404)', r.status === 404);
ok('appOrigin knows only the app\'s two addresses', vp.appOrigin('https://ai-ebook-reader.uk') && vp.appOrigin('https://ai-ebook-reader.pages.dev') && !vp.appOrigin('https://x.ai-ebook-reader.pages.dev') && !vp.appOrigin('http://ai-ebook-reader.uk'));
r = await open(W, 'p=1&to=' + encodeURIComponent(PAGE));
ok('a wrong pass: the page opens, no cookie', r.status === 302 && r.headers.get('location') === PAGE && !r.headers.has('set-cookie'));
r = await open(O, loc.search.slice(1));
ok('a pass is turned into the cookie only on the proxy\'s host', r.status === 302 && !r.headers.has('set-cookie'));
for (const bad of ['https://evil.example/p/francaisfacile.rfi.fr/', '//evil.example/p/x', '/p/evil.example/x', '/api/owner', '/p/francaisfacile.rfi.fr\\@evil.example', '/p/../api/owner', ''])
    ok('not a page of the proxy -> 404, no redirect: ' + JSON.stringify(bad), (await open(O, 'to=' + encodeURIComponent(bad), { cookie: OWNER })).status === 404);
// The owner's own sites (owner, 2026-12-20): a /p/ page of a site not on the proxy's list, on the owner's way only.
{
    const SITE = '/p/www.wordreference.com/conj/frverbs.aspx';
    const SITES = `${gate.SITES_COOKIE}=${await gate.sitesToken(env)}`;
    r = await open(O, 'to=' + encodeURIComponent(SITE), { cookie: OWNER });
    let l2 = new URL(r.headers.get('location'));
    ok('the owner, another site: the same pass to the proxy\'s host', r.status === 302 && l2.origin === W && await gate.voicePassValid(env, l2.searchParams.get('p')) && l2.searchParams.get('to') === SITE);
    r = await open(W, l2.search.slice(1));
    const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')];
    ok('there it gives the voice cookie and the sites cookie (only /p/, HttpOnly, Secure) and opens the page', r.status === 302 && r.headers.get('location') === SITE
        && cookies.some(c => c.startsWith(VOICE + ';')) && cookies.some(c => c.startsWith(SITES + ';') && /Path=\/p\/;/.test(c) && /HttpOnly/.test(c) && /Secure/.test(c)), JSON.stringify(cookies));
    ok('the sites cookie is not the owner', !(await gate.isOwner(req({ cookie: SITES }), env)) && await gate.isSitesOwner(req({ cookie: SITES }), env));
    r = await open(O, 'to=' + encodeURIComponent(SITE));
    ok('a visitor, a site not on the list: 404 (never a redirect to another site from the app\'s host)', r.status === 404 && !r.headers.has('location'));
    r = await open(W, 'p=1&to=' + encodeURIComponent(SITE));
    ok('a wrong pass, a site not on the list: 404, no cookie', r.status === 404 && !r.headers.has('set-cookie'));
    for (const bad of ['/p/127.0.0.1/x', '/p/localhost/x', '/p/www.banq.qc.ca/x', '/p/web.ai-ebook-reader.uk/x'])
        ok('never for the owner either: ' + bad, (await open(O, 'to=' + encodeURIComponent(bad), { cookie: OWNER })).status === 404);
}
// The voice cookie on the proxy's host: the computer first (Kokoro, owner 2026-12-20 «Першим Kokoro»), Microsoft's voice
// only when the computer does not answer.
let asked = [], pcUp = true;
globalThis.fetch = async (url, init) => { asked.push(String(url)); toPc = new Headers(init.headers);
    if (String(url).startsWith('https://tunnel.example/') && !pcUp) return new Response('tunnel down', { status: 530 });
    return new Response(new Uint8Array([73, 68, 51]), { headers: { 'content-type': 'audio/mpeg' } }); };
const sayOnProxy = headers => speech.onRequest({ request: new Request(W + '/api/speech/speak', { method: 'POST', headers: { origin: W, 'content-type': 'application/json', ...headers }, body: '{"text":"bonjour","lang":"fr"}' }),
    env: { SPEECH_TUNNEL_URL: 'https://tunnel.example', SPEECH_TOKEN: 't', OWNER_KEY, AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' }, params: { path: ['speak'] } });
r = await sayOnProxy({ cookie: VOICE });
ok('the owner on the proxy\'s host, computer on: Kokoro on the computer, Microsoft not asked', r.status === 200 && asked.length === 1 && asked[0].startsWith('https://tunnel.example/')
    && toPc.get('x-speech-owner') === '1' && !r.headers.get('x-speech-engine'), JSON.stringify(asked));
asked = []; pcUp = false;
r = await sayOnProxy({ cookie: VOICE });
ok('the owner on the proxy\'s host, computer off: Microsoft\'s voice (Denise for French)', r.status === 200 && r.headers.get('x-speech-engine') === 'azure'
    && r.headers.get('x-speech-voice') === 'fr-FR-DeniseNeural' && asked.length === 2 && asked[1].includes('tts.speech.microsoft.com'), JSON.stringify(asked));
asked = [];
r = await sayOnProxy({});
ok('a visitor there, computer off: no Microsoft voice (the page then reads with Google)', r.status === 530 && asked.length === 1 && asked[0].startsWith('https://tunnel.example/') && !toPc.has('x-speech-owner'), JSON.stringify(asked));
// Polish and the owner's other reading languages (owner, 2026-12-20): the computer has no voice for them, so the owner gets
// Microsoft's voice at once, the computer is not asked; a visitor's Polish goes to the computer as before (it refuses → the device voice).
const sayLang = (lang, headers) => speech.onRequest({ request: new Request(O + '/api/speech/speak', { method: 'POST', headers: { origin: O, 'content-type': 'application/json', ...headers }, body: JSON.stringify({ text: 'Dzień dobry', lang }) }),
    env: { SPEECH_TUNNEL_URL: 'https://tunnel.example', SPEECH_TOKEN: 't', OWNER_KEY, AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' }, params: { path: ['speak'] } });
asked = []; pcUp = true;
r = await sayLang('pl', { cookie: OWNER });
ok('the owner, Polish: Microsoft\'s Polish voice first, the computer not asked', r.status === 200 && r.headers.get('x-speech-voice') === 'pl-PL-AgnieszkaNeural'
    && asked.length === 1 && asked[0].includes('tts.speech.microsoft.com'), JSON.stringify(asked));
for (const [lang, voice] of [['de', 'de-DE-KatjaNeural'], ['es', 'es-ES-ElviraNeural'], ['it', 'it-IT-ElsaNeural'], ['pt', 'pt-PT-RaquelNeural'], ['ru', 'ru-RU-SvetlanaNeural']]) {
    asked = []; r = await sayLang(lang, { cookie: OWNER });
    ok('the owner, ' + lang + ': ' + voice, r.headers.get('x-speech-voice') === voice && asked.length === 1, JSON.stringify(asked));
}
asked = []; r = await sayLang('fr', { cookie: OWNER });
ok('the owner, French: still the computer first (Kokoro)', asked.length === 1 && asked[0].startsWith('https://tunnel.example/'), JSON.stringify(asked));
asked = []; r = await sayLang('pl', {});
ok('a visitor, Polish: no Microsoft voice', asked.length === 1 && asked[0].startsWith('https://tunnel.example/'), JSON.stringify(asked));
r = await speech.onRequest({ request: new Request(O + '/api/speech/health', { headers: { origin: O, cookie: OWNER } }),
    env: { SPEECH_TUNNEL_URL: 'https://tunnel.example', SPEECH_TOKEN: 't', OWNER_KEY, AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' }, params: { path: ['health'] } });
ok('the owner\'s /health lists Polish (the app then sends Polish to the server)', 'pl' in (await r.json()).languages);
console.log('ALL OWNER GATE CHECKS PASSED');
