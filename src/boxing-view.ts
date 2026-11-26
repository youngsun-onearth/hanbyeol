import * as THREE from 'three'
import {BOXING_RULES,cameraPoint,isFist} from './boxing-engine'
import type {BoxingArena,BoxingHand,FaceTarget,PlayerPunch,Point2,Side} from './boxing-engine'
import {handFistConfidence,handIsCurrent,fitGlove} from './boxing-hands'
import type {GloveFit} from './boxing-hands'

const vertex=`varying vec2 screenUv;void main(){screenUv=position.xy*.5+.5;gl_Position=vec4(position.xy,.999,1.);}`
const fragment=`
uniform sampler2D cameraFrame;
uniform vec2 crop,viewport,cheeks[2],faceSize,faceAxis;
uniform vec2 swelling;
uniform float ready,flash;
varying vec2 screenUv;
void main(){
 if(ready<.5){gl_FragColor=vec4(.025,.03,.04,1.);return;}
 vec2 p=screenUv,warped=p;float redness=0.;
 for(int i=0;i<2;i++){
  vec2 delta=(p-cheeks[i])*viewport;
  vec2 local=vec2(dot(delta,faceAxis),dot(delta,vec2(-faceAxis.y,faceAxis.x)));
  vec2 radius=max(vec2(1.),faceSize*vec2(.27,.19));
  float weight=exp(-dot(local/radius,local/radius)*2.8);
  float amount=i==0?swelling.x:swelling.y;
  float direction=i==0?-1.:1.;
  warped-=(p-cheeks[i])*weight*amount*.24;
  warped-=faceAxis*direction*faceSize.x/viewport*weight*amount*.045;
  redness+=weight*amount;
 }
 vec2 uv=(warped-.5)*crop+.5;uv.x=1.-uv.x;
 vec4 color=sRGBTransferEOTF(texture2D(cameraFrame,clamp(uv,vec2(.001),vec2(.999))));
 color.rgb=mix(color.rgb,color.rgb*vec3(1.12,.43,.48),clamp(redness*.48,0.,.68));
 float edge=smoothstep(.15,.8,length(screenUv-.5));
 color.rgb=mix(color.rgb,vec3(.28,.008,.006),flash*(.25+edge*.6));
 gl_FragColor=vec4(color.rgb,1.);
 #include <colorspace_fragment>
}`

function glove(color:number,side:number){
 const group=new THREE.Group(),leather=new THREE.MeshPhysicalMaterial({color,roughness:.4,metalness:.03,clearcoat:.32,clearcoatRoughness:.38})
 const trim=new THREE.MeshStandardMaterial({color:0x171b23,roughness:.7}),stitch=new THREE.MeshStandardMaterial({color:0xf9e9d6,roughness:.8})
 const sphere=new THREE.SphereGeometry(1,28,20)
 function ellipsoid(material:THREE.Material,scale:number[],position:number[],rotation=0){
  const mesh=new THREE.Mesh(sphere,material);mesh.scale.set(scale[0],scale[1],scale[2]);mesh.position.set(position[0],position[1],position[2]);mesh.rotation.z=rotation;group.add(mesh);return mesh
 }
 ellipsoid(leather,[.43,.49,.35],[0,.13,0])
 ellipsoid(leather,[.31,.35,.28],[0,-.19,-.015])
 ellipsoid(leather,[.18,.3,.23],[side*.34,-.1,.10],side*-.5)
 const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.255,.23,.33,24,1),trim);cuff.position.y=-.53;group.add(cuff)
 const strap=new THREE.Mesh(new THREE.CylinderGeometry(.263,.263,.17,24,1),leather);strap.position.y=-.5;group.add(strap)
 const patch=new THREE.Mesh(new THREE.BoxGeometry(.25,.095,.018),stitch);patch.position.set(0,-.5,.26);group.add(patch)
 for(const y of [-.3,-.23,-.16]){
  const lace=new THREE.Mesh(new THREE.CylinderGeometry(.009,.009,.21,6),stitch);lace.rotation.z=Math.PI/2;lace.position.set(0,y,-.28);group.add(lace)
 }
 const seam=new THREE.CatmullRomCurve3([new THREE.Vector3(-.34,-.1,.19),new THREE.Vector3(-.4,.23,.16),new THREE.Vector3(-.23,.53,.13),new THREE.Vector3(.23,.53,.13),new THREE.Vector3(.4,.23,.16),new THREE.Vector3(.34,-.1,.19)])
 group.add(new THREE.Mesh(new THREE.TubeGeometry(seam,32,.006,5,false),stitch))
 // Fixed procedural microtexture: no downloaded image or per-frame texture updates.
 leather.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
   roughnessFactor=clamp(roughnessFactor+(grain-.5)*.055,.05,1.);`)
 }
 return group
}
const ease=(t:number)=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x)}
function fistDotTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64
 const context=canvas.getContext('2d')!
 context.fillStyle='#111820';context.beginPath();context.arc(32,32,30,0,Math.PI*2);context.fill()
 context.fillStyle='#ffffff';context.beginPath();context.arc(32,32,23,0,Math.PI*2);context.fill()
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace
 return texture
}
export class BoxingView{
 readonly renderer:THREE.WebGLRenderer
 private scene=new THREE.Scene()
 private camera=new THREE.PerspectiveCamera(42,1,.1,40)
 private texture:THREE.VideoTexture
 private backdrop:THREE.ShaderMaterial
 private opponents=[glove(0xe52d35,-1),glove(0xd82332,1)]
 private players=[glove(0x287be8,1),glove(0x287be8,-1)]
 private fistDotMap=fistDotTexture()
 private fistDots=[0,1].map(()=>{
  const dot=new THREE.Sprite(new THREE.SpriteMaterial({map:this.fistDotMap,depthTest:false,depthWrite:false,toneMapped:false}))
  dot.visible=false;dot.renderOrder=1000;return dot
 })
 private gloveSeen=[-Infinity,-Infinity]
 private gloveFitTimes=[-Infinity,-Infinity]
 private gloveFits:(GloveFit|undefined)[]=[]
 private scratch2=new THREE.Vector2()
 private scratch3=new THREE.Vector3()
 private scratchScale=new THREE.Vector3()
 private cuffOffset=new THREE.Vector3()
 private sparkCenter=new THREE.Vector3()
 private rivalHit=-Infinity
 private playerHit=-Infinity
 private hitSide:Side='left'
 private sparkGeometry=new THREE.BufferGeometry()
 private sparkMaterial=new THREE.LineBasicMaterial({color:0xffd59a,transparent:true,opacity:0,depthTest:false})
 private sparks:THREE.LineSegments
 private sparkOrigin:Point2={x:.5,y:.3}
 private sparkTime=-Infinity
 private width=1;private height=1
 private lastTime=0
 private shaking=false
 private video:HTMLVideoElement
 private canvas:HTMLCanvasElement
 constructor(video:HTMLVideoElement,canvas:HTMLCanvasElement){
  this.video=video;this.canvas=canvas
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15
  this.camera.position.z=5
  this.texture=new THREE.VideoTexture(video);this.texture.colorSpace=THREE.SRGBColorSpace
  this.backdrop=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,depthTest:false,depthWrite:false,toneMapped:false,uniforms:{cameraFrame:{value:this.texture},crop:{value:new THREE.Vector2(1,1)},viewport:{value:new THREE.Vector2(1,1)},cheeks:{value:[new THREE.Vector2(),new THREE.Vector2()]},faceSize:{value:new THREE.Vector2(1,1)},faceAxis:{value:new THREE.Vector2(1,0)},swelling:{value:new THREE.Vector2()},ready:{value:0},flash:{value:0}}})
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.backdrop);quad.frustumCulled=false;quad.renderOrder=-1000;this.scene.add(quad)
  this.scene.add(new THREE.HemisphereLight(0xd6e8ff,0x352325,2.2))
  const key=new THREE.DirectionalLight(0xffede0,4);key.position.set(-3,5,5);this.scene.add(key)
  const rim=new THREE.DirectionalLight(0x8baeff,3);rim.position.set(4,2,-1);this.scene.add(rim)
  const fill=new THREE.DirectionalLight(0xffffff,1.1);fill.position.set(0,-3,5);this.scene.add(fill)
  for(const g of [...this.opponents,...this.players])this.scene.add(g)
  for(const dot of this.fistDots)this.scene.add(dot)
  this.players.forEach(g=>{g.visible=false;g.rotation.order='ZXY'})
  this.sparkGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24*6),3))
  this.sparks=new THREE.LineSegments(this.sparkGeometry,this.sparkMaterial);this.sparks.frustumCulled=false;this.sparks.renderOrder=20;this.scene.add(this.sparks)
 }
 resize(width:number,height:number){
  this.width=Math.max(1,width);this.height=Math.max(1,height)
  this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5,Math.sqrt(2560*1440/(this.width*this.height))))
  this.renderer.setSize(this.width,this.height,false);this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix()
  this.backdrop.uniforms.viewport.value.set(this.width,this.height)
  this.gloveFitTimes.fill(-Infinity)
 }
 private world(point:Point2,z:number,out:THREE.Vector3){
  const visibleHeight=2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))*(this.camera.position.z-z)
  return out.set((point.x-.5)*visibleHeight*this.camera.aspect,(.5-point.y)*visibleHeight,z)
 }
 punch(_punch:PlayerPunch,time:number){this.rivalHit=time;this.sparkTime=time;this.sparkOrigin={x:.5,y:.28};this.sparkMaterial.color.setHex(0xffe6aa)}
 hit(side:Side,time:number,point:Point2){this.playerHit=time;this.hitSide=side;this.sparkTime=time;this.sparkOrigin=point;this.sparkMaterial.color.setHex(0xff663d)}
 render(time:number,arena:BoxingArena,face:FaceTarget|undefined,hands:BoxingHand[]){
  const dt=Math.min(.06,Math.max(0,(time-this.lastTime)/1000));this.lastTime=time
  const uniforms=this.backdrop.uniforms,ready=this.video.readyState>=2&&this.video.videoWidth>0
  uniforms.ready.value=ready?1:0
  if(ready){
   const scale=Math.max(this.width/this.video.videoWidth,this.height/this.video.videoHeight)
   uniforms.crop.value.set(this.width/(this.video.videoWidth*scale),this.height/(this.video.videoHeight*scale))
  }
  const faceValid=face&&time-face.time<BOXING_RULES.staleMs
  if(faceValid){
   uniforms.cheeks.value[0].lerp(this.scratch2.set(face.left.x,1-face.left.y),.75);uniforms.cheeks.value[1].lerp(this.scratch2.set(face.right.x,1-face.right.y),.75)
   uniforms.faceSize.value.set(face.width,face.height);uniforms.faceAxis.value.set(Math.cos(face.roll),-Math.sin(face.roll))
  }
  uniforms.swelling.value.set(faceValid?arena.swelling.left:0,faceValid?arena.swelling.right:0)
  const shock=Math.max(0,1-(time-this.playerHit)/380);uniforms.flash.value=shock*.28
  if(shock>0){
   const direction=this.hitSide==='left'?1:-1,x=Math.sin((time-this.playerHit)*.075)*shock*10*direction,y=Math.cos(time*.09)*shock*5
   this.canvas.style.transform=`translate(${x}px,${y}px) scale(1.025)`;this.shaking=true
  }else if(this.shaking){this.canvas.style.transform='';this.shaking=false}
  const recoil=Math.max(0,1-(time-this.rivalHit)/620),attack=arena.attack
  for(let i=0;i<2;i++){
   const side:Side=i===0?'left':'right',direction=i===0?-1:1,idle={x:.5+direction*.27,y:.30+Math.sin(time*.002+i)*.012}
   let point=idle,z=-.25-recoil*.9
   if(attack&&attack.side===side){
    const elapsed=time-attack.started
    if(elapsed<BOXING_RULES.windupMs){const t=ease(elapsed/BOXING_RULES.windupMs);point={x:idle.x+direction*.035*t,y:idle.y-.045*t};z-=t*.7}
    else if(elapsed<BOXING_RULES.windupMs+BOXING_RULES.flightMs){const t=((elapsed-BOXING_RULES.windupMs)/BOXING_RULES.flightMs)**2;point={x:idle.x+(attack.aim.x-idle.x)*t,y:idle.y+(attack.aim.y-idle.y)*t};z=-.95+3.75*t}
    else{const t=ease((elapsed-BOXING_RULES.windupMs-BOXING_RULES.flightMs)/BOXING_RULES.recoveryMs);point={x:attack.aim.x+(idle.x-attack.aim.x)*t,y:attack.aim.y+(idle.y-attack.aim.y)*t};z=2.8-3.05*t}
   }
   point={x:point.x+direction*recoil*.07,y:point.y-recoil*.035}
   const enemy=this.opponents[i];this.world(point,z,enemy.position);enemy.rotation.set(-.25+recoil*.5,-direction*.18,direction*(.18+recoil*.7));enemy.scale.setScalar(.78)
   const hand=hands.find(h=>(h.side??(h.label==='Left'?'left':'right'))===side),player=this.players[i]
   const handTime=hand?.time??time,current=handIsCurrent(hand,time),closed=hand&&(hand.fist??isFist(hand.points,this.video.videoHeight/this.video.videoWidth,hand.world))
   const dot=this.fistDots[i],knuckle=hand?.points[9]
   dot.visible=!!(ready&&current&&knuckle&&Number.isFinite(knuckle.x)&&Number.isFinite(knuckle.y))
   if(dot.visible&&hand&&knuckle){
    const confidence=hand.fistConfidence??handFistConfidence(hand,this.video.videoHeight/this.video.videoWidth)
    // Fist confidence, not MediaPipe's left/right handedness score.
    dot.material.color.setHex(confidence<.43?0xff4d4f:confidence<.75?0xffd43b:0x42e875)
    this.world(cameraPoint(knuckle,this.video.videoWidth,this.video.videoHeight,this.width,this.height),3.6,dot.position)
    const size=18*2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))*(this.camera.position.z-3.6)/this.height
    dot.scale.set(size,size,1)
   }
   if(ready&&closed&&current){
    if(handTime!==this.gloveFitTimes[i]){this.gloveFits[i]=fitGlove(hand,this.video.videoWidth,this.video.videoHeight,this.width,this.height);this.gloveFitTimes[i]=handTime}
    const fit=this.gloveFits[i]
    if(fit){
     const z=1.75,units=2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))*(this.camera.position.z-z)/this.height
     const factor=player.visible?1-Math.exp(-dt*48):1
     const sx=fit.width*units/(.86*Math.max(.75,Math.cos(fit.yaw))),sy=fit.palmLength*units/(.8*Math.max(.75,Math.cos(fit.tilt)))
     this.scratchScale.set(sx,sy,Math.sqrt(sx*sy));player.scale.lerp(this.scratchScale,factor)
     player.rotation.x+=(fit.tilt-player.rotation.x)*factor;player.rotation.y+=(fit.yaw-player.rotation.y)*factor
     const angle=fit.angle-player.rotation.z;player.rotation.z+=Math.atan2(Math.sin(angle),Math.cos(angle))*factor
     // Solve the cuff anchor after rotation/scale, including its perspective depth.
     this.cuffOffset.set(0,-.53*player.scale.y,0).applyQuaternion(player.quaternion)
     this.world(fit.wrist,z+this.cuffOffset.z,this.scratch3).sub(this.cuffOffset);player.position.lerp(this.scratch3,factor)
     player.visible=true;this.gloveSeen[i]=hand.receivedAt??handTime
    }else player.visible=false
   }else if(hand&&!closed||time-this.gloveSeen[i]>=BOXING_RULES.handDisplayMs)player.visible=false
  }
  const sparkAge=(time-this.sparkTime)/340
  this.sparks.visible=sparkAge>=0&&sparkAge<1
  if(this.sparks.visible){
   const positions=this.sparkGeometry.attributes.position as THREE.BufferAttribute,origin=this.sparkCenter
   this.world(this.sparkOrigin,3.1,origin)
   for(let i=0;i<24;i++){
    const angle=i/24*Math.PI*2,r=(.07+sparkAge*.45)*(i%2?.8:1),length=.025+(1-sparkAge)*.065
    positions.setXYZ(i*2,origin.x+Math.cos(angle)*r,origin.y+Math.sin(angle)*r,3.1)
    positions.setXYZ(i*2+1,origin.x+Math.cos(angle)*(r+length),origin.y+Math.sin(angle)*(r+length),3.1)
   }
   positions.needsUpdate=true;this.sparkMaterial.opacity=(1-sparkAge)*.9
  }
  this.renderer.render(this.scene,this.camera)
 }
 dispose(){
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>()
  this.scene.traverse(object=>{const mesh=object as THREE.Mesh;if(mesh.geometry)geometries.add(mesh.geometry);if(mesh.material)for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(m)})
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.fistDotMap.dispose();this.texture.dispose();this.renderer.dispose();this.scene.clear()
 }
}
