# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Contents and internal links of FB2 books (Word/FB2/HTML share the same chapter code).

Checked on a synthetic FB2 with three titled sections and a notes body:
- every titled section starts its own contents entry (FB2 wraps a section in <div>, which the splitter used to miss);
- a contents entry opens the chapter that holds its title;
- a note link «#book-n1» opens the chapter that holds the note, on the page of the note itself (it did nothing before:
  the link handler ran only for EPUB).
"""
import base64, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')

para = ''.join(f'<p>Paragraph {i} filler text for the chapter, long enough to take space on the page.</p>' for i in range(60))
FB2 = ('<?xml version="1.0" encoding="utf-8"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">'
       '<description><title-info><book-title>T</book-title><lang>en</lang></title-info></description><body>'
       '<section><title><p>Alpha title</p></title><p>Alpha intro see note <a l:href="#n1" type="note">[1]</a>.</p>' + para + '</section>'
       '<section><title><p>Beta title</p></title><p>Beta text.</p>' + para + '</section>'
       '<section><title><p>Gamma title</p></title><p>Gamma text.</p>' + para + '</section>'
       '</body><body name="notes"><title><p>Notes</p></title>'
       '<section id="n1"><title><p>1</p></title><p>The note text for note one.</p></section></body></FictionBook>')

c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1200, height=900, deviceScaleFactor=1, mobile=False)
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert")
c.js("persistCriticalState = () => {}; localStorage.clear(); showUpdateBanner = () => {}; document.getElementById('sw-update-banner')?.remove()")
c.call('Page.reload')
c.wait("document.readyState==='complete' && !document.body.inert && typeof goToDocAnchor==='function'")
c.js("localStorage.clear(); window.__readerNoWelcome = true; 1")


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.monotonic() + timeout
    while result is not True and time.monotonic() < deadline:
        time.sleep(0.1)
        result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({f: state.format, cur: state.currentIndex, total: state.totalPages, toc: [...els.toc.children].map(l => l.textContent)})"))
    print('PASS', name)


b64 = base64.b64encode(FB2.encode('utf-8')).decode()
c.js(f"""(() => {{
  const bytes = Uint8Array.from(atob({b64!r}), c=>c.charCodeAt(0));
  const file = new File([bytes], 'contents.fb2', {{type:'application/xml'}});
  const dt = new DataTransfer(); dt.items.add(file);
  document.getElementById('file-upload').files = dt.files;
  document.getElementById('file-upload').dispatchEvent(new Event('change'));
}})()""")
check('1 FB2 opens with one contents entry per titled section (plus notes)',
      "state.format==='txt' && !!state.docChapters && state.docChapters.length >= 5 && els.toc.children.length === state.docChapters.length", timeout=40)

# index of the chapter that holds a given text (first chapter whose text starts with it)
FIND = "(text) => state.docChapters.findIndex(h => { const t = document.createElement('template'); t.innerHTML = h; return t.content.textContent.trim().startsWith(text); })"
gamma = c.js(f"({FIND})('Gamma title')")
check('2 the Gamma section starts a chapter of its own', f"{gamma} > 0 && {gamma} < state.docChapters.length")
c.js(f"els.toc.children[{gamma}].click(); 1")
time.sleep(0.8)
check('3 a contents entry opens the chapter that starts with its title',
      "state.currentIndex === %d && els.pages.textContent.trim().startsWith('Gamma title')" % gamma, timeout=5)

c.js("els.toc.children[0].click(); 1")
time.sleep(0.8)
check('4 the note link is in the first chapter', "state.currentIndex === 0 && !!els.pages.querySelector('a[href=\"#book-n1\"]')", timeout=5)
note_chapter = c.js(f"({FIND})('1')")
check('5 the note lives in a later chapter', f"{note_chapter} > 0", timeout=2)
c.js("els.pages.querySelector('a[href=\"#book-n1\"]').click(); 1")
time.sleep(1.5)
check('6 tapping the note link opens the chapter that holds the note',
      "state.currentIndex === %d && document.getElementById('book-n1') && els.pages.contains(document.getElementById('book-n1'))" % note_chapter, timeout=8)
check('7 the note is on the page that is shown',
      "(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('book-n1')); return pageIndexForRange(r) === state.pageInChapter; })()", timeout=5)
print('ALL FB2 CONTENTS/LINK CHECKS PASSED')
