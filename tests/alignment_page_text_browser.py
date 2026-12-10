# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""A tapped word of a sentence translation lights up its words on the page, also when the picked text is not a copy
of the page's text (owner, 2026-12-10, a scanned French textbook): a PDF selection joins its pieces with spaces while the
page has none between two lines or two OCR words, and the same sentence can stand twice on one page.
AI is mocked; DOM, layout and the touch tap are real."""
import json, os
from browser_cdp import CDP
c = CDP(); c.call('Page.enable'); c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=1000, height=1180, deviceScaleFactor=2, mobile=True)
c.call('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
c.call('Page.navigate', url=os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html'))
c.wait("document.readyState==='complete' && !document.body.inert")
def pause(seconds): c.js(f'new Promise(resolve=>setTimeout(resolve,{seconds * 1000}))')
pause(1)
def check(name, s):
    r = c.js(s); assert r is True, (name, r); print('PASS', name, flush=True)
c.js("Object.defineProperty(navigator,'onLine',{get:()=>true,configurable:true});state.translateMode=true;state.format='txt';"
     "els.pages.classList.add('no-anim');els.pages.style.transform='none';document.body.classList.add('immersive-mode');"
     "aiAvailable=()=>true;speakText=()=>{};speakInLang=()=>{};machineTranslate=async()=>({plain:'Fallback',html:'Fallback',extras:''});"
     "callAI=async()=>JSON.stringify(__fixture)")

# A target word, tapped, must light the page words that the link names (and the spaces between them), and nothing else.
FLASH_OVER = """((word, expect) => {
  clearAlignmentFlash();
  const btn=[...els.ttTranslation.querySelectorAll('[data-alignment]')].find(b=>b.textContent===word);
  if(!btn) return 'no button '+word;
  btn.click();
  const marks=[...alignmentFlash.children].map(m=>m.getBoundingClientRect());
  if(!marks.length) return 'no flash for '+word;
  const want=[...document.querySelectorAll('[data-w]')].filter(e=>expect.includes(e.dataset.w)).map(e=>e.getBoundingClientRect());
  const over=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
  const ok=want.length===expect.length && want.every(w=>marks.some(m=>over(m,w))) && marks.every(m=>{const row=want.filter(w=>w.top<m.bottom-1&&m.top<w.bottom-1);return row.length&&m.left>=Math.min(...row.map(w=>w.left))-1&&m.right<=Math.max(...row.map(w=>w.right))+1;});
  return ok || JSON.stringify({word,marks,want});
})"""

def run(name, html, pick_js, source, translation, links):
    fixture = dict(translation=translation, alignment=[dict(source=a, target=b, confidence='high') for a, b, _ in links])
    c.js(f"""{{clearSelectionHighlight();state.translationCache={{}};window.__fixture={json.dumps(fixture)};
      els.pages.innerHTML={json.dumps(html)};els.pages.firstElementChild.style.marginTop='420px';
      const r=document.createRange();{pick_js};
      const src={json.dumps(source)};r.toString=()=>src;state.ctxSentence=src;
      state.lastSelectedRange=r;selectRangeAndTranslate(r,150,450)}}""")
    pause(.4)
    check(name + ': every link is installed', f"activeAlignment?.links.length==={len(links)} && els.ttTranslation.querySelectorAll('[data-alignment]').length==={len(links)}")
    for _, target, words in links:
        check(f'{name}: «{target}» lights up {words}', f"{FLASH_OVER}({json.dumps(target)},{json.dumps(words)})")

W = lambda w, tag='span': f'<{tag} data-w="{w}">{w}</{tag}>'

# 1. A sentence over two lines of a PDF-like text layer: no space between «ne» and «feuilletez» on the page.
run('two lines',
    '<p style="font-size:28px;line-height:1.6">' + W('Ne') + ' ' + W('lisez') + ' surtout pas, ne<br>' + W('feuilletez') + ' même pas ' + W('un') + ' ' + W('magazine') + '.</p>',
    "const p=els.pages.firstElementChild;r.setStart(p.firstChild,0);r.setEnd(p.lastChild,1)",
    'Ne lisez surtout pas, ne feuilletez même pas un magazine.',
    'Не читайте, навіть не гортайте журналу.',
    [(['Ne', 'lisez'], 'читайте', ['Ne', 'lisez']), (['feuilletez'], 'гортайте', ['feuilletez']), (['un magazine'], 'журналу', ['un', 'magazine'])])

# 2. OCR words, each its own box with no space node between them (spaces come only from the selection's join).
words = ['Ouvrez', 'les', 'fenêtres', 'pour', 'respirer']
run('OCR word boxes',
    '<p style="font-size:28px">' + ''.join(f'<span data-w="{w}" style="display:inline-block;margin-right:14px">{w}</span>' for w in words) + '</p>',
    "const p=els.pages.firstElementChild;r.setStart(p.firstChild.firstChild,0);r.setEnd(p.lastChild.firstChild,8)",
    'Ouvrez les fenêtres pour respirer',
    'Відчиніть вікна, щоб дихати',
    [(['Ouvrez'], 'Відчиніть', ['Ouvrez']), (['les fenêtres'], 'вікна', ['les', 'fenêtres']), (['respirer'], 'дихати', ['respirer'])])

# 3. The same sentence twice on the page: the copy the reader picked lights up, not the first one.
run('repeated sentence',
    '<div style="font-size:28px"><p>Fiche-conseil : bien dormir.</p><p>' + W('Fiche-conseil') + ' : bien ' + W('dormir') + '.</p></div>',
    "const p=els.pages.firstElementChild.lastElementChild;r.selectNodeContents(p)",
    'Fiche-conseil : bien dormir.',
    'Порада: добре спати.',
    [(['Fiche-conseil'], 'Порада', ['Fiche-conseil']), (['dormir'], 'спати', ['dormir'])])

# 4. A real finger tap on a translation word in the popup lights its source word.
pos = c.js("(()=>{const b=[...els.ttTranslation.querySelectorAll('[data-alignment]')].find(b=>b.textContent==='спати');const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()")
c.js('clearAlignmentFlash()')
c.touch_tap(pos['x'], pos['y']); pause(.25)
check('finger tap on a translation word lights its source', "alignmentFlash.children.length>0 && !!els.ttTranslation.querySelector('.alignment-active') && els.tooltip.style.display==='flex'")

# 5. The page is redrawn under the open popup (zoom, a new text layer): the words are found again.
c.js("{const p=els.pages.firstElementChild.lastElementChild;p.innerHTML=p.innerHTML}")
check('after a redraw the source is found again', f"{FLASH_OVER}('спати',['dormir'])")
print('ALL PASS')
