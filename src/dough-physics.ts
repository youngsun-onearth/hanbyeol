export type DoughPoint = { x: number; y: number; z: number }
export type DoughGesture = 'open' | 'spin' | 'ok' | 'relaxed'
export type DoughHandInput = { label: string; landmarks: DoughPoint[]; world?: DoughPoint[] }
export type DoughHand = {
  id: number; label: string; landmarks: DoughPoint[]; palm: DoughPoint; wrist: DoughPoint; thumb: DoughPoint; index: DoughPoint
  velocity: { x: number; y: number }; speed: number; direction: { x: number; y: number }
  gesture: DoughGesture; candidate: DoughGesture; candidateSince: number; lastSeen: number
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const distance = (a: DoughPoint, b: DoughPoint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
function average(points: DoughPoint[], indices: number[]): DoughPoint {
  const result = { x: 0, y: 0, z: 0 }
  for (const i of indices) { result.x += points[i].x; result.y += points[i].y; result.z += points[i].z }
  result.x /= indices.length; result.y /= indices.length; result.z /= indices.length
  return result
}
function angle(a: DoughPoint, b: DoughPoint, c: DoughPoint) {
  const ax = a.x - b.x, ay = a.y - b.y, az = a.z - b.z
  const cx = c.x - b.x, cy = c.y - b.y, cz = c.z - b.z
  return Math.acos(clamp((ax * cx + ay * cy + az * cz) / Math.max(1e-8, Math.hypot(ax, ay, az) * Math.hypot(cx, cy, cz)), -1, 1))
}
export function doughGesture(points: DoughPoint[]): DoughGesture {
  if (points.length !== 21 || points.some(p => !Number.isFinite(p.x + p.y + p.z))) return 'relaxed'
  const palmSize = Math.max(distance(points[0], points[9]), distance(points[5], points[17]))
  if (palmSize < 1e-6) return 'relaxed'
  // Normalize the thumb/index ring by palm size in 3D, so either hand can face
  // the camera, turn sideways or rotate without changing the completion pose.
  const ring = distance(points[4], points[8]) < palmSize * .32
    && (angle(points[5], points[6], points[8]) < 2.65 || angle(points[6], points[7], points[8]) < 2.65)
  const raised = [12, 16, 20].filter(tip => angle(points[tip-3], points[tip-2], points[tip]) > 2.15
    && distance(points[tip], points[0]) > distance(points[tip-2], points[0]) * .98)
  if (ring && raised.length >= 2) return 'ok'
  const extended = [8, 12, 16, 20].map(tip => angle(points[tip - 3], points[tip - 2], points[tip]) > 2.48
    && distance(points[tip], points[0]) > distance(points[tip - 2], points[0]) * 1.1)
  const thumb = angle(points[2], points[3], points[4]) > 2.2
    && distance(points[4], points[9]) > distance(points[3], points[9]) * 1.08
  if (extended.every(Boolean) && thumb) return 'open'
  if (extended[0] && thumb && !extended[1] && !extended[2] && !extended[3]
    && distance(points[4], points[8]) > palmSize * .6) return 'spin'
  return 'relaxed'
}
function smoothPoint(a: DoughPoint, b: DoughPoint, alpha: number): DoughPoint {
  return { x: mix(a.x, b.x, alpha), y: mix(a.y, b.y, alpha), z: mix(a.z, b.z, alpha) }
}

// Associate by proximity as well as handedness: detector ordering and labels can
// switch during occlusion. Keep identities/pose through short missing frames.
export class DoughHands {
  private tracks: DoughHand[] = []
  private nextId = 0
  update(input: DoughHandInput[], time: number, aspect = 1) {
    this.tracks = this.tracks.filter(hand => time - hand.lastSeen < .8)
    const valid = input.filter(hand => hand.landmarks.length === 21 && hand.landmarks.every(p => Number.isFinite(p.x + p.y + p.z))).slice(0, 2)
    const palms = valid.map(hand => average(hand.landmarks, [0, 5, 9, 13, 17]))
    const available = [...this.tracks]
    let ordered: (DoughHand | undefined)[] = []
    if (valid.length === 2 && available.length === 2) {
      const cost = (a: number, b: number) => distance(palms[a], available[b].palm)
      ordered = cost(0, 0) + cost(1, 1) <= cost(0, 1) + cost(1, 0) ? available : [available[1], available[0]]
    } else for (let i = 0; i < valid.length; i++) {
      available.sort((a, b) => distance(palms[i], a.palm) - distance(palms[i], b.palm))
      ordered.push(available.shift())
    }
    valid.forEach((raw, i) => {
      const shape = raw.world?.length === 21 ? raw.world : raw.landmarks.map(p => ({ x: p.x * aspect, y: p.y, z: p.z * aspect }))
      const gesture = doughGesture(shape), palm = palms[i]
      let hand = ordered[i]
      if (!hand) {
        hand = { id: this.nextId++, label: raw.label, landmarks: raw.landmarks, palm, wrist: { ...raw.landmarks[0] }, thumb: { ...raw.landmarks[4] }, index: { ...raw.landmarks[8] },
          velocity: { x: 0, y: 0 }, speed: 0, direction: { x: 0, y: 0 }, gesture: 'relaxed', candidate: gesture, candidateSince: time, lastSeen: time }
        this.tracks.push(hand)
      } else {
        const dt = clamp(time - hand.lastSeen, .008, .15)
        const delta = Math.hypot(palm.x - hand.palm.x, palm.y - hand.palm.y)
        const alpha = 1 - Math.exp(-dt / (.042 / (1 + delta * 10)))
        const limit = 4.5 * dt + .025
        const factor = delta > limit ? limit / delta : 1
        const target = { x: hand.palm.x + (palm.x - hand.palm.x) * factor, y: hand.palm.y + (palm.y - hand.palm.y) * factor, z: palm.z }
        const next = smoothPoint(hand.palm, target, alpha)
        const velocityAlpha = 1 - Math.exp(-dt / .045)
        hand.velocity.x = mix(hand.velocity.x, clamp((next.x - hand.palm.x) / dt, -4.5, 4.5), velocityAlpha)
        hand.velocity.y = mix(hand.velocity.y, clamp((next.y - hand.palm.y) / dt, -4.5, 4.5), velocityAlpha)
        hand.palm = next
        hand.wrist = smoothPoint(hand.wrist, raw.landmarks[0], alpha)
        hand.thumb = smoothPoint(hand.thumb, raw.landmarks[4], alpha)
        hand.index = smoothPoint(hand.index, raw.landmarks[8], alpha)
        if (gesture !== hand.candidate) { hand.candidate = gesture; hand.candidateSince = time }
        if (time - hand.candidateSince >= .085) hand.gesture = gesture
        hand.lastSeen = time; hand.label = raw.label; hand.landmarks = raw.landmarks
      }
      hand.speed = Math.hypot(hand.velocity.x, hand.velocity.y)
      hand.direction = hand.speed > .01 ? { x: hand.velocity.x / hand.speed, y: hand.velocity.y / hand.speed } : { x: 0, y: 0 }
    })
    // At most two physical hands are exposed, even when a stale track expires.
    this.tracks.sort((a, b) => b.lastSeen - a.lastSeen)
    this.tracks.length = Math.min(2, this.tracks.length)
    return this.sample(time)
  }
  sample(time: number) { return this.tracks.filter(hand => time - hand.lastSeen <= .32) }
  clear() { this.tracks.length = 0 }
}

export class DoughSimulation {
  readonly maxStretch = 2.7
  readonly stretchGain = 1.55
  readonly maxAngularSpeed = 15
  stretch = 1
  stretchVelocity = 0
  angularSpeed = 0
  phase = 0
  center = { x: .5, y: .5 }
  tiltX = -.28
  tiltY = .08
  gripAngle = 0
  mode: 'idle' | 'stretch' | 'spin' = 'idle'
  private plastic = 1
  private anchorDistance = 0
  private anchorStretch = 1
  private pair = ''

  step(dt: number, hands: DoughHand[], time: number, aspect = 1) {
    dt = clamp(dt, 0, .05)
    const present = hands.filter(hand => time - hand.lastSeen <= .32)
    const open = present.filter(hand => hand.gesture === 'open').sort((a, b) => a.palm.x - b.palm.x)
    const spin = present.filter(hand => hand.gesture === 'spin' && time - hand.lastSeen < .18)
    this.mode = open.length === 2 ? 'stretch' : spin.length ? 'spin' : 'idle'
    let target = 1 + (this.plastic - 1) * .6
    let tiltX = -.28, tiltY = .08, gripAngle = this.gripAngle
    const center = { ...this.center }
    if (this.mode === 'stretch') {
      const [left, right] = open
      const dx = right.palm.x - left.palm.x, dy = right.palm.y - left.palm.y
      const separation = Math.max(.09, Math.hypot(dx, dy / aspect))
      const pair = `${left.id}:${right.id}`
      if (!this.anchorDistance || pair !== this.pair) {
        this.anchorDistance = separation; this.anchorStretch = this.stretch; this.pair = pair
      }
      target = clamp(this.anchorStretch * (1 + (separation / this.anchorDistance - 1) * this.stretchGain), .78, this.maxStretch)
      center.x = (left.palm.x + right.palm.x) / 2
      center.y = (left.palm.y + right.palm.y) / 2 - .025
      gripAngle = clamp(-Math.atan2(dy, dx * aspect), -1.15, 1.15)
      tiltY = clamp((left.palm.z - right.palm.z) * 2, -.4, .4)
      this.plastic = mix(this.plastic, Math.max(1, this.stretch - .22), 1 - Math.exp(-dt * .55))
      this.angularSpeed *= Math.exp(-dt * 2.2)
    } else {
      this.anchorDistance = 0; this.pair = ''
      if (spin.length) {
        const driver = spin.reduce((a, b) => Math.abs(a.velocity.x) > Math.abs(b.velocity.x) ? a : b)
        const drive = Math.max(0, Math.abs(driver.velocity.x) - .055) * 11
        const direction = Math.abs(this.angularSpeed) > .2 ? Math.sign(this.angularSpeed) : Math.sign(driver.velocity.x) || 1
        this.angularSpeed += direction * drive * dt
        center.x = spin.reduce((sum, h) => sum + h.palm.x, 0) / spin.length
        center.y = spin.reduce((sum, h) => sum + h.palm.y, 0) / spin.length - .16
      }
      this.angularSpeed *= Math.exp(-dt * (.28 + Math.abs(this.angularSpeed) * .018))
    }
    this.angularSpeed = clamp(this.angularSpeed, -this.maxAngularSpeed, this.maxAngularSpeed)
    this.phase = (this.phase + this.angularSpeed * dt) % (Math.PI * 2)
    const centrifugal = Math.min(1, Math.abs(this.angularSpeed) / 10)
    if (this.mode !== 'stretch') {
      // Integer harmonics stay continuous when phase wraps after a revolution.
      if (this.mode === 'spin' || Math.abs(this.angularSpeed) > .7) {
        tiltX = -1.32 + Math.sin(this.phase) * .075 * centrifugal
        tiltY = Math.cos(this.phase * 2) * .075 * centrifugal
        gripAngle = 0
      }
    }
    this.center.x = mix(this.center.x, clamp(center.x, .14, .86), 1 - Math.exp(-dt * 10))
    this.center.y = mix(this.center.y, clamp(center.y, .25, .79), 1 - Math.exp(-dt * 10))
    this.tiltX = mix(this.tiltX, tiltX, 1 - Math.exp(-dt * 7))
    this.tiltY = mix(this.tiltY, tiltY, 1 - Math.exp(-dt * 7))
    this.gripAngle = mix(this.gripAngle, gripAngle, 1 - Math.exp(-dt * 9))
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps
    for (let i = 0; i < steps; i++) {
      this.stretchVelocity += ((target - this.stretch) * 38 - this.stretchVelocity * 11) * h
      this.stretch = clamp(this.stretch + this.stretchVelocity * h, .74, this.maxStretch)
    }
  }
  reset() {
    this.stretch = 1; this.stretchVelocity = 0; this.angularSpeed = 0; this.phase = 0
    this.center = { x: .5, y: .5 }; this.tiltX = -.28; this.tiltY = .08; this.gripAngle = 0
    this.plastic = 1; this.anchorDistance = 0; this.pair = ''; this.mode = 'idle'
  }
}
