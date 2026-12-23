# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""A tap on the blank space of a PDF never opens a translation (owner, 2026-12-23: «tap beside the text closes the window and
stops the voice, but a new translation opens instead»).

Cause: selectWordAtPoint() took the nearest word within 10px of the text-layer box, and that box is itself taller than the
printed letters, so on lines set close together the whole gap belonged to one word or the other.

Now a word is hit on its printed height (letters with their accents and descenders); beside it 1px counts, and up to 3px above
or below when nothing was open, never the middle of a gap between two lines. Everything here is real touch input on a page
drawn by PDF.js; the gaps are measured on the page's canvas, not taken from the text layer. READER_TEST_URL can point elsewhere.
"""
import base64, json, os
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
SIZE, LEAD = 10, 12           # an ordinary book page: 10pt letters, 12pt from line to line
W = lambda units: units * SIZE / 1000


def pdf_b64(rotate=0):
    rows = [('F1', 60, 700, 'Il longe le quai du parc'),          # descenders above ...
            ('F1', 60, 700 - LEAD, 'dans la halle de Lille'),      # ... ascenders below: the smallest visible gap
            ('F1', 60, 600, 'On va \\340 la gare'),                 # «à», «la»
            ('F1', 60, 560, '\\311cole et \\307a jupe'),            # «École», «Ça», «jupe»
            ('F1', 60, 520, 'ga'), ('F2', 60 + W(1112), 520, 'gner'),   # one word in two text items ...
            ('F1', 60, 520 - LEAD, 'halle libre'),                 # ... and a close line under it
            ('F1', 60, 440, 'gauche'), ('F1', 60 + 45, 440, 'droite')]  # two items, no space character between them
    ops = '\n'.join(f'BT /{f} {SIZE} Tf {x:.3f} {y} Td ({t}) Tj ET' for f, x, y, t in rows).encode()
    font = '<< /Type /Font /Subtype /Type1 /BaseFont /%s /Encoding /WinAnsiEncoding >>'
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Count 1 /Kids [4 0 R] >>', (font % 'Helvetica').encode(),
            f'<< /Type /Page /Rotate {rotate}'.encode() + b' /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 3 0 R /F2 6 0 R >> >> /Contents 5 0 R >>',
            f'<< /Length {len(ops)} >>\nstream\n'.encode() + ops + b'\nendstream', (font % 'Helvetica-Bold').encode()]
    data, offsets = b'%PDF-1.4\n', []
    for i, obj in enumerate(objs, 1):
        offsets.append(len(data)); data += f'{i} 0 obj\n'.encode() + obj + b'\nendobj\n'
    xref = len(data)
    data += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode() + b''.join(f'{o:010d} 00000 n \n'.encode() for o in offsets)
    return base64.b64encode(data + f'trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF'.encode()).decode()


c = CDP()
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=800, height=1100, deviceScaleFactor=2, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__errors = []; addEventListener('error', e => __errors.push(e.message));
window.__requests = []; const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith(location.origin) && !url.includes('/api/')) return realFetch(input, init);
  if (url.startsWith('http://127.0.0.1:8880')) {   // the local voice: a request that never ends («loading»)
    if (url.endsWith('/health')) return new Response('{}', { status: window.__localVoice ? 200 : 503 });
    return new Promise((ok, no) => init.signal && init.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
  }
  __requests.push(url);
  if (url.includes('translate')) return new Response(JSON.stringify([[['переклад', 'mot']], null, 'fr']), { status: 200 });
  return new Response('{}', { status: 503 });
};
// a voice that goes on until it is cancelled
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
  speaking: false, pending: false, paused: false, onvoiceschanged: null, addEventListener() {}, resume() {}, pause() {},
  getVoices: () => [{ voiceURI: 'fr', name: 'French', lang: 'fr-FR', localService: true }, { voiceURI: 'uk', name: 'Ukrainian', lang: 'uk-UA', localService: true }],
  cancel() { this.speaking = false; }, speak(u) { this.speaking = true; setTimeout(() => u.onstart && u.onstart({}), 0); } } });
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
''')
c.call('Page.navigate', url=URL)
c.wait("document.readyState === 'complete' && typeof openBookFile === 'function' && !document.body.inert", timeout=60)
c.js(f"""(async () => {{ localStorage.setItem('reader_onboarding_done', '1');
    window.__renders = 0; window.__lastRender = performance.now(); const render = renderPdfPageInto;
    renderPdfPageInto = async (...a) => {{ __renders++; try {{ return await render(...a); }} finally {{ __renders--; __lastRender = performance.now(); }} }};
    window.__opened = []; const open = handleWordOrSelection;
    handleWordOrSelection = (word, ...rest) => {{ __opened.push(word); return open(word, ...rest); }};
    translateLocally = async () => null; machineTranslate = async text => {{ __requests.push('translate ' + text); return {{ plain: 'переклад', html: 'переклад', extras: '' }}; }};   // no engine, no network: a translation at once
    window.__turned = 0; goPrev = goNext = () => {{ __turned++; }};
    await openBookFile(new File([Uint8Array.from(atob('{pdf_b64()}'), ch => ch.charCodeAt(0))], 'Blank taps.pdf', {{ type: 'application/pdf', lastModified: 1 }}));
    if (!state.translateMode) document.getElementById('btn-mode-translate')?.click();
    state.translateMode = true; els.pages.classList.add('mode-translate'); state.autoSpeak = true; return 1; }})()""")
c.wait("document.querySelectorAll('.pdf-text-layer span').length > 5 && __renders === 0", timeout=60)
c.js(r"""
window.__word = (text, nth = 0) => {                 // the word's text-layer box, wherever highlights have cut the nodes
  for (const span of pdfTextSpans(document.querySelector('.pdf-text-layer'))) {
    const chars = pdfSpanChars(span), at = chars.map(ch => ch.ch).join('').indexOf(text);
    if (at < 0 || nth-- > 0) continue;
    const r = document.createRange(); r.setStart(chars[at].node, chars[at].offset);
    const end = chars[at + text.length - 1]; r.setEnd(end.node, end.offset + 1);
    const b = r.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, x: (b.left + b.right) / 2, h: b.height };
  } return null; };
window.__ink = (left, right, top, bottom) => {       // the rows with printed ink in this part of the screen: [[from, to], …]
  const cv = document.querySelector('.pdf-canvas'), b = cv.getBoundingClientRect(), k = cv.width / b.width;
  const x = Math.round((left - b.left) * k), y = Math.round((top - b.top) * k), w = Math.round((right - left) * k), h = Math.round((bottom - top) * k);
  const d = cv.getContext('2d').getImageData(x, y, w, h).data, runs = []; let open = null;
  for (let r = 0; r < h; r++) { let ink = false; for (let i = 0; i < w && !ink; i++) ink = d[(r * w + i) * 4] < 140;
    if (ink && !open) runs.push(open = [r, r + 1]); else if (ink) open[1] = r + 1; else open = null; }
  return runs.map(([a, z]) => [b.top + (y + a) / k, b.top + (y + z) / k]); };
1""")


def pause(s): c.js(f'new Promise(r => setTimeout(r, {int(s * 1000)}))')
def word(text, nth=0): return c.js(f'__word({json.dumps(text)}, {nth})')
def shown(): return c.js("els.tooltip.style.display === 'flex'")
def speaking(): return c.js('speechSynthesis.speaking || !!state.speakingSide || !!localSpeechInFlight || bsBusy()')
def tap(x, y): c.touch_tap(x, y); pause(.12)


def see(text):
    """Scrolls the word's line to the middle of the screen (a large zoom shows only a part of the page)."""
    c.js(f"els.container.scrollTop += __word({json.dumps(text)}).top - 450; 1"); pause(.3)


def fresh():
    """Nothing open, nothing highlighted, silence: the idle reader."""
    c.js('dismissReaderPopup(); state.touchJustCommitted = 0; __opened.length = 0; __requests.length = 0; __turned = 0; 1')


def check(name, ok, detail=None):
    assert ok, (name, detail, c.js('__opened'))
    print('PASS', name, flush=True)


def blank(name, x, y):
    """The tap closes and stops whatever there was, and starts nothing."""
    c.js('__opened.length = 0; __requests.length = 0; 1')
    tap(x, y)
    got = c.js('({ opened: __opened.slice(), requests: __requests.slice(), marked: state.selSpans.length, turned: __turned })')
    check(name, got == {'opened': [], 'requests': [], 'marked': 0, 'turned': 0} and not shown() and not speaking(), (got, shown(), speaking()))


def hits(name, x, y, want):
    c.js('__opened.length = 0; 1')
    assert c.js(f"!!document.elementFromPoint({x}, {y})?.closest('.pdf-page-wrapper')"), (name, 'the test taps the window, not the page')
    tap(x, y)
    got = c.js('__opened.slice()')
    check(name, got == [want] and shown(), (got, x, y))


def select_sentence():
    p = word('halle')
    c.js(f"selectRangeAndTranslate(sentenceRangeAt({p['x']}, {(p['top'] + p['bottom']) / 2}), {p['x']}, {p['top'] + p['h'] / 2}); 1")
    assert c.js('state.selSpans.length > 0') and shown() and speaking(), 'the sentence is highlighted and read aloud'


for zoom in (1, 1.6, 3):
    c.js(f'setPdfScale({zoom}); 1')
    c.wait(f'__renders === 0 && Math.abs(state.pdfScale - {zoom}) < .01 && performance.now() - __lastRender > 400', timeout=40)
    # the window in a corner, so that it never lies over the word tapped next (where it opens is not tested here)
    c.js("document.getElementById('t-corner') || document.head.insertAdjacentHTML('beforeend', '<style id=\"t-corner\">#word-tooltip { top: auto !important; bottom: 0 !important; max-height: 110px !important; }</style>'); 1")
    c.js("(() => { const b = document.querySelector('.pdf-page-wrapper').getBoundingClientRect(), k = b.height / 800, at = els.container.getBoundingClientRect();"
         " els.container.scrollTop += b.top + 90 * k - at.top - 60; els.container.scrollLeft += b.left + 50 * k - at.left - 60; return 1; })()")
    pause(.6)
    fresh()
    up, low = word('quai'), word('halle')
    line = c.js(f"__ink({up['left']}, {up['right']}, {up['top'] - 2}, {low['bottom'] + 2})")
    assert len(line) >= 2, line
    # the visible gap between the two whole lines: the lowest descender («g», «q») and the highest ascender («d», «l»)
    first, last = word('Il longe le quai du parc'), word('dans la halle de Lille')
    rows = c.js(f"__ink({first['left']}, {first['right']}, {first['top'] - 2}, {last['bottom'] + 2})")
    assert len(rows) == 2, ('two printed lines', rows)
    gap_top, gap_bottom = rows[0][1], rows[1][0]
    middle, x = (gap_top + gap_bottom) / 2, word('quai')['x']
    print(f"zoom {zoom}: visible gap {gap_bottom - gap_top:.2f}px (y {gap_top:.2f}–{gap_bottom:.2f}); text-layer boxes {first['h']:.2f}px high, "
          f"{last['top'] - first['bottom']:.2f}px apart; printed lines {rows[0][1] - rows[0][0]:.2f} / {rows[1][1] - rows[1][0]:.2f}px", flush=True)
    z = f'zoom {zoom}: '

    blank(z + 'the gap between two lines, idle: nothing', x, middle)
    hits(z + 'a word opens', x, (up['top'] + up['bottom']) / 2, 'quai')
    blank(z + 'the gap with the window open: it closes, nothing new', x, middle)
    blank(z + 'the gap again, beside a word already looked up: nothing', x, middle)
    tap(low['x'], (low['top'] + low['bottom']) / 2)
    blank(z + 'the gap between two looked-up words: nothing', x, middle)
    fresh(); select_sentence()
    blank(z + 'the gap with a sentence highlighted and read aloud: silence, no highlight, nothing new', x, middle)

    # directly on another word: one tap
    fresh(); hits(z + 'open one word', x, (up['top'] + up['bottom']) / 2, 'quai')
    hits(z + 'then another with ONE tap', low['x'], (low['top'] + low['bottom']) / 2, 'halle')
    hits(z + 'the highlighted word again', low['x'], (low['top'] + low['bottom']) / 2, 'halle')
    select_sentence(); other = word('longe')
    hits(z + 'a word with ONE tap while a sentence is read aloud', other['x'], (other['top'] + other['bottom']) / 2, 'longe')

    # the space between two words: a space character, and two items with none
    for before in ('quai', 'halle', 'la gare', 'jupe', 'droite'):
        see(before); right = word(before)
        start = word('gauche')['right'] if before == 'droite' else word(' ' + before)['left']
        for part in (.5, .75):
            fresh()
            blank(z + f'the space before «{before}» at {part}, idle: nothing', start + (right['left'] - start) * part, (right['top'] + right['bottom']) / 2)
    # short words, accents, descenders: on their printed ink, with the strict rule on (a window is open)
    for text, where in (('à', 'mid'), ('la', 'mid'), ('École', 'top'), ('Ça', 'bottom'), ('jupe', 'bottom'), ('quai', 'bottom'), ('longe', 'bottom')):
        see('la gare' if text == 'la' else text)
        w = word(text) if text != 'la' else dict(word('la gare'), right=word(' gare')['left'])
        w['x'] = (w['left'] + w['right']) / 2
        ink = c.js(f"__ink({w['left']}, {w['right']}, {w['top'] - 1}, {w['bottom'] + (1 if text != 'longe' else 0)})")
        y = {'top': ink[0][0] + .4, 'bottom': ink[-1][1] - .4, 'mid': (ink[0][0] + ink[-1][1]) / 2}[where]
        fresh(); hits(z + f'«{text}» at the {where} of its letters, idle', w['x'], y, text)
        for first_word in ('gare', 'jupe', 'halle'):       # any other word on the screen
            fresh(); far = word(first_word)
            if first_word == text or not c.js(f"(e => e.x > 0 && e.y > 0 && e.x < innerWidth && e.y < innerHeight - 150)({{ x: {far['x']}, y: {far['top']} }})"): continue
            tap(far['x'], (far['top'] + far['bottom']) / 2)
            if shown(): break
        assert shown()
        hits(z + f'«{text}» at the {where} of its letters, a window open', w['x'], y, text)
    # small text stays easy: 2px under a line with nothing below it (idle); the strict rule refuses the same point
    see('jupe'); w = word('jupe'); under = c.js(f"__ink({w['left']}, {w['right']}, {w['top']}, {w['bottom'] + 2})")[-1][1]
    fresh(); hits(z + '2px under a lone word, idle: it opens', w['x'], under + 2, 'jupe')
    blank(z + '3px under a lone word with its window open: it closes', w['x'], under + 3)
    # a word cut into two text items, a close line under it
    see('gner'); g, h = word('gner'), word('halle libre')
    rows = c.js(f"__ink({g['left']}, {g['right']}, {g['top'] - 1}, {h['bottom']})")
    under = (rows[0][1] + rows[1][0]) / 2
    fresh(); blank(z + 'the gap under a split word, idle: nothing', g['x'], under)
    hits(z + 'the split word opens whole', g['x'], (g['top'] + g['bottom']) / 2, 'gagner')
    blank(z + 'the gap under the split word, its window open: it closes', g['x'], under)

c.js('setPdfScale(1); 1')
c.wait('__renders === 0 && Math.abs(state.pdfScale - 1) < .01 && performance.now() - __lastRender > 400', timeout=40)
see('jupe')
up, low = word('quai'), word('halle')
rows = c.js(f"__ink({word('Il longe')['left']}, {word('parc')['right']}, {up['top'] - 2}, {low['bottom'] + 2})")
x, middle, mid = up['x'], (rows[0][1] + rows[1][0]) / 2, (up['top'] + up['bottom']) / 2
upright_k = c.js("+getComputedStyle(document.querySelector('.pdf-text-layer')).getPropertyValue('--total-scale-factor')")
# 2.4px under a word with nothing below it: taken when idle, refused by the strict rule, so it shows which rule a tap got
w = word('jupe'); lone = c.js(f"__ink({w['left']}, {w['right']}, {w['top']}, {w['bottom'] + 2})")[-1][1] + 2.4

fresh(); hits('control: 2.4px under a lone word, idle', w['x'], lone, 'jupe')

fresh(); hits('a word is read aloud', x, mid, 'quai')
c.wait("els.tooltip.style.display === 'none'", timeout=15)
check('the window closed by itself, the voice goes on', speaking())
blank('speech after the window has closed: the gap stops it, nothing new', x, middle)
fresh(); tap(x, mid); c.wait("els.tooltip.style.display === 'none'", timeout=15); assert speaking()
blank('... and so does a tap near a word', w['x'], lone)

# the voice still loading (a request to the local voice server), the window closed
fresh()
c.js("__localVoice = true; localStorage.setItem('reader_local_speech', '1'); localSpeechHealth = { at: Date.now(), ok: true }; speakText('la gare de Lyon', 'orig'); 1")
check('a voice that is still loading', c.js('!!localSpeechInFlight && !state.speakingSide'))
blank('... is stopped by a tap near a word, nothing new', w['x'], lone)
c.js("__localVoice = false; localStorage.setItem('reader_local_speech', '0'); 1")

# the book's own narration (js/book-speech.js): playing, then still decoding
fresh(); c.js('window.__stops = 0; bsCurrent = [{ stop() { __stops++; } }]; 1')
blank("the book's narration playing: the tap stops it, nothing new", w['x'], lone)
check('... stopped once', c.js('__stops === 1'))
fresh()
c.js("window.__decode = bsDecode; bsDecode = () => new Promise(r => { window.__decoded = r; }); bsPlayPlan({}, [{ i: 0, from: 0, to: 1 }], 'x'); 1")
check('the narration still decoding counts as speech', c.js('bsBusy()'))
blank('... and the tap stops it, nothing new', w['x'], lone)
c.js('__decoded({ duration: 1 }); bsDecode = __decode; 1'); pause(.1)
check('... it does not start afterwards', c.js('!bsCurrent && !bsBusy()'))


# the strict rule of one touch never reaches the next: a swipe, a long press, a cancelled touch
def touch(kind, *points): c.call('Input.dispatchTouchEvent', type=kind, touchPoints=[dict(x=px, y=py, id=1) for px, py in points])
def swipe():
    touch('touchStart', (x, mid)); touch('touchMove', (x + 30, mid)); touch('touchMove', (x + 70, mid)); touch('touchEnd')
def hold():
    touch('touchStart', (x, mid)); pause(.5); touch('touchEnd'); pause(.8)
def cancelled():
    touch('touchStart', (x, mid)); touch('touchCancel')
for name, gesture in (('a swipe', swipe), ('a long press', hold), ('a cancelled touch', cancelled)):
    fresh(); tap(x, mid); assert shown()
    gesture(); pause(.2)
    fresh()
    now = word('jupe')
    hits(f'after {name} that closed a window the next tap is an idle one', now['x'], lone + (now['top'] - w['top']), 'jupe')

# a long press still selects from beside the letters
fresh(); touch('touchStart', (x, middle)); pause(.5); touch('touchEnd'); pause(.2)
check('a long press between two lines still finds a word', len(c.js('__opened')) == 1 and shown())

# the mouse follows the same rules
fresh()
c.call('Emulation.setTouchEmulationEnabled', enabled=False)
def click(px, py):
    for kind in ('mousePressed', 'mouseReleased'): c.call('Input.dispatchMouseEvent', type=kind, x=px, y=py, button='left', clickCount=1)
    pause(.12)
click(x, mid); check('mouse: a word opens', c.js('__opened.slice()') == ['quai'] and shown())
click(x, middle); check('mouse: the gap closes the window, nothing new', c.js('__opened.length') == 1 and not shown())

# a page turned by the file (/Rotate): the lines run down or up the screen, and the same distances hold across them
offset = middle - mid
for rotate, (ax, ay) in ((90, (-1, 0)), (180, (0, -1)), (270, (1, 0))):
    c.js(f"""(async () => {{ dismissReaderPopup(); await openBookFile(new File([Uint8Array.from(atob('{pdf_b64(rotate)}'), ch => ch.charCodeAt(0))],
        'Turned {rotate}.pdf', {{ type: 'application/pdf', lastModified: 1 }})); state.translateMode = true; els.pages.classList.add('mode-translate'); return 1; }})()""")
    c.wait("document.querySelectorAll('.pdf-text-layer span').length > 5 && __renders === 0 && performance.now() - __lastRender > 400", timeout=40)
    b = c.js("(() => { const b = __word('quai'); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, k: +getComputedStyle(document.querySelector('.pdf-text-layer')).getPropertyValue('--total-scale-factor') }; })()")
    d = offset * b['k'] / upright_k
    at = lambda px, py: c.js(f"selectWordAtPoint({px}, {py})")
    check(f'a page turned by {rotate}: the word itself', at(b['x'], b['y']) == 'quai', b)
    check(f'a page turned by {rotate}: the gap to the next line is blank', at(b['x'] + ax * d, b['y'] + ay * d) is None, (b, d))
    check(f'a page turned by {rotate}: the next line', at(b['x'] + ax * d * 2, b['y'] + ay * d * 2) is not None)
assert c.js('__errors.length === 0'), c.js('__errors')
print('ALL PDF BLANK TAP CHECKS PASSED')
