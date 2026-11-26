import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BathWorld } from '../src/bath-world.ts'
import { BathReplication, applyBathPatch } from '../src/bath-sync.ts'
import { batchBathMeshes, disposeBathCharacter } from '../src/bath-rendering.ts'

test('replication suppresses idle traffic and preserves joins, movement, stop, activities and departures', () => {
  const world = new BathWorld(), replication = new BathReplication(), received = new Map()
  const a = world.join('a', '한별'), b = world.join('b', '친구')
  const initial = replication.next(world.snapshot()); applyBathPatch(received, initial)
  assert.equal(initial.joins.length, 2)
  assert.equal(replication.next(world.snapshot()), null)
  a.x += .5; a.walking = true; b.zone = 'shower'; b.slot = 2
  const update = replication.next(world.snapshot()); applyBathPatch(received, update)
  assert.equal(update.joins.length, 0); assert.equal(update.moves.length, 2)
  assert.equal(received.get('b').zone, 'shower'); assert.equal(received.get('b').slot, 2)
  assert.ok(Math.abs(received.get('a').x - a.x) <= .0005)
  a.walking = false; applyBathPatch(received, replication.next(world.snapshot()))
  assert.equal(received.get('a').walking, false)
  world.leave('a'); applyBathPatch(received, replication.next(world.snapshot()))
  assert.equal(received.has('a'), false)
  const newcomer = world.join('new', '새 손님'); applyBathPatch(received, replication.next(world.snapshot()))
  assert.deepEqual(received.get('new').avatar, newcomer.avatar)
})
test('32 moving players send substantially less data while retaining all transforms', () => {
  const world = new BathWorld(), replication = new BathReplication()
  for (let i = 0; i < 32; i++) world.join(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `손님${i}`)
  replication.next(world.snapshot())
  for (const member of world.members.values()) { member.player.x += .1; member.player.walking = true }
  const snapshot = world.snapshot(), patch = replication.next(snapshot)
  const originalBytes = Buffer.byteLength(JSON.stringify({ type: 'state', players: snapshot }))
  const optimizedBytes = Buffer.byteLength(JSON.stringify(patch))
  assert.equal(patch.moves.length, 32)
  assert.ok(optimizedBytes < originalBytes * .4)
  console.log(`32-player update: ${originalBytes} → ${optimizedBytes} bytes (${Math.round((1 - optimizedBytes / originalBytes) * 100)}% less)`)
})
test('batching preserves bounds and animated groups, skips transparency and shares materials safely', () => {
  const root = new THREE.Group(), skin = new THREE.MeshStandardMaterial(), glass = new THREE.MeshStandardMaterial({ transparent: true })
  const shared = new THREE.BoxGeometry(1, 1, 1), arm = new THREE.Group()
  root.add(arm)
  for (let i = 0; i < 10; i++) { const mesh = new THREE.Mesh(shared, skin); mesh.position.x = i; mesh.castShadow = true; root.add(mesh) }
  for (let i = 0; i < 2; i++) arm.add(new THREE.Mesh(shared, skin))
  const window = new THREE.Mesh(shared, glass); root.add(window)
  const before = new THREE.Box3().setFromObject(root)
  let materialDisposed = false, sharedDisposed = false, mergedDisposed = false
  skin.addEventListener('dispose', () => { materialDisposed = true })
  shared.addEventListener('dispose', () => { sharedDisposed = true })
  batchBathMeshes(root)
  assert.ok(new THREE.Box3().setFromObject(root).equals(before))
  assert.equal(root.children.length, 3)
  assert.equal(arm.parent, root); assert.equal(arm.children.length, 1)
  assert.equal(window.parent, root)
  const merged = root.children.find(child => child instanceof THREE.Mesh && child !== window)
  merged.geometry.addEventListener('dispose', () => { mergedDisposed = true })
  disposeBathCharacter(root)
  assert.equal(mergedDisposed, true); assert.equal(materialDisposed, false); assert.equal(sharedDisposed, false)
  shared.dispose(); skin.dispose(); glass.dispose()
})

test('removing a character frees its sprites without disposing a steam texture shared by other bathers', () => {
  const texture = new THREE.Texture(), root = new THREE.Group()
  const mat = new THREE.SpriteMaterial({ map: texture }), sprite = new THREE.Sprite(mat)
  sprite.userData.bathSharedTexture = true; root.add(sprite)
  let textureDisposed = false, materialDisposed = false
  texture.addEventListener('dispose', () => { textureDisposed = true })
  mat.addEventListener('dispose', () => { materialDisposed = true })
  disposeBathCharacter(root)
  assert.equal(textureDisposed, false); assert.equal(materialDisposed, true)
  texture.dispose()
})
