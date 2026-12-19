# AI Ebook Reader — Handoff

> Short on purpose: who works on what **now**, and what waits for the owner. Notes about finished work belong in the
> commit message and the PR, not here. History: `docs/archive/HANDOFF-history-2026-11-14.md` (and the older
> `docs/archive/HANDOFF-history-2026-10-23.md`).

## Claims
Read before your first edit; add your row; remove it after your merge ([how](docs/agents/coordination.md)).

| Agent | Branch | Files / area | State | Since |
| --- | --- | --- | --- | --- |
| Claude Code, cloud session «PR #631: GPT-5.6 Luna для сторінок» (word taps on a translated page) | `claude/page-word-taps` | `js/page-translate.js` (pageTranslationFor, ptWordPair, tap log), `js/dictation.js` (pageTaps in the report), `tests/page_translate_browser.py` 3c-3d, 7p-7x | PR open, merge on the owner's go | 2026-12-19 |
| Claude Code, cloud session «PR #631: GPT-5.6 Luna для сторінок» (Terra for Ask AI, grammar, rules) | `claude/terra-grammar` | `js/ai-client.js` (aiProviderForTask, callOpenAI study model), `functions/api/ai.js` (allow-list), `functions/_meter.js` (Terra price), routing tests | PR open, merge on the owner's go | 2026-12-19 |
| Claude Code, cloud session «PR #631: GPT-5.6 Luna для сторінок» (page selections) | `claude/page-selection-fallback` | `js/page-translate.js` (ptTargetSpan, ptSentencePart, ptSelection), `tests/page_translate_browser.py` 7j–7o | PR open, merge on the owner's go | 2026-12-19 |
| Claude Code, cloud session (tablet storage full) | `claude/ink-out-of-localstorage` | `js/pdf-ink.js` (no localStorage fallback, startup move of old `ink_` keys), `inkNotSaved` in `js/core-i18n.js`/`i18n-es.js`/`i18n-ar.js`, `tests/pdf_ink_storage_browser.py` 8–9 | PR open, merge on the owner's go | 2026-12-19 |
| Claude Code, cloud session «План комерційного запуску» (usage meter) | `claude/usage-meter` | new `functions/_meter.js`, new `functions/api/meter.js`, `functions/api/ai.js` (metering for visitors), `js/ai-client.js` (task header, limit message, balance line), `js/page-translate.js` (page header), new `tests/usage_meter_test.mjs` + `tests/d1_fake.mjs` (run from `tests/shared_ai_proxy_test.mjs`) | PR open, merge on the owner's go | 2026-12-18 |
| Claude Code, cloud session «Мої слова» (butterfly size) | `claude/butterfly-plus-20` | `js/butterfly.js` (size), `tests/butterfly_browser.py` C8 | PR open, merge on the owner's go | 2026-12-12 |
| Claude Code, cloud session «Порівняння функцій конкурентів» | `ccr-a7aab2dd-fip6w9` | untangling module cycles: `core-i18n.js`, `pwa-lifecycle.js`, `ui-tooltip.js`, label refreshers in `tts`/`navigation`/`dictation`/`learning-stats`/`lang-detect`/`grammar-lookup`/`book-audio` | PR open | 2026-11-14 |
| Claude Code on the owner's computer (setup session) | `claude-code-setup` | `.claude/settings.json` (deny rules, syntax hook), `.claude/hooks/`, `.claude/skills/ship/` | PR open, waits for the owner's review | 2026-11-16 |
| Claude Code, cloud session «Ігри: зміна основи дієслів» | `claude/verb-stem-games` | new `js/game-verbs.js` (two games in «Ігри»), CSS + script tag in `index.html`, `sw.js`, new `tests/games_verbs_browser.py` | PR open, merge on the owner's go | 2026-12-14 |
| Claude Code, cloud session (contents / page links) | `ccr-72524a32-r9kl7y` | `js/formats.js` (internal links and FB2 sections in Word/FB2/HTML/RTF), `js/pdf-continuous.js` (contents jump position), new tests `book_contents_links_browser.py`, `pdf_contents_jump_browser.py` | PR not opened; commits on the branch | 2026-12-04 |
| Claude Code, cloud session «Додати реалістичного метелика» | `claude/butterfly` | new `js/butterfly.js` + switch row/CSS in `index.html`, `tests/butterfly_browser.py`; butterfly off in ants/ladybug tests | PR open, merge on the owner's go | 2026-12-10 |
| Claude Code on the owner's computer | — | «Analects» OCR highlight offset (`js/pdf-render.js`); waits for the owner's PDF file | not started | 2026-10-31 |

New browser suites go into `tests/ci_browser_suites.txt` (one line), not into `ci.yml`.

## Waiting for the owner
- **On-device AI** (Gemma, PR #278): check on the Android tablet (WebGPU, 6–8 GB RAM); 📋 `deviceAi` shows GPU and speed.
- **Book narration on the tablet**: re-import the rebuilt narration files; if only the system voice plays, send the 📋 report (`bookSpeech` trace).
- **«Analects» highlight offset**: send the PDF to the agent on the computer.
- **Scanner with many photos** (PRs #362–#364): confirm on the phone; a failed photo now names the reason.

## Release
Production: `https://ai-ebook-reader.pages.dev` — check `main` CI is green before closing a task.
