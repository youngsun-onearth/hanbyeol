import { chromium } from 'playwright-core'
import { pose } from '../../tests/fixtures/dough-poses.mjs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
const browser = await chromium.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] })
try {
  const page=await browser.newPage({viewport:{width:1440,height:960}}), errors=[]
  if(process.env.MAMMA_STATIC==='1')await page.context().route('https://mamma.test/**',async route=>{
    const pathname=new URL(route.request().url()).pathname
    const file=resolve('dist','.'+(pathname==='/'?'/index.html':pathname))
    const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.webp':'image/webp'}
    try{await route.fulfill({status:200,contentType:types[extname(file)]||'application/octet-stream',body:await readFile(file)})}
    catch{await route.fulfill({status:404,body:'Not found'})}
  })
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(({open,spin,thumb})=>{
    window.mammaScenario={kind:'open',distance:.28,shake:true}
    window.Worker=class {
      closed=false
      postMessage(data){
        if(data.type==='init'){setTimeout(()=>{if(!this.closed)this.onmessage?.({data:{type:'ready'}})},10);return}
        if(data.type!=='frame')return
        data.frame.close()
        const scenario=window.mammaScenario,kind=scenario.kind,count=kind==='none'?0:(kind==='spin'||kind==='ok')?1:2
        const video=document.querySelector('video'),aspect=innerWidth/(innerHeight-70),va=video.videoWidth/video.videoHeight
        const cropX=Math.min(1,aspect/va),cropY=Math.min(1,va/aspect)
        const landmarks=new Float32Array(count*63),world=new Float32Array(count*63)
        for(let h=0;h<count;h++){
          const shape=kind==='spin'?spin:kind==='ok'?thumb:open
          const cx=kind==='spin'?.5+(scenario.shake?Math.sin(performance.now()*.009)*.14:0):.5+(h?1:-1)*scenario.distance*.5
          shape.forEach((p,i)=>{
            const offset=h*63+i*3,x=cx+p.x*.045,y=.62+p.y*.045
            landmarks[offset]=.5-(x-.5)*cropX;landmarks[offset+1]=.5+(y-.5)*cropY;landmarks[offset+2]=0
            world[offset]=p.x*.05;world[offset+1]=p.y*.05;world[offset+2]=p.z*.05
          })
        }
        const rawFace=scenario.face===false?[]:[.5,.31,.5,.35,.45,.36,.55,.36];
        const face=data.withFace?new Float32Array(rawFace.length/2*3):undefined;
        if(face) for(let i=0;i<rawFace.length/2;i++){face[i*3]=.5-(rawFace[i*2]-.5)*cropX;face[i*3+1]=.5+(rawFace[i*2+1]-.5)*cropY}
        setTimeout(()=>{if(!this.closed)this.onmessage?.({data:{type:'hands',landmarks,world,face,labels:count===2?['Left','Right']:['Left']}})},2)
      }
      terminate(){this.closed=true}
    }
  },{open:pose(),spin:pose('spin'),thumb:pose('ok')})
  await page.goto(process.env.MAMMA_URL||'http://localhost:5173/?page=mamma')
  await page.locator('.mamma-stage canvas').waitFor()
  await page.waitForTimeout(500)
  await page.screenshot({path:'tmp/mamma-final-preview.png'})
  await page.locator('#mamma-start').click()
  await page.waitForFunction(()=>document.querySelector('.mamma-page').dataset.mode==='stretch')
  await page.waitForTimeout(1000)
  async function width(){
    const png=await page.screenshot()
    const {data,info}=await sharp(png).raw().toBuffer({resolveWithObject:true})
    let min=info.width,max=0
    for(let y=210;y<740;y++)for(let x=0;x<info.width;x++){
      const i=(y*info.width+x)*info.channels,r=data[i],g=data[i+1],b=data[i+2]
      if(r>140&&b>80&&r>g*.98&&g>b*.98){min=Math.min(min,x);max=Math.max(max,x)}
    }
    return max-min
  }
  const rest=await width()
  await page.evaluate(()=>{window.mammaScenario.distance=.58})
  await page.waitForTimeout(1600)
  const stretched=await width()
  assert.ok(stretched>rest*1.5,`dough did not visibly stretch: ${rest} -> ${stretched}`)
  await page.screenshot({path:'tmp/mamma-stretch.png'})
  await page.evaluate(()=>{window.mammaScenario.kind='none'})
  await page.waitForTimeout(100)
  assert.ok(await width()>rest*1.45,'temporary tracking loss reset the dough')
  await page.evaluate(()=>{window.mammaScenario.kind='spin'})
  await page.waitForFunction(()=>document.querySelector('.mamma-page').dataset.mode==='spin')
  await page.waitForTimeout(2600)
  await page.screenshot({path:'tmp/mamma-spin.png'})
  await page.evaluate(()=>{window.mammaScenario.kind='none'})
  await page.waitForTimeout(450)
  assert.match(await page.locator('.mamma-status').innerText(),/관성/)
  await page.evaluate(()=>{window.mammaScenario.kind='ok'})
  await page.waitForFunction(()=>document.querySelector('.mamma-page').dataset.pizza==='topping')
  await page.waitForTimeout(1000)
  await page.screenshot({path:'tmp/mamma-topping.png'})
  await page.waitForFunction(()=>document.querySelector('.mamma-page').dataset.pizza==='finished')
  await page.waitForFunction(()=>document.querySelector('.mamma-moustache').classList.contains('seen'))
  await page.waitForTimeout(1000)
  await page.screenshot({path:'tmp/mamma-finished.png'})
  const facial=await page.locator('.mamma-moustache').evaluate(e=>({width:e.clientWidth,x:parseFloat(e.style.left),y:parseFloat(e.style.top)}))
  assert.ok(facial.width>250&&facial.width<280)
  assert.ok(Math.abs(facial.x-720)<2)
  await page.evaluate(()=>{window.mammaScenario.face=false})
  await page.waitForFunction(()=>!document.querySelector('.mamma-moustache').classList.contains('seen'))
  await page.evaluate(()=>{window.mammaScenario.face=true})
  await page.waitForFunction(()=>document.querySelector('.mamma-moustache').classList.contains('seen'))
  await page.locator('#mamma-reset').click()
  await page.evaluate(()=>{window.mammaScenario.kind='none'})
  await page.waitForFunction(()=>document.querySelector('.mamma-page').dataset.pizza==='raw')
  assert.equal(await page.locator('.mamma-moustache.seen').count(),0)
  await page.waitForTimeout(200)
  assert.deepEqual(errors,[])
  console.log('PASS: synthetic 21-point hand pipeline / visible stretch',rest,'->',stretched,'/ tracking gap / side-view spin / inertia / OK completion / falling toppings / face-anchored moustache / face loss / reset; no browser errors')
}finally{await browser.close()}
