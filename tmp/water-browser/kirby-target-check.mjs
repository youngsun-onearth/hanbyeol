import { chromium } from './node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
try{
 const page=await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:1280,height:900}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('INFO:'))errors.push(m.text())})
 await page.route('**/@mediapipe_tasks-vision.js*',async route=>{
  if(route.request().url().includes('real=1')){await route.continue();return}
  const real=new URL(route.request().url());real.search='?real=1'
  await route.fulfill({contentType:'text/javascript',body:`export {InteractiveSegmenterLegacy,FilesetResolver} from '${real.href}';export const ImageSegmenter={createFromOptions:async()=>({close(){},segmentForVideo(video,time,callback){const width=128,height=72,data=new Float32Array(width*height);for(let y=9;y<68;y++)for(const left of [12,90])for(let x=left;x<left+18;x++)data[y*width+x]=1;callback({confidenceMasks:[{width,height,getAsFloat32Array:()=>data}]})}})};`})
 })
 await page.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   const c=document.createElement('canvas');c.width=640;c.height=360;const ctx=c.getContext('2d')
   const draw=()=>{ctx.fillStyle='#d1ddc9';ctx.fillRect(0,0,640,360);for(let y=0;y<360;y+=20)for(let x=0;x<640;x+=20){ctx.fillStyle=(x/20+y/20)%2?'#b4c5ad':'#d8dfcc';ctx.fillRect(x,y,20,20)}ctx.fillStyle='#ed172b';ctx.fillRect(60,45,90,295);ctx.fillStyle='#1549df';ctx.fillRect(450,45,90,295);ctx.fillStyle='#149f38';ctx.fillRect(275,140,85,80)};draw();setInterval(draw,33);return c.captureStream(30)
  }
 })
 await page.goto('https://127.0.0.1:5173/?page=kirby');await page.locator('.kirby-intro button').click()
 await page.waitForFunction(()=>document.querySelector('.kirby-status').textContent.includes('사람을 흡입'))
 await page.mouse.move(1184,370)
 assert.equal(await page.locator('.kirby-aim').evaluate(e=>e.style.left),'1184px')
 assert.equal(await page.locator('.kirby-aim').evaluate(e=>e.style.top),'370px')
 await page.mouse.click(1184,370);await page.waitForTimeout(1850)
 assert.match(await page.locator('.kirby-status').innerText(),/발사/)
 const pixels=await page.evaluate(()=>{const c=document.querySelector('.kirby-background'),ctx=c.getContext('2d');return {a:[...ctx.getImageData(1184,370,1,1).data],b:[...ctx.getImageData(208,370,1,1).data]}})
 assert.ok(!(pixels.a[0]>180&&pixels.a[1]<60),'target should disappear')
 assert.ok(pixels.b[2]>180&&pixels.b[0]<60,'untargeted person must remain visible')
 await page.screenshot({path:'tmp/kirby-pixel-hud-full.png'})
 await page.mouse.click(420,180);await page.waitForTimeout(180);await page.screenshot({path:'tmp/kirby-projectile.png'})
 await page.waitForTimeout(900);assert.match(await page.locator('.kirby-status').innerText(),/조준/)
 await page.locator('.kirby-restore').click()
 // The object path uses the real bundled MagicTouch model, not the synthetic human masks.
 await page.waitForTimeout(3000);await page.mouse.click(650,450)
 await page.waitForFunction(()=>/흡입 중|대상 중앙|인식을 사용할/.test(document.querySelector('.kirby-status').textContent),null,{timeout:30000})
 console.log('OBJECT:',await page.locator('.kirby-status').innerText())
 assert.match(await page.locator('.kirby-status').innerText(),/흡입 중/)
 await page.waitForTimeout(1850);await page.screenshot({path:'tmp/kirby-object-full.png'})
 await page.locator('.kirby-restore').click()
 await page.setViewportSize({width:390,height:844})
 await page.evaluate(()=>document.querySelector('.kirby-stage').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'touch',clientX:123,clientY:234})))
 assert.equal(await page.locator('.kirby-aim').evaluate(e=>e.style.left),'123px')
 assert.equal(await page.locator('.kirby-aim').evaluate(e=>e.style.top),'234px')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await page.screenshot({path:'tmp/kirby-pixel-mobile.png'})
 assert.deepEqual(errors,[])
 console.log('PASS: pixel HUD, pointer, isolated person, actual object segmentation model, fire, reset',JSON.stringify(pixels))
}finally{await browser.close()}
