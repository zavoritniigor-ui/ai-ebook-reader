// Unit test of the owner's library session through the reading proxy (functions/_library_session.js, used by
// functions/p/[[path]].js), the library mocked. Run: node tests/library_session_test.mjs (CI: tests/reading_proxy_browser.py).
// What must hold: library hosts only for the owner (anyone else: the sign-in page, nothing fetched); the library's
// cookies go to the owner's browser and come back to the library hosts they belong to, never to another site; the
// owner's own cookie is never handed on; «Вийти з бібліотеки» removes them; the public sites stay cookie-free.
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';
const ok = (name, cond, extra = '') => { if (!cond) { console.error('FAIL', name, extra); process.exit(1); } console.log('PASS', name); };
const { onRequest, proxiedUrl, InlineScriptRewriter, HeadInjector } = await loadFunction('p/[[path]].js');
const lib = await loadFunction('_library_session.js');
const env = { OWNER_KEY };
const OWNER = await ownerCookie();
const P = 'https://web.ai-ebook-reader.uk';
const PR = 'www-pressreader-com.res.banq.qc.ca';

let asked = [], reply = () => new Response('<html><head></head><body>ok</body></html>', { headers: { 'content-type': 'text/html' } });
globalThis.fetch = async (url, init = {}) => { asked.push({ url: String(url), init, headers: new Headers(init.headers) }); return reply(url, init); };
const call = (path, init = {}, e = env) => {
    const request = new Request(P + path, init);
    const rest = new URL(request.url).pathname.replace(/^\/p\//, '');
    return onRequest({ request, params: { path: rest.split('/').map(decodeURIComponent) }, env: e });
};

// ---- who gets the library
asked = []; let r = await call(`/p/${PR}/fr/magazines`);
let body = await r.text();
ok('a visitor: the owner sign-in page, nothing asked of the library', r.status === 200 && asked.length === 0 && body.includes('/proxy-assets/owner-gate.js') && body.includes(`/p/${PR}/fr/magazines`));
ok('... with the direct link to the library (opens without translation)', body.includes(`https://${PR}/fr/magazines`));
ok('... no inline script (the site CSP allows only its own files)', !/<script>(?!<\/)/.test(body) && !/<script(?![^>]*src=)[^>]*>/.test(body));
asked = []; r = await call(`/p/${PR}/x`, { method: 'POST', body: 'a=1' });
ok('a visitor\'s POST: 403, nothing sent', r.status === 403 && asked.length === 0);
asked = []; r = await call(`/p/${PR}/x`, { headers: { cookie: 'reader_owner=wrong' } });
ok('a wrong owner cookie: still the sign-in page', r.status === 200 && (await r.text()).includes('owner-gate.js') && asked.length === 0);
asked = []; r = await call(`/p/${PR}/x`, { headers: { cookie: OWNER } }, {});
ok('no OWNER_KEY on the server: nobody gets the library', r.status === 200 && asked.length === 0);
asked = []; r = await call('/p/evil.example/x', { headers: { cookie: OWNER } });
ok('the owner on a site not on the list: 403 as before', r.status === 403 && asked.length === 0);
asked = []; r = await call('/p/banq.qc.ca.evil.example/x', { headers: { cookie: OWNER } });
ok('a look-alike host is not the library', r.status === 403 && asked.length === 0);

// ---- the owner's session: cookies both ways
// (JSON here: Node has no HTMLRewriter; the HTML path only adds the rewriting checked below)
reply = () => { const h = new Headers({ 'content-type': 'application/json' });
    h.append('set-cookie', 'ezproxy=SESSION1; Domain=.res.banq.qc.ca; Path=/; Secure');
    h.append('set-cookie', 'local=L1; Path=/; Max-Age=600');
    h.append('set-cookie', 'tracker=T; Domain=.evil.example; Path=/');
    h.append('set-cookie', 'bad name=x');
    return new Response('{"a":1}', { headers: h }); };
asked = []; r = await call(`/p/${PR}/fr/magazines`, { headers: { cookie: OWNER + '; other=1', 'user-agent': 'TabletChrome/1' } });
body = await r.text();
const set = r.headers.getSetCookie();
ok('the owner: the library is asked', r.status === 200 && asked.length === 1 && asked[0].url === `https://${PR}/fr/magazines`);
ok('... with the tablet\'s own User-Agent', asked[0].headers.get('user-agent') === 'TabletChrome/1');
ok('... never with the owner\'s cookie', !String(asked[0].headers.get('cookie') || '').includes('reader_owner'), asked[0].headers.get('cookie'));
ok('the library\'s cookies go to the owner\'s browser, renamed, HttpOnly, Secure, under /p/', set.length === 2
    && set.some(c => c.startsWith('ppc|dres.banq.qc.ca|ezproxy=SESSION1;') && /Path=\/p\//.test(c) && /HttpOnly/.test(c) && /Secure/.test(c))
    && set.some(c => c.startsWith(`ppc|h${PR}|local=L1;`) && /Max-Age=600/.test(c)), set.join(' || '));
ok('a cookie for another site, or a malformed one, is not taken', !set.some(c => c.includes('tracker') || c.includes('bad')));
ok('the page is private (no cache)', /no-store/.test(r.headers.get('cache-control') || ''));
let injected = ''; new HeadInjector(PR).element({ prepend: t => { injected = t; } });
ok('the panel knows the library hosts', injected.includes('data-session="banq.qc.ca"'), injected);

reply = () => new Response('ok', { headers: { 'content-type': 'text/plain' } });
const jar = `${OWNER}; ppc|dres.banq.qc.ca|ezproxy=SESSION1; ppc|h${PR}|local=L1; ppc|dother.example|x=1; ppc|hwww.banq.qc.ca|w=2; sitejs=J`;
asked = []; r = await call(`/p/${PR}/api/x`, { headers: { cookie: jar } });
let ck = asked[0] && asked[0].headers.get('cookie');
ok('the cookies come back to the library host they belong to', ck === 'ezproxy=SESSION1; local=L1; sitejs=J', ck);
asked = []; r = await call('/p/login.res.banq.qc.ca/a', { headers: { cookie: jar } });
ck = asked[0] && asked[0].headers.get('cookie');
ok('... a Domain cookie to every host under it, a host cookie only to its host', ck === 'ezproxy=SESSION1; sitejs=J', ck);
asked = []; r = await call('/p/francaisfacile.rfi.fr/fr/', { headers: { cookie: jar } });
ok('the public exercise sites still get no cookies at all', !asked[0].headers.get('cookie') && /AI-Ebook-Reader/.test(asked[0].headers.get('user-agent')));
asked = []; r = await call('/p/www.banq.qc.ca/', { headers: { cookie: jar.replace(OWNER + '; ', '') } });
ok('BAnQ\'s public site for a visitor: open as before, no cookies sent', r.status === 200 && !asked[0].headers.get('cookie'));
asked = []; r = await call(`/p/${PR}/login`, { method: 'POST', headers: { cookie: jar, origin: P, 'content-type': 'application/x-www-form-urlencoded' }, body: 'user=a&pass=b' });
ok('the owner\'s form goes to the library as posted from its own page', asked[0].init.method === 'POST' && asked[0].headers.get('origin') === `https://${PR}`);
reply = () => new Response('', { status: 302, headers: { location: 'https://login.res.banq.qc.ca/login?url=https://www.pressreader.com/' } });
asked = []; r = await call(`/p/${PR}/`, { headers: { cookie: jar } });
ok('a redirect to the library\'s sign-in stays on the proxy', r.headers.get('location') === '/p/login.res.banq.qc.ca/login?url=https://www.pressreader.com/', r.headers.get('location'));

// ---- «Вийти з бібліотеки»
asked = []; r = await call('/p/_library/clear', { headers: { cookie: jar } });
const cleared = r.headers.getSetCookie();
ok('clear: every library cookie expired, nothing else', asked.length === 0 && cleared.length === 4 && cleared.every(c => c.startsWith('ppc|') && /Max-Age=0/.test(c) && /Path=\/p\//.test(c)), cleared.join(' || '));

// ---- addresses in pages and scripts
ok('proxiedUrl: a library address → /p/<host>/', proxiedUrl(`https://${PR}/fr/x?a=1`, 'www.banq.qc.ca') === `/p/${PR}/fr/x?a=1`);
ok('proxiedUrl: other sites left alone', proxiedUrl('https://www.pressreader.com/x', PR) === 'https://www.pressreader.com/x');
const rw = new InlineScriptRewriter(); rw.element({ hasAttribute: () => false });
let outText = ''; rw.text({ text: `var a="https:\\/\\/${PR}\\/api"; var b='https://ingress-pressreader-com.res.banq.qc.ca/x'; var c="https://evilbanq.qc.ca.example/"`, lastInTextNode: true, replace: t => { outText = t; }, remove() {} });
ok('inline scripts: library addresses (plain and JSON-escaped) → /p/<host>/', outText.includes(`"\\/p\\/${PR}\\/api"`) && outText.includes("'/p/ingress-pressreader-com.res.banq.qc.ca/x'") && outText.includes('https://evilbanq.qc.ca.example/'), outText);

// ---- the cookie rules directly
ok('a cookie for the parent domain banq.qc.ca from a res host is taken', !!lib.downstreamCookie('a=1; Domain=banq.qc.ca', PR));
ok('a Domain=qc.ca cookie (wider than the library) is not', lib.downstreamCookie('a=1; Domain=qc.ca', PR) === null);
ok('a cookie never comes from a host that is not the library', lib.downstreamCookie('a=1', 'www.pressreader.com') === null);
// ---- the app's service worker never answers for the proxy (it put the app's start screen in place of the library)
const { readFileSync } = await import('node:fs');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
ok('sw.js leaves /p/ and /proxy-assets/ to the network, before its navigation fallback', /pathname\.startsWith\('\/p\/'\)[^\n]*return;/.test(sw)
    && sw.indexOf("startsWith('/p/')") < sw.indexOf("req.mode === 'navigate'"));
console.log('ALL PASS');
