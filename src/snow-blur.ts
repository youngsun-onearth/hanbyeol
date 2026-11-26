// Linear-time, separable three-box Gaussian approximation for Canvas engines
// without context.filter (notably older WKWebViews). Reuse one scratch buffer.
export function blurCameraPixels(pixels: Uint8ClampedArray, width: number, height: number, scratch: Uint8ClampedArray) {
  for (const radius of [8, 8, 9]) {
    const span = radius * 2 + 1
    for (let y = 0; y < height; y++) {
      const row = y * width
      for (let channel = 0; channel < 4; channel++) {
        let sum = 0
        for (let x = -radius; x <= radius; x++) sum += pixels[(row + Math.max(0, Math.min(width - 1, x))) * 4 + channel]
        for (let x = 0; x < width; x++) {
          scratch[(row + x) * 4 + channel] = sum / span
          sum += pixels[(row + Math.min(width - 1, x + radius + 1)) * 4 + channel]
            - pixels[(row + Math.max(0, x - radius)) * 4 + channel]
        }
      }
    }
    for (let x = 0; x < width; x++) for (let channel = 0; channel < 4; channel++) {
      let sum = 0
      for (let y = -radius; y <= radius; y++) sum += scratch[(Math.max(0, Math.min(height - 1, y)) * width + x) * 4 + channel]
      for (let y = 0; y < height; y++) {
        pixels[(y * width + x) * 4 + channel] = sum / span
        sum += scratch[(Math.min(height - 1, y + radius + 1) * width + x) * 4 + channel]
          - scratch[(Math.max(0, y - radius) * width + x) * 4 + channel]
      }
    }
  }
}
