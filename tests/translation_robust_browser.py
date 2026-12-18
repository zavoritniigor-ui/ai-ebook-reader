# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""AI sentence translation must not fail on ordinary replies: the answer budget scales with the text (it was a fixed
128/256 tokens, so a sentence + word-alignment JSON was cut off and the popup said "the AI could not translate"); fenced or
wrapped JSON is accepted; a cut-off reply still yields its translation; a reply without usable JSON falls back to one plain
translation request. Stubbed callAI; no network."""
import os
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof aiTranslateText==='function'", timeout=30)
c.js("aiAvailable = () => true; state.groqKey = 'test'; state.targetLang = 'uk'; 1")


def check(name, expression):
    result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


SENT = "Hier, Marie a mangé une pomme dans le jardin avant de partir au travail avec son frère."
LONG = SENT * 6
STUB = """window.__calls = []; window.__replies = [];
  callAI = async (prompt, signal, task, onDelta, options) => { __calls.push({task, options: options || {}, alignment: prompt.includes('alignment')});
    const r = __replies.shift(); if (r instanceof Error) throw r; return r; };"""
c.js(STUB + "1")
check('1 the answer budget grows with the sentence (was a fixed 128/256 tokens)', f"""(async () => {{
  __replies = ['{{"translation":"Вчора Марія з\\'їла яблуко.","alignment":[]}}', '{{"translation":"Довгий переклад.","alignment":[]}}'];
  await aiTranslateText({SENT!r}, 'fr', null, 'uk', '', true); await aiTranslateText({LONG!r}, 'fr', null, 'uk', '', true);
  return __calls[0].options.maxOutputTokens >= 600 && __calls[1].options.maxOutputTokens > __calls[0].options.maxOutputTokens || JSON.stringify(__calls); }})()""")
c.js(STUB + "1")
check('2 JSON wrapped in a ```json fence is accepted', f"""(async () => {{ __replies = ['```json\\n{{"translation":"Вчора Марія з\\'їла яблуко.","alignment":[]}}\\n```'];
  const r = await aiTranslateText({SENT!r}, 'fr', null, 'uk', '', true); return !!r && r.translation.startsWith('Вчора') || JSON.stringify(r); }})()""")
c.js(STUB + "1")
check('3 a cut-off reply (truncated) still gives the translation that arrived', f"""(async () => {{
  const e = new AiRequestError('x', 'truncated', {{ partial: '{{"translation":"Вчора Марія з\\'їла яблуко в саду.","alignment":[{{"source":["Hier"],"tar' }});
  __replies = [e]; const r = await aiTranslateText({SENT!r}, 'fr', null, 'uk', '', true);
  return !!r && r.translation === "Вчора Марія з'їла яблуко в саду." && __calls.length === 1 || JSON.stringify({{r, n: __calls.length}}); }})()""")
c.js(STUB + "1")
check('4 a reply without usable JSON falls back to ONE plain translation request', f"""(async () => {{
  __replies = ['Sorry, here it is: (no json)', 'Вчора Марія зʼїла яблуко в саду.'];
  const r = await aiTranslateText({SENT!r}, 'fr', null, 'uk', '', true);
  return typeof r === 'string' && r.startsWith('Вчора') && __calls.length === 2 && __calls[0].alignment && !__calls[1].alignment || JSON.stringify({{r, calls: __calls}}); }})()""")
c.js(STUB + "1")
# groqMaxTokens: the caller's budget plus room for gpt-oss hidden reasoning (never less than asked); the profile otherwise
check('5 Groq honours the per-request budget', """(() => groqMaxTokens('translation', {maxOutputTokens: 900}) >= 900 && groqMaxTokens('translation', {maxOutputTokens: 900}) > groqMaxTokens('translation', {maxOutputTokens: 300})
  && groqMaxTokens('translation', {}) === GROQ_TASK_PROFILES.translation.max_completion_tokens && callGroq.toString().includes('groqMaxTokens(task, options)'))()""")
# Word alignment (owner, 2026-10-26: a tapped word lights up its pair, not the whole sentence)
check('6 the prompt asks for word links, never one link of the whole sentence', """(async () => { let prompt = ''; const keep = callAI;
  callAI = async (p) => { prompt = p; return '{"translation":"Кіт спить.","alignment":[]}'; };
  await aiTranslateText('Le chat dort.', 'fr', null, 'uk', '', true); callAI = keep;
  return /pairs EVERY word of the translation/.test(prompt) && /NEVER one pair for a whole clause or sentence/.test(prompt); })()""")
check('7 a link of the whole sentence is dropped, word links are kept', """(() => {
  const src = 'Vous êtes émus en voyant des images de votre père.', tr = 'Ви зворушені, коли бачите зображення свого батька.';
  const whole = validateAlignment(src, tr, [{ source: [src], target: tr, confidence: 'high' }]);
  const words = validateAlignment(src, tr, [{ source: ['êtes émus'], target: 'зворушені', confidence: 'high' }, { source: ['des images'], target: 'зображення', confidence: 'high' }]);
  return whole.length === 0 && words.length === 2; })()""")
c.js(STUB + "1")
check('8 long page selection (>450 chars) scales timeoutMs beyond 3s and increases token budget', f"""(async () => {{
  __replies = ['Повний переклад великої сторінки без обрізання на половині.'];
  const r = await aiTranslateText({LONG!r}, 'fr', null, 'uk', '', false);
  return r === 'Повний переклад великої сторінки без обрізання на половині.' && __calls[0].options.timeoutMs > 6000 && __calls[0].options.maxOutputTokens >= 1000 || JSON.stringify(__calls); }})()""")
# Every word lights up (owner, 2026-12-18): a word that stands twice, a short word inside another, another apostrophe or case,
# the short pairs and the older objects without "confidence" all keep their links.
check('9 repeated, short and differently written words keep their links', """(() => {
  const src = 'L’homme dort et le chien dort dans la cuisine.', tr = 'Чоловік спить, а пес спить на кухні.';
  const links = validateAlignment(src, tr, [["l'homme", 'Чоловік'], ['dort', 'спить'], ['et', 'а'], ['le chien', 'пес'], ['dort', 'спить'], { source: ['dans la cuisine'], target: 'на кухні' }]);
  const got = links.map(l => l.source.map(s => src.slice(s.start, s.end) + '@' + s.start).join('+') + '>' + tr.slice(l.target.start, l.target.end) + '@' + l.target.start).join(' ');
  return got === 'L’homme@0>Чоловік@0 dort@8>спить@8 et@13>а@15 le chien@16>пес@17 dort@25>спить@21 dans la cuisine@30>на кухні@27' || got; })()""")
check('10 several source words share one translated word', """(() => {
  const src = 'Je suis allée au marché.', tr = 'Я пішла на ринок.';
  const links = validateAlignment(src, tr, [['Je', 'Я'], ['suis', 'пішла'], ['allée', 'пішла'], ['au marché', 'на ринок']]);
  return links.length === 3 && links[1].source.length === 2 && tr.slice(links[1].target.start, links[1].target.end) === 'пішла' || JSON.stringify(links); })()""")
c.js(STUB + "1")
check('11 a long selection gets its word links part by part, placed where each part stands', f"""(async () => {{
  const one = 'Le chat dort sur le lit. '.repeat(12), text = one + one;   // 599 letters: two parts
  const keep = callAI; let n = 0;
  callAI = async (p) => {{ n++; return JSON.stringify({{ translation: 'Кіт спить.', a: [['Le chat', 'Кіт'], ['dort', 'спить']] }}); }};
  const r = await aiTranslateText(text.trim(), 'fr', null, 'uk', '', true); callAI = keep;
  const last = r && r.alignment.at(-1);
  return n === 2 && r.translation === 'Кіт спить.\\n\\nКіт спить.' && r.alignment.length === 4 && text.slice(last.source[0].start, last.source[0].end) === 'dort'
    && last.source[0].start > one.length && r.translation.slice(last.target.start, last.target.end) === 'спить' && last.target.start > 10 || JSON.stringify({{ n, r }}); }})()""")
check('12 a cut-off reply keeps the word pairs written before the cut', """(() => {
  const pairs = alignmentPairsIn('{"translation":"Я не голодний.","a":[["Je","Я"],[["n\\'ai","pas"],"не"],["faim","голод');
  return JSON.stringify(pairs) === JSON.stringify([['Je', 'Я'], [["n'ai", 'pas'], 'не']]) || JSON.stringify(pairs); })()""")
print('ALL PASS')
