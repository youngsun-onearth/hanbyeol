import { test } from 'node:test'
import assert from 'node:assert/strict'
import { selectAt, screenToCamera, overlaps } from '../src/kirby-target.ts'

test('reticle selects only the connected person or object under it',()=>{
 const w=40,h=20,mask=new Float32Array(w*h)
 for(let y=3;y<17;y++)for(const left of [3,25])for(let x=left;x<left+8;x++)mask[y*w+x]=1
 const first=selectAt(mask,w,h,.15,.5),second=selectAt(mask,w,h,.72,.5)
 assert.ok(first&&second);assert.equal(first.values[10*w+28],0);assert.equal(second.values[10*w+5],0)
 assert.equal(overlaps(first,second),false);assert.equal(selectAt(mask,w,h,.5,.5),undefined)
})
test('mirrored object-fit cover maps cursor coordinates correctly across aspect ratios',()=>{
 assert.deepEqual(screenToCamera(640,450,1280,900,640,360),{x:.5,y:.5})
 assert.ok(Math.abs(screenToCamera(1184,450,1280,900,640,360).x-.16)<1e-9)
 assert.equal(screenToCamera(195,422,390,844,1280,720).x,.5)
})
test('noise and full background masks are rejected',()=>{
 const noise=new Float32Array(100);noise[55]=1
 assert.equal(selectAt(noise,10,10,.5,.5),undefined)
 assert.equal(selectAt(new Float32Array(100).fill(1),10,10,.5,.5),undefined)
})

test('a wall surrounding isolated people is not a selectable object',()=>{
 const w=40,h=20,mask=new Float32Array(w*h).fill(1)
 for(let y=4;y<17;y++)for(let x=5;x<12;x++)mask[y*w+x]=0
 assert.equal(selectAt(mask,w,h,.75,.5),undefined)
})
