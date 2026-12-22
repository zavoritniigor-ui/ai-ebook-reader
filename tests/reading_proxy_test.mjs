// Unit test of the reading proxy (functions/p/[[path]].js) with the sites mocked. Run: node tests/reading_proxy_test.mjs
// (CI runs it from tests/reading_proxy_browser.py.)
// What must hold: never on the app's own origins; only the listed sites; the path is passed on exactly as the browser
// sent it (accented addresses); no cookies either way, an honest User-Agent; the site's framing / CSP headers dropped;
// links, redirects, preloads, CSS urls and inline-script addresses pointed at /p/<host>/.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// the whole functions/ folder (functions_loader.mjs)
const { loadFunction: loadFn, OWNER_KEY: KEY } = await import('./functions_loader.mjs');
const { onRequest, proxiedUrl, InlineScriptRewriter, HeadInjector, PROXY_HOSTS, proxyServedHere, TRANSLATE_JS_VERSION } = await loadFn('p/[[path]].js');
function ok(name, cond, extra = '') { if (!cond) { console.error('FAIL', name, extra); process.exit(1); } console.log('PASS', name); }

let asked = [], reply = () => new Response('ok', { headers: { 'content-type': 'text/plain' } });
globalThis.fetch = async (url, init = {}) => { asked.push({ url: String(url), init }); return reply(url, init); };
const P = 'https://web.ai-ebook-reader.uk';
// The proxy is the owner's only (2026-12-22): these calls carry the owner's sites cookie, visitorCall does not.
const gate0 = await loadFn('_owner.js'), env0 = { OWNER_KEY: KEY };
const SITES0 = `${gate0.SITES_COOKIE}=${await gate0.sitesToken(env0)}`;
const visitorCall = (path, init = {}) => onRequest({ request: new Request(P + path, init), params: { path: path.replace(/^\/p\//, '').split(/[?#]/)[0].split('/').map(decodeURIComponent) }, env: env0 });
const call = (path, init = {}) => {
    const h = new Headers(init.headers); h.set('cookie', [h.get('cookie'), SITES0].filter(Boolean).join('; '));
    const request = new Request(P + path, { ...init, headers: h });
    const rest = new URL(request.url).pathname.replace(/^\/p\//, '');
    return onRequest({ request, params: { path: rest.split('/').map(decodeURIComponent) }, env: env0 });
};

// ---- where it answers
for (const host of ['ai-ebook-reader.pages.dev', 'ai-ebook-reader.uk', 'www.ai-ebook-reader.uk', 'reader.example', 'evil.ai-ebook-reader.pages.dev.example.com']) {
    asked = [];
    const r = await onRequest({ request: new Request(`https://${host}/p/francaisfacile.rfi.fr/fr/`), params: { path: ['francaisfacile.rfi.fr', 'fr', ''] } });
    ok(`never on the app's own origin or any other host: ${host} (404, nothing fetched)`, r.status === 404 && asked.length === 0);
}
ok('served on its own subdomain and on branch previews only', proxyServedHere('web.ai-ebook-reader.uk') && proxyServedHere('ccr-4ef0a697-6v6q0m.ai-ebook-reader.pages.dev')
    && !proxyServedHere('ai-ebook-reader.pages.dev') && !proxyServedHere('a.b.ai-ebook-reader.pages.dev'));
asked = []; let r = await visitorCall('/p/evil.example/x');
ok('a visitor, a site not on the list -> 403, nothing fetched', r.status === 403 && asked.length === 0);
asked = []; r = await visitorCall('/p/francaisfacile.rfi.fr/fr/actualit%C3%A9/?x=1');
ok('a visitor, a listed site -> 302 to the site itself, nothing fetched (the proxy is the owner\'s only)', r.status === 302
    && r.headers.get('location') === 'https://francaisfacile.rfi.fr/fr/actualit%C3%A9/?x=1' && r.headers.get('cache-control') === 'no-store' && asked.length === 0, r.status + ' ' + r.headers.get('location'));
asked = []; r = await visitorCall('/p/francaisfacile.rfi.fr/fr/', { method: 'POST', body: 'x=1' });
ok('a visitor\'s form to a listed site -> 403, nothing fetched', r.status === 403 && asked.length === 0);
asked = []; r = await call('/p/francaisfacile.rfi.fr/fr/', { method: 'PUT' });
ok('only GET, HEAD and POST', r.status === 405 && asked.length === 0);
ok('the list is the exercise and learning sites only (BAnQ taken off 2026-12-20, learning sites added 2026-12-20, more without ads the same day)', [...PROXY_HOSTS].sort().join(' ') === 'americanenglish.state.gov breakingnewsenglish.com c.h5p.io ccdmd.qc.ca culips.com esl-bits.net etc.usf.edu eu-west-1.cdn.h5p.com fle-rfi.h5p.com fr.wikipedia.org francais.lingolia.com francaisfacile.rfi.fr ici.radio-canada.ca la-conjugaison.nouvelobs.com learnenglish.britishcouncil.org learnenglishkids.britishcouncil.org learnenglishteens.britishcouncil.org learningenglish.voanews.com librivox.org lingua.com onethinginafrenchday.com s.francaisfacile.rfi.fr savoirs.rfi.fr simple.wikipedia.org teacherluke.co.uk vitrinelinguistique.oqlf.gouv.qc.ca www.allearsenglish.com www.audiocite.net www.bbc.co.uk www.bescherelle.com www.bonjourdefrance.com www.cnrtl.fr www.coffeebreaklanguages.com www.easyfrench.fm www.ef.com www.ego4u.com www.elllo.org www.englisch-hilfen.de www.englishgrammar.org www.englishlikeanative.co.uk www.esl-lab.com www.eslpod.com www.francaisfacile.com www.frenchtoday.com www.grammar-monster.com www.grammarly.com www.gutenberg.org www.ina.fr www.innerfrench.com www.laits.utexas.edu www.lalanguefrancaise.com www.languageguide.org www.larousse.fr www.le-dictionnaire.com www.learnfrenchwithalexa.com www.leonardoenglish.com www.leplaisirdapprendre.com www.lepointdufle.net www.litteratureaudio.com www.manythings.org www.newsinlevels.com www.podcastfrancaisfacile.com www.rachelsenglish.com www.speakenglishwithvanessa.com www.spotlightenglish.com www.storynory.com www.talkinfrench.com www.thefrenchexperiment.com www.vocabulary.com', [...PROXY_HOSTS].sort().join(' '));

// ---- the request it makes
asked = []; r = await call('/p/francaisfacile.rfi.fr/fr/actualit%C3%A9/20261106-france-le-prix-goncourt-2026?x=1', {
    headers: { cookie: 'secret=1', 'accept-language': 'fr', referer: P + '/p/francaisfacile.rfi.fr/fr/exercices/a1/' } });
const sent = asked[0];
ok('the path goes on exactly as sent (é stays %C3%A9, not %25C3%25A9), with the query',
    sent && sent.url === 'https://francaisfacile.rfi.fr/fr/actualit%C3%A9/20261106-france-le-prix-goncourt-2026?x=1', sent && sent.url);
const h = new Headers(sent.init.headers);
ok('no cookie is sent; the User-Agent says who asks; the reader\'s language is not (a site wrote it into <html lang>: Gutenberg «uk-UA» on an English page)', !h.has('cookie') && /AI-Ebook-Reader/.test(h.get('user-agent')) && !h.has('accept-language'));
ok('the referring page is given as the site\'s own address (H5P checks where it is shown)', h.get('referer') === 'https://francaisfacile.rfi.fr/fr/exercices/a1/');
ok('redirects are not followed blindly (manual)', sent.init.redirect === 'manual');

// ---- the answer it gives
reply = () => new Response('body{}', { status: 302, headers: {
    'content-type': 'text/plain', location: 'https://francaisfacile.rfi.fr/fr/next', 'set-cookie': 'a=1', 'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'self'", 'cross-origin-opener-policy': 'same-origin', link: '</build/css/root.css>; rel="preload"; as="style"' } });
r = await call('/p/francaisfacile.rfi.fr/fr/old');
ok('no cookie is ever set; the site\'s framing, CSP and isolation headers are dropped',
    !r.headers.has('set-cookie') && !r.headers.has('x-frame-options') && !r.headers.has('content-security-policy') && !r.headers.has('cross-origin-opener-policy'));
ok('a redirect stays inside the proxy', r.status === 302 && r.headers.get('location') === '/p/francaisfacile.rfi.fr/fr/next');
ok('preload links point at the proxy', r.headers.get('link') === '</p/francaisfacile.rfi.fr/build/css/root.css>; rel="preload"; as="style"');
ok('pages through the proxy are not indexed', /noindex/.test(r.headers.get('x-robots-tag')));
reply = () => new Response('a{background:url(/img/a.png)} b{background:url("https://fle-rfi.h5p.com/x.png")} c{background:url(https://other.example/y.png)}', { headers: { 'content-type': 'text/css' } });
r = await call('/p/francaisfacile.rfi.fr/build/a.css');
const css = await r.text();
ok('CSS urls: root-relative and listed sites through the proxy, others untouched',
    css.includes('url(/p/francaisfacile.rfi.fr/img/a.png)') && css.includes('url("/p/fle-rfi.h5p.com/x.png")') && css.includes('url(https://other.example/y.png)'), css);

// A page is never kept by the browser (owner, 2026-12-20: the 🔍 of #642 did not reach the tablet, whose browser kept the
// page, with the old script address in it, by RFI's own caching rules); pictures and scripts keep theirs.
reply = () => new Response('<html><head></head><body>x</body></html>', { headers: { 'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=600', etag: '"abc"', 'last-modified': 'Sun, 20 Dec 2026 10:00:00 GMT', expires: 'Sun, 20 Dec 2026 11:00:00 GMT' } });
// (HEAD: Node has no HTMLRewriter; the headers are the same for GET, which tests/reading_proxy_browser.py loads for real.)
asked = []; r = await call('/p/francaisfacile.rfi.fr/fr/', { method: 'HEAD', headers: { 'sec-fetch-dest': 'document', 'if-none-match': '"abc"', 'if-modified-since': 'Sun, 20 Dec 2026 10:00:00 GMT' } });
let hs = new Headers(asked[0].init.headers);
ok('a page is asked for in full (no «not modified» from the site for an old copy)', !hs.has('if-none-match') && !hs.has('if-modified-since'));
ok('a page is answered no-store, without the site\'s ETag, dates or max-age',
    r.headers.get('cache-control') === 'no-store' && !r.headers.has('etag') && !r.headers.has('last-modified') && !r.headers.has('expires'), JSON.stringify([...r.headers]));
asked = []; r = await call('/p/fle-rfi.h5p.com/content/1/embed', { method: 'HEAD', headers: { 'sec-fetch-dest': 'iframe', 'if-none-match': '"abc"' } });
ok('an exercise frame too', !new Headers(asked[0].init.headers).has('if-none-match') && r.headers.get('cache-control') === 'no-store');
reply = () => new Response('png', { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=600', etag: '"img"' } });
asked = []; r = await call('/p/francaisfacile.rfi.fr/img/a.png', { headers: { 'sec-fetch-dest': 'image', 'if-none-match': '"img"' } });
ok('a picture keeps its caching and its «not modified» check', new Headers(asked[0].init.headers).get('if-none-match') === '"img"'
    && r.headers.get('etag') === '"img"' && r.headers.get('cache-control') === 'public, max-age=600');

// ---- address rewriting
const cases = [
    ['/build/js/main.js', '/p/francaisfacile.rfi.fr/build/js/main.js'], ['https://fle-rfi.h5p.com/content/1/embed', '/p/fle-rfi.h5p.com/content/1/embed'],
    ['//francaisfacile.rfi.fr/fr/', '/p/francaisfacile.rfi.fr/fr/'], ['https://www.rfi.fr/fr/', 'https://www.rfi.fr/fr/'], ['page/2', 'page/2'],
    ['#top', '#top'], ['javascript:alert(1)', 'javascript:alert(1)'], ['/p/fle-rfi.h5p.com/x', '/p/fle-rfi.h5p.com/x'], ['data:image/png;base64,AA', 'data:image/png;base64,AA']];
const bad = cases.filter(([a, b]) => proxiedUrl(a, 'francaisfacile.rfi.fr') !== b).map(([a]) => a + ' → ' + proxiedUrl(a, 'francaisfacile.rfi.fr'));
ok('addresses: listed sites and root-relative into the proxy, everything else as it was', bad.length === 0, bad.join(', '));

// Inline script text arrives in chunks; JSON-escaped and plain addresses of listed sites are rewritten once it is whole.
const rw = new InlineScriptRewriter(); rw.element({ hasAttribute: () => false });
const outs = [];
const chunk = (text, last) => ({ text, lastInTextNode: last, remove() { outs.push(['remove']); }, replace(t) { outs.push(['replace', t]); } });
rw.text(chunk('var a = "<iframe src=\\"https:\\/\\/fle-rf', false));
rw.text(chunk('i.h5p.com\\/content\\/9\\/embed\\">"; var b = "https://fle-rfi.h5p.com/js"; var c = "https://www.rfi.fr/x";', true));
const done = outs.find(o => o[0] === 'replace')?.[1] || '';
ok('inline scripts: an address split across chunks is rewritten (JSON-escaped and plain); other sites untouched',
    done.includes('\\/p\\/fle-rfi.h5p.com\\/content\\/9\\/embed') && done.includes('"/p/fle-rfi.h5p.com/js"') && done.includes('https://www.rfi.fr/x') && outs[0][0] === 'remove', done);
// The injected script is read as UTF-8 whatever the site's own encoding (a windows-1252 page garbled the panel's labels).
{
    let injected = '';
    new HeadInjector('www.francaisfacile.com').element({ prepend(html) { injected = html; } });
    ok('the injected panel script is declared UTF-8 (a windows-1252 site must not garble its labels)',
        /^<script src="\/proxy-assets\/translate\.js\?v=[0-9a-f]{12}" charset="utf-8" /.test(injected), injected);
}
// The app opens these hosts through the proxy (js/saved-links.js READING_PROXY_HOSTS): the two lists must be the same.
const appHosts = JSON.parse(readFileSync(join(root, 'js', 'saved-links.js'), 'utf8').match(/READING_PROXY_HOSTS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
ok('the app opens through the proxy exactly the sites the proxy serves', appHosts.slice().sort().join(' ') === [...PROXY_HOSTS].sort().join(' '), appHosts.join(' '));
// The library's sign-in resources are not proxied (their sign-in server stops a server with a bot check): links to them
// stay direct, and an old /p/ address of one is sent straight to the library, nothing fetched.
{
    const eni = 'https://www-eni-training-com.res.banq.qc.ca/portal/client/home';
    ok('links to the library\'s sign-in resources stay direct', proxiedUrl(eni, 'www.banq.qc.ca') === eni && proxiedUrl('https://idp.banq.qc.ca/idp/x', 'www.banq.qc.ca') === 'https://idp.banq.qc.ca/idp/x');
    asked = []; const rr = await call('/p/www-eni-training-com.res.banq.qc.ca/portal/client/home?a=1');
    ok('an old /p/ address of a library resource -> 302 to the library itself, nothing fetched', rr.status === 302 && rr.headers.get('location') === eni + '?a=1' && asked.length === 0, rr.status + ' ' + rr.headers.get('location'));
    asked = []; const rp = await call('/p/www-eni-training-com.res.banq.qc.ca/login', { method: 'POST', body: 'x=1' });
    ok('a form posted to one -> 403, nothing fetched', rp.status === 403 && asked.length === 0);
    ok('the panel script is not told about library hosts any more', (() => { let s = ''; new HeadInjector('www.francaisfacile.com').element({ prepend(h) { s = h; } }); return !s.includes('data-session') && !s.includes('banq'); })());
    // The public site and its collections are not proxied either (owner, 2026-12-20: BAnQ banned the proxied pages as a robot).
    for (const u of ['https://www.banq.qc.ca/', 'https://numerique.banq.qc.ca/patrimoine/details/52327/1', 'https://collections.banq.qc.ca/ark:/52327/1']) {
        ok(`a link to ${new URL(u).host} on a proxied page stays direct`, proxiedUrl(u, 'francaisfacile.rfi.fr') === u);
    }
    for (const [path, direct] of [['/p/www.banq.qc.ca/rechercher/?q=a', 'https://www.banq.qc.ca/rechercher/?q=a'], ['/p/numerique.banq.qc.ca/patrimoine/details/52327/1', 'https://numerique.banq.qc.ca/patrimoine/details/52327/1'], ['/p/collections.banq.qc.ca/ark:/52327/1', 'https://collections.banq.qc.ca/ark:/52327/1']]) {
        asked = []; const rb = await call(path);
        ok(`an old ${path.split('/')[2]} /p/ address -> 302 to BAnQ itself, nothing fetched`, rb.status === 302 && rb.headers.get('location') === direct && asked.length === 0, rb.status + ' ' + rb.headers.get('location'));
    }
    ok('inline script text keeps BAnQ addresses as they are', (() => { const w = new InlineScriptRewriter(); let out = ''; w.element({ hasAttribute: () => false }); w.text({ text: 'a="https://www.banq.qc.ca/x"', lastInTextNode: true, replace(s) { out = s; }, remove() {} }); return out === 'a="https://www.banq.qc.ca/x"'; })());
}
// ---- does a site let the proxy in? (functions/_proxy_check.js, functions/api/proxy-check.js; owner 2026-12-20)
{
    const pc = await loadFn('_proxy_check.js');
    const H = o => new Headers(o || {});
    ok('a page is ok; a 404 is the site answering', pc.proxyVerdict(200, H(), '<html>hi</html>').ok && pc.proxyVerdict(404, H(), 'not found').ok);
    ok('Cloudflare\'s challenge (cf-mitigated) is a refusal, whatever the status', pc.proxyVerdict(403, H({ 'cf-mitigated': 'challenge' })).reason === 'challenge' && !pc.proxyVerdict(200, H({ 'cf-mitigated': 'challenge' })).ok);
    ok('403 / 401 / 429 are refusals; a bot page is named a challenge', pc.proxyVerdict(403, H(), 'Forbidden').reason === 'refused' && pc.proxyVerdict(401, H(), '').reason === 'refused'
        && pc.proxyVerdict(429, H(), '').reason === 'too-many' && pc.proxyVerdict(403, H(), '<title>Just a moment...</title>').reason === 'challenge');
    ok('a small page that asks to prove you are human is a challenge even with 200', pc.proxyVerdict(200, H(), '<div class="g-recaptcha"></div> Are you a robot?').reason === 'challenge'
        && pc.proxyVerdict(200, H(), '<script src="https://geo.captcha-delivery.com/x.js"></script>').reason === 'challenge');
    ok('a long ordinary page that only mentions a captcha is not', pc.proxyVerdict(200, H(), 'x'.repeat(30000) + ' recaptcha ').ok);
    ok('a redirect to a bot check is a refusal; another redirect is followed', pc.proxyVerdict(302, H({ location: 'https://validate.perfdrive.com/?x' })).reason === 'challenge' && pc.proxyVerdict(301, H({ location: '/fr/' })).redirect);
    ok('a 5xx is the site being down, not a refusal', pc.proxyVerdict(503, H(), 'oops').reason === 'down');
    ok('public hosts only: no address, port, local name or the app\'s own domains', pc.publicHost('www.wordreference.com') && pc.publicHost('learnenglish.britishcouncil.org')
        && !pc.publicHost('127.0.0.1') && !pc.publicHost('localhost') && !pc.publicHost('x.internal') && !pc.publicHost('a.com:8080') && !pc.publicHost('web.ai-ebook-reader.uk')
        && !pc.publicHost('x.ai-ebook-reader.pages.dev') && !pc.publicHost('[::1]') && !pc.publicHost('10.0.0.1') && !pc.publicHost('a'));
}
// ---- the owner's own sites (any public site, only with the sites cookie)
{
    const { OWNER_KEY } = await import('./functions_loader.mjs');
    const gate = await loadFn('_owner.js');
    const env = { OWNER_KEY };
    const SITES = `${gate.SITES_COOKIE}=${await gate.sitesToken(env)}`;
    const callAs = (path, headers = {}, init = {}) => {
        const request = new Request(P + path, { headers, ...init });
        const rest = new URL(request.url).pathname.replace(/^\/p\//, '');
        return onRequest({ request, params: { path: rest.split('/').map(decodeURIComponent) }, env });
    };
    asked = []; let r = await callAs('/p/www.wordreference.com/p/conjugaison.htm');
    ok('a site not on the list, without the owner\'s sites cookie -> 403, nothing fetched', r.status === 403 && asked.length === 0);
    asked = []; r = await callAs('/p/www.wordreference.com/', { cookie: gate.VOICE_COOKIE + '=' + await gate.voiceToken(env) });
    ok('... the voice cookie is not enough', r.status === 403 && asked.length === 0);
    asked = []; r = await callAs('/p/www.wordreference.com/', { cookie: `${gate.SITES_COOKIE}=${await gate.voiceToken(env)}` });
    ok('... nor a wrong value under the sites name', r.status === 403 && asked.length === 0);
    for (const bad of ['127.0.0.1', 'localhost', 'web.ai-ebook-reader.uk', 'ai-ebook-reader.pages.dev', 'x.internal']) {
        asked = []; r = await callAs(`/p/${bad}/`, { cookie: SITES });
        ok(`never a machine address or the app's own domain, even for the owner: ${bad}`, r.status === 403 && asked.length === 0);
    }
    asked = []; r = await callAs('/p/www.banq.qc.ca/x', { cookie: SITES });
    ok('BAnQ stays direct for the owner too (302 to it, nothing fetched)', r.status === 302 && r.headers.get('location') === 'https://www.banq.qc.ca/x' && asked.length === 0);
    reply = () => new Response('hello', { headers: { 'content-type': 'text/plain' } });
    asked = []; r = await callAs('/p/www.wordreference.com/', { cookie: SITES, 'sec-fetch-dest': 'document' });
    ok('with it: the page is fetched as for a listed site (honest User-Agent, no cookie)', r.status === 200 && asked[0] && asked[0].url === 'https://www.wordreference.com/'
        && !new Headers(asked[0].init.headers).has('cookie') && /AI-Ebook-Reader/.test(new Headers(asked[0].init.headers).get('user-agent')));
    // (Node has no HTMLRewriter: the rewriting pieces are checked one by one with the hosts the proxy gives that page.)
    const { hostsFor } = await loadFn('p/[[path]].js');
    const hs = hostsFor('www.wordreference.com');
    ok('its own links (with or without www.) stay in the proxy; other sites load directly', proxiedUrl('https://www.wordreference.com/a.htm', 'www.wordreference.com', hs) === '/p/www.wordreference.com/a.htm'
        && proxiedUrl('https://wordreference.com/b.htm', 'www.wordreference.com', hs) === '/p/wordreference.com/b.htm' && proxiedUrl('https://other.example/c', 'www.wordreference.com', hs) === 'https://other.example/c'
        && proxiedUrl('https://www.wordreference.com/a.htm', 'francaisfacile.rfi.fr') === 'https://www.wordreference.com/a.htm');
    ok('a listed site keeps the list only', hostsFor('francaisfacile.rfi.fr') === PROXY_HOSTS);
    { let html = ''; new HeadInjector('www.wordreference.com', hs).element({ prepend(x) { html = x; } });
      ok('the panel script is told about that site', /data-hosts="[^"]*www\.wordreference\.com[^"]*"/.test(html) && /data-host="www\.wordreference\.com"/.test(html), html); }
    { const w = new InlineScriptRewriter(hs); let out = ''; w.element({ hasAttribute: () => false }); w.text({ text: 'var u="https:\\/\\/www.wordreference.com\\/x.js"', lastInTextNode: true, replace(x) { out = x; }, remove() {} });
      ok('inline script addresses of that site point at the proxy', out === 'var u="\\/p\\/www.wordreference.com\\/x.js"', out); }
}
// ---- the owner's browser: no ads, and every site's links through the proxy (owner, 2026-12-20)
{
    const m = await loadFn('p/[[path]].js');
    const { OWNER_KEY } = await import('./functions_loader.mjs');
    const gate = await loadFn('_owner.js');
    const env = { OWNER_KEY };
    const SITES = `${gate.SITES_COOKIE}=${await gate.sitesToken(env)}`;
    ok('surfUrl: an https link to any public site -> its /p/ address; never http, a port, the app\'s domains or BAnQ', m.surfUrl('https://www.wordreference.com/x?a=1#b') === '/p/www.wordreference.com/x?a=1#b'
        && m.surfUrl('//cnn.com/z') === '/p/cnn.com/z' && m.surfUrl('http://a.com/') === '' && m.surfUrl('https://a.com:8443/') === '' && m.surfUrl('https://ai-ebook-reader.uk/') === ''
        && m.surfUrl('https://web.ai-ebook-reader.uk/p/x') === '' && m.surfUrl('https://www.banq.qc.ca/') === '' && m.surfUrl('/relative') === '' && m.surfUrl('mailto:a@b.c') === '');
    ok('adHost: the ad networks and their subdomains, not Google itself or the site', m.adHost('pagead2.googlesyndication.com') && m.adHost('securepubads.g.doubleclick.net') && m.adHost('cdn.taboola.com')
        && m.adHost('go.ezojs.com') && !m.adHost('google.com') && !m.adHost('www.googletagmanager.com') && !m.adHost('notdoubleclick.net') && !m.adHost('www.bbc.co.uk'));
    { let html = ''; new HeadInjector('www.bbc.co.uk', PROXY_HOSTS, true).element({ prepend(x) { html = x; } });
      let plain = ''; new HeadInjector('www.bbc.co.uk', PROXY_HOSTS).element({ prepend(x) { plain = x; } });
      ok('the owner\'s panel is told to surf and which ad hosts to blank; a visitor\'s is not', /data-surf="1"/.test(html) && /data-adhosts="[^"]*doubleclick\.net/.test(html) && !/data-surf|data-adhosts/.test(plain), html); }
    const callAs = (path, headers = {}) => { const request = new Request(P + path, { headers }); return onRequest({ request, params: { path: new URL(request.url).pathname.replace(/^\/p\//, '').split('/').map(decodeURIComponent) }, env }); };
    reply = () => new Response(null, { status: 302, headers: { location: 'https://www.wordreference.com/definition/x' } });
    let r = await callAs('/p/www.bbc.co.uk/learningenglish/', { cookie: SITES, 'sec-fetch-dest': 'script' });
    ok('the owner: a redirect to another site stays in the proxy', r.status === 302 && r.headers.get('location') === '/p/www.wordreference.com/definition/x', r.headers.get('location'));
    reply = () => new Response('ok', { headers: { 'content-type': 'text/plain' } });
}
// ---- a page refused while reading goes to the site itself (owner, 2026-12-20)
{
    const doc = { 'sec-fetch-dest': 'document' };
    const pageCall = (path, headers) => call(path, { headers });
    reply = () => new Response('<html><title>Just a moment...</title></html>', { status: 403, headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' } });
    let r = await pageCall('/p/francaisfacile.rfi.fr/fr/exercices/?a=1', doc);
    ok('a bot check on a page -> 302 to the site itself (no second try)', r.status === 302 && r.headers.get('location') === 'https://francaisfacile.rfi.fr/fr/exercices/?a=1' && r.headers.get('x-proxy-refused') === 'challenge', r.status + ' ' + r.headers.get('location'));
    reply = () => new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain' } });
    asked = []; r = await pageCall('/p/francaisfacile.rfi.fr/fr/', doc);
    ok('an «access denied» page -> the site itself, asked once', r.status === 302 && r.headers.get('location') === 'https://francaisfacile.rfi.fr/fr/' && asked.length === 1);
    r = await pageCall('/p/francaisfacile.rfi.fr/build/a.js', { 'sec-fetch-dest': 'script' });
    ok('a refused script or picture is passed on as it is (only pages move)', r.status === 403);
    reply = () => new Response(null, { status: 302, headers: { location: 'https://validate.perfdrive.com/?ssa=1' } });
    r = await pageCall('/p/francaisfacile.rfi.fr/fr/x', doc);
    ok('a redirect to a bot check -> the page on the site itself', r.status === 302 && r.headers.get('location') === 'https://francaisfacile.rfi.fr/fr/x');
    reply = () => new Response('Page introuvable', { status: 404, headers: { 'content-type': 'text/plain' } });
    r = await pageCall('/p/francaisfacile.rfi.fr/fr/gone', doc);
    ok('a missing page (404) is shown through the proxy as before, its text intact', r.status === 404 && (await r.text()).includes('Page introuvable'));
    reply = () => new Response('busy', { status: 503, headers: { 'content-type': 'text/plain' } });
    r = await pageCall('/p/francaisfacile.rfi.fr/fr/', doc);
    ok('a site that is down (503) is not a refusal: shown as it is', r.status === 503);
}
// ---- /api/proxy-check
{
    const { OWNER_KEY, ownerCookie } = await import('./functions_loader.mjs');
    const check = await loadFn('api/proxy-check.js');
    const env = { OWNER_KEY }, OWNER = await ownerCookie();
    const store = new Map();
    globalThis.caches = { default: { match: async r => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } } };
    const ask = (url, headers = {}) => check.onRequestGet({ request: new Request('https://ai-ebook-reader.pages.dev/api/proxy-check?url=' + encodeURIComponent(url), { headers }), env }).then(r => r.json());
    reply = () => new Response('<html>ok</html>', { headers: { 'content-type': 'text/html' } });
    asked = []; let j = await ask('https://francaisfacile.rfi.fr/fr/');
    ok('a visitor: owner only, no site is asked', j.error === 'owner only' && !j.served && asked.length === 0);
    j = await ask('https://francaisfacile.rfi.fr/fr/', { cookie: OWNER });
    ok('a listed site that answers: ok, served to the owner', j.ok === true && j.served === true && asked.length === 1 && /AI-Ebook-Reader/.test(new Headers(asked[0].init.headers).get('user-agent')) && !new Headers(asked[0].init.headers).has('cookie'));
    asked = []; j = await ask('https://francaisfacile.rfi.fr/fr/other', { cookie: OWNER });
    ok('the same site again within six hours: the kept answer, the site not asked', j.ok === true && asked.length === 0);
    reply = (url) => String(url) === 'https://www.wordreference.com/' ? new Response(null, { status: 301, headers: { location: '/accueil.htm' } }) : new Response('<html>accueil</html>', { headers: { 'content-type': 'text/html' } });
    asked = []; j = await ask('https://www.wordreference.com/', { cookie: OWNER });
    ok('another site, the owner: redirects followed and checked; served', j.ok === true && j.served === true && asked.map(a => a.url).join(' ') === 'https://www.wordreference.com/ https://www.wordreference.com/accueil.htm', JSON.stringify(asked.map(a => a.url)));
    reply = () => new Response('<html><title>Just a moment...</title></html>', { status: 403, headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' } });
    asked = []; j = await ask('https://www.example-blocked.com/', { cookie: OWNER });
    ok('a site behind a bot check: not ok, asked once, nothing tried after', j.ok === false && j.reason === 'challenge' && asked.length === 1);
    for (const bad of ['https://www.banq.qc.ca/', 'https://127.0.0.1/', 'https://localhost/', 'https://web.ai-ebook-reader.uk/p/x/', 'http://www.frenchtoday.com/', 'https://www.frenchtoday.com:8443/']) {
        asked = []; j = await ask(bad, { cookie: OWNER });
        ok(`never asked, never served: ${bad}`, j.ok === false && j.served === false && asked.length === 0);
    }
    delete globalThis.caches;
}
const appOrigin = readFileSync(join(root, 'js', 'saved-links.js'), 'utf8').match(/READING_PROXY_ORIGIN = '([^']+)'/)[1];
ok('the app sends them to the host the proxy serves on', proxyServedHere(new URL(appOrigin).hostname), appOrigin);
const { createHash } = await import('node:crypto');
const scriptHash = createHash('sha256').update(readFileSync(join(root, 'proxy-assets', 'translate.js'))).update(readFileSync(join(root, 'proxy-assets', 'dict-worker.js'))).digest('hex').slice(0, 12);
ok('the injected script address carries the version of proxy-assets/translate.js + dict-worker.js (update TRANSLATE_JS_VERSION after editing them)', TRANSLATE_JS_VERSION === scriptHash, TRANSLATE_JS_VERSION + ' != ' + scriptHash);
// The owner's speech server (functions/api/speech/[[path]].js) answers the proxy's host too, and still no other site.
const { loadFunction, OWNER_KEY, ownerCookie } = await import('./functions_loader.mjs');   // the whole functions/ folder: it imports functions/_owner.js
const speech = await loadFunction('api/speech/[[path]].js');
const speak = (host, origin) => speech.onRequest({ request: new Request(`https://${host}/api/speech/speak`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{"text":"chat","lang":"fr"}' }), env: {}, params: { path: ['speak'] } });
let sr = await speak('web.ai-ebook-reader.uk', 'https://web.ai-ebook-reader.uk');
ok('the speech server lets the reading proxy\'s pages in (503 here only because no tunnel is configured in the test)', sr.status === 503, String(sr.status));
sr = await speak('web.ai-ebook-reader.uk', 'https://evil.example');
ok('... but not another site\'s page', sr.status === 403, String(sr.status));
// Microsoft's neural voices (Azure AI Speech) when the owner's computer does not answer — same function, mocked network.
{
    const calls = [];
    let tunnel = () => new Response('', { status: 530 });
    const store = new Map();
    globalThis.caches = { default: { match: async r => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } } };
    globalThis.fetch = async (url, init = {}) => {
        const u = String(url); calls.push({ u, init });
        if (u.startsWith('https://tunnel.example/')) return tunnel();
        if (u === 'https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1') return new Response(new Uint8Array([0xff, 0xf3, 1, 2]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
        throw new Error('unexpected ' + u);
    };
    const env = { SPEECH_TUNNEL_URL: 'https://tunnel.example', SPEECH_TOKEN: 't', AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' };
    // Microsoft's voices are the owner's only (2026-12-08): these checks run with the owner's cookie; visitors are checked in tests/pronounce_proxy_test.mjs.
    const OWNER = await ownerCookie();
    const say = (body, e = env, path = 'speak', owner = true) => speech.onRequest({ request: new Request('https://ai-ebook-reader.pages.dev/api/speech/' + path, { method: path === 'speak' ? 'POST' : 'GET', headers: { origin: 'https://ai-ebook-reader.pages.dev', 'content-type': 'application/json', ...(owner ? { cookie: OWNER } : {}) }, body: path === 'speak' ? JSON.stringify(body) : undefined }), env: { OWNER_KEY, ...e }, params: { path: [path] } });
    calls.length = 0; let r = await say({ text: 'bonjour visiteur', lang: 'fr' }, env, 'speak', false);
    ok('the computer down, not the owner: no Microsoft voice (the app uses the browser voice)', r.status >= 500 && !calls.some(c => c.u.includes('microsoft')), String(r.status));
    calls.length = 0; r = await say({ text: "l'école <b>", lang: 'fr' });
    const az = calls.find(c => c.u.includes('tts.speech.microsoft.com'));
    ok('the computer down (530): Microsoft\'s voice answers with MP3', r.status === 200 && r.headers.get('content-type') === 'audio/mpeg' && r.headers.get('x-speech-engine') === 'azure');
    ok('... asked officially (Azure key header, SSML with the books\' French voice, the text escaped)', az && new Headers(az.init.headers).get('ocp-apim-subscription-key') === 'k'
        && az.init.body.includes('<voice name="fr-FR-DeniseNeural">l&apos;école &lt;b&gt;</voice>'), az && az.init.body);
    calls.length = 0; r = await say({ text: "l'école <b>", lang: 'fr' });
    ok('the same text again comes from the cache (no second Azure request)', r.status === 200 && !calls.some(c => c.u.includes('microsoft')));
    tunnel = () => new Response(new Uint8Array([82, 73, 70, 70]), { status: 200, headers: { 'content-type': 'audio/wav' } });
    calls.length = 0; r = await say({ text: 'bonjour', lang: 'fr' });
    ok('the computer up: its voice (Kokoro), Azure not asked', r.status === 200 && r.headers.get('content-type') === 'audio/wav' && !calls.some(c => c.u.includes('microsoft')));
    tunnel = () => new Response('too long', { status: 400 });
    calls.length = 0; r = await say({ text: 'x', lang: 'fr' });
    ok('a real refusal of the computer (4xx) is passed on, not replaced', r.status === 400 && !calls.some(c => c.u.includes('microsoft')));
    calls.length = 0; r = await say({ text: 'hello', lang: 'en' }, { AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope', AZURE_SPEECH_VOICES: 'en=en-US-JennyNeural, fr=fr-CA-SylvieNeural' });
    ok('no tunnel configured: Azure alone; AZURE_SPEECH_VOICES picks the voice', r.status === 200 && calls.length === 1 && calls[0].init.body.includes('en-US-JennyNeural'));
    r = await say({ text: 'x'.repeat(1001), lang: 'fr' }, { AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' });
    ok('an over-long text is not sent to Azure (quota)', r.status === 502);
    r = await say({ text: 'x', lang: 'zz' }, { AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' });
    ok('a language without a voice → 502 (the app falls back)', r.status === 502);
    tunnel = () => new Response('', { status: 530 });
    r = await say(null, env, 'health');
    const h = await r.json();
    ok('health with the computer down says Microsoft\'s voices are there (the app keeps «Локальний голос» working)', h.ok === true && h.device === 'azure' && h.languages.fr === 'azure' && h.languages.uk === 'azure');
    // 2026-12-18: the owner's /health does not wait for the computer at all (the phone's 1.5 s ran out with the computer off).
    let hang = false;
    tunnel = () => { hang = true; return new Promise(() => {}); };
    calls.length = 0; r = await say(null, env, 'health');
    ok('the owner\'s health answers at once without asking the computer', r.status === 200 && (await r.json()).device === 'azure' && !hang && !calls.length);
    tunnel = () => new Response(JSON.stringify({ ok: true, languages: { fr: 'kokoro' } }), { status: 200, headers: { 'content-type': 'application/json' } });
    calls.length = 0; r = await say(null, env, 'health', false);
    ok('anyone else\'s health still asks the computer (no Microsoft for visitors)', r.status === 200 && calls.some(c => c.u.startsWith('https://tunnel.example/')) && (await r.json()).languages.fr === 'kokoro');
    tunnel = () => new Response('', { status: 530 });
    calls.length = 0; r = await say(null, env, 'health', false);
    ok('anyone else\'s health with the computer down: an error, not Microsoft', r.status >= 500 && !calls.some(c => c.u.includes('microsoft')), String(r.status));
    r = await say({ text: 'x', lang: 'fr' }, {});
    ok('nothing configured → 503, as before', r.status === 503);
    r = await say({ text: 'x', lang: 'fr' }, { AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'west europe; evil' });
    ok('a malformed region is not used in the address', r.status === 503);
    delete globalThis.caches;
}
console.log('ALL PASS');
