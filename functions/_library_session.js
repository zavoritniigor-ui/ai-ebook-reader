// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// The owner's library session through the reading proxy (functions/p/[[path]].js). Not a route: no onRequest here.
//
// Owner, 2026-12-08: PressReader and the other resources of BAnQ (Bibliothèque et Archives nationales du Québec) open
// only after the library's sign-in, at addresses like www-pressreader-com.res.banq.qc.ca; the owner wants them in the
// reader's «Посилання» with the translation panel, on the tablet too, and chose this over the bookmark knowing that the
// library's rules may not allow it.
//
// How it stays the owner's alone and stores nothing:
// - Only the owner (functions/_owner.js cookie, on the proxy's own domain) gets these hosts; anyone else gets the owner
//   sign-in page and nothing is fetched from the library for them.
// - The library's cookies never stay on the server: each Set-Cookie of a library host is handed to the owner's browser
//   as an HttpOnly, Secure cookie of the proxy's domain («ppc|<h or d><domain>|<name>», Path=/p/), and comes back with
//   the next request, when the proxy gives it to the library hosts it belongs to — like any browser would. Only cookies
//   of *.banq.qc.ca are taken. The library password is typed into the library's own form; the proxy passes the form on
//   and keeps nothing.
// - «Вийти з бібліотеки»: /p/_library/clear removes every library cookie from the browser.
export const SESSION_SUFFIX = 'banq.qc.ca';
export const SESSION_HOST = /^(?:[a-z0-9-]+\.)*banq\.qc\.ca$/;
const PREFIX = 'ppc|';
const OWNER_COOKIE_NAME = 'reader_owner';   // never handed to a site (functions/_owner.js OWNER_COOKIE)

export const isSessionHost = host => SESSION_HOST.test(String(host || '').toLowerCase());

function parseCookieHeader(header) {
    const out = [];
    for (const part of String(header || '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0) out.push([part.slice(0, i).trim(), part.slice(i + 1).trim()]);
    }
    return out;
}

// The Cookie header for a library host: its cookies the browser gave back to us, and those the site's own scripts set
// under /p/<host>/ (document.cookie); never the owner's cookie or another site's.
export function upstreamCookie(request, host) {
    const out = [];
    for (const [name, value] of parseCookieHeader(request.headers.get('cookie'))) {
        if (name === OWNER_COOKIE_NAME) continue;
        if (name.startsWith(PREFIX)) {
            const [, scope, original] = name.split('|');
            if (!scope || !original) continue;
            const kind = scope[0], domain = scope.slice(1);
            const match = kind === 'h' ? host === domain : (host === domain || host.endsWith('.' + domain));
            if (match && isSessionHost(domain)) out.push(`${original}=${value}`);
        } else if (!name.includes('|')) {
            out.push(`${name}=${value}`);
        }
    }
    return out.join('; ');
}

// A library's Set-Cookie → the same cookie for the owner's browser on the proxy's domain (null: not taken).
export function downstreamCookie(setCookie, host) {
    const parts = String(setCookie).split(';').map(s => s.trim()).filter(Boolean);
    const first = parts.shift() || '', eq = first.indexOf('=');
    if (eq <= 0) return null;
    const name = first.slice(0, eq).trim(), value = first.slice(eq + 1).trim();
    if (!/^[!#$%&'*+\-.^_`~0-9A-Za-z]+$/.test(name)) return null;
    let domain = '', keep = [];
    for (const p of parts) {
        const [k, ...v] = p.split('='), key = k.trim().toLowerCase();
        if (key === 'domain') domain = v.join('=').trim().replace(/^\./, '').toLowerCase();
        else if (key === 'max-age' || key === 'expires') keep.push(p);
    }
    if (domain && !(host === domain || host.endsWith('.' + domain))) return null;   // a cookie for some other site
    const scope = domain ? 'd' + domain : 'h' + host;
    if (!isSessionHost(scope.slice(1))) return null;
    return [`${PREFIX}${scope}|${name}=${value}`, 'Path=/p/', ...keep, 'HttpOnly', 'Secure', 'SameSite=Lax'].join('; ');
}

// «Вийти з бібліотеки»: every library cookie this browser holds, expired.
export function clearCookies(request) {
    return parseCookieHeader(request.headers.get('cookie')).filter(([n]) => n.startsWith(PREFIX))
        .map(([n]) => `${n}=; Path=/p/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
}

// The page a visitor (or the owner on a new device) sees instead of a library page.
// back: this page on the proxy (where to go once signed in); direct: the library's own address (opens without translation).
export function ownerGatePage(back, direct) {
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    return `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Бібліотека: вхід власника</title><meta name="robots" content="noindex">
<style>body{font:17px/1.5 system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#1c1d21}
input,button{font:inherit;width:100%;min-height:44px;margin-top:10px;box-sizing:border-box;border-radius:10px;border:1px solid #c7ccd6;padding:0 12px}
button{background:#1a56db;color:#fff;border:0;font-weight:600}.err{color:#b42318}</style></head><body>
<h1>Сторінка бібліотеки</h1>
<p>Сторінки бібліотеки з вашим входом відкриваються тут з перекладом тільки на пристроях власника. Введіть пароль власника один раз на цьому пристрої.</p>
<form id="f" data-back="${esc(back)}"><input id="k" type="password" autocomplete="current-password" required placeholder="Пароль власника"><button type="submit">Увійти</button></form>
<p id="m" class="err" hidden></p>
<p><a href="${esc(direct)}" rel="noreferrer">Відкрити сайт бібліотеки напряму (без перекладу)</a></p>
<script src="/proxy-assets/owner-gate.js"></script></body></html>`;
}
