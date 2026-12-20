// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Does a site let the reading proxy in? (owner, 2026-12-20: «посилання додається в будь-якому разі, а застосунок перевіряє,
// чи пускає сайт проксі … якщо ні, відкриває напряму»). Not a route: no onRequest handler, so Pages makes no URL of it.
// Used by functions/api/proxy-check.js (the app asks before it opens a link through the proxy) and by functions/p/[[path]].js
// (a page that is refused while reading goes to the site directly).
//
// DETECTION ONLY. A refused or challenged answer means the site does not want the proxy, and the reader is sent to the site
// itself. Nothing here tries to get past a site's protection: no other User-Agent, no cookies, no second try, no captcha.

// Pages that say «prove you are human» or «you are a robot»: the bot managers' own words and addresses.
const CHALLENGE_MARKERS = [
    /cf-chl-|challenge-platform|cf_chl_opt|<title>\s*Just a moment\.\.\.\s*<\/title>|Attention Required! \| Cloudflare/i,   // Cloudflare
    /captcha-delivery\.com|datadome/i,                       // DataDome
    /perfdrive\.com|shieldsquare/i,                           // Radware Bot Manager (BAnQ's sign-in, 2026-12-09)
    /_Incapsula_Resource|incapsula|imperva/i,                // Imperva
    /px-captcha|perimeterx|human-challenge/i,                // HUMAN (PerimeterX)
    /Pardon Our Interruption|distil_r_captcha/i,             // Distil / Imperva ABP
    /g-recaptcha|hcaptcha\.com|challenges\.cloudflare\.com\/turnstile/i,   // a captcha box on the page itself
    /<title>\s*Access Denied\s*<\/title>[\s\S]{0,2000}Reference #/i,      // Akamai
    /are you a (?:robot|human)|unusual traffic|automated (?:access|requests|queries)|bot (?:protection|detection)|ddos protection|vous êtes un robot|êtes-vous humain/i,
];
// Hosts a refused visitor is sent to for a check.
const CHALLENGE_HOSTS = /(?:^|\.)(?:captcha-delivery\.com|perfdrive\.com|hcaptcha\.com|challenges\.cloudflare\.com|geo\.captcha-delivery\.com|validate\.perfdrive\.com|px-cloud\.net|perimeterx\.net)$/i;

export const challengeHost = host => CHALLENGE_HOSTS.test(String(host || ''));
export const looksLikeChallenge = text => CHALLENGE_MARKERS.some(re => re.test(String(text || '')));

// What the site's answer says. status/headers from the fetch with redirect: 'manual'; text: the start of its body ('' when
// not read). → { ok: true } or { ok: false, reason }.
export function proxyVerdict(status, headers, text = '') {
    const h = name => (headers && typeof headers.get === 'function' ? headers.get(name) : '') || '';
    if (/challenge/i.test(h('cf-mitigated'))) return { ok: false, reason: 'challenge' };
    if (h('x-datadome') || /datadome/i.test(h('server'))) { if (status >= 400) return { ok: false, reason: 'challenge' }; }
    if (status >= 300 && status < 400) {
        let host = '';
        try { host = new URL(h('location'), 'https://x.invalid/').host; } catch (e) {}
        return challengeHost(host) ? { ok: false, reason: 'challenge' } : { ok: true, redirect: true };
    }
    if (status === 429) return { ok: false, reason: 'too-many' };
    if (status === 401 || status === 403 || status === 407 || status === 451) return { ok: false, reason: looksLikeChallenge(text) ? 'challenge' : 'refused' };
    if (looksLikeChallenge(text) && (status >= 400 || text.length < 20000)) return { ok: false, reason: 'challenge' };   // a big ordinary page may merely mention «captcha»
    if (status >= 500) return { ok: false, reason: 'down' };
    if (status === 404 || status === 410) return { ok: true, missing: true };   // the site answers; that page is simply gone
    if ((status >= 200 && status < 300) || status === 304) return { ok: true };
    return { ok: false, reason: 'status' };
}

// A host the proxy may ask at all: a public name, no port, no address of a machine, never the app's own domains.
export function publicHost(host) {
    const h = String(host || '').toLowerCase();
    if (!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h)) return false;   // letters, dots, a top-level name: no IP, no port
    if (/(?:^|\.)(?:ai-ebook-reader\.uk|ai-ebook-reader\.pages\.dev|localhost|local|internal|intranet|lan|home\.arpa|invalid|test|example|onion)$/.test(h)) return false;
    return true;
}

// The start of a body, at most `limit` characters (a challenge page is small; an ordinary page is not read to its end).
export async function readStart(res, limit = 65536) {
    if (!res.body) return '';
    const reader = res.body.getReader(), dec = new TextDecoder();
    let out = '';
    try {
        while (out.length < limit) {
            const { done, value } = await reader.read();
            if (done) break;
            out += dec.decode(value, { stream: true });
        }
    } catch (e) {}
    try { reader.cancel(); } catch (e) {}
    return out.slice(0, limit);
}
