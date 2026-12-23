// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* proxy-assets/translate.js — injected by functions/p/[[path]].js first into every page shown through the reading proxy.
 *
 * 1. Requests the site's own scripts build at run time («/build/x.json», «https://<allowed host>/…») are sent to
 *    /p/<host>/… too: fetch and XMLHttpRequest are wrapped before those scripts run.
 * 2. One tap on a word (owner, 2026-11-21: «полегшити виділення слів та речень», the system long press was too fiddly)
 *    → the word is highlighted and a panel at the bottom shows its translation (Google Translate, the same request the
 *    reader makes), 🔊 (the device's voice) and «Речення ⤢» — the whole sentence around the word, translated. Taps on
 *    the page's own controls (links, buttons, answers, fields, things to drag, anything drawn as clickable) are left to
 *    the exercise; «⇄» in the corner turns tap-to-translate off for an exercise whose words are themselves to be tapped.
 *    🔍 opens a real Google search for the text in a new tab (owner, 2026-12-20: Google Translate does not explain an
 *    idiom; on Google's own page its free AI Mode can be asked too).
 *    A selection made the system way (long press, drag) is still translated. In a translated sentence or selection a word
 *    tapped in the text or in its translation is lit with its counterpart, as in the reader (owner, 2026-12-20), with
 *    Google's free answers only: see «word links» below.
 * 3. Inside an embedded exercise (an H5P frame, also proxied) the word and its sentence are sent up to the top page,
 *    which shows the one panel; a frame too small for it never has to hold it.
 * Nothing here reads or sends anything but the selected text.
 *
 * The bookmark (proxy-assets/bookmarklet.js) loads it with data-mode="bookmarklet": see EXT below.
 * The same file is the content script of the Mauril browser extension (extensions/mauril/, owner 2026-12-07): there it
 * has no <script> element (document.currentScript is null) and extensions/mauril/bridge.js sets __ppExtension, through
 * which Google Translate and the offline dictionary are asked by the extension's background (the site's own security
 * rules never get in the way); the owner's speech server is not used there.
 */
(() => {
    const me = document.currentScript;
    const HOST = me?.dataset.host || '';
    const HOSTS = new Set(String(me?.dataset.hosts || '').split(' ').filter(Boolean));
    // the library's hosts, many of them (the owner's library session through the proxy: functions/_library_session.js)
    const SESSION = me?.dataset.session || '';
    const proxied = h => HOSTS.has(h) || (!!SESSION && (h === SESSION || h.endsWith('.' + SESSION)));
    const ORIGIN = location.origin;
    // The owner's browser only (functions/p/[[path]].js): ads blanked, and any site's link followed through the proxy.
    const AD_HOSTS = String(me?.dataset.adhosts || '').split(' ').filter(Boolean);
    const adHost = h => AD_HOSTS.some(a => h === a || h.endsWith('.' + a));
    const SURF = me?.dataset.surf === '1';
    // The browser extension (never a page shown through the proxy), or the bookmark for Chrome on Android
    // (proxy-assets/bookmarklet.js, owner 2026-12-07: Mauril on the tablet, where Chrome has no extensions): there the
    // page's own fetch asks Google, and there is no offline dictionary (its worker cannot start from another site).
    const EXT = (!me && globalThis.__ppExtension)
        || (me && me.dataset.mode === 'bookmarklet' ? { fetch: url => fetch(url, { credentials: 'omit' }), lookup: async () => [] } : null);
    if (!me && !EXT) return;   // the extension's copy on a page that has its panel already (bridge.js stood aside)

    // ---------- 1. run-time requests of the site ----------
    const map = raw => {
        if (typeof raw !== 'string') return raw;
        const v = raw.trim();
        if (v.startsWith('//')) return map('https:' + v);
        if (v.startsWith('/') && !v.startsWith('/p/') && !v.startsWith('/proxy-assets/')) return `/p/${HOST}${v}`;
        if (/^https?:\/\//i.test(v)) {
            try {
                const u = new URL(v);
                if (AD_HOSTS.length && adHost(u.hostname)) return 'data:,';   // an ad the page's scripts load later: an empty answer
                if (proxied(u.host)) return `/p/${u.host}${u.pathname}${u.search}${u.hash}`;
                if (u.origin === ORIGIN && !u.pathname.startsWith('/p/') && !u.pathname.startsWith('/proxy-assets/')) return `/p/${HOST}${u.pathname}${u.search}${u.hash}`;
            } catch (e) {}
        }
        return raw;
    };
    const NATIVE_FETCH = window.fetch.bind(window);   // our own calls (the owner's voice), never mapped into /p/…
    if (HOST) {
        const realFetch = window.fetch;
        window.fetch = function (input, init) {
            if (typeof input === 'string') input = map(input);
            else if (input instanceof URL) input = map(input.href);
            else if (input && typeof input.url === 'string' && map(input.url) !== input.url) input = new Request(map(input.url), input);
            return realFetch.call(this, input, init);
        };
        const open = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url, ...rest) { return open.call(this, method, map(url instanceof URL ? url.href : url), ...rest); };
        // a window the site opens itself (the library's resources open their reader that way) stays on the proxy too
        const winOpen = window.open;
        window.open = function (url, ...rest) { return winOpen.call(this, url instanceof URL ? map(url.href) : map(url), ...rest); };
        // Addresses set by the site's scripts (webpack loads its chunks with script.src = '/build/…'): mapped at the moment
        // they are set, before the browser starts loading — fixing them after insertion is too late for a script.
        const wrapUrlProp = (proto, prop) => {
            const d = proto && Object.getOwnPropertyDescriptor(proto, prop);
            if (!d || !d.set) return;
            Object.defineProperty(proto, prop, { ...d, set(v) { d.set.call(this, typeof v === 'string' ? map(v) : v); } });
        };
        for (const [ctor, prop] of [[window.HTMLScriptElement, 'src'], [window.HTMLIFrameElement, 'src'], [window.HTMLImageElement, 'src'],
            [window.HTMLMediaElement, 'src'], [window.HTMLSourceElement, 'src'], [window.HTMLLinkElement, 'href'], [window.HTMLFormElement, 'action']]) wrapUrlProp(ctor?.prototype, prop);
        const setAttr = Element.prototype.setAttribute;
        Element.prototype.setAttribute = function (name, value) {
            const n = String(name).toLowerCase();
            if ((n === 'src' && /^(SCRIPT|IFRAME|IMG|AUDIO|VIDEO|SOURCE|TRACK)$/.test(this.tagName)) || (n === 'href' && this.tagName === 'LINK') || (n === 'action' && this.tagName === 'FORM')) value = map(String(value));
            return setAttr.call(this, name, value);
        };
        // The site's service worker would install itself over this whole host: never through the proxy.
        if (navigator.serviceWorker) {
            try { Object.defineProperty(navigator.serviceWorker, 'register', { value: () => Promise.reject(new DOMException('Not through the reading proxy', 'SecurityError')) }); } catch (e) {}
        }
        // Frames, scripts and images the page adds later with an allowed host or a root-relative address (an exercise
        // frame whose address the server could not see): pointed at /p/… as they arrive, so the frame gets this script too.
        const fix = el => {
            for (const attr of ['src', 'href']) {
                if (!el.hasAttribute || !el.hasAttribute(attr) || (attr === 'href' && el.tagName !== 'LINK')) continue;
                const v = el.getAttribute(attr), m = map(v);
                if (m !== v) el.setAttribute(attr, m);
            }
        };
        new MutationObserver(list => {
            for (const rec of list) for (const n of rec.addedNodes) {
                if (n.nodeType !== 1) continue;
                if (/^(IFRAME|SCRIPT|IMG|LINK|AUDIO|VIDEO|SOURCE)$/.test(n.tagName)) fix(n);
                if (n.querySelectorAll) n.querySelectorAll('iframe[src], script[src], img[src], link[href], audio[src], video[src], source[src]').forEach(fix);
            }
        }).observe(document.documentElement, { childList: true, subtree: true });
    }

    // ---------- 2–3. selection → translation ----------
    const TL_KEY = 'pp_target_lang';
    // The app's own translation languages (index.html #target-lang, owner 2026-11-28: «add the languages the app has»), plus
    // Polish, which this bar offered before (a reader who chose it keeps it).
    const LANGS = [['uk', 'Українська'], ['en', 'English'], ['fr', 'Français'], ['ru', 'Русский'], ['zh', '中文'], ['ko', '한국어'], ['hi', 'हिन्दी'],
        ['ga', 'Gaeilge'], ['de', 'Deutsch'], ['es', 'Español'], ['fa', 'فارسی'], ['ar', 'العربية'], ['pl', 'Polski']];
    const googleTl = tl => tl === 'zh' ? 'zh-CN' : tl;   // Google's code for Simplified Chinese
    // The panel speaks the device's language (owner, 2026-12-20: «завжди мова застосунку ... підлаштовуватися під
    // системну мову гаджета»); it was Ukrainian for everyone. Menu language: the app's own choice (same origin through the
    // proxy), else the first device language the menu has, else English. Translation language: this panel's pick, else
    // the app's, else the device's, else English. The bookmark and the extension run on other sites: device languages only.
    const PP_MENU = ['uk', 'en', 'fr', 'ru', 'zh', 'ko', 'hi', 'ga', 'es', 'ar'];   // = the app's menu languages
    const deviceLangs = () => { try { return Array.from(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]).map(tag => String(tag || '').toLowerCase().split(/[-_]/)[0]); } catch (e) { return []; } };
    const appStored = key => { if (EXT) return null; try { return localStorage.getItem(key); } catch (e) { return null; } };
    const UI_LANG = (() => { const own = appStored('reader_ui_lang'); return PP_MENU.includes(own) ? own : (deviceLangs().find(c => PP_MENU.includes(c)) || 'en'); })();
    // One line per text, in PP_MENU's order: uk, en, fr, ru, zh, ko, hi, ga, es, ar.
    const PP_TEXT = {
        search: ['Шукати в Google', 'Search on Google', 'Rechercher sur Google', 'Искать в Google', '在 Google 上搜索', 'Google에서 검색', 'Google पर खोजें', 'Cuardaigh ar Google', 'Buscar en Google', 'ابحث في Google'],
        listen: ['Слухати', 'Listen', 'Écouter', 'Слушать', '收听', '듣기', 'सुनें', 'Éist', 'Escuchar', 'استمع'],
        close: ['Закрити', 'Close', 'Fermer', 'Закрыть', '关闭', '닫기', 'बंद करें', 'Dún', 'Cerrar', 'إغلاق'],
        sentence: ['Речення ⤢', 'Sentence ⤢', 'Phrase ⤢', 'Предложение ⤢', '句子 ⤢', '문장 ⤢', 'वाक्य ⤢', 'Abairt ⤢', 'Frase ⤢', 'الجملة ⤢'],
        auto: ['Авто 🔊', 'Auto 🔊', 'Auto 🔊', 'Авто 🔊', '自动 🔊', '자동 🔊', 'स्वतः 🔊', 'Uath 🔊', 'Auto 🔊', 'تلقائي 🔊'],
        tl: ['Мова перекладу', 'Translation language', 'Langue de traduction', 'Язык перевода', '翻译语言', '번역 언어', 'अनुवाद की भाषा', 'Teanga an aistriúcháin', 'Idioma de traducción', 'لغة الترجمة'],
        autoOn: ['Автоматичне озвучення: увімкнено', 'Read aloud automatically: on', 'Lecture automatique : activée', 'Автоматическое озвучивание: включено', '自动朗读：开', '자동 읽기: 켜짐', 'अपने आप पढ़कर सुनाएँ: चालू', 'Léamh os ard go huathoibríoch: ar siúl', 'Lectura automática: activada', 'القراءة التلقائية: مفعّلة'],
        autoOff: ['Автоматичне озвучення: вимкнено', 'Read aloud automatically: off', 'Lecture automatique : désactivée', 'Автоматическое озвучивание: выключено', '自动朗读：关', '자동 읽기: 꺼짐', 'अपने आप पढ़कर सुनाएँ: बंद', 'Léamh os ard go huathoibríoch: múchta', 'Lectura automática: desactivada', 'القراءة التلقائية: معطّلة'],
        unavailable: ['Переклад зараз недоступний.', 'Translation is not available right now.', 'La traduction n’est pas disponible pour le moment.', 'Перевод сейчас недоступен.', '暂时无法翻译。', '지금은 번역할 수 없습니다.', 'अभी अनुवाद उपलब्ध नहीं है।', 'Níl aistriúchán ar fáil faoi láthair.', 'La traducción no está disponible ahora.', 'الترجمة غير متاحة الآن.'],
        tapOn: ['Переклад дотиком: увімкнено', 'Tap to translate: on', 'Traduction au toucher : activée', 'Перевод касанием: включён', '点按翻译：开', '탭하여 번역: 켜짐', 'टैप करके अनुवाद: चालू', 'Aistriú le tadhall: ar siúl', 'Traducir al tocar: activado', 'الترجمة باللمس: مفعّلة'],
        direct: ['Відкрити сайт напряму, без перекладу (відео працюють); назад до перекладу — кнопка «Назад»', 'Open the site directly, without translation (videos work); Back returns to the translation', 'Ouvrir le site directement, sans traduction (les vidéos marchent) ; Retour revient à la traduction', 'Открыть сайт напрямую, без перевода (видео работают); «Назад» вернёт перевод', '直接打开网站，不翻译（视频可播放）；返回即回到翻译', '번역 없이 사이트 직접 열기(동영상 재생됨); 뒤로 가면 번역으로', 'साइट सीधे खोलें, बिना अनुवाद (वीडियो चलते हैं); वापस जाने पर अनुवाद', 'Oscail an suíomh go díreach, gan aistriú (oibríonn físeáin); Siar ar ais chuig an aistriúchán', 'Abrir el sitio directamente, sin traducción (los vídeos funcionan); Atrás vuelve a la traducción', 'افتح الموقع مباشرة دون ترجمة (تعمل الفيديوهات)؛ «رجوع» يعيد الترجمة'],
        addLink: ['До моїх посилань', 'Add to my links', 'Ajouter à mes liens', 'В мои ссылки', '添加到我的链接', '내 링크에 추가', 'मेरे लिंक में जोड़ें', 'Cuir le mo naisc', 'Añadir a mis enlaces', 'أضف إلى روابطي'],
        tapOff: ['Переклад дотиком: вимкнено', 'Tap to translate: off', 'Traduction au toucher : désactivée', 'Перевод касанием: выключен', '点按翻译：关', '탭하여 번역: 꺼짐', 'टैप करके अनुवाद: बंद', 'Aistriú le tadhall: múchta', 'Traducir al tocar: desactivado', 'الترجمة باللمس: معطّلة']
    };
    const say = key => PP_TEXT[key][PP_MENU.indexOf(UI_LANG)] || PP_TEXT[key][1];
    const escAttr = text => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const isTl = code => LANGS.some(([c]) => c === code);
    const readTl = () => {
        let own = null; try { own = localStorage.getItem(TL_KEY); } catch (e) {}
        if (own) return own;
        const app = appStored('reader_target_lang');
        return isTl(app) ? app : (deviceLangs().find(isTl) || 'en');
    };
    const inFrame = window.top !== window;
    const clean = text => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    const worth = text => text.length > 0 && /\p{L}/u.test(text);

    // Speed (owner, 2026-11-21: «чому швидкість перекладу така низька»; measured 0.7 s for the first word, 2.4 s for the
    // first sentence): the connection to Google is opened as the page loads, translations are kept (memory + this
    // site's storage, so a word seen before is instant), and a tapped word's sentence is translated in the background.
    const TR_HOST = 'https://translate.googleapis.com';
    try {
        const pre = document.createElement('link'); pre.rel = 'preconnect'; pre.href = TR_HOST; pre.crossOrigin = 'anonymous';
        (document.head || document.documentElement).appendChild(pre);
    } catch (e) {}
    const CACHE_KEY = 'pp_tr_cache', CACHE_MAX = 400;
    let cache = null;
    const loadCache = () => { if (cache) return cache; try { cache = new Map(Object.entries(JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'))); } catch (e) { cache = new Map(); } return cache; };
    let saveTimer = 0;
    const saveCache = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => {
        try { const c = loadCache(); while (c.size > CACHE_MAX) c.delete(c.keys().next().value); localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(c))); } catch (e) {}
    }, 300); };
    const pending = new Map();   // the same text asked twice at once (a prefetch, then the tap) shares one request
    // Chrome's own on-device translator (Translator API: Chrome on computers and Chromebook Plus, not on Android yet):
    // when it has the language pair, it translates here, at once, with nothing sent anywhere. A pair still to download
    // is fetched in the background (a tap is the user activation it asks for); Google answers meanwhile.
    const SRC = /^[a-z]{2}/.test(document.documentElement.lang || '') ? document.documentElement.lang.slice(0, 2) : 'fr';
    // The language of the text itself, French or English (owner, 2026-12-20: «там де французький і англійський текст
    // чергується, іде хибне розпізнавання»): a page says one language in <html lang>, but a French sentence and its English
    // translation stand side by side, and every tap was read and translated as the page's language. Counted: the common words
    // of each language (none that the other one also uses: «on», «me», «as», «or», «an» are left out), French accents and
    // elisions (l', qu'), English 's / n't. Only a clear lead counts; otherwise null and the page's language stays.
    const FR_COMMON = new Set('le la les des du de et est un une en dans que qui pour pas sur au aux avec il elle ils elles nous vous je tu ne ce cette ces sa ses mais par plus sont était tout comme leur très bien aussi même où ça être avoir fait'.split(' '));
    const EN_COMMON = new Set('the and of to is are was were it that this these those with for at be have has had not you your he she they we his her their what which who will would can could from by but if there do does did my i'.split(' '));
    function textLang(text) {
        const words = String(text || '').toLowerCase().match(/[a-zà-ÿœæ]+(?:['’][a-zà-ÿœæ]+)*/g) || [];
        let fr = 0, en = 0;
        for (const w of words) {
            if (/^(l|d|j|qu|n|s|c|m|t|jusqu|lorsqu|puisqu)['’]/.test(w)) { fr += 2; continue; }
            if (/['’](s|t|re|ve|ll|d|m)$/.test(w)) { en += 2; continue; }
            if (FR_COMMON.has(w)) fr++;
            if (EN_COMMON.has(w)) en++;
            if (/[àâçéèêëîïôûùüÿœæ]/.test(w)) fr++;
        }
        if (fr >= 1 && fr >= en * 2 && fr > en) return 'fr';
        if (en >= 1 && en >= fr * 2 && en > fr) return 'en';
        return null;
    }
    // A word speaks the language of the sentence it stands in; a longer piece its own (then the sentence's). Only on a page
    // that is French or English (or calls itself by the reader's own language): elsewhere the page's language stays.
    const GUESS_ON = SRC === 'fr' || SRC === 'en' || /^(uk|ru|be|bg)$/.test(SRC);
    function pieceLang(text, context = '') {
        if (!GUESS_ON) return null;
        const short = (String(text).match(/\S+/g) || []).length <= 3;
        return short ? (textLang(context) || textLang(text)) : (textLang(text) || textLang(context));
    }
    const onDevice = new Map(), onDeviceReady = new Map();
    function startOnDevice(tl) {
        if (!('Translator' in self) || onDevice.has(tl) || tl === SRC) return;
        const opts = { sourceLanguage: SRC, targetLanguage: tl };
        onDevice.set(tl, (async () => {
            const a = await self.Translator.availability(opts);
            if (a === 'unavailable' || a === 'no') return null;
            const t = await self.Translator.create(opts);
            onDeviceReady.set(tl, t);
            return t;
        })().catch(() => { onDevice.delete(tl); return null; }));
    }
    // A pair already on the device needs no tap to start: set it up as the page opens (a download waits for a tap).
    try { if ('Translator' in self) startOnDevice(readTl()); } catch (e) {}
    async function translate(text, tl, sl = '') {
        if (sl === SRC) sl = '';   // the page's own language: as before (the device's translator, Google's own detection)
        const key = tl + '|' + (sl ? sl + '>' : '') + text, c = loadCache();
        if (c.has(key)) { const hit = c.get(key); c.delete(key); c.set(key, hit); return hit; }
        if (pending.has(key)) return pending.get(key);
        if (!sl) startOnDevice(tl);
        // Still being set up (the page has just opened): a short wait beats a trip to Google.
        if (!sl && !onDeviceReady.has(tl) && onDevice.has(tl)) await Promise.race([onDevice.get(tl), new Promise(r => setTimeout(r, 400))]);
        const local = sl ? null : onDeviceReady.get(tl);   // the device's translator is set up for the page's language only
        if (local) {
            // A translator whose model is still downloading answers only when the download ends (seen on a computer whose
            // Chrome had the API but no model): never wait for it longer than this, Google answers instead.
            try {
                const text2 = await Promise.race([local.translate(text), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 1500))]);
                const out = { text: text2, from: SRC, onDevice: true }; c.set(key, out); saveCache(); return out;
            } catch (e) { /* Google below */ }
        }
        const job = (async () => {
            // A sentence also asks for Google's phrase split (dt=at), in the same request: it lights the tapped word's phrase.
            // A single word also asks for Google's dictionary (dt=bd): its other meanings find it in a sentence's translation
            // («writers» → «письменники», but the sentence says «авторів»).
            const url = `${TR_HOST}/translate_a/single?client=gtx&sl=${sl || 'auto'}&tl=${encodeURIComponent(googleTl(tl))}&dt=t${/\s/.test(text) ? '&dt=at' : '&dt=bd'}&q=${encodeURIComponent(text)}`;
            const res = EXT ? await EXT.fetch(url) : await fetch(url);   // not wrapped: another site
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            const out = { text: (data[0] || []).map(p => p[0]).join(''), from: sl || data[2] || '' };
            const segs = phrasesOf(data, text);
            if (segs) out.segs = segs;
            const alts = altsOf(data);
            if (alts.length) out.alts = alts;
            c.set(key, out); saveCache();
            return out;
        })();
        pending.set(key, job);
        try { return await job; } finally { pending.delete(key); }
    }
    // Google's dictionary (dt=bd): data[1] = [[part of speech, [meanings…], …], …]; the first dozen meanings, or none.
    function altsOf(data) {
        const out = [];
        for (const e of Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [])
            if (Array.isArray(e) && Array.isArray(e[1])) for (const m of e[1]) if (typeof m === 'string' && out.length < 12 && !out.includes(m)) out.push(m);
        return out;
    }
    // Google's phrase split (dt=at, not documented, so read with care): data[5] lists the source phrases, each with its
    // translations (the first is the one in the answer) and its place in the text. Any entry that does not look like that is
    // skipped; nothing usable gives null, and the word is then found by its own translation only.
    function phrasesOf(data, q) {
        const list = Array.isArray(data) && Array.isArray(data[5]) ? data[5] : null;
        if (!list) return null;
        const out = []; let after = 0;
        for (const e of list) {
            if (!Array.isArray(e) || typeof e[0] !== 'string' || !e[0]) continue;
            const tr = Array.isArray(e[2]) && Array.isArray(e[2][0]) && typeof e[2][0][0] === 'string' ? e[2][0][0].trim() : '';
            if (!tr) continue;
            const span = Array.isArray(e[3]) && Array.isArray(e[3][0]) ? e[3][0] : null;
            let from = span && Number.isInteger(span[0]) && Number.isInteger(span[1]) && q.slice(span[0], span[1]) === e[0] ? span[0] : q.indexOf(e[0], after);
            if (from < 0) continue;
            out.push({ from, to: from + e[0].length, tr }); after = from + e[0].length;
        }
        return out.length ? out : null;
    }
    // ---------- word links: a word of the text and its translation lit together, both ways, as in the reader ----------
    // (owner, 2026-12-20: «я повинен бачити розташування в оригінальному тексті того слова, яке було перекладено. Ну і навпаки».)
    // The reader links words with an AI model (js/translation-ai.js); this page has no AI (functions/p/[[path]].js), so the
    // links come from Google's free answers only:
    //  - Google's phrase split of the text (dt=at, same request) pairs each source phrase with its place in the translation;
    //  - a word's own Google translation (kept after its first ask; a tap may ask Google for the few words of one phrase)
    //    finds the word inside that phrase, whole or by the same beginning («брат» → «братом»).
    // Word-exact where the word's own translation is found; else the whole phrase pair; nothing found lights nothing.
    const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;
    const isLetter = ch => !!ch && /[\p{L}\p{M}\p{N}]/u.test(ch);
    // Words of a text; an apostrophe joins only a long left part (aujourd'hui), so «l'école» is «l» and «école», as a tap finds.
    function wordsOf(text) {
        const out = [];
        for (const m of String(text).matchAll(WORD)) {
            const k = m[0].search(/['’]/);
            if (k > 0 && k < 4) {
                out.push({ start: m.index, end: m.index + k, w: m[0].slice(0, k) });
                out.push({ start: m.index + k + 1, end: m.index + m[0].length, w: m[0].slice(k + 1) });
            } else out.push({ start: m.index, end: m.index + m[0].length, w: m[0] });
        }
        return out;
    }
    // Every place of needle in hay as a whole word (case ignored).
    function placesOf(hay, needle) {
        const h = hay.toLowerCase(), n = needle.toLowerCase().trim(), out = [];
        if (!n) return out;
        for (let i = h.indexOf(n); i >= 0; i = h.indexOf(n, i + 1))
            if (!isLetter(h[i - 1]) && !isLetter(h[i + n.length])) out.push({ start: i, end: i + n.length });
        return out;
    }
    // Of several places, the one nearest where it is expected (a word that comes twice).
    const nearest = (list, want) => list.reduce((best, p) => !best || Math.abs(p.start - want) < Math.abs(best.start - want) ? p : best, null);
    const inside = (x, r) => !r || (x.start >= r.start && x.end <= r.end);
    // Google's phrases placed in the translation: [{ s: {start,end} in the text, t: {start,end} in the translation }].
    function phrasePairs(text, tr, segs) {
        const out = [];
        for (const sg of segs || []) {
            const want = Math.round(sg.from / Math.max(1, text.length) * tr.length);
            const t = nearest(placesOf(tr, sg.tr.replace(/^[\s.,;:!?«»"“”()]+|[\s.,;:!?«»"“”()]+$/g, '')), want);
            if (t && !out.some(o => o.t.start < t.end && t.start < o.t.end)) out.push({ s: { start: sg.from, end: sg.to }, t });
        }
        return out;
    }
    // Does the word w render the translation wordTr (one of its words whole, or the same beginning of 4+ letters)?
    function renders(w, wordTr) {
        const x = w.toLowerCase();
        for (const t of String(wordTr || '').toLowerCase().match(WORD) || []) {
            if (t === x) return true;
            const n = Math.min([...t].length, [...x].length);
            if (n < 4) continue;
            const stem = Math.max(4, Math.ceil(n * 0.6));
            if (t.slice(0, stem) === x.slice(0, stem)) return true;
        }
        return false;
    }
    // The pair whose side `side` ('s' or 't') holds offset at.
    const pairAt = (pairs, side, at) => pairs.find(p => at >= p[side].start && at < p[side].end) || null;
    // A phrase pair longer than this is too vague to light: Google often gives a whole sentence as one «phrase» (owner's
    // screenshot, 2026-12-21: «складних» lit a whole sentence of the text).
    const PAIR_MAX = 4;
    const spanOf = list => list.length ? { start: list[0].start, end: list[list.length - 1].end } : null;
    // A word's Google translation with its dictionary meanings, as one string for renders().
    const wordTr = (w, tl, sl = '') => translate(w, tl, sl).then(r => [r.text, ...(r.alts || [])].join(' '), () => '');
    // The counterpart of a word (by its offset) tapped on side `side` ('s': the text, 't': its translation), in this order:
    //  1. a word of the other side that renders it (the source word's translation or dictionary meanings; for a tapped
    //     translation word, also its own translation back);
    //  2. Google's phrase pair holding it, when that pair is short;
    //  3. its neighbours: the nearest words on each side that are found by 1 or by a one-word pair are anchors, and the word
    //     takes its place between them («від складних порад» ↔ «from advanced tips»: від → from, порад → tips, so
    //     складних → advanced, which no dictionary links);
    // else nothing, rather than something wrong.
    async function counterpart(link, side, at) {
        const S = link.srcWords, T = link.trWords;
        const own = side === 's' ? S : T, other = side === 's' ? T : S, os = side === 's' ? 't' : 's';
        const i = own.findIndex(x => at >= x.start && at < x.end);
        if (i < 0) return null;
        const expect = (k, from, to) => Math.round(k / Math.max(1, from.length) * to.length);
        const fwd = new Map();   // source index → its translation (asked when needed, kept for this tap)
        const fwdOf = k => { if (!fwd.has(k)) fwd.set(k, S[k] ? wordTr(S[k].w, link.tl) : Promise.resolve('')); return fwd.get(k); };
        // Source words looked at for a translation word: at most 15, around where it stands.
        const centre = side === 's' ? i : expect(i, T, S);
        const win = []; for (let k = Math.max(0, centre - 7); k <= Math.min(S.length - 1, centre + 7); k++) win.push(k);
        const rev = side === 't' ? await wordTr(T[i].w, link.from, link.tl) : '';
        if (side === 't') await Promise.all(win.map(fwdOf));
        const matches = async (si, tj) => renders(T[tj].w, await fwdOf(si)) || (side === 't' && tj === i && renders(S[si].w, rev));
        const pairOf = k => pairAt(link.pairs, side, own[k].start);
        const pairWords = p => p ? other.filter(x => inside(x, p[os])) : [];
        // The other side's index of own word k, by its own translation or a one-word pair; -1 when none.
        const partner = async k => {
            const pw = pairWords(pairOf(k));
            if (pw.length === 1) return other.indexOf(pw[0]);
            const want = expect(k, own, other);
            const cands = side === 's' ? T.map((x, j) => j) : win;
            let best = -1;
            for (const j of cands) if ((side === 's' ? await matches(k, j) : await matches(j, k)) && (best < 0 || Math.abs(j - want) < Math.abs(best - want))) best = j;
            return best;
        };
        // 1. its own match, inside its phrase pair first
        const direct = await partner(i);
        if (direct >= 0) return other[direct];
        // 2. a short phrase pair
        const pw = pairWords(pairOf(i));
        if (pw.length && pw.length <= PAIR_MAX) return spanOf(pw);
        // 3. anchors: the nearest found word on each side, at most 4 words away
        let L = null, R = null;
        for (let k = i - 1; k >= Math.max(0, i - 4) && !L; k--) { const p = await partner(k); if (p >= 0) L = { k, p }; }
        for (let k = i + 1; k <= Math.min(own.length - 1, i + 4) && !R; k++) { const p = await partner(k); if (p >= 0) R = { k, p }; }
        if (L && R && L.p < R.p) {
            const gap = other.slice(L.p + 1, R.p), n = R.k - L.k - 1;
            if (gap.length === n) return gap[i - L.k - 1];   // as many words on both sides: word for word
            if (gap.length && gap.length <= 3) return spanOf(gap);
            return null;
        }
        if (L && !R && i === L.k + 1 && other[L.p + 1]) return other[L.p + 1];
        if (R && !L && i === R.k - 1 && R.p > 0) return other[R.p - 1];
        return null;
    }
    const targetOf = (link, at) => counterpart(link, 's', at);
    const sourceOf = (link, at) => counterpart(link, 't', at);
    // text into el as tappable words; the words that overlap lit get the «on» mark.
    function renderWords(el, text, lit, tappable) {
        el.replaceChildren();
        let at = 0;
        for (const x of wordsOf(text)) {
            if (x.start > at) el.append(text.slice(at, x.start));
            const sp = document.createElement('span');
            sp.className = tappable ? 'w' : 'x'; sp.dataset.s = x.start; sp.textContent = x.w;
            if (lit && x.start < lit.end && x.end > lit.start) sp.classList.add('on');
            el.append(sp); at = x.end;
        }
        if (at < text.length) el.append(text.slice(at));
    }
    // The place on the page of [start, end) of clean(range text): the range's characters with spaces joined as clean() does.
    function pagePart(base, text, start, end) {
        if (!base) return null;
        try {
            const pts = [], root = base.commonAncestorContainer;
            const w = document.createTreeWalker(root.nodeType === 3 ? root.parentNode : root, NodeFilter.SHOW_TEXT);
            let n, space = true;
            while ((n = w.nextNode())) {
                if (!base.intersectsNode(n)) continue;
                const from = n === base.startContainer ? base.startOffset : 0, to = n === base.endContainer ? base.endOffset : n.data.length;
                for (let i = from; i < to; i++) {
                    if (/\s/.test(n.data[i])) { if (!space) { pts.push({ n, i, ch: ' ' }); space = true; } }
                    else { pts.push({ n, i, ch: n.data[i] }); space = false; }
                }
            }
            if (pts.map(p => p.ch).join('').trim() !== text || end > pts.length) return null;   // not the same text: nothing on the page
            const r = document.createRange();
            r.setStart(pts[start].n, pts[start].i); r.setEnd(pts[end - 1].n, pts[end - 1].i + 1);
            return r;
        } catch (e) { return null; }
    }

    // Speech (owner, 2026-11-21: «озвучення слова не працює … хочу щоб озвучення було автоматично»): the phone's own
    // voices were silent when no French voice is installed, or when Chrome on Android left the engine stuck. Google
    // Translate's voice is the first choice (an MP3 played here, the same for every device; ≤ 180 characters a piece,
    // read in turn); the device's voice is the fallback (offline, or the audio refused). A tapped word is read at once
    // while «Авто 🔊» is on (the default), a sentence when «Речення ⤢» is chosen; 🔊 reads again.
    const SPEAK_KEY = 'pp_autospeak';
    const autoSpeak = () => { try { return localStorage.getItem(SPEAK_KEY) !== '0'; } catch (e) { return true; } };
    let player = null, speakSeq = 0;
    function ttsChunks(text) {
        const out = []; let rest = String(text).replace(/\s+/g, ' ').trim();
        while (rest.length > 180) {
            let cut = Math.max(rest.lastIndexOf('. ', 180), rest.lastIndexOf(', ', 180), rest.lastIndexOf('; ', 180));
            if (cut < 60) cut = rest.lastIndexOf(' ', 180);
            if (cut < 60) cut = 180;
            out.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 1).trim();
        }
        if (rest) out.push(rest);
        return out;
    }
    // Edge on a computer has Microsoft's natural voices built in («Microsoft Denise Online (Natural) - French (France)»):
    // free, the quality of the Azure voices. Where the browser has one for the language it reads FIRST (owner,
    // 2026-11-23: «якщо браузер має природний голос … читати ним першим»); without one (Chrome, phones) nothing changes.
    // Such a voice needs the network: when it fails or does not start in NATURAL_START_MS, the chain below reads.
    const NATURAL_VOICE = /natural|neural/i, NATURAL_START_MS = 3000;
    const MAIN_LOCALE = { fr: 'fr-fr', en: 'en-gb', uk: 'uk-ua', es: 'es-es', de: 'de-de', it: 'it-it', pt: 'pt-pt' };
    let voiceList = [];
    const loadVoices = () => { try { voiceList = speechSynthesis.getVoices() || []; } catch (e) {} };
    try { loadVoices(); speechSynthesis.addEventListener?.('voiceschanged', loadVoices); } catch (e) {}
    const voiceLang = v => String(v.lang || '').toLowerCase().replace('_', '-');
    function langVoices(lang) {
        loadVoices();   // read afresh each time: cheap, and right even when «voiceschanged» never came
        const code = String(lang).slice(0, 2).toLowerCase();
        return voiceList.filter(v => voiceLang(v).startsWith(code));
    }
    function naturalVoice(lang) {
        const all = langVoices(lang).filter(v => NATURAL_VOICE.test(v.name || ''));
        return all.find(v => voiceLang(v) === MAIN_LOCALE[String(lang).slice(0, 2).toLowerCase()]) || all[0] || null;
    }
    function naturalSpeak(my, text, voice, fallback) {
        let started = false, over = false;
        const giveUp = () => { if (over || my !== speakSeq) return; over = true; try { speechSynthesis.cancel(); } catch (e) {} fallback(); };
        try {
            speechSynthesis.cancel(); speechSynthesis.resume();
            const u = new SpeechSynthesisUtterance(text);
            u.voice = voice; u.lang = voice.lang;
            u.onstart = () => { started = true; };
            u.onend = () => { over = true; };
            // «interrupted» / «canceled»: our own cancel() for the next word, not a failure of the voice
            u.onerror = e => { if (!(e && /interrupted|canceled/.test(e.error || ''))) giveUp(); };
            window.__ppUtterance = u;
            speechSynthesis.speak(u);
            setTimeout(() => { if (!started) giveUp(); }, NATURAL_START_MS);
        } catch (e) { giveUp(); }
    }
    // The last resort, reached when the network voices failed: a voice on the device itself first (works offline),
    // so an online natural voice that just failed is not tried again.
    function systemSpeak(text, lang) {
        try {
            speechSynthesis.cancel(); speechSynthesis.resume();   // resume(): Chrome on Android can be left paused
            const u = new SpeechSynthesisUtterance(text);
            u.lang = lang === 'fr' ? 'fr-FR' : lang;
            const own = langVoices(lang);
            const v = own.find(x => x.localService) || own[0];
            if (v) u.voice = v;
            window.__ppUtterance = u;   // kept referenced: Chrome may drop an utterance held only by its queue
            speechSynthesis.speak(u);
        } catch (e) {}
    }
    // The owner's own voice first (owner, 2026-11-22: «чому не працює хороша озвучка на сайтах»): the speech server on
    // their computer (Kokoro for French and English, Piper for Ukrainian), reached through /api/speech like the reader
    // does (js/local-speech.js). The computer off, the tunnel down or no answer in 4 s → Google's voice, and the server
    // is left alone for two minutes so every next word does not wait for it again. Played sound is kept for a repeat.
    // Microsoft's voice (owner, 2026-12-20): on the owner's devices, which carry the voice cookie of
    // functions/api/voice-pass.js, the server answers with Microsoft's voice (fr-FR-DeniseNeural) when the computer does
    // not; the computer stays first («Першим Kokoro», so the free Microsoft characters are spent only while it is off).
    // Anyone else's request goes to the computer as before (functions/api/speech/[[path]].js).
    const LOCAL_LANGS = new Set(['fr', 'en', 'uk']), LOCAL_WAIT_MS = 4000, LOCAL_REST_MS = 120000;
    let localDownUntil = 0;
    const localAudio = new Map();
    async function localSpeechUrl(text, lang) {
        if (EXT || !LOCAL_LANGS.has(lang) || Date.now() < localDownUntil) return null;
        const key = lang + '|' + text;
        if (localAudio.has(key)) return localAudio.get(key);
        try {
            const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), LOCAL_WAIT_MS);
            const res = await NATIVE_FETCH('/api/speech/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text, lang }), signal: ctl.signal });
            const blob = res.ok ? await res.blob() : null;
            clearTimeout(timer);
            if (!blob || !blob.size) throw new Error('HTTP ' + res.status);
            const url = URL.createObjectURL(blob);
            localAudio.set(key, url);
            if (localAudio.size > 60) { const [k, u] = localAudio.entries().next().value; URL.revokeObjectURL(u); localAudio.delete(k); }
            return url;
        } catch (e) { localDownUntil = Date.now() + LOCAL_REST_MS; return null; }
    }
    // A page that calls itself Ukrainian or Russian (<html lang> from the reader's own language, as Project Gutenberg did)
    // while the words are Latin letters: never read them with a Cyrillic voice (owner, 2026-12-20: English read as «О»).
    // The language the translation found for them, else English.
    const CYRILLIC_LANG = /^(uk|ru|be|bg)$/;
    function speakLangFor(text, lang) {
        const code = String(lang || '').slice(0, 2).toLowerCase();
        if (!CYRILLIC_LANG.test(code) || /[\u0400-\u04ff]/.test(text) || !/[a-z]/i.test(text)) return lang;
        const found = String((view && view.lang) || '').slice(0, 2).toLowerCase();
        return found && !CYRILLIC_LANG.test(found) ? found : 'en';
    }
    function speak(text, lang = null, context = '') {
        lang = speakLangFor(text, lang || pieceLang(text, context) || SRC);
        const my = ++speakSeq, chunks = ttsChunks(text), clean = String(text).replace(/\s+/g, ' ').trim();
        try { speechSynthesis.cancel(); } catch (e) {}
        if (player) { try { player.pause(); } catch (e) {} player = null; }
        const natural = naturalVoice(lang);
        // Started here, in the tap itself: the browser lets a page speak only right after a user's gesture.
        if (natural) naturalSpeak(my, clean, natural, () => ownOrGoogle(my, clean, chunks, lang));
        else ownOrGoogle(my, clean, chunks, lang);
    }
    async function ownOrGoogle(my, clean, chunks, lang) {
        const own = await localSpeechUrl(clean, lang);
        if (my !== speakSeq) return;
        if (own) {
            const a = new Audio(own); player = a;
            const played = a.play();
            if (played && played.catch) played.catch(() => { if (my === speakSeq) googleSpeak(my, chunks, lang); });
            return;
        }
        googleSpeak(my, chunks, lang);
    }
    function googleSpeak(my, chunks, lang) {
        let i = 0;
        const fallback = () => { if (my === speakSeq) systemSpeak(chunks.slice(Math.max(0, i - 1)).join(' '), lang); };
        const next = () => {
            if (my !== speakSeq || i >= chunks.length) return;
            const a = new Audio(`${TR_HOST}/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunks[i++])}`);
            player = a;
            a.onended = next;
            a.onerror = fallback;
            const played = a.play();
            if (played && played.catch) played.catch(fallback);
        };
        next();
    }

    // 🔍 in the panel (owner, 2026-12-20: «щоб працював реальний пошук в Google», a figurative expression Google Translate
    // does not explain): Google's own results page in a new tab, where its AI Mode can be asked as well. French text gets
    // «signification», English «meaning», so the first answers explain the expression; any other language is searched as
    // it is. Nothing is sent from here: the browser opens the address, as a link would.
    const SEARCH_WORD = { fr: 'signification', en: 'meaning' };
    function searchUrl(text, lang) {
        const word = SEARCH_WORD[String(lang || '').slice(0, 2).toLowerCase()];
        return 'https://www.google.com/search?q=' + encodeURIComponent(word ? `${text} ${word}` : text);
    }
    function searchWeb(text, lang) {
        if (!worth(text)) return;
        try { window.open(searchUrl(text, lang), '_blank', 'noopener'); } catch (e) {}
    }

    // ---------- the word under a tap, its sentence, a highlight ----------
    const TAP_KEY = 'pp_tap';
    const tapOn = () => { try { return localStorage.getItem(TAP_KEY) !== '0'; } catch (e) { return true; } };
    // Taps that belong to the page: links, buttons, answers, fields, things to drag, anything drawn as clickable.
    const INTERACTIVE = 'a[href],button,input,select,textarea,label,summary,option,[contenteditable=""],[contenteditable="true"],[role=button],[role=link],'
        + '[role=radio],[role=checkbox],[role=option],[role=tab],[role=menuitem],[role=switch],[role=slider],[role=textbox],[draggable="true"],'
        + '.ui-draggable,.ui-droppable,.h5p-joubelui-button,[onclick],[data-pp]';
    const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,td,th,dd,dt,blockquote,figcaption,caption,pre';
    const LETTER = /[\p{L}\p{M}\p{N}\-]/u, APOS = /['’]/;
    function caretAt(x, y) {
        if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); return r && { node: r.startContainer, offset: r.startOffset }; }
        if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && { node: p.offsetNode, offset: p.offset }; }
        return null;
    }
    const onWord = (range, x, y) => [...range.getClientRects()].some(b => x >= b.left - 4 && x <= b.right + 4 && y >= b.top - 4 && y <= b.bottom + 4);
    // The word under a point. The caret first; text the page made unselectable (exercise cards, answers) gives none, so
    // then the text nodes under the finger are measured word by word.
    function wordAtPoint(x, y, target) {
        const c = caretAt(x, y);
        if (c && c.node && c.node.nodeType === 3) {
            const f = wordAround(c.node.data, c.offset);
            if (f) { const r = document.createRange(); r.setStart(c.node, f.start); r.setEnd(c.node, f.end); if (onWord(r, x, y)) return { node: c.node, ...f, range: r }; }
        }
        const root = target instanceof Element ? target : null;
        if (!root) return null;
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let n, seen = 0;
        while ((n = w.nextNode()) && seen++ < 300) {
            const re = /[\p{L}\p{M}\p{N}'’-]+/gu; let m;
            while ((m = re.exec(n.data))) {
                const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
                if (!onWord(r, x, y)) continue;
                for (let k = m.index; k < m.index + m[0].length; k++) {   // the part of «l'école» under the finger
                    const cr = document.createRange(); cr.setStart(n, k); cr.setEnd(n, k + 1);
                    if (onWord(cr, x, y)) { const f = wordAround(n.data, k); if (f) { const fr = document.createRange(); fr.setStart(n, f.start); fr.setEnd(n, f.end); return { node: n, ...f, range: fr }; } }
                }
            }
        }
        return null;
    }
    // The word around offset in a text node. An apostrophe joins only a long left part (aujourd'hui), so «l'école» gives «école».
    function wordAround(text, offset) {
        let s = offset, e = offset;
        const inWord = i => i >= 0 && i < text.length && (LETTER.test(text[i]) || (APOS.test(text[i]) && LETTER.test(text[i + 1] || '') && /[\p{L}]{4,}$/u.test(text.slice(0, i))));
        if (!inWord(s) && inWord(s - 1)) s--;
        if (!inWord(s)) return null;
        while (inWord(s - 1)) s--;
        e = s; while (inWord(e)) e++;
        const w = text.slice(s, e).replace(/^-+|-+$/g, '');
        return /\p{L}/u.test(w) ? { start: s + text.slice(s, e).indexOf(w), end: s + text.slice(s, e).indexOf(w) + w.length, word: w } : null;
    }
    // The block's text nodes in order, to find the sentence around a word and to highlight it.
    function blockTexts(block) {
        const parts = [], w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('script,style,noscript,[data-pp]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
        let n, at = 0;
        while ((n = w.nextNode())) { parts.push({ node: n, at }); at += n.data.length; }
        return { parts, text: parts.map(p => p.node.data).join('') };
    }
    function rangeOf(parts, from, to) {
        const r = document.createRange();
        const place = (pos, setter) => { for (const p of parts) if (pos <= p.at + p.node.data.length) { setter.call(r, p.node, Math.max(0, pos - p.at)); return true; } return false; };
        return place(from, r.setStart) && place(to, r.setEnd) ? r : null;
    }
    function sentenceAround(text, from, to) {
        let s = from, e = to;
        while (s > 0 && !(/[.!?…]/.test(text[s - 1]) && /\s/.test(text[s] || ' '))) s--;
        while (e < text.length && !/[.!?…]/.test(text[e])) e++;
        while (e < text.length && /[.!?…»"”)]/.test(text[e])) e++;
        while (s < e && /\s/.test(text[s])) s++;
        return { start: s, end: e };
    }
    let marked = null;
    const highlightCss = document.createElement('style');
    highlightCss.textContent = '::highlight(pp-word){background-color:rgba(26,86,219,.24)} ::highlight(pp-sentence){background-color:rgba(26,86,219,.12)}';
    (document.head || document.documentElement).appendChild(highlightCss);
    function mark(range, name) {
        try { if (!window.CSS || !CSS.highlights) return; CSS.highlights.delete('pp-word'); CSS.highlights.delete('pp-sentence'); if (range) CSS.highlights.set(name, new Highlight(range)); } catch (e) {}
    }
    // The whole text lightly and one word of it more (a word tapped in the panel).
    function markIn(base, part) {
        try { if (!window.CSS || !CSS.highlights) return; mark(base, 'pp-sentence'); if (part) CSS.highlights.set('pp-word', new Highlight(part)); } catch (e) {}
    }
    // The page's own controls: links, buttons, answers, fields, things to drag; and anything drawn as clickable when it is
    // small (a card, an answer) — a whole clickable column of text is not one. Only an element that sets the hand
    // cursor itself counts: the cursor is inherited, so a short paragraph inside a big clickable block is not a button
    // either (owner, 2026-12-20: a pen had to be held on such text before it was translated). A small card inside
    // that block which sets the cursor itself still is one.
    function setsPointer(el) {
        const up = el.parentElement;
        if (!up || getComputedStyle(up).cursor !== 'pointer') return true;
        // The parent is clickable too: cut what it passes down for a moment, and see whether this one still has it.
        const had = up.getAttribute('style');
        up.style.setProperty('cursor', 'auto', 'important');
        const own = getComputedStyle(el).cursor === 'pointer';
        if (had === null) up.removeAttribute('style'); else up.setAttribute('style', had);
        return own;
    }
    function ownedByPage(t) {
        if (t.closest(INTERACTIVE)) return true;
        for (let el = t; el && el !== document.body; el = el.parentElement)
            if (getComputedStyle(el).cursor === 'pointer' && el.getBoundingClientRect().height <= 160 && setsPointer(el)) return true;
        return false;
    }
    // anyControl: a long press translates even the words of buttons, answers and links (a tap there is the exercise's).
    function tapTarget(e, anyControl = false) {
        if (!tapOn() || e.defaultPrevented || e.button > 0) return null;
        const sel = getSelection(); if (!anyControl && sel && !sel.isCollapsed) return null;   // a selection is translated by itself
        const t = e.target;
        if (!(t instanceof Element) || t.closest('[data-pp]')) return null;
        if (!anyControl && ownedByPage(t)) return null;
        const hit = wordAtPoint(e.clientX, e.clientY, t);
        if (!hit) return null;
        const c = { node: hit.node }, found = hit, wr = hit.range;
        const block = c.node.parentElement.closest(BLOCK) || c.node.parentElement;
        const bt = blockTexts(block);
        const p = bt.parts.find(x => x.node === c.node);
        let sentence = '', sRange = null, wordAt = -1;
        if (p) {
            const sp = sentenceAround(bt.text, p.at + found.start, p.at + found.end);
            sentence = clean(bt.text.slice(sp.start, sp.end));
            sRange = rangeOf(bt.parts, sp.start, sp.end);
            // where the word stands in the sentence as clean() wrote it (spaces joined, none in front)
            wordAt = bt.text.slice(sp.start, p.at + found.start).replace(/\s+/g, ' ').replace(/^ /, '').length;
            if (sentence.slice(wordAt, wordAt + found.word.length) !== found.word) wordAt = -1;
        }
        return { word: found.word, wordRange: wr, sentence: sentence !== found.word ? sentence : '', sentenceRange: sRange, wordAt };
    }
    function translateHit(hit) {
        marked = hit; mark(hit.wordRange, 'pp-word');
        if (autoSpeak()) speak(hit.word, null, hit.sentence);   // here, in the frame that was touched: the tap allows the sound
        if (inFrame) window.top.postMessage({ pp: 'translate', text: hit.word, sentence: hit.sentence, wordAt: hit.wordAt, frame: true }, ORIGIN);
        else show(hit.word, hit.sentence, false, hit.wordAt);
    }
    document.addEventListener('click', e => {
        if (dragEndedAt && Date.now() - dragEndedAt < 600) { dragEndedAt = 0; return; }   // the click a drag ends with
        const hit = tapTarget(e);
        if (!hit) return;
        // The tap is ours: marking it handled keeps Chrome's own «Touch to Search» sheet (Android) from opening over the
        // panel for the same word (owner's screenshot, 2026-11-21). Only plain text gets here, never a control of the page.
        e.preventDefault();
        translateHit(hit);
    });
    // A long press on a button, an answer or a link translates its word instead of the system menu; the exercise does
    // not get a tap from it. (On plain text a long press selects, and the selection is translated below.)
    document.addEventListener('contextmenu', e => {
        const hit = tapTarget(e, true);
        if (!hit) return;
        e.preventDefault();
        translateHit(hit);
    });
    // ---------- drag with a pen or a mouse: the selection grows word by word, as in the reader ----------
    // (owner, 2026-11-23: «чому не можу робити виділення стилусом так само легко, як в застосунку»; js/selection-drag.js
    // is the reader's version.) The system selection jumps whole lines and a pen drag on a scrolling site scrolls it.
    // Here: a press on a word starts; each word reached extends the selection to whole words, in document order; the
    // release translates and reads it and leaves it as a real selection (it can be copied). A finger is left as it was.
    let drag = null, dragEndedAt = 0;
    const rangeFromTo = (a, b) => {
        const r = document.createRange();
        const aFirst = a.compareBoundaryPoints(Range.START_TO_START, b) <= 0;
        const first = aFirst ? a : b, lastR = aFirst ? b : a;
        r.setStart(first.startContainer, first.startOffset);
        r.setEnd(lastR.endContainer, lastR.endOffset);
        return r;
    };
    document.addEventListener('pointerdown', e => {
        drag = null;
        if ((e.pointerType !== 'pen' && e.pointerType !== 'mouse') || e.button !== 0 || !tapOn()) return;
        const t = e.target;
        if (!(t instanceof Element) || t.closest('[data-pp]') || ownedByPage(t)) return;
        const hit = wordAtPoint(e.clientX, e.clientY, t);
        if (!hit) return;   // empty space: the browser's own selection, or a pen scroll
        e.preventDefault();   // no system selection with its jumps (the click of a plain tap still comes)
        try { getSelection().removeAllRanges(); } catch (err) {}
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: hit.range, range: hit.range, moved: false };
    });
    document.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
            if (Math.abs(e.clientX - drag.x) < 6 && Math.abs(e.clientY - drag.y) < 6) return;   // a pen's tremble is still a tap
            drag.moved = true;
        }
        const hit = wordAtPoint(e.clientX, e.clientY, e.target instanceof Element ? e.target : null);
        if (!hit) return;   // between words: the selection stays as it is
        drag.range = rangeFromTo(drag.from, hit.range);
        mark(drag.range, 'pp-word');
        if (e.cancelable) e.preventDefault();
    });
    const endDrag = e => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        if (!d.moved) return;   // a tap: the click below translates the word
        dragEndedAt = Date.now();
        const text = clean(d.range.toString());
        if (!worth(text)) { mark(null); return; }
        last = text;   // the selection set below must not be translated a second time
        try { const s = getSelection(); s.removeAllRanges(); s.addRange(d.range); } catch (err) {}
        marked = { wordRange: d.range, sentenceRange: null };
        if (autoSpeak()) speak(text);   // in the gesture itself: the browser allows the sound
        if (inFrame) window.top.postMessage({ pp: 'translate', text }, ORIGIN);
        else show(text, '', false, -1, null, d.range);
    };
    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) { drag = null; mark(null); } });
    // A pen hovering over a word: touching down must select, not scroll the page — so while it hovers over text the page
    // does not pan (touch-action is read when the pen touches). Over empty space, and a moment after the pen has gone,
    // panning is back; a finger never hovers, so it scrolls as always.
    let penRaf = 0, penTimer = 0, penX = 0, penY = 0, penTarget = null;
    const panBack = () => { document.documentElement.style.touchAction = ''; };
    document.addEventListener('pointermove', e => {
        if (e.pointerType !== 'pen' || e.buttons || drag) return;
        penX = e.clientX; penY = e.clientY; penTarget = e.target;
        clearTimeout(penTimer); penTimer = setTimeout(panBack, 1500);
        if (penRaf) return;
        penRaf = requestAnimationFrame(() => {
            penRaf = 0;
            const t = penTarget instanceof Element ? penTarget : null;
            const overWord = tapOn() && t && !t.closest('[data-pp]') && !ownedByPage(t) && !!wordAtPoint(penX, penY, t);
            document.documentElement.style.touchAction = overWord ? 'none' : '';
        });
    });
    document.addEventListener('pointerout', e => { if (e.pointerType === 'pen' && !e.relatedTarget && !drag) { clearTimeout(penTimer); panBack(); } });

    // The top page asks a frame to mark its sentence when «Речення» is chosen there.
    window.addEventListener('message', e => {
        if (e.origin !== ORIGIN || !e.data) return;
        if (e.data.pp === 'mark-sentence' && marked) mark(marked.sentenceRange, 'pp-sentence');
        if (e.data.pp === 'unmark') { marked = null; mark(null); }
    });

    // ---------- the panel ----------
    // The offline dictionary (proxy-assets/dict-worker.js): a single word's lemma and meanings, before Google answers.
    // French → Ukrainian only; loaded in the background a moment after the page, in the top page only.
    let dictWorker = null, dictSeq = 0;
    const dictWaiting = new Map();
    function startDict() {
        if (dictWorker || inFrame || !window.Worker) return;
        try {
            dictWorker = new Worker(`/proxy-assets/dict-worker.js${me && me.src.includes('?') ? me.src.slice(me.src.indexOf('?')) : ''}`);
            dictWorker.onmessage = e => { const w = dictWaiting.get(e.data.id); if (w) { dictWaiting.delete(e.data.id); w(e.data.entries || []); } };
            dictWorker.onerror = () => { dictWorker = null; };
        } catch (e) { dictWorker = null; }
    }
    const lookupDict = word => EXT ? EXT.lookup(word).catch(() => []) : new Promise(resolve => {
        startDict();
        if (!dictWorker) return resolve([]);
        const id = ++dictSeq; dictWaiting.set(id, resolve); dictWorker.postMessage({ id, word });
    });
    if (!inFrame) {
        const later = () => { if (readTl() === 'uk' && !EXT) startDict(); };
        if (document.readyState === 'complete') setTimeout(later, 1500); else window.addEventListener('load', () => setTimeout(later, 1500));
    }
    const POS_UK = { N: 'ім.', V: 'дієсл.', A: 'прикм.', ADV: 'присл.', PRE: 'прийм.', CON: 'спол.', PRO: 'займ.', DET: 'детерм.', NUM: 'числ.', INTJ: 'вигук' };
    function renderDict(entries) {
        view.dict.replaceChildren();
        for (const e of entries.slice(0, 2)) {
            const row = document.createElement('div'); row.className = 'd';
            const lem = document.createElement('b'); lem.textContent = e.lemma;
            const pos = document.createElement('i'); pos.textContent = ' ' + (POS_UK[e.pos] || e.pos || '') + (e.gender ? ' ' + e.gender : '') + ' ';
            const m = document.createElement('span'); m.textContent = e.meanings.slice(0, 4).join('; ');
            row.append(lem, pos, m); view.dict.append(row);
        }
        view.dict.hidden = !view.dict.childElementCount;
    }

    let panel = null, view = null, token = 0, chip = null, current = { sentence: '', fromFrame: false, word: '', wordAt: -1 }, focus = null, base = null, link = null, linkSeq = 0;
    function ensurePanel() {
        if (panel) return;
        panel = document.createElement('div');
        panel.setAttribute('data-pp', '');
        Object.assign(panel.style, { position: 'fixed', left: '0', right: '0', bottom: '0', zIndex: '2147483647', display: 'none' });
        const root = panel.attachShadow({ mode: 'open' });   // open: styles stay isolated; tests can read it
        root.innerHTML = `<style>
            .box { margin: 0 auto; max-width: 720px; background: #fff; color: #1c1d21; border-radius: 16px 16px 0 0;
                box-shadow: 0 -8px 30px rgba(0,0,0,.25); padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); font: 16px/1.45 system-ui, sans-serif; }
            .top { display: flex; align-items: center; gap: 8px; }
            .src { flex: 1; font-weight: 650; overflow-wrap: anywhere; max-height: 7.5em; overflow: auto; }
            .tr { margin-top: 6px; font-size: 17px; color: #1a56db; overflow-wrap: anywhere; min-height: 1.4em; max-height: 9em; overflow: auto; }
            .tr.err { color: #b42318; font-size: 14px; }
            .w { cursor: pointer; border-radius: 4px; }
            .w.on { background: rgba(26,86,219,.2); box-shadow: 0 0 0 2px rgba(26,86,219,.2); }
            .dict { margin-top: 6px; font-size: 14.5px; line-height: 1.4; color: #374151; max-height: 6em; overflow: auto; }
            .dict[hidden] { display: none; }
            .long .src { display: none; }
            .long .top { float: right; margin: 0 0 6px 10px; }
            .long .tr { margin-top: 0; max-height: 12em; }
            .long .dict, .long .row { clear: both; }
            .dict .d + .d { margin-top: 2px; }
            .dict i { color: #6b7280; font-size: 13px; }
            button, select { font: inherit; min-height: 40px; border: 1px solid #d7dbe3; border-radius: 10px; background: #fff; color: inherit; padding: 0 10px; }
            button.icon { width: 40px; padding: 0; font-size: 18px; flex: none; }
            button.sent { border-color: #1a56db; color: #1a56db; font-weight: 600; }
            button.auto[aria-pressed="true"] { background: #1a56db; border-color: #1a56db; color: #fff; }
            button[hidden] { display: none; }
            .row { display: flex; gap: 8px; margin-top: 10px; align-items: center; flex-wrap: wrap; }
            .brand { margin-left: auto; font-size: 12px; color: #6b7280; }
            @media (prefers-color-scheme: dark) { .box { background: #1f2024; color: #f1f2f4; } .tr { color: #8fb0ff; } .dict { color: #d1d5db; } .dict i { color: #9ca3af; }
                button, select { background: #2a2b30; border-color: #3a3c43; } button.sent { color: #8fb0ff; border-color: #8fb0ff; } .w.on { background: rgba(143,176,255,.3); box-shadow: 0 0 0 2px rgba(143,176,255,.3); } }
        </style>
        <div class="box" role="dialog" aria-live="polite" dir="${UI_LANG === 'ar' ? 'rtl' : 'ltr'}">
            <div class="top"><div class="src"></div><button class="icon search" type="button" aria-label="${escAttr(say('search'))}" title="${escAttr(say('search'))}">🔍</button><button class="icon speak" type="button" aria-label="${escAttr(say('listen'))}">🔊</button><button class="icon close" type="button" aria-label="${escAttr(say('close'))}">✕</button></div>
            <div class="tr" dir="auto"></div>
            <div class="dict" hidden></div>
            <div class="row"><button class="sent" type="button">${escAttr(say('sentence'))}</button><button class="auto" type="button" aria-pressed="true">${escAttr(say('auto'))}</button><select class="tl" aria-label="${escAttr(say('tl'))}">${LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}</select><span class="brand">AI E-book Reader</span></div>
        </div>`;
        view = { box: root.querySelector('.box'), src: root.querySelector('.src'), tr: root.querySelector('.tr'), tl: root.querySelector('.tl'), speak: root.querySelector('.speak'), search: root.querySelector('.search'),
            close: root.querySelector('.close'), sent: root.querySelector('.sent'), dict: root.querySelector('.dict'), auto: root.querySelector('.auto'), lang: 'fr' };
        const syncAuto = () => { const on = autoSpeak(); view.auto.setAttribute('aria-pressed', String(on)); view.auto.title = say(on ? 'autoOn' : 'autoOff'); };
        syncAuto();
        view.auto.addEventListener('click', () => { try { localStorage.setItem(SPEAK_KEY, autoSpeak() ? '0' : '1'); } catch (e) {} syncAuto(); });
        view.tl.value = readTl();
        view.close.addEventListener('click', hide);
        view.speak.addEventListener('click', () => { const text = view.src.textContent; speak(text, pieceLang(text, current.sentence) || view.lang || SRC); });
        view.search.addEventListener('click', () => searchWeb(view.src.textContent, view.lang || SRC));
        view.tl.addEventListener('change', () => { try { localStorage.setItem(TL_KEY, view.tl.value); } catch (e) {} translateInto(view.src.textContent, focus); });
        // A word tapped in the text or in its translation: it and its counterpart lit (the panel's two lines and the page).
        const onWordTap = side => e => {
            const sp = e.target instanceof Element ? e.target.closest('.w') : null;
            if (sp) litFrom(side, Number(sp.dataset.s));
        };
        view.src.addEventListener('click', onWordTap('s'));
        view.tr.addEventListener('click', onWordTap('t'));
        view.sent.addEventListener('click', () => {
            const s = current.sentence; if (!s) return;
            const word = current.word, at = current.wordAt;
            current.sentence = '';
            if (current.fromFrame) for (const f of document.querySelectorAll('iframe')) { try { f.contentWindow.postMessage({ pp: 'mark-sentence' }, ORIGIN); } catch (e) {} }
            else if (marked) mark(marked.sentenceRange, 'pp-sentence');
            show(s, '', current.fromFrame, -1, at >= 0 ? { word, at } : null, current.fromFrame || !marked ? null : marked.sentenceRange);
            if (autoSpeak()) speak(s);
        });
        // A tap inside the panel is ours, not the exercise's (and does not clear the selection that opened it).
        for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click']) panel.addEventListener(type, e => e.stopPropagation());
        document.documentElement.appendChild(panel);
    }
    async function translateInto(text, fx = null) {
        const my = ++token;
        link = null;
        // A long piece (more than 3 words) is on the page already: the panel shows only its translation, and a word tapped
        // there lights its counterpart on the page (owner, 2026-12-21: «не потрібно його дублювати»). A word or a short
        // phrase keeps its line; so does text from an exercise frame, which this page cannot light.
        view.box.classList.toggle('long', !!base && wordsOf(text).length > 3);
        renderWords(view.src, text, fx ? { start: fx.at, end: fx.at + fx.word.length } : null, false);
        view.tr.textContent = '…'; view.tr.classList.remove('err');
        view.dict.hidden = true;
        if (view.tl.value === 'uk' && !/\s/.test(text)) lookupDict(text).then(entries => { if (my === token) renderDict(entries); });
        try {
            const r = await translate(text, view.tl.value, pieceLang(text, current.sentence) || '');
            if (my !== token) return;
            view.lang = r.from || 'fr';
            // More than one word: both lines become tappable words, linked through Google's phrases and words.
            const words = wordsOf(text);
            if (words.length > 1) {
                link = { text, tr: r.text, tl: view.tl.value, from: view.lang, srcWords: words, trWords: wordsOf(r.text), pairs: phrasePairs(text, r.text, r.segs) };
                renderWords(view.src, text, null, true);
                renderWords(view.tr, r.text, null, true);
                if (fx) await litFrom('s', fx.at);
            } else view.tr.textContent = r.text;
        } catch (e) {
            if (my !== token) return;
            view.tr.textContent = say('unavailable'); view.tr.classList.add('err');
        }
    }
    // Light a word on one side (s: the text, t: the translation) and its counterpart on the other, and the word on the page.
    async function litFrom(side, at) {
        const l = link; if (!l) return;
        const my = ++linkSeq;
        const own = (side === 's' ? l.srcWords : l.trWords).find(x => at >= x.start && at < x.end);
        if (!own) return;
        const lineOwn = side === 's' ? view.src : view.tr, lineOther = side === 's' ? view.tr : view.src;
        renderWords(lineOwn, side === 's' ? l.text : l.tr, own, true);
        renderWords(lineOther, side === 's' ? l.tr : l.text, null, true);
        const other = side === 's' ? await targetOf(l, at) : await sourceOf(l, at);
        if (my !== linkSeq || l !== link) return;
        renderWords(lineOther, side === 's' ? l.tr : l.text, other, true);
        const src = side === 's' ? own : other;
        if (base) markIn(base, src ? pagePart(base, l.text, src.start, src.end) : null);
    }
    function show(text, sentence = '', fromFrame = false, wordAt = -1, fx = null, baseRange = null) {
        ensurePanel();
        current = { sentence, fromFrame, word: text, wordAt: Number.isInteger(wordAt) ? wordAt : -1 };
        focus = fx; base = baseRange;
        view.sent.hidden = !sentence;
        panel.style.display = 'block';
        if (chip) chip.style.display = 'none';
        translateInto(text, fx);
        if (sentence) translate(sentence, view.tl.value, pieceLang(sentence) || '').catch(() => {});   // ready before «Речення ⤢» is pressed
    }
    function hide() {
        if (panel) panel.style.display = 'none'; token++;
        if (chip) chip.style.display = '';
        marked = null; base = null; link = null; mark(null);
        for (const f of document.querySelectorAll('iframe')) { try { f.contentWindow.postMessage({ pp: 'unmark' }, ORIGIN); } catch (e) {} }
    }

    // ---------- a selection made the system way (long press) still works ----------
    let timer = 0, last = '';
    function onSelection() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            const sel = getSelection();
            const text = clean(sel && !sel.isCollapsed ? sel.toString() : '');
            if (!worth(text) || text === last) return;
            last = text;
            if (autoSpeak()) speak(text);
            if (inFrame) window.top.postMessage({ pp: 'translate', text }, ORIGIN);
            else { let base = null; try { base = sel.getRangeAt(0).cloneRange(); } catch (e) {} show(text, '', false, -1, null, base); }
        }, 450);
    }
    document.addEventListener('selectionchange', () => { if (getSelection()?.isCollapsed) last = ''; onSelection(); });

    if (!inFrame) {
        window.addEventListener('message', e => {
            if (e.origin !== ORIGIN || !e.data || e.data.pp !== 'translate') return;
            const text = clean(e.data.text);
            if (worth(text)) show(text, clean(e.data.sentence || ''), !!e.data.frame, Number.isInteger(e.data.wordAt) ? e.data.wordAt : -1);
        });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
        // «⇄» in the corner: tap-to-translate on or off (an exercise whose own words are to be tapped).
        const addChip = () => {
            chip = document.createElement('button');
            chip.type = 'button'; chip.setAttribute('data-pp', ''); chip.textContent = '⇄';
            const sync = () => { const on = tapOn(); chip.setAttribute('aria-pressed', String(on)); chip.title = say(on ? 'tapOn' : 'tapOff');
                chip.setAttribute('aria-label', chip.title); chip.style.background = on ? '#1a56db' : '#9aa1ad'; };
            // Above the bottom bars sites put there (RFI: «Accueil … Menu»), not on them.
            Object.assign(chip.style, { position: 'fixed', right: '12px', bottom: 'calc(88px + env(safe-area-inset-bottom))', zIndex: '2147483646', width: '46px', height: '46px',
                borderRadius: '50%', border: '0', color: '#fff', font: '700 20px/46px system-ui, sans-serif', boxShadow: '0 4px 14px rgba(0,0,0,.25)', cursor: 'pointer', padding: '0' });
            sync();
            chip.addEventListener('click', e => { e.stopPropagation(); try { localStorage.setItem(TAP_KEY, tapOn() ? '0' : '1'); } catch (err) {} sync(); });
            document.documentElement.appendChild(chip);
        };
        if (document.body) addChip(); else document.addEventListener('DOMContentLoaded', addChip);
        // «🔗+» above it (owner, 2026-12-20: «добавити адресу посилання тоді, коли я … був переадресований на інший навчальний
        // сайт»): this page's own address goes to the app's «Мої книги → Посилання», where the form waits filled in. The app
        // is the one this tab came from (the reader_app cookie functions/api/voice-pass.js leaves), else the main address.
        if (HOST && !EXT) {
            const appOrigin = () => { const m = /(?:^|;\s*)reader_app=([^;]+)/.exec(document.cookie || ''); let o = ''; try { o = decodeURIComponent(m ? m[1] : ''); } catch (e) {}
                return /^https:\/\/(?:ai-ebook-reader\.uk|ai-ebook-reader\.pages\.dev)$/.test(o) ? o : 'https://ai-ebook-reader.uk'; };
            const pageUrl = () => { const pre = `/p/${HOST}`, path = location.pathname.startsWith(pre + '/') || location.pathname === pre ? location.pathname.slice(pre.length) || '/' : location.pathname;
                return `https://${HOST}${path}${location.search}${location.hash}`; };
            const addLinkChip = () => {
                const add = document.createElement('button');
                add.type = 'button'; add.setAttribute('data-pp', ''); add.className = 'pp-add-link'; add.textContent = '🔗+';
                add.title = say('addLink'); add.setAttribute('aria-label', add.title);
                Object.assign(add.style, { position: 'fixed', right: '12px', bottom: 'calc(144px + env(safe-area-inset-bottom))', zIndex: '2147483646', width: '46px', height: '46px',
                    borderRadius: '50%', border: '0', background: '#0e9f6e', color: '#fff', font: '700 15px/46px system-ui, sans-serif', boxShadow: '0 4px 14px rgba(0,0,0,.25)', cursor: 'pointer', padding: '0' });
                add.addEventListener('click', e => {
                    e.stopPropagation();
                    const title = String(document.title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
                    window.open(`${appOrigin()}/?addlink=${encodeURIComponent(pageUrl())}${title ? '&title=' + encodeURIComponent(title) : ''}`, '_blank', 'noopener');
                });
                document.documentElement.appendChild(add);
            };
            if (document.body) addLinkChip(); else document.addEventListener('DOMContentLoaded', addLinkChip);
            // «↗» above them (owner, 2026-12-21: «відео не відкриваються» through the proxy; «переключатися … чи він відкривається
            // напряму»): the same page from the site itself, in this tab, so «Назад» brings the translated one back. The other way,
            // from a site opened directly: «Поділитися → AI Reader» (js/pwa-lifecycle.js), as no page can put a button there.
            const addDirectChip = () => {
                const go = document.createElement('button');
                go.type = 'button'; go.setAttribute('data-pp', ''); go.className = 'pp-direct'; go.textContent = '↗';
                go.title = say('direct'); go.setAttribute('aria-label', go.title);
                Object.assign(go.style, { position: 'fixed', right: '12px', bottom: 'calc(200px + env(safe-area-inset-bottom))', zIndex: '2147483646', width: '46px', height: '46px',
                    borderRadius: '50%', border: '0', background: '#f59e0b', color: '#fff', font: '700 22px/46px system-ui, sans-serif',
                    boxShadow: '0 4px 14px rgba(0,0,0,.25)', cursor: 'pointer', padding: '0' });
                go.addEventListener('click', e => { e.stopPropagation(); location.href = pageUrl(); });   // the address as it is now
                document.documentElement.appendChild(go);
            };
            if (document.body) addDirectChip(); else document.addEventListener('DOMContentLoaded', addDirectChip);
        }
    }
    // The owner's surfing: a link the page's scripts drew (the server rewrote those in the HTML) to another public site goes
    // through the proxy too; the proxy sends a site that refuses it on directly.
    if (SURF && HOST) {
        document.addEventListener('click', e => {
            const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            if (!a || e.defaultPrevented) return;
            let u; try { u = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
            if (u.protocol !== 'https:' || u.port || u.origin === ORIGIN || /(?:^|\.)(?:ai-ebook-reader\.uk|ai-ebook-reader\.pages\.dev|banq\.qc\.ca)$/.test(u.hostname)) return;
            a.setAttribute('href', `/p/${u.host}${u.pathname}${u.search}${u.hash}`);
        }, true);
    }
})();
