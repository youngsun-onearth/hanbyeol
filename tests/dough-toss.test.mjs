import test from 'node:test'
import assert from 'node:assert/strict'
import { DoughToss } from '../src/dough-toss.ts'

test('mouth opening tosses spinning dough upward under gravity and returns exactly to its moving baseline', () => {
  const toss = new DoughToss()
  for (let i=0;i<12;i++) toss.step(1/60,true,.5)
  assert.ok(toss.height > 0 && toss.velocity > 0)
  let peak = toss.height, descended = false
  for (let i=0;i<120;i++) {
    toss.step(1/60,true,.5); peak = Math.max(peak,toss.height)
    if (toss.velocity < 0) descended = true
  }
  assert.ok(peak > 2.15 && peak < 2.25); assert.ok(descended)
  assert.equal(toss.height,0); assert.equal(toss.velocity,0)
  for (let i=0;i<120;i++) toss.step(1/60,true,.5)
  assert.equal(toss.height,0,'a held-open mouth must not repeat the jump')
  toss.step(.05,true,.1)
  toss.step(.05,true,.5); toss.step(.05,true,.5)
  assert.ok(toss.height>0,'closing and reopening rearms the jump')
  toss.reset(); assert.equal(toss.height,0);assert.equal(toss.velocity,0)
})

test('closed/missing mouth and stretching cannot initiate a toss; a tracking gap does not interrupt an existing flight', () => {
  const toss=new DoughToss()
  for(let i=0;i<60;i++) toss.step(1/60,false,.6)
  assert.equal(toss.height,0)
  toss.step(.05,true,.1)
  toss.step(.05,true,.5);toss.step(.05,true,undefined);toss.step(.05,true,.5)
  assert.equal(toss.height,0,'brief interrupted openings do not accumulate')
  toss.step(.05,true,.5);assert.ok(toss.height>0)
  for(let i=0;i<90;i++) toss.step(1/60,false,undefined)
  assert.equal(toss.height,0)
  for(let i=0;i<60;i++) toss.step(1/60,true,undefined)
  assert.equal(toss.height,0)
})

test('ballistic toss height is stable at different display frame rates', () => {
  const a=new DoughToss(),b=new DoughToss()
  for(const sim of [a,b]){sim.step(.05,true,.5);sim.step(.05,true,.5)}
  for(let i=0;i<24;i++)a.step(1/60,true,.5)
  for(let i=0;i<48;i++)b.step(1/120,true,.5)
  assert.ok(Math.abs(a.height-b.height)<1e-10)
  assert.ok(Math.abs(a.velocity-b.velocity)<1e-10)
})
