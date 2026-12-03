import * as THREE from 'three'

export const kinds = [
  {name:'오렌지햄', hint:'동그란 오렌지 무늬', fur:'#efa550', accent:'#ffffff', accessory:''},
  {name:'안경햄', hint:'포근한 블루 그레이', fur:'#a9c6d3', accent:'#ffffff', accessory:'glasses'},
  {name:'리본햄', hint:'하얀 털과 파란 리본', fur:'#fff8ee', accent:'#75bbdc', accessory:'ribbon'},
  {name:'대장햄', hint:'듬직한 올리브 친구', fur:'#c4c58c', accent:'#6d604c', accessory:'cap'},
  {name:'크림햄', hint:'달콤한 크림빛 볼', fur:'#f2d878', accent:'#ffffff', accessory:''},
  {name:'꼬마햄', hint:'작고 노란 해바라기', fur:'#ead35f', accent:'#9c694e', accessory:'tiny'},
  {name:'리본타이햄', hint:'회색 털과 빨간 나비넥타이', fur:'#b2bac9', accent:'#ed8190', accessory:'bow'},
  {name:'앞치마햄', hint:'갈색 털과 빨간 앞치마', fur:'#c5a179', accent:'#e87675', accessory:'apron'},
  {name:'줄무늬햄', hint:'노란 털과 세 줄 무늬', fur:'#efc560', accent:'#956a42', accessory:'stripes'},
  {name:'초코햄', hint:'부드러운 초콜릿 무늬', fur:'#a48165', accent:'#fff8e9', accessory:''},
  {name:'기타햄', hint:'밤색 머리와 작은 기타', fur:'#efe1b3', accent:'#8a6848', accessory:'guitar'},
  {name:'판다햄', hint:'까만 귀와 동글 눈', fur:'#fffaf1', accent:'#77747d', accessory:'panda'},
  {name:'초록모자햄', hint:'싱그러운 초록 모자', fur:'#eee8c6', accent:'#87bd9d', accessory:'greenhat'},
  {name:'잠꾸러기햄', hint:'별 담요 속 졸린 친구', fur:'#bc966b', accent:'#ba8fc8', accessory:'sleep'},
  {name:'호랑이햄', hint:'주황 줄무늬의 장난꾸러기', fur:'#eeb45d', accent:'#806345', accessory:'stripes'},
]
export type HamModel = {root:THREE.Group; body:THREE.Group; feet:THREE.Mesh[]; face:THREE.Mesh; features:THREE.Group}
const sphere = new THREE.SphereGeometry(1,24,16)
const materials=new Map<string,THREE.MeshStandardMaterial>()
const instanceMaterial=new THREE.MeshStandardMaterial({roughness:.85})
function materialFor(color:string){let material=materials.get(color);if(!material){material=new THREE.MeshStandardMaterial({color,roughness:.85});materials.set(color,material)}return material}
export function ball(parent:THREE.Object3D,color:string,x:number,y:number,z:number,sx:number,sy=sx,sz=sx){
 const mesh=new THREE.Mesh(sphere,materialFor(color));mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh
}
// Preserve every vertex, color and transform; only the submission to the GPU changes.
export function batchHamParts(parent:THREE.Group){
 const meshes=parent.children.filter((child):child is THREE.Mesh<THREE.SphereGeometry,THREE.MeshStandardMaterial>=>child instanceof THREE.Mesh&&child.geometry===sphere&&!(child instanceof THREE.InstancedMesh))
 if(!meshes.length)return
 const instances=new THREE.InstancedMesh(sphere,instanceMaterial,meshes.length)
 meshes.forEach((mesh,i)=>{mesh.updateMatrix();instances.setMatrixAt(i,mesh.matrix);instances.setColorAt(i,mesh.material.color);parent.remove(mesh)})
 instances.instanceMatrix.needsUpdate=true;instances.instanceColor!.needsUpdate=true;instances.computeBoundingSphere();instances.matrixAutoUpdate=false;parent.add(instances)
}
export function makeHam(index:number,photo?:THREE.Texture):HamModel {
 const k=kinds[index],root=new THREE.Group(),body=new THREE.Group(),features=new THREE.Group();root.add(body)
 ball(body,k.fur,0,.38,0,.29,.35,.23)
 ball(body,'#fff6e5',0,.35,.175,.23,.27,.10)
 ball(body,k.fur,0,.77,0,.40,.33,.29)
 ball(body,'#fff6e9',0,.70,.19,.35,.245,.135)
 for(const x of [-1,1]){
  const ear=k.accessory==='panda'?k.accent:k.fur
  ball(body,ear,x*.30,1.02,0,.155,.17,.09);ball(body,'#efb2b9',x*.30,1.025,.072,.103,.115,.025)
  ball(body,k.fur,x*.29,.38,.08,.10,.155,.11)
  ball(body,'#efb4b4',x*.25,.67,.296,.075,.043,.015)
 }
 const feet=[-1,1].map(x=>ball(root,'#ebbdab',x*.15,.075,.08,.12,.075,.16))
 ball(body,k.fur,0,.29,-.235,.10)
 body.add(features)
 for(const x of [-1,1]){
  if(k.accessory==='panda')ball(features,k.accent,x*.155,.80,.255,.115,.125,.04)
  ball(features,'#514044',x*.145,.80,.286,.068,.088,.035)
  ball(features,'#ffffff',x*.145-.018,.83,.317,.024,.031,.012)
  ball(features,'#ffffff',x*.145+.022,.776,.315,.011)
  for(let i=0;i<2;i++){
   const line=ball(body,'#836c61',x*.30,.70-i*.048,.29,.10,.006,.006);line.rotation.z=x*(i===0?.16:-.15)
  }
 }
 ball(features,'#cb8b8f',0,.70,.333,.033,.024,.02)
 ball(features,'#77545b',0,.649,.32,.040,.018,.012)
 ball(features,'#ffffff',0,.64,.33,.022,.026,.008)
 if(k.accessory==='ribbon'||k.accessory==='bow'){
  const y=k.accessory==='ribbon'?1.02:.48,x=k.accessory==='ribbon'?.31:0
  for(const sign of [-1,1])ball(body,k.accent,x+sign*.07,y,.27,.09,.06,.035)
  ball(body,k.accent,x,y,.30,.035)
 }
 if(k.accessory==='cap'||k.accessory==='greenhat'){
  ball(body,k.accessory==='cap'?'#8cad73':k.accent,0,1.01,0,.24,.13,.24)
  ball(body,'#8bb57d',0,.985,.20,.28,.025,.18)
 }
 if(k.accessory==='stripes')for(const x of [-.14,0,.14])ball(body,k.accent,x,.985,.12,.027,.10,.08)
 if(k.accessory==='apron')ball(body,k.accent,0,.30,.255,.23,.23,.025)
 if(k.accessory==='sleep'){
  ball(body,k.accent,0,.30,.10,.33,.25,.23)
  for(const x of [-.16,.10])ball(body,'#ffdf86',x,.36,.325,.045,.045,.012)
 }
 if(k.accessory==='guitar'){
  ball(body,k.accent,.02,.32,.29,.15,.17,.05)
  const neck=ball(body,'#ad8556',.16,.48,.29,.035,.23,.025);neck.rotation.z=-.6
  ball(body,'#604c3f',.02,.34,.34,.045,.05,.01)
 }
 if(k.accessory==='glasses')for(const x of [-.15,.15]){
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.10,.008,6,24),new THREE.MeshStandardMaterial({color:'#8b8c91'}));ring.position.set(x,.80,.32);body.add(ring)
 }
 // A curved face patch follows the cheeks instead of floating as a flat photo.
 const geometry=new THREE.PlaneGeometry(.52,.43,24,20),positions=geometry.attributes.position
 for(let i=0;i<positions.count;i++){const x=positions.getX(i),y=positions.getY(i);positions.setZ(i,.345-.45*x*x-.28*y*y)}
 geometry.computeVertexNormals()
 const face=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:photo??null,transparent:true,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
 face.position.y=.755;face.visible=!!photo;features.visible=!photo;body.add(face)
 batchHamParts(body);batchHamParts(features)
 return {root,body,feet,face,features}
}
export function disposeHam(ham:HamModel){
 ham.root.traverse(obj=>{if(obj instanceof THREE.Mesh){if(obj instanceof THREE.InstancedMesh)obj.dispose();if(obj.geometry!==sphere)obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>{if(m!==instanceMaterial&&![...materials.values()].includes(m))m.dispose()})}})
}
export function hamIcon(index:number){
 const k=kinds[index]
 return `<svg viewBox="0 0 100 92" aria-hidden="true"><g stroke="#927868" stroke-width="1.5"><circle cx="24" cy="24" r="17" fill="${k.accessory==='panda'?k.accent:k.fur}"/><circle cx="76" cy="24" r="17" fill="${k.accessory==='panda'?k.accent:k.fur}"/><circle cx="24" cy="24" r="10" fill="#f2b9c2"/><circle cx="76" cy="24" r="10" fill="#f2b9c2"/><ellipse cx="50" cy="55" rx="39" ry="32" fill="${k.fur}" stroke="none"/><ellipse cx="50" cy="66" rx="32" ry="21" fill="#fff9eb" stroke="none"/></g><ellipse cx="34" cy="51" rx="7" ry="9" fill="#514044"/><ellipse cx="66" cy="51" rx="7" ry="9" fill="#514044"/><circle cx="32" cy="48" r="3" fill="white"/><circle cx="64" cy="48" r="3" fill="white"/><ellipse cx="23" cy="65" rx="7" ry="4" fill="#efb4b4"/><ellipse cx="77" cy="65" rx="7" ry="4" fill="#efb4b4"/><path d="M46 64Q50 68 54 64M50 67v5m0 0q-6 5-9 0m9 0q6 5 9 0" fill="none" stroke="#856364" stroke-width="2"/>${k.accessory==='ribbon'||k.accessory==='bow'?`<path d="M65 23L52 15V30L65 23L79 15V30Z" fill="${k.accent}"/>`:''}${k.accessory==='stripes'?`<path d="M36 25v12m14-15v15m14-12v12" stroke="${k.accent}" stroke-width="5" stroke-linecap="round"/>`:''}${k.accessory==='greenhat'||k.accessory==='cap'?'<path d="M26 29Q28 5 67 14L75 30Z" fill="#8bb57d"/>':''}</svg>`
}
