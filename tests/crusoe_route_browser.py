# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""gpt-oss-120b straight from Crusoe (owner, 2026-12-17 «Хочу напряму Crusoe»; js/ai-client.js aiFastProvider / aiBackupProviders /
callCrusoe, functions/api/ai.js).

When the site gives this device its Crusoe key (the owner: /api/ai GET says crusoe:true), every text task starts on /api/ai?provider=crusoe,
ahead of OpenRouter and Groq. When Crusoe does not answer, the same model elsewhere (OpenRouter, else Groq) answers next, and only then
OpenAI. A tapped word follows the owner's own order instead (js/owner-translation.js, 2026-12-18: Crusoe 🚀, Gemini ✨, OpenAI 🧠; no
OpenRouter or Groq). Crusoe out of credit (402) is not asked again this session. A picture keeps
Groq's vision model. Without the Crusoe key nothing changes. The request is plain OpenAI Chat Completions: max_tokens, reasoning_effort low
and Crusoe's own «Reasoning: low» system line. No network: /api/ai is mocked."""
import base64, json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__calls = []; window.__errors = []; window.__shared = {groq: true, openai: true, openrouter: true, crusoe: true};
window.__status = {}; window.__crStream = false;
addEventListener('error', e => __errors.push(e.message)); addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const a = String(url), h = options.headers || {};
  if (a === '/api/ai' && !options.method) return new Response(JSON.stringify(__shared));
  if (!a.startsWith('/api/ai?provider=')) return originalFetch(url, options);
  const provider = a.split('=')[1], body = JSON.parse(options.body || '{}');
  __calls.push({provider, body, auth: h.Authorization || h.authorization || null});
  if (__status[provider]) return new Response(JSON.stringify({error: 'upstream', status: __status[provider]}), {status: __status[provider]});
  if (provider === 'crusoe' && body.stream && __crStream) {
    const sse = ['Пер', 'ша ', 'відповідь'].map(p => 'data: ' + JSON.stringify({model: 'openai/gpt-oss-120b', choices: [{delta: {content: p}, finish_reason: null}]}) + '\n\n').join('')
      + 'data: ' + JSON.stringify({choices: [{delta: {}, finish_reason: 'stop'}]}) + '\n\n'
      + 'data: ' + JSON.stringify({choices: [], usage: {prompt_tokens: 10, completion_tokens: 5}}) + '\n\ndata: [DONE]\n\n';
    return new Response(sse, {headers: {'content-type': 'text/event-stream'}});
  }
  if (provider === 'openai') return new Response(JSON.stringify({status: 'completed', output: [{type: 'message', role: 'assistant', content: [{type: 'output_text', text: '{"direct":"груша точна","context":null}'}]}]}));
  const text = provider === 'crusoe' ? '{"direct":"груша","context":null}' : '{"direct":"груша ' + provider + '","context":null}';
  return new Response(JSON.stringify({model: 'openai/gpt-oss-120b', choices: [{message: {content: text}, finish_reason: 'stop'}], usage: {prompt_tokens: 400, completion_tokens: 60}}));
};
''')


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.05); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def ask(task='practice_review'):
    c.js("window.__out = null; __calls.length = 0; callAI('x', new AbortController().signal, '%s').then(r => __out = r, e => __out = 'ERR ' + e.message); 1" % task)


PROVIDERS = "JSON.stringify(__calls.map(x => x.provider))"

c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof aiBackupProviders==='function'", timeout=30)
c.js("localStorage.clear(); state.openaiKey = ''; state.groqKey = ''; state.apiKey = ''; state.activeAiProvider = 'gemini'; state.aiRouting = 'auto'; showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); 1")
check('1 the app learns the site offers Crusoe to this device', "sharedAiProviders.crusoe === true && sharedAiProviders.openrouter === true && sharedAiProviders.groq === true", timeout=5)
check('2 the other text tasks start on Crusoe, a picture keeps Groq; the backups are OpenRouter (same model), then OpenAI',
      "['translation','practice_reading','practice_review','language_level','default'].every(t => aiProviderForTask(t) === 'crusoe') && aiProviderForTask('vision') === 'groq' && JSON.stringify(aiBackupProviders('crusoe')) === '[\"openrouter\",\"openai\"]' && aiBackupProvider('crusoe') === 'openai'")
check('2b Ask AI, the grammar breakdown and the rules go to OpenAI (GPT-5.6 Terra, owner 2026-12-19), not Crusoe',
      "['ask','grammar','grammar_analysis','grammar_paradigm','grammar_lookup','sentence_structure','structure_deep','rules_search','rules_explain'].every(t => aiProviderForTask(t) === 'openai')")
check('3 a tapped word follows the owner\'s order (js/owner-translation.js): Crusoe, then OpenAI; no OpenRouter or Groq', "JSON.stringify(translationProviders()) === '[\"crusoe\",\"openai\"]'")
check('4 Crusoe has no own-key field: the key dialog list is unchanged', "!('crusoe' in AI_PROVIDERS) && aiProviderKey('crusoe') === '' && aiProviderName('crusoe') === 'Crusoe'")

c.js("window.__meta = {}; window.__out = null; callAI('Translate: pear', new AbortController().signal, 'translation', undefined, {meta: __meta}).then(r => __out = r, e => __out = 'ERR ' + e.message); 1")
check('5 the request goes to /api/ai?provider=crusoe with no Authorization header and the answer comes back',
      "__out === '{\"direct\":\"груша\",\"context\":null}' && __calls.length === 1 && __calls[0].provider === 'crusoe' && __calls[0].auth === null || JSON.stringify([__out, __calls])", timeout=5)
check("6 plain Chat Completions: gpt-oss-120b, max_tokens, reasoning low (field and Crusoe's system line); no OpenRouter or Groq fields",
      "(() => { const b = __calls[0].body; return b.model === 'openai/gpt-oss-120b' && b.max_tokens === 256 && b.reasoning_effort === 'low' && b.messages[0].role === 'system' && b.messages[0].content === 'Reasoning: low' && b.messages[1].role === 'user' && !('provider' in b) && !('reasoning' in b) && !('reasoning_format' in b) && !('max_completion_tokens' in b) && !('stream_options' in b) || JSON.stringify(b); })()")
check('7 the diagnostics log it as Crusoe with its token count', "__meta.provider === 'crusoe' && readerAiRequests().slice(-1)[0].provider === 'crusoe' && __meta.usage && __meta.usage.in === 400 && __meta.usage.out === 60")

c.js("window.__crStream = true; window.__deltas = []; window.__meta = {}; window.__out = null; callAI('Level', new AbortController().signal, 'language_level', (piece, all) => __deltas.push(all), {meta: __meta}).then(r => __out = r, e => __out = 'ERR ' + e.message); 1")
check('8 a streamed task (language level) streams from Crusoe as it is written, and asks for the token count at the end',
      "__out === 'Перша відповідь' && __deltas.length === 3 && __calls.slice(-1)[0].provider === 'crusoe' && __calls.slice(-1)[0].body.stream === true && JSON.stringify(__calls.slice(-1)[0].body.stream_options) === '{\"include_usage\":true}' && __meta.usage && __meta.usage.out === 5 || JSON.stringify([__out, __deltas, __meta])", timeout=5)
c.js("window.__crStream = false; 1")

# ---- a tapped word: 🚀, asked only once ----
BOOK = "# Lecture\n\nIl mange une poire verte dans le jardin.\n"
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'lecture.md',{lastModified:%d}))" % (json.dumps(base64.b64encode(BOOK.encode()).decode()), int(time.time())))
c.wait("els.pages.textContent.includes('poire verte')", timeout=20); time.sleep(0.5)
c.js("Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => true}); delete window.Translator; state.targetLang = 'uk'; state.translationCache = {}; __calls.length = 0; machineTranslate = async () => ({extras: ''}); handleWordOrSelection('poire', 300, 300, null); 1")
check('9 a tapped word is answered by Crusoe with the 🚀 mark, nobody else is asked',
      "els.ttTranslation.textContent.includes('груша') && els.ttTranslation.textContent.includes('🚀') && !els.ttTranslation.textContent.includes('openrouter') && __calls.length === 1 && __calls[0].provider === 'crusoe' || JSON.stringify([__calls.map(x => x.provider), els.ttTranslation.textContent])", timeout=8)

# ---- Crusoe down (502): the owner's next provider, OpenAI, answers the word (🧠) ----
c.js("els.ttCloseBtn.click(); window.__status = {crusoe: 502}; state.translationCache = {}; __calls.length = 0; handleWordOrSelection('jardin', 300, 300, null); 1")
check('10 Crusoe down (502): OpenAI answers the word with 🧠, OpenRouter is not asked',
      "els.ttTranslation.textContent.includes('груша точна') && els.ttTranslation.textContent.includes('🧠') && %s === '[\"crusoe\",\"openai\"]' || JSON.stringify([%s, els.ttTranslation.textContent])" % (PROVIDERS, PROVIDERS), timeout=8)
check('10b ... and Crusoe is still first next time (an outage is not a refused key)', "sharedAiProviders.crusoe === true && aiProviderForTask('translation') === 'crusoe'")

# ---- Crusoe and OpenRouter both down: OpenAI answers last ----
c.js("els.ttCloseBtn.click(); window.__status = {crusoe: 502, openrouter: 502}; state.translationCache = {}; __calls.length = 0; handleWordOrSelection('verte', 300, 300, null); 1")
check('11 Crusoe and OpenRouter both down: the word is answered by OpenAI (🧠)',
      "els.ttTranslation.textContent.includes('груша точна') && els.ttTranslation.textContent.includes('🧠') && %s === '[\"crusoe\",\"openai\"]' || JSON.stringify([%s, els.ttTranslation.textContent])" % (PROVIDERS, PROVIDERS), timeout=10)
ask()
check('11b ... and a practice request goes the same way: Crusoe, OpenRouter, then OpenAI answers',
      "__out !== null && !String(__out).startsWith('ERR') && %s === '[\"crusoe\",\"openrouter\",\"openai\"]' || JSON.stringify([__out, %s])" % (PROVIDERS, PROVIDERS), timeout=10)

# ---- no credit left on Crusoe (402): OpenRouter answers, Crusoe is not asked again this session ----
c.js("window.__status = {crusoe: 402}; 1"); ask()
check('12 Crusoe out of credit (402): OpenRouter answers', "__out === '{\"direct\":\"груша openrouter\",\"context\":null}' && %s === '[\"crusoe\",\"openrouter\"]' || JSON.stringify([__out, %s])" % (PROVIDERS, PROVIDERS), timeout=5)
ask()
check('12b ... and the refused key stays refused this session: the next request goes to OpenRouter at once',
      "sharedAiProviders.crusoe === false && __out !== null && %s === '[\"openrouter\"]' && aiProviderForTask('translation') === 'openrouter' || JSON.stringify([__out, %s])" % (PROVIDERS, PROVIDERS), timeout=5)
c.js("window.__status = {}; sharedAiProviders.crusoe = true; 1")

# ---- Crusoe without OpenRouter: Groq is the same-model backup ----
c.js("sharedAiProviders.openrouter = false; 1")
check('13 no OpenRouter key: grammar and the rest go Crusoe, then Groq, then OpenAI; a tap stays Crusoe, then OpenAI', "aiProviderForTask('translation') === 'crusoe' && JSON.stringify(aiBackupProviders('crusoe')) === '[\"groq\",\"openai\"]' && JSON.stringify(translationProviders()) === '[\"crusoe\",\"openai\"]'")
c.js("groqCooldownUntil = Date.now() + 60000; 1")
check('13b while Groq is known to refuse (its limit), it is skipped: Crusoe, then OpenAI', "JSON.stringify(aiBackupProviders('crusoe')) === '[\"openai\"]'")
c.js("groqCooldownUntil = 0; sharedAiProviders.openrouter = true; 1")

# ---- routing off: the single active provider, never Crusoe ----
c.js("state.aiRouting = 'off'; state.activeAiProvider = 'openai'; 1")
check('14 routing off: the active provider only, Crusoe is not used', "aiProviderForTask('translation') === 'openai' && aiBackupProvider('crusoe') === null && JSON.stringify(aiBackupProviders('crusoe')) === '[]'")
c.js("state.aiRouting = 'auto'; state.activeAiProvider = 'gemini'; 1")

# ---- a visitor (no Crusoe key on offer): exactly as before ----
c.js("window.__shared = {groq: false, openai: true}; window.__done = false; loadSharedAiProviders().then(() => __done = true); 1")
check('15 a visitor (the site offers Crusoe to the owner only): shared OpenAI, as before',
      "__done && sharedAiProviders.crusoe === false && aiProviderForTask('translation') === 'openai' && JSON.stringify(translationProviders()) === '[\"openai\"]'", timeout=5)
c.js("window.__shared = {groq: true, openai: true, openrouter: true, crusoe: false}; __done = false; loadSharedAiProviders().then(() => __done = true); 1")
check('16 the owner without a Crusoe key: OpenRouter first, as before', "__done && aiProviderForTask('translation') === 'openrouter' && JSON.stringify(translationProviders()) === '[\"openrouter\",\"openai\"]'", timeout=5)
c.js("window.__shared = {groq: true, openai: true, openrouter: false, crusoe: true, format: {groq: true, openai: true, openrouter: false, crusoe: false}}; __done = false; loadSharedAiProviders().then(() => __done = true); 1")
check('17 a CRUSOE_API_KEY that is not a Crusoe key is skipped: Groq first', "__done && sharedAiProviders.crusoe === false && aiProviderForTask('translation') === 'groq'", timeout=5)
check('18 no application errors', "__errors.length === 0 || JSON.stringify(__errors)")
print('ALL CRUSOE ROUTING CHECKS PASSED')
