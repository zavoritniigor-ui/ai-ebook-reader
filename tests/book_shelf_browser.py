# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Мої книги»: an opened book (from the library or the device) is kept on the device (IndexedDB), so it is not lost when
Android unloads the app or it is closed — before, only the reading position survived and a library book had to be found and
downloaded again. After a reload the start screen lists it; one tap reopens it at the same page. The library window has a
«My books» source with Read / remove, and old books are evicted (at most 15). Scanner documents have their own collection. No network."""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=800, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof shelveBook==='function'"
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); new Promise(r => { const q = indexedDB.deleteDatabase('reader-books'); q.onsuccess = q.onerror = q.onblocked = () => r(1); })")
c.call('Page.reload'); c.wait(READY, timeout=30); time.sleep(0.8)


def check(name, expression):
    result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


check('1 nothing kept yet: the start screen has no recent books', "document.querySelectorAll('#recent-books .recent-book').length === 0")
c.js("""(() => { let s = ''; for (let i = 0; i < 400; i++) s += 'Line ' + i + ' of the kept book. The quick brown fox jumps over the lazy dog again and again.\\n';
  window.__ok = 0; openBookFile(new File([s], 'Kept Book.txt', {type: 'text/plain', lastModified: 4242})).then(() => { window.__ok = 1; }); return 1; })()""")
c.wait("window.__ok === 1 && state.totalPagesInChapter >= 3", timeout=30); time.sleep(0.8)
c.wait("listShelfBooks().then(b => b.length === 1)", timeout=10)
check('2 the opened book is kept on the device', "listShelfBooks().then(b => b[0].title === 'Kept Book' && b[0].name === 'Kept Book.txt' && b[0].size > 10000)")
c.js("goNext(); goNext(); 1"); time.sleep(1)
c.js("saveBookmark(); 1"); time.sleep(0.3)
key_before = c.js("state.bookKey"); saved = json.loads(c.js("localStorage.getItem(state.bookKey)"))
assert saved['pageInChapter'] > 0, saved
c.call('Page.reload'); c.wait(READY, timeout=30)
c.wait("document.querySelectorAll('#recent-books .recent-book').length === 1", timeout=10)
check('3 after a restart the start screen lists it (title, format, size)', "(() => { const b = document.querySelector('#recent-books .recent-book'); return b.querySelector('b').textContent === 'Kept Book' && /^TXT · /.test(b.querySelector('small').textContent); })()")
c.js("document.querySelector('#recent-books .recent-book').click(); 1")
c.wait("state.format === 'txt' && state.totalPagesInChapter >= 3", timeout=30); time.sleep(1)
check('4 one tap reopens it at the saved page (same book key, so the position is restored)', "state.bookKey === %s && state.currentIndex === %d && state.pageInChapter === %d" % (json.dumps(key_before), saved['currentIndex'], saved['pageInChapter']))
c.js("openLibrary(); const s = document.getElementById('library-source'); s.value = 'shelf'; s.dispatchEvent(new Event('change')); 1"); time.sleep(0.8)
check('5 the library window has «My books»: the kept book with Read and remove, no search field or languages',
      "document.querySelectorAll('#library-list .library-card').length === 1 && document.querySelector('#library-list .library-name').textContent === 'Kept Book' && document.getElementById('library-q').hidden && document.getElementById('library-lang').hidden")
c.js("(() => { closeLibrary(); const s = document.getElementById('library-source'); s.value = 'gutenberg'; s.dispatchEvent(new Event('change')); closeLibrary(); return 1; })()"); time.sleep(0.5)
c.js("document.getElementById('btn-my-books').click(); 1"); time.sleep(0.8)
check('5b the menu button «📖 My books» opens the library straight on the kept books (even if another source was chosen last)',
      "document.getElementById('library-modal').classList.contains('open') && document.getElementById('library-source').value === 'shelf' && document.querySelector('#library-list .library-name').textContent === 'Kept Book' && document.getElementById(document.getElementById('btn-my-books').getAttribute('aria-labelledby')).textContent === t('mShelf')")
c.js("document.querySelector('#library-list .library-card .library-save').click(); 1"); time.sleep(0.8)
check('6 remove deletes it from the device', "listShelfBooks().then(b => b.length === 0 && document.querySelectorAll('#library-list .library-card').length === 0)")
c.js("closeLibrary(); 1")
c.js("""(async () => { const r = await fetch('tests/fixtures/pdf/reportlab-multilingual-illustrated.pdf'); const b = await r.blob();
  window.__ok = 0; await openBookFile(new File([b], 'Illustrated.pdf', {type: 'application/pdf', lastModified: 77})); window.__ok = 1; return 1; })()""")
c.wait("window.__ok === 1 && state.format === 'pdf'", timeout=40); time.sleep(1)
c.js("""(async () => { const r = await fetch('tests/fixtures/pdf/reportlab-multilingual-illustrated.pdf'); const b = await r.blob();
  await shelveBook(new File([b], 'Illustrated.pdf', {type: 'application/pdf', lastModified: 77}), state.bookKey); return 1; })()""")
check('6b a PDF gets its first page as a small JPEG cover', "listShelfBooks().then(b => { const x = b.find(k => k.name === 'Illustrated.pdf'); return !!x && x.cover instanceof Blob && x.cover.type === 'image/jpeg' && x.cover.size > 500; })")
c.js("""(async () => { const cv = document.createElement('canvas'); cv.width = 300; cv.height = 450; const g = cv.getContext('2d'); g.fillStyle = '#c03'; g.fillRect(0, 0, 300, 450);
  const png = await new Promise(r => cv.toBlob(r, 'image/png')); const z = new JSZip();
  z.file('mimetype', 'application/epub+zip', {compression: 'STORE'});
  z.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  z.file('OEBPS/content.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x</dc:identifier><dc:title>Cover test</dc:title><dc:language>en</dc:language></metadata><manifest><item id="c" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="img" href="images/front.png" media-type="image/png" properties="cover-image"/></manifest><spine><itemref idref="c"/></spine></package>');
  z.file('OEBPS/c1.xhtml', '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>c</title></head><body><p>Hello cover world. This is the first chapter.</p></body></html>');
  z.file('OEBPS/images/front.png', png);
  const blob = await z.generateAsync({type: 'blob', mimeType: 'application/epub+zip'});
  window.__ok = 0; await openBookFile(new File([blob], 'Cover test.epub', {type: 'application/epub+zip', lastModified: 88})); window.__ok = 1;
  await shelveBook(new File([blob], 'Cover test.epub', {type: 'application/epub+zip', lastModified: 88}), state.bookKey); return 1; })()""")
c.wait("window.__ok === 1 && state.format === 'epub'", timeout=40)
check('6c an EPUB gets the image its manifest marks as cover-image (red), shrunk to 240 px wide',
      "listShelfBooks().then(async b => { const x = b.find(k => k.name === 'Cover test.epub'); if (!x || !(x.cover instanceof Blob)) return 'no cover'; const bm = await createImageBitmap(x.cover); const cv = document.createElement('canvas'); cv.width = 4; cv.height = 4; const g = cv.getContext('2d'); g.drawImage(bm, 0, 0, 4, 4); const d = g.getImageData(1, 1, 1, 1).data; return bm.width === 240 && d[0] > 150 && d[1] < 60 || [bm.width, ...d].join(); })")
c.call('Page.reload'); c.wait(READY, timeout=30)
c.wait("document.querySelectorAll('#recent-books .recent-book').length === 2", timeout=10); time.sleep(0.5)
check('6d the start screen shows both books with their cover images; the side tabs and ✦ are hidden there',
      "(() => { const imgs = [...document.querySelectorAll('#recent-books .recent-cover img')]; const hidden = id => { const e = document.getElementById(id); return !e || getComputedStyle(e).display === 'none'; }; return imgs.length === 2 && imgs.every(i => i.complete && i.naturalWidth > 0) && hidden('quick-menu-dock') && hidden('ask-tab') && hidden('grammar-tab') && hidden('rules-tab'); })()")
for k in c.js("listShelfBooks().then(b => JSON.stringify(b.map(x => x.key)))") and json.loads(c.js("listShelfBooks().then(b => JSON.stringify(b.map(x => x.key)))")):
    c.js("removeShelfBook(%s).then(() => 1)" % json.dumps(k))
c.js("""(async () => { for (let i = 0; i < 17; i++) { await shelveBook(new File(['book ' + i], 'b' + i + '.txt', {lastModified: i + 1}), 'k' + i); await new Promise(r => setTimeout(r, 5)); } return 1; })()""")
check('7 at most 15 books are kept; the oldest opened go first', "listShelfBooks().then(b => b.length === 15 && b[0].key === 'k16' && !b.some(x => x.key === 'k0' || x.key === 'k1'))")
c.call('Emulation.setDeviceMetricsOverride', width=412, height=860, deviceScaleFactor=1, mobile=True)
c.call('Page.reload'); c.wait(READY, timeout=30)
c.wait("document.querySelectorAll('#recent-books .recent-book').length === 15", timeout=10); time.sleep(0.6)
check('8 many books: the list scrolls in its own height like a drum, the buttons above stay on screen, the bottom fades',
      "(() => { const l = document.querySelector('#recent-books .recent-list'), b = document.getElementById('home-scanner').getBoundingClientRect(); return l.scrollHeight > l.clientHeight && l.getBoundingClientRect().bottom <= innerHeight + 1 && b.bottom < innerHeight && l.classList.contains('drum-bottom') && !l.classList.contains('drum-top') && getComputedStyle(l).maskImage.includes('gradient') || JSON.stringify({sh: l.scrollHeight, ch: l.clientHeight, lb: l.getBoundingClientRect().bottom, ih: innerHeight, bb: b.bottom, cls: l.className, st: l.scrollTop}); })()")
c.js("window.__pops = 0; const realPop = drumPop; drumPop = () => { __pops++; }; 1")
for y in (40, 80, 120):
    c.js("document.querySelector('#recent-books .recent-list').scrollTop = %d; 1" % y); time.sleep(0.25)
check('8b scrolled: the top fades too; the cards stay flat (no barrel)',
      "(() => { const l = document.querySelector('#recent-books .recent-list'); return l.classList.contains('drum-top') && [...l.children].every(c => !c.style.transform); })()")
check('8c a bubble pops each time the next book reaches the drum\'s centre while scrolling (none on the first show)', "__pops >= 1 && __pops <= 3 || __pops")
c.js("window.__pops = 0; renderRecentBooks().then(() => 1)"); time.sleep(0.5)
check('8d re-drawing the list makes no sound', "__pops === 0 || __pops")
c.js("openLibrary('shelf'); 1"); time.sleep(1.0)
check('9 «My books» in the menu: every kept book has its cover; the list scrolls like the drum and its bottom fades',
      "(() => { const l = document.getElementById('library-list'), cards = [...l.querySelectorAll('.library-card')]; return cards.length === 15 && cards.every(c => c.firstElementChild.classList.contains('recent-cover')) && l.classList.contains('shelf-drum') && l.scrollHeight > l.clientHeight && l.classList.contains('drum-bottom') && getComputedStyle(l).maskImage.includes('gradient') && getComputedStyle(document.getElementById('library-more')).display === 'none' || JSON.stringify({n: cards.length, cls: l.className, sh: l.scrollHeight, ch: l.clientHeight}); })()")
c.js("window.__pops = 0; 1")
for y in (60, 120, 180):
    c.js("document.getElementById('library-list').scrollTop = %d; 1" % y); time.sleep(0.25)
check('9b scrolling «My books» pops bubbles and fades the top; the cards stay flat (no barrel)', "__pops >= 1 && [...document.querySelectorAll('#library-list .library-card')].every(c => !c.style.transform) && document.getElementById('library-list').classList.contains('drum-top') || __pops")
if os.environ.get('SHELF_SHOT2'):
    import base64; open(os.environ['SHELF_SHOT2'], 'wb').write(base64.b64decode(c.call('Page.captureScreenshot')['data']))
c.js("(() => { const s = document.getElementById('library-source'); s.value = 'gutenberg'; s.dispatchEvent(new Event('change')); return 1; })()"); time.sleep(1.0)
check('9c another source: a plain list again (no drum, no fade)', "(l => !l.classList.contains('shelf-drum') && !l.classList.contains('drum-top') && !l.classList.contains('drum-bottom'))(document.getElementById('library-list'))")
c.js("closeLibrary(); 1")
if os.environ.get('SHELF_SHOT'):
    import base64; open(os.environ['SHELF_SHOT'], 'wb').write(base64.b64decode(c.call('Page.captureScreenshot')['data']))

# Explicit provenance works even with a custom title; lots of scans must not displace any of the 15 books.
c.js("""(async () => {
  for (let i = 0; i < 20; i++) await shelveBook(markShelfScan(new File(['scan ' + i], 'Document ' + i + '.txt', {lastModified:i+100})), 's'+i);
  await renderRecentBooks(); return true;
})()""")
check('10 twenty scans do not count against the fifteen-book limit', """(async () => {
  const books=await listShelfBooks(), scans=await listShelfBooks('scan');
  return books.length===15 && books[0].key==='k16' && scans.length===20 && scans.every(s=>s.kind==='scan');
})()""")
c.call('Page.reload'); c.wait(READY, timeout=30)
c.wait("document.querySelectorAll('#recent-books .recent-book').length===15", timeout=10)
check('10b restart shows books alone and an independent scan count',
      "document.querySelector('#recent-books [data-kind=book]').textContent.includes('(15)') && document.querySelector('#recent-books [data-kind=scan]').textContent.includes('(20)') && [...document.querySelectorAll('#recent-books .recent-book b')].every(b=>!b.textContent.startsWith('Document'))")
c.js("document.querySelector('#recent-books [data-kind=scan]').click(); 1")
c.wait("document.querySelectorAll('#recent-books .recent-book').length===20", timeout=5)
check('10c scans have their own start-screen list with a pressed accessible control',
      "document.querySelector('#recent-books [data-kind=scan]').getAttribute('aria-pressed')==='true' && [...document.querySelectorAll('#recent-books .recent-book b')].every(b=>b.textContent.startsWith('Document'))")
check('10c1 the start screen does not repeat itself: no second scanner button, no «Scans» heading, no second count', """(() => {
  const head=document.querySelector('#recent-books .recent-head'), all=document.getElementById('home-my-books');
  return !document.querySelector('#recent-books .scan-new-btn') && !!document.getElementById('home-scanner') && !head.querySelector('h3')
    && !!all && !/\\d/.test(all.textContent) || JSON.stringify({btn: !!document.querySelector('#recent-books .scan-new-btn'), head: head && head.textContent});
})()""")
check('10c2 changing the UI language translates collection labels without dropping their counts', """(() => {
  const previous=state.uiLang; state.uiLang='fr'; applyI18n();
  const label=document.querySelector('#recent-books [data-kind=scan]').textContent;
  const ok=label.includes('Numérisations') && label.includes('(20)');
  state.uiLang=previous; applyI18n(); return ok;
})()""")
c.call('Emulation.setDeviceMetricsOverride', width=320, height=860, deviceScaleFactor=1, mobile=True)
check('10c3 the three collection buttons (books, scans, links) fit a narrow phone and have usable tap targets', """(() => {
  const tabs=[...document.querySelectorAll('#recent-books .shelf-tab')];
  return tabs.length===3 && tabs.every(b=>{const r=b.getBoundingClientRect();return r.height>=44 && r.left>=0 && r.right<=innerWidth;});
})()""")
c.call('Emulation.setDeviceMetricsOverride', width=412, height=860, deviceScaleFactor=1, mobile=True)
# Owner 2026-12-02: «напроти скана корзинка, щоб можна було видалити небажаний скан» — hold a scan to show 🗑 beside it.
def hold_first_scan(ms):
    r = c.js("(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('#recent-books .recent-row .recent-book').getBoundingClientRect())")
    c.call('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': r[0], 'y': r[1], 'id': 1}])
    time.sleep(ms / 1000)
    c.call('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
    time.sleep(0.3)
c.js("window.__opened = 0; window.__realOpenShelf = openShelfBook; openShelfBook = async k => { __opened++; }; 1")
check('10e every scan on the start screen has a hidden 🗑 beside it', "(rows => rows.length > 0 && rows.every(r => r.querySelector('.recent-del').hidden && getComputedStyle(r.querySelector('.recent-del')).display === 'none'))([...document.querySelectorAll('#recent-books .recent-row')])")
hold_first_scan(900)
check('10f holding a scan shows 🗑 beside it (red, labelled) and does not open the scan',
      "(row => { const d = row.querySelector('.recent-del'), r = d.getBoundingClientRect(), card = row.querySelector('.recent-book').getBoundingClientRect(); return !d.hidden && row.classList.contains('armed') && r.left >= card.right && r.width >= 44 && d.getAttribute('aria-label').startsWith(t('shelfRemove')) && __opened === 0; })(document.querySelector('#recent-books .recent-row'))")
c.js("window.__gone = document.querySelector('#recent-books .recent-row .recent-book b').textContent; document.querySelector('#recent-books .recent-row .recent-del').click(); 1"); time.sleep(0.6)
check('10g 🗑 removes that scan from the device and from the list', "listShelfBooks('scan').then(s => s.length === 19 && ![...document.querySelectorAll('#recent-books .recent-book b')].some(b => b.textContent === __gone))", )
hold_first_scan(150)
check('10h a short tap still opens the scan (no 🗑)', "__opened === 1 && !document.querySelector('#recent-books .recent-row.armed')")
hold_first_scan(900)
c.js("document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); 1"); time.sleep(0.2)
check('10i a touch elsewhere hides 🗑 again', "!document.querySelector('#recent-books .recent-row.armed') && __opened === 1")
c.js("openShelfBook = __realOpenShelf; (async () => { const n = +__gone.replace(/\\D/g, ''); await shelveBook(markShelfScan(new File(['scan ' + n], 'Document ' + n + '.txt', {lastModified: n + 100})), 's' + n); window.__back = 1; })(); 1")
c.wait("window.__back === 1", timeout=5)
if os.environ.get('SHELF_SCANS_SHOT'):
    import base64; open(os.environ['SHELF_SCANS_SHOT'], 'wb').write(base64.b64decode(c.call('Page.captureScreenshot')['data']))
c.js("openLibrary('shelf'); 1")
c.wait("document.querySelectorAll('#library-list .library-card').length===20", timeout=5)
check('10d scans have their own library list too', "[...document.querySelectorAll('#library-list .library-name')].every(b=>b.textContent.startsWith('Document'))")
# The scanner is one tap away from the «Scans» view (no more hunting for it in the main menu).
check('10d2 the scans view offers a labelled «New scan» button above the list', "(() => { const b=document.querySelector('#library-status .scan-new-btn'); return !!b && b.textContent===t('scanNew'); })()")
c.js("document.querySelector('#library-status .scan-new-btn').click(); 1"); time.sleep(0.3)
check('10d3 that button opens the document scanner', "document.getElementById('scanner').classList.contains('open')")
c.js("closeScanner(); 1"); time.sleep(0.2)
c.js("document.querySelector('#library-status [data-kind=book]').click(); 1")
c.wait("document.querySelectorAll('#library-list .library-card').length===15", timeout=5)
check('10e switching back restores all books and the fifteen-book note', "document.querySelector('#library-status .shelf-note').textContent.includes('15') && ![...document.querySelectorAll('#library-list .library-name')].some(b=>b.textContent.startsWith('Document'))")
check('10e2 the «New scan» button shows for scans only, not for My books', "!document.querySelector('#library-status .scan-new-btn')")
c.js("document.querySelector('#library-status [data-kind=scan]').click(); 1")
c.wait("document.querySelectorAll('#library-list .library-card').length===20", timeout=5)
c.js("document.querySelector('#library-list .library-save').click(); 1")
c.wait("document.querySelectorAll('#library-list .library-card').length===19", timeout=5)
check('10f removing a scan leaves every book in place', "listShelfBooks().then(b=>b.length===15)")

# Exercise byte-budget isolation without allocating hundreds of MB: only quota metadata is enlarged.
check('11 scan pruning is independent of both book count and book bytes', """(async () => {
  await shelfTx('readwrite',async store=>{
    const b=await shelfReq(store.get('k16')); b.size=SHELF_MAX_BYTES; store.put(b);
    const s=await shelfReq(store.get('s0')); s.size=SHELF_MAX_BYTES; store.put(s);
  });
  await shelveBook(markShelfScan(new File(['new scan'],'Receipt.txt',{lastModified:999})), 'new-scan');
  const b=await listShelfBooks(), s=await listShelfBooks('scan');
  return b.length===15 && b.some(x=>x.key==='k16') && s.length===19 && s.some(x=>x.key==='new-scan') && !s.some(x=>x.key==='s0');
})()""")
c.js("closeLibrary(); 1")

# A pre-upgrade scanner record has no kind. Reading the metadata must not rename the file or lose its bookmark.
check('12 legacy scanner PDFs are classified without rewriting stored files or keys', """(async () => {
  const r=await fetch('tests/fixtures/pdf/reportlab-multilingual-illustrated.pdf'); const blob=await r.blob();
  window.__legacyFile=new File([blob],'scan-2025-01-01-1234.pdf',{type:'application/pdf',lastModified:123});
  window.__legacyKey=bookKeyFor(__legacyFile);
  await shelfTx('readwrite', store=>store.put({key:__legacyKey,name:__legacyFile.name,title:'Legacy scan',type:'application/pdf',size:blob.size,lastModified:123,openedAt:1,blob}));
  const row=(await listShelfBooks('scan')).find(x=>x.key===__legacyKey);
  const original=await shelfTx('readonly',async(store,done)=>done(await shelfReq(store.get(__legacyKey))));
  return row?.kind==='scan' && original.kind===undefined && original.blob.size===blob.size && original.lastModified===123
    && shelfKind({name:'Scanned textbook.pdf'})==='book' && shelfKind({name:'scan-2025-01-01-1234.pdf',kind:'book'})==='book';
})()""")
c.js("openShelfBook(__legacyKey); 1")
c.wait("state.bookKey===__legacyKey && state.format==='pdf' && !!state.pdfDoc", timeout=30)
c.wait("listShelfBooks('scan').then(s=>s.some(x=>x.key===__legacyKey && x.kind==='scan'))", timeout=10)
check('12b an old scan reopens with the original key and remains a scan', "state.bookKey===__legacyKey && listShelfBooks().then(b=>b.length===15 && !b.some(x=>x.key===__legacyKey))")

check('13 a scan with a custom PDF name keeps its category after reopening', """(async () => {
  const f=markShelfScan(new File([__legacyFile],'Meeting notes.pdf',{type:'application/pdf',lastModified:321}));
  const key=bookKeyFor(f); await shelveBook(f,key); await openShelfBook(key);
  await shelveBook(new File([f],f.name,{type:f.type,lastModified:f.lastModified}),key);
  return (await listShelfBooks('scan')).some(s=>s.key===key && s.kind==='scan');
})()""")
# Owner 2026-12-02: «відкрив папку з сканами і на протискання не було нічого ні відкрити, ні удалити». The page stayed inert
# until window «load», i.e. until every image had loaded; one stalled image left all buttons visible but dead.
c.call('Network.enable'); c.call('Network.setCacheDisabled', cacheDisabled=True)
c.call('Fetch.enable', patterns=[{'urlPattern': '*ai-ebook-reader-qr.png*', 'requestStage': 'Request'}])   # this image never arrives
try:
    c.call('Page.reload')
    c.wait("document.readyState !== 'loading' && typeof shelveBook === 'function'", timeout=30); time.sleep(1.0)
    check('11 a stalled image no longer keeps the page dead: input works before «load», the 📋 screen report says so',
          "document.readyState !== 'complete' && !document.body.inert && (r => r.inert === false && r.ready === 'interactive' && typeof r.center === 'string')(JSON.parse(buildDiagnosticsReport()).screen.now) || JSON.stringify([document.readyState, document.body.inert])")
finally:
    c.call('Fetch.disable'); c.call('Network.setCacheDisabled', cacheDisabled=False)
c.wait("document.readyState === 'complete'", timeout=30)
print('ALL PASS')
