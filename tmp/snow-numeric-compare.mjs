import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { SnowWorld } from '../src/snow-physics.ts'
const source = (await readFile('tmp/snow-baseline/snow-physics.ts', 'utf8')).replace(/^import .*\n/gm, '').replace(/export /g, '')
const context = vm.createContext({})
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.World = SnowWorld', context)
const reference = new context.World(), optimized = new SnowWorld()
for (const world of [reference, optimized]) {
  world.resize(960, 640)
  for (let i = 0; i < 1000; i++) world.particles.push({ x: 50 + i % 90 * 9, y: i % 12 * 15, vx: i % 7 - 3, vy: i % 11, radius: 1.6 + i % 4 * .5, phase: i * .32, age: 0, settled: false, opacity: .9 })
}
for (let frame = 0; frame < 240; frame++) {
  if (frame % 6 === 0) {
    const mask = new Float32Array(256 * 144)
    for (let y = 0; y < 144; y++) for (let x = 0; x < 256; x++) mask[y * 256 + x] = y > 60 + Math.sin(x * .04 + frame * .005) * 25 ? 1 : 0
    reference.collider.update(mask, 256, 144, 1, 1)
    optimized.collider.update(mask, 256, 144, 1, 1)
  }
  reference.step(1 / 60); optimized.step(1 / 60)
  assert.equal(JSON.stringify(optimized.particles), JSON.stringify(reference.particles), `changed physics on frame ${frame}`)
}
console.log('PASS: all particle values exactly identical over 240 frames / 1,000 particles / changing HumanSeg masks')
