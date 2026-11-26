import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isFist,PunchDetector,BoxingArena,faceCollision,cameraPoint,BOXING_RULES} from '../src/boxing-engine.ts'
import {FistTracker,fistConfidence,handFistConfidence,handIsCurrent,fitGlove} from '../src/boxing-hands.ts'
import {decodeBoxing} from '../src/boxing-protocol.ts'

function points(scale=1,open=false,offset=0){
 const p=Array.from({length:21},()=>({x:.5,y:.8,z:0}))
 const coordinates={1:[.44,.76],2:[.4,.72],3:[.4,.67],4:[.44,.62],5:[.43,.6],6:[.43,.53],7:[.43,.55],8:[.44,open?.3:.65],9:[.5,.57],10:[.5,.5],11:[.5,.53],12:[.51,open?.27:.63],13:[.56,.6],14:[.56,.53],15:[.56,.56],16:[.55,open?.3:.65],17:[.61,.65],18:[.61,.58],19:[.6,.6],20:[.59,open?.36:.68]}
 for(const [index,[x,y]] of Object.entries(coordinates))p[index]={x:.5+(x-.5)*scale+offset,y:.8+(y-.8)*scale,z:0}
 p[0].x+=offset;return p
}
function pose(scale=1){
 const p=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1}))
 p[11]={x:.5-.15*scale,y:.5,z:0,visibility:1};p[12]={x:.5+.15*scale,y:.5,z:0,visibility:1}
 p[15]={x:.5,y:.8,z:-.2,visibility:1};p[16]={x:.8,y:.8,z:-.1,visibility:1};return p
}
const hand=p=>[{points:p,label:'Left',score:.99}]
const target=(time,shift=0)=>({center:{x:.5+shift,y:.4},left:{x:.45+shift,y:.45},right:{x:.55+shift,y:.45},width:200,height:260,roll:0,time,viewportWidth:1000,viewportHeight:800})

test('closed fist and forward thrust count once; an open hand and lateral motion do not',()=>{
 assert.equal(isFist(points(),720/1280),true);assert.equal(isFist(points(1,true),720/1280),false)
 const detector=new PunchDetector()
 assert.equal(detector.update(hand(points()),pose(),0,1280,720).length,0)
 assert.equal(detector.update(hand(points(1.18)),pose(),70,1280,720).length,1)
 assert.equal(detector.update(hand(points(1.38)),pose(),140,1280,720).length,0)
 detector.reset();detector.update(hand(points(1,true)),pose(),0,1280,720)
 assert.equal(detector.update(hand(points(1.3,true)),pose(),70,1280,720).length,0)
 detector.reset();detector.update(hand(points()),pose(),0,1280,720)
 assert.equal(detector.update(hand(points(1,false,.10)),pose(),70,1280,720).length,0)
})

test('whole-body approach and tracking re-entry do not create a punch',()=>{
 const detector=new PunchDetector();detector.update(hand(points()),pose(),0,1280,720)
 assert.equal(detector.update(hand(points(1.18)),pose(1.18),70,1280,720).length,0)
 assert.equal(detector.update(hand(points(1.5)),pose(),800,1280,720).length,0)
 assert.equal(detector.update(hand(points(1.9)),[],870,1280,720).length,0)
})

test('mirror cover mapping and current-face cheek collision remain consistent',()=>{
 assert.deepEqual(cameraPoint({x:.5,y:.5},1280,720,390,844),{x:.5,y:.5})
 assert.ok(cameraPoint({x:.6,y:.5},1280,720,1280,720).x<.5)
 const f=target(1000)
 assert.equal(faceCollision(f.left,f,1000),'left');assert.equal(faceCollision(f.right,f,1000),'right')
 assert.equal(faceCollision(f.left,target(1000,-.22),1000),undefined)
 assert.equal(faceCollision(f.left,f,1000+BOXING_RULES.staleMs+1),undefined)
})

test('locked opponent aim can be dodged; a missing face never receives a ghost hit',()=>{
 const arena=new BoxingArena();arena.reset(0);arena.update(2200,target(2200))
 const impact=2200+BOXING_RULES.windupMs+BOXING_RULES.flightMs
 const events=arena.update(impact,target(impact,-.22))
 assert.equal(events[0]?.type,'dodge');assert.equal(arena.playerHP,100)
 arena.attack={side:'left',aim:target(impact).left,started:impact,resolved:false}
 assert.deepEqual(arena.update(impact+900,undefined),[]);assert.equal(arena.playerHP,100);assert.equal(arena.attack,undefined)
})

test('cheek damage accumulates on the correct side, resolves once and recovers over time',()=>{
 const arena=new BoxingArena();arena.reset(0)
 for(const start of [0,1100]){
  arena.attack={side:'left',aim:target(start).left,started:start,resolved:false}
  const time=start+BOXING_RULES.windupMs+BOXING_RULES.flightMs
  assert.equal(arena.update(time,target(time))[0]?.type,'hit')
  assert.equal(arena.update(time+1,target(time+1)).length,0)
 }
 assert.equal(arena.playerHP,78);assert.equal(arena.swelling.right,0);assert.ok(arena.swelling.left>.7)
 const before=arena.swelling.left;arena.pause(2000);arena.update(20000,undefined)
 assert.ok(arena.swelling.left<before*.4)
})

test('valid strikes recoil the rival, cancel a windup and end a round at zero HP',()=>{
 const arena=new BoxingArena();arena.reset(0);arena.update(2200,target(2200))
 const punch={side:'left',strength:1,point:{x:.5,y:.5}}
 assert.equal(arena.strike(punch,2300)[0].type,'strike');assert.equal(arena.attack,undefined);assert.ok(arena.rivalHP<100)
 arena.rivalHP=5
 assert.ok(arena.strike(punch,3000).some(e=>e.type==='win'));assert.equal(arena.ended,true)
 assert.deepEqual(arena.strike(punch,4000),[])
})

test('fist recognition tolerates thumb placement and rotation while rejecting an open palm',()=>{
 const p=points();p[4]={x:.72,y:.7,z:0}
 assert.equal(isFist(p,720/1280),true)
 const rotated=points().map(p=>{
  const x=p.x-.5,y=(p.y-.8)*720/1280,z=-x*Math.sin(.7),xx=x*Math.cos(.7)
  return {x:.5+xx*Math.cos(.9)-y*Math.sin(.9),y:.8+(xx*Math.sin(.9)+y*Math.cos(.9))*1280/720,z}
 })
 assert.equal(isFist(rotated,720/1280),true)
 assert.ok(fistConfidence(points(1,true),720/1280)<.43)
})

test('stable fist slots ignore low handedness scores, detector reordering and label flips',()=>{
 const fists=new FistTracker(),a={points:points(1,false,-.2),label:'Left',score:.15},b={points:points(1,false,.2),label:'Right',score:.2}
 fists.update([a,b],10,1280,720)
 const first=fists.update([a,b],80,1280,720)
 assert.equal(first.filter(h=>h.fist).length,2)
 const next=fists.update([{...b,label:'Left'},{...a,label:'Right'}],150,1280,720)
 for(const item of next)assert.equal(item.side,first.find(h=>h.points[0].x===item.points[0].x).side)
 const open=fists.update([{...a,points:points(1,true,-.2)}],220,1280,720)
 assert.equal(open[0].fist,false)
})

test('a forward fist works without visible shoulders and can accumulate movement over several samples',()=>{
 const detector=new PunchDetector(),weak=p=>[{points:p,label:'Left',score:.1,fist:true,side:'left'}]
 detector.update(weak(points()),[],0,1280,720)
 assert.equal(detector.update(weak(points(1.2)),[],80,1280,720).length,1)
 detector.reset();detector.update(weak(points()),[],0,1280,720,.15)
 assert.equal(detector.update(weak(points(1.06)),[],70,1280,720,.15).length,0)
 assert.equal(detector.update(weak(points(1.13)),[],140,1280,720,.15).length,1)
 detector.reset();detector.update(weak(points()),[],0,1280,720,.15)
 assert.equal(detector.update(weak(points(1.2)),[],80,1280,720,.18).length,0,'face scale cancels whole-body camera approach')
})

test('wearable glove fit aligns the cuff to the wrist without clamping raised fists to the bottom',()=>{
 for(const [w,h] of [[1280,720],[390,844]]){
  const raised=points().map(p=>({...p,y:p.y-.5})),item={points:raised,label:'Left',score:1}
  const fit=fitGlove(item,1280,720,w,h),wrist=cameraPoint(raised[0],1280,720,w,h)
  assert.ok(fit)
  assert.ok(fit.point.y<.4)
  const cuffX=fit.point.x*w+Math.sin(fit.angle)*fit.palmLength*.6625,cuffY=fit.point.y*h+Math.cos(fit.angle)*fit.palmLength*.6625
  assert.ok(Math.abs(cuffX-wrist.x*w)<1e-8&&Math.abs(cuffY-wrist.y*h)<1e-8)
 }
 const small=fitGlove(hand(points())[0],1280,720,1280,720),large=fitGlove(hand(points(1.25))[0],1280,720,1280,720)
 assert.ok(Math.abs(large.width/small.width-1.25)<1e-8)
 const foreshortened=points().map(p=>({...p,y:.8+(p.y-.8)*.015}))
 assert.ok(fitGlove(hand(foreshortened)[0],1280,720,1280,720)?.palmLength>20,'front-facing fists still have a wearable glove volume')
})

test('hands remain decodable without handedness categories and retain metric finger landmarks',()=>{
 const data=Float32Array.from(points().flatMap(p=>[p.x,p.y,p.z]))
 const result=decodeBoxing({type:'tracking',time:10,face:new Float32Array(),hands:data,world:data.slice(),labels:[],scores:[],pose:new Float32Array(),poseTime:0})
 assert.equal(result.hands.length,1);assert.equal(result.hands[0].points.length,21);assert.equal(result.hands[0].world.length,21)
 assert.equal(result.hands[0].label,'')
})

test('learned Closed_Fist recognition survives occluded finger geometry and a strong open-palm result releases it',()=>{
 const fists=new FistTracker(),occluded={points:points(1,true),label:'Left',score:.1,gesture:'Closed_Fist',gestureScore:.92}
 assert.equal(fistConfidence(occluded.points,720/1280),0,'geometry alone rejects this ambiguous hand')
 const detected=fists.update([occluded],100,1280,720,310)[0]
 assert.equal(detected.fist,true);assert.equal(detected.fistConfidence,.92)
 const open={...occluded,points:points(),gesture:'Open_Palm',gestureScore:.96}
 assert.equal(fists.update([open],170,1280,720,380)[0].fist,false,'a confident open palm outweighs folded-looking geometry')
 assert.ok(handFistConfidence({...occluded,gesture:'None',gestureScore:.95},720/1280)<.43)
 assert.ok(handFistConfidence({...occluded,gestureScore:NaN},720/1280)<.43)
})

test('hand display survives inference latency but expires on tracking loss; observation time is not rewritten',()=>{
 const fists=new FistTracker(),item={points:points(),label:'Left',score:.1,gesture:'Closed_Fist',gestureScore:.7}
 fists.update([item],0,1280,720,320)
 const delayed=fists.update([item],400,1280,720,720)[0]
 assert.equal(delayed.fist,true,'slow consecutive observations can still stabilize a fist')
 assert.equal(delayed.time,400);assert.equal(delayed.receivedAt,720)
 assert.equal(handIsCurrent(delayed,730),true,'a newly received result must not disappear at 180ms capture age')
 assert.equal(handIsCurrent(delayed,720+BOXING_RULES.handDisplayMs),false)
 assert.equal(handIsCurrent({...delayed,receivedAt:1390},1400),false,'very old camera frames are never revived')
 assert.equal(handIsCurrent(undefined,730),false)
 assert.deepEqual(fists.update([],450,1280,720,770),[],'no hand is fabricated after tracking loss')
})

test('gesture class and score stay associated with each hand through worker decoding',()=>{
 const data=Float32Array.from([...points(),...points(1,true,.2)].flatMap(p=>[p.x,p.y,p.z]))
 const result=decodeBoxing({type:'tracking',time:10,face:new Float32Array(),hands:data,labels:['Left','Right'],scores:[.99,.1],gestures:['Closed_Fist','Open_Palm'],gestureScores:[.91,.97],pose:new Float32Array(),poseTime:0})
 assert.equal(result.hands[0].gesture,'Closed_Fist');assert.equal(result.hands[0].gestureScore,.91)
 assert.equal(result.hands[1].gesture,'Open_Palm');assert.equal(result.hands[1].gestureScore,.97)
 assert.equal(new FistTracker().update(result.hands,10,1280,720)[0].fist,true)
})
