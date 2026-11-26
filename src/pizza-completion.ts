import type { DoughHand, DoughPoint } from './dough-physics'

// Hold a fresh, stable OK sign. A tracking gap cannot finish a pizza.
export class PizzaCompletion {
  phase: 'raw' | 'topping' | 'finished' = 'raw'
  elapsed = 0
  private held = 0
  private handId = -1
  step(dt: number, hands: DoughHand[], time: number) {
    dt = Math.max(0, Math.min(dt, .05))
    if (this.phase === 'raw') {
      const ok = hands.find(hand => hand.gesture === 'ok' && time - hand.lastSeen < .12)
      if (!ok) { this.held = 0; this.handId = -1; return }
      if (ok.id !== this.handId) { this.handId = ok.id; this.held = 0 }
      this.held += dt
      if (this.held >= .32) { this.phase = 'topping'; this.elapsed = 0 }
    } else {
      this.elapsed += dt
      if (this.elapsed >= 3.1) this.phase = 'finished'
    }
  }
  reset() { this.phase = 'raw'; this.elapsed = 0; this.held = 0; this.handId = -1 }
}

// Face packet order: nose base, upper lip, left and right mouth corners.
// All points must already use the same mirrored cover crop as the webcam.
export function moustachePose(points: DoughPoint[], width: number, height: number) {
  if (points.length !== 4 || points.some(p => !Number.isFinite(p.x + p.y))) return undefined
  const [nose, lip, a, b] = points
  const left = a.x < b.x ? a : b, right = a.x < b.x ? b : a
  const dx = (right.x - left.x) * width, dy = (right.y - left.y) * height
  const mouth = Math.hypot(dx, dy)
  if (mouth < 8 || mouth > width * .55) return undefined
  return { x: (nose.x * .38 + lip.x * .62) * width, y: (nose.y * .38 + lip.y * .62) * height,
    width: mouth * 1.85, angle: Math.atan2(dy, dx) }
}
