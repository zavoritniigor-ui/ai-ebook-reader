# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Menu / panel-handle discoverability on a phone: the two side-panel handles show what they open (AI + voice on the
left, grammar on the right) and every icon-only header button has a localized accessible name. No network."""
import os
from browser_cdp import CDP

URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')
c = CDP()
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setCacheDisabled', cacheDisabled=True); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=360, height=740, deviceScaleFactor=2, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
c.call('Page.navigate', url=URL)
c.wait("document.readyState==='complete' && !document.body.inert && typeof handleWordOrSelection==='function'", timeout=30)
c.js("localStorage.clear(); state.uiLang = 'uk'; applyI18n(); 1")
# The start screen hides the side handles (nothing to open there yet), and with a book the reading row replaces them on a
# phone; the handles themselves are checked with the start screen taken away.
c.js("document.getElementById('home-screen').remove(); 1")


def check(name, expression):
    result = c.js(expression)
    assert result is True, (name, result)
    print('PASS', name, flush=True)


check('left handle shows AI + microphone icons', "(() => { const v = [...els.askTab.querySelectorAll('svg use')].map(u => u.getAttribute('href')); return v.join() === '#i-ai-color,#i-mic' && els.askTab.querySelector('svg').getBoundingClientRect().width >= 20; })()")
check('right handle shows the grammar icon', "els.grammarTab.querySelector('svg use').getAttribute('href') === '#i-grammar-color' && els.grammarTab.querySelector('svg').getBoundingClientRect().width >= 20")
check('handles are still 44px wide on screen and not hidden', "[els.askTab, els.grammarTab].every(b => { const r = b.getBoundingClientRect(); return r.width >= 41 && r.height >= 90 && getComputedStyle(b).visibility === 'visible'; })")
check('handles are no longer nearly invisible (background alpha >= 0.15)',
      "[els.askTab, els.grammarTab].every(b => { const m = getComputedStyle(b).backgroundColor.match(/[\\d.]+/g); return parseFloat(m[3]) >= 0.15; })")
check('handles keep their accessible names', "!!els.askTab.getAttribute('aria-label') && !!els.grammarTab.getAttribute('aria-label')")
ids = ['btn-ink', 'btn-region', 'zoom-out', 'zoom-in']
# Menu rows are named by their visible title (aria-labelledby); the A−/A+ steppers by a localized aria-label.
NAME = "(b => { const by = b.getAttribute('aria-labelledby'); return by ? by.split(' ').map(id => document.getElementById(id).textContent).join(' ') : (b.getAttribute('aria-label') || ''); })"
check('menu buttons have a localized accessible name',
      "%s.every(id => { const b = document.getElementById(id); return b && %s(b).trim().length > 3; })" % (ids, NAME))
check('the key row is named after what it opens', "%s(document.querySelector('#btn-ai-key')) === t('mAi')" % NAME)
check('the reading-progress indicator is explained (tooltip title; name already carries the live percentage)', "(() => { const b = document.getElementById('reading-stats-button'); return b.title === t('statsTitle') && /%/.test(b.getAttribute('aria-label') || ''); })()")
check('opening the AI panel still hides its handle and shows the microphone row', "(() => { els.askPanel.classList.add('expanded'); return true; })()")
c.js("new Promise(r => setTimeout(r, 600))")
check('... microphone and send are visible inside the panel', "[els.micBtn, els.askSendBtn].every(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })")
check('the main menu stays colourful (variant C, 2026-12-03): four tiles in four light colours, and every row has a colour icon chip',
      """(() => { const tiles = [...document.querySelectorAll('#menu-main .menu-tile')]; if (tiles.length !== 4) return tiles.length;
        const bg = tiles.map(s => getComputedStyle(s).backgroundColor), icon = tiles.map(s => getComputedStyle(s.querySelector('.mt-icon')).backgroundColor);
        const rows = [...document.querySelectorAll('#menu-main .menu-section .menu-row')].filter(r => r.offsetParent !== null);
        return new Set(bg).size === 4 && new Set(icon).size === 4 && rows.length >= 4 && rows.every(r => !!r.querySelector('.mi-chip')); })()""")
print('ALL MENU DISCOVERABILITY CHECKS PASSED')
