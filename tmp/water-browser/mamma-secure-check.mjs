import {chromium} from 'playwright-core'
import {readFile,readdir} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import assert from 'node:assert/strict'

// Intercept a secure test origin: no Vite server or listening port is started.
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.task':'application/octet-stream','.webp':'image/webp'}
try {
  const context=await browser.newContext()
  await context.route('https://mamma.test/**',async route=>{
    const pathname=decodeURIComponent(new URL(route.request().url()).pathname)
    const file=resolve('dist','.'+(pathname==='/'?'/index.html':pathname))
    if(!file.startsWith(resolve('dist')))return route.abort()
    try{await route.fulfill({status:200,contentType:types[extname(file)]||'application/octet-stream',body:await readFile(file)})}
    catch{await route.fulfill({status:404,body:'Not found'})}
  })
  const page=await context.newPage(),messages=[]
  page.on('console',m=>{if(['error','warning'].includes(m.type()))messages.push(m.text())})
  page.on('pageerror',e=>messages.push(e.message))
  if(process.env.BLOCK_OFFSCREEN==='1')await page.addInitScript(()=>{
    const getContext=OffscreenCanvas.prototype.getContext
    OffscreenCanvas.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:getContext.call(this,type,...args)}
    const NativeWorker=Worker
    window.Worker=class extends NativeWorker{constructor(){throw Error('Worker unavailable in embedded view')}}
  })
  await page.goto('https://mamma.test/?page=mamma')
  // Browser permission prompt is auto-accepted by fake media UI flags.
  await page.locator('#mamma-start').click()
  await page.waitForFunction(()=>document.querySelector('.mamma-page').classList.contains('ready')||!document.querySelector('#mamma-retry').hidden,{timeout:60000})
  await page.waitForTimeout(1500)
  console.log(JSON.stringify({ready:await page.locator('.mamma-page').evaluate(e=>e.classList.contains('ready')),guide:await page.locator('#mamma-guide').innerText(),messages}))
  assert.ok(await page.locator('.mamma-page').evaluate(e=>e.classList.contains('ready')))
  // Exercise both real tasks in the same constrained canvas environment.
  const trackerFile=(await readdir('dist/assets')).find(name=>name.startsWith('mamma-tracker-')&&name.endsWith('.js'))
  await page.evaluate(async trackerFile=>{
    const module=await import('/assets/'+trackerFile)
    const Tracker=Object.values(module).find(value=>typeof value==='function'&&value.prototype.detect)
    const tracker=new Tracker();await tracker.init(location.origin+'/')
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360
    canvas.getContext('2d').drawImage(document.querySelector('video'),0,0,640,360)
    const deadline=performance.now()+30000
    while(performance.now()<deadline){
      const packet=tracker.detect(canvas,performance.now(),true)
      if(packet.faceError)throw Error('Face tracking failed')
      if(packet.face!==undefined){tracker.close();return}
      await new Promise(resolve=>setTimeout(resolve,150))
    }
    tracker.close();throw Error('Face tracking timed out')
  },trackerFile)
  await page.locator('#mamma-start').click();await page.locator('#mamma-start').click()
  await page.waitForFunction(()=>document.querySelector('.mamma-page').classList.contains('ready'))
  await page.waitForTimeout(1200)
  assert.equal(await page.locator('#mamma-retry').isVisible(),false)
  assert.ok(await page.locator('video').evaluate(v=>v.srcObject.active&&!v.paused))
  console.log('PASS: real hand + face inference, camera retained and cached restart; no development server started.')
}finally{await browser.close()}
