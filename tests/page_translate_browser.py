# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Whole-page translation (js/page-translate.js): ON REQUEST only (owner, 2026-12-17) -- a PDF page that fills the screen is
NOT sent anywhere by itself; «Перекласти сторінку» above it translates it, in chunks that each carry the whole page, with a
strict JSON schema on gpt-5.4; a tapped word then answers from it at once, without a request of its own, and so does a
selection: a part of a sentence (the matching part of its translation, by each word's piece "c"), a sentence, several, a
paragraph. No button and no request when the free gpt-5.4 pool is spent or Learning mode is off. Strong models only (owner,
2026-12-18: a page's translation is kept): the owner's Crusoe key (gpt-oss-120b) never translates a page, even with Gemini
unavailable; the page goes to GPT-5.4. A translated page is saved on the device (IndexedDB, under the PDF itself, gzipped,
within the book's own size) only when gpt-5.4 or Gemini made it, and comes back with no request after a restart or from a renamed
copy; «Пам'ять на пристрої» shows and deletes it. The AI is mocked: no request leaves the browser."""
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
  window.__calls = []; window.__crusoe = 'ok';
  const real = window.fetch;
  window.fetch = async (url, o = {}) => {
    const u = String(url);
    if (u.includes('/api/ai') && (!o.method || o.method === 'GET')) return new Response(JSON.stringify({groq: false, openai: false}), {status: 200, headers: {'content-type': 'application/json'}});
    // The owner's Crusoe (Chat Completions): window.__crusoe = 'ok' | 'no-schema' (400 while response_format is sent) | 'junk'.
    if (u === '/api/ai?provider=crusoe') {
      const body = JSON.parse(o.body);
      const prompt = String(body.messages[body.messages.length - 1].content);
      __calls.push({ task: 'crusoe', body });
      if (__crusoe === 'no-schema' && body.response_format) return new Response(JSON.stringify({ error: { message: 'response_format not supported' } }), { status: 400 });
      const range = /речення (\d+)–(\d+)/.exec(prompt);
      const lines = {};
      for (const m of prompt.matchAll(/^\[(\d+)\] (.*)$/gm)) lines[m[1]] = m[2];
      const s = [];
      for (let i = Number(range[1]); i <= Number(range[2]); i++) {
        const words = (lines[i].match(/[\p{L}\p{N}'’-]+/gu) || []).filter(w => /\p{L}/u.test(w));
        s.push({ i, t: words.map(w => 'К_' + w).join(' ') + '.', w: words.map(w => ({ a: w, b: 'КР_' + w, c: 'К_' + w })), x: [] });
      }
      const content = __crusoe === 'junk' ? 'вибачте, не можу' : '```json\n' + JSON.stringify({ s }) + '\n```';
      return new Response(JSON.stringify({ model: 'openai/gpt-oss-120b', usage: { prompt_tokens: 10, completion_tokens: 10 },
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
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
        s.push({ i, t: words.map(w => 'Т_' + w).join(' ') + '.', w: words.map(w => ({ a: w, b: 'ПЕР_' + w, c: 'Т_' + w })), x: i === 0 ? [{ a: 'Hello world', b: 'привіт усім' }] : [] });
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

# 0. On request only: a page that fills the screen is not sent anywhere by itself; the button above it offers the translation.
check('0 the button offers to translate the page', "!document.getElementById('pt-button').hidden && /Перекласти сторінку|Translate page/.test(document.getElementById('pt-button').textContent)", timeout=15)
c.js("new Promise(r => setTimeout(r, 3500))")
check('0b ... and nothing is sent while the page just stays on screen', "__calls.length === 0 && readerPageTranslation().length === 0")
check('0c ... the button is shown above the page while reading', "getComputedStyle(document.getElementById('pt-button')).display === 'block'")

# 1. A press: the page is translated, in chunks, on gpt-5.4 with a strict schema; the button shows the progress, then «done».
c.js("document.getElementById('pt-button').click(); 1")
check('1 a press translates the page', "__calls.some(x => x.task === 'page')", timeout=15)
check('1a ... the button shows the progress', "document.getElementById('pt-button').disabled && document.getElementById('pt-button').getAttribute('aria-busy') === 'true'")
check('1b ... and its sentences are ready', "readerPageTranslation().some(p => p.sentences >= 3)", timeout=10)
check('1e ... then the button says it is done, and goes away', "/Сторінку перекладено|Page translated/.test(document.getElementById('pt-button').textContent)", timeout=5)
check('1f ... (gone after a few seconds)', "document.getElementById('pt-button').hidden", timeout=8)
check('1c ... gpt-5.6-luna (owner, 2026-12-19: the fastest for everyone), strict JSON schema, no reasoning',
      "JSON.stringify(ptProviders()) === '[\"openai-luna\",\"openai\"]' && __calls.some(x => x.task === 'page') && __calls.filter(x => x.task === 'page').every(x => x.body.model === 'gpt-5.6-luna' && x.body.text && x.body.text.format.type === 'json_schema' && x.body.text.format.strict === true && x.body.reasoning.effort === 'none')")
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
# 2m. The mark beside it is the model that translated that sentence of the page (owner, 2026-12-18: Gemini's pages all showed 🧠).
check('2m ... marked 🧠: GPT-5.6 Luna translated this page', "els.ttTranslation.textContent.includes('🧠') && !els.ttTranslation.textContent.includes('✨') && (pageTranslationFor('world', false, 'Hello world.', 'uk') || {}).by === 'openai-luna'")

# 3. A whole tapped sentence answers from the page too; a word of another page or another sentence does not.
check('3 a whole sentence answers from the page', "(pageTranslationFor('Hello world.', true, 'Hello world.', 'uk') || {}).translation === 'Т_Hello Т_world.'")
check('3b another target language does not', "pageTranslationFor('world', false, 'Hello world.', 'en') === null")
check('3c a sentence the page does not have: the word as the page renders it (one way only), no request', "(pageTranslationFor('world', false, 'Hello there world.', 'uk') || {}).translation === 'ПЕР_world' && readerPageTaps().slice(-1)[0].how === 'page-word'")
check('3d a word the page does not have does not', "pageTranslationFor('zebra', false, 'Hello there zebra.', 'uk') === null")

# 2d-2f. The popup's ⤢ widens the tapped word to the end of its sentence, then to the sentence: both from the page, no request.
c.js("window.__before = __calls.length; els.ttExpandBtn.click(); 1")
check('2d the word to the end of its sentence answers from the page', "els.ttOriginal.textContent === 'world.' && els.ttTranslation.textContent.startsWith('Т_world.')", timeout=8)
check('2e ... with its word links and no request of its own', "!!els.ttTranslation.querySelector('[data-alignment]') && __calls.length === __before")
c.js("els.ttExpandBtn.click(); 1")
check('2f the whole sentence answers from the page', "els.ttOriginal.textContent === 'Hello world.' && els.ttTranslation.textContent.startsWith('Т_Hello Т_world.') && __calls.length === __before", timeout=8)

# 2n-2p. A sentence Gemini translated is marked ✨ (after ⤢ above: those checks need the popup on «world»).
c.js("""(() => { for (const e of ptPages.values()) for (const h of e.sentences.values()) h.by = 'gemini';
  for (const k of Object.keys(state.translationCache)) delete state.translationCache[k]; return 1; })()""")
c.js("els.ttCloseBtn.click(); els.ttTranslation.textContent = ''; 1")
c.js("new Promise(r => setTimeout(r, 400))")
c.js(r"""(async () => {
  // another word of the same sentence (a second tap on «world» closes its own tooltip): «Hello», wherever the first tap left it
  const layer = document.querySelector('.pdf-page-wrapper[data-page="1"] .pdf-text-layer');
  const tw = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT); let node = null;
  while (tw.nextNode()) if (tw.currentNode.nodeValue.includes('Hello')) { node = tw.currentNode; break; }
  const span = node.parentElement, r = document.createRange(), i = node.nodeValue.indexOf('Hello');
  r.setStart(node, i); r.setEnd(node, i + 5);
  const b = r.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, view: window, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 };
  span.dispatchEvent(new MouseEvent('mousedown', opts)); span.dispatchEvent(new MouseEvent('mouseup', opts)); span.dispatchEvent(new MouseEvent('click', opts));
  return 1;
})()""")
check('2n a sentence Gemini translated is marked ✨, not 🧠', "els.ttTranslation.textContent.includes('ПЕР_Hello') && els.ttTranslation.textContent.includes('✨') && !els.ttTranslation.textContent.includes('🧠')", timeout=8)
check('2o ... a selection of it too', "(pageTranslationFor('Hello world.', true, 'Hello world.', 'uk') || {}).by === 'gemini'")
check('2p a page saved before the marks were kept: its one model, or none', "ptcBy(undefined, ['gemini']) === 'gemini' && ptcBy('', ['openai', 'gemini']) === '' && ptcBy('crusoe', []) === '' && ptcBy('openai', ['gemini']) === 'openai'")
c.js("""(() => { for (const e of ptPages.values()) for (const h of e.sentences.values()) h.by = 'openai'; return 1; })()""")

# 4. Elided and joined forms: «l'atelier» / «atelier», «sommes allés» / «allés».
c.js(r"""(() => {
  ptPages.set('t|1|uk', { epoch: readerEpoch.book, target: 'uk', controller: new AbortController(),
    sentences: new Map([['Nous sommes allés à l’atelier.', { t: 'Ми пішли до майстерні.', w: [['sommes allés', 'пішли'], ['l’atelier', 'майстерні']], x: [] }]]) });
  return 1;
})()""")
check("4 l'atelier (typed apostrophe) finds l’atelier", "(pageTranslationFor(\"l'atelier\", false, 'Nous sommes allés à l’atelier.', 'uk') || {}).translation === 'майстерні'")
check('4b atelier finds l’atelier', "(pageTranslationFor('atelier', false, 'Nous sommes allés à l’atelier.', 'uk') || {}).translation === 'майстерні'")
check('4c allés finds «sommes allés»', "(pageTranslationFor('allés', false, 'Nous sommes allés à l’atelier.', 'uk') || {}).translation === 'пішли'")

# 5a. Only the big pool spent: pages still go to gpt-5.6-luna (the mini pool); the mini pool spent too: gpt-5.4 alone; gpt-6-luna counts in the big one.
c.js("localStorage.setItem('reader_openai_pool_usage', JSON.stringify({ day: new Date().toISOString().slice(0, 10), used: { 'gpt-5.4': 999999 } })); 1")
check('5a big pool spent: pages on gpt-5.6-luna only', "JSON.stringify(ptProviders()) === '[\"openai-luna\"]'")
c.js("localStorage.setItem('reader_openai_pool_usage', JSON.stringify({ day: new Date().toISOString().slice(0, 10), used: { 'gpt-5.4-mini': 9999999 } })); 1")
check('5b mini pool spent: pages on gpt-5.4 only', "JSON.stringify(ptProviders()) === '[\"openai\"]'")
c.js("localStorage.removeItem('reader_openai_pool_usage'); openaiNoteUsage('gpt-5.6-luna', { total_tokens: 100 }); openaiNoteUsage('gpt-6-luna', { total_tokens: 7 }); 1")
check('5c Luna and Terra count in the mini pool, GPT-6 Luna in the big one', "JSON.stringify(openaiPoolUsage().used) === '{\"gpt-5.4-mini\":100,\"gpt-5.4\":7}'")
# 5. Both free pools spent (only gpt-5.4-mini would answer): no button, no page is translated.
c.js("""(() => { localStorage.setItem('reader_openai_pool_usage', JSON.stringify({ day: new Date().toISOString().slice(0, 10), used: { 'gpt-5.4': 999999, 'gpt-5.4-mini': 9999999 } }));
  window.__pageCalls = __calls.filter(x => x.task === 'page').length; goToPhysicalPage(10, { instant: true }); return 1; })()""")
c.js("new Promise(r => setTimeout(r, 3500))")
check('5 pool spent: no button and the new page is not translated', "document.getElementById('pt-button').hidden && __calls.filter(x => x.task === 'page').length === __pageCalls && !readerPageTranslation().some(p => /\\|10\\|/.test(p.key))")

# 6. Learning mode off: no button, no page is translated either.
c.js("""(() => { localStorage.removeItem('reader_openai_pool_usage'); state.translateMode = false; goToPhysicalPage(20, { instant: true }); return 1; })()""")
c.js("new Promise(r => setTimeout(r, 3500))")
check('6 Learning mode off: no button, the page is not translated', "document.getElementById('pt-button').hidden && __calls.filter(x => x.task === 'page').length === __pageCalls")
c.js("state.translateMode = true; 1")
check('6b ... on again: the button is back, still nothing sent', "!document.getElementById('pt-button').hidden && __calls.filter(x => x.task === 'page').length === __pageCalls", timeout=5)
c.js("document.getElementById('pt-button').click(); 1")
check('6c ... a press translates it', "__calls.filter(x => x.task === 'page').length > __pageCalls", timeout=10)

# 7. Selections: a part of a sentence is cut out of its translation by the words' pieces; the translation's own order
# («Ми з мамою пішли …») that wraps a word outside the part makes it go the usual way.
c.js(r"""(() => {
  const one = 'Nous sommes allés à l’atelier avec ma mère.', two = 'Elle a souri.', three = 'Le chat dort.';
  ptPages.set('t|2|uk', { epoch: readerEpoch.book, target: 'uk', controller: new AbortController(), order: [one, two, three],
    sentences: new Map([
      [one, { t: 'Ми з мамою пішли до майстерні.', x: [['avec ma mère', 'разом із мамою']], w: [['Nous', 'ми', 'Ми'], ['sommes', '(допоміжне)', 'пішли'], ['allés', 'пішли', 'пішли'],
        ['à', 'до', 'до'], ['l’atelier', 'майстерні', 'майстерні'], ['avec', 'з', 'з'], ['ma', 'моєю', ''], ['mère', 'мамою', 'мамою']] }],
      [two, { t: 'Вона усміхнулася.', x: [], w: [['Elle', 'вона', 'Вона'], ['a', '(допоміжне)', ''], ['souri', 'усміхнулася', 'усміхнулася']] }]]) });
  return 1;
})()""")
S1 = "'Nous sommes allés à l’atelier avec ma mère.'"
check("7 a part of a sentence: «à l'atelier» → «до майстерні»", f"(pageTranslationFor(\"à l'atelier\", true, {S1}, 'uk') || {{}}).translation === 'до майстерні'")
check('7b two words rendered by one piece: «sommes allés» → «пішли»', f"(pageTranslationFor('sommes allés', true, {S1}, 'uk') || {{}}).translation === 'пішли'")
check('7c ... the part\'s set expression and word links come with it', f"""(() => {{ const r = pageTranslationFor('avec ma mère', true, {S1}, 'uk') || {{}};
  return r.translation === 'з мамою' && /разом із мамою/.test(r.contextNote || '') && r.links.length === 2 && validateAlignment('avec ma mère', r.translation, r.links).length === 2; }})()""")
check('7d the full stop follows the selection', f"(pageTranslationFor('avec ma mère.', true, 'avec ma mère.', 'uk') || {{}}).translation === 'з мамою.'")
check('7e a part the translation reorders around an outside word goes the usual way', f"pageTranslationFor('allés à l’atelier avec', true, {S1}, 'uk') === null")
check('7f a part of one sentence and the next one', "(pageTranslationFor('avec ma mère. Elle a souri', true, '', 'uk') || {}).translation === 'з мамою. Вона усміхнулася'")
check('7g a sentence whose lines were joined without a space', "(pageTranslationFor('Elle asouri.', true, 'Elle asouri.', 'uk') || {}).translation === 'Вона усміхнулася.'")
check('7h a sentence of the page not translated yet: the usual way', "pageTranslationFor('Elle a souri. Le chat dort.', true, '', 'uk') === null")
check('7i a word tap whose sentence differs from the page\'s in spaces', "(pageTranslationFor('souri', false, 'Elle asouri.', 'uk') || {}).translation === 'усміхнулася'")

# 7j-7o (owner, 2026-12-19: a sentence and a piece of the next one, already translated with the page, was sometimes translated again).
# A whole sentence answers whatever its words' pieces say; a piece the model wrote with other capitals or a comma is still found;
# a selection across sentences whose piece cannot be cut out takes that sentence's whole translation; a piece of ONE sentence
# that cannot be cut out still goes the usual way.
c.js(r"""(() => {
  const a = 'Le chat noir dort.', b = 'Il rêve encore.', m = 'Ma mère rit.';
  ptPages.set('t|3|uk', { epoch: readerEpoch.book, target: 'uk', controller: new AbortController(), order: [a, b, m],
    sentences: new Map([
      [a, { t: 'Чорний кіт спить.', x: [], w: [['Le', '', ''], ['chat', 'кіт', 'кіт'], ['noir', 'чорний', 'Чорний'], ['dort', 'спить', 'спить']] }],
      [b, { t: 'Він ще мріє.', x: [], w: [['Il', 'він', 'Він'], ['rêve', 'мріє', 'Мріє,'], ['encore', 'ще', 'ще']] }],
      [m, { t: 'Моя мама сміється.', x: [], w: [['Ma', 'моя', 'Моя'], ['mère', 'мама', 'матуся'], ['rit', 'сміється', 'сміється']] }]]) });
  return 1;
})()""")
check('7j a whole sentence answers even when a word\'s piece is not in its translation', "(pageTranslationFor('Ma mère rit.', true, 'Ma mère rit.', 'uk') || {}).translation === 'Моя мама сміється.'")
check('7k a piece written «Мріє,» is found as «мріє»', "(pageTranslationFor('rêve', true, 'Il rêve encore.', 'uk') || {}).translation === 'мріє'")
check('7l a sentence and a piece of the next one that cannot be cut out: both whole, no new request', "(pageTranslationFor('Il rêve encore. Ma mère', true, '', 'uk') || {}).translation === 'Він ще мріє. Моя мама сміється'")
check('7m ... the same when the translation reorders the piece', "(pageTranslationFor('noir dort. Il rêve encore.', true, '', 'uk') || {}).translation === 'Чорний кіт спить. Він ще мріє.'")
check('7n a piece of one sentence the translation reorders still goes the usual way', "pageTranslationFor('noir dort', true, 'Le chat noir dort.', 'uk') === null")
check('7o ... its links point at the translation as written', "(() => { const r = pageTranslationFor('Il rêve encore. Ma mère', true, '', 'uk') || {}; return (r.links || []).some(l => l.source[0] === 'rêve' && l.target === 'мріє'); })()")

# 7p-7x (owner, 2026-12-19: a Polish page translated by GPT-5.6 Luna, then every tapped word was translated again). A tapped word
# not in its sentence's list is looked for in the page's sentences that overlap the tapped one (the tap cut the sentence at
# «np.», «ul.», «r.» differently), then anywhere on the page when the page renders it one way; the 📋 report says what each tap found.
c.js(r"""(() => {
  const a = 'Kupiłem np.', b = 'jabłka i gruszki.', cc = 'Mieszkam przy ul.', d = 'Długiej od 1999 r.', e = 'Gruszki są słodkie itd.', f = 'Zamek stoi.', g = 'Zamek się zepsuł.';
  ptPages.set('t|5|uk', { epoch: readerEpoch.book, target: 'uk', controller: new AbortController(), order: [a, b, cc, d, e, f, g],
    sentences: new Map([
      [a, { t: 'Я купив, наприклад,', x: [], w: [['Kupiłem', 'купив', 'купив'], ['np.', 'наприклад', 'наприклад']] }],
      [b, { t: 'яблука й груші.', x: [], w: [['jabłka', 'яблука', 'яблука'], ['i', 'й', 'й'], ['Gruszki,', 'груші', 'груші']] }],
      [cc, { t: 'Я живу на вул.', x: [], w: [['Mieszkam', 'живу', 'живу'], ['przy', 'на', 'на']] }],
      [d, { t: 'Довгій з 1999 р.', x: [], w: [['Dlugiej', 'Довгій', 'Довгій'], ['od', 'з', 'з']] }],
      [e, { t: 'Груші солодкі тощо.', x: [], w: [['Gruszki', 'груші', 'Груші'], ['słodkie', 'солодкі', 'солодкі']] }],
      [f, { t: 'Замок стоїть.', x: [], w: [['Zamek', 'замок', 'Замок'], ['stoi', 'стоїть', 'стоїть']] }],
      [g, { t: 'Застібка зламалася.', x: [], w: [['Zamek', 'застібка', 'Застібка'], ['zepsuł', 'зламалася', 'зламалася']] }]]) });
  return 1;
})()""")
check('7p a Polish word in its own sentence', "(pageTranslationFor('jabłka', false, 'jabłka i gruszki.', 'uk') || {}).translation === 'яблука' && readerPageTaps().slice(-1)[0].how === 'page'")
check('7q the tap cut the sentence across «np.»: found in the page sentence it overlaps, no new request',
      "(pageTranslationFor('jabłka', false, 'Kupiłem np. jabłka i gruszki.', 'uk') || {}).translation === 'яблука' && readerPageTaps().slice(-1)[0].how === 'overlap'")
check('7r ... across «ul.» and «r.»', "(pageTranslationFor('od', false, 'Mieszkam przy ul. Długiej od 1999 r.', 'uk') || {}).translation === 'з'")
check('7s the model wrote «Dlugiej» for «Długiej»', "(pageTranslationFor('Długiej', false, 'Mieszkam przy ul. Długiej od 1999 r.', 'uk') || {}).translation === 'Довгій'")
check('7t a word whose sentence was not found, rendered one way on the page: that translation', "(pageTranslationFor('słodkie', false, 'Nieznane zdanie.', 'uk') || {}).translation === 'солодкі' && readerPageTaps().slice(-1)[0].how === 'page-word'")
check('7u a word with two meanings on the page and no sentence goes the usual way', "pageTranslationFor('Zamek', false, 'Inne zdanie.', 'uk') === null && readerPageTaps().slice(-1)[0].how === 'sentence-missing'")
check('7v ... in its own sentence it answers with that sentence\'s meaning', "(pageTranslationFor('Zamek', false, 'Zamek się zepsuł.', 'uk') || {}).translation === 'застібка'")
check('7w a word the page does not render: the usual way, and the report says why', "pageTranslationFor('pies', false, 'Zamek stoi.', 'uk') === null && readerPageTaps().slice(-1)[0].how === 'word-missing'")
check('7x the 📋 report carries what the last taps found', "(() => { const t = JSON.parse(buildDiagnosticsReport()).ai.pageTaps; return Array.isArray(t) && t.length >= 8 && t.slice(-1)[0].how === 'word-missing' && t.slice(-1)[0].word === 'pies'; })()")

# 8. The owner with Crusoe's key and no Gemini: the page still goes to GPT-5.4 only, Crusoe (taps only) is never asked.
c.js("""(() => { sharedAiOwner = true; sharedAiProviders.crusoe = true; sharedAiProviders.gemini = false; window.__before = __calls.length; goToPhysicalPage(50, { instant: true }); return 1; })()""")
check('8 owner with Crusoe and no Gemini: pages on OpenAI only, the free mini pool first', "JSON.stringify(ptProviders()) === '[\"openai-terra\",\"openai-luna\",\"openai\",\"openai-6luna\"]'")
check('8a ... the button is offered', "!document.getElementById('pt-button').hidden && document.getElementById('pt-button').dataset.action === 'start'", timeout=8)
c.js("window.__pk = ptPageKey(ptMainPage().page, state.targetLang); document.getElementById('pt-button').click(); 1")
check('8b ... the page is translated by GPT-5.6 Terra', "((ptPages.get(__pk) || {}).sentences || new Map()).size > 0 && __calls.slice(__before).some(x => x.task === 'page' && x.body.model === 'gpt-5.6-terra')", timeout=10)
check('8c ... and Crusoe is not asked', "!__calls.slice(__before).some(x => x.task === 'crusoe')")

# 11. Saved on the device (owner, 2026-12-18): pages done by gpt-5.4 are kept in IndexedDB, gzipped, under the PDF itself;
# only the strongest models' translations are saved (Gemini 4 Hydrogen and GPT-5.4; Crusoe never translates a page).
SAVED = """(async () => { await __pageCache.saving(); const db = await __pageCache.db();
  const rows = await new Promise(r => { const q = db.transaction('pages').objectStore('pages').getAll(); q.onsuccess = () => r(q.result); });
  window.__saved = rows; return rows.length; })()"""
c.js(SAVED)
check('11 translated pages are saved on the device', "__saved.some(r => r.page === 1) && __saved.some(r => r.page === 50) && __saved.every(r => r.book === __pageCache.bookId() && r.target === 'uk')")
check('11b ... gzipped where the browser can', "__saved.every(r => typeof CompressionStream !== 'function' || r.z instanceof Blob)")
check("11c ... only GPT-5.4, Gemini 4 Hydrogen and Gemini 3.6 Flash pages are kept, and a page never translated is not saved", "PTC_STRONG.join() === 'openai,gemini,gemini-flash,openai-luna,openai-terra,openai-6luna' && !__saved.some(r => r.page === 30)")
check('11d ... the book is known by the PDF itself', "/^pdf:/.test(__pageCache.bookId())")

# 12. Back on a saved page after a restart (memory empty) and from a renamed copy of the file: it answers at once, with no
# button and no request.
c.js("""(() => { ptPages.clear(); ptcTried.clear(); state.bookKey = 'renamed-copy.pdf'; window.__before = __calls.length; __crusoe = 'ok';
  goToPhysicalPage(1, { instant: true }); return 1; })()""")
check('12 a saved page comes back from the device', "readerPageTranslation().some(p => /\\|1\\|uk$/.test(p.key) && p.sentences >= 3)", timeout=10)
check('12b ... a tapped word answers from it', "(pageTranslationFor('world', false, 'Hello world.', 'uk', '', document.querySelector('.pdf-page-wrapper[data-page=\"1\"] .pdf-text-layer span')) || {}).translation === 'ПЕР_world'")
check('12e ... and still knows who translated it', "(pageTranslationFor('world', false, 'Hello world.', 'uk', '', document.querySelector('.pdf-page-wrapper[data-page=\"1\"] .pdf-text-layer span')) || {}).by === 'openai-luna'")
check('12c ... with no request and no button', "__calls.length === __before && document.getElementById('pt-button').hidden")
c.js("ptPages.clear(); ptcTried.clear(); goToPhysicalPage(30, { instant: true }); 1")
check('12d a page not saved offers the button again', "!document.getElementById('pt-button').hidden && document.getElementById('pt-button').dataset.action === 'start'", timeout=10)

# 13. A book's saved pages stay within its cap: the least recently opened go first, the page just saved stays.
c.js("""(async () => { const db = await __pageCache.db(); const keep = __saved.find(r => r.page === 50).k;
  await __pageCache.trim(db, __pageCache.bookId(), 1, keep); return 1; })()""")
c.js(SAVED)
check('13 past the cap only the newest page stays', "__saved.length === 1 && __saved[0].page === 50")

# 14. «Пам'ять на пристрої» shows the book's pages and deletes them.
c.js("(async () => { window.__m = await __storage.measure(); return 1; })()")
check('14 the storage dialog counts the saved pages', "__m.groups.pages > 0 && __m.pageBooks.length === 1 && __m.pageBooks[0].pages === 1")
c.js("(async () => { await __pageCache.forget(__pageCache.bookId()); window.__left = await __pageCache.books(); return 1; })()")
check('14b ... and deleting the book removes them', "__left.length === 0")

if failures:
    raise SystemExit('FAILED: ' + ', '.join(failures))
print('ALL PASS')
