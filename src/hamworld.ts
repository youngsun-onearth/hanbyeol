import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { ball,batchHamParts,disposeHam,hamIcon,kinds,makeHam } from './hamworld-model'
import type { HamModel } from './hamworld-model'
import { HamCamera } from './hamworld-camera'
import { createVillage } from './hamworld-village'
import { terrainPoint,terrainNormal } from './hamworld-terrain'
import { districts,directionAt } from './hamworld-network'
import { VillageActivities } from './hamworld-districts'
import './hamworld.css'

document.title='HAM WORLD · 우리의 작은 햄성'
document.body.classList.add('ham-world')
document.querySelector('meta[name="theme-color"]')?.setAttribute('content','#c8e8f5')
document.querySelector<HTMLDivElement>('#app')!.innerHTML=`
<main class="hw-page">
 <div class="hw-grain"></div><div class="hw-orbit hw-orbit-one"></div><div class="hw-orbit hw-orbit-two"></div>
 <header class="hw-header"><a class="hw-logo" href="?page=hamworld"><span>✿</span> HAM WORLD<small>A LITTLE PLANET, A LOT OF LOVE</small></a><span class="hw-population">● &nbsp; <b id="hw-count">3</b>마리의 이웃</span></header>
 <section class="hw-intro"><span class="hw-eyebrow">WELCOME TO YOUR TINY WORLD</span><h1>우리의 작은 <em>햄성</em></h1><p>동글동글 지구 위, 복작복작 우리들.<br>나를 닮은 햄스터로 이사 와요!</p></section>
 <div id="hw-stage" aria-label="드래그로 회전하고 휠로 확대하는 3D 지구본"></div><div id="hw-labels"></div>
 <aside class="hw-note"><span>✦ TODAY'S LITTLE JOY</span><p>어디든 걸어가도<br>결국 만날 거야.</p><i>작은 발자국으로 채우는 지구</i></aside>
 <section class="hw-explore" aria-label="마을 구역 탐험"><label for="hw-district">✦ 작은 마을 여행</label><select id="hw-district">${districts.map(d=>`<option value="${d.id}">${d.name}</option>`).join('')}</select><div><button id="hw-visit">찾아가기 ↗</button><button id="hw-activity" aria-pressed="false">${districts[0].action}</button></div><p>건물과 놀이기구를 직접 눌러도 좋아요.</p></section>
 <div class="hw-tools" aria-label="지구본 조작"><button id="hw-plus" aria-label="확대">＋</button><button id="hw-minus" aria-label="축소">−</button><button id="hw-home" aria-label="처음 시점으로">⌂</button><button id="hw-pause" aria-label="산책 멈추기" aria-pressed="false">Ⅱ</button></div>
 <section class="hw-bottom"><div class="hw-invitation"><span class="hw-stamp">🐹</span><div><strong>여기, 네 자리를 비워 뒀어.</strong><p>나만의 햄스터를 만들고 함께 산책해요.</p></div><button class="hw-primary" id="hw-join">입주하기 <span>↗</span></button></div><p class="hw-help">드래그 · 지구 돌리기 <span>✧</span> 휠 / 두 손가락 · 확대 <span>✧</span> 입주 후 지구 클릭 · 걸어가기</p></section>
 <p id="hw-toast" role="status" aria-live="polite"></p>
 <dialog id="hw-dialog" aria-labelledby="hw-dialog-title"><button id="hw-close" class="hw-close" aria-label="입주 창 닫기">×</button><div class="hw-dialog-heading"><span class="hw-eyebrow">YOUR LITTLE PASSPORT</span><h2 id="hw-dialog-title">반가워, 새로운 이웃!</h2><p>내 모습을 고르고, 햄성에 첫 발을 디뎌요.</p></div>
 <div class="hw-builder"><div class="hw-options"><h3><b>01</b> 어떤 햄스터가 될까요?</h3><div class="hw-kinds" role="group" aria-label="햄스터 종류">${kinds.map((k,i)=>`<button class="hw-kind" data-kind="${i}" aria-pressed="${i===0}" title="${k.hint}">${hamIcon(i)}<span>${k.name}</span></button>`).join('')}</div><h3><b>02</b> 이름을 알려 주세요</h3><label class="hw-name"><input id="hw-name" maxlength="10" placeholder="예: 해바라기" aria-label="닉네임 앞부분" autocomplete="off"><span>햄.</span></label><p class="hw-micro">이름 끝의 ‘햄.’은 언제나 함께해요. · 최대 10자</p></div>
 <div class="hw-personal"><div id="hw-preview"><span>MY LITTLE HAM</span></div><h3><b>03</b> 내 얼굴로 인사하기</h3><div class="hw-camera"><video id="hw-video" playsinline muted autoplay></video><div class="hw-face-guide"></div><span id="hw-camera-hint">카메라를 켜고 정면을 바라봐 주세요</span></div><div class="hw-camera-actions"><button id="hw-camera-on">카메라 켜기</button><button id="hw-capture" disabled>얼굴 촬영</button><button id="hw-clear" hidden>사진 지우기</button></div><p id="hw-camera-status" role="status">촬영은 선택이에요. 사진은 이 브라우저에서만 사용해요.</p></div></div>
 <div class="hw-dialog-bottom"><p>이웃과 사진은 새로고침하면 사라져요.</p><button class="hw-primary" id="hw-create">햄성에 입주하기 ↗</button></div></dialog>
</main>`
const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T
const stage=$<HTMLDivElement>('hw-stage'),dialog=$<HTMLDialogElement>('hw-dialog')
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(37,1,.1,100)
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;stage.append(renderer.domElement)
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
renderer.domElement.setAttribute('aria-label','햄스터들이 산책하는 지구본');renderer.domElement.tabIndex=0
camera.position.set(0,2.6,12.4)
scene.add(new THREE.HemisphereLight('#fff6de','#a6c5b4',1.65))
const sun=new THREE.DirectionalLight('#fff0d5',3.2);sun.position.set(-5,8,9);sun.castShadow=true
sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-4.6;sun.shadow.camera.right=4.6;sun.shadow.camera.top=4.6;sun.shadow.camera.bottom=-4.6;sun.shadow.camera.near=1;sun.shadow.camera.far=24
sun.shadow.normalBias=.025;sun.shadow.bias=-.00015;sun.shadow.radius=2.5;sun.shadow.intensity=.65;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;scene.add(sun)
const fill=new THREE.DirectionalLight('#d7edff',.65);fill.position.set(5,2,-4);scene.add(fill)
renderer.domElement.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true;sun.shadow.needsUpdate=true})
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=7;controls.maxDistance=19;controls.rotateSpeed=.65
const up=new THREE.Vector3(0,1,0)
const {group:village,earth,walkOffset}=createVillage();scene.add(village)
const activities=new VillageActivities();scene.add(activities.root)
const cloudGroup=new THREE.Group();scene.add(cloudGroup)
for(let i=0;i<7;i++){
 const a=i*Math.PI*2/7,g=new THREE.Group();for(let j=0;j<3;j++)ball(g,'#fffaf1',(j-1)*.18,Math.sin(j)*.09,0,.20,.14,.13)
 g.position.set(Math.cos(a)*3.8,Math.sin(a*2)*1.5,Math.sin(a)*3.8);cloudGroup.add(g)
 batchHamParts(g)
}
type Resident={ham:HamModel;normal:THREE.Vector3;heading:THREE.Vector3;target?:THREE.Vector3;label:HTMLSpanElement;phase:number;turn:number;photo?:THREE.Texture;labelX:number;labelY:number}
const residents:Resident[]=[],labels=$('hw-labels');let active:Resident|undefined,paused=false
const contactPixels=new Uint8Array(32*32*4)
for(let y=0;y<32;y++)for(let x=0;x<32;x++){const d=Math.hypot((x-15.5)/15.5,(y-15.5)/15.5);contactPixels.set([75,92,44,Math.round(Math.max(0,1-d)**2*100)],(y*32+x)*4)}
const contactTexture=new THREE.DataTexture(contactPixels,32,32);contactTexture.needsUpdate=true;contactTexture.magFilter=THREE.LinearFilter
const contactGeometry=new THREE.PlaneGeometry(.9,.72),contactMaterial=new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false})
function addResident(index:number,name:string,normal:THREE.Vector3,photo?:THREE.Texture){
 const ham=makeHam(index,photo);ham.root.scale.setScalar(.40);scene.add(ham.root)
 ham.root.traverse(obj=>{if(obj instanceof THREE.Mesh)obj.receiveShadow=true})
 // Moving feet use a tiny shared contact decal; they do not invalidate the static village shadow map.
 const contact=new THREE.Mesh(contactGeometry,contactMaterial);contact.rotation.x=-Math.PI/2;contact.position.y=.006;ham.root.add(contact)
 const heading=new THREE.Vector3(1,.2,.3).projectOnPlane(normal).normalize(),label=document.createElement('span');label.className='hw-resident';label.textContent=name;labels.append(label)
 const r:Resident={ham,normal,heading,label,phase:Math.random()*6,turn:Math.random()*5,photo,labelX:NaN,labelY:NaN};residents.push(r);$('hw-count').textContent=String(residents.length);return r
}
addResident(0,'햇살햄.',new THREE.Vector3(-.48,.65,.59).normalize())
addResident(2,'리본햄.',new THREE.Vector3(.63,.20,.75).normalize())
addResident(12,'새싹햄.',new THREE.Vector3(-.23,-.40,.89).normalize())
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),down=new THREE.Vector2();let pointerId=-1,multiTouch=false
renderer.domElement.addEventListener('pointerdown',e=>{if(pointerId!==-1){multiTouch=true;return}pointerId=e.pointerId;multiTouch=false;down.set(e.clientX,e.clientY)})
renderer.domElement.addEventListener('pointerup',e=>{
 if(e.pointerId!==pointerId)return;pointerId=-1
 if(multiTouch||dialog.open||Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return
 const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera)
 const hit=raycaster.intersectObject(earth)[0],activityHit=raycaster.intersectObjects(activities.pickMeshes,false)[0]
 if(activityHit&&(!hit||activityHit.distance<hit.distance)){activateDistrict(String(activityHit.object.userData.districtId));return}
 if(hit&&active){active.target=hit.point.normalize();paused=false;updatePause();toast('작은 발로 그곳까지 걸어갈게요!')}
})
renderer.domElement.addEventListener('pointercancel',()=>{pointerId=-1})
let stageWidth=1,stageHeight=1
function resize(){stageWidth=stage.clientWidth;stageHeight=stage.clientHeight;renderer.setSize(stageWidth,stageHeight);camera.aspect=stageWidth/stageHeight;camera.updateProjectionMatrix();resizePreview()}
function zoom(factor:number){camera.position.multiplyScalar(factor).clampLength(controls.minDistance,controls.maxDistance);controls.update()}
$('hw-plus').onclick=()=>zoom(.87);$('hw-minus').onclick=()=>zoom(1.15)
$('hw-home').onclick=()=>{camera.position.set(0,2.6,12.4);controls.target.set(0,0,0);controls.update()}
function updatePause(){$('hw-pause').textContent=paused?'▷':'Ⅱ';$('hw-pause').setAttribute('aria-pressed',String(paused));$('hw-pause').setAttribute('aria-label',paused?'산책 계속하기':'산책 멈추기')}
$('hw-pause').onclick=()=>{paused=!paused;updatePause()}
renderer.domElement.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(e.key)){e.preventDefault();if(e.key==='+')zoom(.9);else if(e.key==='-')zoom(1.1);else{const axis=e.key==='ArrowLeft'||e.key==='ArrowRight'?up:new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);camera.position.applyAxisAngle(axis,(e.key==='ArrowLeft'||e.key==='ArrowUp'?1:-1)*.12);controls.update()}}})
let toastTimer=0
function toast(message:string){$('hw-toast').textContent=message;$('hw-toast').classList.add('hw-visible');clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>$('hw-toast').classList.remove('hw-visible'),4500)}
const districtSelect=$<HTMLSelectElement>('hw-district')
function updateActivityButton(){const district=districts.find(d=>d.id===districtSelect.value)!;const on=activities.isActive(district.id);$('hw-activity').textContent=on?'원래대로':district.action;$('hw-activity').setAttribute('aria-pressed',String(on))}
function activateDistrict(id:string){districtSelect.value=id;toast(activities.activate(id));updateActivityButton()}
$('hw-visit').onclick=()=>{const district=districts.find(d=>d.id===districtSelect.value)!;camera.position.copy(directionAt(district.lon,district.lat)).multiplyScalar(11.5);controls.target.set(0,0,0);controls.update();toast(`${district.name}에 도착했어요. 오브젝트를 눌러 보세요.`)}
districtSelect.onchange=updateActivityButton
$('hw-activity').onclick=()=>activateDistrict(districtSelect.value)

const previewScene=new THREE.Scene(),previewCamera=new THREE.PerspectiveCamera(32,1,.1,20)
let previewRenderer:THREE.WebGLRenderer|undefined
previewCamera.position.set(0,.8,2.7);previewCamera.lookAt(0,.55,0)
previewScene.add(new THREE.HemisphereLight('#fff9ee','#b8a7b5',2.5));const previewLight=new THREE.DirectionalLight('#ffffff',2.6);previewLight.position.set(-2,4,5);previewScene.add(previewLight)
let selected=0,photo:THREE.CanvasTexture|undefined,previewHam=makeHam(0),cameraBusy=false,modalGeneration=0
previewScene.add(previewHam.root)
function resizePreview(){
 if(!dialog.open)return
 if(!previewRenderer){previewRenderer=new THREE.WebGLRenderer({antialias:true,alpha:true});previewRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));$('hw-preview').append(previewRenderer.domElement)}
 const box=$('hw-preview');if(box.clientWidth){previewRenderer.setSize(box.clientWidth,box.clientHeight);previewCamera.aspect=box.clientWidth/box.clientHeight;previewCamera.updateProjectionMatrix()}
}
function updatePreview(){previewScene.remove(previewHam.root);disposeHam(previewHam);previewHam=makeHam(selected,photo);previewScene.add(previewHam.root)}
const webcam=new HamCamera($<HTMLVideoElement>('hw-video')),capture=$<HTMLButtonElement>('hw-capture'),cameraButton=$<HTMLButtonElement>('hw-camera-on'),nameInput=$<HTMLInputElement>('hw-name')
document.querySelectorAll<HTMLButtonElement>('.hw-kind').forEach(button=>button.onclick=()=>{selected=Number(button.dataset.kind);document.querySelectorAll('.hw-kind').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));updatePreview()})
$('hw-join').onclick=()=>{if(residents.length>=12){toast('햄성이 꽉 찼어요! 지금은 최대 12마리까지 함께해요.');return}dialog.showModal();controls.enabled=false;resizePreview();nameInput.focus()}
function stopCamera(){modalGeneration++;webcam.stop();cameraBusy=false;cameraButton.disabled=false;capture.disabled=true;$('hw-camera-hint').hidden=false}
dialog.addEventListener('close',()=>{stopCamera();photo?.dispose();photo=undefined;updatePreview();$('hw-clear').hidden=true;$('hw-camera-status').textContent='촬영은 선택이에요. 사진은 이 브라우저에서만 사용해요.';controls.enabled=true;$('hw-join').focus()})
$('hw-close').onclick=()=>dialog.close()
cameraButton.onclick=async()=>{
 if(cameraBusy)return;cameraBusy=true;cameraButton.disabled=true;capture.disabled=true;const token=++modalGeneration
 $('hw-camera-status').textContent='카메라와 얼굴 인식을 준비하고 있어요…'
 try{if(await webcam.start()&&dialog.open&&token===modalGeneration){capture.disabled=false;$('hw-camera-hint').hidden=true;$('hw-camera-status').textContent='정면을 바라보고 얼굴 촬영을 눌러 주세요.'}}
 catch(error){if(token===modalGeneration)$('hw-camera-status').textContent=error instanceof DOMException&&error.name==='NotAllowedError'?'카메라 권한을 허용한 후 다시 시도해 주세요. 사진 없이도 입주할 수 있어요.':error instanceof Error?error.message:'카메라를 열 수 없어요. 다시 시도해 주세요.'}
 finally{if(token===modalGeneration){cameraBusy=false;cameraButton.disabled=false}}
}
capture.onclick=()=>{
 try{const canvas=webcam.capture();photo?.dispose();photo=new THREE.CanvasTexture(canvas);photo.colorSpace=THREE.SRGBColorSpace;updatePreview();stopCamera();$('hw-clear').hidden=false;cameraButton.textContent='다시 촬영하기';$('hw-camera-status').textContent='내 얼굴이 합성됐어요! 위의 3D 미리보기를 확인해 주세요.'}
 catch(error){$('hw-camera-status').textContent=error instanceof Error?error.message:'촬영을 다시 시도해 주세요.'}
}
$('hw-clear').onclick=()=>{photo?.dispose();photo=undefined;updatePreview();$('hw-clear').hidden=true;$('hw-camera-status').textContent='사진을 지웠어요. 기본 햄스터 얼굴로 입주할 수 있어요.'}
$('hw-create').onclick=()=>{
 const prefix=nameInput.value.trim().replace(/(?:햄[.。]?)+$/u,'').trim()
 if(!prefix){nameInput.setCustomValidity('햄. 앞에 붙일 이름을 입력해 주세요.');nameInput.reportValidity();nameInput.focus();return}
 nameInput.setCustomValidity('');if(residents.length>=12)return
 const normal=camera.position.clone().normalize().applyAxisAngle(new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),-.30)
 const residentPhoto=photo?.clone();if(residentPhoto)residentPhoto.needsUpdate=true
 active=addResident(selected,prefix+'햄.',normal,residentPhoto);active.label.classList.add('hw-mine');paused=false;updatePause();dialog.close();toast(`${prefix}햄.의 입주를 환영해요! 지구를 클릭하면 그곳으로 걸어가요.`)
}
nameInput.oninput=()=>nameInput.setCustomValidity('')

const basis=new THREE.Matrix4(),side=new THREE.Vector3(),point=new THREE.Vector3(),screen=new THREE.Vector3(),view=new THREE.Vector3(),cameraDirection=new THREE.Vector3(),groundNormal=new THREE.Vector3(),groundHeading=new THREE.Vector3(),transport=new THREE.Quaternion(),previous=new THREE.Vector3()
let lastTime=performance.now(),lastRender=lastTime,frame=0
function animate(now:number){
 frame=requestAnimationFrame(animate)
 // Keep the existing 60 Hz animation, without doubling GPU work on 120/144 Hz displays.
 const elapsed=now-lastRender,interval=1000/60
 if(elapsed<interval-.5)return
 lastRender+=Math.floor((elapsed+.5)/interval)*interval;const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;controls.update(dt)
 cameraDirection.copy(camera.position).normalize()
 if(!dialog.open)activities.update(dt)
 cloudGroup.rotation.y+=dt*.012
 for(const r of residents){
  let walking=!paused&&!dialog.open
  if(walking){
   r.turn-=dt
   if(r.target){const angle=r.normal.angleTo(r.target);if(angle<.018){r.target=undefined;r.turn=2;walking=false}else r.heading.copy(r.target).projectOnPlane(r.normal).normalize()}
   else if(r.turn<=0){r.heading.applyAxisAngle(r.normal,(Math.random()-.5)*1.5);r.turn=2+Math.random()*5}
   if(walking){previous.copy(r.normal);r.normal.addScaledVector(r.heading,dt*.028).normalize();transport.setFromUnitVectors(previous,r.normal);r.heading.applyQuaternion(transport).projectOnPlane(r.normal).normalize();r.phase+=dt*9}
  }
  // A conservative far-side test; silhouettes near the horizon remain rendered.
  r.ham.root.visible=r.normal.dot(cameraDirection)>-.6
  if(!r.ham.root.visible){if(!r.label.hidden)r.label.hidden=true;continue}
  terrainNormal(r.normal,groundNormal);groundHeading.copy(r.heading).projectOnPlane(groundNormal).normalize();side.crossVectors(groundNormal,groundHeading).normalize();basis.makeBasis(side,groundNormal,groundHeading);r.ham.root.quaternion.setFromRotationMatrix(basis);terrainPoint(r.normal,r.ham.root.position,.009+walkOffset(r.normal))
  r.ham.body.position.y=walking?Math.abs(Math.sin(r.phase))*.025:0;r.ham.body.rotation.z=walking?Math.sin(r.phase)*.035:0;r.ham.feet.forEach((foot,i)=>{foot.position.z=.08+(walking?Math.sin(r.phase+i*Math.PI)*.05:0)})
  point.copy(r.ham.root.position).addScaledVector(groundNormal,.56);screen.copy(point).project(camera)
  const visible=r.normal.dot(view.copy(camera.position).sub(r.ham.root.position))>.15&&screen.z<1
  if(r.label.hidden===visible)r.label.hidden=!visible
  if(visible){const x=(screen.x*.5+.5)*stageWidth,y=(-screen.y*.5+.5)*stageHeight;if(x!==r.labelX||y!==r.labelY){r.label.style.transform=`translate(-50%,-50%) translate(${x}px,${y}px)`;r.labelX=x;r.labelY=y}}
 }
 renderer.render(scene,camera)
 if(dialog.open){previewHam.root.rotation.y=Math.sin(now*.0007)*.30;previewRenderer?.render(previewScene,previewCamera)}
}
const observer=new ResizeObserver(resize);observer.observe(stage);resize();frame=requestAnimationFrame(animate)
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopCamera();if(dialog.open)$('hw-camera-status').textContent='화면을 떠나 카메라를 껐어요. 다시 켜서 촬영해 주세요.';cancelAnimationFrame(frame)}else{lastTime=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(animate)}})
window.addEventListener('pagehide',()=>{stopCamera();cancelAnimationFrame(frame)})
window.addEventListener('pageshow',e=>{if(e.persisted){lastTime=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(animate)}})
