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
    const VERSION = '84dc1e100b41';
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
            // in the device's language (owner, 2026-12-20); English when the device's language has no line here
            const said = {
                uk: 'Переклад: цей сайт не дозволяє завантажити панель перекладу (захист сайту). Тут допоможе тільки розширення у Firefox.',
                en: 'Translate: this site does not let the translation panel load (site protection). Only the Firefox extension helps here.',
                fr: 'Traduction : ce site ne permet pas de charger le panneau de traduction (protection du site). Seule l’extension Firefox peut aider ici.',
                ru: 'Перевод: этот сайт не позволяет загрузить панель перевода (защита сайта). Здесь поможет только расширение для Firefox.',
                zh: '翻译：此网站不允许加载翻译面板（网站保护）。这里只能使用 Firefox 扩展。',
                ko: '번역: 이 사이트는 번역 패널을 불러올 수 없게 합니다(사이트 보호). 여기서는 Firefox 확장 프로그램만 도움이 됩니다.',
                hi: 'अनुवाद: यह साइट अनुवाद पैनल लोड नहीं होने देती (साइट सुरक्षा)। यहाँ केवल Firefox एक्सटेंशन मदद कर सकता है।',
                ga: 'Aistriúchán: ní ligeann an suíomh seo don phainéal aistriúcháin lódáil (cosaint an tsuímh). Ní chabhróidh ach an breiseán Firefox anseo.',
                es: 'Traducir: este sitio no deja cargar el panel de traducción (protección del sitio). Aquí solo sirve la extensión de Firefox.',
                ar: 'الترجمة: هذا الموقع لا يسمح بتحميل لوحة الترجمة (حماية الموقع). هنا تفيد إضافة Firefox فقط.'
            };
            let lang = 'en';
            try { lang = Array.from(navigator.languages || [navigator.language]).map(t => String(t || '').toLowerCase().split(/[-_]/)[0]).find(c => said[c]) || 'en'; } catch (e) {}
            alert(said[lang]);
        };
        (document.head || document.documentElement).appendChild(s);
    }
})();
