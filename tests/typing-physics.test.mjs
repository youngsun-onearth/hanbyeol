import test from 'node:test'
import assert from 'node:assert/strict'
import { timeToHeight, circleHitsLetter, dodgeTarget, escapeTarget } from '../src/typing-physics.ts'
const letter = { x: 200, y: 100, vx: 0, vy: 100, angle: 0, spin: 1, halfWidth: 10, halfHeight: 30, text: 'I', color: '#fff' }
test('fall prediction solves the gravity trajectory', () => {
  const t = timeToHeight(100, 100, 790, 500)
  assert.ok(Math.abs(100 + 100 * t + .5 * 790 * t * t - 500) < .0001)
  assert.equal(timeToHeight(510, 100, 790, 500), 0)
})
test('collision follows letter rotation and does not use a large unrotated box', () => {
  assert.equal(circleHitsLetter(225, 100, 3, letter), false)
  assert.equal(circleHitsLetter(225, 100, 3, { ...letter, angle: Math.PI / 2 }), true)
  assert.equal(circleHitsLetter(200, 100, 3, letter), true)
  assert.equal(circleHitsLetter(200, 140, 3, letter), false)
})
test('person heads away from an incoming letter and remains inside the screen', () => {
  const target = dodgeTarget(200, 400, 600, [{ ...letter, y: 400 }], 790, 235)
  assert.ok(Math.abs(target - 200) > 25)
  assert.ok(target >= 24 && target <= 376)
  assert.equal(dodgeTarget(200, 400, 600, [], 790, 235), 200)
})
test('a completed word triggers an escape beyond its full rotating width', () => {
  const threat = { ...letter, halfWidth: 75, halfHeight: 20 }
  const target = escapeTarget(200, 400, threat)
  assert.ok(Math.abs(target - threat.x) > Math.hypot(threat.halfWidth, threat.halfHeight) + 20)
})
test('escape heads inward at either edge rather than stopping underneath the word', () => {
  assert.ok(escapeTarget(30, 400, { ...letter, x: 60, halfWidth: 55 }) > 140)
  assert.ok(escapeTarget(370, 400, { ...letter, x: 340, halfWidth: 55 }) < 260)
})
