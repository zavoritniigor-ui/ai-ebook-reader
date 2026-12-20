// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/voice-pass — the owner's Microsoft voice on pages opened through the reading proxy
// (owner, 2026-12-20: «голос Microsoft на RFI»; functions/_owner.js explains the voice cookie).
//   On the app's host:   GET ?to=/p/<host>/<path> -> 302 to the proxy's host; the owner's way carries a two-minute pass.
//   On the proxy's host: GET ?p=<pass>&to=/p/… -> the voice cookie (Path=/api/speech) and 302 to /p/….
// A link in the app (js/saved-links.js readingProxyOpenUrl) opens this as a top-level page in a tab of its own, so the
// app's own cookie comes along. `to` is only ever a /p/ page of a host the proxy serves: never an open redirect.
// The owner's own sites (owner, 2026-12-20: any link the proxy is let into, functions/_proxy_check.js): the same pass also
// gives the sites cookie (functions/_owner.js SITES_COOKIE). A /p/ page of a site not on the proxy's list is opened only on
// the owner's way; for anyone else, or a stale pass, it is 404 here, never a redirect to the site (no open redirect).
import { isOwner, voicePass, voicePassValid, voiceToken, voiceCookieHeader, sitesToken, sitesCookieHeader } from '../_owner.js';
import { proxiedHost, ownerSiteHost, PROXY_SERVING_HOST } from '../p/[[path]].js';

const PROXY_ORIGIN = 'https://' + PROXY_SERVING_HOST;
// '/p/francaisfacile.rfi.fr/fr/exercices/…?a=1#x' -> the same, or '' for anything else. anySite: also a public site that is
// not on the proxy's list (the owner's own links).
export function proxyPath(to, anySite = false) {
    const raw = String(to || '');
    if (!raw.startsWith('/p/') || raw.includes('\\')) return '';
    let u;
    try { u = new URL(raw, PROXY_ORIGIN); } catch (e) { return ''; }
    if (u.origin !== PROXY_ORIGIN || !u.pathname.startsWith('/p/')) return '';
    const host = u.pathname.split('/')[2] || '';
    return proxiedHost(host) || (anySite && ownerSiteHost(host)) ? u.pathname + u.search + u.hash : '';
}
const go = (location, cookies = []) => {
    const headers = new Headers({ location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    for (const c of cookies) headers.append('set-cookie', c);
    return new Response(null, { status: 302, headers });
};

export async function onRequestGet({ request, env }) {
    const url = new URL(request.url);
    const path = proxyPath(url.searchParams.get('to'), true);
    if (!path) return new Response('not found', { status: 404 });
    const listed = !!proxyPath(path);
    const pass = url.searchParams.get('p');
    if (pass !== null) {
        // The proxy's host: a valid pass becomes the voice and sites cookies; a stale or forged one simply opens a listed page.
        if (url.hostname === PROXY_SERVING_HOST && await voicePassValid(env, pass)) {
            return go(path, [voiceCookieHeader(await voiceToken(env)), sitesCookieHeader(await sitesToken(env))]);
        }
        return listed ? go(path) : new Response('not found', { status: 404 });
    }
    if (await isOwner(request, env)) {
        const p = await voicePass(env);
        if (p) return go(`${PROXY_ORIGIN}/api/voice-pass?p=${p}&to=${encodeURIComponent(path)}`);
    }
    return listed ? go(PROXY_ORIGIN + path) : new Response('not found', { status: 404 });
}
