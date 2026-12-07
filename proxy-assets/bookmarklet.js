// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* proxy-assets/bookmarklet.js — what the «Переклад» bookmark loads (owner, 2026-12-07: translate words on Mauril on
 * the tablet; Chrome on Android has no extensions). The bookmark itself is one short line (BOOKMARK in
 * extensions/mauril/README.md) that adds this script to the open page; this puts the same panel as the reading proxy
 * and the extension there: proxy-assets/translate.js (tap a word: translation, 🔊, «Речення ⤢») and
 * extensions/mauril/captions.js (video subtitles as text you can tap), with data-mode="bookmarklet".
 *
 * Served with Cache-Control: no-cache (_headers), so a bookmark made today loads tomorrow's version; the two scripts
 * carry VERSION (the first 12 hex of the SHA-256 of both files; tests/mauril_extension_browser.py checks it).
 * A page that has the panel already (the proxy, the extension, a second tap on the bookmark) gets nothing twice.
 * A site whose security rules (CSP) refuse scripts from other sites: the bookmark says so instead of doing nothing.
 */
(() => {
    const VERSION = '5ae6089d6e47';
    const me = document.currentScript;
    const base = me ? new URL('..', me.src).href : 'https://ai-ebook-reader.pages.dev/';
    if (document.querySelector('script[data-mode="bookmarklet"], div[data-pp], button[data-pp], script[src*="/proxy-assets/translate.js"]')) {
        const chip = document.querySelector('button[data-pp]');
        if (chip) { chip.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 500); }
        return;
    }
    let failed = false;
    for (const path of ['proxy-assets/translate.js', 'extensions/mauril/captions.js']) {
        const s = document.createElement('script');
        s.src = `${base}${path}?v=${VERSION}`;
        s.charset = 'utf-8';
        s.async = false;   // in this order
        s.dataset.mode = 'bookmarklet';
        s.onerror = () => {
            if (failed) return;
            failed = true;
            alert('Переклад: цей сайт не дозволяє завантажити панель перекладу (захист сайту). Тут допоможе тільки розширення у Firefox.');
        };
        (document.head || document.documentElement).appendChild(s);
    }
})();
