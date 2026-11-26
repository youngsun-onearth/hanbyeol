export type ClawPhase = 'idle' | 'descending' | 'closing' | 'lifting' | 'carrying' | 'opening' | 'releasing' | 'returning'
export type ToyMode = 'bed' | 'held' | 'falling' | 'chute' | 'won'
export type ToyState = { id: number; x: number; y: number; z: number; radius: number; halfHeight?: number; mode: ToyMode; vy: number; vx: number; vz: number; tilt: number }
export const CLAW_HOME_Y = 5.05
export const CHUTE = { x: -1.34, z: 1.02 }
const limits = { x: 1.63, z: 1.04 }
const durations: Record<Exclude<ClawPhase, 'idle'>, number> = { descending: 1.9, closing: .75, lifting: 2.1, carrying: 1.9, opening: .85, releasing: 1.35, returning: 1.35 }
const clamp = (value: number, max: number) => Math.max(-max, Math.min(max, value))
const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export class ClawMachine {
  phase: ClawPhase = 'idle'
  x = 0
  y = CLAW_HOME_Y
  z = 0
  closed = 0
  held: ToyState | null = null
  unstable = false
  won = 0
  toys: ToyState[]
  random: () => number
  private elapsed = 0
  private descentY = 2.28
  private from = { x: 0, y: CLAW_HOME_Y, z: 0 }
  private slipAt = .5
  constructor(toys: ToyState[], random = Math.random) {
    this.toys = toys.map(toy => ({ ...toy }))
    this.random = random
  }
  get locked() { return this.phase !== 'idle' }
  move(dx: number, dz: number, dt: number) {
    if (this.locked) return
    const length = Math.hypot(dx, dz) || 1
    this.x = clamp(this.x + dx / length * 1.15 * dt, limits.x)
    this.z = clamp(this.z + dz / length * 1.15 * dt, limits.z)
  }
  start() {
    if (this.locked) return false
    const target = this.nearestToy()
    this.descentY = target ? target.y + .72 : 2.28
    this.unstable = false; this.held = null; this.closed = 0
    this.transition('descending')
    return true
  }
  private nearestToy() {
    return this.toys.filter(toy => toy.mode === 'bed' && Math.hypot(toy.x - this.x, toy.z - this.z) < toy.radius + .16)
      .sort((a, b) => b.y - a.y || Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0]
  }
  private transition(phase: ClawPhase) {
    this.phase = phase; this.elapsed = 0; this.from = { x: this.x, y: this.y, z: this.z }
  }
  private grip() {
    const toy = this.nearestToy()
    if (!toy) return
    const alignment = Math.max(0, 1 - Math.hypot(toy.x - this.x, toy.z - this.z) / (toy.radius + .16))
    if (this.random() > .43 + alignment * .54) return
    this.held = toy; toy.mode = 'held'
    this.unstable = this.random() > .35 + alignment * .5
    this.slipAt = .26 + this.random() * .48
  }
  private release(slip: boolean) {
    if (!this.held) return
    const toy = this.held
    toy.mode = slip ? 'falling' : 'chute'; toy.vy = 0
    toy.vx = slip ? (this.random() - .5) * .6 : 0
    toy.vz = slip ? (this.random() - .5) * .6 : 0
    this.held = null
  }
  private supportHeight(toy: ToyState) {
    const halfHeight = toy.halfHeight ?? .19
    let surface = 1.76 + halfHeight
    for (const other of this.toys) {
      if (other === toy || other.mode !== 'bed' || other.y >= toy.y - .16) continue
      if (Math.hypot(other.x - toy.x, other.z - toy.z) > (toy.radius + other.radius) * .7) continue
      surface = Math.max(surface, Math.min(3.8, other.y + (other.halfHeight ?? .19) + halfHeight - .08))
    }
    return surface
  }
  update(dt: number) {
    if (this.phase !== 'idle') {
      this.elapsed += dt
      const p = Math.min(1, this.elapsed / durations[this.phase]), eased = smooth(p)
      switch (this.phase) {
        case 'descending':
          this.y = mix(this.from.y, this.descentY, eased)
          if (p === 1) this.transition('closing')
          break
        case 'closing':
          this.closed = eased
          if (p === 1) { this.grip(); this.transition('lifting') }
          break
        case 'lifting':
          this.y = mix(this.from.y, CLAW_HOME_Y, eased)
          if (this.held && this.unstable && p >= this.slipAt) this.release(true)
          if (p === 1) this.transition('carrying')
          break
        case 'carrying':
          this.x = mix(this.from.x, CHUTE.x, eased); this.z = mix(this.from.z, CHUTE.z, eased)
          if (p === 1) this.transition('opening')
          break
        case 'opening':
          this.closed = 1 - eased
          if (p > .58) this.release(false)
          if (p === 1) this.transition('releasing')
          break
        case 'releasing':
          if (p === 1) this.transition('returning')
          break
        case 'returning':
          this.x = mix(this.from.x, 0, eased); this.z = mix(this.from.z, 0, eased)
          if (p === 1) { this.closed = 0; this.transition('idle') }
          break
      }
    }
    for (const toy of this.toys) {
      if (toy.mode === 'held') {
        toy.x = this.x; toy.y = this.y - .75; toy.z = this.z
        toy.tilt = this.unstable ? Math.sin(this.elapsed * 13) * .3 : Math.sin(this.elapsed * 3) * .07
      } else if (toy.mode === 'falling') {
        toy.vy -= 8 * dt; toy.y += toy.vy * dt
        toy.x = clamp(toy.x + toy.vx * dt, 1.68); toy.z = clamp(toy.z + toy.vz * dt, 1.1)
        toy.tilt += dt * 1.4
        if (Math.hypot(toy.x - CHUTE.x, toy.z - CHUTE.z) < .34 && toy.y < 2.3) toy.mode = 'chute'
        else {
          const surface = this.supportHeight(toy)
          if (toy.y <= surface) { toy.y = surface; toy.vy = 0; toy.mode = 'bed'; toy.tilt *= .3 }
        }
      } else if (toy.mode === 'chute') {
        toy.x = CHUTE.x
        if (toy.y > .7) { toy.vy -= 8 * dt; toy.y = Math.max(.7, toy.y + toy.vy * dt); toy.tilt += dt * 2 }
        else {
          toy.z = Math.min(2.32, toy.z + 1.35 * dt); toy.tilt *= Math.exp(-dt * 4)
          if (toy.z >= 2.32) {
            toy.mode = 'won'; toy.x = CHUTE.x + (this.won % 3 - 1) * .31; toy.z += Math.floor(this.won / 3) * .16; this.won++
          }
        }
      } else if (toy.mode === 'bed' && toy.y > this.supportHeight(toy) + .22) {
        toy.mode = 'falling'; toy.vy = 0; toy.vx = 0; toy.vz = 0
      }
    }
  }
}
