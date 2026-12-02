"""Opt-in OCR job transport and scanner UI, with a bounded same-origin server double.

Real GPU/model and PDF geometry are independently tested by server/ocr. This suite
proves the browser uploads original bytes, never regenerates the returned PDF,
uses light previews, cancels/releases jobs, and does not silently upload locally.
"""
import os
from browser_cdp import CDP

c = CDP()
c.call('Page.enable')
c.call('Runtime.enable')
c.call('Network.setBypassServiceWorker', bypass=True)
c.call('Emulation.setDeviceMetricsOverride', width=412, height=915, deviceScaleFactor=2, mobile=True)
c.call('Page.navigate', url=os.environ.get('READER_TEST_URL', 'http://127.0.0.1:8765/index.html'))
c.wait("document.readyState==='complete' && !document.body.inert && typeof OcrClient==='object'", timeout=30)


def check(name, js):
    result = c.js(js)
    assert result is True, (name, result)
    print('PASS ' + name, flush=True)


c.js("""(async()=>{
 localStorage.clear(); openScanner();
 window.__realFetch=fetch;
 window.__pdf=await (await fetch('/tests/fixtures/pdf/reportlab-multilingual-illustrated.pdf')).blob();
 const cv=document.createElement('canvas');cv.width=3200;cv.height=2400;
 const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,3200,2400);
 ctx.font='96px sans-serif';ctx.fillStyle='black';ctx.fillText('L’école française — déjà Noël.',100,300);
 window.__original=new File([await scanBlob(cv,'image/jpeg',.96)],'original.jpg',{type:'image/jpeg'});cv.width=0;
 window.__calls=[];window.__mode='ok';window.__saved=null;
 window.fetch=async(url,init={})=>{
   if(!String(url).startsWith('/api/ocr/'))return __realFetch(url,init);
   __calls.push({url:String(url),method:init.method||'GET',body:init.body,headers:init.headers});
   if(__mode==='offline')throw new TypeError('network unavailable');
   if(String(url).endsWith('/health'))return window.__health==='ready'?Response.json({status:'ready',model_loaded:true}):new Response('',{status:502});
   if((init.method||'GET')==='DELETE'){
     if(__mode==='cleanup')return new Promise(resolve=>{window.__finishCleanup=()=>resolve(new Response(null,{status:204}));});
     return new Response(null,{status:204});
   }
   if(String(url).endsWith('/jobs'))return Response.json({id:'a'.repeat(32)},{status:201});
   if(String(url).includes('/pages/')){
     if(__mode==='wait')return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}));
     if(__mode==='busy')return Response.json({error:'busy'},{status:429});
     return Response.json({index:0,width:3200,height:2400,word_count:5});
   }
   if(String(url).endsWith('/pdf'))return new Response(__pdf,{headers:{'Content-Type':'application/pdf'}});
   if(String(url).endsWith('/manifest'))return Response.json({schema:1,pages:[{words:[{text:'école',bbox:[10,20,50,40]}]}]});
   throw new Error('Unexpected route');
 };
 window.scanSaveFile=async(file)=>{window.__saved=file;return 'saved';};
 return true;
})()""")
check('local is the fresh default and explains local processing', "!scanUsesServer() && scanEl('scan-privacy').dataset.i18n==='scanPrivacy' && __calls.length===0")
check('choosing server is explicit, changes privacy and restricts output to PDF', """(()=>{
 scanEl('scan-engine').value='server';scanEl('scan-engine').dispatchEvent(new Event('change'));
 return scanUsesServer()&&scanEl('scan-privacy').dataset.i18n==='scanServerPrivacy'&&scanEl('scan-ocr-row').hidden&&
 !scanEl('scan-dewarp-row').hidden&&!scanEl('scan-dewarp').checked&&[...scanEl('scan-format').options].filter(o=>!o.value.startsWith('pdf')).every(o=>o.disabled)&&__calls.length===0;
})()""")
check('server preview is bounded and adding/editing photos sends nothing', """(async()=>{
 await scanAddFiles([__original],false);const p=scanState.pages[0];
 // the scanner keeps its own copy of the original (Android loses access to gallery photos within minutes): same bytes
 window.__sameBytes=async(a,b)=>{const[x,y]=await Promise.all([a.arrayBuffer(),b.arrayBuffer()]);return x.byteLength===y.byteLength&&new Uint8Array(x).every((v,i)=>v===new Uint8Array(y)[i]);};
 return p.file!==__original&&await __sameBytes(p.file,__original)&&p.previewOnly&&Math.max(p.w,p.h)<=1000&&__calls.length===0&&JSON.stringify(p.corners)===JSON.stringify(SCAN_FULL);
})()""")
check('original bytes and normalized editing metadata go in a serial job; PDF is saved unchanged', """(async()=>{
 const p=scanState.pages[0];p.corners=[[.1,.1],[.9,.1],[.9,.9],[.1,.9]];p.rotation=90;p.filter='gray';
 scanEl('scan-format').value='pdf-fit';scanEl('scan-nup').value='4';await scanExport('save');
 const put=__calls.find(c=>c.method==='PUT'),post=__calls.find(c=>c.method==='POST');
 return await __sameBytes(put.body,__original)&&put.body!==p.out&&JSON.stringify(JSON.parse(put.headers['X-OCR-Options']))===JSON.stringify({corners:p.corners,rotation:90,filter:'gray'})&&
 JSON.stringify(JSON.parse(post.body))===JSON.stringify({paper:'fit',nup:1,dewarp:false})&&
 __calls.map(c=>c.method).join(',')==='POST,PUT,GET,GET,DELETE'&&
 __saved.type==='application/pdf'&&await __saved.text()===await __pdf.text()&&!scanState.busy&&scanEl('scan-cancel-export').hidden&&
 __saved.name===scanBaseName()+'.pdf';
})()""")
check('the server PDF keeps the name typed at the top of the scanner (not «scan-<UTC date>»)', """(async()=>{
 scanEl('scan-name').value='Мій договір';scanEl('scan-name').dispatchEvent(new Event('input'));
 __calls=[];__mode='ok';await scanExport('save');const named=__saved.name==='Мій договір.pdf';
 scanEl('scan-name').value='';scanEl('scan-name').dispatchEvent(new Event('input'));
 return named;
})()""")
check('cancellation aborts a pending page, releases its job and unlocks the editor', """(async()=>{
 __calls=[];__mode='wait';const run=scanExport('save');
 for(let i=0;i<100&&!__calls.some(c=>c.method==='PUT');i++)await new Promise(r=>setTimeout(r,10));
 const locked=scanEl('scan-engine').disabled&&!scanEl('scan-cancel-export').hidden;
 scanEl('scan-cancel-export').click();await run;
 return locked&&__calls.at(-1).method==='DELETE'&&!scanState.busy&&!scanEl('scan-engine').disabled&&!scanState.controller;
})()""")
check('busy or unreachable server gives an error without generating a local substitute', """(async()=>{
 const before=__saved;__calls=[];__mode='busy';await scanExport('save');
 const busy=scanEl('scan-status').textContent===t('scanServerRetry')&&__calls.at(-1).method==='DELETE';
 __calls=[];__mode='offline';await scanExport('save');
 return busy&&scanEl('scan-status').textContent===t('scanServerOffline')&&__saved===before&&__calls.length===1;
})()""")
check('oversized photos fail before any upload', """(async()=>{
 __calls=[];__mode='ok';const file=new File([new Uint8Array(20*1024*1024+1)],'large.jpg');
 try{await OcrClient.createPdf([{file,corners:SCAN_FULL,rotation:0,filter:'orig'}],{paper:'fit',nup:1,dewarp:false});return false;}
 catch(e){return e.code==='too_large'&&__calls.length===0;}
})()""")
check('a server deadline reports an unavailable connection rather than a user cancellation', """(async()=>{
 __calls=[];__mode='wait';const timer=setTimeout;
 window.setTimeout=(fn,ms,...args)=>timer(fn,ms===125000?0:ms,...args);
 try{await scanExport('save');return scanEl('scan-status').textContent===t('scanServerOffline')&&__calls.at(-1).method==='DELETE'&&!scanState.busy;}
 finally{window.setTimeout=timer;}
})()""")
check('cancel during final cleanup prevents saving or opening the completed PDF', """(async()=>{
 __calls=[];__mode='cleanup';__finishCleanup=null;const before=__saved,run=scanExport('save');
 for(let i=0;i<100&&!__finishCleanup;i++)await new Promise(r=>setTimeout(r,10));
 const pending=!!__finishCleanup;scanEl('scan-cancel-export').click();__finishCleanup();await run;
 return pending&&__saved===before&&!scanState.busy&&scanEl('scan-status').textContent==='';
})()""")
check('returning to local mode re-renders from original and performs no OCR-server request', """(async()=>{
 __calls=[];scanEl('scan-engine').value='device';scanEl('scan-engine').dispatchEvent(new Event('change'));
 scanEl('scan-format').value='jpg';scanEl('scan-ocr').checked=false;await scanExport('save');
 const p=scanState.pages[0];return !p.previewOnly&&Math.max(p.w,p.h)>1000&&__calls.length===0&&__saved.type==='image/jpeg';
})()""")
check('mode cannot change midway through asynchronous preview encoding; later local export restores original resolution', """(async()=>{
 __mode='ok';__calls=[];scanEl('scan-engine').value='server';scanEl('scan-engine').dispatchEvent(new Event('change'));
 const encode=HTMLCanvasElement.prototype.toBlob;window.__releaseEncode=null;
 HTMLCanvasElement.prototype.toBlob=function(callback,...args){
   if(!__releaseEncode){const canvas=this;__releaseEncode=()=>encode.call(canvas,callback,...args);}
   else encode.call(this,callback,...args);
 };
 try{
   const adding=scanAddFiles([__original],false);
   for(let i=0;i<100&&!__releaseEncode;i++)await new Promise(r=>setTimeout(r,10));
   scanEl('scan-engine').value='device';scanEl('scan-engine').dispatchEvent(new Event('change'));
   const stayed=scanUsesServer();__releaseEncode();await adding;
   const p=scanState.pages.at(-1),preview=p.previewOnly&&Math.max(p.w,p.h)<=1000;
   scanEl('scan-engine').value='device';scanEl('scan-engine').dispatchEvent(new Event('change'));
   scanState.pages.forEach(page=>{page.selected=page===p;});scanEl('scan-format').value='jpg';await scanExport('save');
   return stayed&&preview&&!p.previewOnly&&Math.max(p.w,p.h)>1000&&__calls.length===0;
 }finally{HTMLCanvasElement.prototype.toBlob=encode;}
})()""")
# Owner 2026-11-30: the device/server choice was hidden behind «⋮»; the server is mostly off, so the device is the default.
check('the processing choice is the first row of the «Save ▴» sheet, not in the «⋮» menu, and the device is chosen by default', """(async()=>{
 scanEl('scan-engine').value='device';scanEl('scan-engine').dispatchEvent(new Event('change'));localStorage.removeItem('reader_scan_engine');
 window.__health='ready';Object.assign(scanServerCheck,{at:0,ready:null,pending:null});scanCloseSheet();await scanOpenSheet();
 const first=scanEl('scan-sheet').querySelector('.scan-list > .scan-item');await scanServerReady();
 const opts=[...document.querySelectorAll('#scanner .scan-engine-opt')];
 return !scanEl('scan-sheet').hidden&&first&&first.id==='scan-engine-row'&&!scanEl('scan-menu').contains(scanEl('scan-engine'))&&
  opts.length===2&&opts[0].classList.contains('active')&&!opts[1].disabled&&scanEl('scan-engine-hint').textContent===t('scanEngineDeviceHint');
})()""")
check('with the server on, «On the server» switches to it (and says what it is good for)', """(async()=>{
 document.querySelector('#scanner .scan-engine-opt[data-engine=server]').click();
 return scanUsesServer()&&document.querySelector('#scanner .scan-engine-opt[data-engine=server]').classList.contains('active')&&
  scanEl('scan-engine-hint').textContent===t('scanEngineServerHint')&&!scanEl('scan-dewarp-row').hidden;
})()""")
check('with the server off, «On the server» is greyed out with a reason and a remembered «server» falls back to the device', """(async()=>{
 window.__health='down';Object.assign(scanServerCheck,{at:0,ready:null,pending:null});scanCloseSheet();await scanOpenSheet();
 for(let i=0;i<100&&scanServerCheck.ready===null;i++)await new Promise(r=>setTimeout(r,20));await new Promise(r=>setTimeout(r,50));
 const srv=document.querySelector('#scanner .scan-engine-opt[data-engine=server]');
 const ok=!scanUsesServer()&&srv.disabled&&scanEl('scan-engine-hint').textContent===t('scanEngineServerOff')&&localStorage.getItem('reader_scan_engine')==='device';
 scanCloseSheet();return ok;
})()""")
c.js('window.fetch=__realFetch;closeScanner();localStorage.clear();1')
c.sock.close()
