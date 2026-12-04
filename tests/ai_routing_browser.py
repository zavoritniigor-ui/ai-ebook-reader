# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""AI task routing + instant local translation of a tapped word.

Routing (js/ai-client.js aiProviderForTask / aiBackupProvider / requestAI): with routing 'auto' EVERY request goes to Groq first when a
Groq key is stored; OpenAI is asked only when Groq gives no usable answer (network error, HTTP error, cut-off reply). Without a Groq key:
grammar / breakdowns / rules / practice / ask / language level go to OpenAI, everything else to the ACTIVE provider; routing 'off' = the
single active provider, no fallback. Checked on the real HTTP layer (mocked fetch).

Instant layer (js/translation.js): for a single word the on-device Chrome translator is started in the tap handler (a user gesture, which
creating a 'downloadable' model requires) and its result is shown at once with the ⌂ mark; the AI answer then REPLACES it (⚡). Sentences
never start the local translator. No network, no real keys.
"""
import base64, json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1100, height=850, deviceScaleFactor=1, mobile=False)
c.call('Page.addScriptToEvaluateOnNewDocument', source=r'''
window.__calls = []; window.__errors = [];
addEventListener('error', e => __errors.push(e.message)); addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const a = String(url);
  const provider = a.includes('api.openai.com') ? 'openai' : a.includes('api.groq.com') ? 'groq' : a.includes('generativelanguage.googleapis.com') ? 'gemini' : null;
  if (!provider) return originalFetch(url, options);
  __calls.push(provider);
  if (provider === 'groq' && window.__groqFail === 'network') throw new TypeError('Failed to fetch');
  if (provider === 'groq' && window.__groqFail === 'http') return new Response('{"error":{"message":"overloaded"}}', {status: 503});
  if (provider === 'groq' && window.__groqFail === 'length') return new Response(JSON.stringify({choices:[{finish_reason:'length', message:{content:'{"direct":"гр'}}]}));
  const text = String(options.body || '').includes('alignment') ? '{"translation":"зелене яблуко","alignment":[]}' : (provider === 'openai' ? '{"direct":"груша точна","context":null}' : '{"direct":"груша","context":null}');
  return new Response(JSON.stringify(provider === 'openai' ? {status:'completed', output:[{type:'message', role:'assistant', content:[{type:'output_text', text}]}]}
    : provider === 'groq' ? {choices:[{message:{content:text}}]} : {candidates:[{content:{parts:[{text}]}}]}));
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
c.wait("document.readyState==='complete' && !document.body.inert && typeof aiProviderForTask==='function'", timeout=30)
# Full screen (on by default since 2026-12-03) would spend the first tap's user activation, which check 12 measures.
c.js("localStorage.clear(); localStorage.setItem('reader_fullscreen', '0'); showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); 1")

# ---- 1. routing matrix ----
def route(task, active='gemini', routing='auto', keys=('openai', 'groq', 'gemini')):
    return c.js("""(() => { state.openaiKey = %s; state.groqKey = %s; state.apiKey = %s; state.activeAiProvider = %s; state.aiRouting = %s; return aiProviderForTask(%s); })()"""
                % (json.dumps('sk-test' if 'openai' in keys else ''), json.dumps('gsk-test' if 'groq' in keys else ''), json.dumps('AIza-test' if 'gemini' in keys else ''),
                   json.dumps(active), json.dumps(routing), json.dumps(task)))

ALL = ['translation', 'grammar_analysis', 'grammar_paradigm', 'grammar', 'practice_reading', 'sentence_structure', 'structure_deep', 'rules_search',
       'rules_explain', 'language_level', 'ask', 'vision', 'default']
for t in ALL:
    assert route(t, active='openai') == 'groq' and route(t, active='gemini') == 'groq', t
print('PASS 1 routing: every task goes to Groq first, whatever the active provider is', flush=True)
assert c.js("aiBackupProvider('groq')") == 'openai'
assert route('translation', keys=('groq', 'gemini')) == 'groq' and c.js("aiBackupProvider('groq')") == 'gemini'
assert route('translation', active='groq', keys=('groq',)) == 'groq' and c.js("aiBackupProvider('groq')") is None
print('PASS 2 backup: OpenAI; without an OpenAI key the active provider; Groq alone has no backup', flush=True)
assert route('translation', active='openai', keys=('openai',)) == 'openai' and route('grammar_analysis', active='gemini', keys=('openai', 'gemini')) == 'openai'
assert route('translation', active='gemini', keys=('gemini', 'openai')) == 'gemini' and route('vision', active='gemini', keys=('gemini', 'openai')) == 'gemini'
print('PASS 3 without a Groq key: deep tasks -> OpenAI, the rest -> the active provider (as before)', flush=True)
assert route('translation', routing='off') == 'gemini' and route('grammar_analysis', active='openai', routing='off') == 'openai' and c.js("aiBackupProvider('groq')") is None
print('PASS 4 routing off = the single active provider, no backup', flush=True)

# ---- 2. the real HTTP layer ----
c.js("state.openaiKey='sk-test'; state.groqKey='gsk-test'; state.apiKey='AIza-test'; state.activeAiProvider='gemini'; state.aiRouting='auto'; window.__groqFail = null; __calls.length = 0; 1")
c.js("(async () => { await callAI('x', undefined, 'translation'); await callAI('x', undefined, 'grammar_analysis'); await callAI('x', undefined, 'rules_search'); await callAI('x', undefined, 'default'); window.__done = true; })()")
check("5 Groq answers: every request goes to Groq only, OpenAI is never asked", "window.__done === true && JSON.stringify(__calls) === JSON.stringify(['groq', 'groq', 'groq', 'groq']) || JSON.stringify(__calls)", timeout=10)
for i, mode in enumerate(['network', 'http', 'length']):
    c.js("window.__done = false; window.__meta = {}; window.__groqFail = %s; __calls.length = 0; (async () => { window.__out = await callAI('x', undefined, 'grammar_analysis', undefined, {meta: __meta}); window.__done = true; })()" % json.dumps(mode))
    check("5%s Groq fails (%s): the same request is repeated once on OpenAI and its answer is returned" % ('abc'[i], mode),
          "window.__done === true && JSON.stringify(__calls) === JSON.stringify(['groq', 'openai']) && __out.includes('груша точна') && __meta.provider === 'openai' || JSON.stringify([__calls, window.__out])", timeout=10)
c.js("window.__done = false; window.__groqFail = 'http'; state.openaiKey = ''; state.apiKey = ''; __calls.length = 0; callAI('x', undefined, 'grammar_analysis').then(() => window.__done = 'ok', e => window.__done = 'ERR'); 1")
check("5d Groq alone (no backup key): its failure is shown, nothing else is asked", "window.__done === 'ERR' && JSON.stringify(__calls) === JSON.stringify(['groq']) || JSON.stringify([__calls, window.__done])", timeout=10)
c.js("window.__done = false; window.__groqFail = null; state.openaiKey='sk-test'; state.apiKey='AIza-test'; state.aiRouting='off'; __calls.length = 0; (async () => { await callAI('x', undefined, 'translation'); await callAI('x', undefined, 'grammar_analysis'); window.__done = true; })()")
check("6 with routing off both go to the active provider", "window.__done === true && JSON.stringify(__calls) === JSON.stringify(['gemini', 'gemini']) || JSON.stringify(__calls)", timeout=10)
c.js("window.__done = false; window.__groqFail = 'http'; state.activeAiProvider = 'groq'; __calls.length = 0; callAI('x', undefined, 'grammar_analysis').then(() => window.__done = 'ok', e => window.__done = 'ERR'); 1")
check("6b routing off: a Groq failure is NOT re-sent to OpenAI", "window.__done === 'ERR' && JSON.stringify(__calls) === JSON.stringify(['groq']) || JSON.stringify([__calls, window.__done])", timeout=10)
c.js("window.__groqFail = null; state.activeAiProvider = 'gemini'; state.aiRouting = 'auto'; 1")

# ---- 3. settings checkbox ----
c.js("state.aiRouting='auto'; localStorage.removeItem('reader_ai_routing'); openKeySettings(); 1")
check("7 the key dialog shows the routing option, on by default", "document.getElementById('ai-routing-input').checked === true && document.querySelector('.ai-routing').offsetHeight >= 44")
c.js("document.getElementById('ai-routing-input').checked = false; saveApiKey(); 1")
check("8 turning it off is applied and stored; reopening shows it off",
      "state.aiRouting === 'off' && localStorage.getItem('reader_ai_routing') === 'off' && (openKeySettings(), document.getElementById('ai-routing-input').checked === false)")
c.js("document.getElementById('ai-routing-input').checked = true; saveApiKey(); 1")
check("9 turning it back on", "state.aiRouting === 'auto' && localStorage.getItem('reader_ai_routing') === 'auto'")
check("10 the option text exists in all 8 UI languages with its own wording",
      "(() => { const bad = []; for (const k of ['aiRoutingLabel','aiRoutingHint']) for (const l of ['uk','en','fr','ru','zh','ko','hi','ga']) { const v = I18N[k] && I18N[k][l]; if (!v || (l !== 'en' && v === I18N[k].en)) bad.push(k + ':' + l); } return bad.length === 0 || JSON.stringify(bad); })()")

# ---- 4. instant local layer ----
BOOK = "# Lecture\n\nIl mange une pomme verte dans le jardin.\n"
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'lecture.md',{lastModified:%d}))" % (json.dumps(base64.b64encode(BOOK.encode()).decode()), int(time.time())))
c.wait("els.pages.textContent.includes('pomme verte')", timeout=20); time.sleep(0.8)
if not c.js('state.translateMode'):
    c.js('els.translateBtn.click()'); time.sleep(0.3)
c.js("""(() => { Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => true}); state.targetLang = 'uk'; state.openaiKey = 'sk-test'; state.groqKey = 'gsk-test'; state.activeAiProvider = 'gemini'; state.aiRouting = 'auto';
  window.__local = { created: 0, activeAtCreate: null, translated: [] };
  window.Translator = { availability: async () => 'downloadable', create: async (opts) => { __local.created++; __local.activeAtCreate = navigator.userActivation.isActive;
      return { translate: async (t) => { __local.translated.push(t); await new Promise(r => setTimeout(r, 30)); return 'ЛОКАЛЬНО ' + t; } }; } };
  localTranslators.clear();
  window.__aiDelay = 700; window.__timeline = [];
  const realFetch = window.fetch;
  window.fetch = async (url, options = {}) => { if (String(url).includes('api.groq.com')) await new Promise(r => setTimeout(r, __aiDelay)); return realFetch(url, options); };
  new MutationObserver(() => __timeline.push([Math.round(performance.now()), els.ttTranslation.textContent])).observe(els.ttTranslation, { childList: true, characterData: true, subtree: true });
  state.translationCache = {}; __calls.length = 0; return 1; })()""")
pos = c.js(r"""(()=>{ const w='pomme'; const walker=document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n;
  while((n=walker.nextNode())){ const i=n.nodeValue.indexOf(w); if(i!==-1){ const r=document.createRange(); r.setStart(n,i); r.setEnd(n,i+w.length); const b=r.getBoundingClientRect(); return {x:b.left+b.width/2,y:b.top+b.height/2}; } } return null; })()""")
t0 = c.js("performance.now()")
for kind in ('mousePressed', 'mouseReleased'):
    c.call('Input.dispatchMouseEvent', type=kind, x=pos['x'], y=pos['y'], button='left', clickCount=1)
check("11 a tapped word shows the on-device translation at once (before the AI answers), marked ⌂",
      "els.ttTranslation.textContent.includes('ЛОКАЛЬНО pomme') && els.ttTranslation.textContent.includes('⌂')", timeout=3)
check("12 the local model was created inside the tap's user activation (what 'downloadable' requires)", "__local.created === 1 && __local.activeAtCreate === true")
check("13 the AI answer (Groq ⚡) then REPLACES it: translation + an AI mark, no ⌂ left",
      "els.ttTranslation.textContent.includes('груша') && els.ttTranslation.textContent.includes('⚡') && !els.ttTranslation.textContent.includes('ЛОКАЛЬНО')", timeout=8)
check("14 the instant layer really came first: local shown, then AI, in that order, with a clear gap",
      "(() => { const tl = __timeline; const li = tl.findIndex(x => x[1].includes('ЛОКАЛЬНО')); const ai = tl.findIndex(x => x[1].includes('груша')); return li !== -1 && ai > li && tl[ai][0] - tl[li][0] >= 300 || JSON.stringify(tl); })()")
check("15 translation asked ONLY Groq (it answered), never OpenAI or the active Gemini", "JSON.stringify(__calls) === JSON.stringify(['groq']) || JSON.stringify(__calls)")
time.sleep(1.0)
check("15b nothing replaced Groq's answer afterwards", "els.ttTranslation.textContent.includes('груша') && !els.ttTranslation.textContent.includes('точна') && JSON.stringify(__calls) === JSON.stringify(['groq']) || els.ttTranslation.textContent")
c.js("els.ttCloseBtn.click(); window.__groqFail = 'http'; state.translationCache = {}; __calls.length = 0; window.__aiDelay = 50; handleWordOrSelection('jardin', 300, 300, null); 1")
check("15c Groq failing on a tapped word: OpenAI is asked next and its answer is shown (🧠)",
      "els.ttTranslation.textContent.includes('груша точна') && els.ttTranslation.textContent.includes('🧠') && JSON.stringify(__calls) === JSON.stringify(['groq', 'openai']) || JSON.stringify([__calls, els.ttTranslation.textContent])", timeout=8)
c.js("window.__groqFail = null; 1")

# sentence/multi-word: no local translator
c.js("els.ttCloseBtn.click(); __local.created = 0; __local.translated.length = 0; state.translationCache = {}; handleWordOrSelection('une pomme verte', 300, 300, null); 1")
check("16 a multi-word fragment does NOT start the on-device translator (only single words get the instant layer)",
      "(async () => { await new Promise(r => setTimeout(r, 1200)); return __local.created === 0 && __local.translated.length === 0; })()", timeout=6)

# no Translator at all (mobile / old Chrome): AI only, nothing breaks
c.js("els.ttCloseBtn.click(); delete window.Translator; localTranslators.clear(); state.translationCache = {}; __timeline.length = 0; window.__aiDelay = 100; handleWordOrSelection('verte', 300, 300, null); 1")
check("17 without the Translator API the word is simply answered by the AI", "els.ttTranslation.textContent.includes('груша') && !els.ttTranslation.textContent.includes('ЛОКАЛЬНО')", timeout=6)
check("18 no application errors", "__errors.length === 0 || JSON.stringify(__errors)")

# Dictionary requests may never settle: completion, persistent caching and a repeated tap must not wait for them.
c.js("""els.ttCloseBtn.click(); state.translationCache = trStartCache;
  for (const key of Object.keys(state.translationCache)) delete state.translationCache[key];
  __calls.length = 0; __aiDelay = 0;
  window.__dictJobs = [];
  machineTranslate = () => new Promise((resolve, reject) => __dictJobs.push({resolve, reject}));
  window.__lookupDone = false;
  handleWordOrSelection('rapide', 300, 300, null).then(() => { __lookupDone = true; }); 1""")
check('19 a hanging dictionary cannot hold the AI lookup or cache open',
      "__lookupDone && !state.tooltipLoading && Object.keys(state.translationCache).length === 1 && els.ttTranslation.textContent.includes('груша')", timeout=3)
check('19b the AI answer is persisted before the dictionary answers', """(async () => {
  const key = Object.keys(state.translationCache)[0]; const db = await trDb();
  const entry = await new Promise(resolve => { const r = db.transaction(TR_STORE).objectStore(TR_STORE).get(key); r.onsuccess = () => resolve(r.result); });
  return entry?.q === 'ai' && JSON.stringify(entry.v).includes('груша');
})()""")
c.js("window.__requestsBefore = __calls.length; handleWordOrSelection('rapide', 300, 300, null); 1")
check('19c repeat tap reuses the AI answer while dictionary still hangs',
      "__calls.length === __requestsBefore && __dictJobs.length === 1 && !state.tooltipLoading", timeout=1)
c.js("__dictJobs[0].resolve({extras:'<span>STALE DICTIONARY</span>'}); 1")
check('19d dictionary from an older lookup cannot change the repeated popup',
      "(async () => { await new Promise(r => setTimeout(r, 100)); return !els.ttTranslation.textContent.includes('STALE'); })()")

c.js("""els.ttCloseBtn.click(); state.translationCache = {}; __lookupDone = false;
  handleWordOrSelection('lentement', 300, 300, null).then(() => { __lookupDone = true; }); 1""")
check('20 second word completes independently too', "__lookupDone && __dictJobs.length === 2", timeout=3)
c.js("__dictJobs[1].resolve({extras:'<span>EXTRA MEANING</span>'}); 1")
check('20b current dictionary can enrich the popup and cached answer after completion',
      "els.ttTranslation.textContent.includes('EXTRA MEANING') && Object.values(state.translationCache).some(v => JSON.stringify(v).includes('EXTRA MEANING'))", timeout=2)
c.js("""els.ttCloseBtn.click(); state.translationCache = {}; __lookupDone = false;
  handleWordOrSelection('toujours', 300, 300, null).then(() => { __lookupDone = true; }); 1""")
check('21 another word completes before dictionary failure', "__lookupDone && __dictJobs.length === 3", timeout=3)
c.js("__dictJobs[2].reject(new Error('dictionary unavailable')); 1")
check('21b dictionary failure keeps the AI answer and cache',
      "(async () => { await new Promise(r => setTimeout(r, 100)); return els.ttTranslation.textContent.includes('груша') && Object.keys(state.translationCache).length === 1 && !state.tooltipLoading && __errors.length === 0; })()")

# Real timeout/abort path, including the explicitly chosen Groq used by the popup.
# OpenAI deliberately takes longer than Groq's short deadline: it must retain its normal timeout.
c.js("""els.ttCloseBtn.click(); machineTranslate = async () => ({extras:''}); state.translationCache = {};
  const previousFetch = window.fetch; window.__timeoutCalls = []; window.__groqAborted = false;
  window.fetch = async (url, options = {}) => {
    const a = String(url);
    if (a.includes('api.groq.com')) {
      __timeoutCalls.push(['groq', performance.now()]);
      return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => {
        __groqAborted = true; reject(new DOMException('Cancelled','AbortError'));
      }, {once:true}));
    }
    if (a.includes('api.openai.com')) {
      __timeoutCalls.push(['openai', performance.now()]);
      await new Promise(r => setTimeout(r, 3200));
    }
    return previousFetch(url, options);
  };
  window.__lookupDone = false;
  handleWordOrSelection('demain', 300, 300, null).then(() => { __lookupDone = true; }); 1""")
check('22 a silent Groq is aborted and OpenAI starts within 4.5 seconds',
      "__groqAborted && __timeoutCalls.length === 2 && __timeoutCalls[1][0] === 'openai' && __timeoutCalls[1][1] - __timeoutCalls[0][1] < 4500", timeout=5)
check('22b OpenAI keeps its own timeout and completes after the Groq deadline',
      "__lookupDone && els.ttTranslation.textContent.includes('груша точна') && els.ttTranslation.textContent.includes('🧠') && !state.tooltipLoading", timeout=6)
check('22c no cancellation errors or late Groq answer replaced the backup', "__errors.length === 0 && __timeoutCalls.length === 2")
print('ALL AI ROUTING + INSTANT TRANSLATION CHECKS PASSED')
