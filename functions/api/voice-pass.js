// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/voice-pass — the owner's Microsoft voice on pages opened through the reading proxy
// (owner, 2026-12-20: «голос Microsoft на RFI»; functions/_owner.js explains the voice cookie).
//   On the app's host:   GET ?to=/p/<host>/<path> -> 302 to the proxy's host; the owner's way carries a two-minute pass.
//   On the proxy's host: GET ?p=<pass>&to=/p/… -> the voice cookie (Path=/api/speech) and 302 to /p/….
// A link in the app (js/saved-links.js readingProxyOpenUrl) opens this as a top-level page in a tab of its own, so the
// app's own cookie comes along. `to` is only ever a /p/ page of a host the proxy serves: never an open redirect.
import { isOwner, voicePass, voicePassValid, voiceToken, voiceCookieHeader } from '../_owner.js';
import { proxiedHost, PROXY_SERVING_HOST } from '../p/[[path]].js';

const PROXY_ORIGIN = 'https://' + PROXY_SERVING_HOST;
// '/p/francaisfacile.rfi.fr/fr/exercices/…?a=1#x' -> the same, or '' for anything else.
export function proxyPath(to) {
    const raw = String(to || '');
    if (!raw.startsWith('/p/') || raw.includes('\\')) return '';
    let u;
    try { u = new URL(raw, PROXY_ORIGIN); } catch (e) { return ''; }
    if (u.origin !== PROXY_ORIGIN || !u.pathname.startsWith('/p/')) return '';
    const host = u.pathname.split('/')[2] || '';
    return proxiedHost(host) ? u.pathname + u.search + u.hash : '';
}
const go = (location, extra = {}) => new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...extra } });

export async function onRequestGet({ request, env }) {
    const url = new URL(request.url);
    const path = proxyPath(url.searchParams.get('to'));
    if (!path) return new Response('not found', { status: 404 });
    const pass = url.searchParams.get('p');
    if (pass !== null) {
        // The proxy's host: a valid pass becomes the voice cookie; a stale or forged one simply opens the page.
        if (url.hostname === PROXY_SERVING_HOST && await voicePassValid(env, pass)) {
            return go(path, { 'set-cookie': voiceCookieHeader(await voiceToken(env)) });
        }
        return go(path);
    }
    if (await isOwner(request, env)) {
        const p = await voicePass(env);
        if (p) return go(`${PROXY_ORIGIN}/api/voice-pass?p=${p}&to=${encodeURIComponent(path)}`);
    }
    return go(PROXY_ORIGIN + path);
}
