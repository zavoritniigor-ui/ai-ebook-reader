# AI Ebook Reader — Handoff

> Short on purpose: who works on what **now**, and what waits for the owner. Notes about finished work belong in the
> commit message and the PR, not here. History: `docs/archive/HANDOFF-history-2026-11-14.md` (and the older
> `docs/archive/HANDOFF-history-2026-10-23.md`).

## Claims
Read before your first edit; add your row; remove it after your merge ([how](docs/agents/coordination.md)).

| Agent | Branch | Files / area | State | Since |
| --- | --- | --- | --- | --- |
| Claude Code, cloud session «Порівняння функцій конкурентів» | `ccr-a7aab2dd-fip6w9` | untangling module cycles: `core-i18n.js`, `pwa-lifecycle.js`, `ui-tooltip.js`, label refreshers in `tts`/`navigation`/`dictation`/`learning-stats`/`lang-detect`/`grammar-lookup`/`book-audio` | PR open | 2026-11-14 |
| Claude Code on the owner's computer (setup session) | `claude-code-setup` | `.claude/settings.json` (deny rules, syntax hook), `.claude/hooks/`, `.claude/skills/ship/` | PR open, waits for the owner's review | 2026-11-16 |
| Claude Code, cloud session «Сканер: новий дизайн» | `ccr-e903e6c0-26uudv` | scanner design «big page, buttons below»: `js/scanner.js`, `#scanner` styles in `index.html`, scanner strings in `js/i18n-es.js`, `js/i18n-ar.js`, `tests/scanner_browser.py` | PR open | 2026-11-29 |
| Claude Code, cloud session «Тести функції сканера» | `ccr-590a83a4-3fbuco` | scanner OCR through the new window: `tests/scanner_ocr_browser.py`, OCR time limits in `js/scanner.js` (recognition section only) | working | 2026-11-30 |
| Claude Code on the owner's computer | — | «Analects» OCR highlight offset (`js/pdf-render.js`); waits for the owner's PDF file | not started | 2026-10-31 |

New browser suites go into `tests/ci_browser_suites.txt` (one line), not into `ci.yml`.

## Waiting for the owner
- **On-device AI** (Gemma, PR #278): check on the Android tablet (WebGPU, 6–8 GB RAM); 📋 `deviceAi` shows GPU and speed.
- **Book narration on the tablet**: re-import the rebuilt narration files; if only the system voice plays, send the 📋 report (`bookSpeech` trace).
- **«Analects» highlight offset**: send the PDF to the agent on the computer.
- **Scanner with many photos** (PRs #362–#364): confirm on the phone; a failed photo now names the reason.

## Release
Production: `https://ai-ebook-reader.pages.dev` — check `main` CI is green before closing a task.
