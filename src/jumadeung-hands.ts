export type HandPoint = { x:number; y:number; z?:number }
export type TrackedHands = HandPoint[][]
export const HAND_SETTINGS = { staleMs:280, smoothingMs:100, minRate:.35, maxRate:2.6 }

/** Mirrored horizontal velocity changes temporal stretching, without reversing chronology. */
export class HandMotion {
 private previous: { palms:HandPoint[]; time:number } | undefined
 private rate=1
 reset(){this.previous=undefined;this.rate=1}
 update(hands:TrackedHands,time:number){
  const palms=hands.map(hand=>hand[9]||hand[0]).filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))
  if(!palms.length){this.reset();return}
  const prior=this.previous
  const dt=prior?(time-prior.time)/1000:0
  if(prior&&prior.palms.length===palms.length&&dt>0&&dt<HAND_SETTINGS.staleMs/1000){
   const distance=(a:HandPoint,b:HandPoint)=>Math.hypot(a.x-b.x,a.y-b.y)
   // Two-hand assignment is independent of detector ordering; either moving hand can drive time.
   if(palms.length===2&&distance(palms[0],prior.palms[1])+distance(palms[1],prior.palms[0])<distance(palms[0],prior.palms[0])+distance(palms[1],prior.palms[1]))palms.reverse()
   const velocities=palms.map((p,i)=>({x:-(p.x-prior.palms[i].x)/dt,y:(p.y-prior.palms[i].y)/dt}))
   const velocity=velocities.reduce((best,v)=>Math.hypot(v.x,v.y)>Math.hypot(best.x,best.y)?v:best)
   const vx=velocity.x,vy=velocity.y
   const target=Math.max(HAND_SETTINGS.minRate,Math.min(HAND_SETTINGS.maxRate,1+vx*1.4+Math.abs(vy)*.35))
   this.rate+=(target-this.rate)*(1-Math.exp(-dt*1000/HAND_SETTINGS.smoothingMs))
  }else this.rate=1
  this.previous={palms,time}
 }
 value(time:number){return this.previous&&time-this.previous.time<=HAND_SETTINGS.staleMs?this.rate:1}
}

const CONNECTIONS=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]]
export const TRACKING_COLOR='#A4FF39'
/** This layer stays in color; only the camera layer is desaturated. */
export function drawHandGraphics(ctx:CanvasRenderingContext2D,hands:TrackedHands,width:number,height:number,videoWidth:number,videoHeight:number,density:number){
 const scale=Math.max(width/videoWidth,height/videoHeight),ox=(width-videoWidth*scale)/2,oy=(height-videoHeight*scale)/2
 const map=(p:HandPoint)=>({x:width-(ox+p.x*videoWidth*scale),y:oy+p.y*videoHeight*scale})
 ctx.save();ctx.strokeStyle=TRACKING_COLOR;ctx.fillStyle=TRACKING_COLOR;ctx.lineWidth=.7*density
 ctx.font=`${10*density}px ui-monospace, SFMono-Regular, Consolas, monospace`;ctx.textBaseline='middle'
 for(const hand of hands){
  if(hand.length<21||hand.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))continue
  const points=hand.map(map)
  ctx.beginPath()
  for(const [a,b] of CONNECTIONS){ctx.moveTo(points[a].x,points[a].y);ctx.lineTo(points[b].x,points[b].y)}
  ctx.stroke()
  for(let i=0;i<points.length;i++){
   const p=points[i];ctx.beginPath();ctx.arc(p.x,p.y,(i%4===0?2.5:1.7)*density,0,Math.PI*2);ctx.fill()
  }
  ctx.setLineDash([2*density,4*density])
  for(const i of [0,4,8,12,16,20]){
   const p=points[i];ctx.beginPath();ctx.arc(p.x,p.y,(i===0?15:9)*density,0,Math.PI*2);ctx.stroke()
   // Normalized image coordinates remain meaningful across device sizes.
   const label=`${(1-hand[i].x).toFixed(2)},${hand[i].y.toFixed(2)}`
   ctx.fillText(label,Math.max(0,Math.min(width-80*density,p.x+13*density)),Math.max(9*density,Math.min(height-9*density,p.y-12*density)))
  }
  ctx.setLineDash([])
 }
 ctx.restore()
}
