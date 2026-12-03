import * as THREE from 'three'
import { terrainPoint } from './hamworld-terrain.ts'

export const districts=[
 {id:'market',name:'도토리 시장',lon:77,lat:8,color:'#f3b166',action:'가게 열기',message:'시장에 불이 켜졌어요. 도토리 가게가 문을 열었어요!'},
 {id:'windmill',name:'바람 언덕',lon:134,lat:45,color:'#8cbcd9',action:'풍차 돌리기',message:'바람 언덕의 풍차가 돌아가요!'},
 {id:'orchard',name:'사과 과수원',lon:-110,lat:42,color:'#aacb64',action:'사과 수확하기',message:'잘 익은 사과를 바구니에 담았어요!'},
 {id:'camp',name:'별빛 캠핑장',lon:-173,lat:2,color:'#f3b676',action:'모닥불 켜기',message:'모닥불이 피어났어요. 잠시 쉬어 가요.'},
 {id:'observatory',name:'북쪽 별 관측소',lon:0,lat:82,color:'#a49acb',action:'망원경 움직이기',message:'망원경으로 하늘의 별을 찾고 있어요.'},
 {id:'mushroom',name:'버섯 요정숲',lon:-79,lat:-42,color:'#e4a4c6',action:'버섯 깨우기',message:'버섯 요정들이 고개를 흔들며 인사해요!'},
 {id:'playground',name:'무지개 놀이터',lon:112,lat:-34,color:'#e995ad',action:'회전놀이 시작',message:'빙글빙글! 무지개 회전놀이가 시작됐어요.'},
 {id:'harbor',name:'조개 등대마을',lon:-78,lat:8,color:'#8ac9d9',action:'등대 켜기',message:'조개 등대가 먼 길을 비춰 줘요.'},
 {id:'music',name:'숲속 음악광장',lon:176,lat:-43,color:'#cba0da',action:'풍경종 울리기',message:'숲속 풍경종이 반짝이며 흔들려요.'},
 {id:'snow',name:'남쪽 눈꽃마을',lon:0,lat:-82,color:'#bbd8ed',action:'눈 내리기',message:'눈꽃마을에 포근한 눈이 내려요!'},
 {id:'tea',name:'꽃차 정원',lon:58,lat:49,color:'#e5b1c6',action:'꽃에 물 주기',message:'꽃차 정원에 촉촉한 물을 주고 있어요.'},
 {id:'library',name:'나무 도서관',lon:-163,lat:43,color:'#c5ac87',action:'이야기책 펼치기',message:'커다란 이야기책이 펼쳐졌어요!'},
] as const
export type District=typeof districts[number]
export function directionAt(lon:number,lat:number){const a=lon*Math.PI/180,b=lat*Math.PI/180;return new THREE.Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))}
export function districtFrame(d:District){const n=directionAt(d.lon,d.lat);return new THREE.Matrix4().compose(terrainPoint(n),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),n),new THREE.Vector3(1,1,1))}
export function districtGate(d:District){return terrainPoint(new THREE.Vector3(0,0,.63).applyMatrix4(districtFrame(d)))}
export type RoadNode={id:string;point:THREE.Vector3}
export type RoadEdge={from:string;to:string;points:THREE.Vector3[]}
const obstacles=[[-30,29,.57],[-2,18,.43],[9,-15,.57],[38,-34,.57],[-125,-12,.57],[0,49,.44],...districts.map(d=>[d.lon,d.lat,.55])].map(([lon,lat,radius])=>({normal:directionAt(lon,lat),angle:radius/3}))
function clearPoint(p:THREE.Vector3){
 const n=p.clone().normalize()
 for(let pass=0;pass<2;pass++)for(const obstacle of obstacles)if(n.angleTo(obstacle.normal)<obstacle.angle){let side=n.clone().projectOnPlane(obstacle.normal);if(side.lengthSq()<1e-8)side=new THREE.Vector3(1,0,0).projectOnPlane(obstacle.normal);side.normalize();n.copy(obstacle.normal).multiplyScalar(Math.cos(obstacle.angle+.015)).addScaledVector(side,Math.sin(obstacle.angle+.015))}
 return terrainPoint(n)
}
function detour(input:THREE.Vector3[]){
 let points=input
 for(const obstacle of obstacles){
  const result:THREE.Vector3[]=[]
  for(let i=0;i<points.length;i++){
   if(points[i].angleTo(obstacle.normal)>=obstacle.angle||i===0||i===points.length-1){result.push(points[i]);continue}
   const start=i;while(i<points.length-1&&points[i].angleTo(obstacle.normal)<obstacle.angle)i++
   const from=points[start-1].clone().normalize().projectOnPlane(obstacle.normal).normalize(),to=points[i].clone().normalize().projectOnPlane(obstacle.normal).normalize(),perp=new THREE.Vector3().crossVectors(obstacle.normal,from)
   const turn=Math.atan2(to.dot(perp),to.dot(from)),steps=Math.max(4,Math.ceil(Math.abs(turn)*obstacle.angle*3/.025))
   for(let j=0;j<=steps;j++){const angle=turn*j/steps,radial=from.clone().multiplyScalar(Math.cos(angle)).addScaledVector(perp,Math.sin(angle));result.push(terrainPoint(obstacle.normal.clone().multiplyScalar(Math.cos(obstacle.angle+.005)).addScaledVector(radial,Math.sin(obstacle.angle+.005))))}
   result.push(points[i])
  }
  points=result
 }
 return points
}

/** A connected graph of shared endpoints; longitude wrapping never creates a seam. */
export function createRoadNetwork(){
 const nodes:RoadNode[]=[],edges:RoadEdge[]=[]
 function node(id:string,p:THREE.Vector3){const entry={id,point:clearPoint(p)};nodes.push(entry);return entry}
 function edge(a:RoadNode,b:RoadNode,via?:THREE.Vector3[]){
  const controls=via??[a.point,a.point.clone().lerp(b.point,.32).normalize().multiplyScalar(3).add(new THREE.Vector3(0,.06,0)),a.point.clone().lerp(b.point,.68).normalize().multiplyScalar(3).add(new THREE.Vector3(0,-.055,0)),b.point]
  const length=a.point.angleTo(b.point)*3,count=Math.max(36,Math.ceil(length/.035))
  const points=new THREE.CatmullRomCurve3(controls,false,'centripetal').getPoints(count).map(p=>terrainPoint(p,p))
  points[0].copy(a.point);points[points.length-1].copy(b.point);edges.push({from:a.id,to:b.id,points:detour(points)})
 }
 const rings=[-46,0,46].map((lat,r)=>Array.from({length:6},(_,i)=>node(`ring-${r}-${i}`,directionAt(i*60,lat+4*Math.sin(i*1.7+r)))))
 for(const ring of rings)for(let i=0;i<6;i++)edge(ring[i],ring[(i+1)%6])
 for(let r=0;r<2;r++)for(let i=0;i<6;i++)edge(rings[r][i],rings[r+1][i])
 const north=node('north',directionAt(0,76)),south=node('south',directionAt(180,-76))
 for(const i of [0,2,4]){edge(north,rings[2][i]);edge(south,rings[0][i])}
 const backbone=[...nodes]
 const nearest=(p:THREE.Vector3)=>backbone.reduce((a,b)=>a.point.distanceToSquared(p)<b.point.distanceToSquared(p)?a:b)
 const original=[
  [[-50,45],[-35,39],[-22,37],[-15,24],[-21,9],[-24,-8],[-16,-19],[-10,-31],[3,-39],[13,-54]],
  [[-40,-41],[-24,-36],[-10,-20],[4,-24],[18,-12],[19,0],[27,10],[22,23],[34,31],[55,41]],
  [[-47,7],[-31,4],[-19,-2],[-13,5],[2,8],[12,19],[26,17],[38,8],[40,-8],[51,-21],[38,-46]],
  [[-130,50],[-100,15],[-115,-25],[-160,-50]],[[115,55],[140,20],[110,-15],[150,-50]],
 ]
 original.forEach((coordinates,i)=>{
  const points=coordinates.map(([lon,lat])=>terrainPoint(directionAt(lon,lat))),a=node(`old-${i}-a`,points[0]),b=node(`old-${i}-b`,points[points.length-1])
  edge(a,b,points);edge(a,nearest(a.point));edge(b,nearest(b.point))
 })
 for(const district of districts){const gate=node(district.id,districtGate(district));edge(gate,nearest(gate.point))}
 return {nodes,edges}
}

// Roads crossing a lake become gently raised wooden bridges instead of disappearing under water.
const lakes=[[-37,-19,.57,.98],[32,25,.23,.17]].map(([lon,lat,rx,ry])=>{const centre=directionAt(lon,lat),east=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),centre).normalize(),north=new THREE.Vector3().crossVectors(centre,east);return {centre,east,north,rx,ry}})
export function roadLift(point:THREE.Vector3){
 const length=point.length(),x=point.x/length,y=point.y/length,z=point.z/length;let lift=0
 for(const {centre,east,north,rx,ry} of lakes){
  const dot=x*centre.x+y*centre.y+z*centre.z;if(dot<.85)continue
  const metric=Math.hypot((x*east.x+y*east.y+z*east.z)*3/dot/rx,(x*north.x+y*north.y+z*north.z)*3/dot/ry),t=THREE.MathUtils.smoothstep(metric,1.02,1.55)
  lift=Math.max(lift,.10*(1-t))
 }
 return lift
}
