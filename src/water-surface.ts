// Keep the original grid, integration rate, damping and byte quantization.
// Only the red channel is sampled by the refraction shader.
export class WaterSurface {
  readonly width = 256
  readonly height = 192
  current = new Float32Array(this.width * this.height)
  private previous = new Float32Array(this.current.length)
  private next = new Float32Array(this.current.length)
  readonly pixels = new Uint8Array(this.current.length).fill(128)
  moving = false
  private radiusY = 3.4

  resize(screenWidth: number, screenHeight: number) {
    this.radiusY = 3.4 * screenWidth / screenHeight * this.height / this.width
  }

  disturb(x: number, y: number, amount: number) {
    const { width, height, current } = this
    const cx = x * (width - 1), cy = y * (height - 1)
    const rx = 3.4, ry = this.radiusY
    const minX = Math.max(1, Math.floor(cx - rx)), maxX = Math.min(width - 2, cx + rx)
    const minY = Math.max(1, Math.floor(cy - ry)), maxY = Math.min(height - 2, cy + ry)
    for (let j = minY; j <= maxY; j++) {
      const dy = ((j - cy) / ry) ** 2
      const row = j * width
      for (let i = minX; i <= maxX; i++) {
        const d = ((i - cx) / rx) ** 2 + dy
        if (d < 1) current[row + i] += (1 - d) ** 2 * amount
      }
    }
    this.moving = true
  }

  step() {
    if (!this.moving) return
    const { width, height, current, previous, next } = this
    for (let y = 1; y < height - 1; y++) {
      const end = y * width + width - 1
      for (let i = y * width + 1; i < end; i++) {
        next[i] = (2 * current[i] - previous[i] + .44 * (current[i - 1] + current[i + 1] + current[i - width] + current[i + width] - 4 * current[i])) * .987
      }
    }
    this.previous = current; this.current = next; this.next = previous
  }

  // Upload only when the values actually visible to the shader have changed.
  // Sub-byte waves continue to integrate; they are never truncated or reset.
  encode() {
    if (!this.moving) return false
    const { current, pixels } = this
    let changed = false
    for (let i = 0; i < current.length; i++) {
      const value = Math.round(Math.min(1, Math.max(0, .5 + current[i] * .35)) * 255)
      if (pixels[i] !== value) { pixels[i] = value; changed = true }
    }
    return changed
  }
}
