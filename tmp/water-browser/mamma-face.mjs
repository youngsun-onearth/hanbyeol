import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
try {
  const page=await browser.newPage(), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&!/^INFO:|404/.test(m.text()))errors.push(m.text())})
  await page.goto('http://localhost:5173/?page=mamma')
  await page.locator('#mamma-start').click()
  await page.waitForFunction(()=>document.querySelector('.mamma-page').classList.contains('ready'))
  for(let run=0;run<2;run++){
    const result=await page.evaluate(async()=>{
      const {MammaTracker}=await import('/src/mamma-tracker.ts')
      const tracker=new MammaTracker();await tracker.init(location.origin+'/')
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360
      canvas.getContext('2d').drawImage(document.querySelector('video'),0,0,640,360)
      const deadline=performance.now()+30000
      let packet
      do {
        packet=tracker.detect(canvas,performance.now(),true)
        if(packet.faceError)throw Error('Face initialization failed')
        if(packet.face!==undefined)break
        await new Promise(resolve=>setTimeout(resolve,150))
      } while(performance.now()<deadline)
      tracker.close()
      return {type:packet.type,faceLength:packet.face?.length,camera:document.querySelector('video').srcObject.active}
    })
    assert.equal(result.type,'hands');assert.equal(result.faceLength,0);assert.equal(result.camera,true)
  }
  assert.deepEqual(errors,[])
  console.log('PASS: real hand + lazy Face Landmarker initialization/inference / cached dual-task restart / camera retained')
}finally{await browser.close()}
