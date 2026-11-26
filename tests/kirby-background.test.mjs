import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extendBackground } from '../src/kirby-background.ts'

test('mirrors, pads and fills the person mask only with visible background', () => {
  const w=9,h=5, pixels=new Uint8ClampedArray(w*h*4), mask=new Float32Array(w*h)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) { const i=y*w+x; pixels.set([20,100,160,255],i*4); if(x>=2&&x<=4&&y>=1&&y<=3) { pixels.set([240,0,0,255],i*4); mask[y*w+(w-1-x)]=1 } }
  const result=extendBackground(pixels,mask,w,h,1)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) { const i=(y*w+x)*4; if(x>=1&&x<=5) assert.deepEqual([...result.slice(i,i+4)],[20,100,160,255]); else assert.equal(result[i+3],0) }
})
test('full frame masks hide the person even without known background', () => {
  const result=extendBackground(new Uint8ClampedArray(16).fill(200),new Float32Array(4).fill(1),2,2,0)
  for(let i=0;i<4;i++) assert.deepEqual([...result.slice(i*4,i*4+4)],[0,0,0,255])
})
import { KirbyBackground } from '../src/kirby-background.ts'

test('previously observed room remains visible when a person moves over it', () => {
  const w=20,h=15,background=new KirbyBackground(),clean=new Uint8ClampedArray(w*h*4),mask=new Float32Array(w*h)
  for(let i=0;i<w*h;i++)clean.set([i%w*9,Math.floor(i/w)*11,(i%2)*200,255],i*4)
  background.update(clean,mask,w,h,1)
  const camera=clean.slice()
  for(let y=4;y<11;y++)for(let x=6;x<14;x++){mask[y*w+w-1-x]=1;camera.set([255,0,180,255],(y*w+x)*4)}
  const out=background.update(camera,mask,w,h,1)
  for(let y=4;y<11;y++)for(let x=6;x<14;x++){const i=(y*w+x)*4;assert.deepEqual([...out.slice(i,i+4)],[...clean.slice(i,i+4)])}
})

test('texture patches retain background variation and never copy person pixels', () => {
  const w=80,h=48,pixels=new Uint8ClampedArray(w*h*4),mask=new Float32Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    pixels.set([20+(x%4)*20,60+(y%4)*20,120,255],(y*w+x)*4)
    if(x>=30&&x<50&&y>=12&&y<38){pixels.set([250,0,0,255],(y*w+x)*4);mask[y*w+w-1-x]=1}
  }
  const out=new KirbyBackground().update(pixels,mask,w,h,2), colors=new Set()
  for(let y=12;y<38;y++)for(let x=30;x<50;x++){const i=(y*w+x)*4;assert.equal(out[i+2],120);assert.equal(out[i+3],255);colors.add(out[i]+','+out[i+1])}
  assert.ok(colors.size>8,'the fill should preserve texture, not a flat color')
})

test('temporary detection loss keeps the person hidden', () => {
  const w=30,h=20,bg=new KirbyBackground(),camera=new Uint8ClampedArray(w*h*4).fill(150),mask=new Float32Array(w*h)
  mask[10*w+15]=1
  bg.update(camera,mask,w,h,2,true)
  const lost=bg.update(camera,new Float32Array(w*h),w,h,2,true)
  assert.equal(lost[(10*w+14)*4+3],255)
})
