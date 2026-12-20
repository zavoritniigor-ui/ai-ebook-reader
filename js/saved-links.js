// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* saved-links.js — «Мої посилання»: збережені QR-коди й адреси сторінок із вправами (власник, 2026-11-21: «в застосунку
 * мати закладку зі збереженими QR-кодами сайтів або їхніх сторінок, де знаходяться ті вправи, які мені цікаві, і на
 * які я в будь-який момент можу перейти»).
 *
 * Звідки беруться: ☆ на рамці QR-коду сторінки PDF (js/pdf-qr.js) — разом із книгою й сторінкою, де код надруковано;
 * або адреса, вставлена вручну у вкладці. Де видно: третя вкладка полиці «Мої книги» (js/book-shelf.js — стартовий
 * екран і вікно бібліотеки). Посилання відкривається звичайним <a target=_blank> (місце в книзі запам'ятовується,
 * rememberReadingSpot); «📖» відкриває книгу на сторінці з цим QR-кодом. Лише http(s). Список лежить у localStorage
 * (reader_saved_links) і синхронізується між пристроями як налаштування (js/sync.js SYNC_SETTINGS).
 */
Object.assign(I18N, {
    shelfLinks: { uk: 'Посилання', en: 'Links', fr: 'Liens', ru: 'Ссылки', zh: '链接', ko: '링크', hi: 'लिंक', ga: 'Naisc', es: 'Enlaces' },
    linksEmpty: { uk: 'Тут будуть сайти й сторінки з вправами. Натисніть «+ Додати» або ☆ на рамці QR-коду в книзі.', en: 'Sites and exercise pages will be here. Tap «+ Add» or ☆ on a QR code frame in a book.', fr: "Les sites et pages d'exercices apparaîtront ici. Touchez « + Ajouter » ou ☆ sur le cadre d'un code QR dans un livre.", ru: 'Здесь будут сайты и страницы с упражнениями. Нажмите «+ Добавить» или ☆ на рамке QR-кода в книге.', zh: '这里会显示网站和练习页面。点按「+ 添加」或书中二维码框上的 ☆。', ko: '사이트와 연습 페이지가 여기에 표시됩니다. «+ 추가» 또는 책의 QR 코드 테두리에서 ☆ 를 누르세요.', hi: 'यहाँ साइटें और अभ्यास पृष्ठ होंगे। «+ जोड़ें» या किताब में QR कोड के फ्रेम पर ☆ दबाएँ।', ga: 'Beidh suíomhanna agus leathanaigh chleachtaí anseo. Brúigh «+ Cuir leis» nó ☆ ar fhráma cód QR i leabhar.', es: 'Aquí estarán los sitios y páginas de ejercicios. Toca «+ Añadir» o ☆ en el marco de un código QR de un libro.' },
    linksNewTitle: { uk: 'Нове посилання', en: 'New link', fr: 'Nouveau lien', ru: 'Новая ссылка', zh: '新链接', ko: '새 링크', hi: 'नया लिंक', ga: 'Nasc nua', es: 'Nuevo enlace' },
    linksUrlLabel: { uk: 'Адреса сайту', en: 'Site address', fr: 'Adresse du site', ru: 'Адрес сайта', zh: '网站地址', ko: '사이트 주소', hi: 'साइट का पता', ga: 'Seoladh an tsuímh', es: 'Dirección del sitio' },
    linksNameLabel: { uk: 'Назва (підставляється з адреси)', en: 'Name (filled in from the address)', fr: "Nom (repris de l'adresse)", ru: 'Название (подставляется из адреса)', zh: '名称（根据地址自动填写）', ko: '이름 (주소에서 자동 입력)', hi: 'नाम (पते से भरा जाता है)', ga: 'Ainm (ón seoladh)', es: 'Nombre (se toma de la dirección)' },
    linksPaste: { uk: 'Вставити', en: 'Paste', fr: 'Coller', ru: 'Вставить', zh: '粘贴', ko: '붙여넣기', hi: 'चिपकाएँ', ga: 'Greamaigh', es: 'Pegar' },
    linksSave: { uk: 'Зберегти', en: 'Save', fr: 'Enregistrer', ru: 'Сохранить', zh: '保存', ko: '저장', hi: 'सहेजें', ga: 'Sábháil', es: 'Guardar' },
    linksCancel: { uk: 'Скасувати', en: 'Cancel', fr: 'Annuler', ru: 'Отмена', zh: '取消', ko: '취소', hi: 'रद्द करें', ga: 'Cealaigh', es: 'Cancelar' },
    linksTranslated: { uk: 'з перекладом', en: 'with translation', fr: 'avec traduction', ru: 'с переводом', zh: '可翻译', ko: '번역 포함', hi: 'अनुवाद के साथ', ga: 'le haistriúchán', es: 'con traducción' },
    linksAdd: { uk: '+ Додати', en: '+ Add', fr: '+ Ajouter', ru: '+ Добавить', zh: '+ 添加', ko: '+ 추가', hi: '+ जोड़ें', ga: '+ Cuir leis', es: '+ Añadir' },
    linksBadUrl: { uk: 'Потрібна адреса, що починається з https:// або http://', en: 'An address starting with https:// or http:// is needed', fr: 'Il faut une adresse commençant par https:// ou http://', ru: 'Нужен адрес, начинающийся с https:// или http://', zh: '需要以 https:// 或 http:// 开头的地址', ko: 'https:// 또는 http:// 로 시작하는 주소가 필요합니다', hi: 'https:// या http:// से शुरू होने वाला पता चाहिए', ga: 'Teastaíonn seoladh a thosaíonn le https:// nó http://', es: 'Hace falta una dirección que empiece por https:// o http://' },
    linksOpen: { uk: 'Відкрити ↗', en: 'Open ↗', fr: 'Ouvrir ↗', ru: 'Открыть ↗', zh: '打开 ↗', ko: '열기 ↗', hi: 'खोलें ↗', ga: 'Oscail ↗', es: 'Abrir ↗' },
    linksToBook: { uk: 'До сторінки в книзі', en: 'Go to the page in the book', fr: 'Aller à la page du livre', ru: 'К странице в книге', zh: '转到书中的该页', ko: '책의 해당 페이지로', hi: 'किताब के पृष्ठ पर जाएँ', ga: 'Téigh go dtí an leathanach sa leabhar', es: 'Ir a la página del libro' },
    linksRemove: { uk: 'Прибрати посилання', en: 'Remove the link', fr: 'Retirer le lien', ru: 'Убрать ссылку', zh: '移除链接', ko: '링크 삭제', hi: 'लिंक हटाएँ', ga: 'Bain an nasc', es: 'Quitar el enlace' },
    linksSaved: { uk: 'Збережено в «Мої книги → Посилання»', en: 'Saved to «My books → Links»', fr: 'Enregistré dans « Mes livres → Liens »', ru: 'Сохранено в «Мои книги → Ссылки»', zh: '已保存到「我的书 → 链接」', ko: '«내 책 → 링크»에 저장했습니다', hi: '«मेरी किताबें → लिंक» में सहेजा गया', ga: 'Sábháilte i «Mo leabhair → Naisc»', es: 'Guardado en «Mis libros → Enlaces»' },
    linksUnsaved: { uk: 'Прибрано з посилань', en: 'Removed from links', fr: 'Retiré des liens', ru: 'Убрано из ссылок', zh: '已从链接中移除', ko: '링크에서 삭제했습니다', hi: 'लिंक से हटाया गया', ga: 'Bainte de na naisc', es: 'Quitado de los enlaces' },
    linksDirect: { uk: 'відкривається напряму', en: 'opens directly', fr: "s'ouvre directement", ru: 'открывается напрямую', zh: '直接打开', ko: '직접 열림', hi: 'सीधे खुलता है', ga: 'osclaítear go díreach', es: 'se abre directamente' },
    linksHowTo: { uk: 'Як перекласти на цьому сайті', en: 'How to translate on this site', fr: 'Comment traduire sur ce site', ru: 'Как переводить на этом сайте', zh: '如何在此网站上翻译', ko: '이 사이트에서 번역하는 방법', hi: 'इस साइट पर अनुवाद कैसे करें', ga: 'Conas aistriú ar an suíomh seo', es: 'Cómo traducir en este sitio' },
    linksHowIntro: { uk: 'Цей сайт відкривається напряму, без перекладу дотиком. Панель перекладу можна викликати закладкою: один раз збережіть її, і вона працюватиме на будь-якому сайті.', en: 'This site opens directly, without tap-to-translate. You can bring up the translation panel with a bookmark: save it once and it works on any site.', fr: 'Ce site s\'ouvre directement, sans traduction au toucher. Un favori affiche le panneau de traduction : enregistrez-le une fois, il marche sur n\'importe quel site.', ru: 'Этот сайт открывается напрямую, без перевода касанием. Панель перевода можно вызвать закладкой: сохраните её один раз, и она будет работать на любом сайте.', zh: '此网站直接打开，没有点按翻译。可以用书签调出翻译面板：保存一次，在任何网站上都能用。', ko: '이 사이트는 탭 번역 없이 바로 열립니다. 북마크로 번역 패널을 열 수 있습니다. 한 번 저장하면 어느 사이트에서나 작동합니다.', hi: 'यह साइट सीधे खुलती है, छूकर अनुवाद के बिना। अनुवाद पैनल एक बुकमार्क से खोला जा सकता है: इसे एक बार सहेजें, यह किसी भी साइट पर काम करेगा।', ga: 'Osclaítear an suíomh seo go díreach, gan aistriúchán le tadhall. Is féidir an painéal aistriúcháin a oscailt le leabharmharc: sábháil uair amháin é agus oibreoidh sé ar aon suíomh.', es: 'Este sitio se abre directamente, sin traducción al tocar. Puedes abrir el panel de traducción con un marcador: guárdalo una vez y funcionará en cualquier sitio.' },
    linksBmName: { uk: 'Переклад', en: 'Translate', fr: 'Traduire', ru: 'Перевод', zh: '翻译', ko: '번역', hi: 'अनुवाद', ga: 'Aistrigh', es: 'Traducir' },
    linksHowCopy: { uk: '📋 Скопіювати закладку', en: '📋 Copy the bookmark', fr: '📋 Copier le favori', ru: '📋 Скопировать закладку', zh: '📋 复制书签', ko: '📋 북마크 복사', hi: '📋 बुकमार्क कॉपी करें', ga: '📋 Cóipeáil an leabharmharc', es: '📋 Copiar el marcador' },
    linksHowCopied: { uk: 'Закладку скопійовано', en: 'Bookmark copied', fr: 'Favori copié', ru: 'Закладка скопирована', zh: '书签已复制', ko: '북마크를 복사했습니다', hi: 'बुकमार्क कॉपी हो गया', ga: 'Cóipeáladh an leabharmharc', es: 'Marcador copiado' },
    linksHowOnce: { uk: 'Один раз: зберегти закладку', en: 'Once: save the bookmark', fr: 'Une fois : enregistrer le favori', ru: 'Один раз: сохранить закладку', zh: '一次：保存书签', ko: '한 번: 북마크 저장', hi: 'एक बार: बुकमार्क सहेजें', ga: 'Uair amháin: sábháil an leabharmharc', es: 'Una vez: guardar el marcador' },
    linksHowOnceSteps: { uk: 'Натисніть «Скопіювати закладку».\nУ браузері додайте будь-яку сторінку в закладки (☆ у меню ⋮).\nЗмініть цю закладку: назва {name}, а в поле адреси вставте скопійоване.', en: 'Tap «Copy the bookmark».\nIn the browser, bookmark any page (☆ in the ⋮ menu).\nEdit that bookmark: name it {name} and paste what you copied into the address field.', fr: 'Touchez « Copier le favori ».\nDans le navigateur, ajoutez n\'importe quelle page aux favoris (☆ dans le menu ⋮).\nModifiez ce favori : nommez-le {name} et collez ce que vous avez copié dans le champ de l\'adresse.', ru: 'Нажмите «Скопировать закладку».\nВ браузере добавьте любую страницу в закладки (☆ в меню ⋮).\nИзмените эту закладку: название {name}, а в поле адреса вставьте скопированное.', zh: '点按「复制书签」。\n在浏览器中把任意网页加入书签（⋮ 菜单中的 ☆）。\n编辑这个书签：名称填 {name}，在网址栏粘贴刚才复制的内容。', ko: '«북마크 복사»를 누르세요.\n브라우저에서 아무 페이지나 북마크에 추가하세요 (⋮ 메뉴의 ☆).\n그 북마크를 편집하세요: 이름은 {name}, 주소 칸에는 복사한 내용을 붙여넣으세요.', hi: '«बुकमार्क कॉपी करें» दबाएँ।\nब्राउज़र में कोई भी पेज बुकमार्क करें (⋮ मेनू में ☆)।\nउस बुकमार्क को बदलें: नाम {name} रखें और पते वाले खाने में कॉपी किया हुआ चिपकाएँ।', ga: 'Brúigh «Cóipeáil an leabharmharc».\nSa bhrabhsálaí, cuir leabharmharc ar aon leathanach (☆ sa roghchlár ⋮).\nCuir an leabharmharc sin in eagar: tabhair {name} air agus greamaigh a chóipeáil tú i réimse an tseolta.', es: 'Toca «Copiar el marcador».\nEn el navegador, guarda cualquier página en marcadores (☆ en el menú ⋮).\nEdita ese marcador: ponle el nombre {name} y pega lo copiado en el campo de la dirección.' },
    linksHowEach: { uk: 'Щоразу на сайті', en: 'Each time, on the site', fr: 'À chaque fois, sur le site', ru: 'Каждый раз на сайте', zh: '每次在网站上', ko: '매번 사이트에서', hi: 'हर बार साइट पर', ga: 'Gach uair, ar an suíomh', es: 'Cada vez, en el sitio' },
    linksHowEachSteps: { uk: 'Відкрийте сайт.\nТоркніться адресного рядка й наберіть {name}.\nУ підказках виберіть закладку {name} (зі значком ☆), а не пошук. З\'явиться панель: торкніться слова, щоб побачити переклад.', en: 'Open the site.\nTap the address bar and type {name}.\nIn the suggestions, pick the {name} bookmark (with ☆), not the search. The panel appears: tap a word to see its translation.', fr: 'Ouvrez le site.\nTouchez la barre d\'adresse et tapez {name}.\nDans les suggestions, choisissez le favori {name} (avec ☆), pas la recherche. Le panneau apparaît : touchez un mot pour voir sa traduction.', ru: 'Откройте сайт.\nКоснитесь адресной строки и наберите {name}.\nВ подсказках выберите закладку {name} (со значком ☆), а не поиск. Появится панель: коснитесь слова, чтобы увидеть перевод.', zh: '打开网站。\n点按地址栏，输入 {name}。\n在建议中选择书签 {name}（带 ☆），不要选搜索。面板出现后，点按单词即可看到翻译。', ko: '사이트를 여세요.\n주소창을 누르고 {name}을(를) 입력하세요.\n추천 목록에서 검색이 아니라 ☆ 표시가 있는 {name} 북마크를 고르세요. 패널이 나타나면 단어를 눌러 번역을 보세요.', hi: 'साइट खोलें।\nपता बार छुएँ और {name} लिखें।\nसुझावों में खोज नहीं, बल्कि ☆ वाला बुकमार्क {name} चुनें। पैनल दिखेगा: अनुवाद देखने के लिए किसी शब्द को छुएँ।', ga: 'Oscail an suíomh.\nBrúigh an barra seoltaí agus clóscríobh {name}.\nSna moltaí, roghnaigh an leabharmharc {name} (le ☆), ní an cuardach. Tagann an painéal: brúigh focal chun a aistriúchán a fheiceáil.', es: 'Abre el sitio.\nToca la barra de direcciones y escribe {name}.\nEn las sugerencias, elige el marcador {name} (con ☆), no la búsqueda. Aparece el panel: toca una palabra para ver su traducción.' },
    linksSaveQr: { uk: 'Зберегти в «Мої посилання»', en: 'Save to «My links»', fr: 'Enregistrer dans « Mes liens »', ru: 'Сохранить в «Мои ссылки»', zh: '保存到「我的链接」', ko: '«내 링크»에 저장', hi: '«मेरे लिंक» में सहेजें', ga: 'Sábháil i «Mo naisc»', es: 'Guardar en «Mis enlaces»' },
});

const SAVED_LINKS_KEY = 'reader_saved_links', SAVED_LINKS_MAX = 300;
// The reading proxy (functions/p/[[path]].js): exercise sites listed there open through it, so a selected word or
// sentence on them is translated. The same hosts as PROXY_HOSTS there (tests/reading_proxy_test.mjs compares them).
const READING_PROXY_ORIGIN = 'https://web.ai-ebook-reader.uk';
const READING_PROXY_HOSTS = ['francaisfacile.rfi.fr', 's.francaisfacile.rfi.fr', 'fle-rfi.h5p.com', 'c.h5p.io', 'eu-west-1.cdn.h5p.com', 'www.francaisfacile.com',
    'www.bonjourdefrance.com', 'www.podcastfrancaisfacile.com', 'www.lepointdufle.net', 'ccdmd.qc.ca', 'vitrinelinguistique.oqlf.gouv.qc.ca', 'lingua.com', 'ici.radio-canada.ca',
    'breakingnewsenglish.com', 'www.newsinlevels.com', 'www.bbc.co.uk', 'learnenglish.britishcouncil.org', 'learningenglish.voanews.com', 'www.elllo.org', 'www.esl-lab.com'];
// BAnQ (Bibliothèque et Archives nationales du Québec) opens DIRECTLY, all of it: the library's resources behind its
// sign-in since 2026-12-09 (its sign-in server is behind a bot check that stops the proxy), and its public site,
// collections and documents since 2026-12-20 (owner: the site banned the proxied pages as a robot). In the browser the
// «Переклад» bookmark or the extension puts the panel there.
//
// Every other site the reader adds is checked by the server (functions/api/proxy-check.js; owner, 2026-12-20: «посилання
// додається в будь-якому разі, а застосунок перевіряє, чи пускає сайт проксі. Якщо пускає, відкриває через проксі … якщо ні,
// відкриває напряму»). The answer is kept on this device (not synced: «served» depends on this browser being the owner's):
//   ok      the site gave the proxy's own request a page, not a refusal or a bot check;
//   served  the proxy opens it for this browser: a listed exercise site, or any public site for the owner.
// A listed site that refuses the proxy opens directly too. The check is asked when a link is added and again a day later;
// a page refused while reading is sent to the site by the proxy itself (functions/p/[[path]].js).
const PROXY_CHECK_KEY = 'reader_proxy_check', PROXY_CHECK_AGE = 24 * 3600 * 1000, PROXY_CHECK_MAX = 300;
function proxyVerdicts() {
    try { const v = JSON.parse(readStored(PROXY_CHECK_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
}
// This session's answers too: on a device whose storage is full the answer was never kept, so every redraw asked again,
// every answer redrew the list, and the logos blinked between the site's icon and its letter without end (owner,
// 2026-12-20: «кілька іконок блимають … безкінечно»).
const proxyVerdictsThisSession = {};
const proxyVerdictFor = host => { const v = proxyVerdictsThisSession[host] || proxyVerdicts()[host]; return v && typeof v === 'object' ? v : null; };
// 'listed' (the proxy's own list), 'own' (any site, this browser is the owner's and the site lets the proxy in) or '' (directly).
function readingProxyRoute(url) {
    let u; try { u = new URL(url); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || u.port) return '';
    const v = proxyVerdictFor(u.hostname);
    if (READING_PROXY_HOSTS.includes(u.host)) return v && v.ok === false ? '' : 'listed';
    return v && v.ok === true && v.served === true && !/(^|\.)banq\.qc\.ca$/.test(u.hostname) ? 'own' : '';
}
function readingProxyUrl(url) {
    if (!readingProxyRoute(url)) return '';
    const u = new URL(url);
    return `${READING_PROXY_ORIGIN}/p/${u.host}${u.pathname}${u.search}${u.hash}`;
}
const onAppHost = (origin = location.origin) => {
    let host = ''; try { host = new URL(origin).hostname; } catch (e) {}
    return VOICE_PASS_HOSTS.includes(host) || host.endsWith('.ai-ebook-reader.pages.dev');
};
const proxyChecksRunning = new Set(), proxyChecksAsked = new Set();   // asked in this session: once per site unless forced
// Whether this page has the server that answers the check (overridden by the tests, which run on 127.0.0.1).
let linkProxyServerHere = () => onAppHost();
// The answers that change a card redraw the links once, together, not once per answer.
let linkViewsRefreshTimer = 0;
function refreshLinkViewsSoon() {
    clearTimeout(linkViewsRefreshTimer);
    linkViewsRefreshTimer = setTimeout(refreshLinkViews, 300);
}
// Ask the server about a link's site (on the app's own hosts only: a local copy has no server). Redraws the links when the answer changes.
async function checkLinkProxy(url, force = false) {
    let u; try { u = new URL(url); } catch (e) { return null; }
    const host = u.hostname;
    if (!linkProxyServerHere() || u.protocol !== 'https:' || u.port || /(^|\.)banq\.qc\.ca$/.test(host) || proxyChecksRunning.has(host)) return null;
    const old = proxyVerdictFor(host);
    if (!force && old && Date.now() - (Number(old.at) || 0) < PROXY_CHECK_AGE) return old;
    if (!force && proxyChecksAsked.has(host)) return old;
    const routeBefore = readingProxyRoute(u.href);
    proxyChecksRunning.add(host); proxyChecksAsked.add(host);
    try {
        const res = await fetch('/api/proxy-check?url=' + encodeURIComponent(u.href), { cache: 'no-store' });
        if (!res.ok) return null;
        const j = await res.json();
        const v = { ok: j.ok === true, served: j.served === true, reason: String(j.reason || '').slice(0, 20), at: Date.now() };
        proxyVerdictsThisSession[host] = v;
        const all = proxyVerdicts(); delete all[host]; all[host] = v;
        const keys = Object.keys(all);
        for (const k of keys.slice(0, Math.max(0, keys.length - PROXY_CHECK_MAX))) delete all[k];
        try { writeStored(PROXY_CHECK_KEY, JSON.stringify(all)); } catch (e) {}
        if (readingProxyRoute(u.href) !== routeBefore) refreshLinkViewsSoon();   // only when the card itself changes
        return v;
    } catch (e) { return null; } finally { proxyChecksRunning.delete(host); }
}

// The address a link in the app opens (owner, 2026-12-20: Microsoft's voice on RFI pages): on the app's own hosts it goes
// through /api/voice-pass (functions/api/voice-pass.js), which gives the owner's device the voice cookie on the proxy's
// host and sends everyone else straight on. Elsewhere (a local copy without the server) the proxy's address itself.
// An owner's own site («own», above) goes the same way: the same pass gives the owner's browser the sites cookie there.
const VOICE_PASS_HOSTS = ['ai-ebook-reader.uk', 'ai-ebook-reader.pages.dev'];
function readingProxyOpenUrl(url, origin = location.origin) {
    const proxied = readingProxyUrl(url);
    if (!proxied) return '';
    if (!onAppHost(origin)) return proxied;
    return `${origin}/api/voice-pass?to=${encodeURIComponent(proxied.slice(READING_PROXY_ORIGIN.length))}`;
}

// Links every reader has, after their own, with no 🗑: they are part of the app, not of the reader's list. BAnQ and BAnQ
// numérique (owner, 2026-12-20: «по замовчуванню … щоб вони було видно для всіх») open directly. No collections.banq.qc.ca:
// its home page answers 401 (it only serves the documents BAnQ numérique opens), owner 2026-12-20: «Прибери collections».
// The learning sites (owner, 2026-12-20: «можеш додати їх усі, навіть ті, які не пропустили») open through the proxy, with
// translation, like any listed site; TV5MONDE and the Portail linguistique du Canada refused the proxy that day, so they open directly.
const DEFAULT_LINKS = [
    { url: 'https://www.bonjourdefrance.com/', title: 'Bonjour de France' },
    { url: 'https://www.podcastfrancaisfacile.com/', title: 'Podcast français facile' },
    { url: 'https://www.lepointdufle.net/', title: 'Le Point du FLE' },
    { url: 'https://ccdmd.qc.ca/ressources/?_langues=fr&_disciplines=602-francais-langue-seconde', title: 'CCDMD — français langue seconde' },
    { url: 'https://vitrinelinguistique.oqlf.gouv.qc.ca/', title: 'Vitrine linguistique (OQLF)' },
    { url: 'https://lingua.com/french/reading/', title: 'Lingua.com — lectures en français' },
    { url: 'https://ici.radio-canada.ca/ohdio', title: 'Radio-Canada OHdio' },
    { url: 'https://apprendre.tv5monde.com/fr', title: 'TV5MONDE — Apprendre le français' },
    { url: 'https://nos-langues.canada.ca/fr/index', title: 'Portail linguistique du Canada' },
    { url: 'https://breakingnewsenglish.com/', title: 'Breaking News English' },
    { url: 'https://www.newsinlevels.com/', title: 'News in Levels' },
    { url: 'https://www.bbc.co.uk/learningenglish/', title: 'BBC Learning English' },
    { url: 'https://learnenglish.britishcouncil.org/', title: 'British Council LearnEnglish' },
    { url: 'https://learningenglish.voanews.com/', title: 'VOA Learning English' },
    { url: 'https://www.elllo.org/', title: 'ELLLO' },
    { url: 'https://www.esl-lab.com/', title: 'ESL Lab' },
    { url: 'https://www.banq.qc.ca/', title: 'BAnQ' },
    { url: 'https://numerique.banq.qc.ca/', title: 'BAnQ numérique' },
];
// The defaults the reader has not saved themselves (a saved one shows once, as theirs).
const defaultLinksShown = (own = listSavedLinks()) => DEFAULT_LINKS.filter(d => !own.some(l => l.url === d.url));

function savedLinkUrl(value) {
    const v = String(value || '').trim();
    if (!/^https?:\/\/\S+$/i.test(v)) return '';
    try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; }
}
function listSavedLinks() {
    try {
        const list = JSON.parse(readStored(SAVED_LINKS_KEY) || '[]');
        // Synced from another device or edited by hand: only well-formed http(s) entries are ever shown or opened.
        return Array.isArray(list) ? list.filter(l => l && savedLinkUrl(l.url) === l.url) : [];
    } catch (e) { return []; }
}
function refreshLinkViews() {
    if (typeof renderRecentBooks === 'function' && shelfView === 'link') renderRecentBooks();
    if (typeof libraryState !== 'undefined' && libraryState.source === 'shelf' && shelfView === 'link' && typeof runShelfList === 'function') runShelfList();
}
function writeSavedLinks(list) {
    try { writeStored(SAVED_LINKS_KEY, JSON.stringify(list.slice(0, SAVED_LINKS_MAX))); } catch (e) { showToast(t('publicationStorageFull')); return false; }
    refreshLinkViews();
    return true;
}
const isLinkSaved = url => listSavedLinks().some(l => l.url === url);
// { url, title, bookKey?, bookName?, page? } — the same address again moves to the top with the newest details.
function saveLink(entry) {
    const url = savedLinkUrl(entry.url);
    if (!url) return false;
    const rest = listSavedLinks().filter(l => l.url !== url);
    const host = new URL(url).host;
    const link = { url, title: String(entry.title || '').trim().slice(0, 200) || savedLinkAutoTitle(url) || host, at: Date.now() };
    if (entry.bookKey) Object.assign(link, { bookKey: entry.bookKey, bookName: String(entry.bookName || '').slice(0, 200), page: Number(entry.page) || 0 });
    if (!writeSavedLinks([link, ...rest])) return false;
    checkLinkProxy(url, true);   // added: does its site let the proxy in? (the card changes when the answer comes)
    return true;
}
function removeSavedLink(url) { return writeSavedLinks(listSavedLinks().filter(l => l.url !== url)); }

// The book this link was found in, opened on that page (a saved book from «Мої книги»).
async function openSavedLinkPage(link) {
    if (typeof closeLibrary === 'function' && typeof libraryState !== 'undefined' && libraryState.source) closeLibrary();
    if (state.bookKey !== link.bookKey && !(await openShelfBook(link.bookKey))) return;
    if (state.bookKey === link.bookKey && state.format === 'pdf' && link.page) goToPhysicalPage(link.page, { instant: true });
}

// A readable name from the address alone (the page itself cannot be read from here: other sites send no CORS, some block
// servers): the site — its subdomain and main name, short names in capitals (RFI, BBC) — and the last meaningful part
// of the path. https://francaisfacile.rfi.fr/fr/exercices/passe-compose → «Francaisfacile RFI — Passe compose».
const LINK_TWO_PART_SUFFIXES = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.ua', 'org.ua', 'in.ua', 'gov.ua', 'kiev.ua', 'com.au',
    'co.jp', 'com.br', 'gouv.fr', 'co.kr', 'co.nz', 'com.mx', 'com.ar', 'co.in', 'com.cn', 'com.tr', 'com.pl']);
const LINK_SKIP_PARTS = new Set(['www', 'm', 'index', 'home', 'html', 'htm', 'php', 'aspx', 'pdf', 'article', 'articles', 'page', 'pages', 'post', 'posts', 'amp']);
function savedLinkAutoTitle(value) {
    const url = savedLinkUrl(value);
    if (!url) return '';
    const u = new URL(url);
    const labels = u.hostname.replace(/^www\./, '').split('.');
    const cut = labels.length > 2 && LINK_TWO_PART_SUFFIXES.has(labels.slice(-2).join('.')) ? 2 : 1;
    const names = labels.slice(0, -cut).filter(l => !LINK_SKIP_PARTS.has(l));
    const word = w => w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1);
    const site = names.length > 1 ? [...names.slice(0, -1), names.at(-1)].map(word).join(' ') : names.map(word).join(' ') || u.hostname;
    let part = '';
    for (const seg of u.pathname.split('/').reverse()) {
        let s = ''; try { s = decodeURIComponent(seg); } catch (e) { s = seg; }
        s = s.replace(/\.[a-z0-9]{2,5}$/i, '');
        if (s.length <= 2 || /^\d+$/.test(s) || /^[0-9a-f-]{16,}$/i.test(s) || LINK_SKIP_PARTS.has(s.toLowerCase())) continue;
        part = s.replace(/[-_+]+/g, ' ').trim();
        break;
    }
    return (part ? `${site} — ${part[0].toUpperCase()}${part.slice(1)}` : site).slice(0, 120);
}

// The site's logo: its favicon from Google's favicon service (it knows sites that refuse servers, like RFI), shown over a
// coloured tile with the site's first letter. No logo, offline, or only the tiny default globe (< 32 px) → the tile stays.
const LINK_LOGO_URL = host => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
// Sites whose logo has loaded on this page: a redrawn card shows it at once (the browser has it), not the letter first.
const linkLogosShown = new Set();
function savedLinkLogo(url, title) {
    const box = document.createElement('span'); box.className = 'link-logo'; box.setAttribute('aria-hidden', 'true');
    let host = ''; try { host = new URL(url).hostname; } catch (e) {}
    let h = 0; for (const ch of host) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    box.style.setProperty('--logo-hue', h % 360);
    const letter = document.createElement('b'); letter.textContent = (String(title || host).trim()[0] || '•').toUpperCase();
    box.append(letter);
    if (host) {
        const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
        const noLogo = () => { linkLogosShown.delete(host); box.classList.remove('has-img'); img.remove(); };
        img.addEventListener('load', () => { if (img.naturalWidth >= 32) { linkLogosShown.add(host); box.classList.add('has-img'); } else noLogo(); });
        img.addEventListener('error', noLogo);
        if (linkLogosShown.has(host)) box.classList.add('has-img');
        img.src = box.dataset.logo = LINK_LOGO_URL(host);
        box.append(img);
    }
    return box;
}

// One «+ Додати» button; it opens the form in place: the address (with «Вставити» from the clipboard), the name filled in
// from the address until the reader types their own, and a live preview of the card.
function savedLinkAdder() {
    const box = document.createElement('div'); box.className = 'links-adder';
    const open = document.createElement('button'); open.type = 'button'; open.className = 'btn-primary links-add-btn'; open.textContent = t('linksAdd');
    const form = document.createElement('form'); form.className = 'links-form'; form.hidden = true; form.noValidate = true;
    const head = document.createElement('h4'); head.textContent = t('linksNewTitle');
    const urlLabel = document.createElement('label'); urlLabel.textContent = t('linksUrlLabel');
    const urlRow = document.createElement('div'); urlRow.className = 'links-row';
    const url = document.createElement('input'); url.type = 'url'; url.inputMode = 'url'; url.className = 'links-url'; url.autocomplete = 'off';
    url.placeholder = 'https://…'; url.setAttribute('aria-label', t('linksUrlLabel'));
    const paste = document.createElement('button'); paste.type = 'button'; paste.className = 'links-paste'; paste.textContent = '📋 ' + t('linksPaste');
    urlRow.append(url, paste); urlLabel.append(urlRow);
    const nameLabel = document.createElement('label'); nameLabel.textContent = t('linksNameLabel');
    const name = document.createElement('input'); name.type = 'text'; name.className = 'links-name'; name.maxLength = 200;
    name.setAttribute('aria-label', t('linksNameLabel'));
    nameLabel.append(name);
    const preview = document.createElement('div'); preview.className = 'links-preview';
    const buttons = document.createElement('div'); buttons.className = 'links-buttons';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'links-cancel'; cancel.textContent = t('linksCancel');
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'btn-primary links-save'; save.textContent = t('linksSave');
    buttons.append(cancel, save);
    form.append(head, urlLabel, nameLabel, preview, buttons);
    box.append(open, form);

    let named = false;   // the reader typed a name: the address no longer overwrites it
    const refresh = () => {
        const link = savedLinkUrl(url.value);
        if (!named) name.value = link ? savedLinkAutoTitle(link) : '';
        preview.replaceChildren(...(link ? [savedLinkCard({ url: link, title: name.value.trim() || savedLinkAutoTitle(link) }, true)] : []));
        save.disabled = !link;
    };
    url.addEventListener('input', refresh);
    name.addEventListener('input', () => { named = name.value.trim() !== ''; refresh(); });
    paste.hidden = !navigator.clipboard?.readText;
    paste.addEventListener('click', async () => {
        try { const text = (await navigator.clipboard.readText()).trim(); if (text) { url.value = text; refresh(); } } catch (e) { url.focus(); }
    });
    open.addEventListener('click', () => { open.hidden = true; form.hidden = false; named = false; url.value = ''; refresh(); url.focus(); });
    cancel.addEventListener('click', () => { form.hidden = true; open.hidden = false; });
    form.addEventListener('submit', e => {
        e.preventDefault();
        if (!savedLinkUrl(url.value)) { showToast(t('linksBadUrl')); url.focus(); return; }
        if (saveLink({ url: url.value, title: name.value })) showToast(t('linksSaved'));   // the list redraws: the form closes
    });
    return box;
}

// «🌐 Як перекласти на цьому сайті» (owner, 2026-12-20: on a site that opens directly, an easy way to the translation panel,
// «не забувай про всі мови в меню»): the «Переклад» bookmark (proxy-assets/bookmarklet.js, the same line as
// extensions/mauril/README.md), to copy and save once, and how to call it on the site. No page can put the panel on another
// site by itself, so the bookmark is the way. Every text is in the menu language, the bookmark's name too.
const TRANSLATE_BOOKMARK = "javascript:(function(){var s=document.createElement('script');s.src='https://ai-ebook-reader.pages.dev/proxy-assets/bookmarklet.js?t='+Date.now();s.onerror=function(){alert('Переклад: цей сайт не дозволяє панель перекладу.')};document.documentElement.appendChild(s)})()";
function translateHowDialog(link) {
    let d = document.getElementById('translate-how-dialog');
    if (!d) {
        d = document.createElement('dialog'); d.id = 'translate-how-dialog'; d.setAttribute('aria-labelledby', 'th-title');
        d.innerHTML = '<div class="th-head"><h3 id="th-title" class="th-title"></h3><button type="button" class="close-panel-btn th-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div>'
            + '<div class="th-body"><p class="th-intro"></p><h4 class="th-once"></h4><ol class="th-once-steps"></ol><textarea class="th-code" readonly rows="3"></textarea>'
            + '<button type="button" class="btn-primary th-copy"></button><h4 class="th-each"></h4><ol class="th-each-steps"></ol><a class="btn-primary th-open" target="_blank" rel="noopener noreferrer"></a></div>';
        document.body.appendChild(d);
        d.querySelector('.th-close').addEventListener('click', () => d.close());
        d.addEventListener('click', e => { if (e.target === d) d.close(); });
        const code = d.querySelector('.th-code');
        code.addEventListener('focus', () => code.select());
        d.querySelector('.th-copy').addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(TRANSLATE_BOOKMARK); showToast(t('linksHowCopied')); }
            catch (e) { code.focus(); code.select(); try { if (document.execCommand('copy')) showToast(t('linksHowCopied')); } catch (err) {} }
        });
    }
    const name = `«${t('linksBmName')}»`;
    const steps = (ol, key) => ol.replaceChildren(...t(key).split('\n').map(line => { const li = document.createElement('li'); li.textContent = line.replaceAll('{name}', name); return li; }));
    d.dir = state.uiLang === 'ar' ? 'rtl' : 'ltr';
    d.querySelector('.th-title').textContent = t('linksHowTo');
    d.querySelector('.th-close').setAttribute('aria-label', t('tClose'));
    d.querySelector('.th-intro').textContent = t('linksHowIntro');
    d.querySelector('.th-once').textContent = t('linksHowOnce');
    steps(d.querySelector('.th-once-steps'), 'linksHowOnceSteps');
    d.querySelector('.th-code').value = TRANSLATE_BOOKMARK;
    d.querySelector('.th-copy').textContent = t('linksHowCopy');
    d.querySelector('.th-each').textContent = t('linksHowEach');
    steps(d.querySelector('.th-each-steps'), 'linksHowEachSteps');
    const open = d.querySelector('.th-open');
    open.textContent = `${t('linksOpen')} ${link.title}`; open.href = link.url;
    open.onclick = () => { if (typeof rememberReadingSpot === 'function') rememberReadingSpot(); rememberLinksReturn(); d.close(); };
    if (!d.open) d.showModal();
    return d;
}

// Back from a link (owner, 2026-12-20: «я повинен перейти на ... той розділ меню із посиланнями, звідки я заходив»). Before a
// link is followed, the place it was opened from is kept in this tab's sessionStorage: the start screen or the library
// window, both on «Посилання». If the app comes back reloaded (a page opened in its own window, or Android unloaded it in
// the background), «Посилання» opens there again; over the book that was open, which js/book-shelf.js reopens first. The
// proxy's «← Посилання» on a tab of its own comes to <app>/#links, which is the start screen's «Посилання».
const LINKS_RETURN_KEY = 'reader_links_return', LINKS_RETURN_MAX_AGE_MS = 24 * 60 * 60 * 1000;
function rememberLinksReturn() {
    const inLibrary = !!document.getElementById('library-modal')?.classList.contains('open');
    try { sessionStorage.setItem(LINKS_RETURN_KEY, JSON.stringify({ where: inLibrary ? 'library' : 'home', at: Date.now() })); } catch (e) {}
}
function takeLinksReturn() {
    let spot = null;
    try {
        const raw = sessionStorage.getItem(LINKS_RETURN_KEY);
        sessionStorage.removeItem(LINKS_RETURN_KEY);
        const v = raw && JSON.parse(raw);
        if (v && (v.where === 'home' || v.where === 'library') && Date.now() - v.at < LINKS_RETURN_MAX_AGE_MS) spot = v.where;
    } catch (e) {}
    if (location.hash === '#links') {
        try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
        spot = spot || 'home';
    }
    return spot;
}
async function openLinksReturn(spot) {
    if (!spot) return;
    shelfView = 'link'; shelfFolder = null;
    renderRecentBooks();
    if (spot !== 'library' || typeof openLibrary !== 'function') return;
    try { await readingReturnOpening; } catch (e) {}   // the book first: opening it would cover the library window
    openLibrary('shelf');
}
// Back without a reload (still in memory, or from the back-forward cache): everything is where it was, the mark is old.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') try { sessionStorage.removeItem(LINKS_RETURN_KEY); } catch (e) {} });
window.addEventListener('pageshow', e => { if (e.persisted) try { sessionStorage.removeItem(LINKS_RETURN_KEY); } catch (err) {} });
if (document.readyState === 'complete') openLinksReturn(takeLinksReturn());
else window.addEventListener('load', () => openLinksReturn(takeLinksReturn()));

// A card: the whole left part (logo, name, site) is the link; 📖 and 🗑 are small icons on the right; 🌐 on a site that opens
// directly (no translation by the proxy there) explains the «Переклад» bookmark.
function savedLinkCard(link, preview = false, builtIn = false) {
    const card = document.createElement('div'); card.className = builtIn ? 'saved-link saved-link-default' : 'saved-link';
    const main = document.createElement(preview ? 'div' : 'a'); main.className = 'saved-link-main';
    if (!preview) {
        // A site the proxy translates opens in the app's own window (owner, 2026-12-20: closing the page threw them out of the
        // app; it must lead back to «Посилання»): Back, the window's ✕ or «← Посилання» on the page (proxy-assets/translate.js)
        // return here. A site that opens directly keeps a tab of its own: the «Переклад» bookmark needs the browser's address
        // bar, and a library page opened in the app's window closed at once with «недійсний …» (owner, 2026-12-09).
        const proxied = readingProxyOpenUrl(link.url);
        main.href = proxied || link.url; main.rel = 'noopener noreferrer';
        if (!proxied) main.target = '_blank';
        main.addEventListener('click', () => { if (typeof rememberReadingSpot === 'function') rememberReadingSpot(); rememberLinksReturn(); if (!builtIn) checkLinkProxy(link.url); });
    }
    const text = document.createElement('span'); text.className = 'saved-link-text';
    const name = document.createElement('b'); name.className = 'saved-link-title'; name.textContent = link.title;
    const sub = document.createElement('small'); sub.className = 'saved-link-host';
    let host = ''; try { host = new URL(link.url).hostname.replace(/^www\./, ''); } catch (e) {}
    // «відкривається напряму»: a site the proxy could have opened, but which refused it (a bot check, «access denied»).
    let refused = false;
    try { const u = new URL(link.url), v = proxyVerdictFor(u.hostname); refused = !!v && v.ok === false && (v.served === true || READING_PROXY_HOSTS.includes(u.host)); } catch (e) {}
    sub.textContent = host + (readingProxyUrl(link.url) ? ` · 🌐 ${t('linksTranslated')}` : refused ? ` · ↗ ${t('linksDirect')}` : '') + (link.page ? ` · 📖 ${t('page')} ${link.page}` : '');
    text.append(name, sub);
    const go = document.createElement('span'); go.className = 'saved-link-go'; go.setAttribute('aria-hidden', 'true'); go.textContent = '↗';
    main.append(savedLinkLogo(link.url, link.title), text, go);
    if (!preview) main.setAttribute('aria-label', `${t('linksOpen')} ${link.title}`);
    card.append(main);
    if (!preview && !readingProxyUrl(link.url)) {
        const how = document.createElement('button'); how.type = 'button'; how.className = 'saved-link-icon-btn saved-link-howto'; how.textContent = '🌐';
        how.title = t('linksHowTo'); how.setAttribute('aria-label', t('linksHowTo'));
        how.addEventListener('click', () => translateHowDialog(link));
        card.append(how);
    }
    if (preview || builtIn) return card;
    if (link.bookKey) {
        const page = document.createElement('button'); page.type = 'button'; page.className = 'saved-link-icon-btn saved-link-page'; page.textContent = '📖';
        page.title = `${t('linksToBook')}: ${shelfTitle(link.bookName || '')}${link.page ? ', ' + t('page') + ' ' + link.page : ''}`; page.setAttribute('aria-label', page.title);
        page.addEventListener('click', () => openSavedLinkPage(link));
        card.append(page);
    }
    const del = document.createElement('button'); del.type = 'button'; del.className = 'saved-link-icon-btn saved-link-remove'; del.textContent = '🗑';
    del.title = t('linksRemove'); del.setAttribute('aria-label', t('linksRemove'));
    del.addEventListener('click', () => removeSavedLink(link.url));
    card.append(del);
    return card;
}
// The «Посилання» tab of the shelf (js/book-shelf.js registerShelfTab): on the start screen and in the library window.
function renderSavedLinks(list, note) {
    const links = listSavedLinks();
    if (note) note.textContent = links.length ? '' : t('linksEmpty');
    list.replaceChildren(...links.map(link => savedLinkCard(link)),   // not map(savedLinkCard): the index would be «preview»
        ...defaultLinksShown(links).map(link => savedLinkCard(link, false, true)));
    for (const link of [...links.slice(0, 30), ...defaultLinksShown(links)]) checkLinkProxy(link.url);   // only those not asked about for a day go to the server (BAnQ never)
}
registerShelfTab({
    kind: 'link', label: 'shelfLinks',
    count: () => { const own = listSavedLinks(); return own.length + defaultLinksShown(own).length; },
    renderHome(host) {
        const note = document.createElement('p'); note.className = 'recent-empty';
        const list = document.createElement('div'); list.className = 'saved-links-list';
        host.append(savedLinkAdder(), note, list);
        renderSavedLinks(list, note);
    },
    renderLibrary(status, list, tabs) {
        const note = document.createElement('p'); note.className = 'shelf-note';
        status.replaceChildren(tabs, savedLinkAdder(), note);
        renderSavedLinks(list, note);
    },
});
renderRecentBooks();   // the shelf drew the start screen before this tab registered (links but no books yet)
