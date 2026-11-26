import type { SnowPoint } from './snow-gestures'
export type SnowColliderSnapshot = { field: Float32Array; width: number; height: number; rows: number; valid: boolean }

// Screen-space signed distance field of the actual HumanSeg silhouette.
// Distances use CSS pixels so gravity and friction do not depend on resolution.
export class HumanSnowCollider {
  readonly columns = 192
  rows = 108
  width = 1
  height = 1
  private field: Float32Array = new Float32Array(0)
  private inside = new Float32Array(0)
  private outside = new Float32Array(0)
  private occupied = new Uint8Array(0)
  private fresh = true
  valid = false

  resize(width: number, height: number) {
    this.width = width; this.height = height
    this.rows = Math.min(320, Math.max(64, Math.round(this.columns * height / width)))
    this.field = new Float32Array(this.columns * this.rows)
    this.inside = new Float32Array(this.field.length)
    this.outside = new Float32Array(this.field.length)
    this.occupied = new Uint8Array(this.field.length)
    this.fresh = true
    this.valid = false
  }

  update(mask: Float32Array, maskWidth: number, maskHeight: number, cropX: number, cropY: number) {
    const w = this.columns, h = this.rows
    const sx = this.width / w, sy = this.height / h
    let occupied = 0
    let changed = this.fresh
    for (let y = 0; y < h; y++) {
      const v = ((y + .5) / h - .5) * cropY + .5
      const my = Math.max(0, Math.min(maskHeight - 1, Math.floor(v * maskHeight)))
      for (let x = 0; x < w; x++) {
        const u = .5 - ((x + .5) / w - .5) * cropX
        const mx = Math.max(0, Math.min(maskWidth - 1, Math.floor(u * maskWidth)))
        const solid = mask[my * maskWidth + mx] >= .55
        const i = y * w + x
        const value = solid ? 1 : 0
        if (this.occupied[i] !== value) { this.occupied[i] = value; changed = true }
        if (solid) occupied++
      }
    }
    this.valid = occupied > 0
    if (!this.valid) return
    if (!changed) return
    this.fresh = false
    for (let i = 0; i < this.field.length; i++) {
      this.inside[i] = this.occupied[i] ? 0 : 1e6
      this.outside[i] = this.occupied[i] ? 1e6 : 0
    }
    const diagonal = Math.hypot(sx, sy)
    for (const distances of [this.inside, this.outside]) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x
        let d = distances[i]
        if (x > 0) d = Math.min(d, distances[i - 1] + sx)
        if (y > 0) {
          d = Math.min(d, distances[i - w] + sy)
          if (x > 0) d = Math.min(d, distances[i - w - 1] + diagonal)
          if (x < w - 1) d = Math.min(d, distances[i - w + 1] + diagonal)
        }
        distances[i] = d
      }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x
        let d = distances[i]
        if (x < w - 1) d = Math.min(d, distances[i + 1] + sx)
        if (y < h - 1) {
          d = Math.min(d, distances[i + w] + sy)
          if (x > 0) d = Math.min(d, distances[i + w - 1] + diagonal)
          if (x < w - 1) d = Math.min(d, distances[i + w + 1] + diagonal)
        }
        distances[i] = d
      }
    }
    const halfCell = Math.min(sx, sy) * .5
    for (let i = 0; i < this.field.length; i++) this.field[i] = this.inside[i] === 0 ? -this.outside[i] + halfCell : this.inside[i] - halfCell
  }

  snapshot(): SnowColliderSnapshot {
    return { field: this.valid ? this.field.slice() : new Float32Array(0), width: this.width, height: this.height, rows: this.rows, valid: this.valid }
  }

  accept(snapshot: SnowColliderSnapshot) {
    // Reject stale fields arriving after an orientation/viewport change.
    if (snapshot.width !== this.width || snapshot.height !== this.height || snapshot.rows !== this.rows) return false
    if (snapshot.valid && snapshot.field.length !== this.columns * this.rows) return false
    if (snapshot.valid) this.field = snapshot.field
    this.fresh = true // a later main-thread fallback must rebuild its own cache
    this.valid = snapshot.valid
    return true
  }

  distance(x: number, y: number) {
    if (!this.valid || x < 0 || y < 0 || x >= this.width || y >= this.height) return 1e6
    const gx = Math.max(0, Math.min(this.columns - 1.001, x / this.width * this.columns - .5))
    const gy = Math.max(0, Math.min(this.rows - 1.001, y / this.height * this.rows - .5))
    const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy
    const i = iy * this.columns + ix
    return (this.field[i] * (1 - fx) + this.field[i + 1] * fx) * (1 - fy)
      + (this.field[i + this.columns] * (1 - fx) + this.field[i + this.columns + 1] * fx) * fy
  }

  normal(x: number, y: number): SnowPoint {
    const dx = this.width / this.columns, dy = this.height / this.rows
    const nx = (this.distance(x + dx, y) - this.distance(x - dx, y)) / (2 * dx)
    const ny = (this.distance(x, y + dy) - this.distance(x, y - dy)) / (2 * dy)
    const length = Math.hypot(nx, ny)
    return length > .001 ? { x: nx / length, y: ny / length } : { x: 0, y: -1 }
  }
}

export type Snowflake = { x: number; y: number; vx: number; vy: number; radius: number; phase: number; age: number; settled: boolean; opacity: number }
export class SnowWorld {
  readonly particles: Snowflake[] = []
  readonly collider = new HumanSnowCollider()
  private bins = new Map<number, Snowflake[]>()
  private binPool: Snowflake[][] = []
  private binColumns = 1
  private time = 0
  width = 1
  height = 1
  readonly gravity = 82
  readonly friction = .72
  readonly maxParticles = 1600

  resize(width: number, height: number) {
    for (const p of this.particles) { p.x *= width / this.width; p.y *= height / this.height }
    this.width = width; this.height = height
    this.binColumns = Math.ceil(width / 12) + 2
    this.collider.resize(width, height)
  }

  emit(x: number, y: number, count: number) {
    for (let i = 0; i < count && this.particles.length < this.maxParticles; i++) {
      this.particles.push({ x: x + (Math.random() - .5) * 35, y, vx: (Math.random() - .5) * 20, vy: 9 + Math.random() * 12,
        radius: 1.6 + Math.random() * 2.3, phase: Math.random() * Math.PI * 2, age: 0, settled: false, opacity: .65 + Math.random() * .35 })
    }
  }

  private contact(p: Snowflake, nx: number, ny: number, penetration: number, dt: number) {
    p.x += nx * penetration; p.y += ny * penetration
    const vn = p.vx * nx + p.vy * ny
    const tx = -ny, ty = nx
    let vt = p.vx * tx + p.vy * ty
    const friction = this.friction * this.gravity * Math.max(0, -ny) * dt
    vt = Math.sign(vt) * Math.max(0, Math.abs(vt) - friction)
    const rebound = vn < -12 ? -vn * .12 : Math.max(0, vn)
    p.vx = nx * rebound + tx * vt; p.vy = ny * rebound + ty * vt
    p.settled = ny < -.25 && Math.hypot(p.vx, p.vy) < 5
  }

  step(dt: number) {
    this.time += dt
    if (!this.particles.length) return
    for (const bin of this.bins.values()) { bin.length = 0; this.binPool.push(bin) }
    this.bins.clear()
    for (const p of this.particles) if (p.settled) {
      const key = Math.floor(p.y / 12) * this.binColumns + Math.floor(p.x / 12)
      const bin = this.bins.get(key)
      if (bin) bin.push(p)
      else { const recycled = this.binPool.pop() || []; recycled.push(p); this.bins.set(key, recycled) }
    }
    let retained = 0
    const drag = Math.exp(-.6 * dt)
    for (const p of this.particles) {
      p.age += dt
      // Drag limits terminal velocity; flutter is an air force, not teleporting.
      if (!p.settled) p.vx += Math.sin(this.time * 1.4 + p.phase) * 9 * dt
      p.vx *= drag
      p.vy = Math.min(80, p.vy + this.gravity * dt)
      const substeps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dt / Math.max(1, p.radius)))
      p.settled = false
      for (let sub = 0; sub < substeps; sub++) {
        p.x += p.vx * dt / substeps; p.y += p.vy * dt / substeps
        for (let iteration = 0; iteration < 3; iteration++) {
          const distance = this.collider.distance(p.x, p.y)
          if (distance >= p.radius) break
          const normal = this.collider.normal(p.x, p.y)
          this.contact(p, normal.x, normal.y, p.radius - distance + .01, dt / substeps)
        }
        const bx = Math.floor(p.x / 12), by = Math.floor(p.y / 12)
        for (let y = by - 1; y <= by + 1; y++) for (let x = bx - 1; x <= bx + 1; x++) {
          const bin = this.bins.get(y * this.binColumns + x)
          if (!bin) continue
          for (const other of bin) {
            if (other === p || other.y < p.y - p.radius) continue
            const dx = p.x - other.x, dy = p.y - other.y
            const distance = Math.hypot(dx, dy), radius = p.radius + other.radius
            if (distance < radius && distance > .001) this.contact(p, dx / distance, dy / distance, radius - distance, dt / substeps)
          }
        }
      }
      if (p.y < this.height + 30 && p.x > -50 && p.x < this.width + 50 && p.age < 80) this.particles[retained++] = p
    }
    this.particles.length = retained
  }
}
