export type EyePoint={x:number;y:number;z:number}
export type EyeSample={left:number;right:number}|undefined
// Corner, upper outer, upper inner, opposite corner, lower inner, lower outer.
export const EYE_LANDMARKS={left:[33,160,158,133,153,144],right:[362,385,387,263,373,380]} as const
export function eyeAspectRatio(points:readonly EyePoint[],indices:readonly number[],width:number,height:number):number|undefined {
 const p=indices.map(i=>points[i]);if(p.some(point=>!point||![point.x,point.y,point.z].every(Number.isFinite)))return
 // Use metric image coordinates, including depth, so roll/yaw do not flatten the measured eyelid gap.
 const distance=(a:EyePoint,b:EyePoint)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height,(a.z-b.z)*width)
 const horizontal=distance(p[0],p[3]);if(horizontal<4)return
 const ratio=(distance(p[1],p[5])+distance(p[2],p[4]))/(2*horizontal)
 return Number.isFinite(ratio)&&ratio>=0&&ratio<.8?ratio:undefined
}
export function measureEyes(points:readonly EyePoint[],width:number,height:number):EyeSample {
 const left=eyeAspectRatio(points,EYE_LANDMARKS.left,width,height),right=eyeAspectRatio(points,EYE_LANDMARKS.right,width,height)
 if(left===undefined||right===undefined)return
 return {left,right}
}
export const EYE_SETTINGS={holdMs:300,smoothingMs:45,staleMs:280,closeRatio:.60,openRatio:.75}
export class EyeClosure {
 private baseline={left:.28,right:.28}
 private smooth:EyeSample
 private previous=-Infinity
 private since:number|undefined
 closed=false
 get isClosing(){return this.since!==undefined}
 reset(){this.smooth=undefined;this.previous=-Infinity;this.since=undefined;this.closed=false}
 update(sample:EyeSample,time:number){
  if(!sample||!Number.isFinite(sample.left)||!Number.isFinite(sample.right)){this.reset();return false}
  if(time-this.previous>EYE_SETTINGS.staleMs)this.reset()
  const dt=Math.min(100,time-this.previous),alpha=this.smooth?1-Math.exp(-dt/EYE_SETTINGS.smoothingMs):1
  const old=this.smooth||sample
  this.smooth={left:old.left+(sample.left-old.left)*alpha,right:old.right+(sample.right-old.right)*alpha};this.previous=time
  // Slowly adapt only from confidently open eyes; closed samples must never lower calibration.
  for(const eye of ['left','right'] as const)if(sample[eye]>.22&&sample[eye]<.45)this.baseline[eye]+=(sample[eye]-this.baseline[eye])*.025
  const close=(eye:'left'|'right')=>Math.max(.13,Math.min(.19,this.baseline[eye]*EYE_SETTINGS.closeRatio))
  const open=(eye:'left'|'right')=>Math.max(.18,Math.min(.24,this.baseline[eye]*EYE_SETTINGS.openRatio))
  if(this.smooth.left>=open('left')||this.smooth.right>=open('right')){this.since=undefined;this.closed=false;return false}
  if(this.smooth.left<close('left')&&this.smooth.right<close('right')){
   if(this.since===undefined)this.since=time
   if(time-this.since>=EYE_SETTINGS.holdMs)this.closed=true
  }else if(!this.closed)this.since=undefined
  return this.closed
 }
 isClosed(time:number){if(time-this.previous>EYE_SETTINGS.staleMs)this.reset();return this.closed}
}
