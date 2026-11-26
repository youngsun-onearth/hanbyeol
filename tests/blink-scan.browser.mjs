// Local Edge browser QA: deterministic webcam/landmarks plus the real Canvas 2D renderer.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from '../tmp/water-browser/node_modules/playwright-core/index.mjs'

const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--autoplay-policy=no-user-gesture-required']})
const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:960,height:540},acceptDownloads:true})
const page=await context.newPage(),errors=[]
page.on('pageerror',error=>errors.push(error.message))
try{
 await context.addInitScript(()=>{
  window.__eye='open';window.__hands=true;window.__cameraCount=0;window.__frames=0
  navigator.mediaDevices.getUserMedia=async()=>{
   window.__cameraCount++
   const source=document.createElement('canvas');source.width=640;source.height=360
   const ctx=source.getContext('2d')
   function frame(){
    const t=performance.now();ctx.fillStyle='#dc6748';ctx.fillRect(0,0,640,360)
    ctx.fillStyle='#246cc9';ctx.fillRect((t/12)%640,0,80,360)
    ctx.fillStyle='#ffe099';ctx.beginPath();ctx.arc(320+Math.sin(t/500)*100,180,80,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#123555';ctx.fillRect(0,300,640,60)
    window.__frames++;requestAnimationFrame(frame)
   }
   frame();window.__stream=source.captureStream(30);return window.__stream
  }
  window.Worker=class{
   onmessage=null;onerror=null;dead=false
   constructor(){}
   postMessage(data){
    if(this.dead)return
    if(data.type==='init'){setTimeout(()=>this.onmessage?.({data:{type:'ready'}}),0);return}
    const {time,frame}=data;window.__captureWidth=frame.width;frame.close()
    const eye=window.__eye
    const eyes=eye==='lost'?undefined:{left:eye==='closed'||eye==='wink'?.06:.3,right:eye==='closed'?.06:.3}
    const shape=[[.5,.82],[.38,.7],[.3,.59],[.24,.48],[.19,.39],[.4,.52],[.38,.35],[.37,.22],[.36,.11],[.5,.49],[.5,.3],[.5,.16],[.5,.05],[.6,.52],[.62,.35],[.63,.23],[.64,.13],[.69,.58],[.73,.45],[.76,.35],[.79,.27]]
    const hands=window.__hands?[shape.map(([x,y])=>({x:x*.6+.1+Math.sin(time/650)*.08,y:y*.7+.12})),shape.map(([x,y])=>({x:x*.3+.55,y:y*.5+.25}))]:[]
    setTimeout(()=>{if(!this.dead)this.onmessage?.({data:{type:'tracking',eyes,hands,handsTime:time,time}})},5)
   }
   terminate(){this.dead=true}
  }
 })
 const base=process.env.BLINK_SCAN_URL||'https://127.0.0.1:5173'
 await page.goto(base+'/?page=blinkscan')
 await page.waitForFunction(()=>document.querySelector('main')?.dataset.camera==='ready')
 assert.equal(await page.title(),'BLINK SCAN')
 assert.equal(await page.locator('.page-navigation').count(),1)
 assert.equal(await page.locator('.scan-save').isVisible(),false)
 assert.equal(await page.locator('video').evaluate(el=>getComputedStyle(el).filter),'none')
 assert.equal(await page.locator('canvas').isVisible(),false)

 // Pixel-level checks distinguish chronological slit recording from a frozen/filter frame.
 const pixels=await page.evaluate(async()=>{
  const {SlitScan}=await import('/src/jumadeung-scan.ts')
  const source=document.createElement('canvas');source.width=120;source.height=60
  Object.assign(source,{currentTime:0,videoWidth:120,videoHeight:60,readyState:4})
  const c=source.getContext('2d'),scan=new SlitScan();scan.resize(120,60,1)
  const paint=value=>{c.fillStyle=`rgb(${value},${value},${value})`;c.fillRect(0,0,120,60)}
  const at=x=>Array.from(scan.buffer.getContext('2d').getImageData(x,30,1,1).data)
  paint(20);scan.begin(source,0)
  paint(80);source.currentTime=.1;scan.tick(source,100)
  paint(160);source.currentTime=.2;scan.tick(source,200)
  const sequence=[at(3)[0],at(12)[0],at(30)[0]],position=scan.position
  scan.tick(source,250);const duplicate=scan.position===position
  for(let i=3;i<=20;i++){paint(i===20?240:180);source.currentTime=i/10;scan.tick(source,i*100)}
  const scrolled=at(119)[0]===240&&at(0)[0]===180
  scan.end();const archived=scan.lastResult.toDataURL()
  paint(70);scan.begin(source,2100)
  const preserved=scan.lastResult.toDataURL()===archived&&at(3)[0]===70
  // Camera-only pixels must be gray; tracking stays exactly lime in the composited export.
  c.fillStyle='#ed283e';c.fillRect(0,0,120,60);source.currentTime=2.2
  const hand=Array.from({length:21},(_,i)=>({x:.25+i*.01,y:.3+i*.01}))
  scan.tick(source,2200,1,[hand],2200);scan.end()
  const data=scan.lastResult.getContext('2d').getImageData(0,0,120,60).data
  let gray=0,lime=0
  for(let i=0;i<data.length;i+=4){if(data[i]===data[i+1]&&data[i+1]===data[i+2])gray++;if(Math.abs(data[i]-164)<3&&data[i+1]>250&&Math.abs(data[i+2]-57)<3)lime++}
  return {sequence,duplicate,scrolled,preserved,gray,lime}
 })
 assert.deepEqual(pixels.sequence,[80,160,20]);assert.ok(pixels.duplicate&&pixels.scrolled&&pixels.preserved);assert.ok(pixels.gray>1000&&pixels.lime>0)

 await page.evaluate(()=>window.__eye='wink');await page.waitForTimeout(550)
 assert.equal(await page.locator('main').getAttribute('data-mode'),'live')
 await page.evaluate(()=>window.__eye='closed');await page.waitForTimeout(130)
 await page.evaluate(()=>window.__eye='open');await page.waitForTimeout(200)
 assert.equal(await page.locator('main').getAttribute('data-mode'),'live')
 await page.evaluate(()=>window.__eye='closed')
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='scan')
 await page.waitForTimeout(700)
 const scanA=await page.locator('canvas').evaluate(c=>c.toDataURL())
 await page.evaluate(()=>window.__hands=false);await page.waitForTimeout(400)
 assert.equal(await page.locator('main').getAttribute('data-mode'),'scan')
 assert.notEqual(await page.locator('canvas').evaluate(c=>c.toDataURL()),scanA)
 await page.evaluate(()=>window.__eye='open')
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='photo')
 assert.equal(await page.locator('.scan-save').isVisible(),true)
 const photo=await page.locator('canvas').evaluate(c=>c.toDataURL()),vtime=await page.locator('video').evaluate(v=>v.currentTime)
 await page.waitForTimeout(600)
 assert.equal(await page.locator('canvas').evaluate(c=>c.toDataURL()),photo)
 assert.ok(await page.locator('video').evaluate(v=>v.currentTime)>vtime)
 await mkdir('tmp/blink-scan-qa',{recursive:true})
 await page.screenshot({path:'tmp/blink-scan-qa/photo.png'})
 const downloadPromise=page.waitForEvent('download');await page.locator('.scan-save').click()
 const download=await downloadPromise;await download.saveAs('tmp/blink-scan-qa/export.png')
 assert.match(download.suggestedFilename(),/^BLINK-SCAN-.*\.png$/)
 const png=await readFile('tmp/blink-scan-qa/export.png');assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10])
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='live',null,{timeout:4000})
 assert.equal(await page.locator('canvas').isVisible(),false)
 await page.locator('main').click({position:{x:500,y:100}})
 await page.keyboard.down('Space')
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='scan')
 await page.waitForTimeout(300);await page.keyboard.up('Space')
 assert.equal(await page.locator('main').getAttribute('data-mode'),'photo')
 assert.equal(await page.evaluate(()=>scrollY),0)
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='live',null,{timeout:4000})
 await page.evaluate(()=>{window.__eye='closed';window.__hands=true})
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='scan')
 await page.waitForTimeout(200);await page.evaluate(()=>window.__eye='lost')
 await page.waitForFunction(()=>document.querySelector('main').dataset.mode==='photo')
 const retained=await page.evaluate(async()=>{
  // Vite may give the running module an HMR timestamp; inspect that same instance.
  const url=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/jumadeung-controller.ts').name
  return (await import(url)).getLastJumadeungScan()?.width
 })
 assert.equal(retained,960)
 await page.setViewportSize({width:3840,height:2160})
 assert.ok(await page.locator('canvas').evaluate(c=>c.width*c.height)<=2560*1440+5000)
 await page.setViewportSize({width:390,height:844})
 assert.equal(await page.locator('main').getAttribute('data-mode'),'photo')
 assert.equal(await page.evaluate(()=>window.__cameraCount),1)
 assert.ok(await page.evaluate(()=>window.__captureWidth)<=640)
 await page.locator('.menu-toggle').click();assert.equal(await page.locator('#page-menu').isVisible(),true)
 assert.equal(await page.locator('#page-menu a').count(),14)
 const disposed=await page.evaluate(async()=>{
  dispatchEvent(new Event('pagehide'))
  const url=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/jumadeung-controller.ts').name
  return {ended:window.__stream.getTracks().every(t=>t.readyState==='ended'),retained:(await import(url)).getLastJumadeungScan()?.width}
 })
 assert.equal(disposed.ended,true);assert.equal(disposed.retained,960)
 assert.deepEqual(errors,[])
 console.log('BLINK SCAN browser QA passed: chronological pixels, scrolling, gray/lime compositing, blink/wink, eye/space lifecycle, 3s photo, PNG, loss, resize, one stream, menu.')
}finally{await browser.close()}
