import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'
import { SnowWorld, HumanSnowCollider } from '../src/snow-physics.ts'
import { screenPoint, openPalm, mouthOpen } from '../src/snow-gestures.ts'
import { blurCameraPixels } from '../src/snow-blur.ts'

function floor() {
  const mask = new Float32Array(64 * 48)
  mask.fill(1, 64 * 24)
  return mask
}
const flake = (x = 320, y = 100) => ({ x, y, vx: 0, vy: 0, radius: 3, phase: 0, age: 0, settled: false, opacity: 1 })

test('HumanSeg supports snow against gravity, friction stops it, and removing support releases it', () => {
  const world = new SnowWorld(); world.resize(640, 480)
  world.collider.update(floor(), 64, 48, 1, 1)
  world.particles.push(flake())
  for (let i = 0; i < 360; i++) world.step(1 / 60)
  const p = world.particles[0]
  assert.ok(p.settled)
  assert.ok(p.y > 232 && p.y < 240)
  assert.equal(p.vx, 0); assert.equal(p.vy, 0)
  world.collider.valid = false
  const before = p.y
  for (let i = 0; i < 60; i++) world.step(1 / 60)
  assert.ok(p.y > before + 35)
  assert.equal(p.settled, false)
})

test('snow piles above other snow; steep contours slide under gravity; particle storage remains bounded', () => {
  const world = new SnowWorld(); world.resize(640, 480)
  world.collider.update(floor(), 64, 48, 1, 1)
  for (let x = 280; x < 360; x += 6) { const lower = flake(x, 236.99); lower.settled = true; world.particles.push(lower) }
  world.particles.push(flake(320, 210))
  for (let i = 0; i < 120; i++) world.step(1 / 60)
  assert.ok(world.particles.some(p => p.settled && p.y < 234))
  const slope = new Float32Array(256 * 192)
  for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) slope[y * 256 + x] = y > x * 1.2 ? 1 : 0
  world.particles.length = 0; world.collider.update(slope, 256, 192, 1, 1)
  const sliding = flake(350, 330); world.particles.push(sliding)
  for (let i = 0; i < 240; i++) world.step(1 / 60)
  assert.ok(Math.abs(sliding.x - 350) > 15)
  assert.equal(sliding.settled, false)
  world.emit(320, 10, 10000)
  assert.equal(world.particles.length, world.maxParticles)
})

test('mirrored cover mapping and HumanSeg distances survive unchanged confidence masks and resize', () => {
  const collider = new HumanSnowCollider(); collider.resize(640, 480)
  const mask = floor(); collider.update(mask, 64, 48, 1, 1)
  assert.ok(collider.distance(320, 100) > 100)
  assert.ok(collider.distance(320, 300) < -50)
  assert.ok(collider.normal(320, 240).y < -.99)
  const sample = collider.distance(320, 237)
  for (let i = 0; i < mask.length; i++) mask[i] = mask[i] ? .8 : .1
  collider.update(mask, 64, 48, 1, 1)
  assert.equal(collider.distance(320, 237), sample)
  const receiving = new HumanSnowCollider(); receiving.resize(640, 480)
  assert.equal(receiving.accept(collider.snapshot()), true)
  for (let y = 20; y < 460; y += 20) for (let x = 20; x < 620; x += 20) assert.equal(receiving.distance(x, y), collider.distance(x, y))
  assert.deepEqual(screenPoint(.25, .25, 640, 480, 1, 1), { x: 480, y: 120 })
  assert.deepEqual(screenPoint(.5, .5, 390, 844, .5, 1), { x: 195, y: 422 })
  collider.resize(390, 844); assert.equal(collider.valid, false)
  assert.equal(collider.accept(receiving.snapshot()), false)
  collider.update(new Float32Array(64 * 48), 64, 48, .5, 1)
  assert.equal(collider.valid, false)
})

test('open palms and mouth gestures distinguish closed states', () => {
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }))
  assert.equal(openPalm(points), false)
  for (const [tip, joint] of [[8, 6], [12, 10], [16, 14], [20, 18], [4, 3]]) {
    points[tip] = { x: 0, y: -100 }; points[joint] = { x: 0, y: -50 }
  }
  assert.equal(openPalm(points), true)
  const face = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }))
  face[6].x = -20; face[7].x = 20
  assert.equal(mouthOpen(face, 0), false)
  face[5].y = 15; assert.equal(mouthOpen(face, 0), true)
})

test('compatibility blur preserves constant RGBA pixels, including tiny canvases', () => {
  for (const [w, h] of [[1, 1], [2, 3], [32, 24]]) {
    const pixels = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < pixels.length; i += 4) pixels.set([47, 91, 142, 255], i)
    const original = pixels.slice()
    blurCameraPixels(pixels, w, h, new Uint8ClampedArray(pixels.length))
    assert.deepEqual(pixels, original)
  }
})

test('fog decay does not stall at 8-bit alpha and expired fog does not return on a new breath', async () => {
  const source = (await readFile(new URL('../src/snow-effects.ts', import.meta.url), 'utf8')).replace(/^import .*\n/gm, '').replace(/export /g, '')
  const rgba = text => Number(String(text).match(/,([.\d]+)\)$/)?.[1] || 0)
  const document = { createElement() {
    const ctx = { alpha: 0, globalCompositeOperation: 'source-over', filter: 'none',
      clearRect() { this.alpha = 0 },
      fillRect() {
        const a = typeof this.fillStyle === 'object' ? this.fillStyle.alpha : rgba(this.fillStyle)
        this.alpha = this.globalCompositeOperation === 'destination-out'
          ? Math.round(this.alpha * (1 - a)) : Math.round(255 * a + this.alpha * (1 - a))
      },
      createRadialGradient() { return { alpha: 0, addColorStop(position, value) { if (position === 0) this.alpha = rgba(value) } } },
      save() {}, restore() {}, translate() {}, scale() {},
    }
    return { width: 1, height: 1, getContext: () => ctx }
  } }
  const context = vm.createContext({ document })
  vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.Fog = SnowFog', context)
  const fog = new context.Fog(); fog.resize(640, 480)
  for (let i = 0; i < 120; i++) fog.step(1 / 60, { x: 300, y: 250 }, 55, [])
  const original = fog.maskContext.alpha
  assert.ok(original > 100)
  for (let i = 0; i < 420; i++) fog.step(1 / 60, undefined, 0, [])
  assert.ok(fog.maskContext.alpha * fog.fade < original * .4)
  for (let i = 0; i < 1000; i++) fog.step(1 / 60, undefined, 0, [])
  assert.equal(fog.visible, false)
  fog.step(1 / 60, { x: 300, y: 250 }, 55, [])
  assert.ok(fog.maskContext.alpha < original * .1)
})

async function trackerHarness(failFace = false) {
  let source = await readFile(new URL('../src/snow-tracker.ts', import.meta.url), 'utf8')
  source = source.replace(/^import .*\n/gm, '').replace('await import(/* @vite-ignore */ files.wasmLoaderPath)', 'await loadModule(files.wasmLoaderPath)')
  source = source.replace(/export /g, '') + '\nglobalThis.Tracker = SnowTracker'
  let context, factories = 0, closed = 0, handCalls = 0, faceCalls = 0, masks = 0
  const maskBytes = new Float32Array([.1, .9])
  const make = type => ({ createFromOptions: async runtime => {
    assert.equal(runtime.wasmLoaderPath, '', 'the preimported ESM loader must not be injected as a classic script')
    assert.equal(typeof context.ModuleFactory, 'function', `${type} must restore the cached ModuleFactory`)
    context.ModuleFactory = undefined; factories++
    if (type === 'face' && failFace) throw Error('face initialization failed')
    return { close() { closed++ },
      detectForVideo() {
        if (type === 'hand') { handCalls++; return { landmarks: [], handedness: [] } }
        faceCalls++; return { faceLandmarks: [], faceBlendshapes: [] }
      },
      segmentForVideo(_frame, _time, callback) {
        masks++; maskBytes.set([.1, .9])
        callback({ confidenceMasks: [{ width: 2, height: 1, getAsFloat32Array: () => maskBytes }] })
        maskBytes.fill(0) // callback-owned memory is released/reused immediately
      },
    }
  } })
  context = vm.createContext({ setTimeout, FilesetResolver: { forVisionTasks: async (_path, module) => {
    assert.equal(module, true); return { wasmLoaderPath: '/cached-loader.js' }
  } }, loadModule: async () => ({ default: function factory() {} }),
  HandLandmarker: make('hand'), FaceLandmarker: make('face'), ImageSegmenter: make('human') })
  vm.runInContext(stripTypeScriptTypes(source), context)
  return { create: () => new context.Tracker(), get counts() { return { factories, closed, handCalls, faceCalls, masks } } }
}

test('all three cached ESM factories initialize on start/restart; cadence and mask ownership are preserved', async () => {
  const harness = await trackerHarness()
  const tracker = harness.create()
  await tracker.init('/', () => {})
  const first = await tracker.detect({}, 1000)
  assert.deepEqual(Array.from(first.mask), Array.from(new Float32Array([.1, .9])))
  await tracker.detect({}, 1050)
  await tracker.detect({}, 1100)
  assert.deepEqual(harness.counts, { factories: 3, closed: 0, handCalls: 3, faceCalls: 2, masks: 2 })
  tracker.close()
  const second = harness.create(); await second.init('/', () => {}); second.close()
  assert.equal(harness.counts.factories, 6); assert.equal(harness.counts.closed, 6)
})

test('failed initialization closes already allocated tasks; cancelled compatibility inference does not continue', async () => {
  const failing = await trackerHarness(true)
  await assert.rejects(failing.create().init('/', () => {}), /face initialization failed/)
  assert.equal(failing.counts.closed, 1)
  const harness = await trackerHarness(), tracker = harness.create()
  await tracker.init('/', () => {})
  const pending = tracker.detect({}, 1000, true)
  tracker.close()
  await assert.rejects(pending, /closed/)
  assert.equal(harness.counts.faceCalls, 0)
})
