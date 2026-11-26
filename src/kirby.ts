import './kirby.css'
import * as THREE from 'three'
import { KirbyBackground } from './kirby-background'
import { createKirby } from './kirby-model'
import { createKirbyHud } from './kirby-hud'
import { placeSticker, stickerRect, stickerUV } from './kirby-stickers'
import type { StickerPlacement, StickerRect } from './kirby-stickers'
import { selectAt, screenToCamera, overlaps } from './kirby-target'
import type { Selection } from './kirby-target'
import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'

document.title='KIRBY'
document.body.className='kirby-body'
document.querySelector<HTMLDivElement>('#app')!.innerHTML=`<main class="kirby-stage"><video autoplay playsinline muted></video><canvas class="kirby-background"></canvas><div class="kirby-3d"></div><canvas class="kirby-person"></canvas><div class="kirby-aim" aria-hidden="true"></div><div class="kirby-intro"><span>✦ READY FOR ADVENTURE ✦</span><h1>KIRBY</h1><p>조준하고 클릭해 흡입! 다시 클릭하면 스티커!</p><button type="button">카메라 시작하기 ➜</button><small>붙인 스티커도 다시 흡입할 수 있어요</small></div><div class="kirby-hud"><canvas aria-label="KIRBY 체력, ENEMY 게이지, 목숨 3" role="img"></canvas></div><button class="kirby-restore" type="button" hidden>다시 나타나기</button><output class="kirby-status" aria-live="polite"></output></main>`
const stage=document.querySelector<HTMLElement>('.kirby-stage')!,video=stage.querySelector<HTMLVideoElement>('video')!
const intro=stage.querySelector<HTMLElement>('.kirby-intro')!,hud=stage.querySelector<HTMLElement>('.kirby-hud')!
const startButton=intro.querySelector<HTMLButtonElement>('button')!,restore=stage.querySelector<HTMLButtonElement>('.kirby-restore')!
const status=stage.querySelector<HTMLOutputElement>('.kirby-status')!,aim=stage.querySelector<HTMLElement>('.kirby-aim')!
const paintHud=createKirbyHud(hud.querySelector('canvas')!);paintHud()
const backgroundCanvas=stage.querySelector<HTMLCanvasElement>('.kirby-background')!,backgroundCtx=backgroundCanvas.getContext('2d')!
const personCanvas=stage.querySelector<HTMLCanvasElement>('.kirby-person')!,personCtx=personCanvas.getContext('2d')!
const frame=document.createElement('canvas'),frameCtx=frame.getContext('2d',{willReadFrequently:true})!
const fill=document.createElement('canvas'),fillCtx=fill.getContext('2d')!
const composite=document.createElement('canvas'),compositeCtx=composite.getContext('2d')!
const cutout=document.createElement('canvas'),cutCtx=cutout.getContext('2d')!
const maskCanvas=document.createElement('canvas'),maskCtx=maskCanvas.getContext('2d')!
const snapshot=document.createElement('canvas'),snapshotCtx=snapshot.getContext('2d')!
const background=new KirbyBackground()
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace
stage.querySelector('.kirby-3d')!.append(renderer.domElement)
const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-5,5,5,-5,.1,100)
camera.position.set(0,0,15);camera.lookAt(0,0,0)
scene.add(new THREE.HemisphereLight(0xffffff,0x9e5571,2.2))
const light=new THREE.DirectionalLight(0xffffff,2.4);light.position.set(-3,7,10);scene.add(light)
const model=createKirby();scene.add(model.group)
let width=1,height=1,pixelScale=1,worldWidth=10,x=0,vx=.8,filled=0,previous=0,raf=0
let stream:MediaStream|undefined,segmenter:ImageSegmenter|undefined,worker:Worker|undefined
let active=false,starting=false,objectReady=false,objectFailed=false,objectBusy=false,generation=0,selectionId=0
let lastTrack=0,lastVideo=-1,human:Selection|undefined,objectTimeout:ReturnType<typeof setTimeout>|undefined
let phase:'idle'|'selecting'|'inhale'|'full'|'fire'='idle',phaseStart=0
let pointer={x:0,y:0},mouth={x:0,y:0},shot={x:0,y:0}
let activeItem:Removed|undefined,inhaleOrigin:StickerRect|undefined
type Removed={selection:Selection;kind:'person'|'object';image:HTMLCanvasElement;stickerImage:HTMLCanvasElement;alpha:Uint8ClampedArray;bounds:Selection['bounds'];sticker?:StickerPlacement}
const removed:Removed[]=[]
const trackW=256,trackH=144
function say(text:string){if(status.textContent!==text)status.textContent=text}
function resize(){
 width=stage.clientWidth;height=stage.clientHeight;pixelScale=height/10;worldWidth=width/pixelScale
 const dpr=Math.min(devicePixelRatio||1,1.5);renderer.setPixelRatio(dpr);renderer.setSize(width,height)
 for(const [canvas,ctx]of [[backgroundCanvas,backgroundCtx],[personCanvas,personCtx]] as const){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
 camera.left=-worldWidth/2;camera.right=worldWidth/2;camera.updateProjectionMatrix()
 if(!pointer.x&&!pointer.y)pointer={x:width/2,y:height/2};moveAim(pointer.x,pointer.y)
}
function moveAim(px:number,py:number){pointer={x:Math.max(0,Math.min(width,px)),y:Math.max(0,Math.min(height-hud.offsetHeight,py))};aim.style.left=pointer.x+'px';aim.style.top=pointer.y+'px'}
window.addEventListener('resize',resize);resize()
function cover(){const scale=Math.max(width/video.videoWidth,height/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;return{x:(width-w)/2,y:(height-h)/2,w,h}}
function resample(selection:Selection):Selection {
 const values=new Float32Array(trackW*trackH)
 for(let y=0;y<trackH;y++)for(let x=0;x<trackW;x++)values[y*trackW+x]=selection.values[Math.min(selection.height-1,Math.floor(y*selection.height/trackH))*selection.width+Math.min(selection.width-1,Math.floor(x*selection.width/trackW))]
 return {...selection,values,width:trackW,height:trackH}
}
function union(){const values=new Float32Array(trackW*trackH);for(const item of removed)for(let i=0;i<values.length;i++)if(item.selection.values[i])values[i]=1;return values}
async function setupPeople(){
 const base=new URL(import.meta.env.BASE_URL,location.href).href,files=await FilesetResolver.forVisionTasks(base+'mediapipe',true)
 const loader=await import(/* @vite-ignore */ files.wasmLoaderPath);Object.assign(globalThis,{ModuleFactory:loader.default})
 return ImageSegmenter.createFromOptions({...files,wasmLoaderPath:''},{canvas:document.createElement('canvas'),baseOptions:{modelAssetPath:base+'mediapipe/selfie_segmenter_landscape.tflite',delegate:'CPU'},runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false})
}
function setupObjects(token:number){
 try{
 worker=new Worker(new URL('./kirby-object.worker.ts',import.meta.url),{type:'module'})
 worker.onmessage=({data})=>{
  if(token!==generation)return
  if(data.type==='ready'){objectReady=true;objectFailed=false;return}
  if(data.type==='error'&&data.id===undefined){objectFailed=true;return}
  if(data.id!==selectionId)return
  clearTimeout(objectTimeout);objectBusy=false
  if(data.type==='selection'&&data.selection){capture(resample(data.selection),'object',snapshot);return}
  phase='idle';say(data.type==='error'?'사물 인식을 사용할 수 없어요. 사람을 조준해 주세요.':'대상 중앙을 조준해서 다시 클릭해 주세요.')
 }
 worker.onerror=()=>{objectReady=false;objectFailed=true;objectBusy=false;if(phase==='selecting'){phase='idle';say('사물 인식을 사용할 수 없어요. 사람을 조준해 주세요.')}}
 worker.postMessage({type:'init',base:new URL(import.meta.env.BASE_URL,location.href).href})
 }catch{objectReady=false;objectFailed=true}
}
function track(time:number){
 if(!segmenter||video.readyState<2||video.currentTime===lastVideo||time-lastTrack<(removed.length?110:200))return
 lastTrack=time;lastVideo=video.currentTime
 try{segmenter.segmentForVideo(video,time,result=>{
 const mask=result.confidenceMasks?.[0];if(!mask)return
 const raw:Selection={values:mask.getAsFloat32Array().slice(),width:mask.width,height:mask.height,cx:.5,cy:.5,bounds:{x:0,y:0,width:1,height:1}}
 human=resample(raw)
 for(const item of removed)if(item.kind==='person'){
  const next=selectAt(human.values,trackW,trackH,item.selection.cx,item.selection.cy,8)
  if(next&&overlaps(item.selection,next))item.selection=next
 }
 compose()
 })}catch(error){console.warn('[KIRBY] tracking',error)}
}
function compose(){
 if(video.readyState<2)return
 if(frame.width!==trackW){frame.width=trackW;frame.height=trackH;fill.width=trackW;fill.height=trackH}
 frameCtx.setTransform(-1,0,0,1,trackW,0);frameCtx.drawImage(video,0,0,trackW,trackH);frameCtx.setTransform(1,0,0,1,0,0)
 const pixels=frameCtx.getImageData(0,0,trackW,trackH),selection=union()
 // Other people are excluded as background donors, but remain visible in the final composite.
 const exclude=selection.slice();if(human)for(let i=0;i<exclude.length;i++)exclude[i]=Math.max(exclude[i],human.values[i])
 const output=background.update(pixels.data,selection,trackW,trackH,4,false,exclude)
 const image=fillCtx.createImageData(trackW,trackH);image.data.set(output);fillCtx.putImageData(image,0,0)
 if(composite.width!==video.videoWidth||composite.height!==video.videoHeight){composite.width=video.videoWidth;composite.height=video.videoHeight}
 compositeCtx.setTransform(-1,0,0,1,composite.width,0);compositeCtx.drawImage(video,0,0,composite.width,composite.height);compositeCtx.setTransform(1,0,0,1,0,0);compositeCtx.drawImage(fill,0,0,composite.width,composite.height)
}
function capture(selection:Selection,kind:Removed['kind'],image:CanvasImageSource){
 if(removed.some(item=>overlaps(item.selection,selection))){phase='idle';say('이미 흡입한 대상이에요. 다른 대상을 조준해 주세요.');return}
 const img=maskCtx.createImageData(selection.width,selection.height)
 for(let i=0;i<selection.values.length;i++){img.data[i*4]=255;img.data[i*4+1]=255;img.data[i*4+2]=255;img.data[i*4+3]=selection.values[i]>.35?255:0}
 maskCanvas.width=selection.width;maskCanvas.height=selection.height;maskCtx.putImageData(img,0,0)
 cutout.width=video.videoWidth;cutout.height=video.videoHeight
 cutCtx.setTransform(-1,0,0,1,cutout.width,0);cutCtx.drawImage(image,0,0,cutout.width,cutout.height);cutCtx.globalCompositeOperation='destination-in';cutCtx.drawImage(maskCanvas,0,0,cutout.width,cutout.height);cutCtx.globalCompositeOperation='source-over';cutCtx.setTransform(1,0,0,1,0,0)
 const bounds={...selection.bounds,x:1-selection.bounds.x-selection.bounds.width}
 const sx=Math.max(0,Math.floor(bounds.x*cutout.width)),sy=Math.max(0,Math.floor(bounds.y*cutout.height))
 const sw=Math.min(cutout.width-sx,Math.ceil(bounds.width*cutout.width)),sh=Math.min(cutout.height-sy,Math.ceil(bounds.height*cutout.height))
 const imageCanvas=document.createElement('canvas'),ratio=Math.min(1,512/Math.max(sw,sh))
 imageCanvas.width=Math.max(1,Math.round(sw*ratio));imageCanvas.height=Math.max(1,Math.round(sh*ratio))
 const context=imageCanvas.getContext('2d')!;context.drawImage(cutout,sx,sy,sw,sh,0,0,imageCanvas.width,imageCanvas.height)
 const stickerImage=document.createElement('canvas');stickerImage.width=imageCanvas.width+16;stickerImage.height=imageCanvas.height+16
 const stickerContext=stickerImage.getContext('2d')!
 // Cache an opaque white contour once. The frozen source photograph is never updated by tracking.
 for(let i=0;i<16;i++){const a=i*Math.PI/8;stickerContext.drawImage(imageCanvas,8+Math.cos(a)*5,8+Math.sin(a)*5)}
 stickerContext.globalCompositeOperation='source-in';stickerContext.fillStyle='#fffdf5';stickerContext.fillRect(0,0,stickerImage.width,stickerImage.height)
 stickerContext.globalCompositeOperation='source-over';stickerContext.drawImage(imageCanvas,8,8)
 const item:Removed={selection,kind,image:imageCanvas,stickerImage,alpha:stickerContext.getImageData(0,0,stickerImage.width,stickerImage.height).data,bounds}
 removed.push(item);if(kind==='object')background.reset()
 activeItem=item;inhaleOrigin=undefined;phase='inhale';phaseStart=performance.now();restore.hidden=false;paintHud(true);compose();say('흡입 중! 다시 클릭하면 스티커로 뱉어요.')
}
async function interact(event:PointerEvent){
 if(!active||(event.target as Element).closest('button,nav,.kirby-hud,.kirby-intro'))return
 moveAim(event.clientX,event.clientY)
 if(phase==='full'){
  if(!activeItem)return
  activeItem.sticker=placeSticker(activeItem.stickerImage.width/activeItem.stickerImage.height,width,height-hud.offsetHeight,removed.filter(item=>item!==activeItem&&item.sticker).map(item=>getStickerRect(item)))
  shot={...mouth};phase='fire';phaseStart=performance.now();paintHud();say('스티커가 붙어요! 다른 대상이나 붙인 스티커를 조준해 보세요.');return
 }
 if(phase!=='idle'||objectBusy)return
 const existing=hitSticker(pointer.x,pointer.y)
 if(existing){activeItem=existing;inhaleOrigin=getStickerRect(existing);existing.sticker=undefined;phase='inhale';phaseStart=performance.now();paintHud(true);say('선택한 스티커를 다시 흡입해요!');return}
 if(removed.length>=24){say('다시 나타나기를 눌러 스티커를 정리해 주세요.');return}
 const point=screenToCamera(pointer.x,pointer.y,width,height,video.videoWidth,video.videoHeight)
 track(performance.now())
 const selection=human&&selectAt(human.values,trackW,trackH,point.x,point.y,2)
 if(selection){capture(selection,'person',video);return}
 if(!objectReady||!worker){say(objectFailed?'사물 인식을 사용할 수 없어요. 페이지를 새로고침해 주세요.':'사물 인식을 준비하고 있어요. 잠시 후 다시 클릭해 주세요.');return}
 phase='selecting';objectBusy=true;say('조준한 대상의 윤곽을 찾고 있어요…')
 snapshot.width=video.videoWidth;snapshot.height=video.videoHeight;snapshotCtx.drawImage(video,0,0)
 const id=++selectionId,token=generation
 try{
  const bitmap=await createImageBitmap(snapshot)
  if(token!==generation||id!==selectionId||!worker){bitmap.close();return}
  worker.postMessage({type:'select',frame:bitmap,x:point.x,y:point.y,id},[bitmap])
  objectTimeout=setTimeout(()=>{if(id===selectionId){selectionId++;objectBusy=false;phase='idle';say('인식이 지연됐어요. 다시 조준해 주세요.')}},12000)
 }catch{objectBusy=false;phase='idle';say('대상을 다시 조준해 주세요.')}
}
stage.addEventListener('pointermove',event=>{if(!(event.target as Element).closest('button,nav,.kirby-hud'))moveAim(event.clientX,event.clientY)})
stage.addEventListener('pointerdown',interact)
function getStickerRect(item:Removed){return stickerRect(item.sticker!,item.stickerImage.width/item.stickerImage.height,width,height-hud.offsetHeight)}
function hitSticker(px:number,py:number){
 for(let i=removed.length-1;i>=0;i--){const item=removed[i];if(!item.sticker)continue
  const uv=stickerUV(getStickerRect(item),px,py)
  if(uv.u<0||uv.v<0||uv.u>=1||uv.v>=1)continue
  const at=(Math.floor(uv.v*item.stickerImage.height)*item.stickerImage.width+Math.floor(uv.u*item.stickerImage.width))*4+3
  if(item.alpha[at]>40)return item
 }
}
function paintSticker(image:HTMLCanvasElement,rect:StickerRect,shadow=true){
 personCtx.save();personCtx.translate(rect.x,rect.y);personCtx.rotate(rect.angle)
 if(shadow){personCtx.shadowColor='#29132b55';personCtx.shadowBlur=7;personCtx.shadowOffsetY=3}
 personCtx.drawImage(image,-rect.width/2,-rect.height/2,rect.width,rect.height);personCtx.restore()
}
function drawStickers(){for(const item of removed)if(item.sticker&&!(item===activeItem&&phase==='fire'))paintSticker(item.stickerImage,getStickerRect(item))}
function drawFlight(progress:number,firing:boolean){
 const item=activeItem;if(!item)return
 if(firing&&item.sticker){
  const rect=getStickerRect(item),t=Math.min(1,progress),e=1-(1-t)**3
  const pop=t>.8?1+Math.sin((t-.8)/.2*Math.PI)*.07:1
  paintSticker(item.stickerImage,{x:shot.x+(rect.x-shot.x)*e,y:shot.y+(rect.y-shot.y)*e-Math.sin(t*Math.PI)*65,width:rect.width*(.15+.85*e)*pop,height:rect.height*(.15+.85*e)*pop,angle:rect.angle*e})
 }else{
  const c=cover(),rect=inhaleOrigin||{x:c.x+(item.bounds.x+item.bounds.width/2)*c.w,y:c.y+(item.bounds.y+item.bounds.height/2)*c.h,width:item.bounds.width*c.w,height:item.bounds.height*c.h,angle:0}
  const t=Math.min(1,progress/.85),e=t*t*(3-2*t),scale=1-e*.98
  personCtx.save();personCtx.globalAlpha=1-Math.pow(e,7)
  paintSticker(inhaleOrigin?item.stickerImage:item.image,{x:rect.x+(mouth.x-rect.x)*e,y:rect.y+(mouth.y-rect.y)*e,width:rect.width*scale,height:rect.height*scale,angle:rect.angle*(1-e)},false)
  personCtx.restore()
 }
}
function render(time:number){
 if(!active)return
 if(document.hidden){previous=time;raf=requestAnimationFrame(render);return}
 const dt=Math.min(.05,(time-(previous||time))/1000);previous=time
 let progress=(time-phaseStart)/(phase==='fire'?900:1600)
 if(phase==='inhale'&&progress>=1){phase='full';say('다시 클릭하면 스티커로 뱉어요!')}
 if(phase==='fire'&&progress>=1){phase='idle';activeItem=undefined;inhaleOrigin=undefined;say('조준하고 클릭해 흡입! 붙인 스티커도 다시 흡입할 수 있어요.')}
 const inhale=phase==='inhale',fire=phase==='fire'
 filled+=((phase==='full'||inhale&&progress>.85?1:0)-filled)*(1-Math.exp(-dt*10))
 if(!inhale&&!fire){x+=vx*dt*(1-filled*.6);const bound=Math.max(.1,worldWidth/2-1.6);if(Math.abs(x)>bound){vx=-vx;x=Math.max(-bound,Math.min(bound,x))}}
 const y=-5+hud.offsetHeight/pixelScale+1.08+filled*.38+Math.abs(Math.sin(time*.009))*.06
 model.group.position.set(x,y,0);model.group.rotation.y=Math.max(-.45,Math.min(.45,(pointer.x-width/2-x*pixelScale)/width));model.group.rotation.z=Math.sin(time*.009)*.025
 mouth={x:width/2+x*pixelScale,y:height/2-(y-.25)*pixelScale}
 model.update(time,inhale?Math.min(1,progress*8,(1-progress)*8):fire?Math.max(0,1-progress*3):0,filled)
 track(time)
 backgroundCtx.clearRect(0,0,width,height)
 if(removed.length&&composite.width){const c=cover();backgroundCtx.drawImage(composite,c.x,c.y,c.w,c.h)}
 personCtx.clearRect(0,0,width,height)
 drawStickers()
 if(inhale||fire)drawFlight(progress,fire)
 renderer.render(scene,camera);raf=requestAnimationFrame(render)
}
restore.onclick=()=>{
 selectionId++;clearTimeout(objectTimeout);for(const item of removed){item.image.width=item.image.height=1;item.stickerImage.width=item.stickerImage.height=1}removed.length=0;activeItem=undefined;inhaleOrigin=undefined;phase='idle';objectBusy=false;restore.hidden=true;paintHud();background.reset();backgroundCtx.clearRect(0,0,width,height);personCtx.clearRect(0,0,width,height);say('조준하고 클릭해 흡입! 다시 클릭하면 스티커로 뱉어요!')
}
startButton.onclick=async()=>{
 if(starting)return;starting=true;startButton.disabled=true;say('카메라와 인식을 준비하고 있어요…');const token=++generation
 try{
  const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false})
  if(token!==generation){next.getTracks().forEach(t=>t.stop());return}stream=next;video.srcObject=stream;await video.play()
  active=true;intro.hidden=true;previous=0;raf=requestAnimationFrame(render)
  const nextSegmenter=await setupPeople();if(token!==generation){nextSegmenter.close();return}segmenter=nextSegmenter;setupObjects(token);say('조준하고 클릭해 사람을 흡입! 다시 클릭하면 스티커로 뱉어요!')
 }catch(error){console.error('[KIRBY]',error);say('카메라 또는 인식을 시작하지 못했어요. 다시 시작해 주세요.');active=false;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());intro.hidden=false}
 finally{starting=false;startButton.disabled=false}
}
window.addEventListener('pagehide',()=>{generation++;selectionId++;active=false;clearTimeout(objectTimeout);cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());segmenter?.close();worker?.terminate();background.reset();model.dispose();renderer.dispose()})
