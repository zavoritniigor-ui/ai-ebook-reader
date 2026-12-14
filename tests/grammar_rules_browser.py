# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Grammar rules panel (French catalogue): menu of topics, search of the chosen rule in the VISIBLE page text, highlighting of
exactly the matching words, match list + detail card, theory-based explanation, tap on a highlighted word.

No live AI: every model reply is a hand-authored GOLD (or deliberately bad) response. Proves the catalogue is complete and
well-formed, the validation gate keeps only real fragments of the page text, painting lands on the exact characters without
rewrapping the page, results are cached, stale/changed pages never leave stale highlights, and tapping a highlight opens
its card instead of the word tooltip (an ordinary word still opens the tooltip).
"""
import base64, json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(90)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False)

FILLER = "\n\n".join("Paragraphe de remplissage numéro %d avec assez de mots pour occuper plusieurs lignes de la page affichée à l'écran." % i for i in range(40))
BOOK = ("# Lecture\n\nHier, Marie a mangé une pomme dans le jardin. Elle est partie avant nous. Nous avons fini le travail.\n\n"
        "Le chat dort sur la table.\n\n" + FILLER + "\n\nDernière phrase tout en bas du livre, ils ont gagné.\n")
GOLD = lambda ms: json.dumps({"language": "fr", "matches": ms}, ensure_ascii=False)
PC = GOLD([{"text": "a mangé", "note": "avoir + participe"}, {"text": "est partie", "note": "être + participe accordé"}, {"text": "avons fini", "note": "avoir + participe"}])


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def click_xy(x, y):
    for kind in ('mousePressed', 'mouseReleased'):
        c.call('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', clickCount=1)


def word_pos(word):
    """Centre of the FIRST client rect of the word (a word wrapping over two lines is tapped on its first line), scrolled into view."""
    c.js(r"""(()=>{ const w=%s; const walker=document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n;
      while((n=walker.nextNode())){ const i=n.nodeValue.indexOf(w); if(i!==-1){ n.parentElement.scrollIntoView({block:'center'}); return 1; } } return 0; })()""" % json.dumps(word, ensure_ascii=False))
    time.sleep(0.3)
    return c.js(r"""(()=>{ const w=%s; const walker=document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n;
      while((n=walker.nextNode())){ const i=n.nodeValue.indexOf(w); if(i!==-1){ const r=document.createRange(); r.setStart(n,i); r.setEnd(n,i+w.length); const b=r.getClientRects()[0]; return {x:b.left+Math.min(b.width/2, 30),y:b.top+b.height/2}; } } return null; })()""" % json.dumps(word, ensure_ascii=False))


def center(sel):
    return c.js("(b => ({x: b.left + b.width / 2, y: b.top + b.height / 2}))(document.querySelector(%s).getBoundingClientRect())" % json.dumps(sel))


c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert")
c.js("localStorage.clear(); showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); 1")
c.call('Page.reload')
c.wait("document.readyState==='complete' && !document.body.inert && typeof openRulesPanel==='function'", timeout=30)
c.js("state.uiLang = 'uk'; applyI18n(); window.__errs = []; addEventListener('error', e => __errs.push(e.message)); addEventListener('unhandledrejection', e => __errs.push(String(e.reason))); 1")

check("0 the expanded rules are not run at start: only their versioned URLs sit in an inert template",
      "!window.GRAMMAR_RULE_DETAILS && typeof loadRuleDetails === 'function' && document.querySelectorAll('#rules-details-scripts').length === 1 && [...document.getElementById('rules-details-scripts').content.querySelectorAll('script[src]')].filter(s => /grammar-rules-details-(fr|en)[.]js[?]v=/.test(s.getAttribute('src'))).length === 2 && ![...document.scripts].some(s => /grammar-rules-details-/.test(s.src))")
# ---- 1. catalogue integrity ----
check("1 both catalogues (French, English) are complete and well-formed (sections, >= 50 unique topics, all texts present)",
      """(() => { const out = {}; for (const lang of ['fr', 'en']) { const cat = GRAMMAR_RULES[lang]; const topics = cat.sections.flatMap(s => s.topics); const ids = topics.map(x => x.id); const bad = [];
         for (const s of cat.sections) if (!s.title[lang] || !s.title.uk) bad.push('section ' + s.id);
         for (const x of topics) { if (!x.title[lang] || !x.title.uk) bad.push(x.id + ':title'); if (!x.theory.uk || x.theory.uk.length < 40 || !x.theory.en || x.theory.en.length < 40) bad.push(x.id + ':theory');
           if (!x.examples || !x.examples.length || x.examples.some(e => typeof e !== 'string' || e.length < 6)) bad.push(x.id + ':examples'); if (!x.find || x.find.length < 40) bad.push(x.id + ':find'); }
         out[lang] = cat.sections.length >= 7 && topics.length >= 50 && new Set(ids).size === ids.length && bad.length === 0 || JSON.stringify({lang, n: topics.length, bad}); }
         return out.fr === true && out.en === true || JSON.stringify(out); })()""")
check("2 the catalogues cover the core grammar areas (tenses, moods, agreement, determiners, pronouns, negation, questions, time markers)",
      """(() => { const has = (lang, list) => { const ids = GRAMMAR_RULES[lang].sections.flatMap(s => s.topics.map(x => x.id)); return list.every(i => ids.includes(i)); };
         return has('fr', ['passe-compose','imparfait','futur-simple','subjonctif-present','conditionnel-present','imperatif','voix-passive','accord-participe-avoir','article-partitif','pronoms-relatifs','pronoms-y-en','negation','interrogation','marqueurs-temps','comparatif','depuis-il-y-a-pendant'])
           && has('en', ['present-simple','present-perfect','past-simple','future-will','conditional-second','modal-verbs','passive-voice','reported-speech','articles-a-an','quantifiers','comparatives','relative-pronouns','negatives','questions','time-markers','for-since-ago-during','phrasal-verbs']); })()""")

# ---- 2. open the book, install mocks ----
b64 = base64.b64encode(BOOK.encode()).decode()
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'lecture.md',{lastModified:%d}))" % (json.dumps(b64), int(time.time())))
c.wait("els.pages.textContent.includes('Marie a mangé')", timeout=20)
time.sleep(0.8)
if not c.js('state.translateMode'):
    c.js('els.translateBtn.click()'); time.sleep(0.3)
c.js("state.targetLang='uk'")
c.js("""(()=>{ aiAvailable=()=>true; showToast=()=>{}; window.__calls=[]; window.__reply=null; window.__explain='Крок 1. Допоміжне дієслово.\\n\\nКрок 2. Participe passé.';
  callAI=async (prompt, signal, task)=>{ __calls.push({task, prompt}); if (task==='rules_search') { if (window.__slow) { await new Promise(r => setTimeout(r, 1800)); window.__slow = false; } if (window.__queue && __queue.length) { const q = __queue.shift(); if (q instanceof Error) throw q; return q; } if (__reply instanceof Error) throw __reply; return __reply; } if (task==='rules_explain') return __explain; return 'ok'; }; return 1; })()""")

# ---- 3. panel + menu ----
c.js("document.getElementById('btn-rules').click()"); time.sleep(0.5)
c.wait('ruleDetailsReady()', timeout=20)
check("3 the header button opens the panel; it lists the French sections as foldable groups with topic buttons",
      "document.getElementById('rules-panel').classList.contains('expanded') && document.querySelectorAll('#rules-content .rules-section').length >= 7 && document.querySelectorAll('#rules-content .rules-topic').length >= 6")
check("3b every topic of both catalogues has a CEFR level, and the topic list shows it as a coloured badge (passé composé A2, subjonctif présent B1)",
      """(() => { const all = ['fr', 'en'].flatMap(l => GRAMMAR_RULES[l].sections.flatMap(s => s.topics)); const badge = id => document.querySelector('#rules-content .rules-topic[data-topic="' + id + '"] .rules-level');
         return all.every(tp => /^[ABC][12]$/.test(tp.level)) && badge('passe-compose')?.textContent === 'A2' && badge('passe-compose').classList.contains('cefr-a2') && !!badge('passe-compose').title
           && GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(tp => tp.id === 'subjonctif-present').level === 'B1' || all.filter(tp => !/^[ABC][12]$/.test(tp.level)).map(tp => tp.id).join(); })()""")
check("4 the language of the page (fr) is preselected; no topic search field; a 'Search the selection' button and a hint to select a sentence",
      "document.querySelector('#rules-content .rules-lang').value === 'fr' && !document.querySelector('#rules-content .rules-search') && document.getElementById('rules-scan').textContent.includes('Пошук у виділеному') && document.getElementById('rules-scan-status').textContent === t('rulesScanHint')")
c.js("__calls.length = 0; rulesScan = null; state.lastSelectedRange = null; state.ctxSentenceRange = null; document.getElementById('rules-scan').click(); 1"); time.sleep(0.3)
check("4a without a selection the button asks for one and sends nothing", "__calls.length === 0 && document.getElementById('rules-scan-status').textContent === t('rulesScanHint')")
SCAN = json.dumps({"language": "fr", "topics": [
    {"id": "passe-compose", "matches": [{"text": "a mangé", "note": "avoir"}, {"text": "est partie", "note": "être"}, {"text": "avons fini", "note": "avoir"}]},
    {"id": "present", "matches": [{"text": "dort", "note": "présent -- NOT in the selection"}]},
    {"id": "imparfait", "matches": [{"text": "mangeait", "note": "invented"}]},
    {"id": "no-such-topic", "matches": [{"text": "Marie", "note": "x"}]}]}, ensure_ascii=False)
# the learner selects the first paragraph (three sentences), then opens Rules: the selection is searched at once
c.js("""(() => { document.getElementById('rules-min').click(); __calls.length = 0; __reply = %s; rulesSearchCache.clear();
  const w = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes('Marie a mangé')) break;
  const r = document.createRange(); r.selectNodeContents(n); state.lastSelectedRange = r; return 1; })()""" % json.dumps(SCAN)); time.sleep(0.3)
c.js("document.getElementById('btn-rules').click(); 1")
check("4b opening Rules with a selection searches THAT selection at once: one request with every topic id and only the selected sentences",
      "__calls.filter(x => x.task === 'rules_search').length === 1 && (p => p.includes('passe-compose:') && p.includes('subjonctif-present:') && p.includes('Marie a mangé') && !p.includes('Le chat dort') && p.includes('\"topics\"'))(__calls[0].prompt)", timeout=5)
check("4c only topics with real examples IN the selection get a green dot with their count; the status names the selection",
      """(() => { const dot = id => { const b = document.querySelector('#rules-content .rules-topic[data-topic="' + id + '"]'); const d = b && b.querySelector('.rules-dot'); return d ? d.textContent : null; };
         return dot('passe-compose') === '3' && dot('present') === null && dot('imparfait') === null && document.querySelectorAll('#rules-content .rules-topic .rules-dot').length === 1
           && getComputedStyle(document.querySelector('#rules-content .rules-topic .rules-dot')).backgroundColor === 'rgb(25, 135, 84)'
           && document.getElementById('rules-scan-status').textContent.includes('Hier, Marie') || JSON.stringify({pc: dot('passe-compose'), pr: dot('present'), st: document.getElementById('rules-scan-status').textContent}); })()""", timeout=3)
check("4d the Rules bookmark turns green after the search", "document.getElementById('rules-tab').dataset.state === 'ready'")
c.js("document.querySelector('#rules-content .rules-topic[data-topic=\"passe-compose\"]').click(); 1")
check("4e choosing a found topic highlights its examples in the selected sentences at once -- no second request",
      "__calls.filter(x => x.task === 'rules_search').length === 1 && CSS.highlights.has('rule-match') && [...CSS.highlights.get('rule-match')].map(r => r.toString()).join('|') === 'a mangé|est partie|avons fini' && document.querySelectorAll('#rules-content .rules-match').length === 3", timeout=5)
c.js("document.querySelector('#rules-content .rules-back').click(); document.getElementById('rules-min').click(); 1"); time.sleep(0.3)
c.js("document.getElementById('btn-rules').click(); 1"); time.sleep(0.5)
check("4f reopening Rules with the SAME selection does not search again", "__calls.filter(x => x.task === 'rules_search').length === 1")
c.js("rulesScan = null; state.lastSelectedRange = null; clearRuleHighlights(); renderRulesTree(); 1"); time.sleep(0.3)
check("5 the English catalogue lists English topics with English headings (UI-language name under it)",
      """(() => { const sel = document.querySelector('#rules-content .rules-lang'); sel.value = 'en'; sel.dispatchEvent(new Event('change')); const first = document.querySelector('#rules-content .rules-topic'); const ok = !!first && first.querySelector('b').textContent === 'Present simple' && first.querySelector('.rules-topic-sub').textContent.includes('Present Simple') && !document.querySelector('#rules-content .rules-note'); const s2 = document.querySelector('#rules-content .rules-lang'); s2.value = 'fr'; s2.dispatchEvent(new Event('change')); return ok || first && first.textContent; })()""")

# ---- 4. search + highlight ----
c.js("__calls.length = 0; __reply = %s; rulesSearchCache.clear(); 1" % json.dumps(PC))
c.js("document.querySelector('#rules-content .rules-topic[data-topic=\"passe-compose\"]').click(); 1")
check("6 choosing a topic runs ONE rules_search call carrying the topic rule and the visible page text as a JSON string",
      """__calls.filter(x => x.task === 'rules_search').length === 1 && __calls[0].prompt.includes('Passé composé') && __calls[0].prompt.includes('Hier, Marie a mangé une pomme') && !__calls[0].prompt.includes('Dernière phrase')""", timeout=8)
check("7 the three matches are painted on exactly their own characters",
      "CSS.highlights.has('rule-match') && [...CSS.highlights.get('rule-match')].map(r => r.toString()).join('|') === 'a mangé|est partie|avons fini'", timeout=5)
check("8 the page text is untouched (no rewrapping)", "els.pages.textContent.includes('Hier, Marie a mangé une pomme dans le jardin.')")
check("9 the panel lists the matches with their sentences and a count in the status line",
      "document.querySelectorAll('#rules-content .rules-match').length === 3 && document.getElementById('rules-status').textContent.includes('3') && document.querySelector('#rules-content .rules-match mark').textContent === 'a mangé'")
check("9b a match sentence never runs across a block boundary (the heading 'Lecture' is not glued to the first sentence)", "rulesState.matches[0].sentence === 'Hier, Marie a mangé une pomme dans le jardin.'")
check("10 only the VISIBLE text is sent (text far below the screen is not)", "!rulesState.text.includes('Dernière phrase') && rulesState.text.length <= RULES_PAGE_MAX")

# ---- 5. cache ----
c.js("__calls.length = 0; document.querySelector('#rules-content .rules-back').click(); document.querySelector('#rules-content .rules-topic[data-topic=\"passe-compose\"]') || (document.querySelector('#rules-content .rules-section summary').click()); 1")
c.js("document.querySelector('#rules-content .rules-topic[data-topic=\"passe-compose\"]').click(); 1")
check("11 the same topic on the same page text is answered from the cache (no new call)", "__calls.filter(x => x.task === 'rules_search').length === 0 && document.querySelectorAll('#rules-content .rules-match').length === 3", timeout=5)
c.js("document.getElementById('rules-find').click(); 1")
check("12 the explicit Find button forces a fresh call", "__calls.filter(x => x.task === 'rules_search').length === 1", timeout=8)

# ---- 6. detail card + theory explanation ----
c.js("document.querySelectorAll('#rules-content .rules-match')[1].click(); 1")
check("13 selecting a match marks it active on the page and opens its card",
      "CSS.highlights.has('rule-active') && [...CSS.highlights.get('rule-active')].map(r => r.toString()).join('|') === 'est partie' && !!document.querySelector('#rules-content .rules-card') && document.querySelector('#rules-content .rules-card mark').textContent === 'est partie'")
c.js("__calls.length = 0; document.querySelector('#rules-content .rules-explain-btn').click(); 1")
check("14 'explain using the theory' sends the rule's theory + the sentence + the fragment, and shows the answer as text",
      """(() => { const e = __calls.filter(x => x.task === 'rules_explain'); return e.length === 1 && e[0].prompt.includes('Passé composé') && e[0].prompt.includes('Elle est partie avant nous') && e[0].prompt.includes('est partie') && e[0].prompt.includes('Theory to rely on') && document.querySelectorAll('#rules-content .rules-explain p').length === 2; })()""", timeout=8)
c.js("document.querySelector('#rules-content .rules-explain-btn').click(); 1"); time.sleep(0.3)
check("15 a repeated explanation is cached (no second call)", "__calls.filter(x => x.task === 'rules_explain').length === 1")
c.js("const i = document.querySelector('#rules-content .rules-ask'); i.value = 'Чому тут est, а не a?'; document.querySelector('#rules-content .rules-ask-btn').click(); 1")
check("16 the learner's own question is sent with the same theory context", "__calls.filter(x => x.task === 'rules_explain').length === 2 && __calls.at(-1).prompt.includes('Чому тут est, а не a?')", timeout=8)

# ---- 7. tap on a highlighted word vs an ordinary word ----
c.js("els.tooltip.style.display = 'none'; document.getElementById('rules-panel').classList.remove('expanded'); __calls.length = 0; rulesState.active = -1; CSS.highlights.delete('rule-active'); 1"); time.sleep(0.5)
check("17 closing the panel keeps the highlights on the page", "CSS.highlights.has('rule-match') && !document.getElementById('rules-panel').classList.contains('expanded')")
c.js("window.scrollTo(0, 0); document.getElementById('reader-container')?.scrollTo?.(0, 0); 1"); time.sleep(0.3)
p = word_pos('avons fini')
click_xy(p['x'], p['y'])
check("18 a real tap on a highlighted word opens the panel with ITS card and does not open the word tooltip",
      "document.getElementById('rules-panel').classList.contains('expanded') && rulesState.active === 2 && document.querySelector('#rules-content .rules-card mark').textContent === 'avons fini' && els.tooltip.style.display !== 'flex' && !__calls.some(x => x.task === 'translation')", timeout=5)
c.js("document.getElementById('rules-panel').classList.remove('expanded'); 1"); time.sleep(0.5)
p = word_pos('chat')
click_xy(p['x'], p['y'])
c.wait("els.tooltip.style.display==='flex'", timeout=8)
check("19 a tap on an ordinary (non-highlighted) word still opens the translation tooltip", "els.tooltip.style.display === 'flex'")
c.js("els.ttCloseBtn.click(); 1")

# ---- 8. bad replies ----
def bad_reply(name, reply, expect_msg_key='rulesFailed', topic_id='imparfait'):
    c.js("__calls.length = 0; clearRuleHighlights(); rulesSearchCache.clear(); __reply = %s; 1" % json.dumps(reply))
    c.js("document.getElementById('rules-panel').classList.add('expanded'); (document.querySelector('#rules-content .rules-back') || {click(){}}).click(); document.querySelectorAll('#rules-content .rules-section')[0].open = true; 1")
    c.js("openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === %s)); 1" % json.dumps(topic_id))
    check(name, "!CSS.highlights.has('rule-match') && document.getElementById('rules-status').textContent === t(%s)" % json.dumps(expect_msg_key), timeout=8)

bad_reply("20 a reply with only invented text shows the failure note and paints nothing", GOLD([{"text": "il pleuvait toujours", "note": "x"}]))
bad_reply("21 malformed JSON -> failure note, nothing painted", "nonsense")
bad_reply("22 a reply in the wrong language is rejected", json.dumps({"language": "en", "matches": [{"text": "Marie"}]}))
bad_reply("23 an empty match list is a legitimate 'nothing found', not an error", GOLD([]), 'rulesNone')
c.js("__calls.length = 0; clearRuleHighlights(); rulesSearchCache.clear(); __reply = %s; openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'imparfait')); 1" % json.dumps(GOLD([{"text": "Marie", "note": "a"}, {"text": "Marie a mangé", "note": "overlap"}, {"text": "a\nmangé"}, {"text": "x" * 200}])))
check("24 overlapping, multi-line and over-long fragments are dropped; the valid one is kept",
      "rulesState.matches.length === 1 && rulesState.matches[0].text === 'Marie'", timeout=8)
# a rule the simple search without AI can't find (agreement of the sequence of tenses needs meaning): the plain failure note
c.js("__reply = new Error('offline'); rulesSearchCache.clear(); openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'concordance-temps')); 1")
check("25 a failing request ends in the failure note (no stuck 'searching' state)", "document.getElementById('rules-status').textContent === t('rulesFailed') && !document.getElementById('rules-find').disabled", timeout=8)

# ---- 8b. the free AI limit and the simple search without AI (owner 2026-12-14) ----
LIMIT = lambda sec: "Object.assign(new Error('limit'), {reason: 'http', status: 429, rate: {retryAfterSec: %s}})" % sec
PC_TOPIC = "openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'passe-compose'))"
c.js("__calls.length = 0; clearRuleHighlights(); rulesSearchCache.clear(); __reply = new Error('offline'); %s; 1" % PC_TOPIC)
check("25a a failing request falls back to the simple search without AI: passé composé is found by its forms, painted, and the status says it is the simple search",
      """(() => { const got = rulesState.matches.map(m => m.text).join('|'); return got === 'a mangé|Elle est partie|Nous avons fini' && CSS.highlights.has('rule-match') && [...CSS.highlights.get('rule-match')].map(r => r.toString()).join('|') === got
         && document.getElementById('rules-status').textContent === t('rulesLocalFound').replace('{n}', 3) && !document.getElementById('rules-find').disabled || JSON.stringify({got, st: document.getElementById('rules-status').textContent}); })()""", timeout=8)
c.js("__calls.length = 0; clearRuleHighlights(); rulesSearchCache.clear(); window.__queue = [%s, %s]; document.getElementById('rules-find').click(); 1" % (LIMIT(1), json.dumps(PC)))
check("25b a short limit (Groq: wait 1 s) is waited out with a note in the status line...", "document.getElementById('rules-status').textContent === t('rulesLimitWait').replace('{n}', 1)", timeout=2)
check("25c ... and the request is repeated once by itself: the AI result is shown", "__calls.filter(x => x.task === 'rules_search').length === 2 && document.getElementById('rules-status').textContent.startsWith(t('rulesFound').replace('{n}', 3)) && !window.__queue.length", timeout=8)
c.js("__calls.length = 0; clearRuleHighlights(); rulesSearchCache.clear(); __reply = %s; document.getElementById('rules-find').click(); 1" % LIMIT(600))
check("25d a long limit is not waited for: one request, the simple search's result, and how long the limit lasts in minutes",
      "__calls.filter(x => x.task === 'rules_search').length === 1 && rulesState.matches.length === 3 && document.getElementById('rules-status').textContent === t('rulesLocalFound').replace('{n}', 3) + ' ' + t('rulesLimit').replace('{n}', 10)", timeout=8)
c.js("__calls.length = 0; clearRuleHighlights(); rulesSearchCache.clear(); __reply = %s; openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'concordance-temps')); 1" % LIMIT(600))
check("25e a rule the simple search can't find: the limit note and that this topic needs AI",
      "document.getElementById('rules-status').textContent === t('rulesLimit').replace('{n}', 10) + ' ' + t('rulesLocalUnavailable') && !CSS.highlights.has('rule-match')", timeout=8)
check("25f only the rules that need meaning have no simple search; every other topic of both catalogues has one",
      """(() => { const none = l => GRAMMAR_RULES[l].sections.flatMap(s => s.topics).filter(x => !rulesHasLocalSearch(l, x.id)).map(x => x.id).join(',');
         return none('fr') === 'concordance-temps,accord-adjectif,place-adjectif,genre-noms,adverbes-places' && none('en') === 'zero-article,adjective-order' || JSON.stringify({fr: none('fr'), en: none('en')}); })()""")
check("25g the simple search finds typical forms of other rules (French and English) and only whole words",
      """(() => { const f = (l, id, text) => rulesLocalReply(l, id, text).matches.map(m => m.text).join('|'); const cases = [
           ['fr', 'subjonctif-present', 'Il faut que tu fasses tes devoirs.', 'que tu fasses'], ['fr', 'futur-proche', 'Je vais partir bientôt.', 'Je vais partir'],
           ['fr', 'imparfait', 'Elle était fatiguée et il chantait.', 'Elle était|il chantait'], ['fr', 'negation', 'Il ne voulait pas sortir.', 'ne voulait pas'],
           ['fr', 'a-de-en', 'Je vais à Paris en marchant.', 'à Paris'], ['fr', 'pronoms-y-en', "J'en veux. Il y a du pain.", "J'en veux|Il y a"],
           ['en', 'present-perfect', 'She has lived here for ten years.', 'has lived'], ['en', 'conditional-third', 'If I had known, I would have come.', 'If I had known, I would have come'],
           ['en', 'question-tags', "He speaks slowly, doesn't he?", "doesn't he"], ['en', 'past-continuous', 'He was sleeping when I called.', 'was sleeping'],
           ['en', 'superlatives', 'It is the most beautiful book.', 'the most beautiful'], ['en', 'for-since-ago-during', 'I have lived here since January.', 'since January'],
           ['en', 'articles-a-an', 'Banana and an apple.', 'an apple']];
         const bad = cases.filter(([l, id, text, want]) => f(l, id, text) !== want).map(([l, id, text]) => id + ': ' + f(l, id, text)); return bad.length === 0 || JSON.stringify(bad); })()""")
check("25j no pattern backtracks for long: every pattern over long repetitive pages takes well under a second in total",
      """(() => { const texts = ['a '.repeat(1500), 'aaaa'.repeat(750), 'if '.repeat(1000), "ne l'a ".repeat(400), 'x, '.repeat(1000), 'If I had, I would, '.repeat(150), 'never have I '.repeat(230), ('qui ' + 'mot '.repeat(5)).repeat(120)];
         const t0 = performance.now(); for (const topics of Object.values(RULES_LOCAL_PATTERNS)) for (const list of Object.values(topics)) for (const e of list) { const re = e instanceof RegExp ? e : e.re;
           for (const text of texts) { re.lastIndex = 0; let n = 0; while (re.exec(text) && n++ < 5000) {} } }
         const ms = performance.now() - t0; return ms < 1500 || ms; })()""")
# the selection search falls back too
c.js("""(() => { __calls.length = 0; __reply = new Error('offline'); rulesScan = null; clearRuleHighlights(); rulesState.topic = null; renderRulesTree();
  const w = document.createTreeWalker(els.pages, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes('Marie a mangé')) break;
  const r = document.createRange(); r.selectNodeContents(n); state.lastSelectedRange = r; runRuleSelectionScan(); return 1; })()""")
check("25h a failing selection search falls back to the simple search: passé composé gets its dot, the status says it is the simple search",
      """(() => { const sc = rulesScan; const st = document.getElementById('rules-scan-status').textContent; return !!sc && sc.status === 'ready' && sc.local === true && sc.found.has('passe-compose') && sc.found.get('passe-compose').matches.length === 3
         && st.includes(t('rulesLocalTag')) && !!document.querySelector('#rules-content .rules-topic[data-topic="passe-compose"] .rules-dot') || JSON.stringify({st, s: sc && sc.status}); })()""", timeout=8)
c.js("document.querySelector('#rules-content .rules-topic[data-topic=\"passe-compose\"]').click(); 1")
check("25i opening the found topic shows its examples with the simple-search status", "rulesState.matches.length === 3 && document.getElementById('rules-status').textContent === t('rulesLocalFound').replace('{n}', 3)", timeout=5)
c.js("rulesScan = null; state.lastSelectedRange = null; clearRuleHighlights(); __reply = %s; rulesSearchCache.clear(); openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'imparfait')); 1" % json.dumps(GOLD([])))
c.wait("document.getElementById('rules-status').textContent === t('rulesNone')", timeout=8)

# ---- 9. page change, overlays, i18n ----
c.js("__reply = %s; rulesSearchCache.clear(); document.getElementById('rules-find').click(); 1" % json.dumps(GOLD([{"text": "Marie", "note": "a"}])))
c.wait("CSS.highlights.has('rule-match')", timeout=8)
c.js("els.pages.innerHTML = '<p>Autre page.</p>'; 1")
check("26 when the page changes the highlights and list are dropped and the learner is told to search again",
      "!CSS.highlights.has('rule-match') && document.querySelectorAll('#rules-content .rules-match').length === 0 && document.getElementById('rules-status').textContent === t('rulesChanged')", timeout=5)
check("27 the panel takes part in the Back-button overlay stack", "topOpenOverlay() === 'rules' && (closeTopOverlay('rules'), !document.getElementById('rules-panel').classList.contains('expanded'))")
check("28 every panel string exists in all 8 UI languages with its own text",
      """(() => { const keys = ['btnRules','tRules','panelRules','rulesLangLabel','rulesSearchPlaceholder','rulesCatalogueSoon','rulesNoTopics','rulesBack','rulesTheory','rulesFind','rulesClear','rulesRunning','rulesFound','rulesNone','rulesFailed','rulesNoText','rulesChanged','rulesExplain','rulesAskPlaceholder','rulesAskBtn','rulesHide','rulesPillRunning','rulesPillReady','rulesPillFailed','rulesDetails','rulesException','rulesExceptionsCount','wheelRules','rulesLimitWait','rulesLimit','rulesLocalFound','rulesLocalNone','rulesLocalTag','rulesLocalUnavailable'];
         const langs = ['uk','en','fr','ru','zh','ko','hi','ga']; const bad = []; for (const k of keys) for (const l of langs) { const v = I18N[k] && I18N[k][l]; if (!v) bad.push(k + ':' + l); else if (l !== 'en' && v === I18N[k].en && !/^[^a-z]*$/i.test(v) && !['btnRules','panelRules','rulesException'].includes(k)) bad.push('fallback ' + k + ':' + l); }
         return bad.length === 0 || JSON.stringify(bad); })()""")

# ================= UX: details, exceptions, hide + pill, layout, interplay, zoom, quick wheel =================
check("33 every topic of both catalogues has expanded rules AND exceptions (uk + en)",
      """(() => { const bad = []; for (const lang of ['fr', 'en']) for (const s of GRAMMAR_RULES[lang].sections) for (const x of s.topics) { const d = GRAMMAR_RULE_DETAILS[lang] && GRAMMAR_RULE_DETAILS[lang][x.id];
         if (!d) { bad.push(lang + ':' + x.id + ':missing'); continue; }
         if (!/^Правила:/m.test(d.uk) || !/^Винятки/m.test(d.uk) || d.uk.length < 250) bad.push(lang + ':' + x.id + ':uk');
         if (!/^Rules:/m.test(d.en) || !/^Exceptions/m.test(d.en) || d.en.length < 250) bad.push(lang + ':' + x.id + ':en'); }
         return bad.length === 0 || JSON.stringify(bad.slice(0, 12)); })()""")
check("33a all eight added explanation languages cover every topic with localized headings and identical list/table structure",
      """(() => { const heads = {fr:['Règles:', 'Exceptions:'],ru:['Правила:', 'Исключения:'],es:['Reglas:', 'Excepciones:'],zh:['规则:', '例外:'],ko:['규칙:', '예외:'],hi:['नियम:', 'अपवाद:'],ga:['Rialacha:', 'Eisceachtaí:'],ar:['القواعد:', 'الاستثناءات:']};
         const shape = text => text.split('\\n').map(line => line.startsWith('• ') ? 'bullet' : line.startsWith('| ') ? 'table:' + line.split(' | ').length : line.endsWith(':') ? 'heading' : line ? 'text' : 'blank').join(',');
         const bad = []; for (const book of ['en', 'fr']) for (const section of GRAMMAR_RULES[book].sections) for (const topic of section.topics) {
           const detail = GRAMMAR_RULE_DETAILS[book][topic.id]; for (const [locale, headings] of Object.entries(heads)) {
             const text = detail[locale]; if (typeof text !== 'string' || !text.startsWith(headings[0] + '\\n') || !text.split('\\n').some(line => line.startsWith(headings[1].slice(0, -1)) && line.endsWith(':')) || shape(text) !== shape(detail.en) || text === detail.en || /ZXQ|QXZ|QQQ|RRR/.test(text)) bad.push(book + ':' + topic.id + ':' + locale);
           }
         } return !bad.length || JSON.stringify(bad.slice(0, 20)); })()""")
check("33b English and French teaching examples, spelling changes and conjugation forms survive in every added language",
      """(() => { const samples = {en: {'present-simple':['he works','she watches','she doesn’t work','does he work?','studies','plays','/ɪz/','does /dʌz/'], 'present-continuous':['I think it’s good','I’m thinking about it','I’m seeing him','make → making','lie → lying','begin → beginning'], 'past-simple':['/ɪd/','take → took — taken','prefer → preferred'], 'present-perfect':['speak → spoken'], 'plurals':['crisis → crises','roof → roofs','/ɪz/'], 'comparatives':['hot → hotter'], 'adverbs-manner':['gentle → gently'], 'infinitive-gerund':['I stopped smoking','I stopped to smoke','remember to lock','remember locking'], 'reported-speech':['I am tired','she said she was tired','she said that the Earth is round'], 'article-the':['/ðə/','/ði/','/ðiː/'], 'prepositions-place':['in the box','on the table','at the door']},
           fr: {present:['je parle','nous finissons','ils vendent','payer → je paie/je paye','boire → je bois, nous buvons, ils boivent','préférer → je préfère, nous préférons'], 'accord-adjectif':['frais → fraîche','public → publique','créateur → créatrice'], 'passe-compose':['j’ai sorti la voiture','elle s’est lavée','elle s’est lavé les mains','ils se sont parlé','elles sont allées'], 'subjonctif-present':['qu’ils parlent → que je parle','je veux partir','je veux que je parte','que je sois','que nous buvions','que je ne trouve pas','il y a → il y ait','connaître → que je connaisse'], 'pronoms-relatifs':['l’homme qui parle','moi qui suis','toi qui es','nous qui sommes'], interrogation:['Tu viens','Est-ce que tu viens','Parle-t-il','A-t-elle fini'], possessifs:['mon/ma/mes','Leur(s)']}};
         const bad = []; for (const [book, topics] of Object.entries(samples)) for (const [id, examples] of Object.entries(topics)) for (const locale of ['fr','ru','es','zh','ko','hi','ga','ar']) {
           const text = GRAMMAR_RULE_DETAILS[book][id][locale]; for (const example of examples) if (!text.includes(example)) bad.push(book + ':' + id + ':' + locale + ':' + example);
         } return !bad.length || JSON.stringify(bad); })()""")
check("33c UI language chooses the localized explanation and renders real lists and conjugation tables for both catalogues",
      """(() => { const previous = state.uiLang; const bad = []; const heads = {fr:'Règles:',ru:'Правила:',es:'Reglas:',zh:'规则:',ko:'규칙:',hi:'नियम:',ga:'Rialacha:',ar:'القواعد:'};
         try { for (const [locale, heading] of Object.entries(heads)) for (const book of ['en', 'fr']) {
           state.uiLang = locale; const id = book === 'en' ? 'present-simple' : 'passe-compose'; const topic = GRAMMAR_RULES[book].sections.flatMap(section => section.topics).find(topic => topic.id === id);
           const detail = ruleDetails(topic, book); const text = rulesPick(detail); const container = document.createElement('div'); renderRuleDetailsText(container, text, book, id);
           if (text !== detail[locale] || container.querySelector('h5')?.textContent !== heading || container.querySelectorAll('li').length !== text.split('\\n').filter(line => line.startsWith('• ')).length || !container.querySelector('table') || container.querySelector('table').textContent.includes('Особа')) bad.push(book + ':' + locale);
         } } finally { state.uiLang = previous; } return !bad.length || JSON.stringify(bad); })()""")
check("33d continuous tense formulas keep -ing and contracted forms retain their apostrophes in all eight languages",
      """(() => { const bad = []; for (const locale of ['fr','ru','es','zh','ko','hi','ga','ar']) {
         for (const id of ['present-continuous','present-perfect-continuous','past-continuous','past-perfect-continuous']) if (!GRAMMAR_RULE_DETAILS.en[id][locale].split('\\n')[1].includes('-ing')) bad.push(id + ':' + locale);
         const future = GRAMMAR_RULE_DETAILS.en['future-continuous-perfect'][locale].split('\\n'); for (const index of [1, 3]) if (!future[index].includes('-ing')) bad.push('future:' + index + ':' + locale);
         if (!GRAMMAR_RULE_DETAILS.en['past-perfect'][locale].includes('’d') || !GRAMMAR_RULE_DETAILS.en['future-will'][locale].includes('’ll')) bad.push('contraction:' + locale);
       } return !bad.length || JSON.stringify(bad); })()""")
check("33e the English explanation (also the fallback for untranslated UI languages and the AI's reference) carries no Ukrainian notes, tables included",
      """(() => { const bad = []; for (const book of ['en', 'fr']) for (const [id, d] of Object.entries(GRAMMAR_RULE_DETAILS[book])) { const m = d.en.match(/\\p{Script=Cyrillic}+/gu); if (m) bad.push(book + ':' + id + ':' + m.join(' ')); }
         return !bad.length || JSON.stringify(bad.slice(0, 12)); })()""")
check("33f the added languages' tables come from the same rows as uk/en: every translated label still names a real cell, and the verb-ending colouring of every cell matches English",
      """(() => { const bad = []; const cellsOf = text => text.split('\\n').filter(l => l.startsWith('| ')).flatMap(l => l.slice(2, -2).split(' | '));
         for (const book of ['en', 'fr']) { const labels = GRAMMAR_RULE_TABLE_LABELS[book]; const all = new Set(Object.values(GRAMMAR_RULE_DETAILS[book]).flatMap(d => cellsOf(d.en)));
           for (const [loc, cells] of Object.entries(labels.cells)) for (const k of Object.keys(cells)) if (!all.has(k)) bad.push('stale:' + book + ':' + loc + ':' + k);
           for (const [id, d] of Object.entries(GRAMMAR_RULE_DETAILS[book])) { if (!d.en.includes('\\n| ')) continue;
             const marks = text => { const box = document.createElement('div'); renderRuleDetailsText(box, text, book, id); return [...box.querySelectorAll('table td')].map(td => [...td.querySelectorAll('.verb-ending')].map(e => e.textContent).join('|')); };
             const ref = marks(d.en); for (const loc of Object.keys(labels.head)) if (marks(d[loc]).join(',') !== ref.join(',')) bad.push('colour:' + book + ':' + id + ':' + loc); } }
         return !bad.length || JSON.stringify(bad.slice(0, 12)); })()""")

c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'lecture.md',{lastModified:%d}))" % (json.dumps(b64), int(time.time())))
c.wait("els.pages.textContent.includes('Marie a mangé')", timeout=20); time.sleep(0.8)
EXC = GOLD([{"text": "a mangé", "note": "avoir + participe"}, {"text": "est partie", "note": "être + participe", "exception": True, "exceptionNote": "Participe accordé avec le sujet (verbe de mouvement)"},
            {"text": "avons fini", "note": "avoir + participe", "exception": True, "exceptionNote": ""}])
c.js("__calls.length = 0; clearRuleHighlights(); rulesState.topic = null; rulesSearchCache.clear(); __reply = %s; document.getElementById('rules-panel').dataset.ready = ''; state.sourceLang = 'fr-FR'; openRulesPanel(); 1" % json.dumps(EXC))
c.js("openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'passe-compose')); 1")
check("34 the topic view has the expanded 'rules and exceptions' section with subheadings and list items",
      """(() => { const d = document.querySelector('#rules-content .rules-details'); return !!d && d.querySelector('summary').textContent === t('rulesDetails') && d.querySelectorAll('h5').length >= 2 && d.querySelectorAll('li').length >= 4 && d.textContent.includes('Винятки'); })()""", timeout=8)
check("35 an exception flagged by the model is labelled in the list (badge + its description), coloured differently on the page, and counted",
      """(() => { const items = [...document.querySelectorAll('#rules-content .rules-match')]; return items.length === 3 && items[1].querySelector('.rules-badge') && items[1].textContent.includes('Participe accordé avec le sujet')
         && !items[0].querySelector('.rules-badge') && !items[2].querySelector('.rules-badge')
         && [...CSS.highlights.get('rule-exception')].map(r => r.toString()).join('|') === 'est partie' && [...CSS.highlights.get('rule-match')].map(r => r.toString()).join('|') === 'a mangé|avons fini'
         && document.getElementById('rules-status').textContent.includes(t('rulesExceptionsCount').replace('{n}', 1)); })()""", timeout=8)
c.js("document.querySelectorAll('#rules-content .rules-match')[1].click(); 1")
check("36 the card of an exception shows the badge and its explanation, and the explain prompt carries the flagged exception + the detailed rules",
      """(() => { const card = document.querySelector('#rules-content .rules-card'); document.querySelector('#rules-content .rules-explain-btn').click(); return !!card.querySelector('.rules-badge') && card.textContent.includes('Participe accordé avec le sujet'); })()""")
check("37 ... and the explain prompt includes the exception and the detailed rules", "(p => p.includes('EXCEPTION') && p.includes('Participe accordé') && p.includes('Detailed rules and exceptions'))((__calls.filter(x => x.task === 'rules_explain').at(-1) || {prompt: ''}).prompt)", timeout=8)

check("34b tense topics carry conjugation tables by person, number and gender; the passé composé table has all persons and the être forms agree in gender/number",
      """(() => { const d = GRAMMAR_RULE_DETAILS.fr['passe-compose']; const need = ['j’ai parlé','tu as parlé','elle est allée','ils sont allés','elles sont allées','nous sommes allés']; const tenses = ['present','imparfait','plus-que-parfait','passe-simple','futur-simple','futur-anterieur','conditionnel-present','conditionnel-passe','subjonctif-present','subjonctif-passe','imperatif','voix-passive','verbes-pronominaux','accord-participe-etre','accord-adjectif'];
         const missing = tenses.filter(id => !/^\\| /m.test(GRAMMAR_RULE_DETAILS.fr[id].uk) || !/^Відмінювання/m.test(GRAMMAR_RULE_DETAILS.fr[id].uk)); const en = ['present-simple','past-simple','present-perfect','passive-voice'].filter(id => !/^\\| /m.test(GRAMMAR_RULE_DETAILS.en[id].en));
         return need.every(x => d.uk.includes(x)) && missing.length === 0 && en.length === 0 || JSON.stringify({missing, en}); })()""")
c.js("openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'passe-compose')); 1")
check("34c the tables are rendered as real tables (header row + one row per person) inside the expanded section",
      """(() => { const tb = document.querySelector('#rules-content .rules-details .rules-table'); return !!tb && tb.querySelectorAll('tr').length === 9 && tb.querySelector('tr:first-child th').textContent === 'Особа' && tb.textContent.includes('elles sont allées'); })()""", timeout=6)

# hide window + readiness pill
c.js("document.getElementById('rules-min').click(); 1"); time.sleep(0.6)
check("38 'hide' removes the window but keeps highlights, results and shows a green readiness pill with the count",
      """(() => { const pill = document.getElementById('rules-tab'); return !document.getElementById('rules-panel').classList.contains('expanded') && CSS.highlights.has('rule-match') && !pill.hidden && pill.dataset.state === 'ready' && pill.textContent.includes('3'); })()""")
c.js("document.getElementById('rules-tab').click(); 1"); time.sleep(0.5)
check("39 the bookmark brings the same window back (same topic, same results) and stays visible as the quick-collapse handle",
      "document.getElementById('rules-panel').classList.contains('expanded') && !document.getElementById('rules-tab').hidden && document.getElementById('rules-tab').getAttribute('aria-expanded') === 'true' && document.querySelectorAll('#rules-content .rules-match').length === 3")
check("39b open window, portrait-width side panel: the bookmark is docked on the window's LEFT edge and the window is not covered",
      """(() => { const tb = document.getElementById('rules-tab').getBoundingClientRect(), p = document.getElementById('rules-panel').getBoundingClientRect();
         return document.getElementById('rules-panel').classList.contains('rules-sheet') ? (tb.left <= 1 && tb.bottom <= p.top + 1 || JSON.stringify({tl: tb.left, tb: tb.bottom, pt: p.top})) : (Math.abs(tb.right - p.left) <= 2 || JSON.stringify({tb: tb.right, p: p.left})); })()""", timeout=3)
# translating FROM the rules window: a long-press selection in an example opens the popup; the window, its results and the
# book highlights stay; a tap on the example still jumps to it in the book
c.js("""(() => { window.__lookups = []; if (!window.__origHWS) { window.__origHWS = handleWordOrSelection; handleWordOrSelection = (t, ...r) => { __lookups.push(t); return __origHWS(t, ...r); }; }
  const s = document.querySelector('#rules-content .rules-match .rules-match-sentence'); const r = document.createRange(); r.selectNodeContents(s);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); return 1; })()""")
check("39-tr1 selecting an example sentence inside the rules window opens its translation",
      "__lookups.length === 1 && __lookups[0].length > 5 && els.tooltip.style.display === 'flex'", timeout=4)
time.sleep(0.6)
check("39-tr2 ... and the rules window stays open with its results and the highlights in the book",
      "document.getElementById('rules-panel').classList.contains('expanded') && document.querySelectorAll('#rules-content .rules-match').length === 3 && CSS.highlights.has('rule-match')")
c.js("els.ttCloseBtn.click(); getSelection().removeAllRanges(); document.querySelectorAll('#rules-content .rules-match')[2].click(); 1"); time.sleep(0.4)
check("39-tr3 a tap on an example still makes it the active one (jump to it in the book)", "document.querySelectorAll('#rules-content .rules-match')[2].classList.contains('active') && document.querySelectorAll('#rules-content .rules-match')[2].getAttribute('role') === 'button'")
c.js("document.getElementById('rules-tab').click(); 1"); time.sleep(0.6)
check("39c pressing the bookmark collapses the window at once (highlights and results stay); it is a green half-capsule on the LEFT screen edge (flat against the edge, rounded towards the page), long side along the edge, clear of the ☰ menu button and the Ask AI handle",
      """(() => { const tab = document.getElementById('rules-tab'), r = tab.getBoundingClientRect(), m = document.getElementById('menu-handle').getBoundingClientRect(), a = document.getElementById('ask-tab').getBoundingClientRect(); const bg = getComputedStyle(tab).backgroundColor; const cs = getComputedStyle(tab), rad = parseFloat(cs.borderTopLeftRadius) + parseFloat(cs.borderBottomLeftRadius), round = Math.min(parseFloat(cs.borderTopRightRadius), parseFloat(cs.borderBottomRightRadius));
         return !document.getElementById('rules-panel').classList.contains('expanded') && CSS.highlights.has('rule-match') && r.left <= 1 && r.height > r.width && rad === 0 && round >= 12 && (r.bottom <= a.top + 1 || r.top >= a.bottom - 1 || a.width === 0) && (r.top >= m.bottom - 1 || r.bottom <= m.top + 1 || r.right <= m.left) && bg.includes('25, 135, 84') && !tab.hidden && tab.getAttribute('aria-expanded') === 'false'
           || JSON.stringify({left: r.left, w: r.width, h: r.height, rad, round, bottom: r.bottom, aTop: a.top, bg}); })()""", timeout=3)
c.js("document.getElementById('rules-tab').click(); 1"); time.sleep(0.5)
c.js("window.__slow = true; document.getElementById('rules-find').click(); 1")
c.js("document.getElementById('rules-min').click(); 1")
check("40 while a search runs the hidden window shows a red bookmark in the 'searching' state", "(() => { const p = document.getElementById('rules-tab'); return !p.hidden && p.dataset.state === 'running'; })()", timeout=3)
check("41 ... which turns green when the answer arrives", "(() => { const p = document.getElementById('rules-tab'); return !p.hidden && p.dataset.state === 'ready'; })()", timeout=10)

# the bookmark never lies on the page scrubber ("page-turning line"), the ✦ launcher or the Grammar handle, on any tablet size
for (w, h, mobile) in ((820, 1180, True), (1180, 820, True), (1024, 768, True), (1000, 900, False)):
    c.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=mobile); time.sleep(0.8)
    c.js("(() => { document.getElementById('rules-panel').classList.remove('expanded'); document.body.classList.add('pdf-mode'); const sc = document.getElementById('pdf-scrubber'); sc.classList.add('available'); sc.style.height = '340px'; layoutRulesPanel(); return 1; })()"); time.sleep(0.8)
    check("42-pre %dx%d: the Rules bookmark (left edge) overlaps none of: ☰ menu button, Ask AI handle, main menu" % (w, h),
          """(() => { const t = document.getElementById('rules-tab').getBoundingClientRect(); const hit = id => { const e = document.getElementById(id), b = e && e.getBoundingClientRect(); return !!b && b.width > 0 && b.height > 0 && b.left < t.right && b.right > t.left && b.top < t.bottom && b.bottom > t.top; };
             const hb = 0;   /* the main menu is a drawer over the book now: no bar on top */
             const bad = ['menu-handle', 'ask-tab'].filter(hit); return (bad.length === 0 && t.top >= hb - 1 && t.bottom <= innerHeight + 1) || JSON.stringify({bad, t: [t.top, t.bottom], hb, ih: innerHeight}); })()""", timeout=3)
    c.js("(() => { document.body.classList.remove('pdf-mode'); const sc = document.getElementById('pdf-scrubber'); sc.classList.remove('available'); sc.style.height = ''; layoutRulesPanel(); return 1; })()")
# phones (portrait and landscape): no bookmark on the screen at all (user: it covers the text); tablets keep it
for (w, h) in ((390, 844), (844, 390), (360, 640)):
    c.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=2, mobile=True); time.sleep(0.8)
    check("42-phone %dx%d: no Rules bookmark on a phone" % (w, h), "(t => t.hidden && t.getBoundingClientRect().width === 0)(document.getElementById('rules-tab'))", timeout=3)
    # Since 2026-10-30 the page number is in the bottom reading row (‹ · 3/553 · ✦ · ›) while the arrows show, not on the right edge over the text.
    check("42-phone-scrubber %dx%d: the page number sits in the bottom row with the arrows, off the text column's right edge" % (w, h),
          "(() => { const sc = document.getElementById('pdf-scrubber'); sc.classList.add('available'); const r = sc.getBoundingClientRect(), a = document.getElementById('page-arrow-next').getBoundingClientRect(); sc.classList.remove('available'); return (Math.abs(r.top - a.top) <= 1 && r.bottom <= innerHeight && r.right < a.left) || JSON.stringify([r, a, innerHeight]); })()")
c.call('Emulation.setDeviceMetricsOverride', width=820, height=1180, deviceScaleFactor=1, mobile=True); time.sleep(0.8)
check("42-tablet the bookmark is back on a tablet", "!document.getElementById('rules-tab').hidden", timeout=3)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False); time.sleep(0.8)

# layout
check("42 landscape (tablet): the window is a bottom sheet, never above the main menu, and the page gets bottom padding",
      """(() => { document.getElementById('rules-tab').click(); const p = document.getElementById('rules-panel'); const r = p.getBoundingClientRect(); const hb = 0;   /* the main menu is a drawer over the book now: no bar on top */
         return p.classList.contains('rules-sheet') && r.bottom >= innerHeight - 1 && r.top >= hb && r.height <= innerHeight * 0.5 && document.body.classList.contains('rules-inset')
           && parseFloat(getComputedStyle(document.getElementById('reader-pages')).paddingBottom) >= r.height; })()""", timeout=3)
c.call('Emulation.setDeviceMetricsOverride', width=820, height=1180, deviceScaleFactor=1, mobile=True); time.sleep(0.8)
check("43 portrait too: a bottom sheet (the book above it stays readable), never above the main menu, at most half the screen, and the page gets bottom padding",
      """(() => { const p = document.getElementById('rules-panel'); const r = p.getBoundingClientRect(); const hb = 0;   /* the main menu is a drawer over the book now: no bar on top */
         return p.classList.contains('rules-sheet') && r.bottom >= innerHeight - 1 && r.top >= hb && r.height <= innerHeight * 0.5 && document.body.classList.contains('rules-inset')
           && parseFloat(getComputedStyle(document.getElementById('reader-pages')).paddingBottom) >= r.height || JSON.stringify({cls: p.className, top: r.top, hb, h: r.height, ih: innerHeight}); })()""", timeout=3)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=900, deviceScaleFactor=1, mobile=False); time.sleep(0.8)

# interplay
c.js("els.askPanel.classList.add('expanded'); 1"); time.sleep(0.5)
check("44 opening 'Ask AI' hides the rules window and its bookmark (Ask slides over the left edge) but keeps the highlights", "!document.getElementById('rules-panel').classList.contains('expanded') && CSS.highlights.has('rule-match') && document.getElementById('rules-tab').hidden")
c.js("els.askPanel.classList.remove('expanded'); 1"); time.sleep(0.5)
check("44c the bookmark is back after Ask AI closes", "!document.getElementById('rules-tab').hidden")
c.js("els.grammarPanel.classList.add('expanded'); 1"); time.sleep(0.5)
check("44b Grammar slides over the RIGHT edge and does not hide the left-edge bookmark", "!document.getElementById('rules-tab').hidden")
c.js("els.grammarPanel.classList.remove('expanded'); 1"); time.sleep(0.5)
c.js("els.askPanel.classList.remove('expanded'); document.getElementById('btn-rules').click(); 1"); time.sleep(0.5)
c.js("els.grammarPanel.classList.add('expanded'); 1"); time.sleep(0.5)
check("45 opening 'Grammar' hides the rules window too; opening rules closes Grammar and Ask", "!document.getElementById('rules-panel').classList.contains('expanded')")
c.js("document.getElementById('btn-rules').click(); 1"); time.sleep(0.4)
check("46 ... and reopening rules closes Grammar", "document.getElementById('rules-panel').classList.contains('expanded') && !els.grammarPanel.classList.contains('expanded') && !els.askPanel.classList.contains('expanded')")
p = word_pos('chat')
click_xy(p['x'], p['y'])
check("47 tapping an ordinary word while the rules window is open shows its translation ON TOP and KEEPS the window and the results (user: a click in the found sentence must not drop the search)",
      "els.tooltip.style.display === 'flex' && document.getElementById('rules-panel').classList.contains('expanded') && CSS.highlights.has('rule-match') && rulesState.matches.length > 0 && Number(getComputedStyle(els.tooltip).zIndex) > Number(getComputedStyle(document.getElementById('rules-panel')).zIndex)", timeout=8)
c.js("els.ttCloseBtn.click(); 1")
c.js("document.getElementById('btn-rules').click(); 1"); time.sleep(0.4)
check("48 the Back button / overlay close HIDES the window (highlights stay); the ✕ closes it AND clears the highlights",
      """(() => { closeTopOverlay('rules'); const hidden = !document.getElementById('rules-panel').classList.contains('expanded') && CSS.highlights.has('rule-match'); document.getElementById('btn-rules').click(); document.getElementById('rules-close').click(); return hidden && !CSS.highlights.has('rule-match') && !CSS.highlights.has('rule-exception') && !document.getElementById('rules-tab').hidden && document.getElementById('rules-tab').dataset.state === 'idle'; })()""")
check("48b the ✕ is a full RESET for a new search: reopening shows the topic list, no open topic, no remembered selection result",
      "(() => { document.getElementById('btn-rules').click(); const ok = document.getElementById('rules-panel').classList.contains('expanded') && rulesState.topic === null && rulesScan === null && !!document.querySelector('#rules-content .rules-topic') && !document.querySelector('#rules-content .rules-back') && rulesState.matches.length === 0; document.getElementById('rules-min').click(); return ok; })()", timeout=3)

# highlights survive a text-size change
c.js("__calls.length = 0; rulesSearchCache.clear(); __reply = %s; document.getElementById('btn-rules').click(); 1" % json.dumps(EXC))
c.js("document.querySelector('#rules-content .rules-back') && document.querySelector('#rules-content .rules-back').click(); 1")
c.js("openRuleTopic(GRAMMAR_RULES.fr.sections.flatMap(s => s.topics).find(x => x.id === 'passe-compose')); 1")
c.wait("CSS.highlights.has('rule-match')", timeout=10)
c.js("document.querySelectorAll('#rules-content .rules-match')[1].click(); document.getElementById('rules-min').click(); 1"); time.sleep(0.5)
n_calls = c.js("__calls.filter(x => x.task === 'rules_search').length")
c.js("document.getElementById('zoom-in').click(); document.getElementById('zoom-in').click(); 1"); time.sleep(2.5)
check("49 after the text size changes the highlights are re-applied on the NEW text (same words, regular and exception colours, active match kept, no new AI call)",
      """(() => { const t2 = k => CSS.highlights.has(k) ? [...CSS.highlights.get(k)].map(r => r.toString()).join('|') : ''; return t2('rule-match') === 'a mangé|avons fini' && t2('rule-exception') === 'est partie' && t2('rule-active') === 'est partie' && !rulesRangesBroken(); })()""", timeout=5)
check("50 ... without asking the model again", "__calls.filter(x => x.task === 'rules_search').length === %d" % n_calls)
c.js("document.getElementById('zoom-out').click(); document.getElementById('zoom-out').click(); 1"); time.sleep(2)
check("51 the same after making the text smaller again", "(() => { const t2 = k => CSS.highlights.has(k) ? [...CSS.highlights.get(k)].map(r => r.toString()).join('|') : ''; return t2('rule-match') === 'a mangé|avons fini' && t2('rule-exception') === 'est partie'; })()", timeout=5)
# a text-size change that RE-PAGINATES (the marked sentences leave the screen): the rule stays on and the new visible text is searched
c.js("__calls.length = 0; rulesSearchCache.clear(); document.getElementById('rules-panel').classList.add('expanded'); 1")
c.js("document.getElementById('zoom-in').click(); els.pages.innerHTML = '<p>Autre page: Paul a mangé du pain. Ils sont partis hier.</p>'; __reply = %s; 1" % json.dumps(GOLD([{"text": "a mangé", "note": "avoir + participe"}])))
check("53 after a zoom that re-paginates the page the same rule is searched again on the NEW visible text (one new call) and painted there",
      "__calls.filter(x => x.task === 'rules_search').length === 1 && CSS.highlights.has('rule-match') && [...CSS.highlights.get('rule-match')].map(r => r.toString()).join('|') === 'a mangé' && rulesState.matches.length === 1", timeout=12)
c.js("document.getElementById('zoom-out').click(); 1")
# the visible window is a FILTERED subsequence of the DOM: a sentence contiguous there is split by off-screen nodes in the full text
c.js("""(() => { clearRuleHighlights(); els.pages.innerHTML = '<p>Il (ceindre) la ville.</p><p>aaa (ceindre) 5.</p><p>NODE HORS ECRAN</p><p>Vous (feindre) 6.</p><p>Vous (feindre) l indifference.</p>';
  rulesState.matches = [{ text: 'feindre', start: 0, end: 7, note: '', exception: false, exceptionNote: '', sentence: '(ceindre) 5. Vous (feindre) 6.', sentenceStart: 19 },
                        { text: 'ceindre', start: 0, end: 7, note: '', exception: false, exceptionNote: '', sentence: 'aaa (ceindre) 5. Vous', sentenceStart: 5 }];
  const r = remapRuleHighlights(); window.__remap = r.ranges.map(x => x && x.toString() + '@' + x.startContainer.parentElement.textContent); return 1; })()""")
check("54 a sentence that is no longer contiguous in the page text is re-found by the match + its surrounding context (right occurrence among look-alikes)",
      "__remap.length === 2 && __remap[0] === 'feindre@Vous (feindre) 6.' && __remap[1] === 'ceindre@aaa (ceindre) 5.'")
check("52 the quick wheel has a Rules action that opens the panel",
      """(() => { const b = document.querySelector('.qm-item[data-action="btn-rules"]'); if (!b) return false; document.getElementById('rules-panel').classList.remove('expanded'); document.getElementById('btn-rules').click(); const open = document.getElementById('rules-panel').classList.contains('expanded'); document.getElementById('rules-close').click(); return open && !!b.querySelector('.qm-label'); })()""")

# ---- English rules on an English page ----
c.js("""(() => { clearRuleHighlights(); rulesState.topic = null; rulesState.matches = []; state.sourceLang = 'en-US'; els.pages.innerHTML = '<p>She has lived here for years. They were playing when it rained.</p>';
  document.getElementById('rules-panel').dataset.ready = ''; rulesSearchCache.clear(); __calls.length = 0;
  __reply = JSON.stringify({language: 'en', matches: [{text: 'has lived', note: 'has + participle'}, {text: 'were playing', note: 'past continuous'}]}); openRulesPanel(); return 1; })()""")
check("30 on an English page the rules language preselects English", "document.querySelector('#rules-content .rules-lang').value === 'en' && rulesState.lang === 'en'")
c.js("openRuleTopic(GRAMMAR_RULES.en.sections.flatMap(s => s.topics).find(x => x.id === 'present-perfect')); 1")
check("31 an English topic sends an English-language search (prompt names English and the topic) and paints the validated matches",
      """__calls.filter(x => x.task === 'rules_search').length === 1 && __calls[0].prompt.includes('"language":"en"') && __calls[0].prompt.includes('in the English text') && __calls[0].prompt.includes('Present perfect') && !__calls[0].prompt.includes('Present perfect" ("Present perfect")') && [...CSS.highlights.get('rule-match')].map(r => r.toString()).join('|') === 'has lived|were playing'""", timeout=8)
c.js("document.querySelectorAll('#rules-content .rules-match')[0].click(); document.querySelector('#rules-content .rules-explain-btn').click(); 1")
check("32 the English explanation carries the English theory and the grammar tutor framing for English",
      "(p => p.includes('grammar tutor for English') && p.includes('Theory to rely on') && p.includes('has lived'))((__calls.filter(x => x.task === 'rules_explain').at(-1) || {prompt: ''}).prompt)", timeout=8)
check("29 no application errors", "__errs.length === 0 || JSON.stringify(__errs)")
print('ALL GRAMMAR RULES CHECKS PASSED')
