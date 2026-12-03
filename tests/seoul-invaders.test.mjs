import test from 'node:test'
import assert from 'node:assert/strict'
import { stations, normalizeArrivals, arrivalTriggersWave, seoulTimestamp } from '../supabase/functions/_shared/subway.ts'
import { createArrivalHandler } from '../supabase/functions/seoul-arrivals/handler.ts'
import { SubwayGame, waveGoal, monstersPerWave } from '../src/seoul-invaders-engine.ts'

const now = Date.parse('2026-12-03T03:00:30Z')
const row = { subwayId: '1002', statnNm: '시청', btrainNo: '2017', updnLine: '내선', recptnDt: '2026-12-03 12:00:00', barvlDt: '100', arvlCd: '99', bstatnNm: '성수', arvlMsg2: '전역 출발' }
const payload = rows => ({ errorMessage: { code: 'INFO-000' }, realtimeArrivalList: rows })
const origin = 'https://youngsun-onearth.github.io'
const request = (station = 'cityhall', site = origin, method = 'GET') => new Request('https://project.supabase.co/functions/v1/seoul-arrivals?station=' + station, { method, headers: { Origin: site } })
const arrival = (id = 'one', code = '0') => ({ id, code, train: '2017', direction: '내선', destination: '성수', eta: null, receivedAt: Date.now(), message: '' })

test('Seoul local reception time corrects ETA; wrong lines, stations and stale records are removed', () => {
  assert.equal(seoulTimestamp(row.recptnDt), now - 30000)
  const result = normalizeArrivals(payload([row, { ...row, subwayId: '1001' }, { ...row, statnNm: '강남' }, { ...row, recptnDt: '2026-12-03 11:00:00' }, { ...row, recptnDt: '2026-12-03 13:00:00' }]), stations[0], now)
  assert.equal(result.arrivals.length, 1)
  assert.equal(result.arrivals[0].eta, 70)
})
test('unknown ETA never becomes a fictional arrival, and latest duplicates win', () => {
  const result = normalizeArrivals(payload([{ ...row, barvlDt: '0' }, { ...row, barvlDt: '', recptnDt: '2026-12-03 12:00:20', arvlCd: '1' }]), stations[0], now)
  assert.equal(result.arrivals.length, 1)
  assert.equal(result.arrivals[0].eta, null)
  assert.equal(result.arrivals[0].code, '1')
  assert.equal(arrivalTriggersWave({ ...arrival(), code: '99', eta: 0 }), false)
  assert.equal(arrivalTriggersWave({ ...arrival(), receivedAt: Date.now() - 100000 }), false)
})
test('API errors are not misrepresented as empty successful data', () => {
  assert.throws(() => normalizeArrivals({ code: 'ERROR-300', message: 'secret-url' }, stations[0], now), /UPSTREAM_REJECTED/)
  assert.throws(() => normalizeArrivals({}, stations[0], now), /UPSTREAM_FORMAT/)
  assert.deepEqual(normalizeArrivals({ code: 'INFO-200' }, stations[0], now).arrivals, [])
})
test('proxy enforces origins, methods, configured key and station allowlist before fetching', async () => {
  let calls = 0
  const handler = createArrivalHandler({ key: 'not-a-real-key', origins: [origin], fetcher: async () => { calls++; throw Error('unexpected') } })
  assert.equal((await handler(request('cityhall', 'https://other.example'))).status, 403)
  assert.equal((await handler(request('cityhall', origin, 'OPTIONS'))).status, 204)
  assert.equal((await handler(request('cityhall', origin, 'POST'))).status, 405)
  assert.equal((await handler(request('https://other.example'))).status, 400)
  assert.equal(calls, 0)
  const missing = createArrivalHandler({ key: '', origins: [origin] })
  assert.equal((await missing(request())).status, 503)
})
test('proxy caches and coalesces requests without returning the upstream key', async () => {
  let calls = 0
  const handler = createArrivalHandler({ key: 'private-key-value', origins: [origin], now: () => now, fetcher: async url => {
    calls++
    assert.equal(new URL(url).hostname, 'swopenapi.seoul.go.kr')
    await new Promise(resolve => setTimeout(resolve, 5))
    return Response.json(payload([row]))
  } })
  const results = await Promise.all([handler(request()), handler(request())])
  await handler(request())
  assert.equal(calls, 1)
  for (const response of results) {
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
    assert.equal(response.status, 200)
    assert.equal((await response.text()).includes('private-key-value'), false)
  }
  const broken = createArrivalHandler({ key: 'private-key-value', origins: [origin], fetcher: async () => { throw Error('private-key-value') } })
  const response = await broken(request())
  assert.equal(response.status, 502)
  assert.equal((await response.text()).includes('private-key-value'), false)
})
test('repeated live updates spawn one wave, with a strict three-train limit including the train entering', () => {
  const game = new SubwayGame(); game.reset('live')
  const snapshot = { fetchedAt: Date.now(), arrivals: [arrival()] }
  game.ingest(snapshot); game.ingest(snapshot); game.tick(.05, new Set())
  game.ingest({ ...snapshot, arrivals: [arrival('two'), arrival('three'), arrival('four')] })
  assert.equal(game.queue.length, 2)
  for (let i = 0; i < 50; i++) game.tick(.05, new Set())
  assert.equal(game.waves, 1)
  assert.equal(game.enemies.length, monstersPerWave)
  game.ingest(snapshot)
  assert.equal(game.queue.length, 2)
})
test('departure cancels queued trains, and pause freezes gameplay', () => {
  const game = new SubwayGame(); game.reset('live')
  game.ingest({ fetchedAt: Date.now(), arrivals: [arrival()] })
  game.ingest({ fetchedAt: Date.now(), arrivals: [arrival('one', '2')] })
  assert.equal(game.queue.length, 0)
  game.paused = true
  game.tick(.05, new Set(['ArrowRight', 'Space']))
  assert.equal(game.seconds, 0); assert.equal(game.player.x, 520)
})
test('attack respects facing, lane and cooldown; damage has invulnerability and no double scoring', () => {
  const game = new SubwayGame(); game.reset('practice')
  game.enemies = [{ id: 1, x: 580, y: 500, hp: 1, kind: 0, hurt: 0 }, { id: 2, x: 450, y: 500, hp: 2, kind: 0, hurt: 0 }, { id: 3, x: 580, y: 400, hp: 2, kind: 0, hurt: 0 }]
  game.attack(); game.attack()
  assert.equal(game.score, 100); assert.equal(game.kills, 1)
  assert.deepEqual(game.enemies.map(e => e.hp), [2, 2])
  game.enemies = [{ id: 4, x: game.player.x, y: game.player.y, hp: 2, kind: 0, hurt: 0 }]
  game.tick(.05, new Set()); game.tick(.05, new Set())
  assert.equal(game.player.hp, 92)
})
test('practice can be completed through all waves and reset without live data', () => {
  const game = new SubwayGame(); game.reset('practice')
  game.player.invincible = 10000
  for (let i = 0; i < 6000 && game.outcome === 'playing'; i++) {
    const enemy = game.enemies[0]
    if (enemy) { game.player.x = enemy.x - 45; game.player.y = Math.max(445, enemy.y); game.player.face = 1 }
    game.tick(.05, new Set(['Space']))
  }
  assert.equal(game.outcome, 'won')
  assert.equal(game.waves, waveGoal)
  assert.equal(game.kills, 24); assert.equal(game.score, 2400)
  game.reset('live')
  assert.equal(game.kills, 0); assert.equal(game.seen.size, 0); assert.equal(game.train, null)
})
