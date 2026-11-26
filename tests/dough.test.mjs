import test from 'node:test'
import assert from 'node:assert/strict'
import { doughGesture, DoughHands, DoughSimulation } from '../src/dough-physics.ts'
import { makeDoughGeometry } from '../src/dough-mesh.ts'
import { PizzaCompletion, moustachePose } from '../src/pizza-completion.ts'
import { pose } from './fixtures/dough-poses.mjs'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'
const input = (x, y = .62, kind = 'open', label = 'Left') => ({ label, world: pose(kind), landmarks: pose(kind).map(p => ({ x: x + p.x * .045, y: y + p.y * .045, z: 0 })) })
const mockHand = (id, x, gesture = 'open', time = 0, vx = 0) => ({ id, label: String(id), landmarks: [], palm: { x, y: .55, z: 0 }, wrist: { x, y: .6, z: 0 }, thumb: { x, y: .5, z: 0 }, index: { x, y: .5, z: 0 }, velocity: { x: vx, y: 0 }, speed: Math.abs(vx), direction: { x: Math.sign(vx), y: 0 }, gesture, candidate: gesture, candidateSince: 0, lastSeen: time })

test('open palms and thumb/index-only spin poses are scale and 3D orientation invariant', () => {
  for (const kind of ['open', 'spin', 'ok', 'relaxed']) {
    assert.equal(doughGesture(pose(kind)), kind)
    const rotated = pose(kind).map(p => ({ x: p.x * .03, y: -p.z * .03, z: p.y * .03 }))
    assert.equal(doughGesture(rotated), kind)
  }
  assert.equal(doughGesture([]), 'relaxed')
  const broken = pose(); broken[8].x = NaN
  assert.equal(doughGesture(broken), 'relaxed')
})

test('hand identity survives reversed detector order/labels, smoothing computes motion, and missing frames are held briefly', () => {
  const hands = new DoughHands()
  hands.update([input(.3), input(.7, .62, 'open', 'Right')], 0)
  hands.update([input(.3), input(.7, .62, 'open', 'Right')], .1)
  const initial = hands.sample(.1).sort((a, b) => a.palm.x - b.palm.x)
  assert.equal(initial[0].gesture, 'open')
  const leftId = initial[0].id, rightId = initial[1].id
  hands.update([input(.72, .62, 'open', 'Left'), input(.28, .62, 'open', 'Right')], .15)
  const next = hands.sample(.15).sort((a, b) => a.palm.x - b.palm.x)
  assert.equal(next[0].id, leftId); assert.equal(next[1].id, rightId)
  assert.ok(next[0].velocity.x < 0); assert.ok(next[1].velocity.x > 0)
  assert.ok(next[0].speed > 0)
  assert.equal(hands.update([], .25).length, 2)
  assert.equal(hands.sample(.6).length, 0)
})

test('OK completion survives arbitrary 3D views and palm/back mirroring', () => {
  const thumb = pose('ok')
  const rotate = (points, angle, mirror) => points.map(p => {
    const ax=angle*.73, ay=angle*1.17, az=angle
    const x=p.x*mirror, y=p.y*Math.cos(ax)-p.z*Math.sin(ax), z=p.y*Math.sin(ax)+p.z*Math.cos(ax)
    const xx=x*Math.cos(ay)+z*Math.sin(ay), zz=-x*Math.sin(ay)+z*Math.cos(ay)
    return {x:(xx*Math.cos(az)-y*Math.sin(az))*.03+.12,y:(xx*Math.sin(az)+y*Math.cos(az))*.03-.07,z:zz*.03+.2}
  })
  for (const mirror of [-1,1]) for(let i=0;i<24;i++) {
    const angle=i*Math.PI/12
    assert.equal(doughGesture(rotate(thumb,angle,mirror)),'ok')
    for(const kind of ['open','spin','relaxed']) assert.equal(doughGesture(rotate(pose(kind),angle,mirror)),kind)
    const hands=new DoughHands(), pizza=new PizzaCompletion(), world=rotate(thumb,angle,mirror)
    for(let frame=0;frame<45;frame++){
      const time=frame/60
      hands.update([{label:mirror<0?'Right':'Left',world,landmarks:world}],time)
      pizza.step(1/60,hands.sample(time),time)
    }
    assert.equal(pizza.phase,'topping','each view must trigger the same completion flow')
  }
})

test('completion distinguishes an OK ring from thumbs-up, a closed pinch and separated fingertips', () => {
  assert.equal(doughGesture(pose('thumbs-up')),'relaxed','the old thumb-only trigger must be retired')
  const pinch=pose('ok'), closed=pose('relaxed')
  for(let i=9;i<21;i++)pinch[i]=closed[i]
  assert.notEqual(doughGesture(pinch),'ok','a pinch with all other fingers curled is not an OK sign')
  const apart=pose('ok');apart[4]={x:-1.7,y:-.5,z:0}
  assert.notEqual(doughGesture(apart),'ok')
  const tolerant=pose('ok');tolerant[4].z=.12
  assert.equal(doughGesture(tolerant),'ok','small landmark noise at touching fingertips is allowed')
  const oneFolded=pose('ok')
  for(let i=17;i<21;i++)oneFolded[i]=closed[i]
  assert.equal(doughGesture(oneFolded),'ok','a slightly folded pinky should not prevent completion')
})

test('modest hand separation produces a stronger stretch while the new maximum stays bounded', () => {
  const sim=new DoughSimulation()
  for(let frame=0;frame<30;frame++)sim.step(1/60,[mockHand(0,.35,'open',frame/60),mockHand(1,.65,'open',frame/60)],frame/60)
  for(let frame=30;frame<180;frame++)sim.step(1/60,[mockHand(0,.29,'open',frame/60),mockHand(1,.71,'open',frame/60)],frame/60)
  assert.ok(sim.stretch>1.58 && sim.stretch<1.65,'40% hand separation should stretch the dough by about 62%')
  for(let frame=180;frame<360;frame++)sim.step(1/60,[mockHand(0,.01,'open',frame/60),mockHand(1,.99,'open',frame/60)],frame/60)
  assert.ok(sim.stretch>2.65 && sim.stretch<=2.7)
})

test('two open hands stretch, converge elastically and remain bounded without resetting on loss', () => {
  const sim = new DoughSimulation()
  for (let i = 0; i < 30; i++) sim.step(1 / 60, [mockHand(0, .35, 'open', i / 60), mockHand(1, .65, 'open', i / 60)], i / 60)
  for (let i = 30; i < 210; i++) sim.step(1 / 60, [mockHand(0, .1, 'open', i / 60), mockHand(1, .9, 'open', i / 60)], i / 60)
  assert.ok(sim.stretch > 1.9); assert.ok(sim.stretch <= sim.maxStretch)
  const extended = sim.stretch
  sim.step(1 / 60, [], 4)
  assert.ok(Math.abs(sim.stretch - extended) < .025)
  assert.ok(sim.stretch > 1.9)
  for (let i = 0; i < 240; i++) sim.step(1 / 60, [], 4 + i / 60)
  assert.ok(sim.stretch > 1.05 && sim.stretch < extended)
  const reconnect = sim.stretch
  sim.step(1 / 60, [mockHand(0, .35, 'open', 9), mockHand(1, .65, 'open', 9)], 9)
  assert.ok(Math.abs(sim.stretch - reconnect) < .02)
  sim.reset(); assert.equal(sim.stretch, 1); assert.equal(sim.angularSpeed, 0)
})

test('alternating lateral movements add spin energy, faster hands spin faster, then inertia slows without direction flips', () => {
  const slow = new DoughSimulation(), fast = new DoughSimulation()
  for (let i = 0; i < 240; i++) {
    const sign = i % 40 < 20 ? 1 : -1, time = i / 60
    slow.step(1 / 60, [mockHand(0, .5, 'spin', time, sign * .3)], time)
    fast.step(1 / 60, [mockHand(0, .5, 'spin', time, sign * 1.3)], time)
  }
  assert.ok(fast.angularSpeed > slow.angularSpeed * 1.5)
  assert.ok(fast.angularSpeed > 0 && fast.angularSpeed <= fast.maxAngularSpeed)
  assert.ok(fast.tiltX < -1.15 && fast.tiltX > -1.48, 'spinning dough must stay in side view')
  assert.ok(Math.abs(fast.tiltX + .28) > .01 || Math.abs(fast.tiltY - .08) > .01)
  const spinning = fast.angularSpeed, phase = fast.phase
  fast.step(1 / 60, [], 4.1)
  assert.ok(fast.angularSpeed > spinning * .95)
  assert.notEqual(fast.phase, phase)
  for (let i = 0; i < 300; i++) fast.step(1 / 60, [], 4.2 + i / 60)
  assert.ok(fast.angularSpeed > 0 && fast.angularSpeed < spinning * .3)
})

test('closed dough mesh has top, bottom and sides, all edges paired and finite unit normals', () => {
  const geometry = makeDoughGeometry(48, 16)
  try {
    const position = geometry.getAttribute('position'), normals = geometry.getAttribute('normal'), index = geometry.getIndex()
    const edges = new Map()
    for (let i = 0; i < index.count; i += 3) {
      const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      for (let j = 0; j < 3; j++) {
        const a = triangle[j], b = triangle[(j + 1) % 3], key = a < b ? `${a}:${b}` : `${b}:${a}`
        edges.set(key, (edges.get(key) || 0) + 1)
      }
    }
    assert.ok([...edges.values()].every(count => count === 2))
    let minZ = Infinity, maxZ = -Infinity
    for (let i = 0; i < position.count; i++) {
      minZ = Math.min(minZ, position.getZ(i)); maxZ = Math.max(maxZ, position.getZ(i))
      const length = Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i))
      assert.ok(Number.isFinite(length) && length > .99 && length < 1.01)
    }
    assert.ok(maxZ - minZ > .1)
  } finally { geometry.dispose() }
})

test('equivalent orientations across the phase wrap produce identical tilt without a revolution-boundary jump', () => {
  const a = new DoughSimulation(), b = new DoughSimulation()
  a.phase = .01; b.phase = .01 - Math.PI * 2
  a.angularSpeed = b.angularSpeed = -7
  a.step(.001, [], 1); b.step(.001, [], 1)
  assert.ok(Math.abs(a.tiltX - b.tiltX) < 1e-10)
  assert.ok(Math.abs(a.tiltY - b.tiltY) < 1e-10)
})

test('OK-sign completion requires a fresh continuous hold, runs once and resets explicitly', () => {
  const pizza = new PizzaCompletion()
  let time = 0
  const tick = (kind, n) => { for (let i = 0; i < n; i++) { time += 1/60; pizza.step(1/60, kind ? [mockHand(1, .5, kind, time)] : [], time) } }
  tick('spin', 60); assert.equal(pizza.phase, 'raw')
  tick('open', 60); assert.equal(pizza.phase, 'raw')
  tick('ok', 12); tick(null, 5); tick('ok', 12)
  assert.equal(pizza.phase, 'raw', 'interrupted holds must not accumulate')
  pizza.step(.05, [mockHand(1, .5, 'ok', time - .25)], time)
  assert.equal(pizza.phase, 'raw', 'retained stale tracking cannot trigger completion')
  tick('ok', 20); assert.equal(pizza.phase, 'topping')
  tick(null, 190); assert.equal(pizza.phase, 'finished')
  const elapsed = pizza.elapsed; tick('ok', 30)
  assert.equal(pizza.phase, 'finished'); assert.ok(pizza.elapsed > elapsed)
  pizza.reset(); assert.equal(pizza.phase, 'raw'); assert.equal(pizza.elapsed, 0)
})

test('moustache anchor follows philtrum, mouth width and face roll in mirrored viewport pixels', () => {
  const p = (x,y) => ({x,y,z:0})
  const points = [p(.5,.4),p(.5,.44),p(.45,.45),p(.55,.45)]
  const anchor = moustachePose(points, 1000, 800)
  assert.equal(anchor.x, 500); assert.ok(anchor.y > 320 && anchor.y < 352)
  assert.ok(Math.abs(anchor.width - 185) < 1e-8); assert.equal(anchor.angle, 0)
  const rolled = moustachePose([points[0], points[1], p(.45,.43),p(.55,.47)],1000,800)
  assert.ok(rolled.angle > .3 && rolled.angle < .32)
  assert.equal(moustachePose([],1000,800), undefined)
  assert.equal(moustachePose([points[0],points[1],points[2],points[2]],1000,800),undefined)
})

test('face tracking is lazy, throttled and restores the consumed cached WASM factory; failure preserves hands', async () => {
  const source = (await readFile(new URL('../src/mamma-tracker.ts', import.meta.url), 'utf8'))
    .replace(/^import .*\n/gm, '').replaceAll('await import(/* @vite-ignore */ files.wasmLoaderPath)', 'await loadModule()').replace(/export /g, '')
  let faceCalls = 0, facesCreated = 0, closed = 0, fail = false, context
  const facePoints = Array.from({length:478},(_,i)=>({x:i/500,y:.4,z:0}))
  facePoints[13] = {x:.5,y:.4,z:0}; facePoints[14] = {x:.5,y:.46,z:0}
  facePoints[61] = {x:.4,y:.43,z:0}; facePoints[291] = {x:.6,y:.43,z:0}
  context = vm.createContext({
    console: {warn(){}},
    document: { createElement: () => ({ kind: 'DOM', getContext: () => ({}) }) },
    OffscreenCanvas: class { constructor() { throw Error('Offscreen WebGL is unsupported') } },
    FilesetResolver: {forVisionTasks:async()=>({wasmLoaderPath:'/loader.js'})},
    loadModule: async()=>({default:function factory(){}}),
    HandLandmarker: {createFromOptions:async()=>{
      context.ModuleFactory = undefined
      return {detectForVideo:()=>({landmarks:[],worldLandmarks:[],handedness:[]}),close(){closed++}}
    }},
    FaceLandmarker: {createFromOptions:async(files,options)=>{
      assert.equal(options.canvas.kind,'DOM')
      assert.equal(files.wasmLoaderPath,''); assert.equal(typeof context.ModuleFactory,'function')
      assert.equal(options.numFaces,1); context.ModuleFactory=undefined; facesCreated++
      if(fail)throw Error('face model unavailable')
      return {detectForVideo:()=>{faceCalls++;return {faceLandmarks:[facePoints]}},close(){closed++}}
    }},
  })
  vm.runInContext(stripTypeScriptTypes(source)+'\nglobalThis.Tracker=MammaTracker',context)
  for(let i=0;i<2;i++){
    const tracker=new context.Tracker(); await tracker.init('/')
    tracker.detect({},1); assert.equal(facesCreated,i)
    tracker.detect({},10,true); await new Promise(resolve=>setImmediate(resolve))
    const packet=tracker.detect({},20,true)
    assert.equal(packet.face.length,12); assert.equal(packet.face[0],Math.fround(facePoints[2].x))
    assert.ok(Math.abs(packet.mouth - .16875) < 1e-8, 'mouth opening must account for camera aspect ratio')
    const previous=faceCalls
    tracker.detect({},80,true); assert.equal(faceCalls,previous)
    tracker.detect({},150,true); assert.equal(faceCalls,previous+1)
    tracker.close(); tracker.close()
  }
  assert.equal(closed,4)
  fail=true
  const tracker=new context.Tracker(); await tracker.init('/')
  tracker.detect({},10,true); await new Promise(resolve=>setImmediate(resolve))
  assert.equal(tracker.detect({},150,true).faceError,true)
  assert.equal(tracker.detect({},200).type,'hands'); tracker.close()
})

test('Hand Landmarker keeps all 21 XYZ image and metric landmarks for both hands across cached restarts', async () => {
  const source = (await readFile(new URL('../src/mamma-tracker.ts', import.meta.url), 'utf8'))
    .replace(/^import .*\n/gm, '').replaceAll('await import(/* @vite-ignore */ files.wasmLoaderPath)', 'await loadModule()').replace(/export /g, '')
  let allocations = 0, closed = 0, context
  const points = [pose(), pose().map(p => ({ x: -p.x, y: p.y, z: p.z + .02 }))]
  context = vm.createContext({
    FilesetResolver: { forVisionTasks: async (_path, module) => { assert.equal(module, true); return { wasmLoaderPath: '/loader.js' } } },
    document: { createElement: () => ({ kind: 'DOM', getContext: () => ({}) }) },
    OffscreenCanvas: class { constructor() { throw Error('Offscreen WebGL is unsupported') } },
    loadModule: async () => ({ default: function factory() {} }),
    HandLandmarker: { createFromOptions: async (files, options) => {
      assert.equal(options.canvas.kind,'DOM')
      assert.equal(files.wasmLoaderPath, '')
      assert.equal(options.numHands, 2); assert.equal(options.runningMode, 'VIDEO')
      assert.equal(typeof context.ModuleFactory, 'function')
      context.ModuleFactory = undefined; allocations++
      return {
        detectForVideo: () => ({ landmarks: points, worldLandmarks: points, handedness: [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]] }),
        close() { closed++ },
      }
    } },
  })
  vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.Tracker = MammaTracker', context)
  for (let session = 0; session < 2; session++) {
    const tracker = new context.Tracker(); await tracker.init('/')
    const result = tracker.detect({}, 1000)
    assert.equal(result.landmarks.length, 126); assert.equal(result.world.length, 126)
    for (let h = 0; h < 2; h++) for (let i = 0; i < 21; i++) {
      const offset = h * 63 + i * 3
      assert.equal(result.landmarks[offset], Math.fround(points[h][i].x))
      assert.equal(result.landmarks[offset + 1], Math.fround(points[h][i].y))
      assert.equal(result.landmarks[offset + 2], Math.fround(points[h][i].z))
      assert.equal(result.world[offset + 2], Math.fround(points[h][i].z))
    }
    tracker.close(); tracker.close()
    assert.throws(() => tracker.detect({}, 1100), /not ready/)
  }
  assert.equal(allocations, 2); assert.equal(closed, 2)
})
