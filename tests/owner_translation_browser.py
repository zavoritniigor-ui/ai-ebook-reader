# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The owner's «Мій переклад» in «Від розробника» (owner, 2026-12-18; js/owner-translation.js).

A visitor sees no block and keeps the usual routing, whatever this device's storage says. The owner (the server answers /api/usage
with 200 and shows the owner-only keys) gets the block: the order of Crusoe, Gemini and OpenAI for taps, OpenAI's model for taps
(GPT-5.4 / GPT-5.2, 5.2 refused -> 5.4) and the strong model for whole pages (Gemini 4 Hydrogen by default, or GPT-5.4; never
Crusoe, since a page's translation is kept). Gemini through the site goes with the
model in the body: Flash-Lite for taps, Gemini 4 Hydrogen for pages with the page JSON schema and little thinking; refused extra fields are
dropped once. Signing out removes the block. No network: mocked."""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__calls = []; window.__errors = []; window.__owner = false;
window.__visitor = {groq: false, openai: true, openrouter: false, crusoe: false, gemini: false};
window.__ownerKeys = {groq: true, openai: true, openrouter: false, crusoe: true, gemini: true};
window.__refuse52 = false; window.__refuseGeminiExtra = false;
addEventListener('error', e => __errors.push(e.message)); addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const a = String(url);
  if (a === '/api/usage') return __owner ? new Response(JSON.stringify({month: '2026-12', azure: {error: 'not-configured'}})) : new Response('{}', {status: 403});
  if (a === '/api/ai' && !options.method) return new Response(JSON.stringify(__owner ? __ownerKeys : __visitor));
  if (a === '/api/meter') return new Response(JSON.stringify(__owner ? {metered: true, owner: true, spend: {day: '2026-12-18', month: '2026-12',
    today: {owner: 0.12, visitors: 0.2, visitorDevices: 3}, monthTotal: {owner: 1.5, visitors: 0.4}, limits: {globalMicro: 500000},
    models: [{owner: true, provider: 'gemini', model: 'gemini-4-hydrogen', requests: 40, usd: 1.1}, {owner: false, provider: 'openai', model: 'gpt-5.4', requests: 25, usd: 0.4}]}}
    : {metered: true, owner: false, status: {taps: {used: 0, limit: 5}, pages: {used: 0, limit: 3}, other: {used: 0, limit: 10}, free: true, paused: false}}));
  if (!a.startsWith('/api/ai?provider=')) return originalFetch(url, options);
  const provider = a.split('=')[1], body = JSON.parse(options.body || '{}');
  __calls.push({provider, body});
  if (provider === 'openai') {
    if (__refuse52 && body.model === 'gpt-5.2') return new Response(JSON.stringify({error: 'upstream', status: 404, code: 'model_not_found'}), {status: 404});
    if (window.__refuseTerra && body.model === 'gpt-5.6-terra') return new Response(JSON.stringify({error: 'upstream', status: 404, code: 'model_not_found'}), {status: 404});
    return new Response(JSON.stringify({status: 'completed', model: body.model, output: [{type: 'message', role: 'assistant', content: [{type: 'output_text', text: 'груша ' + body.model}]}]}));
  }
  if (provider === 'gemini') {
    if (__refuseGeminiExtra && body.generationConfig) return new Response(JSON.stringify({error: 'upstream', status: 400}), {status: 400});
    return new Response(JSON.stringify({modelVersion: body.model, candidates: [{content: {parts: [{text: 'груша ' + body.model}]}, finishReason: 'STOP'}]}));
  }
  return new Response(JSON.stringify({model: body.model, choices: [{message: {content: 'груша ' + provider}, finish_reason: 'stop'}]}));
};
''')


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


BOX = "document.querySelector('#developer-dialog .owner-tr')"
DLG = "document.getElementById('developer-dialog')"
ASK = "(provider, task, extra) => { window.__out = null; __calls.length = 0; callAI('Translate: poire', new AbortController().signal, task, undefined, Object.assign({provider, anyPosition: true}, extra || {})).then(r => __out = r, e => __out = 'ERR ' + e.message); }"
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof ownerTrMount==='function' && typeof openDeveloperDialog==='function'", timeout=30)
c.js("state.openaiKey = ''; state.groqKey = ''; state.apiKey = ''; state.uiLang = 'uk'; applyI18n(); showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); window.ask = " + ASK + "; 1")
# a visitor's device that somehow holds an owner setting: it must change nothing
c.js("localStorage.setItem('reader_owner_tr', JSON.stringify({order: ['gemini', 'crusoe', 'openai'], openai: 'gpt-5.2', page: 'gemini'})); loadSharedAiProviders(); 1")
check('1 a visitor: OpenAI only, not the owner', "sharedAiProviders.openai === true && sharedAiProviders.gemini === false && sharedAiOwner === false", timeout=5)
check('2 a visitor: the usual order for taps and pages, the stored owner setting is ignored',
      "JSON.stringify(translationProviders()) === '[\"openai\"]' && JSON.stringify(ptProviders()) === '[\"openai-luna\",\"openai\"]' && ownerTrOpenaiModel('translation') === null || JSON.stringify([translationProviders(), ptProviders()])")
c.js("openDeveloperDialog(); 1")
time.sleep(0.6)
check('3 a visitor: no «Мій переклад» block in the page at all', "%s.open && %s === null && !/Мій переклад/.test(%s.textContent)" % (DLG, BOX, DLG))
check('3b a visitor sees no AI spend', "(() => { const w = %s.querySelector('.dev-meter'); return !w || w.hidden || !w.offsetParent; })()" % DLG)
c.js("ask('openai', 'translation'); 1")
check('4 a visitor\'s tap asks the usual GPT-5.4', "__out === 'груша gpt-5.4' && __calls[0].body.model === 'gpt-5.4' || JSON.stringify([__out, __calls])", timeout=5)

# ---- the owner ----
c.js("%s.close(); localStorage.removeItem('reader_owner_tr'); window.__owner = true; openDeveloperDialog(); 1" % DLG)
check('5 the owner: the block shows with its title, note and four choices', "%s !== null && /Мій переклад/.test(%s.textContent) && /інші користувачі цього не бачать/.test(%s.textContent) && %s.querySelectorAll('select').length === 4" % (BOX, BOX, BOX, BOX), timeout=5)
check('6 ... after the site showed this device the owner\'s keys', "sharedAiOwner === true && sharedAiProviders.crusoe === true && sharedAiProviders.gemini === true", timeout=5)
check('6b the owner sees the AI spend (functions/api/meter.js): today and the month, you and the others apart, the others\' free budget, the models',
      "(() => { const w = %s.querySelector('.dev-meter'); return !!w && !w.hidden && /Витрати на AI/.test(w.textContent) && /інші/.test(w.textContent) && /3 пристр/.test(w.textContent) && /gemini-4-hydrogen: 40 запитів/.test(w.textContent) && w.querySelectorAll('.dev-usage-row').length === 1 || (w && w.textContent); })()" % DLG, timeout=5)
check('7 defaults: taps Crusoe → Gemini → OpenAI, GPT-5.4, pages on Gemini 4 Hydrogen then GPT-5.4, then Gemini 3.6 Flash (no Crusoe)',
      "JSON.stringify(translationProviders()) === '[\"crusoe\",\"gemini\",\"openai\"]' && JSON.stringify(ptProviders()) === '[\"gemini\",\"openai-terra\",\"openai-luna\",\"openai\",\"openai-6luna\",\"gemini-flash\"]'"
      " && [...%s.querySelector('.otr-page').options].map(o => o.value).join() === 'openai,openai-luna,openai-terra,openai-6luna,gemini,gemini-flash'"
      " && %s.querySelector('.otr-first').value === 'crusoe' && %s.querySelector('.otr-second').value === 'gemini' && /Останнім: 🧠 OpenAI/.test(%s.querySelector('.otr-third').textContent) && %s.querySelector('.otr-page').value === 'gemini' || JSON.stringify([translationProviders(), ptProviders()])" % (BOX, BOX, BOX, BOX, BOX))
c.js("{ const s = %s.querySelector('.otr-first'); s.value = 'gemini'; s.dispatchEvent(new Event('change')) } 1" % BOX)
check('8 Gemini first: the order follows, the second choice offers only the other two, saved on the device',
      "JSON.stringify(translationProviders()) === '[\"gemini\",\"crusoe\",\"openai\"]' && [...%s.querySelector('.otr-second').options].map(o => o.value).join() === 'crusoe,openai' && JSON.parse(localStorage.getItem('reader_owner_tr')).order[0] === 'gemini'" % BOX)
c.js("{ const s = %s.querySelector('.otr-second'); s.value = 'openai'; s.dispatchEvent(new Event('change')) } 1" % BOX)
check('9 OpenAI second: Crusoe goes last', "JSON.stringify(translationProviders()) === '[\"gemini\",\"openai\",\"crusoe\"]' && /Останнім: 🚀 Crusoe/.test(%s.querySelector('.otr-third').textContent)" % BOX)
c.js("ask('gemini', 'translation'); 1")
check('10 a tap on Gemini goes through the site with Flash-Lite in the body, no extras',
      "__out === 'груша gemini-3.5-flash-lite' && __calls[0].provider === 'gemini' && __calls[0].body.model === 'gemini-3.5-flash-lite' && !__calls[0].body.generationConfig || JSON.stringify([__out, __calls])", timeout=5)
c.js("{ const s = %s.querySelector('.otr-openai'); s.value = 'gpt-5.2'; s.dispatchEvent(new Event('change')); ask('openai', 'translation') } 1" % BOX)
check('11 GPT-5.2 picked: a tap asks gpt-5.2', "__out === 'груша gpt-5.2' && __calls.length === 1 && __calls[0].body.model === 'gpt-5.2' || JSON.stringify([__out, __calls])", timeout=5)
c.js("ask('openai', 'grammar'); 1")
check('12 ... only taps: grammar keeps its own model, GPT-5.6 Terra', "__out !== null && __calls[0].body.model === 'gpt-5.6-terra' || JSON.stringify(__calls)", timeout=5)
# Ask AI, the grammar breakdown and the rules on GPT-5.6 Terra (owner, 2026-12-19): refused -> GPT-5.4, and not tried again this session;
# the free mini pool spent on this device -> the usual model at once.
c.js("window.__refuseTerra = true; ask('openai', 'rules_search'); 1")
check('12b Terra refused (404): the same request is answered by GPT-5.4', "__out === 'груша gpt-5.4' && __calls.map(x => x.body.model).join() === 'gpt-5.6-terra,gpt-5.4' || JSON.stringify([__out, __calls.map(x => x.body.model)])", timeout=5)
c.js("ask('openai', 'grammar_lookup'); 1")
check('12c ... and the next one goes to GPT-5.4 at once', "__out === 'груша gpt-5.4' && __calls.map(x => x.body.model).join() === 'gpt-5.4' || JSON.stringify([__out, __calls.map(x => x.body.model)])", timeout=5)
c.js("window.__refuseTerra = false; openaiStudyRefused = false; localStorage.setItem('reader_openai_pool_usage', JSON.stringify({ day: new Date().toISOString().slice(0, 10), used: { 'gpt-5.4-mini': 9999999 } })); ask('openai', 'grammar_analysis'); 1")
check('12d the free mini pool spent: GPT-5.4 at once, no Terra', "__out === 'груша gpt-5.4' && __calls.map(x => x.body.model).join() === 'gpt-5.4' || JSON.stringify([__out, __calls.map(x => x.body.model)])", timeout=5)
c.js("localStorage.removeItem('reader_openai_pool_usage'); 1")
c.js("window.__refuse52 = true; ask('openai', 'translation'); 1")
check('13 GPT-5.2 refused: the same tap is answered by GPT-5.4', "__out === 'груша gpt-5.4' && __calls.map(x => x.body.model).join() === 'gpt-5.2,gpt-5.4' || JSON.stringify([__out, __calls])", timeout=5)
c.js("ask('openai', 'translation'); 1")
check('14 ... and 5.2 is not tried again this session', "__out === 'груша gpt-5.4' && __calls.length === 1 || JSON.stringify(__calls)", timeout=5)
c.js("ask('gemini', 'page_translation', {jsonSchema: {name: 'page_translation', schema: PT_SCHEMA}, noFallback: true}); 1")
check('15 a page on Gemini: Gemini 4 Hydrogen, the page JSON schema and thinking «low»',
      "__out === 'груша gemini-4-hydrogen' && __calls[0].body.model === 'gemini-4-hydrogen' && __calls[0].body.generationConfig.responseMimeType === 'application/json'"
      " && __calls[0].body.generationConfig.responseJsonSchema.required[0] === 's' && __calls[0].body.generationConfig.thinkingConfig.thinkingLevel === 'low' || JSON.stringify([__out, __calls])", timeout=5)
c.js("window.__refuseGeminiExtra = true; ask('gemini', 'page_translation', {jsonSchema: {name: 'page_translation', schema: PT_SCHEMA}, noFallback: true}); 1")
check('16 Gemini refuses those fields: asked again without them, and later requests skip them',
      "__out === 'груша gemini-4-hydrogen' && __calls.length === 2 && !!__calls[0].body.generationConfig && !__calls[1].body.generationConfig && geminiPlainRequests === true || JSON.stringify([__out, __calls])", timeout=5)
c.js("{ const s = %s.querySelector('.otr-page'); s.value = 'openai'; s.dispatchEvent(new Event('change')) } 1" % BOX)
check('17 pages on GPT-5.4: GPT-5.4 first, then the cheaper Gemini 3.6 Flash, then Gemini 4 Hydrogen', "JSON.stringify(ptProviders()) === '[\"openai\",\"openai-terra\",\"openai-luna\",\"openai-6luna\",\"gemini-flash\",\"gemini\"]' || JSON.stringify(ptProviders())")
c.js("{ const s = %s.querySelector('.otr-page'); s.value = 'gemini-flash'; s.dispatchEvent(new Event('change')) } 1" % BOX)
check('17c pages on Gemini 3.6 Flash (owner, 2026-12-19: GPT-5.4, Hydrogen or Flash): Flash first, saved on the device',
      "JSON.stringify(ptProviders()) === '[\"gemini-flash\",\"openai-terra\",\"openai-luna\",\"openai\",\"openai-6luna\",\"gemini\"]' && JSON.parse(localStorage.getItem('reader_owner_tr')).page === 'gemini-flash' && /Gemini 3\\.6 Flash/.test(%s.querySelector('.otr-page').selectedOptions[0].textContent) || JSON.stringify(ptProviders())" % BOX)
c.js("ask('gemini', 'page_translation', Object.assign(ptRoute('gemini-flash'), {jsonSchema: {name: 'page_translation', schema: PT_SCHEMA}, noFallback: true})); 1")
check('17d ... a page part goes to Gemini 3.6 Flash through the site', "__out === 'груша gemini-3.6-flash' && __calls[0].provider === 'gemini' && __calls[0].body.model === 'gemini-3.6-flash' || JSON.stringify([__out, __calls])", timeout=5)
c.js("{ const s = %s.querySelector('.otr-page'); s.value = 'openai-luna'; s.dispatchEvent(new Event('change')) } 1" % BOX)
check('17e pages on GPT-5.6 Luna (owner, 2026-12-19: «для мене додати їх усі»): Luna first, Terra next, a page part asks gpt-5.6-luna',
      "JSON.stringify(ptProviders()) === '[\"openai-luna\",\"openai-terra\",\"openai\",\"openai-6luna\",\"gemini-flash\",\"gemini\"]' && JSON.stringify(ptRoute('openai-luna')) === '{\"provider\":\"openai\",\"model\":\"gpt-5.6-luna\"}' && JSON.stringify(ptRoute('openai-6luna')) === '{\"provider\":\"openai\",\"model\":\"gpt-6-luna\"}' && [...%s.querySelector('.otr-page').options].some(o => /GPT-5\\.6 Terra/.test(o.textContent))" % BOX)
c.js("localStorage.setItem('reader_owner_tr', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('reader_owner_tr')), {page: 'crusoe'}))); 1")
check('17b a stored Crusoe page pick goes back to Gemini 4 Hydrogen', "ownerTrSettings().page === 'gemini' && JSON.stringify(ptProviders()) === '[\"gemini\",\"openai-terra\",\"openai-luna\",\"openai\",\"openai-6luna\",\"gemini-flash\"]' || JSON.stringify(ptProviders())")
c.js("sharedAiProviders.gemini = false; 1")
check('18 a provider without a usable key drops out of the taps\' order', "JSON.stringify(translationProviders()) === '[\"openai\",\"crusoe\"]' || JSON.stringify(translationProviders())")
c.js("sharedAiProviders.gemini = true; 1")

# ---- signing out ----
c.js("window.__owner = false; devOwnerShow(%s, {owner: false, configured: true}); 1" % DLG)
check('19 signed out: the block is gone and this device is no longer the owner\'s', "%s === null && sharedAiOwner === false" % BOX, timeout=5)
check('20 ... and the routing is the visitor\'s again', "JSON.stringify(translationProviders()) === '[\"openai\"]' && JSON.stringify(ptProviders()) === '[\"openai-luna\",\"openai\"]' || JSON.stringify([translationProviders(), ptProviders()])", timeout=5)
check('21 no page errors', "__errors.length === 0 || JSON.stringify(__errors)")
print('ALL OWNER TRANSLATION CHECKS PASSED')
