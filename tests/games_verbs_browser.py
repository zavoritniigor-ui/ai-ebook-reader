# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Вибери правильну форму» and «Розклади дієслова» (js/game-verbs.js, owner 2026-12-14: «Додай ігри на такі теми»).

French -er verbs whose stem changes before a mute e (-eler → ll, -eter → tt, e/é + consonant → è, -oyer/-uyer → oi/ui;
exceptions geler, acheter… take è); nous and vous keep the infinitive's stem.
Form game: pronoun + infinitive, pick the right spelling among 3; 4 stages, 8 a round, 6 right the first time opens the next
(localStorage); a wrong form comes back at the end. Sort game: pick which of the 5 rules a verb follows; 10 a round with at
least 2 exceptions and every rule; the best score is kept. «Відкрити правило» opens the French Présent rule.
No network request, no console error.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
READY = "document.readyState==='complete' && !document.body.inert && typeof openFullMenu==='function' && !!window.__verbs"
c.call('Page.addScriptToEvaluateOnNewDocument', source="""window.__gErrors = [];
    addEventListener('error', e => window.__gErrors.push(String(e.message || e.error)));
    addEventListener('unhandledrejection', e => window.__gErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    { const ce = console.error; console.error = function (...a) { window.__gErrors.push(a.map(String).join(' ')); return ce.apply(this, a); }; }
    window.__fetches = 0; { const f = window.fetch; window.fetch = function (...a) { window.__fetches++; return f.apply(this, a); }; }""")
FV = "window.__verbs.formView()"
FCUR = f"(v => v.queue[v.i])({FV})"
SV = "window.__verbs.sortView()"
SCUR = f"(v => v.items[v.i])({SV})"


def check(name, expression, timeout=0):
    result = c.js(expression)
    deadline = time.time() + timeout
    while result is not True and time.time() < deadline:
        time.sleep(0.1); result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def open_game(gid, view):
    c.js("openFullMenu(); 1"); time.sleep(0.3)
    c.js(f"document.getElementById('btn-game-{gid}').click(); 1")
    c.wait(f"!!{view}", timeout=10)


def answer_form(right=True):
    q = c.js(FCUR)
    v = q['right'] if right else next(o for o in q['offer'] if o != q['right'])
    c.js("[...document.querySelectorAll('.gv-opt')].find(b => b.dataset.v === %s).click(); 1" % json.dumps(v))
    return q


def play_form_round(wrong=0):
    missed = 0
    for _ in range(40):
        if c.js(f"{FV}.screen") != 'round':
            break
        q = c.js(FCUR)
        if q['answer']:
            time.sleep(0.05); continue
        bad = missed < wrong
        answer_form(right=not bad)
        if bad:
            missed += 1
            c.js("document.querySelector('.gw-next').click(); 1")
        time.sleep(0.12)


c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); 1")
time.sleep(0.3)
c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
c.js("showUpdateBanner=()=>{}; document.getElementById('sw-update-banner')?.remove(); state.uiLang='uk'; state.targetLang='uk'; applyI18n(); 1")
c.js("window.__fetches = 0; window.__said = []; window.speakInLang = (text, lang) => { window.__said.push([text, lang]); }; window.__verbs.cfg.nextMs = 60; 1")

# ---------------------------------------------------------------- the forms (pure functions)
FORMS = {
    'appeler': ['j’appelle', 'tu appelles', 'il appelle', 'nous appelons', 'vous appelez', 'ils appellent'],
    'jeter': ['je jette', 'tu jettes', 'il jette', 'nous jetons', 'vous jetez', 'ils jettent'],
    'geler': ['je gèle', 'tu gèles', 'il gèle', 'nous gelons', 'vous gelez', 'ils gèlent'],
    'acheter': ['j’achète', 'tu achètes', 'il achète', 'nous achetons', 'vous achetez', 'ils achètent'],
    'promener': ['je promène', 'tu promènes', 'elle promène', 'nous promenons', 'vous promenez', 'elles promènent'],
    'lever': ['je lève', 'tu lèves', 'on lève', 'nous levons', 'vous levez', 'ils lèvent'],
    'espérer': ['j’espère', 'tu espères', 'il espère', 'nous espérons', 'vous espérez', 'ils espèrent'],
    'célébrer': ['je célèbre', 'tu célèbres', 'il célèbre', 'nous célébrons', 'vous célébrez', 'ils célèbrent'],
    'nettoyer': ['je nettoie', 'tu nettoies', 'il nettoie', 'nous nettoyons', 'vous nettoyez', 'elles nettoient'],
    'appuyer': ['j’appuie', 'tu appuies', 'il appuie', 'nous appuyons', 'vous appuyez', 'ils appuient'],
    'envoyer': ['j’envoie', 'tu envoies', 'il envoie', 'nous envoyons', 'vous envoyez', 'ils envoient'],
}
check('0 the board’s examples and more: every person of 11 verbs, j’ before a vowel', """(F => { const V = window.__verbs, bad = [];
     for (const [inf, rows] of Object.entries(F)) { const v = V.verbs().find(x => x.inf === inf);
       for (const row of rows) { const p = row.startsWith('j’') ? 'je' : row.split(' ')[0];
         const got = V.withPronoun(p, V.form(v, p)); if (got !== row) bad.push(got + ' ≠ ' + row); } }
     return bad.length === 0 || bad.join('; '); })(%s)""" % json.dumps(FORMS))
check('0b every verb and person: 3 options, all different, exactly one right; never a wrong form equal to the right one',
      """(V => { const bad = []; for (const v of V.verbs()) for (const p of ['je','tu','il','nous','vous','ils']) for (let k = 0; k < 3; k++) {
         const o = V.options(v, p), r = V.form(v, p); if (o.length !== 3 || new Set(o).size !== 3 || o.filter(x => x === r).length !== 1) bad.push(v.inf + ' ' + p + ': ' + o.join('/')); }
       return bad.length === 0 || bad.slice(0, 5).join('; '); })(window.__verbs)""")
check('0c the verbs: at least 4 for each rule, exceptions geler and acheter marked, only -er verbs',
      """(V => { const vs = V.verbs(), n = tp => vs.filter(v => v.type === tp && !v.exc).length;
         return ['l','t','e','é','y'].every(tp => n(tp) >= 4) && vs.find(v => v.inf === 'geler').exc === 1 && vs.find(v => v.inf === 'acheter').exc === 2
           && vs.every(v => v.inf.endsWith('er')) || JSON.stringify(['l','t','e','é','y'].map(n)); })(window.__verbs)""")
check('0d the stages: 8 questions; stage 1 only -eler/-eter, stage 3 only -oyer/-uyer, stage 4 at least 2 exceptions; nous/vous asked in each round',
      """(V => { const ok = []; for (let k = 0; k < 10; k++) { const r = [0,1,2,3].map(i => V.chooseFormRound(i));
         ok.push(r.every(x => x.length === 8 && x.some(q => q.p === 'nous' || q.p === 'vous'))
           && r[0].every(q => ['l','t'].includes(q.v.type) && !q.v.exc) && r[1].every(q => ['e','é'].includes(q.v.type) && !q.v.exc)
           && r[2].every(q => q.v.type === 'y') && r[3].filter(q => q.v.exc).length >= 2); } return ok.every(Boolean) || ok.join(); })(window.__verbs)""")
check('0e a sort round: 10 verbs, no repeat, every rule and at least 2 exceptions',
      """(V => { for (let k = 0; k < 10; k++) { const r = V.chooseSortRound(); if (r.length !== 10 || new Set(r.map(q => q.v.inf)).size !== 10
         || !['l','t','e','é','y'].every(tp => r.some(q => q.v.type === tp)) || r.filter(q => q.v.exc).length < 2) return r.map(q => q.v.inf).join(); } return true; })(window.__verbs)""")

# ---------------------------------------------------------------- the menu rows
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('1 «Ігри» has «Вибери правильну форму» and «Розклади дієслова», with a description and an icon, no emoji',
      """(a => a.length === 2 && a.every(b => !!b && b.querySelector('.mr-desc').textContent.length > 10 && !/\\p{Extended_Pictographic}/u.test(b.textContent))
         && a[0].querySelector('.mr-title').textContent === 'Вибери правильну форму' && a[1].querySelector('.mr-title').textContent === 'Розклади дієслова')
         (['btn-game-verbForm', 'btn-game-verbSort'].map(id => document.getElementById(id)))""")
check('1b every text of the games exists in the 10 menu languages', """(() => { const bad = []; for (const k of ['gVerbForm','gVerbFormDesc','gVerbSort','gVerbSortDesc','gvQ','gvSortQ','gvR1','gvR2','gvR3','gvR4','gvR5','gvRuleN','gvKeep','gvExc','gvRule','gvS1','gvS2','gvS3','gvS4','gvAllPassed','gvBest'])
         for (const l of ['uk','en','fr','ru','zh','ko','hi','ga','es','ar']) if (!I18N[k] || !I18N[k][l]) bad.push(k + ':' + l); return bad.length === 0 || bad.join(); })()""")
c.js("typeof closeFullMenu === 'function' && closeFullMenu(); 1")

# ---------------------------------------------------------------- «Вибери правильну форму»
open_game('verbForm', FV)
check('2 a new player starts stage 1 (-eler, -eter): 8 questions, a pronoun + an infinitive, the Ukrainian meaning, 3 options with the pronoun',
      f"""(v => v.screen === 'round' && v.stage === 0 && v.queue.length === 8 && document.querySelector('.gv-head').textContent.includes('-eler')
         && document.querySelector('.gv-prompt').textContent.includes(v.queue[0].inf) && document.querySelector('.gs-tr').textContent.length > 1
         && document.querySelectorAll('.gv-opt').length === 3 && [...document.querySelectorAll('.gv-opt')].every(b => b.textContent.startsWith(v.queue[0].p) || b.textContent.startsWith('j’')))({FV})""")
q = answer_form(right=False)
check('3 a wrong form: red option, the right one green and shown, said aloud in French, the rule named, «Далі» waits, the question comes back at the end',
      f"""(v => !!document.querySelector('.gv-opt.is-wrong') && document.querySelector('.gv-opt.is-right').dataset.v === {json.dumps(q['right'])}
         && !document.querySelector('.gv-answer').hidden && document.querySelector('.gv-answer').textContent.endsWith({json.dumps(q['right'])})
         && window.__said.at(-1)[1] === 'fr' && window.__said.at(-1)[0].endsWith({json.dumps(q['right'])})
         && !document.querySelector('.gv-note').hidden && !document.querySelector('.gw-next').hidden && v.queue.length === 9 && v.queue[8].inf === {json.dumps(q['inf'])})({FV})""")
check('3b for nous / vous the note says the stem stays; otherwise it names rule 1 or 2', f"""(q => {{ const n = document.querySelector('.gv-note').textContent;
         return (q.p === 'nous' || q.p === 'vous' ? n === I18N.gvKeep.uk : /^Правило [12]: -e[lt]er/.test(n)) || n; }})({FCUR})""")
c.js("document.querySelector('.gw-next').click(); 1")
check('4 «Далі» goes on', f"{FV}.i === 1")
answer_form(right=True)
check('5 a right form: «Правильно!», the next one comes by itself', f"{FV}.i === 2", timeout=3)
check('5b the options fit the phone screen', "[...document.querySelectorAll('.gv-opt, .gv-rule, .gw-next:not([hidden])')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; })")
c.js("closeReaderGame(); 1"); time.sleep(0.3)

open_game('verbForm', FV); c.wait(f"{FV}.screen === 'round'", timeout=5)
play_form_round(wrong=3)
check('6 5 of 8: not passed, the next stage stays closed', f"{FV}.screen === 'end' && {FV}.right === 5 && !{FV}.pass && window.__verbs.progress().passed === 0", timeout=3)
c.js("document.querySelector('.gl-end .gp-again').click(); 1")
check('6b «Ще раунд» starts the same stage', f"{FV}.screen === 'round' && {FV}.stage === 0", timeout=3)
play_form_round(wrong=2)
check('7 6 of 8: passed and kept on the device', f"{FV}.screen === 'end' && {FV}.pass && window.__verbs.progress().passed === 1 && JSON.parse(localStorage.getItem('reader_game_verb_forms')).passed === 1", timeout=3)
c.js("document.querySelector('.gl-next-stage').click(); 1")
check('8 «Наступний етап» starts stage 2 (e and é → è)', f"{FV}.screen === 'round' && {FV}.stage === 1 && document.querySelector('.gv-head').textContent.includes('è')", timeout=3)
c.js("document.querySelector('.gv-back').click(); 1")
check('9 the stages list: 1 done, 2 open, 3 and 4 closed, and the rule button', """(b => b.length === 4 && b[0].classList.contains('is-done') && !b[1].disabled && b.slice(2).every(x => x.disabled)
         && !!document.querySelector('.gv .gv-rule'))([...document.querySelectorAll('.gl-stage')])""")
c.js("localStorage.setItem('reader_game_verb_forms', JSON.stringify({ passed: 3 })); closeReaderGame(); 1"); time.sleep(0.3)
open_game('verbForm', FV); c.wait(f"{FV}.screen === 'round'", timeout=5)
check('10 stage 4 mixes the rules and asks exceptions', f"{FV}.stage === 3 && {FV}.queue.filter(q => q.exc).length >= 2")
cq = None
for _ in range(10):
    if c.js(f"{FV}.screen") != 'round':
        break
    cq = c.js(FCUR)
    if cq['exc'] and cq['p'] not in ('nous', 'vous'):
        break
    answer_form(right=True); time.sleep(0.2); cq = None
if cq:
    answer_form(right=True)
    check('10b an exception (geler, acheter…) says it takes è as in rule 3', f"document.querySelector('.gv-note').textContent.includes({json.dumps(cq['inf'])}) && document.querySelector('.gv-note').textContent.includes('è')")
else:
    print('SKIP 10b: this round asked its exceptions only with nous / vous', flush=True)
c.js("closeReaderGame(); 1"); time.sleep(0.3)

# ---------------------------------------------------------------- «Розклади дієслова»
open_game('verbSort', SV)
check('11 a sort round: 10 verbs, an infinitive, the 5 rules as buttons', f"""(v => v.screen === 'round' && v.items.length === 10 && document.querySelector('.gv-prompt').textContent === v.items[0].inf
         && document.querySelectorAll('.gv-rule-opt').length === 5 && document.querySelectorAll('.gv-rule-opt')[4].textContent.includes('-oyer'))({SV})""")
s = c.js(SCUR)
wrong_type = next(tp for tp in ['l', 't', 'e', 'é', 'y'] if tp != s['type'])
c.js("[...document.querySelectorAll('.gv-rule-opt')].find(b => b.dataset.v === %s).click(); 1" % json.dumps(wrong_type))
check('12 a wrong rule: red, the right rule green, the je and nous forms shown and said', f"""(s => !!document.querySelector('.gv-rule-opt.is-wrong') && document.querySelector('.gv-rule-opt.is-right').dataset.v === s.type
         && document.querySelector('.gv-answer').textContent.startsWith(s.inf + ' → ') && document.querySelector('.gv-answer').textContent.includes('nous ')
         && window.__said.at(-1)[1] === 'fr')({SCUR})""")
for _ in range(12):
    if c.js(f"{SV}.screen") != 'round':
        break
    s = c.js(SCUR)
    if not s['answer']:
        c.js("[...document.querySelectorAll('.gv-rule-opt')].find(b => b.dataset.v === %s).click(); 1" % json.dumps(s['type']))
        if s['exc']:
            check('12b an exception sorts into rule 3 with its note', f"document.querySelector('.gv-rule-opt.is-right').dataset.v === 'e' && document.querySelector('.gv-note').textContent.includes({json.dumps(s['inf'])})")
    c.js("document.querySelector('.gw-next').click(); 1"); time.sleep(0.1)
check('13 the end: 9 of 10, the best score kept', f"{SV}.screen === 'end' && {SV}.right === 9 && window.__verbs.best() === 9 && document.querySelector('.gv-best').textContent.includes('9 / 10')", timeout=3)
check('14 no network request and no console error', "window.__fetches === 0 && window.__gErrors.length === 0 || JSON.stringify({f: window.__fetches, e: window.__gErrors})")
c.js("document.querySelector('.gl-end .gv-rule').click(); 1")
check('15 «Відкрити правило» closes the game and opens the French Présent rule, with no search', "!document.getElementById('games-dialog').open && rulesOpen() && rulesState.lang === 'fr' && rulesState.topic && rulesState.topic.id === 'present' && rulesState.status === 'idle' && document.getElementById('rules-content').textContent.includes('présent') && window.__fetches === 0", timeout=3)
check('16 still no console error', "window.__gErrors.length === 0 || JSON.stringify(window.__gErrors)")
print('ALL PASS')
