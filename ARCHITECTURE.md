# AI Ebook Reader — Architecture

A map for finding the code behind a feature. It states the **current** shape only; the long history and every past
decision are in `docs/archive/ARCHITECTURE-detailed-2026-11-14.md` (the previous version of this file) and
`docs/archive/MIGRATION_STATUS.md`. Keep this file short: one line per module, no change logs — those belong in the
commit message and the PR.

## Shape

- **No build step.** `index.html` (markup + CSS) loads the vendor scripts and ~58 classic `<script src="js/…?v=hash">`
  files in a fixed order. Static hosting on Cloudflare Pages; a few Pages Functions in `functions/api/`.
- **Classic scripts, shared globals.** Every module declares top-level functions and `let`/`const` as globals; there
  are no ES modules (PDF.js is the only `type="module"` script). A top-level statement may only call names from files
  loaded *earlier*; calls inside functions and handlers may reach any module ("deferred references").
- **One state object.** `state` and `els` (cached elements) live in `core-state.js`; persistence is `localStorage`
  (`reader_*` keys, via `core.js` helpers) and IndexedDB for books, handwriting and audio.
- **Offline.** `sw.js` precaches the app shell under a content-derived cache name and serves navigations network-first.

## Load order (index.html)

Vendor: `jszip`, `mammoth`, `marked`, `pdf.mjs` (module) + `js/pdf-worker-setup.js`. Then, in this order:

`welcome` → `core` → `core-text-layout` → `core-languages` → `core-state` → `core-voices` → `core-i18n` →
`core-text` → `lang-detect` → `local-speech` → `tts` → `selection` → `selection-pdf-order` → `pdf-flow` → `selection-highlight` →
`selection-drag` → `cefr-lexicon-data` → `learning-stats` →
`reading-ribbon` → `book-marks` → `navigation` → `pdf-zoom-pan` → `ui-tooltip` → `translation` → `dictionaries` →
`sentence-structure` → `grammar-svo` → `grammar-analysis` → `grammar-conjugation` → `grammar-english` → `grammar-prompts` → `grammar-panel` → `grammar-lookup` →
`grammar-run` → `grammar-rules-data-fr/en` → `grammar-rules-details-fr/en` → `grammar-rules-local` → `grammar-rules` →
`ai-client` → `translation-ai` → `page-translate` → `practice-session` → `practice-worksheet` → `dictation` → `offline-catalog` → `offline-dict-catalog` →
`offline-translate` → `offline-dict` → `device-llm-catalog` → `device-llm` → `pdf-ink` → `text-ink` → `pdf-crop` → `pdf-qr` →
`pdf-outline` → `pdf-thumbnails` → `pdf-continuous` → `pdf-contrast` → `publication-files` → `pdf-render` → `pdf-ocr` → `pdf-ocr-save` →
`book-audio` → `book-speech` → `formats` → `comics` → `onboarding` → `library-queue` → `library` → `book-shelf` → `saved-links` →
`ocr-client` → `scanner` → `sync` → `quick-wheel` → `developer` → `ants` → `games` → `say-letters` → `game-say` → `game-sounds` → `game-syllables` → `game-spell` → `game-listen` → `game-verbs` → `my-words` → `main` → `demo-textbook` → `pwa-lifecycle` → `i18n-es`

`tests/migration_audit_browser.py` pins this list. Load-bearing positions:
- the one inline line after `lang-detect.js` (`if (ttsSynth) { ttsSynth.onvoiceschanged = loadVoices; loadVoices(); }`)
  must stay there: `loadVoices()` (core-voices) reaches `pageLang()` (lang-detect);
- `core*.js`, `selection*.js` and `grammar-svo.js` … `grammar-run.js` each load together, in the order above: each group
  was one file, cut into consecutive pieces (2026-11-14);
- `main.js` near the end: its startup calls into tts/navigation/dictation;
- `pwa-lifecycle.js` after `pdf-crop.js` (top-level reference to `cropDialog`); it lifts `document.body.inert` on `load`;
- `i18n-fill.js`, `i18n-ar.js`, `i18n-es.js` last: they cover every `I18N` key added by the other files.

A new module: add its `<script>` in `index.html`, its path to `sw.js` `APP_SHELL`, the test's pinned list, and a line below.

## Modules

**Foundation**
| File | Responsibility |
|---|---|
| `core.js` | safe localStorage, `safeHtml` (allow-list sanitizer for all book HTML), async task epochs, network helpers |
| `core-state.js` | `state`, `els`, contents sidebar toggling |
| `core-i18n.js` | `I18N`, `t()`, `applyI18n` (modules register their label refreshers with `onI18nApplied`), `showToast`, small menu/panel UI helpers |
| `core-languages.js` | `LANGUAGE_CONFIG`, grammar language config, tolerant JSON parsing of AI replies, language choice |
| `core-voices.js`, `core-text-layout.js`, `core-text.js` | voices and `loadVoices`; text look settings; `escapeHtml`, sentence boundaries |
| `reader-workspace.js` | geometry of the reading area between the side panels (`getReaderWorkspaceRect`), «workspace changed» signal for what is placed over the book |
| `lang-detect.js` | language of a text fragment (bilingual books, mixed sentences), `pageLang()`; features react to it through `onSourceLangSet` / `onBookLangChosen` |
| `main.js` | settings wiring and app bootstrap not owned by a feature module |
| `pwa-lifecycle.js` | background activity switch-off, overlay/back-button stack, update banner, toasts, install button |
| `i18n-es.js` | Spanish UI strings |
| `i18n-fill.js` | menu texts a module left without some menu language (Chinese, Korean, Hindi, Irish, …) |
| `boot-lang.js` | first script in `<head>`: menu language and `<html lang>` before anything else; hides untranslated labels until `core-i18n.js` / `main.js` translate them |
| `welcome.js`, `onboarding.js`, `developer.js`, `demo-textbook.js` | welcome video, first-use hints, «from the developer» dialog, guided demo tour |
| `ants.js` | easter egg: a few ants run over the page after the app was away ≥ 1 min, one bites a few letters or pictures, one steals a letter and carries it off while some of the others fight it for the letter (the damage stays until the page is redrawn); each visit plays one scene of `ants-acts.js` (bridge, football, word, comma, queen, panic, sleeper, march, seesaw, repair) or this classic one, never the same twice in a row; «🐜 Мурашки» switch, `window.__ants` test hook |
| `ladybug.js` | easter egg apart from the ants, own «🐞 Сонечко» switch (uses `window.ReaderAnts.kit`): after a break a seven-spot ladybug lands on the page, crawls, cleans its antennae, airs its wings, hops, nibbles a letter or a picture, flies off; tap = vibrate + run, flick = flies and lands again, hold = plays dead, a touch near it startles it, many taps = gone; `window.__ladybug` test hook |
| `butterfly.js` | easter egg apart from the ants and the ladybug, own «🦋 Метелик» switch (uses `window.ReaderAnts.kit`): after a break one of three butterflies flutters in and lands; wing beats in perspective seen from above, erratic flight, glides, banking, a flapping shadow; folds its wings up, basks, fans, turns, walks, tastes a letter with its proboscis; tap = flies off elsewhere, flick = flies that way, hold = climbs on the finger and rides along, a touch near scares it, many taps = gone; `window.__butterfly` test hook |
| `games.js` | «Ігри» menu section: game registry (`registerReaderGame`), one `#games-dialog`; «Пари» memory game (French or English mode, 8–12 pairs, words said aloud) from the reader's saved word translations, `window.__games` test hook |
| `game-say.js` | «Вимова» on the book page (owner only): 🎤 in the translation popup → small window (listen, record, my recording; Québec/France for French) → Azure pronunciation assessment via `functions/api/pronounce.js`; no text in the window: words coloured by score in the book (CSS Highlight API), weak words stepped one at a time (‹ word % ›, sounds, re-read), «read up to» when stopped early, live colours at pauses, long passages cut into parts; `window.__say` test hook |
| `say-letters.js` | «Вимова»: which letters of a word made each sound Azure scored (French: from the number of sounds; English: from their IPA names) |
| `game-sounds.js` | «Звуки й букви» game (French only), level 1 of «Шлях до письма»: 10 stages of sounds and the letters that write them (ou · u, o · au · eau, é · è · ê, …, eu · œu); a stage opens with its letter groups and an example word each, then a round of 10: the word is said (`speakInLang`) and shown with a gap, the reader taps the letters; 8 of 10 right the first time opens the next stage (`reader_game_sounds`); later rounds mix in 3 earlier words; built-in words with uk/en meanings, no network; `window.__sounds` test hook |
| `game-syllables.js` | «Склади слово» game (French only), level 2 of «Шлях до письма»: a word is said and shown as empty slots, the reader taps its syllables in order among 2–3 sound-alike look-alikes (bateau → «to», «tau»); 4 stages (two syllables, two with letter groups, three, long words), round of 8, 6 right the first time opens the next stage (`reader_game_syllables`); reuses the stage list look and `gl…` texts of `game-sounds.js`; built-in words, no network; `window.__syll` test hook |
| `game-spell.js` | «Як пишеться» game (FR/EN): hear a word (`speakInLang`), pick its spelling among sound-alike look-alikes or type it (accents = half a mistake); words from the reader's looked-up words (`readerGameWords` when present) + tricky starters; per-word boxes repeat mistakes; `window.__spell` test hook |
| `game-listen.js` | «Повторення в навушниках» game: the reader's words (translation, then the word twice) voiced once via `/api/speech` (translation: Microsoft's voice, owner only) into ONE Opus/WebM file (WAV fallback) in Cache Storage `reader-listen-review`; `<audio>` + Media Session so it plays with the screen off; `window.__listen` test hook |
| `game-verbs.js` | «Вибери правильну форму» and «Розклади дієслова» games (French -er verbs whose stem changes before a mute e: -eler → ll, -eter → tt, e/é + consonant → è, -oyer/-uyer → oi/ui; exceptions geler, acheter…; nous/vous keep the stem): pick the right spelling for a pronoun + infinitive (4 stages, round of 8, 6 right opens the next, `reader_game_verb_forms`) or sort a verb into its rule (round of 10, best in `reader_game_verb_sort`); «Відкрити правило» opens the French Présent rule; built-in verbs, no network; `window.__verbs` test hook |
| `my-words.js` | «Мої слова»: every word tapped alone on the book page (hook in `translation.js`) with its sentence, book and date in IndexedDB `reader-words`; first row of the «Ігри» section with a due-today badge; review cards with Leitner boxes (1/3/7/14/30/60 days), daily goal and streak; each word's level (6 steps) and counts, «Вже знаю» and mastered words never repeated (review, practice, games via `window.readerGameMasteredWords`); 🔊 on each word; «Тренування» (cards, pick the translation, hear and write, and on the book sentence: «Пропущене слово» with four words to choose, «Збери речення» from shuffled tiles, «Диктант» (the last level: closed until 5 words being learned reach level 4; the sentence said, written, each word marked; case, punctuation and apostrophe kind ignored, accents-only slips count as right with a note), a long sentence cut to 9 words around the word, and «Сходинки», where each word gets the game of its level: pick the translation, then «Пропущене слово», «Збери речення», hear and write, «Диктант», a game that does not fit the word giving way to the one below) open whatever is due; games put due words first (`window.readerGameDueWords`); `window.__myWords` test hook |
| `storage-usage.js` | «Пам'ять на пристрої» (Settings → App): site usage by part (books, audio, translated pages per book with «Видалити», notes, on-device AI, offline translation, app copy, cache, other), «Очистити кеш» (never books/notes/progress/app shell), delete AI model / offline packs, remove duplicate audio copies of one book; `window.__storage` test hook |

**Reading and selection**
| File | Responsibility |
|---|---|
| `navigation.js` | pagination of text books (CSS columns), page turns, progress |
| `selection.js` | caret and paragraph under a point, `invalidateSelection` |
| `selection-pdf-order.js` | PDF text in visual order (columns, rotation, word joining), `resolveCanonicalPdfSelection`, `sentenceRangeAt` |
| `pdf-flow.js` | a PDF page's paragraphs from its content-stream order checked by geometry and fonts: the tapped sentence and a drag inside one column |
| `selection-highlight.js` | highlight of the selected fragment, PDF selection anchors, `selectWordAtPoint`, `selectRangeAndTranslate` |
| `selection-drag.js` | drag selection by words (finger, stylus, mouse), `handleReadingClick` |
| `ui-tooltip.js` | translation popup and footer submenu, «tap elsewhere» dismissal |
| `reading-ribbon.js`, `book-marks.js` | reading-place ribbon; highlights and notes in text books |
| `learning-stats.js`, `cefr-lexicon-data.js` | page understanding statistics; CEFR word levels (generated) |
| `quick-wheel.js` | the ✦ quick wheel (14 actions) |

**Formats and PDF**
| File | Responsibility |
|---|---|
| `formats.js` | loaders: EPUB (TOC, notes, book CSS subset), DOCX (Mammoth), FB2, TXT, MD, HTML, RTF; `runArchiveGuard` worker check of ZIPs |
| `comics.js` | CBZ |
| `pdf-render.js` | `initPdf`, rendering, text layer |
| `pdf-continuous.js`, `pdf-thumbnails.js`, `pdf-outline.js` | continuous scroll, thumbnails, outline/page labels/links |
| `pdf-zoom-pan.js` | zoom, pinch, pan |
| `pdf-contrast.js` | automatic contrast for faded scans |
| `pdf-ocr.js` | text for scanned PDF pages without a text layer: on-device OCR of the open page ±2 (scanner's engine), kept in IndexedDB `reader-pdf-ocr` (100 MB, oldest books dropped first) |
| `pdf-ocr-save.js` | «Зберегти PDF з текстом»: recognises every page of a scan and saves a copy of the original PDF with an invisible text layer (pdf-lib, original objects unchanged). A background job of the app (IndexedDB `reader-pdf-save`: its own copy of the original, the log, the next page): another book or section does not stop it, a chip at the bottom shows it, it logs start / end / app hidden and back / restart, and resumes by itself on the next start |
| `pdf-ink.js`, `text-ink.js` | handwriting over PDF pages / text books (IndexedDB) |
| `pdf-crop.js` | region selection → AI vision, web search of the crop (owner: one tap to Google Lens via `functions/api/crop-image.js`), text selection in text books |
| `pdf-qr.js` | QR codes on rendered PDF pages: highlighted, one tap opens the link (or searches the text) |
| `publication-files.js` | bounded download/storage of large publications |

**Language, AI and speech**
| File | Responsibility |
|---|---|
| `translation.js` | word/fragment translation, alignment, popup content |
| `dictionaries.js` | Wiktionary/Wikipedia lookups |
| `offline-translate.js`, `offline-dict.js` (+ generated `*-catalog.js`) | translation without internet (Mozilla models), French→Ukrainian dictionary |
| `device-llm.js` (+ `device-llm-catalog.js`) | on-device AI model |
| `ai-client.js` | provider routing (gpt-oss-120b for the owner straight from Crusoe, else via OpenRouter, else Groq first; OpenAI last backup), streaming, quotas, request log |
| `translation-ai.js` | the two translation paths (machine / AI with word alignment), request chunks, cleanup of model output |
| `page-translate.js` | on request («Перекласти сторінку» above the page, `#pt-button`): a PDF page translated as a whole (every word in its sentence), so a tap answers at once; strong models only, since the translation is kept: the owner's pick (Gemini 4 Hydrogen by default) then GPT-5.4, everyone else GPT-5.4; never Crusoe; pages made by gpt-5.4 or Gemini are saved gzipped in IndexedDB `reader-page-translations` (by the PDF's fingerprint, page, language; each book within its own file size) and come back with no request |
| `owner-translation.js` | the owner's «Мій переклад» in «Від розробника» (shown only after the server confirms the owner): order of Crusoe / Gemini (Flash-Lite) / OpenAI for taps, GPT-5.4 or 5.2 for taps, the strong model for whole pages (Gemini 4 Hydrogen by default, or GPT-5.4; never Crusoe or Flash-Lite); the site's `GEMINI_API_KEY` is owner-only in `functions/api/ai.js`; everyone else keeps OpenAI |
| `grammar-svo.js` | Ask AI / Language level tasks, `startAiTask`, `flattenRange` |
| `grammar-analysis.js`, `grammar-prompts.js` | Grammar analysis (prompt, `normalizeGrammarAnalysis`, verb endings); Ask AI and level prompts |
| `grammar-conjugation.js` (+ `dict/fr-verbs.json`, `tools/build_fr_verbs.py`) | French conjugation tables and adjective grids without AI: a tapped verb or adjective, every verb and adjective of a selection, the tense buttons; the AI only explains |
| `grammar-english.js` (+ `dict/en-verbs.json`, `tools/build_en_verbs.py`) | The same for English: verb groups (tense, aspect, person), adjectives (degree), the tense buttons, without AI; the AI only explains |
| `grammar-panel.js`, `grammar-lookup.js`, `grammar-run.js` | Grammar panel rendering and `focusGrammarItem`; «your own word» lookup; `runGrammarAnalysis`, Practice button |
| `sentence-structure.js` | sentence parts coloured in the text |
| `grammar-rules.js` (+ `grammar-rules-data-*`, `grammar-rules-details-*`) | Rules panel: catalog and rules found on the page |
| `grammar-rules-local.js` | Rules panel: simple search without AI (regex literals per topic) when the AI limit is used up or there is no AI; generated by `tools/build_grammar_rules_local.py` |
| `practice-session.js`, `practice-worksheet.js` | Practice: generated readings and the workspace |
| `tts.js`, `local-speech.js` | read aloud (browser voices; local Kokoro server for en/fr) |
| `dictation.js` | microphone input for Ask AI, sound/mic diagnostics |
| `book-audio.js`, `book-speech.js` | a book's own audio tracks; offline-generated narration |

**Library and devices**
| File | Responsibility |
|---|---|
| `library.js` | free library: Gutenberg (local `library-catalog.json`), Wikisource→EPUB, Internet Archive, Library of Congress, newspapers & magazines, BNR, Standard Ebooks; author/years search |
| `library-queue.js` | one download at a time, retries |
| `book-shelf.js` | «My books»: opened books kept in IndexedDB, start-screen drum |
| `saved-links.js` | «Мої книги → Посилання»: saved QR codes and exercise pages, open / back to the book page (directly; for the owner through the reading proxy when the site lets it in); for the owner only, ~70 learning sites in groups (French/English: lessons, podcasts and audio, reading, dictionaries; libraries) with who makes each; ❤ favourites and «visited» marks (synced); `?addlink=` from the proxy's «🔗+» opens the form filled in |
| `ocr-client.js` | same-origin OCR jobs: serial original uploads, bounded PDF/JSON download, cancellation and job cleanup |
| `scanner.js` | document scanner: editable full-photo frame, filters and layouts; on-device OCR (PP-OCRv6, kept on the device; Tesseract as fallback; no Ukrainian) or opt-in server PDF with light previews |
| `scan-ocr-worker.mjs` | module Worker started by scanner.js: PP-OCRv6 tiny in ONNX Runtime Web (det → DB boxes → line crops → CTC with word boxes), no OpenCV; versioned by tools/version_app_shell.py |
| `sync.js` | sync between devices by code |

## Server (`functions/api/`, Cloudflare Pages Functions)

| File | Does |
|---|---|
| `ai.js` | shared-key AI proxy (Groq/OpenAI), passes streams through; the owner's devices skip its limits |
| `meter.js` + `../_meter.js` | usage meter for the shared AI key (only when the D1 database `DB` is bound): device number cookie, free allowance for visitors (5 taps a day, 3 pages once, 10 other requests a day, money caps per device and for all visitors), each reply priced from the provider's own token usage; the owner is recorded, never limited; `GET /api/meter` → what this device has left, or the owner's spend |
| `owner.js` + `../_owner.js` | the owner's hidden sign-in (5 taps on the logo in «Від розробника», password = secret `OWNER_KEY` → HttpOnly cookie) |
| `library.js` | proxy to fixed library hosts only (Gutenberg, Wikisource, Internet Archive, BNR, SE); ids/paths validated; same-origin requests only |
| `offline-model.js`, `device-llm.js` | model file downloads from allow-listed sources, size/SHA-256 checked |
| `speech/[[path]].js` | proxy to the owner's local speech server (tunnel and token in Cloudflare secrets); Microsoft (Azure) voices only for the owner, everyone else gets Kokoro/Piper or the browser voice |
| `pronounce.js` | «Вимова»: the recording → Azure pronunciation assessment (`AZURE_SPEECH_KEY`), word timings; owner only (also live `partial=1` checks); everyone else gets 403 `owner_only` (the trial was removed 2026-12-08) |
| `ocr/[[path]].js` | fixed-route proxy to the owner's GPU OCR server (`OCR_TUNNEL_URL`, `OCR_TOKEN` in Cloudflare secrets) |
| `sync.js` | device sync storage (KV; the server sees only the encrypted blob) |
| `proxy-check.js` + `../_proxy_check.js` | does a site let the reading proxy in? one honest GET, verdict only (ok / refused / bot check), kept per site six hours; detection only, nothing tried to get past a site's protection |
| `../share-target.js` | «Share → AI Reader» before the service worker controls the page |
| `../p/[[path]].js` + `proxy-assets/translate.js` | reading proxy `/p/<host>/…` for listed sites (RFI exercises and their H5P, the French and English learning sites among the default links), and any public site for the owner's browser (sites cookie from `voice-pass.js`; there ads are dropped and links to any site stay in the proxy), with the selection-translation panel and «🔗+ add to my links» injected; a page the site refuses (bot check, 403, 429) goes to the site directly; BAnQ (`*.banq.qc.ca`, its sign-in resources and since 2026-12-20 its public site) is never proxied (its bot checks ban the proxy), it opens directly; only on `web.ai-ebook-reader.uk` and branch previews, never on the app's origins |
| `../../extensions/mauril/` (built by `tools/build_mauril_extension.py`) | browser extension (Chrome, Firefox) that puts the same `translate.js` panel on app.mauril.ca and BAnQ (any other site by its button), with tappable video subtitles; translations and the dictionary go through its background |

## Security model

- CSP in `_headers`: `script-src 'self'` (+ `wasm-unsafe-eval`), no inline scripts or handlers (CI checks `index.html`).
- All book HTML goes through `safeHtml` (tags, attributes and a short list of style properties; ids/links rewritten to
  `book-…`). Do not widen it without a test.
- Every place that puts HTML into the page (36 `innerHTML`/`insertAdjacentHTML` sites, reviewed 2026-11-14) takes either
  constant markup, `escapeHtml`'d text, or `safeHtml` output; parsing of untrusted markup happens only in inert
  `<template>`/`DOMParser` documents. `tests/hostile_book_browser.py` opens a hostile book in EPUB/FB2/HTML/MD/TXT/RTF
  and fails if anything runs, survives, leaves the app or trips the CSP (it fails when `safeHtml` is disabled).
- `vendor/` is copied in by hand; `vendor/package-lock.json` declares its npm libraries so the Security Gate's Trivy and
  OSV check them for known vulnerabilities (`tests/vendor_lock_browser.py` keeps it in step with the files). Regexes
  that read outside data are timed on worst cases by `tests/regex_timing_browser.py`.
- ZIP-based formats pass `archive-guard.worker.js` (size, ratio, paths) before JSZip/Mammoth.
- Functions never act as open proxies: they build upstream URLs themselves from validated parameters.
- Maintenance tools fetch only through `tools/safe_http.py` (HTTPS only, no `file://`; local checks via `http.client`);
  caches are JSON, never pickle. The Security Gate (`.github/workflows/security-gate.yml`: gitleaks, Semgrep pinned,
  Trivy, OSV) must be green on every PR; fix a finding in the code rather than silencing it.

## Versioning

After changing any `js/*.js`, `index.html` or app-shell file run `python3 tools/version_app_shell.py`; it rewrites the
`?v=` hashes in `index.html` and `sw.js` and the cache name. `tests/app_shell_versions.py` checks them. On a merge
conflict in those hashes take either side and re-run the tool.

## Tests

- Browser suites: `tests/*_browser.py` (Chrome over CDP, `tests/browser_cdp.py`); listed in `tests/ci_browser_suites.txt`
  and run by CI in 6 parallel shards (`tests/ci_run_browser.sh`). Each suite's docstring says what it covers.
- Unit tests: `tests/*_test.mjs` (Pages Functions with mocked upstreams), `tests/*.py` without `_browser`.
- `tools/module_graph.mjs` (run by `tests/module_graph_browser.py`) fails on a top-level name declared twice, a
  top-level use of a later-loading file, or the foundation (`core*.js`) using any feature name — features build on the
  foundation, never the reverse; or two files that start to use each other (the pairs that still do are in
  `tools/module_graph_cycles.txt`, a list that only shrinks); `node tools/module_graph.mjs --report` prints sizes and dependencies.
- Find the suite for a feature: `grep -l "<function or element id>" tests/*_browser.py`.
- How to test and deliver: `docs/agents/testing_and_versioning.md`, `docs/agents/delivery_lifecycle.md`.

## Other docs

`AGENTS.md` (rules for agents) · `HANDOFF.md` (who works on what now) · `FORMAT_SUPPORT.md` · `QUICK_WHEEL.md` ·
`docs/agents/` (coordination, debugging, book-audio and narration rules) · `docs/archive/` (history, not needed for work).
