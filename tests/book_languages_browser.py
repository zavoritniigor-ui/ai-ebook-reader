# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Books in other Latin-script languages are read with their own voice: the old heuristic only knew English vs French, so a
German book was spoken with a French (or English) voice. Covers detection of de/es/it/pt/nl/pl, the book language, a tapped
word inside a German book, read-aloud segments and voice choice for languages without their own config (Italian).
English/French detection is unchanged. Section 9+: real library books (Gutenberg) read ~30% of Spanish sentences in English/French:
a Spanish «sin» + an accent made a whole chapter IRISH, a chapter's language came only from its first 6000 characters (the English
Gutenberg header), and short Italian sentences slid into pt/es/pl. Fixed + the book's own language (EPUB dc:language) and a per-book
«Мова книги» select in the side panel. No network."""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable'); c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)   # always the code on disk
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof detectLang==='function'", timeout=30)


def check(name, expression):
    result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


SAMPLES = {
    'de-DE': "Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt.",
    'es-ES': "En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo.",
    'it-IT': "Nel mezzo del cammin di nostra vita mi ritrovai per una selva oscura, ché la diritta via era smarrita.",
    'pt-PT': "Não tenho ambições nem desejos. Ser poeta não é uma ambição minha, é a minha maneira de estar sozinho.",
    'nl-NL': "Het was een koude dag in de stad en de mensen liepen snel naar huis omdat het begon te regenen.",
    'pl-PL': "Litwo! Ojczyzno moja! ty jesteś jak zdrowie. Ile cię trzeba cenić, ten tylko się dowie, kto cię stracił.",
    'fr-FR': "Je pense que tu as raison, mais il faut attendre. Le père de Marie travaille à Paris depuis dix ans.",
    'en-US': "He was in the garden when it began to rain. I do not know what he said to them.",
}
for locale, text in SAMPLES.items():
    check(f'1 {locale} text is detected as {locale}', f"detectLang({text!r}) === {locale!r} || detectLang({text!r})")
check('2 short English/French sentences and a French sentence with an English gloss keep the en/fr logic',
      "detectLang('Je ne sais pas.') === 'fr-FR' && detectLang('If you can come, we will be happy.') === 'en-US' && buildLanguageSegments('Le père (father) parle.', 'fr').map(s => s.lang).join() === 'fr,en,fr'")

c.js("""(() => { window.__spoken = []; window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.voice = null; this.lang = ''; } };
  const mk = (name, lang, uri) => ({name, lang, voiceURI: uri, localService: false, default: false});
  ttsSynth = { getVoices: () => [mk('Google français', 'fr-FR', 'fr-google'), mk('Google US English', 'en-US', 'en-google'), mk('Google Deutsch', 'de-DE', 'de-google'), mk('Google italiano', 'it-IT', 'it-google')],
    cancel() {}, speak(u) { __spoken.push({voice: u.voice && u.voice.voiceURI, lang: u.lang, text: u.text}); setTimeout(() => u.onend && u.onend(new Event('end')), 0); }, addEventListener() {}, speaking: false, pending: false, paused: false };
  loadVoices(); return 1; })()""")
c.js(f"els.pages.innerHTML = '<p>' + {SAMPLES['de-DE']!r} + ' Ja.</p>'; updateSourceLang(); 1")
check('3 a German page sets the book language to German (and lang="de" for hyphenation)', "state.sourceLang === 'de-DE' && els.pages.lang === 'de'")
check('4 in a German book a single word and a short sentence stay German (not guessed as en/fr)',
      "(() => { state.ctxSentence = 'Er fand sich in seinem Bett.'; return langForText('Bett') === 'de-DE' && buildLanguageSegments('Ja.', 'de')[0].lang === 'de'; })()")
c.js(f"speakText({SAMPLES['de-DE']!r}, 'orig'); 1"); time.sleep(0.5)
check('5 a German sentence is spoken with the German voice', "__spoken.length >= 1 && __spoken.at(-1).voice === 'de-google' || JSON.stringify(__spoken)")
check('6 read-aloud segments of a German sentence pick the German voice', f"buildLanguageSegments({SAMPLES['de-DE']!r}, pageLang().slice(0, 2)).every(s => voiceForLangCode(s.lang).voice?.voiceURI === 'de-google')")
c.js(f"state.ctxSentence = ''; speakText({SAMPLES['it-IT']!r}, 'orig'); 1"); time.sleep(0.5)
check('7 Italian (no own language config) is spoken with the Italian voice, not English', "__spoken.at(-1).voice === 'it-google' || JSON.stringify(__spoken.at(-1))")
c.js(f"els.pages.innerHTML = '<p>' + {SAMPLES['fr-FR']!r} + '</p>'; updateSourceLang(); 1")
check('8 a French page is still French', "state.sourceLang === 'fr-FR'")

# ---- 9. regressions from real library books ----
check('9 a Spanish sentence with «sin» and accents is NOT Irish', "detectLang('Lo hizo sin pensar, y después se marchó a la ciudad con él.') === 'es-ES' || detectLang('Lo hizo sin pensar, y después se marchó a la ciudad con él.')")
check('9b real Irish is still Irish', "detectLang('Tá an leabhar seo go maith agus is maith liom é.') === 'ga-IE'")
check('10 short sentences of an Italian book stay Italian (were pt / es / pl)',
      "['A poco a poco tutti se ne andarono.', 'Ella sentì smarrire la ragione:', 'E i ragazzi e Giovanna ricominciarono a ridere.', 'A Napoli i condannati furono separati:'].every(t => buildLanguageSegments(t, 'it').map(x => x.lang).join() === 'it')")
check('10b ... while a clearly English sentence in that book is still English', "buildLanguageSegments('You may copy it, give it away or re-use it under the terms of the license.', 'it').map(x => x.lang).join() === 'en'")
header = "The Project Gutenberg eBook of Torquemada, by Galdós. This ebook is for the use of anyone anywhere in the United States and most other parts of the world at no cost and with almost no restrictions whatsoever. " * 30
spanish = "En el día de la fecha, el señor don Francisco Torquemada se encontraba en su casa, y no quería salir porque hacía mucho frío en las calles de Madrid. " * 120
c.js(f"state.bookLangManual = ''; state.bookLangMeta = ''; els.pages.innerHTML = '<p>' + {header!r} + '</p><p>' + {spanish!r} + '</p>'; updateSourceLang(); 1")
check('11 a chapter that STARTS with the English Gutenberg header but is Spanish is Spanish', "state.sourceLang === 'es-ES' || state.sourceLang")

# ---- 12. the book's own language + the «Мова книги» select ----
import base64, io, json, zipfile
def epub(lang):
    o = io.BytesIO()
    with zipfile.ZipFile(o, 'w') as z:
        z.writestr('META-INF/container.xml', '<container><rootfiles><rootfile full-path="OPS/p.opf"/></rootfiles></container>')
        z.writestr('OPS/p.opf', f'<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:language>{lang}</dc:language></metadata><manifest><item id="c" href="c.xhtml"/></manifest><spine><itemref idref="c"/></spine></package>')
        z.writestr('OPS/c.xhtml', '<html><body><p>Hola. Sí. Vale, vale.</p><p>' + 'Muy bien, gracias. ' * 3 + '</p></body></html>')
    return base64.b64encode(o.getvalue()).decode()
c.js("localStorage.clear(); openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'meta.epub',{lastModified:11})); 1" % json.dumps(epub('es')))
c.wait("state.format === 'epub' && els.pages.textContent.includes('Hola')", timeout=20); time.sleep(0.5)
check('12 an EPUB with dc:language=es is read as Spanish even when its text is too short to tell', "state.bookLangMeta === 'es' && pageLang() === 'es-ES' || [state.bookLangMeta, pageLang()].join()")
check('12b the side panel shows «Мова книги: Автоматично (Español)»', "(s => !s.disabled && s.value === '' && s.options[0].textContent.includes('Español'))(document.getElementById('book-lang-select'))")
c.js("window.__stops = 0; window.__warm = []; const realStop = stopGlobalTTS; stopGlobalTTS = (...a) => { __stops++; return realStop(...a); }; warmLocalTranslator = (s, t) => __warm.push(s + '>' + t); isSpeakingGlobal = true; 1")
c.js("const s = document.getElementById('book-lang-select'); s.value = 'de'; s.dispatchEvent(new Event('change')); 1")
check('13a choosing the language while the book is read aloud stops the reading, and warms the translator for the new pair', "__stops === 1 && !isSpeakingGlobal && __warm.some(x => x.startsWith('de-DE>')) || JSON.stringify([__stops, isSpeakingGlobal, __warm])")
check('13 choosing a language by hand overrides it at once (reading, translation, voice)', "pageLang() === 'de-DE' && buildLanguageSegments('Hola, gracias.', pageLang().slice(0, 2)).map(x => x.lang).join() === 'de'")
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'other.epub',{lastModified:12})); 1" % json.dumps(epub('it')))
c.wait("state.format === 'epub' && state.bookLangMeta === 'it' && els.pages.textContent.includes('Hola')", timeout=20); time.sleep(0.3)
check('14 the choice belongs to that book: another book is automatic again', "document.getElementById('book-lang-select').value === '' && pageLang() === 'it-IT'")
c.js("openBookFile(new File([Uint8Array.from(atob(%s),ch=>ch.charCodeAt(0))],'meta.epub',{lastModified:11})); 1" % json.dumps(epub('es')))
c.wait("state.format === 'epub' && state.bookLangMeta === 'es' && els.pages.textContent.includes('Hola')", timeout=20); time.sleep(0.3)
check('15 reopening the first book restores its hand-picked language', "document.getElementById('book-lang-select').value === 'de' && pageLang() === 'de-DE'")
c.js("const s2 = document.getElementById('book-lang-select'); s2.value = ''; s2.dispatchEvent(new Event('change')); 1")
check('16 «Автоматично» returns to the file language and forgets the choice', "pageLang() === 'es-ES' && !Object.keys(localStorage).some(k => k.startsWith('reader_book_lang:'))")
check('17 the new texts exist in all 8 UI languages', "['bookLangLabel','bookLangAuto'].every(k => ['uk','en','fr','ru','zh','ko','hi','ga'].every(l => I18N[k][l]))")
# The language of a selected fragment (langForText), from the linguistic review (2026-11-15): one-word homographs follow
# the page (pain, chat, table), quotes in the other language of a French/English book, other Latin languages — also
# short quotes of 1–6 words inside an English or French book (Was ist das?, Muchas gracias, Grazie mille), Cyrillic,
# CJK — and short English/French phrases that must NOT turn into another language (Come here!, Ben is here, Mille mercis).
FRAGMENTS = [["Le chat dort sur le canapé.", "fr"], ["The cat is sleeping on the sofa.", "en"], ["Bonjour", "fr"], ["Hello", "en"], ["pain", "fr", "fr-FR"], ["pain", "en", "en-US"], ["chat", "fr", "fr-FR"], ["chat", "en", "en-US"], ["table", "fr", "fr-FR"], ["table", "en", "en-US"], ["important", "fr", "fr-FR"], ["important", "en", "en-US"], ["qu’il", "fr"], ["aujourd’hui", "fr"], ["don’t", "en"], ["it’s", "en"], ["Peut-être que oui.", "fr"], ["C’est la vie.", "fr", "en-US"], ["Merci beaucoup", "fr", "en-US"], ["Thank you very much", "en", "fr-FR"], ["The end.", "en", "fr-FR"], ["Il est parti hier soir avec ses amis.", "fr", "en-US"], ["He left yesterday evening with his friends.", "en", "fr-FR"], ["Was ist das?", "de"], ["¿Dónde está la estación?", "es"], ["Dove sei andato ieri sera?", "it"], ["Onde fica a estação de comboios?", "pt"], ["Waar is het station?", "nl"], ["Gdzie jest dworzec?", "pl"], ["Привіт, як справи?", "uk"], ["Привет, как дела?", "ru"], ["Він читає книжку.", "uk"], ["Он читает книгу.", "ru"], ["Tá sé fuar inniu agus tá báisteach ann.", "ga"], ["我爱你", "zh"], ["안녕하세요", "ko"], ["नमस्ते", "hi"], ["Was ist das?", "de", "en-US"], ["¿Dónde está la estación?", "es", "en-US"], ["Dove sei andato ieri sera?", "it", "en-US"], ["Waar is het station?", "nl", "en-US"], ["Gdzie jest dworzec?", "pl", "en-US"], ["Wo ist der Bahnhof?", "de", "en-US"], ["¿Qué hora es?", "es", "fr-FR"], ["Auf Wiedersehen!", "de", "fr-FR"], ["Danke schön", "de", "en-US"], ["Muchas gracias", "es", "en-US"], ["Grazie mille", "it", "fr-FR"], ["Come here!", "en", "en-US"], ["Tag me in it", "en", "en-US"], ["Ben is here", "en", "en-US"], ["I have a gut feeling", "en", "en-US"], ["No way", "en", "en-US"], ["Yes, sir", "en", "en-US"], ["The station", "en", "en-US"], ["Dear Sir", "en", "en-US"], ["Il est là", "fr", "fr-FR"], ["Je suis ici", "fr", "fr-FR"], ["La gare", "fr", "fr-FR"], ["Mon nom est Paul", "fr", "fr-FR"], ["Comment ça va ?", "fr", "fr-FR"], ["Mille mercis", "fr", "fr-FR"], ["Oui, monsieur", "fr", "fr-FR"], ["Où est la gare ?", "fr", "fr-FR"], ["Sei", "en", "en-US"], ["Jak", "en", "en-US"]]
c.js("state.bookLangManual = ''; state.bookLangMeta = ''; state.ctxSentence = ''; state.ctxPanelLang = null; 1")
bad = json.loads(c.js("JSON.stringify(%s.map(([text, want, page]) => { state.sourceLang = page || null; const got = langForText(text).slice(0, 2); return got === want ? null : [text, want, got, page || '']; }).filter(Boolean))" % json.dumps(FRAGMENTS, ensure_ascii=False)))
assert not bad, bad
print('PASS', len(FRAGMENTS), 'fragment-language cases (homographs, quotes, short foreign quotes, no false alarms)', flush=True)

# ---- 18. a PDF finds its own language from its text (owner, 2026-12-20): before, a PDF on «Автоматично» was always English,
# so the short sentences of a Polish textbook («Dzień dobry!», «Kot») were read with the English voice. ----
from pdf_audit_fixtures import pdf_document
PL_LINES = ["Lekcja 3. Rodzina", "Mam na imie Anna i jestem z Polski.", "To jest moj dom, a to jest moj ogrod.",
            "Czy to jest kot? Tak, to jest kot.", "Ona ma brata i siostre. On jest w domu, ale ja nie.", "Co to jest? To jest stol."]
EN_LINES = ["Unit 3. Family", "Read the dialogue and answer the questions.", "Then listen and repeat the new words with your partner.",
            "What is this? This is a table.", "She has a brother and a sister. He is at home, but I am not."]
def lines_pdf(lines, pages=3):
    return base64.b64encode(pdf_document([{'lines': [(t, 40, 740 - 30 * i, 14) for i, t in enumerate(lines)]} for _ in range(pages)])).decode()
def open_pdf(data, name, stamp):
    c.js("window.__pdfOk = 0; openBookFile(new File([Uint8Array.from(atob(%s), ch => ch.charCodeAt(0))], %s, {type: 'application/pdf', lastModified: %d})).then(() => { window.__pdfOk = 1; }); 1" % (json.dumps(data), json.dumps(name), stamp))
    c.wait("window.__pdfOk === 1 && state.format === 'pdf' && !!state.pdfDoc", timeout=30)
c.js("localStorage.clear(); state.ctxSentence = ''; 1")
open_pdf(lines_pdf(PL_LINES), 'polski.pdf', 31)
c.wait("state.bookLangAuto === 'pl'", timeout=20)
check('18 a Polish PDF on «Автоматично» is Polish: the book language, the select label and short sentences',
      "pageLang() === 'pl-PL' && document.getElementById('book-lang-select').options[0].textContent.includes('Polski') && ['Dzień dobry!', 'Gdzie jest dworzec?', 'Kot', 'Ćwiczenie 2. Uzupełnij zdania.'].every(t => buildLanguageSegments(t, pageLang().slice(0, 2)).map(x => x.lang).join() === 'pl') || [pageLang(), state.bookLangAuto].join()")
check('18b ... while a clearly English sentence in it is still English', "buildLanguageSegments('Read the dialogue and answer the questions.', pageLang().slice(0, 2)).map(x => x.lang).join() === 'en'")
c.js("const s3 = document.getElementById('book-lang-select'); s3.value = 'de'; s3.dispatchEvent(new Event('change')); 1")
check('18c a language picked by hand still wins in a PDF, and «Автоматично» returns to the found one', "(() => { const hand = pageLang(); const s = document.getElementById('book-lang-select'); s.value = ''; s.dispatchEvent(new Event('change')); return hand === 'de-DE' && pageLang() === 'pl-PL'; })() || pageLang()")
open_pdf(lines_pdf(EN_LINES), 'english.pdf', 32)
c.wait("!!state.pdfDoc && state.bookLangAuto === 'en'", timeout=20)
check('19 the next PDF (English) starts fresh and is English', "pageLang() === 'en-US' && state.bookLangManual === ''")
check('20 the sample rule: Polish letters, Cyrillic explanations, other languages, too little text',
      "bookLangFromSample('Dzień dobry! Gdzie jest dworzec? Ćwiczenie 2. Uzupełnij zdania. Mój brat ma dwadzieścia lat, a moja siostra jest młodsza. Kot. Pies. '.repeat(2) + 'Прочитайте текст і дайте відповіді на запитання. '.repeat(6)) === 'pl' && bookLangFromSample('Прочитайте текст і дайте відповіді на запитання. '.repeat(10)) === '' && bookLangFromSample('Le père de Marie travaille à Paris depuis dix ans. Je pense que tu as raison. '.repeat(5)) === 'fr' && bookLangFromSample('Kot') === ''")

# ---- 21. read-aloud of a PDF: a space between lines and items (owner, 2026-12-20: Polish «некоректно читає»). Range text over a
# PDF text layer has no separator between items, so the voice got «À laprochaine !», «etallemand», «bientôt !Salut !» and spoke
# each glued pair as one unknown word. A word hyphenated at a line end is spoken whole.
SPACE_LINES = ["Mam na imie Anna i", "jestem z Polski. To jest", "moj dom. Czy to jest kot?", "Tak! Dzien dobry, to jest po-", "czatek lekcji."]
c.js("writeStored('reader_local_speech', '0'); localStorage.clear(); state.ctxSentence = ''; 1")
open_pdf(base64.b64encode(pdf_document([{'lines': [(t, 40, 740 - 30 * i, 14) for i, t in enumerate(SPACE_LINES)]} for _ in range(3)])).decode(), 'spaces.pdf', 33)
c.wait("document.querySelectorAll('.pdf-text-layer span').length > 4", timeout=20)
spoken = json.loads(c.js("""(() => { const layer = document.querySelector('.pdf-text-layer'); const r = document.createRange(); r.selectNodeContents(layer);
  return JSON.stringify(buildSentenceRanges(r).map(x => x.text)); })()"""))
joined = ' | '.join(spoken)
for glued in ('ijestem', 'Jestmoj', 'jestmoj', 'po-czatek', 'po- czatek', 'Tomoj'):
    assert glued not in joined, (glued, joined)
assert 'i jestem z Polski.' in joined and 'To jest moj dom.' in joined and 'po' + 'czatek lekcji.' in joined, joined
print('PASS 21 PDF read-aloud: a space between lines, a line-end hyphen joins the word:', joined, flush=True)
check('21b the highlight Range of a PDF sentence covers its own text (no separator leaks into the DOM)',
      "(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.pdf-text-layer')); const s = buildSentenceRanges(r); return s.length >= 3 && s.every(x => x.range.toString().replace(/\\s+/g, '').replace(/-/g, '') === x.text.replace(/\\s+/g, '')) || JSON.stringify(s.map(x => [x.text, x.range.toString()])); })()")
# ---- 22. a short Polish phrase while the book is English, French or not known yet: Polish (it went to the English voice).
check('22 short Polish phrases in an en/fr/unknown book read with the Polish voice; English/French unchanged',
      "['en', 'fr', ''].every(b => ['Dzień dobry!', 'Dziękuję bardzo.', 'Mam na imię Ola.', 'Ćwiczenie 3.'].every(t => buildLanguageSegments(t, b).map(x => x.lang).join() === 'pl'))"
      " && buildLanguageSegments('Read the text.', 'en').map(x => x.lang).join() === 'en' && buildLanguageSegments('Je ne sais pas.', 'fr').map(x => x.lang).join() === 'fr'"
      " && buildLanguageSegments('Ich heiße Anna.', 'de').map(x => x.lang).join() === 'de'")
# ---- 23. the owner's server voice for Polish and the other reading languages: only when the server's /health lists them.
check('23 Polish goes to the server only when its /health lists Polish (the owner); otherwise the device voice',
      "(() => { writeStored('reader_local_speech', '1'); localSpeechHealth = { at: Date.now(), ok: true }; localSpeechServerLangs = new Set(['en', 'fr', 'uk']); const visitor = localSpeechReady('pl');"
      " localSpeechServerLangs = new Set(['en', 'fr', 'pl', 'de']); const owner = localSpeechReady('pl') && localSpeechReady('de') && !localSpeechReady('ar'); writeStored('reader_local_speech', '0'); return !visitor && owner; })()")
print('ALL PASS')
