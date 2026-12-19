# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Whole-page translation in books that turn sideways (js/page-translate.js ptFlowPage, owner 2026-12-18: «там, де йде
перегортання сторінок якось в бік, то там не з'являється»): TXT, and the formats read as TXT (Markdown here), lay a chapter
out in columns; «Перекласти сторінку» is offered over the sentences on screen, a press translates them (the screen as
context), a tapped word then answers from it with no request of its own; the next screen asks only for the sentences no
screen has translated yet; the device keeps them by chapter, so after a restart or a font size change (the column breaks
move) the screen needs no request and shows no button. The AI is mocked: no request leaves the browser."""
import json, os, time

from browser_cdp import CDP

c = CDP(); c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=900, height=1200, deviceScaleFactor=1, mobile=False)
c.call('Page.navigate', url=os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html'))
c.wait("document.readyState==='complete' && !document.body.inert && typeof pageTranslationFor==='function' && typeof openBookFile==='function'", timeout=30)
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
      const prompt = String(body.input || (body.messages ? body.messages.map(m => m.content).join('\n') : ''));
      const range = /речення (\d+)–(\d+)/.exec(prompt);
      const lines = {};
      for (const m of prompt.matchAll(/^\[(\d+)\] (.*)$/gm)) lines[m[1]] = m[2];
      __calls.push({ task: range ? 'page' : 'other', body, asked: range ? Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, k) => lines[Number(range[1]) + k]) : [] });
      if (!range) return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"direct":"ОКРЕМИЙ","context":null}' }] }] }), { status: 200 });
      const s = [];
      for (let i = Number(range[1]); i <= Number(range[2]); i++) {
        const words = (lines[i].match(/[\p{L}\p{N}'’-]+/gu) || []).filter(w => /\p{L}/u.test(w));
        s.push({ i, t: words.map(w => 'Т_' + w).join(' ') + '.', w: words.map(w => ({ a: w, b: 'ПЕР_' + w, c: 'Т_' + w })), x: [] });
      }
      await new Promise(r => setTimeout(r, 150));
      return new Response(JSON.stringify({ status: 'completed', model: body.model, usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 },
        output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify({ s }) }] }] }), { status: 200 });
    }
    return real(url, o);
  };
  state.openaiKey = 'sk-test-own'; state.groqKey = ''; state.aiRouting = 'auto'; state.targetLang = 'uk'; state.translateMode = true;
  sharedAiProviders.groq = false; sharedAiProviders.openai = false;
  document.body.classList.add('immersive-mode', 'mode-translate-on'); els.container.classList.add('mode-translate');
  return 1;
})()""")

TEXT = '\n'.join(f'Sentence number {n} tells about the word k{n}x and goes on with many more ordinary words that fill the line of this little book nicely, one after another, until it ends here.' for n in range(1, 49))
c.js("window.__open = 0; openBookFile(new File([%s], 'lecture.txt', {type: 'text/plain', lastModified: 11})).then(() => { window.__open = 1; }); 1" % json.dumps(TEXT))
c.wait("window.__open === 1 && state.format === 'txt' && !!els.pages.querySelector('.txt-block')", timeout=20)
c.js("state.translateMode = true; document.body.classList.add('immersive-mode', 'mode-translate-on'); 1")

# 0. The button over a sideways page; nothing is sent while the page just stays on screen.
check('0 a TXT page that turns sideways offers «Перекласти сторінку»', "!document.getElementById('pt-button').hidden && /Перекласти сторінку|Translate page/.test(document.getElementById('pt-button').textContent)", timeout=15)
check('0a ... the page is the sentences on screen, not the whole chapter', "(() => { const m = ptMainPage(); return !!m && m.flow && m.sentences.length >= 3 && m.sentences.length < 48 && /k1x/.test(m.sentences[0]); })()")
c.js("new Promise(r => setTimeout(r, 2500))")
check('0b ... and nothing is sent by itself', "__calls.length === 0")

# 1. A press: the sentences on screen go out, the screen as context, gpt-5.4 with the schema; then «done», then hidden.
c.js("window.__screen1 = ptMainPage().sentences.slice(); document.getElementById('pt-button').click(); 1")
check('1 a press translates the screen', "__calls.some(x => x.task === 'page')", timeout=10)
check('1a ... gpt-5.6-luna with a strict JSON schema, every chunk with the whole screen',
      "__calls.filter(x => x.task === 'page').every(x => x.body.model === 'gpt-5.6-luna' && x.body.text && x.body.text.format.type === 'json_schema' && __screen1.every(s => x.body.input.includes(s)))")
check('1b ... the button says it is done', "/Сторінку перекладено|Page translated/.test(document.getElementById('pt-button').textContent)", timeout=10)
check('1c ... and goes away', "document.getElementById('pt-button').hidden", timeout=8)

# 2. A tapped word on that screen answers from it, with no request of its own.
c.js("window.__before = __calls.length; 1")
c.js(r"""(() => {
  const walker = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT);
  let node; while ((node = walker.nextNode()) && !node.nodeValue.includes('k2x')) {}
  const i = node.nodeValue.indexOf('k2x'), r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 3);
  const b = r.getBoundingClientRect(), el = node.parentElement;
  const opts = { bubbles: true, cancelable: true, view: window, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 };
  el.dispatchEvent(new MouseEvent('mousedown', opts)); el.dispatchEvent(new MouseEvent('mouseup', opts)); el.dispatchEvent(new MouseEvent('click', opts));
  return 1;
})()""")
check('2 the tapped word shows the page translation', "els.ttTranslation.textContent.includes('ПЕР_k2x')", timeout=8)
check('2a ... with no request of its own', "__calls.length === __before")
c.js("typeof hideTooltip === 'function' && hideTooltip(); 1")

# 3. The next page: offered again; a press asks only for the sentences no screen has translated yet, in stretches.
c.js("goNext(); 1")
check('3 the next page offers the button again', "(() => { const m = ptMainPage(); return !!m && !m.sentences.includes(__screen1[0]) && !document.getElementById('pt-button').hidden && document.getElementById('pt-button').dataset.action === 'flow'; })()", timeout=10)
c.js("window.__before = __calls.length; window.__screen2 = ptMainPage().sentences.slice(); document.getElementById('pt-button').click(); 1")
check('3a a press translates it', "__calls.slice(__before).some(x => x.task === 'page')", timeout=10)
check('3b ... asking only for sentences not translated on the first screen',
      "__calls.slice(__before).filter(x => x.task === 'page').every(x => x.asked.every(s => !__screen1.includes(s)))")
check('3c ... and the whole of the second screen is answered', "(() => __screen2.every(s => ptKnown(s, 'uk')))()", timeout=10)

# 4. Kept on the device by chapter: after a «restart» (memory emptied) the first screen answers with no request, no button.
c.js("window.__saved = 0; __pageCache.saving().then(() => { window.__saved = 1; }); 1")
c.wait("window.__saved === 1", timeout=10)
check('4 the screens are saved under the chapter', "__pageCache.books().then(b => b.length === 1 && b[0].pages >= 2)", timeout=5)
c.js("ptPages.clear(); ptcTried.clear(); ptFlowCache = null; ptFlowMissing = null; window.__before = __calls.length; goPrev(); 1")
check('4a after a restart the first screen comes back from the device', "(pageTranslationFor('k1x', false, __screen1[0], 'uk') || {}).translation === 'ПЕР_k1x'", timeout=10)
check('4b ... with no button and no request', "document.getElementById('pt-button').hidden && __calls.length === __before", timeout=5)

# 5. A bigger font moves the column breaks: the screen's sentences are all known, so no button and no request.
c.js("setReaderFontSize(state.fontSize + 4); 1")
c.js("new Promise(r => setTimeout(r, 2500))")
check('5 after a font size change the known screen needs no button', "!!ptMainPage() && document.getElementById('pt-button').hidden && __calls.length === __before")

# 6. Markdown (read as TXT, paragraphs in HTML) gets the button too.
MD = '\n\n'.join(f'Paragraph {n} speaks about m{n}z in a few plain words. It has a second sentence too.' for n in range(1, 30))
c.js("window.__open = 0; openBookFile(new File([%s], 'notes.md', {type: 'text/markdown', lastModified: 12})).then(() => { window.__open = 1; }); 1" % json.dumps(MD))
c.wait("window.__open === 1 && state.format === 'txt'", timeout=20)
c.js("state.translateMode = true; document.body.classList.add('immersive-mode', 'mode-translate-on'); 1")
check('6 a Markdown book offers the button too', "!document.getElementById('pt-button').hidden && /Перекласти сторінку|Translate page/.test(document.getElementById('pt-button').textContent) && /m1z/.test(ptMainPage().sentences[0])", timeout=15)

# 7. Learning mode off: no button.
c.js("state.translateMode = false; 1")
check('7 Learning mode off: no button', "document.getElementById('pt-button').hidden", timeout=5)

if failures:
    raise SystemExit('FAILED: ' + ', '.join(failures))
print('page_translate_flow_browser: all checks passed')
