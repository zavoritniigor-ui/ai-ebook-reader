# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Пам'ять на пристрої» (js/storage-usage.js, owner 2026-12-08: the site took 7.7 GB on the tablet).

The dialog shows the parts the site keeps; «Очистити кеш» deletes only the cache part (an OCR-like cache, a leftover cache
of an unknown name, a stray OPFS file) and never a book on the shelf, a saved translation, the app's offline copy, the
on-device AI cache or reading progress. Audio stored twice under two copies of one book is found, and «Прибрати копії»
(two taps) removes only the copy that the kept one also has. No console errors.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=850, deviceScaleFactor=1, mobile=False)
READY = "document.readyState==='complete' && !document.body.inert && !!window.__storage && typeof shelveBook==='function'"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__stErrors = [];
    addEventListener('error', e => window.__stErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__stErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__stErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }""")


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result, c.js("JSON.stringify({open:document.getElementById('storage-dialog').open, total:document.querySelector('#storage-dialog .st-total')?.textContent, groups:[...document.querySelectorAll('#storage-dialog li')].map(l=>l.dataset.group), err: window.__stErrors})"))
    print('PASS', name, flush=True)


def run(expr, timeout=30):
    c.js("window.__r = undefined; (async () => { %s })().then(v => { window.__r = JSON.stringify(v === undefined ? null : v); }, e => { window.__r = JSON.stringify({ error: String(e && e.message || e) }); }); 1" % expr)
    c.wait("window.__r !== undefined", timeout=timeout)
    return json.loads(c.js("window.__r"))


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
run("""for (const n of await caches.keys()) await caches.delete(n);
       for (const d of await indexedDB.databases()) await new Promise(r => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; });""")
c.call('Page.reload'); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); 1")

# 1. the pure duplicate finder keeps the bigger copy and drops only what that copy also has
dup = run("""const rows = [
    { store: 'track', id: 'A_1\\u0000one\\u00000-1', bookKey: 'reader_bookmark_a.pdf_10_1', part: '\\u0000one\\u00000-1', bytes: 100 },
    { store: 'track', id: 'A_1\\u0000one\\u00000-2', bookKey: 'reader_bookmark_a.pdf_10_1', part: '\\u0000one\\u00000-2', bytes: 100 },
    { store: 'track', id: 'A_2\\u0000one\\u00000-1', bookKey: 'reader_bookmark_a.pdf_10_2', part: '\\u0000one\\u00000-1', bytes: 100 },
    { store: 'track', id: 'A_2\\u0000one\\u00000-9', bookKey: 'reader_bookmark_a.pdf_10_2', part: '\\u0000one\\u00000-9', bytes: 5 },
    { store: 'speech', id: 'B_1 v', bookKey: 'reader_bookmark_b.pdf_20_1', part: 'v', bytes: 50 } ];
    const d = window.__storage.duplicates(rows); return { ids: d.rows.map(r => r.id), bytes: d.bytes };""")
assert dup == {'ids': ['A_2\u0000one\u00000-1'], 'bytes': 100}, dup
print('PASS 1 duplicates: the bigger copy stays, only a shared track of the other copy goes', flush=True)

# 2. fill the storage: a shelf book, a saved translation, the app shell, an on-device AI cache, an OCR cache, an unknown
#    cache, an OPFS file and one book's audio under two copies
setup = run("""
    const big = n => new Blob([new Uint8Array(n)]);
    await shelveBook(new File([big(300000)], 'keep.txt', { type: 'text/plain', lastModified: 5 }), 'reader_bookmark_keep.txt_300000_5');
    await new Promise((res, rej) => { const q = indexedDB.open('reader-translations', 1);
        q.onupgradeneeded = () => { const st = q.result.createObjectStore('tr', { keyPath: 'k' }); st.createIndex('at', 'at'); };
        q.onsuccess = () => { const tx = q.result.transaction('tr', 'readwrite');
            tx.objectStore('tr').put({ k: 'fr|uk|chat', v: 'кіт', at: Date.now() });
            tx.oncomplete = () => { q.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; q.onerror = () => rej(q.error); });
    await (await caches.open('ai-reader-shell-test')).put('/x-shell', new Response(big(40000)));
    await (await caches.open('reader-device-llm')).put('/x-model', new Response(big(500000)));
    await (await caches.open('reader-scan-ocr')).put('/x-ocr', new Response(big(200000)));
    await (await caches.open('reader-old-tts')).put('/x-tts', new Response(big(150000)));
    const root = await navigator.storage.getDirectory(); const fh = await root.getFileHandle('stray.bin', { create: true });
    const w = await fh.createWritable(); await w.write(big(70000)); await w.close();
    const db = await baDb(); const tx = db.transaction(['tracks', 'blobs', 'speech'], 'readwrite');
    for (const [key, n] of [['reader_bookmark_a.pdf_10_1', 2], ['reader_bookmark_a.pdf_10_2', 1]]) for (let i = 1; i <= n; i++) {
        const id = key + '\\u0000one\\u00000-0--0-' + i;
        tx.objectStore('tracks').put({ id, bookKey: key, set: 'one', track: i, name: i + '.mp3', size: 120000 });
        tx.objectStore('blobs').put({ id, bookKey: key, blob: big(120000) }); }
    await new Promise(r => { tx.oncomplete = r; });
    localStorage.setItem('reader_bookmark_keep.txt_300000_5', '{"currentIndex":3}');
    return true;""")
assert setup is True, setup

m = run("const m = await window.__storage.measure(); return { g: m.groups, dupes: m.audioDupes.bytes, usage: m.usage, opfs: m.opfs };")
g = m['g']
assert g['books'] >= 300000 and g['deviceAi'] >= 500000 and g['app'] >= 40000, m
assert g['cache'] >= 200000 + 150000 + 70000, m
assert g['audio'] >= 3 * 120000 and 120000 <= m['dupes'] < 2 * 120000, m
assert g['notes'] > 0 and m['usage'] is not None, m
print('PASS 2 every part is measured (books, audio, notes, AI, app, cache) and the audio copy is found', flush=True)

# 3. the dialog opens from the settings row and lists the parts with a size
c.js("document.getElementById('btn-storage').click(); 1")
check('3 the dialog shows the total and the parts', "document.getElementById('storage-dialog').open && /\\d/.test(document.querySelector('#storage-dialog .st-total').textContent) && ['books','audio','deviceAi','cache'].every(g => !!document.querySelector('#storage-dialog li[data-group=\"' + g + '\"] .st-size'))", timeout=20)

# 4. «Очистити кеш» deletes only the cache part
c.js("document.querySelector('#storage-dialog .st-clear').click(); 1")
check('4a a «freed» line appears', "/\\d/.test(document.querySelector('#storage-dialog .st-done').textContent)", timeout=20)
left = run("""const names = await caches.keys(); const root = await navigator.storage.getDirectory(); const files = [];
    for await (const [n] of root.entries()) files.push(n);
    return { names: names.sort(), files, books: (await listShelfBooks()).map(b => b.name), progress: localStorage.getItem('reader_bookmark_keep.txt_300000_5'),
        tr: (await indexedDB.databases()).some(d => d.name === 'reader-translations') };""")
assert [n for n in left['names'] if not n.startswith('ai-reader-shell-')] == ['reader-device-llm'], left   # the shell is sw.js's (its activate may drop the test one)
assert 'stray.bin' not in left['files'] and left['books'] == ['keep.txt'] and left['progress'] and left['tr'], left
print('PASS 4b cache gone; book, translations, progress, app copy and AI model kept', flush=True)

# 5. «Прибрати копії» needs two taps and removes only the duplicated track
c.js("[...document.querySelectorAll('#storage-dialog .st-del')].find(b => b.closest('.st-sub')).click(); 1")
time.sleep(0.3)
assert run("const db = await baDb(); return (await new Promise(r => { const q = db.transaction('tracks').objectStore('tracks').count(); q.onsuccess = () => r(q.result); }));") == 3
c.js("[...document.querySelectorAll('#storage-dialog .st-del')].find(b => b.closest('.st-sub')).click(); 1")
check('5a the copy is removed after the second tap', "!document.querySelector('#storage-dialog .st-sub')", timeout=20)
keys = run("const db = await baDb(); const all = s => new Promise(r => { const q = db.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => r(q.result); }); return { t: await all('tracks'), b: await all('blobs') };")
assert sorted(keys['t']) == sorted(keys['b']) and len(keys['t']) == 2 and all(k.startswith('reader_bookmark_a.pdf_10_1') for k in keys['t']), keys
print('PASS 5b the bigger copy keeps both tracks, track and its audio removed together', flush=True)

# 6. delete the on-device AI model with two taps
c.js("document.querySelector('#storage-dialog li[data-group=\"deviceAi\"] .st-del').click(); 1")
c.js("document.querySelector('#storage-dialog li[data-group=\"deviceAi\"] .st-del').click(); 1")
check('6 the AI model is gone and its row too', "!document.querySelector('#storage-dialog li[data-group=\"deviceAi\"]')", timeout=20)
assert run("return (await caches.keys()).includes('reader-device-llm');") is False

c.js("document.querySelector('#storage-dialog .gm-close').click(); 1")
check('7 closes; no console errors', "!document.getElementById('storage-dialog').open && (window.__stErrors.length === 0 || window.__stErrors)")
