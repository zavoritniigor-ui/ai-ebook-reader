// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== MENU LANGUAGE FROM THE FIRST MOMENT (owner, 2026-12-20: «мова застосунку ... завжди мають підлаштовуватися
// під системну мову гаджета») ==========
// index.html is written in Ukrainian, and the device's language used to be put on it only at the very end of the start
// (js/main.js applyI18n()), after about a hundred scripts. On a slow connection a Chinese phone showed the Ukrainian menu
// for almost a minute. This file runs first, in <head>: it picks the menu language exactly as js/core-languages.js does
// (the reader's own choice, else the first device language the menu has, else English), sets <html lang>, and while
// that language is not Ukrainian it hides the Ukrainian labels (html.i18n-pending, index.html CSS) until they are
// translated: js/core-i18n.js translates most of them right after it loads (applyI18nEarly), js/main.js the rest.
// Safety net: once every script has run (DOMContentLoaded), the labels are translated if that has not happened yet and
// shown in any case, so a broken module can never leave the menu blank. Refers to nothing in the other modules.
(function () {
    // Must equal SUPPORTED_LANGUAGE_CODES (js/core-languages.js); tests/ui_lang_boot_browser.py checks it.
    var MENU_LANGS = ['uk', 'en', 'fr', 'ru', 'zh', 'ko', 'hi', 'ga', 'es', 'ar'];
    var lang = null;
    try { var saved = localStorage.getItem('reader_ui_lang'); if (MENU_LANGS.indexOf(saved) >= 0) lang = saved; } catch (e) { /* no storage */ }
    if (!lang) {
        try {
            var prefs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
            for (var i = 0; i < prefs.length && !lang; i++) {
                var code = String(prefs[i] || '').toLowerCase().split(/[-_]/)[0];
                if (MENU_LANGS.indexOf(code) >= 0) lang = code;
            }
        } catch (e) { /* navigator unavailable */ }
    }
    lang = lang || 'en';
    var root = document.documentElement;
    root.lang = lang;
    if (lang !== 'uk') root.classList.add('i18n-pending');
    document.addEventListener('DOMContentLoaded', function () {
        if (!window.__i18nApplied && typeof applyI18n === 'function') { try { applyI18n(); } catch (e) { /* shown below anyway */ } }
        root.classList.remove('i18n-pending');
    });
})();
