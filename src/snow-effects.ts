import type { SnowHand, SnowPoint } from './snow-gestures'
import { blurCameraPixels } from './snow-blur'

function canvas(width: number, height: number) {
  const element = document.createElement('canvas')
  element.width = width; element.height = height
  return element
}

export class SnowFog {
  private mask = canvas(1, 1)
  private composite = canvas(1, 1)
  private maskContext = this.mask.getContext('2d')!
  private context = this.composite.getContext('2d')!
  private nativeBlur = 'filter' in this.context
  private blurScratch = new Uint8ClampedArray(0)
  private scale = 1
  private remaining = 0
  private fade = 1
  private refresh = 0
  private width = 1
  private height = 1
  private trails = new Map<string, SnowPoint>()

  resize(width: number, height: number) {
    this.width = width; this.height = height
    this.scale = Math.min(.65, 720 / width)
    this.mask.width = this.composite.width = Math.max(1, Math.round(width * this.scale))
    this.mask.height = this.composite.height = Math.max(1, Math.round(height * this.scale))
    this.clear()
  }

  clear() {
    this.maskContext.clearRect(0, 0, this.mask.width, this.mask.height)
    this.context.clearRect(0, 0, this.composite.width, this.composite.height)
    this.remaining = 0; this.fade = 1; this.refresh = 0; this.trails.clear()
  }

  get visible() { return this.remaining > 0 }

  step(dt: number, mouth: SnowPoint | undefined, mouthWidth: number, hands: SnowHand[]) {
    if (this.remaining <= 0 && !mouth) { this.trails.clear(); return }
    if (this.remaining <= 0) this.clear()
    const ctx = this.maskContext, scale = this.scale
    if (this.remaining > 0) {
      // Keep cumulative decay in floating point. Repeated tiny 8-bit canvas
      // blends otherwise round to the same alpha and leave fog stuck visible.
      this.fade *= Math.exp(-dt / 5.5)
      this.remaining -= dt
    }
    if (mouth) {
      if (this.fade < 1) {
        ctx.globalCompositeOperation = 'destination-out'
        ctx.fillStyle = `rgba(0,0,0,${1 - this.fade})`
        ctx.fillRect(0, 0, this.mask.width, this.mask.height)
        this.fade = 1
      }
      this.remaining = 22
      ctx.globalCompositeOperation = 'source-over'
      const radius = Math.max(60, Math.min(180, mouthWidth * 2.4)) * scale
      const x = mouth.x * scale, y = (mouth.y - mouthWidth * .25) * scale
      ctx.save(); ctx.translate(x, y); ctx.scale(1.15, .85)
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
      gradient.addColorStop(0, `rgba(255,255,255,${Math.min(.12, dt * 2.4)})`)
      gradient.addColorStop(.45, `rgba(255,255,255,${Math.min(.06, dt * 1.2)})`)
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = gradient; ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
      ctx.restore()
    }
    const seen = new Set<string>()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 27 * scale
    for (const hand of hands) {
      const finger = hand.points[8], old = this.trails.get(hand.label)
      seen.add(hand.label)
      if (this.remaining > 0) {
        ctx.beginPath()
        if (old && Math.hypot(finger.x - old.x, finger.y - old.y) < this.width * .25) {
          ctx.moveTo(old.x * scale, old.y * scale); ctx.lineTo(finger.x * scale, finger.y * scale); ctx.stroke()
        } else { ctx.arc(finger.x * scale, finger.y * scale, 13.5 * scale, 0, Math.PI * 2); ctx.fill() }
      }
      this.trails.set(hand.label, { ...finger })
    }
    for (const key of this.trails.keys()) if (!seen.has(key)) this.trails.delete(key)
    ctx.globalCompositeOperation = 'source-over'
  }

  draw(target: CanvasRenderingContext2D, video: HTMLVideoElement, cropX: number, cropY: number, time: number) {
    if (this.remaining <= 0 || video.readyState < 2) return
    // Blur a reduced camera copy at 24 Hz; snow and pointer strokes stay at
    // display cadence. Destination-in makes erased strokes truly transparent.
    if (time - this.refresh >= 1000 / 24) {
      const ctx = this.context, w = this.composite.width, h = this.composite.height
      ctx.clearRect(0, 0, w, h)
      ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1)
      if (this.nativeBlur) ctx.filter = 'blur(9px)'
      const sw = video.videoWidth * cropX, sh = video.videoHeight * cropY
      ctx.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, w, h)
      ctx.restore()
      if (!this.nativeBlur) {
        const image = ctx.getImageData(0, 0, w, h)
        if (this.blurScratch.length !== image.data.length) this.blurScratch = new Uint8ClampedArray(image.data.length)
        blurCameraPixels(image.data, w, h, this.blurScratch)
        ctx.putImageData(image, 0, 0)
      }
      ctx.fillStyle = '#e8f4ff99'; ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = this.fade; ctx.drawImage(this.mask, 0, 0)
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1
      this.refresh = time
    }
    target.drawImage(this.composite, 0, 0, this.width, this.height)
  }
}

function fur(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = '#f5f0e9'
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, height, height / 2)
  else {
    const r = height / 2
    ctx.moveTo(x + r, y); ctx.lineTo(x + width - r, y)
    ctx.arc(x + width - r, y + r, r, -Math.PI / 2, Math.PI / 2)
    ctx.lineTo(x + r, y + height); ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5)
  }
  ctx.fill()
  for (let i = 0; i < 220; i++) {
    const u = ((i * 73) % 211) / 211, v = ((i * 41) % 197) / 197
    ctx.strokeStyle = i % 3 ? '#ffffff95' : '#b9b4ae60'
    ctx.lineWidth = 1.7
    ctx.beginPath(); ctx.moveTo(x + u * width, y + v * height)
    ctx.lineTo(x + u * width + 2, y + v * height - 5); ctx.stroke()
  }
}

function hatSprite() {
  const image = canvas(500, 440), ctx = image.getContext('2d')!
  const red = ctx.createLinearGradient(80, 0, 430, 0)
  red.addColorStop(0, '#751225'); red.addColorStop(.42, '#ed4a57'); red.addColorStop(1, '#97152d')
  ctx.fillStyle = red
  const shape = new Path2D('M65 355 C65 165 105 92 246 86 C370 79 425 195 436 355 Z')
  ctx.fill(shape)
  ctx.save(); ctx.clip(shape)
  for (let x = 45; x < 455; x += 10) {
    ctx.strokeStyle = '#ffb0a936'; ctx.lineWidth = 2.4
    ctx.beginPath(); ctx.moveTo(x, 90); ctx.quadraticCurveTo(245 + (x - 245) * .7, 220, x, 365); ctx.stroke()
  }
  for (let y = 115; y < 355; y += 12) for (let x = 70; x < 440; x += 12) {
    ctx.strokeStyle = '#680c233c'; ctx.lineWidth = 1.6
    ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x, y + 2); ctx.lineTo(x + 3, y - 3); ctx.stroke()
  }
  ctx.restore()
  fur(ctx, 51, 330, 399, 64)
  ctx.fillStyle = '#f7f3ed'; ctx.beginPath(); ctx.arc(246, 62, 43, 0, Math.PI * 2); ctx.fill()
  for (let i = 0; i < 110; i++) {
    const angle = i * 2.4, r = 40 * Math.sqrt(i / 110)
    ctx.fillStyle = i % 4 ? '#ffffff85' : '#c8c2bd66'
    ctx.beginPath(); ctx.arc(246 + Math.cos(angle) * r, 62 + Math.sin(angle) * r, 3.6, 0, Math.PI * 2); ctx.fill()
  }
  return image
}
function mittenSprite() {
  const image = canvas(220, 300), ctx = image.getContext('2d')!
  const red = ctx.createLinearGradient(30, 0, 200, 0)
  red.addColorStop(0, '#8d122d'); red.addColorStop(.5, '#e94455'); red.addColorStop(1, '#a91f39')
  ctx.fillStyle = red
  const shape = new Path2D('M50 250 L37 101 C26 26 156 12 169 94 L173 160 C199 112 230 140 203 186 L170 244 Z')
  ctx.fill(shape)
  ctx.save(); ctx.clip(shape)
  for (let y = 53; y < 245; y += 10) for (let x = 40; x < 210; x += 10) {
    ctx.strokeStyle = '#ffc2ba40'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(x - 2, y - 2); ctx.lineTo(x, y + 2); ctx.lineTo(x + 2, y - 2); ctx.stroke()
  }
  ctx.restore(); fur(ctx, 42, 235, 135, 43)
  return image
}

export class WinterWardrobe {
  enabled = false
  private hat = hatSprite()
  private mitten = mittenSprite()
  draw(ctx: CanvasRenderingContext2D, face: SnowPoint[], hands: SnowHand[]) {
    if (!this.enabled) return
    if (face.length >= 9) {
      const a = face[2], b = face[3]
      const left = a.x < b.x ? a : b, right = a.x < b.x ? b : a
      const width = Math.hypot(right.x - left.x, right.y - left.y) * 1.38
      const height = width * .88
      ctx.save(); ctx.translate(face[0].x, face[0].y + width * .12)
      ctx.rotate(Math.atan2(right.y - left.y, right.x - left.x))
      ctx.drawImage(this.hat, -width / 2, -height * .84, width, height)
      ctx.restore()
    }
    for (const hand of hands) {
      const wrist = hand.points[0], middle = hand.points[9]
      const size = Math.hypot(middle.x - wrist.x, middle.y - wrist.y)
      const width = size * 2.15, height = size * 3
      ctx.save(); ctx.translate(wrist.x, wrist.y)
      ctx.rotate(Math.atan2(middle.y - wrist.y, middle.x - wrist.x) + Math.PI / 2)
      if (hand.label === 'Right') ctx.scale(-1, 1)
      ctx.drawImage(this.mitten, -width / 2, -height * .86, width, height)
      ctx.restore()
    }
  }
}
