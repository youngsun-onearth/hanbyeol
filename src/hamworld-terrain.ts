import * as THREE from 'three'

export const HAM_RADIUS=3
/** Smooth 3D noise on the unit sphere: no longitude seam or polar discontinuity. */
export function terrainRadius(direction:THREE.Vector3){
 const length=direction.length(),x=direction.x/length,y=direction.y/length,z=direction.z/length
 return HAM_RADIUS+.075+.065*Math.sin(x*4.2+z*2.1)*Math.cos(y*4.6-z*.8)
  +.032*Math.sin(z*7.1+y*2.2)*Math.cos(x*5.3-y*1.6)
  +.025*Math.cos(x*2.3-y*3.8+z*1.5)
}
export function terrainPoint(direction:THREE.Vector3,target=new THREE.Vector3(),offset=0){
 const radius=terrainRadius(direction)+offset
 return target.copy(direction).normalize().multiplyScalar(radius)
}
const n=new THREE.Vector3(),sample=new THREE.Vector3(),gradient=new THREE.Vector3()
/** The same geometric normal drives foundations and hamster feet. No per-frame allocations. */
export function terrainNormal(direction:THREE.Vector3,target=new THREE.Vector3()){
 n.copy(direction).normalize();const e=.0005
 sample.copy(n);sample.x+=e;const xp=terrainRadius(sample);sample.x-=2*e;const xm=terrainRadius(sample)
 sample.copy(n);sample.y+=e;const yp=terrainRadius(sample);sample.y-=2*e;const ym=terrainRadius(sample)
 sample.copy(n);sample.z+=e;const zp=terrainRadius(sample);sample.z-=2*e;const zm=terrainRadius(sample)
 gradient.set((xp-xm)/(2*e),(yp-ym)/(2*e),(zp-zm)/(2*e)).projectOnPlane(n)
 return target.copy(n).addScaledVector(gradient,-1/terrainRadius(n)).normalize()
}

export function makeTerrainGeometry(){
 const geometry=new THREE.SphereGeometry(HAM_RADIUS,128,80),positions=geometry.attributes.position,p=new THREE.Vector3()
 for(let i=0;i<positions.count;i++){p.fromBufferAttribute(positions,i);terrainPoint(p,p);positions.setXYZ(i,p.x,p.y,p.z)}
 geometry.computeVertexNormals();geometry.computeBoundingSphere();geometry.setAttribute('uv1',geometry.attributes.uv.clone())
 return geometry
}
