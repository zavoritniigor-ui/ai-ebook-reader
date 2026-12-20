# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Scanned PDF pages without a text layer get their text on the device (js/pdf-ocr.js).

Owner (2026-12-20): «щоб застосунок бачив, що тут немає текстового шару, і проганяв сторінку, яка відкрита, і кілька
сторінок вперед і назад в цьому підручнику». The real engine (PP-OCRv6 in the scanner's Worker) reads pages drawn here:
- a six-page image-only PDF opened at page 1: pages 1, 2, 3 are recognised, in that order, and nothing beyond page 3;
  the page shows «Розпізнаю текст сторінки…» meanwhile and no badge afterwards; the text layer then carries the words, a
  word is found under its place on the page and its sentence is whole; the book's language becomes French;
- moving to page 5: pages 5, 6, then 4 (forward first, then back);
- the text is kept on the device: the book reopened shows page 1's text without starting the engine;
- «Пам'ять на пристрої» lists the recognised text as its own part;
- a PDF that has its own text is never sent to the engine;
- the 100 MB limit drops older books first, never the open one; «Видалити» empties it.
"""
import os, time
from browser_cdp import CDP, pdf_bytes

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(300)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=900, height=1000, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof initPdf==='function' && typeof scanBuildPdf==='function'"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.25); result = c.js(expression)
    assert result is True, (name, result, c.js('JSON.stringify(window.__pdfOcr && __pdfOcr.report())'))
    print('PASS', name, flush=True)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=40)
c.js("""localStorage.clear(); localStorage.setItem('reader_onboarding_done','1');
  new Promise(r => { const q = indexedDB.deleteDatabase('reader-pdf-ocr'); q.onsuccess = q.onerror = q.onblocked = () => r(1); })""")
c.call('Page.reload'); c.wait(READY, timeout=40)

WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot']
c.js(r"""
window.__errors = []; addEventListener('error', e => __errors.push(e.message));
showUpdateBanner = () => {};
window.__workers = 0; window.__RealWorker = window.Worker;
window.Worker = function (url, opts) { if (/scan-ocr-worker|tesseract/.test(String(url))) __workers++; return new __RealWorker(url, opts); };
window.__WORDS = %s;
// A page «scan»: white paper, French sentences, every line carrying the page's own word (alpha on page 1, bravo on 2…).
window.__scanPage = async n => {
  const cv = document.createElement('canvas'); cv.width = 1240; cv.height = 1754; const x = cv.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#111'; x.font = '44px serif';
  for (let i = 0; i < 8; i++) x.fillText('Le chat dort sur la chaise ' + __WORDS[n - 1] + ' dans la maison.', 90, 180 + i * 150);
  const out = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9)); return { out, w: cv.width, h: cv.height };
};
window.__scanPdf = async count => { const pages = []; for (let n = 1; n <= count; n++) pages.push(await __scanPage(n)); return scanBuildPdf(pages, 'fit', 1); };
window.__open = async (blob, name) => {
  state.format = 'pdf'; state.pdfFit = 'width'; state.pdfScale = 1; state.pdfZoom = 1; state.bookLangAuto = ''; state.bookLangManual = ''; state.bookLangMeta = '';
  state.bookFileName = name; document.body.classList.add('pdf-mode');
  window.__opened = false; await initPdf(new File([blob], name, { type: 'application/pdf' })); window.__opened = true; return 1;
};
window.__layerText = n => { const w = pdfPageWrappers[n]; const l = w && w.querySelector('.pdf-text-layer'); return l ? l.textContent : ''; };
window.__recognisedOrder = () => __pdfOcr.state.trace.map(s => /^page (\d+): \d+ words/.exec(s[1])).filter(Boolean).map(m => +m[1]);
1""" % WORDS)

# ---- a six-page scan without a text layer, opened at page 1
c.js("__scanPdf(6).then(b => { window.__scan6 = b; return __open(b, 'scan-six.pdf'); })")
c.wait('__opened', timeout=60)
check('the open page waits for its text with a badge', "!!document.querySelector('.pdf-ocr-badge') && __pdfOcr.state.lacking.has(1)", timeout=30)
check('page 1 gets a text layer with its words', "/chaise/.test(__layerText(1)) && /alpha/.test(__layerText(1))", timeout=240)
check('then pages 2 and 3, in that order, and nothing beyond page 3',
      "(()=>{const o=__recognisedOrder();return o.length>=3&&o.slice(0,3).join()==='1,2,3'&&!o.some(n=>n>3)&&!__pdfOcr.state.running;})()", timeout=240)
check('pages 2 and 3 carry their own words', "/bravo/.test(__layerText(2)) && /charlie/.test(__layerText(3))", timeout=60)
check('no badge once the pages around the open one have their text', "!document.querySelector('.pdf-ocr-badge')", timeout=30)
check('the book language comes from the recognised text', "state.bookLangAuto==='fr'", timeout=20)
c.js("state.translateMode=true; state.inkMode=false; els.pages.classList.add('mode-translate'); 1")
check('a recognised word is found under its place on the page, with its whole sentence', r"""(()=>{
  const span = [...pdfPageWrappers[1].querySelectorAll('.pdf-text-layer span')].find(s => s.textContent.trim() === 'chaise');
  if (!span) return 'no span';
  span.scrollIntoView({ block: 'center' });
  const r = span.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const word = selectWordAtPoint(x, y), sentence = sentenceRangeAt(x, y)?.toString() || '';
  return word === 'chaise' && /Le chat dort sur la chaise alpha dans la maison\./.test(sentence.replace(/\s+/g, ' ')) || JSON.stringify({ word, sentence });
})()""")

# ---- moving on: forward first, then back
c.js("navigateToPdfPage(5); 1")
check('at page 5: pages 5, 6, then 4', "(()=>{const o=__recognisedOrder();return o.length>=6&&o.slice(3,6).join()==='5,6,4'&&!__pdfOcr.state.running;})()", timeout=300)
check('pages 4-6 carry their own words', "/delta/.test(__layerText(4)) && /echo/.test(__layerText(5)) && /foxtrot/.test(__layerText(6))", timeout=60)
check('the recognised text is kept on the device', "__pdfOcr.books().then(b => b.length===1 && b[0].pages===6 && b[0].bytes>0 && b[0].title==='scan-six.pdf')", timeout=30)

# ---- reopened: the text comes from the device, the engine is not started
c.js("scanOcrStop(); window.__workers = 0; __open(__scan6, 'scan-six.pdf')")
c.wait('__opened', timeout=60)
check('reopened: page 1 has its text at once', "/alpha/.test(__layerText(1))", timeout=30)
time.sleep(2)
check('reopened: no recognition engine started', "__workers===0 && __pdfOcr.state.lacking.size===0 && !document.querySelector('.pdf-ocr-badge')")
check('reopened: the language again from the kept text', "state.bookLangAuto==='fr'", timeout=20)

# ---- «Пам'ять на пристрої»
c.js("openStorageDialog(); 1")
check('storage lists the recognised text as its own part', "!!document.querySelector('#storage-dialog li[data-group=\"ocr\"]') && __storage.last()?.groups.ocr > 0", timeout=60)
c.js("document.getElementById('storage-dialog').close(); 1")

# ---- a PDF with its own text never goes to the engine
c.js("window.__workers = 0; __open(new Blob([Uint8Array.from(atob(%r), ch => ch.charCodeAt(0))], { type: 'application/pdf' }), 'text.pdf')"
     % __import__('base64').b64encode(pdf_bytes(two_columns=True)).decode())
c.wait('__opened', timeout=60)
check('a page with its own text keeps it', "/Left sentence/.test(__layerText(1))", timeout=30)
time.sleep(2)
check('a PDF with text: nothing queued, no engine', "__workers===0 && __pdfOcr.state.lacking.size===0 && !document.querySelector('.pdf-ocr-badge')")

# ---- the limit drops the older book first, never the open one; «Видалити» empties it
c.js("__scanPdf(1).then(b => __open(b, 'scan-one.pdf'))")
c.wait('__opened', timeout=60)
check('a second scanned book gets its text', "/alpha/.test(__layerText(1))", timeout=240)
check('two books kept', "__pdfOcr.books().then(b => b.length===2)", timeout=30)
c.js("__pdfOcr.trim(1)")
check('over the limit: the older book is dropped, the open one stays', "__pdfOcr.books().then(b => b.length===1 && b[0].title==='scan-one.pdf')", timeout=30)
c.js("__pdfOcr.forgetAll()")
check('«Видалити» empties the recognised text', "__pdfOcr.books().then(b => b.length===0)", timeout=30)
check('no page errors', "__errors.length===0 || JSON.stringify(__errors)")
print('PASS pdf_auto_ocr_browser', flush=True)
