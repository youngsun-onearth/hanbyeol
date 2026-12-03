import assert from 'node:assert/strict'
import * as THREE from 'three'
import {makeHam as before,disposeHam as disposeBefore} from './hamworld-model-before-instancing.ts'
import {makeHam as after,disposeHam as disposeAfter} from '../src/hamworld-model.ts'
import {createVillage} from '../src/hamworld-village.ts'
import {terrainRadius} from '../src/hamworld-terrain.ts'

// Compare the actual rendered primitive geometry/transforms/colors, not mesh counts alone.
function primitives(root){
 root.updateMatrixWorld(true)
 const list=[]
 root.traverseVisible(obj=>{
  if(!(obj instanceof THREE.Mesh))return
  const add=(matrix,color)=>list.push({matrix:matrix.elements.slice(),color:color.toArray(),geometry:obj.geometry,roughness:obj.material.roughness})
  if(obj instanceof THREE.InstancedMesh){for(let i=0;i<obj.count;i++){const matrix=new THREE.Matrix4(),color=new THREE.Color();obj.getMatrixAt(i,matrix);obj.getColorAt(i,color);add(matrix.premultiply(obj.matrixWorld),color)}}
  else add(obj.matrixWorld,obj.material.color)
 })
 return list
}
function sameNumbers(a,b){return a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<1e-6)}
function drawCalls(root){let calls=0;root.traverseVisible(o=>{if(o instanceof THREE.Mesh)calls++});return calls}
let oldCalls=0,newCalls=0
for(let i=0;i<15;i++)for(const photographed of [false,true]){
 const photo=photographed?new THREE.Texture():undefined,a=before(i,photo),b=after(i,photo)
 // Include walking transforms: body bob/sway and independently animated feet must survive.
 for(const ham of [a,b]){ham.root.position.set(.3,2.5,1.2);ham.root.rotation.set(.2,-.4,.7);ham.root.scale.setScalar(.4);ham.body.position.y=.019;ham.body.rotation.z=.023;ham.feet[0].position.z=.12;ham.feet[1].position.z=.04}
 const expected=primitives(a.root),actual=primitives(b.root);assert.equal(expected.length,actual.length)
 for(const old of expected){const index=actual.findIndex(item=>sameNumbers(old.matrix,item.matrix)&&sameNumbers(old.color,item.color)&&old.geometry.type===item.geometry.type&&old.roughness===item.roughness);assert.notEqual(index,-1,`Primitive changed for hamster ${i}, photo=${photographed}`);const [item]=actual.splice(index,1);assert.deepEqual(old.geometry.attributes.position.array,item.geometry.attributes.position.array);assert.deepEqual(old.geometry.index?.array,item.geometry.index?.array)}
 oldCalls+=drawCalls(a.root);newCalls+=drawCalls(b.root);disposeBefore(a);disposeAfter(b);photo?.dispose()
}
console.log(`All 15 hamsters, with/without photo and walking transforms: identical geometry/colors (matrix tolerance 1e-6). Mesh submissions ${oldCalls} -> ${newCalls}.`)

// Canvas is only a one-time texture source here. No browser rendering is claimed.
const gradient={addColorStop(){}}
const ctx={fillRect(){},beginPath(){},ellipse(){},fill(){},strokeRect(){},fillText(){},save(){},restore(){},translate(){},scale(){},createRadialGradient(){return gradient},createLinearGradient(){return gradient}}
globalThis.document={createElement(){return {width:0,height:0,getContext(){return ctx}}}}
const {group,earth}=createVillage();group.updateMatrixWorld(true)
let instances=0,triangles=0
group.traverse(obj=>{if(!(obj instanceof THREE.Mesh))return;const count=obj instanceof THREE.InstancedMesh?obj.count:1;instances+=count;triangles+=(obj.geometry.index?.count??obj.geometry.attributes.position.count)/3*count;assert.ok(Array.from(obj.geometry.attributes.position.array).every(Number.isFinite));if(obj instanceof THREE.InstancedMesh){assert.ok(Array.from(obj.instanceMatrix.array).every(Number.isFinite));assert.ok(obj.boundingSphere.radius>0)}})
assert.equal(earth.geometry.parameters.radius,3);assert.ok(drawCalls(group)<=30)
console.log(`Village: ${instances} parts, ${drawCalls(group)} mesh submissions, ${triangles} triangles; finite geometry and instance bounds.`)
// Existing ground-click picking must still hit the original radius in every direction.
for(const direction of [new THREE.Vector3(0,0,1),new THREE.Vector3(0,1,0),new THREE.Vector3(1,1,-1).normalize()]){const ray=new THREE.Raycaster(direction.clone().multiplyScalar(10),direction.clone().negate());const hit=ray.intersectObject(earth)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.length()-terrainRadius(direction))<.01)}
console.log('Ground picking still resolves to the spherical walking surface.')
