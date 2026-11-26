// Mouth opening relative to mouth width, independent of face size and roll.
export class DoughToss {
  height = 0
  velocity = 0
  private armed = true
  private openFor = 0
  step(dt: number, spinning: boolean, openness?: number) {
    dt = Math.max(0, Math.min(.05, dt))
    if (openness !== undefined && Number.isFinite(openness)) {
      if (openness < .16) { this.armed = true; this.openFor = 0 }
      else if (openness > .28) this.openFor += dt
      else this.openFor = 0
      if (spinning && this.armed && this.openFor >= .08 && this.height === 0) {
        this.velocity = 6.8; this.armed = false
      }
    } else this.openFor = 0
    if (this.velocity !== 0 || this.height > 0) {
      this.height += this.velocity * dt - 5.25 * dt * dt
      this.velocity -= 10.5 * dt
      if (this.height <= 0) { this.height = 0; this.velocity = 0 }
    }
  }
  reset() { this.height = 0; this.velocity = 0; this.armed = true; this.openFor = 0 }
}
