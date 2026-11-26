import {chromium} from './water-browser/node_modules/playwright-core/index.mjs'
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({ignoreHTTPSErrors:true})
 await page.route('**/qa-empty',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Worker QA</title>'}))
 await page.goto('https://127.0.0.1:5173/qa-empty')
 const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const worker=new Worker('/src/jumadeung-tracking.worker.ts',{type:'module'})
  const deadline=setTimeout(()=>{worker.terminate();reject(Error('MediaPipe worker timed out'))},30000)
  worker.onerror=e=>{clearTimeout(deadline);worker.terminate();reject(Error(e.message))}
  worker.onmessage=async({data})=>{
   if(data.type==='ready'){
    const c=document.createElement('canvas');c.width=640;c.height=360;c.getContext('2d').fillRect(0,0,640,360)
    const frame=await createImageBitmap(c);worker.postMessage({type:'frame',frame,time:performance.now()},[frame])
   }else{clearTimeout(deadline);worker.terminate();if(data.type==='error')reject(Error(data.message));else resolve(data)}
  }
  worker.postMessage({type:'init',base:location.origin+'/'})
 }))
 if(result.type!=='tracking'||result.hands.length!==0||result.eyes!==undefined)throw Error('Unexpected empty-frame tracking result')
 console.log('Real Face + Hand Landmarker worker initialized and processed a shared frame:',JSON.stringify(result))
}finally{await browser.close()}
