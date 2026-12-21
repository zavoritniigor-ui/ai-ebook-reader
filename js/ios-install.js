// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* ios-install.js — «how to install» on an iPhone (owner, 2026-12-20: «тільки для iPhone … застосунок має розпізнавати, що
 * це iPhone. І що це браузер iPhone і підсказка, як його можна встановити»).
 *
 * Apple lets no page offer its own «Install» button (Android's beforeinstallprompt does not exist there), so Safari never
 * shows one. The app is installed by hand: «Поділитися» → «На початковий екран» → «Додати». This card says so, with the
 * Share icon as iOS draws it, in the menu language, using Apple's own names for the menu items.
 *
 * Shown only on an iPhone or iPod (not an iPad, not Android, not a computer), in its browser (Safari, or Chrome/Firefox/Edge
 * for iOS, which install the same way since iOS 16.4) and not when the app already runs from the Home Screen. An app's
 * built-in browser (Instagram, Facebook, Telegram…) cannot install: there the card says to open the page in Safari first.
 * «Зрозуміло» hides it for good on this device (not synced: another device is another question).
 */
Object.assign(I18N, {
    iosTitle: { uk: 'Встановіть застосунок на iPhone', en: 'Install the app on your iPhone', fr: "Installez l'application sur votre iPhone", ru: 'Установите приложение на iPhone', zh: '在 iPhone 上安装此应用', ko: 'iPhone에 앱 설치하기', hi: 'iPhone पर ऐप इंस्टॉल करें', ga: 'Suiteáil an aip ar do iPhone', es: 'Instala la aplicación en tu iPhone' },
    iosInApp: { uk: 'Спершу відкрийте цю сторінку в Safari: у вбудованому браузері іншого застосунку встановити не можна.', en: 'First open this page in Safari: the built-in browser of another app cannot install it.', fr: "Ouvrez d'abord cette page dans Safari : le navigateur intégré d'une autre application ne peut pas l'installer.", ru: 'Сначала откройте эту страницу в Safari: во встроенном браузере другого приложения установить нельзя.', zh: '请先在 Safari 中打开此页面：其他应用的内置浏览器无法安装。', ko: '먼저 이 페이지를 Safari에서 여세요. 다른 앱의 내장 브라우저에서는 설치할 수 없습니다.', hi: 'पहले यह पेज Safari में खोलें: किसी दूसरे ऐप के अंदर वाले ब्राउज़र से इंस्टॉल नहीं होता।', ga: 'Oscail an leathanach seo in Safari ar dtús: ní féidir é a shuiteáil i mbrabhsálaí ionsuite aipe eile.', es: 'Primero abre esta página en Safari: el navegador integrado de otra aplicación no puede instalarla.' },
    iosStep1: { uk: 'Натисніть «Поділитися» (у новому Safari — спершу «•••»).', en: 'Tap «Share» (in the new Safari, «•••» first).', fr: 'Touchez « Partager » (dans le nouveau Safari, d\'abord « ••• »).', ru: 'Нажмите «Поделиться» (в новом Safari — сначала «•••»).', zh: '点按「共享」（在新版 Safari 中先点按「•••」）。', ko: '«공유»를 누르세요 (새 Safari에서는 먼저 «•••»).', hi: '«शेयर करें» दबाएँ (नए Safari में पहले «•••»)।', ga: 'Brúigh «Share» (sa Safari nua, «•••» ar dtús).', es: 'Toca «Compartir» (en el nuevo Safari, primero «•••»).' },
    iosStep2: { uk: 'Прогорніть і виберіть «На початковий екран».', en: 'Scroll down and choose «Add to Home Screen».', fr: 'Faites défiler et choisissez « Sur l\'écran d\'accueil ».', ru: 'Прокрутите и выберите «На экран „Домой“».', zh: '向下滚动并选择「添加到主屏幕」。', ko: '아래로 스크롤해 «홈 화면에 추가»를 선택하세요.', hi: 'नीचे स्क्रॉल करें और «होम स्क्रीन में जोड़ें» चुनें।', ga: 'Scrollaigh síos agus roghnaigh «Add to Home Screen».', es: 'Desplázate y elige «Añadir a pantalla de inicio».' },
    iosStep3: { uk: 'Натисніть «Додати». Застосунок з\'явиться серед інших на екрані.', en: 'Tap «Add». The app appears on your Home Screen with the others.', fr: 'Touchez « Ajouter ». L\'application apparaît sur l\'écran d\'accueil avec les autres.', ru: 'Нажмите «Добавить». Приложение появится на экране среди других.', zh: '点按「添加」。应用会和其他应用一起出现在主屏幕上。', ko: '«추가»를 누르세요. 앱이 다른 앱들과 함께 홈 화면에 나타납니다.', hi: '«जोड़ें» दबाएँ। ऐप बाकी ऐप्स के साथ होम स्क्रीन पर आ जाएगा।', ga: 'Brúigh «Add». Beidh an aip ar an Scáileán Baile leis na cinn eile.', es: 'Toca «Añadir». La aplicación aparecerá en la pantalla de inicio con las demás.' },
    iosOk: { uk: 'Зрозуміло', en: 'Got it', fr: "J'ai compris", ru: 'Понятно', zh: '知道了', ko: '알겠어요', hi: 'समझ गया', ga: 'Tuigim', es: 'Entendido' },
});

const IOS_INSTALL_KEY = 'reader_ios_install_hint';
// iPhone / iPod only. A «desktop site» iPhone says «Macintosh» and is left alone (no way to tell it from a Mac).
function iosInstallKind(ua = navigator.userAgent, standalone = navigator.standalone === true || (typeof isStandalonePwa === 'function' && isStandalonePwa())) {
    if (!/\b(iPhone|iPod)\b/.test(ua) || standalone) return '';
    // Apps' own browsers: Instagram, Facebook, Messenger, Telegram, LINE, Snapchat, TikTok, Google app, WeChat, LinkedIn, Pinterest.
    return /Instagram|FBAN|FBAV|FB_IAB|MessengerForiOS|Telegram|\bLine\/|Snapchat|musical_ly|BytedanceWebview|\bGSA\/|MicroMessenger|LinkedInApp|Pinterest/.test(ua) ? 'inapp' : 'browser';
}
// The Share icon as iOS draws it: a square open at the top with an arrow going up out of it.
const IOS_SHARE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M8.5 10H6.5a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5h-2"/></svg>';
const IOS_DONE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const IOS_ADD_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>';

function showIosInstallHint(kind = iosInstallKind()) {
    if (!kind) return null;
    try { if (readStored(IOS_INSTALL_KEY) === '1') return null; } catch (e) {}
    let card = document.getElementById('ios-install-hint');
    if (card) return card;
    card = document.createElement('section');
    card.id = 'ios-install-hint'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'ios-install-title');
    card.innerHTML = '<h3 id="ios-install-title" data-i18n="iosTitle"></h3>'
        + (kind === 'inapp' ? '<p class="ios-install-inapp" data-i18n="iosInApp"></p>' : '')
        + `<ol><li><span class="ios-install-icon">${IOS_SHARE_ICON}</span><span data-i18n="iosStep1"></span></li>`
        + `<li><span class="ios-install-icon">${IOS_ADD_ICON}</span><span data-i18n="iosStep2"></span></li>`
        + `<li><span class="ios-install-icon">${IOS_DONE_ICON}</span><span data-i18n="iosStep3"></span></li></ol>`
        + '<button type="button" class="btn-primary ios-install-ok" data-i18n="iosOk"></button>';
    card.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    card.dir = state.uiLang === 'ar' ? 'rtl' : 'ltr';
    card.querySelector('.ios-install-ok').addEventListener('click', () => {
        try { writeStored(IOS_INSTALL_KEY, '1'); } catch (e) {}
        card.remove();
    });
    document.body.appendChild(card);
    return card;
}
window.addEventListener('load', () => { setTimeout(() => showIosInstallHint(), 1200); }, { once: true });
