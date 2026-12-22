// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/proxy-check?url=https://… — does this site let the reading proxy in? (owner, 2026-12-20:
// «посилання додається в будь-якому разі, а застосунок перевіряє, чи пускає сайт проксі. Якщо пускає, відкриває через
// проксі … якщо ні, відкриває напряму».) The app (js/saved-links.js) asks when a link is added and again a day later.
//   -> { host, ok, served, reason?, checked }
//      ok:     the site answered the proxy's own request with a page, not a refusal or a bot check (functions/_proxy_check.js)
//      served: this browser may open that site through the proxy (true: nobody but the owner gets an answer)
// The owner only (2026-12-22): anyone else gets 403 and no site is asked.
// One ordinary GET from the proxy's own server, as the proxy itself asks (its honest User-Agent, no cookies, at most three
// redirects, each checked). Nothing more is tried when a site says no. The answer is per site and kept for six hours, so
// asking again never sends a site more than one request in that time; only the verdict comes back, never the page.
import { isOwner } from '../_owner.js';
import { proxiedHost, ownerSiteHost, PROXY_UA } from '../p/[[path]].js';
import { proxyVerdict, publicHost, readStart } from '../_proxy_check.js';

const KEEP_SECONDS = 6 * 3600;
function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
const cacheKey = host => new Request(`https://proxy-check.ai-ebook-reader.invalid/${host}`);

export async function checkSite(url) {
    let at = url;
    for (let hop = 0; hop < 4; hop++) {
        let res;
        try {
            res = await fetch(at.href, { method: 'GET', redirect: 'manual', headers: { 'user-agent': PROXY_UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' },
                signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
        } catch (e) { return { ok: false, reason: 'no-answer' }; }
        const text = res.status >= 300 && res.status < 400 ? '' : await readStart(res, 32768);
        const verdict = proxyVerdict(res.status, res.headers, text);
        if (!verdict.ok || !verdict.redirect) return verdict.ok ? { ok: true } : { ok: false, reason: verdict.reason };
        let next;
        try { next = new URL(res.headers.get('location'), at); } catch (e) { return { ok: false, reason: 'status' }; }
        if (next.protocol !== 'https:' || !publicHost(next.hostname) || next.port) return { ok: true };   // leaves for elsewhere: the first page answered
        at = next;
    }
    return { ok: true };
}

export async function onRequestGet({ request, env }) {
    if (!(await isOwner(request, env))) return json({ error: 'owner only' }, 403);
    const asked = new URL(request.url).searchParams.get('url') || '';
    let url;
    try { url = new URL(asked); } catch (e) { return json({ error: 'bad url' }, 400); }
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return json({ host, ok: false, served: false, reason: 'not-https' });
    if (!proxiedHost(host) && !ownerSiteHost(host)) return json({ host, ok: false, served: false, reason: 'never' });   // BAnQ, the app's own domains, no public name

    const cache = typeof caches !== 'undefined' ? caches.default : null;
    let kept = null;
    try { kept = cache && await cache.match(cacheKey(host)); } catch (e) {}
    let verdict;
    if (kept) { try { verdict = await kept.json(); } catch (e) { verdict = null; } }
    if (!verdict) {
        verdict = { ...(await checkSite(url)), checked: new Date().toISOString() };
        try { if (cache) await cache.put(cacheKey(host), new Response(JSON.stringify(verdict), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${KEEP_SECONDS}` } })); } catch (e) {}
    }
    return json({ host, served: true, ...verdict });
}
