# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Share → AI Reader» (Web Share Target): the manifest declares a POST share_target with text and book files; the service
worker receives the POST, keeps the shared file/text in the «reader-share» cache and opens the app with ?shared=1; the app
opens the shared book at once (and forgets it: cache deleted, address cleaned) or shows the shared text in the translation
popup; shared photos (one or many) open straight in the scanner window, each as a page. Without a service worker functions/share-target.js answers: ?shared=text&text=… and ?shared=nofile are handled too.
Runs WITH the service worker (no bypass). No network."""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
BASE = URL.rsplit('/', 1)[0] + '/'
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable')
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=800, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function'"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.2); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def go(url):
    c.call('Page.navigate', url=url); c.wait(READY, timeout=30); time.sleep(0.5)


go(URL)
c.js("localStorage.setItem('reader_onboarding_done','1'); 1")
c.wait("navigator.serviceWorker && navigator.serviceWorker.controller !== undefined", timeout=10)
for _ in range(3):   # the first visit installs the worker; it controls the page after a reload
    if c.js("!!navigator.serviceWorker.controller"): break
    time.sleep(2); go(URL)
check('0 the service worker controls the page', "!!navigator.serviceWorker.controller", timeout=10)

check('1 the manifest declares a POST share target taking text and book files (EPUB, PDF, FB2…)',
      """fetch('manifest.webmanifest').then(r => r.json()).then(m => { const s = m.share_target, f = s && s.params.files && s.params.files[0];
         return !!s && s.method === 'POST' && s.enctype === 'multipart/form-data' && s.params.text === 'text' && f.name === 'book'
           && ['.epub', '.pdf', '.fb2', '.txt', '.md'].every(x => f.accept.includes(x)) || JSON.stringify(s); })""")

POST = """(async (text, fileText, fileName) => { const fd = new FormData(); if (text) fd.append('text', text);
  if (fileText) fd.append('book', new File([fileText], fileName, {type: 'text/markdown'}));
  const r = await fetch('share-target', {method: 'POST', body: fd}); return r.url; })"""
BOOK = "# Partagé\n\nBonjour le monde partagé."
check('2 the worker takes a shared book and opens the app with ?shared=1',
      "%s('', %s, 'partage.md').then(u => u.endsWith('?shared=1') || u)" % (POST, json.dumps(BOOK)))
check('3 the book waits in the «reader-share» cache', "caches.open('reader-share').then(c => c.keys()).then(k => k.length === 1 && k[0].url.endsWith('__share/file') || k.map(x => x.url).join())")
go(BASE + '?shared=1')
check('4 the app opens the shared book at once', "!!state.format && els.pages.textContent.includes('Bonjour le monde partagé')", timeout=15)
check('5 …and forgets it: the address is clean and the cache is gone (a reload does not open it again)',
      "location.search === '' && caches.has('reader-share').then(h => !h)")
check('6 the same shared book has the same book key every time (lastModified 0): it reopens at its place', "state.bookKey === 'reader_bookmark_partage.md_' + new Blob([%s]).size + '_0'" % json.dumps(BOOK))

go(URL)
c.js("aiAvailable = () => false; 1")
check('7 shared text goes through the worker too', "%s('Le chat dort sur le tapis.', '', '').then(u => u.endsWith('?shared=1') || u)" % POST)
go(BASE + '?shared=1')
check('8 shared text opens in the translation popup (with its Ask AI / Grammar buttons)',
      "els.tooltip.style.display === 'flex' && els.ttOriginal.textContent === 'Le chat dort sur le tapis.' && location.search === ''", timeout=10)

go(BASE + '?shared=text&text=' + 'Bonjour%20tout%20le%20monde.')
check('9 without the worker (fallback function): text from the address opens in the popup', "els.ttOriginal.textContent === 'Bonjour tout le monde.' && location.search === ''", timeout=10)
go(BASE + '?shared=nofile')
check('10 a file the fallback could not pass on: the reader is asked to share it again', "(document.getElementById('reader-toast') || {}).textContent === t('shareNoFile')", timeout=5)
# A site opened directly (videos play there), shared from the browser: one tap opens the same page with translation
# (owner, 2026-12-21: «коли я нажму переклад, то він перезапуститься вже через проксі»).
# The proxy is the owner's only (2026-12-22): this browser is the owner's here, a visitor's in 10d2.
go(URL)
c.js("localStorage.setItem('reader_links_owner', '1'); 1")
check('10b a page shared from the browser (title + url fields) reaches the app', """(async () => { const fd = new FormData(); fd.append('title', 'BBC Learning English');
  fd.append('url', 'https://www.bbc.co.uk/learningenglish/english/features/6-minute-english'); const r = await fetch('share-target', {method: 'POST', body: fd}); return r.url.endsWith('?shared=1') || r.url; })()""")
go(BASE + '?shared=1')
check('10c it asks «Відкрити цю сторінку з перекладом?» with the site\'s name, not a translation of the address',
      "(d => !!d && d.open && d.querySelector('.sp-host').textContent === 'bbc.co.uk' && els.tooltip.style.display !== 'flex')(document.getElementById('shared-page-dialog'))", timeout=10)
c.js("window.__opened = []; window.open = (u, n) => { __opened.push(u); return null; }; document.querySelector('#shared-page-dialog .sp-go').click(); 1")
check('10d «🌐 З перекладом» opens the same page through the proxy', "__opened[0] === 'https://web.ai-ebook-reader.uk/p/www.bbc.co.uk/learningenglish/english/features/6-minute-english' || JSON.stringify(__opened)", timeout=5)
c.js("localStorage.removeItem('reader_links_owner'); 1")
go(BASE + '?shared=text&text=' + 'https%3A%2F%2Fwww.bbc.co.uk%2Flearningenglish%2F')
check('10d2 anyone but the owner is not offered the proxy: the shared address is ordinary shared text', "els.tooltip.style.display === 'flex' && !document.getElementById('shared-page-dialog')", timeout=10)
go(BASE + '?shared=text&text=' + 'Le%20chat%20dort%20sur%20le%20tapis%2C%20dit%20https%3A%2F%2Fexample.org%2Fa%20' + '%20encore' * 30)
check('10e a long text that only holds a link is still text to translate', "els.tooltip.style.display === 'flex' && !(document.getElementById('shared-page-dialog') || {}).open", timeout=10)
check('11 the manifest also takes photos (images go to the scanner)',
      """fetch('manifest.webmanifest').then(r => r.json()).then(m => { const p = m.share_target.params.files.find(f => f.name === 'photos');
         return !!p && p.accept.includes('image/*') || JSON.stringify(m.share_target.params.files); })""")
# Background recognition would download the OCR model (~21 MB, cache «reader-scan-ocr») and leave it for the next suites
# in the same browser (game_listen_browser counts the cache group): recognition stays off here, and the end cleans up.
c.js("localStorage.setItem('reader_scan_ocr', '0'); 1")
go(URL)
PHOTOS = """(async (n, field) => { const fd = new FormData();
  for (let i = 0; i < n; i++) { const cv = document.createElement('canvas'); cv.width = 600; cv.height = 800;
    const g = cv.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#fff'; g.fillRect(80, 80, 440, 640);
    g.fillStyle = '#000'; g.font = '28px serif'; for (let y = 140; y < 680; y += 44) g.fillText('Ligne de texte ' + i + ' ' + y, 110, y);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9)); fd.append(field, new File([blob], 'photo' + i + '.jpg', {type: 'image/jpeg'})); }
  const r = await fetch('share-target', {method: 'POST', body: fd}); return r.url; })"""
check('12 the worker takes two shared photos and opens the app with ?shared=1', "%s(2, 'photos').then(u => u.endsWith('?shared=1') || u)" % PHOTOS)
check('13 …both photos wait in the «reader-share» cache', "caches.open('reader-share').then(c => c.keys()).then(k => k.filter(x => /__share\\/photo\\/\\d$/.test(x.url)).length === 2 || k.map(x => x.url).join())")
go(BASE + '?shared=1')
check('14 shared photos open straight in the scanner window, each as a page, in the order sent',
      "scanIsOpen() && !scanState.busy && scanState.pages.length === 2 && scanState.pages.map(p => p.file.name).join() === 'photo0.jpg,photo1.jpg' || [scanIsOpen(), scanState.pages.length, scanState.busy].join()", timeout=30)
check('15 …and are forgotten: clean address, no «reader-share» cache', "location.search === '' && caches.has('reader-share').then(h => !h)")
c.js("closeScanner(true); 1")
go(URL)
check('16 an image that Android put into the book field goes to the scanner too', "%s(1, 'book').then(u => u.endsWith('?shared=1') || u)" % PHOTOS)
go(BASE + '?shared=1')
check('17 …it is a scanner page, not a book', "scanIsOpen() && !scanState.busy && scanState.pages.length === 1 && !state.format || [scanIsOpen(), scanState.pages.length, state.format].join()", timeout=30)
c.js("closeScanner(true); scanBgOcrStop(true); 1"); time.sleep(0.3)
check('18 nothing left behind: no OCR model cache, no shared files', "(async () => { await caches.delete('reader-scan-ocr'); localStorage.removeItem('reader_scan_ocr'); return !(await caches.has('reader-share')); })()")
print('ALL PASS')
