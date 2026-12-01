"""Visible return controls and the direct photo → PDF reader path, including retries.

Use touch hit-testing so a hidden or covered button cannot pass by calling click().
OCR fidelity is covered separately by scanner_ocr_browser.py.
"""
import os
from browser_cdp import CDP

c = CDP()
c.call('Page.enable')
c.call('Runtime.enable')
c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=412, height=915, deviceScaleFactor=2, mobile=True)
c.call('Page.navigate', url=os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html'))
READY = "document.readyState==='complete' && !document.body.inert && typeof openScanner==='function'"
c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
c.call('Page.reload')
c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; openScanner(); 1")


def check(name, expression):
    result = c.js(expression)
    assert result is True, (name, result)
    print('PASS ' + name, flush=True)


def tap(element_id):
    point = c.js("""(() => { const el = document.getElementById(%r), r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return r.width > 0 && r.height > 0 && x > 0 && x < innerWidth && y > 0 && y < innerHeight &&
        el.contains(document.elementFromPoint(x, y)) ? [x, y] : null; })()""" % element_id)
    assert point, ('button is hidden, covered or outside the viewport', element_id)
    c.touch_tap(*point)


check('empty scanner has no reader action', "scanEl('scan-open-reader').hidden")
c.js("""window.__added = false; (async () => {
 const cv = document.createElement('canvas'); cv.width = 900; cv.height = 1200;
 const ctx = cv.getContext('2d'); ctx.fillStyle = 'white'; ctx.fillRect(0,0,900,1200);
 ctx.fillStyle = 'black'; ctx.font = '40px serif'; ctx.fillText('Bonjour, voici la page.',60,120);
 const file = new File([await scanBlob(cv,'image/jpeg',.9)],'page.jpg',{type:'image/jpeg'});
 const dt = new DataTransfer(); dt.items.add(file);
 const input = scanEl('scan-gallery-input'); input.files = dt.files; input.dispatchEvent(new Event('change'));
 while (scanState.busy) await new Promise(r => setTimeout(r,50)); window.__added = true;
})().catch(e => { window.__error = String(e); }); 1""")
c.wait('window.__added', timeout=30)
check('import immediately exposes the reader action, with OCR still on by default',
      "scanState.pages.length===1 && !scanEl('scan-open-reader').hidden && scanEl('scan-ocr').checked && scanEl('scan-open-reader').textContent===t('scanOpen')")

# Keep both footer actions reachable on narrow phones, tablets and landscape screens, in either theme.
for width, height in [(320, 568), (412, 915), (831, 1029), (915, 412)]:
    c.call('Emulation.setDeviceMetricsOverride', width=width, height=height, deviceScaleFactor=1, mobile=True)
    for dark in [False, True]:
        c.js("document.body.dataset.theme=%r; 1" % ('dark' if dark else 'light'))
        check('reader and settings remain visible at %sx%s (dark=%s)' % (width, height, dark), """['scan-open-reader','scan-save-more'].every(id => {
          const el=scanEl(id),r=el.getBoundingClientRect();return r.width>=40&&r.height>=40&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })""")
c.call('Emulation.setDeviceMetricsOverride', width=412, height=915, deviceScaleFactor=2, mobile=True)
c.js("document.body.dataset.theme='light'; 1")
tap('scan-look-btn')
tap('scan-panel-back')
check('Look has a touchable Back that restores the tools without losing the photo',
      "scanIsOpen() && !scanState.panel && !scanEl('scan-tools').hidden && scanState.pages.length===1")
tap('scan-look-btn')
# Choose a different look, then return with the visible Back.
c.js("document.querySelector('#scan-all [data-filter=gray]').click(); 1")
c.wait("!scanState.busy && scanState.pages[0].filter==='gray'", timeout=30)
tap('scan-panel-back')
check('the chosen look is retained after Back', "scanState.pages[0].filter==='gray' && !scanState.panel && !scanEl('scan-tools').hidden")
tap('scan-order-btn')
tap('scan-panel-back')
check('Order has the same visible Back', "!scanState.panel && scanEl('scan-order-row').hidden && !scanEl('scan-tools').hidden")
tap('scan-save-more')
c.wait("!scanEl('scan-sheet').hidden")
c.js("scanEl('scan-format').value='pdf-letter'; scanEl('scan-format').dispatchEvent(new Event('change')); 1")
c.js("(() => { const panel=document.querySelector('.scan-sheet-panel'); panel.scrollTop=panel.scrollHeight; })(); 1")
tap('scan-sheet-back')
check('settings Back keeps the selected format and returns focus to its opener',
      "scanIsOpen() && scanEl('scan-sheet').hidden && scanEl('scan-format').value==='pdf-letter' && document.activeElement===scanEl('scan-save-more')")

# Opening before a photo finishes must be visible immediately, and closing cancels that pending action.
c.js("""scanEl('scan-ocr').checked=false; window.__opens=0; window.__realOpen=openBookFile;
 openBookFile=async f=>{ __opens++; return __realOpen(f); }; scanState.busy=true; 1""")
tap('scan-open-reader')
check('a tap during processing is acknowledged and duplicate taps are disabled',
      "!!scanState.exportWaiting && scanEl('scan-open-reader').disabled && scanEl('scan-open-reader-label').textContent===t('scanPreparing') && scanEl('scan-open-reader').getAttribute('aria-busy')==='true'")
c.js("closeScanner(true); openScanner(); scanState.busy=false; 1")
c.wait('!scanState.exportWaiting')
check('closing and reopening cancels the old pending transition', "scanIsOpen() && __opens===0 && !scanEl('scan-open-reader').disabled")

# An export error used to keep the status line marked busy (and therefore invisible).
c.js("window.__make=scanMakeFile; scanMakeFile=async()=>{throw new Error('test failure');}; 1")
tap('scan-open-reader')
c.wait('!scanState.busy && !scanState.exportWaiting')
check('a failed export shows a visible error and permits retry', """(() => {
 const s=scanEl('scan-status'),r=s.getBoundingClientRect(); return scanIsOpen() && __opens===0 && s.textContent===t('scanFailed') &&
 getComputedStyle(s).display!=='none' && r.height>0 && r.bottom<=innerHeight && !scanEl('scan-open-reader').disabled;
})()""")
c.js("scanMakeFile=__make; scanState.busy=true; 1")
tap('scan-open-reader')
c.js("scanExport('open'); setTimeout(()=>{scanState.busy=false;},200); 1")
c.wait("!scanIsOpen() && !state.bookOpening && state.format==='pdf' && state.totalPages===1 && !!state.pdfDoc", timeout=30)
check('one tap waits for processing, then really opens the PDF once', "__opens===1 && !scanState.busy && !scanState.exporting && !scanState.exportWaiting")
check('the reader uses the selected Letter format', "state.pdfDoc.getPage(1).then(p=>Math.abs(p.view[2]-612)<.5 && Math.abs(p.view[3]-792)<.5)")
c.wait("listShelfBooks('scan').then(s=>s.some(x=>x.key===state.bookKey && x.kind==='scan'))", timeout=10)
check('the opened scan is kept in My scans', "listShelfBooks('scan').then(s=>s.some(x=>x.key===state.bookKey && x.kind==='scan'))")
c.js('openBookFile=__realOpen; 1')
print('ALL SCANNER NAVIGATION CHECKS PASSED', flush=True)
