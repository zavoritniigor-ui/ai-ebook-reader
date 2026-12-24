# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Every opening of a PDF fits the screen (owner, 2026-12-20: «будь-яке відкриття книжки чи окремо якогось файла мусить
відкриватися до розміру екрану», chosen «Автоматично»). Before, a pinch zoom in one book was stored for all of them, and
the next book opened enlarged, wider than the screen. Now «Масштаб сторінки PDF» → «Автоматично» (the default): an upright
screen shows the page's width, a wide one the whole page; a pinch lasts for that book only; a fit picked by hand stays."""
import base64, json, os, time
from browser_cdp import CDP
from pdf_audit_fixtures import pdf_document

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)


def size(w, h):
    c.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=w < 1000)


def check(name, expression, timeout=0):
    deadline = time.monotonic() + timeout
    result = c.js(expression)
    while result is not True and time.monotonic() < deadline:
        time.sleep(.2); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


PDF = base64.b64encode(pdf_document([{'lines': [(f'Page {n}. Le texte de la page.', 40, 740, 14)]} for n in range(1, 4)])).decode()
stamp = [40]
def open_pdf():
    stamp[0] += 1
    c.js("window.__ok = 0; openBookFile(new File([Uint8Array.from(atob(%s), ch => ch.charCodeAt(0))], 'fit-%d.pdf', {type: 'application/pdf', lastModified: %d})).then(() => { window.__ok = 1; }); 1"
         % (json.dumps(PDF), stamp[0], stamp[0]))
    c.wait("window.__ok === 1 && state.format === 'pdf' && !!pdfPageWrappers[1] && pdfPageWrappers[1].offsetWidth > 0", timeout=30)
    time.sleep(0.8)


PAGE_WIDTH_FITS = "Math.abs(pdfPageWrappers[1].offsetWidth - pdfContainerAvailWidth()) <= pdfContainerAvailWidth() * 0.04"
PAGE_HEIGHT_FITS = "(() => { const h = pdfPageWrappers[1].offsetHeight, box = els.container.clientHeight; return h <= box && h >= box * 0.8 || [h, box].join(); })()"

size(800, 1100)
c.call('Page.navigate', url=URL)
c.wait("document.readyState === 'complete' && typeof openBookFile === 'function'", timeout=30)
# The last book was pinched to 250 % (what the reader stored before this change).
c.js("localStorage.clear(); writeStored('reader_pdf_scale', 2.5); writeStored('reader_pdf_fit', 'free'); state.pdfFit = 'free'; state.pdfScale = 2.5; 1")
open_pdf()
check('1 after a pinch in another book, a new PDF opens at the screen\'s width (upright), «Автоматично» in the menu',
      f"state.pdfFit === 'auto' && document.getElementById('pdf-fit').value === 'auto' && {PAGE_WIDTH_FITS} || [state.pdfFit, pdfPageWrappers[1].offsetWidth, pdfContainerAvailWidth()].join()")
c.js("setPdfScale(pdfBaseScale() * 3); 1"); time.sleep(1)
check('2 a zoom inside the book still works (free)', "state.pdfFit === 'free' && pdfPageWrappers[1].offsetWidth > pdfContainerAvailWidth() * 1.5 || [state.pdfFit, pdfPageWrappers[1].offsetWidth].join()", timeout=5)
open_pdf()
check('3 ... and lasts for that book only: the next opening fits the screen again', f"state.pdfFit === 'auto' && {PAGE_WIDTH_FITS} || [state.pdfFit, pdfPageWrappers[1].offsetWidth, pdfContainerAvailWidth()].join()")
size(1300, 800)
c.js("pdfOnComputer = () => false; 1")   # a tablet; the computer's own page size: tests/reading_minuses_browser.py
open_pdf()
check('4 a wide screen (tablet lying): the whole page is on the screen', PAGE_HEIGHT_FITS)
c.js("const s = document.getElementById('pdf-fit'); s.value = 'width'; s.dispatchEvent(new Event('change')); 1")
open_pdf()
check('5 a fit picked by hand («По ширині») is what every next opening uses', f"state.pdfFit === 'width' && {PAGE_WIDTH_FITS} && pdfPageWrappers[1].offsetHeight > els.container.clientHeight || [state.pdfFit, pdfPageWrappers[1].offsetWidth, pdfPageWrappers[1].offsetHeight].join()")
check('6 «Автоматично» is in the menu in every interface language', "['uk','en','fr','ru','zh','ko','hi','ga','es'].every(l => I18N.mFitAuto && I18N.mFitAuto[l]) && !!I18N_AR.mFitAuto")
print('ALL PASS')
