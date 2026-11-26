import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EyeClosure, eyeAspectRatio, EYE_LANDMARKS } from '../src/jumadeung-eyes.ts'
import { HandMotion } from '../src/jumadeung-hands.ts'

test('EAR remains stable under roll and yaw in image/depth coordinates',()=>{
 const indices=EYE_LANDMARKS.left
 const base=[[-30,0,0],[-16,-9,0],[16,-9,0],[30,0,0],[16,9,0],[-16,9,0]]
 for(const angle of [0,.4,-.8]){
  const points=[]
  base.forEach(([x,y,z],i)=>{
   const xx=x*Math.cos(angle)+z*Math.sin(angle),zz=-x*Math.sin(angle)+z*Math.cos(angle)
   points[indices[i]]={x:(xx*Math.cos(angle)-y*Math.sin(angle)+320)/640,y:(xx*Math.sin(angle)+y*Math.cos(angle)+180)/360,z:zz/640}
  })
  assert.ok(Math.abs(eyeAspectRatio(points,indices,640,360)-.3)<1e-10)
 }
})

test('short blinks and a wink never start a session; sustained closure and reopening do',()=>{
 const eyes=new EyeClosure()
 for(let t=0;t<400;t+=50)assert.equal(eyes.update({left:.3,right:.3},t),false)
 for(let t=400;t<600;t+=50)assert.equal(eyes.update({left:.06,right:.06},t),false)
 for(let t=600;t<1000;t+=50)assert.equal(eyes.update({left:.3,right:.3},t),false)
 for(let t=1000;t<1700;t+=50)assert.equal(eyes.update({left:.06,right:.3},t),false)
 for(let t=1700;t<=2200;t+=50)eyes.update({left:.06,right:.06},t)
 assert.equal(eyes.isClosed(2200),true)
 eyes.update({left:.3,right:.3},2250);eyes.update({left:.3,right:.3},2300)
 assert.equal(eyes.isClosed(2300),false)
})

test('lost or stale face detection safely ends closure',()=>{
 const eyes=new EyeClosure()
 for(let t=0;t<=400;t+=50)eyes.update({left:.06,right:.06},t)
 assert.equal(eyes.isClosed(400),true)
 assert.equal(eyes.isClosed(700),false)
 for(let t=750;t<=1150;t+=50)eyes.update({left:.06,right:.06},t)
 assert.equal(eyes.isClosed(1150),true)
 assert.equal(eyes.update(undefined,1200),false)
})

const hand=(x,y=.5)=>Array.from({length:21},()=>({x,y}))
test('mirrored hand direction compresses or stretches time and either hand can drive it',()=>{
 const right=new HandMotion(),left=new HandMotion()
 for(let i=0;i<5;i++){
  right.update([hand(.7),hand(.4-i*.025)],i*100)
  left.update([hand(.7),hand(.2+i*.025)],i*100)
 }
 assert.ok(right.value(400)>1)
 assert.ok(left.value(400)<1)
 assert.equal(right.value(800),1)
 right.update([],850);assert.equal(right.value(850),1)
})

test('swapping the detector hand order does not produce artificial velocity',()=>{
 const motion=new HandMotion()
 motion.update([hand(.2),hand(.8)],0)
 motion.update([hand(.8),hand(.2)],100)
 assert.equal(motion.value(100),1)
 motion.update([hand(.8)],200)
 assert.equal(motion.value(200),1)
})
