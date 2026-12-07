// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* extensions/mauril/background.js — answers bridge.js: Google Translate (only its translate_a/single address, nothing
 * else) and the offline French → Ukrainian dictionary (dict-worker.js, the reading proxy's, with dict/fr-uk.json
 * packed into the extension). Chrome runs this as a service worker (dict-worker.js is imported here); Firefox as a
 * background page that has loaded dict-worker.js first (manifest «scripts»).
 */
if (typeof entriesFor !== 'function' && typeof importScripts === 'function') importScripts('dict-worker.js');

const api = globalThis.browser || globalThis.chrome;
const TRANSLATE = 'https://translate.googleapis.com/translate_a/single?';

async function translate(url) {
    if (typeof url !== 'string' || !url.startsWith(TRANSLATE)) return { ok: false, status: 400, data: null };
    const res = await fetch(url, { credentials: 'omit' });
    return { ok: res.ok, status: res.status, data: res.ok ? await res.json() : null };
}

api.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || sender.id !== api.runtime.id) return false;
    let job = null;
    if (msg.pp === 'translate') job = translate(msg.url);
    else if (msg.pp === 'dict') job = entriesFor(String(msg.word || '').slice(0, 60)).then(entries => ({ entries }));
    if (!job) return false;
    job.then(reply, e => reply({ ok: false, status: 0, data: null, entries: [], error: String(e) }));
    return true;   // the answer comes later
});
