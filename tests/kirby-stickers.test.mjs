import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placeSticker, stickerRect, stickerUV } from '../src/kirby-stickers.ts'

test('rotated stickers stay inside desktop and mobile camera space after resize',()=>{
 let seed=19;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
 for(const aspect of [.2,1,5]){
  const p=placeSticker(aspect,1280,720,[],random)
  for(const [w,h]of [[1280,720],[390,754],[844,300]]){
   const r=stickerRect(p,aspect,w,h),bw=r.width*Math.abs(Math.cos(r.angle))+r.height*Math.abs(Math.sin(r.angle)),bh=r.width*Math.abs(Math.sin(r.angle))+r.height*Math.abs(Math.cos(r.angle))
   assert.ok(r.x-bw/2>=11.99&&r.x+bw/2<=w-11.99)
   assert.ok(r.y-bh/2>=87.99&&r.y+bh/2<=h-11.99)
  }
 }
})
test('sticker hit coordinates undo rotation and scale',()=>{
 const rect={x:120,y:180,width:80,height:140,angle:.4}
 assert.deepEqual(stickerUV(rect,120,180),{u:.5,v:.5})
 const x=120+20*Math.cos(.4)-35*Math.sin(.4),y=180+20*Math.sin(.4)+35*Math.cos(.4)
 const uv=stickerUV(rect,x,y);assert.ok(Math.abs(uv.u-.75)<1e-9&&Math.abs(uv.v-.75)<1e-9)
})
