# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Six defects found by looking over the app as a new reader (2026-12-23): the book font setting, dark buttons in a light window,
the tour card over the Grammar panel, the book's own title, the text of the AI keys window, long labels on a narrow phone."""
import os
from browser_cdp import CDP

c = CDP()
c.call('Page.enable'); c.call('Runtime.enable'); c.call('Network.enable')
c.call('Network.setBypassServiceWorker', bypass=True)


def check(name, expression):
    value = c.js(expression)
    assert value is True, f'{name}: {value}'
    print('PASS', name, flush=True)


def size(w, h, mobile=False):
    c.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=mobile)


size(390, 844, True)
c.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-color-scheme', 'value': 'dark'}])
c.call('Page.navigate', url=os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html'))
c.wait("document.readyState==='complete'&&!document.body.inert&&typeof openDemoTextbook==='function'", timeout=30)
c.js("aiAvailable=()=>false;aiCanAnswer=()=>false;translateLocally=async()=>null;machineTranslate=async()=>({plain:'x',html:'x',extras:''});"
     "appendDictionaries=()=>{};speakText=()=>{};speakInLang=()=>{};true")

# 1. dark device, light app: the secondary buttons follow the app's theme
check('a dark device does not blacken buttons in the light theme',
      "(()=>{document.documentElement.removeAttribute('data-theme');const p=document.createElement('i');p.style.background='var(--surface-2)';document.body.append(p);"
      "const b=getComputedStyle(document.getElementById('demo-tour-exit')).backgroundColor,w=getComputedStyle(p).backgroundColor;p.remove();return b===w||b+' '+w;})()")

# 2. + 4. an EPUB: the chosen font reaches the paragraphs, a book's own font wins, the title is the book's
c.js(r"""(async()=>{const z=new JSZip();z.file('mimetype','application/epub+zip');
z.file('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="o/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
z.file('o/c.opf','<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Le café &amp; le\n fleuve</dc:title><dc:language>fr</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>');
z.file('o/a.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>'+'<p>Marie travaille dans un <em>petit</em> café. <code>code</code></p>'.repeat(80)+'</body></html>');
window.__epub=new File([await z.generateAsync({type:'blob'})],'kniga_123.epub',{lastModified:5});await openBookFile(__epub);})();true""")
c.wait("!state.bookOpening&&state.format==='epub'&&document.getElementById('book-title-bar').textContent!=='kniga_123'", timeout=20)
check('the title over the page is the book\'s own', "document.getElementById('book-title-bar').textContent==='Le café & le fleuve'||document.getElementById('book-title-bar').textContent")
c.js("(async()=>{window.__ok=await shelveBook(__epub);window.__rec=(await listShelfBooks('book')).find(b=>b.name==='kniga_123.epub');})();true")
c.wait('!!window.__rec', timeout=10)
check('the shelf card has the same title and the file name still finds the book', "__rec.title==='Le café & le fleuve'&&state.bookFileName==='kniga_123.epub'")
for value in ('serif', 'book', 'sans'):
    c.js(f"(()=>{{const s=document.getElementById('text-font');s.value='{value}';s.dispatchEvent(new Event('change',{{bubbles:true}}));}})();true")
    check(f'font «{value}» reaches paragraphs and words inside them',
          "(()=>{const f=e=>getComputedStyle(e).fontFamily,q=s=>els.pages.querySelector(s);return f(q('p'))===f(els.pages)&&f(q('em'))===f(els.pages)&&f(q('code'))!==f(els.pages)||f(q('p'));})()")
c.js("(()=>{const s=document.getElementById('text-font');s.value='serif';s.dispatchEvent(new Event('change',{bubbles:true}));})();true")
check('the serif choice is a serif font', "getComputedStyle(els.pages.querySelector('p')).fontFamily.includes('Georgia')")
check('the interface keeps its own font', "!getComputedStyle(document.getElementById('menu-heading')).fontFamily.includes('Georgia')")

# 6. the narrowest phone: the whole page counter; long rules wrap inside their buttons
size(320, 568, True)
c.wait("document.getElementById('pdf-page-preview').getBoundingClientRect().height>0", timeout=10)
c.js('new Promise(r=>setTimeout(r,500))')
check('the page counter is not cut and stays off its neighbours', """(()=>{const o=document.getElementById('pdf-page-preview'),r=document.createRange();r.selectNodeContents(o);const t=r.getBoundingClientRect(),
    box=id=>document.getElementById(id).getBoundingClientRect(),l=box('qm-launcher'),n=box('page-arrow-next');
    return getComputedStyle(o).overflow==='visible'&&t.left>=l.right-1&&t.right<=n.left+12||JSON.stringify([t.left,t.right,l.right,n.left]);})()""")
c.js("document.getElementById('btn-game-verbSort').click();true")
c.wait("document.querySelectorAll('.gv-rule-opt').length===5", timeout=10)
check('every rule fits its button', "[...document.querySelectorAll('.gv-rule-opt')].every(b=>{const r=document.createRange();r.selectNodeContents(b);const t=r.getBoundingClientRect(),q=b.getBoundingClientRect();return t.left>=q.left&&t.right<=q.right&&t.top>=q.top&&t.bottom<=q.bottom;})")
c.js("document.getElementById('games-dialog').close();true")

# 5. the AI keys window no longer says «providers never switch» under a switch that switches them
check('the keys note is about the active AI, in every menu language',
      "SUPPORTED_LANGUAGE_CODES.every(l=>I18N.keyNote[l]&&/Groq/.test(I18N.keyNote[l]))||SUPPORTED_LANGUAGE_CODES.map(l=>l+':'+I18N.keyNote[l]).join('|')")

# 3. the tour card leaves the Grammar and Ask panels free on a wide screen
size(1440, 900)
c.js('openDemoTextbook();true')
c.wait('!demoTour.busy&&!demoTour.root.hidden', timeout=35)
for step in (1, 2, 3, 4):
    c.js('demoTour.next.click();true')
    c.wait(f'demoTour.step==={step}&&!demoTour.busy', timeout=35)
    if step >= 3:
        c.js('new Promise(r=>setTimeout(r,900))')
        panel = 'grammarPanel' if step == 3 else 'askPanel'
        check(f'the tour card does not lie over {panel}', "(()=>{const a=demoTour.root.querySelector('.demo-tour-box').getBoundingClientRect(),b=els." + panel + ".getBoundingClientRect();"
              "return a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top||JSON.stringify([a,b]);})()")
c.js('demoTour.exit.click();true')
c.call('Emulation.setEmulatedMedia', features=[])
print('ALL UI REVIEW FIX CHECKS PASSED', flush=True)
