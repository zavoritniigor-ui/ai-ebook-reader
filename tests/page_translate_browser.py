# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Whole-page translation (js/page-translate.js): a PDF page that fills the screen is translated in the background, in
chunks that each carry the whole page, with a strict JSON schema on gpt-5.4; a tapped word then answers from it at once,
without a request of its own. No page request when the free gpt-5.4 pool is spent or Learning mode is off.
The AI is mocked: no request leaves the browser."""
import base64, json, os

from browser_cdp import CDP, pdf_bytes

c = CDP(); c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=900, height=1200, deviceScaleFactor=1, mobile=False)
c.call('Page.navigate', url=os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html'))
c.wait("document.readyState==='complete' && !document.body.inert && typeof pageTranslationFor==='function'", timeout=30)
failures = []
def check(name, expr, timeout=0):
    try:
        if timeout: c.wait(expr, timeout=timeout)
        ok = bool(c.js(expr))
    except TimeoutError:
        ok = False
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: failures.append(name)

c.js(r"""(() => {
  localStorage.clear();
  window.__calls = [];
  const real = window.fetch;
  window.fetch = async (url, o = {}) => {
    const u = String(url);
    if (u.includes('/api/ai') && (!o.method || o.method === 'GET')) return new Response(JSON.stringify({groq: false, openai: false}), {status: 200, headers: {'content-type': 'application/json'}});
    if (u === 'https://api.openai.com/v1/responses' || u.startsWith('/api/ai')) {
      const body = JSON.parse(o.body);
      const prompt = String(body.input);
      const range = /речення (\d+)–(\d+)/.exec(prompt);
      const task = range ? 'page' : 'other';
      __calls.push({ task, body });
      if (!range) return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"direct":"ОКРЕМИЙ","context":null}' }] }] }), { status: 200 });
      const lines = {};
      for (const m of prompt.matchAll(/^\[(\d+)\] (.*)$/gm)) lines[m[1]] = m[2];
      const s = [];
      for (let i = Number(range[1]); i <= Number(range[2]); i++) {
        const words = (lines[i].match(/[\p{L}\p{N}'’-]+/gu) || []).filter(w => /\p{L}/u.test(w));
        s.push({ i, t: 'РЕЧЕННЯ ' + i, w: words.map(w => ({ a: w, b: 'ПЕР_' + w })), x: i === 0 ? [{ a: 'Hello world', b: 'привіт усім' }] : [] });
      }
      await new Promise(r => setTimeout(r, 150));
      return new Response(JSON.stringify({ status: 'completed', model: body.model, usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 },
        output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify({ s }) }] }] }), { status: 200 });
    }
    return real(url, o);
  };
  state.openaiKey = 'sk-test-own'; state.groqKey = ''; state.aiRouting = 'auto';
  sharedAiProviders.groq = false; sharedAiProviders.openai = false;
  return 1;
})()""")

data = base64.b64encode(pdf_bytes()).decode()
c.js(f"""(async () => {{
  state.format = 'pdf'; state.pdfScale = 1; state.pdfFit = 'width'; state.bookKey = 'page-translate-test'; state.targetLang = 'uk';
  state.translateMode = true;
  document.body.classList.add('pdf-mode', 'immersive-mode', 'mode-translate-on'); els.container.classList.add('mode-translate');
  const file = new File([Uint8Array.from(atob('{data}'), ch => ch.charCodeAt(0))], 'fixture.pdf');
  await initPdf(file);
  return 1;
}})()""")

# 1. The first page fills the reader's width: after a short dwell it is translated, in chunks, on gpt-5.4 with a strict schema.
check('1 a page that fills the screen is translated in the background', "__calls.some(x => x.task === 'page')", timeout=15)
check('1b ... and its sentences are ready', "readerPageTranslation().some(p => p.sentences >= 3)", timeout=10)
check('1c ... gpt-5.4, strict JSON schema, no reasoning',
      "__calls.some(x => x.task === 'page') && __calls.filter(x => x.task === 'page').every(x => x.body.model === 'gpt-5.4' && x.body.text && x.body.text.format.type === 'json_schema' && x.body.text.format.strict === true && x.body.reasoning.effort === 'none')")
check('1d ... every chunk carries the whole page as context',
      "__calls.some(x => x.task === 'page') && __calls.filter(x => x.task === 'page').every(x => /\\[0\\] Hello world\\./.test(x.body.input) && /Lower text for zoom and pan\\./.test(x.body.input))")

# 2. A tapped word answers from the page at once: its own translation, the idiom it stands in, and no request of its own.
c.js("window.__before = __calls.length; 1")
c.js(r"""(async () => {
  const span = [...document.querySelectorAll('.pdf-page-wrapper[data-page="1"] .pdf-text-layer span')].find(s => /Hello/.test(s.textContent));
  const r = document.createRange(); const node = span.firstChild; const i = node.nodeValue.indexOf('world');
  r.setStart(node, i); r.setEnd(node, i + 5);
  const b = r.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, view: window, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 };
  span.dispatchEvent(new MouseEvent('mousedown', opts)); span.dispatchEvent(new MouseEvent('mouseup', opts)); span.dispatchEvent(new MouseEvent('click', opts));
  return 1;
})()""")
check('2 the tapped word shows the page translation', "els.ttTranslation.textContent.includes('ПЕР_world')", timeout=8)
check('2b ... with the set expression it stands in', "els.ttTranslation.textContent.includes('привіт усім')")
check('2c ... and no request of its own', "__calls.length === __before")

# 3. A whole tapped sentence answers from the page too; a word of another page or another sentence does not.
check('3 a whole sentence answers from the page', "(pageTranslationFor('Hello world.', true, 'Hello world.', 'uk') || {}).translation === 'РЕЧЕННЯ 0'")
check('3b another target language does not', "pageTranslationFor('world', false, 'Hello world.', 'en') === null")
check('3c an unknown sentence does not', "pageTranslationFor('world', false, 'Hello there world.', 'uk') === null")

# 4. Elided and joined forms: «l'atelier» / «atelier», «sommes allés» / «allés».
c.js(r"""(() => {
  ptPages.set('t|1|uk', { epoch: readerEpoch.book, target: 'uk', controller: new AbortController(),
    sentences: new Map([['Nous sommes allés à l’atelier.', { t: 'Ми пішли до майстерні.', w: [['sommes allés', 'пішли'], ['l’atelier', 'майстерні']], x: [] }]]) });
  return 1;
})()""")
check("4 l'atelier (typed apostrophe) finds l’atelier", "(pageTranslationFor(\"l'atelier\", false, 'Nous sommes allés à l’atelier.', 'uk') || {}).translation === 'майстерні'")
check('4b atelier finds l’atelier', "(pageTranslationFor('atelier', false, 'Nous sommes allés à l’atelier.', 'uk') || {}).translation === 'майстерні'")
check('4c allés finds «sommes allés»', "(pageTranslationFor('allés', false, 'Nous sommes allés à l’atelier.', 'uk') || {}).translation === 'пішли'")

# 5. The free gpt-5.4 pool is spent (gpt-5.4-mini would answer): no page is translated.
c.js("""(() => { localStorage.setItem('reader_openai_pool_usage', JSON.stringify({ day: new Date().toISOString().slice(0, 10), used: { 'gpt-5.4': 999999 } }));
  window.__pageCalls = __calls.filter(x => x.task === 'page').length; goToPhysicalPage(10, { instant: true }); return 1; })()""")
c.js("new Promise(r => setTimeout(r, 3500))")
check('5 pool spent: the new page is not translated', "__calls.filter(x => x.task === 'page').length === __pageCalls && !readerPageTranslation().some(p => /\\|10\\|/.test(p.key))")

# 6. Learning mode off: no page is translated either.
c.js("""(() => { localStorage.removeItem('reader_openai_pool_usage'); state.translateMode = false; goToPhysicalPage(20, { instant: true }); return 1; })()""")
c.js("new Promise(r => setTimeout(r, 3500))")
check('6 Learning mode off: the page is not translated', "__calls.filter(x => x.task === 'page').length === __pageCalls")
c.js("state.translateMode = true; 1")
check('6b ... and on again: it is', "__calls.filter(x => x.task === 'page').length > __pageCalls", timeout=10)

if failures:
    raise SystemExit('FAILED: ' + ', '.join(failures))
print('ALL PASS')
