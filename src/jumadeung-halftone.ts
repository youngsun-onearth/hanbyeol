import type { TrackedHands } from './jumadeung-hands'

// All lengths are CSS pixels. Keep readback and dot rendering below camera frame rate.
export const HALFTONE_SETTINGS={fineSpacing:4,coarseSpacing:14,fieldStep:6,tileSize:28,brushRadius:24,spreadRadius:68,spreadMs:420,renderIntervalMs:80,sampleWidth:512,bitmapMaxWidth:1024,bitmapMaxPixels:786432,shadowPoint:.14,highlightPoint:.86,staleMs:280}
type Tip={x:number;y:number;recordX:number;time:number;spacing:number}
type Stroke={ax:number;ay:number;bx:number;by:number;time:number;spacing:number}
const clamp=(v:number)=>Math.max(0,Math.min(1,v))

const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
export function bitmapContrast(luminance:number){
 const t=clamp((luminance-HALFTONE_SETTINGS.shadowPoint)/(HALFTONE_SETTINGS.highlightPoint-HALFTONE_SETTINGS.shadowPoint))
 return t*t*(3-2*t)
}
function inkThreshold(u:number,v:number,x:number,y:number,roughness:number){
 const square=Math.max(Math.abs(u-.5),Math.abs(v-.5))*2
 const ordered=(BAYER[((y&3)<<2)+(x&3)]+.5)/16
 let hash=Math.imul(x,374761393)^Math.imul(y,668265263)
 hash=Math.imul(hash^(hash>>>13),1274126177);hash^=hash>>>16
 const grain=(hash>>>0)/4294967295-.5
 return clamp(square*square*.72+ordered*.28+grain*(.10+clamp(roughness)*.16))
}
/** Binary, clustered square screen with ordered microdots and fixed paper/ink irregularity. */
export function bitmapInk(luminance:number,u:number,v:number,x:number,y:number,roughness:number){
 const light=bitmapContrast(luminance)
 return light<=0||light<1&&1-light>inkThreshold(u,v,x,y,roughness)
}
const grayDarkness=Float64Array.from({length:256},(_,v)=>1-bitmapContrast((v*.2126+v*.7152+v*.0722)/255))
export function spacingForSpeed(viewportsPerSecond:number){
 const t=clamp((viewportsPerSecond-.08)/1.6)
 return HALFTONE_SETTINGS.fineSpacing+(HALFTONE_SETTINGS.coarseSpacing-HALFTONE_SETTINGS.fineSpacing)*t
}

/** Persistent feathered exposure mask + speed field; the source is the recorded slit image. */
export class HalftoneTrail {
 readonly canvas=document.createElement('canvas')
 private ctx=this.canvas.getContext('2d')!
 private mask=document.createElement('canvas')
 private maskCtx=this.mask.getContext('2d')!
 private sample=document.createElement('canvas')
 private sampleCtx=this.sample.getContext('2d',{willReadFrequently:true,alpha:false})!
 private bitmap=document.createElement('canvas')
 private bitmapCtx=this.bitmap.getContext('2d',{alpha:false})!
 private bitmapImage:ImageData|undefined
 private coverage=new Float32Array(0)
 private spacing=new Float32Array(0)
 private maskImage:ImageData|undefined
 private columns=0
 private rows=0
 private density=1
 private step=6
 private offset=0
 private screenOffset=0
 private textureOffset=0
 private lastSample=-Infinity
 private lastRender=-Infinity
 private previous:Tip[]=[]
 private strokes:Stroke[]=[]
 private hasTrail=false
 private maskDirty=true
 private bitmapDirty=true
 private sourceLeft=0
 private sourceRight=Infinity
 private cacheColumns=0
 private cachedSpacing=new Float64Array(0)
 private cachedActive=new Uint8Array(0)
 private pixelX=new Float64Array(0)
 private pixelY=new Float64Array(0)
 private sampleX=new Int32Array(0)
 private sampleY=new Int32Array(0)

 resize(width:number,height:number,density:number){
  this.density=density;this.step=HALFTONE_SETTINGS.fieldStep*density
  this.canvas.width=width;this.canvas.height=height
  this.columns=Math.ceil(width/this.step)+2;this.rows=Math.ceil(height/this.step)+1
  this.mask.width=this.columns;this.mask.height=this.rows
  this.coverage=new Float32Array(this.columns*this.rows);this.spacing=new Float32Array(this.coverage.length)
  this.maskImage=this.maskCtx.createImageData(this.columns,this.rows)
  this.sample.width=Math.min(width,HALFTONE_SETTINGS.sampleWidth)
  this.sample.height=Math.max(1,Math.round(height*this.sample.width/width))
  const bitmapScale=Math.min(1/density,HALFTONE_SETTINGS.bitmapMaxWidth/width,Math.sqrt(HALFTONE_SETTINGS.bitmapMaxPixels/(width*height)))
  this.bitmap.width=Math.max(1,Math.round(width*bitmapScale));this.bitmap.height=Math.max(1,Math.round(height*bitmapScale))
  this.bitmapImage=this.bitmapCtx.createImageData(this.bitmap.width,this.bitmap.height)
  const bw=this.bitmap.width,bh=this.bitmap.height,tile=HALFTONE_SETTINGS.tileSize*density
  this.cacheColumns=Math.ceil(width/tile)+1
  this.cachedSpacing=new Float64Array(this.cacheColumns*Math.ceil(height/tile));this.cachedActive=new Uint8Array(this.cachedSpacing.length)
  this.pixelX=Float64Array.from({length:bw},(_,px)=>(px+.5)/bw*width)
  this.pixelY=Float64Array.from({length:bh},(_,py)=>(py+.5)/bh*height)
  this.sampleX=Int32Array.from(this.pixelX,x=>Math.max(0,Math.min(this.sample.width-1,Math.floor(x/width*this.sample.width))))
  this.sampleY=Int32Array.from(this.pixelY,y=>Math.max(0,Math.min(this.sample.height-1,Math.floor(y/height*this.sample.height))))
  this.reset()
 }
 reset(){
  this.coverage.fill(0);this.spacing.fill(HALFTONE_SETTINGS.fineSpacing)
  this.previous=[];this.strokes=[];this.offset=this.screenOffset=this.textureOffset=0;this.hasTrail=false
  this.lastSample=this.lastRender=-Infinity;this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height)
  this.maskDirty=this.bitmapDirty=true;this.invalidateSource(0,this.canvas.width)
  this.cachedSpacing.fill(NaN);this.cachedActive.fill(0);this.bitmapImage?.data.fill(255)
 }
 invalidateSource(x:number,width:number){
  const padding=2*this.canvas.width/Math.max(1,this.sample.width)
  this.sourceLeft=Math.min(this.sourceLeft,x-padding);this.sourceRight=Math.max(this.sourceRight,x+width+padding)
 }
 /** Called exactly when the slit image scrolls; sub-cell motion is kept without rounding drift. */
 scroll(amount:number){
  this.offset+=amount
  this.textureOffset+=amount
  this.screenOffset=(this.screenOffset+amount)%(HALFTONE_SETTINGS.tileSize*this.density)
  const shift=Math.min(this.columns,Math.floor(this.offset/this.step))
  if(shift){
   for(let y=0;y<this.rows;y++){
    const start=y*this.columns,end=start+this.columns
    this.coverage.copyWithin(start,start+shift,end);this.coverage.fill(0,end-shift,end)
    this.spacing.copyWithin(start,start+shift,end);this.spacing.fill(HALFTONE_SETTINGS.fineSpacing,end-shift,end)
   }
   this.offset-=shift*this.step
  }
  for(const s of this.strokes){s.ax-=amount;s.bx-=amount}
  for(const tip of this.previous)tip.recordX-=amount
  this.maskDirty=this.bitmapDirty=true;this.invalidateSource(0,this.canvas.width)
  this.cachedSpacing.fill(NaN);this.cachedActive.fill(0);this.bitmapImage?.data.fill(255)
 }
 track(hands:TrackedHands,sampleTime:number,time:number,videoWidth:number,videoHeight:number){
  if(time-sampleTime>HALFTONE_SETTINGS.staleMs){this.previous=[];return}
  if(sampleTime<=this.lastSample)return
  this.lastSample=sampleTime
  const w=this.canvas.width,h=this.canvas.height,scale=Math.max(w/videoWidth,h/videoHeight)
  const ox=(w-videoWidth*scale)/2,oy=(h-videoHeight*scale)/2
  const tips=hands.map(hand=>hand[8]).filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))
   .map(p=>({x:w-(ox+p.x*videoWidth*scale),y:oy+p.y*videoHeight*scale}))
  const prior=this.previous,used=new Set<Tip>(),next:Tip[]=[]
  // Pair two hands by minimum movement, independently of detector ordering.
  const dist=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y)
  if(tips.length===2&&prior.length===2&&dist(tips[0],prior[1])+dist(tips[1],prior[0])<dist(tips[0],prior[0])+dist(tips[1],prior[1]))tips.reverse()
  for(let i=0;i<tips.length;i++){
   const p=tips[i]
   const candidate=prior.length===tips.length?prior[i]:prior.filter(t=>!used.has(t)).sort((a,b)=>dist(a,p)-dist(b,p))[0]
   if(candidate)used.add(candidate)
   const dt=candidate?(sampleTime-candidate.time)/1000:0
   const old=candidate&&dt>0&&dt<=HALFTONE_SETTINGS.staleMs/1000&&dist(candidate,p)<Math.hypot(w,h)*.45?candidate:undefined
   const speed=old?dist(old,p)/(dt*Math.min(w,h)):0
   const target=spacingForSpeed(speed),spacing=old?old.spacing+(target-old.spacing)*.6:target
   this.strokes.push({ax:old?.recordX??p.x,ay:old?.y??p.y,bx:p.x,by:p.y,time:sampleTime,spacing})
   next.push({...p,recordX:p.x,time:sampleTime,spacing})
  }
  this.previous=next
 }
 private paint(stroke:Stroke,time:number){
  const growth=clamp((time-stroke.time)/HALFTONE_SETTINGS.spreadMs)
  const radius=(HALFTONE_SETTINGS.brushRadius+(HALFTONE_SETTINGS.spreadRadius-HALFTONE_SETTINGS.brushRadius)*(1-(1-growth)**2))*this.density
  const {ax,ay,bx,by}=stroke,dx=bx-ax,dy=by-ay,len=dx*dx+dy*dy
  const left=Math.max(0,Math.floor((Math.min(ax,bx)-radius+this.offset)/this.step))
  const right=Math.min(this.columns-1,Math.ceil((Math.max(ax,bx)+radius+this.offset)/this.step))
  const top=Math.max(0,Math.floor((Math.min(ay,by)-radius)/this.step)),bottom=Math.min(this.rows-1,Math.ceil((Math.max(ay,by)+radius)/this.step))
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const px=(x+.5)*this.step-this.offset,py=(y+.5)*this.step,t=len?clamp(((px-ax)*dx+(py-ay)*dy)/len):0
   const distance=Math.hypot(px-ax-t*dx,py-ay-t*dy)/radius
   const edge=clamp((1-distance)/.65),strength=edge*edge*(3-2*edge)
   if(strength<=0)continue
   const index=y*this.columns+x,previous=this.coverage[index]
   if(strength>=previous||strength>.95)this.spacing[index]=stroke.spacing
   if(strength>previous){this.coverage[index]=strength;this.maskDirty=true}
   this.hasTrail=true
  }
 }
 render(source:HTMLCanvasElement,time:number,force=false){
  if(!force&&time-this.lastRender<HALFTONE_SETTINGS.renderIntervalMs)return
  this.lastRender=time
  for(const s of this.strokes)this.paint(s,time)
  this.strokes=this.strokes.filter(s=>time-s.time<HALFTONE_SETTINGS.spreadMs)
  if(!this.hasTrail||!this.maskImage||!this.bitmapImage)return
  const w=this.canvas.width,h=this.canvas.height,sw=this.sample.width,sh=this.sample.height
  this.sampleCtx.drawImage(source,0,0,sw,sh)
  const pixels=this.sampleCtx.getImageData(0,0,sw,sh).data
  // Write only the low-resolution feather mask. Avoid full-resolution pixel readback.
  const maskChanged=this.maskDirty
  if(maskChanged)for(let i=0;i<this.coverage.length;i++){
   const j=i*4;this.maskImage.data[j]=this.maskImage.data[j+1]=this.maskImage.data[j+2]=255
   this.maskImage.data[j+3]=Math.round(this.coverage[i]*255)
  }
  if(maskChanged){this.maskCtx.putImageData(this.maskImage,0,0);this.maskDirty=false}
  const ctx=this.ctx,tile=HALFTONE_SETTINGS.tileSize*this.density,bw=this.bitmap.width,bh=this.bitmap.height
  const output=this.bitmapImage.data
  let dirtyLeft=this.bitmapDirty?0:bw,dirtyTop=this.bitmapDirty?0:bh,dirtyRight=this.bitmapDirty?bw:0,dirtyBottom=this.bitmapDirty?bh:0
  for(let ty=0,row=0;ty<h;ty+=tile,row++)for(let tx=-this.screenOffset,column=0;tx<w;tx+=tile,column++){
   // Conservative bounds include feathered edges; empty tiles require no dot work.
   let weight=0,weightedSpacing=0
   for(let y=Math.max(0,Math.floor(ty/this.step)-1);y<=Math.min(this.rows-1,Math.ceil((ty+tile)/this.step)+1);y++)
    for(let x=Math.max(0,Math.floor((tx+this.offset)/this.step)-1);x<=Math.min(this.columns-1,Math.ceil((tx+tile+this.offset)/this.step)+1);x++){
     const i=y*this.columns+x;weight+=this.coverage[i];weightedSpacing+=this.coverage[i]*this.spacing[i]
    }
   const cacheIndex=row*this.cacheColumns+column,active=weight>.001,wasActive=!!this.cachedActive[cacheIndex]
   if(!active&&!wasActive)continue
   const desired=active?weightedSpacing/weight*this.density:HALFTONE_SETTINGS.fineSpacing*this.density
   const sourceChanged=tx<this.sourceRight&&tx+tile>this.sourceLeft
   if(active&&wasActive&&this.cachedSpacing[cacheIndex]===desired&&!sourceChanged)continue
   this.cachedActive[cacheIndex]=active?1:0;this.cachedSpacing[cacheIndex]=desired
   const cells=Math.max(2,Math.round(tile/desired)),spacing=tile/cells,roughness=clamp((desired/this.density-HALFTONE_SETTINGS.fineSpacing)/(HALFTONE_SETTINGS.coarseSpacing-HALFTONE_SETTINGS.fineSpacing))
   const left=Math.max(0,Math.ceil(tx/w*bw-.5)),right=Math.min(bw,Math.ceil((tx+tile)/w*bw-.5))
   const top=Math.max(0,Math.ceil(ty/h*bh-.5)),bottom=Math.min(bh,Math.ceil((ty+tile)/h*bh-.5))
   dirtyLeft=Math.min(dirtyLeft,left);dirtyTop=Math.min(dirtyTop,top);dirtyRight=Math.max(dirtyRight,right);dirtyBottom=Math.max(dirtyBottom,bottom)
   // One-bit raster, not antialiased vector dots. Sample detail within each screen cell
   // so facial features survive even where fast motion makes the print screen coarse.
   for(let py=top;py<bottom;py++)for(let px=left;px<right;px++){
    const i=(py*bw+px)*4
    if(!active){output[i]=output[i+1]=output[i+2]=255;continue}
    const x=this.pixelX[px],y=this.pixelY[py],index=(this.sampleY[py]*sw+this.sampleX[px])*4
    const r=pixels[index],g=pixels[index+1],b=pixels[index+2]
    const darkness=r===g&&g===b?grayDarkness[r]:1-bitmapContrast((r*.2126+g*.7152+b*.0722)/255)
    const cx=(x-tx)/spacing,cy=(y-ty)/spacing
    const ink=darkness>=1||darkness>0&&darkness>inkThreshold(cx-Math.floor(cx),cy-Math.floor(cy),Math.floor((x+this.textureOffset)/this.density),Math.floor(y/this.density),roughness)
    output[i]=output[i+1]=output[i+2]=ink?0:255
   }
  }
  this.sourceLeft=Infinity;this.sourceRight=-Infinity;this.bitmapDirty=false
  const bitmapChanged=dirtyRight>dirtyLeft&&dirtyBottom>dirtyTop
  if(!bitmapChanged&&!maskChanged)return
  if(bitmapChanged)this.bitmapCtx.putImageData(this.bitmapImage,0,0,dirtyLeft,dirtyTop,dirtyRight-dirtyLeft,dirtyBottom-dirtyTop)
  ctx.clearRect(0,0,w,h);ctx.save();ctx.imageSmoothingEnabled=false
  ctx.drawImage(this.bitmap,0,0,w,h);ctx.restore()
  ctx.save();ctx.globalCompositeOperation='destination-in';ctx.imageSmoothingEnabled=true
  ctx.drawImage(this.mask,-this.offset,0,this.columns*this.step,this.rows*this.step);ctx.restore()
 }
 dispose(){
  this.coverage=new Float32Array(0);this.spacing=new Float32Array(0);this.strokes=[];this.previous=[];this.maskImage=this.bitmapImage=undefined
  this.cachedSpacing=new Float64Array(0);this.cachedActive=new Uint8Array(0);this.pixelX=new Float64Array(0);this.pixelY=new Float64Array(0);this.sampleX=new Int32Array(0);this.sampleY=new Int32Array(0)
  for(const c of [this.canvas,this.mask,this.sample,this.bitmap])c.width=c.height=1
 }
}
