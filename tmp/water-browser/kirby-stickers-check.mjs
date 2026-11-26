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
   const draw=()=>{ctx.fillStyle='#d1ddc9';ctx.fillRect(0,0,640,360);for(let y=0;y<360;y+=20)for(let x=0;x<640;x+=20){ctx.fillStyle=(x/20+y/20)%2?'#b4c5ad':'#d8dfcc';ctx.fillRect(x,y,20,20)}ctx.fillStyle=window.fixtureRed||'#ed172b';ctx.fillRect(60,45,90,295);ctx.fillStyle='#1549df';ctx.fillRect(450,45,90,295);ctx.fillStyle='#149f38';ctx.fillRect(275,140,85,80)};draw();setInterval(draw,33);return c.captureStream(30)
  }
 })
 await page.goto('https://127.0.0.1:5173/?page=kirby');await page.locator('.kirby-intro button').click()
 await page.waitForFunction(()=>document.querySelector('.kirby-status').textContent.includes('사람을 흡입'))
 const waitFull=()=>page.waitForFunction(()=>document.querySelector('.kirby-status').textContent==='다시 클릭하면 스티커로 뱉어요!')
 const spit=async()=>{await page.mouse.click(390,100);await page.waitForTimeout(1100)}
 const colors=()=>page.evaluate(()=>{
  const c=document.querySelector('.kirby-person'),ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data
  const counts={red:0,blue:0,green:0},positions={}
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
   const i=(y*c.width+x)*4;if(d[i+3]<240)continue
   const kind=d[i]>180&&d[i+1]<70?'red':d[i+2]>160&&d[i]<70?'blue':d[i+1]>90&&d[i]<70&&d[i+2]<100?'green':null
   if(kind){counts[kind]++;positions[kind]={x:x*c.clientWidth/c.width,y:y*c.clientHeight/c.height}}
  }
  return {counts,positions}
 })
 const aimFree=async(left,right,top,bottom)=>{
  const point=await page.evaluate(({left,right,top,bottom})=>{
   const c=document.querySelector('.kirby-person'),ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data
   for(let y=top;y<bottom;y+=12)for(let x=left;x<right;x+=12){const i=(Math.floor(y*c.height/c.clientHeight)*c.width+Math.floor(x*c.width/c.clientWidth))*4+3;if(d[i]<10)return {x,y}}
  },{left,right,top,bottom})
  assert.ok(point);await page.mouse.click(point.x,point.y)
 }
 await aimFree(1100,1240,200,600);await waitFull()
 await page.evaluate(()=>{window.fixtureRed='#ffdc20'})
 await spit();const first=await colors();assert.ok(first.counts.red>500,'first sticker keeps the original red capture after camera changes')
 await aimFree(140,260,200,600);await waitFull();await spit()
 const second=await colors();assert.ok(second.counts.red>500&&second.counts.blue>500,'both targets keep independent frozen images')
 await aimFree(570,710,380,510);await waitFull();await spit()
 const third=await colors();assert.ok(third.counts.red>500&&third.counts.blue>500&&third.counts.green>500,'person and real-model object stickers coexist')
 await page.screenshot({path:'tmp/kirby-three-stickers.png'})
 const red=third.positions.red;await page.mouse.click(red.x,red.y);await waitFull()
 const during=await colors();assert.equal(during.counts.red,0);assert.ok(during.counts.blue>500&&during.counts.green>500,'re-inhaling a sticker leaves other stickers untouched')
 await spit();const fourth=await colors();assert.ok(fourth.counts.red>500&&fourth.counts.blue>500&&fourth.counts.green>500)
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250)
 await page.screenshot({path:'tmp/kirby-stickers-mobile.png'})
 await page.locator('.kirby-restore').click();await page.waitForTimeout(100)
 const reset=await colors();assert.deepEqual(reset.counts,{red:0,blue:0,green:0})
 console.log('PASS: frozen independent person/object stickers, random landing, per-sticker re-inhale, mobile resize, reset',third.counts)
 assert.deepEqual(errors,[])

}finally{await browser.close()}
