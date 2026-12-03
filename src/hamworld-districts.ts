import * as THREE from 'three'
import type { VillageBatch } from './hamworld-village.ts'
import { districts,districtFrame } from './hamworld-network.ts'
import type { District } from './hamworld-network.ts'

/** All fixed scenery joins the existing instancing batches, rather than adding scene meshes. */
export function decorateDistricts(batch:VillageBatch){
 for(const d of districts){
  batch.at(d.lon,d.lat).contact(.44,.42)
  const add:VillageBatch['add']=(...args)=>batch.add(...args)
  // Garden borders leave a broad southern entrance into the shared road junction.
  for(let i=0;i<9;i++){const a=(i/8)*Math.PI*1.45+Math.PI*.28;add('rock',i%2?'#e8d9b6':d.color,Math.cos(a)*.43,.025,Math.sin(a)*.36,.055,.04,.055)}
  add('pole','#cda56c',-.36,.12,.27,.018,.24,.018);add('box',d.color,-.36,.24,.27,.15,.085,.025)
  switch(d.id){
   case 'market':
    for(const x of [-.22,.22])add('pole','#c08e58',x,.20,-.08,.018,.40,.018)
    add('box','#e5b47e',0,.10,0,.44,.18,.26)
    for(let i=0;i<6;i++)add('tile',i%2?'#fff0ca':'#ef9a99',(i-2.5)*.08,.40,-.02,.09,.4,.36)
    for(let i=0;i<3;i++){add('box','#c89661',(i-1)*.13,.21,.06,.11,.035,.12);for(let j=0;j<3;j++)add('ball',['#efbd63','#d98c6e','#a1c35e'][i],(i-1)*.13+(j-1)*.027,.24,.06,.025)}
    break
   case 'windmill':
    add('pole','#f5e6c0',0,.22,-.06,.16,.44,.16);add('cone','#9fbbdb',0,.53,-.06,.21,.22,.21);add('arch','#ba8759',0,.10,.10,.10,.18,.035)
    for(let i=0;i<7;i++){add('pole','#a8b756',(i-3)*.07,.05,.25,.006,.10,.006);add('leaf','#efcf6a',(i-3)*.07,.12,.25,.035,.12,.025)}
    break
   case 'orchard':
    add('pole','#b58a54',0,.17,-.10,.045,.34,.045);add('canopy','#8cc45c',0,.40,-.10,.25,.25,.22)
    add('box','#bb8c57',0,.055,.23,.18,.10,.13);for(let i=0;i<4;i++)add('box','#e6bb7d',0,.025+i*.024,.30,.19,.009,.012)
    for(const x of [-.31,.31]){add('pole','#cba56a',x,.08,.07,.016,.16,.016);add('box','#dabb8b',x,.07,.07,.015,.025,.29)}
    break
   case 'camp':
    for(const sign of [-1,1])add('box',sign>0?'#edb06e':'#f5ca88',sign*.105,.16,-.18,.05,.34,.30,0,0,sign*.60)
    add('gable','#8b7966',0,.015,-.025,.25,.34,.01)
    for(let i=0;i<7;i++){const a=i*Math.PI*2/7;add('rock','#b8afa0',Math.cos(a)*.13,.025,.16+Math.sin(a)*.11,.037,.027,.032)}
    add('pole','#9e7852',0,.035,.16,.025,.22,.025,0,0,Math.PI/2)
    for(const x of [-.31,.31])add('box','#c79766',x,.06,.03,.13,.08,.25)
    break
   case 'observatory':
    add('pole','#c5b4da',0,.11,-.09,.25,.22,.25);add('ball','#aebfe7',0,.25,-.09,.25,.20,.25);add('arch','#fff0bf',0,.10,.16,.11,.16,.025)
    add('pole','#d8cbdf',0,.31,.08,.025,.40,.025)
    for(let i=0;i<5;i++){const a=i*1.3;add('ball','#fff1ae',Math.cos(a)*.33,.025,Math.sin(a)*.29,.024)}
    break
   case 'mushroom':
    for(const x of [-.19,.17]){add('pole','#ffe6ba',x,.13,-.04,.055,.26,.055);add('canopy','#75a754',x,.045,.15,.12,.07,.10)}
    for(let i=0;i<7;i++)add('rock','#b8a3d4',(i-3)*.065,.025,.26,.035,.025,.035)
    break
   case 'playground':
    add('pole','#edc489',0,.055,0,.25,.11,.25);add('pole','#f6dc9c',0,.15,0,.025,.30,.025)
    for(const x of [-.33,.33])add('pole','#e9a2bb',x,.16,-.23,.016,.32,.016)
    add('box','#b9a2d5',0,.32,-.23,.69,.035,.035);add('box','#98c6d6',-.27,.10,.16,.15,.035,.30,0,0,-.5)
    break
   case 'harbor':
    add('pole','#fff1d4',0,.27,-.06,.12,.54,.12)
    for(const y of [.12,.30])add('pole','#9ccedd',0,y,-.06,.125,.07,.125)
    add('cone','#d795a1',0,.64,-.06,.17,.17,.17)
    for(let i=0;i<6;i++)add('box','#d4ab77',(i-2.5)*.08,.02,.28,.075,.035,.18)
    add('ball','#9cbfcf',.29,.06,-.18,.12,.06,.07);add('leaf','#fff0ce',.29,.15,-.18,.09,.5,.13,Math.PI/2,0,0)
    break
   case 'music':
    for(const x of [-.25,.25])add('pole','#bd9868',x,.24,-.06,.018,.48,.018)
    add('box','#e0bf8a',0,.49,-.06,.56,.04,.05)
    for(let i=0;i<7;i++)add('box',['#e89da8','#e8b376','#d9ce7e','#a7c47c','#88bbcd','#a7a6d6','#ca9aca'][i],(i-3)*.063,.04,.22,.055,.025,.17+Math.sin(i)*.025)
    break
   case 'snow':
    add('ball','#e4f3f5',0,.025,0,.40,.06,.33);add('ball','#fff9ed',0,.13,-.04,.13);add('ball','#fff9ed',0,.30,-.04,.095)
    add('pole','#99bcd1',0,.39,-.04,.08,.07,.08);add('cone','#eaba78',0,.30,.052,.02,.07,.02,Math.PI/2,0,0)
    for(const x of [-.036,.036])add('ball','#87776c',x,.32,.045,.012)
    for(const x of [-.28,.28]){add('pine','#b3d4d6',x,.02,-.17,.12,.30,.12);add('pine','#f1f8ed',x,.14,-.17,.08,.20,.08)}
    break
   case 'tea':
    add('pole','#d4ad80',0,.13,-.10,.18,.025,.18);add('pole','#b39167',0,.065,-.10,.025,.13,.025)
    for(const x of [-.24,.24])add('box','#e0b2c3',x,.07,-.10,.12,.12,.12)
    add('ball','#edc1d1',0,.19,-.10,.065,.06,.065);add('pole','#b6cb7e',.22,.035,.22,.12,.07,.12)
    for(let i=0;i<5;i++){const a=i*1.256;add('ball','#f5a9c6',.22+Math.cos(a)*.055,.10,.22+Math.sin(a)*.055,.035,.025,.035)}
    break
   case 'library':
    add('box','#d1ac79',0,.18,-.15,.41,.36,.18);add('gable','#b6c78f',0,.36,-.15,.49,.26,.23)
    for(let shelf=0;shelf<2;shelf++)for(let i=0;i<7;i++)add('box',['#a6c2d1','#e2a3ac','#d9bc7b'][i%3],(i-3)*.048,.10+shelf*.14,-.05,.032,.09+(i%2)*.02,.09,0,0,(i%3-1)*.07)
    add('pole','#bd986c',0,.09,.20,.025,.18,.025);add('box','#debf8d',0,.18,.20,.32,.035,.19)
    break
  }
 }
}

type Part={kind:'ball'|'box';index:number;position:THREE.Vector3;scale:THREE.Vector3;color:THREE.Color}
type Activity={district:District;frame:THREE.Matrix4;parts:Part[];active:boolean;time:number}
/** Only two small instanced meshes animate; static village shadows remain cached. */
export class VillageActivities {
 readonly root=new THREE.Group()
 readonly pickMeshes:THREE.Mesh[]=[]
 private activities:Activity[]=[]
 private meshes:Record<'ball'|'box',THREE.InstancedMesh>
 private dummy=new THREE.Object3D()
 private matrix=new THREE.Matrix4()
 private color=new THREE.Color()
 constructor(){
  const counts={ball:0,box:0},picking=new THREE.SphereGeometry(1,12,8),pickMaterial=new THREE.MeshBasicMaterial()
  for(const district of districts){
   const a:Activity={district,frame:districtFrame(district),parts:[],active:false,time:0};this.activities.push(a)
   const add=(kind:'ball'|'box',x:number,y:number,z:number,sx:number,sy:number,sz:number,color:string)=>a.parts.push({kind,index:counts[kind]++,position:new THREE.Vector3(x,y,z),scale:new THREE.Vector3(sx,sy,sz),color:new THREE.Color(color)})
   switch(district.id){
    case 'windmill':for(let i=0;i<4;i++)add('box',0,.43,.14,.065,.23,.025,'#f7dc9e');break
    case 'market':for(const x of [-.17,.17])add('ball',x,.30,.14,.035,.045,.035,'#f9d88a');break
    case 'orchard':for(let i=0;i<5;i++)add('ball',Math.sin(i*2.4)*.17,.37+(i%2)*.10,.10,.033,.035,.033,'#e88b79');break
    case 'camp':for(let i=0;i<4;i++)add('ball',Math.sin(i*2)*.045,.10,.16+Math.cos(i*2)*.04,.032,.075,.032,i%2?'#f3b65b':'#ed9874');break
    case 'observatory':add('box',0,.44,.10,.30,.07,.08,'#a38bbd');add('ball',.15,.44,.10,.04,.045,.045,'#a9dce6');break
    case 'mushroom':for(const x of [-.19,.17])add('ball',x,.27,-.04,.14,.075,.13,x<0?'#e99aac':'#c0a5d8');break
    case 'playground':for(let i=0;i<4;i++)add('box',Math.cos(i*Math.PI/2)*.14,.15,Math.sin(i*Math.PI/2)*.14,.12,.045,.08,['#f4bd71','#9dcddd','#e6a6c8','#abd082'][i]);break
    case 'harbor':add('ball',0,.54,-.06,.085,.07,.085,'#ffe9a3');break
    case 'music':for(let i=0;i<4;i++)add('box',(i-1.5)*.10,.32,-.06,.035,.22-i*.025,.035,['#dfc16e','#c1a1cf','#97c1cc','#e3aaac'][i]);break
    case 'snow':for(let i=0;i<9;i++)add('ball',Math.sin(i*2.4)*.26,.4,Math.cos(i*2.4)*.23,.014,.014,.014,'#ffffff');break
    case 'tea':for(let i=0;i<7;i++)add('ball',.22,.3,.22,.012,.018,.012,'#a4dbea');break
    case 'library':for(const x of [-.075,.075])add('box',x,.22,.20,.15,.025,.17,'#fff0c7');break
   }
   const pick=new THREE.Mesh(picking,pickMaterial);pick.userData.districtId=district.id;pick.matrixAutoUpdate=false
   this.dummy.position.set(0,.26,.04);this.dummy.rotation.set(0,0,0);this.dummy.scale.set(.36,.42,.34);this.dummy.updateMatrix();pick.matrixWorld.multiplyMatrices(a.frame,this.dummy.matrix);pick.visible=false;this.pickMeshes.push(pick)
  }
  const material=new THREE.MeshStandardMaterial({roughness:.88})
  this.meshes={ball:new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),material,counts.ball),box:new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,counts.box)}
  for(const mesh of Object.values(this.meshes)){mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),4.8);mesh.receiveShadow=true;this.root.add(mesh)}
  this.update(0,true)
 }
 isActive(id:string){return this.activities.find(a=>a.district.id===id)?.active??false}
 activate(id:string){const a=this.activities.find(a=>a.district.id===id);if(!a)return '';a.active=!a.active;a.time=0;this.update(0,true);return a.active?a.district.message:`${a.district.name}을 원래 모습으로 돌렸어요.`}
 update(dt:number,force=false){
  let changed=false
  for(const a of this.activities){
   if(!a.active&&!force)continue
   changed=true;a.time+=dt;const t=a.time,on=a.active,id=a.district.id
   a.parts.forEach((part,i)=>{
    this.dummy.position.copy(part.position);this.dummy.scale.copy(part.scale);this.dummy.rotation.set(0,0,0);this.color.copy(part.color)
    if(id==='windmill'){const angle=i*Math.PI/2+(on?t*1.6:0);this.dummy.position.x=Math.sin(angle)*.13;this.dummy.position.y=.43+Math.cos(angle)*.13;this.dummy.rotation.z=-angle}
    if(id==='market'||id==='harbor')this.color.multiplyScalar(on?1:.55)
    if(id==='orchard'&&on){this.dummy.position.set((i-2)*.026,.11,.23);this.dummy.scale.multiplyScalar(.85)}
    if(id==='camp'){this.dummy.scale.multiplyScalar(on?.8+.2*Math.sin(t*5+i):.08);this.dummy.position.y+=on?Math.sin(t*4+i)*.015:0}
    if(id==='observatory'){const angle=on?Math.sin(t*.7)*.9:0;this.dummy.rotation.y=angle;this.dummy.position.x=part.position.x*Math.cos(angle);this.dummy.position.z=.10-part.position.x*Math.sin(angle)}
    if(id==='mushroom'&&on){this.dummy.position.y+=Math.sin(t*2+i)*.035;this.dummy.rotation.z=Math.sin(t*2+i)*.12}
    if(id==='playground'){const angle=i*Math.PI/2+(on?t:0);this.dummy.position.x=Math.cos(angle)*.14;this.dummy.position.z=Math.sin(angle)*.14;this.dummy.rotation.y=-angle}
    if(id==='music'&&on){this.dummy.rotation.z=Math.sin(t*3+i)*.20;this.dummy.position.x+=Math.sin(t*3+i)*.025}
    if(id==='snow'||id==='tea'){if(!on)this.dummy.scale.multiplyScalar(.001);else this.dummy.position.y=.08+((i*.093-t*.11)% .40+.40)% .40}
    if(id==='library'){this.dummy.rotation.z=(i===0?1:-1)*(on?.12:1.15);this.dummy.position.x=(i===0?-1:1)*(on?.075:.033);this.dummy.position.y=on?.22:.28}
    this.dummy.updateMatrix();this.matrix.multiplyMatrices(a.frame,this.dummy.matrix);this.meshes[part.kind].setMatrixAt(part.index,this.matrix);this.meshes[part.kind].setColorAt(part.index,this.color)
   })
  }
  if(changed)for(const mesh of Object.values(this.meshes)){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true}
 }
}
