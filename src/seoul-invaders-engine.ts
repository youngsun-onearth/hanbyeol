import { arrivalTriggersWave } from '../supabase/functions/_shared/subway.ts'
import type { Arrival, ArrivalSnapshot } from '../supabase/functions/_shared/subway.ts'

export const worldWidth = 3000
export const waveGoal = 3
export const monstersPerWave = 8
export type Enemy = { id: number; x: number; y: number; hp: number; kind: number; hurt: number }
export type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; text?: string }
export type TrainState = { arrival: Arrival; phase: 'entering' | 'stopped' | 'leaving'; time: number; offset: number; spawned: boolean; departureObserved: boolean; lastSeen: number }
export class SubwayGame {
  player = { x: 520, y: 500, face: 1, hp: 100, attack: 0, cooldown: 0, invincible: 0, step: 0 }
  enemies: Enemy[] = []
  particles: Particle[] = []
  seen = new Set<string>()
  queue: Arrival[] = []
  train: TrainState | null = null
  score = 0
  kills = 0
  waves = 0
  seconds = 0
  running = false
  paused = false
  outcome: 'playing' | 'won' | 'lost' = 'playing'
  mode: 'practice' | 'live' = 'practice'
  nextPractice = 3
  camera = 0
  enemySerial = 0
  onEvent: (event: 'attack' | 'hit' | 'arrival' | 'win' | 'lose') => void = () => {}

  reset(mode: 'practice' | 'live') {
    const callback = this.onEvent
    Object.assign(this, new SubwayGame())
    this.onEvent = callback
    this.mode = mode
    this.running = true
  }
  ingest(snapshot: ArrivalSnapshot, now = Date.now()) {
    if (!this.running || this.mode !== 'live' || this.paused || this.outcome !== 'playing') return
    for (const arrival of snapshot.arrivals) {
      if (this.train?.arrival.id === arrival.id) {
        this.train.lastSeen = Math.max(this.train.lastSeen, arrival.receivedAt)
        if (arrival.code === '2') this.train.departureObserved = true
      }
      if (arrival.code === '2') {
        this.seen.add(arrival.id)
        this.queue = this.queue.filter(item => item.id !== arrival.id)
      }
      const entering = this.train && !this.train.spawned ? 1 : 0
      if (this.waves + this.queue.length + entering >= waveGoal || this.seen.has(arrival.id) || !arrivalTriggersWave(arrival, now)) continue
      this.seen.add(arrival.id)
      this.queue.push(arrival)
    }
  }
  attack() {
    const p = this.player
    if (!this.running || this.paused || this.outcome !== 'playing' || p.cooldown > 0) return
    p.attack = .22; p.cooldown = .32
    this.onEvent('attack')
    for (const enemy of this.enemies) {
      const dx = (enemy.x - p.x) * p.face
      if (dx < -18 || dx > 120 || Math.abs(enemy.y - p.y) > 48) continue
      enemy.hp--; enemy.hurt = .25
      enemy.x = Math.max(30, Math.min(worldWidth - 30, enemy.x + p.face * 24))
      if (enemy.hp <= 0) {
        this.kills++; this.score += 100
        this.particles.push({ x: enemy.x, y: enemy.y - 65, vx: 0, vy: -35, life: .9, color: '#e97636', text: '+100' })
        for (let i = 0; i < 6; i++) this.particles.push({ x: enemy.x, y: enemy.y - 24, vx: Math.cos(i) * 90, vy: Math.sin(i) * 90 - 35, life: .5, color: ['#ef9c6e', '#e3c764', '#9fba70'][i % 3] })
      }
    }
    this.enemies = this.enemies.filter(enemy => enemy.hp > 0)
  }
  spawn() {
    this.waves++
    for (let i = 0; i < monstersPerWave; i++) {
      const x = Math.max(60, Math.min(worldWidth - 60, this.player.x - 440 + i * 126))
      this.enemies.push({ id: ++this.enemySerial, x, y: 395 + (i % 3) * 18, hp: i % 3 === 2 ? 3 : 2, kind: i % 3, hurt: 0 })
    }
    this.onEvent('arrival')
  }
  tick(dt: number, keys: ReadonlySet<string>) {
    if (!this.running || this.paused || this.outcome !== 'playing') return
    dt = Math.min(.05, Math.max(0, dt))
    this.seconds += dt
    const p = this.player
    p.attack = Math.max(0, p.attack - dt); p.cooldown = Math.max(0, p.cooldown - dt); p.invincible = Math.max(0, p.invincible - dt)
    const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
    const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
    const norm = dx && dy ? Math.SQRT1_2 : 1
    p.x = Math.max(40, Math.min(worldWidth - 40, p.x + dx * 265 * norm * dt))
    p.y = Math.max(445, Math.min(565, p.y + dy * 180 * norm * dt))
    if (dx) p.face = dx
    if (dx || dy) p.step += dt * 12
    if (keys.has('Space')) this.attack()
    this.camera += (Math.max(0, Math.min(worldWidth - 1200, p.x - 600)) - this.camera) * Math.min(1, dt * 7)
    if (this.mode === 'practice' && this.waves < waveGoal && !this.train && this.seconds >= this.nextPractice) {
      this.queue.push({ id: 'practice-' + this.waves, train: '연습', direction: '내선', destination: '연습 열차', code: '0', eta: 0, receivedAt: Date.now(), message: '연습 열차 진입' })
      this.nextPractice = Infinity
    }
    if (!this.train && this.queue.length) {
      const arrival = this.queue.shift()!
      // Queued real events expire instead of replaying old trains later.
      if (this.mode === 'practice' || Date.now() - arrival.receivedAt < 90_000) this.train = { arrival, phase: 'entering', time: 0, offset: -3200, spawned: false, departureObserved: false, lastSeen: arrival.receivedAt }
    }
    const train = this.train
    if (train) {
      train.time += dt
      if (train.phase === 'entering') {
        train.offset = -3200 * Math.pow(1 - Math.min(1, train.time / 2.4), 3)
        if (train.time >= 2.4) {
          train.phase = 'stopped'; train.time = 0; train.offset = 0
          train.spawned = true; this.spawn()
        }
      } else if (train.phase === 'stopped' && (this.mode === 'practice' ? train.time > 6 : train.time > 1 && (train.departureObserved || Date.now() - train.lastSeen > 90_000))) {
        train.phase = 'leaving'; train.time = 0
      } else if (train.phase === 'leaving') {
        train.offset = Math.pow(train.time / 2.8, 2) * 3400
        if (train.time >= 2.8) { this.train = null; this.nextPractice = this.seconds + 9 }
      }
    }
    for (const enemy of this.enemies) {
      enemy.hurt = Math.max(0, enemy.hurt - dt)
      const ex = p.x - enemy.x, ey = p.y - enemy.y
      const length = Math.hypot(ex, ey) || 1
      if (length > 24 && !enemy.hurt) { enemy.x += ex / length * (49 + enemy.kind * 14) * dt; enemy.y += ey / length * 65 * dt }
      if (Math.abs(ex) < 31 && Math.abs(ey) < 27 && p.invincible === 0) {
        p.hp = Math.max(0, p.hp - 8); p.invincible = .85; this.onEvent('hit')
      }
    }
    for (const part of this.particles) { part.life -= dt; part.x += part.vx * dt; part.y += part.vy * dt; if (!part.text) part.vy += 180 * dt }
    this.particles = this.particles.filter(part => part.life > 0)
    if (p.hp <= 0) { this.outcome = 'lost'; this.onEvent('lose') }
    else if (this.kills >= waveGoal * monstersPerWave) { this.outcome = 'won'; this.onEvent('win') }
  }
}
