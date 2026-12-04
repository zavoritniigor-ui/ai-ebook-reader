# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Contents of a PDF without its own outline (headings read from the page): every entry must land on its page,
and the page counter must name that same page, not the next one.

Uses the shipped demo textbook (media/demo-textbook). Before: «Bonjour!» (page 1) and the second «Phonétique» (page 5)
showed the counter of the next page, because the destination sat at 15% of the view and the counter follows the
middle of the view.
"""
import base64, json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PDF = os.path.join(ROOT, 'media/demo-textbook/francais-interactif-chapter-1.pdf')

c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1200, height=900, deviceScaleFactor=1, mobile=False)
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert")
c.js("persistCriticalState = () => {}; localStorage.clear(); showUpdateBanner = () => {}; document.getElementById('sw-update-banner')?.remove()")
c.call('Page.reload')
c.wait("document.readyState==='complete' && !document.body.inert && typeof navigateToPdfPage==='function'")
c.js("localStorage.clear(); if (typeof setPdfScale === 'function') setPdfScale(1); state.pdfScale = 1; state.pdfFit = 'fit'; window.__readerNoWelcome = true; 1")

with open(PDF, 'rb') as f:
    b64 = base64.b64encode(f.read()).decode()
c.js("if (typeof pdfContinuousReady !== 'undefined') pdfContinuousReady = false;")
c.js(f"""(() => {{
  const bytes = Uint8Array.from(atob({b64!r}), c=>c.charCodeAt(0));
  const file = new File([bytes], 'demo.pdf', {{type:'application/pdf'}});
  const dt = new DataTransfer(); dt.items.add(file);
  document.getElementById('file-upload').files = dt.files;
  document.getElementById('file-upload').dispatchEvent(new Event('change'));
}})()""")
c.wait("state.format==='pdf' && pdfContinuousReady && !!state.pdfDoc", timeout=60)
c.wait("!!state.pdfOutline && state.pdfOutline.length > 0", timeout=90)
time.sleep(4)

entries = c.js("""JSON.stringify((function flat(items, out){ for (const it of items || []) { out.push({t: it.title, p: it.pageIndex}); flat(it.items, out); } return out; })(state.pdfOutline, []))""")
entries = json.loads(entries)
assert entries, 'no contents entries'
bad = []
for i, ent in enumerate(entries):
    c.js(f"document.querySelectorAll('.pdf-outline-item')[{i}].click(); 1")
    time.sleep(0.8)
    got = c.js("state.currentIndex")
    if got != ent['p']:
        bad.append((ent['t'], ent['p'], got))
print('entries:', len(entries), 'mismatches:', bad)
assert not bad, bad
print('PASS every contents entry lands on its page and the counter names that page')
print('ALL PDF CONTENTS JUMP CHECKS PASSED')
