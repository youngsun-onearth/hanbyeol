import test from 'node:test'
import assert from 'node:assert/strict'
import { BathWorld, BATH_ZONES, cleanNickname, randomAvatar } from '../src/bath-world.ts'

test('nicknames are safe and each entry receives a server-generated avatar', () => {
  assert.equal(cleanNickname('  한별<>\n  '), '한별')
  const world = new BathWorld()
  assert.equal(world.join('empty', '   '), null)
  const a = world.join('a', '한별'), b = world.join('b', '친구')
  assert.ok(a.avatar.towel.startsWith('#'))
  assert.notEqual(a.avatar, b.avatar)
  assert.notDeepEqual(randomAvatar(() => .01), randomAvatar(() => .9))
  assert.equal(world.snapshot().length, 2)
})
test('movement is normalized, bounded, and stale input stops', () => {
  const world = new BathWorld(), p = world.join('a', '걷기')
  p.x = 0; p.z = 4
  world.input('a', 1, 1, 1000); world.step(.1, 1001)
  assert.ok(Math.abs(Math.hypot(p.x, p.z - 4) - .31) < 1e-8)
  const previous = p.x
  world.step(.1, 1700); assert.equal(p.x, previous); assert.equal(p.walking, false)
  world.input('a', Infinity, 0, 1800); world.step(.1, 1900)
  assert.ok(Number.isFinite(p.x))
  p.x = 8; p.z = 0; world.input('a', 1, 0, 2000); world.step(.1, 2001); assert.equal(p.x, 8)
})
test('all facilities enforce entrances, capacity and exit; activities lock movement', () => {
  for (const [key, zone] of Object.entries(BATH_ZONES)) {
    const world = new BathWorld(), p = world.join('a', '목욕')
    p.x = 8; p.z = 6
    assert.ok(world.enter('a', key))
    Object.assign(p, zone.entrance)
    assert.equal(world.enter('a', key), null)
    assert.equal(p.zone, key)
    const before = { x: p.x, z: p.z }
    world.input('a', 1, 1); world.step(.1)
    if (key === 'outdoor') assert.ok(p.x > before.x)
    else { assert.equal(p.x, before.x); assert.equal(p.z, before.z) }
    for (let i = 1; i < zone.capacity; i++) {
      const other = world.join(`p${i}`, `손님${i}`); Object.assign(other, zone.entrance)
      assert.equal(world.enter(other.id, key), null)
    }
    const extra = world.join('extra', '대기'); Object.assign(extra, zone.entrance)
    assert.match(world.enter('extra', key), /자리/)
    world.exit('a'); assert.equal(p.zone, null); assert.equal(p.x, zone.entrance.x)
    assert.equal(world.enter('extra', key), null)
    world.leave('a'); assert.equal(world.members.has('a'), false)
  }
})

test('outdoor swimmers move with normalized input, stay inside the water, and stop on stale input', () => {
  const world = new BathWorld(), p = world.join('swim', '수영')
  Object.assign(p, BATH_ZONES.outdoor.entrance); world.enter('swim', 'outdoor')
  const start = { x: p.x, z: p.z }
  world.input('swim', 1, 1, 1000); world.step(.1, 1000)
  assert.ok(Math.abs(Math.hypot(p.x - start.x, p.z - start.z) - .2) < 1e-8)
  assert.equal(p.walking, true); assert.equal(p.zone, 'outdoor')
  for (let i = 0; i < 100; i++) { world.input('swim', 1, 1, 2000 + i * 100); world.step(.1, 2000 + i * 100) }
  assert.ok(p.x <= -2.6 && p.z <= -2.05)
  const last = { x: p.x, z: p.z }
  world.step(.1, 20000); assert.equal(p.x, last.x); assert.equal(p.z, last.z); assert.equal(p.walking, false)
})

test('sauna heat grows over time and cooling resets heat while a timed bucket animation runs', () => {
  const world = new BathWorld(), p = world.join('hot', '사우나')
  Object.assign(p, BATH_ZONES.sauna.entrance); world.enter('hot', 'sauna')
  for (let i = 0; i < 110; i++) world.step(.1)
  assert.ok(p.heat > .49 && p.heat < .51)
  world.cool('hot'); assert.equal(p.heat, 0); assert.equal(p.cooling, 2.6)
  world.step(.1); assert.equal(p.heat, 0)
  const remaining = p.cooling; world.cool('hot'); assert.equal(p.cooling, remaining)
  for (let i = 0; i < 30; i++) world.step(.1)
  assert.equal(p.cooling, 0); assert.ok(p.heat > 0)
  world.exit('hot'); world.cool('hot'); assert.equal(p.cooling, 0); assert.equal(p.heat, 0)
})

test('showers activate only from the front walkway and choose the nearest free booth', () => {
  const world = new BathWorld(), p = world.join('front', '샤워')
  p.x = 4.75; p.z = 1.2
  assert.ok(world.enter('front', 'shower')); assert.equal(p.zone, null)
  p.x = 6.2; p.z = 5.3
  assert.equal(world.enter('front', 'shower'), null); assert.equal(p.slot, 2)
  world.exit('front'); assert.ok(Math.abs(p.x - 6.2) < 1e-8); assert.equal(p.z, 5.3)
})
test('pool and sauna cannot be entered by walking through their walls', () => {
  const world = new BathWorld(), p = world.join('a', '벽')
  p.x = -4.6; p.z = -1.2
  world.input('a', 0, -1, 1000); world.step(.1, 1001)
  assert.equal(p.z, -1.2)
  assert.ok(world.enter('a', '__proto__'))
})

test('holding the shower action grows capped foam, stale or released input stops growth, and exit clears it', () => {
  const world = new BathWorld(), p = world.join('a', '거품')
  Object.assign(p, BATH_ZONES.shower.entrance); world.enter('a', 'shower')
  assert.equal(p.foam, .12)
  world.action('a', true, 1000); world.step(.1, 1100)
  assert.ok(p.foam > .12)
  const first = p.foam
  world.action('a', false, 1150); world.step(.1, 1200); assert.equal(p.foam, first)
  world.action('a', true, 1250); world.step(.1, 2000); assert.equal(p.foam, first)
  for (let i = 0; i < 100; i++) { world.action('a', true, 3000 + i * 100); world.step(.1, 3000 + i * 100) }
  assert.equal(p.foam, 1)
  world.exit('a'); assert.equal(p.foam, 0)
  world.action('a', true, 15000); world.step(.1, 15000); assert.equal(p.foam, 0)
})

test('scrubbing flips once per press, supports flipping back, and resets on reentry', () => {
  const world = new BathWorld(), p = world.join('a', '뒤집기')
  Object.assign(p, BATH_ZONES.scrub.entrance); world.enter('a', 'scrub')
  assert.equal(p.flipped, false)
  world.action('a', true, 1000); assert.equal(p.flipped, true)
  world.action('a', true, 1200); assert.equal(p.flipped, true)
  world.action('a', false, 1250); world.action('a', true, 1300); assert.equal(p.flipped, false)
  world.action('a', false, 1350); world.action('a', true, 1400); world.exit('a')
  assert.equal(p.flipped, false)
  world.enter('a', 'scrub'); assert.equal(p.flipped, false)
})

test('the central fountain blocks walking and places bathers around its pedestal', () => {
  const world = new BathWorld(), p = world.join('a', '분수')
  p.x = 0; p.z = 2.4
  world.input('a', 0, -1, 1000); world.step(.1, 1001); assert.equal(p.z, 2.4)
  assert.equal(world.enter('a', 'fountain'), null)
  assert.ok(Math.abs(Math.hypot(p.x, p.z - BATH_ZONES.fountain.seat.z) - 1.15) < 1e-8)
})

test('avatar selections are validated and snapshots keep independent appearance data', () => {
  const world = new BathWorld()
  const choice = { skin: '#9d674b', towel: '#a69ee6', hair: '#211d27', hairstyle: 'curly', pattern: 3 }
  const player = world.join('custom', 'custom', choice)
  for (const [key, value] of Object.entries(choice)) assert.equal(player.avatar[key], value)
  choice.pattern = 0
  assert.equal(player.avatar.pattern, 3)
  world.snapshot()[0].avatar.skin = 'changed'
  assert.equal(player.avatar.skin, '#9d674b')
  for (const invalid of [null, [], 'bad', { skin: 'invalid', towel: {}, hair: 42, hairstyle: 'invalid', pattern: 999 }]) {
    const avatar = world.join(String(world.members.size), 'guest', invalid).avatar
    assert.match(avatar.skin, /^#[0-9a-f]{6}$/)
    assert.match(avatar.towel, /^#[0-9a-f]{6}$/)
    assert.equal(avatar.hairstyle, 'towel')
    assert.ok([0, 1, 2].includes(avatar.pattern))
  }
})
