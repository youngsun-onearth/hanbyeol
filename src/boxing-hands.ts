import type {BoxingHand,Point3,Side} from './boxing-engine.ts'
import {BOXING_RULES} from './boxing-engine.ts'

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const good=(p:Point3|undefined):p is Point3=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)
function fingerScores(points:Point3[],aspect:number){
 if(points.length<21||!points.every(good))return [0,0,0,0]
 const d=(a:number,b:number)=>Math.hypot(points[a].x-points[b].x,(points[a].y-points[b].y)*aspect,points[a].z-points[b].z)
 const palm=Math.max(d(0,9),d(5,17)*.8)
 if(palm<.0001)return [0,0,0,0]
 return [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]].map(([mcp,pip,dip,tip])=>{
  const a=points[mcp],b=points[pip],c=points[dip]
  const ax=a.x-b.x,ay=(a.y-b.y)*aspect,az=a.z-b.z,bx=c.x-b.x,by=(c.y-b.y)*aspect,bz=c.z-b.z
  const cosine=(ax*bx+ay*by+az*bz)/Math.max(.00000001,Math.hypot(ax,ay,az)*Math.hypot(bx,by,bz))
  const curl=clamp((cosine+.85)/1.4)
  const retracted=clamp((1.5-d(tip,0)/Math.max(palm*.55,d(pip,0)))/.7)
  const compact=clamp((1.3-d(tip,mcp)/palm)/.95)
  if(retracted<.18&&compact<.25)return 0 // A distant fingertip outweighs a noisy/occluded DIP.
  // Foreshortened knuckles can obscure a PIP angle. Palm compactness supplies a second cue.
  return Math.max(curl*.55+retracted*.3+compact*.15,retracted*.6+compact*.4)
 })
}
export function fistConfidence(points:Point3[],aspect:number,world?:Point3[]){
 const image=fingerScores(points,aspect),metric=world?.length===21?fingerScores(world,1):undefined
 const scores=image.map((value,i)=>metric?Math.max(value*.95,metric[i]):value)
 if(scores[0]<.4||scores[1]<.4)return 0 // An extended index/middle finger is not a fist.
 const ordered=[...scores].sort((a,b)=>b-a)
 if(ordered[2]<.48)return 0
 return clamp((scores[0]+scores[1]+(ordered[0]+ordered[1]+ordered[2])/3)/3)
}
export function isFist(points:Point3[],aspect:number,world?:Point3[]){return fistConfidence(points,aspect,world)>=.58}
export function handFistConfidence(hand:BoxingHand,aspect:number){
 const shape=fistConfidence(hand.points,aspect,hand.world)
 if(!Number.isFinite(hand.gestureScore))return shape
 const score=clamp(hand.gestureScore!)
 // The learned classifier can recognize a fist even when folded fingertips are occluded.
 if(hand.gesture==='Closed_Fist')return Math.max(shape,score)
 if(score>=.65&&['Open_Palm','Pointing_Up','Victory','ILoveYou'].includes(hand.gesture??''))return Math.min(shape,1-score)
 return shape
}
export function handIsCurrent(hand:BoxingHand|undefined,now:number){
 if(!hand)return false
 const captured=hand.time??now,received=hand.receivedAt??captured
 // Rendering uses receipt freshness; physics continues to use the capture timestamp.
 return now>=received&&now-received<BOXING_RULES.handDisplayMs&&now-captured<BOXING_RULES.maxTrackingLatencyMs
}

type FistState={side:Side;point:Point3;time:number;closed:boolean;since:number;opening:number}
/** Stable spatial identity, independent of handedness confidence/label flips. */
export class FistTracker{
 private states:FistState[]=[]
 reset(){this.states=[]}
 update(hands:BoxingHand[],time:number,vw:number,vh:number,receivedAt=time):BoxingHand[]{
  const valid=hands.filter(h=>h.points.length===21&&h.points.every(good)),previous=this.states.filter(s=>time-s.time<BOXING_RULES.maxTrackingLatencyMs),used=new Set<Side>(),next:FistState[]=[],result:BoxingHand[]=[]
  const distance=(a:Point3,b:Point3)=>Math.hypot(a.x-b.x,(a.y-b.y)*vh/vw)
  if(valid.length===2&&previous.length===2&&distance(valid[0].points[0],previous[1].point)+distance(valid[1].points[0],previous[0].point)<distance(valid[0].points[0],previous[0].point)+distance(valid[1].points[0],previous[1].point))valid.reverse()
  for(const [i,hand] of valid.entries()){
   const wrist=hand.points[0],old=valid.length===previous.length?previous[i]:previous.filter(s=>!used.has(s.side)).sort((a,b)=>distance(wrist,a.point)-distance(wrist,b.point))[0]
   const matched=old&&!used.has(old.side)&&distance(wrist,old.point)<.45?old:undefined
   let side:Side=matched?.side??(wrist.x>=.5?'left':'right')
   if(used.has(side))side=side==='left'?'right':'left'
   used.add(side)
   const confidence=handFistConfidence(hand,vh/vw),state:FistState={side,point:wrist,time,closed:matched?.closed??false,since:matched?.since??time,opening:matched?.opening??-1}
   if(confidence>=.58){state.opening=-1;if(confidence>=.84||time-state.since>=45)state.closed=true}
   else if(confidence<.43){state.since=time;if(state.opening<0)state.opening=time;if(time-state.opening>=75||confidence<.15)state.closed=false}
   else if(!state.closed)state.since=time
   next.push(state);result.push({...hand,side,fist:state.closed,fistConfidence:confidence,time,receivedAt})
  }
  this.states=[...next,...previous.filter(p=>!used.has(p.side))]
  return result
 }
}

export type GloveFit={point:{x:number;y:number};wrist:{x:number;y:number};width:number;palmLength:number;angle:number;tilt:number;yaw:number}
export function fitGlove(hand:BoxingHand,vw:number,vh:number,w:number,h:number):GloveFit|undefined{
 const p=hand.points;if(p.length<21||![0,5,9,13,17].every(i=>good(p[i]))||!vw||!vh)return
 const scale=Math.max(w/vw,h/vh)
 const map=(p:Point3)=>({x:w-((w-vw*scale)/2+p.x*vw*scale),y:(h-vh*scale)/2+p.y*vh*scale})
 const wrist=map(p[0]),index=map(p[5]),pinky=map(p[17]),knuckles=map({x:(p[5].x+p[9].x+p[13].x+p[17].x)/4,y:(p[5].y+p[9].y+p[13].y+p[17].y)/4,z:0})
 let dx=knuckles.x-wrist.x,dy=knuckles.y-wrist.y
 const projectedLength=Math.hypot(dx,dy),span=Math.hypot(index.x-pinky.x,index.y-pinky.y)
 if(span<4)return
 const palmLength=Math.max(projectedLength,span*.6)
 if(projectedLength>=4){dx=dx/projectedLength*palmLength;dy=dy/projectedLength*palmLength}
 else{dx=(pinky.y-index.y)/span;dy=-(pinky.x-index.x)/span;if(dy>0){dx=-dx;dy=-dy}dx*=palmLength;dy*=palmLength}
 const world=hand.world
 let tilt=0,yaw=0
 if(world?.length===21&&[0,5,9,17].every(i=>good(world[i]))){
  tilt=clamp(Math.atan2(world[9].z-world[0].z,Math.hypot(world[9].x-world[0].x,world[9].y-world[0].y)),-.5,.5)
  yaw=clamp(Math.atan2(world[17].z-world[5].z,Math.hypot(world[17].x-world[5].x,world[17].y-world[5].y)),-.55,.55)
 }
 return {point:{x:(wrist.x+dx*.6625)/w,y:(wrist.y+dy*.6625)/h},wrist:{x:wrist.x/w,y:wrist.y/h},width:Math.max(span*1.45,palmLength*.95),palmLength,angle:Math.atan2(-dy,dx)-Math.PI/2,tilt,yaw}
}
