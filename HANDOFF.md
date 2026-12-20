# AI Ebook Reader — Handoff

> Short on purpose: who works on what **now**, and what waits for the owner. Notes about finished work belong in the
> commit message and the PR, not here. History: `docs/archive/HANDOFF-history-2026-11-14.md` (and the older
> `docs/archive/HANDOFF-history-2026-10-23.md`).

## Claims
Read before your first edit; add your row; remove it after your merge ([how](docs/agents/coordination.md)).

| Agent | Branch | Files / area | State | Since |
| --- | --- | --- | --- | --- |
| Claude Code, cloud session «Автоперевірка сайтів для проксі» | `claude/proxy-site-check` | new `functions/_proxy_check.js`, new `functions/api/proxy-check.js`, `functions/p/[[path]].js` (owner's sites, refused page → direct), `functions/api/voice-pass.js` + `functions/_owner.js` (sites cookie), `js/saved-links.js` (check, route), `tests/reading_proxy_test.mjs`, `tests/owner_gate_test.mjs`, `tests/saved_links_browser.py` 6f5b–c | PR open, merge on the owner's go | 2026-12-20 |
| Claude Code, cloud session «Автоперевірка сайтів для проксі» (default links) | `claude/default-learning-links` (on top of #648) | `functions/p/[[path]].js` + `js/saved-links.js` (`PROXY_HOSTS` / `READING_PROXY_HOSTS`, `DEFAULT_LINKS`), `tests/reading_proxy_test.mjs`, `tests/saved_links_browser.py` 6f6–9 | PR open, merge after #648 on the owner's go | 2026-12-20 |
| Claude Code, cloud session «Автоперевірка сайтів для проксі» (how-to button) | `claude/translate-howto` (on top of #650) | `js/saved-links.js` (🌐 button, `translateHowDialog`), `js/i18n-ar.js`, CSS in `index.html`, `tests/saved_links_browser.py` 6f9–6f11, 10 | PR open, merge on the owner's go | 2026-12-20 |
| Claude Code, cloud session «Прибрати сайти BAnQ з проксі» | `claude/banq-direct` | `functions/p/[[path]].js` (`PROXY_HOSTS`), `js/saved-links.js` (`READING_PROXY_HOSTS`, `DEFAULT_LINKS`), `tests/reading_proxy_test.mjs`, `tests/saved_links_browser.py` 3, 6f–9 | PR open, merge on the owner's go | 2026-12-20 |
| Claude Code, cloud session «Голос Microsoft на сторінках через проксі» | `claude/proxy-voice-pass` | new `functions/api/voice-pass.js`, `functions/_owner.js` (voice cookie), `functions/api/speech/[[path]].js` (owner check), `proxy-assets/translate.js` (engine azure), `js/saved-links.js` + `js/pdf-qr.js` (link address), `tests/owner_gate_test.mjs`, `tests/saved_links_browser.py` 6f5 | PR open, merge on the owner's go | 2026-12-20 |
| Claude Code, cloud session «Правильна мова озвучення в польському підручнику» | `claude/pdf-book-lang` | `js/lang-detect.js` (`bookLangFromSample`, `setAutoBookLang`, `pageLang`), `js/pdf-render.js` (`detectPdfBookLang`), `js/main.js` (reset), `tests/book_languages_browser.py` 18–20 | PR open, merge on the owner's go | 2026-12-20 |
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
