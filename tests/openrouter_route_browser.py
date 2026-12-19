# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""gpt-oss-120b through OpenRouter, Crusoe first (owner, 2026-12-16; js/ai-client.js aiFastProvider / callOpenRouter, functions/api/ai.js).

When the site gives this device its OpenRouter key (the owner: /api/ai GET says openrouter:true), every text task starts on
/api/ai?provider=openrouter instead of Groq -- the same model, so a tapped word keeps the ⚡ mark; OpenAI stays the backup. A picture keeps
Groq's vision model. OpenRouter out of credit (402) is answered by OpenAI and OpenRouter is not asked again this session. Without the
OpenRouter key nothing changes: Groq first, as before. The request carries OpenRouter's own field names (max_tokens, reasoning) and NO
provider routing -- the server adds that. No network: /api/ai is mocked."""
import base64, json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__calls = []; window.__errors = []; window.__shared = {groq: true, openai: true, openrouter: true};
window.__orStatus = 0; window.__orStream = false;
addEventListener('error', e => __errors.push(e.message)); addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const a = String(url), h = options.headers || {};
  if (a === '/api/ai' && !options.method) return new Response(JSON.stringify(__shared));
  if (!a.startsWith('/api/ai?provider=')) return originalFetch(url, options);
  const provider = a.split('=')[1], body = JSON.parse(options.body || '{}');
  __calls.push({provider, body, auth: h.Authorization || h.authorization || null});
  const text = '{"direct":"груша","context":null}';
  if (provider === 'openrouter' && __orStatus) return new Response(JSON.stringify({error: 'upstream', status: __orStatus}), {status: __orStatus});
  if (provider === 'openrouter' && body.stream && __orStream) {
    const sse = ': OPENROUTER PROCESSING\n\n' + ['Пер', 'ша ', 'відповідь'].map(p => 'data: ' + JSON.stringify({provider: 'Crusoe', model: 'openai/gpt-oss-120b', choices: [{delta: {content: p}, finish_reason: null}]}) + '\n\n').join('')
      + 'data: ' + JSON.stringify({provider: 'Crusoe', choices: [{delta: {}, finish_reason: 'stop'}], usage: {prompt_tokens: 10, completion_tokens: 5}}) + '\n\ndata: [DONE]\n\n';
    return new Response(sse, {headers: {'content-type': 'text/event-stream'}});
  }
  if (provider === 'openai') return new Response(JSON.stringify({status: 'completed', output: [{type: 'message', role: 'assistant', content: [{type: 'output_text', text: '{"direct":"груша точна","context":null}'}]}]}));
  return new Response(JSON.stringify({provider: provider === 'openrouter' ? 'Crusoe' : undefined, model: 'openai/gpt-oss-120b',
    choices: [{message: {content: text}, finish_reason: 'stop'}], usage: {prompt_tokens: 400, completion_tokens: 60}}));
};
''')


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.05); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof aiFastProvider==='function'", timeout=30)
c.js("localStorage.clear(); state.openaiKey = ''; state.groqKey = ''; state.apiKey = ''; state.activeAiProvider = 'gemini'; state.aiRouting = 'auto'; showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); 1")
check('1 the app learns the site offers OpenRouter to this device', "sharedAiProviders.openrouter === true && sharedAiProviders.groq === true", timeout=5)
check('2 the other text tasks start on OpenRouter, a picture keeps Groq, OpenAI is the backup (Ask AI, grammar and rules: OpenAI first)',
      "['ask','grammar_analysis','sentence_structure','rules_search'].every(t => aiProviderForTask(t) === 'openai') && ['translation','practice_reading','language_level','default'].every(t => aiProviderForTask(t) === 'openrouter') && aiProviderForTask('vision') === 'groq' && aiBackupProvider('openrouter') === 'openai'")
check('3 a tapped word asks OpenRouter first, OpenAI only as the backup', "JSON.stringify(translationProviders()) === '[\"openrouter\",\"openai\"]'")
check('4 OpenRouter has no own-key field: the key dialog list is unchanged', "!('openrouter' in AI_PROVIDERS) && aiProviderKey('openrouter') === ''")

c.js("window.__meta = {}; window.__out = null; callAI('Translate: pear', new AbortController().signal, 'translation', undefined, {meta: __meta}).then(r => __out = r, e => __out = 'ERR ' + e.message); 1")
check('5 the request goes to /api/ai?provider=openrouter with no Authorization header and the answer comes back',
      "__out === '{\"direct\":\"груша\",\"context\":null}' && __calls.length === 1 && __calls[0].provider === 'openrouter' && __calls[0].auth === null || JSON.stringify([__out, __calls])", timeout=5)
check("6 OpenRouter's own field names: gpt-oss-120b, max_tokens, reasoning low and hidden; no routing (the server sets it), no Groq fields",
      "(() => { const b = __calls[0].body; return b.model === 'openai/gpt-oss-120b' && b.max_tokens === 256 && JSON.stringify(b.reasoning) === '{\"effort\":\"low\",\"exclude\":true}' && !('provider' in b) && !('reasoning_format' in b) && !('max_completion_tokens' in b) && !('reasoning_effort' in b) || JSON.stringify(b); })()")
check('7 the diagnostics say which provider really served it (Crusoe)',
      "__meta.provider === 'openrouter' && __meta.via === 'Crusoe' && readerAiRequests().slice(-1)[0].via === 'Crusoe' && readerAiRequests().slice(-1)[0].provider === 'openrouter'")

c.js("window.__orStream = true; window.__deltas = []; window.__out = null; callAI('Level', new AbortController().signal, 'language_level', (piece, all) => __deltas.push(all)).then(r => __out = r, e => __out = 'ERR ' + e.message); 1")
check('8 a streamed task (language level) streams through OpenRouter as it is written',
      "__out === 'Перша відповідь' && __deltas.length === 3 && __calls.slice(-1)[0].provider === 'openrouter' && __calls.slice(-1)[0].body.stream === true || JSON.stringify([__out, __deltas])", timeout=5)
c.js("window.__orStream = false; 1")

# ---- a tapped word: ⚡, asked only once ----
BOOK = "# Lecture\n\nIl mange une poire verte dans le jardin.\n"
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'lecture.md',{lastModified:%d}))" % (json.dumps(base64.b64encode(BOOK.encode()).decode()), int(time.time())))
c.wait("els.pages.textContent.includes('poire verte')", timeout=20); time.sleep(0.5)
c.js("Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => true}); delete window.Translator; state.targetLang = 'uk'; state.translationCache = {}; __calls.length = 0; machineTranslate = async () => ({extras: ''}); handleWordOrSelection('poire', 300, 300, null); 1")
check('9 a tapped word is answered by OpenRouter with the ⚡ mark, OpenAI is not asked',
      "els.ttTranslation.textContent.includes('груша') && els.ttTranslation.textContent.includes('⚡') && !els.ttTranslation.textContent.includes('точна') && __calls.length === 1 && __calls[0].provider === 'openrouter' || JSON.stringify([__calls.map(x => x.provider), els.ttTranslation.textContent])", timeout=8)

# ---- no credit left (402): OpenAI answers, OpenRouter is not asked again ----
c.js("els.ttCloseBtn.click(); window.__orStatus = 402; state.translationCache = {}; __calls.length = 0; handleWordOrSelection('jardin', 300, 300, null); 1")
check('10 OpenRouter out of credit (402): the word is answered by OpenAI (🧠)',
      "els.ttTranslation.textContent.includes('груша точна') && els.ttTranslation.textContent.includes('🧠') && JSON.stringify(__calls.map(x => x.provider)) === '[\"openrouter\",\"openai\"]' || JSON.stringify([__calls.map(x => x.provider), els.ttTranslation.textContent])", timeout=8)
c.js("window.__out = null; __calls.length = 0; callAI('x', new AbortController().signal, 'practice_review').then(r => __out = r, e => __out = 'ERR ' + e.message); 1")
check('11 ... and the refused key stays refused this session: a practice request goes to Groq at once, OpenRouter is not asked',
      "sharedAiProviders.openrouter === false && __out !== null && __calls.length === 1 && __calls[0].provider === 'groq' || JSON.stringify([__out, __calls.map(x => x.provider)])", timeout=5)
check('11b with OpenRouter gone, Groq takes the first place again', "aiProviderForTask('translation') === 'groq' && JSON.stringify(translationProviders()) === '[\"groq\",\"openai\"]'")

# ---- a server hiccup (502) is not a refused key: the backup answers, OpenRouter stays first ----
c.js("window.__orStatus = 502; sharedAiProviders.openrouter = true; window.__out = null; __calls.length = 0; callAI('x', new AbortController().signal, 'practice_review').then(r => __out = r, e => __out = 'ERR ' + e.message); 1")
check('12 an OpenRouter outage (502): OpenAI answers, OpenRouter is still first next time',
      "__out !== null && !String(__out).startsWith('ERR') && JSON.stringify(__calls.map(x => x.provider)) === '[\"openrouter\",\"openai\"]' && sharedAiProviders.openrouter === true && aiProviderForTask('translation') === 'openrouter' || JSON.stringify([__out, __calls.map(x => x.provider)])", timeout=5)
c.js("window.__orStatus = 0; 1")

# ---- routing off: the single active provider, never OpenRouter ----
c.js("state.aiRouting = 'off'; state.activeAiProvider = 'openai'; 1")
check('13 routing off: the active provider only, OpenRouter is not used', "aiProviderForTask('translation') === 'openai' && aiBackupProvider('openrouter') === null")
c.js("state.aiRouting = 'auto'; state.activeAiProvider = 'gemini'; 1")

# ---- a visitor (no OpenRouter key on offer): exactly as before ----
c.js("window.__shared = {groq: false, openai: true}; window.__done = false; loadSharedAiProviders().then(() => __done = true); 1")
check('14 without the OpenRouter key nothing changes: shared OpenAI, as before',
      "__done && sharedAiProviders.openrouter === false && aiProviderForTask('translation') === 'openai' && JSON.stringify(translationProviders()) === '[\"openai\"]'", timeout=5)
c.js("window.__shared = {groq: true, openai: true, openrouter: false}; __done = false; loadSharedAiProviders().then(() => __done = true); 1")
check('15 the owner without an OpenRouter key: Groq first, as before', "__done && aiProviderForTask('translation') === 'groq' && aiBackupProvider('groq') === 'openai'", timeout=5)
c.js("window.__shared = {groq: true, openai: true, openrouter: true, format: {groq: true, openai: true, openrouter: false}}; __done = false; loadSharedAiProviders().then(() => __done = true); 1")
check('16 an OPENROUTER_API_KEY that is not an OpenRouter key is skipped: Groq first', "__done && sharedAiProviders.openrouter === false && aiProviderForTask('translation') === 'groq'", timeout=5)
check('17 no application errors', "__errors.length === 0 || JSON.stringify(__errors)")
print('ALL OPENROUTER ROUTING CHECKS PASSED')
