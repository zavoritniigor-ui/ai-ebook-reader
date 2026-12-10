# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Scanner text recognition through the new scanner window (js/scanner.js, design «big page, buttons below», PR #500).

Owner (2026-11-30): «Зроби тести функції сканера в новій оболонці, оскільки кілька раз обривалося вибірка тексту із
зображення». tests/scanner_browser.py checks the recognisers one call at a time; this suite goes the way a person does —
photos into the scanner, «Зберегти PDF» (or «Відкрити в читалці» in the «▴» sheet) — and checks that the text of every
page, from its first line to its last and to the end of each line, reaches the file, also when the recogniser breaks:
- three pages → one PDF whose every page carries its own words; the bottom bar shows «Розпізнавання тексту n з 3»;
  the buttons come back afterwards;
- a dense A4 page (40 full-width lines) loses neither its last lines nor the ends of its lines;
- PP-OCRv6's Worker that crashes on page 2 → that page is read by Tesseract, page 3 by a fresh PP-OCRv6;
- a Worker that stops answering (killed by the phone for memory, stuck) used to hold «2 з 3» for ever with no
  «Cancel»: now the page has a time limit (SCAN_OCR_TIMEOUT), after which it falls back to Tesseract and the save ends;
- a Tesseract (the fallback when PP-OCRv6 cannot start) that hangs on one page → that page stays without text, the
  other pages keep theirs, the file is saved;
- more pages than SCAN_OCR_RECYCLE (the recogniser restarts every 8 pages for memory): all 9 pages have text;
- a page turned after recognition is read again (the cached words belong to the old picture);
- no Ukrainian text language (owner 2026-12-02): the sheet offers French, English, German, Spanish;
- «Відкрити в читалці»: the reader shows the scan with a text layer on the first and on the last page;
- «Розпізнати текст» off → a PDF with no text and no recogniser started.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(300)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=412, height=915, deviceScaleFactor=2, mobile=True)
READY = "document.readyState==='complete' && !document.body.inert && typeof openScanner==='function'"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.25); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1"); c.call('Page.reload'); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; window.showSaveFilePicker = undefined; openScanner(); 1")

# ---- helpers in the page
# __mk: a page «photo» (off-white paper, dark text), every line tagged with its page and line number: P<n>L<i> … fin<n>x<i>
# __save: taps a button of the new window and waits for the file (scanSaveFile is replaced so nothing is downloaded)
# __pages: the text PDF.js reads from every page of that file
c.js(r"""
window.__mk = async (n, lines = 10, text = 'le chat dort sur la chaise') => {
  const cv = document.createElement('canvas'); cv.width = 1500; cv.height = 2000; const x = cv.getContext('2d');
  x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 1500, 2000); x.fillStyle = '#151515'; x.font = '50px serif';
  for (let i = 1; i <= lines; i++) x.fillText('P' + n + 'L' + i + ' ' + text + ' fin' + n + 'x' + i, 90, 120 + i * 170);
  const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9)); return new File([b], 'page' + n + '.jpg', { type: 'image/jpeg', lastModified: n }); };
window.__add = async (count, lines) => { const fs = []; for (let n = 1; n <= count; n++) fs.push(await __mk(n, lines)); await scanAddFiles(fs, false); };
window.__saved = null; window.__realSave = scanSaveFile; scanSaveFile = async f => { window.__saved = f; return t('scanSaved') || 'saved'; };
window.__stages = [];
new MutationObserver(() => { const s = document.getElementById('scan-export-text').textContent; if (s && __stages[__stages.length - 1] !== s) __stages.push(s); })
  .observe(document.getElementById('scan-export'), { subtree: true, childList: true, characterData: true });
window.__save = (button = 'scan-save') => { window.__saved = null; window.__stages = []; window.__done = 0;
  for (const p of scanState.pages) p.ocr = null;
  const wait = () => new Promise(r => { const tick = () => (!scanState.busy && window.__saved) ? r() : setTimeout(tick, 100); tick(); });
  document.getElementById(button).click(); wait().then(() => { window.__done = 1; }); };
window.__pages = async (file) => { const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); out.push(tc.items.map(it => it.str).join(' ').replace(/\s+/g, ' ')); }
  return out; };
// every page n of the file has its own first and last line, with the line ends (fin<n>x<i>) — no other page's text
window.__complete = (pages, lines) => pages.every((txt, i) => { const n = i + 1;
  for (let l = 1; l <= lines; l++) if (!txt.includes('fin' + n + 'x' + l)) return false;
  return !pages.some((other, j) => j !== i && other.includes('fin' + n + 'x1')); });
window.__RealWorker = window.Worker;   // __made below counts PP-OCRv6 Workers only (Tesseract 7 starts module Workers too)
1""")


def save(button='scan-save', timeout=240):
    c.js("__save(%s); 1" % json.dumps(button))
    c.wait("window.__done === 1", timeout=timeout)
    c.js("window.__text = null; __pages(__saved).then(p => { window.__text = p; }); 1")
    c.wait("window.__text !== null", timeout=30)


# ---- 1. three pages through «Зберегти PDF»
c.js("window.__added = 0; __add(3, 10).then(() => { window.__added = 1; }); 1")
c.wait("window.__added === 1", timeout=90)
check('0 the window starts as the person finds it: PDF A4, «Розпізнати текст» on, text language French, the big «Зберегти PDF» button',
      "scanState.pages.length === 3 && document.getElementById('scan-format').value === 'pdf-a4' && document.getElementById('scan-ocr').checked && document.getElementById('scan-ocr-lang').value === 'fra' && !document.getElementById('scan-save').hidden && !document.getElementById('scan-foot').hidden")
t0 = time.time()
save()
print('   3 pages recognised and saved in %.1f s' % (time.time() - t0), flush=True)
check('1 «Зберегти PDF» with three pages: one PDF, every page has all its lines to their ends, and only its own',
      "__saved.type === 'application/pdf' && __text.length === 3 && __complete(__text, 10) || JSON.stringify(__text.map(t => t.slice(-90)))")
check('1b while it works the bottom bar says «Розпізнавання тексту 1 з 3», «2 з 3», «3 з 3», in that order',
      "(want => want.every(w => __stages.includes(w)) && __stages.indexOf(want[0]) < __stages.indexOf(want[1]) && __stages.indexOf(want[1]) < __stages.indexOf(want[2]))([1, 2, 3].map(n => t('scanOcrBusy').replace('{n}', n).replace('{total}', 3))) || JSON.stringify(__stages)")
check('1c afterwards the buttons are back and enabled, the progress bar is gone, the recogniser is shut down',
      "!document.getElementById('scan-foot').hidden && document.getElementById('scan-export').hidden && !document.getElementById('scan-save').disabled && !document.getElementById('scan-shoot').disabled && scanPaddle === null && scanOcrWorker === null")

# ---- 2. a dense A4 page: neither its last lines nor its line ends are cut off
c.js(r"""window.__dense = null; (async () => { try {
  const W = 2480, H = 3508, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.font = '54px serif';
  const words = 'le petit prince regardait les étoiles chaque soir avant de dormir dans sa maison près de la mer'.split(' ');
  for (let i = 1; i <= 40; i++) { let s = '', k = i; while (x.measureText('D' + i + ' ' + s + ' ' + words[k % words.length] + ' end' + i).width < W - 360) { s = (s ? s + ' ' : '') + words[k % words.length]; k++; }
    x.fillText('D' + i + ' ' + s + ' end' + i, 180, 160 + i * 80); }
  const page = { id: 901, out: await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)), w: W, h: H, ocr: null };
  await scanOcrAll('fra', [page]);
  const text = page.ocr.words.map(w => w.t).join(' '), lost = [];
  for (let i = 1; i <= 40; i++) if (!new RegExp('\\bD' + i + '\\b').test(text) || !new RegExp('\\bend' + i + '\\b').test(text)) lost.push(i);
  const last = page.ocr.words.find(w => w.t === 'end40');
  window.__dense = { lost, words: page.ocr.words.length, lastY: last && last.y0 / H, lastX: last && last.x1 / W };
} catch (e) { window.__dense = { error: String(e) }; } })(); 1""")
check('2 a dense A4 page (40 full-width lines): every line is found, with its first and its last word',
      "!!__dense && !__dense.error && __dense.lost.length === 0 && __dense.words > 500 || JSON.stringify(__dense)", timeout=240)
check('2b ... and the last word of the last line sits where it is printed (bottom right), not cut off or moved',
      "__dense.lastY > 0.9 && __dense.lastY < 0.97 && __dense.lastX > 0.8 && __dense.lastX < 0.95 || JSON.stringify(__dense)")

# ---- 3. PP-OCRv6's Worker crashes on page 2
c.js(r"""window.__made = 0; window.Worker = function (url, opts) { const w = new __RealWorker(url, opts); if (!String(url).includes('scan-ocr-worker')) return w;
  if (++__made === 1) { const post = w.postMessage.bind(w); let pages = 0;
    w.postMessage = (m, tr) => { if (m.type === 'recognize' && ++pages === 2) { setTimeout(() => w.onerror && w.onerror(new ErrorEvent('error', { message: 'out of memory' })), 200); return; } post(m, tr); }; }
  return w; }; 1""")
save()
c.js("window.Worker = __RealWorker; 1")
check('3 the recogniser crashes on page 2: the save still ends, all three pages have all their text (page 2 by Tesseract, page 3 by a new PP-OCRv6)',
      "__complete(__text, 10) && __made === 2 && !!window.Tesseract && scanPaddleBroken === false || JSON.stringify({ made: __made, broken: scanPaddleBroken, text: __text.map(t => t.slice(-60)) })")

# ---- 4. PP-OCRv6's Worker stops answering (the phone killed it silently) — used to hang for ever at «2 з 3»
c.js(r"""window.__keepLimit = { ...SCAN_OCR_TIMEOUT }; SCAN_OCR_TIMEOUT.page = 4000;
window.__made = 0; window.Worker = function (url, opts) { const w = new __RealWorker(url, opts); if (!String(url).includes('scan-ocr-worker')) return w;
  if (++__made === 1) { const post = w.postMessage.bind(w); let pages = 0; w.postMessage = (m, tr) => { if (m.type === 'recognize' && ++pages === 2) return; post(m, tr); }; }
  return w; }; 1""")
t0 = time.time()
save(timeout=120)
c.js("window.Worker = __RealWorker; 1")
print('   save with a silent recogniser ended in %.1f s' % (time.time() - t0), flush=True)
check('4 a recogniser that stops answering on page 2 does not hold «2 з 3» for ever: after the page time limit Tesseract reads it and the PDF is saved with all three pages\' text',
      "__complete(__text, 10) && __made === 2 && __stages.some(s => s === t('scanOcrBusy').replace('{n}', 3).replace('{total}', 3)) || JSON.stringify({ made: __made, stages: __stages, text: __text.map(t => t.slice(-60)) })")

# ---- 5. Tesseract hangs on one page (PP-OCRv6 could not start on this phone, Tesseract reads the French pages)
c.js(r"""window.__realFor = scanOcrWorkerFor; window.__hung = 0; window.__keepBroken = scanPaddleBroken; scanPaddleBroken = true;
scanOcrWorkerFor = async lang => { const w = await __realFor(lang);
  if (!w.__wrapped) { const real = w.recognize.bind(w); w.__wrapped = true; w.recognize = (...a) => (++__hung === 2 ? new Promise(() => {}) : real(...a)); }
  return w; };
window.__ukMk = async (n) => { const cv = document.createElement('canvas'); cv.width = 1500; cv.height = 900; const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1500, 900); x.fillStyle = '#111'; x.font = '56px serif';
  x.fillText('Page ' + ['premiere', 'deuxieme', 'troisieme'][n - 1] + ' : bonjour', 90, 300); x.fillText('nous allons a la maison', 90, 500);
  return new File([await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92))], 'uk' + n + '.jpg', { type: 'image/jpeg', lastModified: 10 + n }); };
window.__keepPages = scanState.pages; scanState.pages = [];
window.__added = 0; (async () => { await scanAddFiles([await __ukMk(1), await __ukMk(2), await __ukMk(3)], false);
  const lang = document.getElementById('scan-ocr-lang'); lang.value = 'fra'; lang.dispatchEvent(new Event('change')); window.__added = 1; })(); 1""")
c.wait("window.__added === 1", timeout=60)
save(timeout=180)
c.js("scanOcrWorkerFor = __realFor; 1")
check('5 Tesseract (fallback) hangs on page 2: after the time limit that page is left without text, pages 1 and 3 keep theirs, the PDF is saved',
      "__text.length === 3 && /premiere/.test(__text[0]) && /maison/.test(__text[0]) && __text[1].trim() === '' && /troisieme/.test(__text[2]) && /maison/.test(__text[2]) || JSON.stringify(__text)")
check('5b ... the stuck Tesseract was shut down (a fresh one read page 3), nothing is left running',
      "scanOcrWorker === null && scanPaddle === null && __hung >= 2 || JSON.stringify({ worker: !!scanOcrWorker, paddle: !!scanPaddle, hung: __hung })")
c.js("Object.assign(SCAN_OCR_TIMEOUT, __keepLimit); 1")

c.js("scanPaddleBroken = __keepBroken; 1")

# ---- 6. no Ukrainian text language (owner 2026-12-02: «для української мови не потрібний рушій»)
check('6 «Мова тексту» offers French, English, German and Spanish only; the Ukrainian model is not shipped',
      "[...document.getElementById('scan-ocr-lang').options].map(o => o.value).join() === 'fra,eng,deu,spa' && fetch(SCAN_OCR_DIR + 'lang/ukr.traineddata.gz', { method: 'HEAD' }).then(r => r.status === 404)", timeout=10)
c.js("scanState.pages = __keepPages; (l => { l.value = 'fra'; l.dispatchEvent(new Event('change')); })(document.getElementById('scan-ocr-lang')); scanRenderList(); 1")

# ---- 7. more pages than SCAN_OCR_RECYCLE: the recogniser restarts after 8 pages and goes on
c.js("window.__keepPages = scanState.pages; scanState.pages = []; window.__added = 0; __add(9, 3).then(() => { window.__added = 1; }); 1")
c.wait("window.__added === 1", timeout=120)
c.js(r"""window.__made = 0; window.Worker = function (url, opts) { if (String(url).includes('scan-ocr-worker')) __made++; return new __RealWorker(url, opts); }; 1""")
t0 = time.time()
save(timeout=300)
c.js("window.Worker = __RealWorker; 1")
print('   9 pages recognised and saved in %.1f s' % (time.time() - t0), flush=True)
check('7 nine pages (more than the 8 after which the recogniser restarts for memory): every page has its three lines, the 9th too',
      "SCAN_OCR_RECYCLE === 8 && __text.length === 9 && __complete(__text, 3) && __made === 2 || JSON.stringify({ made: __made, text: __text.map(t => t.slice(-40)) })")
c.js("scanState.pages = __keepPages; scanRenderList(); 1")

# ---- 8. a page turned after recognition is read again
c.js("window.__rot = 0; (async () => { await scanOcrAll('fra', [scanState.pages[1]]); window.__oldOcr = scanState.pages[1].ocr; await scanRotatePage(scanState.pages[1], 90); window.__rot = 1; })(); 1")
c.wait("window.__rot === 1", timeout=120)
c.js("window.__saved = null; window.__done = 0; document.getElementById('scan-save').click(); (function tick() { if (!scanState.busy && __saved) window.__done = 1; else setTimeout(tick, 100); })(); 1")
c.wait("window.__done === 1", timeout=240)
c.js("window.__text = null; __pages(__saved).then(p => { window.__text = p; }); 1"); c.wait("window.__text !== null", timeout=30)
check('8 a page turned by 90° after it was recognised: its old words are not reused (they belonged to the old picture), the turned page is read again',
      "scanState.pages[1].rotation === 90 && scanState.pages[1].ocr !== __oldOcr && scanState.pages[1].ocr.out === scanState.pages[1].out && /fin2x1/.test(__text[1]) || JSON.stringify({ r: scanState.pages[1].rotation, text: __text[1].slice(0, 120) })")
c.js("(async () => { await scanRotatePage(scanState.pages[1], -90); window.__rot = 2; })(); 1"); c.wait("window.__rot === 2", timeout=60)

# ---- 9. «Відкрити в читалці» from the «▴» sheet
c.js("for (const p of scanState.pages) p.ocr = null; document.getElementById('scan-save-more').click(); 1")
check('9 «▴» opens the sheet with «Відкрити в читалці»', "!document.getElementById('scan-sheet').hidden && !document.getElementById('scan-open').hidden")
c.js("document.getElementById('scan-open').click(); 1")
check('9b «Відкрити в читалці»: the scanner closes, the reader opens the scan as a 3-page PDF with the words of page 1 in its text layer',
      "!scanIsOpen() && state.format === 'pdf' && state.pdfDoc && state.pdfDoc.numPages === 3 && [...document.querySelectorAll('.pdf-text-layer span')].some(s => /fin1x1/.test(s.textContent))", timeout=240)
c.js("window.__last = null; (async () => { const tc = await (await state.pdfDoc.getPage(3)).getTextContent(); window.__last = tc.items.map(i => i.str).join(' '); })(); 1")
check('9c ... and its last page has its words too, to the last line', "typeof __last === 'string' && /fin3x1\\b/.test(__last) && /fin3x10/.test(__last) || __last", timeout=30)

# ---- 10. «Розпізнати текст» off
c.js("openScanner(); (o => { o.checked = false; o.dispatchEvent(new Event('change')); })(document.getElementById('scan-ocr')); window.__made = 0; window.Worker = function (url, opts) { if (/scan-ocr-worker|tesseract/.test(String(url))) __made++; return new __RealWorker(url, opts); }; 1")
save(timeout=60)
c.js("window.Worker = __RealWorker; (o => { o.checked = true; o.dispatchEvent(new Event('change')); })(document.getElementById('scan-ocr')); 1")
check('10 with «Розпізнати текст» off the PDF has no text and no recogniser (PP-OCRv6 or Tesseract) is started',
      "__text.length === 3 && __text.every(t => t.trim() === '') && __made === 0 && !__stages.some(s => s.startsWith(t('scanOcrBusy').split('{n}')[0])) || JSON.stringify({ made: __made, stages: __stages })")

# ---- 11. text is recognised in the background, right after the photos (owner 2026-12-02, Android 10: «не міг перейти в рідер
# … мені потрібне розпізнавання тексту»): by the time «У читалку» is tapped the text is ready and the reader opens at once
c.js("openScanner(); scanState.pages = []; scanRenderList(); window.__added = 0; window.__exports = 0; window.__realAll = scanOcrAll; __add(2, 6).then(() => { window.__added = 1; }); 1")
c.wait("window.__added === 1", timeout=120)
check('11 without any save, both pages get their text in the background, one after the other; the header says «текст 2 з 2»',
      "scanState.pages.every(p => p.ocr && p.ocr.out === p.out && p.ocr.words.some(w => /fin2x6|fin1x6/.test(w.t))) && document.getElementById('scan-sub').textContent.endsWith(t('scanTextReady').replace('{n}', 2).replace('{total}', 2)) && !scanBg.running", timeout=240)
check('11b ... and with nothing left to read, the recogniser is shut down (its memory freed)', "!scanPaddle && !scanOcrWorker", timeout=10)
c.js("window.__t0 = performance.now(); document.getElementById('scan-open-top').click(); 1")
check('11c «У читалку» then opens the reader without recognising again (the 📋 trace: ready 2/2 before the export)',
      "!scanIsOpen() && state.format === 'pdf' && state.pdfDoc && state.pdfDoc.numPages === 2 && scanCameraReport().lastExport.steps.some(s => s[1] === 'ready before export 2/2') && !scanCameraReport().lastExport.steps.some(s => /^ocr \\d/.test(s[1])) || JSON.stringify(scanCameraReport().lastExport)", timeout=60)
c.js("""openScanner(); window.__shot = null; (async () => { scanState.pages.forEach(p => { p.ocr = null; }); scanBgOcrKick(0); await new Promise(r => setTimeout(r, 300));
  const before = !!scanBg.running; const input = document.getElementById('scan-camera-input'), real = input.click; input.click = () => window.dispatchEvent(new Event('blur'));
  document.getElementById('scan-shoot').click(); await new Promise(r => setTimeout(r, 300)); input.click = real;
  window.__shot = { before, after: !!scanBg.running, engine: !!scanPaddle || !!scanOcrWorker }; })(); 1""")
check('11d «📷» stops the background recognition and frees the recogniser (the camera needs the memory on a weak phone)',
      "!!__shot && __shot.before && !__shot.after && !__shot.engine || JSON.stringify(__shot)", timeout=60)
c.js("window.dispatchEvent(new Event('focus')); 1")   # back from the camera without a shot
check('11e ... and picks up again when the person comes back from the camera', "scanState.pages.every(p => p.ocr && p.ocr.out === p.out)", timeout=240)

# ---- 12. the engine is kept on the phone (owner 2026-12-02: «чому рушій не завантажити один раз і назавжди»)
check('12 after a recognition the engine and models are stored in their own cache (not the app shell cache that updates clear)',
      "caches.open('reader-scan-ocr').then(c => c.keys()).then(k => ['ort-wasm-simd-threaded.wasm', 'config.json', 'det.onnx', 'rec.onnx'].every(n => k.some(r => r.url.endsWith('/' + n))) || k.map(r => r.url))", timeout=30)
c.js("scanBgOcrStop(true).then(() => scanOcrStop()); 1"); time.sleep(1)
c.call('Network.enable')
c.call('Network.setBlockedURLs', urls=['*ort-wasm-simd-threaded.wasm*', '*pp-ocrv6-tiny/*'])
c.js("""window.__off = null; (async () => { const p = scanState.pages[0]; p.ocr = null;
  try { await scanOcrAll('fra', [p]); window.__off = { words: (p.ocr && p.ocr.words || []).length, from: scanCameraReport().ocrEngine, tess: !!p.ocr && scanPaddleBroken }; }
  catch (e) { window.__off = { error: String(e) }; } })(); 1""")
check('12b with the network blocked for the engine files, a page is still read by PP-OCRv6 from the stored copy (📋: ocrEngine «stored»)',
      "!!__off && __off.words > 5 && __off.from === 'stored' && !__off.tess || JSON.stringify(__off)", timeout=240)
c.call('Network.setBlockedURLs', urls=[])

# ---- 13. «12 photos and the engine hung» (owner 2026-12-02)
c.js("""window.__bg = null; (async () => { const real = scanOcrPage; let calls = 0;
  try { localStorage.removeItem(SCAN_BG_TRACE_KEY); openScanner(); scanState.pages.forEach(p => { p.ocr = null; p.bgOcrFailed = null; });
    scanOcrPage = async () => { calls++; throw new Error('engine gone'); };          // the recogniser keeps failing
    scanBgOcrKick(0); await new Promise(r => setTimeout(r, 2500));
    window.__bg = { calls, paused: scanBg.paused, running: !!scanBg.running, trace: scanCameraReport().bgOcr };
  } catch (e) { window.__bg = { error: String(e) }; } finally { scanOcrPage = real; } })(); 1""")
check('13 a recogniser that fails twice in a row stops the background work (no 2-3 minutes per page for every page); 📋 bgOcr says so',
      "!!__bg && __bg.calls === 2 && __bg.paused && !__bg.running && __bg.trace.some(s => s[1] === 'paused') && __bg.trace.some(s => /failed after/.test(s[1])) || JSON.stringify(__bg)", timeout=15)
c.js("closeScanner(true); openScanner(); 1")
check('13a reopening the scanner tries again', "!scanBg.paused && scanState.pages.every(p => !p.bgOcrFailed)")
c.js("""window.__settle = null; (async () => { const real = scanOcrPage;
  try { scanBgOcrStop(true); scanState.pages.forEach(p => { p.ocr = null; });
    scanOcrPage = () => new Promise(() => {});                                       // a page the background started never finishes
    scanBgOcrKick(0); await new Promise(r => setTimeout(r, 300));
    const started = !!scanBg.running, run = scanExport('open'); await new Promise(r => setTimeout(r, 600));
    const btn = document.getElementById('scan-skip-ocr'), shown = !btn.hidden;
    btn.click(); await run;
    window.__settle = { started, shown, open: scanIsOpen(), fmt: state.format, steps: scanCameraReport().lastExport.steps.map(s => s[1]) };
  } catch (e) { window.__settle = { error: String(e) }; } finally { scanOcrPage = real; } })(); 1""")
check('13b «Skip text recognition» is there while the export waits for the page the background started, and opens the reader',
      "!!__settle && __settle.started && __settle.shown && !__settle.open && __settle.fmt === 'pdf' && __settle.steps.includes('ocr skipped') || JSON.stringify(__settle)", timeout=60)
c.js("""window.__free = null; openScanner(); (async () => { scanState.pages.forEach(p => { p.ocr = null; p.bgOcrFailed = null; }); scanBgOcrKick(0);
  for (let i = 0; i < 100 && !scanPaddle; i++) await new Promise(r => setTimeout(r, 100));
  const had = !!scanPaddle; await scanAddFiles([await __mk(9, 3)], false);
  window.__free = { had, trace: scanCameraReport().bgOcr.map(s => s[1]) }; })(); 1""")
check('13c new photos free the recogniser first (photos and recognition together do not fit a weak phone\'s memory)',
      "!!__free && __free.had && __free.trace.some(s => /recogniser freed/.test(s)) || JSON.stringify(__free)", timeout=120)
c.js("scanStatusEngine('loading'); 1")
check('13d while the engine loads, the header says so instead of a «text 0 of N» that looks stuck', "document.getElementById('scan-sub').textContent.endsWith(t('scanEngineLoading'))")
c.js("scanStatusEngine('stored'); 1")

# ---- 14. the recognition light (owner 2026-12-02: red and blinking while the text is read, green when every page is done)
c.js("openScanner(); scanBgOcrStop(true); scanState.pages.forEach(p => { p.ocr = null; p.bgOcrFailed = null; }); scanSyncHeader(); scanBgOcrKick(0); 1")
check('14 while pages are being read the light next to «text n of N» blinks red',
      "(l => !l.hidden && l.dataset.state === 'busy' && getComputedStyle(l).backgroundColor === 'rgb(229, 51, 42)' && getComputedStyle(l).animationName === 'scan-led-blink' && l.getAttribute('aria-label') === t('scanLedBusy'))(document.getElementById('scan-ocr-led'))")
check('14b when the text of every page is ready it is steady green',
      "(l => !l.hidden && l.dataset.state === 'done' && getComputedStyle(l).backgroundColor === 'rgb(31, 179, 74)' && getComputedStyle(l).animationName === 'none' && l.getAttribute('aria-label') === t('scanLedDone'))(document.getElementById('scan-ocr-led'))", timeout=300)
c.js("scanState.pages[0].ocr = null; scanBg.paused = true; scanSyncHeader(); 1")
check('14c recognition stopped after failures: steady red, not blinking', "(l => l.dataset.state === 'stopped' && getComputedStyle(l).animationName === 'none')(document.getElementById('scan-ocr-led'))")
c.js("scanBg.paused = false; (o => { o.checked = false; o.dispatchEvent(new Event('change')); })(document.getElementById('scan-ocr')); 1")
check('14d with «Recognise text» off there is no light', "document.getElementById('scan-ocr-led').hidden")
c.js("(o => { o.checked = true; o.dispatchEvent(new Event('change')); })(document.getElementById('scan-ocr')); 1")
c.js("scanSaveFile = __realSave; closeScanner(true); 1")
# Suites of one CI shard share the browser profile: leave no ~21 MB of OCR models behind for a later suite that measures
# storage (game_listen_browser.py 5c expects an empty «cache» group; red on PR #565 when the shards shifted).
c.js("window.__ocrGone = 0; caches.delete('reader-scan-ocr').then(() => { window.__ocrGone = 1; }); 1"); c.wait("window.__ocrGone === 1", timeout=10)
print('ALL SCANNER OCR CHECKS PASSED')
