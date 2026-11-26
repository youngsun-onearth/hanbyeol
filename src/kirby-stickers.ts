export type StickerPlacement={u:number;v:number;angle:number;size:number}
export type StickerRect={x:number;y:number;width:number;height:number;angle:number}
/** Fit the rotated sticker entirely inside the usable camera area, including after resize. */
export function stickerRect(placement:StickerPlacement,aspect:number,width:number,height:number,top=76):StickerRect {
 const roomW=Math.max(1,width-24),roomH=Math.max(1,height-top-24)
 const ratio=Math.max(.01,aspect)
 let w=placement.size*Math.min(1,ratio),h=placement.size/Math.max(1,ratio)
 const c=Math.abs(Math.cos(placement.angle)),s=Math.abs(Math.sin(placement.angle))
 const scale=Math.min(1,roomW/(w*c+h*s),roomH/(w*s+h*c));w*=scale;h*=scale
 const boundW=w*c+h*s,boundH=w*s+h*c
 return {x:12+boundW/2+placement.u*Math.max(0,roomW-boundW),y:top+12+boundH/2+placement.v*Math.max(0,roomH-boundH),width:w,height:h,angle:placement.angle}
}
export function placeSticker(aspect:number,width:number,height:number,occupied:StickerRect[],random= Math.random):StickerPlacement {
 let best:StickerPlacement={u:.5,v:.5,angle:0,size:160},score=-Infinity
 for(let i=0;i<24;i++) {
  const candidate={u:random(),v:random(),angle:(random()-.5)*.48,size:Math.min(240,Math.max(110,width*.16))*(.85+random()*.3)}
  const rect=stickerRect(candidate,aspect,width,height)
  const distance=occupied.length?Math.min(...occupied.map(other=>Math.hypot(rect.x-other.x,rect.y-other.y)-(Math.max(rect.width,rect.height)+Math.max(other.width,other.height))*.4)):1
  if(distance>score){score=distance;best=candidate}
 }
 return best
}
/** Return unrotated UV for alpha-aware hit testing rather than selecting an empty cutout corner. */
export function stickerUV(rect:StickerRect,x:number,y:number) {
 const dx=x-rect.x,dy=y-rect.y,c=Math.cos(rect.angle),s=Math.sin(rect.angle)
 return {u:(dx*c+dy*s)/rect.width+.5,v:(-dx*s+dy*c)/rect.height+.5}
}

