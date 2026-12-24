# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The menu, variant C (owner, 2026-12-03: «модернізувати бічну панель … загорнути в менше підменю»; «постійними відкритими
та на виду має бути функція сканера»).

The drawer is navigation: four tiles on top (open, scanner, my books, library), the book being read, a short list; settings
live on a sub-page of the same drawer; the page's look (text size, theme) is the «Aa» sheet opened from the ✦
wheel. The new defaults: study mode and the local voice start on (the local voice only once its server answers); full screen is
gone (owner, 2026-12-16).
No network.
"""
import os, time
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP(); c.sock.settimeout(60)
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
READY = "document.readyState==='complete' && !document.body.inert && typeof openBookFile==='function'"


def check(name, expression, timeout=0):
    end = time.time() + timeout
    while True:
        result = c.js(expression)
        if result is True or time.time() >= end: break
        time.sleep(0.2)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


def boot(setup=''):
    c.call('Page.navigate', url=URL); c.wait(READY, timeout=30)
    c.js("localStorage.clear(); localStorage.setItem('reader_onboarding_done','1'); " + setup + " 1")
    c.call('Page.reload'); c.wait(READY, timeout=30); time.sleep(0.4)


VISIBLE = "(id => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; })"

boot()
c.js("openFullMenu(); 1"); time.sleep(0.4)
check('1 four tiles on top, in order: open, scanner, my books, library; all visible at once',
      "JSON.stringify([...document.querySelectorAll('#menu-main .menu-tiles .menu-tile')].map(e => e.id)) === JSON.stringify(['menu-open-file','btn-scanner','btn-my-books','btn-free-library'])"
      " && [...document.querySelectorAll('.menu-tile')].every(e => { const r = e.getBoundingClientRect(); return r.width > 120 && r.bottom <= innerHeight && r.top >= 0; })")
check('2 the scanner tile is on screen without scrolling the menu', "document.getElementById('app-header').scrollTop === 0 && " + VISIBLE + "('btn-scanner')")
check('3 the main view is short: contents, statistics, demo, share, settings; no switches, selects or tools in it',
      "['toggle-toc-desktop','reading-stats-button','btn-demo-textbook','btn-share-app','btn-menu-settings'].every(" + VISIBLE + ")"
      " && !['btn-tts','btn-translate-mode','btn-ink','btn-region','btn-print-page','btn-rules','ui-lang','theme-select','zoom-in'].some(" + VISIBLE + ")"
      " && document.querySelectorAll('#menu-main [role=switch]:not(#menu-actions *), #menu-main select').length === 0")
check('4 no book open: no «Зараз читаєте» card', "document.getElementById('menu-current-book').hidden")
c.js("document.getElementById('btn-menu-settings').click(); 1"); time.sleep(0.3)
check('5 «Налаштування» opens its sub-page: languages, AI, voice, text, update, developer',
      "document.getElementById('menu-main').hidden && ['ui-lang','target-lang','btn-ai-key','btn-local-speech','btn-alt-voices','btn-update-app','btn-developer'].every(id => document.getElementById('menu-settings').contains(document.getElementById(id)))"
      " && " + VISIBLE + "('menu-settings-back')")
c.js("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); 1"); time.sleep(0.2)
check('6 Escape on the sub-page steps back to the main view; the menu stays open', "isFullMenuOpen() && !document.getElementById('menu-main').hidden && document.getElementById('menu-settings').hidden")
c.js("document.getElementById('btn-menu-settings').click(); closeFullMenu(); 1"); time.sleep(0.4)
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('7 the menu opens again on its main view', "!document.getElementById('menu-main').hidden && document.getElementById('menu-settings').hidden")
c.js("closeFullMenu(); 1"); time.sleep(0.3)

check('8 the ✦ wheel has «Вигляд» (the «Aa» sheet) in place of the theme item',
      "(() => { const labels = [...document.querySelectorAll('#quick-menu .qm-item .qm-label')].map(e => e.dataset.i18n); return labels.includes('mView') && !labels.includes('tTheme'); })()")
c.js("openViewSheet(); 1"); time.sleep(0.3)
check('9 the sheet shows text size, three themes and «like the device», and no full-screen switch (owner, 2026-12-16); the page above it stays visible (no backdrop)',
      "['zoom-in','zoom-out','view-sheet-done'].every(" + VISIBLE + ") && !document.getElementById('btn-fullscreen') && document.querySelectorAll('#view-sheet [data-theme-pick]').length === 4"
      " && document.getElementById('view-sheet').getBoundingClientRect().top > innerHeight * 0.3 && document.getElementById('menu-backdrop').hidden")
c.js("document.querySelector('#view-sheet [data-theme-pick=sepia]').click(); 1"); time.sleep(0.2)
check('10 a theme card sets the theme, remembers it and marks itself', "document.body.dataset.theme === 'sepia' && localStorage.getItem('reader_theme') === 'sepia' && document.querySelector('#view-sheet .vs-theme.on').dataset.themePick === 'sepia'")
c.js("document.getElementById('view-sheet-more').click(); 1"); time.sleep(0.4)
check('11 «Шрифт, інтервали, поля» leads to the text settings on the sub-page', "document.getElementById('view-sheet').hidden && isFullMenuOpen() && !document.getElementById('menu-settings').hidden && " + VISIBLE + "('text-font')")
c.js("closeFullMenu(); openViewSheet(); 1"); time.sleep(0.2)
c.js("document.getElementById('view-sheet-done').click(); 1")
check('12 «Готово» closes the sheet', "document.getElementById('view-sheet').hidden")

c.js("openBookFile(new File(['Le matin, Léa prend le train pour aller à la gare de Lyon. '.repeat(300)], 'Par ici test.txt', {type: 'text/plain'})); 1")
c.wait("state.format === 'txt' && state.totalPagesInChapter > 1", timeout=20)
c.js("goNext(); 1"); time.sleep(0.4)
c.js("openFullMenu(); 1"); time.sleep(0.3)
check('13 with a book open the card shows its title, where the reader is and a part-filled bar',
      "!document.getElementById('menu-current-book').hidden && document.getElementById('menu-current-title').textContent === 'Par ici test'"
      " && document.getElementById('menu-current-progress').textContent.length > 0 && (w => w > 0 && w < 100)(parseFloat(document.getElementById('menu-current-bar').style.width))")
c.js("document.getElementById('menu-current-book').click(); 1")
check('14 a tap on the card returns to the page', "!isFullMenuOpen()", timeout=2)

LANGS = "['uk','en','fr','ru','zh','ko','hi','ga','es','ar']"
check('15 every new text exists in every menu language',
      "['mNowReading','mSecApp','mSettingsDesc','mBackMenu','mSecLang','mSecVoice','mSecText','mViewTitle','mView','mDone','mViewMore','mViewMorePdf','mLocalOk','mLocalOff'].every(k => " + LANGS + ".every(l => I18N[k] && I18N[k][l]))")

# The real defaults: without the suites' stored old choices (tests/browser_cdp.py).
c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=c.old_defaults)
boot()
check('16 a new reader starts with study mode and the local voice on, and never in full screen (owner, 2026-12-16)',
      "state.translateMode === true && document.body.classList.contains('mode-translate-on') && !document.fullscreenElement && localSpeechEnabled() === true")
check('17 ... but the local voice takes a phrase only once its server has answered', "(localSpeechHealth = {at: Date.now(), ok: false}, localSpeechReady('fr') === false)")
# The old app wrote its study mode on every exit (pagehide), so the stored value is set at the new page's start, after that write.
def reload_with_stored(source):
    sid = c.call('Page.addScriptToEvaluateOnNewDocument', source=source)['identifier']
    c.call('Page.reload'); c.wait(READY, timeout=30); time.sleep(0.3)
    c.call('Page.removeScriptToEvaluateOnNewDocument', identifier=sid)


reload_with_stored("localStorage.removeItem('reader_defaults_v2'); localStorage.setItem('reader_translate_mode', '0');")
check('18 an old stored study-mode «0» (saved on every exit by the old app) is forgotten once: study mode starts on',
      "state.translateMode === true && localStorage.getItem('reader_defaults_v2') === '1'")
reload_with_stored("localStorage.setItem('reader_translate_mode', '0');")
check('19 after that, a «0» is the reader\'s own choice and is kept', "state.translateMode === false")
c.js("localStorage.clear(); 1")
print('ALL MENU VARIANT C CHECKS PASSED')
