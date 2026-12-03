import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clayGeometries,clayGrain } from './hamworld-clay.ts'
import { makeTerrainGeometry,terrainPoint,terrainNormal } from './hamworld-terrain.ts'
import { createRoadNetwork,districts,directionAt,roadLift } from './hamworld-network.ts'
import { decorateDistricts } from './hamworld-districts.ts'

const R=3,up=new THREE.Vector3(0,1,0)
const palette={grass:'#b4d85f',leaf:'#83bc43',dark:'#459b64',path:'#ffe5a0',cream:'#fff0c2',pink:'#f07899',stone:'#c3becb'}
export function surfacePoint(lon:number,lat:number,r=R){
 const a=lon*Math.PI/180,b=lat*Math.PI/180
 return terrainPoint(new THREE.Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)),new THREE.Vector3(),r-R)
}

/** Rounded/custom shapes are shared by all instances, including their clay micro-grain. */
export class VillageBatch {
 private geometries=clayGeometries()
 private items=new Map<keyof VillageBatch['geometries'],{matrix:THREE.Matrix4;color:THREE.Color}[]>()
 private anchor=new THREE.Matrix4()
 private dummy=new THREE.Object3D()
 private lon=0
 private lat=0
 private occluders:{lon:number;lat:number;radius:number;strength:number}[]=[]
 at(lon:number,lat:number){this.lon=lon;this.lat=lat;const p=surfacePoint(lon,lat);this.anchor.compose(p,new THREE.Quaternion().setFromUnitVectors(up,terrainNormal(p)),new THREE.Vector3(1,1,1));return this}
 contact(radius:number,strength=.35){this.occluders.push({lon:this.lon,lat:this.lat,radius,strength});return this}
 bakeAO(){
  const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d')!;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1024,512)
  for(const o of this.occluders){
   const x=((o.lon/360+.25+1)%1)*1024,y=(.5-o.lat/180)*512,ry=o.radius/R/Math.PI*512,rx=ry/Math.max(.2,Math.cos(o.lat*Math.PI/180))
   for(const wrap of [-1024,0,1024]){ctx.save();ctx.translate(x+wrap,y);ctx.scale(rx,ry);const gradient=ctx.createRadialGradient(0,0,.1,0,0,1.5);gradient.addColorStop(0,`rgba(0,0,0,${o.strength})`);gradient.addColorStop(.55,`rgba(0,0,0,${o.strength*.6})`);gradient.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gradient;ctx.fillRect(-1.5,-1.5,3,3);ctx.restore()}
  }
  const texture=new THREE.CanvasTexture(c);texture.channel=1;texture.wrapS=THREE.RepeatWrapping;return texture
 }
 add(kind:keyof VillageBatch['geometries'],color:string,x:number,y:number,z:number,sx:number,sy=sx,sz=sx,rx=0,ry=0,rz=0){
  this.dummy.position.set(x,y,z);this.dummy.scale.set(sx,sy,sz);this.dummy.rotation.set(rx,ry,rz);this.dummy.updateMatrix()
  const list=this.items.get(kind)??[];list.push({matrix:new THREE.Matrix4().multiplyMatrices(this.anchor,this.dummy.matrix),color:new THREE.Color(color)});this.items.set(kind,list)
 }
 segment(a:THREE.Vector3,b:THREE.Vector3,color:string,radius:number){
  const direction=b.clone().sub(a),matrix=new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(up,direction.clone().normalize()),new THREE.Vector3(radius,direction.length(),radius))
  const list=this.items.get('pole')??[];list.push({matrix,color:new THREE.Color(color)});this.items.set('pole',list)
 }
 finish(parent:THREE.Group){
  const material=new THREE.MeshStandardMaterial({roughness:.94,vertexColors:true,bumpMap:clayGrain(),bumpScale:.012})
  for(const [kind,items] of this.items){
   const mesh=new THREE.InstancedMesh(this.geometries[kind],material,items.length)
   items.forEach((item,i)=>{mesh.setMatrixAt(i,item.matrix);mesh.setColorAt(i,item.color)})
   mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;mesh.computeBoundingSphere();mesh.matrixAutoUpdate=false;mesh.castShadow=true;mesh.receiveShadow=true;mesh.name=`village-${kind}`;parent.add(mesh)
  }
 }
}

function ribbon(points:THREE.Vector3[],width:number,radius:number,color:string,road=false){
 const positions:number[]=[],indices:number[]=[],normal=new THREE.Vector3(),tangent=new THREE.Vector3(),side=new THREE.Vector3()
 points.forEach((p,i)=>{
  normal.copy(p).normalize();tangent.subVectors(points[Math.min(i+1,points.length-1)],points[Math.max(i-1,0)]).normalize();side.crossVectors(normal,tangent).normalize()
  const localWidth=width*(1+.07*Math.sin(i*.18)+.04*Math.sin(i*.43))
  for(const sign of [-1,1]){const edge=p.clone().addScaledVector(side,sign*localWidth/2);terrainPoint(edge,edge,radius-R+(road?roadLift(edge):0));positions.push(edge.x,edge.y,edge.z)}
  if(i<points.length-1){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2)}
 })
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals()
 // Vertex winding is independent of route direction; double-sided only on the thin ground strips.
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.95,side:THREE.DoubleSide}));mesh.matrixAutoUpdate=false;mesh.receiveShadow=true;return mesh
}
function curve(coordinates:number[][],count=140){return new THREE.CatmullRomCurve3(coordinates.map(([lon,lat])=>surfacePoint(lon,lat)),false,'centripetal').getPoints(count).map(p=>terrainPoint(p,p))}

function junction(point:THREE.Vector3){
 const n=point.clone().normalize(),x=new THREE.Vector3(0,1,0).cross(n);if(x.lengthSq()<.01)x.set(1,0,0).projectOnPlane(n);x.normalize();const y=new THREE.Vector3().crossVectors(n,x),vertices:number[]=[],indices:number[]=[]
 for(let ring=0;ring<=3;ring++)for(let i=0;i<=24;i++){
  const a=i*Math.PI/12,p=point.clone().addScaledVector(x,Math.cos(a)*ring*.055).addScaledVector(y,Math.sin(a)*ring*.055);terrainPoint(p,p,.025+roadLift(p));vertices.push(p.x,p.y,p.z)
  if(ring<3&&i<24){const index=ring*25+i;indices.push(index,index+1,index+25,index+1,index+26,index+25)}
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals()
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:palette.path,roughness:.95,side:THREE.DoubleSide}));mesh.receiveShadow=true;return mesh
}

function grassTexture(){
 const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d')!
 ctx.fillStyle=palette.grass;ctx.fillRect(0,0,1024,512)
 let seed=8721;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<5200;i++){ctx.fillStyle=i%3?'#d6e79a50':'#90b65c24';ctx.beginPath();ctx.ellipse(random()*1024,random()*512,1+random()*2,.7+random(),0,0,Math.PI*2);ctx.fill()}
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return texture
}

export function createVillage(){
 const group=new THREE.Group(),batch=new VillageBatch()
 const earth=new THREE.Mesh(makeTerrainGeometry(),new THREE.MeshStandardMaterial({map:grassTexture(),roughness:1,bumpMap:clayGrain(),bumpScale:.009}));earth.receiveShadow=true;earth.castShadow=true;group.add(earth)
 const roads=createRoadNetwork(),routePoints=roads.edges.map(edge=>edge.points)
 for(const p of routePoints)group.add(ribbon(p,.22,R+.010,'#d8ba75',true),ribbon(p,.185,R+.018,palette.path,true))
 for(const node of roads.nodes)group.add(junction(node.point))
 // Raised planks and low handrails keep the path readable wherever it meets water.
 for(const points of routePoints)for(let i=1;i<points.length-1;i+=2){
  const p=points[i];if(roadLift(p)<.035)continue
  const normal=p.clone().normalize(),tangent=points[i+1].clone().sub(points[i-1]).normalize(),side=new THREE.Vector3().crossVectors(normal,tangent).normalize()
  const a=p.clone().addScaledVector(side,-.095),b=p.clone().addScaledVector(side,.095);terrainPoint(a,a,.035+roadLift(a));terrainPoint(b,b,.035+roadLift(b));batch.segment(a,b,'#d1a476',.016)
  if(i%4===1)for(const end of [a,b])batch.segment(end,end.clone().addScaledVector(normal,.10),'#e5c18c',.012)
 }
 const nearPath=(lon:number,lat:number,clearance:number)=>{const p=surfacePoint(lon,lat);return routePoints.some(route=>route.some((q,i)=>i%3===0&&p.distanceToSquared(q)<clearance*clearance))}

 function flower(x:number,y:number,z:number,size:number,color:string,vertical=false){
  if(vertical)batch.add('pole','#88ac59',x,y+size*.9,z,size*.13,size*1.8,size*.13)
  const cy=vertical?y+size*2:y
  const petals=vertical?12:5
  for(let j=0;j<petals;j++){const a=j*Math.PI*2/petals;batch.add('ball',color,x+Math.cos(a)*size,cy+(vertical?Math.sin(a)*size:0),z+(vertical?0:Math.sin(a)*size),size*(vertical?.73:.63),vertical?size*.37:size*.34,vertical?size*.27:size*.65,0,0,vertical?a:0)}
  batch.add('ball',vertical?'#b8834b':'#f4ce6e',x,cy,z+(vertical?size*.25:0),size*.62,vertical?size*.62:size*.4,size*.35)
  if(vertical){batch.add('leaf','#79b843',x-size*.55,y+size*.8,z,size*.65,size*.75,size*.3,0,.4,-.5);batch.add('leaf','#9bc84e',x+size*.55,y+size*.6,z,size*.65,size*.75,size*.3,0,-.4,.5)
   for(let j=0;j<19;j++){const a=j*2.39996,r=Math.sqrt(j/19)*size*.49;batch.add('ball',j%2?'#bd8043':'#d49a50',x+Math.cos(a)*r,cy+Math.sin(a)*r,z+size*.55,size*.09,size*.085,size*.035)}
  }
 }
 function tree(lon:number,lat:number,pine=false,scale=1){
  batch.at(lon,lat).contact(.25*scale,.44);batch.add('pole','#b9854c',0,.15*scale,0,.042*scale,.30*scale,.042*scale)
  for(const sign of [-1,1])batch.add('pole','#c49255',sign*.04*scale,.22*scale,0,.025*scale,.18*scale,.025*scale,0,0,sign*.5)
  if(pine){for(let j=0;j<3;j++)batch.add('pine',j%2?'#58ac72':'#409564',0,(.15+j*.14)*scale,0,(.23-j*.048)*scale,.31*scale,(.23-j*.048)*scale,0,j*.3,0)}
  else {batch.add('canopy',palette.leaf,0,.38*scale,0,.25*scale,.28*scale,.23*scale);for(let j=0;j<5;j++){const a=j*2.4;batch.add('ball',j%2?'#b0d451':'#92c244',Math.cos(a)*.17*scale,(.31+(j%3)*.10)*scale,Math.sin(a)*.16*scale,.12*scale,.13*scale,.12*scale)}if(Math.round(lon)%3===0)flower(.1,.50*scale,.14,.035,'#f9a2c7')}
 }
 // Keep the front central lawns and landmark footprints open for the residents.
 const landmarks=[[-30,29,14],[-2,18,12],[9,-15,13],[38,-34,12],[-37,-19,23],[29,2,10],...districts.map(d=>[d.lon,d.lat,11])]
 const landmarkDirections=landmarks.map(([lon,lat,radius])=>({normal:directionAt(lon,lat),radius:radius*Math.PI/180}))
 const nearLandmark=(lon:number,lat:number,factor=1)=>{const normal=directionAt(lon,lat);return landmarkDirections.some(site=>normal.angleTo(site.normal)<site.radius*factor)}
 // Compose the spaces beside every loop with seating, lights, tiny gardens and woodland objects.
 let roadsideIndex=0
 for(const points of routePoints)for(let i=12;i<points.length-8;i+=20){
  const normal=points[i].clone().normalize(),tangent=points[i+1].clone().sub(points[i-1]).normalize(),side=new THREE.Vector3().crossVectors(normal,tangent).normalize()
  const site=terrainPoint(points[i].clone().addScaledVector(side,(roadsideIndex%2?1:-1)*.25)),lon=Math.atan2(site.x,site.z)*180/Math.PI,lat=Math.asin(site.clone().normalize().y)*180/Math.PI
  if(nearLandmark(lon,lat,.9)||nearPath(lon,lat,.13)||roadLift(site)>.005)continue
  const variant=roadsideIndex++%7;batch.at(lon,lat).contact(.075,.18)
  if(variant===0){batch.add('box','#d4ae79',0,.055,0,.17,.025,.07);for(const x of [-.055,.055])batch.add('box','#bd9867',x,.025,0,.02,.05,.05);batch.add('box','#e2bf8a',0,.10,-.025,.17,.045,.018)}
  else if(variant===1){batch.add('pole','#b99a6b',0,.09,0,.009,.18,.009);batch.add('ball','#ffe6a4',0,.19,0,.028,.035,.028);batch.add('cone','#c4a0b7',0,.23,0,.045,.035,.045)}
  else if(variant===2){flower(0,.04,0,.034,'#f1a7c6');batch.add('leaf','#9abd5c',.035,.02,.04,.025,.10,.07)}
  else if(variant===3){batch.add('pole','#f6e6bf',0,.04,0,.017,.08,.017);batch.add('ball','#d9a1bf',0,.09,0,.065,.035,.058);for(const x of [-.025,.025])batch.add('ball','#fff1d4',x,.118,.01,.012,.005,.012)}
  else if(variant===4){batch.add('pole','#c4afa3',0,.055,0,.018,.11,.018);batch.add('ball','#dbd2c1',0,.11,0,.065,.02,.06);batch.add('ball','#a4d4df',0,.125,0,.048,.005,.043)}
  else if(variant===5){for(let j=0;j<3;j++)batch.add('rock',j%2?'#c6b8a5':'#d9c9aa',(j-1)*.035,.024+j*.006,Math.sin(j)*.02,.027,.025,.031);batch.add('leaf','#a2bf67',.06,.015,.025,.025,.09,.06)}
  else {batch.add('pole','#bc966b',0,.065,0,.015,.13,.015);batch.add('box','#acd0c8',0,.14,0,.08,.065,.055);batch.add('box','#f9e5b6',0,.15,.029,.047,.009,.006)}
 }
 for(let i=0;i<170;i++){
  const lat=Math.asin(1-2*(i+.5)/170)*180/Math.PI,lon=((i*137.508+180)%360)-180
  if(nearLandmark(lon,lat))continue
  if(nearPath(lon,lat,.25))continue
  tree(lon,lat,i%3===0,.58+(i%7)*.12)
 }
 for(let i=0;i<180;i++){
  const lat=Math.asin(1-2*(i+.5)/180)*180/Math.PI,lon=((i*137.508+71)%360)-180
  if(nearLandmark(lon,lat,.8))continue
  if(nearPath(lon,lat,.14))continue
  batch.at(lon,lat).contact(.13,.28);flower(0,.07,0,.045,['#f68ac0','#fff5cc','#ffae56'][i%3]);batch.add('canopy','#83b83d',.06,.045,-.04,.11,.09,.10)
  if(i%2===0)flower(-.09,.045,.07,.035,'#fff5d7')
  for(let j=0;j<3;j++)batch.add('leaf',j%2?'#b2cf4e':'#81b842',-.06+j*.035,.025,-.07,.028,.09,.09,0,j*2,0)
 }
 // Low ground cover fills the gaps without obstructing paths or competing with district landmarks.
 for(let i=0;i<260;i++){
  const lat=Math.asin(1-2*(i+.5)/260)*180/Math.PI,lon=((i*137.508+29)%360)-180
  if(nearLandmark(lon,lat,.85)||nearPath(lon,lat,.16))continue
  batch.at(lon,lat).contact(.065,.14)
  if(i%4===0){batch.add('rock','#d9caaa',0,.025,0,.055,.04,.045);batch.add('leaf','#9ec951',.04,.02,.025,.04,.09,.07,0,i,0)}
  else for(let j=0;j<2;j++)batch.add('leaf',i%2?'#8dbf47':'#b4d45d',j*.035,.02,0,.03,.10,.08,0,i+j*2,0)
 }
 // Dense, composed gardens around the conservatory, rather than uniform scattered dots.
 for(let i=0;i<24;i++){
  const lon=-10+(i%6)*2.2,lat=-3+Math.floor(i/6)*2.8
  if(nearPath(lon,lat,.12))continue
  batch.at(lon,lat).contact(.075,.28)
  const height=.07+(i%3)*.025;batch.add('pole','#80a940',0,height/2,0,.009,height,.009)
  if(i%3){for(let j=0;j<3;j++)batch.add('ball',i%2?'#fa85bf':'#ffcd46',Math.cos(j*2.1)*.025,height,Math.sin(j*2.1)*.025,.032,.062,.032,0,0,Math.sin(j*2.1)*.2)}else flower(0,height,0,.035,'#f780a9')
  batch.add('leaf','#84b941',-.027,.035,0,.025,.10,.08,0,.4,-.3)
 }

 function window(x:number,y:number,z:number,size=.075){
  batch.add('arch','#c99150',x,y,z,size*1.23,size*1.42,.035)
  batch.add('arch','#ffe37e',x,y,z+.024,size,size*1.15,.018)
  batch.add('box','#fff0c6',x,y,z+.03,size*.08,size*1.18,.012);batch.add('box','#fff0c6',x,y,z+.03,size,size*.08,.012)
 }
 function cottage(lon:number,lat:number,color:string){
  batch.at(lon,lat).contact(.48,.48);batch.add('box','#e3c99b',0,.015,0,.60,.10,.44);batch.add('box',palette.cream,0,.23,0,.56,.46,.40)
  batch.add('gable',palette.cream,0,.44,0,.56,.28,.40)
  // Rounded clay roof tiles overlap into a pitched roof.
  for(const sign of [-1,1])for(let row=0;row<4;row++)for(let col=0;col<5;col++){
   batch.add('tile',color,sign*(.045+row*.075),.66-row*.058,(col-2)*.105,.12,.32,.128,0,0,-sign*.65)
  }
  batch.add('box','#eccb97',.18,.64,-.08,.10,.24,.10);batch.add('box','#f7dfa7',.18,.77,-.08,.14,.05,.14)
  batch.add('arch','#debb83',.04,.13,.216,.185,.28,.035);batch.add('arch','#bf8054',.04,.13,.24,.143,.25,.018);batch.add('ball','#ffe18b',.07,.13,.26,.012)
  for(let j=0;j<4;j++)batch.add('box','#a96f4e',-.009+j*.032,.095,.252,.004,.16,.007)
  for(let row=0;row<4;row++)for(let col=0;col<5;col++){const x=-.23+col*.115+(row%2)*.025;if(Math.abs(x-.04)<.10||row===2)continue;batch.add('box',row%2?'#f3d9a3':'#f6deb0',x,.055+row*.087,.201,.095,.052,.025)}
  window(-.16,.29,.22,.095);window(.16,.36,.22,.08)
  for(let j=0;j<9;j++){const a=(j/8)*Math.PI;const x=Math.cos(a)*.47,z=.25+Math.sin(a)*.22;batch.add('pole','#d6b079',x,.09,z,.022,.18,.022);if(j<8){const next=(j+1)/8*Math.PI;batch.add('ball','#e5c28a',(x+Math.cos(next)*.47)/2,.09,(z+.25+Math.sin(next)*.22)/2,.10,.016,.018,0,-a,0)}}
  flower(-.28,.04,.32,.055,'#e9a5bf');flower(.26,.04,.33,.05,'#fff3da')
 }
 cottage(9,-15,'#f08ba9');cottage(38,-34,'#aa9ace');cottage(-125,-12,'#f0b484')

 // Cream castle, scalloped battlements, pink tiled turrets and little flags.
 batch.at(-30,29).contact(.62,.55);batch.add('box','#f5dcac',0,.23,0,.64,.46,.30)
 for(let row=0;row<5;row++)for(let col=0;col<6;col++){const x=-.28+col*.108+(row%2)*.02;if(Math.abs(x)<.12&&row<3)continue;batch.add('box',row%2?'#ffedc8':'#f3d8aa',x,.06+row*.083,.155,.10,.07,.025)}
 for(const sign of [-1,1]){
  batch.add('pole','#f8e5bc',sign*.28,.32,0,.145,.64,.145)
  batch.add('cone','#e76d87',sign*.28,.78,0,.21,.36,.21)
  for(let ring=0;ring<4;ring++)for(let j=0;j<12;j++){const a=(j+(ring%2)*.5)*Math.PI/6,r=.19-ring*.043;batch.add('tile',ring%2?'#ed7c91':'#f28a9e',sign*.28+Math.cos(a)*r,.64+ring*.08,Math.sin(a)*r,.11-ring*.015,.29,.115,-.55,-a+Math.PI/2,0)}
  for(let row=0;row<6;row++)for(let j=0;j<10;j++){const a=(j+(row%2)*.5)*Math.PI/5;batch.add('box',row%2?'#ffedc9':'#efd3a2',sign*.28+Math.cos(a)*.142,.055+row*.09,Math.sin(a)*.142,.08,.065,.025,0,-a+Math.PI/2,0)}
  batch.add('pole','#deb879',sign*.28,1.02,0,.009,.21,.009);batch.add('box','#ed92a7',sign*.28+.06,1.08,0,.12,.06,.012)
  window(sign*.28,.43,.143,.075)
 }
 for(let i=0;i<7;i++)batch.add('box','#ffefce',(i-3)*.095,.50,.145,.065,.095,.075)
 batch.add('arch','#dfbc83',0,.15,.167,.24,.33,.05);batch.add('arch','#a97b4f',0,.15,.20,.18,.28,.02);batch.add('ball','#f5d584',.035,.13,.225,.014)

 // A small glass conservatory; opaque blue panes avoid expensive transparency sorting.
 batch.at(-2,18).contact(.31,.40);batch.add('pole','#c5b5d3',0,.045,0,.27,.09,.27);batch.add('ball','#b1dfed',0,.24,0,.25,.30,.25)
 for(let i=0;i<10;i++){
  const a=i*Math.PI*2/10
  for(let j=0;j<8;j++){const b=j/8*Math.PI/2;batch.add('ball','#f1e9e9',Math.cos(a)*Math.cos(b)*.255,.10+Math.sin(b)*.44,Math.sin(a)*Math.cos(b)*.255,.016,.045,.016,Math.sin(a)*b,0,-Math.cos(a)*b)}
 }
 batch.add('ball','#c8b9d2',0,.55,0,.07,.04,.07);window(0,.13,.254,.095)

 // Tessellated water follows the hills. A triangle fan alone would cut through the globe.
 const sky=document.createElement('canvas');sky.width=256;sky.height=128;const skyContext=sky.getContext('2d')!
 const skyGradient=skyContext.createLinearGradient(0,0,0,128);skyGradient.addColorStop(0,'#8fcbed');skyGradient.addColorStop(.5,'#f9f7dc');skyGradient.addColorStop(1,'#a1c8c8');skyContext.fillStyle=skyGradient;skyContext.fillRect(0,0,256,128);skyContext.fillStyle='#fffbe8';skyContext.beginPath();skyContext.ellipse(64,35,22,12,0,0,Math.PI*2);skyContext.fill()
 const waterSky=new THREE.CanvasTexture(sky);waterSky.colorSpace=THREE.SRGBColorSpace;waterSky.mapping=THREE.EquirectangularReflectionMapping
 function lake(lon:number,lat:number,rx:number,ry:number){
  const centre=surfacePoint(lon,lat).normalize(),east=new THREE.Vector3().crossVectors(up,centre).normalize(),north=new THREE.Vector3().crossVectors(centre,east).normalize()
  const outline:THREE.Vector3[]=[],vertices:number[]=[],colors:number[]=[],indices:number[]=[],segments=96,rings=16
  const deep=new THREE.Color('#39a9d6'),shallow=new THREE.Color('#8cdbdf')
  for(let ring=0;ring<=rings;ring++)for(let i=0;i<=segments;i++){
   const a=i*Math.PI*2/segments,k=1+.13*Math.sin(a*3)+.075*Math.cos(a*5)+.025*Math.sin(a*9),t=ring/rings
   const p=centre.clone().multiplyScalar(R).addScaledVector(east,Math.cos(a)*rx*k*t).addScaledVector(north,Math.sin(a)*ry*k*t);terrainPoint(p,p,.026);vertices.push(p.x,p.y,p.z)
   const color=deep.clone().lerp(shallow,Math.pow(t,4)*.9);colors.push(color.r,color.g,color.b)
   if(ring===rings)outline.push(p)
   if(ring<rings&&i<segments){const index=ring*(segments+1)+i;indices.push(index,index+1,index+segments+1,index+1,index+segments+2,index+segments+1)}
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals()
  const water=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.04,envMap:waterSky,envMapIntensity:.65,side:THREE.DoubleSide}));water.receiveShadow=true;group.add(water)
  group.add(ribbon(outline,.12,R+.019,'#e4cf96'),ribbon(outline,.038,R+.030,'#b1e4dd'))
  outline.forEach((p,i)=>{if(i%3)return;const n=p.clone().normalize(),lon=Math.atan2(n.x,n.z)*180/Math.PI,lat=Math.asin(n.y)*180/Math.PI;if(nearPath(lon,lat,.17))return;batch.at(lon,lat).contact(.08,.23);batch.add('rock',i%2?'#e2d6b9':'#c3c0c8',0,.04,0,.065+(i%4)*.011,.06+(i%5)*.008,.065,0,i,0)})
  for(let j=0;j<(rx>.3?22:5);j++){
   const x=Math.sin(j*7.1)*rx*.7,y=Math.cos(j*4.7)*ry*.7,points=[]
   if((x/rx)**2+(y/ry)**2>.6)continue
   for(let k=0;k<12;k++){const p=centre.clone().multiplyScalar(R).addScaledVector(east,x+(k-5.5)*rx*.023).addScaledVector(north,y+Math.sin(k*.4)*.012);points.push(terrainPoint(p,p,.035))}
   group.add(ribbon(points,j%3===0?.012:.006,R+.036,j%3===0?'#e1f9ee':'#a5e6ee'))
  }
 }
 lake(-37,-19,.57,.98);lake(32,25,.23,.17)

 for(const [lon,lat,size] of [[-13,-39,.16],[30,2,.17],[44,43,.15],[58,-43,.15],[-120,35,.15]]){
  batch.at(lon,lat).contact(.25,.38);batch.add('ball','#e7d5a4',0,.025,0,.22,.04,.21);flower(0,.03,0,size,'#ffcf38',true)
  for(let i=0;i<11;i++){const a=i*Math.PI*2/11;batch.add('ball','#f7e4bb',Math.cos(a)*.22,.045,Math.sin(a)*.21,.042,.035,.036)}
 }

 // Toy railway follows the same spherical surface as the walking residents.
 const rail=curve([[58,13],[37,-3],[30,-18],[19,-32],[14,-49],[28,-61]],125)
 const edges:THREE.Vector3[][]=[[],[]]
 rail.forEach((p,i)=>{
  const tangent=rail[Math.min(i+1,rail.length-1)].clone().sub(rail[Math.max(0,i-1)]).normalize(),side=new THREE.Vector3().crossVectors(p.clone().normalize(),tangent).normalize()
  for(let j=0;j<2;j++){const q=p.clone().addScaledVector(side,(j?1:-1)*.055);edges[j].push(terrainPoint(q,q,.052))}
  if(i%3===0)batch.segment(terrainPoint(p.clone().addScaledVector(side,-.09)),terrainPoint(p.clone().addScaledVector(side,.09)),'#c7a17a',.025)
 })
 for(const edge of edges)for(let i=1;i<edge.length;i++)batch.segment(edge[i-1],edge[i],'#f0d7aa',.012)
 batch.at(40,0).contact(.20,.28);batch.add('box','#b58bdb',0,.15,0,.26,.21,.14);batch.add('box','#e2a3ce',0,.28,0,.31,.055,.19);batch.add('pole','#e2b276',.11,.32,0,.035,.14,.035)
 for(const x of [-.08,.08]){batch.add('ball','#aa8666',x,.055,.085,.045,.045,.024);window(x,.16,.08,.052)}

 // The sign is a single small canvas, with a modeled bow and posts.
 const signCanvas=document.createElement('canvas');signCanvas.width=512;signCanvas.height=128;const ctx=signCanvas.getContext('2d')!
 ctx.fillStyle='#f9e4b8';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#df8f9a';ctx.lineWidth=18;ctx.strokeRect(9,9,494,110);ctx.fillStyle='#926544';ctx.font='bold 57px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('HAM WORLD',256,69)
 const signTexture=new THREE.CanvasTexture(signCanvas);signTexture.colorSpace=THREE.SRGBColorSpace
 const signGeometry=new THREE.PlaneGeometry(1.25,.32,24,6),signPositions=signGeometry.attributes.position
 for(let i=0;i<signPositions.count;i++){const x=signPositions.getX(i);signPositions.setY(i,signPositions.getY(i)+.055*(1-(x/.625)**2));signPositions.setZ(i,.04*(1-(x/.625)**2))}signGeometry.computeVertexNormals()
 const sign=new THREE.Mesh(signGeometry,new THREE.MeshStandardMaterial({map:signTexture,roughness:.94,side:THREE.DoubleSide}));const anchor=new THREE.Group();anchor.position.copy(surfacePoint(0,49));anchor.quaternion.setFromUnitVectors(up,terrainNormal(anchor.position));sign.position.y=.43;sign.castShadow=true;sign.receiveShadow=true;anchor.add(sign);group.add(anchor)
 batch.at(0,49);for(const x of [-.47,.47])batch.add('pole','#c7a077',x,.20,0,.035,.40,.035)
 for(const x of [-.10,.10])batch.add('ball','#e68d9f',x,.65,.03,.13,.08,.05,0,0,x>0?.25:-.25);batch.add('ball','#f8d99b',0,.65,.08,.065)
 decorateDistricts(batch)
 // Merge the static ground ribbons, water and ripples by material, without changing their geometry.
 const surfaces=new Map<string,THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]>()
 for(const child of group.children){if(child instanceof THREE.Mesh&&child.material instanceof THREE.MeshStandardMaterial&&!child.material.map&&!child.material.envMap){const key=`${child.material.color.getHex()}:${child.material.roughness}:${child.material.side}:${child.material.vertexColors}`;const list=surfaces.get(key)??[];list.push(child);surfaces.set(key,list)}}
 for(const meshes of surfaces.values()){
  if(meshes.length<2)continue
  const merged=mergeGeometries(meshes.map(mesh=>mesh.geometry),false)
  if(!merged)throw Error('Village surface geometry could not be merged')
  const material=meshes[0].material,mesh=new THREE.Mesh(merged,material);mesh.matrixAutoUpdate=false;mesh.receiveShadow=true;group.add(mesh)
  for(const old of meshes){group.remove(old);old.geometry.dispose();if(old.material!==material)old.material.dispose()}
 }
 earth.material.aoMap=batch.bakeAO();earth.material.aoMapIntensity=.85
 batch.finish(group);group.updateMatrixWorld(true)
 // The village never moves relative to the globe. Camera orbit doesn't invalidate these matrices.
 group.traverse(object=>{object.matrixAutoUpdate=false;object.matrixWorldAutoUpdate=false})
 const bridgeSamples=routePoints.flat().filter(p=>roadLift(p)>.001),walkPoint=new THREE.Vector3()
 const walkOffset=(direction:THREE.Vector3)=>{const lift=roadLift(direction);if(lift<.001)return 0;terrainPoint(direction,walkPoint);return bridgeSamples.some(p=>p.distanceToSquared(walkPoint)<.0169)?lift+.048:.026}
 return {group,earth,roads,walkOffset}
}
