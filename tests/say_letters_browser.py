# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""«Вимова»: which letters made each sound (js/say-letters.js, owner 2026-12-18: «Microsoft … оцінює кожен звук окремо і не повертає
самої букви … потрібно розробити алгоритм, який буде … вичисляти, яка це саме буква»).

French: Azure gives only HOW MANY sounds a word had; the letter groups that add up to that number give each sound its letters
(a final «e» said or not, «ent» silent or /ɑ̃/, a liaison consonant). The counts below are the ones Azure gave for these words
(read by its Québec and France voices, 2026-12-18) or the word's own sounds. English: Azure names the sounds (IPA), lined up
with the spelling. Every span lies inside the word, in order; a count no reading can give answers null (the window then says the
sounds are not named) instead of a wrong guess.
"""
import json, os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Page.navigate', url=URL)
c.wait("document.readyState === 'complete' && typeof sayLetterSpans === 'function'", timeout=30)


def check(name, expression):
    result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


FR = [["beaucoup", 4, "b|eau|c|ou"], ["grenouille", 6, "g|r|e|n|ou|ill"], ["travaille", 6, "t|r|a|v|a|ill"], ["fille", 3, "f|i|ll"],
      ["ville", 3, "v|i|ll"], ["soleil", 5, "s|o|l|e|il"], ["maison", 4, "m|ai|s|on"], ["oiseaux", 4, "oi|oi|s|eau"], ["pain", 2, "p|ain"],
      ["enfants", 3, "en|f|an"], ["mangent", 3, "m|an|g"], ["parlent", 4, "p|a|r|l"], ["moment", 4, "m|o|m|ent"], ["chanter", 4, "ch|an|t|e"],
      ["hiver", 4, "i|v|e|r"], ["mer", 3, "m|e|r"], ["question", 6, "qu|e|s|t|i|on"], ["guitare", 5, "gu|i|t|a|r"], ["garçon", 5, "g|a|r|ç|on"],
      ["aujourd'hui", 7, "au|j|ou|r|d|ui|ui"], ["pourquoi", 6, "p|ou|r|qu|oi|oi"], ["famille", 5, "f|a|m|i|ll"], ["quatre", 4, "qu|a|t|r"],
      ["Montréal", 6, "M|on|t|r|é|a"], ["accent", 4, "a|cc|cc|ent"], ["excellent", 6, "e|x|c|e|ll|ent"], ["examen", 6, "e|x|x|a|m|en"],
      ["heureuse", 4, "eu|r|eu|s"], ["petite", 5, "p|e|t|i|t"], ["petite", 4, "p|t|i|t"], ["c'est", 2, "c|e"], ["est-ce", 3, "e|c|e"],
      ["après-midi", 8, "a|p|r|è|m|i|d|i"], ["allez-vous", 5, "a|ll|e|v|ou"], ["monsieur", 5, "m|o|s|i|eu"], ["femme", 3, "f|e|mm"],
      ["six", 3, "s|i|x"], ["table", 5, "t|a|b|l|e"]]
got = c.js("JSON.stringify(%s.map(([w, n]) => { const sp = sayLetterSpans(w, Array(n).fill({ p: '', score: 90 }), 'fr'); return sp ? sp.map(([a, b]) => w.slice(a, b)).join('|') : null; }))" % json.dumps(FR))
got = json.loads(got)
bad = [(w, n, want, g) for (w, n, want), g in zip(FR, got) if g != want]
assert not bad, bad
print('PASS 1 French: each of Azure\'s sounds gets its letters (%d words: eau, oi = /wa/, ill = /j/, silent finals, liaison, hyphen, apostrophe)' % len(FR), flush=True)

check('2 the same word, another count: the reading that fits wins («petite» with and without its e; «les» with the liaison /z/)', """(() => {
  const s = (w, n, o) => (sayLetterSpans(w, Array(n).fill({}), 'fr', o) || []).map(([a, b]) => w.slice(a, b)).join('|');
  return s('petite', 5) === 'p|e|t|i|t' && s('petite', 4) === 'p|t|i|t' && s('les', 3, { nextStartsVowel: true }) === 'l|e|s' && s('les', 2) === 'l|e'
    && s('table', 4) === 't|a|b|l' || [s('petite', 4), s('les', 3, { nextStartsVowel: true }), s('table', 4)].join(' / '); })()""")
check('3 one sound more than any reading (Azure\'s short sound at a word\'s end): it goes to the last sounding letters', """(() => {
  const sp = sayLetterSpans('mer', Array(4).fill({}), 'fr'); return !!sp && sp.map(([a, b]) => 'mer'.slice(a, b)).join('|') === 'm|e|r|r' || JSON.stringify(sp); })()""")
check('4 a count no reading can give: null, not a wrong guess', "sayLetterSpans('beaucoup', Array(12).fill({}), 'fr') === null && sayLetterSpans('', [{}], 'fr') === null && sayLetterSpans('mot', [], 'fr') === null")
check('5 every span lies inside the word and the spans go left to right', """(() => {
  const words = ['beaucoup', 'aujourd\\'hui', 'grenouille', 'excellent', 'quelqu\\'un', 'anticonstitutionnellement', 'Québec', 'œuvre', 'naïf', 'là-bas'];
  for (const w of words) for (let n = 1; n <= w.length + 1; n++) {
    const sp = sayLetterSpans(w, Array(n).fill({}), 'fr'); if (!sp) continue;
    if (sp.length !== n) return w + ' length';
    let last = 0; for (const [a, b] of sp) { if (!(a >= 0 && b <= w.length && a < b && a >= last)) return w + ' ' + n + ' ' + JSON.stringify(sp); last = a; }
  }
  return true; })()""")
EN = [["morning", ["m", "ɔɹ", "n", "ɪ", "ŋ"], "m|or|n|i|ng"], ["thought", ["θ", "ɔ", "t"], "th|ough|t"], ["knight", ["n", "aɪ", "t"], "kn|igh|t"],
      ["beautiful", ["b", "ju", "t", "ɪ", "f", "ə", "l"], "b|eau|t|i|f|u|l"], ["station", ["s", "t", "eɪ", "ʃ", "ə", "n"], "s|t|a|ti|o|n"],
      ["teacher", ["t", "i", "tʃ", "ɚ"], "t|ea|ch|er"], ["yellow", ["j", "ɛ", "l", "oʊ"], "y|e|ll|ow"], ["weather", ["w", "ɛ", "ð", "ɚ"], "w|ea|th|er"]]
got = json.loads(c.js("JSON.stringify(%s.map(([w, p]) => { const sp = sayLetterSpans(w, p.map(x => ({ p: x })), 'en'); return sp ? sp.map(([a, b]) => w.slice(a, b)).join('|') : null; }))" % json.dumps(EN)))
bad = [(w, want, g) for (w, p, want), g in zip(EN, got) if g != want]
assert not bad, bad
print('PASS 6 English: the named sounds lined up with the spelling (%d words)' % len(EN), flush=True)
check('7 another language or English without names: null (the window keeps «Sound 1, 2…»)', "sayLetterSpans('Haus', [{}, {}, {}], 'de') === null && sayLetterSpans('cat', [{}, {}, {}], 'en') === null")
print('ALL SAY LETTERS CHECKS PASSED')
