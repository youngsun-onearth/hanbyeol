import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'
import * as THREE from 'three'
import { WaterSurface } from '../src/water-surface.ts'

// Independent reference: the integration, brush and RGBA encoding before
// optimization. Compare the complete field, not just selected sample points.
function reference(aspect) {
  const w = 256, h = 192
  let current = new Float32Array(w * h), previous = new Float32Array(w * h), next = new Float32Array(w * h)
  return {
    disturb(x, y, amount) {
      const cx = x * (w - 1), cy = y * (h - 1), rx = 3.4, ry = rx * aspect * h / w
      for (let j = Math.max(1, Math.floor(cy - ry)); j <= Math.min(h - 2, cy + ry); j++) {
        for (let i = Math.max(1, Math.floor(cx - rx)); i <= Math.min(w - 2, cx + rx); i++) {
          const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2
          if (d < 1) current[j * w + i] += (1 - d) ** 2 * amount
        }
      }
    },
    step() {
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        next[i] = (2 * current[i] - previous[i] + .44 * (current[i - 1] + current[i + 1] + current[i - w] + current[i + w] - 4 * current[i])) * .987
      }
      const swap = previous; previous = current; current = next; next = swap
      return current
    },
  }
}

test('ten moving fingertips, interference and release preserve every simulation value and shader byte', () => {
  for (const [screenW, screenH] of [[1920, 1080], [390, 844], [1024, 1024]]) {
    const surface = new WaterSurface(), original = reference(screenW / screenH)
    surface.resize(screenW, screenH)
    for (let frame = 0; frame < 160; frame++) {
      if (frame < 65) for (let finger = 0; finger < 10; finger++) {
        const x = (finger / 10 + frame * .005) % 1
        const y = .5 + Math.sin(frame * .1 + finger) * .48
        const amount = frame === 0 ? .32 : .009 + finger * .01
        surface.disturb(x, y, amount); original.disturb(x, y, amount)
      }
      surface.step()
      const expected = original.step()
      assert.deepEqual(surface.current, expected)
      const prior = surface.pixels.slice()
      const changed = surface.encode()
      let expectedChanged = false
      for (let i = 0; i < expected.length; i++) {
        const byte = Math.round(THREE.MathUtils.clamp(.5 + expected[i] * .35, 0, 1) * 255)
        assert.equal(surface.pixels[i], byte)
        expectedChanged ||= prior[i] !== byte
      }
      assert.equal(changed, expectedChanged)
    }
    assert.equal(surface.pixels.byteLength, 256 * 192)
  }
})

test('flat water requires no integration/upload and texture sampling preserves red-channel values', () => {
  const surface = new WaterSurface(), buffer = surface.current
  for (let i = 0; i < 120; i++) { surface.step(); assert.equal(surface.encode(), false) }
  assert.equal(surface.current, buffer)
  assert.ok(surface.pixels.every(value => value === 128))
  // R8 and RGBA8 use the same normalized red channel and linear filtering.
  const texture = new THREE.DataTexture(surface.pixels, 256, 192, THREE.RedFormat)
  assert.equal(texture.type, THREE.UnsignedByteType)
})

async function harness() {
  let source = await readFile(new URL('../src/watertouch.ts', import.meta.url), 'utf8')
  source = source.replace(/^import .*\n/gm, '').replaceAll('import.meta.env.BASE_URL', "'/'").replaceAll('import.meta.url', "'file:///water.ts'")
  const callbacks = new Map(), events = {}, elements = new Map()
  let id = 0, draws = 0, gridUploads = 0, now = 1000, captured = 0, presented = 0
  const element = () => ({ textContent: '', innerHTML: '', clientWidth: 1920, clientHeight: 1080, prepend() {} })
  const document = {
    hidden: false, body: {},
    querySelector(selector) { if (!elements.has(selector)) elements.set(selector, element()); return elements.get(selector) },
    createElement() { return { currentTime: 0, readyState: 2, getVideoPlaybackQuality: () => ({ totalVideoFrames: presented }) } },
    addEventListener(name, callback) { events[name] = callback },
  }
  const context = vm.createContext({
    THREE: { ...THREE, WebGLRenderer: class {
      domElement = {}; setPixelRatio() {} setSize() {} dispose() {}
      render(scene) { draws++; const field = scene.children[0].material.uniforms.water.value; if (field.version !== gridUploads) gridUploads = field.version }
    } }, WaterSurface, document, window: { addEventListener(name, cb) { events[name] = cb } },
    devicePixelRatio: 1, performance: { now: () => now },
    requestAnimationFrame(cb) { callbacks.set(++id, cb); return id }, cancelAnimationFrame(key) { callbacks.delete(key) },
    createImageBitmap: async () => { captured++; return { close() {} } },
    setTimeout, clearTimeout,
  })
  vm.runInContext(stripTypeScriptTypes(source), context)
  const run = code => vm.runInContext(code, context)
  const tick = time => { now = time; const frame = [...callbacks.values()]; callbacks.clear(); frame.forEach(cb => cb(time)) }
  return { context, document, events, tick, run, callbacks, get draws() { return draws }, get captured() { return captured }, present() { presented++ } }
}

test('idle has no ongoing frames; high-refresh displays only redraw new video or changed water; hidden tabs pause', async () => {
  const h = await harness()
  h.tick(1017)
  assert.equal(h.draws, 1)
  assert.equal(h.callbacks.size, 0)
  h.run('active = true; ready = false; schedule()')
  for (let i = 1; i <= 120; i++) h.tick(1017 + i * 1000 / 120)
  assert.equal(h.draws, 2) // First live frame; identical frames never redrawn.
  h.present(); h.tick(2030)
  assert.equal(h.draws, 3)
  h.document.hidden = true; h.events.visibilitychange()
  assert.equal(h.callbacks.size, 0)
  h.document.hidden = false; h.events.visibilitychange(); h.tick(2100)
  assert.equal(h.draws, 4)
  h.run('stop()'); h.tick(2117)
  assert.equal(h.callbacks.size, 0)
})

test('transferred double-precision coordinates retain all ten fingertip identities and smoothing', async () => {
  const h = await harness()
  const coords = new Float64Array(20)
  for (let i = 0; i < 20; i++) coords[i] = .25 + i * .01
  h.context.coords = coords
  h.run("uniforms.crop.value.set(1,1); receiveHands({coordinates:coords,labels:['Left','Right']})")
  assert.equal(h.run('tips.size'), 10)
  assert.equal(h.run("tips.get('Left-4').x"), 1 - coords[0])
  assert.equal(h.run("tips.get('Right-20').y"), 1 - coords[19])
  h.run('step()')
  coords[0] += .1
  h.run("receiveHands({coordinates:coords,labels:['Left','Right']})")
  assert.equal(h.run("tips.get('Left-4').x"), .75 * .25 + (1 - coords[0]) * .75)
  h.run('receiveHands({coordinates:new Float64Array(0),labels:[]}); step()')
  assert.equal(h.run('tips.size + positions.size'), 0)
})

test('tracking worker transfers only exact fingertip XY values and releases image frames on success and failure', async () => {
  const source = (await readFile(new URL('../src/water-tracking.worker.ts', import.meta.url), 'utf8')).replace(/^import .*\n/gm, '')
  const posts = [], landmarks = Array.from({ length: 2 }, (_, h) => Array.from({ length: 21 }, (_, i) => ({ x: Math.sin(i + h), y: Math.cos(i + h), z: .1 })))
  let options, resolverPath, moduleLoader, closed = 0, shouldFail = false
  const self = { postMessage(data, transfer) { posts.push({ data, transfer }) } }
  const context = vm.createContext({ self, FilesetResolver: { forVisionTasks: async (path, isModule) => {
    resolverPath = path; moduleLoader = isModule
    return {}
  } }, HandLandmarker: {
    createFromOptions: async (_, config) => {
      options = config
      return { detectForVideo() {
        if (shouldFail) throw Error('inference failure')
        return { landmarks, handedness: [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]] }
      } }
    },
  } })
  vm.runInContext(stripTypeScriptTypes(source), context)
  await self.onmessage({ data: { type: 'init', base: '/' } })
  assert.equal(resolverPath, '/mediapipe')
  assert.equal(moduleLoader, true, 'module workers must use the ESM WASM loader to register ModuleFactory')
  assert.equal(options.numHands, 2)
  assert.equal(options.baseOptions.delegate, 'CPU')
  await self.onmessage({ data: { type: 'frame', frame: { close() { closed++ } }, time: 1000 } })
  const { data, transfer } = posts.at(-1)
  assert.equal(data.coordinates.byteLength, 160)
  assert.equal(transfer.transfer[0], data.coordinates.buffer)
  for (let hand = 0; hand < 2; hand++) for (let finger = 0; finger < 5; finger++) {
    const point = landmarks[hand][[4, 8, 12, 16, 20][finger]]
    assert.equal(data.coordinates[hand * 10 + finger * 2], point.x)
    assert.equal(data.coordinates[hand * 10 + finger * 2 + 1], point.y)
  }
  shouldFail = true
  await self.onmessage({ data: { type: 'frame', frame: { close() { closed++ } }, time: 1040 } })
  assert.equal(closed, 2)
  assert.equal(posts.at(-1).data.type, 'error')
})
