// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/voice-pass — the owner's Microsoft voice on pages opened through the reading proxy
// (owner, 2026-12-20: «голос Microsoft на RFI»; functions/_owner.js explains the voice cookie).
//   On the app's host:   GET ?to=/p/<host>/<path> -> 302 to the proxy's host; the owner's way carries a two-minute pass.
//   On the proxy's host: GET ?p=<pass>&to=/p/… -> the voice cookie (Path=/api/speech) and 302 to /p/….
// A link in the app (js/saved-links.js readingProxyOpenUrl) opens this as a top-level page in a tab of its own, so the
// app's own cookie comes along. Anyone else goes on without a pass, and /p/ sends them to the listed site itself (the proxy
// is the owner's only, 2026-12-22). `to` is only ever a /p/ page of a host the proxy serves: never an open redirect.
// The owner's own sites (owner, 2026-12-20: any link the proxy is let into, functions/_proxy_check.js): the same pass also
// gives the sites cookie (functions/_owner.js SITES_COOKIE). A /p/ page of a site not on the proxy's list is opened only on
// the owner's way; for anyone else, or a stale pass, it is 404 here, never a redirect to the site (no open redirect).
import { isOwner, voicePass, voicePassValid, voiceToken, voiceCookieHeader, sitesToken, sitesCookieHeader } from '../_owner.js';
import { proxiedHost, ownerSiteHost, PROXY_SERVING_HOST } from '../p/[[path]].js';

const PROXY_ORIGIN = 'https://' + PROXY_SERVING_HOST;
// Which app the reader came from (owner, 2026-12-20: «🔗+» on a proxied page, proxy-assets/translate.js): the app's two
// addresses keep their links apart (each its own storage), so the page's «add to my links» must open the same one. Only
// these two, as a plain cookie the panel reads; nothing else is in it.
const APP_ORIGINS = ['https://ai-ebook-reader.uk', 'https://ai-ebook-reader.pages.dev'];
export const appOrigin = value => APP_ORIGINS.includes(String(value || '')) ? String(value) : '';
const appCookieHeader = origin => `reader_app=${encodeURIComponent(origin)}; Path=/; Max-Age=31536000; Secure; SameSite=Lax`;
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
    const app = appOrigin(url.searchParams.get('app'));
    if (url.hostname === PROXY_SERVING_HOST) {
        const cookies = app ? [appCookieHeader(app)] : [];
        // The proxy's host: a valid pass becomes the voice and sites cookies; a stale or forged one simply opens a listed page.
        if (pass !== null && await voicePassValid(env, pass)) {
            return go(path, [voiceCookieHeader(await voiceToken(env)), sitesCookieHeader(await sitesToken(env)), ...cookies]);
        }
        return listed ? go(path, cookies) : new Response('not found', { status: 404 });
    }
    if (pass !== null) return listed ? go(path) : new Response('not found', { status: 404 });
    const from = appOrigin(url.origin);
    const back = from ? `&app=${encodeURIComponent(from)}` : '';
    // json=1: the address itself, for the app to open (js/saved-links.js openReadingProxyLink). A link to this page from the
    // installed app opened INSIDE the app (it is the app's own address), and the ✕ over the site then closed the whole app
    // (owner, 2026-12-20). The app now fetches the address here and opens the proxy's host, outside the app, in a tab of its own.
    // A same-origin answer: another site's page can send the request but never read it.
    const reply = to => url.searchParams.get('json') === '1'
        ? new Response(JSON.stringify({ to }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
        : go(to);
    if (await isOwner(request, env)) {
        const p = await voicePass(env);
        if (p) return reply(`${PROXY_ORIGIN}/api/voice-pass?p=${p}${back}&to=${encodeURIComponent(path)}`);
    }
    if (!listed) return new Response('not found', { status: 404 });
    return reply(from ? `${PROXY_ORIGIN}/api/voice-pass?${back.slice(1)}&to=${encodeURIComponent(path)}` : PROXY_ORIGIN + path);
}
