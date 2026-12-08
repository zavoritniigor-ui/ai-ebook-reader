// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* extensions/mauril/background.js — the extension's background.
 *
 * 1. Answers bridge.js: Google Translate (only its translate_a/single address, nothing else) and the offline French →
 *    Ukrainian dictionary (dict-worker.js, the reading proxy's, with dict/fr-uk.json packed into the extension).
 * 2. Other sites (owner, 2026-12-07: not only Mauril): Mauril gets the panel by itself (manifest); any other page gets
 *    it from the extension's button (popup.js → «enable»), with no standing access to the site (activeTab). A site
 *    chosen «always» is one the person granted in the browser's own prompt (optional_host_permissions); its pages get
 *    the panel by a registered content script, kept in step with the granted sites here (also after a restart, and
 *    when the person takes the access away in the browser's settings).
 * Chrome runs this as a service worker (dict-worker.js is imported here); Firefox as a background page that has loaded
 * dict-worker.js first (manifest «scripts»).
 */
if (typeof entriesFor !== 'function' && typeof importScripts === 'function') importScripts('dict-worker.js');

const api = globalThis.browser || globalThis.chrome;
const TRANSLATE = 'https://translate.googleapis.com/translate_a/single?';
const FILES = ['bridge.js', 'translate.js', 'captions.js'];   // the same three files as the manifest's content script
const ALWAYS_ID = 'pp-always';
// Granted at install, never «a site chosen always»: Mauril and BAnQ (owner, 2026-12-08) have their own content script, Google is only asked from here.
const BUILT_IN = new Set(['https://app.mauril.ca/*', 'https://*.banq.qc.ca/*', 'https://translate.googleapis.com/*']);

async function translate(url) {
    if (typeof url !== 'string' || !url.startsWith(TRANSLATE)) return { ok: false, status: 400, data: null };
    const res = await fetch(url, { credentials: 'omit' });
    return { ok: res.ok, status: res.status, data: res.ok ? await res.json() : null };
}

// The page in a tab: its site and whether the panel is on it (activeTab lets the popup's tab be read without standing access).
async function probe(tabId) {
    const [r] = await api.scripting.executeScript({ target: { tabId }, func: () => ({ on: !!globalThis.__ppExtension || !!document.querySelector('script[src*="/proxy-assets/translate.js"]'), origin: location.origin }) });
    return (r && r.result) || { on: false, origin: '' };
}
// The panel on one tab, now. Already there (Mauril, a site chosen always, a second press): nothing is added twice.
async function enable(tabId) {
    if ((await probe(tabId)).on) return { ok: true, already: true };
    try {
        await api.scripting.executeScript({ target: { tabId, allFrames: true }, files: FILES });
    } catch (e) {
        await api.scripting.executeScript({ target: { tabId }, files: FILES });   // a frame we may not enter: the page alone
    }
    return { ok: true, already: false };
}

// The sites chosen «always» = the host permissions granted beyond the built-in ones.
async function alwaysSites() {
    const { origins = [] } = await api.permissions.getAll();
    return origins.filter(o => !BUILT_IN.has(o));
}
async function syncAlways() {
    const sites = await alwaysSites();
    try { await api.scripting.unregisterContentScripts({ ids: [ALWAYS_ID] }); } catch (e) { /* none registered yet */ }
    if (!sites.length) return sites;
    await api.scripting.registerContentScripts([{ id: ALWAYS_ID, matches: sites, js: FILES, allFrames: true, runAt: 'document_idle', persistAcrossSessions: true }]);
    return sites;
}
api.permissions.onAdded.addListener(() => { syncAlways().catch(() => {}); });
api.permissions.onRemoved.addListener(() => { syncAlways().catch(() => {}); });
api.runtime.onInstalled.addListener(() => { syncAlways().catch(() => {}); });
api.runtime.onStartup.addListener(() => { syncAlways().catch(() => {}); });

const fromPopup = sender => String(sender.url || '').startsWith(api.runtime.getURL('popup.html'));

api.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || sender.id !== api.runtime.id) return false;
    let job = null;
    if (msg.pp === 'translate') job = translate(msg.url);
    else if (msg.pp === 'dict') job = entriesFor(String(msg.word || '').slice(0, 60)).then(entries => ({ entries }));
    // Only the extension's own popup asks for these (Firefox on Android shows it in a tab of its own, so the page's
    // address tells it apart from a content script, whose address is the site's).
    else if (fromPopup(sender) && Number.isInteger(msg.tabId) && msg.pp === 'enable') job = enable(msg.tabId);
    else if (fromPopup(sender) && Number.isInteger(msg.tabId) && msg.pp === 'probe') job = probe(msg.tabId);
    else if (fromPopup(sender) && msg.pp === 'sites') job = syncAlways().then(sites => ({ sites }));
    if (!job) return false;
    job.then(reply, e => reply({ ok: false, status: 0, data: null, entries: [], error: String(e && e.message || e) }));
    return true;   // the answer comes later
});
