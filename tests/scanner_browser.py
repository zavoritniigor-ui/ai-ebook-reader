# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Document scanner (js/scanner.js): photo → sheet edges → straightened page → enhanced → PDF / JPG / PNG, print, share, save.

Owner (2026-10-30): «застосунок сканер, який з фото робить зручні формати для друку».

The «photo» is drawn in the page: a white sheet (3:4, with lines of «text») photographed at an angle — a perspective-distorted
quadrilateral on a dark table, with a shadow across it — saved as JPEG.
Checks: the menu row, the start-screen button and the ✦ wheel open the scanner; a new page's frame is the whole photo (automatic
edge finding was removed, owner 2026-11-01; the frame is then set by hand as in the editor); the straightened page has the sheet's proportions; «Document» makes the shadowed paper white and keeps the text
dark; «B/W» gives black and white only; corners can be dragged in the editor and Done re-renders the page; rotation swaps the
sides; pages can be reordered and deleted; a photo that is not an image is reported and skipped; a photo that fails is retried smaller, and the message says why (not an image / HEIC / out of memory); the PDF (A4 and «photo size»)
is a real PDF that the reader opens with the right page count and page size; several JPGs come as a ZIP, one PNG as a PNG file;
nothing is sent over the network; Escape / Android Back close the editor first, then the scanner.
Selection (2026-11-01): tick boxes on the cards; filter / rotate / delete / export act on the ticked pages (all when none);
several pages per A4 / Letter sheet (1, 2, 4, 6, 9) in the PDF and in print.
Memory (2026-11-01, «сканер лягає, коли додати багато фото»): the straightening reads only the sheet's box and frees the
photo at once; the recogniser is shut down after a PDF's pages are read; the PDF takes each page's JPEG Blob as is.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(120)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=412, height=915, deviceScaleFactor=2, mobile=True)
READY = "document.readyState==='complete' && !document.body.inert && typeof openScanner==='function'"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.2); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1"); c.call('Page.reload'); c.wait(READY, timeout=30)
c.js("""showUpdateBanner=()=>{}; window.showSaveFilePicker = undefined; window.__net = []; const realFetch = window.fetch; window.fetch = (u, o) => { window.__net.push(String(u) + (o && o.body != null ? ' +body' : '') + (o && o.method && o.method !== 'GET' ? ' ' + o.method : '')); return realFetch(u, o); }; 1""")

# ---- the three ways in
check('1 the scanner is a tile on top of the menu, always in view (variant C, 2026-12-03), and opens it',
      "(() => { const row = document.getElementById('btn-scanner'); const ok = row.closest('#menu-main .menu-tiles') !== null; row.click(); const open = scanIsOpen(); closeScanner(); return ok && open; })()")
check('1b ... and the start-screen button', "(() => { document.getElementById('home-scanner').click(); const open = scanIsOpen(); closeScanner(); return open; })()")
check('1c ... and the ✦ wheel has a Scanner action', "!!document.querySelector('.qm-item[data-action=\"btn-scanner\"]')")
c.js("openScanner(); 1"); time.sleep(0.3)
check('1d empty: the hint shows, no output buttons yet', "!document.getElementById('scan-empty').hidden && document.getElementById('scan-out').hidden")

# ---- the «photo»: 2000x1500 table, a 3:4 sheet seen at an angle, a shadow across it, lines of text
QUAD = [[0.30, 0.10], [0.72, 0.16], [0.68, 0.92], [0.26, 0.86]]
c.js("""window.__photo = async (quad, name) => { const W = 2000, H = 1500, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  x.fillStyle = '#3a3530'; x.fillRect(0, 0, W, H);
  const P = quad.map(([a, b]) => [a * W, b * H]);
  // the sheet: draw a flat 600x800 page, then map it with a homography (the app's own maths would make the test circular, so pixels are mapped here by bilinear blending of the corners)
  const page = document.createElement('canvas'); page.width = 600; page.height = 800; const p = page.getContext('2d');
  p.fillStyle = '#fbfaf6'; p.fillRect(0, 0, 600, 800); p.fillStyle = '#111';
  for (let i = 0; i < 22; i++) p.fillRect(60, 80 + i * 30, 480 - (i % 4) * 40, 10);
  p.fillStyle = '#c62828'; p.fillRect(380, 690, 150, 70); p.fillStyle = '#1565c0'; p.fillRect(70, 700, 120, 40);   // a red stamp and a blue marker
  const src = p.getImageData(0, 0, 600, 800).data, img = x.getImageData(0, 0, W, H), d = img.data;
  for (let v = 0; v < 800; v += 0.5) for (let u = 0; u < 600; u += 0.5) { const s = u / 600, t = v / 800;
    const X = (1 - t) * ((1 - s) * P[0][0] + s * P[1][0]) + t * ((1 - s) * P[3][0] + s * P[2][0]), Y = (1 - t) * ((1 - s) * P[0][1] + s * P[1][1]) + t * ((1 - s) * P[3][1] + s * P[2][1]);
    const o = ((Y | 0) * W + (X | 0)) * 4, i = ((v | 0) * 600 + (u | 0)) * 4; d[o] = src[i]; d[o + 1] = src[i + 1]; d[o + 2] = src[i + 2]; }
  // a shadow across the sheet (darker towards the right), as from a hand or a phone
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const k = 1 - 0.38 * Math.max(0, (X - 900) / 1100); const o = (y * W + X) * 4; d[o] *= k; d[o + 1] *= k; d[o + 2] *= k * 0.93; }
  x.putImageData(img, 0, 0);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); return new File([blob], name, {type: 'image/jpeg', lastModified: 1}); }; 1""")

t0 = time.time()
c.js("__photo(%s, 'one.jpg').then(f => scanAddFiles([f], false)).then(() => window.__added = 1); window.__added = 0; 1" % json.dumps(QUAD))
c.wait("window.__added === 1", timeout=60)
print('   one photo processed in %.1f s' % (time.time() - t0), flush=True)
# Owner 2026-11-01 had the old edge finder removed («це не працює»); 2026-12-02: «якщо автоматичний пошук країв буде
# працювати дуже добре, то так». The new one frames the sheet only when every check agrees, otherwise the whole photo.
check('2 one page; a sheet on a dark table, in perspective, with a shadow and a red stamp: its frame is found on the sheet\'s edges (within 1 %)',
      "scanState.pages.length === 1 && scanState.pages[0].sheetFound && scanState.pages[0].corners.every((c, i) => Math.hypot(c[0] - %s[i][0], c[1] - %s[i][1]) < 0.01) || JSON.stringify(scanState.pages[0]?.corners)" % (json.dumps(QUAD), json.dumps(QUAD)))
c.js("""window.__doubt = null; (() => { const mk = (draw) => { const cv = document.createElement('canvas'); cv.width = 1500; cv.height = 2000; const x = cv.getContext('2d'); draw(x); return cv; };
  const text = x => { x.fillStyle = '#222'; x.font = '40px serif'; for (let i = 0; i < 20; i++) x.fillText('Ce matin, une heure de pointe ' + i, 120, 200 + i * 70); };
  const full = mk(x => { x.fillStyle = '#f6f5f0'; x.fillRect(0, 0, 1500, 2000); text(x); });                                   // a scan that fills the photo
  const darkFoot = mk(x => { x.fillStyle = '#9a6a40'; x.fillRect(0, 0, 1500, 2000); x.fillStyle = '#f6f5f0'; x.fillRect(200, 200, 1100, 1600); text(x);
    x.fillStyle = '#282828'; x.fillRect(200, 1350, 1100, 450); });                                                                  // a dark picture along the page's foot
  const twoSheets = mk(x => { x.fillStyle = '#9a6a40'; x.fillRect(0, 0, 1500, 2000); x.fillStyle = '#f6f5f0'; x.fillRect(80, 300, 620, 1400); x.fillRect(800, 300, 620, 1400); });
  window.__doubt = [full, darkFoot, twoSheets].map(scanDetectSheet); })(); 1""")
check('2a in doubt there is no frame (the whole photo, as before): a scan filling the photo, a dark picture along the page\'s foot (it would be cut off), two sheets side by side',
      "__doubt.every(q => q === null) || JSON.stringify(__doubt)")
c.js("""window.__copy = null; (async () => { const f = await __photo(%s, 'gallery.jpg'), before = scanState.pages.slice();
  await scanAddFiles([f], false); const page = scanState.pages.find(p => !before.includes(p));
  const [x, y] = await Promise.all([page.file.arrayBuffer(), f.arrayBuffer()]), same = x.byteLength === y.byteLength && new Uint8Array(x).every((v, i) => v === new Uint8Array(y)[i]);
  window.__copy = { own: page.file !== f && same && page.file.name === f.name, page }; })(); 1""" % json.dumps(QUAD))
c.wait("!!window.__copy", timeout=60)
check('2c a photo from the gallery is kept as the scanner\'s own copy (on Android the browser loses access to gallery photos within minutes; «Best», crop and «Look» re-read the original)',
      "__copy.own && (scanState.pages = scanState.pages.filter(p => p !== __copy.page), scanRenderList(), true)")
# Owner 2026-11-30: with the whole-photo frame «Colour» turned the dark table into a muddy brown-pink band around the page
# (the table was taken for very dark paper and brightened ~2.5×: luma ~133, colour ~26). The table must stay dark and neutral.
BORDER = """(async (blob) => { const b = await createImageBitmap(blob), cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; const x = cv.getContext('2d'); x.drawImage(b, 0, 0);
  const d = x.getImageData(0, 0, cv.width, cv.height).data; let l = 0, ch = 0, n = 0;
  for (let y = 0; y < cv.height; y += 3) for (let X = 0; X < cv.width * .2; X += 3) { const o = (y * cv.width + X) * 4; l += (d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) / 256; ch += Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]); n++; }
  return JSON.stringify({luma: l / n, colour: ch / n}); })"""
c.js("window.__whole = 0; scanState.pages[0].corners = SCAN_FULL.map(c => c.slice()); scanState.pages[0].skew = 0; scanRender(scanState.pages[0]).then(() => { window.__whole = 1; }); 1")   # «Whole photo»
c.wait("window.__whole === 1", timeout=60)
border = json.loads(c.js(BORDER + "(scanState.pages[0].out)"))
assert border['luma'] < 90 and border['colour'] < 18, border
print('PASS 2b «Colour» on the whole photo leaves the table dark and neutral (luma %.0f, colour %.1f), no brown band' % (border['luma'], border['colour']), flush=True)
# the reader sets the frame to the sheet by hand (as in the editor); the checks below need the straightened sheet
c.js("window.__framed = 0; scanState.pages[0].corners = %s; scanRender(scanState.pages[0]).then(() => { scanRenderList(); window.__framed = 1; }); 1" % json.dumps(QUAD))
c.wait("window.__framed === 1", timeout=60)
check('3 the straightened page has the sheet\'s 3:4 proportions', "(p => Math.abs(p.w / p.h - 0.75) < 0.06 || JSON.stringify([p.w, p.h]))(scanState.pages[0])")
STATS = """(async (blob) => { const b = await createImageBitmap(blob), cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; const x = cv.getContext('2d'); x.drawImage(b, 0, 0);
  const d = x.getImageData(0, 0, cv.width, cv.height).data; let paper = [], ink = 0, mid = 0, n = 0;
  // margin strip on the right (no text there, and the darkest shadow): x 92..97%, y 20..80%
  for (let y = Math.round(cv.height * .2); y < cv.height * .8; y += 3) for (let X = Math.round(cv.width * .92); X < cv.width * .97; X += 3) { const o = (y * cv.width + X) * 4; paper.push((d[o] + d[o + 1] + d[o + 2]) / 3); }
  let cast = 0, cn = 0; for (let y = Math.round(cv.height * .2); y < cv.height * .8; y += 3) for (let X = Math.round(cv.width * .92); X < cv.width * .97; X += 3) { const o = (y * cv.width + X) * 4; cast += Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]); cn++; }
  for (let i = 0; i < d.length; i += 4 * 7) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; n++; if (v < 60) ink++; else if (v < 200) mid++; }
  return JSON.stringify({paper: paper.reduce((a, b) => a + b, 0) / paper.length, cast: cast / cn, ink: ink / n, mid: mid / n}); })"""
doc = json.loads(c.js(STATS + "(scanState.pages[0].out)"))
assert doc['paper'] > 235 and doc['cast'] < 8 and doc['ink'] > 0.03, doc
print('PASS 4 «Colour» (default): the shadowed, cream margin is white (%.0f, colour cast %.1f), the text stays dark (%.1f%% ink)' % (doc['paper'], doc['cast'], doc['ink'] * 100), flush=True)
COLOR = """(async (blob) => { const b = await createImageBitmap(blob), cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; const x = cv.getContext('2d'); x.drawImage(b, 0, 0);
  const px = (fx, fy) => [...x.getImageData(Math.round(cv.width * fx), Math.round(cv.height * fy), 1, 1).data.slice(0, 3)];
  return JSON.stringify({red: px(455 / 600, 725 / 800), blue: px(130 / 600, 720 / 800)}); })"""
col = json.loads(c.js(COLOR + "(scanState.pages[0].out)"))
# drawn: red (198, 40, 40), blue (21, 101, 192); the shadow darkens the photo, «Colour» must bring them back, not wash them out
assert col['red'][0] > 150 and col['red'][1] < 90 and col['red'][2] < 90 and col['blue'][2] > 150 and col['blue'][0] < 90 and col['blue'][1] < 160, col
print('PASS 4a «Colour» keeps colours: the red stamp stays red %s, the blue marker blue %s' % (col['red'], col['blue']), flush=True)
check('4b no network request while processing', "__net.length === 0 || JSON.stringify(__net)")

# ---- editor: drag a corner, filters, rotation, Done
c.js("scanOpenEditor(scanState.pages[0]); 1"); time.sleep(1.0)
check('5 the editor shows the photo and four corner handles on the sheet corners',
      "(() => { const e = scanState.edit, hs = [...document.querySelectorAll('#scanner .scan-handle')]; return !!e && !document.getElementById('scan-edit-view').hidden && hs.length === 4 && hs.every((h, i) => { const r = h.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - (e.box.left + e.corners[i][0] * e.box.w)) < 2; }); })()")
h = c.js("(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelectorAll('#scanner .scan-handle')[0].getBoundingClientRect())")
before = c.js("scanState.edit.corners[0][0]")
c.call('Input.dispatchMouseEvent', type='mousePressed', x=h[0], y=h[1], button='left', buttons=1, clickCount=1)
for i in range(1, 6):
    c.call('Input.dispatchMouseEvent', type='mouseMoved', x=h[0] - 4 * i, y=h[1] - 3 * i, button='left', buttons=1)
c.call('Input.dispatchMouseEvent', type='mouseReleased', x=h[0] - 20, y=h[1] - 15, button='left', buttons=0, clickCount=1)
check('5b dragging a handle moves that corner (and only in the editor copy)', "scanState.edit.corners[0][0] < %s - 0.005 && scanState.pages[0].corners[0][0] > scanState.edit.corners[0][0]" % before)
c.js("scanEl('scan-edit-cancel').click(); 1"); time.sleep(0.5)
check('5c Cancel keeps the page as it was', "!scanState.edit && Math.abs(scanState.pages[0].corners[0][0] - %s) < 1e-9" % before)
c.js("scanOpenEditor(scanState.pages[0]); 1"); time.sleep(1.0)
c.js("document.querySelector('#scan-edit-view [data-i18n=scanFull]').closest('button').click(); document.querySelector('#scan-edit-view [data-i18n=scanFindSheet]').closest('button').click(); 1")
check('5d «Whole photo», then «Sheet edges» in the editor finds the sheet again', "scanState.edit.corners.every((c, i) => Math.hypot(c[0] - %s[i][0], c[1] - %s[i][1]) < 0.01) || JSON.stringify(scanState.edit.corners)" % (json.dumps(QUAD), json.dumps(QUAD)))
c.js("scanEl('scan-edit-cancel').click(); 1"); time.sleep(0.5)
c.js("scanOpenEditor(scanState.pages[0]); 1"); time.sleep(1.0)
c.js("document.querySelector('#scanner .scan-filter[data-filter=\"bw\"]').click(); document.querySelector('#scan-edit-view [data-i18n-title=\"scanRotR\"]').click(); 1"); time.sleep(0.5)
check('6 B/W chip is the active one; a small preview is shown', "document.querySelector('#scanner .scan-filter.active').dataset.filter === 'bw' && !!document.getElementById('scan-preview').src", timeout=5)
w0, h0 = c.js("[scanState.pages[0].w, scanState.pages[0].h]")
c.js("scanEl('scan-edit-done').click(); 1")
check('6b Done re-renders the page: rotated (sides swapped), black and white', "!scanState.busy && scanState.pages[0].w === %d && scanState.pages[0].h === %d && scanState.pages[0].filter === 'bw'" % (h0, w0), timeout=30)
bw = json.loads(c.js(STATS + "(scanState.pages[0].out)"))
assert bw['mid'] < 0.06 and bw['ink'] > 0.03, bw
print('PASS 6c B/W: only black and white (%.1f%% grey after JPEG)' % (bw['mid'] * 100), flush=True)
check('6d the B/W choice is remembered for the next photos', "localStorage.getItem('reader_scan_filter') === 'bw'")
c.js("localStorage.setItem('reader_scan_filter', 'doc'); 1")

# ---- more pages, order, delete, a bad file
c.js("Promise.all([__photo(%s, 'two.jpg'), __photo(%s, 'three.jpg')]).then(fs => scanAddFiles([fs[0], new File(['not an image'], 'notes.jpg', {type: 'image/jpeg'}), fs[1]], false)).then(() => window.__added = 2); 1"
     % (json.dumps([[0.2, 0.1], [0.8, 0.1], [0.8, 0.9], [0.2, 0.9]]), json.dumps([[0.25, 0.12], [0.75, 0.1], [0.78, 0.88], [0.22, 0.9]])))
c.wait("window.__added === 2", timeout=90)
check('7 a file that is not a photo is reported by name (as not an image) and skipped; the other two are added', "scanState.pages.length === 3 && document.getElementById('scan-status').textContent === t('scanBadImage').replace('{name}', 'notes.jpg')")
check('7a the newly added photo is shown large at once (not the page that was shown before)', "scanState.view === scanState.pages[1] && scanState.view.file.name === 'two.jpg'")
check('7c «To reader» sits in the top bar as soon as there are pages', "!document.getElementById('scan-open-top').hidden && document.getElementById('scan-open-top').textContent === t('scanOpenShort')")
check('7b three page cards with numbers', "[...document.querySelectorAll('#scan-pages .scan-num')].map(n => n.textContent).join() === '1,2,3'")
ids = c.js("scanState.pages.map(p => p.id)")
# ---- one page large (2026-11-29 design «big page, buttons below»): thumbnails strip, ‹ ›, «Page n of N», tools under it
c.js("document.querySelectorAll('#scan-pages .scan-card')[0].querySelector('.scan-thumb').click(); 1"); time.sleep(0.3)
check('8 tapping a thumbnail shows that page large: «Page 1 of 3», its image, ‹ disabled on the first page, the thumbnail marked current',
      "scanState.view === scanState.pages[0] && document.getElementById('scan-pill').textContent === t('scanPageOf').replace('{n}', 1).replace('{total}', 3) && !!document.getElementById('scan-cur-img').src && document.getElementById('scan-prev').disabled && !document.getElementById('scan-next').disabled && document.querySelectorAll('#scan-pages .scan-card')[0].classList.contains('current')")
c.js("document.getElementById('scan-order-btn').click(); 1"); time.sleep(0.2)
check('8f «Order» shows «Make it page N» instead of the tools', "!document.getElementById('scan-order-row').hidden && document.getElementById('scan-tools').hidden === false && document.getElementById('scan-move-earlier').disabled && document.getElementById('scan-move-later').textContent === t('scanMakePage').replace('{n}', 2)")
c.js("document.getElementById('scan-move-later').click(); 1"); time.sleep(0.2)
check('8a «Make it page 2» moves the first page after the second, and the view follows it',
      "JSON.stringify(scanState.pages.map(p => p.id)) === %s && document.getElementById('scan-pill').textContent === t('scanPageOf').replace('{n}', 2).replace('{total}', 3)" % json.dumps(json.dumps([ids[1], ids[0], ids[2]], separators=(',', ':'))))
c.js("document.getElementById('scan-order-btn').click(); document.getElementById('scan-next').click(); window.__rp = [scanState.view.rotation, scanState.view.w, scanState.view.h]; document.getElementById('scan-page-rotate').click(); 1")
check('8c › goes to the next page; «Rotate» turns only that page (sides swap)',
      "!scanState.busy && scanState.view === scanState.pages[2] && scanState.view.rotation === (__rp[0] + 90) % 360 && scanState.view.w === __rp[2] && scanState.pages[0].rotation === 0 && document.getElementById('scan-order-row').hidden", timeout=30)
c.js("document.getElementById('scan-page-rotate').click(); 1"); c.wait("!scanState.busy && scanState.view.rotation === (__rp[0] + 180) % 360", timeout=30)
c.js("document.getElementById('scan-page-rotate').click(); 1"); c.wait("!scanState.busy && scanState.view.rotation === (__rp[0] + 270) % 360", timeout=30)
c.js("document.getElementById('scan-page-rotate').click(); 1"); c.wait("!scanState.busy && scanState.view.rotation === __rp[0]", timeout=30)
c.js("""window.__retake = null; (async () => { const old = scanState.view, at = scanState.pages.indexOf(old), input = document.getElementById('scan-camera-input'), real = input.click;
  const f = await __photo(%s, 'again.jpg');
  input.click = () => {}; scanState.retake = null; document.getElementById('scan-page-retake').click(); input.click = real; const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; input.dispatchEvent(new Event('change'));
  while (scanState.busy || scanState.pages[at] === old) await new Promise(r => setTimeout(r, 100));
  window.__retake = { at: scanState.pages.indexOf(scanState.view), same: scanState.pages.length, name: scanState.pages[at].file.name, viewed: scanState.view === scanState.pages[at] }; })(); 1""" % json.dumps(QUAD))
check('8d «Retake» opens the camera for this page; the new shot takes its place (same position, same count), and the view shows it',
      "!!__retake && __retake.at === 2 && __retake.same === 3 && __retake.name === 'again.jpg' && __retake.viewed || JSON.stringify(__retake)", timeout=60)
c.js("document.getElementById('scan-page-delete').click(); 1"); time.sleep(0.2)
check('8b «Delete» removes the page shown; the view moves to its neighbour', "scanState.pages.length === 2 && !scanState.pages.some(p => p.file.name === 'again.jpg') && scanState.view === scanState.pages[1]")
c.js("document.getElementById('scan-look-btn').click(); 1"); time.sleep(0.2)
check('8g «Look» swaps the tools for the four looks, for all pages by default', "!document.getElementById('scan-all').hidden && document.querySelector('#scan-all .scan-scope.active').dataset.scope === 'all' && document.querySelectorAll('#scan-all .scan-all-filter').length === 4")
c.js("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); 1"); time.sleep(0.2)
check('8e Escape (or Back) closes that panel first, not the scanner', "scanIsOpen() && document.getElementById('scan-all').hidden && !document.getElementById('scan-tools').hidden")
c.js("window.__st = null; (async () => { scanState.busy = true; scanStatus(t('scanProcessing').replace('{n}', 2).replace('{total}', 4)); const card = document.getElementById('scan-progress'); window.__st = { shown: !card.hidden, pct: document.getElementById('scan-progress-pct').textContent, w: document.querySelector('#scan-progress-bar i').style.width }; scanState.busy = false; scanStatus(''); window.__st.after = card.hidden; })(); 1")
check('8h while photos are processed a progress card shows «2 of 4» as 25 % with a bar; it goes away after', "!!__st && __st.shown && __st.pct === '25%' && __st.w === '25%' && __st.after || JSON.stringify(__st)")

# ---- outputs
c.js("window.__zip = null; scanMakeFile('jpg').then(async f => { const z = await JSZip.loadAsync(f); window.__zip = {name: f.name, type: f.type, files: Object.keys(z.files)}; }); 1")
check('9 two pages as JPG come in one ZIP with two .jpg files', "!!__zip && __zip.type === 'application/zip' && __zip.files.length === 2 && __zip.files.every(n => n.startsWith(scanBaseName() + '-0') && /-0[12]\\.jpg$/.test(n)) || JSON.stringify(__zip)", timeout=20)
check('9a the file is named after the scan: «Scan DD.MM.YYYY» until the person types a name; characters file systems refuse become spaces',
      "(() => { const n = document.getElementById('scan-name'), a = scanBaseName() === scanDefaultName(); n.value = 'Contrat: page/2'; n.dispatchEvent(new Event('input')); const b = scanBaseName(); n.value = ''; n.dispatchEvent(new Event('input')); return a && b === 'Contrat page 2' && /\\d\\d\\.\\d\\d\\.\\d{4}$/.test(scanDefaultName()) || JSON.stringify([scanDefaultName(), b]); })()")
c.js("""window.__sized = null; (async () => { const pages = scanState.pages.map(p => ({ ...p })); const p0 = pages[0];
  p0.ocr = { out: p0.out, lang: 'fra', words: [{ t: 'mot', x0: 100, y0: 100, x1: 300, y1: 140, ly0: 98, ly1: 142 }] };
  const small = await scanSizedPages(pages, 'small'), best = await scanSizedPages(pages, 'best'), same = await scanSizedPages(pages, 'normal');
  window.__sized = { side: Math.max(small[0].w, small[0].h), smaller: small[0].out.size < p0.out.size, words: small[0].ocr && small[0].ocr.out === small[0].out ? small[0].ocr.words[0].x1 / 300 : 0, ratio: small[0].w / p0.w,
    best: best[0].out.size > p0.out.size, bestW: best[0].w === p0.w, same: same === pages, untouched: scanState.pages[0].out === p0.out }; })().catch(e => { window.__sized = { error: String(e) }; }); 1""")
check('9c «File size»: Smaller shrinks pages to 1600 px with stronger compression and scales the text layer with them; Best re-renders from the photo with less compression; Normal leaves them; the pages themselves never change',
      "!!__sized && !__sized.error && __sized.side <= SCAN_SMALL_SIDE && __sized.smaller && Math.abs(__sized.words - __sized.ratio) < 1e-6 && __sized.best && __sized.bestW && __sized.same && __sized.untouched || JSON.stringify(__sized)", timeout=60)
c.js("window.__png = null; const keep = scanState.pages; scanState.pages = [keep[0]]; scanMakeFile('png').then(async f => { const b = await createImageBitmap(f); window.__png = {type: f.type, name: f.name, w: b.width}; scanState.pages = keep; }); 1")
check('9b one page as PNG is a real PNG file', "!!__png && __png.type === 'image/png' && /\\.png$/.test(__png.name) && __png.w === scanState.pages[0].w || JSON.stringify(__png)", timeout=20)
c.js("window.__pdf = null; scanBuildPdf(scanState.pages, 'a4').then(async b => { const t = new TextDecoder('latin1').decode(new Uint8Array(await b.arrayBuffer())); window.__pdf = {head: t.slice(0, 8), tail: t.slice(-6), pages: (t.match(/\\/Type \\/Page /g) || []).length}; }); 1")
check('10 the PDF has a PDF header, %%EOF and two pages', "!!__pdf && __pdf.head === '%PDF-1.4' && __pdf.tail.startsWith('%%EOF') && __pdf.pages === 2 || JSON.stringify(__pdf)", timeout=20)
c.js("(f => { f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); })(document.getElementById('scan-format')); 1")
check('10b the main button says «Save PDF»; the header says how many pages and in which format', "document.getElementById('scan-save').textContent === t('scanSaveAs').replace('{fmt}', 'PDF') && document.getElementById('scan-sub').textContent.startsWith(t('scanPages').replace('{n}', 2) + ' · ' + t('scanPdfA4'))")
c.js("document.getElementById('scan-save-more').click(); 1")
check('10c ▴ opens the other ways to save — save, share, print, open in the reader — with the file name', "!document.getElementById('scan-sheet').hidden && document.getElementById('scan-sheet-name').textContent === scanBaseName() + '.pdf' && ['scan-save-device', 'scan-share', 'scan-print', 'scan-open'].every(id => !!document.getElementById(id))")
c.js("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); 1")
check('10d Escape closes that sheet first, the scanner stays', "document.getElementById('scan-sheet').hidden && scanIsOpen()")
c.js("document.getElementById('scan-open-top').click(); 1")
check('11 «To reader» in the top bar: the scanner closes and the reader opens the A4 PDF with both pages', "!scanIsOpen() && state.format === 'pdf' && state.totalPages === 2", timeout=30)
# 📋 report: screen state and its history (owner 2026-12-02: «в певний момент зникли кнопки меню, нижня панель»)
time.sleep(1.2); c.js("document.getElementById('menu-handle').hidden = true; 1"); time.sleep(0.8)
check('11-screen the 📋 report says which menu buttons and panels are shown, what hid one, and keeps a history of the changes',
      """(() => { const r = JSON.parse(buildDiagnosticsReport()).screen; document.getElementById('menu-handle').hidden = false;
        return r.now.format === 'pdf' && r.now.controls['menu-handle'] === 'hidden' && r.now.controls['qm-launcher'] === 'shown' && 'body' in r.now &&
          Array.isArray(r.history) && r.history.at(-1).controls['menu-handle'] === 'hidden' && r.history.some(h => h.controls['menu-handle'] === 'shown') || JSON.stringify(r); })()""")
check('11b ... its pages are A4, turned to the page (a wide whole photo goes on a landscape A4)', "!!state.pdfDoc && state.pdfDoc.getPage(1).then(p => Math.abs(Math.min(p.view[2], p.view[3]) - 595.28) < 0.5 && Math.abs(Math.max(p.view[2], p.view[3]) - 841.89) < 0.5 && (p.view[2] > p.view[3]) === (scanState.pages[0].w > scanState.pages[0].h * 1.1) || JSON.stringify([p.view, scanState.pages.map(q => [q.w, q.h, q.corners])]))", timeout=10)
c.wait("!scanState.busy", timeout=20)   # «Open» stays busy until the reader has opened the A4 PDF
check('11 shelf: a document opened from the scanner is kept separately from books',
      "listShelfBooks('scan').then(s => s.some(x => x.key === state.bookKey && x.kind === 'scan'))", timeout=10)
c.js("openScanner(); (f => { f.value = 'pdf-fit'; f.dispatchEvent(new Event('change')); })(document.getElementById('scan-format')); document.getElementById('scan-open').click(); 1")
check('11c «PDF · photo size»: pages in the page\'s own proportions', "state.format === 'pdf' && !!state.pdfDoc && !scanState.busy && state.pdfDoc.getPage(1).then(p => Math.abs(p.view[2] / p.view[3] - scanState.pages[0].w / scanState.pages[0].h) < 0.01)", timeout=30)
c.wait("!scanState.busy", timeout=20)
# Owner 2026-11-30: «перейти в читалку дуже часто завершується нічим». A tap while a photo is still being processed used to be
# dropped silently, and «Open» kept the scanner busy (all its buttons dead) until the reader had opened the PDF.
c.js("""window.__q = null; openScanner(); scanState.busy = true; document.getElementById('scan-save-more').click();
  const early = !document.getElementById('scan-sheet').hidden;
  setTimeout(() => { scanState.busy = false; setTimeout(() => { window.__q = { early, late: !document.getElementById('scan-sheet').hidden }; }, 300); }, 300); 1""")
check('11d «Save ▴» tapped while a photo is processed opens the sheet once processing ends (not nothing)', "!!__q && __q.early === false && __q.late === true || JSON.stringify(__q)", timeout=10)
c.js("""window.__q = null; window.__opens = 0; const realOpen = openBookFile; openBookFile = f => { __opens++; return realOpen(f); };
  scanState.busy = true; const run = scanExport('open'); const twice = scanExport('open');
  setTimeout(() => { const waiting = scanIsOpen(); scanState.busy = false; (async () => { while (scanIsOpen()) await new Promise(r => setTimeout(r, 20));
    const free = !scanState.busy && !scanState.exporting; await run; await twice; openBookFile = realOpen; window.__q = { waiting, freeWhileOpening: free, opens: __opens }; })(); }, 300); 1""")
check('11e «Open» tapped while busy waits and then opens; the scanner is free while the reader opens; a double tap opens once',
      "!!__q && __q.waiting && __q.freeWhileOpening && __q.opens === 1 || JSON.stringify(__q)", timeout=30)
check('11f ... and the reader shows the scan', "state.format === 'pdf' && !scanIsOpen() && !state.bookOpening", timeout=30)
# Owner 2026-12-02 (Android 10): «не міг перейти в рідер оглянути документ після сканування». Text recognition on a weak
# phone can take minutes; «Skip text recognition» opens the document at once, and 📋 records how far the last export got.
c.js("""window.__skip = null; openScanner(); (f => { f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); })(document.getElementById('scan-format'));
  document.getElementById('scan-ocr').checked = true; for (const p of scanState.pages) p.ocr = null;
  const realPage = scanOcrPage; let calls = 0;
  scanOcrPage = () => { calls++; return new Promise(() => {}); };   // a recogniser that never finishes
  (async () => { const run = scanExport('open');
    await new Promise(r => setTimeout(r, 600));
    const btn = document.getElementById('scan-skip-ocr'), shown = !btn.hidden && !btn.disabled && btn.textContent === t('scanSkipOcr');
    btn.click(); await run; scanOcrPage = realPage;
    window.__skip = { shown, calls, open: scanIsOpen(), fmt: state.format, hiddenAfter: btn.hidden, trace: scanCameraReport().lastExport }; })(); 1""")
check('11g a stuck text recognition shows «Skip text recognition»; it opens the document in the reader at once, and the 📋 trace says so',
      "!!__skip && __skip.shown && __skip.calls === 1 && !__skip.open && __skip.fmt === 'pdf' && __skip.hiddenAfter && __skip.trace.action === 'open' && __skip.trace.steps.some(s => s[1] === 'ocr skipped') && /^reader: pdf/.test(__skip.trace.steps.at(-1)[1]) || JSON.stringify(__skip)", timeout=30)
# Owner 2026-12-02 (Android 10, 📋): «error: 11 The source image could not be decoded» on «To reader» with 8 pages — one
# picture that cannot be read again (an original from the gallery the browser lost access to) failed the whole document.
c.js("""window.__lost = null; (async () => { const keepSize = localStorage.getItem('reader_scan_size'), keep = scanState.pages.map(p => [p, p.file, p.out]);
  try { openScanner(); (f => { f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); })(document.getElementById('scan-format'));
    document.getElementById('scan-ocr').checked = false;
    const bad = new File([new Uint8Array([0xff, 0xd8, 1, 2, 3])], 'gone.jpg', { type: 'image/jpeg' });
    const res = {};
    for (const size of ['best', 'small']) {
      localStorage.setItem('reader_scan_size', size);
      if (size === 'best') scanState.pages[0].file = bad; else scanState.pages[1].out = bad;
      const run = scanExport('open'); await run;
      res[size] = { open: scanIsOpen(), fmt: state.format, pages: state.totalPages, steps: scanCameraReport().lastExport.steps.map(s => s[1]) };
      openScanner();
    }
    window.__lost = res;
  } catch (e) { window.__lost = { error: String(e) }; }
  finally { for (const [p, f, o] of keep) { p.file = f; p.out = o; } if (keepSize === null) localStorage.removeItem('reader_scan_size'); else localStorage.setItem('reader_scan_size', keepSize);
    document.getElementById('scan-ocr').checked = true; } })(); 1""")
check('11h a page whose picture cannot be read again («Best» re-reads the original, «Smaller» the page) goes in as it is; the reader opens with every page',
      "!!__lost && !__lost.error && ['best', 'small'].every(k => !__lost[k].open && __lost[k].fmt === 'pdf' && __lost[k].pages === scanState.pages.length && __lost[k].steps.some(s => /kept as it is/.test(s)) && /^reader: pdf/.test(__lost[k].steps.at(-1))) || JSON.stringify(__lost)", timeout=120)
c.js("openScanner(); (f => { f.value = 'jpg'; f.dispatchEvent(new Event('change')); })(document.getElementById('scan-format')); document.getElementById('scan-save').click(); 1")
check('12 Save without a file picker downloads the file and says so', "document.getElementById('scan-status').textContent === t('scanSavedDownloads')", timeout=20)
check('12b the chosen format is remembered', "localStorage.getItem('reader_scan_format') === 'jpg'")
# Opening «Save ▴» asks the OCR server whether it is on: a bodiless GET /api/ocr/health (no photo data, no AI tokens).
# It is the only request allowed here; anything else, or a health call that sends a body or another method, fails.
check('12c still no network request (only the bodiless server-health GET)', "__net.filter(u => !/\\/(vendor|js)\\//.test(u) && !/^(https?:\\/\\/[^/]+)?\\/api\\/ocr\\/health$/.test(u)).length === 0 || JSON.stringify(__net)")

# ---- a series: the camera button becomes «Next page», one filter for all pages, all pages as one image, drop several photos
check('15 with pages the camera button says «Keep scanning» (a series is shot without the editor in between)', "document.getElementById('scan-shoot').textContent === t('scanCameraNext')")
c.js("window.__added = 0; __photo(%s, 'cam.jpg').then(f => scanAddFiles([f], true)).then(() => window.__added = 1); 1" % json.dumps(QUAD))
c.wait("window.__added === 1", timeout=60); time.sleep(0.3)
check('15b a camera shot goes straight to the list (whole photo), no editor', "!scanState.edit && scanState.pages.length === 3")
c.js("document.querySelector('#scan-all .scan-all-filter[data-filter=\"gray\"]').click(); 1")
check('16 «For all pages: Grey» re-renders every page in grey', "!scanState.busy && scanState.pages.every(p => p.filter === 'gray') && document.querySelector('#scan-all .scan-all-filter.active')?.dataset.filter === 'gray'", timeout=60)
c.js("window.__one = null; scanMakeFile('jpg-one').then(async f => { const b = await createImageBitmap(f); window.__one = {type: f.type, name: f.name, w: b.width, h: b.height}; }); 1")
check('17 «JPG · all pages as one image» joins the pages one under another into one JPEG',
      "!!__one && __one.type === 'image/jpeg' && /\\.jpg$/.test(__one.name) && __one.h > __one.w * 2 || JSON.stringify(__one)", timeout=30)
c.js("""(async () => { window.__added = 0; const fs = await Promise.all([__photo(%s, 'd1.jpg'), __photo(%s, 'd2.jpg')]); const dt = new DataTransfer(); fs.forEach(f => dt.items.add(f));
  document.getElementById('scanner').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true})); 1; })()""" % (json.dumps(QUAD), json.dumps(QUAD)))
check('18 several photos dropped into the window become pages at once', "!scanState.busy && scanState.pages.length === 5", timeout=90)

c.js("""(async () => { window.__added = 0; const fs = await Promise.all([__photo(%s, 'm1.jpg'), __photo(%s, 'm2.jpg'), __photo(%s, 'm3.jpg')]);
  const real = scanRender, realLoad = scanLoad; window.__tries = [];
  scanLoad = (file, side) => { __tries.push([file.name, side]); return realLoad(file, side); };
  scanRender = async (page, src, rel) => { if (page.file.name === 'm2.jpg') throw new Error('canvas out of memory'); return real(page, src, rel); };
  try { await scanAddFiles(fs, false); } finally { scanRender = real; scanLoad = realLoad; } window.__added = 1; })(); 1""" % (json.dumps(QUAD), json.dumps(QUAD), json.dumps(QUAD)))
c.wait("window.__added === 1", timeout=120)
check('18b one photo of a series failing (no memory for its canvas) skips only that photo: the other two are added and the failed one is named',
      "scanState.pages.length === 7 && !scanState.busy && document.getElementById('scan-status').textContent.includes('m2.jpg')")
check('18c ... that photo was tried a second time, smaller, before giving up, and the message says memory ran out (not «try JPG or PNG»)',
      "(tries => tries.length === 2 && tries[0][1] === SCAN_WORK_SIDE && tries[1][1] === SCAN_RETRY_SIDE)(__tries.filter(x => x[0] === 'm2.jpg')) && document.getElementById('scan-status').textContent === t('scanTooBig').replace('{name}', 'm2.jpg') || JSON.stringify([__tries, document.getElementById('scan-status').textContent])")
c.js("window.__added = 0; scanAddFiles([new File([new Uint8Array([0,0,0,24,102,116,121,112,104,101,105,99,0,0,0,0])], 'IMG_1.HEIC.jpg', {type: 'image/jpeg'})], false).then(() => window.__added = 1); 1")
c.wait("window.__added === 1", timeout=30)
check('18d a HEIC photo from a phone camera is named as HEIC, with how to switch the camera to JPEG',
      "document.getElementById('scan-status').textContent === t('scanHeic').replace('{name}', 'IMG_1.HEIC.jpg') && scanState.pages.length === 7")

# ---- recognised text: the scanner's PDF gets an invisible text layer, so its words are clickable in the reader
c.js("""window.__ocr = null; (async () => { const cv = document.createElement('canvas'); cv.width = 2480; cv.height = 3508; const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#111'; x.font = '112px serif';
  ['Bonjour tout le monde,', 'le petit prince regardait', 'les étoiles chaque soir.'].forEach((line, i) => x.fillText(line, 240, 520 + i * 220));
  const out = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
  const page = { id: 999, out, w: cv.width, h: cv.height, filter: 'doc', rotation: 0 };
  const t0 = performance.now(); await scanOcrPage(page, 'fra'); const ms = performance.now() - t0;
  const pdf = await scanBuildPdf([page], 'a4');
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise;
  const tc = await (await doc.getPage(1)).getTextContent();
  const text = tc.items.map(i => i.str).join(' ').replace(/\\s+/g, ' ');
  const bon = tc.items.find(i => /Bonjour/.test(i.str));
  window.__ocrPdf = pdf;
  window.__ocr = { ms, words: page.ocr.words.length, text, bonX: bon && bon.transform[4], bonY: bon && bon.transform[5] }; })().catch(e => { window.__ocr = { error: String(e) }; }); 1""")
check('19 OCR on the device finds the words of a page (French; a 2480 px page is read from a smaller copy, boxes scaled back)', "!!__ocr && !__ocr.error && __ocr.words >= 10 || JSON.stringify(__ocr)", timeout=120)
print('   OCR of one page took %.1f s' % (c.js("__ocr.ms") / 1000), flush=True)
check('19b the PDF has an invisible text layer PDF.js reads back: «Bonjour … étoiles», at the word\'s place on the page',
      "/Bonjour/.test(__ocr.text) && /étoiles/.test(__ocr.text) && __ocr.bonX > 40 && __ocr.bonX < 90 && __ocr.bonY > 650 && __ocr.bonY < 740 || JSON.stringify(__ocr)")
c.js("openBookFile(new File([__ocrPdf], 'ocr.pdf', {type: 'application/pdf', lastModified: 5})); 1")
check('19d opened in the reader, the scanned page has a text layer with its words (taps translate them)',
      "state.format === 'pdf' && [...document.querySelectorAll('.pdf-text-layer span')].some(s => /Bonjour/.test(s.textContent))", timeout=40)
c.js("openScanner(); 1"); time.sleep(0.3)
check('19c the «Recognise text» switch is on by default and shown for PDF formats only',
      "(() => { const f = document.getElementById('scan-format'), row = document.getElementById('scan-ocr-row'); f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); const a = !row.hidden && document.getElementById('scan-ocr').checked; f.value = 'png'; f.dispatchEvent(new Event('change')); const b = row.hidden; f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); return a && b; })()")

# ---- selection, batch, several pages per sheet (owner 2026-11-01)
c.js("scanSelectAll(false); 1")
check('21 every card has a tick box; with none ticked the batch row says «For all pages» and «Select all» is offered',
      "document.querySelectorAll('#scan-pages .scan-check').length === scanState.pages.length && document.getElementById('scan-all-label').textContent === t('scanAllFilter') && document.getElementById('scan-select-all').textContent === t('scanSelectAll') && document.getElementById('scan-delete-selected').hidden")
c.js("[...document.querySelectorAll('#scan-pages .scan-check')].slice(0, 2).forEach(b => b.click()); 1")
check('21b ticking two pages: «Selected: 2 of 7», the batch row says «For selected», delete-selected appears, export takes only those two',
      "document.getElementById('scan-selected').textContent === t('scanSelected').replace('{n}', 2).replace('{total}', 7) && document.getElementById('scan-all-label').textContent === t('scanForSelected') && !document.getElementById('scan-delete-selected').hidden && scanTargets().length === 2 && scanTargets()[0] === scanState.pages[0]")
c.js("document.querySelector('#scan-all .scan-all-filter[data-filter=\"bw\"]').click(); 1")
check('21c «For selected: B/W» changes only the two ticked pages', "!scanState.busy && scanState.pages.slice(0, 2).every(p => p.filter === 'bw') && scanState.pages.slice(2).every(p => p.filter !== 'bw')", timeout=60)
c.js("window.__rot = scanState.pages.map(p => [p.rotation, p.w, p.h]); document.getElementById('scan-all-rotr').click(); 1")
check('21d «⟳» turns only the ticked pages (sides swap), the others stay', "!scanState.busy && scanState.pages[0].rotation === (__rot[0][0] + 90) % 360 && scanState.pages[0].w === __rot[0][2] && scanState.pages[2].rotation === __rot[2][0]", timeout=60)
c.js("document.getElementById('scan-select-all').click(); 1")
check('21e «Select all» ticks every page, then reads «Clear selection»', "scanState.pages.every(p => p.selected) && document.getElementById('scan-select-all').textContent === t('scanSelectNone')")
c.js("document.getElementById('scan-select-all').click(); scanState.pages[6].selected = true; scanRenderList(); document.getElementById('scan-delete-selected').click(); 1")
check('21f «🗑 Selected» deletes only the ticked page', "scanState.pages.length === 6 && !scanState.pages.some(p => p.selected)")
c.js("(f => { f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); })(document.getElementById('scan-format')); 1")
check('22 «Pages per sheet» (1, 2, 4, 6, 9) is offered for PDF A4 / Letter only', """(() => { const f = document.getElementById('scan-format'), n = document.getElementById('scan-nup'); const a = !n.hidden && [...n.options].map(o => o.value).join() === '1,2,4,6,9' && n.options[1].textContent === t('scanNupN').replace('{n}', 2);
  f.value = 'pdf-fit'; f.dispatchEvent(new Event('change')); const b = n.hidden; f.value = 'jpg'; f.dispatchEvent(new Event('change')); const c2 = n.hidden; f.value = 'pdf-a4'; f.dispatchEvent(new Event('change')); return a && b && c2; })()""")
c.js("""window.__nup = null; (async () => { const pages = scanState.pages.slice(0, 4).map(p => ({ ...p, ocr: null })), out = {};
  for (const n of [1, 2, 4]) { const b = await scanBuildPdf(pages, 'a4', n); const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await b.arrayBuffer()) }).promise;
    const pg = await doc.getPage(1), ops = await pg.getOperatorList(); out[n] = { sheets: doc.numPages, w: pg.view[2], h: pg.view[3], images: ops.fnArray.filter(f => f === pdfjsLib.OPS.paintImageXObject).length }; }
  window.__nup = out; })().catch(e => { window.__nup = { error: String(e) }; }); 1""")
check('22b 4 portrait pages: 1 per sheet → 4 portrait A4; 2 per sheet → 2 landscape A4 sheets with 2 images each; 4 per sheet → 1 portrait sheet with 4',
      "!!__nup && !__nup.error && __nup[1].sheets === 4 && __nup[1].w < __nup[1].h && __nup[2].sheets === 2 && __nup[2].w > __nup[2].h && __nup[2].images === 2 && __nup[4].sheets === 1 && __nup[4].w < __nup[4].h && __nup[4].images === 4 || JSON.stringify(__nup)", timeout=60)
check('22c the cells do not overlap and stay inside the sheet margins', """(() => { const pages = scanState.pages.slice(0, 4), { W, H, cells } = scanSheetCells(pages, 'a4', 4);
  const inside = cells.every(c => c.x >= 17.9 && c.y >= 17.9 && c.x + c.dw <= W - 17.9 && c.y + c.dh <= H - 17.9);
  const apart = cells.every((a, i) => cells.every((b, j) => i === j || a.x + a.dw <= b.x + 0.01 || b.x + b.dw <= a.x + 0.01 || a.y + a.dh <= b.y + 0.01 || b.y + b.dh <= a.y + 0.01));
  return inside && apart || JSON.stringify(cells.map(c => [c.x, c.y, c.dw, c.dh])); })()""")
c.js("""window.__printed = null; (() => { const real = HTMLIFrameElement.prototype; const n = document.getElementById('scan-nup'); n.value = '2'; n.dispatchEvent(new Event('change'));
  const obs = new MutationObserver(() => { const fr = document.querySelector('iframe[title="' + t('scanPrint') + '"]'); if (!fr || window.__printed) return;
    fr.contentWindow.print = () => { const d = fr.contentDocument; window.__printed = { sheets: d.querySelectorAll('.s').length, land: d.querySelectorAll('.s.land').length, imgs: d.querySelectorAll('.s img').length }; }; obs.disconnect(); });
  obs.observe(document.body, { childList: true }); document.getElementById('scan-print').click(); })(); 1""")
check('22d printing with 2 per sheet lays out 3 sheets for the 6 pages (2 images each), each turned as in the PDF',
      "!!__printed && __printed.sheets === 3 && __printed.imgs === 6 && __printed.land === [0, 2, 4].filter(i => (l => l.W > l.H)(scanSheetCells(scanState.pages.slice(i, i + 2), 'a4', 2))).length || JSON.stringify(__printed)", timeout=30)
c.js("(n => { n.value = '1'; n.dispatchEvent(new Event('change')); })(document.getElementById('scan-nup')); 1")

# ---- memory (owner 2026-11-01: «сканер лягає, коли додати багато фото»)
check('20 the straightening reads only the sheet\'s box: the right half of a red|blue photo comes out all blue, and with release the photo\'s canvas is freed at once',
      """(() => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; const x = cv.getContext('2d');
          x.fillStyle = '#f00'; x.fillRect(0, 0, 200, 300); x.fillStyle = '#00f'; x.fillRect(200, 0, 200, 300);
          const img = scanWarp(cv, [[0.55, 0.1], [0.95, 0.12], [0.93, 0.9], [0.57, 0.88]], true), d = img.data;
          let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 60) red++;
          return red === 0 && d[2] > 200 && cv.width === 0 || JSON.stringify({ red, w: cv.width, px: [...d.slice(0, 4)] }); })()""")
c.js("""window.__ocr2 = null; (async () => { const keep = scanState.pages; const one = { ...keep[0], ocr: null };
  scanState.pages = [one, { ...keep[1], ocr: null }];
  try { await scanOcrAll('fra'); window.__ocr2 = { worker: scanOcrWorker === null && scanPaddle === null, done: scanState.pages.every(p => p.ocr && p.ocr.out === p.out) }; }
  catch (e) { window.__ocr2 = { error: String(e) }; } finally { scanState.pages = keep; } })(); 1""")
check('20b after recognising the pages for a PDF the recogniser is shut down (its WebAssembly memory only grows), every page keeps its text',
      "!!__ocr2 && __ocr2.worker === true && __ocr2.done === true || JSON.stringify(__ocr2)", timeout=180)
check('20c the PDF carries each page\'s JPEG as the Blob itself (no copy in JS memory) and its xref offsets still point at the objects',
      """(async () => { const b = await scanBuildPdf(scanState.pages.slice(0, 2), 'a4'); const t = new TextDecoder('latin1').decode(new Uint8Array(await b.arrayBuffer()));
          const xref = +t.match(/startxref\\n(\\d+)/)[1]; const offs = t.slice(xref).match(/\\d{10} 00000 n/g).map(x => +x.slice(0, 10));
          return t.startsWith('xref', xref) && offs.every((o, i) => t.startsWith((i + 1) + ' 0 obj', o)) || JSON.stringify(offs.slice(0, 8)); })()""", timeout=20)

# ---- Text language for OCR: the page's language, not the interface's (owner 2026-11-27: «Сканер не читає французької»)
check('23 OCR language: Ukrainian interface without a book language → French; the book\'s own language wins (a manual choice over metadata); a Ukrainian book → French (no Ukrainian engine); a choice the person made stays',
      """(() => { const keep = { ui: state.uiLang, man: state.bookLangManual, meta: state.bookLangMeta, ls: localStorage.getItem('reader_scan_ocr_lang') };
          const at = (ui, man, meta) => { state.uiLang = ui; state.bookLangManual = man; state.bookLangMeta = meta; openScanner(); return document.getElementById('scan-ocr-lang').value; };
          try { localStorage.removeItem('reader_scan_ocr_lang');
                const got = [at('uk', '', ''), at('en', '', ''), at('uk', 'en', 'uk'), at('uk', '', 'uk')];
                localStorage.setItem('reader_scan_ocr_lang', 'deu'); got.push(at('uk', 'fr', ''));
                return got.join() === 'fra,fra,eng,fra,deu' || got.join(); }
          finally { state.uiLang = keep.ui; state.bookLangManual = keep.man; state.bookLangMeta = keep.meta;
                    if (keep.ls === null) localStorage.removeItem('reader_scan_ocr_lang'); else localStorage.setItem('reader_scan_ocr_lang', keep.ls); openScanner(); } })()""")
c.js("""window.__ocrFr = null; (async () => { const keep = { ui: state.uiLang, man: state.bookLangManual, meta: state.bookLangMeta };
  try { state.uiLang = 'uk'; state.bookLangManual = ''; state.bookLangMeta = '';
    const cv = document.createElement('canvas'); cv.width = 1700; cv.height = 300; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1700, 300); x.fillStyle = '#000'; x.font = '40px serif';
    x.fillText('Le cœur a ses raisons que la raison ne connaît point.', 40, 110); x.fillText("Êtes-vous déjà allé à l'école française ?", 40, 210);
    const worker = await scanOcrWorkerFor(scanOcrLangDefault()); const { data } = await worker.recognize(cv); window.__ocrFr = data.text;
  } catch (e) { window.__ocrFr = 'ERROR ' + e; } finally { await scanOcrStop(); state.uiLang = keep.ui; state.bookLangManual = keep.man; state.bookLangMeta = keep.meta; } })(); 1""")
check('23b ... and that default really reads a French page with its accents (the Ukrainian model gave «Ге совиг а 5е5 гаізоп5»)',
      "typeof __ocrFr === 'string' && ['cœur', 'connaît', 'Êtes', 'déjà', 'française'].every(w => __ocrFr.includes(w)) || __ocrFr", timeout=180)

# ---- Straight lines (owner 2026-12-02 screenshot: lines photographed at ~2.5°, the sentence highlight level — off the line)
c.js("""window.__skew = null; (async () => { try {
    const mk = async deg => { const cv = document.createElement('canvas'); cv.width = 1500; cv.height = 2000; const x = cv.getContext('2d');
      x.fillStyle = '#ebe6dc'; x.fillRect(0, 0, 1500, 2000); x.translate(750, 1000); x.rotate(deg * Math.PI / 180); x.translate(-750, -1000);
      x.fillStyle = '#222'; x.font = '38px serif';
      for (let i = 0; i < 22; i++) x.fillText("Qu'est-ce qu'une heure de pointe ? Une heure idéale " + i, 120, 200 + i * 75);
      return new File([await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9))], 'tilt' + deg + '.jpg', { type: 'image/jpeg' }); };
    const keep = scanState.pages; scanState.pages = [];
    await scanAddFiles([await mk(3), await mk(-2), await mk(0)], false);
    const [a, b, z] = scanState.pages, flat = async p => scanEstimateSkew(await scanLoad(p.out, 2600));
    window.__skew = { a: a.skew, b: b.skew, z: z.skew, aOut: await flat(a), bOut: await flat(b), keep };
  } catch (e) { window.__skew = { error: String(e) }; } })(); 1""")
check('22 a photo with text lines at 3° / −2° is straightened on its own (lines parallel to the screen); a straight one is left alone',
      "!!__skew && !__skew.error && Math.abs(__skew.a - 3) <= 0.3 && Math.abs(__skew.b + 2) <= 0.3 && __skew.z === 0 && __skew.aOut === 0 && __skew.bOut === 0 || JSON.stringify(__skew)", timeout=90)
c.js("scanOpenEditor(scanState.pages[0]); 1")
check('22a the editor shows «Tilt» with that angle', "!!scanState.edit && Math.abs(+document.getElementById('scan-skew').value - scanState.pages[0].skew) < 0.05 && document.getElementById('scan-skew-value').textContent.endsWith('°')", timeout=10)
c.js("(s => { s.value = '5'; s.dispatchEvent(new Event('input')); })(document.getElementById('scan-skew')); 1")
check('22b moving the slider changes the tilt of the preview', "scanState.edit.skew === 5 && document.getElementById('scan-skew-value').textContent.includes('5')")
c.js("document.getElementById('scan-skew-auto').click(); 1")
check('22c «Auto» finds the lines again', "Math.abs(scanState.edit.skew - 3) <= 0.3")
c.js("(s => { s.value = '2'; s.dispatchEvent(new Event('input')); })(document.getElementById('scan-skew')); document.getElementById('scan-edit-done').click(); 1")
check('22d «Done» keeps the hand-set tilt and re-renders the page with it', "!scanState.edit && !scanState.busy && scanState.pages[0].skew === 2", timeout=30)
c.js("scanState.pages = __skew.keep; scanState.view = null; scanRenderList(); 1")
# Owner 2026-12-07 screenshot: a workbook page photographed from an angle, lines straight at the top and ~2.5° at the
# bottom; nothing was straightened (one angle for the whole page found no clear winner), the highlight cut across lines.
c.js("""window.__lines = null; (async () => { try {
    // each line turned about its middle; the angle of the line at height y is top + (bottom - top) * y / height
    const mk = async (angleAt, name) => { const cv = document.createElement('canvas'); cv.width = 1500; cv.height = 2000; const x = cv.getContext('2d');
      x.fillStyle = '#ebe6dc'; x.fillRect(0, 0, 1500, 2000); x.fillStyle = '#222'; x.font = '38px serif';
      for (let i = 0; i < 24; i++) { const y = 140 + i * 75; x.save(); x.translate(750, y); x.rotate(angleAt(y) * Math.PI / 180);
        x.fillText("Qu'est-ce qu'une heure de pointe ? Une heure idéale " + i, -630, 0); x.restore(); }
      return new File([await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9))], name + '.jpg', { type: 'image/jpeg' }); };
    const keep = scanState.pages; scanState.pages = [];
    await scanAddFiles([await mk(y => -1 + 3.5 * y / 2000, 'keystone'), await mk(y => y < 700 ? 0 : 2.5, 'majority')], false);
    const [k, m] = scanState.pages;
    // angle of the lines in each sixth of the finished page (0 = parallel to the screen)
    const bands = async p => { const pts = scanInkPoints(await scanLoad(p.out, 2600)), out = [];
      for (let b = 0; b < 6; b++) { const idx = []; for (let i = 0; i < pts.ys.length; i++) if (pts.ys[i] >= pts.h * b / 6 && pts.ys[i] < pts.h * (b + 1) / 6) idx.push(i);
        if (idx.length > 300) out.push(scanAngleFit(pts, idx).best); } return out; };
    window.__lines = { kFull: k.corners.every((c, i) => c[0] === SCAN_FULL[i][0] && c[1] === SCAN_FULL[i][1]), kOut: await bands(k), mSkew: m.skew, mCorners: m.corners, mOut: await bands(m), keep };
  } catch (e) { window.__lines = { error: String(e) }; } })(); 1""")
check('22e lines tilted from −1° at the top to 2.5° at the bottom (photo taken from an angle): the frame follows the lines and every line of the page comes out straight',
      "!!__lines && !__lines.error && !__lines.kFull && __lines.kOut.length >= 5 && __lines.kOut.every(a => Math.abs(a) <= 0.3) || JSON.stringify(__lines)", timeout=120)
check('22f a page with a third of its lines straight and two thirds at 2.5° (no common point): turned for the larger part, which comes out straight',
      "Math.abs(__lines.mSkew - 2.5) <= 0.3 && __lines.mCorners.every((c, i) => c[0] === SCAN_FULL[i][0] && c[1] === SCAN_FULL[i][1]) && __lines.mOut.slice(-3).every(a => Math.abs(a) <= 0.3) || JSON.stringify(__lines)")
c.js("scanState.pages = __lines.keep; scanState.view = null; scanRenderList(); 1")

# ---- Word boxes on a page photographed at an angle (owner 2026-11-28 screenshot: boxes two lines tall, off the words)
c.js("""window.__tilt = null; (async () => { try {
    const cv = document.createElement('canvas'); cv.width = 1800; cv.height = 700; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1800, 700); x.translate(900, 350); x.rotate(-3 * Math.PI / 180); x.translate(-900, -350);
    x.fillStyle = '#000'; x.font = '44px serif';
    ['Sur une autoroute reliant les deux villes, des milliers', 'de conducteurs se retrouvent bloqués pendant des jours', 'et des chauffeurs routiers dorment dans leur camion.'].forEach((l, i) => x.fillText(l, 120, 230 + i * 110));
    const out = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); const page = { out, w: 1800, h: 700, ocr: null };
    await scanOcrPage(page, 'fra'); await scanOcrStop();
    const ws = page.ocr.words, h = ws.map(w => w.y1 - w.y0).sort((a, b) => a - b)[ws.length >> 1];
    const bad = ws.filter(w => w.ly1 - w.ly0 > 2 * h || Math.min(w.ly1, w.y1) - Math.max(w.ly0, w.y0) < 0.5 * (w.y1 - w.y0));
    window.__tilt = { words: ws.length, wordH: Math.round(h), bad: bad.map(w => w.t + ':' + Math.round(w.ly1 - w.ly0)) };
  } catch (e) { window.__tilt = { error: String(e) }; } })(); 1""")
check('24 a page photographed at 3°: every word\'s text-layer band sits on the word and is not lines tall (it took the whole sloped line\'s box)',
      "!!__tilt && __tilt.words >= 20 && __tilt.bad.length === 0 || (__tilt && JSON.stringify(__tilt))", timeout=180)

# ---- Which engine reads the page (2026-11-28: PP-OCRv6 for Latin scripts — taps hit the right word on photos 94 % vs 61 %)
c.js("""window.__eng = null; (async () => { try {
    const line = async (text, font) => { const cv = document.createElement('canvas'); cv.width = 1700; cv.height = 260; const x = cv.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, 1700, 260); x.fillStyle = '#000'; x.font = font; x.fillText(text, 40, 150);
      return { out: await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)), w: 1700, h: 260, ocr: null }; };
    await scanOcrStop(); window.Tesseract = undefined; scanOcrScript = null;            // prove which engine answers
    const fr = await line("Le cœur a ses raisons ; êtes-vous déjà allé à l'école ?", '46px serif');
    await scanOcrPage(fr, 'fra');
    const frText = fr.ocr.words.map(w => w.t).join(' '), frTess = !!window.Tesseract, worked = scanPaddleWorked;
    const word = fr.ocr.words.find(w => /cœur/.test(w.t)), m = document.createElement('canvas').getContext('2d'); m.font = '46px serif';
    const ex0 = 40 + m.measureText('Le ').width, ex1 = ex0 + m.measureText('cœur').width;
    await scanOcrStop();
    window.__eng = { frText, frTess, worked, word: word && [word.x0 - ex0, word.x1 - ex1, word.ly0, word.ly1].map(Math.round) };
  } catch (e) { window.__eng = { error: String(e) }; } })(); 1""")
check('25 a French page is read by PP-OCRv6 (Tesseract not even loaded), with its accents; «cœur» gets its own box on the line',
      "!!__eng && !__eng.error && __eng.worked === true && __eng.frTess === false && ['cœur', 'êtes-vous', 'déjà', \"l'école\"].every(w => __eng.frText.includes(w)) && __eng.word && Math.abs(__eng.word[0]) <= 16 && Math.abs(__eng.word[1]) <= 16 && __eng.word[2] < 120 && __eng.word[3] > 150 || JSON.stringify(__eng)", timeout=180)
check('25b no Ukrainian text language any more (owner 2026-12-02); an old saved «ukr» falls back to the default',
      """(() => { const keep = localStorage.getItem('reader_scan_ocr_lang'); localStorage.setItem('reader_scan_ocr_lang', 'ukr'); openScanner();
          const v = document.getElementById('scan-ocr-lang').value, opts = [...document.getElementById('scan-ocr-lang').options].map(o => o.value).join();
          if (keep === null) localStorage.removeItem('reader_scan_ocr_lang'); else localStorage.setItem('reader_scan_ocr_lang', keep); openScanner();
          return opts === 'fra,eng,deu,spa' && v === scanOcrLangDefault() || [opts, v].join(' / '); })()""")
c.js("""window.__fallback = null; (async () => { const RealWorker = window.Worker, keep = [scanPaddleBroken, scanPaddleWorked];
  try { scanPaddleBroken = false; scanPaddleWorked = false; await scanOcrStop();
    window.Worker = function (url, opts) { if (opts && opts.type === 'module') throw new TypeError('module workers unsupported'); return new RealWorker(url, opts); };
    const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 240; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1400, 240); x.fillStyle = '#000'; x.font = '46px serif'; x.fillText('Bonjour tout le monde', 40, 140);
    const page = { out: await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)), w: 1400, h: 240, ocr: null };
    await scanOcrPage(page, 'fra');
    window.__fallback = { broken: scanPaddleBroken, tess: scanOcrWorkerLang, text: page.ocr.words.map(w => w.t).join(' ') };
  } catch (e) { window.__fallback = { error: String(e) }; }
  finally { window.Worker = RealWorker; await scanOcrStop(); [scanPaddleBroken, scanPaddleWorked] = keep; } })(); 1""")
check('25c a browser that cannot start the new engine still gets the page read — by Tesseract, as before',
      "!!__fallback && __fallback.broken === true && __fallback.tess === 'fra' && /Bonjour/.test(__fallback.text) || JSON.stringify(__fallback)", timeout=180)

# ---- «📷 Take photo» that silently does nothing (owner 2026-11-28: tablet without camera permission — tap, nothing happens)
c.js("""window.__cam = null; (async () => { const input = document.getElementById('scan-camera-input'), real = input.click;
  const md = navigator.mediaDevices, realGum = md && md.getUserMedia; let asks = 0;
  const shoot = async () => { scanStatus(''); document.getElementById('scan-shoot').click(); await new Promise(r => setTimeout(r, SCAN_CAMERA_WAIT + 300)); return document.getElementById('scan-status').textContent; };
  try { scanCameraState.granted = false;
    input.click = () => {};                                                  // the browser opens nothing
    md.getUserMedia = async () => { asks++; throw new DOMException('denied', 'NotAllowedError'); };   // the person says no
    const silent = await shoot(), report = JSON.parse(buildDiagnosticsReport()).scannerCamera;
    md.getUserMedia = async () => { asks++; return { getTracks: () => [{ stop() {} }] }; };          // the person allows
    const allowed = await shoot();
    const again = await shoot();                                             // allowed, yet the camera still opens nothing
    window.__ask = { allowed, again, asks };
    scanStatus('');
    input.click = () => window.dispatchEvent(new Event('blur'));             // the camera app takes over the screen
    document.getElementById('scan-shoot').click(); await new Promise(r => setTimeout(r, SCAN_CAMERA_WAIT + 300));
    window.__cam = { silent, report, opened: document.getElementById('scan-status').textContent, lastOpened: scanCameraReport().lastTap.opened };
  } catch (e) { window.__cam = { error: String(e) }; } finally { input.click = real; if (md) md.getUserMedia = realGum; scanCameraState.granted = false; scanStatus(''); } })(); 1""")
check('26 when «📷 Take photo» opens no camera within 1.5 s, the scanner asks for the camera; refused → it says where to allow it and to use the gallery; the 📋 report records it',
      "!!__cam && __cam.silent === t('scanCameraSilent') && __cam.report && __cam.report.lastTap.opened === false && __cam.report.lastTap.asked === 'NotAllowedError' && 'permission' in __cam.report && 'policyAllows' in __cam.report || JSON.stringify(__cam)", timeout=15)
check('26a allowed → «tap Take photo again»; still nothing after that → the explanation, without asking in circles',
      "__ask.allowed === t('scanCameraAllowed') && __ask.again === t('scanCameraSilent') && __ask.asks === 2 || JSON.stringify(__ask)")
# Owner 2026-12-01: photos came only on the second tap. A camera already allowed but slow to start must not be grabbed by
# getUserMedia (that took it from the camera app); the scanner just waits longer.
c.js("""window.__slow = null; (async () => { const input = document.getElementById('scan-camera-input'), real = input.click;
  const md = navigator.mediaDevices, realGum = md && md.getUserMedia, realQuery = navigator.permissions.query; let asks = 0;
  try { scanCameraState.granted = false; scanStatus('');
    navigator.permissions.query = async () => ({ state: 'granted' });
    md.getUserMedia = async () => { asks++; return { getTracks: () => [] }; };
    input.click = () => setTimeout(() => window.dispatchEvent(new Event('blur')), SCAN_CAMERA_WAIT + 800);   // camera opens after 2.3 s
    document.getElementById('scan-shoot').click(); await new Promise(r => setTimeout(r, SCAN_CAMERA_WAIT * 3 + 500));
    window.__slow = { asks, status: document.getElementById('scan-status').textContent, opened: scanCameraReport().lastTap.opened };
  } catch (e) { window.__slow = { error: String(e) }; } finally { input.click = real; md.getUserMedia = realGum; navigator.permissions.query = realQuery; scanCameraState.permission = 'unknown'; scanStatus(''); } })(); 1""")
check('26c a camera already allowed but slow to open is not taken by the page (no getUserMedia) and no message appears',
      "!!__slow && __slow.asks === 0 && __slow.status === '' && __slow.opened === true || JSON.stringify(__slow)", timeout=15)
check('26b when the camera does open (the page loses focus), no message appears',
      "__cam.opened === '' && __cam.lastOpened === true || JSON.stringify(__cam)")

# ---- Escape / Back
c.js("scanOpenEditor(scanState.pages[0]); 1"); time.sleep(1.0)
check('13 Back (overlay stack) closes the editor first', "topOpenOverlay() === 'scanner' && (closeTopOverlay('scanner'), !scanState.edit && scanIsOpen())", timeout=2)
c.js("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); 1"); time.sleep(0.3)
check('13b ... then Escape closes the scanner; the pages stay for this session', "!scanIsOpen() && scanState.pages.length === 6")
c.js("openScanner(); 1"); time.sleep(0.3)
c.js("document.getElementById('scan-clear').click(); 1")
check('14 Clear (in the «More» menu) asks for a second tap', "scanState.pages.length === 6 && document.getElementById('scan-clear').textContent === t('scanClearSure')")
c.js("document.getElementById('scan-clear').click(); 1")
check('14b ... and then clears everything', "scanState.pages.length === 0 && !document.getElementById('scan-empty').hidden")
print('ALL SCANNER CHECKS PASSED')
