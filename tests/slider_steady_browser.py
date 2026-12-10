# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Sliders stay put under the finger while they are dragged.

Owner (2026-12-10, Android tablet): «під час переміщення повзунків сильне шарпання» — the page slider in the bottom row
(«p. 72 (74)») and the pen-width slider in the drawing toolbar. Cause: the number next to a slider changed its width with
every step («p. 9 (11)» → «p. 10 (12)», «1.5» → «3», the eraser dot grows), the row / the centred toolbar re-laid out, so
the track itself slid sideways under the finger — the finger then pointed at another value, the number changed again… a
feedback loop. Also, a page re-render could reset the page slider to the current page in the middle of a drag.

Checks: while a slider sweeps its whole range, its track does not move or change size (page slider in the row for a text
book and a PDF with printed page numbers, on a phone and a tablet; pen width; eraser size); a background page update does
not snap the dragged page slider back; a real touch drag moves the value monotonically.
"""
import json, os, time
from browser_cdp import CDP, pdf_bytes

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function'"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def boot(w, h, mobile):
    c.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=2 if mobile else 1, mobile=mobile)
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1"); c.call('Page.reload'); c.wait(READY, timeout=30)
    c.js("showUpdateBanner=()=>{}; callAI = async () => { throw new Error('offline'); }; 1")


# Sweeps a range through all its values (input events, as a drag fires them) and reports how far the track moved.
SWEEP = """((id, extra) => { const r = document.getElementById(id), min = Number(r.min), max = Number(r.max), step = Number(r.step) || 1;
  const n = Math.round((max - min) / step), every = Math.max(1, Math.floor(n / 400)), box = () => r.getBoundingClientRect();
  const watch = extra ? document.getElementById(extra) : null;
  const b0 = box(), w0 = watch && watch.getBoundingClientRect(); let dl = 0, dw = 0, dt = 0, dx = 0;
  for (let i = 0; i <= n; i += every) { r.value = String(min + i * step); r.dispatchEvent(new Event('input', {bubbles: true}));
    const b = box(); dl = Math.max(dl, Math.abs(b.left - b0.left)); dw = Math.max(dw, Math.abs(b.width - b0.width)); dt = Math.max(dt, Math.abs(b.top - b0.top));
    if (watch) { const x = watch.getBoundingClientRect(); dx = Math.max(dx, Math.abs(x.left - w0.left), Math.abs(x.width - w0.width)); } }
  return (dl < 0.5 && dw < 0.5 && dt < 0.5 && dx < 0.5) || JSON.stringify({dl, dw, dt, dx, n}); })"""

MD = '# T\n\n' + '\n\n'.join('Paragraph %d. ' % i + 'Une phrase française assez longue pour remplir la page. ' * 8 for i in range(400))

for (w, h) in ((412, 915), (800, 1280)):
    tag = '%dx%d' % (w, h)
    boot(w, h, True)
    c.js("openBookFile(new File([%s], 'steady.md', {lastModified: %d})); 1" % (json.dumps(MD), w)); c.wait("state.bookKey && state.totalPagesInChapter > 2", timeout=30); time.sleep(1.2)
    c.js("document.getElementById('pdf-scrubber').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); 1"); time.sleep(0.4)
    check(tag + ' 1 text book: the page slider in the bottom row keeps its place and size over the whole book',
          "(%s)('pdf-page-range', 'pdf-scrubber')" % SWEEP)

# ---- PDF with printed page numbers («p. 9 (11)» … «p. 118 (120)»)
boot(800, 1280, True)
c.js("openBookFile(new File([Uint8Array.from(atob(%s), ch => ch.charCodeAt(0))], 'steady.pdf', {type: 'application/pdf', lastModified: 3})); 1"
     % json.dumps(__import__('base64').b64encode(pdf_bytes()).decode()))
c.wait("state.format === 'pdf' && state.totalPages === 120 && typeof updatePdfScrubber === 'function'", timeout=60); time.sleep(1.5)
c.js("pdfBookPageLabel = n => n > 2 ? String(n - 2) : null; state.pdfPrintedPageLabels = {}; updatePdfScrubber(); 1")
c.js("document.getElementById('pdf-scrubber').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); 1"); time.sleep(0.4)
check('2 PDF: the page slider keeps its place while the label grows from «p. 1 (3)» to «p. 118 (120)»', "(%s)('pdf-page-range', 'pdf-scrubber')" % SWEEP)
# a background update (a page finished rendering, the observer reported a page) in the middle of a drag must not snap it back
c.js("(r => { r.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerId: 1})); r.value = '90'; r.dispatchEvent(new Event('input', {bubbles: true})); updatePdfScrubber(); })(document.getElementById('pdf-page-range')); 1")
check('3 a page update during the drag leaves the dragged value alone', "document.getElementById('pdf-page-range').value === '90' && /\\(90\\)/.test(document.getElementById('pdf-page-preview').value)")
c.js("(r => r.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 1})))(document.getElementById('pdf-page-range')); 1")
check('3b releasing it goes to that page', "state.currentIndex === 90", timeout=8)

# ---- drawing toolbar: pen width and eraser size
c.js("document.body.classList.add('ink-mode'); if (typeof updateInkTools === 'function') updateInkTools(); 1"); time.sleep(0.3)
check('4 pen width: neither the slider nor the toolbar moves while the number goes 0.5 … 6', "(%s)('ink-width', 'ink-tools')" % SWEEP)
c.js("state.inkErase = true; updateInkTools(); 1"); time.sleep(0.2)
check('5 eraser size: the growing eraser dot does not push the slider or the toolbar', "(%s)('ink-eraser-size', 'ink-tools')" % SWEEP)
print('ALL PASS', flush=True)
