import { EyeClosure, EYE_SETTINGS } from './jumadeung-eyes'
import { HandMotion, HAND_SETTINGS } from './jumadeung-hands'
import type { TrackedHands } from './jumadeung-hands'
import { SlitScan, mirroredCover, SCAN_SETTINGS } from './jumadeung-scan'
import type { JumadeungTracker, TrackingSample } from './jumadeung-tracker'

export const PHOTO_HOLD_MS=3000
let lastScan:HTMLCanvasElement|undefined
export function getLastJumadeungScan(){return lastScan}
export function saveLastJumadeungScan(){
 if(!lastScan)return
 lastScan.toBlob(blob=>{
  if(!blob)return
  const url=URL.createObjectURL(blob),link=document.createElement('a')
  link.href=url;link.download=`BLINK-SCAN-${new Date().toISOString().replace(/[:.]/g,'-')}.png`
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000)
 },'image/png')
}
export function mountJumadeung(video:HTMLVideoElement,canvas:HTMLCanvasElement,host:HTMLElement){
 const scan=new SlitScan(),eyes=new EyeClosure(),motion=new HandMotion(),ctx=canvas.getContext('2d',{alpha:false})!
 const trackingCanvas=document.createElement('canvas'),trackingCtx=trackingCanvas.getContext('2d',{alpha:false})!
 let stream:MediaStream|undefined,worker:Worker|undefined,tracker:JumadeungTracker|undefined
 let disposed=false,starting=false,running=false,ready=false,busy=false,space=false,fallbackPending=false,suspended=false,canvasCapture=false,sized=false
 let raf=0,lastCapture=0,lastVideo=-1,attempt=0,generation=0,photoUntil=0,handsTime=-Infinity
 let resizeRaf=0,frameRequest=0,frameSerial=0,lastDrawnFrame=-1,frameCallbacks=false
 let deadline:ReturnType<typeof setTimeout>|undefined,hands:TrackedHands=[]
 function live(){canvas.hidden=true;host.dataset.mode='live'}
 function displayPhoto(){
  if(!lastScan)return
  const c=mirroredCover(lastScan.width,lastScan.height,canvas.width,canvas.height)
  ctx.drawImage(lastScan,c.x,c.y,lastScan.width*c.scale,lastScan.height*c.scale)
  canvas.hidden=false;host.dataset.mode='photo'
 }
 function finish(show=true){
  if(!scan.end())return
  lastScan=scan.lastResult
  if(show){photoUntil=performance.now()+PHOTO_HOLD_MS;displayPhoto()}
 }
 function resize(){
  const density=Math.min(devicePixelRatio||1,2,Math.sqrt(SCAN_SETTINGS.maxRenderPixels/Math.max(1,host.clientWidth*host.clientHeight)))
  const width=Math.max(1,Math.round(host.clientWidth*density)),height=Math.max(1,Math.round(host.clientHeight*density))
  if(sized&&canvas.width===width&&canvas.height===height)return
  sized=true
  finish()
  scan.resize(host.clientWidth,host.clientHeight,density);canvas.width=scan.buffer.width;canvas.height=scan.buffer.height
  if(photoUntil>performance.now())displayPhoto();else live()
 }
 function requestResize(){if(!resizeRaf)resizeRaf=requestAnimationFrame(()=>{resizeRaf=0;resize()})}
 function release(){space=false;eyes.reset();motion.reset();hands=[];handsTime=-Infinity;finish()}
 function receive(sample:TrackingSample,time:number){
  busy=false
  if(document.hidden||suspended||performance.now()-time>EYE_SETTINGS.staleMs){eyes.reset();if(!space)finish();return}
  if(sample.handsTime>handsTime){hands=sample.hands;handsTime=sample.handsTime;motion.update(hands,handsTime)}
  const closed=eyes.update(sample.eyes,time)
  if(!closed&&!space)finish()
 }
 async function fallback(reason:unknown){
  if(disposed||fallbackPending)return
  fallbackPending=true;ready=false;busy=false;eyes.reset();hands=[];handsTime=-Infinity;motion.reset();if(!space)finish()
  clearTimeout(deadline);worker?.terminate();worker=undefined
  const token=++attempt
  console.warn('[BLINK SCAN] 호환 추적 모드',reason)
  try{
   const {JumadeungTracker}=await import('./jumadeung-tracker')
   const next=new JumadeungTracker();tracker=next
   await next.init(new URL(import.meta.env.BASE_URL,location.href).href)
   if(disposed||token!==attempt){next.close();return}
   ready=true
  }catch(error){console.error('[BLINK SCAN] 추적을 준비하지 못했습니다.',error);tracker?.close();tracker=undefined}
  finally{fallbackPending=false}
 }
 function prepareTracking(){
  const token=++attempt
  try{
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function')throw Error('Worker capture unavailable')
   worker=new Worker(new URL('./jumadeung-tracking.worker.ts',import.meta.url),{type:'module'})
   deadline=setTimeout(()=>{void fallback(Error('Tracking initialization timed out'))},20000)
   worker.onmessage=({data})=>{
    if(disposed||token!==attempt)return
    if(data.type==='ready'){clearTimeout(deadline);ready=true}
    else if(data.type==='tracking')receive(data,data.time)
    else if(data.type==='error')void fallback(Error(data.message))
   }
   worker.onerror=event=>{void fallback(Error(event.message))}
   worker.postMessage({type:'init',base:new URL(import.meta.env.BASE_URL,location.href).href})
  }catch(error){void fallback(error)}
 }
 function track(time:number){
  if(busy&&time-lastCapture>5000){void fallback(Error('Tracking frame timed out'));return}
  // One in-flight frame, downsampled only for inference. Rendering keeps the original video.
  if(!ready||busy||video.readyState<2||time-lastCapture<(worker?50:83)||video.currentTime===lastVideo)return
  busy=true;lastCapture=time;lastVideo=video.currentTime
  const includeHands=space||scan.active||eyes.isClosing||eyes.closed
  if(worker){
   const token=attempt,width=Math.min(video.videoWidth,640),height=Math.round(video.videoHeight*width/video.videoWidth)
   const fromCanvas=()=>{
    if(trackingCanvas.width!==width||trackingCanvas.height!==height){trackingCanvas.width=width;trackingCanvas.height=height}
    trackingCtx.drawImage(video,0,0,width,height)
    return createImageBitmap(trackingCanvas)
   }
   const capture=async()=>{
    if(canvasCapture)return fromCanvas()
    try{return await createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'})}
    catch{if(disposed||token!==attempt)throw Error('Closed capture');canvasCapture=true;return fromCanvas()}
   }
   capture().then(bitmap=>{
    if(disposed||token!==attempt||!worker){bitmap.close();return}
    try{worker.postMessage({type:'frame',frame:bitmap,time,includeHands},[bitmap])}catch(error){bitmap.close();throw error}
   }).catch(error=>{if(!disposed&&token===attempt){busy=false;void fallback(error)}})
  }else if(tracker){
   try{
    const width=Math.min(video.videoWidth,640),height=Math.round(video.videoHeight*width/video.videoWidth)
    if(trackingCanvas.width!==width||trackingCanvas.height!==height){trackingCanvas.width=width;trackingCanvas.height=height}
    trackingCtx.drawImage(video,0,0,width,height)
    receive(tracker.detect(trackingCanvas,time,width,height,includeHands),time)
   }
   catch(error){ready=false;busy=false;eyes.reset();if(!space)finish();console.error('[BLINK SCAN] 추적 중단',error)}
  }else busy=false
 }
 function watchFrames(){
  if(!frameCallbacks||frameRequest||disposed||suspended||!running)return
  try{frameRequest=video.requestVideoFrameCallback(()=>{frameRequest=0;frameSerial++;watchFrames()})}
  catch{frameCallbacks=false;frameRequest=0}
 }
 function cancelFrames(){
  if(frameRequest&&typeof video.cancelVideoFrameCallback==='function')video.cancelVideoFrameCallback(frameRequest)
  frameRequest=0
 }
 function render(time:number){
  raf=0
  if(disposed||!running||suspended)return
  if(document.hidden){suspend();return}
  if(video.readyState>=2){
   track(time)
   if(photoUntil>time){raf=requestAnimationFrame(render);return}
   if(photoUntil){photoUntil=0;live()}
   const scanRequested=space||eyes.isClosed(time)
   if(scanRequested){
    const begun=!scan.active&&scan.begin(video,time)
    const visibleHands=time-handsTime<=HAND_SETTINGS.staleMs?hands:[]
    const fresh=!frameCallbacks||frameSerial!==lastDrawnFrame
    const changed=(fresh||begun)&&scan.tick(video,time,motion.value(time),visibleHands,handsTime)
    if(fresh||begun)lastDrawnFrame=frameSerial
    if(begun||changed){scan.drawTo(ctx);canvas.hidden=false;host.dataset.mode='scan'}
   }else if(scan.active)finish()
  }else if(scan.active)release()
  raf=requestAnimationFrame(render)
 }
 async function start(){
  if(disposed||starting||running)return
  starting=true;const token=++generation
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires a secure context')
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:false})
   if(disposed||token!==generation){next.getTracks().forEach(track=>track.stop());return}
   stream=next;video.srcObject=next;await video.play()
   if(disposed||token!==generation)return
   running=true;suspended=false;host.dataset.camera='ready';resize();prepareTracking()
   frameCallbacks=typeof video.requestVideoFrameCallback==='function';lastDrawnFrame=-1;watchFrames()
   if(document.hidden)suspend();else raf=requestAnimationFrame(render)
   next.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{
    if(disposed)return
    running=false;cancelAnimationFrame(raf);raf=0;cancelFrames();release();ready=false;attempt++;clearTimeout(deadline);worker?.terminate();worker=undefined;tracker?.close();tracker=undefined
    stream?.getTracks().forEach(t=>t.stop());stream=undefined;host.dataset.camera='ended'
    // Preserve the photograph, but keep the same three-second presentation on camera loss.
    if(photoUntil)setTimeout(()=>{if(!disposed&&!running){photoUntil=0;live()}},PHOTO_HOLD_MS)
   }))
  }catch(error){
   stream?.getTracks().forEach(track=>track.stop());stream=undefined;video.srcObject=null;release();host.dataset.camera='error'
   console.error('[BLINK SCAN] 카메라 권한을 확인한 뒤 화면을 클릭해 다시 시도하세요.',error)
  }finally{starting=false}
 }
 function isEditing(event:KeyboardEvent){const target=event.target as HTMLElement|null;return target?.isContentEditable||!!target?.closest('input,textarea,select,button,a')}
 function keydown(event:KeyboardEvent){
  if(isEditing(event))return
  if(event.code==='Space'){event.preventDefault();space=true;if(!running)void start()}
  if(event.code==='KeyS'&&lastScan&&!event.altKey){event.preventDefault();if(!event.repeat)saveLastJumadeungScan()}
 }
 function keyup(event:KeyboardEvent){if(event.code==='Space'&&space){event.preventDefault();space=false;eyes.reset();finish()}}
 function click(event:Event){if((event.target as HTMLElement).closest('button'))return;if(!running)void start();else if(video.paused)void video.play().catch(console.error)}
 function suspend(){
  if(suspended)return
  suspended=true;cancelAnimationFrame(raf);raf=0;cancelFrames();release();video.pause()
  stream?.getVideoTracks().forEach(track=>{track.enabled=false})
 }
 function resume(){
  if(disposed||document.hidden||!running||!suspended)return
  suspended=false;eyes.reset();lastVideo=-1;lastDrawnFrame=-1
  stream?.getVideoTracks().forEach(track=>{track.enabled=true})
  void video.play().catch(()=>{/* A user tap can resume playback in restricted WebViews. */})
  watchFrames();if(!raf)raf=requestAnimationFrame(render)
 }
 function visibility(){if(document.hidden)suspend();else resume()}
 function pagehide(event:PageTransitionEvent){if(event.persisted)suspend();else dispose()}
 function pageshow(event:PageTransitionEvent){if(event.persisted)resume()}
 function dispose(){
  if(disposed)return
  disposed=true;running=false;generation++;attempt++;cancelAnimationFrame(raf);cancelAnimationFrame(resizeRaf);cancelFrames();clearTimeout(deadline);finish(false)
  worker?.terminate();tracker?.close();stream?.getTracks().forEach(track=>track.stop());video.pause();video.srcObject=null;scan.dispose()
  trackingCanvas.width=trackingCanvas.height=1
  window.removeEventListener('resize',requestResize);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',release);window.removeEventListener('pagehide',pagehide);window.removeEventListener('pageshow',pageshow)
  document.removeEventListener('visibilitychange',visibility);host.removeEventListener('click',click)
 }
 window.addEventListener('resize',requestResize);window.addEventListener('keydown',keydown,{passive:false});window.addEventListener('keyup',keyup,{passive:false});window.addEventListener('blur',release);window.addEventListener('pagehide',pagehide);window.addEventListener('pageshow',pageshow)
 document.addEventListener('visibilitychange',visibility);host.addEventListener('click',click)
 resize();void start()
 return dispose
}
