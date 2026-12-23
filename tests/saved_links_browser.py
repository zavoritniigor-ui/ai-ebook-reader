# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Мої книги → Посилання» (owner, 2026-11-21: «в застосунку мати закладку зі збереженими QR-кодами сайтів або їхніх
сторінок, де знаходяться ті вправи, які мені цікаві, і на які я в будь-який момент можу перейти»).

☆ on a QR code frame (js/pdf-qr.js) keeps the code with its book and page; the shelf's third tab lists the saved links
(js/saved-links.js): «Відкрити ↗» is a plain new-tab link, «📖» reopens the book on the page with the code, 🗑 removes,
an address can be pasted by hand. Only http(s) is ever saved or shown. The list syncs as a setting (js/sync.js).

Real PDF with vector QR codes (tests/qr_pdf_fixture.py), real mouse clicks; new tabs are not opened (the click is
recorded and its default stopped).
"""
import base64, json, os, time
from browser_cdp import CDP
from qr_pdf_fixture import qr_pdf

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1280, height=900, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
try { localStorage.setItem('reader_links_owner', '1'); } catch (e) {}   // the owner's browser (the proxy and the ready list are theirs only)
window.__errors = []; addEventListener('error', e => __errors.push(e.message));
addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
window.__clicked = [];
addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[target="_blank"]');
  if (a) { __clicked.push(a.href); e.preventDefault(); } }, true);
''')


def pause(s): c.js(f'new Promise(r => setTimeout(r, {int(s * 1000)}))')


def check(name, expression, timeout=0):
    deadline = time.monotonic() + timeout
    result = c.js(expression)
    while result is not True and time.monotonic() < deadline:
        time.sleep(.15); result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({clicked: window.__clicked, errors: window.__errors, toasts: window.__toasts, book: state.bookKey, links: localStorage.getItem('reader_saved_links'), home: document.getElementById('recent-books')?.innerHTML.slice(0, 400)})"))
    print('PASS', name, flush=True)


def click_at(selector):
    r = c.js(f"(r => r && ({{x: r.left + r.width / 2, y: r.top + r.height / 2}}))(document.querySelector({json.dumps(selector)})?.getBoundingClientRect())")
    assert r, ('nothing to click', selector)
    c.call('Input.dispatchMouseEvent', type='mousePressed', x=r['x'], y=r['y'], button='left', clickCount=1)
    c.call('Input.dispatchMouseEvent', type='mouseReleased', x=r['x'], y=r['y'], button='left', clickCount=1)
    pause(.3)


c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof saveLink==='function'", timeout=30)
c.js("localStorage.clear(); sessionStorage.clear(); showUpdateBanner = () => {}; document.getElementById('sw-update-banner')?.remove(); "
     "window.__toasts = []; const st = showToast; showToast = m => { __toasts.push(m); st(m); }; 1")
b64 = base64.b64encode(qr_pdf()).decode()
c.js(f"""(() => {{ const bytes = Uint8Array.from(atob({b64!r}), c => c.charCodeAt(0));
  const dt = new DataTransfer(); dt.items.add(new File([bytes], 'qr-book.pdf', {{type: 'application/pdf', lastModified: 1700000000000}}));
  const i = document.getElementById('file-upload'); i.files = dt.files; i.dispatchEvent(new Event('change')); }})()""")
c.wait("state.format === 'pdf' && pdfContinuousReady && !!state.pdfDoc", timeout=60)
c.js("goToPhysicalPage(2, {instant: true}); 1"); c.wait("state.currentIndex === 2", timeout=10)
c.wait("!!pdfPageWrappers[2]?.querySelector('.pdf-qr-save')", timeout=20)
c.js("pdfPageWrappers[2].querySelector('.pdf-qr-save').id = 'star2'; 1")

# ---------------------------------------------------------------- ☆ on the QR code frame
check('1 a found QR code has a ☆ next to its frame, not yet saved',
      "(b => b.textContent === '☆' && b.getAttribute('aria-pressed') === 'false' && b.getAttribute('aria-label') === t('linksSaveQr'))(document.getElementById('star2'))")
click_at('#star2')
check('2 a real tap on ☆ saves the code, says so, and turns into ★', """(() => { const l = listSavedLinks();
   return l.length === 1 && l[0].url === 'https://example.com/qr-test?a=1' && l[0].bookKey === state.bookKey && l[0].bookName === 'qr-book.pdf' && l[0].page === 2
     && document.getElementById('star2').textContent === '★' && __toasts.includes(t('linksSaved')) || JSON.stringify(l); })()""")
check('2b the tap on ☆ does not open the link and is not a word tap', "__clicked.length === 0 && !document.getElementById('word-tooltip').classList.contains('visible')")
click_at('#star2')
check('2c tapped again, it is removed', "listSavedLinks().length === 0 && document.getElementById('star2').textContent === '☆' && __toasts.includes(t('linksUnsaved'))")
click_at('#star2')
check('2d and saved again', "listSavedLinks().length === 1")
check('2e the list is synced between devices like a setting', "SYNC_SETTINGS.includes('reader_saved_links')")

# ---------------------------------------------------------------- the «Посилання» tab of «Мої книги»
c.js("goToPhysicalPage(4, {instant: true}); openLibrary('shelf'); 1")
c.wait("document.getElementById('library-modal').classList.contains('open') && !!document.querySelector('#library-status .shelf-tab[data-kind=\"link\"]')", timeout=10)
check('3 «Мої книги» has a third tab «Посилання» with the count', "(b => b.textContent.startsWith(t('shelfLinks')) && b.textContent.endsWith('(' + (1 + DEFAULT_LINKS.length) + ')'))(document.querySelector('#library-status .shelf-tab[data-kind=\"link\"]'))")   # 1 saved + the default links for everyone
click_at('#library-status .shelf-tab[data-kind="link"]')
check('3b the tab lists the saved code: a logo, a bold name, its site and page', """(card => !!card && card.querySelector('.saved-link-title').textContent === 'Example — Qr test'
   && card.querySelector('.saved-link-host').textContent === 'example.com · 📖 ' + t('page') + ' 2'
   && !!card.querySelector('.link-logo') && card.querySelector('.link-logo b').textContent === 'E'
   && card.querySelector('.link-logo').dataset.logo === 'https://www.google.com/s2/favicons?domain=example.com&sz=64'
   && card.querySelector('.saved-link-page').title.includes('qr-book'))(document.querySelector('#library-list .saved-link'))""", timeout=5)
check('3c no logo (offline, unknown site): the coloured tile with the letter stays', """(box => { box.querySelector('img')?.dispatchEvent(new Event('error'));   // offline here already, or a forced failure
   return !box.querySelector('img') && box.querySelector('b').textContent === 'E' && getComputedStyle(box).backgroundColor !== 'rgba(0, 0, 0, 0)'; })(document.querySelector('#library-list .saved-link .link-logo'))""")
click_at('#library-list .saved-link .saved-link-main')
check('4 a tap on the card opens the address in a new tab, and the reading place is kept', "__clicked.length === 1 && __clicked[0] === 'https://example.com/qr-test?a=1' && !!sessionStorage.getItem('reader_return_book')")
c.js("__clicked.length = 0; 1")
check('4b the book is on page 4 before going back', "state.currentIndex === 4", timeout=5)
click_at('#library-list .saved-link .saved-link-page')
check('5 «📖» closes the shelf and goes to the page with the code', "!document.getElementById('library-modal').classList.contains('open') && state.currentIndex === 2", timeout=10)

# ---------------------------------------------------------------- one «+ Додати» button, then the form
c.js("openLibrary('shelf'); 1"); c.wait("!!document.querySelector('#library-status .links-add-btn')", timeout=10)
check('6 there is one «+ Додати» button and the form is closed', "document.querySelectorAll('#library-status .links-add-btn').length === 1 && document.querySelector('#library-status .links-form').hidden && document.querySelectorAll('#library-status input').length === 2")
click_at('#library-status .links-add-btn')
check('6a the button opens the form (and is itself no longer shown): address, name, Save / Cancel', "(f => getComputedStyle(f).display !== 'none' && document.activeElement === f.querySelector('.links-url') && f.querySelector('.links-save').disabled && getComputedStyle(document.querySelector('#library-status .links-add-btn')).display === 'none')(document.querySelector('#library-status .links-form'))")

def type_url(value):
    c.js(f"(i => {{ i.value = {json.dumps(value)}; i.dispatchEvent(new Event('input')); }})(document.querySelector('#library-status .links-url')); 1")

type_url('javascript:alert(1)')
check('6b a javascript: address cannot be saved', "document.querySelector('#library-status .links-save').disabled && document.querySelector('#library-status .links-name').value === ''")
c.js("document.querySelector('#library-status .links-form').requestSubmit(); 1")
check('6c submitted anyway, it is refused', "listSavedLinks().length === 1 && __toasts.includes(t('linksBadUrl'))")
type_url('https://francaisfacile.rfi.fr/fr/exercices/passe-compose')
check('6d the name is filled in from the address, and the preview shows the card with its logo', """(f => f.querySelector('.links-name').value === 'Francaisfacile RFI — Passe compose' && !f.querySelector('.links-save').disabled
   && f.querySelector('.links-preview .saved-link-title').textContent === 'Francaisfacile RFI — Passe compose'
   && f.querySelector('.links-preview .link-logo').dataset.logo.includes('domain=francaisfacile.rfi.fr')
   && !f.querySelector('.links-preview a'))(document.querySelector('#library-status .links-form'))""")
c.js("(i => { i.value = 'Passé composé'; i.dispatchEvent(new Event('input')); })(document.querySelector('#library-status .links-name')); 1")
type_url('https://francaisfacile.rfi.fr/fr/exercices/passe-compose-2')
check('6e a name the reader typed is kept when the address changes', "document.querySelector('#library-status .links-name').value === 'Passé composé'")
click_at('#library-status .links-save')
check('6f Save adds it on top and closes the form', """(cards => cards.length === 2 && cards[0].querySelector('.saved-link-title').textContent === 'Passé composé'
   && listSavedLinks()[0].url === 'https://francaisfacile.rfi.fr/fr/exercices/passe-compose-2' && !cards[0].querySelector('.saved-link-page')
   && document.querySelector('#library-status .links-form').hidden && __toasts.includes(t('linksSaved')))([...document.querySelectorAll('#library-list .saved-link:not(.saved-link-default)')])""", timeout=5)
check('6f2 every card, not only the first, is a link with its own 🗑 (and 📖 when it came from a book)', """[...document.querySelectorAll('#library-list .saved-link:not(.saved-link-default)')].every(card => {
   const href = card.querySelector('a.saved-link-main')?.href; const l = listSavedLinks().find(x => x.url === href || readingProxyUrl(x.url) === href);
   return !!l && !!card.querySelector('.saved-link-remove') && !!card.querySelector('.saved-link-page') === !!l.bookKey; })""")
check('6f3 an exercise site of the reading proxy opens through it, «з перекладом»; other sites open as they are', """(cards => {
   const rfi = cards.find(c => c.querySelector('.saved-link-title').textContent === 'Passé composé');
   const other = cards.find(c => /example\\.com/.test(c.querySelector('.saved-link-host').textContent));
   return rfi.querySelector('a.saved-link-main').href === 'https://web.ai-ebook-reader.uk/p/francaisfacile.rfi.fr/fr/exercices/passe-compose-2'
     && rfi.querySelector('.saved-link-host').textContent === 'francaisfacile.rfi.fr · 🌐 ' + t('linksTranslated')
     && other.querySelector('a.saved-link-main').href === 'https://example.com/qr-test?a=1' && !other.querySelector('.saved-link-host').textContent.includes('🌐'); })([...document.querySelectorAll('#library-list .saved-link')])""")
check('6f4 BAnQ opens directly, without «з перекладом», in a tab of its own: a library resource behind its sign-in (*.res.banq.qc.ca) and, since 2026-12-20, its public site too', """(() => {
   const libCard = savedLinkCard({ url: 'https://www-eni-training-com.res.banq.qc.ca/portal/client/home', title: 'ENI' });
   const lib = libCard.querySelector('a.saved-link-main');
   const pubCard = savedLinkCard({ url: 'https://www.banq.qc.ca/', title: 'BAnQ' }); const pub = pubCard.querySelector('a.saved-link-main');
   const rfi = document.querySelector('#library-list a.saved-link-main');
   return lib.href === 'https://www-eni-training-com.res.banq.qc.ca/portal/client/home' && lib.target === '_blank'
     && !libCard.querySelector('.saved-link-host').textContent.includes('🌐')
     && pub.href === 'https://www.banq.qc.ca/' && pub.target === '_blank' && !pubCard.querySelector('.saved-link-host').textContent.includes('🌐')
     && rfi.target === '_blank'; })()""")
check('6f5 on the app\'s own hosts a proxied link goes through /api/voice-pass (the owner\'s Microsoft voice there); a local copy and other sites unchanged', """(() => {
   const rfi = 'https://francaisfacile.rfi.fr/fr/exercices/passe-compose-2?a=1';
   return readingProxyOpenUrl(rfi, 'https://ai-ebook-reader.pages.dev') === 'https://ai-ebook-reader.pages.dev/api/voice-pass?to=' + encodeURIComponent('/p/francaisfacile.rfi.fr/fr/exercices/passe-compose-2?a=1')
     && readingProxyOpenUrl(rfi, 'https://ai-ebook-reader.uk').startsWith('https://ai-ebook-reader.uk/api/voice-pass?to=%2Fp%2F')
     && readingProxyOpenUrl(rfi, 'https://claude-x.ai-ebook-reader.pages.dev').startsWith('https://claude-x.ai-ebook-reader.pages.dev/api/voice-pass?to=')
     && readingProxyOpenUrl(rfi, 'http://localhost:8000') === readingProxyUrl(rfi)
     && readingProxyOpenUrl(rfi, 'https://evil-ai-ebook-reader.pages.dev') === readingProxyUrl(rfi)
     && readingProxyOpenUrl('https://example.com/x', 'https://ai-ebook-reader.pages.dev') === ''; })()""")
check('6f5b each site is checked once added (functions/api/proxy-check.js): a listed site that refuses the proxy opens directly; another site goes through the proxy only when it lets the proxy in AND this browser is the owner\'s; never BAnQ', """(() => {
   writeStored('reader_proxy_check', JSON.stringify({
     'francaisfacile.rfi.fr': { ok: false, served: true, reason: 'challenge', at: Date.now() },
     'www.frenchtoday.com': { ok: true, served: true, at: Date.now() },
     'www.tv5monde.com': { ok: true, served: false, at: Date.now() },
     'www.bonjourdefrance.com': { ok: false, served: true, reason: 'refused', at: Date.now() },
     'www.banq.qc.ca': { ok: true, served: true, at: Date.now() } }));
   const rfi = 'https://francaisfacile.rfi.fr/fr/exercices/a1/', own = 'https://www.frenchtoday.com/p/conjugaison.htm?a=1';
   const card = u => savedLinkCard({ url: u, title: 'x' });
   const res = readingProxyUrl(rfi) === '' && card(rfi).querySelector('a.saved-link-main').href === rfi
     && card(rfi).querySelector('.saved-link-host').textContent === 'francaisfacile.rfi.fr · ↗ ' + t('linksDirect')
     && readingProxyUrl(own) === 'https://web.ai-ebook-reader.uk/p/www.frenchtoday.com/p/conjugaison.htm?a=1'
     && readingProxyOpenUrl(own, 'https://ai-ebook-reader.pages.dev') === 'https://ai-ebook-reader.pages.dev/api/voice-pass?to=' + encodeURIComponent('/p/www.frenchtoday.com/p/conjugaison.htm?a=1')
     && card(own).querySelector('.saved-link-host').textContent === 'frenchtoday.com · 🌐 ' + t('linksTranslated')
     && readingProxyUrl('https://www.tv5monde.com/langue-francaise') === '' && !card('https://www.tv5monde.com/x').querySelector('.saved-link-host').textContent.includes('↗')
     && readingProxyUrl('https://www.bonjourdefrance.com/') === '' && card('https://www.bonjourdefrance.com/').querySelector('.saved-link-host').textContent.endsWith('↗ ' + t('linksDirect'))
     && readingProxyUrl('https://www.banq.qc.ca/') === '' && readingProxyUrl('http://www.frenchtoday.com/') === ''
     && readingProxyUrl('https://www.frenchtoday.com:8443/') === '';
   localStorage.removeItem('reader_proxy_check');
   return res && readingProxyUrl(rfi) !== ''; })()""")
check('6f5c a local copy (no server) never asks for a check', "(async () => { const before = performance.getEntriesByType('resource').filter(e => e.name.includes('/api/proxy-check')).length; const v = await checkLinkProxy('https://www.frenchtoday.com/', true); return v === null && performance.getEntriesByType('resource').filter(e => e.name.includes('/api/proxy-check')).length === before; })()")
check('6f5d a device whose storage refuses the answer asks each site once and redraws the list a bounded number of times (the logos blinked without end)', """(async () => {
   const realFetch = window.fetch, realWrite = writeStored, realRun = window.runShelfList;
   let asks = 0, redraws = 0;
   linkProxyServerHere = () => true;
   window.fetch = (u, o) => String(u).includes('/api/proxy-check')
     ? (asks++, Promise.resolve(new Response(JSON.stringify({ ok: true, served: true }), { headers: { 'content-type': 'application/json' } })))
     : realFetch(u, o);
   window.writeStored = (k, v) => k === 'reader_proxy_check' ? false : realWrite(k, v);
   window.runShelfList = (...a) => { redraws++; return realRun(...a); };
   localStorage.removeItem('reader_proxy_check');
   try {
     runShelfList();
     await new Promise(r => setTimeout(r, 3000));
     const hosts = new Set([...listSavedLinks(), ...defaultLinksShown()].map(l => new URL(l.url).hostname)).size;
     return asks <= hosts && redraws <= 3 || JSON.stringify({ asks, hosts, redraws });
   } finally {
     window.fetch = realFetch; window.writeStored = realWrite; window.runShelfList = realRun; linkProxyServerHere = () => onAppHost();
     for (const k of Object.keys(proxyVerdictsThisSession)) delete proxyVerdictsThisSession[k];
     proxyChecksAsked.clear(); runShelfList();
   } })()""")
check('6f5e a logo already shown on this page is shown at once when the card is drawn again, not the letter first', """(() => {
   linkLogosShown.add('logo.example'); const a = savedLinkLogo('https://logo.example/x', 'Logo').classList.contains('has-img');
   linkLogosShown.delete('logo.example'); const b = savedLinkLogo('https://logo.example/x', 'Logo').classList.contains('has-img');
   return a && !b; })()""")
check('6f6 every reader has the learning sites and BAnQ and BAnQ numérique after their own links, 🗑 only hides them, not in the saved list: the learning sites through the proxy («з перекладом»), TV5MONDE, the Portail linguistique du Canada and BAnQ directly', """(cards => {
   const own = [...document.querySelectorAll('#library-list .saved-link')].findIndex(c => c.classList.contains('saved-link-default'));
   const href = c => c.querySelector('a.saved-link-main').href, sub = c => c.querySelector('.saved-link-host').textContent;
   const direct = ['https://apprendre.tv5monde.com/fr', 'https://nos-langues.canada.ca/fr/index', 'https://www.banq.qc.ca/', 'https://numerique.banq.qc.ca/'];
   // `direct: true` (owner, 2026-12-21): a proxied site whose player fails through the proxy opens itself, «🌐 З перекладом» beside it.
   const flagged = DEFAULT_LINKS.filter(d => d.direct).map(d => d.url);
   const bad = cards.filter(c => direct.includes(href(c)) ? sub(c).includes('🌐')
     : flagged.includes(href(c)) ? !(sub(c).includes('↗ ' + t('linksDirect')) && c.querySelector('.saved-link-via')?.href.startsWith('https://web.ai-ebook-reader.uk/p/'))
     : !(href(c).startsWith('https://web.ai-ebook-reader.uk/p/') && sub(c).includes('🌐 ' + t('linksTranslated'))));
   return cards.length === DEFAULT_LINKS.length && DEFAULT_LINKS.length === 72 && bad.length === 0
     && cards.slice(-2).map(c => c.querySelector('.saved-link-title').textContent).join('|') === 'BAnQ|BAnQ numérique' && !DEFAULT_LINKS.some(d => d.url.includes('collections.banq'))
     && cards.filter(c => direct.includes(href(c))).length === 4 && flagged.length === 2
     && DEFAULT_LINKS.every(d => !d.url.startsWith('https://') || READING_PROXY_HOSTS.includes(new URL(d.url).host) || direct.includes(d.url))
     && cards.every(c => c.querySelector('a.saved-link-main').target === '_blank' && c.querySelector('.saved-link-remove')?.title === t('linksHide'))   // 🗑 hides a built-in site (owner, 2026-12-20)
     && own === listSavedLinks().length && !listSavedLinks().some(l => /banq/.test(l.url)) || JSON.stringify(bad.map(href)); })([...document.querySelectorAll('#library-list .saved-link-default')])""")
c.js("saveLink({ url: 'https://www.banq.qc.ca/', title: 'Моя BAnQ' }); 1")
check('6f7 a BAnQ address the reader saved shows once, as theirs (with 🗑)', """[...document.querySelectorAll('#library-list a.saved-link-main')].filter(a => a.href === 'https://www.banq.qc.ca/').length === 1
   && document.querySelectorAll('#library-list .saved-link-default').length === DEFAULT_LINKS.length - 1 && document.querySelector('#library-list .saved-link').querySelector('.saved-link-title').textContent === 'Моя BAnQ'""", timeout=5)
c.js("removeSavedLink('https://www.banq.qc.ca/'); 1")
check('6f8 removed, the default comes back', "document.querySelectorAll('#library-list .saved-link-default').length === DEFAULT_LINKS.length && listSavedLinks().length === 2", timeout=5)
check('6f9 a site that opens directly has 🌐 «how to translate here» (own links and defaults); a site the proxy translates has none', """(cards => {
   const by = u => cards.find(c => c.querySelector('a.saved-link-main').href === u);
   const ex = by('https://example.com/qr-test?a=1'), banq = by('https://www.banq.qc.ca/'), tv5 = by('https://apprendre.tv5monde.com/fr');
   const rfi = cards.find(c => c.querySelector('a.saved-link-main').href.startsWith('https://web.ai-ebook-reader.uk/p/francaisfacile.rfi.fr/'));
   const bonj = cards.find(c => c.querySelector('a.saved-link-main').href.startsWith('https://web.ai-ebook-reader.uk/p/www.bonjourdefrance.com/'));
   return !!ex.querySelector('.saved-link-howto') && !!banq.querySelector('.saved-link-howto') && !!tv5.querySelector('.saved-link-howto')
     && !rfi.querySelector('.saved-link-howto') && !bonj.querySelector('.saved-link-howto')
     && ex.querySelector('.saved-link-howto').getAttribute('aria-label') === t('linksHowTo'); })([...document.querySelectorAll('#library-list .saved-link')])""")
c.js("document.querySelector('#library-list .saved-link:not(.saved-link-default) .saved-link-howto').click(); 1")
check('6f10 it opens the bookmark window in the menu language: the steps with the bookmark\'s name, the bookmark line to copy, and the site', """(d => d && d.open && d.querySelector('.th-title').textContent === t('linksHowTo')
   && d.querySelectorAll('.th-once-steps li').length === 3 && d.querySelectorAll('.th-each-steps li').length === 3
   && [...d.querySelectorAll('.th-each-steps li')][1].textContent.includes('«' + t('linksBmName') + '»') && !d.textContent.includes('{name}')
   && d.querySelector('.th-code').value.startsWith('javascript:') && d.querySelector('.th-code').value.includes('/proxy-assets/bookmarklet.js')
   && d.querySelector('.th-open').href === 'https://example.com/qr-test?a=1' && d.querySelector('.th-open').target === '_blank')(document.getElementById('translate-how-dialog'))""", timeout=3)
check('6f11 in Arabic, Spanish and every menu language: its own words (right to left for Arabic)', """(() => { const was = state.uiLang, bad = [];
   for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) {
     state.uiLang = l; const d = translateHowDialog({ url: 'https://example.com/', title: 'x' });
     for (const k of ['linksHowTo','linksHowIntro','linksBmName','linksHowCopy','linksHowCopied','linksHowOnce','linksHowOnceSteps','linksHowEach','linksHowEachSteps'])
       if (!I18N[k][l] || (l !== 'en' && I18N[k][l] === I18N[k].en)) bad.push(k + ':' + l);
     if (d.querySelector('.th-intro').textContent !== I18N.linksHowIntro[l] || d.dir !== (l === 'ar' ? 'rtl' : 'ltr')) bad.push('dialog:' + l);
   }
   state.uiLang = was; document.getElementById('translate-how-dialog').close();
   return bad.length === 0 || JSON.stringify(bad); })()""")
click_at('#library-status .links-add-btn'); click_at('#library-status .links-cancel')
check('6g Cancel closes the form without saving', "getComputedStyle(document.querySelector('#library-status .links-form')).display === 'none' && getComputedStyle(document.querySelector('#library-status .links-add-btn')).display !== 'none' && listSavedLinks().length === 2")
check('6h names from addresses', """(() => { const cases = {
     'https://francaisfacile.rfi.fr/fr/': 'Francaisfacile RFI',
     'https://francaisfacile.rfi.fr/fr/transcription/articles/c55e4178-cc71-11f1-8e4a-b5165132482f/pdf': 'Francaisfacile RFI — Transcription',
     'https://www.bbc.co.uk/learning/': 'BBC — Learning',
     'https://www.tv5monde.com/': 'Tv5monde',
     'https://apprendre.tv5monde.com/fr/exercices/a1-elementaire_le-verbe-etre.html': 'Apprendre Tv5monde — A1 elementaire le verbe etre' };
   const bad = Object.entries(cases).filter(([u, want]) => savedLinkAutoTitle(u) !== want).map(([u]) => u + ' → ' + savedLinkAutoTitle(u));
   return bad.length === 0 || JSON.stringify(bad); })()""")
click_at('#library-list .saved-link .saved-link-remove')
check('7 🗑 removes a link', "listSavedLinks().length === 1 && listSavedLinks()[0].url === 'https://example.com/qr-test?a=1' && document.querySelectorAll('#library-list .saved-link:not(.saved-link-default)').length === 1", timeout=5)
CSP = next(l for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_headers')) if 'Content-Security-Policy' in l)
assert "https://www.google.com" in CSP.split('img-src')[1].split(';')[0] and "https://*.gstatic.com" in CSP.split('img-src')[1].split(';')[0], CSP
print('PASS 7b the production CSP lets the logos load (img-src only)')

# ---------------------------------------------------------------- what comes from storage (another device, hand edits)
c.js("""localStorage.setItem('reader_saved_links', JSON.stringify([{url: 'javascript:alert(1)', title: 'x'}, {url: 'intent://x#Intent;end', title: 'y'}, ...listSavedLinks()])); runShelfList(); 1""")
check('8 only http(s) entries are ever listed or linked', "listSavedLinks().length === 1 && [...document.querySelectorAll('#library-list a')].every(a => /^https?:/.test(a.href))", timeout=5)
c.js("closeLibrary(); sessionStorage.clear(); 1")   # no return mark (4 left one): the reload shows the start screen

# ---------------------------------------------------------------- the start screen
c.call('Page.reload')
c.wait("document.readyState==='complete' && !document.body.inert && typeof saveLink==='function'", timeout=30); pause(1.5)
c.js("shelfView = 'link'; renderRecentBooks(); 1")
check('9 the start screen shows the same tab with the saved links', "!!document.querySelector('#recent-books .shelf-tab[data-kind=\"link\"][aria-pressed=\"true\"]') && document.querySelectorAll('#recent-books .saved-link:not(.saved-link-default)').length === 1 && document.querySelectorAll('#recent-books .saved-link-default').length === DEFAULT_LINKS.length && !!document.querySelector('#recent-books .links-add-btn')", timeout=5)

check('10 the new labels are localized in every menu language', """(() => { const bad = [];
   for (const k of ['shelfLinks','linksEmpty','linksNewTitle','linksUrlLabel','linksNameLabel','linksPaste','linksSave','linksCancel','linksAdd','linksBadUrl','linksOpen','linksToBook','linksRemove','linksSaved','linksUnsaved','linksSaveQr','linksTranslated','linksDirect','linksHowTo','linksHowIntro','linksBmName','linksHowCopy','linksHowCopied','linksHowOnce','linksHowOnceSteps','linksHowEach','linksHowEachSteps'])
     for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es']) { const v = I18N[k] && I18N[k][l]; if (!v || v === k) bad.push(k + ':' + l); }
   return bad.length === 0 || JSON.stringify(bad); })()""")
# ---------------------------------------------------------------- groups, «who makes it», ❤ and «visited» (owner, 2026-12-20)
check('12 the links come in groups: my links, then French and English by what they are for, libraries last; each default says who makes it', """(() => {
   const hs = [...document.querySelectorAll('#recent-books .saved-links-group')].map(h => h.dataset.group);
   const want = ['own', 'fr-learn', 'fr-audio', 'fr-read', 'fr-dict', 'en-learn', 'en-audio', 'en-read', 'en-dict', 'library'];
   const tex = [...document.querySelectorAll('#recent-books .saved-link-default')].find(c => c.querySelector('a.saved-link-main').href.includes('laits.utexas.edu%2Ftex') || c.querySelector('a.saved-link-main').href.includes('laits.utexas.edu/tex'));
   const own = document.querySelector('#recent-books .saved-link:not(.saved-link-default)');
   const groupOk = DEFAULT_LINKS.every(d => LINK_GROUPS.includes(d.group) && LINK_KINDS.includes(d.kind) && d.org);
   return JSON.stringify(hs) === JSON.stringify(want) && groupOk && !!tex && tex.querySelector('.saved-link-about').textContent === 'University of Texas at Austin · ' + t('linksKindUniv')
     && !own.querySelector('.saved-link-about') || JSON.stringify({hs, groupOk, tex: tex && tex.textContent}); })()""", timeout=5)
check('12b every default site opens through the proxy except the four that refuse it', "DEFAULT_LINKS.filter(d => !READING_PROXY_HOSTS.includes(new URL(d.url).host)).map(d => new URL(d.url).host).sort().join(' ') === 'apprendre.tv5monde.com nos-langues.canada.ca numerique.banq.qc.ca www.banq.qc.ca'")
c.js("""(() => { const card = [...document.querySelectorAll('#recent-books .saved-link-default')].find(c => c.querySelector('.saved-link-title').textContent === 'BBC 6 Minute English');
   card.querySelector('.saved-link-fav').click(); return 1; })()""")
check('13 ❤ moves a site into «❤ Улюблені» at the top, its heart full; the mark is kept (and synced)', """(() => {
   const first = document.querySelector('#recent-books .saved-links-group');
   const fav = first && first.dataset.group === 'fav' ? first.nextElementSibling : null;
   return !!fav && fav.querySelector('.saved-link-title').textContent === 'BBC 6 Minute English' && fav.querySelector('.saved-link-fav').getAttribute('aria-pressed') === 'true'
     && fav.querySelector('.saved-link-fav').textContent === '❤️' && first.textContent === t('linksGroupFav') && isLinkFav('https://www.bbc.co.uk/learningenglish/english/features/6-minute-english')
     && SYNC_SETTINGS.includes('reader_link_marks')
     && [...document.querySelectorAll('#recent-books .saved-link-title')].filter(b => b.textContent === 'BBC 6 Minute English').length === 1; })()""", timeout=5)
c.js("""(() => { const card = [...document.querySelectorAll('#recent-books .saved-link-default')].find(c => c.querySelector('.saved-link-title').textContent === 'ELLLO');
   card.querySelector('a.saved-link-main').click(); return 1; })()""")
check('14 a visited site is tinted and says «✓ відвідано», without a ❤; another is not', """(() => {
   const card = t => [...document.querySelectorAll('#recent-books .saved-link')].find(c => c.querySelector('.saved-link-title').textContent === t);
   const e = card('ELLLO'), l = card('ESL Lab');
   return e.classList.contains('saved-link-seen') && !e.querySelector('.saved-link-seen-mark').hidden && e.querySelector('.saved-link-seen-mark').textContent === '✓ ' + t('linksVisited')
     && !isLinkFav('https://www.elllo.org/') && isLinkSeen('https://www.elllo.org/') && !l.classList.contains('saved-link-seen') && l.querySelector('.saved-link-seen-mark').hidden; })()""", timeout=5)
c.js("renderRecentBooks(); 1")
check('14b after a redraw the visited marks stay (ELLLO and the link opened in 6), and only those', "[...document.querySelectorAll('#recent-books .saved-link.saved-link-seen')].map(c => c.querySelector('.saved-link-title').textContent).sort().join('|') === 'ELLLO|Example — Qr test'", timeout=5)
c.js("""(() => { const card = document.querySelector('#recent-books .saved-links-group[data-group="fav"]').nextElementSibling; card.querySelector('.saved-link-fav').click(); return 1; })()""")
check('14c ❤ again takes it back to its own group', "!document.querySelector('#recent-books .saved-links-group[data-group=\"fav\"]') && !isLinkFav('https://www.bbc.co.uk/learningenglish/english/features/6-minute-english')", timeout=5)

# ---------------------------------------------------------------- «🔗+» on a proxied page: ?addlink= opens the form filled in
check('15 ?addlink= is taken once and only as an http(s) address; the address bar is cleaned', """(() => {
   const a = takeLinkAddRequest('?addlink=' + encodeURIComponent('https://www.wordreference.com/enfr/word') + '&title=' + encodeURIComponent('  WordReference   word '));
   const b = takeLinkAddRequest('?addlink=' + encodeURIComponent('javascript:alert(1)'));
   const c = takeLinkAddRequest('?x=1');
   return a && a.url === 'https://www.wordreference.com/enfr/word' && a.title === 'WordReference word' && b === null && c === null && !location.search.includes('addlink'); })()""")
c.js("window.__toasts = []; const st2 = showToast; showToast = m => { __toasts.push(m); st2(m); }; 1")
c.js("history.replaceState(null, '', location.pathname + '?addlink=' + encodeURIComponent('https://www.wordreference.com/enfr/word') + '&title=WR'); openLinkAddRequest(); 1")
check('16 the app opens «Посилання» with the form filled in; nothing is saved until «Зберегти»', """(() => {
   const f = document.querySelector('#library-status .links-form');
   return !!f && !f.hidden && f.querySelector('.links-url').value === 'https://www.wordreference.com/enfr/word' && f.querySelector('.links-name').value === 'WR'
     && !listSavedLinks().some(l => l.url.includes('wordreference')) && __toasts.includes(t('linksFromSite')); })()""", timeout=8)
c.js("document.querySelector('#library-status .links-save').click(); 1")
check('16b «Зберегти» keeps it', "listSavedLinks().some(l => l.url === 'https://www.wordreference.com/enfr/word' && l.title === 'WR')", timeout=5)
c.js("closeLibrary(); 1")

check('17 the new labels are localized in every menu language', """(() => { const bad = [];
   const keys = ['linksFav','linksUnfav','linksVisited','linksFromSite','linksGroupFav','linksGroupOwn','linksGroupLibrary', ...LINK_GROUPS.filter(g => g !== 'library').map(g => 'linksGroup' + g.split('-').map(p => p[0].toUpperCase() + p.slice(1)).join('')),
     ...LINK_KINDS.map(k => 'linksKind' + k[0].toUpperCase() + k.slice(1))];
   for (const k of keys) for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es']) { const v = I18N[k] && I18N[k][l]; if (!v || v === k) bad.push(k + ':' + l); }
   for (const k of keys) if (!I18N_AR[k]) bad.push(k + ':ar');
   return bad.length === 0 || JSON.stringify(bad); })()""")
check('11 no page errors', "__errors.length === 0 || JSON.stringify(__errors)")

# ---- 18. ✕ over a site came back to the app (owner, 2026-12-20: «нажимаю хрестик … викидає взагалі з застосунку»): a card's
# href is the proxy's address (outside the installed app), and a tap on the app's own host fetches the voice pass (json=1)
# and opens the proxy's host in a tab of its own — never /api/voice-pass, the app's own address, which the installed app opened
# in its own window.
check('18 a proxied card links straight to the proxy\'s host, not to /api/voice-pass', """(() => {
   const a = [...document.querySelectorAll('a.saved-link-main')].find(x => x.href.includes('/p/'));
   return !!a && a.href.startsWith(READING_PROXY_ORIGIN + '/p/') && !a.href.includes('voice-pass') || (a && a.href); })()""")
check('18b on the app\'s host a tap fetches the pass and opens the proxy\'s address outside the app', """(async () => {
   const keepOpen = window.open, keepFetch = window.fetch, keepPass = readingProxyOpenUrl;
   const opened = [], asked = [];
   const url = 'https://francaisfacile.rfi.fr/fr/exercices/a1/';
   window.open = (to) => { opened.push(to); return null; };
   window.fetch = async (u) => { asked.push(String(u)); return new Response(JSON.stringify({ to: READING_PROXY_ORIGIN + '/api/voice-pass?p=abc&to=%2Fp%2Ffrancaisfacile.rfi.fr%2Ffr%2Fexercices%2Fa1%2F' })); };
   readingProxyOpenUrl = (u) => 'https://ai-ebook-reader.uk/api/voice-pass?to=' + encodeURIComponent(readingProxyUrl(u).slice(READING_PROXY_ORIGIN.length));
   const e = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
   try { openReadingProxyLink(e, url); await new Promise(r => setTimeout(r, 300)); }
   finally { window.open = keepOpen; window.fetch = keepFetch; readingProxyOpenUrl = keepPass; }
   return e.defaultPrevented && asked.length === 1 && asked[0].endsWith('&json=1') && opened.length === 1 && opened[0].startsWith(READING_PROXY_ORIGIN + '/api/voice-pass?p=abc') || JSON.stringify({ asked, opened }); })()""")
check('18c ... and when the pass does not come, the plain proxy address opens (still outside the app)', """(async () => {
   const keepOpen = window.open, keepFetch = window.fetch, keepPass = readingProxyOpenUrl;
   const opened = [];
   window.open = (to) => { opened.push(to); return null; };
   window.fetch = async () => { throw new Error('offline'); };
   readingProxyOpenUrl = (u) => 'https://ai-ebook-reader.uk/api/voice-pass?to=x';
   const e = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
   try { openReadingProxyLink(e, 'https://francaisfacile.rfi.fr/fr/'); await new Promise(r => setTimeout(r, 300)); }
   finally { window.open = keepOpen; window.fetch = keepFetch; readingProxyOpenUrl = keepPass; }
   return opened.length === 1 && opened[0] === READING_PROXY_ORIGIN + '/p/francaisfacile.rfi.fr/fr/' || JSON.stringify(opened); })()""")

# ---- 19. the start screen scrolls (owner, 2026-12-20: «Посилання» with ~70 sites «скролення працює раз через раз … зависає»):
# #reader-container clipped it at a book page's height, and a swipe there was taken for a page turn.
c.call('Emulation.setDeviceMetricsOverride', width=800, height=1100, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
c.call('Page.navigate', url=URL)
c.wait("document.readyState === 'complete' && !!document.getElementById('home-screen') && typeof renderRecentBooks === 'function'", timeout=30)
c.js("shelfView = 'link'; renderRecentBooks(); 1"); time.sleep(1.5)
check('19 the links on the start screen are taller than the screen and the start screen can scroll',
      "(() => { const box = els.container; return document.querySelectorAll('.saved-link').length > 30 && box.scrollHeight > box.clientHeight + 1000 && getComputedStyle(box).overflowY === 'auto' || [box.scrollHeight, box.clientHeight, getComputedStyle(box).overflowY].join(); })()")
def swipe(y0, y1):
    c.call('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': 400, 'y': y0}]); time.sleep(0.03)
    for k in range(1, 9):
        c.call('Input.dispatchTouchEvent', type='touchMove', touchPoints=[{'x': 400, 'y': y0 + (y1 - y0) * k / 8}]); time.sleep(0.03)
    c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[]); time.sleep(0.6)
tops = []
for _ in range(3):
    swipe(800, 350); tops.append(c.js("els.container.scrollTop"))
assert tops[0] > 200 and tops[1] > tops[0] and tops[2] > tops[1], ('19b every swipe scrolls the start screen further', tops)
print('PASS 19b every swipe scrolls the start screen further:', tops, flush=True)
c.call('Input.dispatchMouseEvent', type='mouseWheel', x=400, y=600, deltaX=0, deltaY=500); time.sleep(0.6)
check('19c the wheel scrolls it too; the start screen is never moved aside as a book page',
      f"els.container.scrollTop > {tops[-1]} && getComputedStyle(els.pages).transform === 'none' && !!document.elementFromPoint(400, 500).closest('.saved-link, #recent-books, #home-screen') || [els.container.scrollTop, getComputedStyle(els.pages).transform].join()")

# ---- 20. a built-in site can be removed and brought back; «Без перекладу» opens the site itself (owner, 2026-12-20).
c.call('Emulation.setDeviceMetricsOverride', width=1280, height=900, deviceScaleFactor=1, mobile=False)
c.call('Emulation.setTouchEmulationEnabled', enabled=False)
c.call('Page.navigate', url=URL)
c.wait("document.readyState === 'complete' && typeof renderRecentBooks === 'function'", timeout=30)
c.js("localStorage.removeItem('reader_link_marks'); shelfView = 'link'; renderRecentBooks(); 1"); time.sleep(1)
FIRST = "DEFAULT_LINKS[0]"
check('20 a built-in site has 🗑 «Прибрати зі списку» and a «Без перекладу» link to the site itself (not the proxy)', f"""(() => {{
   const card = [...document.querySelectorAll('.saved-link-default')].find(c => c.querySelector('.saved-link-title').textContent === {FIRST}.title);
   const plain = card && card.querySelector('.saved-link-plain'), del = card && card.querySelector('.saved-link-remove');
   return !!del && del.title === t('linksHide') && !!plain && plain.href === {FIRST}.url && plain.target === '_blank' && plain.textContent === t('linksPlain') || (card && card.innerHTML.slice(0, 300)); }})()""")
c.js(f"""[...document.querySelectorAll('.saved-link-default')].find(c => c.querySelector('.saved-link-title').textContent === {FIRST}.title).querySelector('.saved-link-remove').click(); 1""")
check('20b 🗑 removes it from the list; «Повернути прибрані сайти (1)» appears', f"""![...document.querySelectorAll('.saved-link-title')].some(b => b.textContent === {FIRST}.title)
   && document.querySelector('.saved-links-restore')?.textContent === t('linksRestore').replace('{{n}}', 1)""", timeout=3)
c.js("document.querySelector('.saved-links-restore').click(); 1")
check('20c ... which brings it back', f"[...document.querySelectorAll('.saved-link-title')].some(b => b.textContent === {FIRST}.title) && !document.querySelector('.saved-links-restore')", timeout=3)

# ---- 20d. a `direct` site (owner, 2026-12-21: Radio-Canada OHdio was a black screen through the proxy): the card opens the
# site itself, says «відкривається напряму», and keeps «🌐 З перекладом» through the proxy beside it.
check('20d a direct built-in site opens itself; «🌐 З перекладом» goes through the proxy', """(() => {
   const link = DEFAULT_LINKS.find(l => l.url === 'https://ici.radio-canada.ca/ohdio');
   if (!link || link.direct !== true) return 'no direct flag';
   const card = [...document.querySelectorAll('.saved-link-default')].find(c => c.querySelector('.saved-link-title').textContent === link.title);
   if (!card) return 'no card';
   const main = card.querySelector('.saved-link-main'), via = card.querySelector('.saved-link-via'), sub = card.querySelector('.saved-link-host').textContent;
   return main.href === link.url && !!via && via.href === readingProxyUrl(link.url) && via.href.includes('/p/ici.radio-canada.ca/')
      && via.textContent === '🌐 ' + t('sharedPageGo') && sub.includes(t('linksDirect')) && !sub.includes(t('linksTranslated'))
      && !card.querySelector('.saved-link-plain:not(.saved-link-via)') && !!card.querySelector('.saved-link-howto') || card.innerHTML.slice(0, 400); })()""")
check('20e an ordinary built-in site still opens through the proxy', f"""(() => {{
   const card = [...document.querySelectorAll('.saved-link-default')].find(c => c.querySelector('.saved-link-title').textContent === {FIRST}.title);
   return !!card && card.querySelector('.saved-link-main').href === readingProxyUrl({FIRST}.url) && !card.querySelector('.saved-link-via') || (card && card.innerHTML.slice(0, 300)); }})()""")

# ---- 21. a full localStorage (owner's tablet, 2026-12-20: «Браузер не зміг зберегти налаштування або позначки», and a
# link from «🔗+» was not saved): old books' word statistics make room, the link is kept, no warning.
filled = c.js("""(() => { window.__alerts = []; window.alert = m => __alerts.push(m);
  const chunk = 'x'.repeat(400000); let n = 0;
  try { for (; n < 60; n++) localStorage.setItem('reader_learning_stats_v1:old-book-' + n, JSON.stringify({ version: 1, savedAt: 1000 + n, scopes: {}, pad: chunk })); } catch (e) {}
  // to the last byte: smaller and smaller pieces of filler that no freer knows
  for (const size of [40000, 4000, 400, 40, 4]) for (let i = 0; i < 200; i++) { try { localStorage.setItem('test_filler_' + size + '_' + i, 'y'.repeat(size)); } catch (e) { break; } }
  return n; })()""")
assert filled >= 3, ('the test could not fill localStorage', filled)
check('21 with localStorage full, a new link is saved: room is made, no warning', """(() => {
   const ok = saveLink({ url: 'https://example.org/full-storage', title: 'Full' });
   return ok && listSavedLinks().some(l => l.url === 'https://example.org/full-storage') && __alerts.length === 0 || JSON.stringify({ ok, alerts: __alerts }); })()""")
check('21a a bigger write (a book\'s place, settings) that the small caches cannot make room for: the oldest book\'s word statistics go, no warning', """(() => {
   const ok = writeStored('reader_test_big_write', 'z'.repeat(300000));
   return ok && __alerts.length === 0 && localStorage.getItem('reader_learning_stats_v1:old-book-0') === null || JSON.stringify({ ok, alerts: __alerts }); })()""")
check('21b the newest statistics are kept as long as there is room, and «Пам\'ять на пристрої» counts localStorage', f"""(() => {{
   const kept = localStorage.getItem('reader_learning_stats_v1:old-book-{filled - 1}') !== null; const ls = localStorageSizes();
   return kept && ls.total > 1000000 && ls.top[0][0] === 'reader_learning_stats_v1' || JSON.stringify({{ kept, ls }}); }})()""")
c.js("for (const k of Object.keys(localStorage)) if (k.startsWith('reader_learning_stats_v1:old-book-') || k.startsWith('test_filler_') || k === 'reader_test_big_write') localStorage.removeItem(k); 1")
check('21c the new labels exist in every menu language', """['linksHide','linksRestore','linksPlain','linksPlainTitle'].every(k => ['uk','en','fr','ru','zh','ko','hi','ga','es'].every(l => I18N[k] && I18N[k][l]) && I18N_AR[k]) && ['uk','en','fr','ru','zh','ko','hi','ga','es','ar'].every(l => I18N.stLocal[l])""")

# ---- 22. everyone but the owner (owner, 2026-12-22: «прибрати проксі … для усіх людей крім мене. Список сайтів залишити лише
# для мене … залишити підказку»): only the links they add by hand, opened directly, each with 🌐 «how to translate here».
c.js("localStorage.clear(); 1")
c.call('Page.navigate', url=URL)
c.wait("document.readyState === 'complete' && !document.body.inert && typeof setLinksOwner === 'function'", timeout=30)
c.js("setLinksOwner(false); openLibrary('shelf'); 1")
c.wait("!!document.querySelector('#library-status .shelf-tab[data-kind=\"link\"]')", timeout=10)
click_at('#library-status .shelf-tab[data-kind="link"]')
check('22 a visitor: no ready sites, no «bring back», the «+ Add» button and the empty note', """document.querySelectorAll('#library-list .saved-link, #library-list .saved-links-restore').length === 0
   && !!document.querySelector('#library-status .links-add-btn') && document.querySelector('#library-status .shelf-note').textContent === t('linksEmpty')""", timeout=5)
click_at('#library-status .links-add-btn')
type_url('francaisfacile.rfi.fr/fr/')
check('22b an address without https:// cannot be saved', "document.querySelector('#library-status .links-save').disabled")
type_url('https://francaisfacile.rfi.fr/fr/exercices/a1/')
click_at('#library-status .links-save')
check('22c a site of the proxy list, added by hand, opens directly: no proxy, no «with translation», 🌐 how-to beside it', """(() => { const cards = [...document.querySelectorAll('#library-list .saved-link')];
   const card = cards[0]; return cards.length === 1 && card.querySelector('a.saved-link-main').href === 'https://francaisfacile.rfi.fr/fr/exercices/a1/'
     && card.querySelector('.saved-link-host').textContent === 'francaisfacile.rfi.fr' && !card.querySelector('.saved-link-plain, .saved-link-via')
     && !card.innerHTML.includes('/p/') && !!card.querySelector('.saved-link-howto') || cards.map(x => x.outerHTML).join().slice(0, 600); })()""", timeout=5)
click_at('#library-list .saved-link-howto')
check('22d 🌐 opens the steps with the bookmark to copy', "(d => !!d && d.open && d.querySelector('.th-code').value.startsWith('javascript:') && d.querySelectorAll('.th-once-steps li').length === 3)(document.getElementById('translate-how-dialog'))", timeout=3)
c.js("document.getElementById('translate-how-dialog').close(); 1")
check('22e a visitor\'s app never asks for a site check, and a shared address is not offered through the proxy', """(async () => {
   const keep = window.fetch, asked = []; linkProxyServerHere = () => true; window.fetch = async u => { asked.push(String(u)); return new Response('{}'); };
   try { await checkLinkProxy('https://francaisfacile.rfi.fr/', true); } finally { window.fetch = keep; linkProxyServerHere = () => onAppHost(); }
   return asked.length === 0 && offerSharedPageTranslated('https://www.bbc.co.uk/') === false; })()""")
check('22f the server\'s answer decides: owner → the ready list and the proxy at once; no answer → as it was; signed out → gone', """(async () => {
   const keep = window.fetch; let answer = { owner: true }; linkProxyServerHere = () => true;
   window.fetch = async u => { if (String(u) !== '/api/owner') return new Response('{}', { status: 500 }); if (!answer) throw new Error('offline'); return new Response(JSON.stringify(answer)); };
   const n = () => document.querySelectorAll('#library-list .saved-link-default').length, out = [], drawn = () => new Promise(r => setTimeout(r, 500));   // the list is redrawn after the answer
   try {
     await askLinksOwner(); await drawn(); out.push(n() === DEFAULT_LINKS.length, readingProxyUrl('https://francaisfacile.rfi.fr/').includes('/p/'), localStorage.getItem('reader_links_owner') === '1');
     answer = null; await askLinksOwner(); await drawn(); out.push(n() === DEFAULT_LINKS.length);
     answer = { owner: false }; openDeveloperDialog(); document.getElementById('developer-dialog').close(); await drawn();
     out.push(n() === 0, readingProxyUrl('https://francaisfacile.rfi.fr/') === '', localStorage.getItem('reader_links_owner') === null);
   } finally { window.fetch = keep; linkProxyServerHere = () => onAppHost(); }
   return out.every(Boolean) || JSON.stringify(out); })()""")
c.js("closeLibrary(); localStorage.clear(); 1")
print('ALL PASS')
