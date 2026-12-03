import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {createVillage} from '../src/hamworld-village.ts'
import {terrainRadius,terrainPoint,terrainNormal,makeTerrainGeometry} from '../src/hamworld-terrain.ts'

// Only procedural geometry/material wiring is tested here; no browser or visual QA is implied.
const gradient={addColorStop(){}}
const context={fillRect(){},beginPath(){},ellipse(){},fill(){},strokeRect(){},fillText(){},save(){},restore(){},translate(){},scale(){},createRadialGradient(){return gradient},createLinearGradient(){return gradient}}
const previousDocument=globalThis.document
globalThis.document={createElement(){return {width:0,height:0,getContext(){return context}}}}
let village
try{village=createVillage()}finally{if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument}

test('hill geometry, picking and walking use the same continuous surface',()=>{
 const geometry=makeTerrainGeometry(),positions=geometry.attributes.position,p=new THREE.Vector3()
 let min=Infinity,max=-Infinity
 for(let i=0;i<positions.count;i++){
  p.fromBufferAttribute(positions,i);assert.ok(Math.abs(p.length()-terrainRadius(p))<1e-6);min=Math.min(min,p.length());max=Math.max(max,p.length())
 }
 assert.ok(max-min>.12&&max-min<.30)
 village.group.updateMatrixWorld(true)
 for(let i=0;i<40;i++){
  const n=new THREE.Vector3(Math.cos(i*2.4),Math.sin(i*1.3),Math.sin(i*2.4)).normalize()
  const ray=new THREE.Raycaster(n.clone().multiplyScalar(10),n.clone().negate()),hit=ray.intersectObject(village.earth)[0]
  assert.ok(hit);assert.ok(Math.abs(hit.point.length()-terrainRadius(n))<.008)
  const normal=terrainNormal(n),tangent=new THREE.Vector3(.3,.4,.8).projectOnPlane(normal).normalize()
  assert.ok(Math.abs(normal.length()-1)<1e-9&&normal.dot(n)>.93)
  const neighbour=terrainPoint(n.clone().addScaledVector(tangent,1e-5)),delta=neighbour.sub(terrainPoint(n))
  assert.ok(Math.abs(delta.dot(normal))<1e-8,'Normal must match the actual hill slope')
 }
 geometry.dispose()
})

test('terrain seam and poles stay continuous',()=>{
 for(const n of [new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,-1)]){
  const a=n.clone().add(new THREE.Vector3(1e-7,0,0)),b=n.clone().add(new THREE.Vector3(-1e-7,0,0))
  assert.ok(Math.abs(terrainRadius(a)-terrainRadius(b))<1e-6)
  assert.ok(terrainNormal(a).distanceTo(terrainNormal(b))<1e-5)
 }
})

test('custom detail remains instanced, bounded and within the scene geometry budget',()=>{
 let calls=0,triangles=0,parts=0;const batches=[]
 village.group.traverse(obj=>{
  if(!(obj instanceof THREE.Mesh))return
  calls++;const count=obj instanceof THREE.InstancedMesh?obj.count:1;parts+=count;triangles+=(obj.geometry.index?.count??obj.geometry.attributes.position.count)/3*count
  for(const attribute of Object.values(obj.geometry.attributes))assert.ok(Array.from(attribute.array).every(Number.isFinite))
  if(obj instanceof THREE.InstancedMesh){batches.push(obj.name);assert.ok(Array.from(obj.instanceMatrix.array).every(Number.isFinite));assert.ok(obj.boundingSphere.radius>0&&Number.isFinite(obj.boundingSphere.radius));assert.equal(obj.castShadow,true);assert.equal(obj.receiveShadow,true)}
 })
 for(const name of ['arch','gable','tile','canopy','pine','rock','leaf'])assert.ok(batches.includes(`village-${name}`))
 assert.ok(calls<=30,`Unexpected mesh submissions: ${calls}`)
 assert.ok(triangles<1800000,`Unexpected triangle budget: ${triangles}`)
 console.log(`HAM WORLD village: ${parts} parts, ${calls} mesh submissions, ${triangles} triangles (not a GPU measurement).`)
})

test('lake tessellation and paths stay above hills; AO and reflections are connected',()=>{
 let lakes=0
 village.group.traverse(obj=>{
  if(!(obj instanceof THREE.Mesh)||obj instanceof THREE.InstancedMesh||obj===village.earth||obj.material.map)return
  const p=new THREE.Vector3(),positions=obj.geometry.attributes.position
  for(let i=0;i<positions.count;i++){p.fromBufferAttribute(positions,i);assert.ok(p.length()-terrainRadius(p)>.005,'Surface layer intersects terrain')}
  if(obj.material.envMap){lakes++;assert.ok(positions.count>1000);assert.equal(obj.material.envMap.mapping,THREE.EquirectangularReflectionMapping);assert.equal(obj.material.vertexColors,true)}
 })
 assert.equal(lakes,2)
 assert.ok(village.earth.material.aoMap);assert.equal(village.earth.material.aoMap.channel,1);assert.ok(village.earth.geometry.getAttribute('uv1'))
})
