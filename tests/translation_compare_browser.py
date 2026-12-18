# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The owner's translation comparison in «Від розробника» (owner, 2026-12-18; js/translation-compare.js).

Only the owner sees it (/api/usage answers 200 for the owner, 403 for anyone else). «Почати» first asks Crusoe one word; without
the site's Crusoe key, or when Crusoe does not answer, it says so and stops. Then the 45 review cases and the 8 unstable ones three
more times go to Crusoe low, Crusoe medium and OpenAI: the medium requests carry reasoning_effort medium and Crusoe's own
«Reasoning: medium» line, the low ones low, and the reader's own Crusoe requests stay low. Each answer keeps its time and tokens;
the result copies as text with one row per case. A device with its own Gemini key gets a Gemini column too. No network: mocked."""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__calls = []; window.__errors = []; window.__shared = {groq: false, openai: true, openrouter: false, crusoe: true};
window.__owner = true; window.__crusoeDown = false; window.__copied = null;
addEventListener('error', e => __errors.push(e.message)); addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const a = String(url);
  if (a === '/api/usage') return __owner ? new Response(JSON.stringify({month: '2026-12', azure: {error: 'not-configured'}})) : new Response('{}', {status: 403});
  if (a === '/api/ai' && !options.method) return new Response(JSON.stringify(__shared));
  if (!a.startsWith('/api/ai?provider=')) return originalFetch(url, options);
  const provider = a.split('=')[1], body = JSON.parse(options.body || '{}');
  __calls.push({provider, body});
  if (provider === 'crusoe' && __crusoeDown) return new Response(JSON.stringify({error: 'upstream', status: 402}), {status: 402});
  const word = !/фрагмент/.test(JSON.stringify(body));
  if (provider === 'openai') return new Response(JSON.stringify({status: 'completed', model: 'gpt-5.4', usage: {input_tokens: 500, output_tokens: 40, output_tokens_details: {reasoning_tokens: 0}},
    output: [{type: 'message', role: 'assistant', content: [{type: 'output_text', text: word ? '{"direct":"слово openai","context":null}' : 'Речення openai.'}]}]}));
  const effort = body.reasoning_effort;
  return new Response(JSON.stringify({model: 'openai/gpt-oss-120b', choices: [{message: {content: word ? '{"direct":"слово ' + effort + '","context":null}' : 'Речення ' + effort + '.'}, finish_reason: 'stop'}],
    usage: {prompt_tokens: 400, completion_tokens: effort === 'medium' ? 300 : 60, completion_tokens_details: {reasoning_tokens: effort === 'medium' ? 250 : 20}}}));
};
Object.defineProperty(navigator, 'clipboard', {configurable: true, get: () => ({writeText: async t => { window.__copied = t; }})});
''')


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


BOX = "document.querySelector('#developer-dialog .dev-compare')"
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof cmpShow==='function' && typeof openDeveloperDialog==='function'", timeout=30)
c.js("localStorage.clear(); state.openaiKey = ''; state.groqKey = ''; state.apiKey = ''; state.uiLang = 'uk'; applyI18n(); showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); 1")
check('1 the site offers Crusoe to this device', "sharedAiProviders.crusoe === true", timeout=5)

c.js("window.__owner = false; openDeveloperDialog(); 1")
time.sleep(0.5)
check('2 not the owner: no comparison box', "%s.hidden === true && !%s.firstChild" % (BOX, BOX))
c.js("document.getElementById('developer-dialog').close(); window.__owner = true; openDeveloperDialog(); 1")
check('3 the owner: the box shows with its title and «Почати»',
      "%s.hidden === false && /Порівняти переклад/.test(%s.querySelector('.cmp-title').textContent) && %s.querySelector('.cmp-start').textContent === 'Почати' && %s.querySelector('.cmp-copy').hidden === true" % (BOX, BOX, BOX, BOX), timeout=5)
check('4 three ways without a Gemini key: Crusoe low, Crusoe medium, OpenAI; 69 cases (45 + 8 unstable three more times)',
      "JSON.stringify(cmpWays().map(w => w.id)) === '[\"crusoe-low\",\"crusoe-medium\",\"openai\"]' && cmpPlan().length === 69 && cmpPlan().filter(p => p.repeat).length === 24 || JSON.stringify([cmpWays(), cmpPlan().length])")
check('5 with this device\'s own Gemini key, a Gemini column too', "(() => { state.apiKey = 'test-gemini-key'; const ok = cmpWays().some(w => w.provider === 'gemini'); state.apiKey = ''; return ok; })()")

# ---- Crusoe does not answer: one probe, a clear message, nothing else asked ----
c.js("window.__crusoeDown = true; __calls.length = 0; %s.querySelector('.cmp-start').click(); 1" % BOX)
check('6 Crusoe refuses the test word: it says so and asks nothing more',
      "/не відповів на пробний запит/.test(%s.querySelector('.cmp-status').textContent) && __calls.length === 1 && __calls[0].provider === 'crusoe' && %s.querySelector('.cmp-start').hidden === false || JSON.stringify([%s.querySelector('.cmp-status').textContent, __calls.length])" % (BOX, BOX, BOX), timeout=10)

# ---- the full run ----
c.js("window.__crusoeDown = false; __calls.length = 0; %s.querySelector('.cmp-start').click(); 1" % BOX)
check('7 the run finishes: the probe and 69 × 3 requests', "/Готово: 207 запитів/.test(%s.querySelector('.cmp-status').textContent) && __calls.length === 208 || JSON.stringify([%s.querySelector('.cmp-status').textContent, __calls.length])" % (BOX, BOX), timeout=60)
check('8 the medium requests carry medium (field and Crusoe\'s system line), the low ones low',
      "(() => { const cr = __calls.filter(x => x.provider === 'crusoe'); const m = cr.filter(x => x.body.reasoning_effort === 'medium'), l = cr.filter(x => x.body.reasoning_effort === 'low');"
      " return m.length === 69 && l.length === 70 && m.every(x => x.body.messages[0].content === 'Reasoning: medium') && l.every(x => x.body.messages[0].content === 'Reasoning: low'); })()")
check('9 OpenAI is asked every case, and a word keeps its sentence', "__calls.filter(x => x.provider === 'openai').length === 69 && __calls.some(x => JSON.stringify(x.body).includes('Le professeur pose une question'))")
check('10 the table shows every case with each way\'s answer and its tokens',
      "(() => { const rows = %s.querySelectorAll('.cmp-table tr'); return rows.length === 70 && /слово medium/.test(rows[1].textContent) && /слово openai/.test(rows[1].textContent) && /міркування 250/.test(rows[1].textContent); })()" % BOX)
check('11 the summary: answers, time, tokens and Crusoe\'s cost per way',
      "(() => { const s = %s.querySelector('.cmp-summary').textContent; return /Crusoe low[^\\n]*69\\/69 відповідей/.test(s) && /Crusoe medium[^\\n]*міркування 17250/.test(s) && /≈ \\$/.test(s) && /OpenAI \\(gpt-5.4\\)/.test(s); })() || %s.querySelector('.cmp-summary').textContent" % (BOX, BOX))
c.js("%s.querySelector('.cmp-copy').click(); 1" % BOX)
check('12 «Скопіювати результат» copies the probe, the summary and one tab-separated row per case',
      "(() => { const t = __copied || ''; const rows = t.split('\\n').filter(l => /^\\d+\\t/.test(l)); return /Crusoe відповідає/.test(t) && rows.length === 69 && rows[0].split('\\t').length === 7 && /Скопійовано/.test(%s.querySelector('.cmp-status').textContent); })() || (__copied || '').slice(0, 300)" % BOX, timeout=5)

# ---- the reader itself still asks Crusoe with low ----
c.js("__calls.length = 0; window.__out = null; callAI('Translate: pear', new AbortController().signal, 'translation').then(r => __out = r); 1")
check('13 the reader\'s own Crusoe requests stay at low', "__out !== null && __calls[0].provider === 'crusoe' && __calls[0].body.reasoning_effort === 'low' && __calls[0].body.messages[0].content === 'Reasoning: low'", timeout=5)
check('14 no page errors', "__errors.length === 0 || JSON.stringify(__errors)")
print('ALL TRANSLATION COMPARE CHECKS PASSED')
