import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function arch(){
 const shape=new THREE.Shape();shape.moveTo(-.5,-.5);shape.lineTo(.5,-.5);shape.lineTo(.5,0);shape.absarc(0,0,.5,0,Math.PI,false);shape.lineTo(-.5,-.5)
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.055,bevelThickness:.045,curveSegments:10});geometry.translate(0,0,-.5);return geometry
}
function gable(){
 const shape=new THREE.Shape();shape.moveTo(-.5,0);shape.quadraticCurveTo(-.23,.48,0,.70);shape.quadraticCurveTo(.23,.48,.5,0);shape.closePath()
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:true,bevelSegments:2,bevelSize:.035,bevelThickness:.04,curveSegments:8});geometry.translate(0,0,-.5);return geometry
}
function tile(){
 // Hand-pressed overlapping tile: curved section, thick rolled lip, rounded corners.
 const geometry=new RoundedBoxGeometry(1,.18,1,2,.08),p=geometry.attributes.position
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,p.getY(i)+.11*Math.cos(x*Math.PI)+.035*Math.cos(z*Math.PI))}
 geometry.computeVertexNormals();return geometry
}
function foliage(pine:boolean){
 const geometry=pine?new THREE.LatheGeometry([new THREE.Vector2(0,0),new THREE.Vector2(.65,.015),new THREE.Vector2(.94,.06),new THREE.Vector2(1,.15),new THREE.Vector2(.83,.27),new THREE.Vector2(.62,.44),new THREE.Vector2(.43,.62),new THREE.Vector2(.25,.81),new THREE.Vector2(.12,.95),new THREE.Vector2(0,1.04)],18):new THREE.SphereGeometry(1,20,14)
 const p=geometry.attributes.position,colors=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x)
  const scallop=pine?1+.11*Math.cos(a*7)*Math.pow(Math.max(0,1-y),2):1+.07*Math.sin(x*7+y*3)*Math.cos(z*7-y*4)+.035*Math.cos(y*11+z*4)
  p.setXYZ(i,x*scallop,y,z*scallop)
  const shade=pine?.87+.13*Math.min(1,Math.max(0,y*2)):.94+.06*Math.sin(x*7+y*3)*Math.cos(z*7-y*4)
  colors.push(shade,shade,shade)
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();return geometry
}
function rock(){
 const geometry=new THREE.SphereGeometry(1,12,8),p=geometry.attributes.position
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=1+.13*Math.sin(x*8+z*3)*Math.cos(y*6);p.setXYZ(i,x*s,y*(.90+.08*Math.cos(x*5)),z*s)}
 geometry.computeVertexNormals();return geometry
}
function leaf(){
 const geometry=new THREE.SphereGeometry(1,12,8),p=geometry.attributes.position
 for(let i=0;i<p.count;i++){const z=p.getZ(i);p.setX(i,p.getX(i)*(.72+.23*z));p.setY(i,p.getY(i)*.18+.20*(1-z*z))}
 geometry.computeVertexNormals();return geometry
}
export function clayGeometries(){
 const geometries={ball:new THREE.SphereGeometry(1,16,12),box:new RoundedBoxGeometry(1,1,1,2,.10),cone:new THREE.ConeGeometry(1,1,20),pole:new THREE.CylinderGeometry(.88,1,1,12),arch:arch(),gable:gable(),tile:tile(),canopy:foliage(false),pine:foliage(true),rock:rock(),leaf:leaf()}
 // One shared vertex-color material also carries subtle baked cavity shading on the foliage.
 for(const geometry of Object.values(geometries)){if(!geometry.hasAttribute('color')){const colors=new Float32Array(geometry.attributes.position.count*3);colors.fill(1);geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))}}
 return geometries
}

/** Small, repeatable micro-grain. Computed once; no shader noise evaluated each frame. */
export function clayGrain(){
 const pixels=new Uint8Array(64*64*4);let seed=1923
 for(let i=0;i<64*64;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=125+(seed%13);pixels.set([v,v,v,255],i*4)}
 const texture=new THREE.DataTexture(pixels,64,64);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;texture.repeat.set(5,5);return texture
}
