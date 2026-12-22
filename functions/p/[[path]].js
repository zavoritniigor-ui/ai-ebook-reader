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
// - No library sign-in through here. The owner's library session (*.res.banq.qc.ca: PressReader, ENI…) was tried
//   (#557–#561) and removed on 2026-12-09: the library's sign-in server idp.banq.qc.ca sits behind Radware Bot Manager,
//   which answers a server with a captcha (validate.perfdrive.com), so the sign-in broke halfway with the library's
//   «Erreur technique - page demandée». Those addresses open directly in the browser, where the sign-in works, and the
//   panel comes from the «Переклад» bookmark or the extension (extensions/mauril/). Links to them stay untouched here.
// HTML gets its links to allowed hosts and its root-relative links rewritten to /p/<host>/…, and two scripts of ours:
// proxy-assets/translate.js (select a word or a sentence → translation, 🔊) — injected first in <head>.
// The H5P CDNs too: their stylesheets name icon fonts the CDN gives only to H5P's own sites (CORS), so the exercise's
// buttons lost their icons when the CSS came straight from the CDN.
// BAnQ (Bibliothèque et Archives nationales du Québec) was on the list from 2026-12-08 and taken off on 2026-12-20 (owner:
// «одразу мене кидають в бан як робота»): its site answers the proxy's requests as a robot's. All of *.banq.qc.ca now
// opens directly, like the library's sign-in resources below; the panel there comes from the «Переклад» bookmark or the extension.
// The owner's own sites (owner, 2026-12-20: «посилання додається в будь-якому разі, а застосунок перевіряє, чи пускає сайт
// проксі»): any other public site too, but only for the owner's browser (the sites cookie, functions/_owner.js), so this is
// still no open proxy for anyone else. A page the site refuses (a bot check, 403, 429: functions/_proxy_check.js) is not
// shown here: the reader is sent to the site itself, where the «Переклад» bookmark or Mauril translates. Detection only.
// Since 2026-12-22 the whole proxy is the owner's (owner: «прибрати проксі … для усіх людей крім мене»): the listed sites too
// need the sites cookie. Anyone else's old /p/ address of a listed site is sent to the site itself, nothing fetched.
import { isSitesOwner } from '../_owner.js';
import { proxyVerdict, publicHost, readStart } from '../_proxy_check.js';
// The learning sites among the owner's links (owner, 2026-12-20: «можеш додати їх усі»), each checked that day with
// /api/proxy-check from the proxy's own server: French (Bonjour de France … Radio-Canada OHdio) and English (Breaking News
// English … ESL Lab). js/saved-links.js DEFAULT_LINKS lists them.
// More of them on 2026-12-20 (owner: «шукай ще навчальні сайти … подкасти або аудіо»): only sites whose home page carries no
// ad network, each checked with /api/proxy-check that day.
export const PROXY_HOSTS = new Set(['francaisfacile.rfi.fr', 's.francaisfacile.rfi.fr', 'fle-rfi.h5p.com', 'c.h5p.io', 'eu-west-1.cdn.h5p.com', 'www.francaisfacile.com',
    'www.bonjourdefrance.com', 'www.podcastfrancaisfacile.com', 'www.lepointdufle.net', 'ccdmd.qc.ca', 'vitrinelinguistique.oqlf.gouv.qc.ca', 'lingua.com', 'ici.radio-canada.ca',
    'breakingnewsenglish.com', 'www.newsinlevels.com', 'www.bbc.co.uk', 'learnenglish.britishcouncil.org', 'learningenglish.voanews.com', 'www.elllo.org', 'www.esl-lab.com',
    'francais.lingolia.com', 'www.lalanguefrancaise.com', 'www.laits.utexas.edu', 'www.leplaisirdapprendre.com', 'www.thefrenchexperiment.com', 'www.languageguide.org',
    'www.frenchtoday.com', 'www.learnfrenchwithalexa.com', 'www.talkinfrench.com', 'savoirs.rfi.fr', 'www.innerfrench.com', 'www.coffeebreaklanguages.com',
    'onethinginafrenchday.com', 'www.easyfrench.fm', 'www.ina.fr', 'www.litteratureaudio.com', 'www.audiocite.net', 'librivox.org', 'www.gutenberg.org', 'fr.wikipedia.org',
    'la-conjugaison.nouvelobs.com', 'www.le-dictionnaire.com', 'www.larousse.fr', 'www.bescherelle.com', 'www.cnrtl.fr',
    'learnenglishteens.britishcouncil.org', 'learnenglishkids.britishcouncil.org', 'www.ego4u.com', 'www.englishgrammar.org', 'www.grammar-monster.com', 'www.englisch-hilfen.de',
    'www.grammarly.com', 'www.ef.com', 'americanenglish.state.gov', 'www.rachelsenglish.com', 'www.speakenglishwithvanessa.com', 'www.eslpod.com', 'teacherluke.co.uk',
    'www.allearsenglish.com', 'culips.com', 'www.spotlightenglish.com', 'www.englishlikeanative.co.uk', 'www.leonardoenglish.com', 'etc.usf.edu', 'esl-bits.net',
    'www.storynory.com', 'www.manythings.org', 'simple.wikipedia.org', 'www.vocabulary.com']);
// A host whose addresses are pointed at /p/<host>/.
export const proxiedHost = host => PROXY_HOSTS.has(host);
// Every BAnQ host (its public site, collections, the sign-in gateway *.res.banq.qc.ca): never proxied, a /p/ address is sent there.
const LIBRARY_SIGN_IN = /^(?:[a-z0-9-]+\.)+banq\.qc\.ca$/;
// A site the owner may open here although it is not on the list: a public name, never BAnQ, never the app's own domains.
export const ownerSiteHost = host => publicHost(host) && !LIBRARY_SIGN_IN.test(host);
// The hosts pointed at /p/ on a page of `host`: the list, and for an owner's site that site itself (with or without www.).
export function hostsFor(host) {
    if (PROXY_HOSTS.has(host)) return PROXY_HOSTS;
    const twin = host.startsWith('www.') ? host.slice(4) : 'www.' + host;
    return new Set([...PROXY_HOSTS, host, ...(ownerSiteHost(twin) ? [twin] : [])]);
}
// The owner's browser reads with no ads and keeps the proxy while following links (owner, 2026-12-20: «для мене … блокування
// реклами» and «в режимі серфінгу перевіряти, де буде працювати переклад»). Visitors do not use the proxy at all
// (2026-12-22, above).
// - Ads: scripts, frames and preloads from the ad networks below are dropped from the page, their empty slots hidden, and
//   proxy-assets/translate.js blanks the ones the page's own scripts add later (data-adhosts). Analytics and the site's own
//   scripts stay: dropping them breaks pages.
// - Surfing: a link or a redirect to ANY public site points at /p/<that site>/… too. No question is asked first: the proxy's
//   own request is the check, and a site that refuses it (a bot check, 403, 429) is sent on directly as below, so the page
//   either comes with translation or opens as usual.
export const AD_HOSTS = ['googlesyndication.com', 'doubleclick.net', 'googleadservices.com', 'adservice.google.com', 'amazon-adsystem.com', 'taboola.com',
    'outbrain.com', 'criteo.com', 'criteo.net', 'pubmatic.com', 'ezoic.net', 'ezojs.com', 'ezodn.com', 'ezoic.com', 'mediavine.com', 'adthrive.com', 'prebid.org',
    'rubiconproject.com', 'openx.net', 'adnxs.com', 'smartadserver.com', 'teads.tv', 'moatads.com', '33across.com', 'sharethrough.com', 'casalemedia.com',
    'media.net', 'freestar.com', 'snigel.com', 'nitropay.com', 'yieldmo.com', 'adsafeprotected.com', 'raptive.com', 'carbonads.com', 'buysellads.com'];
export const adHost = host => { const h = String(host || '').toLowerCase(); return AD_HOSTS.some(a => h === a || h.endsWith('.' + a)); };
const adUrl = raw => { try { return adHost(new URL(String(raw || '').trim(), 'https://x.invalid/').hostname); } catch (e) { return false; } };
const AD_SLOTS_CSS = 'ins.adsbygoogle,.adsbygoogle,[id^="google_ads_"],[id^="div-gpt-ad"],[data-ad-slot],[data-google-query-id],.ezoic-ad,[id^="ezoic-pub-ad"],'
    + '[id*="taboola"],[class*="taboola"],.OUTBRAIN,[data-widget-id^="outbrain"],amp-ad,amp-embed,.adthrive-ad,.mv-ad-box{display:none!important}';
class AdRemover { element(el) { const v = el.getAttribute('src') ?? el.getAttribute('href'); if (v !== null && adUrl(v)) el.remove(); } }
class AdSlotRemover { element(el) { el.remove(); } }
class AdStyleInjector { element(el) { el.append(`<style data-pp-ads>${AD_SLOTS_CSS}</style>`, { html: true }); } }
// An absolute https address of any public site → its /p/ address (the owner's surfing); '' when it is not one.
export function surfUrl(raw) {
    const v = String(raw || '').trim();
    if (!/^(https:)?\/\//i.test(v)) return '';
    let u; try { u = new URL(v.startsWith('//') ? 'https:' + v : v); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || u.port || !ownerSiteHost(u.hostname) || u.hostname !== u.host) return '';
    return `/p/${u.host}${u.pathname}${u.search}${u.hash}`;
}
class SurfLinkRewriter {
    element(el) {
        const v = el.getAttribute('href');
        const out = v === null ? '' : surfUrl(v);
        if (out) el.setAttribute('href', out);
    }
}

export const PROXY_SERVING_HOST = 'web.ai-ebook-reader.uk';
export const proxyServedHere = hostname => hostname === PROXY_SERVING_HOST || /^[a-z0-9-]+\.ai-ebook-reader\.pages\.dev$/.test(hostname);
export const PROXY_UA = 'AI-Ebook-Reader/1.0 (reading proxy; +https://ai-ebook-reader.pages.dev)';
// The first 12 hex of the SHA-256 of proxy-assets/translate.js + proxy-assets/dict-worker.js, in their addresses: the domain's browser cache keeps static files
// for hours, so without it a phone kept an old script (tests/reading_proxy_test.mjs checks it matches the file).
export const TRANSLATE_JS_VERSION = '1e9f0facdc81';
const DROP_HEADERS = ['content-security-policy', 'content-security-policy-report-only', 'x-frame-options', 'set-cookie', 'clear-site-data',
    'cross-origin-embedder-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy', 'content-length', 'content-encoding',
    'strict-transport-security', 'report-to', 'nel', 'permissions-policy', 'alt-svc'];
// No Accept-Language: the reader's own language made a site write it into <html lang> (Project Gutenberg answered
// lang="uk-UA" on an English book page), and the panel then read English aloud with the Ukrainian voice — a lone «О» (owner,
// 2026-12-20). A learning site is read in its own language; it gets the site's default, as a visitor without a preference would.
const PASS_REQUEST_HEADERS = ['accept', 'content-type', 'range', 'if-none-match', 'if-modified-since'];

// An URL as the page wrote it → where the browser must ask for it on our host (unchanged when it is not ours to proxy).
export function proxiedUrl(raw, currentHost, hosts = PROXY_HOSTS) {
    const v = String(raw || '').trim();
    if (!v || /^(#|data:|blob:|javascript:|mailto:|tel:|about:)/i.test(v)) return raw;
    if (v.startsWith('//')) return proxiedUrl('https:' + v, currentHost, hosts);
    if (v.startsWith('/')) return v.startsWith('/p/') ? v : `/p/${currentHost}${v}`;
    if (/^https?:\/\//i.test(v)) {
        try { const u = new URL(v); if (hosts.has(u.host)) return `/p/${u.host}${u.pathname}${u.search}${u.hash}`; } catch (e) {}
    }
    return raw;   // relative paths resolve against /p/<host>/… by themselves; other sites load directly
}
const srcset = (value, host, hosts) => value.split(',').map(part => { const [u, ...d] = part.trim().split(/\s+/); return [proxiedUrl(u, host, hosts), ...d].join(' '); }).join(', ');

class AttrRewriter {
    constructor(host, attr, hosts = PROXY_HOSTS) { this.host = host; this.attr = attr; this.hosts = hosts; }
    element(el) {
        const v = el.getAttribute(this.attr);
        if (v === null) return;
        const out = this.attr === 'srcset' ? srcset(v, this.host, this.hosts) : proxiedUrl(v, this.host, this.hosts);
        if (out !== v) el.setAttribute(this.attr, out);
    }
}
// Inline scripts carry addresses as text, often JSON-escaped («https:\/\/fle-rfi.h5p.com\/content\/…»): RFI builds its H5P
// exercise frame from such a string once cookies are accepted, and H5P keeps its own request URLs the same way. The text
// is collected (it arrives in chunks) and allowed hosts are pointed at /p/<host>/ before the page ever sees them.
export class InlineScriptRewriter {
    constructor(hosts = PROXY_HOSTS) { this.buf = ''; this.hosts = hosts; }
    element(el) { this.skip = el.hasAttribute('src'); this.buf = ''; }
    text(t) {
        if (this.skip) return;
        this.buf += t.text;
        if (!t.lastInTextNode) { t.remove(); return; }
        let out = this.buf; this.buf = '';
        for (const h of this.hosts) {
            out = out.split(`https:\\/\\/${h}\\/`).join(`\\/p\\/${h}\\/`).split(`https://${h}/`).join(`/p/${h}/`);
        }
        t.replace(out, { html: true });
    }
}
export class HeadInjector {
    constructor(host, hosts = PROXY_HOSTS, owner = false) { this.host = host; this.hosts = hosts; this.owner = owner; }
    element(el) {
        // First in <head>, not deferred: it must wrap fetch / XMLHttpRequest before the site's own scripts run.
        // charset="utf-8": without it a script is read in the PAGE's encoding, and a windows-1252 site (francaisfacile.com)
        // turned the panel's Ukrainian labels and emoji into «Ð£ÐºÑ€Ð°Ñ—Ð½ÑÑŒÐºÐ°», «ðŸ"Š».
        const own = this.owner ? ` data-surf="1" data-adhosts="${AD_HOSTS.join(' ')}"` : '';
        el.prepend(`<script src="/proxy-assets/translate.js?v=${TRANSLATE_JS_VERSION}" charset="utf-8" data-host="${this.host}" data-hosts="${[...this.hosts].join(' ')}"${own}></script>`, { html: true });
    }
}

export async function onRequest({ request, params, env }) {
    const here = new URL(request.url);
    if (!proxyServedHere(here.hostname)) return new Response('Not here', { status: 404 });
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const parts = Array.isArray(params.path) ? params.path : String(params.path || '').split('/');
    const host = String(parts[0] || '').toLowerCase();
    const owner = await isSitesOwner(request, env);
    if (!owner || !(proxiedHost(host) || ownerSiteHost(host))) {
        // A listed site for anyone but the owner, or a BAnQ address (an old link, a saved /p/ address, a link on a proxied
        // page): straight to the site itself. Only these known names, so this is no open redirect.
        // A redirect, not 401/403: an app service worker installed on this domain before sw.js left /p/ alone swapped any
        // non-ok page for the app's start screen.
        if ((LIBRARY_SIGN_IN.test(host) || proxiedHost(host)) && request.method === 'GET') {
            const direct = `https://${host}${here.pathname.slice(`/p/${host}`.length) || '/'}${here.search}`;
            return new Response(null, { status: 302, headers: { location: direct, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
        }
        return new Response('This site is not on the list', { status: 403 });
    }
    // The path exactly as the browser sent it (already percent-encoded: «actualit%C3%A9»); params.path is decoded, and
    // encoding it again turned é into %25C3%25A9 — a 404 on every accented address.
    const hosts = hostsFor(host);
    const upstream = new URL(`https://${host}${here.pathname.slice(`/p/${host}`.length) || '/'}${here.search}`);

    const headers = new Headers({ 'user-agent': PROXY_UA });
    // A page (a tab or an exercise frame) is always asked for in full: a «not modified» answer would make the browser show
    // its old copy, whose script address still names the old panel (owner, 2026-12-20: the 🔍 of #642 did not come to
    // the tablet). Pictures, scripts and styles keep their «not modified» answers.
    const dest = request.headers.get('sec-fetch-dest') || '';
    const page = /^(document|iframe|frame)$/.test(dest) || (!dest && /text\/html/i.test(request.headers.get('accept') || ''));
    for (const h of PASS_REQUEST_HEADERS) {
        if (page && (h === 'if-none-match' || h === 'if-modified-since')) continue;
        const v = request.headers.get(h); if (v) headers.set(h, v);
    }
    // The page that asked, as the site would see it (embeds such as H5P check where they are shown).
    const ref = request.headers.get('referer');
    if (ref) { try { const r = new URL(ref); const m = r.pathname.match(/^\/p\/([^/]+)(\/.*)?$/); if (m && hosts.has(m[1])) headers.set('referer', `https://${m[1]}${m[2] || '/'}${r.search}`); } catch (e) {} }
    let res;
    try {
        res = await fetch(upstream.href, { method: request.method, headers, body: request.method === 'POST' ? await request.arrayBuffer() : undefined, redirect: 'manual' });
    } catch (e) { return new Response('The site did not answer', { status: 502 }); }

    // A page the site refuses to the proxy (a bot check, «access denied», too many requests): the reader goes to the site
    // itself instead of a block page, and reads there with the «Переклад» bookmark or Mauril. Only the start of a refused
    // answer is read; an ordinary page is never held back. Never a second try with anything changed.
    if (page && request.method === 'GET') {
        const refusedStatus = res.status >= 400 || /challenge/i.test(res.headers.get('cf-mitigated') || '') || (res.status >= 300 && res.status < 400);
        if (refusedStatus) {
            const text = res.status >= 400 ? await readStart(res, 262144) : '';
            const verdict = proxyVerdict(res.status, res.headers, text);
            if (!verdict.ok && verdict.reason !== 'down' && verdict.reason !== 'status') {
                return new Response(null, { status: 302, headers: { location: upstream.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-proxy-refused': verdict.reason } });
            }
            if (res.status >= 400) res = new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers });
        }
    }

    const out = new Headers(res.headers);
    for (const h of DROP_HEADERS) out.delete(h);
    out.set('x-robots-tag', 'noindex, nofollow');
    out.set('referrer-policy', 'same-origin');
    const link = res.headers.get('link');
    if (link) out.set('link', link.replace(/<([^>]+)>/g, (m, u) => `<${proxiedUrl(u, host, hosts)}>`));
    const loc = res.headers.get('location');
    if (loc) { const to = new URL(loc, upstream).href, mapped = proxiedUrl(to, host, hosts); out.set('location', mapped === to ? surfUrl(to) || to : mapped); }   // the owner follows a redirect to another site through the proxy
    const type = res.headers.get('content-type') || '';
    if (/text\/html/i.test(type)) {
        // Never kept by the browser: the page carries our script's address, which changes with every new version of the
        // panel, while the site's own caching rules (and its ETag) know nothing of that.
        for (const h of ['etag', 'last-modified', 'expires', 'age']) out.delete(h);
        out.set('cache-control', 'no-store');
    }
    if (/text\/html/i.test(type) && request.method !== 'HEAD') {
        // The ads first, before the address rewriting: an ad's own address decides.
        let rw = new HTMLRewriter().on('script[src]', new AdRemover()).on('iframe[src]', new AdRemover()).on('link[href]', new AdRemover()).on('img[src]', new AdRemover())
            .on('ins.adsbygoogle', new AdSlotRemover()).on('amp-ad', new AdSlotRemover()).on('head', new AdStyleInjector());
        rw = rw.on('head', new HeadInjector(host, hosts, true)).on('script', new InlineScriptRewriter(hosts));
        for (const [sel, attr] of [['a', 'href'], ['link', 'href'], ['script', 'src'], ['img', 'src'], ['img', 'srcset'], ['source', 'src'], ['source', 'srcset'],
            ['audio', 'src'], ['video', 'src'], ['video', 'poster'], ['iframe', 'src'], ['form', 'action'], ['track', 'src']]) rw = rw.on(`${sel}[${attr}]`, new AttrRewriter(host, attr, hosts));
        rw = rw.on('a[href]', new SurfLinkRewriter()).on('area[href]', new SurfLinkRewriter());   // after: a listed site's link is /p/ already
        return rw.transform(new Response(res.body, { status: res.status, statusText: res.statusText, headers: out }));
    }
    if (/text\/css/i.test(type) && request.method !== 'HEAD') {
        const css = (await res.text()).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => `url(${q}${proxiedUrl(u, host, hosts)}${q})`);
        return new Response(css, { status: res.status, headers: out });
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}
