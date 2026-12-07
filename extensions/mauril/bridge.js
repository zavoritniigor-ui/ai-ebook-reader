// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* extensions/mauril/bridge.js — the first content script on app.mauril.ca (owner, 2026-12-07: translate any word or
 * sentence on Mauril). proxy-assets/translate.js (copied in by tools/build_mauril_extension.py) asks for translations
 * and dictionary entries through __ppExtension: the extension's background does the request, so Mauril's own security
 * rules (CSP) never block it. Only the selected text leaves the page; Mauril's login and cookies are never touched.
 * __ppExtension lives in the extension's isolated world: Mauril's own scripts cannot see or call it.
 */
(() => {
    // A page of our reading proxy has the panel already (its own translate.js): a second one would answer every tap twice.
    if (document.querySelector('script[src*="/proxy-assets/translate.js"]')) return;
    const api = globalThis.browser || globalThis.chrome;
    const ask = msg => api.runtime.sendMessage(msg);
    globalThis.__ppExtension = {
        async fetch(url) {
            const r = await ask({ pp: 'translate', url });
            if (!r) throw new Error('no answer');
            return { ok: r.ok, status: r.status, json: async () => r.data };
        },
        async lookup(word) {
            const r = await ask({ pp: 'dict', word });
            return (r && r.entries) || [];
        },
    };
})();
