// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /p/<host>/<path> — a reading proxy for exercise sites, so a word or sentence on them can be
// translated (owner, 2026-11-21: «проксі сервер на нашому домені … щоб переклад працював на сайті, який ми будемо
// відкривати через цей проксі сервер»).
//
// Safety rules (each one load-bearing):
// - NEVER on the app's own origins: a proxied site's scripts would run next to the reader's books, AI keys and sync code.
//   It answers only on hosts made for it (proxyServedHere): web.ai-ebook-reader.uk and branch previews
//   (<branch>.ai-ebook-reader.pages.dev) — an allow-list, so a new domain of the app never gets it by accident.
// - Only the hosts in PROXY_HOSTS: not an open proxy. Everything else on the page loads directly in the browser.
// - An ordinary request with the app's honest User-Agent: no cookies are sent or kept, no browser disguise, nothing that
//   gets around a site's protection. A site that refuses the server simply stays unavailable here.
// - The site's own framing and CSP headers are dropped (the page is shown on our host), cookies are never set.
// - The one exception: the owner's library session (functions/_library_session.js). Library hosts (*.banq.qc.ca, e.g.
//   PressReader at www-pressreader-com.res.banq.qc.ca) open only for the owner (functions/_owner.js); for them alone the
//   library's cookies go to the owner's browser and back, with the browser's own User-Agent. Nothing is kept here.
// HTML gets its links to allowed hosts and its root-relative links rewritten to /p/<host>/…, and two scripts of ours:
// proxy-assets/translate.js (select a word or a sentence → translation, 🔊) — injected first in <head>.
// The H5P CDNs too: their stylesheets name icon fonts the CDN gives only to H5P's own sites (CORS), so the exercise's
// buttons lost their icons when the CSS came straight from the CDN.
// BAnQ (Bibliothèque et Archives nationales du Québec, owner 2026-12-08): the site, its digital collections and their documents.
export const PROXY_HOSTS = new Set(['francaisfacile.rfi.fr', 's.francaisfacile.rfi.fr', 'fle-rfi.h5p.com', 'c.h5p.io', 'eu-west-1.cdn.h5p.com', 'www.francaisfacile.com', 'www.banq.qc.ca', 'numerique.banq.qc.ca', 'collections.banq.qc.ca']);
import { isSessionHost, upstreamCookie, downstreamCookie, clearCookies, ownerGatePage, SESSION_SUFFIX } from '../_library_session.js';
import { isOwner } from '../_owner.js';
// A host whose addresses are pointed at /p/<host>/ (the listed sites, and the library's for the owner's session).
export const proxiedHost = host => PROXY_HOSTS.has(host) || isSessionHost(host);
export const PROXY_SERVING_HOST = 'web.ai-ebook-reader.uk';
export const proxyServedHere = hostname => hostname === PROXY_SERVING_HOST || /^[a-z0-9-]+\.ai-ebook-reader\.pages\.dev$/.test(hostname);
const UA = 'AI-Ebook-Reader/1.0 (reading proxy; +https://ai-ebook-reader.pages.dev)';
// The first 12 hex of the SHA-256 of proxy-assets/translate.js + proxy-assets/dict-worker.js, in their addresses: the domain's browser cache keeps static files
// for hours, so without it a phone kept an old script (tests/reading_proxy_test.mjs checks it matches the file).
export const TRANSLATE_JS_VERSION = 'cfbda916301d';
const DROP_HEADERS = ['content-security-policy', 'content-security-policy-report-only', 'x-frame-options', 'set-cookie', 'clear-site-data',
    'cross-origin-embedder-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy', 'content-length', 'content-encoding',
    'strict-transport-security', 'report-to', 'nel', 'permissions-policy', 'alt-svc'];
const PASS_REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'range', 'if-none-match', 'if-modified-since'];

// An URL as the page wrote it → where the browser must ask for it on our host (unchanged when it is not ours to proxy).
export function proxiedUrl(raw, currentHost) {
    const v = String(raw || '').trim();
    if (!v || /^(#|data:|blob:|javascript:|mailto:|tel:|about:)/i.test(v)) return raw;
    if (v.startsWith('//')) return proxiedUrl('https:' + v, currentHost);
    if (v.startsWith('/')) return v.startsWith('/p/') ? v : `/p/${currentHost}${v}`;
    if (/^https?:\/\//i.test(v)) {
        try { const u = new URL(v); if (proxiedHost(u.host)) return `/p/${u.host}${u.pathname}${u.search}${u.hash}`; } catch (e) {}
    }
    return raw;   // relative paths resolve against /p/<host>/… by themselves; other sites load directly
}
const srcset = (value, host) => value.split(',').map(part => { const [u, ...d] = part.trim().split(/\s+/); return [proxiedUrl(u, host), ...d].join(' '); }).join(', ');

class AttrRewriter {
    constructor(host, attr) { this.host = host; this.attr = attr; }
    element(el) {
        const v = el.getAttribute(this.attr);
        if (v === null) return;
        const out = this.attr === 'srcset' ? srcset(v, this.host) : proxiedUrl(v, this.host);
        if (out !== v) el.setAttribute(this.attr, out);
    }
}
// Inline scripts carry addresses as text, often JSON-escaped («https:\/\/fle-rfi.h5p.com\/content\/…»): RFI builds its H5P
// exercise frame from such a string once cookies are accepted, and H5P keeps its own request URLs the same way. The text
// is collected (it arrives in chunks) and allowed hosts are pointed at /p/<host>/ before the page ever sees them.
const SESSION_IN_TEXT = new RegExp(`https:(\\\\)?/\\\\?/((?:[a-z0-9-]+\\.)*${SESSION_SUFFIX.replace(/\./g, '\\.')})\\\\?/`, 'g');
export class InlineScriptRewriter {
    constructor() { this.buf = ''; }
    element(el) { this.skip = el.hasAttribute('src'); this.buf = ''; }
    text(t) {
        if (this.skip) return;
        this.buf += t.text;
        if (!t.lastInTextNode) { t.remove(); return; }
        let out = this.buf; this.buf = '';
        for (const h of PROXY_HOSTS) {
            out = out.split(`https:\\/\\/${h}\\/`).join(`\\/p\\/${h}\\/`).split(`https://${h}/`).join(`/p/${h}/`);
        }
        // library hosts are many (the sign-in gateway gives every resource its own: www-pressreader-com.res.banq.qc.ca)
        out = out.replace(SESSION_IN_TEXT, (m, esc, h) => esc ? `\\/p\\/${h}\\/` : `/p/${h}/`);
        t.replace(out, { html: true });
    }
}
export class HeadInjector {
    constructor(host) { this.host = host; }
    element(el) {
        // First in <head>, not deferred: it must wrap fetch / XMLHttpRequest before the site's own scripts run.
        // charset="utf-8": without it a script is read in the PAGE's encoding, and a windows-1252 site (francaisfacile.com)
        // turned the panel's Ukrainian labels and emoji into «Ð£ÐºÑ€Ð°Ñ—Ð½ÑÑŒÐºÐ°», «ðŸ"Š».
        el.prepend(`<script src="/proxy-assets/translate.js?v=${TRANSLATE_JS_VERSION}" charset="utf-8" data-host="${this.host}" data-hosts="${[...PROXY_HOSTS].join(' ')}" data-session="${SESSION_SUFFIX}"></script>`, { html: true });
    }
}

const html = (body, status, extra = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'same-origin', ...extra } });

export async function onRequest({ request, params, env }) {
    const here = new URL(request.url);
    if (!proxyServedHere(here.hostname)) return new Response('Not here', { status: 404 });
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const parts = Array.isArray(params.path) ? params.path : String(params.path || '').split('/');
    const host = parts[0] || '';
    // «Вийти з бібліотеки»: the library's cookies removed from this browser.
    if (host === '_library' && parts[1] === 'clear') {
        const out = new Headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        for (const c of clearCookies(request)) out.append('set-cookie', c);
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Бібліотека</title><p style="font:18px system-ui;margin:40px 16px">Ви вийшли з бібліотеки на цьому пристрої.</p>', { status: 200, headers: out });
    }
    if (!proxiedHost(host)) return new Response('This site is not on the list', { status: 403 });
    // The library's session: the owner's alone; anyone else gets the sign-in page and nothing is asked of the library.
    // 200, not 401: an app service worker installed on this domain before sw.js left /p/ alone swapped any non-ok page
    // for the app's start screen.
    const session = isSessionHost(host) && await isOwner(request, env);
    if (!PROXY_HOSTS.has(host) && !session) {
        const direct = `https://${host}${here.pathname.slice(`/p/${host}`.length) || '/'}${here.search}`;
        return request.method === 'GET' ? html(ownerGatePage(here.pathname + here.search, direct), 200) : new Response('Owner only', { status: 403 });
    }
    // The path exactly as the browser sent it (already percent-encoded: «actualit%C3%A9»); params.path is decoded, and
    // encoding it again turned é into %25C3%25A9 — a 404 on every accented address.
    const upstream = new URL(`https://${host}${here.pathname.slice(`/p/${host}`.length) || '/'}${here.search}`);

    const headers = new Headers({ 'user-agent': UA });
    for (const h of PASS_REQUEST_HEADERS) { const v = request.headers.get(h); if (v) headers.set(h, v); }
    if (session) {
        // as the owner's own browser would ask: its User-Agent, the library's cookies, a form posted from the library's page
        const ua = request.headers.get('user-agent'); if (ua) headers.set('user-agent', ua);
        const cookie = upstreamCookie(request, host); if (cookie) headers.set('cookie', cookie);
        if (request.method === 'POST') headers.set('origin', upstream.origin);
    }
    // The page that asked, as the site would see it (embeds such as H5P check where they are shown).
    const ref = request.headers.get('referer');
    if (ref) { try { const r = new URL(ref); const m = r.pathname.match(/^\/p\/([^/]+)(\/.*)?$/); if (m && proxiedHost(m[1])) headers.set('referer', `https://${m[1]}${m[2] || '/'}${r.search}`); } catch (e) {} }
    let res;
    try {
        res = await fetch(upstream.href, { method: request.method, headers, body: request.method === 'POST' ? await request.arrayBuffer() : undefined, redirect: 'manual' });
    } catch (e) { return new Response('The site did not answer', { status: 502 }); }

    const out = new Headers(res.headers);
    for (const h of DROP_HEADERS) out.delete(h);
    out.set('x-robots-tag', 'noindex, nofollow');
    if (session) {
        for (const c of (res.headers.getSetCookie ? res.headers.getSetCookie() : [])) { const mine = downstreamCookie(c, host); if (mine) out.append('set-cookie', mine); }
        if (/text\/html|json/i.test(res.headers.get('content-type') || '')) out.set('cache-control', 'private, no-store');
    }
    out.set('referrer-policy', 'same-origin');
    const link = res.headers.get('link');
    if (link) out.set('link', link.replace(/<([^>]+)>/g, (m, u) => `<${proxiedUrl(u, host)}>`));
    const loc = res.headers.get('location');
    if (loc) out.set('location', proxiedUrl(new URL(loc, upstream).href, host));
    const type = res.headers.get('content-type') || '';
    if (/text\/html/i.test(type) && request.method !== 'HEAD') {
        let rw = new HTMLRewriter().on('head', new HeadInjector(host)).on('script', new InlineScriptRewriter());
        for (const [sel, attr] of [['a', 'href'], ['link', 'href'], ['script', 'src'], ['img', 'src'], ['img', 'srcset'], ['source', 'src'], ['source', 'srcset'],
            ['audio', 'src'], ['video', 'src'], ['video', 'poster'], ['iframe', 'src'], ['form', 'action'], ['track', 'src']]) rw = rw.on(`${sel}[${attr}]`, new AttrRewriter(host, attr));
        return rw.transform(new Response(res.body, { status: res.status, statusText: res.statusText, headers: out }));
    }
    if (/text\/css/i.test(type) && request.method !== 'HEAD') {
        const css = (await res.text()).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => `url(${q}${proxiedUrl(u, host)}${q})`);
        return new Response(css, { status: res.status, headers: out });
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}
