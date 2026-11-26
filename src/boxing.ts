import './boxing.css'
import {BoxingArena,PunchDetector,faceTarget,BOXING_RULES} from './boxing-engine'
import type {BoxingHand,FaceTarget,BoxingEvent,Point3} from './boxing-engine'
import {BoxingView} from './boxing-view'
import {BoxingAudio} from './boxing-audio'
import {FistTracker,handIsCurrent} from './boxing-hands'
import {decodeBoxing} from './boxing-protocol'
import type {BoxingPacket} from './boxing-protocol'
import type {BoxingTracker} from './boxing-tracker'

document.title='BOXING';document.body.className='boxing-body'
document.querySelector<HTMLDivElement>('#app')!.innerHTML=`<main class="boxing-stage" data-active="false">
 <video class="boxing-video" autoplay playsinline muted aria-label="좌우 반전 실시간 카메라"></video><canvas class="boxing-canvas" aria-label="3D 복싱과 얼굴 피격 효과"></canvas><div class="boxing-shade"></div>
 <div class="boxing-hud"><section class="boxing-health"><header><span>YOU</span><span class="boxing-player-hp">100</span></header><meter class="boxing-player-meter" min="0" max="100" value="100" aria-label="내 체력"></meter></section><div class="boxing-score"><span>SCORE</span><strong>0</strong></div><section class="boxing-health"><header><span>RIVAL</span><span class="boxing-rival-hp">100</span></header><meter class="boxing-rival-meter" min="0" max="100" value="100" aria-label="상대 체력"></meter></section></div>
 <div class="boxing-warning" aria-hidden="true"></div><div class="boxing-callout" role="status" aria-live="polite"></div>
 <div class="boxing-bottom"><div><p class="boxing-brand">BOXING</p><p class="boxing-hint">얼굴과 어깨, 양손이 화면에 보이도록 서 주세요.</p></div><div class="boxing-controls"><button class="boxing-sound" type="button" aria-pressed="false">소리 켜짐</button><button class="boxing-stop" type="button">종료</button></div></div>
 <section class="boxing-intro"><small>INTERACTIVE LAB · CAMERA COMBAT</small><h1>BOXING</h1><p>주먹을 쥐고 카메라 방향으로 빠르게 뻗으세요.<br>빨간 글러브가 다가오면 머리를 좌우로 움직여 피하세요.<br>얼굴과 상체, 양손이 함께 보이면 준비 완료.</p><button class="boxing-start" type="button">카메라로 시작</button><div class="boxing-status" role="status">카메라 권한을 허용해 주세요. 영상은 이 기기에서만 처리됩니다.</div><button class="boxing-cancel" type="button" hidden>카메라 끄기</button></section>
</main>`
const host=document.querySelector<HTMLElement>('.boxing-stage')!,video=host.querySelector<HTMLVideoElement>('video')!,canvas=host.querySelector<HTMLCanvasElement>('canvas')!
const intro=host.querySelector<HTMLElement>('.boxing-intro')!,startButton=host.querySelector<HTMLButtonElement>('.boxing-start')!,status=host.querySelector<HTMLElement>('.boxing-status')!
const hint=host.querySelector<HTMLElement>('.boxing-hint')!,callout=host.querySelector<HTMLElement>('.boxing-callout')!,warning=host.querySelector<HTMLElement>('.boxing-warning')!
const soundButton=host.querySelector<HTMLButtonElement>('.boxing-sound')!,stopButton=host.querySelector<HTMLButtonElement>('.boxing-stop')!
const cancelButton=host.querySelector<HTMLButtonElement>('.boxing-cancel')!
const score=host.querySelector<HTMLElement>('.boxing-score strong')!,playerHP=host.querySelector<HTMLElement>('.boxing-player-hp')!,rivalHP=host.querySelector<HTMLElement>('.boxing-rival-hp')!
const playerMeter=host.querySelector<HTMLMeterElement>('.boxing-player-meter')!,rivalMeter=host.querySelector<HTMLMeterElement>('.boxing-rival-meter')!
const arena=new BoxingArena(),punches=new PunchDetector(),fists=new FistTracker(),audio=new BoxingAudio(),capture=document.createElement('canvas'),captureContext=capture.getContext('2d',{alpha:false})!
let view:BoxingView|undefined,worker:Worker|undefined,tracker:BoxingTracker|undefined,stream:MediaStream|undefined
let running=false,starting=false,disposed=false,suspended=false,trackingReady=false,busy=false,fallbackBusy=false,canvasCapture=false
let generation=0,trackingAttempt=0,raf=0,resizeRaf=0,lastCapture=0,lastVideo=-1,faceTime=-Infinity,poseTime=-Infinity,calloutUntil=0,lastWhoosh=-Infinity
let initializationTimer:ReturnType<typeof setTimeout>|undefined,startResolve:(()=>void)|undefined,startReject:((error:unknown)=>void)|undefined
let facePoints:Point3[]=[],hands:BoxingHand[]=[],pose:Point3[]=[],face:FaceTarget|undefined
let bodyFaceSpan:number|undefined,bodyScaleTime=-Infinity
function setText(element:HTMLElement,text:string){if(element.textContent!==text)element.textContent=text}
function hud(){setText(score,String(arena.score).padStart(3,'0'));setText(playerHP,String(arena.playerHP));setText(rivalHP,String(arena.rivalHP));if(playerMeter.value!==arena.playerHP)playerMeter.value=arena.playerHP;if(rivalMeter.value!==arena.rivalHP)rivalMeter.value=arena.rivalHP}
function resize(){
 resizeRaf=0;view?.resize(host.clientWidth,host.clientHeight)
 if(running){face=faceTarget(facePoints,video.videoWidth,video.videoHeight,host.clientWidth,host.clientHeight,faceTime);arena.pause(performance.now())}
}
function requestResize(){if(!resizeRaf)resizeRaf=requestAnimationFrame(resize)}
function showCallout(text:string,kind:string,time:number){setText(callout,text);callout.dataset.kind=kind;callout.dataset.visible='true';calloutUntil=time+620}
function process(events:BoxingEvent[],time:number){
 for(const event of events){
  if(event.type==='strike'){showCallout(arena.combo>1?`${arena.combo} COMBO`:'CLEAN HIT','strike',time);audio.play('strike')}
  if(event.type==='hit'&&event.side&&event.point){view?.hit(event.side,time,event.point);showCallout('HIT','hit',time);audio.play('hit')}
  if(event.type==='dodge'){showCallout('DODGE','dodge',time);audio.play('dodge')}
  if(event.type==='win'||event.type==='lose'){
   intro.hidden=false;host.dataset.active='false';intro.querySelector('h1')!.textContent=event.type==='win'?'K.O.':'ROUND OVER'
   startButton.textContent='다시 경기';status.textContent=`SCORE ${arena.score} · 회피 ${arena.dodges}회`;startButton.disabled=false
  }
 }
 hud()
}
function receive(packet:BoxingPacket,complete=true){
 if(complete)busy=false
 const now=performance.now()
 if(disposed||suspended||document.hidden||now-packet.time>BOXING_RULES.maxTrackingLatencyMs)return
 const decoded=decodeBoxing(packet);facePoints=decoded.face;hands=fists.update(decoded.hands,packet.time,video.videoWidth,video.videoHeight,now);pose=decoded.pose;faceTime=packet.faceTime??packet.time;poseTime=packet.poseTime
 face=faceTarget(facePoints,video.videoWidth,video.videoHeight,host.clientWidth,host.clientHeight,faceTime)
 if(face&&now-face.time<BOXING_RULES.staleMs){
  const scale=Math.max(host.clientWidth/video.videoWidth,host.clientHeight/video.videoHeight)
  bodyFaceSpan=face.width/(video.videoWidth*scale);bodyScaleTime=face.time
 }
 if(now-packet.time>BOXING_RULES.staleMs){punches.reset();return}
 if(arena.ended||!intro.hidden)return
 for(const punch of punches.update(hands,now-poseTime<450?pose:[],packet.time,video.videoWidth,video.videoHeight,now-bodyScaleTime<700?bodyFaceSpan:undefined)){
  const events=arena.strike(punch,now)
  if(events.some(e=>e.type==='strike'))view?.punch(punch,now)
  process(events,now)
 }
}
async function fallback(reason:unknown,token:number){
 if(fallbackBusy||disposed||token!==generation)return
 fallbackBusy=true;trackingReady=false;busy=false;face=undefined;facePoints=[];hands=[];pose=[];fists.reset();punches.reset();arena.pause(performance.now());clearTimeout(initializationTimer)
 worker?.terminate();worker=undefined;tracker?.close();tracker=undefined;const attempt=++trackingAttempt
 console.warn('[BOXING] 호환 추적 모드',reason)
 try{
  const {BoxingTracker}=await import('./boxing-tracker')
  const next=new BoxingTracker();tracker=next
  await next.init(new URL(import.meta.env.BASE_URL,location.href).href,stage=>{if(token===generation)setText(status,stage)})
  if(disposed||token!==generation||attempt!==trackingAttempt){next.close();return}
  trackingReady=true;startResolve?.();startResolve=startReject=undefined
 }catch(error){
  if(token!==generation)return
  tracker?.close();tracker=undefined
  if(startReject){startReject(error);startResolve=startReject=undefined}
  else{stop();setText(status,'인식을 다시 시작해 주세요. 카메라와 그래픽 권한을 확인해 주세요.')}
 }finally{fallbackBusy=false}
}
function setupTracking(token:number){
 return new Promise<void>((resolve,reject)=>{
  startResolve=resolve;startReject=reject;const attempt=++trackingAttempt
  try{
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function')throw Error('Worker canvas unavailable')
   worker=new Worker(new URL('./boxing-tracking.worker.ts',import.meta.url),{type:'module'})
   initializationTimer=setTimeout(()=>void fallback(Error('Tracking initialization timed out'),token),30000)
   worker.onmessage=({data})=>{
    if(token!==generation||attempt!==trackingAttempt||disposed)return
    if(data.type==='ready'){clearTimeout(initializationTimer);trackingReady=true;startResolve?.();startResolve=startReject=undefined}
    else if(data.type==='progress')setText(status,data.stage)
    else if(data.type==='tracking')receive(data,false)
    else if(data.type==='frame-done')busy=false
    else if(data.type==='error')void fallback(Error(data.message),token)
   }
   worker.onerror=event=>{void fallback(Error(event.message),token)}
   worker.postMessage({type:'init',base:new URL(import.meta.env.BASE_URL,location.href).href})
  }catch(error){void fallback(error,token)}
 })
}
function track(time:number){
 if(busy&&time-lastCapture>5000){void fallback(Error('Tracking frame timed out'),generation);return}
 if(!trackingReady||busy||video.readyState<2||video.currentTime===lastVideo||time-lastCapture<(worker?45:80))return
 busy=true;lastCapture=time;lastVideo=video.currentTime
 const width=Math.min(640,video.videoWidth),height=Math.max(1,Math.round(video.videoHeight*width/video.videoWidth)),token=generation,attempt=trackingAttempt
 const copy=()=>{if(capture.width!==width||capture.height!==height){capture.width=width;capture.height=height}captureContext.drawImage(video,0,0,width,height)}
 if(worker){
  const bitmap=async()=>{
   if(canvasCapture){copy();return createImageBitmap(capture)}
   try{return await createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'})}
   catch{if(token!==generation)throw Error('Closed capture');canvasCapture=true;copy();return createImageBitmap(capture)}
  }
  void bitmap().then(frame=>{
   if(token!==generation||attempt!==trackingAttempt||!worker){frame.close();return}
   try{worker.postMessage({type:'frame',frame,time},[frame])}catch(error){frame.close();throw error}
  }).catch(error=>{if(token===generation&&attempt===trackingAttempt){busy=false;void fallback(error,token)}})
 }else if(tracker){
  try{copy();receive(tracker.detect(capture,time))}catch(error){busy=false;void fallback(error,token)}
 }else busy=false
}
function render(time:number){
 raf=0;if(!running||disposed||suspended)return
 if(document.hidden){suspend();return}
 track(time)
 const visibleFace=face&&time-face.time<BOXING_RULES.staleMs?face:undefined
 if(!arena.ended&&intro.hidden)process(arena.update(time,visibleFace),time)
 if(arena.attack&&time-arena.attack.started>=BOXING_RULES.windupMs&&lastWhoosh!==arena.attack.started){lastWhoosh=arena.attack.started;audio.play('whoosh')}
 warning.dataset.visible=String(!!arena.attack&&!arena.attack.resolved)
 if(time>calloutUntil)callout.dataset.visible='false'
 const visibleHands=hands.filter(h=>handIsCurrent(h,time)),closed=visibleHands.filter(h=>h.fist).length
 if(closed)setText(hint,`주먹 ${closed}개 인식 · 글러브 착용 중 · 빠르게 앞으로 뻗으세요${visibleFace?'':' · 얼굴도 화면에 비춰 주세요.'}`)
 else setText(hint,visibleHands.length?'손 추적 중 · 손가락을 접어 주먹을 쥐어 주세요.':'손 추적 대기 · 손바닥을 먼저 보여준 뒤 주먹을 쥐어 주세요.')
 view?.render(time,arena,visibleFace,visibleHands)
 raf=requestAnimationFrame(render)
}
async function start(){
 if(disposed||starting)return
 audio.unlock()
 if(running&&trackingReady){arena.round++;arena.reset(performance.now());punches.reset();intro.hidden=true;host.dataset.active='true';hud();return}
 starting=true;startButton.disabled=true;setText(status,'카메라를 연결하고 있어요…');const token=++generation
 try{
  if(!view){view=new BoxingView(video,canvas);resize()}
  if(!navigator.mediaDevices?.getUserMedia)throw Error('HTTPS와 카메라 지원 브라우저가 필요합니다.')
  const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:false})
  if(disposed||token!==generation){next.getTracks().forEach(t=>t.stop());return}
  stream=next;cancelButton.hidden=false;video.srcObject=next;await video.play()
  if(disposed||token!==generation)return
  running=true;suspended=false;lastVideo=-1;lastCapture=0;arena.reset(performance.now());fists.reset();punches.reset();raf=requestAnimationFrame(render)
  next.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(token===generation&&!disposed){stop();setText(status,'카메라 연결이 종료됐어요. 다시 시작해 주세요.')}}))
  await setupTracking(token)
  if(disposed||token!==generation)return
  arena.reset(performance.now());intro.hidden=true;host.dataset.active='true';hud()
  if(document.hidden)suspend()
 }catch(error){
  if(token!==generation||disposed)return
  console.error('[BOXING]',error);stop();setText(status,'카메라 또는 인식을 시작하지 못했어요. HTTPS 연결과 카메라 권한을 확인한 뒤 다시 시작해 주세요.')
 }finally{if(token===generation){starting=false;startButton.disabled=false}}
}
function stop(){
 generation++;trackingAttempt++;running=false;starting=false;trackingReady=false;busy=false;clearTimeout(initializationTimer);cancelAnimationFrame(raf);raf=0
 startReject?.(Error('Boxing session stopped'));startResolve=startReject=undefined
 worker?.terminate();worker=undefined;tracker?.close();tracker=undefined;stream?.getTracks().forEach(t=>t.stop());stream=undefined;video.pause();video.srcObject=null
 face=undefined;facePoints=[];hands=[];pose=[];bodyFaceSpan=undefined;bodyScaleTime=-Infinity;fists.reset();punches.reset();arena.pause(performance.now());audio.suspend()
 intro.hidden=false;host.dataset.active='false';intro.querySelector('h1')!.textContent='BOXING';startButton.textContent='카메라로 시작';startButton.disabled=false;cancelButton.hidden=true;callout.dataset.visible='false';warning.dataset.visible='false'
}
function suspend(){
 if(suspended)return
 suspended=true;cancelAnimationFrame(raf);raf=0;arena.pause(performance.now());fists.reset();punches.reset();face=undefined;hands=[];video.pause();stream?.getVideoTracks().forEach(t=>{t.enabled=false});audio.suspend()
}
function resume(){
 if(disposed||document.hidden||!running||!suspended)return
 suspended=false;lastVideo=-1;faceTime=-Infinity;arena.pause(performance.now());stream?.getVideoTracks().forEach(t=>{t.enabled=true});void video.play().catch(()=>{})
 audio.unlock();if(!raf)raf=requestAnimationFrame(render)
}
function visibility(){if(document.hidden)suspend();else resume()}
function pagehide(event:PageTransitionEvent){if(event.persisted)suspend();else dispose()}
function pageshow(event:PageTransitionEvent){if(event.persisted)resume()}
function contextLost(event:Event){event.preventDefault();stop();view?.dispose();view=undefined;setText(status,'그래픽 연결이 중단됐어요. 잠시 후 다시 시작해 주세요.')}
function dispose(){
 if(disposed)return
 disposed=true;stop();cancelAnimationFrame(resizeRaf);audio.dispose();view?.dispose();view=undefined;capture.width=capture.height=1
 window.removeEventListener('resize',requestResize);window.removeEventListener('pagehide',pagehide);window.removeEventListener('pageshow',pageshow);document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',contextLost)
 startButton.onclick=stopButton.onclick=soundButton.onclick=cancelButton.onclick=null
}
startButton.onclick=()=>void start();stopButton.onclick=()=>{stop();setText(status,'카메라가 꺼졌어요. 다시 시작할 수 있어요.')}
cancelButton.onclick=stopButton.onclick
soundButton.onclick=()=>{audio.unlock();audio.muted=!audio.muted;setText(soundButton,audio.muted?'소리 꺼짐':'소리 켜짐');soundButton.setAttribute('aria-pressed',String(audio.muted))}
window.addEventListener('resize',requestResize);window.addEventListener('pagehide',pagehide);window.addEventListener('pageshow',pageshow);document.addEventListener('visibilitychange',visibility);canvas.addEventListener('webglcontextlost',contextLost)
if(import.meta.hot)import.meta.hot.dispose(dispose)
