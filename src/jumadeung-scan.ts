import { drawHandGraphics } from './jumadeung-hands'
import type { TrackedHands } from './jumadeung-hands'
import { HalftoneTrail } from './jumadeung-halftone'
import { hasCanvasGrayscale, grayscaleRegion } from './camera-compat'

// CSS pixels; hand velocity multiplies the base rate. Chronology always advances rightward.
export const SCAN_SETTINGS={sliceWidth:3,pixelsPerSecond:90,maxFrameGapMs:120,graphicsIntervalMs:140,maxRenderPixels:2560*1440}
export function mirroredCover(videoWidth:number,videoHeight:number,width:number,height:number){
 const scale=Math.max(width/videoWidth,height/videoHeight)
 return {scale,x:(width-videoWidth*scale)/2,y:(height-videoHeight*scale)/2}
}
export class SlitScan {
 readonly buffer=document.createElement('canvas')
 readonly graphics=document.createElement('canvas')
 readonly lastResult=document.createElement('canvas')
 private halftone=new HalftoneTrail()
 private nativeGrayscale=hasCanvasGrayscale()
 private ctx=this.buffer.getContext('2d',{alpha:false,willReadFrequently:!this.nativeGrayscale})!
 private graphicsCtx=this.graphics.getContext('2d')!
 private scratch=document.createElement('canvas')
 private scratchCtx=this.scratch.getContext('2d')!
 private lastTime=0
 private lastVideo=-1
 private lastGraphic=-Infinity
 private lastHandsTime=-Infinity
 private pending=0
 private density=1
 position=0
 active=false
 hasResult=false
 resize(width:number,height:number,density:number){
  this.end();this.density=density
  const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density))
  for(const canvas of [this.buffer,this.graphics,this.scratch]){canvas.width=w;canvas.height=h}
  this.halftone.resize(w,h,density)
 }
 begin(video:HTMLVideoElement,time:number){
  if(video.readyState<2||!video.videoWidth)return false
  const w=this.buffer.width,h=this.buffer.height,c=mirroredCover(video.videoWidth,video.videoHeight,w,h)
  this.ctx.save();if(this.nativeGrayscale)this.ctx.filter='grayscale(1)';this.ctx.translate(w,0);this.ctx.scale(-1,1)
  this.ctx.drawImage(video,c.x,c.y,video.videoWidth*c.scale,video.videoHeight*c.scale);this.ctx.restore()
  if(!this.nativeGrayscale)grayscaleRegion(this.ctx,0,0,w,h)
  this.graphicsCtx.clearRect(0,0,w,h)
  this.halftone.reset()
  this.position=0;this.pending=0;this.lastTime=time;this.lastVideo=video.currentTime
  this.lastGraphic=this.lastHandsTime=-Infinity;this.active=true;return true
 }
 private scroll(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,amount:number,transparent=false){
  const w=canvas.width,h=canvas.height
  this.scratchCtx.clearRect(0,0,w,h)
  if(w>amount)this.scratchCtx.drawImage(canvas,amount,0,w-amount,h,0,0,w-amount,h)
  if(transparent)ctx.clearRect(0,0,w,h)
  if(w>amount)ctx.drawImage(this.scratch,0,0,w-amount,h,0,0,w-amount,h)
 }
 tick(video:HTMLVideoElement,time:number,rate=1,hands:TrackedHands=[],handsTime=-Infinity){
  if(!this.active||video.readyState<2)return false
  const delta=Math.max(0,Math.min(SCAN_SETTINGS.maxFrameGapMs,time-this.lastTime));this.lastTime=time
  const speed=SCAN_SETTINGS.pixelsPerSecond*Math.max(.35,Math.min(2.6,rate))*this.density
  this.pending=Math.min(this.pending+delta/1000*speed,SCAN_SETTINGS.maxFrameGapMs/1000*speed)
  if(video.currentTime===this.lastVideo)return false
  this.lastVideo=video.currentTime
  let remaining=Math.min(this.buffer.width,Math.floor(this.pending));if(remaining<=0)return false
  this.pending-=remaining
  const w=this.buffer.width,h=this.buffer.height,c=mirroredCover(video.videoWidth,video.videoHeight,w,h)
  const strip=Math.max(1,Math.round(SCAN_SETTINGS.sliceWidth*this.density))
  // At most one scroll per video frame, independent of the number of narrow slices.
  const overflow=Math.max(0,this.position+remaining-w)
  if(overflow){
   this.scroll(this.buffer,this.ctx,overflow);this.scroll(this.graphics,this.graphicsCtx,overflow,true)
   this.scroll(this.halftone.canvas,this.halftone.canvas.getContext('2d')!,overflow,true);this.halftone.scroll(overflow)
   this.position-=overflow
  }
  const writtenX=this.position,writtenWidth=remaining
  this.ctx.save();if(this.nativeGrayscale)this.ctx.filter='grayscale(1)'
  this.halftone.invalidateSource(this.position,remaining)
  while(remaining>0){
   const amount=Math.min(strip,remaining,w-this.position||strip)
   const sourceWidth=amount/c.scale,sourceHeight=h/c.scale
   this.ctx.save();this.ctx.translate(this.position+amount,0);this.ctx.scale(-1,1)
   this.ctx.drawImage(video,(video.videoWidth-sourceWidth)/2,(video.videoHeight-sourceHeight)/2,sourceWidth,sourceHeight,0,0,amount,h);this.ctx.restore()
   this.position+=amount;remaining-=amount
  }
  this.ctx.restore()
  if(!this.nativeGrayscale)grayscaleRegion(this.ctx,writtenX,0,writtenWidth,h)
  this.halftone.track(hands,handsTime,time,video.videoWidth,video.videoHeight)
  this.halftone.render(this.buffer,time)
  // Full-coordinate temporal stamps preserve readable joints, circles and numbers.
  // Lost hands stop contributing; earlier marks remain in the photograph.
  if(hands.length&&handsTime>this.lastHandsTime&&time-handsTime<=280&&time-this.lastGraphic>=SCAN_SETTINGS.graphicsIntervalMs){
   drawHandGraphics(this.graphicsCtx,hands,w,h,video.videoWidth,video.videoHeight,this.density)
   this.lastGraphic=time;this.lastHandsTime=handsTime
  }
  return true
 }
 drawTo(ctx:CanvasRenderingContext2D){ctx.drawImage(this.buffer,0,0);ctx.drawImage(this.halftone.canvas,0,0);ctx.drawImage(this.graphics,0,0)}
 end(){
  if(!this.active)return false
  this.halftone.render(this.buffer,this.lastTime,true)
  this.lastResult.width=this.buffer.width;this.lastResult.height=this.buffer.height
  this.drawTo(this.lastResult.getContext('2d')!);this.hasResult=true;this.active=false;return true
 }
 dispose(){this.end();this.halftone.dispose();for(const c of [this.buffer,this.graphics,this.scratch])c.width=c.height=1}
}
