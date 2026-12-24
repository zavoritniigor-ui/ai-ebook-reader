# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Second part of the 2026-12-23 look-over: paragraphs start with an indent, the theme follows the device until chosen, a tapped
word brings the set expression it belongs to, a PDF on a computer opens at a comfortable size and zooms in steps."""
import json, os
from browser_cdp import CDP

c = CDP()
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=820, height=1100, deviceScaleFactor=1, mobile=False)
URL = os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html')


def device(scheme):
    c.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-color-scheme', 'value': scheme}])


def start():
    c.call('Page.navigate', url=URL)
    c.wait("document.readyState==='complete'&&!document.body.inert&&typeof applyThemeChoice==='function'", timeout=30)


def check(name, expression):
    value = c.js(expression)
    assert value is True, f'{name}: {value}'
    print('PASS', name, flush=True)


THEME = "document.body.getAttribute('data-theme')"
device('dark'); start()
c.js("window.addEventListener('pagehide',e=>e.stopImmediatePropagation(),true);localStorage.clear();themeChoice='auto';true")
start()
check('nothing chosen on a dark device: the app is dark', f"{THEME}==='dark'&&document.getElementById('menu-theme').value==='auto'")
device('light')
c.wait(f"{THEME}==='light'", timeout=5)
check('it follows the device while open', f"{THEME}==='light'")
c.js("persistCriticalState();true")
check('leaving the app does not freeze «like the device» into a colour', "localStorage.getItem('reader_theme')==='auto'")
c.js("(()=>{const s=document.getElementById('menu-theme');s.value='sepia';s.dispatchEvent(new Event('change',{bubbles:true}));})();true")
device('dark')
c.js('new Promise(r=>setTimeout(r,200))')
check("the reader's own choice stands", f"{THEME}==='sepia'&&localStorage.getItem('reader_theme')==='sepia'&&document.getElementById('theme-select').value==='sepia'")
c.js("document.querySelector('[data-theme-pick=auto]').click();true")
check('«like the device» in the «Aa» sheet', f"{THEME}==='dark'&&document.querySelector('[data-theme-pick=auto]').classList.contains('on')&&localStorage.getItem('reader_theme')==='auto'")
device('light')
check('the new labels exist in every menu language', "SUPPORTED_LANGUAGE_CODES.every(l=>I18N.themeAuto[l])")

# --- paragraphs
HTML = '<html lang="fr"><body><h1>Un</h1><p id="a">Marie travaille ici.</p><p id="b">Elle est contente.</p><p id="d" style="text-align:center">***</p><ul><li><p>x</p><p id="e">y</p></li></ul></body></html>'
c.js(f"openBookFile(new File([{json.dumps(HTML)}],'p.html',{{type:'text/html'}}));true")
c.wait("!state.bookOpening&&state.format==='txt'&&/contente/.test(els.pages.textContent)", timeout=15)
check('the second paragraph is indented; the first, a centred one and a list are not', """(()=>{const p=[...els.pages.querySelectorAll('p')],i=s=>parseFloat(getComputedStyle(p.find(e=>e.textContent.trim()===s)).textIndent);
    const r=[i('Marie travaille ici.'),i('Elle est contente.'),i('***'),i('y')];return r[0]===0&&r[1]>15&&r[2]===0&&r[3]===0||JSON.stringify(r);})()""")

# --- a set expression
check('the expression is kept when it stands in the sentence with the word', """(()=>{const s='C’est une salle de classe.',p=wordPhrase(['salle de classe','класна кімната'],'salle',s,'uk');return !!p&&p.text==='salle de classe'&&p.tr==='класна кімната';})()""")
check('an invented one, one without the word, a single word and a whole sentence are dropped', """[['salle à manger','їдальня'],['de classe','класу'],['salle','зала'],['une deux trois quatre cinq six salle','x'],null,'x',['salle de classe',null]].every(p=>wordPhrase(p,'salle','C’est une salle de classe.','uk')===null)""")
check('a word after an apostrophe', "wordPhrase([\"tout d'abord\",'насамперед'],'abord',\"Tout d’abord, elle rit.\",'uk')?.tr==='насамперед'")
c.js("""(()=>{state.uiLang='uk';state.targetLang='uk';state.translateMode=true;aiAvailable=()=>true;aiEffectiveKey=()=>'k';translationProviders=()=>['openai'];ensureSharedAiProviders=()=>null;speakText=()=>{};speakInLang=()=>{};translateLocally=async()=>null;
window.__prompt='';callAI=async p=>{__prompt=p;return JSON.stringify({direct:'кімната',context:null,phrase:['salle de classe','класна кімната']});};
machineTranslate=async()=>({plain:'',html:'',extras:''});appendDictionaries=()=>{};})();true""")
c.js("openBookFile(new File(['<html lang=\"fr\"><body><p>C’est une salle de classe.</p></body></html>'],'s.html',{type:'text/html'}));true")
c.wait("!state.bookOpening&&/salle/.test(els.pages.textContent)", timeout=15)
pos = c.js("(()=>{const n=document.createTreeWalker(els.pages.querySelector('p'),4).nextNode(),i=n.data.indexOf('salle'),r=document.createRange();r.setStart(n,i);r.setEnd(n,i+5);const b=r.getClientRects()[0];return {x:b.left+b.width/2,y:b.top+b.height/2};})()")
for kind in ('mousePressed', 'mouseReleased'):
    c.call('Input.dispatchMouseEvent', type=kind, x=pos['x'], y=pos['y'], button='left', clickCount=1)
c.wait("!!document.querySelector('#tt-translation .tt-phrase')", timeout=10)
check('the popup shows the word and its expression', "document.querySelector('#tt-translation .tt-phrase').textContent==='salle de classe — класна кімната'")
check('only the word itself is read aloud', "mainTranslationText()==='кімната'")
c.wait("typeof mwWords!=='undefined'&&[...mwWords.values()].some(r=>r.norm==='salle')", timeout=10)
check('«My words» keeps the expression', "[...mwWords.values()].find(r=>r.norm==='salle').phrase.tr==='класна кімната'")
c.js("document.getElementById('btn-game-words').click();true")
c.wait("!!document.querySelector('#games-dialog .mw-phrase')", timeout=10)
check('…and shows it in the list', "document.querySelector('#games-dialog .mw-phrase').textContent==='salle de classe — класна кімната'")
c.js("(async()=>{const id=[...mwWords.values()].find(r=>r.norm==='salle').id;document.querySelector(`.mw-row[data-id=\"${id}\"] .mw-del`)?.click();document.getElementById('games-dialog').close();})();true")

# --- a PDF on a computer: a comfortable page, zoom in small steps from what is on the screen, a thin scroll bar
c.call('Emulation.setDeviceMetricsOverride', width=1567, height=784, deviceScaleFactor=1, mobile=False)
c.js("""pdfOnComputer=()=>true;(async()=>{const b=await (await fetch('tests/fixtures/pdf/flow-layout.pdf')).blob();localStorage.removeItem('reader_pdf_fit_choice');await openBookFile(new File([b],'desk.pdf',{type:'application/pdf'}));window.__pdf=1;})();true""")
c.wait("window.__pdf===1&&state.format==='pdf'&&pdfPageWrappers[1]?.offsetWidth>0", timeout=30)
c.js('new Promise(r=>setTimeout(r,900))')
W = "pdfPageWrappers[pdfActivePage].getBoundingClientRect().width"
check('the page opens at a comfortable width, not as a miniature', f"(w=>w>innerWidth*.65&&w<innerWidth*.75||w)({W})")
check('the scroll bar is thin', "els.container.offsetWidth-els.container.clientWidth<=8")
before = c.js(W)
c.js("document.getElementById('zp-in').click();true"); c.js('new Promise(r=>setTimeout(r,900))')
check('one step larger is a quarter, without a jump', f"(w=>Math.abs(w/{before}-1.25)<.02||w/{before})({W})")
check('the pill shows the share of the width', f"Math.abs(parseInt(document.getElementById('zp-value').textContent)-{W}/pdfContainerAvailWidth()*100)<=1||document.getElementById('zp-value').textContent")
c.js("document.getElementById('zp-out').click();document.getElementById('zp-out').click();true"); c.js('new Promise(r=>setTimeout(r,900))')
check('and smaller again', f"(w=>w<{before}*.83&&w>{before}*.77||w/{before})({W})")
c.js("document.getElementById('zp-value').click();true"); c.js('new Promise(r=>setTimeout(r,900))')
check('the number returns to «Automatic»', f"state.pdfFit==='auto'&&Math.abs({W}-{before})<3")
c.js("pdfOnComputer=()=>false;relayoutContinuousPdfAtScale();true"); c.js('new Promise(r=>setTimeout(r,500))')
check('a tablet lying keeps the whole page', "pdfPageWrappers[pdfActivePage].offsetHeight<=els.container.clientHeight+1")

c.js("window.addEventListener('pagehide',e=>e.stopImmediatePropagation(),true);localStorage.clear();themeChoice='light';true")
c.call('Emulation.setEmulatedMedia', features=[])
print('ALL READING MINUSES CHECKS PASSED', flush=True)
