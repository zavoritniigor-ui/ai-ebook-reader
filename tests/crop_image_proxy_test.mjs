// Unit test of /api/crop-image (functions/api/crop-image.js): the page crop for Google Lens in one tap (owner, 2026-12-10).
// Who may store a crop (the owner, same origin, PNG/JPEG, ≤ 8 MB), that it is kept only for a while, that «go» waits for
// the picture and then sends the tab to Google Lens with the picture's own address, and that the picture is served as is.
// Run: node tests/crop_image_proxy_test.mjs
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';

const ok = (name, cond, extra = '') => { if (!cond) { console.error('FAIL', name, extra); process.exit(1); } console.log('PASS', name); };
const api = await loadFunction('api/crop-image.js');
const OWNER = await ownerCookie();
const O = 'https://ai-ebook-reader.uk';
function kv() {
    const m = new Map();
    return { m, async get(k, o) { if (!m.has(k)) return null; const e = m.get(k); return o?.type === 'arrayBuffer' ? e.v : (typeof e.v === 'string' ? e.v : null); },
             async put(k, v, o) { m.set(k, { v, ttl: o?.expirationTtl }); } };
}
const env = (extra = {}) => ({ OWNER_KEY, SYNC: kv(), ...extra });
const ID = 'a'.repeat(32), PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
const post = ({ e, id = ID, headers = {}, body = PNG } = {}) => api.onRequestPost({ request: new Request(`${O}/api/crop-image?id=${id}`, {
    method: 'POST', headers: { origin: O, cookie: OWNER, 'content-type': 'image/png', ...headers }, body }), env: e });
const get = (q, e, headers = {}) => api.onRequestGet({ request: new Request(`${O}/api/crop-image${q}`, { headers }), env: e });

// ---- who may
let e = env();
ok('GET for the owner: available', (await (await get('', e, { cookie: OWNER })).json()).available === true);
ok('GET for anyone else: not available', (await (await get('', e)).json()).available === false);
ok('GET without the SYNC store: not available, even for the owner', (await (await get('', { OWNER_KEY }, { cookie: OWNER })).json()).available === false);
ok('POST by anyone else: 403, nothing stored', (await post({ e, headers: { cookie: '' } })).status === 403 && e.SYNC.m.size === 0);
ok('POST from another site: 403', (await post({ e, headers: { origin: 'https://evil.example' } })).status === 403 && e.SYNC.m.size === 0);
ok('POST with a bad id: 400', (await post({ e, id: '../x' })).status === 400);
ok('POST of something that is not a picture: 415', (await post({ e, headers: { 'content-type': 'text/html' } })).status === 415 && e.SYNC.m.size === 0);
ok('POST of an empty body: 400', (await post({ e, body: new Uint8Array(0) })).status === 400);
ok('POST over 8 MB: 413', (await post({ e, body: new Uint8Array(8 * 1024 * 1024 + 1) })).status === 413 && e.SYNC.m.size === 0);
ok('POST without the SYNC store: 501', (await post({ e: { OWNER_KEY } })).status === 501);

// ---- stored for a while, then Lens
let r = await post({ e });
ok('the owner\'s crop is stored', r.status === 200 && (await r.json()).ok === true);
ok('... for 10 minutes only', [...e.SYNC.m.values()].every(x => x.ttl === 600) && e.SYNC.m.size === 2);
r = await get(`?go=${ID}&hl=uk`, e);
const loc = new URL(r.headers.get('location') || 'about:blank');
ok('«go» sends the tab to Google Lens', r.status === 302 && loc.origin === 'https://lens.google.com' && loc.pathname === '/uploadbyurl', loc.href);
ok('... with the picture\'s own address on this server, and the menu language', loc.searchParams.get('url') === `${O}/api/crop-image?id=${ID}` && loc.searchParams.get('hl') === 'uk', loc.href);
r = await get(`?go=${ID}&hl=x"y`, e);
ok('... a strange hl= is left out', !new URL(r.headers.get('location')).searchParams.has('hl'));
r = await get(`?id=${ID}`, e);
const got = new Uint8Array(await r.arrayBuffer());
ok('the picture is served as it was sent, as a PNG, not sniffed', r.status === 200 && r.headers.get('content-type') === 'image/png'
    && r.headers.get('x-content-type-options') === 'nosniff' && got.length === PNG.length && got.every((b, i) => b === PNG[i]));
ok('an unknown or malformed id: 404', (await get(`?id=${'b'.repeat(32)}`, e)).status === 404 && (await get('?id=zz', e)).status === 404);

// ---- «go» waits while the picture is still uploading (the tab is opened by the tap, before the upload ends)
e = env();
const waiting = get(`?go=${ID}`, e);
await new Promise(res => setTimeout(res, 900));
await post({ e });
r = await waiting;
ok('«go» opened before the upload ended waits for it, then goes to Lens', r.status === 302 && /lens\.google\.com/.test(r.headers.get('location')));
ok('«go» with a bad id: a 404 page, no redirect', (await get('?go=../../x', e)).status === 404);
console.log('ALL CROP IMAGE PROXY CHECKS PASSED');
