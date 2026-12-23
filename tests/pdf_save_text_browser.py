# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Зберегти PDF з текстом» (js/pdf-ocr-save.js): a copy of a scanned PDF with its recognised text.

Owner (2026-12-20): «Так, готуй» and «Чи не зменшиться якість сканування?». With the real engine (PP-OCRv6):
- the menu row shows only for a scan, not for a PDF with its own text;
- a three-page PDF whose page 2 has its own text: pages 1 and 3 are recognised, page 2 is left as it is; the dialog
  counts «сторінка n з 3» and ends with the file's name and size; the copy has every page's text for PDF.js, page 2's
  own text is not doubled, and every image of the original is in the copy byte for byte (quality unchanged);
- the pages it recognised are kept: a second save starts no recognition engine;
- «Скасувати» stops a long run: no file, the pages already done are kept on the device;
- a password-protected PDF is refused with its own message, not a broken file.
Owner (2026-12-20, 22:06), the save is a background job of the app:
- another book opened while it runs does not stop it; the chip at the bottom counts the pages and then says it is ready;
- the app going to the background and coming back is in the job's log, with the page, as are the start and the end;
- the app restarted in the middle: the job carries on by itself from the next page, logs the restart, and ends with a file.
"""
import base64, os, time
from pathlib import Path
from browser_cdp import CDP, pdf_bytes

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(300)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=900, height=1000, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && typeof initPdf==='function' && typeof pdfSaveWithText==='function'"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.25); result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({ocr: __pdfOcr.report(), status: document.querySelector('#pdf-save-dialog .ps-status')?.textContent})"))
    print('PASS', name, flush=True)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=40)
c.js("""localStorage.clear(); localStorage.setItem('reader_onboarding_done','1');
  Promise.all(['reader-pdf-ocr', 'reader-pdf-save'].map(name => new Promise(r => { const q = indexedDB.deleteDatabase(name); q.onsuccess = q.onerror = q.onblocked = () => r(1); })))""")
c.call('Page.reload'); c.wait(READY, timeout=40)

c.js(r"""
window.__errors = []; addEventListener('error', e => __errors.push(e.message));
showUpdateBanner = () => {};
window.__workers = 0; window.__RealWorker = window.Worker;
window.Worker = function (url, opts) { if (/scan-ocr-worker|tesseract/.test(String(url))) __workers++; return new __RealWorker(url, opts); };
window.__saved = []; scanSaveFile = async f => { __saved.push(f); return 'saved'; };
window.__WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot'];
window.__scanPage = async (n, own) => {
  const cv = document.createElement('canvas'); cv.width = 1240; cv.height = 1754; const x = cv.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#111'; x.font = '44px serif';
  for (let i = 0; i < 8; i++) x.fillText('Le chat dort sur la chaise ' + __WORDS[n - 1] + ' dans la maison.', 90, 180 + i * 150);
  const out = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9)), page = { out, w: cv.width, h: cv.height };
  // a page with its own text layer (as a scanner PDF with text has): one word, «ownwordpagetwo» (more letters than PDF_OCR_MIN_CHARS), at the top
  if (own) page.ocr = { out, lang: 'fra', words: [{ t: 'ownwordpagetwo', x0: 90, y0: 60, x1: 600, y1: 110, ly0: 60, ly1: 110 }] };
  return page;
};
window.__scanPdf = async (count, ownPages = []) => { const pages = []; for (let n = 1; n <= count; n++) pages.push(await __scanPage(n, ownPages.includes(n))); return scanBuildPdf(pages, 'fit', 1); };
window.__open = async (blob, name) => {
  state.format = 'pdf'; state.pdfFit = 'width'; state.pdfScale = 1; state.pdfZoom = 1; state.bookLangAuto = ''; state.bookLangManual = ''; state.bookLangMeta = '';
  state.bookFileName = name; document.body.classList.add('pdf-mode');
  window.__opened = false; await initPdf(new File([blob], name, { type: 'application/pdf' })); window.__opened = true; return 1;
};
window.__done = () => !__pdfOcrSave.state.running;
window.__textOf = async (file) => {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }), doc = await task.promise, out = [];
  for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join(' '));
  await task.destroy(); return out;
};
// every image stream of a PDF, as base64 of its raw (still compressed) bytes
window.__images = async (bytes) => {
  const lib = await pdfSaveLoadLib(), pdf = await lib.PDFDocument.load(bytes), out = [];
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (obj && obj.dict && String(obj.dict.get(lib.PDFName.of('Subtype'))) === '/Image') { let s = ''; for (const b of obj.contents) s += String.fromCharCode(b); out.push(btoa(s)); }
  }
  return out;
};
1""")

# ---- a PDF with its own text: no row
c.js("window.__textPdf = new Blob([Uint8Array.from(atob(%r), ch => ch.charCodeAt(0))], { type: 'application/pdf' }); __open(__textPdf, 'text.pdf')"
     % base64.b64encode(pdf_bytes(two_columns=True)).decode())
c.wait('__opened', timeout=60)
time.sleep(2)
check('a PDF with its own text: no «Зберегти PDF з текстом» row', "getComputedStyle(document.getElementById('btn-pdf-save-text')).display === 'none'")

# ---- a three-page scan whose page 2 has its own text
c.js("__scanPdf(3, [2]).then(b => { window.__scan3 = b; return __open(b, 'scan-three.pdf'); })")
c.wait('__opened', timeout=60)
check('a scan: the row shows in the book menu', "document.body.classList.contains('pdf-scan') && getComputedStyle(document.getElementById('btn-pdf-save-text')).display !== 'none'", timeout=30)
c.js("__pdfOcr.state.stopped = true; 1")   # the background queue stays out of the way: the save does all the work here
c.js("window.__progress = []; new MutationObserver(() => { const s = document.querySelector('#pdf-save-dialog .ps-status')?.textContent; if (s && __progress.at(-1) !== s) __progress.push(s); })"
     ".observe(document.body, { subtree: true, childList: true, characterData: true }); document.getElementById('btn-pdf-save-text').click(); 1")
check('the save runs in its own dialog', "document.getElementById('pdf-save-dialog')?.open === true", timeout=10)
check('it ends with a file', "__done() && !!__pdfOcrSave.state.file", timeout=300)
check('it counted the pages and ends with the name and size',
      "__progress.some(s => s === t('pdfSaveProgress').replace('{n}', 3).replace('{total}', 3)) && "
      "/scan-three \\(OCR\\)\\.pdf/.test(__progress.at(-1)) && document.querySelector('#pdf-save-dialog .ps-bar').value === 3 || JSON.stringify(__progress)")
check('the copy has the recognised text of pages 1 and 3, page 2 keeps only its own text',
      "__textOf(__pdfOcrSave.state.file).then(p => /alpha/.test(p[0]) && /chaise/.test(p[0]) && /charlie/.test(p[2]) && /ownwordpagetwo/.test(p[1]) && !/bravo/.test(p[1]) && (p[1].match(/ownwordpagetwo/g) || []).length === 1 || JSON.stringify(p))", timeout=60)
check('every image of the original is in the copy byte for byte',
      "(async () => { const a = await __images(new Uint8Array(await __scan3.arrayBuffer())), b = await __images(new Uint8Array(await __pdfOcrSave.state.file.arrayBuffer()));"
      " return a.length === 3 && a.every(x => b.includes(x)) || JSON.stringify({ a: a.length, b: b.length }); })()", timeout=60)
print('INFO save trace:', c.js("JSON.stringify(__pdfOcr.state.trace.filter(s => /^save/.test(s[1])))"), flush=True)
c.js("document.querySelector('#pdf-save-dialog .ps-save').click(); 1")
check('«Зберегти файл» saves that file', "__saved.length === 1 && __saved[0] === __pdfOcrSave.state.file", timeout=10)
c.js("document.getElementById('pdf-save-dialog').close(); 1")

check('closing the window leaves the finished copy waiting: the chip says it is ready',
      "!document.getElementById('pdf-save-chip').hidden && document.getElementById('pdf-save-chip').textContent === t('pdfSaveChipDone')")

# ---- again: the pages are kept, no engine
c.js("__pdfOcrSave.clear().then(() => { scanOcrStop(); window.__workers = 0; return pdfSaveWithText(); }); 1")
check('a second save reuses the kept pages: no recognition engine', "__done() && !!__pdfOcrSave.state.file && __workers === 0", timeout=120)
c.js("document.getElementById('pdf-save-dialog').close(); 1")

# ---- «Скасувати» on a longer scan
c.js("__scanPdf(6).then(b => __open(b, 'scan-six.pdf'))")
c.wait('__opened', timeout=60)
c.js("__pdfOcr.state.stopped = true; pdfSaveWithText(); 1")
check('the long save gets past page 1', "__pdfOcr.state.mem.size >= 1", timeout=240)
c.js("document.querySelector('#pdf-save-dialog .ps-cancel').click(); 1")
check('«Скасувати» stops it: no file, says the done pages are kept',
      "__done() && !__pdfOcrSave.state.file && document.querySelector('#pdf-save-dialog .ps-status').textContent === t('pdfSaveCancelled')", timeout=120)
check('the pages recognised before the cancel are on the device', "__pdfOcr.books().then(b => b.some(x => x.title === 'scan-six.pdf' && x.pages >= 1))", timeout=30)
c.js("document.getElementById('pdf-save-dialog').close(); 1")

# ---- a password-protected PDF
enc = base64.b64encode((Path(__file__).parent / 'fixtures/pdf/encrypted.pdf').read_bytes()).decode()
check('a password-protected PDF is refused with its own reason',
      "__pdfOcrSave.build(Uint8Array.from(atob('%s'), ch => ch.charCodeAt(0)), [[['x', 10, 0, 0, 10, 10, 10, 10]]]).then(() => 'built', e => e.code === 'encrypted' || String(e))" % enc, timeout=30)

# ---- in the background: another book opened while the save runs; the app hidden and back
c.js("__pdfOcrSave.clear().then(() => { __WORDS = ['golf', 'hotel', 'india', 'juliet', 'kilo', 'lima']; return __scanPdf(6); }).then(b => __open(b, 'scan-six-more.pdf'))")
c.wait('__opened', timeout=60)
c.js("__pdfOcr.state.stopped = true; pdfSaveWithText(); 1")
check('a new save starts', "__pdfOcrSave.state.job?.state === 'running' && !!__pdfOcrSave.state.running", timeout=30)
c.js("document.getElementById('pdf-save-dialog').close(); __open(__textPdf, 'text.pdf')")
c.wait('__opened', timeout=60)
check('another book is open and the save goes on: the chip counts the pages of the first one',
      "state.bookFileName === 'text.pdf' && __pdfOcrSave.state.job?.state === 'running' && !document.getElementById('pdf-save-chip').hidden"
      " && /6$/.test(document.getElementById('pdf-save-chip').textContent) || document.getElementById('pdf-save-chip').textContent", timeout=10)
c.js("""Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); 1""")
time.sleep(1.5)
c.js("delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); 1")
check('the save ends with a file while the other book is open', "__pdfOcrSave.state.job?.state === 'done' && !!__pdfOcrSave.state.file", timeout=240)
check('the copy has the text of the first book', "__textOf(__pdfOcrSave.state.file).then(p => p.length === 6 && /golf/.test(p[0]) && /lima/.test(p[5]) || JSON.stringify(p))", timeout=60)
check('the log has the start, the app hidden and back with the page, and the end, in that order',
      "(() => { const e = __pdfOcrSave.state.job.log.map(r => r.e), h = __pdfOcrSave.state.job.log.find(r => r.e === 'hidden');"
      " return e[0] === 'start' && e.indexOf('hidden') > 0 && e.indexOf('visible') > e.indexOf('hidden') && e.at(-1) === 'done' && h.n >= 1 || JSON.stringify(e); })()")
c.js("document.getElementById('pdf-save-chip').click(); 1")
check('the chip opens the window with the log, newest first, in the menu language',
      "document.getElementById('pdf-save-dialog').open && (() => { const li = [...document.querySelectorAll('#pdf-save-dialog .ps-log li')];"
      " return li.length >= 4 && li[0].dataset.e === 'done' && li.some(x => x.dataset.e === 'hidden' && x.textContent.includes(t('pdfSaveLogHidden').split('{n}')[0])) || li.map(x => x.textContent).join(' | '); })()")
check('no page errors', "__errors.length===0 || JSON.stringify(__errors)")

# ---- the app restarts in the middle: the save carries on by itself
c.js("__pdfOcrSave.clear().then(() => { __WORDS = ['mike', 'november', 'oscar', 'papa', 'quebec', 'romeo']; return __scanPdf(5); }).then(b => __open(b, 'scan-five.pdf'))")
c.wait('__opened', timeout=60)
c.js("__pdfOcr.state.stopped = true; pdfSaveWithText(); 1")
check('the save gets past two pages', "(__pdfOcrSave.state.job?.next || 0) >= 3", timeout=240)
time.sleep(0.5)
c.call('Page.reload'); c.wait(READY, timeout=40)
c.js("window.__errors = []; addEventListener('error', e => __errors.push(e.message)); 1")
check('after the restart the save carries on by itself and logs the restart with the page',
      "(() => { const r = __pdfOcrSave.state.job?.log.find(x => x.e === 'restart'); return !!r && r.n >= 3 && __pdfOcrSave.state.job.state !== 'failed'; })()", timeout=30)
check('it ends with a file without the book being opened', "__pdfOcrSave.state.job?.state === 'done' && !!__pdfOcrSave.state.file", timeout=240)
check('the copy has the text of every page',
      "(async () => { const task = pdfjsLib.getDocument({ data: new Uint8Array(await __pdfOcrSave.state.file.arrayBuffer()) }), doc = await task.promise, out = [];"
      " for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join(' '));"
      " await task.destroy(); return out.length === 5 && /mike/.test(out[0]) && /papa/.test(out[3]) && /quebec/.test(out[4]) || JSON.stringify(out); })()", timeout=60)
print('INFO resumed job log:', c.js("JSON.stringify(__pdfOcrSave.report())"), flush=True)
check('the chip says the copy is ready', "document.getElementById('pdf-save-chip').textContent === t('pdfSaveChipDone')", timeout=10)
c.js("__pdfOcrSave.clear(); 1")
check('«Прибрати» removes the job: no chip', "document.getElementById('pdf-save-chip').hidden && !__pdfOcrSave.state.job", timeout=10)

check('no page errors after the restart', "__errors.length===0 || JSON.stringify(__errors)")
print('PASS pdf_save_text_browser', flush=True)
