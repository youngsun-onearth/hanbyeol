import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bitmapInk, bitmapContrast, spacingForSpeed, HALFTONE_SETTINGS } from '../src/jumadeung-halftone.ts'

test('bitmap screen uses binary ink, solid shadows and paper-white highlights',()=>{
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const args=[(x%8+.5)/8,(y%8+.5)/8,x,y,.8]
  assert.equal(bitmapInk(.1,...args),true)
  assert.equal(bitmapInk(.9,...args),false)
  assert.equal(typeof bitmapInk(.5,...args),'boolean')
 }
 assert.ok(bitmapContrast(.25)<.25)
 assert.ok(bitmapContrast(.75)>.75)
})

test('midtones use monotonic ink density and a stable structured print texture',()=>{
 const density=light=>{
  let ink=0
  for(let y=0;y<64;y++)for(let x=0;x<64;x++)if(bitmapInk(light,(x%8+.5)/8,(y%8+.5)/8,x,y,.5))ink++
  return ink/4096
 }
 assert.ok(density(.25)>density(.5)&&density(.5)>density(.75))
 assert.ok(density(.5)>.35&&density(.5)<.65)
 const row=Array.from({length:32},(_,x)=>bitmapInk(.5,(x%8+.5)/8,.45,x,9,.8))
 assert.deepEqual(row,Array.from({length:32},(_,x)=>bitmapInk(.5,(x%8+.5)/8,.45,x,9,.8)))
 assert.ok(row.some(Boolean)&&row.some(v=>!v))
})

test('slower fingertips produce fine screens and faster fingertips produce bounded coarse screens',()=>{
 assert.equal(spacingForSpeed(0),HALFTONE_SETTINGS.fineSpacing)
 assert.ok(spacingForSpeed(.3)<spacingForSpeed(.8))
 assert.equal(spacingForSpeed(10),HALFTONE_SETTINGS.coarseSpacing)
})
