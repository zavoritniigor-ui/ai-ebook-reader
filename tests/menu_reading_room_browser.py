# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""The «Reading room» menu and the start screen (owner, 2026-12-23): text on the menu's cards stays readable over the photo in every
theme, the games go two in a row, a newcomer sees what the app is for and can try it, a reader who is back continues the last book."""
import os
from browser_cdp import CDP

c = CDP()
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')


def start():
    c.call('Page.navigate', url=URL)
    c.wait("document.readyState==='complete'&&!document.body.inert&&typeof renderHomeStart==='function'", timeout=30)


def check(name, expression):
    value = c.js(expression)
    assert value is True, f'{name}: {value}'
    print('PASS', name, flush=True)


start()
c.js("(async()=>{localStorage.clear();for(const b of await listShelfBooks(null))await removeShelfBook(b.key);window.__clean=1;})();true")
c.wait('window.__clean===1', timeout=10)
start()

# --- a newcomer
c.wait("!document.getElementById('home-try').hidden", timeout=10)
check('an empty shelf: what the app is for and «try it», no book to continue',
      "!document.getElementById('home-lead').hidden&&document.getElementById('home-lead').textContent===t('homeLead')&&document.getElementById('home-continue').hidden")
check('the new texts exist in every menu language', "SUPPORTED_LANGUAGE_CODES.every(l=>['homeLead','homeTry','homeContinue'].every(k=>I18N[k][l]))")
check('the start screen keeps the interface font', "['.home-title','.home-cta span','#home-lead','#home-try span'].every(s=>!getComputedStyle(document.querySelector(s)).fontFamily.includes('Georgia'))")
c.js("window.__demo=0;openDemoTextbook=()=>{};document.getElementById('btn-demo-textbook').addEventListener('click',e=>{__demo++;e.stopImmediatePropagation();},true);document.getElementById('home-try').click();true")
check('«try it» starts the demo textbook', '__demo===1')

# --- the menu
c.js("openFullMenu();true")
c.wait("isFullMenuOpen()", timeout=5)
CONTRAST = r"""(()=>{
    const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const rgba=v=>{cv.clearRect(0,0,1,1);cv.fillStyle=v;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
    const over=(t,b)=>[0,1,2].map(i=>t[i]*t[3]+b[i]*(1-t[3]));
    const lum=c=>{const f=c.map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2];};
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    const bad=[];
    const room=rgba(getComputedStyle(document.getElementById('app-header')).getPropertyValue('--room'));
    for(const card of document.querySelectorAll('#menu-main .menu-tile, #menu-main .menu-section .menu-row:not(:disabled)')){
        if(!card.checkVisibility())continue;
        const face=rgba(getComputedStyle(card).backgroundColor);
        for(const px of [[0,0,0],[255,255,255]]){            // the darkest and the lightest the photo can be, under its thinnest veil (58%)
            const photo=over([...room.slice(0,3),.58],px),base=over(face,photo);
            for(const e of card.querySelectorAll('.mr-title,.mr-desc')){if(!e.checkVisibility())continue;const r=ratio(over(rgba(getComputedStyle(e).color),base),base);if(r<4.5)bad.push([e.textContent.slice(0,20),r.toFixed(2)]);}
        }
    }
    return bad.length===0||JSON.stringify(bad.slice(0,6));})()"""
for theme in ('light', 'sepia', 'dark'):
    c.js(f"(()=>{{const s=document.getElementById('menu-theme');s.value='{theme}';s.dispatchEvent(new Event('change',{{bubbles:true}}));}})();true")
    c.js('new Promise(r=>setTimeout(r,500))')
    check(f'text on the cards has a contrast of at least 4.5 over any part of the photo ({theme})', CONTRAST)
check('every visible row lies on a card, the reading statistics too', "[...document.querySelectorAll('#menu-main .menu-section .menu-row')].filter(e=>e.checkVisibility()).every(e=>!/, 0\\)|transparent/.test(getComputedStyle(e).backgroundColor))")
check('the menu scrolls without a scroll bar', "(()=>{const m=document.getElementById('app-header');return m.scrollHeight>m.clientHeight&&getComputedStyle(m).overflowY==='auto'&&getComputedStyle(m).scrollbarWidth==='none';})()")
check('no blur under the cards', "[...document.querySelectorAll('#menu-main .menu-tile,#menu-main .menu-row')].every(e=>getComputedStyle(e).backdropFilter==='none')")
check('«My words» across, the other games two in a row', """(()=>{const r=[...document.querySelectorAll('#menu-games .menu-row')].map(e=>e.getBoundingClientRect());
    return r.length>3&&r[0].width>300&&r[1].top===r[2].top&&r[1].right<r[2].left;})()""")
check('a game keeps its description for screen readers', "(()=>{const b=document.getElementById('btn-game-pairs');return document.getElementById(b.getAttribute('aria-describedby')).textContent.length>5;})()")
check('no label sticks out of its card', "[...document.querySelectorAll('#menu-main .menu-row,#menu-main .menu-tile')].filter(e=>e.checkVisibility()).every(e=>e.scrollWidth<=e.clientWidth+1)")
c.call('Emulation.setDeviceMetricsOverride', width=320, height=568, deviceScaleFactor=1, mobile=True)
check('one game in a row on the narrowest phones', "(()=>{const r=[...document.querySelectorAll('#menu-games .menu-row')].map(e=>e.getBoundingClientRect());return r[1].bottom<=r[2].top;})()")
c.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)

# --- back to a book
c.js("""(()=>{const s=document.getElementById('menu-theme');s.value='light';s.dispatchEvent(new Event('change',{bubbles:true}));closeFullMenu();
window.__f=new File([Array.from({length:400},(_,i)=>'Line '+i+' with ordinary words to read.').join('\\n')],'My novel.txt',{lastModified:7});openBookFile(__f);})();true""")
c.wait("!state.bookOpening&&state.format==='txt'&&state.totalPages>3", timeout=15)
c.js("(async()=>{renderTxtPage(Math.floor(state.totalPages/2));saveBookmark();await shelveBook(__f);window.__kept=1;})();true")
c.wait('window.__kept===1', timeout=10)
share = c.js("JSON.parse(localStorage.getItem(state.bookKey)).percent")
assert 30 <= share <= 80, share
check('the menu bar shows the same share', f"(syncMenuCurrentBook(),document.getElementById('menu-current-bar').style.width==='{share}%')")
start()
c.wait("!document.getElementById('home-continue').hidden", timeout=10)
check('the start screen offers the last book with the share read; the newcomer lines are gone', f"""(()=>{{const k=document.getElementById('home-continue');
    return k.querySelector('.hc-title').textContent==='My novel'&&k.querySelector('.hc-percent').textContent==='{share}%'&&k.querySelector('.hc-kicker').textContent===t('homeContinue')
        &&document.getElementById('home-lead').hidden&&document.getElementById('home-try').hidden;}})()""")
c.js("window.__at=JSON.parse(localStorage.getItem((Object.keys(localStorage).find(k=>k.includes('My novel'))))).currentIndex;document.getElementById('home-continue').click();true")
c.wait("!state.bookOpening&&state.format==='txt'", timeout=15)
check('one tap opens it where it was left', "state.currentIndex===__at&&__at>0")
c.js("(async()=>{await removeShelfBook(state.bookKey);localStorage.clear();window.__end=1;})();true")
c.wait('window.__end===1', timeout=10)
print('ALL READING ROOM CHECKS PASSED', flush=True)
