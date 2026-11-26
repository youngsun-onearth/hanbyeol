export type Point3={x:number;y:number;z:number;visibility?:number}
export type Point2={x:number;y:number}
export type Side='left'|'right'
export type BoxingHand={points:Point3[];label:string;score:number;world?:Point3[];gesture?:string;gestureScore?:number;side?:Side;fist?:boolean;fistConfidence?:number;time?:number;receivedAt?:number}
export type FaceTarget={center:Point2;left:Point2;right:Point2;width:number;height:number;roll:number;time:number;viewportWidth:number;viewportHeight:number}
export const BOXING_RULES={staleMs:300,handDisplayMs:300,maxTrackingLatencyMs:1000,punchCooldownMs:650,windupMs:640,flightMs:250,recoveryMs:420,attackGapMs:1700,healSeconds:15}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const finite=(p:Point3|undefined):p is Point3=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)
export function cameraPoint(p:Point2,vw:number,vh:number,w:number,h:number):Point2{
 const scale=Math.max(w/vw,h/vh)
 return {x:1-((w-vw*scale)/2+p.x*vw*scale)/w,y:((h-vh*scale)/2+p.y*vh*scale)/h}
}
export function faceTarget(points:Point3[],vw:number,vh:number,w:number,h:number,time:number):FaceTarget|undefined{
 if(![1,10,152,234,454,205,425,33,263].every(i=>finite(points[i]))||!vw||!vh||!w||!h)return
 const p=(i:number)=>cameraPoint(points[i],vw,vh,w,h),a=p(234),b=p(454),top=p(10),bottom=p(152),eyeA=p(263),eyeB=p(33)
 const distance=(a:Point2,b:Point2)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h)
 const width=distance(a,b),height=distance(top,bottom),center={x:(top.x+bottom.x+a.x+b.x)/4,y:(top.y+bottom.y+a.y+b.y)/4}
 if(width<35||height<45||center.x<0||center.x>1||center.y<0||center.y>1)return
 return {center,left:p(425),right:p(205),width,height,roll:Math.atan2((eyeB.y-eyeA.y)*h,(eyeB.x-eyeA.x)*w),time,viewportWidth:w,viewportHeight:h}
}
export function faceCollision(target:Point2,face:FaceTarget,time:number):Side|undefined{
 if(time-face.time>BOXING_RULES.staleMs)return
 const dx=(target.x-face.center.x)*face.viewportWidth,dy=(target.y-face.center.y)*face.viewportHeight,c=Math.cos(face.roll),s=Math.sin(face.roll)
 const x=dx*c+dy*s,y=-dx*s+dy*c
 if((x/(face.width*.60))**2+(y/(face.height*.53))**2>1)return
 const dist=(p:Point2)=>Math.hypot((p.x-target.x)*face.viewportWidth,(p.y-target.y)*face.viewportHeight)
 return dist(face.left)<dist(face.right)?'left':'right'
}
function distance(a:Point3,b:Point3,aspect:number,depth=false){return Math.hypot(a.x-b.x,(a.y-b.y)*aspect,depth?(a.z-b.z):0)}
export function isFist(points:Point3[],aspect:number,world?:Point3[]){return classifyFist(points,aspect,world)}
type MotionSample={time:number;scale:number;reach:number|undefined;point:Point3}
type FistHistory=MotionSample&{mode:string;samples:MotionSample[];closedFrames:number;armed:boolean;peak:number;lastPunch:number}
export type PlayerPunch={side:Side;strength:number;point:Point2}
export class PunchDetector{
 private histories=new Map<string,FistHistory>()
 reset(){this.histories.clear()}
 update(hands:BoxingHand[],pose:Point3[],time:number,vw:number,vh:number,faceSpan?:number):PlayerPunch[]{
  const output:PlayerPunch[]=[],aspect=vh/vw
  const shoulders=finite(pose[11])&&finite(pose[12])&&Math.min(pose[11].visibility??0,pose[12].visibility??0)>.3
  const shoulderSpan=shoulders?distance(pose[11],pose[12],aspect):0
  const normalizer=faceSpan&&faceSpan>.035?faceSpan:shoulderSpan>.06?shoulderSpan:1
  const mode=faceSpan&&faceSpan>.035?'face':shoulderSpan>.06?'pose':'hand'
  const used=new Set<string>()
  for(const [index,hand] of hands.entries()){
   const points=hand.points;if(points.length<21||!points.every(finite))continue
   // `score` is handedness confidence, not hand detection confidence.
   let key=hand.side||hand.label||String(index)
   if(used.has(key))key+='-'+index
   used.add(key)
   const wrist=points[0],closed=hand.fist??isFist(points,aspect,hand.world),palm=distance(points[5],points[17],aspect)*.65+distance(points[0],points[9],aspect)*.35
   const scale=palm/normalizer
   const matching=shoulderSpan>.06?[15,16].filter(i=>finite(pose[i])&&(pose[i].visibility??0)>.35).sort((a,b)=>distance(pose[a],wrist,aspect)-distance(pose[b],wrist,aspect)):[]
   const poseIndex=matching[0],shoulder=poseIndex===15?11:12
   const reach=poseIndex!==undefined?(pose[shoulder].z-pose[poseIndex].z)/shoulderSpan:undefined
   const previous=this.histories.get(key),dt=previous?(time-previous.time)/1000:0
   const valid=previous&&dt>0&&dt<=BOXING_RULES.staleMs/1000&&distance(previous.point,wrist,aspect)<.4&&previous.mode===mode
   const samples:MotionSample[]=valid?previous.samples.filter(s=>time-s.time<=240):[]
   const anchor=samples[0]??{time,scale,reach,point:wrist}
   const history:FistHistory={time,scale,reach,mode,samples:[...samples,{time,scale,reach,point:wrist}],closedFrames:closed?(valid?previous.closedFrames+1:1):0,armed:valid?previous.armed:true,peak:valid?Math.max(scale,previous.peak):scale,lastPunch:previous?.lastPunch??-Infinity,point:wrist}
   if(!closed||(valid&&scale<previous.peak*.88)){history.armed=true;history.peak=scale}
   if(valid&&closed&&(hand.fist===true||history.closedFrames>=2)&&history.armed&&time-history.lastPunch>=BOXING_RULES.punchCooldownMs){
    const elapsed=Math.max(.03,(time-anchor.time)/1000),growth=scale/Math.max(.005,anchor.scale),speed=(growth-1)/elapsed
    const depthSpeed=reach!==undefined&&anchor.reach!==undefined?(reach-anchor.reach)/elapsed:0
    const forward=(growth>(mode==='hand'?1.17:1.105)&&speed>.5)||(growth>1.035&&speed>.18&&depthSpeed>.9)
    if(forward&&palm>.018&&wrist.x>0&&wrist.x<1&&wrist.y>0&&wrist.y<1){
     history.armed=false;history.lastPunch=time
     output.push({side:hand.side??(hand.label==='Left'?'left':'right'),strength:clamp(.4+speed*.12+Math.max(0,depthSpeed)*.08,.45,1),point:wrist})
    }
   }
   this.histories.set(key,history)
  }
  for(const [key,state] of this.histories)if(time-state.time>1000)this.histories.delete(key)
  return output
 }
}
export type Attack={side:Side;aim:Point2;started:number;resolved:boolean}
export type BoxingEvent={type:'hit'|'dodge'|'strike'|'win'|'lose';side?:Side;point?:Point2;strength?:number}
export class BoxingArena{
 playerHP=100;rivalHP=100;score=0;combo=0;dodges=0;round=1
 swelling={left:0,right:0}
 attack:Attack|undefined
 nextAttack=0;staggerUntil=0;ended=false
 private previous=0
 private alternating:Side='left'
 reset(time:number){this.playerHP=this.rivalHP=100;this.score=this.combo=this.dodges=0;this.swelling={left:0,right:0};this.attack=undefined;this.nextAttack=time+2200;this.staggerUntil=0;this.ended=false;this.previous=time}
 strike(punch:PlayerPunch,time:number):BoxingEvent[]{
  if(this.ended||time<this.staggerUntil-500)return []
  this.rivalHP=Math.max(0,this.rivalHP-Math.round(9+punch.strength*7));this.score+=Math.round(80+punch.strength*70);this.combo++
  this.staggerUntil=time+620;this.attack=undefined;this.nextAttack=time+1250
  const events:BoxingEvent[]=[{type:'strike',side:punch.side,strength:punch.strength}]
  if(!this.rivalHP){this.ended=true;events.push({type:'win'})}
  return events
 }
 update(time:number,face:FaceTarget|undefined):BoxingEvent[]{
  const dt=Math.max(0,(time-this.previous)/1000);this.previous=time
  const recover=Math.exp(-dt/BOXING_RULES.healSeconds)
  this.swelling.left*=recover;this.swelling.right*=recover
  const events:BoxingEvent[]=[]
  if(this.ended)return events
  if(!face||time-face.time>BOXING_RULES.staleMs){this.attack=undefined;this.nextAttack=Math.max(this.nextAttack,time+1000);return events}
  if(!this.attack&&time>=this.nextAttack&&time>=this.staggerUntil){
   const side=this.alternating;this.alternating=side==='left'?'right':'left'
   this.attack={side,aim:{...face[side]},started:time,resolved:false}
  }
  const attack=this.attack
  if(attack){
   const elapsed=time-attack.started,impact=BOXING_RULES.windupMs+BOXING_RULES.flightMs
   if(elapsed>=impact&&!attack.resolved){
    attack.resolved=true
    // Only decide within the contact window: a background/slow frame cannot hit retroactively.
    const side=elapsed<impact+180?faceCollision(attack.aim,face,time):undefined
    if(side){
     this.playerHP=Math.max(0,this.playerHP-11);this.combo=0;this.swelling[side]=Math.min(1.5,this.swelling[side]+.42)
     events.push({type:'hit',side,point:attack.aim,strength:.75})
     if(!this.playerHP){this.ended=true;events.push({type:'lose'})}
    }else{this.dodges++;this.score+=35;events.push({type:'dodge',point:attack.aim})}
   }
   if(elapsed>impact+BOXING_RULES.recoveryMs){this.attack=undefined;this.nextAttack=time+BOXING_RULES.attackGapMs-Math.min(450,this.score*.15)}
  }
  return events
 }
 pause(time:number){this.attack=undefined;this.nextAttack=time+1500}
}
import {isFist as classifyFist} from './boxing-hands.ts'
