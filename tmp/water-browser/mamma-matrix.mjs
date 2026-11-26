import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const url=process.env.MAMMA_URL||'http://localhost:5173/?page=mamma'
async function ready(page){
  await page.waitForFunction(()=>document.querySelector('.mamma-page').classList.contains('ready'),{timeout:60000})
  assert.equal(await page.locator('#mamma-start').innerText(),'카메라 끄기')
  assert.ok(await page.locator('video').evaluate(v=>v.srcObject.active&&!v.paused))
}
try{
  for(const mode of ['mobile','worker-blocked','bitmap-unavailable']){
    const context=await browser.newContext({viewport:mode==='mobile'?{width:390,height:844}:{width:1280,height:900},isMobile:mode==='mobile',hasTouch:mode==='mobile'})
    const page=await context.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    if(mode==='worker-blocked')await page.addInitScript(()=>{window.Worker=class{constructor(){throw Error('Worker forbidden')}}})
    if(mode==='bitmap-unavailable')await page.addInitScript(()=>{window.createImageBitmap=undefined})
    try{
      await page.goto(url);await page.locator('#mamma-start').click();await ready(page)
      await page.waitForTimeout(1000)
      if(mode==='mobile')await page.screenshot({path:'tmp/mamma-mobile.png'})
      await page.locator('#mamma-start').click();await page.locator('#mamma-start').click();await ready(page)
      assert.deepEqual(errors,[])
      console.log('PASS:',mode,'camera / real Hand Landmarker / cached restart')
    }finally{await context.close()}
  }
  const page=await browser.newPage()
  try{
    let blocked=true
    await page.route('**/hand_landmarker.task',r=>blocked?r.abort():r.continue())
    await page.goto(url);await page.locator('#mamma-start').click()
    await page.locator('#mamma-retry').waitFor({state:'visible',timeout:60000})
    assert.ok(await page.locator('video').evaluate(v=>v.srcObject.active&&!v.paused))
    blocked=false;await page.locator('#mamma-retry').click();await ready(page)
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))})
    assert.ok(await page.locator('video').evaluate(v=>v.paused&&!v.srcObject.getVideoTracks()[0].enabled))
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))})
    await ready(page)
    await page.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))})
    await page.locator('#mamma-start').click();await ready(page)
    console.log('PASS: model failure keeps camera / retry / background recovery / cached page lifecycle')
  }finally{await page.close()}
  const unsupported=await browser.newPage()
  try{
    await unsupported.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args)}
    })
    await unsupported.goto(url);await unsupported.locator('.page-navigation').waitFor()
    assert.ok(await unsupported.locator('#mamma-start').isDisabled())
    assert.match(await unsupported.locator('#mamma-guide').innerText(),/그래픽 가속/)
    assert.equal(await unsupported.locator('vite-error-overlay').count(),0)
    console.log('PASS: WebGL2 unsupported message without breaking page navigation')
  }finally{await unsupported.close()}
}finally{await browser.close()}
