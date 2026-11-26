import { chromium } from './node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
try {
 const page=await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:1280,height:900}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.route('**/@mediapipe_tasks-vision.js*',async route=>route.fulfill({contentType:'text/javascript',body:`export const FilesetResolver={forVisionTasks:async()=>({wasmLoaderPath:'data:text/javascript,export default function(){}'})};export const ImageSegmenter={createFromOptions:async()=>({close(){},segmentForVideo(video,time,callback){const width=128,height=72,data=new Float32Array(width*height);for(let y=9;y<68;y++)for(let x=49;x<79;x++)data[y*width+x]=1;callback({confidenceMasks:[{width,height,getAsFloat32Array:()=>data}]})}})};`}))
 await page.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;const ctx=canvas.getContext('2d')
   const draw=()=>{ctx.fillStyle='#b9cbb2';ctx.fillRect(0,0,640,360);for(let y=0;y<360;y+=20)for(let x=0;x<640;x+=20){ctx.fillStyle=(x/20+y/20)%2?'#acc2a7':'#d8dfcc';ctx.fillRect(x,y,20,20)}ctx.fillStyle='#e01728';ctx.fillRect(245,45,150,295)};draw();setInterval(draw,33);return canvas.captureStream(30)
  }
 })
 await page.goto('https://127.0.0.1:5173/?page=kirby')
 await page.locator('.kirby-intro button').click()
 await page.waitForFunction(()=>document.querySelector('.kirby-status').textContent.includes('사람을 흡입'))
 await page.waitForTimeout(500)
 await page.screenshot({path:'tmp/kirby-sphere-idle.png'})
 await page.mouse.click(640,340)
 await page.waitForTimeout(500)
 await page.screenshot({path:'tmp/kirby-sphere-inhale.png'})
 await page.waitForTimeout(1800)
 await page.screenshot({path:'tmp/kirby-sphere-full.png'})
 assert.equal(await page.locator('.kirby-restore').isVisible(),true)
 const removed=await page.evaluate(()=>{
  const canvas=document.querySelector('.kirby-background'),ctx=canvas.getContext('2d');const p=ctx.getImageData(canvas.width/2,canvas.height/2,1,1).data;return {pixel:[...p],hidden:p[3]===255&&!(p[0]>180&&p[1]<60)}
 })
 assert.ok(removed.hidden,JSON.stringify(removed))
 await page.locator('.kirby-restore').click()
 assert.equal(await page.locator('.kirby-restore').isVisible(),false)
 assert.deepEqual(errors,[])
 console.log('PASS: shader compile, textured sphere, inhale/full states, opaque background replacement, restore; synthetic camera fixture',JSON.stringify(removed))
}finally{await browser.close()}
